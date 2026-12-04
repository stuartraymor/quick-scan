// SPDX-License-Identifier: AGPL-3.0-only
// Mirror Entities. QUICKSURFACE 8.0.128 (read 2026-12-02) mirrors at once
// when the pieces are selected with exactly one construction line, and
// refuses otherwise. Quick Scan keeps that quick path; where QUICKSURFACE
// refuses, Mirror mode opens instead: the pieces are the sketch's own
// selection (picked as in Modify — click, Ctrl+click, a box), and one mirror
// line is held apart from it — a click on a construction line, a sheet axis
// or a plane trace takes it, a click on another replaces it, a click on it
// again lets it go. The copies are previewed until Accept (one undo step)
// or Cancel (nothing changed).
import { create } from 'zustand'
import { mirrorAbout, type MirrorAxis, type SketchEditResult } from '../core/sketchEdits'
import type { MirrorAxisChoice } from '../core/mirrorAxes'
import { entityOf, type Sketch } from '../core/sketch'
import type { SketchDraft } from './reTypes'
import { useReverse } from './reStore'

interface SketchMirrorState {
  open: boolean
  /** The one mirror line, or none yet. */
  axis: MirrorAxisChoice | null
  message: string | null
  start: (axis?: MirrorAxisChoice | null) => void
  /** Takes `axis` as the mirror line, in place of the one held; the one
   *  held, picked again, is let go. */
  pick: (axis: MirrorAxisChoice) => void
  accept: () => boolean
  cancel: () => void
}

const isConstructionLine = (sketch: Sketch, id: number) => {
  const e = entityOf(sketch, id)
  return e?.kind === 'line' && Boolean(e.construction)
}

/** What Mirror copies: the selection, less the construction lines (they
 *  are mirror lines, as in QUICKSURFACE) and the mirror line itself. */
export function mirrorPieces(draft: Pick<SketchDraft, 'sketch' | 'selection'>, axis: MirrorAxisChoice | null): number[] {
  return draft.selection.filter((id) => id !== axis?.entity && !isConstructionLine(draft.sketch, id))
}

/** The mirror line as the sketch has it now: a sketch line read afresh, so
 *  a held pick never mirrors about where the line used to be. */
export function liveAxis(sketch: Sketch, axis: MirrorAxisChoice): MirrorAxis | null {
  if (axis.entity === undefined) return axis
  const e = entityOf(sketch, axis.entity)
  return e?.kind === 'line' ? { a: e.a, b: e.b, about: { line: e.id } } : null
}

/** The copies the held line and selection would make, or why none. */
export function mirrorPreview(draft: Pick<SketchDraft, 'sketch' | 'selection'>, axis: MirrorAxisChoice | null): SketchEditResult | null {
  if (!axis) return null
  const line = liveAxis(draft.sketch, axis)
  if (!line) return { ok: false, error: 'The mirror line is gone. Click a construction line to mirror about.' }
  const pieces = mirrorPieces(draft, axis)
  if (!pieces.length) return { ok: false, error: 'Select the pieces to mirror: click them, Ctrl+click to add, or drag a box.' }
  return mirrorAbout(draft.sketch, pieces, line)
}

/** What the panel says Mirror waits for, read from the state as it is. */
export function mirrorHint(draft: Pick<SketchDraft, 'sketch' | 'selection'>, axis: MirrorAxisChoice | null): string {
  const count = mirrorPieces(draft, axis).length
  if (!axis) return count ? 'Click the construction line to mirror about.' : 'Select the pieces to mirror and click the construction line to mirror about.'
  const preview = mirrorPreview(draft, axis)
  if (preview && !preview.ok) return preview.error
  return `Mirroring ${count} ${count === 1 ? 'piece' : 'pieces'} about ${axis.label}. Enter or Accept adds the copies.`
}

export const useSketchMirror = create<SketchMirrorState>()((set, get) => ({
  open: false, axis: null, message: null,
  start: (axis = null) => {
    const draft = useReverse.getState().sketchDraft
    if (!draft) return
    // Construction lines are never pieces: what was selected of them is
    // let go, the mirror line taken apart.
    const selection = mirrorPieces(draft, axis)
    if (selection.length !== draft.selection.length) useReverse.setState((s) => (s.sketchDraft ? { sketchDraft: { ...s.sketchDraft, selection, selectedPoint: null } } : {}))
    set({ open: true, axis, message: null })
  },
  pick: (axis) => {
    const held = get().axis
    const same = held && (held.entity !== undefined ? held.entity === axis.entity : held.entity === undefined && held.label === axis.label)
    set({ axis: same ? null : axis, message: null })
  },
  accept: () => {
    const s = get(), draft = useReverse.getState().sketchDraft
    if (!draft) return false
    if (!s.axis) { set({ message: 'Click the construction line to mirror about first.' }); return false }
    // Built from the sketch and selection as they are now: never stale.
    const result = mirrorPreview(draft, s.axis)
    if (!result?.ok) { set({ message: result?.error ?? 'Nothing to mirror.' }); return false }
    useReverse.getState().setSketch(result.sketch)
    // As QUICKSURFACE: nothing stays selected after a mirror.
    useReverse.setState((st) => (st.sketchDraft ? { sketchDraft: { ...st.sketchDraft, selection: [], selectedPoint: null, tool: 'select', error: null } } : {}))
    set({ open: false, axis: null, message: null })
    return true
  },
  cancel: () => set({ open: false, axis: null, message: null }),
}))
