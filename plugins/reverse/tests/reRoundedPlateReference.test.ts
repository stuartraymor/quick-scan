// SPDX-License-Identifier: AGPL-3.0-only
import { expect, it } from 'vitest'
import { sweepCornerTrim } from '../core/sketchCornerTrim'
import type { Vec2 } from '../../../src/core/flat/types'
import type { Sketch } from '../core/sketch'
import plate from './fixtures/rounded-plate-023.json'

it('fits the saved native plate radius for either direction of the section', () => {
  const points = plate.section as Vec2[]
  const sketch: Sketch = {
    entities: plate.pairs.map(([a, b], i) => ({ id: i + 1, kind: 'line', a: points[a], b: points[b] })),
    constraints: [], nextId: 3,
  }
  const radii = [points, [...points].reverse()].map(chain => {
    const { result } = sweepCornerTrim(sketch, { path: [[224,123],[224,136],[241,136],[241,123],[224,123]], radius: 0.2 },
      { mode: 'autoFillet', addDimension: true, radiusMm: 1 }, chain, [chain])
    if (!result.ok) throw Error(result.error)
    const arc = result.sketch.entities.find(e => e.kind === 'arc')
    if (!arc || arc.kind !== 'arc') throw Error('Missing tangent arc')
    expect(Math.abs(arc.r - plate.radius)).toBeLessThan(1e-6)
    return arc.r
  })
  expect(Math.abs(radii[0] - radii[1])).toBeLessThan(1e-8)
})
