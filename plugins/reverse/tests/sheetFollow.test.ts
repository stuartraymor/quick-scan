// SPDX-License-Identifier: AGPL-3.0-only
// 1.3.91, from the application audit: the 2D Sketch's screen-space overlays
// (the selection's quick tools; the Project, Duplicate/Offset and Slot/
// Middle line/Trim/Tangent arc previews) redid all their work on every
// animation frame while open, even with nothing moving. They now draw when
// the sheet or what they show changes.
import { describe, expect, it } from 'vitest'
import type { FlatScene } from '../../../src/viewer/FlatScene'
import { drawOnChange, sheetViewKey } from '../ui/sheetFollow'

/** A frame loop driven by hand. */
function frames() {
  let queued: (() => void) | null = null
  return {
    schedule: (step: () => void) => { queued = step; return 1 },
    cancel: () => { queued = null },
    run(n = 1) { for (let i = 0; i < n; i++) { const step = queued; queued = null; step?.() } },
    get pending() { return queued !== null },
  }
}

describe('drawOnChange', () => {
  it('draws on the first frame, then only on frames where an input changed', () => {
    const f = frames()
    let view = 'a', draft: object = {}, draws = 0
    const stop = drawOnChange(() => [view, draft], () => draws++, f.schedule, f.cancel)
    expect(draws).toBe(0)
    f.run(); expect(draws).toBe(1)
    f.run(10); expect(draws).toBe(1) // idle: nothing redone
    view = 'b'; f.run(); expect(draws).toBe(2)
    f.run(5); expect(draws).toBe(2)
    draft = {}; f.run(); expect(draws).toBe(3) // a new object is a change, even if equal
    view = 'a'; f.run(); expect(draws).toBe(4) // back where it started is a change too
    stop(); expect(f.pending).toBe(false)
  })

  it('treats NaN as unchanged and a changed length as a change', () => {
    const f = frames()
    let inputs: unknown[] = [NaN], draws = 0
    drawOnChange(() => inputs, () => draws++, f.schedule, f.cancel)
    f.run(3); expect(draws).toBe(1)
    inputs = [NaN, 1]; f.run(); expect(draws).toBe(2)
  })
})

describe('sheetViewKey', () => {
  const host = (left = 10, top = 20, width = 800, height = 600) => ({ getBoundingClientRect: () => ({ left, top, width, height }) }) as unknown as Element
  // An orthographic sheet: scale, turn, pan.
  const sheet = (scale: number, turn = 0, pan: [number, number] = [0, 0]) => ({
    sheetScreenPoint: ([x, y]: [number, number]) => ({ x: pan[0] + scale * (x * Math.cos(turn) - y * Math.sin(turn)), y: pan[1] + scale * (x * Math.sin(turn) + y * Math.cos(turn)) }),
  }) as unknown as FlatScene

  it('is the same while nothing moves', () => {
    expect(sheetViewKey(sheet(2, 0.3, [5, 6]), host())).toBe(sheetViewKey(sheet(2, 0.3, [5, 6]), host()))
  })

  it('changes with a pan, a turn, a resize of the host, and a small zoom at a far-out scale', () => {
    const base = sheetViewKey(sheet(0.01), host())
    expect(sheetViewKey(sheet(0.01, 0, [0.5, 0]), host())).not.toBe(base)
    expect(sheetViewKey(sheet(0.01, 0.001), host())).not.toBe(base)
    expect(sheetViewKey(sheet(0.01), host(10, 20, 801, 600))).not.toBe(base)
    // 1 mm is a hundredth of a pixel here; a 0.1 % zoom moves a 1 m probe 0.01 px.
    expect(sheetViewKey(sheet(0.01 * 1.002), host())).not.toBe(base)
  })
})
