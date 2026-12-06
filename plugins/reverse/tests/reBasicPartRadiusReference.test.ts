// SPDX-License-Identifier: AGPL-3.0-only
import { expect, it } from 'vitest'
import { useReverse } from '../state/reStore'
import type { Sketch } from '../core/sketch'
import fixture from './fixtures/basic-part-fillet-edit.json'

it('reproduces the saved basic_part 1.5 mm radius edit and preserves both fitted lines', () => {
  const state = useReverse.getState()
  state.reset()
  state.startSketch({ kind: 'world', axis: 'z', offset: 295 }, {
    origin: [0, 0, 295], normal: [0, 0, 1], basisU: [1, 0, 0], basisV: [0, 1, 0],
  })
  const draft = useReverse.getState().sketchDraft!
  useReverse.setState({ sketchDraft: { ...draft, sketch: structuredClone(fixture.sketch) as Sketch } })
  useReverse.getState().setDimensionValue(9, 1.5)
  const solved = useReverse.getState().sketchDraft!
  const [first, second, arc] = solved.sketch.entities
  if (first.kind !== 'line' || second.kind !== 'line' || arc.kind !== 'arc') throw Error('Unexpected corner entities')
  expect(solved.report?.ok).toBe(true)
  expect(arc.r).toBe(1.5)
  expect(first.a).toEqual(fixture.sketch.entities[0].a)
  expect(second.b).toEqual(fixture.sketch.entities[1].b)
  for (const [actual, reference] of [[first.b, fixture.contactA], [second.a, fixture.contactB], [arc.c, fixture.center]]) {
    expect(Math.hypot(actual[0] - reference[0], actual[1] - reference[1])).toBeLessThan(1e-10)
  }
})
