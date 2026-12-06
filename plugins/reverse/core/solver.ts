// SPDX-License-Identifier: AGPL-3.0-only
// One solver for the sketch: constrained least squares.
//
// A fitted piece keeps the slice points it was segmented from, and they are
// soft data — the residual of every point off its line or arc, weighted by
// the chain's scatter, is what the solver minimises. A relation or a typed
// dimension is a hard equation. Rather than eliminate the hard equations,
// which would need a different elimination for every combination of
// relations, they go into the same least squares at a weight so far above
// the soft data that they are met to a fraction of a micron while the soft
// data settles the rest; afterwards their residuals are read back, and one
// that could not be met — a dimension that fights another, a relation the
// geometry cannot satisfy — is reported as such rather than split down the
// middle. Free geometry, with no points behind it, gets a weak wish to stay
// where it was drawn, so a rectangle sketched by hand keeps its size unless
// a dimension says otherwise, and no parameter is ever left to float.
//
// Levenberg–Marquardt on the stacked residual, with the Jacobian taken by
// finite differences piece by piece: every residual block names the few
// parameters it depends on, so a sketch of a hundred pieces costs a hundred
// small blocks rather than one dense wall. The normal equations are solved
// directly — a sketch has a few hundred parameters at most.

import { countBelowThreshold } from './sketchRank'
import { choleskySolve, solveLinear } from '../../../src/core/fit/linalg'
import type { Vec2 } from '../../../src/core/flat/types'
import { dot2, len2, normalize2, perp2, sub2 } from '../../../src/core/flat/vec2'
import { traceLine, traceOf, traceOffset, type DatumPlane, type DatumTrace } from './datums'
import { measureAngleDimension, sectorSweep } from './angleSector'
import {
  anchorPoint,
  constraintEntities,
  isDimension,
  isDriven,
  arcPoint,
  rimRadius,
  splineJoint,
  type Anchor,
  type Constraint,
  type DistanceAxis,
  type DistanceEdge,
  type Sketch,
  type SketchArc,
  type SketchEntity,
  type SketchSpline,
} from './sketch'
import { isClosed, nearestOnSpline, splineAt, splineCurve, splineDirAt, splineEnd } from './sketchSpline'

/** How the hard equations outweigh the soft data, whose weight is 1/σ — a
 *  few tens for a scan. Squared in the normal equations, so the span from
 *  the weakest term to this one is what the solve's conditioning has to
 *  carry; the columns are scaled to unit diagonal before every solve, which
 *  is what lets a constraint be met to well under a micron against slice
 *  points scattered by a tenth of a millimetre. */
const HARD_WEIGHT = 1e4
/** The stay-put weight of free geometry, against soft data of weight 1/σ. */
const FREE_WEIGHT = 1e-1
/** The stay-put weight while a drag is in the hand: still a hundredth of
 *  the hand's pull, so the dragged point lags it by a ten-thousandth of
 *  what it fights — but strong enough that the solve slides the pieces
 *  round their relations to the least move within a frame. At FREE_WEIGHT
 *  a dimensioned line's free end crawled round its length, sixty
 *  iterations leaving it millimetres short of where SOLIDWORKS puts it. */
const DRAG_REST_WEIGHT = 1
/** How much more a round piece's radius stays put than its centre where a
 *  gap or a span is measured on its rim. */
const RIM_KEEP = 300
/** The pull of a dragged point towards the cursor: well above the stay-put
 *  and the soft data, so the point follows the hand and the rest of the
 *  sketch gives way — but under the hard equations, so a point dragged off
 *  its horizontal slides along it rather than breaking it. A hand that
 *  fights a relation still bends it by a ten-thousandth of the drag, which
 *  a long drag takes past the tolerance below: so a pulled solve ends with
 *  the pull let go and the relations closed exactly from where it got to. */
const PULL_WEIGHT = 1e2
/** While a drag is in the hand, how much more a round piece the hand is not
 *  on keeps its radius, and its centre, than its ends' angles. SOLIDWORKS
 *  (2026, observed 2026-12-01): a line tangent at an arc's end, dragged by
 *  its far end, slides the joint round the arc, which keeps its centre and
 *  radius; a line tangent to a free circle, turned, carries the circle along
 *  whole, its radius unchanged. Radius before centre, centre before angles. */
const DRAG_RADIUS_KEEP = 100
const DRAG_CENTRE_KEEP = 30
/** While a drag is in the hand, how much more a line not held by an end
 *  keeps its direction than its ends their places. */
const DRAG_DIRECTION_KEEP = 100
/** How far (mm) past the least-squares answer a ring's answer may leave
 *  the dragged point, and leave a relation open, and still be taken; and a
 *  drag step's brief solve (iterations) of each ring. */
const RING_REACH = 1e-2
const RING_CLOSE = 1e-4
const RING_QUICK_ITERATIONS = 8
/** The other stay-put terms' weight in that pass: barely there, only to keep
 *  a direction nothing else decides (where along its curve a spline's point
 *  sits) from wandering. */
const SPARSE_REST_WEIGHT = 1e-3
/** What a round piece's radius changing costs, against its points moving. */
const SPARSE_RADIUS = 1
/** How much more a carried round piece's centre and radius stay than its
 *  ends in that pass. */
const SPARSE_ARC_KEEP = 3
/** A held piece's points' scale in that pass, the freed pieces' at 1 and a
 *  freed radius at the trade below. */
const SPARSE_HOLD = 1e3
const SPARSE_RADIUS_TRADE = Math.SQRT1_2
/** A line dragged by one end turns about its other end: that end holds
 *  against the hand (above its pull, under the relations), and a line
 *  joined there swings whole about it, keeping its length. */
const PIVOT_HOLD_WEIGHT = 1e3
const PIVOT_LENGTH_KEEP = 10
// How much farther than with every piece free the ends of a line dragged by
// its body may go before the next ring of pieces is freed to share the move.
const BODY_SPREAD = 1.5
// The weight of a body-dragged line's ends against the pieces freed round
// them, under the rings.
const BODY_END_KEEP = 10
// Rounds of closing the gap the ends' weight leaves to the hand.
const BODY_CLOSE_ROUNDS = 4

/** The pieces a relation ties together. */
function piecesOf(c: Constraint): number[] {
  const of = (q: unknown): number[] => (q && typeof q === 'object' && 'entity' in q ? [(q as Anchor).entity] : q && typeof q === 'object' && 'line' in q ? [(q as { line: number }).line] : q && typeof q === 'object' && 'curve' in q ? [(q as { curve: number }).curve] : [])
  switch (c.kind) {
    case 'coincident':
      return [c.p.entity, c.q.entity]
    case 'parallel': case 'perpendicular': case 'tangent': case 'concentric': case 'equal': case 'angle':
      return [c.a, c.b]
    case 'pointOn':
      return [c.p.entity, ...of(c.on)]
    case 'collinear':
      return [c.line, ...of(c.on)]
    case 'symmetric':
      return [c.p.entity, c.q.entity, ...(typeof c.about === 'object' ? of(c.about) : [])]
    case 'distance':
      return [c.p.entity, ...of(c.q)]
    default:
      return []
  }
}

/** A piece's points (a line's ends; an arc's centre, ends and radius; a
 *  circle's centre and radius; a spline's fit points) as they stood, one
 *  group each: the drag's fewest-points pass weighs each group by how far it
 *  moved. */
function pointStay(e: SketchEntity, at: number, init: Float64Array, keep = 1): Block {
  const n = init.length
  const read = (xs: ArrayLike<number>, o: number): number[] => {
    switch (e.kind) {
      case 'arc': {
        const [cx, cy, r, a0, sw] = [xs[o], xs[o + 1], xs[o + 2], xs[o + 3], xs[o + 4]]
        return [cx * keep, cy * keep, cx + r * Math.cos(a0), cy + r * Math.sin(a0), cx + r * Math.cos(a0 + sw), cy + r * Math.sin(a0 + sw), r * SPARSE_RADIUS * keep]
      }
      case 'circle':
        return [xs[o] * keep, xs[o + 1] * keep, xs[o + 2] * SPARSE_RADIUS * keep]
      default:
        return Array.from({ length: n }, (_, i) => xs[o + i])
    }
  }
  const was = read(init, 0)
  const pairs = e.kind === 'arc' ? 3 : e.kind === 'circle' ? 1 : e.kind === 'spline' ? e.pts.length : n / 2
  const groups = was.map((_, i) => (i < 2 * pairs ? (i % 2 === 0 ? [i, i + 1] : []) : [i])).filter((g) => g.length > 0)
  const scale = new Float64Array(was.length).fill(1)
  return {
    params: Array.from({ length: n }, (_, i) => at + i),
    weight: 1,
    stay: true,
    sparse: { scale, groups, radius: e.kind === 'arc' ? 6 : e.kind === 'circle' ? 2 : -1, entity: e.id },
    eval: (xs) => read(xs, at).map((v, i) => (v - was[i]) * scale[i]),
  }
}
/** Whether a piece lies on a closed profile: its two ends joined to each
 *  other through other pieces. */
function onLoop(sketch: Sketch, id: number): boolean {
  const links = new Map<number, Set<number>>()
  const fromA = new Set<number>(), fromB = new Set<number>()
  for (const c of sketch.constraints) {
    if (c.kind !== 'coincident' || c.p.entity === c.q.entity) continue
    for (const [m, o] of [[c.p, c.q], [c.q, c.p]] as const) {
      if (m.entity === id) { if (m.at === 'a') fromA.add(o.entity); else if (m.at === 'b') fromB.add(o.entity) }
      else if (o.entity !== id) {
        if (!links.has(m.entity)) links.set(m.entity, new Set())
        links.get(m.entity)!.add(o.entity)
      }
    }
  }
  const seen = new Set(fromA), queue = [...fromA]
  while (queue.length > 0) {
    const n = queue.pop()!
    if (fromB.has(n)) return true
    for (const q of links.get(n) ?? []) if (!seen.has(q)) { seen.add(q); queue.push(q) }
  }
  return false
}
/** The iterations the let-go pass is allowed: it starts within microns of
 *  its answer, and one or two steps are all it takes. */
const RELEASE_ITERATIONS = 6
/** A hard residual over this, in millimetres, after convergence is a
 *  constraint the solver could not meet. */
const UNMET_TOLERANCE = 1e-6
/** A relation held open by more than this against fitted pieces is closed
 *  by a pass without the slice points. */
const CLOSE_FROM = 1e-7
/** Slice points per piece the residuals are taken over — more buys nothing a
 *  fit at this scale can use. */
const MAX_POINTS = 240
/** The least an unknown is damped by, as a share of the stiffest unknown of
 *  its own piece — see the descent. */
const DAMP_SHARE = 0.05
const MAX_ITERATIONS = 60
/** The iterations a quick solve is allowed — one step of a drag, run
 *  again next frame from where this one got to, and run in full when the
 *  hand lets go. Every iteration is a dense solve over the whole sketch,
 *  and a dozen pieces of a real part make that tens of milliseconds. */
const QUICK_ITERATIONS = 4
/** The most times a fitted spline's points find their feet on the curve
 *  again within one solve. */
const REFIT_ROUNDS = 24

/** A point being dragged: the anchor and where the hand is. */
export interface Pull {
  anchor: Anchor
  to: Vec2
  /** Pulled along this unit direction only: the anchor may slip across it.
   *  A line taken by its body is pulled square to itself, so it passes
   *  through the hand while its ends slide where its neighbours let them
   *  (QUICKSURFACE 8.0.128, observed 2026-12-01). */
  only?: Vec2
  /** The anchor (a round piece's centre) held this far from `to`: the rim,
   *  not the centre, goes through the hand. An arc whose radius a dimension
   *  drives, dragged by its body, moves whole until its rim passes through
   *  the hand (QUICKSURFACE 8.0.128, observed 2026-12-01). */
  rim?: number
}

export interface SolveOptions {
  /** Keep the snap target at its preview position during drop inference. */
  snapTarget?: number
  /** Restoring a solved snapshot or joining exact carriers must not refit
   * otherwise satisfied geometry. Still solve if any hard equation fails. */
  preserveSatisfied?: boolean
  /** Points being dragged, pulled to the cursor while everything else
   *  follows the constraints. */
  pull?: readonly Pull[]
  /** Where each piece is to stay, by id, in place of where the solve
   *  starts: the sketch as it stood when a drag began. Every step of a drag
   *  is then the least move from there to the hand, wherever the hand went
   *  on the way — SOLIDWORKS's drag does not depend on the path (observed
   *  2026-12-01: a dimensioned line's end taken up and round and back ends
   *  where a straight drag to the same spot ends). The solve still starts
   *  from where the last step left the sketch. */
  rest?: readonly SketchEntity[]
  /** A step of a drag: a few iterations from where the sketch stands and
   *  a looser stop, so a frame is not held up — the full solve follows
   *  when the hand lets go. */
  quick?: boolean
  /** The part's coordinate planes as lines in this sketch's sheet — what a
   *  dimension to a plane is held against. They follow from the sketch's
   *  frame (datums.ts), which the solver never sees; a dimension to a plane
   *  with no trace given holds nothing. */
  datums?: readonly DatumTrace[]
}

export interface SolveReport {
  /** Whether every hard equation was met. */
  ok: boolean
  /** How many Levenberg–Marquardt steps were taken. */
  iterations: number
  /** Constraints that were not met, with how far off they ended. */
  unmet: { id: number; residual: number }[]
  /** How many hard equations say nothing new — the same relation put twice,
   *  a horizontal on a line already fixed. Zero on a healthy sketch. */
  redundant: number
  /** How many hard equations there are, the redundant ones counted — so
   *  what a relation added says itself: the equations it brought less the
   *  redundant ones it made. Zero on a drag's quick step. */
  equations: number
  /** The RMS of the soft residuals — how well the pieces still sit on their
   *  slice points, millimetres. */
  softRms: number
  /** The pieces that can still move: those with a parameter no relation
   *  or dimension pins down — what a CAD sketcher draws in the loose
   *  colour. A fixed or projected piece is held, and so is a fitted one:
   *  the scan holds it. Empty on a drag's quick step, where it is not
   *  worked out. */
  underConstrained: number[]
}

/** A residual block: a few parameters in, a few residuals out. */
interface Block {
  params: number[]
  weight: number
  /** The constraint this block stands for, for the report; absent for soft
   *  data and stay-put terms. */
  constraintId?: number
  /** A stay-put term: where a piece wishes to stay. */
  stay?: boolean
  /** A stay-put term that keeps its weight when the hand's pull is let
   *  through (a line's direction while another piece is dragged). */
  kept?: boolean
  /** A line's direction kept in a line-body drag: a ring is taken only
   *  where these hold too (QUICKSURFACE turns none of the lines joined to
   *  the one in the hand). */
  heading?: boolean
  /** A stay-put term's per-point scales, reset round by round so that the
   *  points that hardly moved hold still and the few that must move take the
   *  drag (`groups`: each point's or value's components). */
  sparse?: { scale: Float64Array; groups: number[][]; radius: number; entity: number }
  /** A bound rather than an equation (a pointOn held within its piece):
   *  met or not, as any relation, but no row of the constraint Jacobian. */
  bound?: boolean
  eval: (x: Float64Array) => number[]
  /** Exact derivative where carrier invariance is sensitive to subtraction. */
  derivative?: (x: Float64Array, parameter: number) => number[]
  /** Takes the block's linearisation again where the solve has got to — a
   *  fitted spline's points finding their feet on the curve as it moved —
   *  and says how far the feet went, in the curve's own parameter. */
  refresh?: (x: Float64Array) => number
}

/** The mean length of a spline's chords — what an angle of its is read in
 *  millimetres by. */
function meanChord(s: SketchSpline): number {
  let sum = 0
  const n = s.pts.length
  const segments = isClosed(s) ? n : n - 1
  for (let i = 0; i < segments; i++) sum += len2(sub2(s.pts[(i + 1) % n], s.pts[i]))
  return segments > 0 ? sum / segments : 1
}

/** Where each entity's parameters live in x, and how to read the entity
 *  back. */
interface Slot {
  entity: SketchEntity
  offset: number
  count: number
}

function paramsOf(e: SketchEntity): number[] {
  switch (e.kind) {
    case 'line':
      return [e.a[0], e.a[1], e.b[0], e.b[1]]
    case 'arc':
      return [e.c[0], e.c[1], e.r, e.start, e.sweep]
    case 'circle':
      return [e.c[0], e.c[1], e.r]
    case 'spline':
      // The fit points, then the end directions a tangent relation holds.
      return [...e.pts.flat(), ...(e.startDir !== undefined ? [e.startDir] : []), ...(e.endDir !== undefined ? [e.endDir] : [])]
    case 'point':
      return [e.p[0], e.p[1]]
  }
}

function withParams(e: SketchEntity, x: ArrayLike<number>, at: number): SketchEntity {
  switch (e.kind) {
    case 'line':
      return { ...e, a: [x[at], x[at + 1]], b: [x[at + 2], x[at + 3]] }
    case 'arc':
      return { ...e, c: [x[at], x[at + 1]], r: x[at + 2], start: x[at + 3], sweep: x[at + 4] }
    case 'circle':
      return { ...e, c: [x[at], x[at + 1]], r: x[at + 2] }
    case 'spline': {
      const n = e.pts.length
      const pts = e.pts.map((_, i): [number, number] => [x[at + 2 * i], x[at + 2 * i + 1]])
      let k = at + 2 * n
      const out: SketchSpline = { ...e, pts }
      if (e.startDir !== undefined) out.startDir = x[k++]
      if (e.endDir !== undefined) out.endDir = x[k++]
      return out
    }
    case 'point':
      return { ...e, p: [x[at], x[at + 1]] }
  }
}

/** The unit direction a spline runs at one of its ends: the one the solver
 *  holds where a tangent relation holds the end, the curve's own elsewhere. */
function splineEndDir(s: SketchSpline, end: 'a' | 'b'): Vec2 {
  const angle = end === 'a' ? s.startDir : s.endDir
  if (angle !== undefined) return [Math.cos(angle), Math.sin(angle)]
  const fit = splineCurve(s)
  return splineDirAt(fit, end === 'a' ? 0 : splineEnd(fit))
}

/** A spline with an end direction to solve for at each end a tangent
 *  relation holds — taken from the curve as it runs there now — and none
 *  at an end nothing holds, which is natural again. */
function withHeldEnds(s: SketchSpline, sketch: Sketch): SketchSpline {
  // A pole curve's end tangent is determined by its first/last pole pair.
  // The tangent residual must move those poles, not a detached angle field.
  if (s.controlKnots) {
    const { startDir: _a, endDir: _b, ...curve } = s
    return curve
  }
  const held = new Set<'a' | 'b'>()
  if (!isClosed(s)) {
    // An end whose direction was set by hand keeps it.
    if (s.startSet && s.startDir !== undefined) held.add('a')
    if (s.endSet && s.endDir !== undefined) held.add('b')
    for (const c of sketch.constraints) {
      if (c.kind !== 'tangent' || (c.a !== s.id && c.b !== s.id)) continue
      const joint = splineJoint(sketch, s.id, c.a === s.id ? c.b : c.a)
      if (joint) held.add(joint.end)
    }
  }
  const has = (end: 'a' | 'b') => (end === 'a' ? s.startDir : s.endDir) !== undefined
  if (held.has('a') === has('a') && held.has('b') === has('b')) return s
  const fit = splineCurve(s)
  const out: SketchSpline = { ...s }
  delete out.startDir
  delete out.endDir
  const dir = (t: number) => {
    const d = splineDirAt(fit, t)
    return Math.atan2(d[1], d[0])
  }
  if (held.has('a')) out.startDir = s.startDir ?? dir(0)
  if (held.has('b')) out.endDir = s.endDir ?? dir(splineEnd(fit))
  return out
}

/** Subsample a piece's points evenly to the cap. Exported so a fit can be
 *  finished on the very points the solver will hold the piece to. */
export function thin(points: readonly Vec2[]): readonly Vec2[] {
  if (points.length <= MAX_POINTS) return points
  const step = points.length / MAX_POINTS
  const out: Vec2[] = []
  for (let i = 0; i < MAX_POINTS; i++) out.push(points[Math.floor(i * step)])
  return out
}

/**
 * Solve the sketch in place: every entity's parameters are moved to the
 * least-squares optimum under its constraints, and the report says how it
 * went. Fixed entities keep their parameters; entities with points are
 * pulled to them; free ones stay near where they were.
 */
export function solveSketch(sketch: Sketch, options: SolveOptions = {}): SolveReport {
  if (!sketch.constraints.some(isDriven)) return solveHeld(sketch, options)
  // A driven dimension holds nothing: the pieces are solved without it, and
  // its value is read off them where the solve left them.
  const held: Sketch = { ...sketch, constraints: sketch.constraints.filter((c) => !isDriven(c)) }
  const report = solveHeld(held, options)
  sketch.entities = held.entities
  const solved = new Map(held.constraints.map((c) => [c.id, c]))
  sketch.constraints = sketch.constraints.map((c) => solved.get(c.id) ?? c)
  readDriven(sketch, options.datums)
  return report
}

/** Every driven dimension's value read again off the pieces as they stand. */
export function readDriven(sketch: Sketch, datums?: readonly DatumTrace[]): void {
  if (!sketch.constraints.some(isDriven)) return
  sketch.constraints = sketch.constraints.map((c) => {
    if (!isDriven(c) || !isDimension(c)) return c
    const value = readDimension(sketch, c, datums)
    return value === null || value === c.value ? c : { ...c, value }
  })
}

/** What a dimension reads on the pieces as they stand, whatever it holds
 *  them to: null where what it hangs on is gone. */
export function readDimension(sketch: Sketch, c: Extract<Constraint, { value: number }>, datums?: readonly DatumTrace[]): number | null {
  switch (c.kind) {
    case 'length':
    case 'radius':
    case 'diameter':
    case 'arcLength': {
      const e = sketch.entities.find((x) => x.id === c.entity)
      return e ? measureDimension(sketch, c.kind, e) : null
    }
    case 'angle':
      return measureAngleDimension(sketch, c.a, c.b, c.sector)
    case 'distance':
      return measureDimension(sketch, 'distance', c.p, c.q, datums, c.edge, c.axis)
  }
}

/** Read the hard equations on exactly these saved pieces. No optimization,
 * endpoint normalization or reference-dimension update is performed. */
export function inspectSketch(sketch: Sketch, options: Pick<SolveOptions, 'datums'> = {}): SolveReport {
  const held = { ...sketch, constraints: sketch.constraints.filter(c => !isDriven(c)) }
  return solveHeld(held, options, true)
}

function solveHeld(sketch: Sketch, options: SolveOptions, inspectOnly = false): SolveReport {
  if (!inspectOnly && sketch.entities.some((e) => e.kind === 'spline')) sketch.entities = sketch.entities.map((e) => (e.kind === 'spline' ? withHeldEnds(e, sketch) : e))
  const slots = new Map<number, Slot>()
  const x0: number[] = []
  for (const e of sketch.entities) {
    const p = paramsOf(e)
    slots.set(e.id, { entity: e, offset: x0.length, count: p.length })
    x0.push(...p)
  }
  const n = x0.length
  const x = Float64Array.from(x0)
  if (n === 0) return { ok: true, iterations: 0, unmet: [], redundant: 0, equations: 0, softRms: 0, underConstrained: [] }

  // Which parameters may move: a fixed entity's stay put by being left out
  // of the unknowns (their columns are never perturbed or updated).
  const free = new Uint8Array(n).fill(1)
  // A drag edits its constraint-connected component. Re-optimizing an
  // unrelated fitted piece on every mouse event introduces endpoint drift.
  // Keep those columns out of this solve without adding permanent Fixes.
  const active = options.pull?.length ? new Set(options.pull.map((p) => p.anchor.entity)) : null
  if (active) {
    let changed = true
    while (changed) {
      changed = false
      for (const c of sketch.constraints) {
        const ids = constraintEntities(c)
        if (!ids.some((id) => active.has(id))) continue
        for (const id of ids) if (!active.has(id)) { active.add(id); changed = true }
      }
    }
  }
  for (const e of sketch.entities) {
    if (e.fixed || e.id === options.snapTarget || (active && !active.has(e.id))) {
      const s = slots.get(e.id)!
      for (let i = 0; i < s.count; i++) free[s.offset + i] = 0
    }
  }

  const blocks: Block[] = []
  const range = (s: Slot) => Array.from({ length: s.count }, (_, i) => s.offset + i)
  const read = (id: number, xs: Float64Array): SketchEntity => {
    const s = slots.get(id)!
    return withParams(s.entity, xs, s.offset)
  }

  // ---- soft data and stay-put terms -----------------------------------------
  // Every piece keeps a weak wish to stay where it is: on free geometry it is
  // all that holds the piece, on a fitted piece it settles what the points
  // cannot — where along its line a segment's ends lie, which way round an
  // arc's ends sit — so nothing drifts along a direction the data is blind
  // to. Angles are scaled by the radius so the term reads in millimetres.
  let softCount = 0
  // Where each stay-put term wants its piece: where the solve started, or,
  // for the let-go pass, where the pulled solve left it.
  const rests: { at: number; init: Float64Array }[] = []
  // A line dragged by its body, as it began: its ends move as little as the
  // hand lets them (QUICKSURFACE 8.0.128, observed 2026-12-01).
  const bodyEnds: { at: number; init: Float64Array }[] = []
  // Under the hand, each piece's points as they stood: where the pass that
  // settles a drag on the fewest points wants them (see below).
  const pointStays: Block[] = []
  // A round piece measured on its rim by a gap or a span keeps its size
  // while the number is set: its centre moves, as a hand expects, and its
  // radius gives only where nothing else can.
  // A manually placed axis relation supersedes the transverse fit. Keep
  // the original samples for Analyze, refit, and removal of the relation.
  const placedAxisLines = new Set(sketch.constraints.flatMap(c =>
    (c.kind === 'horizontal' || c.kind === 'vertical') && !c.inferred ? [c.entity] : []))
  const inferredAxisLines = new Set(sketch.constraints.flatMap(c =>
    (c.kind === 'horizontal' || c.kind === 'vertical') && c.inferred ? [c.entity] : []))
  const rimSized = new Set(
    sketch.constraints.flatMap((c) => (c.kind === 'distance' && c.edge ? [c.p, ...('entity' in c.q ? [c.q] : [])].filter((a) => a.at === 'center').map((a) => a.entity) : [])),
  )
  const restOf = options.rest ? new Map(options.rest.map((e) => [e.id, e])) : null
  // A drag in the hand, not a relation or a value put down with a point held:
  // the drag rules below were seen in SOLIDWORKS under the hand, and only there.
  const dragging = Boolean(options.rest && options.pull?.length)
  // The round pieces the hand is on: they give as their pulls say, not as a
  // piece the drag only carries along.
  const inHand = new Set((options.pull ?? []).map((p) => p.anchor.entity))
  // The pieces held by an end, not by their middle: a line held so turns.
  // A line taken by its body (pulled square to itself) is the one drag in
  // which lines keep their directions (those joined to its ends; see
  // besideHand). A point dragged lets the lines round it turn, and
  // a partner it carries moves the least it can (QUICKSURFACE 8.0.128,
  // observed 2026-12-01: a corner tied by a horizontal distance carries its
  // partner straight across, not along the partner's other side).
  const bodyDrag = (options.pull ?? []).some((p) => p.only)
  // The lines joined at an end to the line in the hand: they keep their
  // directions and its ends slide along them. Lines further off turn as
  // they must (QUICKSURFACE: the side beyond a fillet turns about its far
  // corner to stay tangent).
  const bodyLines = new Set((options.pull ?? []).filter((p) => p.only).map((p) => p.anchor.entity))
  const besideHand = new Set(sketch.constraints.flatMap((c) => c.kind === 'coincident' && c.p.entity !== c.q.entity && (bodyLines.has(c.p.entity) || bodyLines.has(c.q.entity)) ? [bodyLines.has(c.p.entity) ? c.q.entity : c.p.entity] : []))
  const endHeld = new Set((options.pull ?? []).filter((p) => p.anchor.at !== 'center' && !p.only).map((p) => p.anchor.entity))
  // A line dragged by one end turns about its other end, which holds even
  // where the hand then cannot be met (QUICKSURFACE 8.0.128, observed
  // 2026-12-01: an L's far end dragged, the square corner stays and the
  // other leg swings about it, keeping its length; an L's corner dragged,
  // both far ends stay and the corner goes only as near the hand as the
  // square lets it; a Horizontal line's end dragged up, it slides along
  // and does not rise). Not an end measured from the dragged one (a
  // dimension carries it) nor one on a round piece (it slides round).
  const pivots = new Map<number, number[]>()
  // A line whose direction is set (Horizontal or Vertical, or Parallel or
  // Perpendicular to one so set) cannot turn: dragged by an end, it slides
  // whole (QUICKSURFACE: a Horizontal line's end dragged up, the line rises,
  // its other end keeping its x).
  const setDirection = new Set(sketch.constraints.flatMap((c) => (c.kind === 'horizontal' || c.kind === 'vertical' ? [c.entity] : [])))
  for (let grew = true; grew;) {
    grew = false
    for (const c of sketch.constraints) {
      if (c.kind !== 'parallel' && c.kind !== 'perpendicular') continue
      for (const [p, q] of [[c.a, c.b], [c.b, c.a]]) if (setDirection.has(p) && !setDirection.has(q)) { setDirection.add(q); grew = true }
    }
  }
  const roundHeld = new Set<number>()
  const inHandIds = new Set((options.pull ?? []).map((p) => p.anchor.entity))
  for (const p of options.pull ?? []) {
    if (p.only || (p.anchor.at !== 'a' && p.anchor.at !== 'b')) continue
    const e = sketch.entities.find((q) => q.id === p.anchor.entity)
    if (e?.kind !== 'line') continue
    const other = p.anchor.at === 'a' ? 'b' : 'a'
    if ((options.pull ?? []).some((q) => q.anchor.entity === e.id && q.anchor.at === other)) continue
    // An end on a round piece slides round it instead, and the round piece
    // holds its centre and radius (QUICKSURFACE: a fillet's joint goes
    // round it; a Horizontal line tangent to it cannot leave it).
    const rounds = sketch.constraints.flatMap((c) => {
      if (c.kind === 'coincident') {
        const theirs = c.p.entity === e.id && c.p.at === other ? c.q : c.q.entity === e.id && c.q.at === other ? c.p : null
        const k = theirs && sketch.entities.find((q) => q.id === theirs.entity)?.kind
        return theirs && (k === 'arc' || k === 'circle') ? [theirs.entity] : []
      }
      return c.kind === 'pointOn' && c.p.entity === e.id && c.p.at === other && 'curve' in c.on ? [c.on.curve] : []
    })
    if (rounds.length > 0) {
      for (const id of rounds) if (!inHandIds.has(id)) roundHeld.add(id)
      continue
    }
    if (setDirection.has(e.id)) continue
    // A dimension across a closed profile carries the far end with the
    // dragged one; on an open chain or a lone line the far end holds and the
    // dimension stops the hand instead (QUICKSURFACE: a hexagon's top
    // corners tied by a horizontal distance, one dragged, the other follows
    // across; the same on an L or a lone line, the far end stays).
    // A length (a span along the line) lets the far end follow the hand in
    // straight, the line keeping its length (QUICKSURFACE, as SOLIDWORKS).
    const spans = (c: Sketch['constraints'][number]) => c.kind === 'distance' && 'entity' in c.q && [c.p, c.q].every((a) => 'at' in a && a.entity === e.id)
    if (sketch.constraints.some((c) => (c.kind === 'length' && c.entity === e.id) || (spans(c) && c.kind === 'distance' && !c.axis))) continue
    if (sketch.constraints.some(spans) && onLoop(sketch, e.id)) continue
    pivots.set(e.id, other === 'a' ? [0, 1] : [2, 3])
  }
  // The pivots' points, and the lines joined there that the drag swings.
  const pivotPoints = new Set([...pivots].map(([id, idx]) => `${id}:${idx[0] === 0 ? 'a' : 'b'}`))
  const swung = new Set(sketch.constraints.flatMap((c) => {
    if (c.kind !== 'coincident') return []
    if (pivotPoints.has(`${c.p.entity}:${c.p.at}`)) return [c.q.entity]
    if (pivotPoints.has(`${c.q.entity}:${c.q.at}`)) return [c.p.entity]
    return []
  }))
  // And a round piece made equal to one in the hand, through any chain of
  // Equals, takes its size from the hand too: it keeps its centre, not its
  // radius (two circles made equal, one rim dragged, both grow).
  const sizedByHand = new Set(inHand)
  // A line whose direction a relation ties to one the hand turns (by an end)
  // turns with it: Parallel, Perpendicular or an angle, through any chain
  // (SOLIDWORKS A3, recorded 2026-11-30: the partner turns, keeping its far
  // end). Every other line keeps its direction while the drag goes on.
  const turnedByHand = new Set(endHeld)
  for (let grew = true; grew;) {
    grew = false
    for (const c of sketch.constraints) {
      if (c.kind !== 'parallel') continue
      for (const [p, q] of [[c.a, c.b], [c.b, c.a]]) if (turnedByHand.has(p) && !turnedByHand.has(q)) { turnedByHand.add(q); grew = true }
    }
  }
  for (let grew = true; grew;) {
    grew = false
    for (const c of sketch.constraints) {
      if (c.kind !== 'equal') continue
      for (const [p, q] of [[c.a, c.b], [c.b, c.a]]) if (sizedByHand.has(p) && !sizedByHand.has(q)) { sizedByHand.add(q); grew = true }
    }
  }
  // How many relations away from the hand each piece is: a drag frees the
  // pieces ring by ring outward from the hand, until it can be met.
  const ringOf = new Map<number, number>()
  const aboutLines = new Set(sketch.constraints.flatMap((c) => (c.kind === 'symmetric' && typeof c.about === 'object' && 'line' in c.about ? [c.about.line] : [])))
  if (dragging) {
    const links = new Map<number, Set<number>>()
    const link = (p: number, q: number) => { if (!links.has(p)) links.set(p, new Set()); links.get(p)!.add(q) }
    // Symmetric about a sketch line: the pair is one ring apart, but the
    // line is freed from the pair only after every other piece the drag can
    // reach — a mirrored original dragged takes its image along while the
    // mirror line stays put, unless the image alone cannot follow (1.3.86).
    // The line in the hand frees the pair at once.
    const mirrorLines: { pair: [number, number]; line: number }[] = []
    for (const c of sketch.constraints) {
      if (c.kind === 'symmetric' && typeof c.about === 'object' && 'line' in c.about) {
        const line = c.about.line
        link(c.p.entity, c.q.entity); link(c.q.entity, c.p.entity)
        link(line, c.p.entity); link(line, c.q.entity)
        mirrorLines.push({ pair: [c.p.entity, c.q.entity], line })
        continue
      }
      const ids = piecesOf(c)
      for (const p of ids) for (const q of ids) if (p !== q) link(p, q)
    }
    // A line turned with the one in the hand is in the hand too.
    let front = [...new Set([...inHand, ...turnedByHand])]
    for (const id of front) ringOf.set(id, 0)
    for (let k = 1; front.length > 0; k++) {
      const next: number[] = []
      for (const id of front) for (const q of links.get(id) ?? []) if (!ringOf.has(q)) { ringOf.set(q, k); next.push(q) }
      if (!next.length) for (const m of mirrorLines) if (!ringOf.has(m.line) && m.pair.some((id) => ringOf.has(id))) { ringOf.set(m.line, k); next.push(m.line) }
      front = next
    }
  }
  for (const e of sketch.entities) {
    const s = slots.get(e.id)!
    if (e.fixed) continue
    const at = s.offset
    const restE = restOf?.get(e.id)
    const restP = restE && restE.kind === e.kind ? paramsOf(restE) : null
    const init = Float64Array.from(restP && restP.length === s.count ? restP : x0.slice(at, at + s.count))
    // An arc's start where it stood is wanted the same way round as now.
    if (e.kind === 'arc' && restP) init[3] += 2 * Math.PI * Math.round((x0[at + 3] - init[3]) / (2 * Math.PI))
    rests.push({ at, init })
    if (dragging && bodyLines.has(e.id) && e.kind === 'line') bodyEnds.push({ at, init: Float64Array.from(init) })
    const carried = dragging && (e.kind === 'arc' || e.kind === 'circle') && !inHand.has(e.id)
    // A spline's end directions read as the chord they swing.
    const unit = Array.from(init, (_, i) =>
      e.kind === 'arc' && i >= 3
        ? Math.max(Math.abs(e.r), 1e-3)
        : e.kind === 'spline' && i >= 2 * e.pts.length
          ? Math.max(meanChord(e), 1e-3)
          : i === 2 && (e.kind === 'arc' || e.kind === 'circle') && rimSized.has(e.id)
            ? RIM_KEEP
            : carried && i === 2 && !sizedByHand.has(e.id)
              ? DRAG_RADIUS_KEEP
              : carried && i < 2
                ? DRAG_CENTRE_KEEP
                : 1,
    )
    if (dragging) pointStays.push(pointStay(e, at, init, carried && !sizedByHand.has(e.id) ? SPARSE_ARC_KEEP : 1))
    if (dragging && e.kind === 'line' && swung.has(e.id) && !inHand.has(e.id)) {
      const len0 = Math.hypot(init[2] - init[0], init[3] - init[1])
      blocks.push({ params: range(s), weight: DRAG_REST_WEIGHT, stay: true, kept: true, eval: (xs) => [(Math.hypot(xs[at + 2] - xs[at], xs[at + 3] - xs[at + 1]) - len0) * PIVOT_LENGTH_KEEP] })
    }
    if (dragging && roundHeld.has(e.id) && (e.kind === 'arc' || e.kind === 'circle')) {
      const c0 = [init[0], init[1], init[2]]
      blocks.push({ params: [at, at + 1, at + 2], weight: PIVOT_HOLD_WEIGHT, stay: true, kept: true, eval: (xs) => [xs[at] - c0[0], xs[at + 1] - c0[1], xs[at + 2] - c0[2]] })
    }
    // A mirror line not in the hand holds its place as a pivot does: its
    // images follow their originals about it; a far image would otherwise
    // swing on the least turn of a short line (1.3.86).
    if (dragging && e.kind === 'line' && aboutLines.has(e.id) && !inHand.has(e.id)) {
      const ends = Float64Array.from(init)
      blocks.push({ params: range(s), weight: PIVOT_HOLD_WEIGHT, stay: true, kept: true, eval: (xs) => [xs[at] - ends[0], xs[at + 1] - ends[1], xs[at + 2] - ends[2], xs[at + 3] - ends[3]] })
    }
    const pivot = dragging ? pivots.get(e.id) : undefined
    if (pivot) {
      const [i, j] = pivot, px = init[i], py = init[j]
      blocks.push({ params: [at + i, at + j], weight: PIVOT_HOLD_WEIGHT, stay: true, kept: true, eval: (xs) => [xs[at + i] - px, xs[at + j] - py] })
    }
    blocks.push({
      params: range(s),
      weight: dragging ? DRAG_REST_WEIGHT : FREE_WEIGHT,
      stay: true,
      // An arc stays by its two ends' angles, not its start and sweep: one
      // end sliding round — a joint taken round an arc — then costs that end
      // alone, not the whole arc turned (SOLIDWORKS keeps the other end). Only under the hand: there is the evidence.
      eval: e.kind === 'arc' && dragging
        ? (xs) => Array.from(init, (v, i) => (i === 4 ? xs[at + 3] + xs[at + 4] - init[3] - v : xs[at + i] - v) * unit[i])
        : (xs) => Array.from(init, (v, i) => (xs[at + i] - v) * unit[i]),
    })
    // A line joined to the end of one dragged by its body keeps its
    // direction: the joined end slides along it, so it gives by its length
    // (QUICKSURFACE 8.0.128, observed 2026-12-01: a hexagon's side dragged
    // square, the sides joined to it lengthen or shorten along themselves).
    if (dragging && bodyDrag && e.kind === 'line' && besideHand.has(e.id) && !inHand.has(e.id)) {
      const ux = init[2] - init[0], uy = init[3] - init[1], ul = Math.hypot(ux, uy)
      if (ul > 1e-9) {
        const dx = ux / ul, dy = uy / ul
        blocks.push({
          params: range(s),
          weight: DRAG_REST_WEIGHT,
          stay: true,
          kept: true,
          heading: true,
          eval: (xs) => [((xs[at + 2] - xs[at]) * dy - (xs[at + 3] - xs[at + 1]) * dx) * DRAG_DIRECTION_KEEP],
        })
      }
    }
    // A line whose direction is set, further off than the lines joined to
    // one dragged by its body, keeps its carrier too: its ends slide along
    // it (QUICKSURFACE 8.0.128, observed 2026-12-01: a side tangent to a
    // fillet on a Horizontal bottom dragged by its body, by its middle and
    // near the fillet, the fillet slides along the bottom and the bottom
    // stays where it is).
    if (dragging && bodyDrag && e.kind === 'line' && setDirection.has(e.id) && !besideHand.has(e.id) && !inHand.has(e.id)) {
      const ux = init[2] - init[0], uy = init[3] - init[1], ul = Math.hypot(ux, uy)
      if (ul > 1e-9) {
        const nx = -uy / ul, ny = ux / ul, off = init[0] * nx + init[1] * ny
        blocks.push({ params: range(s), weight: DRAG_REST_WEIGHT, stay: true, kept: true, eval: (xs) => [(xs[at] * nx + xs[at + 1] * ny - off) * DRAG_DIRECTION_KEEP, (xs[at + 2] * nx + xs[at + 3] * ny - off) * DRAG_DIRECTION_KEEP] })
      }
    }
    // A brush line must retain the preview's objective. Thinning by array
    // index or dropping section-length weights biases densely sampled areas.
    // Legacy fits without weights retain their original point-counted model.
    const weights = e.kind === 'line' && e.pointWeights?.length === e.points?.length &&
      e.pointWeights?.every((w) => Number.isFinite(w) && w > 0) ? e.pointWeights : null
    const points = 'points' in e && e.points && e.points.length > 0 ? (weights ? e.points : thin(e.points)) : null
    if (!points || e.kind === 'point' || placedAxisLines.has(e.id)) continue
    const scatter = Math.max(('scatter' in e && e.scatter) || 0, 1e-3)
    softCount += points.length
    // The points as two flat arrays, and the residuals written out in
    // plain arithmetic: these run for every point, for every parameter,
    // twice, on every iteration — the vector helpers' little arrays were
    // most of what a solve spent its time on.
    const count = points.length
    const px = new Float64Array(count)
    const py = new Float64Array(count)
    for (let i = 0; i < count; i++) {
      px[i] = points[i][0]
      py[i] = points[i][1]
    }
    const o = s.offset
    if (e.kind === 'line') {
      const totalWeight = weights?.reduce((sum, w) => sum + w, 0) ?? count
      // Three centred moment residuals give exactly the same weighted sum
      // of squared orthogonal distances as all samples. This avoids both
      // density-dependent subsampling and thousands of finite differences.
      let mx = 0, my = 0, xx = 0, xy = 0, yy = 0
      if (weights) {
        for (let i = 0; i < count; i++) { mx += weights[i] / totalWeight * px[i]; my += weights[i] / totalWeight * py[i] }
        for (let i = 0; i < count; i++) {
          const u = px[i] - mx, v = py[i] - my, w = weights[i] / totalWeight
          xx += w * u * u; xy += w * u * v; yy += w * v * v
        }
      }
      if (weights && e.axisFitOffset?.length === 2 && e.axisFitOffset.every(Number.isFinite) && inferredAxisLines.has(e.id)) {
        mx += e.axisFitOffset[0]
        my += e.axisFitOffset[1]
      }
      const sx = Math.sqrt(xx), cross = sx > 0 ? xy / sx : 0
      const sy = Math.sqrt(Math.max(0, yy - cross * cross)), rootCount = Math.sqrt(count)
      blocks.push({
        params: range(s),
        weight: 1 / scatter,
        derivative: weights ? (xs, p) => {
          const ax = xs[o], ay = xs[o + 1], vx = xs[o + 2] - ax, vy = xs[o + 3] - ay
          const length = Math.hypot(vx, vy), dx = length > 0 ? vx / length : 1, dy = length > 0 ? vy / length : 0
          const j = p - o, sign = j < 2 ? -1 : 1
          const du = length > 0 ? sign * (j % 2 === 0 ? dy * dy : -dx * dy) / length : 0
          const dv = length > 0 ? sign * (j % 2 === 0 ? -dx * dy : dx * dx) / length : 0
          return [
            ((my - ay) * du - (mx - ax) * dv + (j === 0 ? dy : j === 1 ? -dx : 0)) * rootCount,
            (-dv * sx + du * cross) * rootCount,
            du * sy * rootCount,
          ]
        } : undefined,
        eval: (xs) => {
          const ax = xs[o]
          const ay = xs[o + 1]
          let dx = xs[o + 2] - ax
          let dy = xs[o + 3] - ay
          const l = Math.hypot(dx, dy)
          if (l > 0) {
            dx /= l
            dy /= l
          } else {
            dx = 1
            dy = 0
          }
          // Signed distance off the carrier: the point against the left
          // normal (−dy, dx).
          if (weights) return [
            ((my - ay) * dx - (mx - ax) * dy) * rootCount,
            (-dy * sx + dx * cross) * rootCount,
            dx * sy * rootCount,
          ]
          const out = new Array<number>(count)
          for (let i = 0; i < count; i++) out[i] = (py[i] - ay) * dx - (px[i] - ax) * dy
          return out
        },
      })
    } else if (e.kind === 'spline') {
      // Each point against the place on the curve it lay nearest when the
      // solve began — both ways, not only off the curve: measured along the
      // normal alone, a fit point could slide along the curve for nothing,
      // and an open curve's tip runs off past its points. The feet are then
      // found again where the curve has got to and the curve settled again
      // (see refresh below), until they stay where they are.
      const fit0 = splineCurve(e)
      const foot = Float64Array.from(points, (p) => nearestOnSpline(fit0, p, 8).t)
      const id = e.id
      blocks.push({
        params: range(s),
        weight: 1 / scatter,
        refresh: (xs) => {
          const fit = splineCurve(read(id, xs) as SketchSpline)
          let moved = 0
          for (let i = 0; i < count; i++) {
            const t = nearestOnSpline(fit, [px[i], py[i]], 8).t
            moved = Math.max(moved, Math.abs(t - foot[i]))
            foot[i] = t
          }
          return moved
        },
        eval: (xs) => {
          const fit = splineCurve(read(id, xs) as SketchSpline)
          const out = new Array<number>(2 * count)
          for (let i = 0; i < count; i++) {
            const c = splineAt(fit, foot[i])
            out[2 * i] = px[i] - c[0]
            out[2 * i + 1] = py[i] - c[1]
          }
          return out
        },
      })
    } else {
      blocks.push({
        params: range(s),
        weight: 1 / scatter,
        eval: (xs) => {
          const cx = xs[o]
          const cy = xs[o + 1]
          const r = xs[o + 2]
          const out = new Array<number>(count)
          for (let i = 0; i < count; i++) out[i] = Math.hypot(px[i] - cx, py[i] - cy) - r
          return out
        },
      })
    }
  }

  // ---- hard equations ---------------------------------------------------------
  const anchorAt = (xs: Float64Array, a: Anchor): Vec2 => anchorPoint(read(a.entity, xs), a.at)

  // ---- the hand ----------------------------------------------------------------
  const pulls: Block[] = []
  for (const pull of options.pull ?? []) {
    const s = slots.get(pull.anchor.entity)
    if (!s) continue
    pulls.push({
      params: range(s),
      weight: PULL_WEIGHT,
      eval: (xs) => {
        const p = anchorAt(xs, pull.anchor)
        if (pull.only) return [(p[0] - pull.to[0]) * pull.only[0] + (p[1] - pull.to[1]) * pull.only[1]]
        if (pull.rim !== undefined) return [Math.hypot(p[0] - pull.to[0], p[1] - pull.to[1]) - pull.rim]
        return [p[0] - pull.to[0], p[1] - pull.to[1]]
      },
    })
  }
  blocks.push(...pulls)
  const dirOf = (xs: Float64Array, id: number): Vec2 => {
    const l = read(id, xs)
    if (l.kind !== 'line') return [1, 0]
    return normalize2(sub2(l.b, l.a)) ?? [1, 0]
  }
  const lineOf = (xs: Float64Array, id: number) => {
    const l = read(id, xs)
    return l.kind === 'line' ? l : null
  }
  const paramsFor = (ids: number[]) => {
    const out: number[] = []
    for (const id of new Set(ids)) {
      const s = slots.get(id)
      if (s) out.push(...range(s))
    }
    return out
  }
  const hard = (c: Constraint, ids: number[], evalFn: (xs: Float64Array) => number[]) => {
    blocks.push({ params: paramsFor(ids), weight: HARD_WEIGHT, constraintId: c.id, eval: evalFn })
  }
  const scaleOf = () => {
    // A typical size, so angle equations weigh like length equations.
    let s = 0
    for (const e of sketch.entities) {
      if (e.kind === 'line') s = Math.max(s, len2(sub2(e.b, e.a)))
      else if (e.kind === 'spline') {
        for (const p of e.pts) for (const q of e.pts) s = Math.max(s, len2(sub2(p, q)))
      } else if (e.kind !== 'point') s = Math.max(s, 2 * e.r)
    }
    return Math.max(s, 1)
  }
  const L = scaleOf()

  // Where two pieces are held end to end: the ends of `a` and `b` a
  // coincidence joins, or null. A tangency at such a joint is held as the
  // radius there square to the line (or along the other's radius) — an
  // equation in the angle, met to the solve's precision — rather than as
  // the line's distance from the centre, which a joint sliding off the
  // tangent point changes only by the square of the slide: met to a tenth
  // of a micron, that one still leaves a kink of a few hundredths of a
  // degree at a small round.
  const jointOf = (a: number, b: number): { a: 'a' | 'b'; b: 'a' | 'b' } | null => {
    for (const k of sketch.constraints) {
      if (k.kind !== 'coincident') continue
      const p = k.p.at
      const q = k.q.at
      if ((p !== 'a' && p !== 'b') || (q !== 'a' && q !== 'b')) continue
      if (k.p.entity === a && k.q.entity === b) return { a: p, b: q }
      if (k.p.entity === b && k.q.entity === a) return { a: q, b: p }
    }
    return null
  }
  /** The unit radius of an arc at one of its ends. */
  const radialAt = (arc: SketchArc, at: 'a' | 'b'): Vec2 => {
    const t = at === 'a' ? arc.start : arc.start + arc.sweep
    return [Math.cos(t), Math.sin(t)]
  }

  for (const c of sketch.constraints) {
    if (c.kind === 'coincident') {
      hard(c, [c.p.entity, c.q.entity], (xs) => {
        const p = anchorAt(xs, c.p)
        const q = anchorAt(xs, c.q)
        return [p[0] - q[0], p[1] - q[1]]
      })
    } else if (c.kind === 'horizontal') {
      const fitted = slots.get(c.entity)?.entity
      const useDirection = fitted?.kind === 'line' && !!fitted.points?.length
      hard(c, [c.entity], (xs) => {
        const l = lineOf(xs, c.entity)
        // Constrain direction, not endpoint separation: an unnormalized
        // row rewards shortening a slightly tilted fitted line each solve.
        return l ? [useDirection ? (l.b[1] - l.a[1]) / Math.max(Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]), 1e-12) * L : l.b[1] - l.a[1]] : [0]
      })
    } else if (c.kind === 'vertical') {
      const fitted = slots.get(c.entity)?.entity
      const useDirection = fitted?.kind === 'line' && !!fitted.points?.length
      hard(c, [c.entity], (xs) => {
        const l = lineOf(xs, c.entity)
        return l ? [useDirection ? (l.b[0] - l.a[0]) / Math.max(Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]), 1e-12) * L : l.b[0] - l.a[0]] : [0]
      })
    } else if (c.kind === 'parallel') {
      hard(c, [c.a, c.b], (xs) => {
        const da = dirOf(xs, c.a)
        const db = dirOf(xs, c.b)
        return [(da[0] * db[1] - da[1] * db[0]) * L]
      })
    } else if (c.kind === 'perpendicular') {
      hard(c, [c.a, c.b], (xs) => [dot2(dirOf(xs, c.a), dirOf(xs, c.b)) * L])
    } else if (c.kind === 'angle') {
      const target = (c.value * Math.PI) / 180
      const sector = c.sector
      hard(c, [c.a, c.b], (xs) => {
        const da = dirOf(xs, c.a)
        const db = dirOf(xs, c.b)
        if (sector) {
          // The sector's own sweep, 0–2π: the difference taken the short way.
          let diff = sectorSweep(da, db, sector) - target
          diff = ((((diff + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI
          return [diff * L]
        }
        const angle = Math.atan2(da[0] * db[1] - da[1] * db[0], dot2(da, db))
        // Directions have a sign the angle should not: fold to 0–π.
        const folded = ((angle % Math.PI) + Math.PI) % Math.PI
        let diff = folded - target
        if (diff > Math.PI / 2) diff -= Math.PI
        if (diff < -Math.PI / 2) diff += Math.PI
        return [diff * L]
      })
    } else if (c.kind === 'tangent') {
      const kinds = [slots.get(c.a)?.entity.kind, slots.get(c.b)?.entity.kind]
      if (kinds.includes('spline')) {
        // Where the spline's end meets the other piece: the direction it
        // runs there along the line, square to the arc's radius, along the
        // other spline's end. Off the joint a spline has no one direction
        // to hold, and the relation holds nothing.
        const spline = kinds[0] === 'spline' ? c.a : c.b
        const other = spline === c.a ? c.b : c.a
        const joint = splineJoint(sketch, spline, other)
        if (!joint) continue
        hard(c, [c.a, c.b], (xs) => {
          const s = read(spline, xs)
          const o = read(other, xs)
          if (s.kind !== 'spline') return [0]
          const u = splineEndDir(s, joint.end)
          if (o.kind === 'line') {
            const d = normalize2(sub2(o.b, o.a)) ?? [1, 0]
            return [(u[0] * d[1] - u[1] * d[0]) * L]
          }
          if (o.kind === 'arc' && (joint.at === 'a' || joint.at === 'b')) return [dot2(radialAt(o, joint.at), u) * L]
          if (o.kind === 'spline' && (joint.at === 'a' || joint.at === 'b')) {
            const v = splineEndDir(o, joint.at)
            return [(u[0] * v[1] - u[1] * v[0]) * L]
          }
          return [0]
        })
        continue
      }
      const joint = jointOf(c.a, c.b)
      if (joint && kinds.includes('arc') && (kinds.includes('line') || (kinds[0] === 'arc' && kinds[1] === 'arc'))) {
        hard(c, [c.a, c.b], (xs) => {
          const ea = read(c.a, xs)
          const eb = read(c.b, xs)
          if (ea.kind === 'arc' && eb.kind === 'arc') {
            const ua = radialAt(ea, joint.a)
            const ub = radialAt(eb, joint.b)
            return [(ua[0] * ub[1] - ua[1] * ub[0]) * Math.min(Math.abs(ea.r), Math.abs(eb.r))]
          }
          const arc = ea.kind === 'arc' ? ea : eb
          const line = ea.kind === 'arc' ? eb : ea
          if (line.kind !== 'line' || arc.kind !== 'arc') return [0]
          const d = normalize2(sub2(line.b, line.a)) ?? [1, 0]
          return [dot2(radialAt(arc, ea.kind === 'arc' ? joint.a : joint.b), d) * Math.abs(arc.r)]
        })
        continue
      }
      hard(c, [c.a, c.b], (xs) => {
        const ea = read(c.a, xs)
        const eb = read(c.b, xs)
        const line = ea.kind === 'line' ? ea : eb.kind === 'line' ? eb : null
        const round = ea.kind === 'line' ? eb : ea
        if (round.kind === 'line' || round.kind === 'point' || round.kind === 'spline') return [0]
        if (line) {
          const d = normalize2(sub2(line.b, line.a)) ?? [1, 0]
          const off = dot2(sub2(round.c, line.a), perp2(d))
          return [Math.abs(off) - round.r]
        }
        if (ea.kind === 'point' || eb.kind === 'point' || ea.kind === 'line' || eb.kind === 'line' || ea.kind === 'spline' || eb.kind === 'spline') return [0]
        // Two round pieces: externally or internally tangent, whichever the
        // geometry is nearer to.
        const dist = len2(sub2(ea.c, eb.c))
        const external = Math.abs(dist - (ea.r + eb.r))
        const internal = Math.abs(dist - Math.abs(ea.r - eb.r))
        return [external <= internal ? dist - (ea.r + eb.r) : dist - Math.abs(ea.r - eb.r)]
      })
    } else if (c.kind === 'equal') {
      hard(c, [c.a, c.b], (xs) => {
        const size = (e: SketchEntity) => (e.kind === 'line' ? len2(sub2(e.b, e.a)) : e.kind === 'point' || e.kind === 'spline' ? 0 : e.r)
        return [size(read(c.a, xs)) - size(read(c.b, xs))]
      })
    } else if (c.kind === 'concentric') {
      hard(c, [c.a, c.b], (xs) => {
        const ea = read(c.a, xs)
        const eb = read(c.b, xs)
        const centre = (e: SketchEntity): Vec2 => (e.kind === 'point' ? e.p : e.kind === 'line' ? e.a : e.kind === 'spline' ? e.pts[0] : e.c)
        const ca = centre(ea)
        const cb = centre(eb)
        return [ca[0] - cb[0], ca[1] - cb[1]]
      })
    } else if (c.kind === 'symmetric') {
      const about = c.about
      const ids = [c.p.entity, c.q.entity]
      if (typeof about === 'object' && 'line' in about) ids.push(about.line)
      // A coordinate plane's line is read off the frame, as a dimension to
      // the plane is; with no trace given the relation holds nothing.
      const trace = typeof about === 'object' && 'datum' in about ? traceOf(options.datums, about.datum) : null
      const axis = trace ? traceLine(trace) : null
      if (typeof about !== 'object' || 'line' in about || axis) {
        hard(c, ids, (xs) => {
          const p = anchorAt(xs, c.p)
          const q = anchorAt(xs, c.q)
          if (about === 'x') return [p[1] + q[1], p[0] - q[0]]
          if (about === 'y') return [p[0] + q[0], p[1] - q[1]]
          // The mirror line as a point and a direction: a sketch line's own,
          // or the plane's trace.
          const line = 'line' in about ? lineOf(xs, about.line) : null
          const a = line ? line.a : axis?.a
          const d = line ? (normalize2(sub2(line.b, line.a)) ?? [1, 0]) : axis?.d
          if (!a || !d) return [0, 0]
          const mid: Vec2 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]
          // The midpoint on the line, the join square to it.
          return [dot2(sub2(mid, a), perp2(d)), dot2(sub2(q, p), d)]
        })
      }
    } else if (c.kind === 'length') {
      hard(c, [c.entity], (xs) => {
        const l = lineOf(xs, c.entity)
        return l ? [len2(sub2(l.b, l.a)) - c.value] : [0]
      })
    } else if (c.kind === 'radius' || c.kind === 'diameter') {
      hard(c, [c.entity], (xs) => {
        const e = read(c.entity, xs)
        return e.kind === 'arc' || e.kind === 'circle' ? [e.r - (c.kind === 'radius' ? c.value : c.value / 2)] : [0]
      })
    } else if (c.kind === 'arcLength') {
      // Round the rim from end to end: the radius times the sweep.
      hard(c, [c.entity], (xs) => {
        const e = read(c.entity, xs)
        return e.kind === 'arc' ? [Math.abs(e.r * e.sweep) - c.value] : [0]
      })
    } else if (c.kind === 'distance') {
      const q = c.q
      // A round end taken on its rim: the centres' distance less its radius
      // for the nearest rim point, more for the farthest.
      const sign = c.edge === 'far' ? 1 : -1
      // Radius parameters can walk negative before canonicalization. A rim
      // offset is a physical size, so its sign must not turn a gap into a span.
      const rim = (xs: Float64Array, a: Anchor) => sign * Math.abs(rimRadius(read(a.entity, xs), a.at, c.edge))
      if ('line' in q) {
        hard(c, [c.p.entity, q.line], (xs) => {
          const p = anchorAt(xs, c.p)
          const l = lineOf(xs, q.line)
          if (!l) return [0]
          const d = normalize2(sub2(l.b, l.a)) ?? [1, 0]
          return [Math.abs(dot2(sub2(p, l.a), perp2(d))) + rim(xs, c.p) - c.value]
        })
      } else if ('datum' in q) {
        const trace = traceOf(options.datums, q.datum)
        if (trace) hard(c, [c.p.entity], (xs) => [Math.abs(traceOffset(trace, anchorAt(xs, c.p))) + rim(xs, c.p) - c.value])
      } else {
        // Along one sheet axis: the difference in that coordinate alone.
        const axis = c.axis
        if (axis) {
          const k: 0 | 1 = axis === 'x' ? 0 : 1
          hard(c, [c.p.entity, q.entity], (xs) => [Math.abs(anchorAt(xs, q)[k] - anchorAt(xs, c.p)[k]) - c.value])
        } else hard(c, [c.p.entity, q.entity], (xs) => [len2(sub2(anchorAt(xs, c.p), anchorAt(xs, q))) + rim(xs, c.p) + rim(xs, q) - c.value])
      }
    } else if (c.kind === 'pointOn') {
      // Signed distance off the carrier — zero on it.
      const on = c.on
      if ('line' in on) {
        hard(c, [c.p.entity, on.line], (xs) => {
          const l = lineOf(xs, on.line)
          if (!l) return [0]
          const d = normalize2(sub2(l.b, l.a)) ?? [1, 0]
          return [dot2(sub2(anchorAt(xs, c.p), l.a), perp2(d))]
        })
      } else if ('curve' in on) {
        hard(c, [c.p.entity, on.curve], (xs) => {
          const e = read(on.curve, xs)
          const p = anchorAt(xs, c.p)
          if (e.kind === 'spline') {
            // The distance to the curve, signed by the side it lies on: zero
            // on it, and never on the line a tip runs on along past its end.
            const near = nearestOnSpline(splineCurve(e), p, 8)
            const d = splineDirAt(splineCurve(e), near.t)
            const side = (p[1] - near.point[1]) * d[0] - (p[0] - near.point[0]) * d[1]
            return [side < 0 ? -near.dist : near.dist]
          }
          return e.kind === 'arc' || e.kind === 'circle' ? [len2(sub2(p, e.c)) - e.r] : [0]
        })
      } else {
        const trace = traceOf(options.datums, on.datum)
        if (trace) hard(c, [c.p.entity], (xs) => [traceOffset(trace, anchorAt(xs, c.p))])
      }
      if (c.bounded && !('datum' in on)) {
        // Held within the piece: how far past an end the point lies along
        // it, mm — nothing while it lies within. An inequality, not an
        // equation, so its row counts in neither the rank nor the loose
        // pieces (bound).
        const id = 'line' in on ? on.line : on.curve
        blocks.push({
          params: paramsFor([c.p.entity, id]),
          weight: HARD_WEIGHT,
          constraintId: c.id,
          bound: true,
          eval: (xs) => {
            const e = read(id, xs)
            const p = anchorAt(xs, c.p)
            if (e.kind === 'line') {
              const d = sub2(e.b, e.a)
              const l = len2(d)
              if (!(l > 0)) return [0]
              const s = dot2(sub2(p, e.a), d) / l
              return [s < 0 ? s : s > l ? s - l : 0]
            }
            if (e.kind !== 'arc') return [0]
            // The arc as it comes out of the solve: a sweep walked negative
            // runs the other way from its other end.
            const start = e.sweep < 0 ? e.start + e.sweep : e.start
            const sweep = Math.abs(e.sweep)
            const two = 2 * Math.PI
            const along = (((Math.atan2(p[1] - e.c[1], p[0] - e.c[0]) - start) % two) + two) % two
            if (sweep >= two || along <= sweep) return [0]
            // Past the end, or short of the start: whichever is nearer.
            const r = Math.abs(e.r)
            return [along - sweep <= two - along ? (along - sweep) * r : -(two - along) * r]
          },
        })
      }
    } else if (c.kind === 'collinear') {
      // Both ends of the line off the carrier.
      const on = c.on
      if ('line' in on) {
        hard(c, [c.line, on.line], (xs) => {
          const l = lineOf(xs, c.line)
          const m = lineOf(xs, on.line)
          if (!l || !m) return [0, 0]
          const n = perp2(normalize2(sub2(m.b, m.a)) ?? [1, 0])
          return [dot2(sub2(l.a, m.a), n), dot2(sub2(l.b, m.a), n)]
        })
      } else {
        const trace = traceOf(options.datums, on.datum)
        if (trace)
          hard(c, [c.line], (xs) => {
            const l = lineOf(xs, c.line)
            return l ? [traceOffset(trace, l.a), traceOffset(trace, l.b)] : [0, 0]
          })
      }
    }
  }

  // ---- Levenberg–Marquardt ----------------------------------------------------
  if (inspectOnly) return finish(sketch, slots, x, blocks, 0, softCount, false, false)
  const freeIndex = new Int32Array(n).fill(-1)
  let m = 0
  for (let i = 0; i < n; i++) if (free[i]) freeIndex[i] = m++
  if (m === 0) return finish(sketch, slots, x, blocks, 0, softCount, false)

  const cost = (rs: number[][]) => {
    let c = 0
    for (const r of rs) for (const v of r) c += v * v
    return c
  }

  // Each unknown's piece, and its unit against a millimetre (an arc's angles
  // read as the arc they sweep, a spline's end directions as the chord they
  // swing): what the damping below is levelled by.
  const pieceOf = new Int32Array(m)
  const unitSq = new Float64Array(m).fill(1)
  let pieces = 0
  for (const e of sketch.entities) {
    const s = slots.get(e.id)!
    for (let i = 0; i < s.count; i++) {
      const fi = freeIndex[s.offset + i]
      if (fi < 0) continue
      pieceOf[fi] = pieces
      const u = e.kind === 'arc' && i >= 3 ? Math.max(Math.abs(e.r), 1e-3) : e.kind === 'spline' && i >= 2 * e.pts.length ? Math.max(meanChord(e), 1e-3) : 1
      unitSq[fi] = u * u
    }
    pieces++
  }
  const pieceMax = new Float64Array(pieces)
  const damp = new Float64Array(m)

  const JtJ = new Float64Array(m * m)
  const Jtr = new Float64Array(m)
  const xt = new Float64Array(n)
  let iterations = 0

  // The relations as equations (not bounds), for the restoration below.
  const equations = blocks.filter((b) => b.constraintId !== undefined && !b.bound)
  /** Bring `xs` back onto the relations by the least move: a Gauss–Newton
   *  step on the relations alone, minimum-norm over the free unknowns, taken
   *  twice. A step of the descent is straight, and the relations are not —
   *  a length is a circle, an end on an arc an arc — so a step that slides a
   *  piece round its relation lands off it, by the square of its length, at
   *  a cost the hard weight makes enormous; without this the descent could
   *  take only tiny steps round, and a drag crawled. Used where a hand pulls,
   *  where the pieces slide furthest. */
  const restore = (xs: Float64Array) => {
    for (let round = 0; round < 2; round++) {
      const rows: { cols: number[]; d: number[]; r: number }[] = []
      let worst = 0
      for (const b of equations) {
        const r0 = b.eval(xs)
        const cols = b.params.filter((p) => free[p])
        if (cols.length === 0) continue
        const D = cols.map((p) => {
          const h = 1e-7 * Math.max(1, Math.abs(xs[p]))
          const v = xs[p]
          xs[p] = v + h
          const rp = b.eval(xs)
          xs[p] = v - h
          const rm = b.eval(xs)
          xs[p] = v
          return rp.map((q, k) => (q - rm[k]) / (2 * h))
        })
        for (let k = 0; k < r0.length; k++) {
          worst = Math.max(worst, Math.abs(r0[k]))
          rows.push({ cols, d: D.map((col) => col[k]), r: r0[k] })
        }
      }
      if (rows.length === 0 || worst < 1e-12) return
      // (J Jᵀ + εI) y = r, then the move is −Jᵀ y: the least move that meets
      // the relations to first order. ε keeps a redundant relation from
      // making the system singular.
      const h = rows.length
      const A = new Float64Array(h * h)
      for (let i = 0; i < h; i++) {
        for (let j = i; j < h; j++) {
          let s = 0
          const ri = rows[i], rj = rows[j]
          for (let a = 0; a < ri.cols.length; a++) {
            const k = rj.cols.indexOf(ri.cols[a])
            if (k >= 0) s += ri.d[a] * rj.d[k]
          }
          A[i * h + j] = s
          A[j * h + i] = s
        }
        A[i * h + i] += 1e-12 + 1e-9 * A[i * h + i]
      }
      const y = choleskySolve(h, A, Float64Array.from(rows, (q) => q.r)) ?? solveLinear(h, A, Float64Array.from(rows, (q) => q.r))
      if (!y) return
      for (let i = 0; i < h; i++) {
        const q = rows[i]
        for (let a = 0; a < q.cols.length; a++) xs[q.cols[a]] -= q.d[a] * y[i]
      }
    }
  }
  const restoring = dragging && equations.length > 0

  /** Descend over `active` from where x stands, for at most `maxIterations`
   *  or until a step or its gain is under the tolerances. */
  const descend = (active: Block[], maxIterations: number, stepTolerance: number, gainTolerance: number, hardWeight = HARD_WEIGHT) => {
    // `hardWeight` stands in for the relations' own weight: see the pulled
    // solve below.
    const weightOf = (b: Block) => (b.weight === HARD_WEIGHT ? hardWeight : b.weight)
    const residuals = (xs: Float64Array): number[][] => active.map((b) => { const w = weightOf(b); return b.eval(xs).map((r) => r * w) })
    let lambda = 1e-3
    let converged = false
    let rs = residuals(x)
    let current = cost(rs)

    for (let it = 0; it < maxIterations && !converged; it++, iterations++) {
      JtJ.fill(0)
      Jtr.fill(0)
      xt.set(x)
      // Block by block: perturb each of the block's parameters, read its
      // residuals, and scatter the products into the normal equations.
      for (let bi = 0; bi < active.length; bi++) {
        const b = active[bi]
        const r0 = rs[bi]
        const cols = b.params.filter((p) => free[p])
        if (cols.length === 0) continue
        // Central differences, one parameter perturbed at a time in a copy
        // of x taken once per iteration and put back after each.
        const J: number[][] = []
        for (const p of cols) {
          if (b.derivative) { const wd = weightOf(b); J.push(b.derivative(x, p).map((v) => v * wd)); continue }
          const h = 1e-6 * Math.max(1, Math.abs(x[p]))
          xt[p] = x[p] + h
          const rp = b.eval(xt)
          xt[p] = x[p] - h
          const rm = b.eval(xt)
          xt[p] = x[p]
          const w = weightOf(b) / (2 * h)
          J.push(rp.map((v, i) => (v - rm[i]) * w))
        }
        for (let i = 0; i < cols.length; i++) {
          const ci = freeIndex[cols[i]]
          let g = 0
          for (let k = 0; k < r0.length; k++) g += J[i][k] * r0[k]
          Jtr[ci] += g
          for (let j = 0; j < cols.length; j++) {
            const cj = freeIndex[cols[j]]
            let s = 0
            for (let k = 0; k < r0.length; k++) s += J[i][k] * J[j][k]
            JtJ[ci * m + cj] += s
          }
        }
      }
      let gradNorm = 0
      for (let i = 0; i < m; i++) gradNorm = Math.max(gradNorm, Math.abs(Jtr[i]))
      if (gradNorm < 1e-9) break

      // The damping of each unknown: its own diagonal entry, as Marquardt
      // scales it, but no less than a share (DAMP_SHARE) of the stiffest
      // entry among its own piece's unknowns. The share is small, so which
      // of two ends gives when a length is set is decided as before — the
      // one fewer relations hold. Scaled by its own entry alone, the unknown a
      // relation is least sensitive to was the cheapest to move: a line a
      // millimetre too long, lying nearly level, was "shortened" by moving
      // its end 19 mm sideways — a step the descent then refused, again and
      // again at ever stronger damping, so a length held against a fixed
      // point was not met in sixty iterations and crawled under a drag.
      pieceMax.fill(0)
      for (let i = 0; i < m; i++) pieceMax[pieceOf[i]] = Math.max(pieceMax[pieceOf[i]], JtJ[i * m + i] / unitSq[i])
      for (let i = 0; i < m; i++) damp[i] = Math.max(JtJ[i * m + i], DAMP_SHARE * pieceMax[pieceOf[i]] * unitSq[i])

      let improved = false
      for (let attempt = 0; attempt < 12; attempt++) {
        // Damped normal equations, scaled to unit diagonal: the hard rows put
        // entries a million times the stay-put terms' on the diagonal, and the
        // elimination's pivot test would take the small ones for zeros.
        const S = new Float64Array(m)
        for (let i = 0; i < m; i++) S[i] = 1 / Math.sqrt(JtJ[i * m + i] + lambda * damp[i] + 1e-30)
        const A = new Float64Array(m * m)
        for (let i = 0; i < m; i++) {
          for (let j = 0; j < m; j++) A[i * m + j] = JtJ[i * m + j] * S[i] * S[j]
          A[i * m + i] += lambda * damp[i] * S[i] * S[i]
        }
        const rhs = new Float64Array(m)
        for (let i = 0; i < m; i++) rhs[i] = -Jtr[i] * S[i]
        // Symmetric and, damped, positive definite: Cholesky, at half the
        // cost of elimination — with elimination behind it for the rare
        // matrix that rounding has left short of definite.
        const scaled = choleskySolve(m, A, rhs) ?? solveLinear(m, A, rhs)
        if (!scaled) {
          lambda *= 10
          continue
        }
        xt.set(x)
        let stepNorm = 0
        for (let i = 0; i < n; i++) {
          if (free[i]) {
            const d = scaled[freeIndex[i]] * S[freeIndex[i]]
            xt[i] += d
            stepNorm = Math.max(stepNorm, Math.abs(d))
          }
        }
        if (restoring) restore(xt)
        const rt = residuals(xt)
        const ct = cost(rt)
        if (ct < current) {
          x.set(xt)
          rs = rt
          const gain = current - ct
          current = ct
          lambda = Math.max(lambda / 3, 1e-12)
          improved = true
          if (stepNorm < stepTolerance || gain < gainTolerance * Math.max(1, current)) converged = true
          break
        }
        lambda *= 4
      }
      if (!improved) break
    }
  }

  const quick = Boolean(options.quick)
  if (options.preserveSatisfied && !options.pull?.length && worstHard(blocks, x) < 1e-10) {
    return finish(sketch, slots, x, blocks, 0, softCount, quick, false)
  }
  descend(blocks, quick ? QUICK_ITERATIONS : MAX_ITERATIONS, quick ? 1e-6 : 1e-9, quick ? 1e-8 : 1e-12)
  if (dragging) {
    // A drag's steps take the same passes, briefly: what the hand sees while
    // it drags is what it gets when it lets go.
    const its = quick ? RING_QUICK_ITERATIONS : MAX_ITERATIONS
    const step = quick ? 1e-6 : 1e-9, gain = quick ? 1e-8 : 1e-12
    // Slid round the relations to the least move, the pieces now give way to
    // the hand as free geometry does: the dragged point ends where the hand
    // is, as far as the relations let it, not a hundredth of the fight short.
    for (const b of blocks) if (b.stay && !b.kept) b.weight = FREE_WEIGHT
    descend(blocks, its, step, gain)
    // And settled on the fewest pieces (SOLIDWORKS 2026, recorded
    // 2026-12-01: the pieces a drag need not move stay exactly where they
    // were; the least-squares answer above shares the move out over the
    // whole sketch). The pieces in the hand are freed first, then those one
    // relation away, and so on, the rest held, until the hand gets as near
    // as it did with every piece free and the relations hold. The freed
    // pieces move by the least squares: a round piece's centre and radius
    // as SOLIDWORKS trades them (a fillet whose one end the drag carries
    // off, the other end still, takes the centre twice as readily as the
    // size).
    // How far the hand's pulls are from met, all together: a pull that can
    // never be met (an end held fixed) must not hide one that can.
    const miss = () => Math.sqrt(pulls.reduce((m, b) => m + b.eval(x).reduce((q, v) => q + v * v, 0), 0))
    const reach = miss()
    const free0 = Float64Array.from(x)
    // How far the ends of a line taken by its body have gone, squared. Such a
    // drag tries every ring and keeps the first whose ends go about as
    // little as any: a side tangent to a fillet shares the move with the
    // fillet, as in QUICKSURFACE, instead of turning alone about the fillet
    // held still because that already meets the hand.
    const endMove = () => bodyEnds.reduce((m, r) => m + (x[r.at] - r.init[0]) ** 2 + (x[r.at + 1] - r.init[1]) ** 2 + (x[r.at + 2] - r.init[2]) ** 2 + (x[r.at + 3] - r.init[3]) ** 2, 0)
    const tried: { x: Float64Array; ends: number }[] = []
    const rings = Math.max(0, ...ringOf.values())
    for (const b of blocks) if (b.stay && !b.kept) b.weight = SPARSE_REST_WEIGHT
    // Under the rings, the dragged line's own ends weigh more than the pieces
    // freed round them: it is they that move least (QUICKSURFACE).
    const anchors = bodyEnds.map((r) => Float64Array.from(r.init))
    const endKeep: Block[] = bodyEnds.map((r, i) => ({ params: [r.at, r.at + 1, r.at + 2, r.at + 3], weight: BODY_END_KEEP, stay: true, eval: (xs) => [xs[r.at] - anchors[i][0], xs[r.at + 1] - anchors[i][1], xs[r.at + 2] - anchors[i][2], xs[r.at + 3] - anchors[i][3]] }))
    blocks.push(...pointStays, ...endKeep)
    for (let k = 0; k <= rings; k++) {
      for (const b of pointStays) {
        const { scale, radius, entity } = b.sparse!
        const freed = (ringOf.get(entity) ?? Infinity) <= k
        for (let i = 0; i < scale.length; i++) scale[i] = !freed ? SPARSE_HOLD : i === radius ? SPARSE_RADIUS_TRADE : 1
      }
      x.set(free0)
      descend(blocks, its, step, gain)
      // The ends' weight kept the line a little short of the hand: held
      // where they now are instead, the line closes the gap.
      if (endKeep.length) {
        for (let round = 0, gap = miss(); round < BODY_CLOSE_ROUNDS && gap > reach + RING_CLOSE; round++) {
          bodyEnds.forEach((r, i) => anchors[i].set(x.subarray(r.at, r.at + 4)))
          descend(blocks, its, step, gain)
          const now = miss()
          if (now > gap * 0.5) break
          gap = now
        }
        bodyEnds.forEach((r, i) => anchors[i].set(r.init))
      }
      const turned = bodyDrag ? blocks.reduce((m, b) => (b.heading ? Math.max(m, Math.abs(b.eval(x)[0]) / DRAG_DIRECTION_KEEP) : m), 0) : 0
      const met = miss() <= reach + RING_REACH && worstHard(blocks, x) <= RING_CLOSE && turned <= RING_CLOSE * 10
      if (met && !bodyEnds.length) break
      if (met) tried.push({ x: Float64Array.from(x), ends: endMove() })
    }
    if (tried.length) {
      const least = Math.min(...tried.map((t) => t.ends))
      x.set(tried.find((t) => t.ends <= least * BODY_SPREAD + 1e-12)!.x)
    }
    blocks.splice(blocks.length - pointStays.length - endKeep.length, pointStays.length + endKeep.length)
    // Settled so, the pieces wish weakly to stay there, and the dragged point
    // closes the last of the gap to the hand that the held points' weight
    // kept open.
    for (const r of rests) for (let i = 0; i < r.init.length; i++) r.init[i] = x[r.at + i]
    for (const b of blocks) if (b.stay && !b.kept) b.weight = FREE_WEIGHT
    descend(blocks, its, step, gain)
  }
  // A fitted spline's points found their feet on the curve where it began;
  // where it has moved they are found again and the curve settled to them,
  // until the feet stay put — a drawn curve pulled onto the slice moves the
  // most on the first round, and each after it less.
  const refreshed = blocks.filter((b) => b.refresh)
  for (let round = 0; !quick && refreshed.length > 0 && round < REFIT_ROUNDS; round++) {
    let moved = 0
    for (const b of refreshed) moved = Math.max(moved, b.refresh!(x))
    if (moved < 1e-7) break
    descend(blocks, MAX_ITERATIONS, 1e-9, 1e-12)
  }
  if (pulls.length > 0) {
    // The hand let go: every piece now wishes to stay where the pull left
    // it, and the relations close the last microns the pull held open.
    for (const r of rests) for (let i = 0; i < r.init.length; i++) r.init[i] = x[r.at + i]
    descend(blocks.filter((b) => !pulls.includes(b)), RELEASE_ITERATIONS, 1e-9, 1e-12)
  }
  if (!quick && worstHard(blocks, x) > CLOSE_FROM) {
    // Slice points a few microns apart on a clean cut weigh as much as the
    // relations, and hold them a micron or two open: the pieces settled
    // where the data put them, now stay there and let the relations close.
    // A drag or a large dimension change can leave the same residual on
    // drawn geometry even when there are no fitted points.
    for (const r of rests) for (let i = 0; i < r.init.length; i++) r.init[i] = x[r.at + i]
    descend(blocks.filter((b) => !pulls.includes(b) && (b.constraintId !== undefined || b.stay)), RELEASE_ITERATIONS, 1e-9, 1e-12)
  }

  return finish(sketch, slots, x, blocks, iterations, softCount, quick)
}

/** A relation with the ends of the arcs in `reversed` named the other way
 *  round — a new object where any changes, so kept steps are not touched. */
function swapArcEnds(c: Constraint, reversed: ReadonlySet<number>): Constraint {
  const swap = (a: unknown) => {
    const x = a as { entity?: unknown; at?: unknown } | undefined
    return x && typeof x.entity === 'number' && reversed.has(x.entity) && (x.at === 'a' || x.at === 'b') ? { ...x, at: x.at === 'a' ? 'b' : 'a' } : a
  }
  const r = c as Constraint & { p?: unknown; q?: unknown }
  const p = swap(r.p), q = swap(r.q)
  return p === r.p && q === r.q ? c : ({ ...c, ...(r.p !== undefined ? { p } : {}), ...(r.q !== undefined ? { q } : {}) } as Constraint)
}

/** The largest residual of any relation, unweighted, in millimetres. */
function worstHard(blocks: Block[], x: Float64Array): number {
  let worst = 0
  for (const b of blocks) if (b.constraintId !== undefined) for (const v of b.eval(x)) worst = Math.max(worst, Math.abs(v))
  return worst
}

function finish(
  sketch: Sketch,
  slots: Map<number, Slot>,
  x: Float64Array,
  blocks: Block[],
  iterations: number,
  softCount: number,
  quick: boolean,
  writeGeometry = true,
): SolveReport {
  // Write the parameters back.
  const reversed = new Set<number>()
  if (writeGeometry) sketch.entities = sketch.entities.map((e) => {
    const s = slots.get(e.id)!
    const out = withParams(e, x, s.offset)
    if (out.kind === 'circle') out.r = Math.abs(out.r)
    if (out.kind === 'arc') {
      // A radius walked negative puts every point of the arc across the
      // centre: c + r·(cos t, sin t) with r < 0 is c + |r|·(cos(t + π), sin(t + π)).
      // Turn the start by half a turn with the sign, so the ends, the grip
      // and the run the solve met stay where they are.
      if (out.r < 0) {
        out.r = -out.r
        out.start += Math.PI
      }
      // A sweep walked negative is the same arc run counter-clockwise from
      // its other end, so its ends trade names: what the solve held at 'a'
      // is now 'b'. The relations that name them are renamed below, and the
      // grip keeps its place along the arc; before, a distance or a join on
      // one end measured the other, and read as met.
      if (out.sweep < 0) {
        out.start += out.sweep
        out.sweep = -out.sweep
        reversed.add(out.id)
        if (out.gripT !== undefined) out.gripT = 1 - out.gripT
      }
      // An arc's end is periodic in its sweep, so the solver may have walked
      // the sweep round by whole turns on its way to the same end point; the
      // arc is the one within a turn. A sweep that lands on a whole turn is a
      // whole turn, not nothing.
      const two = 2 * Math.PI
      const wrapped = ((out.sweep % two) + two) % two
      out.sweep = wrapped < 1e-9 && out.sweep > 1e-9 ? two : wrapped
      out.start = ((out.start % two) + two) % two
    }
    return out
  })
  if (reversed.size) sketch.constraints = sketch.constraints.map((c) => swapArcEnds(c, reversed))

  // The report: which hard equations were not met, how many said nothing
  // new, and how the soft data sits.
  const unmet: { id: number; residual: number }[] = []
  let softSq = 0
  const hardRows: number[][] = []
  const hardCols: number[][] = []
  for (const b of blocks) {
    const r = b.eval(x)
    if (b.constraintId === undefined) {
      if (!b.stay) for (const v of r) softSq += v * v
      continue
    }
    const worst = Math.max(...r.map(Math.abs))
    if (worst > UNMET_TOLERANCE) {
      const had = unmet.find((u) => u.id === b.constraintId)
      if (had) had.residual = Math.max(had.residual, worst)
      else unmet.push({ id: b.constraintId, residual: worst })
    }
    // Rows of the constraint Jacobian, unweighted, for the rank — not on a
    // drag's step, where nothing reads the count and the eigenvalues of
    // the Gram matrix cost as much as the solve.
    if (quick || b.bound) continue
    const xt = new Float64Array(x)
    const cols = b.params
    const rows: number[][] = r.map(() => new Array<number>(cols.length).fill(0))
    cols.forEach((p, ci) => {
      const h = 1e-6 * Math.max(1, Math.abs(x[p]))
      xt.set(x)
      xt[p] += h
      const rp = b.eval(xt)
      xt[p] -= 2 * h
      const rm = b.eval(xt)
      for (let k = 0; k < r.length; k++) rows[k][ci] = (rp[k] - rm[k]) / (2 * h)
    })
    for (const row of rows) {
      hardRows.push(row)
      hardCols.push(cols)
    }
  }
  const redundant = quick ? 0 : redundantRows(hardRows, hardCols, x.length, sketch)
  return {
    ok: unmet.length === 0,
    iterations,
    unmet,
    redundant,
    equations: hardRows.length,
    softRms: softCount > 0 ? Math.sqrt(softSq / softCount) : 0,
    underConstrained: quick ? [] : looseEntities(hardRows, hardCols, x.length, sketch),
  }
}

/** Whether a piece is held by something other than the relations: fixed
 *  where it is, projected from a body, or fitted to the slice — the scan
 *  holds a fitted piece as surely as a dimension would. */
function heldByItself(e: SketchEntity): boolean {
  return Boolean(e.fixed || e.projected || ('points' in e && e.points && e.points.length > 0))
}

/**
 * The pieces a relation or dimension does not pin down. The hard rows are
 * the constraint Jacobian over the parameters; a direction the sketch can
 * still move in is a null vector of it. Brought to reduced row echelon
 * form, every column without a pivot is such a direction of its own, and
 * a pivot column moves along with a free column whenever its row has an
 * entry there — so a parameter is loose when its column has no pivot, or
 * its pivot's row reaches a column that has none. The parameters of
 * pieces held by themselves are left out: they are not free to move.
 */
function looseEntities(rows: number[][], cols: number[][], n: number, sketch: Sketch): number[] {
  const held = new Uint8Array(n)
  const owner = new Int32Array(n)
  let at = 0
  for (const e of sketch.entities) {
    const count = paramsOf(e).length
    for (let i = 0; i < count; i++) {
      owner[at + i] = e.id
      if (heldByItself(e)) held[at + i] = 1
    }
    at += count
  }
  const column = new Int32Array(n).fill(-1)
  const param: number[] = []
  for (let p = 0; p < n; p++) {
    if (held[p]) continue
    column[p] = param.length
    param.push(p)
  }
  const m = param.length
  if (m === 0) return []
  // Dense rows over the loose parameters, each brought to unit length so
  // one tolerance serves every equation.
  const dense: Float64Array[] = []
  rows.forEach((r, i) => {
    const row = new Float64Array(m)
    let norm = 0
    cols[i].forEach((p, ci) => {
      if (column[p] >= 0) {
        row[column[p]] = r[ci]
        norm += r[ci] * r[ci]
      }
    })
    norm = Math.sqrt(norm)
    if (norm > 1e-9) {
      for (let j = 0; j < m; j++) row[j] /= norm
      dense.push(row)
    }
  })
  // Reduced row echelon form by partial pivoting; an entry under this is
  // finite-difference noise.
  const EPS = 1e-6
  const pivotOf = new Int32Array(m).fill(-1)
  let rank = 0
  for (let j = 0; j < m && rank < dense.length; j++) {
    let best = rank
    for (let i = rank + 1; i < dense.length; i++) if (Math.abs(dense[i][j]) > Math.abs(dense[best][j])) best = i
    if (Math.abs(dense[best][j]) < EPS) continue
    ;[dense[rank], dense[best]] = [dense[best], dense[rank]]
    const pivot = dense[rank]
    const scale = 1 / pivot[j]
    for (let k = 0; k < m; k++) pivot[k] *= scale
    for (let i = 0; i < dense.length; i++) {
      if (i === rank) continue
      const f = dense[i][j]
      if (Math.abs(f) < EPS) continue
      for (let k = 0; k < m; k++) dense[i][k] -= f * pivot[k]
    }
    pivotOf[j] = rank
    rank++
  }
  const loose = new Set<number>()
  for (let j = 0; j < m; j++) {
    if (pivotOf[j] < 0) {
      loose.add(owner[param[j]])
      continue
    }
    const row = dense[pivotOf[j]]
    for (let k = 0; k < m; k++) {
      if (pivotOf[k] < 0 && Math.abs(row[k]) > EPS) {
        loose.add(owner[param[j]])
        break
      }
    }
  }
  return [...loose]
}

/** How many of the constraint equations are linearly dependent on the
 *  others at the solution, the parameters of fixed entities left out: the
 *  Gram matrix of the rows has one zero eigenvalue per dependency. */
function redundantRows(rows: number[][], cols: number[][], n: number, sketch: Sketch): number {
  const k = rows.length
  if (k === 0) return 0
  const fixed = new Uint8Array(n)
  let at = 0
  for (const e of sketch.entities) {
    const count = paramsOf(e).length
    if (e.fixed) for (let i = 0; i < count; i++) fixed[at + i] = 1
    at += count
  }
  // Normalize each equation and accumulate its Gram products only with
  // equations that share a free parameter. Most sketch rows name just two
  // pieces. Processing parameters in order preserves the dot-product order.
  const columns: { row: number; value: number }[][] = Array.from({ length: n }, () => [])
  for (let i = 0; i < k; i++) {
    const derivatives = rows[i], parameters = cols[i]
    let squared = 0
    for (let j = 0; j < parameters.length; j++) {
      if (!fixed[parameters[j]]) squared += derivatives[j] ** 2
    }
    if (squared === 0) continue
    const norm = Math.sqrt(squared)
    for (let j = 0; j < parameters.length; j++) {
      const p = parameters[j], value = derivatives[j]
      if (!fixed[p] && value !== 0) columns[p].push({ row: i, value: value / norm })
    }
  }
  const gram = new Float64Array(k * k)
  for (const column of columns) {
    for (let i = 0; i < column.length; i++) {
      const a = column[i]
      for (let j = 0; j <= i; j++) {
        const b = column[j]
        const value = gram[a.row * k + b.row] + a.value * b.value
        gram[a.row * k + b.row] = value
        gram[b.row * k + a.row] = value
      }
    }
  }
  let largest = 0
  for (let i = 0; i < k; i++) largest = Math.max(largest, gram[i * k + i])
  return largest === 0 ? k : countBelowThreshold(gram, k, 1e-6 * largest)
}

/** The measured value a dimension of this kind would read on the sketch as
 *  it stands — what the panel offers as the default when one is added. */
export function measureDimension(
  sketch: Sketch,
  kind: 'length' | 'radius' | 'diameter' | 'arcLength' | 'angle' | 'distance',
  a: SketchEntity | Anchor,
  b?: SketchEntity | Anchor | { line: number } | { datum: DatumPlane },
  datums?: readonly DatumTrace[],
  edge?: DistanceEdge,
  axis?: DistanceAxis,
): number | null {
  const ent = (id: number) => sketch.entities.find((e) => e.id === id)
  // A round end taken on its rim under `edge` (see the distance constraint).
  const rim = (x: SketchEntity | Anchor | { line: number } | { datum: DatumPlane }): number =>
    !edge ? 0 : 'at' in x ? rimRadius(ent(x.entity), x.at, edge) : 'kind' in x ? rimRadius(x, 'center', edge) : 0
  const sign = edge === 'far' ? 1 : -1
  const pointOf = (x: SketchEntity | Anchor): Vec2 | null => {
    if ('at' in x) {
      const e = ent(x.entity)
      return e ? anchorPoint(e, x.at) : null
    }
    return x.kind === 'point' ? x.p : x.kind === 'line' || x.kind === 'spline' ? null : x.c
  }
  if (kind === 'length') {
    return 'kind' in a && a.kind === 'line' ? len2(sub2(a.b, a.a)) : null
  }
  if (kind === 'radius' || kind === 'diameter') {
    return 'kind' in a && (a.kind === 'arc' || a.kind === 'circle') ? (kind === 'radius' ? a.r : 2 * a.r) : null
  }
  if (kind === 'arcLength') {
    return 'kind' in a && a.kind === 'arc' ? Math.abs(a.r * a.sweep) : null
  }
  if (kind === 'angle') {
    if (!('kind' in a) || a.kind !== 'line' || !b || !('kind' in b) || b.kind !== 'line') return null
    const da = normalize2(sub2(a.b, a.a))
    const db = normalize2(sub2(b.b, b.a))
    if (!da || !db) return null
    const angle = Math.atan2(da[0] * db[1] - da[1] * db[0], dot2(da, db))
    return ((((angle % Math.PI) + Math.PI) % Math.PI) * 180) / Math.PI
  }
  const p = pointOf(a)
  if (!p || !b) return null
  if ('datum' in b) {
    const trace = traceOf(datums, b.datum)
    return trace ? Math.abs(traceOffset(trace, p)) + sign * rim(a) : null
  }
  if ('line' in b) {
    const l = ent(b.line)
    if (!l || l.kind !== 'line') return null
    const d = normalize2(sub2(l.b, l.a))
    return d ? Math.abs(dot2(sub2(p, l.a), perp2(d))) + sign * rim(a) : null
  }
  const q = pointOf(b)
  if (q && axis) return Math.abs(axis === 'x' ? q[0] - p[0] : q[1] - p[1])
  return q ? len2(sub2(p, q)) + sign * (rim(a) + rim(b)) : null
}

export { arcPoint }
