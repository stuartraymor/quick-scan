// SPDX-License-Identifier: AGPL-3.0-only
// Independent sketch edits. Inputs are immutable; failed edits return no partial sketch.
import type { Vec2 } from '../../../src/core/flat/types'
import { finiteSplineCrossings } from './cornerJoin'
import { isClosed, nearestOnSpline, splineCurve, splineEnd, splineStretch } from './sketchSpline'
import { tangentArc } from './draw'
import { mirrorPoint } from './mirrorRelation'
import { addConstraint, addEntity, anchorPoint, arcPoint, cloneSketch, constraintEntities, damagedPiece, entityOf, isDimension, nearestOnEntity, patternPieces, removeEntities, type Anchor, type AnchorAt, type Constraint, type OnTarget, type ConstraintInput, type EntityInput, type Sketch, type SketchEntity, type SketchLine } from './sketch'

export type SketchEditResult = { ok: true; sketch: Sketch; ids: number[] } | { ok: false; error: string }
const fail = (error: string): SketchEditResult => ({ ok: false, error })
const good = (sketch: Sketch, ids: number[]): SketchEditResult => ({ ok: true, sketch, ids })
const EPS = 1e-7
const TAU = 2 * Math.PI
const sub = (a: Vec2, b: Vec2): Vec2 => [a[0] - b[0], a[1] - b[1]]
const dot = (a: Vec2, b: Vec2) => a[0] * b[0] + a[1] * b[1]
const cross = (a: Vec2, b: Vec2) => a[0] * b[1] - a[1] * b[0]
const norm = (a: Vec2) => Math.hypot(...a)
const near = (a: Vec2, b: Vec2) => norm(sub(a, b)) < EPS
const lerp = (a: Vec2, b: Vec2, t: number): Vec2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
const mod = (a: number) => ((a % TAU) + TAU) % TAU
const selected = (s: Sketch, ids: readonly number[]) => s.entities.filter(e => ids.includes(e.id))
const lineIntersection = (a: SketchLine, b: SketchLine): Vec2 | null => {
  const u = sub(a.b, a.a), v = sub(b.b, b.a), det = cross(u, v)
  if (Math.abs(det) < EPS * norm(u) * norm(v)) return null
  return lerp(a.a, a.b, cross(sub(b.a, a.a), v) / det)
}
const free = (e: SketchEntity): EntityInput => {
  const { id: _id, fixed: _fixed, projected: _projected, source: _source, ...rest } = e
  const result = JSON.parse(JSON.stringify(rest)) as EntityInput
  if ('points' in result) delete result.points
  if ('scatter' in result) delete result.scatter
  return result
}

export function duplicateSelected(input: Sketch, ids: readonly number[], delta: Vec2 = [10, 0]): SketchEditResult {
  if (!delta.every(Number.isFinite)) return fail('The copy displacement must be finite.')
  if (!selected(input, ids).length) return fail('Select the pieces to duplicate.')
  const damaged = damagedPiece(input, ids)
  if (damaged) return fail(damaged)
  const sketch = cloneSketch(input)
  return good(sketch, patternPieces(sketch, ids, { kind: 'rectangular', count: 2, step: delta }).flat())
}

/** QUICKSURFACE's Mirror (8.0.128, read 2026-12-02): the pieces selected
 *  with exactly one construction line, mirrored about that line at once,
 *  each copy held to its original by Symmetric relations about it. */
export function mirrorSelected(input: Sketch, ids: readonly number[]): SketchEditResult {
  const pieces = selected(input, ids)
  const axes = pieces.filter((e): e is SketchLine => e.kind === 'line' && Boolean(e.construction))
  if (axes.length !== 1) return fail('Select the pieces and exactly one construction line to mirror about.')
  const axis = axes[0]
  return mirrorAbout(input, pieces.filter(e => e.id !== axis.id).map(e => e.id), { a: axis.a, b: axis.b, about: { line: axis.id } })
}

/** What a Symmetric relation names as its mirror line. */
export type SymmetricAbout = Extract<Constraint, { kind: 'symmetric' }>['about']

/** A mirror line: any two distinct points on it, in sheet millimetres. With
 *  `about` — the sketch line, sheet axis or plane it is — the copies stay
 *  mirror images: each is held to its original by Symmetric relations about
 *  it, as QUICKSURFACE does. Without it the copies are free. */
export interface MirrorAxis { a: Vec2; b: Vec2; about?: SymmetricAbout }

/** Whether a piece is its own mirror image about the line through `a` along
 *  the unit `u`: a copy of it would lie on it. */
function ownImage(e: SketchEntity, reflect: (p: Vec2) => Vec2, phi: number, tol: number): boolean {
  const same = (p: Vec2, q: Vec2) => norm(sub(p, q)) <= tol
  const onAxis = (p: Vec2) => same(reflect(p), p)
  if (e.kind === 'point') return onAxis(e.p)
  if (e.kind === 'circle') return onAxis(e.c)
  if (e.kind === 'line') return (onAxis(e.a) && onAxis(e.b)) || (same(reflect(e.a), e.b) && same(reflect(e.b), e.a))
  if (e.kind === 'arc') {
    if (!onAxis(e.c)) return false
    const start = mod(2 * phi - e.start - e.sweep), gap = Math.abs(start - mod(e.start))
    return Math.min(gap, TAU - gap) * Math.max(e.r, 1) <= tol
  }
  const pts = e.pts.map(reflect)
  return pts.every((p, i) => same(p, e.pts[i])) || pts.every((p, i) => same(p, e.pts[e.pts.length - 1 - i]))
}

/** Copies the pieces reflected about the line through `axis`. The pieces may
 *  lie anywhere — touching the line or far from it, past its ends: the line
 *  is taken as the whole straight line it lies on. Their exact definitions
 *  are reflected (ends, centres, control points, arc sweep, end directions)
 *  and the originals are left as they are. A piece that is its own mirror
 *  image (lying along the line, or centred on it and symmetric about it) is
 *  not copied: the copy would lie on it.
 *
 *  With `axis.about`, as QUICKSURFACE's Mirror (8.0.128, 2026-12-02): every
 *  copy is held to its original by Symmetric relations about the line — a
 *  line by its ends, an arc by its ends and centre, a circle or a point by
 *  its centre (a circle's size stays its own). Dimensions are not copied;
 *  the joins among the pieces are, and so are the relations the Symmetric
 *  ones do not already imply (a copied circle's Equal or Tangent, say). A
 *  copy's point that falls on its original's — an end lying on the line —
 *  is joined to it, so a half profile and its mirror make one closed
 *  profile. A spline's copy is held point by point (its ends and fit
 *  points or poles), as QUICKSURFACE ties it (read 2026-12-02, 1.3.88). */
export function mirrorAbout(input: Sketch, ids: readonly number[], axis: MirrorAxis): SketchEditResult {
  if (!axis.a.every(Number.isFinite) || !axis.b.every(Number.isFinite)) return fail('The mirror line must be finite.')
  const damaged = damagedPiece(input, ids)
  if (damaged) return fail(damaged)
  const d = sub(axis.b, axis.a), length = norm(d)
  if (length < EPS) return fail('The mirror line has no length.')
  const axisLine = axis.about && typeof axis.about === 'object' && 'line' in axis.about ? axis.about.line : null
  const chosen = selected(input, ids).filter(e => e.id !== axisLine)
  if (!chosen.length) return fail('Select at least one piece to mirror.')
  const anchor = axis.a, phi = Math.atan2(d[1], d[0])
  const reflect = (p: Vec2): Vec2 => mirrorPoint(p, anchor, [d[0] / length, d[1] / length])
  const tol = 1e-6 * (1 + Math.max(...chosen.flatMap(e => sketchExtent(e))))
  const pieces = chosen.filter(e => !ownImage(e, reflect, phi, tol))
  if (!pieces.length) return fail(chosen.length === 1 ? 'That piece is its own mirror image about this line: a copy would lie on it.' : 'Every piece selected is its own mirror image about this line: the copies would lie on them.')
  const copyIds = pieces.map(e => e.id)
  const sketch = cloneSketch(input), oldConstraints = new Set(sketch.constraints.map(c => c.id))
  const made = patternPieces(sketch, copyIds, { kind: 'rectangular', count: 2, step: [0, 0] }).flat()
  const set = new Set(made), arcs = new Set<number>()
  for (const e of sketch.entities) {
    if (!set.has(e.id)) continue
    if (e.kind === 'line') { e.a = reflect(e.a); e.b = reflect(e.b) }
    else if (e.kind === 'circle') e.c = reflect(e.c)
    else if (e.kind === 'arc') { e.c = reflect(e.c); e.start = mod(2 * phi - e.start - e.sweep); arcs.add(e.id) }
    else if (e.kind === 'point') e.p = reflect(e.p)
    else { e.pts = e.pts.map(reflect); if (e.startDir !== undefined) e.startDir = 2 * phi - e.startDir; if (e.endDir !== undefined) e.endDir = 2 * phi - e.endDir }
  }
  sketch.constraints = sketch.constraints.filter(c => {
    if (oldConstraints.has(c.id)) return true
    // Reflection reverses an arc's positive parameterization: rebind its ends.
    for (const key of ['p', 'q'] as const) {
      const anchor = key in c ? (c as unknown as Record<string, { entity?: number; at?: string }>)[key] : undefined
      if (anchor && anchor.entity !== undefined && arcs.has(anchor.entity)) {
        if (anchor.at === 'a') anchor.at = 'b'; else if (anchor.at === 'b') anchor.at = 'a'
      }
    }
    // A reflection turns counter-clockwise sweeps clockwise: an angle's
    // sector is swept the other way round to stay the same sector.
    if (c.kind === 'angle' && c.sector) { c.sector = { ...c.sector, flip: !c.sector.flip }; return true }
    if (c.kind !== 'horizontal' && c.kind !== 'vertical') return true
    const e = entityOf(sketch, c.entity)
    if (e?.kind !== 'line') return false
    const v = sub(e.b, e.a)
    if (Math.abs(v[1]) < EPS) { c.kind = 'horizontal'; return true }
    if (Math.abs(v[0]) < EPS) { c.kind = 'vertical'; return true }
    return false
  })
  if (axis.about) linkMirror(sketch, pieces, made, axis.about, oldConstraints, tol)
  return good(sketch, made)
}

/** The largest coordinate size a piece reaches, for a tolerance. */
function sketchExtent(e: SketchEntity): number[] {
  const abs = (p: Vec2) => [Math.abs(p[0]), Math.abs(p[1])]
  if (e.kind === 'line') return [...abs(e.a), ...abs(e.b)]
  if (e.kind === 'arc' || e.kind === 'circle') return [...abs(e.c), e.r]
  if (e.kind === 'point') return abs(e.p)
  return e.pts.flatMap(abs)
}

/** QUICKSURFACE's link between a mirror's copies and their originals (see
 *  mirrorAbout). The copies' new relations are pruned to what the
 *  Symmetric ones leave unsaid, so a mirror adds nothing redundant. */
function linkMirror(sketch: Sketch, originals: readonly SketchEntity[], copies: readonly number[], about: SymmetricAbout, before: ReadonlySet<number>, tol: number): void {
  const copySet = new Set(copies)
  const kindOf = (id: number) => entityOf(sketch, id)?.kind
  // Pinned whole by its Symmetric relations: a line, an arc, a point; a
  // circle only by its centre. A spline is held by its points but not its
  // end directions, so the relations it shares are kept.
  const held = (id: number) => { const k = kindOf(id); return k === 'line' || k === 'arc' || k === 'point' }
  const anchorHeld = (a: Anchor) => held(a.entity) || (kindOf(a.entity) === 'circle' && a.at === 'center')
  sketch.constraints = sketch.constraints.filter(c => {
    if (before.has(c.id)) return true
    if (isDimension(c)) return false
    if (c.kind === 'coincident') return true
    if (c.kind === 'concentric') return !(['arc', 'circle'].includes(kindOf(c.a) ?? '') && ['arc', 'circle'].includes(kindOf(c.b) ?? ''))
    if (c.kind === 'pointOn') return !(anchorHeld(c.p) && 'line' in c.on && held(c.on.line)) && !(anchorHeld(c.p) && 'curve' in c.on && held(c.on.curve))
    return !constraintEntities(c).every(held)
  })
  // The copies' anchors joined among themselves count once.
  const parent = new Map<string, string>()
  const key = (a: Anchor) => `${a.entity}:${a.at}`
  const find = (k: string): string => { let r = k; while (parent.has(r) && parent.get(r) !== r) r = parent.get(r)!; return r }
  for (const c of sketch.constraints) {
    if (before.has(c.id) || c.kind !== 'coincident' || !copySet.has(c.p.entity) || !copySet.has(c.q.entity)) continue
    const a = find(key(c.p)), b = find(key(c.q))
    if (a !== b) parent.set(a, b)
  }
  const done = new Set<string>()
  originals.forEach((orig, i) => {
    const copy = entityOf(sketch, copies[i])
    if (!copy) return
    // A reflection runs an arc the other way round: its start is the
    // image of the original's end.
    const pairs: [AnchorAt, AnchorAt][] =
      copy.kind === 'line' ? [['a', 'a'], ['b', 'b']]
        : copy.kind === 'arc' ? [['a', 'b'], ['b', 'a'], ['center', 'center']]
          : copy.kind === 'circle' || copy.kind === 'point' ? [['center', 'center']]
            // A spline point by point, in the same order: its ends as ends
            // (so a join between copies counts once), every other point by
            // its index; a closed one has no ends, only points.
            : copy.pts.map((_, i): [AnchorAt, AnchorAt] => { const at: AnchorAt = isClosed(copy) ? `p${i}` : i === 0 ? 'a' : i === copy.pts.length - 1 ? 'b' : `p${i}`; return [at, at] })
    for (const [ca, oa] of pairs) {
      const group = find(key({ entity: copy.id, at: ca }))
      if (done.has(group)) continue
      done.add(group)
      const q: Anchor = { entity: copy.id, at: ca }, p: Anchor = { entity: orig.id, at: oa }
      // On the line the copy's point is the original's own: joined, as
      // QUICKSURFACE's copy of a line ending on the axis starts there.
      if (norm(sub(anchorPoint(copy, ca), anchorPoint(orig, oa))) <= tol) {
        addConstraint(sketch, { kind: 'coincident', p: q, q: p })
        // And kept on the line, so the shared point dragged stays a mirror
        // point — unless something already holds it there.
        if (typeof about === 'object') {
          const on: OnTarget = 'line' in about ? { line: about.line } : { datum: about.datum }
          const same = (a: Anchor) => a.entity === p.entity && a.at === p.at
          const already = sketch.constraints.some(c =>
            (c.kind === 'pointOn' && same(c.p) && JSON.stringify(c.on) === JSON.stringify(on)) ||
            ('line' in about && c.kind === 'coincident' && ((same(c.p) && c.q.entity === about.line) || (same(c.q) && c.p.entity === about.line))))
          if (!already) addConstraint(sketch, { kind: 'pointOn', p, on })
        }
      } else addConstraint(sketch, { kind: 'symmetric', p, q, about })
    }
  })
}


/** Positive distance is left of a line's direction, inward on CCW round pieces.
 * Connected line corners use intersections. Curved joins and spline offsets are rejected. */
export function offsetSelected(input: Sketch, ids: readonly number[], distance: number): SketchEditResult {
  if (!Number.isFinite(distance) || Math.abs(distance) < EPS) return fail('Enter a finite nonzero offset.')
  const pieces = selected(input, ids)
  if (!pieces.length) return fail('Select the pieces to offset.')
  const damaged = damagedPiece(input, ids)
  if (damaged) return fail(damaged)
  if (pieces.some(e => e.kind !== 'line' && e.kind !== 'arc' && e.kind !== 'circle')) return fail('Offset currently supports lines, arcs and circles; select those pieces only.')
  const sketch = cloneSketch(input), copies = new Map<number, SketchEntity>(), made: number[] = []
  for (const e of pieces) {
    const copy = free(e)
    if (copy.kind === 'line') {
      const d = sub(copy.b, copy.a), len = norm(d)
      if (len < EPS) return fail('A selected line has no length.')
      const shift: Vec2 = [-d[1] * distance / len, d[0] * distance / len]
      copy.a = [copy.a[0] + shift[0], copy.a[1] + shift[1]]; copy.b = [copy.b[0] + shift[0], copy.b[1] + shift[1]]
    } else if (copy.kind === 'circle' || copy.kind === 'arc') {
      copy.r -= distance
      if (copy.r <= EPS) return fail('The offset would reduce a radius to zero or below.')
    }
    const id = addEntity(sketch, copy)
    made.push(id); copies.set(e.id, entityOf(sketch, id)!)
  }
  const joins: { p: { entity: number; at: 'a' | 'b' }; q: { entity: number; at: 'a' | 'b' } }[] = []
  for (let i = 0; i < pieces.length; i++) for (let j = i + 1; j < pieces.length; j++) {
    const a = pieces[i], b = pieces[j]
    if (a.kind !== 'line' || b.kind !== 'line') continue
    const ca = copies.get(a.id) as SketchLine, cb = copies.get(b.id) as SketchLine
    for (const at of ['a', 'b'] as const) for (const bt of ['a', 'b'] as const) if (near(a[at], b[bt])) {
      const p = lineIntersection(ca, cb)
      if (!p) {
        if (!near(ca[at], cb[bt])) return fail('Connected parallel lines must run in the same direction to offset together.')
      } else {
        if (norm(sub(p, a[at])) > Math.abs(distance) * 1000) return fail('The offset makes an excessively long corner; reduce the offset or edit that corner first.')
        ca[at] = p; cb[bt] = [...p]
      }
      joins.push({ p: { entity: ca.id, at }, q: { entity: cb.id, at: bt } })
    }
  }
  // Mixed joins require a real curve-intersection policy; do not claim to have joined them.
  for (const a of pieces) for (const b of pieces) {
    if (a.id >= b.id || (a.kind === 'line' && b.kind === 'line') || a.kind === 'circle' || b.kind === 'circle') continue
    const ends = (e: SketchEntity): Vec2[] => e.kind === 'line' ? [e.a, e.b] : e.kind === 'arc' ? [arcPoint(e, e.start), arcPoint(e, e.start + e.sweep)] : []
    if (ends(a).some(p => ends(b).some(q => near(p, q)))) return fail('Joined arc offsets are not supported yet. Offset a single arc or a line-only profile.')
  }
  for (const e of pieces) {
    if (e.kind !== 'line') continue
    const copy = copies.get(e.id) as SketchLine
    if (dot(sub(e.b, e.a), sub(copy.b, copy.a)) <= EPS) return fail('The offset collapses or reverses an edge. Reduce the distance.')
  }
  const shiftedLines = [...copies.values()].filter((e): e is SketchLine => e.kind === 'line')
  for (let i = 0; i < shiftedLines.length; i++) for (let j = i + 1; j < shiftedLines.length; j++) {
    const a = shiftedLines[i], b = shiftedLines[j], p = lineIntersection(a, b)
    if (!p || near(p, a.a) || near(p, a.b) || near(p, b.a) || near(p, b.b)) continue
    const ta = dot(sub(p, a.a), sub(a.b, a.a)) / dot(sub(a.b, a.a), sub(a.b, a.a))
    const tb = dot(sub(p, b.a), sub(b.b, b.a)) / dot(sub(b.b, b.a), sub(b.b, b.a))
    if (ta > EPS && ta < 1 - EPS && tb > EPS && tb < 1 - EPS) return fail('The offset intersects itself. Reduce the distance or offset pieces separately.')
  }
  for (const pair of joins) addConstraint(sketch, { kind: 'coincident', ...pair })
  return good(sketch, made)
}

/** Sketch Offset measures outward on a circle and to the right of a traced
 * line. A two-sided offset adds both sets of copies as a single edit. */
export function panelOffset(input: Sketch, ids: readonly number[], distance: number, twoSided: boolean): SketchEditResult {
  const first = offsetSelected(input, ids, -distance)
  if (!first.ok || !twoSided) return first
  const second = offsetSelected(first.sketch, ids, distance)
  return second.ok ? good(second.sketch, [...first.ids, ...second.ids]) : second
}

/** Angle bisector over the projected extents of the two finite segments. */
export function middleLineEnds(a: SketchLine, b: SketchLine): [Vec2, Vec2] | null {
  const da = sub(a.b, a.a), db = sub(b.b, b.a), la = norm(da), lb = norm(db)
  if (!(la > EPS && lb > EPS)) return null
  const sign = dot(da, db) < 0 ? -1 : 1
  const n1: Vec2 = [-da[1] / la, da[0] / la]
  const n2: Vec2 = [-sign * db[1] / lb, sign * db[0] / lb]
  const n: Vec2 = [n1[0] + n2[0], n1[1] + n2[1]], m = norm(n)
  const dir: Vec2 = [n[1] / m, -n[0] / m]
  const shift = dot(n2, sub(b.a, a.a)) / (m * m)
  const base: Vec2 = [a.a[0] + shift * n[0], a.a[1] + shift * n[1]]
  const t = [a.a, a.b, b.a, b.b].map(p => dot(sub(p, base), dir))
  const lo = Math.min(...t), hi = Math.max(...t), margin = 0.1 * (hi - lo)
  const at = (v: number): Vec2 => [base[0] + v * dir[0], base[1] + v * dir[1]]
  return [at(lo - margin), at(hi + margin)]
}

export function middleLineSelected(input: Sketch, ids: readonly number[]): SketchEditResult {
  const pieces = selected(input, ids)
  if (pieces.length !== 2 || pieces.some(e => e.kind !== 'line')) return fail('Select exactly two lines to create their middle line.')
  const [a, b] = pieces as SketchLine[]
  const ends = middleLineEnds(a, b)
  if (!ends) return fail('Both selected lines must have a nonzero length.')
  const [p, q] = ends
  const sketch = cloneSketch(input)
  return good(sketch, [addEntity(sketch, { kind: 'line', a: p, b: q })])
}

type Curve = Exclude<SketchEntity, { kind: 'point' }>
const closedCurve = (e: Curve) => e.kind === 'circle' || (e.kind === 'spline' && Boolean(e.closed))
function parameter(e: Curve, p: Vec2): number | null {
  if (e.kind === 'spline') {
    const fit = splineCurve(e), end = splineEnd(fit)
    return end > 0 ? nearestOnSpline(fit, p).t / end : null
  }
  if (e.kind === 'line') {
    const d = sub(e.b, e.a), t = dot(sub(p, e.a), d) / dot(d, d)
    return Number.isFinite(t) && t >= -EPS && t <= 1 + EPS ? Math.max(0, Math.min(1, t)) : null
  }
  const theta = mod(Math.atan2(p[1] - e.c[1], p[0] - e.c[0]) - (e.kind === 'arc' ? e.start : 0))
  if (e.kind === 'circle') return theta / TAU
  return theta <= e.sweep + EPS ? Math.min(1, theta / e.sweep) : null
}
function intersections(a: Curve, b: Curve): Vec2[] {
  if (a.kind === 'spline' || b.kind === 'spline') return finiteSplineCrossings(a, b)
  if (a.kind === 'line' && b.kind === 'line') {
    const p = lineIntersection(a, b)
    return p && parameter(a, p) !== null && parameter(b, p) !== null ? [p] : []
  }
  if (a.kind !== 'line' && b.kind === 'line') return intersections(b, a)
  let points: Vec2[] = []
  if (a.kind === 'line' && b.kind !== 'line') {
    const d = sub(a.b, a.a), f = sub(a.a, b.c), aa = dot(d, d), bb = 2 * dot(f, d), cc = dot(f, f) - b.r * b.r
    const disc = bb * bb - 4 * aa * cc
    if (aa < EPS || disc <= EPS) return [] // a tangent does not cut a region
    points = [(-bb - Math.sqrt(disc)) / (2 * aa), (-bb + Math.sqrt(disc)) / (2 * aa)].map(t => lerp(a.a, a.b, t))
  } else if (a.kind !== 'line' && b.kind !== 'line') {
    const d = sub(b.c, a.c), len = norm(d)
    if (len < EPS || len >= a.r + b.r - EPS || len <= Math.abs(a.r - b.r) + EPS) return []
    const x = (a.r * a.r - b.r * b.r + len * len) / (2 * len), h = Math.sqrt(Math.max(0, a.r * a.r - x * x))
    const mid: Vec2 = [a.c[0] + d[0] * x / len, a.c[1] + d[1] * x / len]
    points = [[mid[0] - d[1] * h / len, mid[1] + d[0] * h / len], [mid[0] + d[1] * h / len, mid[1] - d[0] * h / len]]
  }
  return points.filter(p => parameter(a, p) !== null && parameter(b, p) !== null)
}

/** Remove only the clicked span between existing intersections. What is
 * kept stays what it was: its untouched ends keep their joins, each kept
 * piece keeps the relations that still describe it (horizontal, vertical,
 * parallel, perpendicular, collinear, concentric, an arc's radius, Fix), and
 * each new end lies on the piece that cut it. A length, a distance or an
 * angle given to the whole piece is dropped: it no longer describes it. */
export function trimAt(input: Sketch, entityId: number, point: Vec2, deleteUncut = false): SketchEditResult {
  return trimSpan(input, entityId, point, deleteUncut, input.entities, entityId)
}

function trimSpan(input: Sketch, entityId: number, point: Vec2, deleteUncut: boolean, cutters: readonly SketchEntity[], sourceId: number, survivors?: Map<number, number[]>): SketchEditResult {
  const e = entityOf(input, entityId)
  if (!e || e.kind === 'point') return fail('Select a sketch curve to trim.')
  if (e.projected) return fail('Projected geometry must be detached before trimming.')
  if (!point.every(Number.isFinite)) return fail('The trim point must be finite.')
  const damaged = damagedPiece(input, [entityId])
  if (damaged) return fail(damaged)
  const t = parameter(e, point)
  if (t === null) return fail('Click on the span to trim.')
  const crossings = cutters.flatMap(other => other.id !== sourceId && other.kind !== 'point' ? intersections(e, other).map(p => ({ t: parameter(e, p)!, by: other, p })) : [])
  const cuts = crossings.map(c => c.t)
    .filter(x => closedCurve(e) || (x > EPS && x < 1 - EPS)).sort((a, b) => a - b).filter((x, i, a) => !i || Math.abs(x - a[i - 1]) > EPS)
  if (!cuts.length || (closedCurve(e) && cuts.length < 2)) {
    if (!deleteUncut) return fail('The selected span needs intersections with other sketch pieces.')
    const sketch = cloneSketch(input)
    removeEntities(sketch, [entityId])
    return good(sketch, [])
  }
  const sketch = cloneSketch(input)
  const held = sketch.constraints.filter(c => constraintTouches(c, e.id))
  removeEntities(sketch, [e.id])
  const spans: [number, number][] = []
  if (closedCurve(e)) {
    const lower = [...cuts].reverse().find(x => x < t - EPS) ?? cuts[cuts.length - 1] - 1
    const upper = cuts.find(x => x > t + EPS) ?? cuts[0] + 1
    if (cuts.some(x => Math.abs(x - t) < EPS)) return fail('Click inside the span, away from an intersection.')
    spans.push([upper, lower + 1])
  } else {
    const limits = [0, ...cuts, 1], i = limits.findIndex((x, i) => i < limits.length - 1 && t >= x && t <= limits[i + 1])
    if (i < 0 || cuts.some(x => Math.abs(x - t) < EPS)) return fail('Click inside the span, away from an intersection.')
    if (limits[i] > EPS) spans.push([0, limits[i]])
    if (limits[i + 1] < 1 - EPS) spans.push([limits[i + 1], 1])
  }
  const kept = spans.filter(([a, b]) => b - a > EPS)
  const flags = { ...(e.fixed ? { fixed: true } : {}), ...(e.construction ? { construction: true } : {}) }
  const made: number[] = []
  for (const [a, b] of kept) {
    if (e.kind === 'spline') {
      const fit = splineCurve(e), end = splineEnd(fit)
      const curve = splineStretch(fit, a * end, b * end)
      if (!curve || curve.knots.length !== curve.poles.length - 2) return fail('The trimmed spline cannot be represented exactly.')
      made.push(addEntity(sketch, { kind: 'spline', pts: curve.poles, controlKnots: curve.knots, ...flags }))
    } else if (e.kind === 'line') {
      made.push(addEntity(sketch, { kind: 'line', a: lerp(e.a, e.b, a), b: lerp(e.a, e.b, b), ...flags }))
    } else {
      const angle = e.kind === 'arc' ? e.sweep : TAU, start = e.kind === 'arc' ? e.start : 0
      made.push(addEntity(sketch, { kind: 'arc', c: [...e.c], r: e.r, start: mod(start + a * angle), sweep: (b - a) * angle, ...flags }))
    }
  }
  keepTrimRelations(sketch, e, held, made, kept, crossings, survivors)
  return good(sketch, made)
}

/** Intersections use the complete segments between pointer samples, so a
 * fast sweep still cuts a narrow curve. Keep the source IDs until release
 * and map a later crossing onto the surviving span of the same piece. */
export function trimStroke(input: Sketch, path: readonly Vec2[], reach: number): SketchEditResult {
  if (!path.length) return fail('Drag across a sketch curve.')
  const hits: { id: number; p: Vec2 }[] = []
  const curves = input.entities.filter((e): e is Curve => e.kind !== 'point')
  const points = input.entities.filter(e => e.kind === 'point')
  const nearest = (p: Vec2) => {
    let best = reach
    let hit: typeof hits[number] | null = null
    for (const e of input.entities) {
      const q = nearestOnEntity(e, p)
      if (q.dist <= best) { hit = { id: e.id, p: q.point }; best = q.dist }
    }
    if (hit) hits.push(hit)
  }
  nearest(path[0])
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i]
    if (near(a, b)) continue
    const stroke: SketchLine = { id: -1, kind: 'line', a, b }
    const segment = curves.flatMap(e => intersections(stroke, e).map(p => ({ id: e.id, p })))
    for (const e of points) {
      if (nearestOnEntity(stroke, e.p).dist <= reach) segment.push({ id: e.id, p: e.p })
    }
    hits.push(...segment.sort((u,v) => norm(sub(a,u.p)) - norm(sub(a,v.p))))
  }
  if (path.length > 1) nearest(path[path.length-1])
  let sketch = input, message = 'The stroke missed the sketch geometry.'
  const survivors = new Map<number, number[]>()
  for (const hit of hits) {
    const ids = survivors.get(hit.id) ?? [hit.id]
    const piece = ids.map(id => entityOf(sketch,id)).find(e => e && nearestOnEntity(e,hit.p).dist <= EPS * 10)
    if (!piece) continue
    if (piece.projected) { message = 'Projected geometry must be detached before trimming.'; continue }
    if (piece.kind === 'point') {
      sketch = cloneSketch(sketch)
      removeEntities(sketch, [piece.id])
      survivors.set(hit.id, [])
      continue
    }
    const result = trimSpan(sketch, piece.id, hit.p, true, input.entities, hit.id, survivors)
    if (!result.ok) { message = result.error; continue }
    sketch = result.sketch
    survivors.set(hit.id, [...ids.filter(id => id !== piece.id), ...result.ids])
  }
  return sketch === input ? fail(message) : good(sketch, [])
}

/** Whether a constraint names the piece. */
function constraintTouches(c: Constraint, id: number): boolean {
  return trimRefs(c).includes(id)
}
function trimRefs(c: Constraint): number[] {
  switch (c.kind) {
    case 'coincident': return [c.p.entity, c.q.entity]
    case 'symmetric': return [c.p.entity, c.q.entity, ...(typeof c.about === 'object' && 'line' in c.about ? [c.about.line] : [])]
    case 'horizontal': case 'vertical': case 'length': case 'radius': case 'diameter': case 'arcLength': return [c.entity]
    case 'parallel': case 'perpendicular': case 'tangent': case 'concentric': case 'equal': case 'angle': return [c.a, c.b]
    case 'distance': return [c.p.entity, ...('entity' in c.q ? [c.q.entity] : 'line' in c.q ? [c.q.line] : [])]
    case 'pointOn': return [c.p.entity, ...('line' in c.on ? [c.on.line] : 'curve' in c.on ? [c.on.curve] : [])]
    case 'collinear': return [c.line, ...('line' in c.on ? [c.on.line] : [])]
  }
}

/** The relations a trimmed piece's kept spans carry on — see trimAt. */
function keepTrimRelations(sketch: Sketch, e: Curve, held: readonly Constraint[], made: readonly number[], spans: readonly [number, number][], crossings: readonly { t: number; by: Curve; p: Vec2 }[], survivors?: Map<number, number[]>): void {
  if (!made.length) return
  const first = spans[0][0] < EPS && !closedCurve(e) ? made[0] : null
  const last = spans[spans.length - 1][1] > 1 - EPS && !closedCurve(e) ? made[made.length - 1] : null
  /** The kept end an anchor of the old piece is now, or null if it was cut away. */
  const moved = (p: Anchor): Anchor | null => {
    if (p.entity !== e.id) return p
    if (p.at === 'a') return first === null ? null : { entity: first, at: 'a' }
    if (p.at === 'b') return last === null ? null : { entity: last, at: 'b' }
    // A round piece's centre is every kept span's centre; a line's middle is gone.
    return (e.kind === 'circle' || e.kind === 'arc') && p.at === 'center' ? { entity: made[0], at: 'center' } : null
  }
  /** The kept span a point of the old piece lies on. */
  const spanAt = (p: Vec2): number | null => {
    const t = parameter(e, p)
    if (t === null) return null
    const i = spans.findIndex(([a, b]) => (t >= a - EPS && t <= b + EPS) || (closedCurve(e) && t + 1 >= a - EPS && t + 1 <= b + EPS))
    return i < 0 ? null : made[i]
  }
  const add = (c: ConstraintInput) => { addConstraint(sketch, c) }
  const strip = <T extends Constraint>(c: T) => { const { id: _id, place: _place, ...rest } = c; void _id; void _place; return rest as unknown as ConstraintInput }
  const joinedTo = new Map<number, Set<number>>()
  for (const c of held) {
    switch (c.kind) {
      case 'horizontal': case 'vertical':
        for (const id of made) add({ ...strip(c), entity: id } as ConstraintInput)
        break
      case 'parallel': case 'perpendicular':
        if (c.a === c.b) break
        for (const id of made) add({ ...strip(c), a: c.a === e.id ? id : c.a, b: c.b === e.id ? id : c.b } as ConstraintInput)
        break
      case 'concentric':
        for (const id of made) add({ ...strip(c), a: c.a === e.id ? id : c.a, b: c.b === e.id ? id : c.b } as ConstraintInput)
        break
      case 'equal':
        // Radii stay equal; a line's length is no longer what it was.
        if (e.kind === 'circle' || e.kind === 'arc') add({ ...strip(c), a: c.a === e.id ? made[0] : c.a, b: c.b === e.id ? made[0] : c.b } as ConstraintInput)
        break
      case 'radius': case 'diameter':
        add({ ...strip(c), entity: made[0] } as ConstraintInput)
        break
      case 'collinear':
        if (c.line === e.id) for (const id of made) add({ ...strip(c), line: id } as ConstraintInput)
        else if ('line' in c.on && c.on.line === e.id) add({ ...strip(c), on: { line: made[0] } } as ConstraintInput)
        break
      case 'coincident': {
        const p = moved(c.p), q = moved(c.q)
        if (!p || !q) break
        add({ ...strip(c), p, q } as ConstraintInput)
        const mine = c.p.entity === e.id ? p : q, other = c.p.entity === e.id ? c.q.entity : c.p.entity
        if (!joinedTo.has(mine.entity)) joinedTo.set(mine.entity, new Set())
        joinedTo.get(mine.entity)!.add(other)
        break
      }
      case 'pointOn': {
        if (c.p.entity === e.id) {
          const p = moved(c.p)
          if (p) add({ ...strip(c), p } as ConstraintInput)
        } else {
          // Another piece's point resting on this one: on the span under it.
          const other = entityOf(sketch, c.p.entity)
          const id = other ? spanAt(anchorPoint(other, c.p.at)) : null
          if (id !== null) add({ ...strip(c), on: e.kind === 'line' ? { line: id } : { curve: id } } as ConstraintInput)
        }
        break
      }
      default:
        break
    }
  }
  // A tangency is kept where the two still meet at a kept end.
  for (const c of held) {
    if (c.kind !== 'tangent') continue
    const other = c.a === e.id ? c.b : c.a
    for (const id of made) if (joinedTo.get(id)?.has(other)) add({ ...strip(c), a: c.a === e.id ? id : c.a, b: c.b === e.id ? id : c.b } as ConstraintInput)
  }
  // The spans of one round piece stay one circle.
  if (e.kind === 'circle' || e.kind === 'arc') for (const id of made.slice(1)) { add({ kind: 'concentric', a: made[0], b: id }); add({ kind: 'equal', a: made[0], b: id }) }
  // Each new end lies on what cut it: joined to the cutter's end where the
  // cut is at one, held on the cutter otherwise.
  const full = closedCurve(e)
  spans.forEach(([a, b], i) => {
    const ends: [number, 'a' | 'b'][] = []
    if (full || a > EPS) ends.push([a, 'a'])
    if (full || b < 1 - EPS) ends.push([b, 'b'])
    for (const [t, at] of ends) {
      const cut = crossings.find(c => Math.abs(c.t - t) < 1e-6 || Math.abs(c.t - (t - 1)) < 1e-6 || Math.abs(c.t - (t + 1)) < 1e-6)
      if (!cut) continue
      const candidates = survivors?.get(cut.by.id) ?? [cut.by.id]
      const by = candidates.map(id => entityOf(sketch, id)).find(piece => piece && nearestOnEntity(piece, cut.p).dist < EPS * 10)
      if (!by || by.kind === 'point') continue
      const p: Anchor = { entity: made[i], at }
      const end = closedCurve(by) ? null : (['a', 'b'] as const).find(k => near(anchorPoint(by, k), cut.p))
      if (end) add({ kind: 'coincident', p, q: { entity: by.id, at: end } })
      else add({ kind: 'pointOn', p, on: by.kind === 'line' ? { line: by.id } : { curve: by.id } })
    }
  })
}

export function slotFromSide(input: Sketch, a: Vec2, b: Vec2, opposite: Vec2): SketchEditResult {
  const axis = sub(b, a), length = norm(axis)
  if (!(length > EPS)) return fail('Pick two different endpoints for the first side.')
  const n: Vec2 = [-axis[1] / length, axis[0] / length]
  const width = (opposite[0] - a[0]) * n[0] + (opposite[1] - a[1]) * n[1]
  const centre = (p: Vec2): Vec2 => [p[0] + n[0] * width / 2, p[1] + n[1] * width / 2]
  const from = centre(a), to = centre(b), result = slotSketch(input, from, to, Math.abs(width))
  if (!result.ok) return result
  const axisId = addEntity(result.sketch, { kind: 'line', a: from, b: to, construction: true })
  addConstraint(result.sketch, { kind: 'coincident', p: { entity: axisId, at: 'a' }, q: { entity: result.ids[3], at: 'center' } })
  addConstraint(result.sketch, { kind: 'coincident', p: { entity: axisId, at: 'b' }, q: { entity: result.ids[1], at: 'center' } })
  return result
}

export function slotSketch(input: Sketch, from: Vec2, to: Vec2, width: number): SketchEditResult {
  const d = sub(to, from), length = norm(d), r = width / 2
  if (![...from, ...to, width].every(Number.isFinite) || length < EPS || r <= EPS) return fail('A slot needs two different centres and a positive width.')
  const n: Vec2 = [-d[1] / length, d[0] / length], phi = Math.atan2(n[1], n[0])
  const offset = (p: Vec2, side: number): Vec2 => [p[0] + n[0] * r * side, p[1] + n[1] * r * side]
  const sketch = cloneSketch(input)
  const l = addEntity(sketch, { kind: 'line', a: offset(from, 1), b: offset(to, 1) })
  const end = addEntity(sketch, { kind: 'arc', c: [...to], r, start: phi + Math.PI, sweep: Math.PI })
  const right = addEntity(sketch, { kind: 'line', a: offset(to, -1), b: offset(from, -1) })
  const start = addEntity(sketch, { kind: 'arc', c: [...from], r, start: phi, sweep: Math.PI })
  for (const [a, at, b, bt] of [[l, 'b', end, 'b'], [end, 'a', right, 'a'], [right, 'b', start, 'b'], [start, 'a', l, 'a']] as const) addConstraint(sketch, { kind: 'coincident', p: { entity: a, at }, q: { entity: b, at: bt } })
  for (const [a, b] of [[l, end], [right, end], [right, start], [l, start]]) addConstraint(sketch, { kind: 'tangent', a, b })
  addConstraint(sketch, { kind: 'equal', a: end, b: start })
  return good(sketch, [l, end, right, start])
}


/** Arc leaving a selected line end tangent to that line, with an optional joined end. */
export function tangentArcSketch(input: Sketch, lineId: number, at: 'a' | 'b', point: Vec2, end?: { entity: number; at: 'a' | 'b' }): SketchEditResult {
  const line = entityOf(input, lineId)
  if (line?.kind !== 'line') return fail('Start a tangent arc at a line endpoint.')
  const d = sub(line.b, line.a), length = norm(d)
  if (length < EPS || !point.every(Number.isFinite)) return fail('The tangent line must have a length and the endpoint must be finite.')
  const start = line[at], sign = at === 'b' ? 1 : -1
  return directedArcSketch(input, start, [sign * d[0] / length, sign * d[1] / length], point, end, { entity: lineId, at })
}

/** A free tangent direction defines the initial arc without adding a
 * construction entity. An existing start line also supplies a tangency. */
export function directedArcSketch(input: Sketch, start: Vec2, direction: Vec2, point: Vec2, end?: Anchor, source?: Anchor): SketchEditResult {
  const length = norm(direction)
  if (!(length > EPS) || ![...direction, ...start, ...point].every(Number.isFinite)) return fail('Pick a distinct point for the tangent direction.')
  const shape = tangentArc(start, [direction[0] / length, direction[1] / length], point)
  if (!shape) return fail('Move the endpoint away from the straight tangent direction to form an arc.')
  if (source && end?.entity === source.entity) return fail('The second endpoint must belong to a different piece.')
  const endpoint = end ? entityOf(input, end.entity) : null
  if (end && (!endpoint || !near(anchorPoint(endpoint, end.at), point))) return fail('The endpoint reference no longer matches the picked line end.')
  const sketch = cloneSketch(input), { startsAtP, ...arc } = shape
  const id = addEntity(sketch, { kind: 'arc', ...arc })
  if (source) {
    addConstraint(sketch, { kind: 'coincident', p: { entity: id, at: startsAtP ? 'a' : 'b' }, q: source })
    addConstraint(sketch, { kind: 'tangent', a: id, b: source.entity })
  }
  if (end) addConstraint(sketch, { kind: 'coincident', p: { entity: id, at: startsAtP ? 'b' : 'a' }, q: end })
  return good(sketch, [id])
}
