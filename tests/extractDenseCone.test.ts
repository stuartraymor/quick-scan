// SPDX-License-Identifier: AGPL-3.0-only
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { expect, it } from 'vitest'
import { extractFitSample } from '../src/core/fit/extractSample'
import { centroidOf } from '../src/core/fit/linalg'
import { buildMeshGraph } from '../src/core/geometry/buildGraph'
import { parseSTL } from '../src/core/parsers/stl'
import { coneResidual } from '../src/core/fit/cone'
import { extractConeSeeds } from '../src/core/fit/extractConeSeeds'
import { fitExtractConeDirections } from '../src/core/fit/extractConeSearch'
import { coneReport, fitConeOnSelection } from '../src/core/fit/fitConeFromSeed'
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

it('replays the original native sampling and fit on the saved dense cone', () => {
  const sample = extractFitSample(mesh.positions, selection)
  const points = new Float32Array(3 * sample.length)
  for (let i = 0; i < sample.length; i++) {
    const start = 3 * sample[i]
    points.set(mesh.positions.subarray(start, start + 3), 3 * i)
  }
  const center = centroidOf(mesh.positions, sample)
  const cone = fitExtractConeDirections(points, center, extractConeSeeds(points, center))!
  const report = coneReport(mesh.positions, sample, cone)!
  let squares = 0
  for (let i = 0; i < points.length; i += 3) {
    squares += coneResidual(cone, points[i], points[i + 1], points[i + 2]) ** 2
  }
  const free: ConeFit = { kind: 'cone', ...report, usedPoints: sample.length, regionSize: selection.length,
    sigma: Math.sqrt(squares / sample.length) / Math.cos(cone.phi) }
  expect(free.regionSize).toBe(65_691)
  expect(sample.length).toBe(23_515)
  expect(Math.hypot(...apex(free).map((v, i) => v - [298.042788826, 601.882597342, 3.653976107][i]))).toBeLessThan(0.1)
  expect(Math.abs(free.halfAngle - 19.265121469)).toBeLessThan(0.02)
  expect(Math.abs(free.sigma - 0.296271360)).toBeLessThan(0.02 * 0.296271360)
  const held = constrainFit(free, mesh.positions, sample, 'perpendicular-oxy')
  if (held?.kind !== 'cone') throw Error('Expected the Z-constrained cone')
  expect(Math.hypot(held.axis[0], held.axis[1], held.axis[2] + 1)).toBe(0)
  expect(Math.hypot(...apex(held).map((v, i) => v - [299.983925467, 599.987265452, 0.030720603][i]))).toBeLessThan(0.002)
  expect(Math.abs(held.sigma - 0.012659719)).toBeLessThan(0.00001)
})

it('repeats the free and held dense cone after moving the mesh', () => {
  const fit = (positions: Float32Array) => {
    const free = fitConeOnSelection({ ...mesh, positions }, selection, { method: 'gaussian', sigma: 0, extractPrimitive: true })
    const held = constrainFit(free, positions, free.used!, 'perpendicular-oxy')
    if (held?.kind !== 'cone') throw Error('Expected a Z-constrained cone')
    return [free, held]
  }
  const c = Math.cos(0.73), s = Math.sin(0.73)
  const move = ([x, y, z]: readonly number[]) => [60 + c*x - s*y, -40 + s*x + c*y, z + 20]
  const positions = mesh.positions.slice()
  for (let i = 0; i < positions.length; i += 3) positions.set(move([positions[i], positions[i+1], positions[i+2]]), i)
  const original = fit(mesh.positions), moved = fit(positions)
  for (let i = 0; i < original.length; i++) {
    const a = original[i], b = moved[i]
    expect(a.sigma).toBeLessThan(0.013)
    expect(Math.abs(a.halfAngle - b.halfAngle)).toBeLessThan(0.001)
    expect(Math.abs(a.sigma - b.sigma)).toBeLessThan(0.001)
    expect(Math.abs(a.radius - b.radius)).toBeLessThan(0.001)
    const expected = move(apex(a))
    expect(Math.hypot(...apex(b).map((v, j) => v - expected[j]))).toBeLessThan(0.001)
  }
})
