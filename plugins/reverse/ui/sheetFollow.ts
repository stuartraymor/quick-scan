// SPDX-License-Identifier: AGPL-3.0-only
// Overlays drawn in screen space over the 2D Sketch sheet (the selection's
// quick tools, the Project, Duplicate/Offset and Slot/Middle/Trim/Tangent arc
// previews) follow the sheet as it pans, zooms or turns. Each used to redo
// all its work on every animation frame for as long as it was open, whether
// anything had moved or not (1.3.91). They now check once a frame and draw
// only when the sheet or what they show has changed, as the 3D overlays do
// (src/ui/useViewRedraw.ts, 1.3.75).
import type { FlatScene } from '../../../src/viewer/FlatScene'

// The sheet's view is orthographic: where these land on screen is the whole of
// the projection. Far probes as well as near ones, so a small zoom at any scale
// moves one of them by more than the key's hundredth of a pixel.
const PROBES: readonly (readonly [number, number])[] = [[0, 0], [1, 0], [0, 1], [1000, 0], [0, 1000]]

/** Where the sheet's view lands on screen now, and where `host` sits, as a key
 *  that changes exactly when either does. */
export function sheetViewKey(scene: FlatScene, host: Element): string {
  const r = host.getBoundingClientRect()
  let key = `${r.left.toFixed(2)},${r.top.toFixed(2)},${r.width.toFixed(2)},${r.height.toFixed(2)};`
  for (const p of PROBES) {
    const s = scene.sheetScreenPoint([p[0], p[1]])
    key += s ? `${s.x.toFixed(2)},${s.y.toFixed(2)};` : '-;'
  }
  return key
}

/** Call `draw()` on the next frame, then again on any frame where one of
 *  `inputs()` differs (`Object.is`) from the last drawn reading. Returns the stop. */
export function drawOnChange(
  inputs: () => readonly unknown[],
  draw: () => void,
  schedule: (step: () => void) => number = (step) => requestAnimationFrame(step),
  cancel: (id: number) => void = (id) => cancelAnimationFrame(id),
): () => void {
  let last: readonly unknown[] | null = null
  let id = 0
  const step = () => {
    const now = inputs()
    if (!last || now.length !== last.length || now.some((v, i) => !Object.is(v, last![i]))) {
      last = now
      draw()
    }
    id = schedule(step)
  }
  id = schedule(step)
  return () => cancel(id)
}
