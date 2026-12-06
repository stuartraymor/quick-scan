// SPDX-License-Identifier: AGPL-3.0-only
// The sketch editor's actions: a sketch started on a plane or edited,
// drawn into, dimensioned, constrained, fitted to the scan's slice, undone
// and redone within itself, and finished — or finished straight into an
// extrude or a revolve.

import { snapFlags } from '../../../src/state/snapFilterStore'
import { overdefiningConstraints } from '../core/overdefined'
import type { StoreApi } from 'zustand'
import type { Vec2 } from '../../../src/core/flat/types'
import { add2, dot2, len2, perp2, scale2, sub2 } from '../../../src/core/flat/vec2'
import type { SectionFrame } from '../../../src/core/section/frame'
import { addScaled, cross, normalize, scale } from '../../../src/core/vec'
import { fmtLen } from '../../../src/core/units'
import { usePrefs } from '../../../src/state/prefsStore'
import { useStore } from '../../../src/state/store'
import { piecesInBox } from '../core/boxSelect'
import { letGo, type ShareReport, sharePieces } from '../core/shareFit'
import { alreadyJoined, autoJoinPair, autoJoinLinePairs, closeChain, CORNER_GAP_MM, inferCorners, joinEnds, sharpenCorner } from '../core/corners'
import { datumTraces, traceNear } from '../core/datums'
import { dimPlaceAt } from '../core/dimLayout'
import { arcEndKeepRadius, arcGripFraction, circleThrough, detached, joinedGrips, moveAnchor, reshapeArc, rigidCluster, rotateSketch, translateEntity } from '../core/drag'
import { arcAbout, circleFrom, coincidentFor, dimensionFor, dimensionIsImmediate, dimPickAt, drawClicks, originHold, polygonPicks, rectangleCorners, relPickAt, tangentArc, type DimPick } from '../core/draw'
import { centresCoincident, referencePull, roundByCentre, sharesCentre, whyUnmet } from '../core/centreRelations'
import { planeTakesOffset, type SketchFeature, withPlaneOffset } from '../core/features'
import { cornerLinesAt, resizeTangentFillet } from '../core/filletCorner'
import { DEFAULT_FIT_OPTIONS } from '../core/fitOptions'
import { nominalOf } from '../core/nominal'
import { resolvePlaneFrame } from '../core/resolve'
import { shadowPieceCount, shadowSketch } from '../core/shadowPieces'
import { constraintEntities, addConstraint, addEntity, addPolygon, addRectangle, addRectangleCentre, addTurnedRectangle, type Anchor, type AnchorAt, anchorPoint, anchorsOf, endsOf, arcThrough, cloneSketch, type ConstraintInput, entityOf, fixedEntityOf, isDimension, isQuadrant, QUADRANTS, lineDir, patternPieces, relationTakes, removeConstraint, rimRadius, removeEntities, type Sketch, sketchBounds, type SketchEntity, type SketchArc, type SketchLine, splineJoint, type SketchSpline } from '../core/sketch'
import { placeFreeCollinear, placeForRelation, resizeFreeAngle, resizeAxisLine } from '../core/relationPlacement'
import { fitSplineToPoints, splineScatter } from '../core/sketchSpline'
import { levelImage, moveImage, scaleImage } from '../core/sketchImage'
import { lineDragCrossings, lineIntent, perpendicularChainPoint, snapDragAlign, snapHold, type SnapHold, type SnapKind, snapLineDrag, snapSketchPoint } from '../core/snap'
import { inspectSketch, measureDimension, readDimension, type Pull } from '../core/solver'
import { everyRegion, nameFor, remember } from './reFeatureHelpers'
import { sketchCommitOf } from './reDraftCommits'
import { useRePrefs } from './rePrefs'
import { anchorNear, chainArcStart, chamferDraft, dimensionDone, dimensionPair, dragHandleAt, dropDimension, filletDraft, fitChain, fitChainShared, holdAt, holdDimension, holdSymmetric, isAnchor, MAX_HISTORY, nearestEnds, pieceNear, putDownDimension, restoreSettled, seededSketch, settle, splineClosesAt, splineDraft, toolIdle } from './reSketchDraft'
import type { ReState } from './reStore'
import type { SketchDraft } from './reTypes'
import { editDamage, pieceDamage } from './sketchEditGuard'

type StoreSet = StoreApi<ReState>['setState']
type StoreGet = StoreApi<ReState>['getState']

/** A piece being dragged on the sheet: which, by what, and where the hand
 *  last was. The sketch as it stood is in the draft's history already. */
/** The drag in the hand. `rigid`, for a shape defined in all but its place
 *  (see rigidCluster), is every piece of it as it was when the drag began:
 *  the hand's move carries them all. */
let sketchDrag: {
  entity: number; at: AnchorAt | 'body'; start: Vec2; origin: SketchEntity; last: Vec2
  /** An unselected line carries by its body until its midpoint acquires a target. */
  midpointBody?: boolean
  snapped: SnapHold | null; pull: Pull[]; begun: boolean; rigid: SketchEntity[] | null; radius: number
  guideSnap: 'original' | 'carrier' | 'intersection' | null; handleSnap: 'point' | 'curve' | null
  grips: Map<number, AnchorAt>; moving: Set<number>; raw: boolean; crossings: Vec2[]; before?: SketchDraft; held?: Set<number>; refused?: string | null
  /** A circle taken by its rim: its centre stays and the rim follows the hand. */
  rim: boolean
  /** Every piece as it stood when the drag began, the pieces in the hand
   *  free of their slice points: what each step solves from (see
   *  SolveOptions.rest), so the drag does not depend on the hand's path. */
  startPieces: Map<number, SketchEntity>
  /** The last step's rest: the start, the pieces in the hand where the
   *  hand puts them. The release solves from it too. */
  rest?: SketchEntity[]
  /** The alignment the end in the hand was put on this step (see
   *  snapDragAlign): drawn dashed from `from` to `to`. */
  align?: { from: Vec2; to: Vec2 } | null
} | null = null

/** Transient geometry only: the scene reads the same original carrier and
 *  acquired position used by the real drag. Never persisted into a project. */
export function sketchDragGuide(): { a: Vec2; b: Vec2; at: Vec2; radius: number; snapped: 'original' | 'carrier' | 'intersection' | null; crossings: Vec2[]; align: { from: Vec2; to: Vec2 } | null } | null {
  const drag = sketchDrag
  if (!drag?.begun || drag.raw || drag.origin.kind !== 'line' || (drag.rigid && drag.rigid.length > 1)) return null
  return { a: drag.origin.a, b: drag.origin.b, at: drag.last, radius: drag.radius, snapped: drag.guideSnap, crossings: drag.crossings, align: drag.align ?? null }
}

/** How near an end, in pick radii, a click must land to take that point
 *  rather than its piece. QUICKSURFACE takes the point clicked right on it;
 *  a press 6 screen px off a line's end already takes the line. */
const POINT_PICK = 0.6

/** The end of a line or an arc right under a click, or null. */
function endPointAt(sketch: Sketch, spot: Vec2, reach: number): Anchor | null {
  let best: Anchor | null = null
  let bestD = reach
  for (const e of sketch.entities) {
    if (e.kind !== 'line' && e.kind !== 'arc') continue
    for (const at of ['a', 'b'] as const) {
      const dd = len2(sub2(anchorPoint(e, at), spot))
      if (dd <= bestD) { bestD = dd; best = { entity: e.id, at } }
    }
  }
  return best
}

/** The end point selected on its own (QUICKSURFACE: a click on an end takes
 *  the point, and its quick menu offers Fix position), or null. Only while
 *  nothing else is selected and the Select tool is in hand. */
export function pointInHand(d: SketchDraft | null | undefined): Anchor | null {
  const p = d?.selectedPoint
  if (!d || !p || d.tool !== 'select' || d.selection.length || d.selectedConstraint !== null) return null
  const e = entityOf(d.sketch, p.entity)
  return e && (e.kind === 'line' || e.kind === 'arc') && (p.at === 'a' || p.at === 'b') ? p : null
}

/** Every end held coincident with this one, itself included. */
function endsJoinedAt(sketch: Sketch, p: Anchor): Anchor[] {
  const out: Anchor[] = [p]
  const same = (x: Anchor, y: Anchor) => x.entity === y.entity && x.at === y.at
  for (let grew = true; grew;) {
    grew = false
    for (const c of sketch.constraints) {
      if (c.kind !== 'coincident') continue
      for (const [x, y] of [[c.p, c.q], [c.q, c.p]] as const) {
        if (out.some((o) => same(o, x)) && !out.some((o) => same(o, y))) { out.push({ entity: y.entity, at: y.at }); grew = true }
      }
    }
  }
  return out
}

/** The point piece standing at this end, held coincident with it: what
 *  Fix position on the end puts there, Fixed. */
export function pointPieceAt(sketch: Sketch, p: Anchor): SketchEntity | null {
  for (const a of endsJoinedAt(sketch, p)) {
    const e = entityOf(sketch, a.entity)
    if (e?.kind === 'point') return e
  }
  return null
}

/** The pieces that meet at this end, point pieces left out. */
export function piecesAtPoint(sketch: Sketch, p: Anchor): SketchEntity[] {
  const ids = [...new Set(endsJoinedAt(sketch, p).map((a) => a.entity))]
  return ids.map((id) => entityOf(sketch, id)).filter((e): e is SketchEntity => Boolean(e) && e!.kind !== 'point')
}

/** Whether a point piece only marks where other pieces meet: every relation
 *  on it a coincidence. Released, such a point has nothing left to do. */
function onlyJoins(sketch: Sketch, id: number): boolean {
  return sketch.constraints.every((c) => !constraintEntities(c).includes(id) || c.kind === 'coincident')
}

/** Lines put where QUICKSURFACE puts them for a relation just added (see
 *  core/relationPlacement), written into `sketch`, and the pull that holds
 *  their ends there while the solver settles the rest. Undefined — the
 *  solver alone, as before — for other relations, pieces that are not all
 *  lines, or geometry that cannot be placed. */
function placeLines(sketch: Sketch, kind: string, ids: readonly number[], before: Sketch): Pull[] | undefined {
  if (kind !== 'horizontal' && kind !== 'vertical' && kind !== 'parallel' && kind !== 'perpendicular' && kind !== 'equal') return undefined
  const lines = ids.map((id) => entityOf(sketch, id))
  if (lines.some((e) => !e || e.kind !== 'line')) return undefined
  // A line already held by another relation keeps what is held: its
  // direction (horizontal, vertical, angle, collinear, parallel, square) for
  // a turn, its length for Equal. It is
  // placed as fixed, so the free lines take the whole change.
  const turnKinds = new Set(['horizontal', 'vertical', 'parallel', 'perpendicular', 'angle', 'collinear'])
  const sizeKinds = new Set(['length', 'equal'])
  const holds = (id: number, kinds: Set<string>) => before.constraints.some((c) => kinds.has(c.kind) && (('entity' in c && c.entity === id) || ('a' in c && (c.a === id || c.b === id)) || ('line' in c && c.line === id) || ('on' in c && typeof c.on === 'object' && c.on !== null && 'line' in c.on && c.on.line === id)))
  // Horizontal / Vertical turn the line and the solver carries any line tied
  // to it by direction along; only a length dimension holds it in place.
  const held = (id: number) => kind === 'equal' ? holds(id, sizeKinds) : kind === 'parallel' || kind === 'perpendicular' ? holds(id, turnKinds) : holds(id, new Set(['length']))
  const freeDirections = !before.constraints.some(c => !c.driven && constraintEntities(c).some(id => ids.includes(id)))
  const placed = placeForRelation(kind, (lines as SketchLine[]).map((l) => (held(l.id) ? { ...l, fixed: true } : l)), freeDirections)
  if (!placed || placed.size === 0) return undefined
  sketch.entities = sketch.entities.map((e) => placed.get(e.id) ?? e)
  const pull: Pull[] = []
  for (const l of placed.values()) for (const at of ['a', 'b'] as const) pull.push({ anchor: { entity: l.id, at }, to: l[at] })
  return pull
}

/** Whether a line's end is joined straight to a Fixed point: the point is
 *  that line's own (QUICKSURFACE fixes a line's end point; Quick Scan
 *  stands a Fixed point on it). */
/** How far from one of its ends, in pick radii, a press on a sized arc's
 *  body takes that end: QUICKSURFACE took it about 20 screen px away and not
 *  24 (observed 2026-12-01, against an 8 px pick radius here). */
const SIZED_END_REACH = 2.75

/** The end of a line joined straight to this end of a piece, if any. */
function lineEndJoined(sketch: Sketch, id: number, at: AnchorAt): { entity: number; at: AnchorAt } | null {
  for (const c of sketch.constraints) {
    if (c.kind !== 'coincident') continue
    const other = c.p.entity === id && c.p.at === at ? c.q : c.q.entity === id && c.q.at === at ? c.p : null
    if (other && (other.at === 'a' || other.at === 'b') && entityOf(sketch, other.entity)?.kind === 'line') return { entity: other.entity, at: other.at }
  }
  return null
}

/** Whether a radius or diameter dimension drives this arc's or circle's size. */
function sizedRound(sketch: Sketch, id: number): boolean {
  return sketch.constraints.some((c) => (c.kind === 'radius' || c.kind === 'diameter') && !c.driven && c.entity === id)
}

function ownsFixedPoint(sketch: Sketch, id: number): boolean {
  const fixedPoint = (ref: { entity: number; at: AnchorAt }) => {
    const p = sketch.entities.find((x) => x.id === ref.entity)
    return p?.kind === 'point' && !!p.fixed
  }
  return sketch.constraints.some((c) => c.kind === 'coincident' && ((c.p.entity === id && c.p.at !== 'center' && fixedPoint(c.q)) || (c.q.entity === id && c.q.at !== 'center' && fixedPoint(c.p))))
}

/** The arcs held tangent to a line and joined to one of its ends: the
 *  fillets a body drag carries along with the line. */
/** Where an arc of set radius can take the hand at an end: no farther from
 *  its other end than across it, the half circle toward the hand
 *  (QUICKSURFACE: the other end stays, the arc opens no wider). */
function withinReach(arc: SketchArc, at: 'a' | 'b', p: Vec2): Vec2 {
  const q = anchorPoint(arc, at === 'a' ? 'b' : 'a'), v = sub2(p, q), d = len2(v), most = 2 * Math.abs(arc.r)
  return d > most ? add2(q, scale2(v, most / d)) : p
}

/** Whether an arc tangent to a line is joined at one of its ends: a fillet
 *  the line shares a body drag with (QUICKSURFACE: such a side turns, its
 *  middle going square to the hand; any other line moves square). */
function filletJoined(sketch: Sketch, line: number): boolean {
  return sketch.constraints.some((c) => {
    if (c.kind !== 'tangent' || (c.a !== line && c.b !== line)) return false
    const other = c.a === line ? c.b : c.a
    return entityOf(sketch, other)?.kind === 'arc' && sketch.constraints.some((j) => j.kind === 'coincident' && ((j.p.entity === line && j.q.entity === other) || (j.q.entity === line && j.p.entity === other)))
  })
}

function tangentFillets(sketch: Sketch, line: number): number[] {
  const out: number[] = []
  for (const c of sketch.constraints) {
    if (c.kind !== 'tangent' || (c.a !== line && c.b !== line)) continue
    const other = c.a === line ? c.b : c.a
    if (entityOf(sketch, other)?.kind !== 'arc') continue
    const joined = sketch.constraints.some((j) => j.kind === 'coincident' && ((j.p.entity === line && j.q.entity === other) || (j.q.entity === line && j.p.entity === other)))
    // A fillet whose other side cannot turn slides along that side instead
    // (QUICKSURFACE: a side tangent to a fillet on a Horizontal bottom,
    // dragged, the fillet keeps level and slides along the bottom).
    const pinned = sketch.constraints.some((t) => t.kind === 'tangent' && (t.a === other || t.b === other) && (t.a === other ? t.b : t.a) !== line && directionSet(sketch).has(t.a === other ? t.b : t.a))
    if (joined && !pinned) out.push(other)
  }
  return out
}

/** The lines whose direction relations set: Horizontal or Vertical, or
 *  Parallel or Perpendicular to one so set. */
function directionSet(sketch: Sketch): Set<number> {
  const set = new Set(sketch.constraints.flatMap((c) => (c.kind === 'horizontal' || c.kind === 'vertical' ? [c.entity] : [])))
  for (let grew = true; grew;) {
    grew = false
    for (const c of sketch.constraints) {
      if (c.kind !== 'parallel' && c.kind !== 'perpendicular') continue
      for (const [p, q] of [[c.a, c.b], [c.b, c.a]]) if (set.has(p) && !set.has(q)) { set.add(q); grew = true }
    }
  }
  return set
}

/** What the dragged handle has caught, as QUICKSURFACE marks it (read live,
 *  2026-11-10): a point — another end, a centre, a crossing, a slice point,
 *  the origin, or its own first place — is ringed; a piece's body or a
 *  coordinate trace is boxed.
 *  Sliding along its own line, the grid, or nothing: no mark. */
export function handleSnapOf(guide: 'original' | 'carrier' | 'intersection' | null, snap: SnapKind | null): 'point' | 'curve' | null {
  if (guide === 'original' || guide === 'intersection') return 'point'
  if (guide === 'carrier') return null
  if (snap === 'entity' || snap === 'datum') return 'curve'
  if (snap === 'anchor' || snap === 'origin' || snap === 'midpoint' || snap === 'quadrant' || snap === 'edge') return 'point'
  return null
}

/** The dragged handle and what it has caught, for the scene to ring or box.
 *  Null while nothing is caught, for a body drag, or with snapping off. */
export function sketchDragSnap(): { at: Vec2; radius: number; kind: 'point' | 'curve' } | null {
  const drag = sketchDrag
  if (!drag?.begun || drag.raw || drag.at === 'body' || !drag.handleSnap) return null
  return { at: drag.last, radius: drag.radius, kind: drag.handleSnap }
}

/** Which chains were fitted when a history snapshot was taken by a fit or a
 *  refit — what undo puts back beside the sketch, so a refit undone leaves
 *  the chains fitted by the pieces that came back, not free to be fitted a
 *  second time on top of them. Keyed by the snapshot itself. */
const fittedBefore = new WeakMap<Sketch, SketchDraft['fitted']>()

function rememberFitted(snapshot: Sketch, fitted: SketchDraft['fitted']): Sketch {
  fittedBefore.set(snapshot, fitted)
  return snapshot
}

/** What was selected when a history snapshot was taken — what undo puts
 *  back, as QUICKSURFACE's Ctrl+Z does (8.0.128; Q9 in
 *  analysis/quick-scan-v1.3.86/native) — and, for one put on the redo stack,
 *  what was selected when it was undone: what redo puts back (1.3.94).
 *  Keyed by the snapshot itself. */
const selectionAt = new WeakMap<Sketch, readonly number[]>()

/** The selection kept for a snapshot, less any piece it does not have. */
function selectionFor(sketch: Sketch): number[] {
  return (selectionAt.get(sketch) ?? []).filter((id) => sketch.entities.some((e) => e.id === id))
}

/** Every step that puts a snapshot on the sketch's history keeps what was
 *  selected before it. Watched in one place: steps are pushed from many. */
export function trackSketchSelection(store: { subscribe: (listener: (state: ReState, prev: ReState) => void) => () => void }): () => void {
  return store.subscribe((state, prev) => {
    const d = state.sketchDraft
    const before = prev.sketchDraft
    if (!d || !before || d.history === before.history) return
    const last = d.history.at(-1)
    if (!last || selectionAt.has(last) || before.history.includes(last)) return
    selectionAt.set(last, before.selection)
  })
}

/** Compare the geometric references of an explicit relation request. */
function hasPickedRelation(sketch: Sketch, r: ConstraintInput): boolean {
  if (r.kind === 'coincident') return alreadyJoined(sketch, r.p, r.q)
  const pair = (a: number, b: number, p: number, q: number) => (a === p && b === q) || (a === q && b === p)
  return sketch.constraints.some(c => {
    if (r.kind === 'pointOn' && c.kind === 'pointOn') {
      if (r.p.entity !== c.p.entity || r.p.at !== c.p.at || !!r.bounded !== !!c.bounded) return false
      if ('line' in r.on) return 'line' in c.on && c.on.line === r.on.line
      if ('curve' in r.on) return 'curve' in c.on && c.on.curve === r.on.curve
      return 'datum' in c.on && c.on.datum === r.on.datum
    }
    if (r.kind === 'collinear' && c.kind === 'collinear') {
      if ('line' in r.on) return 'line' in c.on && pair(r.line, r.on.line, c.line, c.on.line)
      return c.line === r.line && 'datum' in c.on && c.on.datum === r.on.datum
    }
    return (r.kind === 'equal' || r.kind === 'parallel' || r.kind === 'perpendicular' || r.kind === 'concentric') &&
      c.kind === r.kind && pair(r.a, r.b, c.a, c.b)
  })
}

/** An edit of the sketch, kept only if it leaves what was drawn whole:
 *  no piece shrunk to a point, no Fixed piece moved, and with `carriers`
 *  no piece pulled off its line or circle. Otherwise the sketch stays as it
 *  was and the panel says why (state/sketchEditGuard.ts). */
function guardEdit(s: ReState, fn: (s: ReState) => Partial<ReState>, what: string, carriers = false): Partial<ReState> {
  const d = s.sketchDraft
  if (!d) return fn(s)
  const kept = cloneSketch(d.sketch)
  const out = fn(s)
  const next = out.sketchDraft
  // A full undo buffer stays the same length when a new edit replaces its
  // oldest entry. Identity, not length, tells whether settle recorded a step.
  if (!next || next.history === d.history) return out
  const problem = editDamage(kept, next.sketch, carriers) ??
    (d.report?.ok && next.report && !next.report.ok ? 'it conflicts with the existing dimensions or relations.' : null)
  if (!problem) return out
  return { sketchDraft: { ...d, sketch: kept, relPicks: [], error: `${what} was not applied: ${problem} Nothing was changed.` } }
}

/** A relation just added that the solver could not meet — two fixed
 *  centres made concentric, a point pinned away from where it is to go —
 *  is refused rather than left unmet: the sketch goes back to `before`,
 *  untouched, and the panel says what holds the pieces apart. Null when
 *  every relation in `ids` is met. */
function refuseUnmet(d: SketchDraft, next: SketchDraft, before: Sketch, ids: readonly number[], pieces: readonly number[], what: string): SketchDraft | null {
  if (!next.report?.unmet.some((u) => ids.includes(u.id))) return null
  return { ...d, sketch: before, relPicks: [], selection: [], selectedConstraint: null, error: whyUnmet(before, pieces, what) }
}

/** The draft solved after a relation was added with its first pick kept
 *  exactly where it stands: the reference piece held still for that solve
 *  (a hand's pull is soft, and left it a few hundredths of a micron off),
 *  then let go again and the sketch settled as it is. When the relation
 *  cannot be met with the reference held — a Fix, a dimension or another
 *  relation holds the second pick — it is solved with only the soft pull,
 *  so the second pick's hold wins and the first goes to it. */
function settleHeld(d: SketchDraft, before: Sketch, ref: Anchor, ids: readonly number[]): SketchDraft {
  const was = entityOf(d.sketch, ref.entity)
  if (was && !was.fixed && !was.projected) {
    const trial = cloneSketch(d.sketch)
    trial.entities = trial.entities.map((e) => (e.id === ref.entity ? { ...e, fixed: true } : e))
    const held = settle({ ...d, sketch: trial }, before)
    if (held.report && !held.report.unmet.some((u) => ids.includes(u.id))) {
      held.sketch.entities = held.sketch.entities.map((e) => {
        if (e.id !== ref.entity) return e
        const { fixed: _fixed, ...rest } = e
        void _fixed
        return rest as SketchEntity
      })
      // Inspect without the temporary hold, so both constraint status and
      // freedom describe these exact pieces without optimizing a second copy.
      return restoreSettled(held)
    }
  }
  return settle({ ...d }, before, referencePull(d.sketch, ref))
}

/** Two picks' pieces, for a refusal's sentence. */
const pickPieces = (made: ConstraintInput): number[] =>
  made.kind === 'coincident' ? [made.p.entity, made.q.entity] : made.kind === 'pointOn' ? [made.p.entity, ...('line' in made.on ? [made.on.line] : 'curve' in made.on ? [made.on.curve] : [])] : made.kind === 'collinear' ? [made.line, ...('line' in made.on ? [made.on.line] : [])] : []

/** Lay one of two lines along the other before Collinear is solved: the
 *  freer one (no level, upright, Fix or dimension of its own) is turned and
 *  moved onto the other's line, keeping its length and its middle's place
 *  along it. Solved from where it was drawn, the solver met Collinear by
 *  shrinking a line held level to a point and called it solved. Returns the
 *  line laid, or null. */
function layAlong(sketch: Sketch, first: number, second: number): number | null {
  const held = (id: number) => entityOf(sketch, id)?.fixed || sketch.constraints.some((c) => (c.kind === 'horizontal' || c.kind === 'vertical' || c.kind === 'length') && 'entity' in c && c.entity === id)
  const [moving, onto] = held(first) && !held(second) ? [second, first] : [first, second]
  const m = entityOf(sketch, moving), o = entityOf(sketch, onto)
  if (m?.kind !== 'line' || o?.kind !== 'line' || m.fixed) return null
  const ol = Math.hypot(o.b[0] - o.a[0], o.b[1] - o.a[1]), ml = Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1])
  if (!(ol > 1e-9) || !(ml > 1e-9)) return null
  let u: Vec2 = [(o.b[0] - o.a[0]) / ol, (o.b[1] - o.a[1]) / ol]
  if (u[0] * (m.b[0] - m.a[0]) + u[1] * (m.b[1] - m.a[1]) < 0) u = [-u[0], -u[1]]
  const mid: Vec2 = [(m.a[0] + m.b[0]) / 2, (m.a[1] + m.b[1]) / 2]
  const t = (mid[0] - o.a[0]) * u[0] + (mid[1] - o.a[1]) * u[1]
  const foot: Vec2 = [o.a[0] + u[0] * t, o.a[1] + u[1] * t]
  sketch.entities = sketch.entities.map((e) => (e.id === moving && e.kind === 'line' ? { ...e, a: [foot[0] - u[0] * ml / 2, foot[1] - u[1] * ml / 2], b: [foot[0] + u[0] * ml / 2, foot[1] + u[1] * ml / 2] } : e))
  return moving
}

const titled = (kind: string) => `${kind[0].toUpperCase()}${kind.slice(1)}`

/** The piece a "Select other" choice names (core/pickOther): the piece
 *  itself, or the piece a chosen point is of. */
function preferredPiece(sketch: Sketch, prefer: DimPick | undefined): SketchEntity | null {
  if (!prefer) return null
  const id = prefer.kind === 'piece' ? prefer.id : prefer.kind === 'point' ? prefer.anchor.entity : null
  return id === null ? null : (entityOf(sketch, id) ?? null)
}

/** Why a typed dimension cannot be taken, or null. */
function badDimensionValue(kind: string, value: number, sector = false): string | null {
  if (!Number.isFinite(value)) return 'Type a number.'
  if ((kind === 'length' || kind === 'radius' || kind === 'diameter') && !(value > 0)) return `A ${kind} must be above zero.`
  if (kind === 'arcLength' && !(value > 0)) return 'An arc length must be above zero.'
  if (kind === 'distance' && value < 0) return 'A distance cannot be negative.'
  // An angle between two lines reads 0–180°; one put down in a sector (the
  // side of the corner it was placed in) reads that sector's sweep, under a
  // whole turn. Outside that, the solve wrapped it to some other angle and
  // left the sketch unsolved with no word.
  if (kind === 'angle' && sector && !(value >= 0 && value < 360)) return 'An angle in a corner is from 0° up to, not including, 360°.'
  if (kind === 'angle' && !sector && !(value >= 0 && value <= 180)) return 'The angle between two lines is from 0° to 180°.'
  return null
}

export const sketchSlice = (set: StoreSet, get: StoreGet): Pick<ReState, 'startSketchOn' | 'startSketch' | 'editSketch' | 'projectInto' | 'setSketch' | 'discardSketch' | 'setSketchTool' | 'armRelation' | 'setSketchName' | 'setSketchImage' | 'startImagePick' | 'scaleSketchImage' | 'setSketchOffset' | 'flipSketchOrientation' | 'setSketchLevel' | 'setSketchAngle' | 'setSketchTolerance' | 'sketchClick' | 'sketchTangentArc' | 'finishSpline' | 'moveSplinePoint' | 'fitSplinesToSlice' | 'sketchBoxSelect' | 'sketchDragStart' | 'sketchDrag' | 'sketchDragEnd' | 'alignToSelected' | 'autoFit' | 'refitChains' | 'inferAllCorners' | 'closeAll' | 'joinSelected' | 'addRelation' | 'addDimension' | 'dimensionSelection' | 'setDimensionValue' | 'setDimensionForm' | 'setDimensionDriven' | 'finishDimension' | 'removeSelectedConstraint' | 'overdefining' | 'removeConstraints' | 'selectConstraint' | 'deleteSelected' | 'sharpenSelected' | 'filletSelected' | 'chamferSelected' | 'moveDimension' | 'toggleFixedSelected' | 'toggleFixedPoint' | 'tangentAtPoint' | 'toggleConstructionSelected' | 'clearSelection' | 'openSketchPattern' | 'setSketchPattern' | 'applySketchPattern' | 'cancelSketchPattern' | 'putDownDimension' | 'undoSketch' | 'redoSketch' | 'solveNow' | 'commitSketch' | 'finishAndExtrude' | 'finishAndRevolve'> => ({

  startSketchOn: (plane) => {
    const store = useStore.getState()
    const frame = resolvePlaneFrame(plane, { sections: store.sections, elements: store.elements, modelCenter: store.modelCenter })
    if (!frame) return false
    const editing = get().sketchDraft
    if (editing?.placing && editing.featureId !== undefined) {
      set({ sketchDraft: { ...editing, plane, frame, fitted: {}, exprs: undefined } })
      return true
    }
    get().startSketch(plane, frame)
    // A sketch on a shadow starts with its outline: the lines and arcs it
    // was read to, as they are, not its drawing fitted again. One undo
    // step, back to the empty sheet.
    const sec = plane.kind === 'section' ? store.sections.find((x) => x.id === plane.id) : undefined
    const sh = sec?.kind === 'shadow' ? sec.cut?.shadow : undefined
    if (sh && sh.loops.length > 0) {
      get().setSketch(shadowSketch(sh, frame))
      store.setStatus(`Sketch on ${sec!.name} — its outline is in, ${shadowPieceCount(sh)} pieces as the shadow was read. Edit it, or Finish and extrude it.`)
    }
    return true
  },

  startSketch: (plane, frame, seed) =>
    set((s) => ({
      extrudeDraft: null,
      revolveDraft: null,
      featureDraft: null,
      bodyPick: null,
      hint: null,
      selection: null,
      gripField: null,
      preview: { status: 'idle' },
      sketchDraft: settle({
        name: nameFor(s, 'sketch').name,
        plane,
        frame,
        sketch: seededSketch(seed),
        tool: 'select',
        selection: [],
        selectedConstraint: null,
        pending: [],
        report: null,
        tolerance: null,
        fitted: {},
        found: [],
        history: [],
        error: null,
      }),
    })),

  editSketch: (id) =>
    set((s) => {
      const f = s.features.find((x) => x.id === id)
      if (!f || f.kind !== 'sketch') return {}
      return {
        extrudeDraft: null,
        revolveDraft: null,
        hint: null,
        selection: null,
        gripField: null,
        preview: { status: 'idle' },
        // The part is built again as it stood before the sketch (see
        // featuresToBuild).
        buildVersion: s.buildVersion + 1,
        // Reopened exactly as it was finished: solving it again moved pieces
        // that were left with a small residual.
        sketchDraft: restoreSettled({
          featureId: f.id,
          name: f.name,
          plane: f.plane,
          frame: f.frame,
          ...(f.exprs ? { exprs: { ...f.exprs } } : {}),
          ...(f.image ? { image: f.image } : {}),
          sketch: cloneSketch(f.sketch),
          tool: 'select',
          selection: [],
          selectedConstraint: null,
          pending: [],
          report: null,
          tolerance: null,
          fitted: {},
          found: [],
          history: [],
          error: null,
        }),
      }
    }),

  projectInto: (entities) =>
    set((s) => {
      const d = s.sketchDraft
      if (!d || entities.length === 0) return {}
      const before = cloneSketch(d.sketch)
      const ids = entities.map((e) => addEntity(d.sketch, e))
      return { sketchDraft: settle({ ...d, selection: ids.slice(-1), selectedConstraint: null }, before) }
    }),

  setSketch: (sketch, pull, preserveSatisfied = false, rest) =>
    set((s) => {
      const d = s.sketchDraft
      if (!d) return {}
      const idle = { ...dropDimension(d), ...toolIdle() }
      const before = cloneSketch(idle.sketch)
      return { sketchDraft: settle({ ...idle, sketch: cloneSketch(sketch), selection: [], selectedConstraint: null }, before, pull, false, preserveSatisfied, rest) }
    }),
  discardSketch: () => set((s) => ({ sketchDraft: null, ...(s.sketchDraft?.featureId !== undefined ? { buildVersion: s.buildVersion + 1 } : {}) })),
  setSketchTool: (tool) =>
    set((s) =>
      s.sketchDraft
        ? { sketchDraft: { ...dropDimension(s.sketchDraft), ...toolIdle(), tool, armedRelation: null, error: null, ...(tool === 'dimension' || tool === 'fillet' || tool === 'chamfer' ? { selection: [], selectedConstraint: null } : {}) } }
        : {},
    ),
  armRelation: (kind) =>
    set((s) =>
      s.sketchDraft
        ? { sketchDraft: { ...dropDimension(s.sketchDraft), ...toolIdle(), tool: 'relation', armedRelation: kind, selection: [], selectedConstraint: null, error: null } }
        : {},
    ),
  setSketchName: (name) => set((s) => (s.sketchDraft ? { sketchDraft: { ...s.sketchDraft, name } } : {})),
  setSketchImage: (image) =>
    set((s) =>
      s.sketchDraft
        ? {
            sketchDraft: { ...s.sketchDraft, image: image ?? undefined, imagePick: null, error: null },
            // A picture just laid in is seen: it lies on the part's plane.
            ...(image && !s.sketchDraft.image ? { sketchModelShown: true } : {}),
          }
        : {},
    ),
  startImagePick: (mode) =>
    set((s) => {
      const d = s.sketchDraft
      if (!d) return {}
      if (mode && !d.image) return { sketchDraft: { ...d, error: 'Lay a picture under the sketch first.' } }
      return { sketchDraft: { ...dropDimension(d), ...toolIdle(), tool: 'select', selection: [], pattern: null, imagePick: mode ? { mode, points: [] } : null, error: null } }
    }),
  scaleSketchImage: (length) =>
    set((s) => {
      const d = s.sketchDraft
      const pick = d?.imagePick
      if (!d?.image || pick?.mode !== 'scale' || pick.points.length < 2) return {}
      const scaled = scaleImage(d.image, pick.points[0], pick.points[1], length)
      if (!scaled) return { sketchDraft: { ...d, error: 'The two points are one — click two points apart.' } }
      return { sketchDraft: { ...d, image: scaled, imagePick: null, error: null } }
    }),
  setSketchOffset: (offset, expr = null) =>
    set((s) => {
      const d = s.sketchDraft
      if (!d || !planeTakesOffset(d.plane)) return {}
      const exprs = { ...(d.exprs ?? {}) }
      if (expr) exprs.offset = expr
      else delete exprs.offset
      // Solved again in the frame it lands in: a coordinate plane's line
      // on a tilted sheet is somewhere else there.
      const moved = withPlaneOffset({ ...d, exprs: Object.keys(exprs).length > 0 ? exprs : undefined }, offset)
      return { sketchDraft: settle(moved) }
    }),
  setSketchLevel: (level) =>
    set((s) => {
      const d = s.sketchDraft
      if (!d || !Number.isFinite(level) || (d.level ?? 0) === level) return {}
      // The chains of another level are other chains: none of them fitted.
      const { level: _was, ...rest } = d
      void _was
      return { sketchDraft: { ...rest, ...(level !== 0 ? { level } : {}), fitted: {}, error: null } }
    }),
  setSketchAngle: (angleDeg) => {
    const d = get().sketchDraft
    if (!d || d.plane.kind !== 'radial') return false
    const store = useStore.getState()
    const plane = { ...d.plane, angleDeg }
    const frame = resolvePlaneFrame(plane, { sections: store.sections, elements: store.elements, modelCenter: store.modelCenter })
    if (!frame) return false
    // Solved again in the frame it lands in, as an offset is: the
    // coordinate planes cross the sheet elsewhere at another angle.
    set({ sketchDraft: settle({ ...d, plane, frame }) })
    return true
  },
  setSketchTolerance: (tolerance) =>
    set((s) => (s.sketchDraft ? { sketchDraft: { ...s.sketchDraft, tolerance } } : {})),

  sketchClick: (spot, radius, additive, snapCtx = {}) => {
    // Points clicked on the picture under the sketch: two, then it is
    // moved or levelled — or, to scale it, the length between them asked
    // for. A click with two in hand starts the pair again.
    const picking = get().sketchDraft
    if (picking?.imagePick && picking.image) {
      const pick = picking.imagePick
      // Where a point of the picture goes snaps — to an end, the origin, an
      // axis — as a drawn point does; the points on the picture are where
      // they were clicked.
      const at = pick.mode === 'move' && pick.points.length === 1 ? snapSketchPoint(picking.sketch, spot, radius, snapCtx).point : spot
      const points = pick.points.length >= 2 ? [at] : [...pick.points, at]
      if (points.length < 2 || pick.mode === 'scale') {
        set({ sketchDraft: { ...picking, imagePick: { ...pick, points }, error: null } })
        return
      }
      const image = pick.mode === 'move' ? moveImage(picking.image, points[0], points[1]) : levelImage(picking.image, points[0], points[1])
      set({ sketchDraft: { ...picking, image: image ?? picking.image, imagePick: null, error: image ? null : 'The two points are one — click two points apart.' } })
      return
    }
    // A relation in hand: the pieces clicked are collected until it has
    // what it takes — one line for level or upright, two pieces otherwise —
    // and it stays in hand for the next.
    const armed = get().sketchDraft
    if (armed?.tool === 'relation' && armed.armedRelation === 'coincident') {
      // Coincident takes what CAD takes: an end, a centre, a piece or a
      // coordinate plane's line, then a second — two points meet, a point
      // lies on a piece or a plane's line, a line lies along a line or a
      // plane's line (core/re/draw's coincidentFor). It stays in hand.
      const pick = snapCtx.prefer ?? relPickAt(armed.sketch, spot, radius, datumTraces(armed.frame), snapFlags('sketchPick'))
      const picks = armed.relPicks ?? []
      if (!pick) {
        set({ sketchDraft: { ...armed, relPicks: [], selection: [], error: null } })
        return
      }
      if (picks.length === 0) {
        set({ sketchDraft: { ...armed, relPicks: [pick], selection: [], selectedConstraint: null, error: null } })
        return
      }
      // A point and the sheet's zero: held on each coordinate plane's line
      // that crosses there — the sketch origin.
      const atOrigin = originHold(armed.sketch, picks[0], pick)
      if (typeof atOrigin === 'string') {
        set({ sketchDraft: { ...armed, relPicks: [], error: atOrigin } })
        return
      }
      if (atOrigin) {
        set((s) => guardEdit(s, () => {
          const before = cloneSketch(armed.sketch)
          const had = new Set(armed.sketch.constraints.map((c) => c.id))
          holdAt(armed.sketch, atOrigin.anchor, { origin: atOrigin.planes })
          const ids = armed.sketch.constraints.filter((c) => !had.has(c.id)).map((c) => c.id)
          if (ids.length === 0) return { sketchDraft: { ...armed, sketch: before, relPicks: [], error: 'That point is already held at the origin.' } }
          const next = settle({ ...armed, relPicks: [], selection: [] }, before)
          return { sketchDraft: refuseUnmet(armed, next, before, ids, [atOrigin.anchor.entity], 'Coincident with the origin') ?? { ...next, selectedConstraint: ids[0] } }
        }, 'Coincident'))
        return
      }
      const made = coincidentFor(armed.sketch, picks[0], pick)
      if (typeof made === 'string') {
        set({ sketchDraft: { ...armed, relPicks: [], error: made } })
        return
      }
      if (hasPickedRelation(armed.sketch, made)) {
        set({ sketchDraft: { ...armed, relPicks: [], error: 'The selected geometry already has this relation.' } })
        return
      }
      // Two centres that already share one — Concentric, or a coincidence
      // of the centres — take no second relation saying so again.
      if (made.kind === 'coincident' && made.p.at === 'center' && made.q.at === 'center' && sharesCentre(armed.sketch, made.p.entity, made.q.entity)) {
        set({ sketchDraft: { ...armed, relPicks: [], error: `These centres already coincide (${armed.sketch.constraints.some((c) => c.kind === 'concentric') ? 'Concentric or Coincident' : 'Coincident'}) — nothing added.` } })
        return
      }
      set((s) => guardEdit(s, () => {
        const before = cloneSketch(armed.sketch)
        const id = addConstraint(armed.sketch, made)
        // The first pick stays where it is and the second comes to it,
        // unless a Fix or another relation holds the second.
        const next = made.kind === 'coincident' ? settleHeld({ ...armed, relPicks: [], selection: [] }, before, made.p, [id]) : settle({ ...armed, relPicks: [], selection: [] }, before)
        return { sketchDraft: refuseUnmet(armed, next, before, [id], pickPieces(made), 'Coincident') ?? { ...next, selectedConstraint: id } }
      }, 'Coincident'))
      return
    }
    if (armed?.tool === 'relation' && armed.armedRelation) {
      const kind = armed.armedRelation
      // Concentric, Equal and Tangent take a round piece by its rim, or —
      // for Concentric, which is about the centre — by a click on its
      // centre, where there is no rim to click.
      const hit = preferredPiece(armed.sketch, snapCtx.prefer) ?? pieceNear(armed.sketch, spot, radius) ?? (kind === 'concentric' ? roundByCentre(armed.sketch, spot, radius) : null)
      if (!hit) {
        // Symmetric's mirror line may be one of the part's coordinate
        // planes, clicked on the line it cuts the sheet in — where no piece
        // of the sketch is (datums.ts).
        const trace = kind === 'symmetric' && armed.selection.length === 2 ? traceNear(datumTraces(armed.frame), spot, radius) : null
        const a = trace ? entityOf(armed.sketch, armed.selection[0]) : undefined
        const b = trace ? entityOf(armed.sketch, armed.selection[1]) : undefined
        if (trace && a && b) {
          // Guarded as Symmetric from the panel is: a mirror the sketch can
          // only meet by shrinking a piece is refused, not called solved.
          set((s) => guardEdit(s, () => ({ sketchDraft: { ...holdSymmetric({ ...armed, selectedConstraint: null }, a, b, trace), selection: [] } }), 'Symmetric'))
          return
        }
        set({ sketchDraft: { ...armed, selection: [], error: null } })
        return
      }
      if (armed.selection.includes(hit.id)) return
      const selection = [...armed.selection, hit.id]
      set({ sketchDraft: { ...armed, selection, selectedConstraint: null, error: null } })
      // Symmetric takes a third: the line the two mirror about.
      if (selection.length < (kind === 'horizontal' || kind === 'vertical' ? 1 : kind === 'symmetric' ? 3 : 2)) return
      get().addRelation(kind)
      const after = get().sketchDraft
      if (after) set({ sketchDraft: { ...after, selection: [] } })
      return
    }
    set((s) => {
      const d = s.sketchDraft
      if (!d) return {}
      if (d.tool === 'dimension') {
        // The first click picks a piece, an end or a coordinate plane. A
        // line is its length and a round piece its radius there and then,
        // and the dimension is in hand: its number follows the cursor, and
        // the next click puts it down where it reads best — unless that
        // click lands on another piece, an end or a plane, which turns it
        // into the distance or the angle between the two, in hand in its
        // turn. An end or a plane waits for its second click the same way.
        // Put down, the number opens for typing.
        const traces = datumTraces(d.frame)
        const pick = snapCtx.prefer ?? dimPickAt(d.sketch, spot, radius, traces, snapFlags('sketchPick'), true)
        const first = d.dimPick ?? null
        const made = d.dimMade ?? null
        if (made !== null) {
          const pair = first ? dimensionPair(d, first, pick) : null
          // What pairs with nothing — the bare sheet, the same line, its
          // own end, a plane's line it does not run along — is where the
          // number goes.
          if (!pair) return { sketchDraft: putDownDimension(d, spot) }
          // The dimension the first click made gives way to what was meant,
          // in the step it took, so one undo undoes the pair.
          return { sketchDraft: holdDimension(dropDimension(d), pair, null) }
        }
        if (!first) {
          if (!pick) return { sketchDraft: { ...d, selectedConstraint: null, error: null } }
          if (!dimensionIsImmediate(d.sketch, pick)) return { sketchDraft: { ...d, dimPick: pick, selectedConstraint: null, error: null } }
          const alone = dimensionFor(d.sketch, pick, null, traces)
          if (!alone) return { sketchDraft: { ...d, dimPick: null, error: null } }
          // A line that carries its length already is not given a second:
          // that one opens for typing, and the line stays in hand to pair.
          const has = d.sketch.constraints.find((c) => c.kind === alone.kind && 'entity' in c && 'entity' in alone && c.entity === alone.entity)
          if (has) return { sketchDraft: { ...d, dimPick: pick, selectedConstraint: has.id, dimFocus: (d.dimFocus ?? 0) + 1, error: null } }
          return { sketchDraft: holdDimension(d, alone, pick) }
        }
        // A point or a plane alone is no dimension, and a line clicked
        // again is the one it has.
        if (!pick || (pick.kind === 'piece' && first.kind === 'piece' && pick.id === first.id)) return { sketchDraft: { ...d, dimPick: null, error: null } }
        const pair = dimensionPair(d, first, pick)
        if (!pair) return { sketchDraft: { ...d, dimPick: null, error: 'No dimension runs between those two.' } }
        return { sketchDraft: holdDimension(d, pair, null) }
      }
      if (d.tool === 'fillet' || d.tool === 'chamfer') {
        // A corner clicked is rounded or cut there and then; otherwise two
        // lines are collected, the way a relation in hand collects its pieces.
        const make = d.tool === 'fillet' ? filletDraft : chamferDraft
        const corner = anchorNear(d.sketch, spot, radius)
        const atCorner = corner ? cornerLinesAt(d.sketch, corner.anchor) : null
        if (atCorner) return { sketchDraft: make(d, atCorner[0], atCorner[1]) }
        const hit = pieceNear(d.sketch, spot, radius)
        if (!hit) return { sketchDraft: { ...d, selection: [], selectedConstraint: null, error: null } }
        if (hit.kind !== 'line') return { sketchDraft: { ...d, error: `A ${d.tool === 'fillet' ? 'round' : 'chamfer'} goes between two lines — click a corner, or one line and then the other.` } }
        if (d.selection.includes(hit.id)) return {}
        const first = d.selection.length === 1 ? d.selection[0] : null
        if (first === null) return { sketchDraft: { ...d, selection: [hit.id], selectedConstraint: null, error: null } }
        return { sketchDraft: make(d, first, hit.id) }
      }
      if (d.tool === 'select') {
        // A click right on the end of a line or an arc takes that point
        // alone (QUICKSURFACE 8.0.128, observed 2026-12-01): it is lit, and
        // its quick menu offers Fix position.
        if (!additive && !snapCtx.prefer) {
          const end = endPointAt(d.sketch, spot, radius * POINT_PICK)
          if (end) return { sketchDraft: { ...d, selection: [], selectedConstraint: null, selectedPoint: end, error: null } }
        }
        const grip = dragHandleAt(d.sketch, spot, radius, d.selection)
        const hit = preferredPiece(d.sketch, snapCtx.prefer) ?? (grip && entityOf(d.sketch, grip.entity))
        if (!hit) return additive ? {} : { sketchDraft: { ...d, selection: [], selectedConstraint: null, selectedPoint: null, error: null } }
        // As QUICKSURFACE (read live, 2026-11-10): a plain click takes that
        // piece alone, a click with Ctrl adds it or takes it back out, and a
        // click on nothing without Ctrl lets the selection go.
        const selection = !additive
          ? [hit.id]
          : d.selection.includes(hit.id)
            ? d.selection.filter((id) => id !== hit.id)
            : [...d.selection, hit.id]
        return { sketchDraft: { ...d, selection, selectedConstraint: null, selectedPoint: null, error: null } }
      }
      // The Project tool's click is resolved against the part by the app,
      // which holds the bodies; it lands in projectInto.
      if (d.tool === 'project') return {}
      // A drawing tool: the click snaps to a nearby end (which the new piece
      // is then held to), a slice point, a piece or the grid.
      const snap = snapSketchPoint(d.sketch, spot, radius, snapCtx)
      const perpendicular = d.tool === 'line' && d.chain && d.pending.length === 1 && !snapCtx.off
        ? perpendicularChainPoint(d.sketch, d.chain, d.pending[0], snap, radius)
        : null
      const at: Vec2 = perpendicular ?? snap.point
      const pending = [...d.pending, at]
      const snaps = [...(d.snaps ?? []), snapHold(snap)]
      if (d.tool === 'spline') {
        // The points are collected until the hand ends the curve: a click
        // back on the first point closes it; one on the last point again —
        // the second click of a double click — ends it open, as Enter does.
        if (splineClosesAt(d.pending, spot, radius)) return { sketchDraft: splineDraft(d, true) }
        const last = d.pending.at(-1)
        if (last && len2(sub2(last, at)) <= radius / 3) return { sketchDraft: splineDraft(d, false) }
        return { sketchDraft: { ...d, pending, snaps, error: null } }
      }
      const modes = useRePrefs.getState().drawModes
      const need = drawClicks(d.tool, modes)
      if (pending.length < need) {
        if (d.tool === 'rectangle' && modes.rectangle === 'threePoint' && pending.length === 2 && len2(sub2(at, pending[0])) < 1e-6) {
          return { sketchDraft: { ...d, error: 'The first side is too short. Click farther from its start.' } }
        }
        return { sketchDraft: { ...d, pending, error: null, snaps, pendingOnReference: Boolean(d.pendingOnReference || snap.reference) } }
      }
      const before = cloneSketch(d.sketch)
      const sketch = d.sketch
      const [p, q, r] = pending
      // A second click where the first landed makes nothing and puts the
      // points down: it is how a chain of lines is ended on the sheet. In a
      // chain the first point is where the solver left the last line's end,
      // which a relation inferred while drawing may have moved off the spot
      // the hand clicked; a click back on that spot ends the chain too.
      const again = d.chain && d.chainClick && d.pending.length === 1 && len2(sub2(spot, d.chainClick)) <= radius / 3
      if (d.tool === 'rectangle' && len2(sub2(p, q)) < 1e-6) return { sketchDraft: { ...d, error: 'Click a different corner to size the rectangle.' } }
      if (d.tool === 'polygon' && len2(sub2(p, q)) < 1e-6) return { sketchDraft: { ...d, error: 'Click farther from the polygon centre.' } }
      if (len2(sub2(p, q)) < 1e-6 || again) return { sketchDraft: { ...d, ...toolIdle(), error: null } }
      /** The end the next line carries on from. */
      let carry: Anchor | null = null
      if (d.tool === 'line') {
        const id = addEntity(sketch, { kind: 'line', a: p, b: q })
        // A line that ends on another piece's end, or on the sheet's zero,
        // has arrived; one that ends on the open sheet is the start of the
        // next, as CAD chains them — Escape, or a click on the same spot,
        // ends the chain. On an axis or on a piece's body the chain runs
        // on: the end is held there, not arrived.
        if (!snaps[1] || 'datum' in snaps[1] || 'piece' in snaps[1]) carry = { entity: id, at: 'b' }
        if (snaps[0]) holdAt(sketch, { entity: id, at: 'a' }, snaps[0])
        if (snaps[1]) holdAt(sketch, { entity: id, at: 'b' }, snaps[1])
        // A line drawn nearly level or nearly upright was meant so: it gets
        // the relation, as a CAD sketcher infers it, shown as a chip that
        // can be taken off again.
        const axis = lineIntent(p, q, d.pendingOnReference || snap.reference)
        if (axis) addConstraint(sketch, { kind: axis, entity: id, inferred: true })
        else if (perpendicular && d.chain) addConstraint(sketch, { kind: 'perpendicular', a: d.chain.entity, b: id, inferred: true })
      } else if (d.tool === 'rectangle') {
        const mode = modes.rectangle
        const corners = rectangleCorners(mode, pending)
        if (!corners) return { sketchDraft: { ...d, error: 'That rectangle side is too short. Click farther from the first side or corner.' } }
        // The corners the clicks landed on are held where they snapped; the
        // two-corner and centre ways make their lines from the sorted
        // corners, so each click's corner is found again by where it lies.
        // A picked point sets the geometry. Rounding the first side to an
        // axis would pull the rectangle and its existing snap target apart.
        const inferNearAxis = !d.pendingOnReference && !snap.reference && !snaps.some(Boolean)
        const ids = mode === 'threePoint' ? addTurnedRectangle(sketch, corners, inferNearAxis) : addRectangle(sketch, corners[0], corners[2])
        const cornerOf = (pt: Vec2) =>
          ids.find((i) => {
            const e = entityOf(sketch, i)
            return e?.kind === 'line' && len2(sub2(e.a, pt)) < 1e-9
          })
        const held: [Vec2, SnapHold | null][] = mode === 'center' ? [[q, snaps[1]]] : [[p, snaps[0]], [q, snaps[1]]]
        for (const [pt, hold] of held) {
          const id = hold ? cornerOf(pt) : undefined
          if (hold && id !== undefined) holdAt(sketch, { entity: id, at: 'a' }, hold)
        }
        if (mode === 'center') {
          // The centre is a point of its own where the diagonals cross,
          // held where the first click snapped: the rectangle stays about
          // it as it is dimensioned.
          const centre = addRectangleCentre(sketch, ids)
          if (snaps[0]) holdAt(sketch, { entity: centre, at: 'center' }, snaps[0])
        }
        // The third click of the three-point way says where the far side
        // lies; on another piece's end, the far side runs through it.
        if (mode === 'threePoint' && snaps[2] && isAnchor(snaps[2])) addConstraint(sketch, { kind: 'pointOn', p: snaps[2], on: { line: ids[2] } })
      } else if (d.tool === 'polygon') {
        const shape = polygonPicks(p, q, modes.polygon)
        const made = addPolygon(sketch, shape.centre, shape.at, useRePrefs.getState().polygonSides, shape.fit)
        if (!made) return { sketchDraft: { ...d, error: 'The polygon edges are too short. Click farther from the centre or choose fewer sides.' } }
        // The centre is held where it snapped, as a circle's is; a corner
        // put on another piece's end goes through it.
        if (modes.polygon === 'diameter') {
          if (snaps[0]) holdAt(sketch, { entity: made.lines[0], at: 'a' }, snaps[0])
          if (snaps[1] && made.lines.length % 2 === 0) holdAt(sketch, { entity: made.lines[made.lines.length / 2], at: 'a' }, snaps[1])
          else if (snaps[1] && isAnchor(snaps[1])) addConstraint(sketch, { kind: 'pointOn', p: snaps[1], on: { curve: made.rim } })
        } else if (snaps[0]) holdAt(sketch, { entity: made.circle, at: 'center' }, snaps[0])
        if (snaps[1] && isAnchor(snaps[1]) && modes.polygon === 'inscribed') addConstraint(sketch, { kind: 'coincident', p: snaps[1], q: { entity: made.lines[0], at: 'a' } })
      } else if (d.tool === 'circle') {
        const mode = modes.circle
        const circle = circleFrom(mode, pending)
        if (!circle) return { sketchDraft: { ...d, ...toolIdle(), error: 'The three points lie on a line — no circle runs through them.' } }
        const id = addEntity(sketch, { kind: 'circle', ...circle })
        // A centre placed on an end, a centre, an axis or a piece is held
        // there, as a hole's centre is placed on the line it sits along; a
        // point of the rim placed on another piece's end runs through it.
        if (mode === 'center') {
          if (snaps[0]) holdAt(sketch, { entity: id, at: 'center' }, snaps[0])
        } else {
          for (const hold of snaps) if (hold && isAnchor(hold)) addConstraint(sketch, { kind: 'pointOn', p: hold, on: { curve: id } })
        }
      } else if (modes.arc === 'center') {
        // The centre, the start, and where it ends: the end click gives the
        // direction only, the start the radius.
        const arc = arcAbout(p, q, r)
        if (!arc) return { sketchDraft: { ...d, ...toolIdle(), error: 'The start lies on the centre — the arc has no radius.' } }
        const id = addEntity(sketch, { kind: 'arc', c: arc.c, r: arc.r, start: arc.start, sweep: arc.sweep })
        if (snaps[0]) holdAt(sketch, { entity: id, at: 'center' }, snaps[0])
        if (snaps[1]) holdAt(sketch, { entity: id, at: arc.startsAtP ? 'a' : 'b' }, snaps[1])
      } else {
        // Three points: start, end, and one the arc passes through.
        const arc = arcThrough(p, q, r)
        if (!arc) return { sketchDraft: { ...d, ...toolIdle(), error: 'The three points lie on a line — no arc runs through them.' } }
        const id = addEntity(sketch, { kind: 'arc', c: arc.c, r: arc.r, start: arc.start, sweep: arc.sweep, gripT: arcGripFraction(arc, r) })
        if (snaps[2]) holdAt(sketch, { entity: id, at: 'p0' }, snaps[2])
        if (snaps[0]) holdAt(sketch, { entity: id, at: arc.startsAtP ? 'a' : 'b' }, snaps[0])
        if (snaps[1]) holdAt(sketch, { entity: id, at: arc.startsAtP ? 'b' : 'a' }, snaps[1])
      }
      const next = settle({ ...d, sketch, ...toolIdle() }, before)
      // From where the solver left the end, not from where it was clicked:
      // a line made level has moved under the hand.
      const end = carry ? entityOf(next.sketch, carry.entity) : null
      return { sketchDraft: carry && end ? { ...next, pending: [anchorPoint(end, carry.at)], snaps: [carry], pendingOnReference: snap.reference, chain: carry, chainClick: spot } : next }
    })
  },

  sketchTangentArc: (spot, radius, snapCtx = {}) =>
    set((s) => {
      const d = s.sketchDraft
      if (!d || !d.chain) return {}
      const from = chainArcStart(d, d.pending[0], Infinity)
      if (!from) return {}
      const chain = d.chain
      const snap = snapSketchPoint(d.sketch, spot, radius, snapCtx)
      const arc = tangentArc(from.p, from.t, snap.point)
      if (!arc) return { sketchDraft: { ...d, error: 'Straight ahead no arc is tangent — drag to one side.' } }
      const before = cloneSketch(d.sketch)
      const { startsAtP, ...shape } = arc
      const id = addEntity(d.sketch, { kind: 'arc', ...shape })
      const near: AnchorAt = startsAtP ? 'a' : 'b'
      const far: AnchorAt = startsAtP ? 'b' : 'a'
      addConstraint(d.sketch, { kind: 'coincident', p: { entity: id, at: near }, q: chain })
      addConstraint(d.sketch, { kind: 'tangent', a: chain.entity, b: id })
      const hold = snapHold(snap)
      if (hold) holdAt(d.sketch, { entity: id, at: far }, hold)
      const next = settle({ ...d, ...toolIdle() }, before)
      // The chain runs on from the arc's far end, unless it landed on a
      // piece's end and has arrived.
      const end = snap.anchor ? null : entityOf(next.sketch, id)
      const carry: Anchor = { entity: id, at: far }
      return { sketchDraft: end ? { ...next, pending: [anchorPoint(end, far)], snaps: [carry], chain: carry, chainClick: spot } : next }
    }),

  finishSpline: (closed = false) => set((s) => (s.sketchDraft?.tool === 'spline' ? { sketchDraft: splineDraft(s.sketchDraft, closed) } : {})),

  moveSplinePoint: (index, p) =>
    set((s) => {
      const d = s.sketchDraft
      if (d?.tool !== 'spline' || !d.pending[index]) return {}
      // Moved by hand, it is held to nothing it snapped to when clicked.
      const snaps = (d.snaps ?? []).map((h, i) => (i === index ? null : h))
      return { sketchDraft: { ...d, pending: d.pending.map((q, i): Vec2 => (i === index ? [p[0], p[1]] : q)), snaps } }
    }),

  fitSplinesToSlice: (chains) =>
    set((s) => {
      const d = s.sketchDraft
      if (!d) return {}
      const splines = d.selection.map((id) => entityOf(d.sketch, id)).filter((e): e is SketchSpline => e?.kind === 'spline')
      if (splines.length === 0) return { sketchDraft: { ...d, error: 'Select a spline to fit to the slice.' } }
      const slice = chains.flat()
      if (slice.length === 0) return { sketchDraft: { ...d, error: 'There is no slice on this plane to fit to.' } }
      const before = cloneSketch(d.sketch)
      const missed: number[] = []
      for (const e of splines) {
        const made = fitSplineToPoints(e, slice)
        if (!made) missed.push(e.id)
        else d.sketch.entities = d.sketch.entities.map((x) => (x.id === e.id ? made : x))
      }
      if (missed.length === splines.length) return { sketchDraft: { ...d, sketch: before, error: 'No slice points lie along the spline — draw it over the slice, within a few millimetres of it.' } }
      const settled = settle({ ...d }, before)
      // How far the points still lie off the curve settled onto them is the
      // weight they carry: a clean cut holds the curve, a noisy one less.
      settled.sketch.entities = settled.sketch.entities.map((x) => (x.kind === 'spline' && splines.some((e) => e.id === x.id) && x.points ? { ...x, scatter: splineScatter(x) } : x))
      return { sketchDraft: { ...settle(settled), error: missed.length > 0 ? `No slice points lie along spline ${missed.join(', ')}.` : null } }
    }),

  sketchBoxSelect: (corners, crossing, additive) =>
    set((s) => {
      const d = s.sketchDraft
      if (!d || d.tool !== 'select') return {}
      const taken = piecesInBox(d.sketch, corners, crossing)
      const selection = additive ? [...d.selection, ...taken.filter((id) => !d.selection.includes(id))] : taken
      return { sketchDraft: { ...d, selection, selectedConstraint: null, error: null } }
    }),

  sketchDragStart: (spot, radius) => {
    const s = get()
    const d = s.sketchDraft
    if (!d || d.tool !== 'select' || d.pending.length > 0 || d.imagePick) return false
    let found = dragHandleAt(d.sketch, spot, radius, d.selection)
    if (!found) return false
    let e = entityOf(d.sketch, found.entity)
    if (!e || e.fixed || e.projected) return false
    // A round piece whose size a dimension drives does not move by its body
    // or its middle (QUICKSURFACE 8.0.128, observed 2026-12-01 on a 3 mm
    // fillet, an R 6.82 arc and a Ø 8.44 circle): the press only selects it.
    // Pressed near one of an arc's own ends, it takes that point instead: by
    // the end of a line joined there, if there is one, as QUICKSURFACE drags
    // the point the two share.
    if ((e.kind === 'arc' || e.kind === 'circle') && (found.at === 'body' || found.at === 'p0') && sizedRound(d.sketch, e.id)) {
      const arc = e
      if (arc.kind === 'circle') return false
      const ends = (['a', 'b'] as const).map((at) => ({ at, d: len2(sub2(anchorPoint(arc, at), spot)) })).filter((x) => x.d <= radius * SIZED_END_REACH)
      if (!ends.length) return false
      const end = ends.sort((x, y) => x.d - y.d)[0].at
      found = lineEndJoined(d.sketch, arc.id, end) ?? { entity: arc.id, at: end }
      e = entityOf(d.sketch, found.entity)
      if (!e || e.fixed || e.projected) return false
    }
    // An arc taken anywhere along it bends through the hand, its ends where
    // they are, as by its middle grip (SOLIDWORKS, observed 2026-12-01).
    const handle: { entity: number; at: AnchorAt | 'body' } = e.kind === 'arc' && found.at === 'body' ? { entity: e.id, at: 'p0' } : found
    const midpointBody = e.kind === 'line' && handle.at === 'center' && !d.selection.includes(e.id)
    // A circle taken by its rim — a quadrant grip or anywhere along it —
    // keeps its centre while the rim follows the hand. With its radius
    // driven, nothing gives: SOLIDWORKS leaves it where it is, no message.
    const rim = e.kind === 'circle' && (handle.at === 'body' || isQuadrant(handle.at))
    const grips = handle.at === 'body' || rim ? new Map<number, AnchorAt>() : joinedGrips(d.sketch, { entity: e.id, at: handle.at })
    const moving = new Set([e.id, ...grips.keys()])
    // A point held by fixed or projected geometry does not move, and nothing
    // is said (QUICKSURFACE 8.0.128, observed 2026-12-01: a Fixed corner
    // pressed and dragged stays, no message).
    if (d.sketch.entities.some(piece => moving.has(piece.id) && (piece.fixed || piece.projected))) return false
    // A line taken by its body whose own end is a Fixed point does not move
    // (QUICKSURFACE 8.0.128, observed 2026-12-01 on a lone line, an open V
    // and a triangle): the press only selects it. A line joined to that
    // point through another piece's end still turns about it.
    if (e.kind === 'line' && (handle.at === 'body' || midpointBody) && ownsFixedPoint(d.sketch, e.id)) return false
    // Nothing changes yet: a press let go where it landed is a click, and
    // the click is what selects — a selection made here would be the one
    // that click then takes off again.
    const rigid = rim ? null : rigidCluster(d.sketch, midpointBody ? { entity: e.id, at: 'body' } : handle)
    const start = new Map(d.sketch.entities.map((x) => [x.id, moving.has(x.id) ? detached(x) : x]))
    sketchDrag = { grips, moving, rim, midpointBody: midpointBody && grips.size === 1, start: spot, startPieces: start, entity: handle.entity, at: handle.at, origin: detached(e), last: spot, snapped: null, pull: [], begun: false, radius, guideSnap: null, handleSnap: null, raw: false, crossings: e.kind === 'line' ? lineDragCrossings(e, d.sketch) : [], rigid: rigid ? (JSON.parse(JSON.stringify(rigid.map((id) => entityOf(d.sketch, id)!))) as SketchEntity[]) : null }
    return true
  },

  sketchDrag: (spot, radius, snapCtx) =>
    set((s) => {
      const drag = sketchDrag
      if (!s.sketchDraft || !drag) return {}
      // The sketch as it stands goes into the history once, with the first
      // move: the drag is one edit however many moves it takes, and the
      // piece in the hand is the selection.
      if (!drag.begun) {
        drag.before = { ...s.sketchDraft, sketch: rememberFitted(cloneSketch(s.sketchDraft.sketch), s.sketchDraft.fitted) }
        if (drag.before.report?.ok) {
          // What holds a piece against the hand is what the user put on it:
          // a Fix, a dimension, a relation, a datum. The slice points a piece
          // was fitted to are not: they shape where it sits, but held as
          // definitions they made every extracted piece "fully constrained",
          // and a drag that settled any of them by a micron was refused.
          const base = drag.before.sketch
          const fitted = base.entities.some(x => 'points' in x && x.points?.length)
          const report = fitted
            ? inspectSketch({ ...base, entities: base.entities.map(detached) }, { datums: datumTraces(drag.before.frame) })
            : drag.before.report
          const loose = new Set(report.underConstrained)
          drag.held = new Set(drag.before.sketch.entities.filter(e => !loose.has(e.id)).map(e => e.id))
        }
      }
      const d: SketchDraft = drag.begun
        ? s.sketchDraft
        : { ...s.sketchDraft, future: [], history: [...s.sketchDraft.history.slice(-(MAX_HISTORY - 1)), drag.before!.sketch], selection: [drag.entity], selectedConstraint: null, error: null }
      drag.begun = true
      const e = entityOf(d.sketch, drag.entity)
      if (!e) return {}
      // The quick solve replaces entity arrays. Give it its own sketch
      // object so a rejected preview leaves the last good frame intact.
      const sketch = { ...d.sketch }
      const pull: Pull[] = []
      // The pieces in the hand as the hand puts them, made from the pieces as
      // the drag found them: where they wish to be this step. The solve starts
      // from the last step's pieces, which are near; it is drawn to these.
      const placed = new Map<number, SketchEntity>()
      const preview = (fitted: SketchDraft['fitted']) => {
        // Each piece stays where it stood when the drag began, the pieces in
        // the hand where the hand has put them.
        for (const x of sketch.entities) if (!placed.has(x.id) && (drag.moving.has(x.id) || drag.rigid?.some((r) => r.id === x.id))) placed.set(x.id, x)
        drag.rest = [...drag.startPieces.values()].map((x) => placed.get(x.id) ?? x)
        const trial = settle({ ...d, sketch, fitted }, undefined, pull, true, false, drag.rest)
        drag.refused = pieceDamage(drag.before!.sketch, trial.sketch, false, drag.held)
        return { sketchDraft: drag.refused ? d : trial }
      }
      drag.radius = radius
      drag.raw = Boolean(snapCtx.off)
      drag.guideSnap = null
      drag.align = null
      const excluded = drag.rigid ? new Set(drag.rigid.map(piece => piece.id)) : drag.moving
      const midpointSnap = drag.midpointBody ? snapSketchPoint(sketch, spot, radius, snapCtx, excluded) : null
      if (midpointSnap) drag.at = snapHold(midpointSnap) ? 'center' : 'body'
      if (drag.rigid) {
        // The whole shape goes with the hand, as it is: by the hand's move
        // for a piece carried, by where the end or centre snaps for a point
        // — other pieces, the slice, the axes and the zero, not the shape's
        // own, which moves with it.
        let delta: Vec2
        if (drag.at === 'body') {
          delta = sub2(spot, drag.start)
          if (drag.rigid.length === 1 && !snapCtx.off && len2(delta) <= radius) {
            delta = [0, 0]
            drag.guideSnap = 'original'
          }
          drag.snapped = null
          drag.last = [drag.start[0] + delta[0], drag.start[1] + delta[1]]
        } else {
          const snap = midpointSnap ?? snapSketchPoint(sketch, spot, radius, snapCtx, excluded)
          const original = drag.rigid.length === 1 && drag.origin.kind === 'line' && (drag.at === 'a' || drag.at === 'b') ? snapLineDrag(drag.origin, drag.at, spot, radius, snapCtx.off, drag.crossings) : null
          const useOriginal = original?.kind && (snap.kind === null || snap.kind === 'edge' || snap.kind === 'grid' || (original.kind === 'intersection' && snap.kind === 'entity'))
          const point = useOriginal ? original.point : snap.point
          delta = sub2(point, anchorPoint(drag.origin, drag.at))
          drag.snapped = useOriginal ? null : snapHold(snap)
          drag.last = point
          drag.guideSnap = useOriginal ? original.kind : null
          drag.handleSnap = handleSnapOf(useOriginal ? original.kind : null, useOriginal ? null : snap.kind)
        }
        const carried = new Map(drag.rigid.map((x) => [x.id, translateEntity(x, delta)]))
        sketch.entities = sketch.entities.map((x) => carried.get(x.id) ?? x)
        const held = carried.get(drag.entity)!
        for (const at of drag.at === 'body' ? anchorsOf(held) : [drag.at]) pull.push({ anchor: { entity: held.id, at }, to: anchorPoint(held, at) })
        drag.pull = pull
        return preview(d.fitted)
      }
      let moved: SketchEntity
      if (drag.at === 'body' && !drag.rim) {
        // The whole piece rides with the hand, raw: a body has no one point
        // to snap by. A line moves square to itself — along its own length
        // there is nothing to move it to, and a side of a profile is set
        // by how far in it stands — unless Ctrl asks for it free.
        // From where the drag began, not from the last step: a step's solve
        // may stop short, and a piece carried on from where it got to would
        // fall behind the hand a little more at every step.
        let delta = sub2(spot, drag.start)
        const dir = drag.origin.kind === 'line' && !snapCtx.off ? lineDir(drag.origin) : null
        if (dir) {
          const n = perp2(dir)
          const offset = dot2(delta, n)
          const original = Math.abs(offset) <= radius * 0.65
          delta = scale2(n, original ? 0 : offset)
          drag.guideSnap = original ? 'original' : null
        }
        moved = translateEntity(drag.origin, delta)
        drag.last = [drag.start[0] + delta[0], drag.start[1] + delta[1]]
        // A line by its body moves square to where the hand has taken it,
        // both ends pulled; an end held still makes it turn about that end.
        // A side with a fillet joined shares the move with the fillet: its
        // middle goes square to the hand, wherever along it the hand took it,
        // and its ends move as little as that allows (QUICKSURFACE 8.0.128,
        // observed 2026-12-01: a side tangent to a fillet on a level bottom,
        // taken by its middle and near the fillet, turned and slid the fillet
        // the same way both times). Any other piece is carried whole.
        if (moved.kind === 'line' && dir && filletJoined(s.sketchDraft.sketch, moved.id)) pull.push({ anchor: { entity: moved.id, at: 'center' }, to: anchorPoint(moved, 'center'), only: perp2(dir) })
        else if (moved.kind === 'line' && dir) for (const at of ['a', 'b'] as const) pull.push({ anchor: { entity: moved.id, at }, to: anchorPoint(moved, at), only: perp2(dir) })
        else if (moved.kind === 'line') pull.push({ anchor: { entity: moved.id, at: 'center' }, to: anchorPoint(moved, 'center') })
        // A fillet tangent at one of its ends rides with it, square to it, its
        // size kept; the line beyond the fillet slides to stay tangent
        // (QUICKSURFACE 8.0.128, observed 2026-12-01).
        if (moved.kind === 'line' && dir) {
          const n = perp2(dir), shift = dot2(sub2(anchorPoint(moved, 'center'), anchorPoint(drag.origin, 'center')), n)
          for (const id of tangentFillets(d.sketch, moved.id)) {
            const arc = drag.startPieces.get(id)
            if (arc && arc.kind === 'arc') pull.push({ anchor: { entity: id, at: 'center' }, to: [arc.c[0] + n[0] * shift, arc.c[1] + n[1] * shift] })
          }
        }
        else for (const at of anchorsOf(moved)) pull.push({ anchor: { entity: moved.id, at }, to: anchorPoint(moved, at) })
        drag.snapped = null
        drag.handleSnap = null
      } else {
        // An end or a centre lands on what is near — another end, a slice
        // point, the grid — and the hand's piece is left out of the search,
        // or it would snap to itself.
        const snap = midpointSnap ?? snapSketchPoint(sketch, spot, radius, snapCtx, excluded)
        const original = drag.origin.kind === 'line' && (drag.at === 'a' || drag.at === 'b')
          ? snapLineDrag(drag.origin, drag.at, spot, radius, snapCtx.off, drag.crossings)
          : null
        // Existing real endpoints/curves/datums win over a carrier aid.
        // The original endpoint itself has priority over slice/grid noise.
        const useOriginal = original?.kind && (snap.kind === null || snap.kind === 'edge' || snap.kind === 'grid' || (original.kind === 'intersection' && snap.kind === 'entity'))
        let point = useOriginal ? original.point : snap.point
        drag.guideSnap = useOriginal ? original.kind : null
        drag.handleSnap = handleSnapOf(useOriginal ? original.kind : null, useOriginal ? null : snap.kind)
        // Nothing else caught, a line's end lands on the run-on of a level or
        // plumb line, or brings its line level or plumb about the other end
        // (QUICKSURFACE 8.0.128, observed 2026-12-01; see snapDragAlign).
        drag.align = null
        if (!useOriginal && !snapCtx.off && drag.origin.kind === 'line' && (drag.at === 'a' || drag.at === 'b') && (snap.kind === null || snap.kind === 'edge' || snap.kind === 'grid')) {
          const other = drag.origin[drag.at === 'a' ? 'b' : 'a']
          const align = snapDragAlign(sketch, other, spot, radius, drag.moving, !directionSet(d.sketch).has(drag.origin.id))
          if (align) {
            point = align.point
            drag.align = { from: align.from, to: align.point }
            drag.handleSnap = 'point'
          }
        }
        // A rim taken anywhere has no grip of its own: the centre stands for it.
        const grip: AnchorAt = drag.at === 'body' ? 'center' : drag.at
        const arcEnd = drag.origin.kind === 'arc' && (grip === 'a' || grip === 'b')
        const arcGrip = drag.origin.kind === 'arc' && (arcEnd || grip === 'p0')
        // An arc whose radius a dimension drives cannot bend through the hand:
        // taken by its body it moves whole, its rim through the hand
        // (QUICKSURFACE 8.0.128, observed 2026-12-01 on a fillet).
        const sizedArc = drag.origin.kind === 'arc' && grip === 'p0' && d.sketch.constraints.some((c) => (c.kind === 'radius' || c.kind === 'diameter') && !c.driven && c.entity === drag.origin.id)
        if (sizedArc && drag.origin.kind === 'arc') {
          const o = drag.origin, away = sub2(point, o.c), far = len2(away)
          moved = far > 1e-9 ? translateEntity(o, scale2(away, (far - o.r) / far)) : o
          sketch.entities = sketch.entities.map((x) => (x.id === moved.id ? moved : x))
          placed.set(moved.id, moved)
          pull.push({ anchor: { entity: o.id, at: 'center' }, to: point, rim: o.r })
          drag.last = point
          drag.snapped = null
          drag.handleSnap = null
          drag.pull = pull
          return preview(d.fitted)
        }
        // An arc's end taken by hand: the other end and the point it was
        // drawn through stay, and the arc goes through the hand (QUICKSURFACE
        // 8.0.128, observed 2026-12-01, a three-point arc). One whose radius
        // a dimension drives keeps it instead, its centre giving.
        const keepsRadius = arcEnd && d.sketch.constraints.some((c) => (c.kind === 'radius' || c.kind === 'diameter') && !c.driven && c.entity === drag.origin.id)
        // Made from the piece as the drag found it, not as the last step
        // left it: the step's answer does not depend on the steps before.
        moved = drag.origin.kind === 'circle' && drag.rim
          ? circleThrough(drag.origin, point)
          : drag.origin.kind === 'arc' && arcEnd && keepsRadius
            ? arcEndKeepRadius(drag.origin, grip as 'a' | 'b', withinReach(drag.origin, grip as 'a' | 'b', point))
            : arcGrip && drag.origin.kind === 'arc'
              ? detached(reshapeArc(drag.origin, grip, point))
              : moveAnchor(drag.origin, grip, point)
        // Where the solve starts this piece: a line's end moved on from where
        // the last step left the line, its other end near its answer already.
        let warm: SketchEntity = drag.rim || arcGrip ? moved : moveAnchor(detached(e), grip, point)
        const target = arcGrip ? anchorPoint(moved, grip) : point
        drag.last = target
        drag.snapped = useOriginal || drag.align ? null : snapHold(snap)
        if (drag.rim || (arcGrip && len2(sub2(target, point)) > 1e-7)) {
          drag.snapped = null
          if (arcGrip) drag.handleSnap = null
        }
        if (drag.rim && moved.kind === 'circle') {
          // The centre held where it was; the rim, by the radius the hand
          // has given the piece, stays put unless a relation moves it.
          pull.push({ anchor: { entity: moved.id, at: 'center' }, to: moved.c })
          // And the rim pulled out to the hand, at the quadrant nearest it:
          // without it the radius rested on the stay-put alone, and a circle
          // made equal to another could not change size at all. Not when a
          // driving radius or diameter sets its size, on it or on a piece
          // made equal to it: then the rim pull could only drag the centre
          // (SOLIDWORKS leaves such a circle where it is).
          const sized = new Set([moved.id])
          for (let grew = true; grew;) {
            grew = false
            for (const c of d.sketch.constraints) {
              if (c.kind !== 'equal') continue
              for (const [p, q] of [[c.a, c.b], [c.b, c.a]]) if (sized.has(p) && !sized.has(q)) { sized.add(q); grew = true }
            }
          }
          const dimensioned = d.sketch.constraints.some((c) => (c.kind === 'radius' || c.kind === 'diameter') && !c.driven && sized.has(c.entity))
          if (!dimensioned) {
            const toward = Math.atan2(point[1] - moved.c[1], point[0] - moved.c[0])
            const quadrant = QUADRANTS[((Math.round(toward / (Math.PI / 2)) % 4) + 4) % 4]
            pull.push({ anchor: { entity: moved.id, at: quadrant }, to: anchorPoint(moved, quadrant) })
          }
        } else pull.push({ anchor: { entity: moved.id, at: grip }, to: target })
        if (arcGrip) for (const at of (keepsRadius ? ['a', 'b', 'center'] : ['a', 'b', 'p0']) as AnchorAt[]) {
          if (at !== grip) pull.push({ anchor: { entity: moved.id, at }, to: anchorPoint(moved, at) })
        }
        // A round piece the dragged point is held on keeps its centre and
        // gives by its radius (SOLIDWORKS: a line's end held on a free circle,
        // dragged off it, grows the circle about its centre).
        for (const c of d.sketch.constraints) {
          if (c.kind !== 'pointOn' || !('curve' in c.on) || c.p.entity !== moved.id || c.p.at !== grip) continue
          const round = drag.startPieces.get(c.on.curve)
          if (round && (round.kind === 'circle' || round.kind === 'arc') && !drag.moving.has(round.id)) pull.push({ anchor: { entity: round.id, at: 'center' }, to: round.c })
        }
        // Extending the original carrier leaves the opposite endpoint at
        // its original position. This is a temporary pull, never a Fix.
        if (useOriginal && drag.origin.kind === 'line' && (grip === 'a' || grip === 'b')) {
          const other = grip === 'a' ? 'b' : 'a'
          moved = moveAnchor(moved, other, drag.origin[other])
          warm = moveAnchor(warm, other, drag.origin[other])
          pull.push({ anchor: { entity: moved.id, at: other }, to: drag.origin[other] })
        }
        placed.set(moved.id, moved)
        moved = warm
      }
      // A line by its body rests where it began: its ends move as little as
      // passing through the hand lets them, measured from there.
      if (drag.at === 'body' && !drag.rim) placed.set(moved.id, moved.kind === 'line' ? drag.origin : moved)
      drag.pull = pull
      // A grip joined to the one in the hand goes with it: from where the
      // drag found it for where it wishes to be, from where the last step
      // left it for where the solve starts.
      const follow = (x: SketchEntity, at: AnchorAt) => x.kind === 'arc' && (at === 'a' || at === 'b') ? arcEndKeepRadius(x, at, drag.last) : x.kind === 'arc' && at !== 'center' ? reshapeArc(x, at, drag.last) : moveAnchor(x, at, drag.last)
      sketch.entities = sketch.entities.map(x => {
        if (x.id === moved.id) return moved
        const at = drag.grips.get(x.id)
        if (!at) return x
        placed.set(x.id, follow(drag.startPieces.get(x.id) ?? detached(x), at))
        // Its end is the point in the hand, so the piece is in the hand: an
        // arc filleting the dragged corner gives by its radius as the hand
        // asks, not as a piece the drag only carries along. The coincidence
        // already puts this end where the hand's point is.
        pull.push({ anchor: { entity: x.id, at }, to: drag.last })
        return follow(detached(x), at)
      })
      // The piece dragged out of its slice points is free now; the fitted
      // chain it belonged to is left as it is.
      const fitted = { ...d.fitted }
      for (const [k, f] of Object.entries(fitted)) {
        const keeps = (p: { id: number }) => !drag.moving.has(p.id)
        fitted[Number(k)] = {
          ...f, order: f.order.filter(keeps),
          ...(f.runs ? { runs: f.runs.map(run => run.filter(keeps)).filter(run => run.length) } : {}),
          ...(f.bridges ? { bridges: f.bridges.filter(id => !drag.moving.has(id)) } : {}),
        }
      }
      return preview(fitted)
    }),

  sketchDragEnd: () =>
    set((s) => {
      const d = s.sketchDraft
      const drag = sketchDrag
      sketchDrag = null
      if (!d || !drag || !drag.begun) return {}
      if (drag.refused && drag.before) {
        return { sketchDraft: { ...restoreSettled(drag.before), error: `The drag was refused because ${drag.refused} Nothing was changed.` } }
      }
      // Everything in the hand is fully defined: nothing moved, and the
      // user is told why rather than left to wonder.
      if (drag.before && drag.held && [...drag.moving].every((id) => drag.held!.has(id))) {
        const e = entityOf(drag.before.sketch, drag.entity)
        return { sketchDraft: { ...restoreSettled(drag.before), error: `The ${e ? `${e.kind} ${e.id}` : 'piece'} is fully defined, so it cannot be dragged. Change or remove a dimension or relation on it to move it.` } }
      }
      // Dropped on another piece's end, its body, an axis or the zero:
      // held there, as a drawn end is — unless it is held so already. Only
      // where the point got to: a target its relations keep it from (a
      // length held, an end anchored) is not joined, the target not dragged
      // over to it.
      const reached = (() => {
        if (drag.at === 'body' || !drag.snapped) return false
        const e = entityOf(d.sketch, drag.entity)
        return Boolean(e && len2(sub2(anchorPoint(e, drag.at), drag.last)) <= drag.radius / 2)
      })()
      let snapped: SketchDraft | null = null
      if (reached && drag.at !== 'body' && drag.snapped) {
        const trial = cloneSketch(d.sketch)
        const hold = drag.snapped
        holdAt(trial, { entity: drag.entity, at: drag.at }, hold)
        if (trial.constraints.length > d.sketch.constraints.length) {
          const target = 'piece' in hold ? hold.piece : 'entity' in hold ? hold.entity : undefined
          const result = settle({ ...d, sketch: trial }, undefined, drag.pull, false, false, drag.rest, target)
          if (result.report?.ok && !result.error) {
            // Test independence at the same geometry, with the target free
            // again. A relation already implied by a chain adds no freedom restriction.
            const previous = inspectSketch({ ...trial, constraints: d.sketch.constraints }, { datums: datumTraces(d.frame) })
            if (result.report.equations - result.report.redundant > previous.equations - previous.redundant) snapped = result
          }
        }
      }
      // Settled once more in full, the hand still on the piece where it let
      // go: the drag's steps were solved briefly, and this is what puts the
      // piece exactly where the hand left it, the constraints holding.
      const next = snapped ?? settle({ ...d }, undefined, drag.pull, false, false, drag.rest)
      const before = drag.before
      // A released drag is atomic. Do not leave a formerly satisfied
      // sketch torn apart when the hand's requested move cannot settle.
      if (before) {
        const damage = editDamage(before.sketch, next.sketch, false, drag.held)
        const lostConstraints = !next.report?.ok && inspectSketch(before.sketch, { datums: datumTraces(before.frame) }).ok
        if (damage || lostConstraints || next.error) {
          const reason = damage ? `The drag was refused because ${damage}` : 'The drag could not keep the existing constraints.'
          return { sketchDraft: { ...restoreSettled(before), error: `${reason} Nothing was changed.` } }
        }
      }
      return { sketchDraft: next }
    }),

  flipSketchOrientation: () =>
    set((s) => {
      const d = s.sketchDraft
      if (!d) return {}
      // Normal and U both reversed: V = N × U is unchanged, so the frame stays
      // right-handed and the sketch is seen from the other side.
      const frame: SectionFrame = { ...d.frame, normal: scale(d.frame.normal, -1), basisU: scale(d.frame.basisU, -1) }
      return { sketchDraft: settle({ ...d, frame }) }
    }),

  alignToSelected: () =>
    set((s) => {
      const d = s.sketchDraft
      if (!d) return {}
      const picked = d.selection.map((id) => entityOf(d.sketch, id)).filter((e): e is SketchEntity => Boolean(e))
      const line = picked.length === 1 && picked[0].kind === 'line' ? picked[0] : null
      if (!line) return { sketchDraft: { ...d, error: 'Select one line to lay the sheet along.' } }
      const dir = normalize([line.b[0] - line.a[0], line.b[1] - line.a[1], 0])
      if (!dir) return { sketchDraft: { ...d, error: 'The line has no length.' } }
      // The sheet turns by the line's angle, the drawing turns back by the
      // same, and every point stays where it is on the part.
      const theta = Math.atan2(dir[1], dir[0])
      const before = cloneSketch(d.sketch)
      rotateSketch(d.sketch, -theta)
      const basisU = addScaled(scale(d.frame.basisU, Math.cos(theta)), d.frame.basisV, Math.sin(theta))
      const basisV = cross(d.frame.normal, basisU)
      const frame: SectionFrame = { ...d.frame, basisU, basisV }
      return { sketchDraft: settle({ ...d, frame, ...toolIdle() }, before) }
    }),

  autoFit: (chains, which, options = DEFAULT_FIT_OPTIONS, share) =>
    set((s) => {
      const d = s.sketchDraft
      if (!d) return {}
      const before = rememberFitted(cloneSketch(d.sketch), d.fitted)
      const sketch = d.sketch
      const fitted = { ...d.fitted }
      const targets = which === 'all' ? chains.map((_, i) => i) : [which]
      // The pieces the chains land on: those the sketch held before this
      // fit, not each other's.
      const pieces = share !== undefined && share > 0 ? sharePieces(sketch) : []
      const report: ShareReport | undefined = pieces.length > 0 ? { chains: {}, shared: [], junctions: [], corners: 0 } : undefined
      let error: string | null = null
      let completed = 0
      let skipped = 0
      for (const i of targets) {
        if (!chains[i] || fitted[i]) continue
        const reason = report ? fitChainShared(sketch, fitted, i, chains[i], d.tolerance, options, pieces, share!, report) : fitChain(sketch, fitted, i, chains[i], d.tolerance, options)
        if (reason) {
          skipped++
          error ??= reason
        } else completed++
      }
      if (completed && skipped) error = `Fitted ${completed} of ${completed + skipped} chains. ${error}`
      const { shareReport: _last, ...rest } = d
      void _last
      let next = settle({ ...rest, sketch, fitted, selection: [], ...(report ? { shareReport: report } : {}) }, before)
      // A landing the sketch does not solve with is let go, and the sketch
      // solved again without it. Solved twice to tell: a solve that met
      // everything by running an arc's end round past its other end (its
      // sweep the rest of the turn) is met no more from where it left it.
      if (report && report.junctions.length > 0)
        letGo(next.sketch, report.junctions, () => {
          next = settle(next)
          return next.report && !next.report.ok ? new Map(next.report.unmet.map((u) => [u.id, u.residual])) : null
        })
      return { sketchDraft: { ...next, error: next.error ?? error } }
    }),

  refitChains: (chains, options = DEFAULT_FIT_OPTIONS) =>
    set((s) => {
      const d = s.sketchDraft
      if (!d || Object.keys(d.fitted).length === 0) return {}
      const before = rememberFitted(cloneSketch(d.sketch), d.fitted)
      const sketch = d.sketch
      const fitted = { ...d.fitted }
      let error: string | null = null
      for (const key of Object.keys(d.fitted)) {
        const i = Number(key)
        if (!chains[i]) continue
        const was = fitted[i]
        removeEntities(sketch, [...was.order.map((p) => p.id), ...(was.runs ?? []).flat().map((p) => p.id), ...(was.bridges ?? [])])
        delete fitted[i]
        // A chain fitted onto the pieces there lands on them again.
        const pieces = was.share !== undefined ? sharePieces(sketch) : []
        error = (pieces.length > 0 ? fitChainShared(sketch, fitted, i, chains[i], d.tolerance, options, pieces, was.share!, { chains: {}, shared: [], junctions: [], corners: 0 }) : fitChain(sketch, fitted, i, chains[i], d.tolerance, options)) ?? error
      }
      return { sketchDraft: { ...settle({ ...d, sketch, fitted, selection: [], selectedConstraint: null, pending: [] }, before), error } }
    }),

  inferAllCorners: () =>
    set((s) => {
      const d = s.sketchDraft
      if (!d) return {}
      const before = cloneSketch(d.sketch)
      let joined = 0
      let open = 0
      for (const f of Object.values(d.fitted)) {
        const order = f.order.filter((p) => entityOf(d.sketch, p.id))
        const report = inferCorners(d.sketch, order, f.closed, CORNER_GAP_MM)
        joined += report.joined
        open += report.open
      }
      const next = settle({ ...d }, before)
      // Nothing joined with nothing open is a fit that joined its corners
      // itself: there is nothing to say.
      return { sketchDraft: { ...next, error: joined === 0 && open > 0 ? `No two ends lie within ${fmtLen(CORNER_GAP_MM, usePrefs.getState().units, 0)} of each other — use Close for wider gaps.` : null } }
    }),

  closeAll: () =>
    set((s) => {
      const d = s.sketchDraft
      if (!d) return {}
      const before = cloneSketch(d.sketch)
      let closed = 0
      const fitted = { ...d.fitted }
      for (const [key, f] of Object.entries(d.fitted)) {
        const order = f.order.filter((p) => entityOf(d.sketch, p.id))
        const had = new Set(d.sketch.entities.map((e) => e.id))
        closed += closeChain(d.sketch, order, CORNER_GAP_MM)
        // The bridges drawn belong to this chain's fit, and go with it on a refit.
        const bridges = d.sketch.entities.filter((e) => !had.has(e.id)).map((e) => e.id)
        if (bridges.length > 0) fitted[Number(key)] = { ...f, bridges: [...(f.bridges ?? []), ...bridges] }
      }
      const next = settle({ ...d, fitted }, before)
      return { sketchDraft: { ...next, error: closed === 0 ? 'Nothing left to close.' : null } }
    }),

  joinSelected: () =>
    set((s0) => guardEdit(s0, (s) => {
      const d = s.sketchDraft
      if (!d) return {}
      const pair = autoJoinPair(d.sketch, d.selection)
      if (!pair) {
        const pairs = autoJoinLinePairs(d.sketch, d.selection)
        if (!pairs.length) return { sketchDraft: { ...d, error: d.selection.length < 2 ? 'Select the two pieces whose ends are to meet.' : 'The selected pieces have no pair of ends to join.' } }
        const before = cloneSketch(d.sketch)
        for (const [p,q] of pairs) joinEnds(d.sketch, p, q, Infinity, true)
        return { sketchDraft: settle({ ...d }, before, undefined, false, true) }
      }
      const [a, b] = pair
      const ends = nearestEnds(a, b)
      if (!ends) return { sketchDraft: { ...d, error: 'A circle has no end to join.' } }
      // A repeated command is a no-op: do not add a redundant equation,
      // rerun a fitted solve, or consume another undo entry.
      if (alreadyJoined(d.sketch, ends[0], ends[1])) return { sketchDraft: { ...d, error: 'These ends are already joined.' } }
      // Ends that already meet through a fillet or a chamfer between them
      // are not pulled together across it: the solver did so by shrinking
      // the fillet to nothing and turning both lines.
      const pa = anchorPoint(a, ends[0].at), pb = anchorPoint(b, ends[1].at)
      const near = (e: SketchEntity, p: Vec2) => endsOf(e).some((at) => { const x = anchorPoint(e, at); return Math.hypot(x[0] - p[0], x[1] - p[1]) < 1e-6 })
      const bridge = d.sketch.entities.find((e) => e.id !== a.id && e.id !== b.id && endsOf(e).length === 2 && near(e, pa) && near(e, pb))
      if (bridge) return { sketchDraft: { ...d, error: `These ends already meet through ${bridge.kind} ${bridge.id}. Select it and use Make sharp to join the lines directly.` } }
      const before = cloneSketch(d.sketch)
      joinEnds(d.sketch, ends[0], ends[1], Infinity)
      return { sketchDraft: settle({ ...d }, before, undefined, false, true) }
    }, 'Auto Join')),

  addRelation: (kind) =>
    set((s0) => guardEdit(s0, (s) => {
      const d = s.sketchDraft
      if (!d) return {}
      const picked = d.selection.map((id) => entityOf(d.sketch, id)).filter((e): e is SketchEntity => Boolean(e))
      const before = cloneSketch(d.sketch)
      // Binary relations on a group use its first piece as the reference.
      // Validate every pair before changing any geometry or history; a
      // mixed or stale selection must never apply to just its valid subset.
      if (picked.length > 2 && (kind === 'parallel' || kind === 'perpendicular' || kind === 'equal' || kind === 'concentric')) {
        const pairs = picked.slice(1).map((e) => [picked[0], e])
        if (picked.length !== d.selection.length || pairs.some((pair) => !relationTakes(kind, pair))) {
          return { sketchDraft: { ...d, error: `${kind[0].toUpperCase()}${kind.slice(1)} does not apply to every selected piece.` } }
        }
        const sketch = cloneSketch(d.sketch)
        const fresh = pairs.filter(([a,b]) => !hasPickedRelation(d.sketch, { kind, a: a.id, b: b.id }))
        if (!fresh.length) return { sketchDraft: { ...d, error: 'The selected geometry already has this relation.' } }
        for (const [a, b] of fresh) addConstraint(sketch, { kind, a: a.id, b: b.id })
        const pull = placeLines(sketch, kind, [picked[0].id, ...fresh.map(([,b]) => b.id)], before)
        return { sketchDraft: settle({ ...d, sketch }, before, pull) }
      }
      if (picked.length !== d.selection.length) return { sketchDraft: { ...d, error: 'The selection contains a piece that is no longer in this sketch.' } }
      if (kind === 'collinear') {
        if (picked.some(e => e.kind !== 'line')) return { sketchDraft: { ...d, error: 'Collinear takes lines only.' } }
        if (picked.length < 2) return { sketchDraft: { ...d, ...toolIdle(), tool: 'relation', armedRelation: 'collinear', selection: picked.map(e => e.id), selectedConstraint: null, error: null } }
        const sketch = cloneSketch(d.sketch)
        let id = 0
        for (const e of picked.slice(1)) {
          const relation = { kind: 'collinear' as const, line: e.id, on: { line: picked[0].id } }
          if (hasPickedRelation(sketch, relation)) continue
          const first = picked[0]
          const freePair = picked.length === 2 && first.kind === 'line' && e.kind === 'line' &&
            !first.fixed && !e.fixed && !first.points?.length && !e.points?.length &&
            !before.constraints.some(c => !c.driven && constraintEntities(c).some(id => id === first.id || id === e.id))
          const placed = freePair ? placeFreeCollinear(first, e) : undefined
          if (placed) {
            const [a, b] = placed
            sketch.entities = sketch.entities.map(line => line.id === a.id ? a : line.id === b.id ? b : line)
          } else layAlong(sketch, e.id, first.id)
          id = addConstraint(sketch, relation)
        }
        if (!id) return { sketchDraft: { ...d, error: 'These lines are already collinear.' } }
        return { sketchDraft: { ...settle({ ...d, sketch }, before), selectedConstraint: id } }
      }
      if (kind === 'coincident') {
        // On two selected pieces: two lines lie along each other; a
        // circle meets by its centre; anything else meets at its nearest
        // ends. With fewer, the key takes the relation in hand to click
        // its two picks on the sheet.
        if (picked.length !== 2) return { sketchDraft: { ...d, ...toolIdle(), tool: 'relation', armedRelation: 'coincident', selection: [], selectedConstraint: null, error: null } }
        // Two round pieces, a circle among them (a circle has no ends to
        // meet): their centres meet — what Concentric does, the first
        // selected staying where it is.
        const centres = picked.some((e) => e.kind === 'circle') ? centresCoincident(d.sketch, picked[0].id, picked[1].id) : null
        if (centres && centres.kind === 'coincident') {
          if (sharesCentre(d.sketch, picked[0].id, picked[1].id)) return { sketchDraft: { ...d, error: 'These pieces already share a centre — nothing added.' } }
          const id = addConstraint(d.sketch, centres)
          const next = settleHeld({ ...d }, before, centres.p, [id])
          return { sketchDraft: refuseUnmet(d, next, before, [id], [picked[0].id, picked[1].id], 'Coincident') ?? { ...next, selectedConstraint: id } }
        }
        if (picked[0].kind === 'line' && picked[1].kind === 'line') {
          const relation = { kind: 'collinear' as const, line: picked[0].id, on: { line: picked[1].id } }
          if (hasPickedRelation(d.sketch, relation)) return { sketchDraft: { ...d, error: 'These lines are already collinear.' } }
          layAlong(d.sketch, picked[0].id, picked[1].id)
          const id = addConstraint(d.sketch, relation)
          return { sketchDraft: { ...settle({ ...d }, before), selectedConstraint: id } }
        }
        const ends = nearestEnds(picked[0], picked[1])
        if (!ends) {
          const circle = picked.find((e) => e.kind === 'circle')
          const other = picked.find((e) => e !== circle)
          if (!circle || !other) return { sketchDraft: { ...d, error: 'Two circles are held by Concentric, not Coincident.' } }
          const made = coincidentFor(d.sketch, { kind: 'point', anchor: { entity: circle.id, at: 'center' } }, { kind: 'piece', id: other.id })
          if (typeof made === 'string') return { sketchDraft: { ...d, error: made } }
          if (hasPickedRelation(d.sketch, made)) return { sketchDraft: { ...d, error: 'The selected geometry already has this relation.' } }
          const id = addConstraint(d.sketch, made)
          return { sketchDraft: { ...settle({ ...d }, before), selectedConstraint: id } }
        }
        joinEnds(d.sketch, ends[0], ends[1], Infinity)
        return { sketchDraft: settle({ ...d }, before) }
      }
      if (kind === 'symmetric') {
        // Two pieces and the line they mirror about, in the order picked.
        // With the two selected the key takes the relation in hand and the
        // next click is the mirror line.
        if (picked.length === 2) return { sketchDraft: { ...d, ...toolIdle(), tool: 'relation', armedRelation: 'symmetric', selectedConstraint: null, error: null } }
        if (picked.length !== 3) return { sketchDraft: { ...d, error: 'Symmetric takes the two pieces that mirror each other, then the line they mirror about.' } }
        return { sketchDraft: holdSymmetric(d, picked[0], picked[1], picked[2]) }
      }
      if (!relationTakes(kind, picked)) {
        return { sketchDraft: { ...d, error: `${kind[0].toUpperCase()}${kind.slice(1)} does not apply to what is selected.` } }
      }
      if (kind === 'tangent') {
        // A spline is held tangent where one of its ends meets the other.
        const spline = picked.find((e) => e.kind === 'spline')
        const other = picked.find((e) => e !== spline)
        if (spline && other && !splineJoint(d.sketch, spline.id, other.id)) return { sketchDraft: { ...d, error: 'Join an end of the spline to the other piece first — a spline is held tangent where it ends.' } }
      }
      // A relation already held is not added twice, and a line held level
      // is not also made upright: the solver met that by shrinking it.
      if (kind === 'horizontal' || kind === 'vertical') {
        const other = kind === 'horizontal' ? 'vertical' : 'horizontal'
        const heldAs = (e: SketchEntity): string | undefined => d.sketch.constraints.find((c) => (c.kind === kind || c.kind === other) && 'entity' in c && c.entity === e.id)?.kind
        const crossed = picked.find((e) => heldAs(e) === other)
        if (crossed) return { sketchDraft: { ...d, error: `Line ${crossed.id} is held ${other}. Remove ${titled(other)} first to make it ${kind}.` } }
        const fresh = picked.filter((e) => heldAs(e) !== kind)
        if (!fresh.length) return { sketchDraft: { ...d, error: picked.length === 1 ? `Line ${picked[0].id} is already ${kind}.` : `The selected lines are already ${kind}.` } }
        picked.splice(0, picked.length, ...fresh)
      } else if (kind === 'concentric' && picked.length === 2 && sharesCentre(d.sketch, picked[0].id, picked[1].id)) {
        return { sketchDraft: { ...d, error: 'These pieces already share a centre — nothing added.' } }
      } else if (picked.length === 2 && d.sketch.constraints.some((c) => c.kind === kind && 'a' in c && 'b' in c && ((c.a === picked[0].id && c.b === picked[1].id) || (c.a === picked[1].id && c.b === picked[0].id)))) {
        return { sketchDraft: { ...d, error: `These pieces are already ${kind === 'equal' ? 'equal' : kind}.` } }
      }
      const had = new Set(d.sketch.constraints.map((c) => c.id))
      switch (kind) {
        case 'horizontal':
        case 'vertical':
          // QUICKSURFACE keeps the second end and brings the first onto its
          // height (placeLines), even when that leaves it much shorter, as native
          // does. Where it would leave next to nothing (under 5 %) — a
          // steep line made level, a level one upright — the first end swings
          // round the second instead, keeping the length: brought straight
          // across, the solver met the relation by shrinking the line to a
          // point.
          for (const e of picked) {
            if (e.kind === 'line' && !e.fixed) {
              const len = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1])
              const along = kind === 'horizontal' ? e.b[0] - e.a[0] : e.b[1] - e.a[1]
              if (len > 1e-9 && Math.abs(along) < 0.05 * len) {
                const u: Vec2 = kind === 'horizontal' ? [along < 0 ? -1 : 1, 0] : [0, along < 0 ? -1 : 1]
                d.sketch.entities = d.sketch.entities.map((x) => (x.id === e.id && x.kind === 'line' ? { ...x, a: [x.b[0] - u[0] * len, x.b[1] - u[1] * len] } : x))
              }
            }
            addConstraint(d.sketch, { kind, entity: e.id })
          }
          break
        case 'parallel':
        case 'perpendicular':
        case 'tangent':
        case 'concentric':
        case 'equal':
          addConstraint(d.sketch, { kind, a: picked[0].id, b: picked[1].id })
          break
        default:
          return {}
      }
      // Concentric: the first selected keeps its centre and the second
      // comes to it (SolidWorks' rule), unless the second is held.
      const ids = d.sketch.constraints.filter((c) => !had.has(c.id)).map((c) => c.id)
      const next = kind === 'concentric' ? settleHeld({ ...d }, before, { entity: picked[0].id, at: 'center' }, ids) : settle({ ...d }, before, placeLines(d.sketch, kind, picked.map((e) => e.id), before))
      return { sketchDraft: refuseUnmet(d, next, before, ids, picked.map((e) => e.id), titled(kind)) ?? next }
    }, titled(kind))),

  addDimension: (kind, value) =>
    set((s0) => guardEdit(s0, (s) => {
      const d = s.sketchDraft
      if (!d) return {}
      const picked = d.selection.map((id) => entityOf(d.sketch, id)).filter((e): e is SketchEntity => Boolean(e))
      const before = cloneSketch(d.sketch)
      let measured: number | null = null
      let constraint: ConstraintInput | null = null
      if (kind === 'length' && picked.length === 1 && picked[0].kind === 'line') {
        measured = measureDimension(d.sketch, 'length', picked[0])
        constraint = { kind: 'length', entity: picked[0].id, value: value ?? measured ?? 0 }
      } else if ((kind === 'radius' || kind === 'diameter') && picked.length === 1 && (picked[0].kind === 'arc' || picked[0].kind === 'circle')) {
        measured = measureDimension(d.sketch, kind, picked[0])
        constraint = { kind, entity: picked[0].id, value: value ?? measured ?? 0 }
      } else if (kind === 'angle' && picked.length === 2 && picked.every((e) => e.kind === 'line')) {
        measured = measureDimension(d.sketch, 'angle', picked[0], picked[1])
        constraint = { kind: 'angle', a: picked[0].id, b: picked[1].id, value: value ?? measured ?? 0 }
      } else if (kind === 'distance' && picked.length === 2) {
        const [a, b] = picked
        const pointOf = (e: SketchEntity): Anchor | null =>
          e.kind === 'point' || e.kind === 'circle' || e.kind === 'arc' ? { entity: e.id, at: 'center' } : null
        if (a.kind === 'line' && b.kind === 'line') {
          // Between two lines: from the first line's start to the second.
          measured = measureDimension(d.sketch, 'distance', { entity: a.id, at: 'a' }, { line: b.id })
          constraint = { kind: 'distance', p: { entity: a.id, at: 'a' }, q: { line: b.id }, value: value ?? measured ?? 0 }
        } else if (a.kind === 'line' || b.kind === 'line') {
          const line = a.kind === 'line' ? a : b
          const other = pointOf(a.kind === 'line' ? b : a)
          if (other) {
            measured = measureDimension(d.sketch, 'distance', other, { line: line.id })
            constraint = { kind: 'distance', p: other, q: { line: line.id }, value: value ?? measured ?? 0 }
          }
        } else {
          const pa = pointOf(a)
          const pb = pointOf(b)
          if (pa && pb) {
            measured = measureDimension(d.sketch, 'distance', pa, pb)
            constraint = { kind: 'distance', p: pa, q: pb, value: value ?? measured ?? 0 }
          }
        }
      }
      if (!constraint) return { sketchDraft: { ...d, error: 'That dimension does not apply to what is selected.' } }
      // A value given with the dimension is checked as one typed into it.
      const bad = value === undefined ? null : badDimensionValue(constraint.kind, value)
      if (bad) return { sketchDraft: { ...d, error: bad } }
      const id = addConstraint(d.sketch, constraint)
      return { sketchDraft: { ...settle({ ...d }, before), selectedConstraint: id } }
    }, 'The dimension')),

  dimensionSelection: () =>
    set((s) => {
      const d = s.sketchDraft
      if (!d) return {}
      const [a, b] = d.selection
      const constraint =
        a === undefined || d.selection.length > 2
          ? null
          : dimensionFor(d.sketch, { kind: 'piece', id: a }, b === undefined ? null : { kind: 'piece', id: b }, datumTraces(d.frame))
      if (!constraint) return { sketchDraft: { ...d, error: 'No dimension applies to what is selected — one piece, or two.' } }
      // In hand, as one made by the Dimension tool's clicks: one piece is
      // still a pick to pair with.
      const held = holdDimension({ ...dropDimension(d), ...toolIdle(), tool: 'dimension', armedRelation: null }, constraint, b === undefined ? { kind: 'piece', id: a } : null)
      return { sketchDraft: held }
    }),

  setDimensionValue: (id, value, expr = null) =>
    set((s0) => guardEdit(s0, (s) => {
      const d = s.sketchDraft
      if (!d) return {}
      // A field left as it was — the blur of one that was only looked at —
      // changes nothing and is no step to undo.
      const held = d.sketch.constraints.find((c) => c.id === id)
      if (!held || !('value' in held)) return {}
      // A driven dimension reads the pieces; it is set by making it driving.
      if (held.driven) return { sketchDraft: { ...d, error: 'A driven dimension only reads the sketch. Make it driving to set it.' } }
      const bad = badDimensionValue(held.kind, value, held.kind === 'angle' && !!held.sector)
      if (bad) return { sketchDraft: { ...d, error: bad } }
      if (Math.abs(held.value - value) < 1e-12 && (held.expr ?? null) === expr) return {}
      const before = cloneSketch(d.sketch)
      d.sketch.constraints = d.sketch.constraints.map((c) => {
        if (c.id !== id || !('value' in c)) return c
        const { expr: _expr, ...rest } = c
        void _expr
        return expr ? { ...rest, value, expr } : { ...rest, value }
      })
      const resized = held.kind === 'angle' ? resizeFreeAngle(d.sketch, held, value) : (held.kind === 'length' || held.kind === 'distance') ? resizeAxisLine(d.sketch, held, value) : (held.kind === 'radius' || held.kind === 'diameter') &&
        resizeTangentFillet(d.sketch, held.entity, held.kind === 'radius' ? value : value / 2)
      return { sketchDraft: settle({ ...d, ...dimensionDone(d, id) }, before, undefined, false, resized) }
    }, 'The dimension')),

  setDimensionForm: (id, form, typed, typedExpr = null) =>
    set((s0) => guardEdit(s0, (s) => {
      const d = s.sketchDraft
      if (!d) return {}
      const held = d.sketch.constraints.find((c) => c.id === id)
      if (held && typed !== undefined && held.driven) return { sketchDraft: { ...d, error: 'A driven dimension only reads the sketch. Make it driving to set it.' } }
      if (held?.kind === 'distance' && (form === 'aligned' || form === 'x' || form === 'y')) {
        // How a distance between two points is taken: straight, or along the
        // sheet's horizontal or vertical. The pieces stay where they are; the
        // number becomes what they measure that way.
        if (!('entity' in held.q) || held.edge) return { sketchDraft: { ...d, error: 'Only a distance between two points is taken horizontally or vertically.' } }
        const axis = form === 'aligned' ? undefined : form
        if (held.axis === axis) return {}
        const before = cloneSketch(d.sketch)
        const value = typed ?? measureDimension(d.sketch, 'distance', held.p, held.q, datumTraces(d.frame), undefined, axis)
        if (value === null) return {}
        const bad = badDimensionValue('distance', value)
        if (bad) return { sketchDraft: { ...d, error: bad } }
        d.sketch.constraints = d.sketch.constraints.map((c) => {
          if (c !== held) return c
          const { expr: _expr, axis: _axis, ...rest } = held
          void _expr
          void _axis
          return { ...rest, value, ...(axis ? { axis } : {}), ...(typed !== undefined && typedExpr ? { expr: typedExpr } : {}) }
        })
        return { sketchDraft: settle({ ...d, ...(typed === undefined ? {} : dimensionDone(d, id)) }, before) }
      }
      if (held?.kind === 'distance') {
        // Where a round end is taken: its centre, or its rim nearest or
        // farthest from the other end. The pieces stay where they are; the
        // number becomes what they measure that way.
        if (form !== 'centre' && form !== 'near' && form !== 'far') return {}
        const edge = form === 'centre' ? undefined : form
        if ((held.edge ?? 'centre') === form) return {}
        const round = (a: Anchor) => rimRadius(entityOf(d.sketch, a.entity), a.at, 'near') > 0
        if (!round(held.p) && !('entity' in held.q && round(held.q))) return { sketchDraft: { ...d, error: 'Only a distance to an arc or a circle is taken from its centre or its rim.' } }
        const before = cloneSketch(d.sketch)
        const value = typed ?? measureDimension(d.sketch, 'distance', held.p, held.q, datumTraces(d.frame), edge)
        if (value === null) return {}
        if (!(value > 1e-6)) return { sketchDraft: { ...d, error: 'The edges touch or overlap there, so there is no gap to give. Use Centre or Farthest.' } }
        const bad = badDimensionValue('distance', value)
        if (bad) return { sketchDraft: { ...d, error: bad } }
        d.sketch.constraints = d.sketch.constraints.map((c) => {
          if (c !== held) return c
          const { expr: _expr, edge: _edge, ...rest } = held
          void _expr
          void _edge
          return { ...rest, value, ...(edge ? { edge } : {}), ...(typed !== undefined && typedExpr ? { expr: typedExpr } : {}) }
        })
        return { sketchDraft: settle({ ...d, ...(typed === undefined ? {} : dimensionDone(d, id)) }, before) }
      }
      if (form !== 'radius' && form !== 'diameter' && form !== 'arcLength') return {}
      if (!held || (held.kind !== 'radius' && held.kind !== 'diameter' && held.kind !== 'arcLength') || held.kind === form) return {}
      // An arc may be given by its length round the rim as well: the pieces
      // stay where they are and the number becomes what they measure.
      const piece = entityOf(d.sketch, held.entity)
      if (form === 'arcLength' && piece?.kind !== 'arc') return { sketchDraft: { ...d, error: 'Only an arc is given by its length.' } }
      const swap = held.kind !== 'arcLength' && form !== 'arcLength'
      const before = cloneSketch(d.sketch)
      const kept = held.expr && swap ? (form === 'diameter' ? `2 * (${held.expr})` : `(${held.expr}) / 2`) : null
      const measured = piece ? measureDimension(d.sketch, form, piece) : null
      const value = typed ?? (swap ? (form === 'diameter' ? 2 * held.value : held.value / 2) : measured)
      if (value === null) return {}
      const bad = badDimensionValue(form, value)
      if (bad) return { sketchDraft: { ...d, error: bad } }
      const expr = typed === undefined ? kept : typedExpr
      d.sketch.constraints = d.sketch.constraints.map((c) => {
        if (c !== held) return c
        const { expr: _expr, ...rest } = held
        void _expr
        return { ...rest, kind: form, value, ...(expr ? { expr } : {}) }
      })
      return { sketchDraft: settle({ ...d, ...(typed === undefined ? {} : dimensionDone(d, id)) }, before) }
    }, 'The dimension')),

  setDimensionDriven: (id, driven) =>
    set((s0) => guardEdit(s0, (s) => {
      const d = s.sketchDraft
      if (!d) return {}
      const held = d.sketch.constraints.find((c) => c.id === id)
      if (!held || !isDimension(held) || (held.driven === true) === driven) return {}
      // Either way the pieces stay where they are: the number is what they
      // read now. A driven dimension holds no expression — it is read, not
      // worked out — so one it had is let go.
      const before = cloneSketch(d.sketch)
      const value = readDimension(d.sketch, held, datumTraces(d.frame)) ?? held.value
      d.sketch.constraints = d.sketch.constraints.map((c) => {
        if (c !== held) return c
        const { expr: _expr, driven: _driven, ...rest } = held
        void _expr
        void _driven
        return driven ? { ...rest, value, driven: true } : { ...rest, value }
      })
      return { sketchDraft: settle({ ...d, ...dimensionDone(d, id), selectedConstraint: id }, before) }
    }, 'The dimension')),

  finishDimension: (id) =>
    set((s) => {
      const d = s.sketchDraft
      const done = d ? dimensionDone(d, id) : {}
      return d && 'dimPick' in done ? { sketchDraft: { ...d, ...done } } : {}
    }),

  removeSelectedConstraint: () =>
    set((s) => {
      const d = s.sketchDraft
      if (!d || d.selectedConstraint === null) return {}
      // The dimension in hand goes as Escape takes it back: never made.
      if (d.selectedConstraint === d.dimMade) return { sketchDraft: dropDimension(d) }
      const before = cloneSketch(d.sketch)
      // A Fix is taken off its piece: the piece is free to move again.
      const fixed = fixedEntityOf(d.selectedConstraint)
      if (fixed !== null) {
        // A point that only marked where pieces meet goes with its Fix.
        if (entityOf(d.sketch, fixed)?.kind === 'point' && onlyJoins(d.sketch, fixed)) removeEntities(d.sketch, [fixed])
        else d.sketch.entities = d.sketch.entities.map((e) => (e.id === fixed ? { ...e, fixed: false } : e))
        return { sketchDraft: settle({ ...d, selectedConstraint: null }, before) }
      }
      removeConstraint(d.sketch, d.selectedConstraint)
      return { sketchDraft: settle({ ...d, ...dimensionDone(d, d.selectedConstraint), selectedConstraint: null }, before) }
    }),

  overdefining: () => {
    const d = get().sketchDraft
    return d && d.report && !d.report.ok ? overdefiningConstraints(d.sketch, { datums: datumTraces(d.frame) }) : []
  },

  removeConstraints: (ids) =>
    set((s) => {
      const d = s.sketchDraft
      const mine = d ? ids.filter((id) => d.sketch.constraints.some((c) => c.id === id)) : []
      if (!d || mine.length === 0) return {}
      const before = cloneSketch(d.sketch)
      for (const id of mine) removeConstraint(d.sketch, id)
      const held = d.dimMade != null && mine.includes(d.dimMade)
      return { sketchDraft: settle({ ...d, ...(held ? { dimPick: null, dimMade: null, dimFrom: null } : {}), selectedConstraint: null }, before) }
    }),

  selectConstraint: (id) =>
    set((s) => (s.sketchDraft ? { sketchDraft: { ...s.sketchDraft, selectedConstraint: id } } : {})),

  deleteSelected: () =>
    set((s) => {
      const d = s.sketchDraft
      if (!d || d.selection.length === 0) return {}
      const before = cloneSketch(d.sketch)
      removeEntities(d.sketch, d.selection)
      return { sketchDraft: settle({ ...d, selection: [] }, before) }
    }),

  sharpenSelected: () =>
    set((s0) => guardEdit(s0, (s) => {
      const d = s.sketchDraft
      if (!d) return {}
      const arcs = d.selection.filter((id) => ['arc', 'line'].includes(entityOf(d.sketch, id)?.kind ?? ''))
      if (arcs.length === 0) return { sketchDraft: { ...d, error: 'Select the fillet arc or the chamfer line to make sharp.' } }
      const before = cloneSketch(d.sketch)
      let done = 0
      for (const id of arcs) if (sharpenCorner(d.sketch, id)) done++
      if (done === 0) return { sketchDraft: { ...d, error: 'The piece is not a fillet or a chamfer between two lines.' } }
      return { sketchDraft: settle({ ...d, selection: [] }, before) }
    }, 'Make sharp', true)),

  filletSelected: () =>
    set((s0) => guardEdit(s0, (s) => {
      const d = s.sketchDraft
      if (!d) return {}
      if (d.selection.length !== 2) return { sketchDraft: { ...d, error: 'Select the two lines of the corner to round.' } }
      return { sketchDraft: filletDraft(d, d.selection[0], d.selection[1]) }
    }, 'The fillet', true)),

  chamferSelected: () =>
    set((s0) => guardEdit(s0, (s) => {
      const d = s.sketchDraft
      if (!d) return {}
      if (d.selection.length !== 2) return { sketchDraft: { ...d, error: 'Select the two lines of the corner to chamfer.' } }
      return { sketchDraft: chamferDraft(d, d.selection[0], d.selection[1]) }
    }, 'The chamfer', true)),

  moveDimension: (id, p, begin) =>
    set((s) => {
      const d = s.sketchDraft
      const held = d?.sketch.constraints.find((c) => c.id === id)
      if (!d || !held || !isDimension(held)) return {}
      const place = dimPlaceAt(held, d.sketch, p, datumTraces(d.frame))
      if (!place) return {}
      // Where a number is written changes nothing the solver reads.
      const history = begin ? [...d.history.slice(-(MAX_HISTORY - 1)), cloneSketch(d.sketch)] : d.history
      d.sketch.constraints = d.sketch.constraints.map((c) => (c.id === id ? { ...c, place } : c))
      return { sketchDraft: { ...d, history, ...(begin ? { future: [] } : {}) } }
    }),

  toggleFixedSelected: () =>
    set((s) => {
      const d = s.sketchDraft
      if (!d) return {}
      if (!d.selection.length) return { sketchDraft: { ...d, error: 'Select a sketch piece to fix or release.' } }
      const before = cloneSketch(d.sketch)
      // A projected piece stays where the part put it.
      const mine = d.selection.filter((id) => !entityOf(d.sketch, id)?.projected)
      if (!mine.length) return { sketchDraft: { ...d, error: 'Projected geometry is held by its source.' } }
      const allFixed = mine.every((id) => entityOf(d.sketch, id)?.fixed)
      d.sketch.entities = d.sketch.entities.map((e) => (mine.includes(e.id) ? { ...e, fixed: !allFixed } : e))
      return { sketchDraft: settle({ ...d }, before) }
    }),

  toggleFixedPoint: () =>
    set((s) => {
      const d = s.sketchDraft
      const p = pointInHand(d)
      if (!d || !p) return {}
      const owner = entityOf(d.sketch, p.entity)
      if (!owner || owner.projected) return { sketchDraft: { ...d, error: 'Projected geometry is held by its source.' } }
      const before = cloneSketch(d.sketch)
      // QUICKSURFACE fixes the end point itself. Quick Scan stands a Fixed
      // point on it, held coincident: the line it is joined straight to
      // owns it (see ownsFixedPoint). Released, a point that only marked
      // the end goes; one with relations of its own stays, free.
      const held = pointPieceAt(d.sketch, p)
      if (!held) {
        const id = addEntity(d.sketch, { kind: 'point', p: anchorPoint(owner, p.at), fixed: true })
        addConstraint(d.sketch, { kind: 'coincident', p: { entity: id, at: 'center' }, q: { entity: p.entity, at: p.at } })
      } else if (held.fixed && onlyJoins(d.sketch, held.id)) removeEntities(d.sketch, [held.id])
      else d.sketch.entities = d.sketch.entities.map((e) => (e.id === held.id ? { ...e, fixed: !held.fixed } : e))
      return { sketchDraft: settle({ ...d }, before) }
    }),

  tangentAtPoint: () => {
    const d = get().sketchDraft
    const p = pointInHand(d)
    if (!d || !p) return
    const pair = piecesAtPoint(d.sketch, p)
    if (pair.length !== 2) return
    set({ sketchDraft: { ...d, selection: pair.map((e) => e.id), selectedConstraint: null, selectedPoint: null } })
    get().addRelation('tangent')
  },

  toggleConstructionSelected: () =>
    set((s) => {
      const d = s.sketchDraft
      if (!d || d.selection.length === 0) return {}
      const before = cloneSketch(d.sketch)
      const all = d.selection.every((id) => entityOf(d.sketch, id)?.construction)
      d.sketch.entities = d.sketch.entities.map((e) => (d.selection.includes(e.id) ? { ...e, construction: !all } : e))
      return { sketchDraft: settle({ ...d }, before) }
    }),

  clearSelection: () =>
    set((s) => (s.sketchDraft ? { sketchDraft: { ...dropDimension(s.sketchDraft), ...toolIdle(), selection: [], selectedConstraint: null, selectedPoint: null, pattern: null, imagePick: null } } : {})),

  openSketchPattern: () =>
    set((s) => {
      const d = s.sketchDraft
      if (!d) return {}
      if (d.selection.length === 0) return { sketchDraft: { ...d, error: 'Select the pieces to repeat first.' } }
      const b = sketchBounds({ entities: d.sketch.entities.filter((e) => d.selection.includes(e.id)) })
      const width = b ? b.max[0] - b.min[0] : 0
      // Clear of the pieces by half their width, on a round number.
      const step = width > 1e-6 ? nominalOf(width * 1.5, 'length') ?? width * 1.5 : 10
      return { sketchDraft: { ...d, ...toolIdle(), tool: 'select', error: null, pattern: { kind: 'rectangular', step: [step, 0], count: 3 } } }
    }),
  setSketchPattern: (pattern) => set((s) => (s.sketchDraft ? { sketchDraft: { ...s.sketchDraft, pattern, error: null } } : {})),
  applySketchPattern: () =>
    set((s) => {
      const d = s.sketchDraft
      if (!d?.pattern) return {}
      if (d.selection.length === 0) return { sketchDraft: { ...d, error: 'Select the pieces to repeat.' } }
      const before = cloneSketch(d.sketch)
      const copies = patternPieces(d.sketch, d.selection, d.pattern)
      if (copies.length === 0) return { sketchDraft: { ...d, pattern: null, error: 'The pattern makes no copies — give it a count of two or more.' } }
      return { sketchDraft: { ...settle({ ...d, pattern: null }, before), selection: copies.flat() } }
    }),
  cancelSketchPattern: () => set((s) => (s.sketchDraft ? { sketchDraft: { ...s.sketchDraft, pattern: null } } : {})),

  putDownDimension: () =>
    set((s) => (s.sketchDraft?.dimMade != null ? { sketchDraft: putDownDimension(s.sketchDraft, null) } : {})),

  undoSketch: () =>
    set((s) => {
      const d = s.sketchDraft
      if (!d || d.history.length === 0) return {}
      const history = d.history.slice(0, -1)
      const sketch = d.history[d.history.length - 1]
      const current = cloneSketch(d.sketch)
      fittedBefore.set(current, d.fitted)
      selectionAt.set(current, d.selection)
      const future = [...(d.future ?? []), current]
      // A fit or a refit remembered which chains its "before" had fitted;
      // anything else keeps the chains whose pieces are all still there.
      let fitted: SketchDraft['fitted'] = {}
      const remembered = fittedBefore.get(sketch)
      if (remembered) fitted = remembered
      else {
        for (const [k, f] of Object.entries(d.fitted)) {
          if (f.order.every((p) => sketch.entities.some((e) => e.id === p.id))) fitted[Number(k)] = f
        }
      }
      return { sketchDraft: restoreSettled({ ...d, ...toolIdle(), sketch, history, future, fitted, selection: selectionFor(sketch), selectedConstraint: null }) }
    }),

  redoSketch: () => set((s) => {
    const d = s.sketchDraft
    const sketch = d?.future?.at(-1)
    if (!d || !sketch) return {}
    const current = cloneSketch(d.sketch)
    fittedBefore.set(current, d.fitted)
    return { sketchDraft: restoreSettled({ ...d, ...toolIdle(), sketch,
      history: [...d.history.slice(-(MAX_HISTORY - 1)), current], future: d.future!.slice(0, -1),
      fitted: fittedBefore.get(sketch) ?? {}, selection: selectionFor(sketch), selectedConstraint: null }) }
  }),

  solveNow: () => set((s) => (s.sketchDraft ? { sketchDraft: settle({ ...s.sketchDraft }) } : {})),

  commitSketch: () => {
    const s = get()
    const c = sketchCommitOf(s)
    if (!c) return null
    if (c.kind === 'empty') {
      set({ sketchDraft: null, ...(s.sketchDraft!.featureId !== undefined ? { buildVersion: s.buildVersion + 1 } : {}) })
      return null
    }
    // Opened and closed with nothing done: the list the part is built from
    // is the one it was built from before the sketch was opened, which the
    // worker still holds and hands back without a rebuild. Nor is nothing
    // an undo step.
    if (c.kind === 'unchanged') {
      set({ sketchDraft: null, buildVersion: s.buildVersion + 1 })
      return c.id
    }
    set({ ...remember(s), ...c.doc, sketchDraft: null, buildVersion: s.buildVersion + 1 })
    return c.id
  },
  finishAndExtrude: () => {
    const id = get().commitSketch()
    if (id !== null) get().startExtrude(id, everyRegion(get().features.find((f): f is SketchFeature => f.kind === 'sketch' && f.id === id)?.sketch))
  },
  finishAndRevolve: () => {
    const id = get().commitSketch()
    if (id !== null) get().startRevolve(id, everyRegion(get().features.find((f): f is SketchFeature => f.kind === 'sketch' && f.id === id)?.sketch))
  },
})
