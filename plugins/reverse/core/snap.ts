// SPDX-License-Identifier: AGPL-3.0-only
// Where a click or a dragged point on the sketch sheet lands: on the end or
// the centre of a piece already there (and is then held to it by a
// coincidence), on the sheet's zero (held to the axes that cross there), on
// the middle of a line (held there the same way), on one of the part's
// coordinate planes, on the body of a drawn or a projected piece (held on
// it by a point-on relation), on a point of the slice the scan cut, on the
// body of a piece fitted to the slice, or on the grid — in that order, each
// within the hand's reach — or exactly where the cursor is when nothing is
// near, or when snapping is switched off with Ctrl held, as Fusion has it.
// Everything of the sketch's own holds what lands on it, as every CAD
// sketcher infers a coincidence from a snap; the slice and the grid are
// places only. The grid is offered only when the operator switched grid
// snapping on; the grid is otherwise there to read against.

import type { Vec2 } from '../../../src/core/flat/types'
import { len2, sub2 } from '../../../src/core/flat/vec2'
import { anchorPoint, anchorsOf, axisRelationOf, entityOf, nearestOnEntity, quadrantsOf, type Anchor, type Sketch, type SketchLine } from './sketch'
import { lineIntersection } from './corners'
import { traceFoot, traceNear, traceOffset, type DatumPlane, type DatumTrace } from './datums'
import type { DimPick } from './draw'

/** What there is to snap to besides the sketch itself. */
export interface SnapContext {
  /** Visible reference anchors projected into this draft's plane. */
  referencePoints?: readonly { point: Vec2; type: 'midpoint' | 'center' }[]
  /** The slice chains under the sketch, sheet millimetres. */
  chains?: readonly (readonly Vec2[])[] | null
  /** The grid's spacing at the current zoom, or none. */
  grid?: number | null
  /** The part's coordinate planes as the lines they cut the sheet in —
   *  the axes a profile is drawn on, as every CAD sketcher snaps to. */
  datums?: readonly DatumTrace[] | null
  /** Snapping switched off for this pick — Ctrl held. */
  off?: boolean
  /** The kinds of place switched on in the snap bar; all but the quadrants
   *  when not given. */
  allow?: SnapAllow
  /** A pick chosen from "Select other" — one of the things lying on top
   *  of each other under the cursor (core/pickOther). The arrow, a
   *  relation and the Dimension tool take it instead of the nearest. */
  prefer?: DimPick
}

/** The snap bar's switches as the sketch reads them. */
export interface SnapAllow {
  endpoint: boolean
  midpoint: boolean
  center: boolean
  quadrant: boolean
  curve: boolean
  scan: boolean
  /** All — the smart snap: the ends, centres, middles, quadrant points and
   *  the sheet's zero all reach as far as each other, and the one closest
   *  to the cursor is taken, instead of ends first, then quadrants, then
   *  middles at half the reach. */
  nearest?: boolean
}
export const SNAP_ALL: SnapAllow = { endpoint: true, midpoint: true, center: true, quadrant: false, curve: true, scan: true }

/** The share of the hand's reach within which a quadrant point is taken:
 *  it lies on a rim that is itself a place to land. */
const QUADRANT_REACH = 0.6

/** The share of the hand's reach within which the middle of a line is taken. */
const MIDPOINT_REACH = 0.5
/** The share of the hand's reach within which a coordinate plane's line is
 *  taken: less than an end's, so an end drawn near the axis is still the
 *  end that was meant. */
const DATUM_REACH = 0.75

export type SnapKind = 'anchor' | 'origin' | 'midpoint' | 'quadrant' | 'datum' | 'edge' | 'entity' | 'grid'

/** Preview only the axis relation the Line tool actually infers on commit.
 *  Use the snapped destination, as the tool does, rather than the raw cursor.
 *  This is feedback, not an extra snap or a change to constraint solving. */
export function lineIntent(from: Vec2, to: Vec2, referenceSnapped = false): 'horizontal' | 'vertical' | null {
  return axisRelationOf(from, to, referenceSnapped ? 0 : undefined)
}

/** Project a free polyline endpoint onto the normal through the preceding
 * segment's end when the pointer is within reach and within one degree.
 * Explicit point snaps and absolute axis inference retain priority. */
export function perpendicularChainPoint(sketch: Sketch, from: Anchor | null, start: Vec2, snap: SnapResult, radius: number): Vec2 | null {
  if (!from || snap.kind || snap.reference || radius <= 0 || lineIntent(start, snap.point)) return null
  const prior = entityOf(sketch, from.entity)
  if (prior?.kind !== 'line') return null
  const direction = sub2(prior.b, prior.a)
  const length = len2(direction)
  const delta = sub2(snap.point, start)
  const span = len2(delta)
  if (length < 1e-9 || span <= radius) return null
  const ux = direction[0] / length, uy = direction[1] / length
  const error = delta[0] * ux + delta[1] * uy
  if (Math.abs(error) > Math.min(radius, span * Math.sin(Math.PI / 180))) return null
  return [snap.point[0] - error * ux, snap.point[1] - error * uy]
}

/** The original line is a temporary drawing aid, not a self-referencing
 *  constraint. Its endpoint can return to its original position or extend
 *  along its original infinite carrier. Radius is the caller's screen-pixel
 *  reach converted to sheet units, so the acquisition distance follows zoom. */
export function snapLineDrag(original: SketchLine, at: 'a' | 'b', spot: Vec2, radius: number, off = false, crossings: readonly Vec2[] = []): { point: Vec2; kind: 'original' | 'carrier' | 'intersection' | null } {
  if (off || !(radius > 0) || !Number.isFinite(radius)) return { point: spot, kind: null }
  const held = original[at]
  if (len2(sub2(spot, held)) <= radius) return { point: held, kind: 'original' }
  let nearest: Vec2 | null = null
  let distance = radius
  for (const p of crossings) {
    const d = len2(sub2(spot, p))
    if (d <= distance) { nearest = p; distance = d }
  }
  if (nearest) return { point: nearest, kind: 'intersection' }
  const dx = original.b[0] - original.a[0]
  const dy = original.b[1] - original.a[1]
  const length = Math.hypot(dx, dy)
  if (!(length > 1e-9)) return { point: spot, kind: null }
  const t = ((spot[0] - original.a[0]) * dx + (spot[1] - original.a[1]) * dy) / (length * length)
  const foot: Vec2 = [original.a[0] + t * dx, original.a[1] + t * dy]
  return len2(sub2(spot, foot)) <= radius * 0.65 ? { point: foot, kind: 'carrier' } : { point: spot, kind: null }
}

/** A drag extends or shortens the line by the distance travelled in
 * sheet coordinates. Acquire a nearby crossing on the original carrier. */
export function extrapolateLineEnd(line: SketchLine, end: 'a' | 'b', press: Vec2, release: Vec2, reach: number, crossings: readonly Vec2[]): Vec2 {
  const start = line[end], fixed = end === 'a' ? line.b : line.a
  const axis = sub2(start, fixed), length = len2(axis)
  const motion = sub2(release, press), travel = len2(motion)
  if (!(length > 1e-9 && travel > 1e-9)) return start
  let along = length + Math.sign(axis[0] * motion[0] + axis[1] * motion[1]) * travel
  let best = reach
  for (const point of crossings) {
    const distance = len2(sub2(point, release))
    if (distance <= best) {
      const v = sub2(point, fixed)
      const projected = (v[0] * axis[0] + v[1] * axis[1]) / length
      if (projected > 1e-7) { along = projected; best = distance }
    }
  }
  return along <= 1e-7 ? start : [fixed[0] + axis[0] * along / length, fixed[1] + axis[1] * along / length]
}

/** How near, in pick radii, a line's end in the hand comes to an alignment
 *  before it is put on it (see snapDragAlign). */
export const ALIGN_REACH = 0.8

/** An alignment a line's end in the hand was put on: `point` where it went,
 *  `from` where the dashed guide starts — the nearer end of the level or
 *  plumb line it runs on from, or the line's own other end. */
export interface DragAlign { kind: 'extension' | 'axis'; point: Vec2; from: Vec2 }

/** QUICKSURFACE's alignment aids for a line's end dragged with nothing else
 *  caught (QUICKSURFACE Pro 8.0.128, observed 2026-12-01): the end lands on
 *  the run-on of a level or plumb line, which is drawn dashed out to it; and
 *  failing that, the line comes level or plumb about its other end (`other`,
 *  when `axisFree`), drawn dashed along itself. Both within about 0.8 pick
 *  radii (QUICKSURFACE took 2 and 3 screen px, not 5 and 6). The run-on of a
 *  slanted line, and an end merely level with another point, are not aids
 *  there. Neither is kept as a relation: the drag only puts the end there. */
export function snapDragAlign(sketch: Sketch, other: Vec2, spot: Vec2, radius: number, skip: ReadonlySet<number>, axisFree: boolean): DragAlign | null {
  if (!(radius > 0) || !Number.isFinite(radius)) return null
  const reach = radius * ALIGN_REACH
  let best: DragAlign | null = null
  let bestD = reach
  for (const e of sketch.entities) {
    if (e.kind !== 'line' || skip.has(e.id)) continue
    const dx = e.b[0] - e.a[0], dy = e.b[1] - e.a[1], length = Math.hypot(dx, dy)
    if (!(length > 1e-9) || (Math.abs(dy) > length * 1e-6 && Math.abs(dx) > length * 1e-6)) continue
    const t = ((spot[0] - e.a[0]) * dx + (spot[1] - e.a[1]) * dy) / (length * length)
    // On the line itself it is the line's own snap, not a run-on.
    if (t >= 0 && t <= 1) continue
    const foot: Vec2 = [e.a[0] + t * dx, e.a[1] + t * dy]
    const d = len2(sub2(spot, foot))
    if (d <= bestD) { bestD = d; best = { kind: 'extension', point: foot, from: t < 0 ? e.a : e.b } }
  }
  if (best || !axisFree) return best
  const v = sub2(spot, other)
  if (Math.abs(v[1]) <= reach && Math.abs(v[0]) > reach) return { kind: 'axis', point: [spot[0], other[1]], from: other }
  if (Math.abs(v[0]) <= reach && Math.abs(v[1]) > reach) return { kind: 'axis', point: [other[0], spot[1]], from: other }
  return null
}

/** Virtual crossings of the original carrier and other line carriers.
 * They are positional aids, not permanent relations to nonexistent endpoints. */
export function lineDragCrossings(original: SketchLine, sketch: Sketch): Vec2[] {
  const points: Vec2[] = []
  for (const e of sketch.entities) {
    if (e.kind !== 'line' || e.id === original.id) continue
    const p = lineIntersection(original, e)
    if (p && p.every(Number.isFinite) && !points.some(q => len2(sub2(p, q)) < 1e-8)) points.push(p)
  }
  return points
}

export interface SnapResult {
  point: Vec2
  /** This position came from a visible sketch on another plane. */
  reference?: boolean
  /** The anchor the point landed on, when it landed on one that can hold
   *  a coincidence — a line's or an arc's end, an arc's or a circle's
   *  centre. */
  anchor: Anchor | null
  /** The coordinate plane whose line the point landed on, when it did —
   *  held there by a point-on relation, as an end is held to an anchor. */
  datum?: DatumPlane
  /** The piece whose body the point landed on, when it did — held on it
   *  by a point-on relation. */
  piece?: number
  /** The coordinate planes whose lines cross at the sheet's zero, when the
   *  point landed there — held at the crossing by a point-on relation to
   *  each. Empty when no plane's line runs through the zero. */
  origin?: DatumPlane[]
  kind: SnapKind | null
}

/** What a drawn or dragged end is held to after a snap: the anchor it
 *  landed on, the coordinate plane's line it landed on, the piece whose
 *  body it landed on, the sheet's zero by the planes crossing there — or
 *  nothing. */
export type SnapHold = Anchor | { datum: DatumPlane } | { piece: number } | { origin: DatumPlane[] }

export function snapHold(r: SnapResult): SnapHold | null {
  if (r.anchor) return r.anchor
  if (r.datum) return { datum: r.datum }
  if (r.piece !== undefined) return { piece: r.piece }
  if (r.origin && r.origin.length > 0) return { origin: r.origin }
  return null
}

/** The smart snap's point: of every end, centre, quadrant point, line's
 *  middle and the sheet's zero within reach, the one closest to the spot. */
function nearestPoint(sketch: Sketch, spot: Vec2, radius: number, ctx: SnapContext, exclude?: ReadonlySet<number>): SnapResult | null {
  let best: SnapResult | null = null
  let bestD = radius
  const take = (r: SnapResult) => {
    const d = len2(sub2(r.point, spot))
    if (d <= bestD) {
      bestD = d
      best = r
    }
  }
  for (const e of sketch.entities) {
    if (exclude?.has(e.id)) continue
    for (const at of anchorsOf(e)) take({ point: anchorPoint(e, at), anchor: { entity: e.id, at }, kind: 'anchor' })
    if (e.kind === 'arc') take({ point: e.c, anchor: { entity: e.id, at: 'center' }, kind: 'anchor' })
    for (const q of quadrantsOf(e)) take({ point: q.point, anchor: { entity: e.id, at: q.at }, kind: 'quadrant' })
    if (e.kind === 'line') take({ point: anchorPoint(e, 'center'), anchor: { entity: e.id, at: 'center' }, kind: 'midpoint' })
  }
  const origin = (ctx.datums ?? []).filter((t) => Math.abs(traceOffset(t, [0, 0])) < 1e-6).map((t) => t.plane)
  take({ point: [0, 0], anchor: null, origin, kind: 'origin' })
  return best
}

/**
 * Snap a sheet point. `exclude` names pieces that are not snapped to — the
 * one being dragged, which would otherwise snap to itself.
 */
export function snapSketchPoint(
  sketch: Sketch,
  spot: Vec2,
  radius: number,
  ctx: SnapContext = {},
  exclude?: ReadonlySet<number>,
): SnapResult {
  if (ctx.off) return { point: spot, anchor: null, kind: null }
  const allow = ctx.allow ?? SNAP_ALL
  let reference: SnapResult | null = null
  let referenceDistance = radius
  for (const target of ctx.referencePoints ?? []) {
    if (!allow[target.type]) continue
    const distance = len2(sub2(target.point, spot))
    if (distance >= referenceDistance) continue
    referenceDistance = distance
    reference = { point: target.point, kind: target.type === 'midpoint' ? 'midpoint' : 'anchor', anchor: null, reference: true }
  }
  if (allow.nearest) {
    const near = nearestPoint(sketch, spot, radius, ctx, exclude)
    if (reference && (!near || referenceDistance < len2(sub2(near.point, spot)))) return reference
    if (near) return near
  }

  // The ends and centres of the pieces already there — a circle's centre
  // too: what lands on it is held there, as a hole's centre is held on the
  // line it is placed along.
  let best: SnapResult | null = null
  let bestD = radius
  for (const e of sketch.entities) {
    if (exclude?.has(e.id)) continue
    for (const at of anchorsOf(e)) {
      // A round piece's one anchor is its centre; a point piece is an end.
      if (!(at === 'center' && e.kind !== 'point' ? allow.center : allow.endpoint)) continue
      const p = anchorPoint(e, at)
      const d = len2(sub2(p, spot))
      if (d <= bestD) {
        bestD = d
        best = { point: p, anchor: { entity: e.id, at }, kind: 'anchor' }
      }
    }
    // An arc's centre is no anchor of its own in the list above, but a
    // place to land all the same.
    if (e.kind === 'arc' && allow.center) {
      const d = len2(sub2(e.c, spot))
      if (d <= bestD) {
        bestD = d
        best = { point: e.c, anchor: { entity: e.id, at: 'center' }, kind: 'anchor' }
      }
    }
  }
  if (best) return best

  // A quadrant point of a circle or an arc, when switched on: held there
  // by a coincidence with the rim's own point.
  if (allow.quadrant) {
    let quadD = radius * QUADRANT_REACH
    for (const e of sketch.entities) {
      if (exclude?.has(e.id)) continue
      for (const q of quadrantsOf(e)) {
        const d = len2(sub2(q.point, spot))
        if (d <= quadD) {
          quadD = d
          best = { point: q.point, anchor: { entity: e.id, at: q.at }, kind: 'quadrant' }
        }
      }
    }
    if (best) return best
  }

  // The sheet's zero — the part's origin projected onto the plane, as the
  // sketch rule puts it: a point to start a profile on, as every CAD
  // sketcher offers it. A point that lands there is held there by the
  // coordinate planes whose lines cross at it, as Fusion's origin point
  // holds a coincidence; a zero no plane's line runs through is a place
  // only.
  if (len2(spot) <= radius) {
    const origin = (ctx.datums ?? []).filter((t) => Math.abs(traceOffset(t, [0, 0])) < 1e-6).map((t) => t.plane)
    return { point: [0, 0], anchor: null, origin, kind: 'origin' }
  }

  // The middle of a line: an end that lands there is held to it, as CAD's
  // midpoint relation holds it — the line's 'center' anchor is its middle.
  // It reaches less far than an end: a line fitted to the slice has slice
  // points all along it, and those are what is wanted beside its middle.
  let midD = radius * MIDPOINT_REACH
  for (const e of sketch.entities) {
    if (!allow.midpoint || exclude?.has(e.id) || e.kind !== 'line') continue
    const p = anchorPoint(e, 'center')
    const d = len2(sub2(p, spot))
    if (d <= midD) {
      midD = d
      best = { point: p, anchor: { entity: e.id, at: 'center' }, kind: 'midpoint' }
    }
  }
  if (best) return best

  // A coordinate plane's line: the foot of the spot on it, held there.
  if (ctx.datums && ctx.datums.length > 0) {
    const trace = traceNear(ctx.datums, spot, radius * DATUM_REACH)
    if (trace) return { point: traceFoot(trace, spot), anchor: null, datum: trace.plane, kind: 'datum' }
  }

  if (reference) return reference
  // The body of a piece: what lands on it is held on it — a line drawn
  // from the side of another starts a T, and stays one. A piece drawn by
  // hand or projected from the part is taken before the slice: it is what
  // was meant there, and the scan's points run along a body's edge a hair
  // off it — the edge, not the scan, is what a new piece is to be held to.
  // A piece fitted to the slice lies among its own points, which are what
  // a free piece is drawn along beside it: it is taken after them.
  const fitted = (e: Sketch['entities'][number]) => 'points' in e && e.points !== undefined && e.points.length > 0
  const onBody = (pieces: (e: Sketch['entities'][number]) => boolean): SnapResult | null => {
    let found: SnapResult | null = null
    for (const e of sketch.entities) {
      if (exclude?.has(e.id) || e.kind === 'point' || !pieces(e)) continue
      const { point, dist } = nearestOnEntity(e, spot)
      if (dist <= bestD) {
        bestD = dist
        found = { point, anchor: null, piece: e.id, kind: 'entity' }
      }
    }
    return found
  }
  best = allow.curve ? onBody((e) => !fitted(e)) : null
  if (best) return best

  // A point of the slice: what a free piece is usually drawn along.
  if (ctx.chains && allow.scan) {
    for (const chain of ctx.chains) {
      for (const p of chain) {
        const d = len2(sub2(p, spot))
        if (d <= bestD) {
          bestD = d
          best = { point: p, anchor: null, kind: 'edge' }
        }
      }
    }
    if (best) return best
  }

  best = allow.curve ? onBody(fitted) : null
  if (best) return best

  // The grid, last: it is there to steady a hand, not to fight the scan.
  if (ctx.grid && ctx.grid > 0) {
    const g = ctx.grid
    const p: Vec2 = [Math.round(spot[0] / g) * g, Math.round(spot[1] / g) * g]
    if (len2(sub2(p, spot)) <= radius) return { point: p, anchor: null, kind: 'grid' }
  }
  return { point: spot, anchor: null, kind: null }
}
