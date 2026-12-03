// SPDX-License-Identifier: AGPL-3.0-only
import { mirrorHint, mirrorPieces, mirrorPreview, useSketchMirror } from '../state/sketchMirrorStore'
import { useReverse } from '../state/reStore'

export function SketchMirrorPanel() {
  const state = useSketchMirror()
  const draft = useReverse((s) => s.sketchDraft)
  if (!state.open || !draft) return null
  const pieces = mirrorPieces(draft, state.axis).length
  const preview = mirrorPreview(draft, state.axis)
  const count = preview?.ok ? preview.ids.length : 0
  return <section className="draftbox" data-test="sketch-mirror-panel" aria-label="Mirror">
    <div className="sec-head">Mirror</div>
    <p className="hint" data-test="mirror-pieces">{pieces} {pieces === 1 ? 'piece' : 'pieces'} to mirror</p>
    <p className="hint" data-test="mirror-axis">Mirror line: {state.axis ? state.axis.label : 'not picked'}</p>
    <p className="hint">Pick the pieces as in Modify: click, Ctrl+click to add or remove, or drag a box. Click a construction line, a sketch axis or a plane trace to mirror about; another replaces it, the same one again lets it go. The pieces may be any distance from it. Each copy stays a mirror image of its original (Symmetric).</p>
    <p role="status" className="hint" data-test="mirror-message">{state.message ?? mirrorHint(draft, state.axis)}</p>
    <div className="toolrow">
      <button className="primary" disabled={!count} onClick={() => state.accept()} data-test="mirror-accept">Accept{count ? ` (${count})` : ''}</button>
      <button onClick={() => state.cancel()} data-test="mirror-cancel">Cancel</button>
    </div>
  </section>
}
