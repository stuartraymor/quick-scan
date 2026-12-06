// SPDX-License-Identifier: AGPL-3.0-only
// Sketch drags and relations against QUICKSURFACE Pro 8.0.128, observed by
// hand on 2026-12-01 (QUICKSURFACE is the acceptance standard for 2D Sketch
// behaviour). Coordinates are the drawn screen points scaled to mm
// (0.0795 mm per pixel, y up); the shapes are QUICKSURFACE's own drawings.
import { beforeEach, describe, expect, it } from 'vitest'
import { useReverse } from '../state/reStore'
import { pointInHand, sketchDragGuide } from '../state/reSketchSlice'
import { addConstraint, addRectangle, fixId, type ConstraintInput, type Sketch, type SketchArc, type SketchCircle, type SketchLine } from '../core/sketch'
import type { Vec2 } from '../../../src/core/flat/types'
import { XY } from './reKit'
import { ALIGN_GUIDE_ORDER, alignGuideStrokes } from '../app/useSketchSceneSync'
import { SKETCH_LINE } from '../viewer/sketchPalette'

const s = () => useReverse.getState(), d = () => s().sketchDraft!
type Seed = NonNullable<Parameters<ReturnType<typeof s>['startSketch']>[2]>
const K = 0.0795
const P = (x: number, y: number): Vec2 => [x * K, -y * K]

beforeEach(() => {
  s().sketchDragEnd()
  useReverse.setState({ features: [], nextFeatureId: 1, nextOfKind: {}, results: {}, bodies: [], sketchDraft: null, past: [], future: [], selection: null, gripField: null, buildVersion: 0 })
})

function open(seed: Seed, build: (sk: Sketch) => void = () => {}) {
  s().startSketch({ kind: 'world', axis: 'z', offset: 0 }, XY, seed)
  build(d().sketch)
  s().solveNow()
}
function drag(from: Vec2, to: Vec2, body = false, steps = 12, snap = body) {
  expect(s().sketchDragStart(from, 0.3)).toBe(true)
  for (let i = 1; i <= steps; i++) s().sketchDrag([from[0] + ((to[0] - from[0]) * i) / steps, from[1] + ((to[1] - from[1]) * i) / steps], 0.3, snap ? {} : { off: true })
  s().sketchDragEnd()
}
const lines = () => d().sketch.entities.filter((e) => e.kind === 'line') as SketchLine[]
const near = (p: Vec2, q: Vec2, tol = 0.02) => expect(Math.hypot(p[0] - q[0], p[1] - q[1]), `(${p}) vs (${q})`).toBeLessThan(tol)
const join = (p: number, q: number): ConstraintInput => ({ kind: 'coincident', p: { entity: p, at: 'b' }, q: { entity: q, at: 'a' } })
function ring(pts: Vec2[]): Seed { return pts.map((a, i) => ({ kind: 'line' as const, a, b: pts[(i + 1) % pts.length] })) }
const closeRing = (n: number) => (sk: Sketch) => { for (let i = 1; i <= n; i++) addConstraint(sk, join(i, (i % n) + 1)) }

// The hexagon as QUICKSURFACE held it after Make Horizontal on the bottom.
const HEX = [P(600, 519), P(900, 519), P(980, 379), P(880, 250), P(620, 268), P(540, 378)]

describe('QUICKSURFACE hexagon, closed, bottom Horizontal, a horizontal distance across the top', () => {
  const build = (sk: Sketch) => {
    closeRing(6)(sk)
    addConstraint(sk, { kind: 'horizontal', entity: 1 })
    addConstraint(sk, { kind: 'distance', p: { entity: 4, at: 'b' }, q: { entity: 4, at: 'a' }, value: 260 * K, axis: 'x' })
  }
  it('a free corner dragged: only that corner moves, every other corner stays', () => {
    open(ring(HEX), build)
    const before = lines().map((l) => l.a)
    const to = P(1040, 430)
    drag(HEX[2], to)
    const after = lines().map((l) => l.a)
    near(after[2], to)
    for (const i of [0, 1, 3, 4, 5]) near(after[i], before[i])
    // still closed
    const ls = lines()
    for (let i = 0; i < 6; i++) near(ls[i].b, ls[(i + 1) % 6].a, 1e-6)
  })
  it('a dimensioned corner dragged: its partner slides along the dimension axis only, the rest stay', () => {
    open(ring(HEX), build)
    const before = lines().map((l) => l.a)
    const to = P(654, 222)
    drag(HEX[4], to)
    const after = lines().map((l) => l.a)
    near(after[4], to)
    near(after[3], [before[3][0] + (to[0] - before[4][0]), before[3][1]])
    for (const i of [0, 1, 2, 5]) near(after[i], before[i])
  })
  it('the Horizontal bottom dragged by its body: it moves square to itself, its ends slide along the side lines', () => {
    open(ring(HEX), build)
    const before = lines().map((l) => l.a)
    drag(P(820, 519), P(850, 560), true)
    const after = lines().map((l) => l.a)
    const dy = -41 * K
    // left end along side 6 (P6→P1), right end along side 2 (P3→P2)
    const along = (from: Vec2, dir: Vec2): Vec2 => [from[0] + (dir[0] / dir[1]) * dy, from[1] + dy]
    near(after[0], along(before[0], [before[0][0] - before[5][0], before[0][1] - before[5][1]]), 0.05)
    near(after[1], along(before[1], [before[1][0] - before[2][0], before[1][1] - before[2][1]]), 0.05)
    for (const i of [2, 3, 4, 5]) near(after[i], before[i])
  })
})

describe('QUICKSURFACE relation placement on the hexagon', () => {
  const pick = (...ids: number[]) => useReverse.setState({ sketchDraft: { ...d(), selection: ids } })
  it('Make Horizontal keeps the second end and brings the first level with it', () => {
    open(ring([P(600, 500), P(900, 520), P(980, 379), P(880, 250), P(620, 268), P(540, 378)]), closeRing(6))
    pick(1)
    s().addRelation('horizontal')
    const l = lines()[0]
    near(l.a, P(600, 520), 0.05)
    near(l.b, P(900, 520), 0.05)
  })
  it('Make Parallel turns the second line about its middle', () => {
    open(ring(HEX), (sk) => { closeRing(6)(sk); addConstraint(sk, { kind: 'horizontal', entity: 1 }) })
    pick(4, 1)
    s().addRelation('parallel')
    const top = lines()[3]
    near(top.a, P(880, 259), 0.05)
    near(top.b, P(620, 259), 0.05)
  })
})

describe('QUICKSURFACE hexagon with a 3 mm Fixed Size Fillet at the bottom right', () => {
  const r = 3, C: Vec2 = [877 * K, -519 * K + r]
  const t0 = -Math.PI / 2, n = Math.hypot(80, 140), t1 = Math.atan2(-80 / n, 140 / n)
  const at = (t: number): Vec2 => [C[0] + r * Math.cos(t), C[1] + r * Math.sin(t)]
  const seed: Seed = [
    { kind: 'line', a: P(600, 519), b: at(t0) },
    { kind: 'arc', c: C, r, start: t0, sweep: t1 - t0 },
    { kind: 'line', a: at(t1), b: P(980, 379) },
    { kind: 'line', a: P(980, 379), b: P(880, 260) },
    { kind: 'line', a: P(880, 260), b: P(620, 260) },
    { kind: 'line', a: P(620, 260), b: P(540, 378) },
    { kind: 'line', a: P(540, 378), b: P(600, 519) },
  ]
  const build = (sk: Sketch) => {
    const j = (p: number, pa: 'a' | 'b', q: number, qa: 'a' | 'b') => addConstraint(sk, { kind: 'coincident', p: { entity: p, at: pa }, q: { entity: q, at: qa } })
    j(1, 'b', 2, 'a'); j(2, 'b', 3, 'a'); j(3, 'b', 4, 'a'); j(4, 'b', 5, 'a'); j(5, 'b', 6, 'a'); j(6, 'b', 7, 'a'); j(7, 'b', 1, 'a')
    addConstraint(sk, { kind: 'tangent', a: 1, b: 2 }); addConstraint(sk, { kind: 'tangent', a: 3, b: 2 })
    addConstraint(sk, { kind: 'horizontal', entity: 1 })
    addConstraint(sk, { kind: 'parallel', a: 5, b: 1 })
    addConstraint(sk, { kind: 'distance', p: { entity: 5, at: 'b' }, q: { entity: 5, at: 'a' }, value: 260 * K, axis: 'x' })
    addConstraint(sk, { kind: 'radius', entity: 2, value: r })
  }
  it('the corner on the tangent side dragged: the fillet keeps centre and radius, its end slides round', () => {
    open(seed, build)
    const before = d().sketch.entities.map((e) => JSON.parse(JSON.stringify(e)))
    const to = P(1030, 420)
    drag(P(980, 379), to)
    const ents = d().sketch.entities
    const arc = ents.find((e) => e.kind === 'arc') as any
    const ls = lines()
    near(ls[1].b, to)
    near(arc.c, C)
    expect(Math.abs(arc.r - r)).toBeLessThan(1e-3)
    near(ls[0].a, before[0].a); near(ls[0].b, before[0].b)
    for (const i of [3, 4, 5]) { near(ls[i].a, before[i + 1].a); near(ls[i].b, before[i + 1].b) }
  })
  it('the bottom dragged by its body: the fillet rides down whole, the side beyond it turns about its far corner', () => {
    open(seed, build)
    drag(P(800, 519), P(808, 550), true)
    const arc = d().sketch.entities.find((e) => e.kind === 'arc') as any
    const ls = lines()
    near(ls[0].a, P(613, 550), 0.1)
    near(arc.c, [C[0], C[1] - 31 * K], 0.1)
    expect(Math.abs(arc.r - r)).toBeLessThan(1e-3)
    // QUICKSURFACE read (974-975, 373-377) beside its glyph: within 0.6 mm, unresolved finer
    near(ls[1].b, P(975, 375), 0.6)
    near(ls[2].b, P(880, 260))
  })
  it('the top width typed from 20.66 to 25 mm: both top corners move out equally, nothing else moves', () => {
    open(seed, build)
    const before = lines().map((l) => [l.a, l.b])
    const dim = d().sketch.constraints.find((c) => c.kind === 'distance')!
    s().setDimensionValue(dim.id, 25)
    const ls = lines()
    near(ls[3].a, P(907, 260), 0.1)
    near(ls[3].b, P(593, 260), 0.1)
    near(ls[1].b, before[1][1]); near(ls[4].b, before[4][1]); near(ls[0].a, before[0][0])
  })
  // QUICKSURFACE (checked again 2026-12-01, five presses): the fillet pressed
  // on its body does not move; the press only selects it. Pressed near the
  // end it shares with the side (the first reading, 9 px from it), the press
  // takes that end: it goes to the hand, the side turns about its far corner
  // through it, and the fillet, tangent to both, settles where that puts it.
  it('the 3 mm fillet pressed on its body, away from its ends: it does not move', () => {
    open(seed, build)
    const before = JSON.stringify(d().sketch.entities)
    expect(s().sketchDragStart(at((t0 + t1) / 2), 0.3)).toBe(false)
    expect(d().error ?? null).toBeNull()
    expect(JSON.stringify(d().sketch.entities)).toBe(before)
  })
  it('the 3 mm fillet pressed near the end it shares with the side: that end goes to the hand, the side turns through it', () => {
    open(seed, build)
    const before = lines().map((l) => [l.a, l.b])
    drag(P(904, 507), P(922, 530))
    const arc = d().sketch.entities.find((e) => e.kind === 'arc') as any
    const ls = lines()
    expect(Math.abs(arc.r - r)).toBeLessThan(1e-3)
    near(ls[1].a, P(922, 530), 0.05)
    // QUICKSURFACE: centre (886, 516), the bottom down to 554, its left end
    // straight down, the far corners where they were
    near(arc.c, P(886, 516), 0.1)
    near(ls[0].a, P(600, 554), 0.1)
    near(ls[1].b, before[1][1]); near(ls[5].a, before[5][0])
  })
})

describe('QUICKSURFACE snapping while dragging', () => {
  it('a free line end dragged onto a profile corner joins it: the corner dragged after carries the line end', () => {
    open([...ring(HEX), { kind: 'line', a: P(330, 620), b: P(440, 660) }], closeRing(6))
    drag(P(440, 660), P(538, 381), false, 12, true)
    const free = () => d().sketch.entities.find((e) => e.id === 7) as SketchLine
    near(free().b, HEX[5], 1e-6)
    drag(HEX[5], P(520, 420))
    near(free().b, P(520, 420))
    near(free().a, P(330, 620))
  })
})

describe('QUICKSURFACE Fix on a corner point', () => {
  it('a side dragged by its body with one end fixed: it turns about that end, the other end takes the hand’s square offset along the bottom', () => {
    // In QUICKSURFACE the Fix was the free line's own end, which the hexagon
    // corner is joined to; a Fixed point on that line's end stands in.
    open([...ring(HEX), { kind: 'line', a: P(420, 560), b: HEX[5] }, { kind: 'point', p: HEX[5], fixed: true } as any], (sk) => {
      closeRing(6)(sk)
      addConstraint(sk, { kind: 'horizontal', entity: 1 })
      addConstraint(sk, { kind: 'coincident', p: { entity: 7, at: 'b' }, q: { entity: 6, at: 'a' } })
      addConstraint(sk, { kind: 'coincident', p: { entity: 7, at: 'b' }, q: { entity: 8, at: 'center' } })
    })
    drag(P(570, 449), P(600, 440), true)
    const ls = lines()
    near(ls[5].a, HEX[5], 1e-6)
    near(ls[5].b, P(634, 519), 0.15)
  })
})

describe('QUICKSURFACE square corner (Perpendicular L)', () => {
  // QUICKSURFACE keeps the corner and swings the other leg whole about it.
  it('the far end of one leg dragged: the corner stays, both legs turn about it, the other leg keeps its length', () => {
    open([{ kind: 'line', a: P(1100, 295), b: P(1255, 295) }, { kind: 'line', a: P(1255, 295), b: P(1255, 160) }], (sk) => {
      addConstraint(sk, join(1, 2))
      addConstraint(sk, { kind: 'perpendicular', a: 1, b: 2 })
    })
    drag(P(1100, 295), P(1112, 320))
    const [l1, l2] = lines()
    near(l1.a, P(1112, 320))
    near(l1.b, P(1255, 295), 0.05)
    near(l2.b, P(1231, 160.6), 0.15)
  })
})

// The second round (2026-12-01, later): QUICKSURFACE maximised, 0.0841 mm
// per pixel. The same L, read again in this view.
const K2 = 0.0841
const Q = (x: number, y: number): Vec2 => [x * K2, -y * K2]
const L2 = () => open([{ kind: 'line', a: Q(1092.6, 326), b: Q(1228.1, 301.8) }, { kind: 'line', a: Q(1228.1, 301.8), b: Q(1205.4, 175.6) }], (sk) => {
  addConstraint(sk, join(1, 2))
  addConstraint(sk, { kind: 'perpendicular', a: 1, b: 2 })
})
const dist = (p: Vec2, q: Vec2) => Math.hypot(p[0] - q[0], p[1] - q[1])

describe('QUICKSURFACE: a line dragged by an end turns about its other end', () => {
  it('the L swung far by its free end: the corner stays, the other leg swings whole about it', () => {
    L2()
    const [a0, b0] = lines().map((l) => [l.a, l.b])
    const len = dist(b0[0], b0[1])
    drag(Q(1092.6, 326), Q(1110, 400))
    const [l1, l2] = lines()
    near(l1.a, Q(1110, 400))
    near(l1.b, a0[1], 0.02)
    expect(Math.abs(dist(l2.a, l2.b) - len)).toBeLessThan(0.05)
    near(l2.b, Q(1144.6, 200.2), 0.35)
  })
  it('the L dragged by its corner: both far ends stay, the corner goes only as near the hand as the square lets it', () => {
    L2()
    const [a0, b0] = lines().map((l) => [l.a, l.b])
    drag(Q(1228.1, 301.8), Q(1252, 330))
    const [l1, l2] = lines()
    near(l1.a, a0[0], 0.02)
    near(l2.b, b0[1], 0.02)
    near(l1.b, Q(1225.5, 306.8), 0.25)
  })
  it('a corner of the Horizontal bottom dragged down: the bottom stays level, the corner follows the hand across only', () => {
    // The filleted hexagon above, dragged 11.1 px left and 31.4 px down in this view.
    const r = 3, C: Vec2 = [877 * K, -519 * K + r]
    const t0 = -Math.PI / 2, n = Math.hypot(80, 140), t1 = Math.atan2(-80 / n, 140 / n)
    const at = (t: number): Vec2 => [C[0] + r * Math.cos(t), C[1] + r * Math.sin(t)]
    open([
      { kind: 'line', a: P(600, 519), b: at(t0) },
      { kind: 'arc', c: C, r, start: t0, sweep: t1 - t0 },
      { kind: 'line', a: at(t1), b: P(980, 379) },
      { kind: 'line', a: P(980, 379), b: P(880, 260) },
      { kind: 'line', a: P(880, 260), b: P(620, 260) },
      { kind: 'line', a: P(620, 260), b: P(540, 378) },
      { kind: 'line', a: P(540, 378), b: P(600, 519) },
    ], (sk) => {
      const j = (p: number, pa: 'a' | 'b', q: number, qa: 'a' | 'b') => addConstraint(sk, { kind: 'coincident', p: { entity: p, at: pa }, q: { entity: q, at: qa } })
      j(1, 'b', 2, 'a'); j(2, 'b', 3, 'a'); j(3, 'b', 4, 'a'); j(4, 'b', 5, 'a'); j(5, 'b', 6, 'a'); j(6, 'b', 7, 'a'); j(7, 'b', 1, 'a')
      addConstraint(sk, { kind: 'tangent', a: 1, b: 2 }); addConstraint(sk, { kind: 'tangent', a: 3, b: 2 })
      addConstraint(sk, { kind: 'horizontal', entity: 1 })
      addConstraint(sk, { kind: 'parallel', a: 5, b: 1 })
      addConstraint(sk, { kind: 'distance', p: { entity: 5, at: 'b' }, q: { entity: 5, at: 'a' }, value: 260 * K, axis: 'x' })
      addConstraint(sk, { kind: 'radius', entity: 2, value: r })
    })
    const before = d().sketch.entities.map((e) => JSON.parse(JSON.stringify(e)))
    const from = P(600, 519), to: Vec2 = [from[0] - 11.1 * K2, from[1] - 31.4 * K2]
    drag(from, to)
    const ls = lines()
    near(ls[0].a, [to[0], from[1]], 0.05)
    near(ls[0].b, before[0].b, 0.02)
    near(ls[5].a, before[6].a, 0.02)
  })
})

describe('QUICKSURFACE: lines whose direction is set, and Equal', () => {
  it('a lone Horizontal line dragged by an end: the line rises with the hand, its other end keeps its x', () => {
    open([{ kind: 'line', a: Q(1049.8, 475.4), b: Q(1250.2, 475.4) }], (sk) => { addConstraint(sk, { kind: 'horizontal', entity: 1 }) })
    drag(Q(1250.2, 475.4), Q(1275, 420))
    const [l] = lines()
    near(l.b, Q(1275, 420))
    near(l.a, [Q(1049.8, 475.4)[0], Q(1275, 420)[1]])
  })
  it('two Equal lines, one end dragged out along its line: it turns about its other end, the partner grows about its middle', () => {
    open([{ kind: 'line', a: Q(1059.7, 599), b: Q(1221.1, 589.8) }, { kind: 'line', a: Q(1050.5, 698.5), b: Q(1210.4, 721.3) }], (sk) => { addConstraint(sk, { kind: 'equal', a: 1, b: 2 }) })
    const [, b0] = lines().map((l) => [l.a, l.b])
    const mid0: Vec2 = [(b0[0][0] + b0[1][0]) / 2, (b0[0][1] + b0[1][1]) / 2]
    drag(Q(1221.1, 589.8), Q(1261.6, 587.6))
    const [a, b] = lines()
    near(a.a, Q(1059.7, 599), 0.05)
    near(a.b, Q(1261.6, 587.6))
    near([(b.a[0] + b.b[0]) / 2, (b.a[1] + b.b[1]) / 2], mid0, 0.05)
    expect(Math.abs(dist(b.a, b.b) - dist(a.a, a.b))).toBeLessThan(1e-3)
    near(b.a, Q(1030.6, 695), 0.25); near(b.b, Q(1230.3, 724.1), 0.25)
  })
})

describe('QUICKSURFACE: a dimension across the dragged line', () => {
  const xdim = (sk: Sketch, id: number, v: number) => addConstraint(sk, { kind: 'distance', p: { entity: id, at: 'a' }, q: { entity: id, at: 'b' }, value: v, axis: 'x' })
  it('a lone line with a horizontal distance, an end dragged: the far end stays, the end keeps its offset and goes up only', () => {
    open([{ kind: 'line', a: Q(159.8, 559.3), b: Q(320.3, 519.8) }], (sk) => xdim(sk, 1, 13.5173))
    drag(Q(320.3, 519.8), Q(340, 480))
    const [l] = lines()
    near(l.a, Q(159.8, 559.3), 0.02)
    near(l.b, [Q(159.8, 0)[0] + 13.5173, Q(0, 480)[1]], 0.05)
  })
  it('the L with a horizontal distance from its free end to the corner, the free end dragged: the corner stays, the free end keeps its offset', () => {
    L2()
    addConstraint(d().sketch, { kind: 'distance', p: { entity: 1, at: 'a' }, q: { entity: 1, at: 'b' }, value: 11.4041, axis: 'x' })
    s().solveNow()
    const [a0] = lines().map((l) => [l.a, l.b])
    drag(a0[0], Q(1115, 380))
    const [l1, l2] = lines()
    near(l1.b, a0[1], 0.05)
    near(l1.a, [a0[1][0] - 11.4041, Q(0, 380)[1]], 0.05)
    near(l2.b, Q(1164.2, 189.2), 0.35)
  })
  it('a closed hexagon with a horizontal distance across its top, a top corner dragged: the other follows across, nothing else moves', () => {
    const H = [Q(499.4, 739.3), Q(700.4, 739.3), Q(759.8, 679.8), Q(699.7, 599.6), Q(519.6, 611), Q(460.2, 671.6)]
    open(ring(H), (sk) => { closeRing(6)(sk); addConstraint(sk, { kind: 'horizontal', entity: 1 }); addConstraint(sk, { kind: 'distance', p: { entity: 4, at: 'b' }, q: { entity: 4, at: 'a' }, value: 15.1949, axis: 'x' }) })
    const before = lines().map((l) => l.a)
    drag(before[4], Q(550, 571))
    const after = lines().map((l) => l.a)
    near(after[4], Q(550, 571), 0.05)
    near(after[3], [before[3][0] + (after[4][0] - before[4][0]), before[3][1]], 0.05)
    for (const i of [0, 1, 2, 5]) near(after[i], before[i], 0.02)
  })
  it('the filleted hexagon, its top Parallel to the bottom and dimensioned, a top corner dragged: the top slides whole with the hand', () => {
    // QUICKSURFACE moved both top corners by the hand's (21, -30) px; the far corners stayed.
    const r = 3, C: Vec2 = [877 * K, -519 * K + r]
    const t0 = -Math.PI / 2, n = Math.hypot(80, 140), t1 = Math.atan2(-80 / n, 140 / n)
    const at = (t: number): Vec2 => [C[0] + r * Math.cos(t), C[1] + r * Math.sin(t)]
    open([
      { kind: 'line', a: P(600, 519), b: at(t0) },
      { kind: 'arc', c: C, r, start: t0, sweep: t1 - t0 },
      { kind: 'line', a: at(t1), b: P(980, 379) },
      { kind: 'line', a: P(980, 379), b: P(880, 260) },
      { kind: 'line', a: P(880, 260), b: P(620, 260) },
      { kind: 'line', a: P(620, 260), b: P(540, 378) },
      { kind: 'line', a: P(540, 378), b: P(600, 519) },
    ], (sk) => {
      const j = (p: number, pa: 'a' | 'b', q: number, qa: 'a' | 'b') => addConstraint(sk, { kind: 'coincident', p: { entity: p, at: pa }, q: { entity: q, at: qa } })
      j(1, 'b', 2, 'a'); j(2, 'b', 3, 'a'); j(3, 'b', 4, 'a'); j(4, 'b', 5, 'a'); j(5, 'b', 6, 'a'); j(6, 'b', 7, 'a'); j(7, 'b', 1, 'a')
      addConstraint(sk, { kind: 'tangent', a: 1, b: 2 }); addConstraint(sk, { kind: 'tangent', a: 3, b: 2 })
      addConstraint(sk, { kind: 'horizontal', entity: 1 })
      addConstraint(sk, { kind: 'parallel', a: 5, b: 1 })
      addConstraint(sk, { kind: 'distance', p: { entity: 5, at: 'b' }, q: { entity: 5, at: 'a' }, value: 260 * K, axis: 'x' })
      addConstraint(sk, { kind: 'radius', entity: 2, value: r })
    })
    const before = lines().map((l) => [l.a, l.b])
    const dv: Vec2 = [21 * K2, 30 * K2]
    drag(P(620, 260), [P(620, 260)[0] + dv[0], P(620, 260)[1] + dv[1]])
    const ls = lines()
    near(ls[3].b, [before[3][1][0] + dv[0], before[3][1][1] + dv[1]], 0.05)
    near(ls[3].a, [before[3][0][0] + dv[0], before[3][0][1] + dv[1]], 0.05)
    near(ls[2].a, before[2][0], 0.02); near(ls[4].b, before[4][1], 0.02); near(ls[0].a, before[0][0], 0.02)
  })
  // Not copied (decided 2026-12-01): the same drag by the top-RIGHT corner
  // never reached the hand in QUICKSURFACE. In the first round the bottom-left
  // jumped; checked again on 2026-12-01, nothing moved at all. The left corner
  // slides the whole top, so Quick Scan treats the right corner the same way.
  it('the same top dragged by its right corner: it slides whole with the hand too (QUICKSURFACE freezes here: not copied)', () => {
    const r = 3, C: Vec2 = [877 * K, -519 * K + r]
    const t0 = -Math.PI / 2, n = Math.hypot(80, 140), t1 = Math.atan2(-80 / n, 140 / n)
    const at = (t: number): Vec2 => [C[0] + r * Math.cos(t), C[1] + r * Math.sin(t)]
    open([
      { kind: 'line', a: P(600, 519), b: at(t0) },
      { kind: 'arc', c: C, r, start: t0, sweep: t1 - t0 },
      { kind: 'line', a: at(t1), b: P(980, 379) },
      { kind: 'line', a: P(980, 379), b: P(880, 260) },
      { kind: 'line', a: P(880, 260), b: P(620, 260) },
      { kind: 'line', a: P(620, 260), b: P(540, 378) },
      { kind: 'line', a: P(540, 378), b: P(600, 519) },
    ], (sk) => {
      const j = (p: number, pa: 'a' | 'b', q: number, qa: 'a' | 'b') => addConstraint(sk, { kind: 'coincident', p: { entity: p, at: pa }, q: { entity: q, at: qa } })
      j(1, 'b', 2, 'a'); j(2, 'b', 3, 'a'); j(3, 'b', 4, 'a'); j(4, 'b', 5, 'a'); j(5, 'b', 6, 'a'); j(6, 'b', 7, 'a'); j(7, 'b', 1, 'a')
      addConstraint(sk, { kind: 'tangent', a: 1, b: 2 }); addConstraint(sk, { kind: 'tangent', a: 3, b: 2 })
      addConstraint(sk, { kind: 'horizontal', entity: 1 })
      addConstraint(sk, { kind: 'parallel', a: 5, b: 1 })
      addConstraint(sk, { kind: 'distance', p: { entity: 5, at: 'b' }, q: { entity: 5, at: 'a' }, value: 260 * K, axis: 'x' })
      addConstraint(sk, { kind: 'radius', entity: 2, value: r })
    })
    const before = lines().map((l) => [l.a, l.b])
    const dv: Vec2 = [21 * K2, 30 * K2]
    drag(P(880, 260), [P(880, 260)[0] + dv[0], P(880, 260)[1] + dv[1]])
    const ls = lines()
    near(ls[3].b, [before[3][1][0] + dv[0], before[3][1][1] + dv[1]], 0.05)
    near(ls[3].a, [before[3][0][0] + dv[0], before[3][0][1] + dv[1]], 0.05)
    near(ls[2].a, before[2][0], 0.02); near(ls[4].b, before[4][1], 0.02); near(ls[0].a, before[0][0], 0.02)
  })
})

describe('QUICKSURFACE: a lone line with its length', () => {
  it('an end dragged off the line: the far end follows the hand straight in, the length kept', () => {
    open([{ kind: 'line', a: Q(380, 240), b: Q(500, 120) }], (sk) => { addConstraint(sk, { kind: 'length', entity: 1, value: 14.3033 }) })
    drag(Q(500, 120), Q(530, 140))
    const [l] = lines()
    near(l.b, Q(530, 140))
    near(l.a, Q(388.3, 233.4), 0.1)
  })
})

describe('QUICKSURFACE: circles and arcs on their own', () => {
  const round = <T,>() => d().sketch.entities[0] as T
  const arcEnd = (e: SketchArc, end: 'a' | 'b'): Vec2 => { const t = end === 'a' ? e.start : e.start + e.sweep; return [e.c[0] + e.r * Math.cos(t), e.c[1] + e.r * Math.sin(t)] }
  // The arc drawn by three clicks: ends (829.2, 738.8) and (990, 738.8), through (909.6, 669.8).
  const ARC = () => {
    const a = Q(829.2, 738.8), b = Q(990, 738.8), m = Q(909.6, 669.8)
    const cx = (a[0] + b[0]) / 2
    const cy = m[1] - ((m[1] - a[1]) ** 2 + (a[0] - cx) ** 2) / (2 * (m[1] - a[1]))
    const c: Vec2 = [cx, cy]
    const r = m[1] - cy, t0 = Math.atan2(b[1] - cy, b[0] - cx), t1 = Math.atan2(a[1] - cy, a[0] - cx)
    open([{ kind: 'arc', c, r, start: t0, sweep: t1 - t0 }])
  }
  it('a free circle’s rim dragged: it grows about its centre', () => {
    open([{ kind: 'circle', c: Q(1350, 250), r: 50 * K2 }])
    drag(Q(1385.4, 214.6), Q(1405, 200))
    const c = round<SketchCircle>()
    near(c.c, Q(1350, 250), 0.02)
    expect(Math.abs(c.r - dist(Q(1350, 250), Q(1405, 200)))).toBeLessThan(0.05)
  })
  it('a free circle’s centre dragged: it moves whole', () => {
    open([{ kind: 'circle', c: Q(1350, 250), r: 50 * K2 }])
    drag(Q(1350, 250), Q(1370, 270))
    const c = round<SketchCircle>()
    near(c.c, Q(1370, 270), 0.02)
    expect(Math.abs(c.r - 50 * K2)).toBeLessThan(1e-3)
  })
  it('a circle with its diameter, its rim pressed: nothing moves, the press only selects it', () => {
    open([{ kind: 'circle', c: Q(1350, 250), r: 50 * K2 }], (sk) => { addConstraint(sk, { kind: 'diameter', entity: 1, value: 100 * K2 }) })
    expect(s().sketchDragStart(Q(1385.4, 214.6), 0.3)).toBe(false)
    const c = round<SketchCircle>()
    near(c.c, Q(1350, 250), 0.02)
    expect(Math.abs(c.r - 50 * K2)).toBeLessThan(1e-3)
  })
  it('a free arc’s end dragged: the other end and the point it was drawn through stay, the arc goes through the hand', () => {
    ARC()
    const before = round<SketchArc>()
    const m0: Vec2 = [before.c[0], before.c[1] + before.r]
    drag(arcEnd(before, 'a'), Q(1010.2, 699.3))
    const e = round<SketchArc>()
    near(arcEnd(e, 'a'), Q(1010.2, 699.3))
    near(arcEnd(e, 'b'), arcEnd(before, 'b'), 0.02)
    expect(Math.abs(dist(e.c, m0) - e.r)).toBeLessThan(0.02)
    near(e.c, Q(932, 776.1), 0.25)
  })
  it('an arc with its radius, an end dragged past its reach: the other end stays, the radius holds, it opens to a half circle toward the hand', () => {
    ARC()
    const before = round<SketchArc>()
    addConstraint(d().sketch, { kind: 'radius', entity: 1, value: before.r })
    s().solveNow()
    drag(arcEnd(before, 'a'), Q(1010, 700))
    const e = round<SketchArc>()
    expect(Math.abs(e.r - before.r)).toBeLessThan(1e-3)
    near(arcEnd(e, 'b'), arcEnd(before, 'b'), 0.02)
    expect(Math.abs(dist(arcEnd(e, 'a'), arcEnd(e, 'b')) - 2 * e.r)).toBeLessThan(0.05)
    near(arcEnd(e, 'a'), Q(988.1, 704.3), 0.25)
  })
  it('a free arc dragged by its rim: its ends stay, it passes through the hand', () => {
    ARC()
    const before = round<SketchArc>()
    drag(Q(909.6, 669.8), Q(909.6, 649.6), true)
    const e = round<SketchArc>()
    near(arcEnd(e, 'a'), arcEnd(before, 'a'), 0.02)
    near(arcEnd(e, 'b'), arcEnd(before, 'b'), 0.02)
    expect(Math.abs(dist(e.c, Q(909.6, 649.6)) - e.r)).toBeLessThan(0.02)
    near(e.c, Q(910, 729.9), 0.15)
  })
})

describe('QUICKSURFACE rectangle (Horizontal and Vertical sides)', () => {
  // Corners (1290, 400) to (1430, 540) px. Lines: 1 bottom, 2 right, 3 top, 4 left.
  const RECT = (build: (sk: Sketch) => void = () => {}) => open([], (sk) => { addRectangle(sk, Q(1290, 540), Q(1430, 400)); build(sk) })
  const corners = () => lines().map((l) => l.a) // BL, BR, TR, TL
  it('a corner dragged: the opposite corner stays, the two beside it follow across and up', () => {
    RECT()
    drag(Q(1430, 540), Q(1400, 520))
    const [bl, br, tr, tl] = corners()
    near(br, Q(1400, 520)); near(tl, Q(1290, 400)); near(tr, Q(1400, 400)); near(bl, Q(1290, 520))
  })
  it('a side dragged by its body: it moves square, across only', () => {
    RECT()
    drag(Q(1430, 455), Q(1410, 472), true)
    const [bl, br, tr, tl] = corners()
    near(br, Q(1410, 540)); near(tr, Q(1410, 400)); near(tl, Q(1290, 400)); near(bl, Q(1290, 540))
  })
  it('with its width, a corner dragged: the rectangle slides across whole, the far side rises with the hand', () => {
    RECT((sk) => { addConstraint(sk, { kind: 'distance', p: { entity: 3, at: 'a' }, q: { entity: 3, at: 'b' }, value: 140 * K2, axis: 'x' }) })
    drag(Q(1430, 540), Q(1400, 520))
    const [bl, br, tr, tl] = corners()
    near(br, Q(1400, 520)); near(tr, Q(1400, 400)); near(tl, Q(1260, 400)); near(bl, Q(1260, 520))
  })
})

describe('QUICKSURFACE: two free lines made Parallel', () => {
  const FG = () => open([{ kind: 'line', a: Q(1009.5, 395.2), b: Q(1208.3, 404.1) }, { kind: 'line', a: Q(1009.5, 439.8), b: Q(1188.9, 451.2) }])
  const mid = (l: SketchLine): Vec2 => [(l.a[0] + l.b[0]) / 2, (l.a[1] + l.b[1]) / 2]
  const slope = (l: SketchLine) => (l.b[1] - l.a[1]) / (l.b[0] - l.a[0])
  it('Make Parallel turns both lines halfway, each about its middle', () => {
    FG()
    const [f0, g0] = lines().map((l) => ({ ...l }))
    useReverse.setState({ sketchDraft: { ...d(), selection: [1, 2] } })
    s().addRelation('parallel')
    const [f, g] = lines()
    near(mid(f), mid(f0), 0.02); near(mid(g), mid(g0), 0.02)
    expect(Math.abs(slope(f) - slope(g))).toBeLessThan(1e-6)
    // QUICKSURFACE: F 0.0448 → 0.0528, G 0.0635 → 0.0546 (screen slopes)
    expect(-slope(f)).toBeGreaterThan(0.050); expect(-slope(f)).toBeLessThan(0.058)
  })
  it('one end dragged: it turns about its other end, the partner turns with it about its middle', () => {
    open([{ kind: 'line', a: Q(1009.5, 394.4), b: Q(1208.3, 404.9) }, { kind: 'line', a: Q(1009.5, 440.6), b: Q(1188.9, 450.4) }], (sk) => { addConstraint(sk, { kind: 'parallel', a: 1, b: 2 }) })
    const [, g0] = lines().map((l) => ({ ...l }))
    drag(Q(1208.3, 404.9), Q(1214.4, 374.9))
    const [f, g] = lines()
    near(f.a, Q(1009.5, 394.4), 0.05)
    near(f.b, Q(1214.4, 374.9))
    near(mid(g), mid(g0), 0.1)
    near(g.b, Q(1188.9, 437.4), 0.2)
  })
})

describe('QUICKSURFACE: the filleted hexagon, read in the second view', () => {
  // The filleted hexagon of the first view, its points read again in the second
  // view (0.0841 mm/px) about its bottom-left corner (600, 519) → (611.1, 514.6).
  const V = (x: number, y: number): Vec2 => [P(600, 519)[0] + (x - 611.1) * K2, P(600, 519)[1] - (y - 514.6) * K2]
  const FILLETED = () => {
    const r = 3, C: Vec2 = [877 * K, -519 * K + r]
    const t0 = -Math.PI / 2, n = Math.hypot(80, 140), t1 = Math.atan2(-80 / n, 140 / n)
    const at = (t: number): Vec2 => [C[0] + r * Math.cos(t), C[1] + r * Math.sin(t)]
    open([
      { kind: 'line', a: P(600, 519), b: at(t0) },
      { kind: 'arc', c: C, r, start: t0, sweep: t1 - t0 },
      { kind: 'line', a: at(t1), b: P(980, 379) },
      { kind: 'line', a: P(980, 379), b: P(880, 260) },
      { kind: 'line', a: P(880, 260), b: P(620, 260) },
      { kind: 'line', a: P(620, 260), b: P(540, 378) },
      { kind: 'line', a: P(540, 378), b: P(600, 519) },
    ], (sk) => {
      const j = (p: number, pa: 'a' | 'b', q: number, qa: 'a' | 'b') => addConstraint(sk, { kind: 'coincident', p: { entity: p, at: pa }, q: { entity: q, at: qa } })
      j(1, 'b', 2, 'a'); j(2, 'b', 3, 'a'); j(3, 'b', 4, 'a'); j(4, 'b', 5, 'a'); j(5, 'b', 6, 'a'); j(6, 'b', 7, 'a'); j(7, 'b', 1, 'a')
      addConstraint(sk, { kind: 'tangent', a: 1, b: 2 }); addConstraint(sk, { kind: 'tangent', a: 3, b: 2 })
      addConstraint(sk, { kind: 'horizontal', entity: 1 })
      addConstraint(sk, { kind: 'parallel', a: 5, b: 1 })
      addConstraint(sk, { kind: 'distance', p: { entity: 5, at: 'b' }, q: { entity: 5, at: 'a' }, value: 260 * K, axis: 'x' })
      addConstraint(sk, { kind: 'radius', entity: 2, value: r })
    })
  }
  it('the fillet radius typed from 3 to 5 mm: it grows into its corner, every corner and side stays where it was', () => {
    FILLETED()
    const before = lines().map((l) => [l.a, l.b])
    const dim = d().sketch.constraints.find((c) => c.kind === 'radius')!
    s().setDimensionValue(dim.id, 5)
    const arc = d().sketch.entities.find((e) => e.kind === 'arc') as SketchArc
    const ls = lines()
    expect(Math.abs(arc.r - 5)).toBeLessThan(1e-3)
    near(ls[1].b, before[1][1], 0.02); near(ls[0].a, before[0][0], 0.02); near(ls[2].b, before[2][1], 0.02)
    expect(Math.abs(ls[0].b[1] - before[0][1][1])).toBeLessThan(0.02)
    near(arc.c, V(858.4, 454.9), 0.2)
  })
  // QUICKSURFACE turns the side, its middle going square to the hand, and
  // shares the move with the fillet, which slides along the level bottom; the
  // corner slides up its neighbour and the bottom stays where it is. Read twice
  // (2026-12-01): by its middle in this view, and a fifth along from the
  // fillet in a closer one (0.088 mm/px). QUICKSURFACE lags the hand about 7%
  // there; Quick Scan meets it, so its slides run a little long.
  const sideDrag = (from: Vec2, to: Vec2, px: number, corner: number, fillet: number) => {
    FILLETED()
    const before = lines().map((l) => [l.a, l.b])
    const arc0 = d().sketch.entities.find((e) => e.kind === 'arc') as SketchArc
    const c0 = [...arc0.c] as Vec2
    drag(from, to, true)
    const arc = d().sketch.entities.find((e) => e.kind === 'arc') as SketchArc
    const ls = lines()
    // the corner stays on its neighbour, which keeps its direction and far end
    const u = [before[2][1][0] - before[2][0][0], before[2][1][1] - before[2][0][1]], v = [ls[1].b[0] - before[2][1][0], ls[1].b[1] - before[2][1][1]]
    expect(Math.abs(u[0] * v[1] - u[1] * v[0]) / Math.hypot(...u)).toBeLessThan(0.02)
    near(ls[2].b, before[2][1], 0.02)
    expect(Math.abs(Math.hypot(ls[1].b[0] - before[1][1][0], ls[1].b[1] - before[1][1][1]) / px - corner)).toBeLessThan(corner * 0.12)
    // the fillet keeps level on the bottom and slides along it; the bottom stays
    expect(Math.abs(arc.c[1] - c0[1])).toBeLessThan(0.05)
    expect(Math.abs((arc.c[0] - c0[0]) / px - fillet)).toBeLessThan(fillet * 0.12)
    expect(Math.abs(ls[0].b[1] - before[0][1][1])).toBeLessThan(0.02)
    near(ls[0].a, before[0][0], 0.02)
    expect(Math.abs(arc.r - 3)).toBeLessThan(1e-3)
  }
  it('the side tangent to the fillet dragged by its middle: the corner slides up its neighbour, the fillet slides along the level bottom', () => {
    // QUICKSURFACE: corner about 29 px, fillet 18.8 px (0.0841 mm/px)
    sideDrag(V(936, 440), V(956, 452), K2, 29, 18.8)
  })
  it('the same side taken a fifth of the way from the fillet: the same turn, the slides in step with the hand', () => {
    // QUICKSURFACE: hand (921,472)→(961,496) in the closer view, corner 55.4
    // px, fillet 40.0 px (0.088 mm/px)
    FILLETED()
    const side = lines()[1], k = 0.088
    const from: Vec2 = [side.a[0] + (side.b[0] - side.a[0]) * 0.2, side.a[1] + (side.b[1] - side.a[1]) * 0.2]
    sideDrag(from, [from[0] + 40 * k, from[1] - 24 * k], k, 55.4, 40.0)
  })
})

describe('QUICKSURFACE: the L with a horizontal distance, its upright leg dragged by its body', () => {
  it('the leg moves square, the corner slides along the other leg, which the distance carries along its own line', () => {
    L2()
    addConstraint(d().sketch, { kind: 'distance', p: { entity: 1, at: 'a' }, q: { entity: 1, at: 'b' }, value: 11.4041, axis: 'x' })
    s().solveNow()
    drag(Q(1216.8, 238.7), Q(1240, 235), true)
    const [l1, l2] = lines()
    near(l1.b, Q(1250.8, 298.6), 0.25)
    near(l1.a, Q(1116.2, 321.9), 0.3)
    near(l2.b, Q(1228.7, 171.6), 0.3)
  })
})

describe('QUICKSURFACE: Make Equal on two free lines', () => {
  it('both lines change about their middles to meet in length near the mean, keeping their directions', () => {
    open([{ kind: 'line', a: Q(1050, 600), b: Q(1230, 590) }, { kind: 'line', a: Q(1060, 700), b: Q(1200, 720) }])
    const [a0, b0] = lines().map((l) => ({ ...l }))
    useReverse.setState({ sketchDraft: { ...d(), selection: [1, 2] } })
    s().addRelation('equal')
    const [a, b] = lines()
    const mid = (l: SketchLine): Vec2 => [(l.a[0] + l.b[0]) / 2, (l.a[1] + l.b[1]) / 2]
    near(mid(a), mid(a0), 0.05); near(mid(b), mid(b0), 0.05)
    expect(Math.abs(dist(a.a, a.b) - dist(b.a, b.b))).toBeLessThan(1e-3)
    // QUICKSURFACE: 180.3 and 141.4 px became 161.7 and 161.5 px
    expect(Math.abs(dist(a.a, a.b) / K2 - 161.6)).toBeLessThan(2.5)
    near(a.a, Q(1059.7, 599), 0.2); near(b.b, Q(1210.4, 721.3), 0.2)
  })
})

describe('QUICKSURFACE: more on Equal and Fix', () => {
  it('one of two Equal lines dragged by its body: it moves square, the partner stays', () => {
    open([{ kind: 'line', a: Q(1059.7, 599), b: Q(1221.1, 589.8) }, { kind: 'line', a: Q(1050.5, 698.5), b: Q(1210.4, 721.3) }], (sk) => { addConstraint(sk, { kind: 'equal', a: 1, b: 2 }) })
    const [, b0] = lines().map((l) => ({ ...l }))
    drag(Q(1110, 596), Q(1122, 560), true)
    const [a, b] = lines()
    near(a.a, Q(1057.6, 564.1), 0.15); near(a.b, Q(1219, 554.8), 0.15)
    near(b.a, b0.a, 0.02); near(b.b, b0.b, 0.02)
  })
  it('a corner held by a fixed point pressed and dragged: nothing moves and nothing is said', () => {
    open([...ring(HEX), { kind: 'point', p: HEX[5], fixed: true } as any], (sk) => {
      closeRing(6)(sk)
      addConstraint(sk, { kind: 'coincident', p: { entity: 6, at: 'a' }, q: { entity: 7, at: 'center' } })
    })
    const before = lines().map((l) => l.a)
    expect(s().sketchDragStart(HEX[5], 0.3)).toBe(false)
    expect(d().error ?? null).toBeNull()
    lines().forEach((l, i) => near(l.a, before[i], 1e-9))
  })
  // QUICKSURFACE fixes a line's own end point. That line, taken by its body,
  // does not move: the press only selects it (checked again 2026-12-01 on
  // this line, a new lone line, an open V and a triangle). Quick Scan stands
  // a Fixed point on the end; the line joined straight to it owns it.
  it('a free line with its own end Fixed, dragged by its body: it does not move', () => {
    open([{ kind: 'line', a: Q(355.6, 608.2), b: Q(554.2, 382.2) }, { kind: 'point', p: Q(554.2, 382.2), fixed: true } as any], (sk) => {
      addConstraint(sk, { kind: 'coincident', p: { entity: 1, at: 'b' }, q: { entity: 2, at: 'center' } })
    })
    expect(s().sketchDragStart(Q(455, 495), 0.3)).toBe(false)
    expect(d().error ?? null).toBeNull()
    near(lines()[0].a, Q(355.6, 608.2), 1e-9)
  })
  it('the same line dragged by its free end: it turns about the Fixed end to the hand', () => {
    open([{ kind: 'line', a: Q(355.6, 608.2), b: Q(554.2, 382.2) }, { kind: 'point', p: Q(554.2, 382.2), fixed: true } as any], (sk) => {
      addConstraint(sk, { kind: 'coincident', p: { entity: 1, at: 'b' }, q: { entity: 2, at: 'center' } })
    })
    drag(Q(355.6, 608.2), Q(385, 600))
    near(lines()[0].a, Q(385, 600), 0.02)
    near(lines()[0].b, Q(554.2, 382.2), 1e-6)
  })
})

describe('QUICKSURFACE: a V and a triangle with one end Fixed', () => {
  const T = Q(1000, 120), C = Q(1100, 220), F = Q(1180, 145)
  const vee = () => open([{ kind: 'line', a: T, b: C }, { kind: 'line', a: C, b: F }, { kind: 'point', p: T, fixed: true } as any], (sk) => {
    addConstraint(sk, join(1, 2))
    addConstraint(sk, { kind: 'coincident', p: { entity: 1, at: 'a' }, q: { entity: 3, at: 'center' } })
  })
  it('the line owning the Fixed tip, dragged by its body: nothing moves', () => {
    vee()
    expect(s().sketchDragStart(Q(1050, 170), 0.3)).toBe(false)
    near(lines()[0].b, C, 1e-9); near(lines()[1].b, F, 1e-9)
  })
  it('the other line dragged by its body: it moves square, the corner slides along the fixed line', () => {
    vee()
    const hand: Vec2 = [Q(1155, 197)[0] - Q(1140, 182)[0], Q(1155, 197)[1] - Q(1140, 182)[1]]
    drag(Q(1140, 182), Q(1155, 197), true)
    const [a, b] = lines()
    near(a.a, T, 1e-6)
    // the corner stays on the fixed line's carrier, which keeps its direction
    const u = [C[0] - T[0], C[1] - T[1]], v = [a.b[0] - T[0], a.b[1] - T[1]]
    expect(Math.abs(u[0] * v[1] - u[1] * v[0]) / Math.hypot(...u)).toBeLessThan(0.02)
    // the moved line keeps its direction and goes the hand's square offset
    const w = [F[0] - C[0], F[1] - C[1]], L = Math.hypot(...w), n = [-w[1] / L, w[0] / L]
    const z = [b.b[0] - b.a[0], b.b[1] - b.a[1]]
    expect(Math.abs(w[0] * z[1] - w[1] * z[0]) / (L * Math.hypot(...z))).toBeLessThan(1e-3)
    const moved = (b.a[0] - C[0]) * n[0] + (b.a[1] - C[1]) * n[1]
    expect(Math.abs(moved - (hand[0] * n[0] + hand[1] * n[1]))).toBeLessThan(0.05)
    // QUICKSURFACE: the corner went to about (1115, 235)
    near(a.b, Q(1115, 235), 0.2)
  })
  // A triangle whose Fixed vertex is the first side's own; the closing side
  // was snapped to that side's end. The owner refuses; the closing side
  // turns about the vertex (QUICKSURFACE, with the side opposite Horizontal).
  const tri = () => open([{ kind: 'line', a: T, b: Q(1114.5, 157) }, { kind: 'line', a: Q(1114.5, 157), b: Q(1193, 157) }, { kind: 'line', a: Q(1193, 157), b: T }, { kind: 'point', p: T, fixed: true } as any], (sk) => {
    addConstraint(sk, join(1, 2)); addConstraint(sk, join(2, 3)); addConstraint(sk, join(3, 1))
    addConstraint(sk, { kind: 'horizontal', entity: 2 })
    addConstraint(sk, { kind: 'coincident', p: { entity: 1, at: 'a' }, q: { entity: 4, at: 'center' } })
  })
  it('the side owning the Fixed vertex, dragged by its body: nothing moves', () => {
    tri()
    expect(s().sketchDragStart(Q(1057, 138.5), 0.3)).toBe(false)
  })
  it('the closing side, joined to the Fixed vertex through the first side, dragged by its body: it turns about the vertex', () => {
    tri()
    const before = lines()[2].a
    drag(Q(1130, 145), Q(1126, 129), true)
    const c = lines()[2]
    near(c.b, T, 1e-6)
    expect(Math.hypot(c.a[0] - before[0], c.a[1] - before[1])).toBeGreaterThan(0.5)
    expect(Math.abs(lines()[1].a[1] - lines()[1].b[1])).toBeLessThan(1e-6)
  })
})

describe('QUICKSURFACE: an arc sized by a dimension, pressed on its body', () => {
  // QUICKSURFACE 8.0.128 (observed 2026-12-01): an R 6.82 arc pressed on its
  // rim and dragged does not move; the press only selects it (a Ø 8.44
  // circle the same: see 'a circle with its diameter').
  it('an arc with a radius dimension does not move', () => {
    open([{ kind: 'arc', c: P(913, 680), r: 58 * K, start: Math.PI * 0.1, sweep: Math.PI * 0.8 }], (sk) => { addConstraint(sk, { kind: 'radius', entity: 1, value: 58 * K }) })
    const before = JSON.stringify(d().sketch.entities)
    const c = P(913, 680), a = Math.PI * 0.75
    expect(s().sketchDragStart([c[0] + 58 * K * Math.cos(a), c[1] + 58 * K * Math.sin(a)], 0.3)).toBe(false)
    expect(JSON.stringify(d().sketch.entities)).toBe(before)
  })
  it('the same arc without its dimension still moves', () => {
    open([{ kind: 'arc', c: P(913, 680), r: 58 * K, start: Math.PI * 0.1, sweep: Math.PI * 0.8 }])
    const c = P(913, 680), a = Math.PI * 0.75
    expect(s().sketchDragStart([c[0] + 58 * K * Math.cos(a), c[1] + 58 * K * Math.sin(a)], 0.3)).toBe(true)
    s().sketchDragEnd()
  })
})

// QUICKSURFACE 8.0.128, observed 2026-12-01: a click right on an end takes
// the point alone, lit, with a quick menu of Fix position (and Make Tangent
// where two pieces meet). Fix holds that end; taken off, it is gone.
describe('QUICKSURFACE: an end point selected on its own, and Fix position', () => {
  const A = P(600, 300), B = P(700, 250)
  const lone = () => open([{ kind: 'line', a: A, b: B }])
  it('a click right on an end takes the point, not the line', () => {
    lone()
    s().sketchClick([B[0] + 0.05, B[1]], 0.3, false, {})
    expect(d().selection).toEqual([])
    expect(pointInHand(d())).toEqual({ entity: 1, at: 'b' })
  })
  it('a click a little way off the end takes the line, as before', () => {
    lone()
    s().sketchClick([B[0] - 0.25, B[1] + 0.125], 0.3, false, {})
    expect(d().selection).toEqual([1])
    expect(pointInHand(d())).toBeNull()
  })
  it('Fix position on the point stands a Fixed point there; the line then refuses a body drag; Fix again takes it off', () => {
    lone()
    s().sketchClick(B, 0.3, false, {})
    s().toggleFixedPoint()
    const pt = d().sketch.entities.find((e) => e.kind === 'point')!
    expect(pt.fixed).toBe(true)
    expect(d().sketch.constraints.some((c) => c.kind === 'coincident' && c.p.entity === pt.id && c.q.entity === 1 && c.q.at === 'b')).toBe(true)
    expect(pointInHand(d())).toEqual({ entity: 1, at: 'b' })
    s().clearSelection()
    expect(s().sketchDragStart(P(650, 275), 0.3)).toBe(false)
    drag(A, P(580, 330))
    near(lines()[0].b, B, 1e-6)
    s().sketchClick(B, 0.3, false, {})
    s().toggleFixedPoint()
    expect(d().sketch.entities.some((e) => e.kind === 'point')).toBe(false)
    expect(d().sketch.constraints.length).toBe(0)
  })
  it('a shared corner fixed is held for both lines; deleting its Fix glyph takes the point away', () => {
    open([{ kind: 'line', a: A, b: B }, { kind: 'line', a: B, b: P(760, 330) }], (sk) => addConstraint(sk, join(1, 2)))
    s().sketchClick(B, 0.3, false, {})
    s().toggleFixedPoint()
    const pt = d().sketch.entities.find((e) => e.kind === 'point')!
    drag(P(760, 330), P(800, 360))
    near(lines()[1].a, B, 1e-6)
    near(lines()[0].b, B, 1e-6)
    s().selectConstraint(fixId(pt.id))
    s().removeSelectedConstraint()
    expect(d().sketch.entities.some((e) => e.kind === 'point')).toBe(false)
    expect(d().sketch.constraints.map((c) => c.kind)).toEqual(['coincident'])
  })
  it('Make Tangent at the point where a line meets an arc', () => {
    const c: Vec2 = [B[0], B[1] - 2], r = 2
    open([{ kind: 'line', a: A, b: B }, { kind: 'arc', c, r, start: 0, sweep: Math.PI / 2 }], (sk) => addConstraint(sk, { kind: 'coincident', p: { entity: 1, at: 'b' }, q: { entity: 2, at: 'b' } }))
    s().sketchClick(lines()[0].b, 0.3, false, {})
    expect(pointInHand(d())).not.toBeNull()
    s().tangentAtPoint()
    expect(d().sketch.constraints.some((k) => k.kind === 'tangent')).toBe(true)
  })
})

// QUICKSURFACE 8.0.128, observed 2026-12-01: a line's end dragged with
// nothing else near lands on the run-on of a level line within about 2
// screen px (not 5), and brings its own line plumb within about 3 px (not 6),
// each drawn dashed; neither is kept as a relation. A slanted line's run-on
// is no aid.
describe('QUICKSURFACE: alignment aids while an end is dragged', () => {
  const H1 = P(400, 200), H2 = P(500, 200), A = P(700, 400), B = P(650, 300)
  const scene = (slanted = false) => open([{ kind: 'line', a: H1, b: slanted ? P(500, 230) : H2 }, { kind: 'line', a: A, b: B }], (sk) => { if (!slanted) addConstraint(sk, { kind: 'horizontal', entity: 1 }) })
  function hold(from: Vec2, to: Vec2, snap = true) {
    expect(s().sketchDragStart(from, 0.3)).toBe(true)
    for (let i = 1; i <= 12; i++) s().sketchDrag([from[0] + ((to[0] - from[0]) * i) / 12, from[1] + ((to[1] - from[1]) * i) / 12], 0.3, snap ? {} : { off: true })
    const guide = sketchDragGuide()
    s().sketchDragEnd()
    return guide
  }
  it('an end brought within 2 px of a level line’s run-on lands on it, the run-on dashed out from that line’s end', () => {
    scene()
    const guide = hold(B, P(560, 202))
    near(lines()[1].b, P(560, 200), 1e-6)
    near(lines()[1].a, A, 1e-6)
    near(guide!.align!.from, H2, 1e-9)
    expect(d().sketch.constraints.map((c) => c.kind)).toEqual(['horizontal'])
  })
  it('5 px off the run-on, the end stays at the hand', () => {
    scene()
    const guide = hold(B, P(560, 205))
    near(lines()[1].b, P(560, 205), 0.02)
    expect(guide!.align).toBeNull()
  })
  it('a slanted line’s run-on is no aid', () => {
    scene(true)
    const run = (x: number): Vec2 => [H1[0] + (x - 400) * K, H1[1] - ((x - 400) * 30 / 100) * K]
    const guide = hold(B, run(540))
    expect(guide!.align).toBeNull()
  })
  it('an end brought within 3 px of plumb above the other end: the line comes plumb, dashed along itself, no Vertical kept', () => {
    scene()
    const guide = hold(B, P(703, 300))
    near(lines()[1].b, [A[0], P(703, 300)[1]], 1e-6)
    near(guide!.align!.from, A, 1e-9)
    expect(d().sketch.constraints.some((c) => c.kind === 'vertical')).toBe(false)
  })
  it('the plumb guide is drawn white over the lit line it lies along, not under it (1.3.85)', () => {
    scene()
    const guide = hold(B, P(703, 300))!
    const [edge, dashes] = alignGuideStrokes(guide.align!.from, guide.align!.to, guide.radius)
    // The lit piece in hand is drawn at 4.5, Analysis colouring at 4.6.
    expect(ALIGN_GUIDE_ORDER).toBeGreaterThan(4.6)
    expect(edge.drawOrder).toBeGreaterThanOrEqual(ALIGN_GUIDE_ORDER)
    expect(dashes.drawOrder).toBeGreaterThan(edge.drawOrder)
    expect(dashes.color).toBe('#ffffff')
    expect(edge.width).toBeGreaterThan(dashes.width)
    expect(edge.width).toBeLessThan(SKETCH_LINE.hover)
    // Dashes, every one on the line, from its held end to the hand.
    expect(dashes.fits.length).toBeGreaterThan(3)
    for (const f of dashes.fits) {
      if (f.kind !== 'line') throw new Error('not a dash')
      expect(Math.abs(f.center[0] - A[0])).toBeLessThan(1e-9)
      expect(Math.abs(f.dir[0])).toBeLessThan(1e-9)
    }
    expect(alignGuideStrokes(A, A, guide.radius)).toEqual([])
  })
  it('6 px off plumb, or with snapping off, it goes to the hand', () => {
    scene()
    hold(B, P(706, 300))
    near(lines()[1].b, P(706, 300), 0.02)
    scene()
    const guide = hold(B, P(703, 300), false)
    near(lines()[1].b, P(703, 300), 0.02)
    expect(guide).toBeNull()
  })
})
