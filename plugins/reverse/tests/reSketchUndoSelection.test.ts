// SPDX-License-Identifier: AGPL-3.0-only
// 1.3.94, from the parity list (1.3.88): undo in a 2D Sketch let go of the
// selection. In QUICKSURFACE one Ctrl+Z takes a step back and puts back what
// was selected before it (8.0.128, Q9 in analysis/quick-scan-v1.3.86/native:
// the pieces and the construction line selected for a Mirror come back
// selected). Redo puts back what was selected when the step was undone.
import { beforeAll, describe, expect, it } from 'vitest'
import { addEntity, addRectangle, emptySketch } from '../core/sketch'
import { XY } from './reKit'

describe('2D Sketch undo and the selection', () => {
  let store: typeof import('../state/reStore').useReverse
  let actions: typeof import('../state/sketchToolActions')
  beforeAll(async () => {
    await import('../plugin')
    store = (await import('../state/reStore')).useReverse
    actions = await import('../state/sketchToolActions')
  }, 60_000)
  const draft = () => store.getState().sketchDraft!
  const select = (ids: number[]) => store.setState((st) => ({ sketchDraft: { ...st.sketchDraft!, selection: ids } }))

  it('puts back the pieces and the line selected for a Mirror, and redo lets them go again', () => {
    const s = emptySketch()
    const axis = addEntity(s, { kind: 'line', a: [0, 0], b: [0, 10], construction: true })
    const circle = addEntity(s, { kind: 'circle', c: [8, 4], r: 1 })
    store.getState().startSketch({ kind: 'world', axis: 'z', offset: 0 }, XY, s.entities)
    select([circle, axis])
    actions.mirrorSelectedSketchEntities()
    expect(draft().sketch.entities).toHaveLength(3)
    expect(draft().selection).toEqual([])
    store.getState().undoSketch()
    expect(draft().sketch.entities).toHaveLength(2)
    expect(draft().selection).toEqual([circle, axis])
    store.getState().redoSketch()
    expect(draft().sketch.entities).toHaveLength(3)
    expect(draft().selection).toEqual([])
  })

  it('puts back pieces deleted, selected; each undo its own step\'s selection', () => {
    const s = emptySketch()
    const [l1, l2, l3, l4] = addRectangle(s, [0, 0], [10, 10])
    store.getState().startSketch({ kind: 'world', axis: 'z', offset: 0 }, XY, s.entities)
    select([l1])
    store.getState().deleteSelected()
    select([l2, l3])
    store.getState().deleteSelected()
    expect(draft().sketch.entities.map((e) => e.id)).toEqual([l4])
    store.getState().undoSketch()
    expect(draft().selection).toEqual([l2, l3])
    store.getState().undoSketch()
    expect(draft().sketch.entities).toHaveLength(4)
    expect(draft().selection).toEqual([l1])
    // Selected afresh after the undo, then redone: what was selected at the
    // undo comes back, not this.
    select([l4])
    store.getState().redoSketch()
    expect(draft().selection).toEqual([l2, l3])
  })

  it('puts back only pieces the restored sketch has', () => {
    const s = emptySketch()
    const [l1] = addRectangle(s, [0, 0], [10, 10])
    store.getState().startSketch({ kind: 'world', axis: 'z', offset: 0 }, XY, s.entities)
    select([l1])
    store.getState().deleteSelected()
    // A step that kept no record (an older history, say): nothing selected.
    store.setState((st) => ({ sketchDraft: { ...st.sketchDraft!, history: st.sketchDraft!.history.map((h) => ({ ...h })) } }))
    store.getState().undoSketch()
    expect(draft().selection).toEqual([])
  })
})
