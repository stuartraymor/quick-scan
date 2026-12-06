// SPDX-License-Identifier: AGPL-3.0-only
// How a dialog or a menu goes away while it is open: Escape, and for a menu
// a press anywhere outside it, a scroll or the window losing focus.

import { useEffect, useRef } from 'react'

export interface DismissOptions {
  /** `take` (the default): Escape closes and goes no further — caught on its
   *  way down, so the workspace's own Escape, which would discard the draft
   *  behind, never sees it. `pass`: Escape closes and goes on to the page. */
  escape?: 'take' | 'pass'
  /** A menu's: also close on a press outside any element this selector
   *  matches, on a scroll anywhere, and when the window loses focus. */
  outside?: string
}

// Escape for what is open on top. One listener, installed with the module
// and so ahead of every tool's own key handler however early that tool
// opened: while a menu or a dialog that takes Escape is up, the key closes
// the topmost one and reaches nothing else. A row's menu opened inside a
// tool is shut by Escape and the tool behind it stays open (1.3.17: Align
// Interactive, whose own handler was registered first, closed with the menu).
const takers: (() => void)[] = []
if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || takers.length === 0) return
    e.stopImmediatePropagation()
    takers[takers.length - 1]()
  }, true)
}

/** Close on the ways out while `open`; `onClose` may change between renders. */
export function useDismiss(open: boolean, onClose: () => void, options: DismissOptions = {}): void {
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  const { escape = 'take', outside } = options
  useEffect(() => {
    if (!open) return
    const close = () => closeRef.current()
    const take = escape === 'take'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    const onDown = (e: PointerEvent) => {
      if (outside && !(e.target as Element | null)?.closest?.(outside)) close()
    }
    // The opening can scroll a panel itself: a list laid out below its key
    // at the foot of a scrolled inspector moves the inspector's scroll, and
    // the menu shut as it opened — Mesh Tools' Export ▾ never showed (1.3.93).
    // A scroll before the second frame after opening is the opening's, not
    // the user's; any later one still closes the menu.
    let settled = false
    let frame = 0
    const onScroll = () => { if (settled) close() }
    if (take) takers.push(close)
    else window.addEventListener('keydown', onKey)
    if (outside) {
      window.addEventListener('pointerdown', onDown, true)
      frame = requestAnimationFrame(() => { frame = requestAnimationFrame(() => { settled = true }) })
      window.addEventListener('scroll', onScroll, true)
      window.addEventListener('blur', close)
    }
    return () => {
      if (take) { const at = takers.lastIndexOf(close); if (at >= 0) takers.splice(at, 1) }
      else window.removeEventListener('keydown', onKey)
      if (outside) {
        cancelAnimationFrame(frame)
        window.removeEventListener('pointerdown', onDown, true)
        window.removeEventListener('scroll', onScroll, true)
        window.removeEventListener('blur', close)
      }
    }
  }, [open, escape, outside])
}
