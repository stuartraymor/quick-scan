// SPDX-License-Identifier: AGPL-3.0-only
// Saved QUICKSURFACE Pro 8.0.128 reference lines measured on 2026-11-26.
// The frustum variants use the same connectivity and all 2,520 marked points.
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { expect, it } from 'vitest'
import { buildMeshGraph } from '../src/core/geometry/buildGraph'
import { parseOBJ } from '../src/core/parsers/obj'
import { fitLineOnSelection } from '../src/core/fit/fitLineOnSelection'
import native from './data/extract-primitives/frustum-lines-native.json'

const source = gunzipSync(readFileSync(new URL('./data/extract-primitives/held-cone.obj.gz', import.meta.url))).toString()
const scenarios = ['original', 'translated', 'unshifted', 'scaled', 'axial', 'reversed', 'ribbon'] as const
const delta = [10, 20, 30]

function fixture(scenario: typeof scenarios[number]) {
  if (scenario === 'ribbon') {
    // Two rows separated by 0.25 mm. The native Extract line runs diagonally
    // between them. The ordinary marked-edge tool has its own regression.
    const positions: number[] = [], indices: number[] = []
    for (let i = 0; i <= 40; i++) {
      positions.push(i - 20, 19.875, 30, i - 20, 20.125, 30)
      if (i < 40) indices.push(2*i, 2*i+2, 2*i+1, 2*i+2, 2*i+3, 2*i+1)
    }
    const mesh = buildMeshGraph({ kind: 'indexed', positions: Float32Array.from(positions), indices: Uint32Array.from(indices) })
    return { mesh, selection: Uint32Array.from(new Set(mesh.indices)).sort() }
  }
  const lines = source.split(/\r?\n/)
  const vertices = lines.filter(line => line.startsWith('v '))
  let faces = lines.filter(line => line.startsWith('f '))
  if (scenario === 'reversed') {
    vertices.reverse()
    faces = faces.map(line => 'f ' + line.slice(2).trim().split(/\s+/).map(v => vertices.length + 1 - Number(v)).join(' '))
  } else {
    for (let i = 0; i < vertices.length; i++) {
      const coords = vertices[i].slice(2).trim().split(/\s+/).map(Number)
      vertices[i] = 'v ' + coords.map((value, axis) => {
        if (scenario === 'translated') return value + delta[axis]
        if (scenario === 'unshifted') return (Math.fround(value + delta[axis]) - delta[axis]).toFixed(12)
        if (scenario === 'scaled') return 2 * value
        if (scenario === 'axial' && axis === 2) return value + 120
        return value
      }).join(' ')
    }
  }
  const mesh = buildMeshGraph(parseOBJ(new TextEncoder().encode([...vertices, ...faces].join('\n')).buffer))
  return { mesh, selection: Uint32Array.from(new Set(mesh.indices)).sort() }
}

it.each(scenarios)('extracts the saved native reference line on the %s mesh', scenario => {
  const { mesh, selection } = fixture(scenario)
  const fit = fitLineOnSelection(mesh, selection, { method: 'gaussian', sigma: 0, extractPrimitive: true })
  const expected = native[scenario]
  expect(fit.usedPoints).toBe(scenario === 'ribbon' ? 82 : 2520)
  for (const endpoint of [expected.start, expected.end]) {
    const distances = [-1, 1].map(sign => Math.hypot(...endpoint.map((v, k) =>
      v - (fit.center[k] + sign * fit.dir[k] * fit.length / 2))))
    expect(Math.min(...distances)).toBeLessThan(2e-6)
  }
  let sum = 0, maximum = 0
  const [a, b, c] = fit.dir
  for (const id of selection) {
    const x = mesh.positions[3 * id] - fit.center[0]
    const y = mesh.positions[3 * id + 1] - fit.center[1]
    const z = mesh.positions[3 * id + 2] - fit.center[2]
    const distance = Math.hypot(y * c - z * b, z * a - x * c, x * b - y * a)
    sum += distance
    maximum = Math.max(maximum, distance)
  }
  expect(Math.abs(fit.sigma - expected.rms)).toBeLessThan(1e-6)
  expect(Math.abs(sum / selection.length - expected.mean)).toBeLessThan(1e-6)
  expect(Math.abs(maximum - expected.maximum)).toBeLessThan(1e-6)
})
