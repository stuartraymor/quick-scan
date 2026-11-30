// SPDX-License-Identifier: AGPL-3.0-only
// The sketch editor's actions: a sketch started on a plane or edited,
// drawn into, dimensioned, constrained, fitted to the scan's slice, undone
// and redone within itself, and finished — or finished straight into an
// extrude or a revolve.

import { snapFlags } from '../../../src/state/snapFilterStore'
import { overdefiningConstraints } from '../core/overdefined'
import type { StoreApi } from 'zustand'
import type { Vec2 } from '../../../src/core/flat/types'
import { dot2, len2, perp2, scale2, sub2 } from '../../../src/core/flat/vec2'
import { frameKey, type SectionFrame } from '../../../src/core/section/frame'
import { addScaled, cross, normalize, scale } from '../../../src/core/vec'
import { fmtLen } from '../../../src/core/units'
import { usePrefs } from '../../../src/state/prefsStore'
import { useStore } from '../../../src/state/store'
import { piecesInBox } from '../core/boxSelect'
import { letGo, type ShareReport, sharePieces } from '../core/shareFit'
import { alreadyJoined, autoJoinPair, autoJoinLinePairs, closeChain, CORNER_GAP_MM, inferCorners, joinEnds, sharpenCorner } from '../core/corners'
import { datumTraces, traceNear } from '../core/datums'
import { dimPlaceAt } from '../core/dimLayout'
import { arcGripFraction, detached, joinedGrips, moveAnchor, reshapeArc, rigidCluster, rotateSketch, translateEntity } from '../core/drag'
import { arcAbout, circleFrom, coincidentFor, dimensionFor, dimensionIsImmediate, dimPickAt, drawClicks, originHold, rectangleCorners, relPickAt, tangentArc, type DimPick } from '../core/draw'
import { centresCoincident, referencePull, roundByCentre, sharesCentre, whyUnmet } from '../core/centreRelations'
import { planeTakesOffset, type SketchFeature, withPlaneOffset } from '../core/features'
import { cornerLinesAt, resizeTangentFillet } from '../core/filletCorner'
import { DEFAULT_FIT_OPTIONS } from '../core/fitOptions'
import { nominalOf } from '../core/nominal'
import { replaceSketch } from '../core/parameters'
import { resolvePlaneFrame } from '../core/resolve'
import { shadowPieceCount, shadowSketch } from '../core/shadowPieces'
import { constraintEntities, addConstraint, addEntity, addPolygon, addRectangle, addRectangleCentre, addTurnedRectangle, type Anchor, type AnchorAt, anchorPoint, anchorsOf, endsOf, arcThrough, cloneSketch, type ConstraintInput, entityOf, fixedEntityOf, isDimension, isQuadrant, lineDir, patternPieces, relationTakes, removeConstraint, rimRadius, removeEntities, type Sketch, sketchBounds, type SketchEntity, type SketchLine, splineJoint, type SketchSpline } from '../core/sketch'
import { placeForRelation, resizeFreeAngle, resizeAxisLine } from '../core/relationPlacement'
import { fitSplineToPoints, splineScatter } from '../core/sketchSpline'
import { levelImage, moveImage, scaleImage } from '../core/sketchImage'
import { lineDragCrossings, lineIntent, snapHold, type SnapHold, type SnapKind, snapLineDrag, snapSketchPoint } from '../core/snap'
import { inspectSketch, measureDimension, readDimension, type Pull } from '../core/solver'
import { everyRegion, nameFor, remember } from './reFeatureHelpers'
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
  snapped: SnapHold | null; pull: Pull[]; begun: boolean; rigid: SketchEntity[] | null; radius: number
  guideSnap: 'original' | 'carrier' | 'intersection' | null; handleSnap: 'point' | 'curve' | null
  grips: Map<number, AnchorAt>; moving: Set<number>; raw: boolean; crossings: Vec2[]; before?: SketchDraft; held?: Set<number>; refused?: string | null
} | null = null

/** Transient geometry only: the scene reads the same original carrier and
 *  acquired position used by the real drag. Never persisted into a project. */
export function sketchDragGuide(): { a: Vec2; b: Vec2; at: Vec2; radius: number; snapped: 'original' | 'carrier' | 'intersection' | null; crossings: Vec2[] } | null {
  const drag = sketchDrag
  if (!drag?.begun || drag.raw || drag.origin.kind !== 'line' || (drag.rigid && drag.rigid.length > 1)) return null
  return { a: drag.origin.a, b: drag.origin.b, at: drag.last, radius: drag.radius, snapped: drag.guideSnap, crossings: drag.crossings }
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

export const sketchSlice = (set: StoreSet, get: StoreGet): Pick<ReState, 'startSketchOn' | 'startSketch' | 'editSketch' | 'projectInto' | 'setSketch' | 'discardSketch' | 'setSketchTool' | 'armRelation' | 'setSketchName' | 'setSketchImage' | 'startImagePick' | 'scaleSketchImage' | 'setSketchOffset' | 'flipSketchOrientation' | 'setSketchLevel' | 'setSketchAngle' | 'setSketchTolerance' | 'sketchClick' | 'sketchTangentArc' | 'finishSpline' | 'moveSplinePoint' | 'fitSplinesToSlice' | 'sketchBoxSelect' | 'sketchDragStart' | 'sketchDrag' | 'sketchDragEnd' | 'alignToSelected' | 'autoFit' | 'refitChains' | 'inferAllCorners' | 'closeAll' | 'joinSelected' | 'addRelation' | 'addDimension' | 'dimensionSelection' | 'setDimensionValue' | 'setDimensionForm' | 'setDimensionDriven' | 'finishDimension' | 'removeSelectedConstraint' | 'overdefining' | 'removeConstraints' | 'selectConstraint' | 'deleteSelected' | 'sharpenSelected' | 'filletSelected' | 'chamferSelected' | 'moveDimension' | 'toggleFixedSelected' | 'toggleConstructionSelected' | 'clearSelection' | 'openSketchPattern' | 'setSketchPattern' | 'applySketchPattern' | 'cancelSketchPattern' | 'putDownDimension' | 'undoSketch' | 'redoSketch' | 'solveNow' | 'commitSketch' | 'finishAndExtrude' | 'finishAndRevolve'> => ({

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

  setSketch: (sketch, pull, preserveSatisfied = false) =>
    set((s) => {
      const d = s.sketchDraft
      if (!d) return {}
      const idle = { ...dropDimension(d), ...toolIdle() }
      const before = cloneSketch(idle.sketch)
      return { sketchDraft: settle({ ...idle, sketch: cloneSketch(sketch), selection: [], selectedConstraint: null }, before, pull, false, preserveSatisfied) }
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
        const grip = dragHandleAt(d.sketch, spot, radius, d.selection)
        const hit = preferredPiece(d.sketch, snapCtx.prefer) ?? (grip && entityOf(d.sketch, grip.entity))
        if (!hit) return additive ? {} : { sketchDraft: { ...d, selection: [], selectedConstraint: null, error: null } }
        // As QUICKSURFACE (read live, 2026-11-10): a plain click takes that
        // piece alone, a click with Ctrl adds it or takes it back out, and a
        // click on nothing without Ctrl lets the selection go.
        const selection = !additive
          ? [hit.id]
          : d.selection.includes(hit.id)
            ? d.selection.filter((id) => id !== hit.id)
            : [...d.selection, hit.id]
        return { sketchDraft: { ...d, selection, selectedConstraint: null, error: null } }
      }
      // The Project tool's click is resolved against the part by the app,
      // which holds the bodies; it lands in projectInto.
      if (d.tool === 'project') return {}
      // A drawing tool: the click snaps to a nearby end (which the new piece
      // is then held to), a slice point, a piece or the grid.
      const snap = snapSketchPoint(d.sketch, spot, radius, snapCtx)
      const at: Vec2 = snap.point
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
        const made = addPolygon(sketch, p, q, useRePrefs.getState().polygonSides, modes.polygon)
        if (!made) return { sketchDraft: { ...d, error: 'The polygon edges are too short. Click farther from the centre or choose fewer sides.' } }
        // The centre is held where it snapped, as a circle's is; a corner
        // put on another piece's end goes through it.
        if (snaps[0]) holdAt(sketch, { entity: made.circle, at: 'center' }, snaps[0])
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
    const handle = dragHandleAt(d.sketch, spot, radius, d.selection)
    if (!handle) return false
    const e = entityOf(d.sketch, handle.entity)
    if (!e || e.fixed || e.projected) return false
    const grips = handle.at === 'body' ? new Map<number, AnchorAt>() : joinedGrips(d.sketch, { entity: e.id, at: handle.at })
    const moving = new Set([e.id, ...grips.keys()])
    if (d.sketch.entities.some(piece => moving.has(piece.id) && (piece.fixed || piece.projected))) {
      set({ sketchDraft: { ...d, error: 'This point is held by fixed or projected geometry.' } })
      return false
    }
    // Nothing changes yet: a press let go where it landed is a click, and
    // the click is what selects — a selection made here would be the one
    // that click then takes off again.
    const resize = e.kind === 'circle' && isQuadrant(handle.at)
    if (resize && d.sketch.constraints.some(c => (c.kind === 'radius' || c.kind === 'diameter') && !c.driven && c.entity === e.id)) {
      set({ sketchDraft: { ...d, error: 'Edit the driving radius or diameter dimension to resize this circle.' } })
      return false
    }
    const rigid = resize ? null : rigidCluster(d.sketch, handle)
    sketchDrag = { grips, moving, entity: handle.entity, at: handle.at, start: spot, origin: detached(e), last: spot, snapped: null, pull: [], begun: false, radius, guideSnap: null, handleSnap: null, raw: false, crossings: e.kind === 'line' ? lineDragCrossings(e, d.sketch) : [], rigid: rigid ? (JSON.parse(JSON.stringify(rigid.map((id) => entityOf(d.sketch, id)!))) as SketchEntity[]) : null }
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
          // Re-evaluate freedom with just the samples explicitly released by
          // this gesture removed. Dimensions, Fix and other fits still count.
          const base = drag.before.sketch
          const releasing = base.entities.some(x => drag.moving.has(x.id) && 'points' in x && x.points?.length)
          const report = releasing
            ? inspectSketch({ ...base, entities: base.entities.map(x => drag.moving.has(x.id) ? detached(x) : x) }, { datums: datumTraces(drag.before.frame) })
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
      const preview = (fitted: SketchDraft['fitted']) => {
        const trial = settle({ ...d, sketch, fitted }, undefined, pull, true)
        drag.refused = pieceDamage(drag.before!.sketch, trial.sketch, false, drag.held)
        return { sketchDraft: drag.refused ? d : trial }
      }
      drag.radius = radius
      drag.raw = Boolean(snapCtx.off)
      drag.guideSnap = null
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
          const snap = snapSketchPoint(sketch, spot, radius, snapCtx, new Set(drag.rigid.map((x) => x.id)))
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
      if (drag.at === 'body') {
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
        for (const at of anchorsOf(moved)) pull.push({ anchor: { entity: moved.id, at }, to: anchorPoint(moved, at) })
        drag.snapped = null
        drag.handleSnap = null
      } else {
        // An end or a centre lands on what is near — another end, a slice
        // point, the grid — and the hand's piece is left out of the search,
        // or it would snap to itself.
        const snap = snapSketchPoint(sketch, spot, radius, snapCtx, drag.moving)
        const original = drag.origin.kind === 'line' && (drag.at === 'a' || drag.at === 'b')
          ? snapLineDrag(drag.origin, drag.at, spot, radius, snapCtx.off, drag.crossings)
          : null
        // Existing real endpoints/curves/datums win over a carrier aid.
        // The original endpoint itself has priority over slice/grid noise.
        const useOriginal = original?.kind && (snap.kind === null || snap.kind === 'edge' || snap.kind === 'grid' || (original.kind === 'intersection' && snap.kind === 'entity'))
        const point = useOriginal ? original.point : snap.point
        drag.guideSnap = useOriginal ? original.kind : null
        drag.handleSnap = handleSnapOf(useOriginal ? original.kind : null, useOriginal ? null : snap.kind)
        const arcGrip = drag.origin.kind === 'arc' && (drag.at === 'a' || drag.at === 'b' || drag.at === 'p0')
        moved = arcGrip && drag.origin.kind === 'arc'
          ? detached(reshapeArc(drag.origin, drag.at, point))
          : moveAnchor(detached(e), drag.at, point)
        const radialGrip = drag.origin.kind === 'circle' && isQuadrant(drag.at)
        const target = arcGrip || radialGrip ? anchorPoint(moved, drag.at) : point
        if (radialGrip && drag.origin.kind === 'circle') pull.push({ anchor: { entity: moved.id, at: 'center' }, to: drag.origin.c })
        drag.last = target
        drag.snapped = useOriginal ? null : snapHold(snap)
        if ((arcGrip || radialGrip) && len2(sub2(target, point)) > 1e-7) {
          drag.snapped = null
          drag.handleSnap = null
        }
        pull.push({ anchor: { entity: moved.id, at: drag.at }, to: target })
        if (arcGrip) for (const at of ['a','b','p0'] as const) {
          if (at !== drag.at) pull.push({anchor:{entity:moved.id,at},to:anchorPoint(moved,at)})
        }
        // Extending the original carrier leaves the opposite endpoint at
        // its original position. This is a temporary pull, never a Fix.
        if (useOriginal && drag.origin.kind === 'line' && (drag.at === 'a' || drag.at === 'b')) {
          const other = drag.at === 'a' ? 'b' : 'a'
          moved = moveAnchor(moved, other, drag.origin[other])
          pull.push({ anchor: { entity: moved.id, at: other }, to: drag.origin[other] })
        }
      }
      drag.pull = pull
      sketch.entities = sketch.entities.map(x => {
        if (x.id === moved.id) return moved
        const at = drag.grips.get(x.id)
        if (!at) return x
        const free = detached(x)
        return free.kind === 'arc' && at !== 'center' ? reshapeArc(free, at, drag.last) : moveAnchor(free, at, drag.last)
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
      // Dropped on another piece's end, its body, an axis or the zero:
      // held there, as a drawn end is — unless it is held so already.
      if (drag.at !== 'body' && drag.snapped) holdAt(d.sketch, { entity: drag.entity, at: drag.at }, drag.snapped)
      // Settled once more in full, the hand still on the piece where it let
      // go: the drag's steps were solved briefly, and this is what puts the
      // piece exactly where the hand left it, the constraints holding.
      const next = settle({ ...d }, undefined, drag.pull)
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
      for (const i of targets) {
        if (!chains[i] || fitted[i]) continue
        error = (report ? fitChainShared(sketch, fitted, i, chains[i], d.tolerance, options, pieces, share!, report) : fitChain(sketch, fitted, i, chains[i], d.tolerance, options)) ?? error
      }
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
      return { sketchDraft: { ...next, error } }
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
          layAlong(sketch, e.id, picked[0].id)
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
        d.sketch.entities = d.sketch.entities.map((e) => (e.id === fixed ? { ...e, fixed: false } : e))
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
    set((s) => (s.sketchDraft ? { sketchDraft: { ...dropDimension(s.sketchDraft), ...toolIdle(), selection: [], selectedConstraint: null, pattern: null, imagePick: null } } : {})),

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
      return { sketchDraft: restoreSettled({ ...d, ...toolIdle(), sketch, history, future, fitted, selection: [], selectedConstraint: null }) }
    }),

  redoSketch: () => set((s) => {
    const d = s.sketchDraft
    const sketch = d?.future?.at(-1)
    if (!d || !sketch) return {}
    const current = cloneSketch(d.sketch)
    fittedBefore.set(current, d.fitted)
    return { sketchDraft: restoreSettled({ ...d, ...toolIdle(), sketch,
      history: [...d.history.slice(-(MAX_HISTORY - 1)), current], future: d.future!.slice(0, -1),
      fitted: fittedBefore.get(sketch) ?? {}, selection: [], selectedConstraint: null }) }
  }),

  solveNow: () => set((s) => (s.sketchDraft ? { sketchDraft: settle({ ...s.sketchDraft }) } : {})),

  commitSketch: () => {
    const s = get()
    const d = s.sketchDraft
    if (!d) return null
    // Nothing drawn is nothing to keep: the box closes and no feature is
    // made — Finish on an empty sketch is how a sketch opened by mistake
    // goes away.
    // A sketch that held only a picture, the picture taken away, is
    // written back so: empty.
    const held = d.featureId !== undefined ? s.features.find((f) => f.id === d.featureId) : undefined
    if (d.sketch.entities.length === 0 && !d.sketch.referenceChains?.some((chain) => chain.length > 0) && !d.image && !(held?.kind === 'sketch' && (held.image || held.sketch.referenceChains !== undefined))) {
      set({ sketchDraft: null, ...(d.featureId !== undefined ? { buildVersion: s.buildVersion + 1 } : {}) })
      return null
    }
    if (d.featureId !== undefined) {
      const id = d.featureId
      // Opened and closed with nothing done — every edit leaves a step in
      // the sketch's history — the feature is left exactly as it was, not
      // even solved again: the list the part is built from is the one it
      // was built from before the sketch was opened, which the worker still
      // holds and hands back without a rebuild. Nor is nothing an undo step.
      const stored = s.features.find((f) => f.id === id)
      const samePlace = stored?.kind === 'sketch' && JSON.stringify(stored.plane) === JSON.stringify(d.plane) && frameKey(stored.frame) === frameKey(d.frame) && stored.exprs?.offset === d.exprs?.offset && stored.image === d.image
      if (d.history.length === 0 && stored?.kind === 'sketch' && samePlace && (d.name.trim() || stored.name) === stored.name) {
        set({ sketchDraft: null, buildVersion: s.buildVersion + 1 })
        return id
      }
      const sketch = cloneSketch(d.sketch)
      // The features built on this sketch keep their faces: every pick is
      // matched to the region it names in the sketch as it is now (see
      // replaceSketch).
      set({
        ...remember(s),
        features: replaceSketch(s.features, id, sketch, { name: d.name.trim() || stored?.name, plane: d.plane, frame: d.frame, exprs: d.exprs, image: d.image }),
        sketchDraft: null,
        buildVersion: s.buildVersion + 1,
      })
      return id
    }
    const id = s.nextFeatureId
    const { nextOfKind } = nameFor(s, 'sketch')
    const feature: SketchFeature = {
      id,
      kind: 'sketch',
      name: d.name.trim() || `Sketch(${nextOfKind.sketch})`,
      plane: d.plane,
      frame: d.frame,
      sketch: cloneSketch(d.sketch),
      ...(d.exprs ? { exprs: { ...d.exprs } } : {}),
      ...(d.image ? { image: d.image } : {}),
      visible: true,
    }
    set({
      ...remember(s),
      features: [...s.features, feature],
      nextFeatureId: id + 1,
      nextOfKind,
      sketchDraft: null,
      buildVersion: s.buildVersion + 1,
    })
    return id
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
