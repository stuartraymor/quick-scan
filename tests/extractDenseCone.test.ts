// SPDX-License-Identifier: AGPL-3.0-only
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { expect, it } from 'vitest'
import { extractFitSample } from '../src/core/fit/extractSample'
import { centroidOf } from '../src/core/fit/linalg'
import { buildMeshGraph } from '../src/core/geometry/buildGraph'
import { parseSTL } from '../src/core/parsers/stl'
import { fitConeOnSelection } from '../src/core/fit/fitConeFromSeed'
import { constrainFit } from '../src/core/elements/constrain'
import type { ConeFit } from '../src/core/types'

const bytes = gunzipSync(readFileSync(new URL('./data/extract-primitives/dense-cone.stl.gz', import.meta.url)))
const mesh = buildMeshGraph(parseSTL(Uint8Array.from(bytes).buffer))
const selection = Uint32Array.from({ length: mesh.vertexCount }, (_, i) => i)

it('recovers the dense cone fitting sample measured in QUICKSURFACE 8.0.128', () => {
  expect(selection.length).toBe(65_691)
  const sample = extractFitSample(mesh.positions, selection)
  expect(sample.length).toBe(23_515)
  const centroid = centroidOf(mesh.positions, sample)
  const measured = [298.3098158417624, 580.7540325121805, -78.97499204372411]
  centroid.forEach((v, i) => expect(v).toBeCloseTo(measured[i], 9))
})

it('retains small selections and terminates on coincident vertices', () => {
  const partial = selection.subarray(0, 20_000)
  expect(extractFitSample(mesh.positions, partial)).toBe(partial)
  const coincident = new Float32Array(20_001 * 3)
  expect(extractFitSample(coincident, selection.subarray(0, 20_001))).toEqual(Uint32Array.of(0))
})

function apex(fit: ConeFit) {
  const height = fit.radius / Math.tan(fit.halfAngle * Math.PI / 180)
  return fit.center.map((v, i) => v - height * fit.axis[i])
}

it('fits and constrains the dense marking measured in the native saved projects', () => {
  const free = fitConeOnSelection(mesh, selection, { method: 'gaussian', sigma: 0, extractPrimitive: true })
  expect(free.regionSize).toBe(65_691)
  expect(free.used?.length).toBe(23_515)
  expect(Math.hypot(...apex(free).map((v, i) => v - [298.042788826, 601.882597342, 3.653976107][i]))).toBeLessThan(0.1)
  expect(Math.abs(free.halfAngle - 19.265121469)).toBeLessThan(0.02)
  expect(Math.abs(free.sigma - 0.296271360)).toBeLessThan(0.02 * 0.296271360)
  const held = constrainFit(free, mesh.positions, free.used!, 'perpendicular-oxy')
  if (held?.kind !== 'cone') throw Error('Expected the Z-constrained cone')
  expect(Math.hypot(held.axis[0], held.axis[1], held.axis[2] + 1)).toBe(0)
  expect(Math.hypot(...apex(held).map((v, i) => v - [299.983925467, 599.987265452, 0.030720603][i]))).toBeLessThan(0.002)
  expect(Math.abs(held.sigma - 0.012659719)).toBeLessThan(0.00001)
})
