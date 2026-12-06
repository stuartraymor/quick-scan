// SPDX-License-Identifier: AGPL-3.0-only
import type { Vec2 } from '../../../src/core/flat/types'
import { directedArcSketch, duplicateSelected, middleLineSelected, mirrorSelected, panelOffset, slotFromSide, slotSketch, tangentArcSketch, trimAt, trimStroke, type SketchEditResult } from '../core/sketchEdits'
import { useReverse } from './reStore'

function apply(result: SketchEditResult, preserveSatisfied = false): boolean {
  const store = useReverse.getState()
  if (!result.ok) {
    useReverse.setState(s => s.sketchDraft ? { sketchDraft: { ...s.sketchDraft, error: result.error } } : {})
    return false
  }
  store.setSketch(result.sketch, undefined, preserveSatisfied)
  useReverse.setState(s => s.sketchDraft ? { sketchDraft: { ...s.sketchDraft, selection: result.ids, tool: 'select', error: null } } : {})
  return true
}
/** QUICKSURFACE's Mirror: the selection's pieces about its one construction
 *  line, at once. Nothing stays selected after, as there (read 2026-12-02). */
export function mirrorSketchSelection(): boolean {
  const d = useReverse.getState().sketchDraft
  if (!d) return false
  if (!apply(mirrorSelected(d.sketch, d.selection))) return false
  useReverse.setState(s => s.sketchDraft ? { sketchDraft: { ...s.sketchDraft, selection: [], selectedPoint: null } } : {})
  return true
}
export function duplicateSketchSelection(delta: Vec2 = [10, 0]): boolean {
  const d = useReverse.getState().sketchDraft
  return d ? apply(duplicateSelected(d.sketch, d.selection, delta)) : false
}
export function offsetSketchSelection(distance: number, twoSided = false): boolean {
  const d = useReverse.getState().sketchDraft
  return d ? apply(panelOffset(d.sketch, d.selection, distance, twoSided)) : false
}
export function middleLineSketchSelection(): boolean {
  const d = useReverse.getState().sketchDraft
  return d ? apply(middleLineSelected(d.sketch, d.selection)) : false
}
export function trimSketchAt(id: number, point: Vec2): boolean {
  const d = useReverse.getState().sketchDraft
  return d ? apply(trimAt(d.sketch, id, point)) : false
}
export function trimSketchStroke(path: readonly Vec2[], reach: number): boolean {
  const d = useReverse.getState().sketchDraft
  return d ? apply(trimStroke(d.sketch, path, reach), true) : false
}
export function addSketchSlotFromSide(a: Vec2, b: Vec2, opposite: Vec2): boolean {
  const draft = useReverse.getState().sketchDraft
  return draft ? apply(slotFromSide(draft.sketch, a, b, opposite)) : false
}

export function addSketchSlot(from: Vec2, to: Vec2, width: number): boolean {
  const d = useReverse.getState().sketchDraft
  return d ? apply(slotSketch(d.sketch, from, to, width)) : false
}

export function addSketchTangentArc(lineId: number, at: 'a' | 'b', point: Vec2, end?: { entity: number; at: 'a' | 'b' }): boolean {
  const d = useReverse.getState().sketchDraft
  return d ? apply(tangentArcSketch(d.sketch, lineId, at, point, end)) : false
}

export function addDirectedSketchArc(start: Vec2, direction: Vec2, point: Vec2, end?: { entity: number; at: 'a' | 'b' }): boolean {
  const d = useReverse.getState().sketchDraft
  return d ? apply(directedArcSketch(d.sketch, start, direction, point, end)) : false
}
