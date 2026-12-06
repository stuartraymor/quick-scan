// SPDX-License-Identifier: AGPL-3.0-only
import { useReverse, type SketchTool } from './reStore'
import { useSketchBrush } from './sketchBrushStore'
import { useSketchCornerTrim } from './sketchCornerTrimStore'
import { useSketchProject } from './sketchProjectStore'
import { useSketchPresentation, type ExtraSketchTool, type SketchEditPanel } from './sketchPresentation'
import { mirrorSketchSelection } from './sketchExtraTools'
import { useSketchMirror } from './sketchMirrorStore'
import { useSketchPattern } from './sketchPatternStore'

/** Buttons and shortcuts leave the same provisional tools before the next
 * command takes the pointer. None of these cancellations changes geometry. */
export function closeSketchToolOverlays(): void {
  useSketchPresentation.getState().setTool(null)
  useSketchBrush.getState().setOpen(false)
  useSketchCornerTrim.getState().cancel()
  useSketchProject.getState().cancel()
  useSketchMirror.getState().cancel()
  useSketchPattern.getState().cancel()
}

export function activateSketchTool(tool: SketchTool): void {
  closeSketchToolOverlays()
  useReverse.getState().setSketchTool(tool)
}

export function activateExtraSketchTool(tool: ExtraSketchTool): void {
  activateSketchTool('select')
  useSketchPresentation.getState().setTool(tool)
}

export function dimensionSketchSelection(): void {
  closeSketchToolOverlays()
  const re = useReverse.getState()
  if (re.sketchDraft?.selection.length) re.dimensionSelection()
  else re.setSketchTool('dimension')
}

/** Mirror Entities. Pieces selected with exactly one construction line are
 *  mirrored about it at once, as QUICKSURFACE does. Anything else — nothing
 *  selected, no construction line, several — opens Mirror mode, where the
 *  pieces and the one mirror line are picked on the sheet (QUICKSURFACE
 *  refuses those with a message). A lone construction line selected comes
 *  in as the mirror line. */
export function mirrorSelectedSketchEntities(): void {
  const draft = useReverse.getState().sketchDraft
  if (!draft) return
  const chosen = new Set(draft.selection)
  const axes = draft.sketch.entities.filter((e) => chosen.has(e.id) && e.kind === 'line' && e.construction)
  closeSketchToolOverlays()
  if (axes.length === 1 && draft.selection.length > 1) { mirrorSketchSelection(); return }
  activateSketchTool('select')
  const only = axes.length === 1 ? axes[0] : null
  const axis = only?.kind === 'line' ? { a: only.a, b: only.b, entity: only.id, infinite: false, label: `Construction line ${only.id}`, about: { line: only.id } } : null
  useSketchMirror.getState().start(axis)
}

/** Duplicate / Pattern: the selected pieces copied in one of four modes,
 *  previewed until Accept. */
export function openSketchPatternPanel(duplicate = false): void {
  const draft = useReverse.getState().sketchDraft
  if (!draft?.selection.length) return
  const ids = [...draft.selection]
  closeSketchToolOverlays()
  activateSketchTool('select')
  useSketchPresentation.getState().setEdit(null)
  useSketchPattern.getState().start(ids, duplicate ? {
    mode: 'linear',
    d1: { on: true, ref: { kind: 'x' }, count: 2, spacing: 10, flip: false },
    d2: { on: false, ref: { kind: 'y' }, count: 2, spacing: 10, flip: false },
  } : 'linear')
}

export function openSketchEditPanel(edit: SketchEditPanel): void {
  if (edit && !useReverse.getState().sketchDraft?.selection.length) return
  activateSketchTool('select')
  useSketchPresentation.getState().setEdit(edit)
}
