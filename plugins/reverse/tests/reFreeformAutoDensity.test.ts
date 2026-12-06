// SPDX-License-Identifier: AGPL-3.0-only
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { parseOBJ } from '../../../src/core/parsers/obj'
import { runAutoFreeform } from '../core/freeform/autoFreeform'

// QUICKSURFACE Pro 8.0.128, Feature aligned / Balanced, whole mesh.
it.each([
  { file: 'auto-sphere', target: 1000, nativeQuads: 465, closed: true },
  { file: 'auto-sphere', target: 2000, nativeQuads: 923, closed: true },
  { file: 'auto-sphere', target: 4000, nativeQuads: 2510, closed: true },
  { file: 'bumpy-calibration', target: 1000, nativeQuads: 919, closed: false },
  { file: 'bumpy-calibration', target: 2000, nativeQuads: 1922, closed: false },
  { file: 'bumpy-calibration', target: 4000, nativeQuads: 3847, closed: false },
])('fits the reference quad budget and topology on $file at target $target', ({ file, target, nativeQuads, closed }) => {
  const bytes = readFileSync(new URL('./fixtures/auto-density/' + file + '.obj', import.meta.url))
  const mesh = parseOBJ(Uint8Array.from(bytes).buffer)
  if (!mesh.indices) throw new Error('Expected an indexed OBJ')
  const result = runAutoFreeform({ positions: mesh.positions, indices: mesh.indices }, { algorithm: 'feature', quads: target })
  expect(result.cage.faces.every(face => face.length === 4 && new Set(face).size === 4)).toBe(true)
  expect(result.closed).toBe(closed)
  expect(Math.abs(result.cage.faces.length - nativeQuads) / nativeQuads).toBeLessThan(0.02)
})
