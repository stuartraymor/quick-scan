// SPDX-License-Identifier: AGPL-3.0-only
// Sketch drags against SOLIDWORKS 2026 SP4.1, observed 2026-12-01: each
// sketch was built through the SOLIDWORKS API, dragged by hand in its
// window, and read back through the API (analysis/sketch-drag-solidworks).
// The hand's last spot is where SOLIDWORKS put the dragged point, so the
// screen's pixel rounding is not in the comparison.
// it.fails marks a case recorded from SOLIDWORKS that Quick Scan does not
// yet follow — when one starts passing, make it a plain it.
import { beforeEach, describe, expect, it } from 'vitest'
import { useReverse } from '../state/reStore'
import { addConstraint, addRectangle, type ConstraintInput, type Sketch, type SketchArc, type SketchCircle, type SketchEntity, type SketchLine } from '../core/sketch'
import type { Vec2 } from '../../../src/core/flat/types'
import { XY } from './reKit'

const s = () => useReverse.getState(), d = () => s().sketchDraft!
type Seed = NonNullable<Parameters<ReturnType<typeof s>['startSketch']>[2]>
const TOL = 0.02

beforeEach(() => {
  s().sketchDragEnd()
  useReverse.setState({ features: [], nextFeatureId: 1, nextOfKind: {}, results: {}, bodies: [], sketchDraft: null, past: [], future: [], selection: null, gripField: null, buildVersion: 0 })
})

function open(seed: Seed, build: (sk: Sketch) => void = () => {}) {
  s().startSketch({ kind: 'world', axis: 'z', offset: 0 }, XY, seed)
  build(d().sketch)
  s().solveNow()
}
/** A press at `from`, the hand carried in steps to `to`, and let go. A
 *  body drag goes with snapping on, as the hand does by default; an end
 *  with snapping off, so nothing near catches it. */
function drag(from: Vec2, to: Vec2, body = false, steps = 24): boolean {
  if (!s().sketchDragStart(from, 0.3)) return false
  for (let i = 1; i <= steps; i++) s().sketchDrag([from[0] + ((to[0] - from[0]) * i) / steps, from[1] + ((to[1] - from[1]) * i) / steps], 0.3, body ? {} : { off: true })
  s().sketchDragEnd()
  return true
}
const piece = <T extends SketchEntity>(id: number) => d().sketch.entities.find((e) => e.id === id) as T
const near = (p: Vec2, q: Vec2, tol = TOL) => expect(Math.hypot(p[0] - q[0], p[1] - q[1]), `(${p}) vs (${q})`).toBeLessThan(tol)
const line = (id: number, a: Vec2, b: Vec2) => { const l = piece<SketchLine>(id); near(l.a, a); near(l.b, b) }
const arcEnd = (e: SketchArc, end: 'a' | 'b'): Vec2 => { const t = end === 'a' ? e.start : e.start + e.sweep; return [e.c[0] + e.r * Math.cos(t), e.c[1] + e.r * Math.sin(t)] }
const c = (x: ConstraintInput) => (sk: Sketch) => { addConstraint(sk, x) }
const all = (...fs: ((sk: Sketch) => void)[]) => (sk: Sketch) => fs.forEach((f) => f(sk))
const join = (p: number, pa: 'a' | 'b', q: number, qa: 'a' | 'b'): ConstraintInput => ({ kind: 'coincident', p: { entity: p, at: pa }, q: { entity: q, at: qa } })

describe('lines', () => {
  it('A1 a free line dragged by its body moves square to itself', () => {
    open([{ kind: 'line', a: [0, 0], b: [20, 0] }])
    expect(drag([10, 0], [13, 3.989], true)).toBe(true)
    line(1, [0, 3.989], [20, 3.989])
  })
  it('A2 a line with its length: the far end follows the hand straight in', () => {
    open([{ kind: 'line', a: [40, 0], b: [60, 0] }], c({ kind: 'length', entity: 1, value: 20 }))
    drag([60, 0], [62.0138, 4.9654])
    line(1, [42.5039, 0.5648], [62.0138, 4.9654])
  })
  it('C3 a horizontal line: the other end keeps its x', () => {
    open([{ kind: 'line', a: [0, 40], b: [20, 40] }], c({ kind: 'horizontal', entity: 1 }))
    drag([20, 40], [22.0189, 44.963])
    line(1, [0, 44.963], [22.0189, 44.963])
  })
  it('C4 an L corner: the far ends stay', () => {
    open([{ kind: 'line', a: [40, 40], b: [60, 40] }, { kind: 'line', a: [60, 40], b: [60, 60] }], c(join(1, 'b', 2, 'a')))
    drag([60, 40], [63.0079, 42.0182])
    line(1, [40, 40], [63.0079, 42.0182])
    line(2, [63.0079, 42.0182], [60, 60])
  })
  // OPEN: how SOLIDWORKS hands a drag on to the pieces a relation joins
  // is not yet pinned down well enough to build; recorded, failing.
  it.fails('OPEN A3 parallel: the dragged line turns on its far end; its partner keeps the end farther from the hand', () => {
    open([{ kind: 'line', a: [80, 0], b: [100, 0] }, { kind: 'line', a: [80, 10], b: [100, 10] }], c({ kind: 'parallel', a: 1, b: 2 }))
    drag([100, 0], [100, 3.989])
    line(1, [80, 0], [100, 3.989])
    line(2, [80, 10], [99.2348, 13.8364])
  })
  // OPEN: how SOLIDWORKS hands a drag on to the pieces a relation joins
  // is not yet pinned down well enough to build; recorded, failing.
  it.fails('OPEN D1 parallel, the partner drawn the other way round', () => {
    open([{ kind: 'line', a: [80, 0], b: [100, 0] }, { kind: 'line', a: [100, 10], b: [80, 10] }], c({ kind: 'parallel', a: 1, b: 2 }))
    drag([100, 0], [100, 4.0113])
    line(2, [99.2266, 13.8562], [80, 10])
  })
  // OPEN: how SOLIDWORKS hands a drag on to the pieces a relation joins
  // is not yet pinned down well enough to build; recorded, failing.
  it.fails('OPEN D2 parallel, the partner off to the side', () => {
    open([{ kind: 'line', a: [0, 0], b: [20, 0] }, { kind: 'line', a: [30, 10], b: [50, 10] }], c({ kind: 'parallel', a: 1, b: 2 }))
    drag([20, 0], [20, 4.0113])
    line(1, [0, 0], [20, 4.0113])
    line(2, [30.7734, 6.1438], [50, 10])
  })
  // OPEN: how SOLIDWORKS hands a drag on to the pieces a relation joins
  // is not yet pinned down well enough to build; recorded, failing.
  // Superseded 2026-12-01: QUICKSURFACE, the acceptance standard, keeps the
  // corner and swings the other leg about it (reQuickSurfaceDrag, square corner).
  it.skip('D4 a square corner: both lines keep their directions and the corner slides', () => {
    open([{ kind: 'line', a: [0, 40], b: [20, 40] }, { kind: 'line', a: [20, 40], b: [20, 60] }], all(c(join(1, 'b', 2, 'a')), c({ kind: 'perpendicular', a: 1, b: 2 })))
    drag([0, 40], [2.0021, 43.9689])
    line(1, [2.0021, 43.9689], [20, 43.9689])
    line(2, [20, 43.9689], [20, 60])
  })
  // OPEN: how SOLIDWORKS hands a drag on to the pieces a relation joins
  // is not yet pinned down well enough to build; recorded, failing.
  // Superseded 2026-12-01: QUICKSURFACE turns the dragged line about its
  // other end and grows the partner about its middle (reQuickSurfaceDrag).
  it.skip('D5 equal lengths: the dragged line slides whole and its partner is left alone', () => {
    open([{ kind: 'line', a: [40, 40], b: [60, 40] }, { kind: 'line', a: [40, 50], b: [60, 50] }], c({ kind: 'equal', a: 1, b: 2 }))
    drag([60, 40], [65.0247, 39.9979])
    line(1, [45.0247, 39.9996], [65.0247, 39.9979])
    line(2, [40, 50], [60, 50])
  })
})

describe('rectangles', () => {
  it('A4 an undimensioned rectangle dragged by its top: only the top moves, straight up', () => {
    open([], (sk) => { addRectangle(sk, [0, 40], [20, 50]) })
    drag([10, 50], [13, 53.9621], true)
    line(1, [0, 40], [20, 40])
    line(3, [20, 53.9621], [0, 53.9621])
  })
  it('A5 an undimensioned rectangle dragged by its side: only the side moves, straight across', () => {
    open([], (sk) => { addRectangle(sk, [40, 40], [60, 50]) })
    drag([60, 45], [62.9901, 48], true)
    line(1, [40, 40], [62.9901, 40])
    line(3, [62.9901, 50], [40, 50])
  })
  it('A6 a rectangle with its width and height dragged by a corner goes whole', () => {
    open([], (sk) => { const ids = addRectangle(sk, [80, 40], [100, 50]); addConstraint(sk, { kind: 'length', entity: ids[0], value: 20 }); addConstraint(sk, { kind: 'length', entity: ids[1], value: 10 }) })
    drag([100, 50], [103.9982, 52.9857])
    line(1, [83.9982, 42.9857], [103.9982, 42.9857])
    line(3, [103.9982, 52.9857], [83.9982, 52.9857])
  })
})

describe('circles and arcs', () => {
  it('B1/D3 a free circle dragged by its rim keeps its centre; the radius goes to the hand', () => {
    open([{ kind: 'circle', c: [70, 10], r: 5 }])
    expect(drag([75, 10], [75, 15], true)).toBe(true)
    const e = piece<SketchCircle>(1)
    near(e.c, [70, 10])
    expect(Math.abs(e.r - Math.hypot(5, 5))).toBeLessThan(TOL)
  })
  it('B1 the same off the quadrants, the circle not selected first', () => {
    open([{ kind: 'circle', c: [10, 10], r: 5 }])
    expect(drag([10 + 5 * Math.SQRT1_2, 10 - 5 * Math.SQRT1_2], [16, 3], true)).toBe(true)
    const e = piece<SketchCircle>(1)
    near(e.c, [10, 10])
    expect(Math.abs(e.r - Math.hypot(6, 7))).toBeLessThan(TOL)
  })
  it('B2 a circle with a driving diameter does not move when its rim is dragged', () => {
    open([{ kind: 'circle', c: [40, 10], r: 5 }], c({ kind: 'diameter', entity: 1, value: 10 }))
    drag([40 + 5 * Math.SQRT1_2, 10 - 5 * Math.SQRT1_2], [44, 4], true)
    const e = piece<SketchCircle>(1)
    near(e.c, [40, 10])
    expect(Math.abs(e.r - 5)).toBeLessThan(1e-6)
    expect(d().error ?? null).toBeNull()
  })
  // Superseded 2026-12-01: QUICKSURFACE keeps the point the arc was drawn
  // through instead of the radius (reQuickSurfaceDrag, circles and arcs).
  it.skip('B3 a free arc dragged by an end keeps its other end and its radius; the centre moves', () => {
    open([{ kind: 'arc', c: [70, 0], r: 10, start: 0, sweep: Math.PI / 2 }])
    drag([70, 10], [68.0028, 10.9796])
    const e = piece<SketchArc>(1)
    near(e.c, [70.0718, 1.196])
    expect(Math.abs(e.r - 10)).toBeLessThan(TOL)
    near(arcEnd(e, 'a'), [80, 0])
  })
  it('B4 a free arc dragged by its middle keeps its ends and passes through the hand', () => {
    open([{ kind: 'arc', c: [0, 30], r: 10, start: 0, sweep: Math.PI / 2 }])
    drag([7.0711, 37.0711], [8.995, 38.995], true)
    const e = piece<SketchArc>(1)
    near(e.c, [3.8692, 33.8692])
    expect(Math.abs(e.r - 7.2496)).toBeLessThan(TOL)
  })
  it('B5 an arc with its radius dragged by an end: the same, the radius held', () => {
    open([{ kind: 'arc', c: [30, 30], r: 10, start: 0, sweep: Math.PI / 2 }], c({ kind: 'radius', entity: 1, value: 10 }))
    drag([30, 40], [27.9802, 40.9966])
    const e = piece<SketchArc>(1)
    near(e.c, [30.0745, 31.2184])
    near(arcEnd(e, 'a'), [40, 30])
  })
  it('B6 a line tangent at an arc’s end, dragged by its far end: the arc keeps centre and radius, the joint slides round it', () => {
    open([{ kind: 'arc', c: [70, 30], r: 10, start: 0, sweep: Math.PI / 2 }, { kind: 'line', a: [60, 40], b: [70, 40] }], all(c(join(2, 'b', 1, 'b')), c({ kind: 'tangent', a: 2, b: 1 })))
    drag([60, 40], [60.0113, 43.0107])
    const e = piece<SketchArc>(1)
    near(e.c, [70, 30])
    expect(Math.abs(e.r - 10)).toBeLessThan(TOL)
    near(arcEnd(e, 'a'), [80, 30])
    line(2, [60.0113, 43.0107], [72.5749, 39.6628])
  })
  it('C2 a line end held on a free circle, dragged off it: the circle keeps its centre and grows', () => {
    open([{ kind: 'circle', c: [50, 10], r: 10 }, { kind: 'line', a: [60, 10], b: [75, 10] }], c({ kind: 'pointOn', p: { entity: 2, at: 'a' }, on: { curve: 1 } }))
    drag([60, 10], [60, 14.0023])
    const e = piece<SketchCircle>(1)
    near(e.c, [50, 10])
    expect(Math.abs(e.r - 10.7712)).toBeLessThan(TOL)
    line(2, [60, 14.0023], [75, 10])
  })
  it('C5 concentric circles go together by a centre', () => {
    open([{ kind: 'circle', c: [90, 50], r: 5 }, { kind: 'circle', c: [90, 50], r: 8 }], c({ kind: 'concentric', a: 1, b: 2 }))
    drag([90, 50], [93.0135, 51.9669])
    near(piece<SketchCircle>(1).c, [93.0135, 51.9669])
    near(piece<SketchCircle>(2).c, [93.0135, 51.9669])
    expect(piece<SketchCircle>(2).r).toBeCloseTo(8, 6)
  })
  // OPEN: how SOLIDWORKS hands a drag on to the pieces a relation joins
  // is not yet pinned down well enough to build; recorded, failing.
  it.fails('OPEN D6 a line tangent to a free circle, dragged by an end: the line turns on its other end, the circle follows whole', () => {
    open([{ kind: 'circle', c: [90, 40], r: 5 }, { kind: 'line', a: [80, 45], b: [100, 45] }], c({ kind: 'tangent', a: 2, b: 1 }))
    drag([100, 45], [100, 48.0297])
    line(2, [80, 45], [100, 48.0297])
    const e = piece<SketchCircle>(1)
    near(e.c, [89.7841, 41.4251])
    expect(Math.abs(e.r - 5)).toBeLessThan(TOL)
  })
})
