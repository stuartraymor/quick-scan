// SPDX-License-Identifier: AGPL-3.0-only
// Overlays drawn in screen space over the 3D view (Measure's lines and
// figures, the clipping box's handles, the extrude grips' words) follow the
// view as it turns. Each used to re-render on every animation frame for as
// long as it was open, whether the view had moved or not (1.3.75).
import { useEffect, useState } from 'react'
import { useShell } from '../state/shellStore'

type ScreenPointOf = ((p: readonly [number, number, number]) => { x: number; y: number } | null) | null

// The view is orthographic, so where the origin and the three unit points land
// on screen is the whole of the projection: a turn, a pan, a zoom or a resize
// of the view moves at least one of them.
const PROBES: readonly (readonly [number, number, number])[] = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]]

/** Where the view projects the world now, as a key that changes exactly when
 *  the projection does (to a hundredth of a pixel). Empty with no view. */
export function viewKey(at: ScreenPointOf): string {
  if (!at) return ''
  let key = ''
  for (const p of PROBES) {
    const s = at(p)
    key += s ? `${s.x.toFixed(2)},${s.y.toFixed(2)};` : '-;'
  }
  return key
}

/** Check `read()` once a frame and call `moved()` when it differs from the
 *  last reading. Returns the stop. */
export function followView(
  read: () => string,
  moved: () => void,
  schedule: (step: () => void) => number = (step) => requestAnimationFrame(step),
  cancel: (id: number) => void = (id) => cancelAnimationFrame(id),
): () => void {
  let last = read()
  let id = 0
  const step = () => {
    const key = read()
    if (key !== last) {
      last = key
      moved()
    }
    id = schedule(step)
  }
  id = schedule(step)
  return () => cancel(id)
}

/** Re-render the calling component whenever the view moves, while `active`.
 *  What it draws from its own stores re-renders it through those stores. */
export function useViewRedraw(active = true): void {
  const [, redraw] = useState(0)
  useEffect(() => {
    if (!active) return
    return followView(() => viewKey(useShell.getState().screenPointOf), () => redraw((n) => n + 1))
  }, [active])
}
