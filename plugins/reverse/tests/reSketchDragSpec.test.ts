// SPDX-License-Identifier: AGPL-3.0-only
// The user's 25 sketch-drag behaviours (1.3.78 brief, illustrated), each as
// the store sees it: press, eight moves, release, as the mouse sends them.
// Numbers are the brief's. Where a SOLIDWORKS recording says otherwise the
// case is marked and kept out until it is demonstrated.
import { describe, expect, it } from 'vitest'
import { useReverse } from '../state/reStore'
import { addConstraint, addEntity, anchorPoint, emptySketch, type AnchorAt, type Sketch, type SketchEntity } from '../core/sketch'
import type { Vec2 } from '../../../src/core/flat/types'
import { XY } from './reKit'
import { SNAP_ALL } from '../core/snap'

const s = () => useReverse.getState()
const d = () => s().sketchDraft!
const piece = (id: number) => d().sketch.entities.find((e) => e.id === id)!
const line = (id: number) => piece(id) as Extract<SketchEntity, { kind: 'line' }>
const arc = (id: number) => piece(id) as Extract<SketchEntity, { kind: 'arc' }>
const circle = (id: number) => piece(id) as Extract<SketchEntity, { kind: 'circle' }>
const at = (id: number, where: AnchorAt) => anchorPoint(piece(id), where)
const len = (id: number) => Math.hypot(line(id).b[0] - line(id).a[0], line(id).b[1] - line(id).a[1])
const dir = (id: number) => Math.atan2(line(id).b[1] - line(id).a[1], line(id).b[0] - line(id).a[0])
const near = (p: Vec2, q: Vec2, tol = 1e-3) => expect(Math.hypot(p[0] - q[0], p[1] - q[1]), `${p} vs ${q}`).toBeLessThan(tol)

function open(sketch: Sketch) {
  useReverse.setState({ ...useReverse.getInitialState() }, true)
  useReverse.setState({ features: [{ id: 1, kind: 'sketch', name: 'Sketch(1)', plane: { kind: 'world', axis: 'z', offset: 0 }, frame: XY, sketch, visible: true }] as never, nextFeatureId: 2 })
  s().editSketch(1)
}
function drag(from: Vec2, to: Vec2, radius = 0.3) {
  const took = s().sketchDragStart(from, radius)
  if (took) {
    for (let i = 1; i <= 8; i++) s().sketchDrag([from[0] + (to[0] - from[0]) * i / 8, from[1] + (to[1] - from[1]) * i / 8], radius, {})
    s().sketchDragEnd()
  }
  return took
}
const added = (before: Sketch) => d().sketch.constraints.filter((c) => !before.constraints.some((b) => b.id === c.id))
/** A point held where it is: on both coordinate planes' lines. */
const pin = (sk: Sketch, entity: number, where: AnchorAt) => {
  addConstraint(sk, { kind: 'pointOn', p: { entity, at: where }, on: { datum: 'yz' } })
  addConstraint(sk, { kind: 'pointOn', p: { entity, at: where }, on: { datum: 'zx' } })
}
const noError = () => expect(d().error ?? null).toBeNull()

describe('1 line manipulation', () => {
  it('1 a line of fixed length with one end held turns about that end', () => {
    const sk = emptySketch()
    const l = addEntity(sk, { kind: 'line', a: [0, 0], b: [10, 0] })
    addConstraint(sk, { kind: 'length', entity: l, value: 10 })
    pin(sk, l, 'a')
    open(sk)
    drag([10, 0], [6, 9]); noError()
    near(at(l, 'a'), [0, 0], 1e-6)
    expect(len(l)).toBeCloseTo(10, 6)
    expect(dir(l)).toBeCloseTo(Math.atan2(9, 6), 3)
  })
  it('2 a horizontal line changes length and stays level', () => {
    const sk = emptySketch()
    const l = addEntity(sk, { kind: 'line', a: [0, 0], b: [10, 0] })
    addConstraint(sk, { kind: 'horizontal', entity: l })
    open(sk)
    drag([10, 0], [15, 0.5]); noError()
    near(at(l, 'b'), [15, 0.5])
    expect(line(l).a[1]).toBeCloseTo(line(l).b[1], 9)
    expect(line(l).a[0]).toBeCloseTo(0, 6)
  })
  it('3 a line taken by its midpoint moves whole: both ends go, the length stays', () => {
    const sk = emptySketch()
    const l = addEntity(sk, { kind: 'line', a: [0, 0], b: [20, 0] })
    open(sk)
    drag([10, 0], [13, 4]); noError()
    expect(len(l)).toBeCloseTo(20, 6)
    expect(line(l).a[1]).toBeCloseTo(4, 3)
    expect(line(l).b[1]).toBeCloseTo(4, 3)
  })
  it('4 a square corner dragged: both lines follow, joined, still square', () => {
    const sk = emptySketch()
    const h = addEntity(sk, { kind: 'line', a: [0, 0], b: [10, 0] })
    const v = addEntity(sk, { kind: 'line', a: [10, 0], b: [10, 10] })
    addConstraint(sk, { kind: 'coincident', p: { entity: h, at: 'b' }, q: { entity: v, at: 'a' } })
    addConstraint(sk, { kind: 'horizontal', entity: h })
    addConstraint(sk, { kind: 'vertical', entity: v })
    open(sk)
    drag([10, 0], [14, 1]); noError()
    near(at(h, 'b'), [14, 1]); near(at(v, 'a'), [14, 1])
    expect(line(h).a[1]).toBeCloseTo(line(h).b[1], 9)
    expect(line(v).a[0]).toBeCloseTo(line(v).b[0], 9)
  })
  it('5 parallel lines: turning one turns the other, lengths free', () => {
    const sk = emptySketch()
    const l1 = addEntity(sk, { kind: 'line', a: [0, 10], b: [20, 10] })
    const l2 = addEntity(sk, { kind: 'line', a: [0, 0], b: [15, 0] })
    addConstraint(sk, { kind: 'parallel', a: l1, b: l2 })
    open(sk)
    drag([20, 10], [20, 14]); noError()
    near(at(l1, 'b'), [20, 14])
    expect(Math.abs(dir(l1))).toBeGreaterThan(0.1)
    expect(Math.sin(dir(l1) - dir(l2))).toBeCloseTo(0, 6)
  })
  it('6 equal lengths: lengthening one lengthens the other (SOLIDWORKS D5 slid the line instead; awaiting a demonstration)', () => {
    const sk = emptySketch()
    const top = addEntity(sk, { kind: 'line', a: [0, 10], b: [10, 10] })
    const bottom = addEntity(sk, { kind: 'line', a: [0, 0], b: [10, 0] })
    addConstraint(sk, { kind: 'equal', a: top, b: bottom })
    open(sk)
    drag([10, 10], [14, 10]); noError()
    expect(len(top)).toBeCloseTo(len(bottom), 6)
    // Open question for the user (SOLIDWORKS demonstration): whether the
    // partner stretches from both ends, as here, or one end as a free end does.
  })
})

describe('2 snapping and connecting', () => {
  it('7 an end dropped on another end joins them, and they stay joined after', () => {
    const sk = emptySketch()
    const l1 = addEntity(sk, { kind: 'line', a: [0, 0], b: [10, 10] })
    const l2 = addEntity(sk, { kind: 'line', a: [10.4, 9.7], b: [20, 0] })
    open(sk)
    const before = structuredClone(d().sketch)
    drag([10.4, 9.7], [10, 10]); noError()
    expect(added(before)).toEqual([expect.objectContaining({ kind: 'coincident' })])
    drag([10, 10], [11, 13]); noError()
    near(at(l1, 'b'), [11, 13]); near(at(l2, 'a'), [11, 13])
  })
  it('8 an end dropped on a midpoint holds there, following the midpoint when the line changes', () => {
    const sk = emptySketch()
    const base = addEntity(sk, { kind: 'line', a: [0, 0], b: [20, 0] })
    const l = addEntity(sk, { kind: 'line', a: [3, 12], b: [9.8, 0.4] })
    open(sk)
    const before = structuredClone(d().sketch)
    drag([9.8, 0.4], [10, 0]); noError()
    near(at(l, 'b'), [10, 0], 1e-6)
    // Held to the middle by a coincidence with the line's centre: the
    // midpoint relation, one and no more.
    expect(added(before)).toEqual([expect.objectContaining({ kind: 'coincident', q: expect.objectContaining({ at: 'center' }) })])
    drag([20, 0], [30, 0]); noError()
    near(at(l, 'b'), at(base, 'center'))
  })
  it('9 an end held on a line slides along it and cannot leave it', () => {
    const sk = emptySketch()
    const base = addEntity(sk, { kind: 'line', a: [0, 0], b: [30, 0] })
    const l = addEntity(sk, { kind: 'line', a: [5, 12], b: [10, 0] })
    addConstraint(sk, { kind: 'pointOn', p: { entity: l, at: 'b' }, on: { line: base } })
    open(sk)
    drag([10, 0], [18, 0.2]); noError()
    expect(line(l).b[1]).toBeCloseTo(0, 6)
    expect(line(l).b[0]).toBeCloseTo(18, 2)
  })
  it('10 an end dropped near a quadrant lands on the quadrant exactly', () => {
    const sk = emptySketch()
    const c = addEntity(sk, { kind: 'circle', c: [0, 0], r: 5 })
    const l = addEntity(sk, { kind: 'line', a: [-10, 9], b: [0.15, 5.4] })
    open(sk)
    const before = structuredClone(d().sketch)
    // With Quad switched on in the snap bar (off by default, as before).
    expect(s().sketchDragStart([0.15, 5.4], 0.3)).toBe(true)
    for (let i = 1; i <= 8; i++) s().sketchDrag([0.15 - 0.05 * i / 8, 5.4 - 0.3 * i / 8], 0.3, { allow: { ...SNAP_ALL, quadrant: true } })
    s().sketchDragEnd(); noError()
    near(at(l, 'b'), [circle(c).c[0], circle(c).c[1] + circle(c).r], 1e-6)
    expect(added(before)).toEqual([expect.objectContaining({ kind: 'coincident', q: expect.objectContaining({ entity: c, at: 'q1' }) })])
  })
  it('11 a fixed-length line with a held end cannot reach: the length stays, the snap is not made', () => {
    const sk = emptySketch()
    const l = addEntity(sk, { kind: 'line', a: [0, 0], b: [50, 0] })
    addConstraint(sk, { kind: 'length', entity: l, value: 50 })
    pin(sk, l, 'a')
    const t = addEntity(sk, { kind: 'line', a: [60, 0], b: [60, 20] })
    open(sk)
    const before = structuredClone(d().sketch)
    drag([50, 0], [60, 0])
    expect(len(l)).toBeCloseTo(50, 6)
    expect(added(before).filter((c) => c.kind === 'coincident')).toEqual([])
    expect(line(t).a).toEqual([60, 0])
  })
})

describe('3 arcs and circles', () => {
  it('12 a circle with its centre held: the rim changes the radius only', () => {
    const sk = emptySketch()
    const c = addEntity(sk, { kind: 'circle', c: [0, 0], r: 5 })
    pin(sk, c, 'center')
    open(sk)
    drag([5, 0], [8, 0]); noError()
    near(circle(c).c, [0, 0], 1e-6)
    expect(circle(c).r).toBeCloseTo(8, 3)
  })
  it('13 a circle with a radius moves by its centre; the radius stays', () => {
    const sk = emptySketch()
    const c = addEntity(sk, { kind: 'circle', c: [0, 0], r: 10 })
    addConstraint(sk, { kind: 'radius', entity: c, value: 10 })
    open(sk)
    drag([0, 0], [6, 4]); noError()
    near(circle(c).c, [6, 4])
    expect(circle(c).r).toBeCloseTo(10, 6)
  })
  it('14 an arc between two held ends bends: the ends stay', () => {
    const sk = emptySketch()
    const a = addEntity(sk, { kind: 'arc', c: [0, 0], r: 10, start: 0, sweep: Math.PI })
    // Its ends on two fixed points.
    const p1 = addEntity(sk, { kind: 'point', p: [10, 0], fixed: true } as never)
    const p2 = addEntity(sk, { kind: 'point', p: [-10, 0], fixed: true } as never)
    addConstraint(sk, { kind: 'coincident', p: { entity: a, at: 'a' }, q: { entity: p1, at: 'center' } })
    addConstraint(sk, { kind: 'coincident', p: { entity: a, at: 'b' }, q: { entity: p2, at: 'center' } })
    open(sk)
    drag(at(a, 'p0'), [0, 14]); noError()
    near(at(a, 'a'), [10, 0], 1e-6); near(at(a, 'b'), [-10, 0], 1e-6)
    near(at(a, 'p0'), [0, 14])
  })
  it('15 an arc with centre and radius held: an end runs round, the rest stays', () => {
    const sk = emptySketch()
    const a = addEntity(sk, { kind: 'arc', c: [0, 0], r: 10, start: 0, sweep: Math.PI / 2 })
    pin(sk, a, 'center')
    addConstraint(sk, { kind: 'radius', entity: a, value: 10 })
    open(sk)
    drag([0, 10], [-8, 8]); noError()
    near(arc(a).c, [0, 0], 1e-6)
    expect(arc(a).r).toBeCloseTo(10, 6)
    near(at(a, 'b'), [-10 / Math.SQRT2, 10 / Math.SQRT2])
  })
  it('16 a tangent arc on a line changes radius; the joint stays smooth and closed', () => {
    const sk = emptySketch()
    const l = addEntity(sk, { kind: 'line', a: [0, 0], b: [10, 0] })
    const a = addEntity(sk, { kind: 'arc', c: [10, 5], r: 5, start: -Math.PI / 2, sweep: Math.PI / 2 })
    addConstraint(sk, { kind: 'coincident', p: { entity: l, at: 'b' }, q: { entity: a, at: 'a' } })
    addConstraint(sk, { kind: 'tangent', a: l, b: a })
    addConstraint(sk, { kind: 'horizontal', entity: l })
    open(sk)
    drag([15, 5], [18, 8]); noError()
    near(at(l, 'b'), at(a, 'a'), 1e-6)
    expect(arc(a).c[0]).toBeCloseTo(line(l).b[0], 6)
    expect(arc(a).c[1] - line(l).b[1]).toBeCloseTo(arc(a).r, 6)
    expect(Math.abs(arc(a).r - 5)).toBeGreaterThan(0.1)
  })
  it('17 concentric circles: moving one centre moves both; radii stay', () => {
    const sk = emptySketch()
    const c1 = addEntity(sk, { kind: 'circle', c: [0, 0], r: 10 })
    const c2 = addEntity(sk, { kind: 'circle', c: [0, 0], r: 4 })
    addConstraint(sk, { kind: 'concentric', a: c1, b: c2 })
    open(sk)
    drag([0, 0], [5, 3]); noError()
    near(circle(c1).c, [5, 3]); near(circle(c2).c, [5, 3])
    expect(circle(c1).r).toBeCloseTo(10, 6); expect(circle(c2).r).toBeCloseTo(4, 6)
  })
  it('18 equal radii: one rim changes both radii; the centres stay', () => {
    const sk = emptySketch()
    const c1 = addEntity(sk, { kind: 'circle', c: [0, 0], r: 5 })
    const c2 = addEntity(sk, { kind: 'circle', c: [20, 0], r: 5 })
    addConstraint(sk, { kind: 'equal', a: c1, b: c2 })
    open(sk)
    drag([5, 0], [7, 0]); noError()
    expect(circle(c1).r).toBeCloseTo(7, 3)
    expect(circle(c2).r).toBeCloseTo(circle(c1).r, 6)
    near(circle(c1).c, [0, 0]); near(circle(c2).c, [20, 0])
  })
})

describe('4 connected sketches', () => {
  it('19 mirrored ends: dragging one moves its mirror', () => {
    const sk = emptySketch()
    const axis = addEntity(sk, { kind: 'line', a: [0, -5], b: [0, 20], construction: true } as never)
    addConstraint(sk, { kind: 'vertical', entity: axis })
    pin(sk, axis, 'a')
    const left = addEntity(sk, { kind: 'line', a: [-6, 0], b: [-3, 12] })
    const right = addEntity(sk, { kind: 'line', a: [6, 0], b: [3, 12] })
    addConstraint(sk, { kind: 'symmetric', p: { entity: left, at: 'b' }, q: { entity: right, at: 'b' }, about: { line: axis } })
    addConstraint(sk, { kind: 'symmetric', p: { entity: left, at: 'a' }, q: { entity: right, at: 'a' }, about: { line: axis } })
    open(sk)
    drag([-3, 12], [-5, 15]); noError()
    near(at(left, 'b'), [-5, 15]); near(at(right, 'b'), [5, 15])
  })
  it('20 a closed triangle reshaped by a corner stays closed', () => {
    const sk = emptySketch()
    const p: Vec2[] = [[0, 0], [20, 0], [10, 15]]
    const ids = p.map((q, i) => addEntity(sk, { kind: 'line', a: q, b: p[(i + 1) % 3] }))
    ids.forEach((id, i) => addConstraint(sk, { kind: 'coincident', p: { entity: id, at: 'b' }, q: { entity: ids[(i + 1) % 3], at: 'a' } }))
    open(sk)
    drag([10, 15], [13, 18]); noError()
    ids.forEach((id, i) => near(at(id, 'b'), at(ids[(i + 1) % 3], 'a'), 1e-6))
    near(at(ids[1], 'b'), [13, 18])
    near(at(ids[0], 'a'), [0, 0]); near(at(ids[0], 'b'), [20, 0])
  })
  it('22 a fully defined sketch does not move, its dimensions unchanged, and says why', () => {
    const sk = emptySketch()
    const l = addEntity(sk, { kind: 'line', a: [0, 0], b: [10, 0] })
    pin(sk, l, 'a')
    addConstraint(sk, { kind: 'horizontal', entity: l })
    addConstraint(sk, { kind: 'length', entity: l, value: 10 })
    open(sk)
    const before = structuredClone(d().sketch)
    const took = drag([10, 0], [14, 3])
    expect(took).toBe(true)
    near(at(l, 'a'), [0, 0], 1e-9); near(at(l, 'b'), [10, 0], 1e-9)
    expect(d().sketch.constraints).toEqual(before.constraints)
    expect(d().error).toMatch(/fully defined/)
  })
})

describe('5 extracted pieces', () => {
  const pts = (a: Vec2, b: Vec2, n = 30) => Array.from({ length: n }, (_, i) => [a[0] + (b[0] - a[0]) * (i + 0.5) / n, a[1] + (b[1] - a[1]) * (i + 0.5) / n + 0.01 * Math.sin(i * 2.3)] as Vec2)
  it('23 an extracted line’s end moves, and the change is kept through a reopen', () => {
    const sk = emptySketch()
    const l = addEntity(sk, { kind: 'line', a: [0, 0], b: [20, 5], points: pts([0, 0], [20, 5]), scatter: 0.01 })
    open(sk)
    drag([20, 5], [20, 8]); noError()
    near(at(l, 'b'), [20, 8])
    const id = s().commitSketch()!
    s().editSketch(id)
    near(at(l, 'b'), [20, 8], 1e-6)
  })
  it('24 an extracted arc bends by its middle, its ends staying', () => {
    const sk = emptySketch()
    const arcPts = Array.from({ length: 30 }, (_, i) => { const t = Math.PI * (i + 0.5) / 30; return [10 * Math.cos(t), 10 * Math.sin(t)] as Vec2 })
    const a = addEntity(sk, { kind: 'arc', c: [0, 0], r: 10, start: 0, sweep: Math.PI, points: arcPts, scatter: 0.01 } as never)
    open(sk)
    drag(at(a, 'p0'), [0, 12]); noError()
    near(at(a, 'a'), [10, 0]); near(at(a, 'b'), [-10, 0])
    near(at(a, 'p0'), [0, 12])
  })
  it('25 two extracted lines are joined by a drag, and edit on as one', () => {
    const sk = emptySketch()
    const l1 = addEntity(sk, { kind: 'line', a: [0, 0], b: [10, 10], points: pts([0, 0], [10, 10]), scatter: 0.01 })
    const l2 = addEntity(sk, { kind: 'line', a: [10.3, 9.8], b: [20, 0], points: pts([10.3, 9.8], [20, 0]), scatter: 0.01 })
    open(sk)
    drag([10.3, 9.8], [10, 10]); noError()
    near(at(l2, 'a'), at(l1, 'b'), 1e-6)
    drag([10, 10], [10, 12]); noError()
    near(at(l1, 'b'), [10, 12]); near(at(l2, 'a'), [10, 12])
  })
})
