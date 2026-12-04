// SPDX-License-Identifier: AGPL-3.0-only
// 1.3.75: screen-space overlays follow the view when it moves, not on every
// frame (src/ui/useViewRedraw.ts).
import { describe, expect, it } from 'vitest'
import { followView, viewKey } from '../src/ui/useViewRedraw'

/** An orthographic view: world (x, y, z) to screen, by a 2×3 matrix and an offset. */
const ortho = (m: number[], o: [number, number]) => (p: readonly [number, number, number]) => ({
  x: m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + o[0],
  y: m[3] * p[0] + m[4] * p[1] + m[5] * p[2] + o[1],
})

describe('viewKey', () => {
  const front = ortho([2, 0, 0, 0, 0, -2], [400, 300])
  it('is the same for the same view', () => {
    expect(viewKey(front)).toBe(viewKey(ortho([2, 0, 0, 0, 0, -2], [400, 300])))
  })
  it('changes on a pan, a zoom and a turn', () => {
    const base = viewKey(front)
    expect(viewKey(ortho([2, 0, 0, 0, 0, -2], [401, 300]))).not.toBe(base)
    expect(viewKey(ortho([2.1, 0, 0, 0, 0, -2.1], [400, 300]))).not.toBe(base)
    expect(viewKey(ortho([0, 2, 0, 0, 0, -2], [400, 300]))).not.toBe(base)
  })
  it('ignores movement below a hundredth of a pixel', () => {
    expect(viewKey(ortho([2, 0, 0, 0, 0, -2], [400.001, 300]))).toBe(viewKey(front))
  })
  it('is empty with no view, and marks points the view cannot place', () => {
    expect(viewKey(null)).toBe('')
    expect(viewKey(() => null)).toBe('-;-;-;-;')
  })
})

describe('followView', () => {
  /** A frame clock driven by hand. */
  const clock = () => {
    let pending: (() => void) | null = null
    let cancelled = 0
    return {
      schedule: (step: () => void) => { pending = step; return 1 },
      cancel: () => { cancelled++; pending = null },
      frame: () => { const s = pending; pending = null; s?.() },
      get cancelled() { return cancelled },
      get running() { return pending !== null },
    }
  }

  it('redraws only on the frames where the view moved', () => {
    const c = clock()
    let key = 'a'
    let redraws = 0
    followView(() => key, () => redraws++, c.schedule, c.cancel)
    for (let i = 0; i < 10; i++) c.frame()
    expect(redraws).toBe(0)
    key = 'b'
    c.frame()
    c.frame()
    expect(redraws).toBe(1)
    key = 'c'
    c.frame()
    expect(redraws).toBe(2)
  })

  it('stops when asked', () => {
    const c = clock()
    const stop = followView(() => 'a', () => {}, c.schedule, c.cancel)
    expect(c.running).toBe(true)
    stop()
    expect(c.cancelled).toBe(1)
    expect(c.running).toBe(false)
  })
})
