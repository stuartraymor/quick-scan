// SPDX-License-Identifier: AGPL-3.0-only
// 1.3.86: Mirror Entities as QUICKSURFACE 8.0.128 does it (read 2026-12-02,
// analysis/quick-scan-v1.3.86/native/NOTES.md): the pieces selected with
// exactly one construction line mirror at once, about the whole line it lies
// on; each copy is held to its original by Symmetric relations about it;
// dimensions are not copied, joins are. Where QUICKSURFACE refuses (nothing
// selected, no construction line, several), Quick Scan opens Mirror mode:
// pieces from the sketch's selection, one mirror line held apart, replaced
// by a click on another.
import { beforeAll, describe, expect, it } from 'vitest'
import { addConstraint, addEntity, addRectangle, arcPoint, cloneSketch, emptySketch, entityOf, type Sketch, type SketchArc, type SketchCircle, type SketchLine, type SketchSpline } from '../core/sketch'
import { mirrorAbout, mirrorSelected } from '../core/sketchEdits'
import { mirrorAxisChoices } from '../core/mirrorAxes'
import { findRegions } from '../core/regions'
import { solveSketch } from '../core/solver'
import { XY } from './reKit'

const close = (p: readonly number[], q: readonly number[], tol = 1e-7) => expect(Math.hypot(p[0] - q[0], p[1] - q[1])).toBeLessThan(tol)
const kinds = (s: Sketch, from = 0) => s.constraints.filter(c => c.id > from).map(c => c.kind)
const maxId = (s: Sketch) => Math.max(0, ...s.constraints.map(c => c.id))
const length = (l: SketchLine) => Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1])

/** A hexagon-like closed profile of six joined lines, its bottom level and
 *  dimensioned, well below the construction line's lower end. */
function profile(s: Sketch, at: [number, number]) {
  const [x, y] = at
  const pts: [number, number][] = [[x, y], [x + 20, y], [x + 28, y + 12], [x + 20, y + 24], [x, y + 24], [x - 8, y + 12]]
  const ids = pts.map((p, i) => addEntity(s, { kind: 'line', a: p, b: pts[(i + 1) % pts.length] }))
  ids.forEach((id, i) => addConstraint(s, { kind: 'coincident', p: { entity: id, at: 'b' }, q: { entity: ids[(i + 1) % ids.length], at: 'a' } }))
  addConstraint(s, { kind: 'horizontal', entity: ids[0] })
  addConstraint(s, { kind: 'length', entity: ids[0], value: 20 })
  return ids
}

describe('QUICKSURFACE quick path: pieces + one construction line', () => {
  it('mirrors a closed profile lying past the line\'s end, about the whole line', () => {
    const s = emptySketch(), axis = addEntity(s, { kind: 'line', a: [0, 50], b: [0, 70], construction: true })
    const ids = profile(s, [30, -40]), from = maxId(s), before = JSON.stringify(s)
    const r = mirrorSelected(s, [...ids, axis]); expect(r.ok).toBe(true); if (!r.ok) return
    expect(JSON.stringify(s)).toBe(before)
    expect(r.ids).toHaveLength(6)
    const copy = r.ids.map(id => entityOf(r.sketch, id) as SketchLine)
    ids.forEach((id, i) => { const o = entityOf(s, id) as SketchLine; close(copy[i].a, [-o.a[0], o.a[1]]); close(copy[i].b, [-o.b[0], o.b[1]]) })
    // Joins and the level bottom come along; the dimension does not; every
    // corner of the copy is held to its original's image.
    const added = kinds(r.sketch, from)
    expect(added.filter(k => k === 'length')).toHaveLength(0)
    expect(added.filter(k => k === 'coincident')).toHaveLength(6)
    expect(added.filter(k => k === 'symmetric')).toHaveLength(6)
    for (const c of r.sketch.constraints.filter(c => c.kind === 'symmetric')) expect(c.kind === 'symmetric' && c.about).toEqual({ line: axis })
    const rep = solveSketch(r.sketch)
    expect(rep.ok).toBe(true); expect(rep.redundant).toBe(0)
    expect(findRegions(r.sketch).length).toBe(2)
  })
  it('keeps the copy a live mirror image: a change to the original carries across', () => {
    const s = emptySketch(), axis = addEntity(s, { kind: 'line', a: [0, 0], b: [0, 10], construction: true })
    const ids = profile(s, [30, -40])
    const r = mirrorSelected(s, [axis, ...ids]); expect(r.ok).toBe(true); if (!r.ok) return
    const dim = r.sketch.constraints.find(c => c.kind === 'length')!
    if (dim.kind === 'length') dim.value = 26
    expect(solveSketch(r.sketch).ok).toBe(true)
    const o = entityOf(r.sketch, ids[0]) as SketchLine, c = entityOf(r.sketch, r.ids[0]) as SketchLine
    expect(length(o)).toBeCloseTo(26, 6); expect(length(c)).toBeCloseTo(26, 6)
    close(c.a, [-o.a[0], o.a[1]], 1e-6); close(c.b, [-o.b[0], o.b[1]], 1e-6)
  })
  it('refuses nothing to mirror, no construction line, or two (as QUICKSURFACE), changing nothing', () => {
    const s = emptySketch(), a = addEntity(s, { kind: 'line', a: [0, 0], b: [0, 9], construction: true }), b = addEntity(s, { kind: 'line', a: [5, 0], b: [5, 9], construction: true })
    const piece = addEntity(s, { kind: 'circle', c: [12, 3], r: 2 }), before = JSON.stringify(s)
    expect(mirrorSelected(s, [piece]).ok).toBe(false)
    expect(mirrorSelected(s, [a, b, piece]).ok).toBe(false)
    expect(mirrorSelected(s, [a]).ok).toBe(false)
    expect(JSON.stringify(s)).toBe(before)
  })
})

describe('the reflection and its links', () => {
  it('uses only the line given: other construction lines (parallel, crossing) change nothing', () => {
    const s = emptySketch()
    const lines = [addEntity(s, { kind: 'line', a: [0, -5], b: [0, 5], construction: true }), addEntity(s, { kind: 'line', a: [10, -5], b: [10, 5], construction: true }), addEntity(s, { kind: 'line', a: [-5, 0], b: [15, 0], construction: true }), addEntity(s, { kind: 'line', a: [-5, -5], b: [5, 5], construction: true })]
    const ids = addRectangle(s, [200, 100], [220, 115])
    const expected: Record<number, (p: [number, number]) => [number, number]> = { 0: p => [-p[0], p[1]], 1: p => [20 - p[0], p[1]], 2: p => [p[0], -p[1]], 3: p => [p[1], p[0]] }
    lines.forEach((axisId, k) => {
      const l = entityOf(s, axisId) as SketchLine
      const r = mirrorAbout(s, ids, { a: l.a, b: l.b, about: { line: axisId } }); expect(r.ok).toBe(true); if (!r.ok) return
      r.ids.forEach((id, i) => { const c = entityOf(r.sketch, id) as SketchLine, o = entityOf(s, ids[i]) as SketchLine; close(c.a, expected[k](o.a)); close(c.b, expected[k](o.b)) })
      expect(r.sketch.constraints.filter(c => c.kind === 'symmetric').every(c => c.kind === 'symmetric' && typeof c.about === 'object' && 'line' in c.about && c.about.line === axisId)).toBe(true)
      const rep = solveSketch(r.sketch); expect(rep.ok).toBe(true); expect(rep.redundant).toBe(0)
      for (const other of lines) { const now = entityOf(r.sketch, other) as SketchLine, was = entityOf(s, other) as SketchLine; close(now.a, was.a, 1e-9); close(now.b, was.b, 1e-9) }
    })
  })
  // The solver's redundancy count is numerical: a line a millimetre or two
  // long with pieces a metre off reads a few equations as redundant though
  // none is (1.3.86 probe). A line of a realistic length reads none.
  it('mirrors far away about an angled, offset line exactly', () => {
    const s = emptySketch(), axis = addEntity(s, { kind: 'line', a: [3, 5], b: [13, 25], construction: true })
    const ids = addRectangle(s, [900, -700], [960, -640])
    const r = mirrorSelected(s, [axis, ...ids]); expect(r.ok).toBe(true); if (!r.ok) return
    const d = [1 / Math.sqrt(5), 2 / Math.sqrt(5)]
    const img = (p: readonly number[]): [number, number] => { const v = [p[0] - 3, p[1] - 5], t = v[0] * d[0] + v[1] * d[1]; return [3 + 2 * t * d[0] - v[0], 5 + 2 * t * d[1] - v[1]] }
    r.ids.forEach((id, i) => { const c = entityOf(r.sketch, id) as SketchLine, o = entityOf(s, ids[i]) as SketchLine; close(c.a, img(o.a), 1e-9); close(c.b, img(o.b), 1e-9); expect(length(c)).toBeCloseTo(length(o), 9) })
    const rep = solveSketch(r.sketch); expect(rep.ok).toBe(true); expect(rep.redundant).toBe(0)
    r.ids.forEach((id, i) => { const c = entityOf(r.sketch, id) as SketchLine, o = entityOf(r.sketch, ids[i]) as SketchLine; close(c.a, img(o.a), 1e-6) })
  })
  it('joins a half profile ending on the line into one closed profile', () => {
    const s = emptySketch(), axis = addEntity(s, { kind: 'line', a: [0, -20], b: [0, 40], construction: true })
    const pts: [number, number][] = [[0, 0], [15, 0], [15, 10], [6, 18], [0, 18]]
    const ids = pts.slice(0, -1).map((p, i) => addEntity(s, { kind: 'line', a: p, b: pts[i + 1] }))
    ids.slice(0, -1).forEach((id, i) => addConstraint(s, { kind: 'coincident', p: { entity: id, at: 'b' }, q: { entity: ids[i + 1], at: 'a' } }))
    addConstraint(s, { kind: 'pointOn', p: { entity: ids[0], at: 'a' }, on: { line: axis } })
    addConstraint(s, { kind: 'pointOn', p: { entity: ids[3], at: 'b' }, on: { line: axis } })
    const from = maxId(s)
    const r = mirrorSelected(s, [axis, ...ids]); expect(r.ok).toBe(true); if (!r.ok) return
    // The two ends on the line are shared, not mirrored onto themselves.
    expect(kinds(r.sketch, from).filter(k => k === 'coincident')).toHaveLength(3 + 2)
    const rep = solveSketch(r.sketch); expect(rep.ok).toBe(true); expect(rep.redundant).toBe(0)
    expect(findRegions(r.sketch).length).toBe(1)
  })
  it('keeps a shared point on the line, so the joined pair stays a mirror pair when the point moves', () => {
    const s = emptySketch(), axis = addEntity(s, { kind: 'line', a: [0, -20], b: [0, 40], construction: true })
    const pts: [number, number][] = [[0, 0], [15, 0], [15, 10], [6, 18], [0, 18]]
    const ids = pts.slice(0, -1).map((p, i) => addEntity(s, { kind: 'line', a: p, b: pts[i + 1] }))
    ids.slice(0, -1).forEach((id, i) => addConstraint(s, { kind: 'coincident', p: { entity: id, at: 'b' }, q: { entity: ids[i + 1], at: 'a' } }))
    const from = maxId(s)
    const r = mirrorSelected(s, [axis, ...ids]); expect(r.ok).toBe(true); if (!r.ok) return
    expect(kinds(r.sketch, from).filter(k => k === 'pointOn')).toHaveLength(2)
    const rep = solveSketch(r.sketch); expect(rep.ok).toBe(true); expect(rep.redundant).toBe(0)
    // The tip pushed off the line comes back onto it: still one closed, mirrored profile.
    const tip = entityOf(r.sketch, ids[3]) as SketchLine
    tip.b = [3, 18]
    expect(solveSketch(r.sketch).ok).toBe(true)
    const l = entityOf(r.sketch, axis) as SketchLine, t = (entityOf(r.sketch, ids[3]) as SketchLine).b
    const off = ((t[0] - l.a[0]) * (l.b[1] - l.a[1]) - (t[1] - l.a[1]) * (l.b[0] - l.a[0])) / length(l)
    expect(Math.abs(off)).toBeLessThan(1e-7)
    expect(findRegions(r.sketch).length).toBe(1)
  })
  it('holds a circle by its centre only: its size stays its own, as in QUICKSURFACE', () => {
    const s = emptySketch(), axis = addEntity(s, { kind: 'line', a: [0, 0], b: [0, 10], construction: true })
    const circle = addEntity(s, { kind: 'circle', c: [12, 3], r: 2 })
    addConstraint(s, { kind: 'diameter', entity: circle, value: 4 })
    const r = mirrorSelected(s, [axis, circle]); expect(r.ok).toBe(true); if (!r.ok) return
    expect(kinds(r.sketch).filter(k => k === 'diameter')).toHaveLength(1)
    const dim = r.sketch.constraints.find(c => c.kind === 'diameter')!
    if (dim.kind === 'diameter') dim.value = 7
    expect(solveSketch(r.sketch).ok).toBe(true)
    expect((entityOf(r.sketch, circle) as SketchCircle).r).toBeCloseTo(3.5, 6)
    const copy = entityOf(r.sketch, r.ids[0]) as SketchCircle
    expect(copy.r).toBeCloseTo(2, 6); close(copy.c, [-12, 3], 1e-6)
  })
  // 1.3.88, read in QUICKSURFACE 2026-12-02 (analysis/quick-scan-v1.3.88/native):
  // the arc's copy follows a new radius; a spline's copy carries the Symmetric
  // glyph and its ends and points follow the original's.
  it('mirrors an arc straddling the line with its sweep reversed, and a spline held point by point', () => {
    const s = emptySketch(), axis = addEntity(s, { kind: 'line', a: [1, -9], b: [1, 9], construction: true })
    const arc = addEntity(s, { kind: 'arc', c: [3, 0], r: 6, start: 0.2, sweep: 2.4 })
    const spline = addEntity(s, { kind: 'spline', pts: [[5, 1], [8, 4], [12, 2]] })
    const r = mirrorSelected(s, [axis, arc, spline]); expect(r.ok).toBe(true); if (!r.ok) return
    const o = entityOf(s, arc) as SketchArc, m = entityOf(r.sketch, r.ids[0]) as SketchArc
    close(arcPoint(m, m.start), [2 - arcPoint(o, o.start + o.sweep)[0], arcPoint(o, o.start + o.sweep)[1]], 1e-9)
    expect(m.sweep).toBeCloseTo(o.sweep, 12); expect(m.r).toBe(6)
    expect((entityOf(r.sketch, r.ids[1]) as SketchSpline).pts.map(p => p.map(v => +v.toFixed(9)))).toEqual([[-3, 1], [-6, 4], [-10, 2]])
    const syms = r.sketch.constraints.filter(c => c.kind === 'symmetric')
    expect(syms).toHaveLength(6)
    expect(syms.filter(c => c.kind === 'symmetric' && c.p.entity === arc)).toHaveLength(3)
    expect(syms.filter(c => c.kind === 'symmetric' && c.p.entity === spline).map(c => c.kind === 'symmetric' ? [c.p.at, c.q.at] : [])).toEqual([['a', 'a'], ['p1', 'p1'], ['b', 'b']])
    expect(solveSketch(r.sketch).ok).toBe(true)
    // The original's middle point moved: the copy's follows, mirrored.
    ;(entityOf(r.sketch, spline) as SketchSpline).pts[1] = [9, 7]
    for (const id of [spline, axis]) (entityOf(r.sketch, id) as SketchSpline & { fixed?: boolean }).fixed = true
    expect(solveSketch(r.sketch).ok).toBe(true)
    close((entityOf(r.sketch, r.ids[1]) as SketchSpline).pts[1], [-7, 7], 1e-6)
  })
  it("keeps an arc copy's radius with its original's (QUICKSURFACE: R changed, the copy follows)", () => {
    const s = emptySketch(), axis = addEntity(s, { kind: 'line', a: [20, -5], b: [20, 5], construction: true })
    const arc = addEntity(s, { kind: 'arc', c: [5, -10], r: 6.8218, start: 0, sweep: Math.PI })
    addConstraint(s, { kind: 'radius', entity: arc, value: 6.8218 })
    const r = mirrorSelected(s, [axis, arc]); expect(r.ok).toBe(true); if (!r.ok) return
    const dim = r.sketch.constraints.find(c => c.kind === 'radius' && c.entity === arc)!
    ;(dim as { value: number }).value = 9
    expect(solveSketch(r.sketch).ok).toBe(true)
    expect((entityOf(r.sketch, arc) as SketchArc).r).toBeCloseTo(9, 6)
    expect((entityOf(r.sketch, r.ids[0]) as SketchArc).r).toBeCloseTo(9, 6)
  })
  it("holds a closed spline's copy at every point", () => {
    const s = emptySketch(), axis = addEntity(s, { kind: 'line', a: [0, -9], b: [0, 9], construction: true })
    const loop = addEntity(s, { kind: 'spline', pts: [[4, 0], [8, 3], [10, -2], [6, -4]], closed: true })
    const r = mirrorSelected(s, [axis, loop]); expect(r.ok).toBe(true); if (!r.ok) return
    const syms = r.sketch.constraints.filter(c => c.kind === 'symmetric')
    expect(syms.map(c => c.kind === 'symmetric' ? c.q.at : null)).toEqual(['p0', 'p1', 'p2', 'p3'])
    expect(solveSketch(r.sketch).ok).toBe(true)
    close((entityOf(r.sketch, r.ids[0]) as SketchSpline).pts[2], [-10, -2], 1e-9)
  })
  it('does not copy a piece that is its own mirror image', () => {
    const s = emptySketch(), axis = addEntity(s, { kind: 'line', a: [0, -9], b: [0, 9], construction: true })
    const along = addEntity(s, { kind: 'line', a: [0, 2], b: [0, 6] }), across = addEntity(s, { kind: 'line', a: [-3, 1], b: [3, 1] })
    const centred = addEntity(s, { kind: 'circle', c: [0, 4], r: 2 }), off = addEntity(s, { kind: 'circle', c: [5, 4], r: 1 })
    const r = mirrorSelected(s, [axis, along, across, centred, off]); expect(r.ok).toBe(true); if (!r.ok) return
    expect(r.ids).toHaveLength(1); close((entityOf(r.sketch, r.ids[0]) as SketchCircle).c, [-5, 4])
    expect(mirrorSelected(s, [axis, along, centred]).ok).toBe(false)
  })
  it('mirrors about the sheet axes and plane traces with their own Symmetric', () => {
    const s = emptySketch(), ids = addRectangle(s, [4, 6], [9, 10])
    const [x, y] = mirrorAxisChoices(s, [])
    for (const [axis, about] of [[x, 'x'], [y, 'y']] as const) {
      expect(axis.about).toBe(about)
      const r = mirrorAbout(s, ids, axis); expect(r.ok).toBe(true); if (!r.ok) return
      const rep = solveSketch(r.sketch); expect(rep.ok).toBe(true); expect(rep.redundant).toBe(0)
    }
    // Only construction lines are offered as mirror lines among the pieces.
    const plain = addEntity(s, { kind: 'line', a: [0, 0], b: [3, 3] }), cons = addEntity(s, { kind: 'line', a: [0, 0], b: [0, 3], construction: true })
    const offered = mirrorAxisChoices(s, []).map(c => c.entity).filter(e => e !== undefined)
    expect(offered).toEqual([cons]); expect(offered).not.toContain(plain)
  })
})

describe('Mirror mode', () => {
  let store: typeof import('../state/reStore').useReverse
  let mirror: typeof import('../state/sketchMirrorStore')
  let actions: typeof import('../state/sketchToolActions')
  beforeAll(async () => {
    await import('../plugin')
    store = (await import('../state/reStore')).useReverse
    mirror = await import('../state/sketchMirrorStore')
    actions = await import('../state/sketchToolActions')
  }, 60_000)
  const draft = () => store.getState().sketchDraft!
  const select = (ids: number[]) => store.setState(st => ({ sketchDraft: { ...st.sketchDraft!, selection: ids } }))
  const choice = (id: number) => mirrorAxisChoices(draft().sketch, []).find(c => c.entity === id)!

  it('opens with nothing selected; pieces and the one line are picked inside; another line replaces it', () => {
    const s = emptySketch()
    const a = addEntity(s, { kind: 'line', a: [0, 0], b: [0, 10], construction: true }), b = addEntity(s, { kind: 'line', a: [40, 0], b: [40, 10], construction: true })
    const ids = addRectangle(s, [10, -30], [20, -20])
    store.getState().startSketch({ kind: 'world', axis: 'z', offset: 0 }, XY, s.entities)
    actions.mirrorSelectedSketchEntities()
    expect(mirror.useSketchMirror.getState().open).toBe(true)
    expect(mirror.useSketchMirror.getState().axis).toBeNull()
    // Pieces picked as in Modify (a box takes construction lines too: they
    // are never pieces).
    select([...ids, b])
    expect(mirror.mirrorPieces(draft(), null)).toEqual(ids)
    mirror.useSketchMirror.getState().pick(choice(a))
    mirror.useSketchMirror.getState().pick(choice(b))
    expect(mirror.useSketchMirror.getState().axis?.entity).toBe(b)
    expect(mirror.mirrorPieces(draft(), mirror.useSketchMirror.getState().axis)).toEqual(ids)
    // The same line again lets it go; picked again it is held.
    mirror.useSketchMirror.getState().pick(choice(b))
    expect(mirror.useSketchMirror.getState().axis).toBeNull()
    expect(mirror.useSketchMirror.getState().accept()).toBe(false)
    mirror.useSketchMirror.getState().pick(choice(b))
    const preview = mirror.mirrorPreview(draft(), mirror.useSketchMirror.getState().axis)
    expect(preview?.ok).toBe(true)
    const history = draft().history.length
    expect(mirror.useSketchMirror.getState().accept()).toBe(true)
    expect(mirror.useSketchMirror.getState().open).toBe(false)
    const after = draft()
    expect(after.sketch.entities).toHaveLength(2 + 8)
    expect(after.history.length).toBe(history + 1)
    expect(after.selection).toEqual([])
    // Mirrored about x = 40 only.
    const copies = after.sketch.entities.slice(-4) as SketchLine[]
    const xs = copies.flatMap(l => [l.a[0], l.b[0]])
    expect(Math.min(...xs)).toBeCloseTo(60, 6); expect(Math.max(...xs)).toBeCloseTo(70, 6)
    store.getState().undoSketch()
    expect(draft().sketch.entities).toHaveLength(6)
  })
  it('takes a lone selected construction line as the mirror line, and mirrors at once with pieces + one', () => {
    const s = emptySketch(), a = addEntity(s, { kind: 'line', a: [0, 0], b: [0, 10], construction: true })
    const c = addEntity(s, { kind: 'circle', c: [8, 4], r: 1 })
    store.getState().startSketch({ kind: 'world', axis: 'z', offset: 0 }, XY, s.entities)
    select([a])
    actions.mirrorSelectedSketchEntities()
    expect(mirror.useSketchMirror.getState().axis?.entity).toBe(a)
    expect(draft().selection).toEqual([])
    mirror.useSketchMirror.getState().cancel()
    expect(draft().sketch.entities).toHaveLength(2)
    select([c, a])
    actions.mirrorSelectedSketchEntities()
    expect(mirror.useSketchMirror.getState().open).toBe(false)
    expect(draft().sketch.entities).toHaveLength(3)
    expect(draft().selection).toEqual([])
    expect(draft().sketch.constraints.some(k => k.kind === 'symmetric')).toBe(true)
  })
  it('reads the held line afresh: a moved line mirrors where it is now', () => {
    const s = emptySketch(), a = addEntity(s, { kind: 'line', a: [0, 0], b: [0, 10], construction: true })
    const c = addEntity(s, { kind: 'circle', c: [8, 4], r: 1 })
    store.getState().startSketch({ kind: 'world', axis: 'z', offset: 0 }, XY, s.entities)
    actions.mirrorSelectedSketchEntities()
    select([c])
    mirror.useSketchMirror.getState().pick(choice(a))
    const moved = draft().sketch.entities.map(e => e.id === a && e.kind === 'line' ? { ...e, a: [2, 0] as [number, number], b: [2, 10] as [number, number] } : e)
    store.setState(st => ({ sketchDraft: { ...st.sketchDraft!, sketch: { ...st.sketchDraft!.sketch, entities: moved } } }))
    expect(mirror.useSketchMirror.getState().accept()).toBe(true)
    close((draft().sketch.entities.at(-1) as SketchCircle).c, [-4, 4], 1e-6)
  })
  it('an original dragged takes its image along about a mirror line that stays put; the line dragged takes both', () => {
    // A short construction line far above a hexagon: the least turn of the
    // line would swing the image a long way, so the drag must leave it be.
    const s = emptySketch(), axis = addEntity(s, { kind: 'line', a: [0, 60], b: [0, 75], construction: true })
    const ids = profile(s, [30, -40])
    store.getState().startSketch({ kind: 'world', axis: 'z', offset: 0 }, XY, [])
    store.getState().setSketch(s)
    select([...ids, axis])
    actions.mirrorSelectedSketchEntities()
    expect(mirror.useSketchMirror.getState().open).toBe(false)
    const line = (id: number) => entityOf(draft().sketch, id) as SketchLine
    const image = (id: number) => (draft().sketch.entities.filter(e => e.kind === 'line' && !e.construction && !ids.includes(e.id)) as SketchLine[])
      .find(l => Math.hypot(l.a[0] + line(id).a[0], l.a[1] - line(id).a[1]) < 1e-6 && Math.hypot(l.b[0] + line(id).b[0], l.b[1] - line(id).b[1]) < 1e-6)!
    const copyOfTop = image(ids[2]).id
    // The hexagon's right corner (x+28, y+12) = (58, -28) dragged out.
    expect(store.getState().sketchDragStart([58, -28], 0.5)).toBe(true)
    for (let i = 1; i <= 10; i++) store.getState().sketchDrag([58 + 0.7 * i, -28 + 0.4 * i], 0.5, {})
    store.getState().sketchDragEnd()
    close(line(axis).a, [0, 60], 1e-6); close(line(axis).b, [0, 75], 1e-6)
    expect(Math.hypot(line(ids[1]).b[0] - 58, line(ids[1]).b[1] + 28)).toBeGreaterThan(1)
    const top = line(copyOfTop), orig = line(ids[2])
    close(top.a, [-orig.a[0], orig.a[1]], 1e-5); close(top.b, [-orig.b[0], orig.b[1]], 1e-5)
    // The line dragged by its body: both sides move as one mirror pair.
    expect(store.getState().sketchDragStart([0, 67], 0.5)).toBe(true)
    for (let i = 1; i <= 10; i++) store.getState().sketchDrag([0.5 * i, 67], 0.5, {})
    store.getState().sketchDragEnd()
    const l = line(axis), d = [l.b[0] - l.a[0], l.b[1] - l.a[1]], n = Math.hypot(d[0], d[1])
    const reflect = (p: readonly number[]) => { const t = ((p[0] - l.a[0]) * d[0] + (p[1] - l.a[1]) * d[1]) / (n * n), f = [l.a[0] + t * d[0], l.a[1] + t * d[1]]; return [2 * f[0] - p[0], 2 * f[1] - p[1]] }
    expect(Math.abs(l.a[0]) + Math.abs(l.b[0])).toBeGreaterThan(1)
    for (const id of ids) {
      const o = line(id), c = (draft().sketch.entities as SketchLine[]).find(e => e.kind === 'line' && Math.hypot(e.a[0] - reflect(o.a)[0], e.a[1] - reflect(o.a)[1]) < 1e-5)
      expect(c, 'image of ' + id).toBeTruthy()
      close(c!.b, reflect(o.b), 1e-5)
    }
  })
})

// 1.3.87: QUICKSURFACE leaves the view alone when a mirror is accepted. A
// sketch with reference chains (one made on a plane in CAD, a Multiple
// Sections station, a section kept) had them copied on every edit, and the
// sketch view takes a new array for a new slice: the sheet was laid again
// round the grown sketch and the view flew to it.
describe('an edit keeps the reference chains the view is laid on', () => {
  it('cloneSketch and Mirror share the array; pieces are still copied', () => {
    const s = emptySketch(), axis = addEntity(s, { kind: 'line', a: [0, 60], b: [0, 75], construction: true })
    const ids = addRectangle(s, [20, -30], [40, -15])
    s.referenceChains = [[[1, 2], [3, 4]]]
    const c = cloneSketch(s)
    expect(c.referenceChains).toBe(s.referenceChains)
    expect(c.entities).not.toBe(s.entities); expect(c.entities[0]).not.toBe(s.entities[0])
    const r = mirrorSelected(s, [...ids, axis]); expect(r.ok).toBe(true); if (!r.ok) return
    expect(r.sketch.referenceChains).toBe(s.referenceChains)
    expect(r.sketch.entities.length).toBe(s.entities.length + 4)
    expect(JSON.parse(JSON.stringify(r.sketch)).referenceChains).toEqual([[[1, 2], [3, 4]]])
    const none = cloneSketch(emptySketch()); expect('referenceChains' in none).toBe(false)
  })
})
