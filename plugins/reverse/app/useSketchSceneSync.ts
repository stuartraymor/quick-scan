// SPDX-License-Identifier: AGPL-3.0-only
// The sketch editor draws on the 2D Measure sheet — the same FlatScene, with
// its navigation, its grid, its edge overlay and its fat lines — laid with
// the slice chains of the sketch plane and the sketch's pieces over them.
// The store holds the draft; these effects repeat it to the sheet, one
// layer per concern, the way useFlatSceneSync does for the 2D workspace.
// The cursor stays out of the store: a drawing tool rubber-bands to it many
// times a second, and only the sheet needs to know where it is.

import { snapFlags, useSnapFilter } from '../../../src/state/snapFilterStore'
import { pointOnSheet } from '../../../src/core/section/frame'
import { liftPoint } from '../core/profiles'
import { useMeasureTool } from '../../../src/state/measureToolStore'
import { sketchIconPaths, type SketchCommandIconName } from '../ui/SketchCommandIcon'
import { sketchGrips } from '../core/drag'
import { useEffect, useRef, type MutableRefObject } from 'react'
import type { FlatFit, Vec2 } from '../../../src/core/flat/types'
import { len2, normalize2, sub2 } from '../../../src/core/flat/vec2'
import { anchorPoint, constraintEntities, entityOf, fixedEntityOf, fixedPieces, fixId, isDimension, lineDir, type Anchor, type AnchorAt, type Constraint, type Sketch, type SketchEntity, quadrantsOf } from '../core/sketch'
import { datumName, datumTraces, traceSegment, type DatumPlane } from '../core/datums'
import { piecesInBox } from '../core/boxSelect'
import { overdefiningConstraints } from '../core/overdefined'
import { dimPlaceAt, dimShape, distanceAxisAt, withDistanceAxis } from '../core/dimLayout'
import { angleForSector } from '../core/angleSector'
import { FAIL_COLOR, gradientPieces, PASS_COLOR, sketchDeviation } from '../core/sketchDeviation'
import { useSketchAnalysis } from '../state/sketchAnalysisStore'
import { arcAbout, circleFrom, DEFAULT_DRAW_MODES, polygonPicks, rectangleCorners, tangentArc, type DrawModes } from '../core/draw'
import { splineCurve } from '../core/sketchSpline'
import { patternPieces, polygonCorners, sketchBounds, type SketchPatternSpec } from '../core/sketch'
import { projectableAt, type Projectable } from '../core/project'
import { lineIntent, perpendicularChainPoint, snapSketchPoint, type SnapContext, type SnapKind } from '../core/snap'
import { usePrefs } from '../../../src/state/prefsStore'
import { useHeldDimension } from '../state/heldDimensionStore'
import { fmtLen } from '../../../src/core/units'
import { useRePrefs } from '../state/rePrefs'
import { arcThrough, chainArcStart, dragHandleAt, sketchHoverAt, splineClosesAt, useReverse, type SketchHover } from '../state/reStore'
import { pointInHand, sketchDragGuide, sketchDragSnap } from '../state/reSketchSlice'
import type { DraftStroke, FlatScene, SketchDimensionItem } from '../../../src/viewer/FlatScene'
import { SKETCH_DOT, SKETCH_LINE, sketchPalette } from '../viewer/sketchPalette'
import { exactComb } from '../core/curvatureComb'
import { useSketchCurvature } from '../state/sketchCurvatureStore'
import { useSketchBrush } from '../state/sketchBrushStore'
import { dimensionFieldText, dimensionText } from '../viewer/sketchDimText'
import type { SketchChains } from './useReverseWorkspace'

/** How the pieces are coloured — fitted to the slice, drawn free, brought
 *  in, for construction only, selected — on the instrument as it is lit. */
const colors = () => sketchPalette(usePrefs.getState().dark)

/** The squares on the snap points that are no grips: quadrants, middles,
 *  an arc's centre. */
const SNAP_POINT_COLOR = '#62aae4'

/** A piece as the sheet draws it. */
function entityFit(e: SketchEntity): FlatFit {
  switch (e.kind) {
    case 'line': {
      const d = lineDir(e) ?? [1, 0]
      return { kind: 'line', center: [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2], dir: d, length: len2(sub2(e.b, e.a)), sigma: 0, usedPoints: 0 }
    }
    case 'arc':
      return { kind: 'arc', center: e.c, radius: e.r, start: e.start, sweep: e.sweep, sigma: 0, usedPoints: 0 }
    case 'circle':
      return { kind: 'circle', center: e.c, radius: e.r, sigma: 0, usedPoints: 0 }
    case 'spline':
      return splineCurve(e)
    case 'point':
      return { kind: 'point', at: e.p, sigma: 0, usedPoints: 0 }
  }
}

/** The constraints that overdefine the sketch as it was last solved — worked
 *  out once per solve: the labels are pushed on every cursor move. */
const overdefiningSeen = new WeakMap<object, Set<number>>()
function overdefiningOf(report: { ok: boolean } | null, sketch: Sketch, datums: ReturnType<typeof datumTraces>): Set<number> {
  if (!report || report.ok) return new Set()
  let ids = overdefiningSeen.get(report)
  if (!ids) {
    ids = new Set(overdefiningConstraints(sketch, { datums }))
    overdefiningSeen.set(report, ids)
  }
  return ids
}

/** The ends a relation or a dimension holds — what is lit as points while
 *  its glyph or its number is pointed at. */
function constraintAnchors(c: Constraint): Anchor[] {
  switch (c.kind) {
    case 'coincident':
    case 'symmetric':
      return [c.p, c.q]
    case 'distance':
      return 'entity' in c.q ? [c.p, c.q] : [c.p]
    case 'pointOn':
      return [c.p]
    default:
      return []
  }
}

/** The coordinate plane a relation or a dimension holds to, if one. */
function constraintDatum(c: Constraint): DatumPlane | null {
  if (c.kind === 'distance' && 'datum' in c.q) return c.q.datum
  if ((c.kind === 'pointOn' || c.kind === 'collinear') && 'datum' in c.on) return c.on.datum
  if (c.kind === 'symmetric' && typeof c.about === 'object' && 'datum' in c.about) return c.about.datum
  return null
}

/** A line between two sheet points as a fit, or null when they coincide. */
function lineFit(a: Vec2, b: Vec2): FlatFit | null {
  const d = normalize2(sub2(b, a))
  if (!d) return null
  return { kind: 'line', center: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], dir: d, length: len2(sub2(b, a)), sigma: 0, usedPoints: 0 }
}

/**
 * What a drawing tool is about to make, rubber-banded from the points it
 * has to the cursor, in the way it is drawn (see DrawModes): a line from its
 * first end, the whole rectangle from its first corner or its centre, a
 * turned rectangle's first side and then the whole of it, the circle about
 * its centre or through its points, an arc's chord or radius and then the
 * arc — the way Fusion and Onshape show the shape before the click that
 * fixes it. Empty with nothing to show yet.
 */
function toolPreview(tool: string, pending: readonly Vec2[], cursor: Vec2, modes: DrawModes = DEFAULT_DRAW_MODES, sides = 6): FlatFit[] {
  const p = pending
  const line = (a: Vec2, b: Vec2): FlatFit[] => {
    const l = lineFit(a, b)
    return l ? [l] : []
  }
  const loop = (corners: Vec2[] | null): FlatFit[] => (corners ? corners.flatMap((c, i) => line(c, corners[(i + 1) % corners.length])) : [])
  const circle = (c: { c: Vec2; r: number } | null): FlatFit[] => (c ? [{ kind: 'circle', center: c.c, radius: c.r, sigma: 0, usedPoints: 0 }] : [])
  const arcFit = (a: { c: Vec2; r: number; start: number; sweep: number } | null): FlatFit[] => (a ? [{ kind: 'arc', center: a.c, radius: a.r, start: a.start, sweep: a.sweep, sigma: 0, usedPoints: 0 }] : [])
  if (tool === 'line' && p.length === 1) return line(p[0], cursor)
  if (tool === 'rectangle') {
    if (modes.rectangle === 'threePoint') {
      if (p.length === 1) return line(p[0], cursor)
      const turned = p.length === 2 ? rectangleCorners('threePoint', [p[0], p[1], cursor]) : null
      if (p.length === 2) return turned ? loop(turned) : line(p[0], p[1])
      return []
    }
    if (p.length !== 1) return []
    const corners = rectangleCorners(modes.rectangle, [p[0], cursor])
    // About its centre, the diagonals it carries are drawn too.
    return [...loop(corners), ...(corners && modes.rectangle === 'center' ? [...line(corners[0], corners[2]), ...line(corners[1], corners[3])] : [])]
  }
  if (tool === 'polygon') {
    if (p.length !== 1) return []
    // The polygon and the circle it is drawn about.
    const { centre, at, fit } = polygonPicks(p[0], cursor, modes.polygon)
    return [...loop(polygonCorners(centre, at, sides, fit)), ...circle({ c: centre, r: len2(sub2(at, centre)) })]
  }
  if (tool === 'circle') {
    if (modes.circle === 'threePoint') {
      if (p.length === 1) return line(p[0], cursor)
      const through = p.length === 2 ? circleFrom('threePoint', [p[0], p[1], cursor]) : null
      if (p.length === 2) return through ? circle(through) : line(p[0], p[1])
      return []
    }
    return p.length === 1 ? [...circle(circleFrom(modes.circle, [p[0], cursor])), ...(modes.circle === 'twoPoint' ? line(p[0], cursor) : [])] : []
  }
  if (tool === 'arc') {
    if (modes.arc === 'center') {
      // The radius to the start, then the arc from it round to the cursor.
      if (p.length === 1) return line(p[0], cursor)
      if (p.length === 2) return [...line(p[0], p[1]), ...arcFit(arcAbout(p[0], p[1], cursor))]
      return []
    }
    if (p.length === 1) return line(p[0], cursor)
    if (p.length === 2) {
      const arc = arcThrough(p[0], p[1], cursor)
      return arc ? arcFit(arc) : line(p[0], p[1])
    }
  }
  if (tool === 'spline' && p.length > 0) {
    // The curve through the points so far and on to the cursor — closing
    // round to the first point when the cursor is on it.
    const closing = p.length >= 3 && len2(sub2(cursor, p[0])) < 1e-9
    const pts = closing ? [...p] : [...p, cursor].filter((q, i, all) => i === 0 || len2(sub2(q, all[i - 1])) > 1e-9)
    return pts.length >= 2 ? [splineCurve({ pts, closed: closing, interpolation: 'centripetal' })] : []
  }
  return []
}

/** The copies a sketch pattern would make of the pieces given, as the
 *  sheet draws a shape in hand — at most a few hundred, which is past what
 *  reads on a sheet anyway. */
export function patternPreview(sketch: Sketch, ids: readonly number[], spec: SketchPatternSpec): FlatFit[] {
  const set = new Set(ids)
  const trial: Sketch = { entities: sketch.entities.filter((e) => set.has(e.id)).map((e) => ({ ...e })), constraints: [], nextId: sketch.nextId }
  const capped = spec.kind === 'rectangular' ? { ...spec, count: Math.min(spec.count, 50), count2: Math.min(spec.count2 ?? 1, 50) } : { ...spec, count: Math.min(spec.count, 360) }
  patternPieces(trial, ids, capped)
  return trial.entities.filter((e) => e.id >= sketch.nextId && e.kind !== 'point').map(entityFit)
}

/** The mark drawn where the cursor will land: a square on an end it snaps
 *  to, an upright cross on the origin, a triangle on the middle of a line,
 *  a diamond on a slice point, a tick on a piece, a small square on the
 *  grid — so the hand knows what it is about to take before it clicks. */
export function snapMark(kind: SnapKind, at: Vec2, s: number): FlatFit[] {
  const [x, y] = at
  const seg = (a: Vec2, b: Vec2) => lineFit(a, b)
  const shapes: (FlatFit | null)[] =
    kind === 'anchor'
      ? [seg([x - s, y - s], [x + s, y - s]), seg([x + s, y - s], [x + s, y + s]), seg([x + s, y + s], [x - s, y + s]), seg([x - s, y + s], [x - s, y - s])]
      : kind === 'origin'
        ? [seg([x - s * 1.4, y], [x + s * 1.4, y]), seg([x, y - s * 1.4], [x, y + s * 1.4])]
      : kind === 'midpoint'
        ? [seg([x - s, y - s * 0.7], [x + s, y - s * 0.7]), seg([x + s, y - s * 0.7], [x, y + s]), seg([x, y + s], [x - s, y - s * 0.7])]
      : kind === 'quadrant'
        ? [seg([x - s * 1.2, y], [x, y + s * 1.2]), seg([x, y + s * 1.2], [x + s * 1.2, y]), seg([x + s * 1.2, y], [x, y - s * 1.2]), seg([x, y - s * 1.2], [x - s * 1.2, y]), seg([x - s * 0.4, y], [x + s * 0.4, y]), seg([x, y - s * 0.4], [x, y + s * 0.4])]
      : kind === 'edge'
        ? [seg([x - s, y], [x, y + s]), seg([x, y + s], [x + s, y]), seg([x + s, y], [x, y - s]), seg([x, y - s], [x - s, y])]
        : kind === 'entity'
          ? [{ kind: 'circle', center: at, radius: s, sigma: 0, usedPoints: 0 }]
        : kind === 'datum'
          ? [seg([x - s, y], [x + s, y]), seg([x, y - s], [x, y + s])]
          : [seg([x - s, y - s], [x + s, y - s]), seg([x + s, y - s], [x + s, y + s]), seg([x + s, y + s], [x - s, y + s]), seg([x - s, y + s], [x - s, y - s])]
  return shapes.filter((f): f is FlatFit => f !== null)
}

/** How big the mark round a caught handle is against the 8 px pick radius:
 *  QUICKSURFACE's ring is about three and a half of its end squares across
 *  (read live, 2026-11-10). */
export const HANDLE_RING = 1.4
export const HANDLE_BOX = 1.1

/** The mark round a dragged handle that has caught something: a ring on a
 *  point, a square box on a piece's body. `radius` is the pick radius in
 *  sketch units, so the mark keeps its size on the screen at any zoom. */
export function handleSnapMark(kind: 'point' | 'curve', at: Vec2, radius: number): FlatFit[] {
  if (!(radius > 0) || !Number.isFinite(radius)) return []
  return kind === 'point'
    ? [{ kind: 'circle', center: at, radius: radius * HANDLE_RING, sigma: 0, usedPoints: 0 }]
    : snapMark('anchor', at, radius * HANDLE_BOX)
}

/** H or V beside the rubber-banded line, matching its real inferred
 *  relation. Strokes live in the draft layer, so they cannot intercept a
 *  click intended for the geometry or persist after the tool is put down. */
export function axisIntentMark(from: Vec2, to: Vec2, s: number, referenceSnapped = false): FlatFit[] {
  const axis = lineIntent(from, to, referenceSnapped)
  if (!axis || !(s > 0)) return []
  const x = (from[0] + to[0]) / 2 + s * 2
  const y = (from[1] + to[1]) / 2 + s * 3
  const strokes: [Vec2, Vec2][] = axis === 'horizontal'
    ? [[[x - s, y - s], [x - s, y + s]], [[x + s, y - s], [x + s, y + s]], [[x - s, y], [x + s, y]]]
    : [[[x - s, y + s], [x, y - s]], [[x, y - s], [x + s, y + s]]]
  return strokes.map(([a, b]) => lineFit(a, b)).filter((f): f is FlatFit => f !== null)
}

/** Control-points display never removes handles from selected or hovered
 *  pieces: those handles remain the means of editing the active geometry. */
export const sketchPointVisible = (showAll: boolean, selected: boolean, hovered: boolean): boolean => showAll || selected || hovered

/** Whether a grip's square is drawn: every end and centre always, as
 *  QUICKSURFACE draws them; a line's midpoint grip only while the
 *  line is selected, hovered or Control Points is on. */
export const sketchGripShown = (kind: SketchEntity['kind'], at: AnchorAt | 'body', inHand: boolean): boolean =>
  kind !== 'point' && (kind !== 'line' || at !== 'center' || inHand)

/** A screen-scaled dotted original carrier. Its dashes extend beyond both
 *  original ends and the current drag position, with a bounded work count. */
/** Dot and gap of construction geometry on the sheet, screen pixels. */
export const CONSTRUCTION_DASH = { dash: 4, gap: 4 }

export function controlPolygonMarks(points: readonly Vec2[], unitsPerPixel: number): FlatFit[] {
  const result: FlatFit[] = []
  if (!(unitsPerPixel > 0) || !Number.isFinite(unitsPerPixel)) return result
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], length = len2(sub2(b, a))
    if (!(length > 1e-9) || !Number.isFinite(length)) continue
    const count = Math.min(160, Math.max(1, Math.ceil(length / (unitsPerPixel * 7))))
    for (let j = 0; j < count; j++) {
      const t = j / count, u = Math.min(1, (j + 0.5) / count)
      const fit = lineFit([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t],
        [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u])
      if (fit) result.push(fit)
    }
  }
  return result
}

/** A dashed guide from `a` to `b` only — the alignment a dragged end was
 *  put on (QUICKSURFACE draws the run-on of a level line out to the end, or
 *  the line come level or plumb along itself). */
export function dragAlignMarks(a: Vec2, b: Vec2, radius: number): FlatFit[] {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1])
  if (!(length > 1e-9) || !(radius > 0) || !Number.isFinite(radius)) return []
  const dir: Vec2 = [(b[0] - a[0]) / length, (b[1] - a[1]) / length]
  const step = Math.max(radius * 0.8, length / 180)
  const fits: FlatFit[] = []
  for (let t = 0; t < length; t += step) {
    const last = Math.min(length, t + step * 0.5)
    const fit = lineFit([a[0] + dir[0] * t, a[1] + dir[1] * t], [a[0] + dir[0] * last, a[1] + dir[1] * last])
    if (fit) fits.push(fit)
  }
  return fits
}

/** Above every piece, the lit one in hand included (4.5, and Analysis's
 *  4.6): the plumb guide lies along the very line being dragged. */
export const ALIGN_GUIDE_ORDER = 4.8

/** The alignment guide as QUICKSURFACE draws it, white dashes, here edged
 *  in near-black so they read on the pale lit line as well as on the
 *  sheet. */
export function alignGuideStrokes(a: Vec2, b: Vec2, radius: number): DraftStroke[] {
  const fits = dragAlignMarks(a, b, radius)
  if (fits.length === 0) return []
  return [
    { fits, color: '#111111', width: SKETCH_LINE.piece + 1, drawOrder: ALIGN_GUIDE_ORDER },
    { fits, color: '#ffffff', width: SKETCH_LINE.piece - 0.5, drawOrder: ALIGN_GUIDE_ORDER + 0.05 },
  ]
}

export function dragCarrierMarks(a: Vec2, b: Vec2, at: Vec2, radius: number): FlatFit[] {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const length = Math.hypot(dx, dy)
  if (!(length > 1e-9) || !(radius > 0) || !Number.isFinite(radius)) return []
  const dir: Vec2 = [dx / length, dy / length]
  const along = (at[0] - a[0]) * dir[0] + (at[1] - a[1]) * dir[1]
  const start = Math.min(0, along) - radius * 5
  const end = Math.max(length, along) + radius * 5
  const step = Math.max(radius * 0.8, (end - start) / 180)
  const fits: FlatFit[] = []
  for (let t = start; t < end; t += step) {
    const last = Math.min(end, t + step * 0.32)
    const fit = lineFit([a[0] + dir[0] * t, a[1] + dir[1] * t], [a[0] + dir[0] * last, a[1] + dir[1] * last])
    if (fit) fits.push(fit)
  }
  return fits
}

const GLYPHS: Partial<Record<Constraint['kind'], string>> = {
  coincident: '•',
  horizontal: 'H',
  vertical: 'V',
  parallel: '∥',
  perpendicular: '⊥',
  tangent: '◠',
  concentric: '◎',
  equal: '=',
  symmetric: '⋈',
  pointOn: '•',
  collinear: '≡',
}

/** A relation's name, shown beside its glyph under the cursor. */
const relationName = (kind: Constraint['kind']) => (kind === 'pointOn' ? 'Point on' : kind === 'collinear' ? 'Collinear' : kind[0].toUpperCase() + kind.slice(1))

/** Where a relation's glyph sits. */
function glyphSpot(c: Constraint, sketch: Sketch): Vec2 | null {
  const mid = (e: SketchEntity): Vec2 => {
    if (e.kind === 'line') return [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2]
    if (e.kind === 'arc') return anchorPoint({ ...e, start: e.start + e.sweep / 2 }, 'a')
    if (e.kind === 'circle') return [e.c[0], e.c[1] + e.r]
    if (e.kind === 'spline') return anchorPoint(e, 'center')
    return e.p
  }
  switch (c.kind) {
    case 'coincident':
    case 'pointOn': {
      const e = entityOf(sketch, c.p.entity)
      return e ? anchorPoint(e, c.p.at) : null
    }
    case 'collinear': {
      const e = entityOf(sketch, c.line)
      return e ? mid(e) : null
    }
    case 'symmetric': {
      const p = entityOf(sketch, c.p.entity)
      const q = entityOf(sketch, c.q.entity)
      if (!p || !q) return null
      const a = anchorPoint(p, c.p.at)
      const b = anchorPoint(q, c.q.at)
      return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
    }
    case 'horizontal':
    case 'vertical': {
      const e = entityOf(sketch, c.entity)
      return e ? mid(e) : null
    }
    case 'tangent': {
      // At the point the two touch: the coincidence they share, if any.
      const shared = sketch.constraints.find(
        (x) => x.kind === 'coincident' && [x.p.entity, x.q.entity].includes(c.a) && [x.p.entity, x.q.entity].includes(c.b),
      )
      if (shared && shared.kind === 'coincident') {
        const e = entityOf(sketch, shared.p.entity)
        if (e) return anchorPoint(e, shared.p.at)
      }
      const e = entityOf(sketch, c.a)
      return e ? mid(e) : null
    }
    case 'parallel':
    case 'perpendicular':
    case 'concentric':
    case 'equal': {
      const e = entityOf(sketch, c.a)
      return e ? mid(e) : null
    }
    default:
      return null
  }
}

/** A Fix's glyph — an anchor, drawn as text — and where it sits: a third of
 *  the way along a line, clear of the H or V at its middle; at a round
 *  piece's centre; on a point. */
const FIX_GLYPH = '⚓︎'
function fixSpot(e: SketchEntity): Vec2 {
  if (e.kind === 'line') return [e.a[0] + (e.b[0] - e.a[0]) / 3, e.a[1] + (e.b[1] - e.a[1]) / 3]
  if (e.kind === 'arc' || e.kind === 'circle') return e.c
  if (e.kind === 'spline') return anchorPoint(e, 'center')
  return e.p
}

export function useSketchSceneSync({
  sceneRef,
  chainsOf,
  projectablesOf,
  onView,
}: {
  sceneRef: MutableRefObject<FlatScene | null>
  chainsOf: () => SketchChains | null
  /** What the Project tool can bring in, as pieces on the draft's plane. */
  projectablesOf: () => Projectable[]
  /** The sheet's view, for the 3D viewport underneath to take: what is
   *  under the sheet's centre and its scale. `animate` asks for the swing
   *  round to the plane — once, when the sheet is first laid. */
  onView: (centre: Vec2, unitsPerScreenPx: number, animate: boolean) => void
}) {
  const scene = () => sceneRef.current
  /** Where the cursor is on the sheet, how far a hand reaches there in
   *  sheet millimetres, and whether Ctrl is held for a raw pick — null off
   *  the sheet. */
  const hover = useRef<{ p: Vec2; radius: number; raw: boolean } | null>(null)
  /** Where the hand is with a tangent arc in it — the Line tool's press on
   *  the chain's last end, dragged — or null. */
  const arcDrag = useRef<{ p: Vec2; radius: number; raw: boolean } | null>(null)
  /** What a click would take under the cursor (see sketchHoverAt), and the
   *  relation or dimension whose glyph or number is pointed at — lit on the
   *  pieces, redrawn only when either changes. */
  const hovered = useRef<{ key: string; pick: SketchHover | null }>({ key: '', pick: null })
  const pointed = useRef<number | null>(null)
  /** The pieces a selection box being dragged would take, or null while
   *  none is — lit in place of what is under the cursor. */
  const boxed = useRef<{ key: string; ids: number[] } | null>(null)
  /** The dimension in hand and where its number last followed the cursor
   *  to — kept while the cursor is off the sheet, so it waits there. */
  const placing = useRef<{ id: number; at: Vec2 } | null>(null)
  /** The draft's dimFocus last acted on: a new count opens a number. */
  const focusSeen = useRef<number | undefined>(undefined)

  /** What a click or a drag may land on besides the sketch: the slice
   *  chains, and the grid at its current spacing when grid snapping is
   *  switched on — or nothing, with Ctrl held. */
  const referenceCache = useRef<{ features: ReturnType<typeof useReverse.getState>['features']; frame: object; id?: number; points: SnapContext['referencePoints'] } | null>(null)
  const snapFor = (raw: boolean): SnapContext => {
    const { sketchDraft, features } = useReverse.getState()
    const frame = sketchDraft?.frame
    if (frame && !raw && (referenceCache.current?.features !== features || referenceCache.current.frame !== frame || referenceCache.current.id !== sketchDraft.featureId)) {
      const points: NonNullable<SnapContext['referencePoints']>[number][] = []
      for (const feature of features) {
        if (feature.kind !== 'sketch' || !feature.visible || feature.suppressed || feature.id === sketchDraft.featureId) continue
        for (const entity of feature.sketch.entities) {
          if (entity.kind !== 'line' && entity.kind !== 'circle' && entity.kind !== 'arc') continue
          const position = entity.kind === 'line' ? anchorPoint(entity, 'center') : entity.c
          points.push({ point: pointOnSheet(frame, liftPoint(feature.frame, position)).at, type: entity.kind === 'line' ? 'midpoint' : 'center' })
        }
      }
      referenceCache.current = { features, frame, id: sketchDraft.featureId, points }
    }
    return {
      referencePoints: frame && !raw ? referenceCache.current?.points : undefined,
      chains: chainsOf()?.chains ?? null,
      grid: useRePrefs.getState().gridSnap ? (scene()?.gridStep() ?? null) : null,
      datums: frame ? datumTraces(frame) : null,
      off: raw,
      allow: snapFlags('draw'),
    }
  }

  /** The projectables of the draft as it stands, found once per sketch
   *  state: a hover asks many times a second, and they change only when
   *  the sketch's plane or the bodies do. */
  const projectCache = useRef<{ key: unknown; list: Projectable[] } | null>(null)
  /** Whether the sheet's zero lies on the sheet, as pushSheet last laid it out. */
  const originOnSheet = useRef(false)
  /** The bounds pushSheet last laid the sheet to, since the sheet was
   *  mounted — null before the first, which is framed at once. */
  const laidBounds = useRef<string | null>(null)
  /** Whether this sheet is still owed its one flight: it was laid while the
   *  scan was being cut for it, and no slice has been on it yet. */
  const cutAwaited = useRef(false)
  const sliceSeen = useRef(false)
  /** The sketch the sheet was laid for: another one put on the same sheet
   *  (a saved sketch opened over the one in hand) is framed as a first lay. */
  const laidFor = useRef<number | 'new' | null>(null)
  const candidates = (): Projectable[] => {
    const d = useReverse.getState()
    const key = `${d.bodiesVersion}:${d.sketchDraft?.featureId ?? 'new'}:${d.sketchDraft ? JSON.stringify(d.sketchDraft.frame) : ''}`
    if (projectCache.current?.key !== key) projectCache.current = { key, list: projectablesOf() }
    return projectCache.current.list
  }

  const pushSheet = () => {
    const view = scene()
    const draft = useReverse.getState().sketchDraft
    if (!view || !draft) return
    const chains = chainsOf()
    // The sheet reaches round the slice and the sketch with a hand's width
    // to spare, so a click just outside the outline still lands on it.
    let x0 = Infinity
    let y0 = Infinity
    let x1 = -Infinity
    let y1 = -Infinity
    const take = (x: number, y: number) => {
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
    }
    if (chains) for (let i = 0; i < chains.edges.points.length; i += 2) take(chains.edges.points[i], chains.edges.points[i + 1])
    const b = sketchBounds(draft.sketch)
    if (b) {
      take(b.min[0], b.min[1])
      take(b.max[0], b.max[1])
    }
    // With no slice and nothing drawn — a new sketch on a stage with no
    // scan — the bodies as they lie on the plane, so the sheet opens over
    // the part rather than round the origin.
    if (!Number.isFinite(x0)) for (const p of candidates()) for (const q of p.polyline) take(q[0], q[1])
    if (!Number.isFinite(x0)) {
      x0 = -50
      y0 = -50
      x1 = 50
      y1 = 50
    }
    const pad = Math.max(5, 0.15 * Math.hypot(x1 - x0, y1 - y0))
    // The sheet is framed at once when it is first laid. The view flies
    // once more only for the slice that sheet was waiting on — the scan was
    // still being cut when the sketch opened — and the 3D view under it
    // with it. Any later change of the reference (Clear, another section,
    // the plane moved to a level) lays the sheet under the view as the
    // operator has it: a view that leaves on its own takes the work in hand
    // off the screen (1.3.99).
    const bounds = [x0 - pad, y0 - pad, x1 + pad, y1 + pad].map((v) => v.toFixed(3)).join(',')
    const owner = draft.featureId ?? 'new'
    if (laidFor.current !== owner) laidBounds.current = null
    laidFor.current = owner
    const first = laidBounds.current === null
    const status = useReverse.getState().chainsStatus
    const sliced = chains !== null && chains.edges.points.length > 0
    if (first) {
      cutAwaited.current = false
      sliceSeen.current = false
    }
    if (status === 'cutting' && !sliceSeen.current) cutAwaited.current = true
    const landing = !first && cutAwaited.current && sliced && status !== 'cutting'
    if (bounds !== laidBounds.current) view.setBlankSheet([x0 - pad, y0 - pad], [x1 + pad, y1 + pad], first ? 0 : landing ? 350 : null)
    if (sliced && status !== 'cutting') {
      sliceSeen.current = true
      cutAwaited.current = false
    }
    laidBounds.current = bounds
    // The sheet's zero — the part's origin projected onto the plane — is
    // marked when it lies on the sheet: on an unaligned scan the scanner's
    // origin may be a metre away, and a mark there would be a mark on
    // nothing.
    originOnSheet.current = x0 - pad <= 0 && 0 <= x1 + pad && y0 - pad <= 0 && 0 <= y1 + pad
    view.setEdgeChains(chains?.edges ?? null)
    view.setEdgeColor(colors().slice, colors().sliceOpacity)
    view.setAlignment(null)
    view.setMirror(false)
    view.setTurns(0)
    // A millimetre grid on the sheet's own frame, its spacing following the
    // zoom — what a hand drawing free geometry steadies itself on. The
    // frame is the part's own, so the grid is anchored on the origin.
    view.setGrid(useRePrefs.getState().sketchGrid ? { origin: [0, 0], xDir: [1, 0] } : null)
  }

  /** The drawing tool's clicks so far and the ghost of what they are about
   *  to make, rubber-banded to the cursor, with a mark where the cursor
   *  would snap — and the cursor itself: a crosshair for a drawing tool, a
   *  hand over a piece that can be dragged. Redrawn on every move of the
   *  cursor, so it touches nothing but the draft layer. */
  const pushPreview = () => {
    const view = scene()
    const draft = useReverse.getState().sketchDraft
    if (!view) return
    if (!draft) {
      view.setDraftMarks([], null)
      view.setCursor('')
      view.setDragHover(false)
      return
    }
    const fits: FlatFit[] = []
    const at = hover.current
    let overHandle = false
    const swung = arcDrag.current
    const from = swung ? chainArcStart(draft, draft.pending[0], Infinity) : null
    if (swung && from) {
      // The arc in the hand, tangent to the piece the chain ended with.
      const snap = snapSketchPoint(draft.sketch, swung.p, swung.radius, snapFor(swung.raw))
      const arc = tangentArc(from.p, from.t, snap.point)
      if (arc) fits.push({ kind: 'arc', center: arc.c, radius: arc.r, start: arc.start, sweep: arc.sweep, sigma: 0, usedPoints: 0 })
      if (snap.kind) fits.push(...snapMark(snap.kind, snap.point, swung.radius * 0.6))
    } else if (at && (draft.tool === 'dimension' || draft.tool === 'relation' || draft.tool === 'fillet' || draft.tool === 'chamfer')) {
      // Nothing is drawn by these: they take what is clicked, which is lit
      // on the pieces (pushPieces) — but a dimension in hand has its number
      // follow the cursor.
      if (draft.dimMade != null) {
        placing.current = { id: draft.dimMade, at: at.p }
        pushDimensions()
      }
    } else if (at && draft.tool === 'project') {
      // The edge or piece under the cursor, as the piece it would become.
      const found = projectableAt(candidates(), at.p, at.radius)
      if (found) fits.push(entityFit({ ...found.entity, id: 0 } as SketchEntity))
    } else if (at && draft.tool !== 'select') {
      const snap = snapSketchPoint(draft.sketch, at.p, at.radius, snapFor(at.raw))
      // A spline's first point, the cursor back on it, closes the curve.
      const closing = draft.tool === 'spline' && splineClosesAt(draft.pending, at.p, at.radius)
      const perpendicular = draft.tool === 'line' && draft.chain && draft.pending.length === 1 && !at.raw
        ? perpendicularChainPoint(draft.sketch, draft.chain, draft.pending[0], snap, at.radius)
        : null
      fits.push(...toolPreview(draft.tool, draft.pending, closing ? draft.pending[0] : perpendicular ?? snap.point, useRePrefs.getState().drawModes, useRePrefs.getState().polygonSides))
      if (snap.kind) fits.push(...snapMark(snap.kind, snap.point, at.radius * 0.6))
      if (draft.tool === 'line' && draft.pending.length === 1) fits.push(...axisIntentMark(draft.pending[0], snap.point, at.radius * 0.55, draft.pendingOnReference || snap.reference))
      // Over the chain's last end the press is the sketch's: held and
      // dragged it draws a tangent arc.
      overHandle = chainArcStart(draft, at.p, at.radius) !== null
    } else if (at && draft.pending.length === 0) {
      overHandle = dragHandleAt(draft.sketch, at.p, at.radius, draft.selection) !== null
    }
    // What a click would take, lit on the pieces — redrawn only when it
    // changes, as the cursor moves over a piece and off it.
    const pick = at && !swung && !boxed.current ? sketchHoverAt(draft, at.p, at.radius) : null
    if (at && pick?.point && draft.tool === 'dimension') fits.push(...handleSnapMark('point', pick.point, at.radius))
    const key = pick ? `${pick.pieces.join(',')}|${pick.point?.join(',') ?? ''}|${pick.datum ?? ''}` : ''
    if (key !== hovered.current.key) {
      hovered.current = { key, pick }
      pushPieces()
    }
    // The Pattern box open: the copies it would make, drawn where they land.
    if (draft.pattern && draft.selection.length > 0) fits.push(...patternPreview(draft.sketch, draft.selection, draft.pattern))
    const guide = draft.tool === 'select' ? sketchDragGuide() : null
    const strokes: DraftStroke[] = []
    if (guide) {
      fits.push(...dragCarrierMarks(guide.a, guide.b, guide.at, guide.radius))
      // Keep the original endpoints and nearby virtual crossings visible
      // before acquisition. Restrict feedback to the travelled carrier span.
      const reach = Math.max(len2(sub2(guide.a, guide.b)), len2(sub2(guide.a, guide.at))) + guide.radius * 5
      for (const p of [guide.a, guide.b, ...guide.crossings.filter(p => len2(sub2(p, guide.a)) <= reach)])
        fits.push(...snapMark('entity', p, guide.radius * 0.22))
      if (guide.align) strokes.push(...alignGuideStrokes(guide.align.from, guide.align.to, guide.radius))
    }
    // The handle in the hand, once it has caught something: ringed on a
    // point, boxed on a piece, as QUICKSURFACE marks it.
    const caught = draft.tool === 'select' ? sketchDragSnap() : null
    if (caught) fits.push(...handleSnapMark(caught.kind, caught.at, caught.radius))
    view.setCursor(draft.tool === 'select' ? (pick ? 'pointer' : '') : draft.tool === 'dimension' || draft.tool === 'relation' || draft.tool === 'fillet' || draft.tool === 'chamfer' ? 'pointer' : 'crosshair')
    // Over a piece the navigator lets go of the press, so it is a drag of
    // the piece and not a pan of the sheet.
    view.setDragHover(overHandle)
    // A chain's carried-on start is an end already drawn, not a pick to pin.
    view.setDraftMarks(draft.chain ? [] : draft.pending, fits, undefined, colors().free, undefined, draft.tool === 'spline', strokes)
  }

  /** The pieces, the coordinate planes' lines and the dots on the ends, in
   *  their colours — the selection, and what the cursor would take or a
   *  glyph or a number pointed at holds, lit. */
  const pushPieces = () => {
    const view = scene()
    const draft = useReverse.getState().sketchDraft
    if (!view || !draft) return
    const sketch = draft.sketch
    const palette = colors()
    const pick = hovered.current.pick
    const held = pointed.current === null ? undefined : sketch.constraints.find((c) => c.id === pointed.current)
    const fixPointed = pointed.current === null ? null : fixedEntityOf(pointed.current)
    const lit = new Set([...(pick?.pieces ?? []), ...(boxed.current?.ids ?? []), ...(held ? constraintEntities(held) : []), ...(fixPointed !== null ? [fixPointed] : [])])
    const litPoints: Vec2[] = []
    if (pick?.point) litPoints.push(pick.point)
    // An end point selected alone is lit as a picked point is.
    const inHand = pointInHand(draft)
    const handOwner = inHand ? entityOf(sketch, inHand.entity) : null
    if (inHand && handOwner) litPoints.push(anchorPoint(handOwner, inHand.at))
    for (const a of held ? constraintAnchors(held) : []) {
      const e = entityOf(sketch, a.entity)
      if (e) litPoints.push(anchorPoint(e, a.at))
    }
    const litDatums = new Set<DatumPlane>([...(pick?.datum ? [pick.datum] : []), ...(held && constraintDatum(held) ? [constraintDatum(held)!] : [])])
    // The Dimension tool's first pick, and Coincident's, are lit like a
    // selection while they wait for the second.
    const picks = [draft.dimPick ?? null, ...(draft.relPicks ?? [])].filter((p): p is NonNullable<typeof p> => p !== null)
    const picked = picks[0] ?? null
    const selected = new Set(draft.selection)
    for (const p of picks) if (p.kind === 'piece') selected.add(p.id)
    // A point picked first — a centre, an end, the origin — stays marked
    // while the tool waits for the second, as a selected point does.
    for (const p of picks) {
      if (p.kind === 'origin') litPoints.push([0, 0])
      else if (p.kind === 'point') {
        const e = entityOf(sketch, p.anchor.entity)
        if (e) litPoints.push(anchorPoint(e, p.anchor.at))
      }
    }
    // A free piece is loose until relations and dimensions pin it down,
    // then drawn in the constrained colour; with no solve yet, loose.
    const loose = new Set(draft.report ? draft.report.underConstrained : sketch.entities.map((e) => e.id))
    const colorOf = (e: SketchEntity) =>
      selected.has(e.id)
        ? palette.selected
        : e.construction
          ? palette.construction
          : e.projected
            ? palette.projected
            : 'points' in e && e.points
              ? ((e.kind === 'line' || e.kind === 'circle') ? '#000000' : e.kind === 'spline' ? '#ffe05a' : palette.fitted)
              : loose.has(e.id)
                ? palette.free
                : palette.constrained
    const items: { fit: FlatFit; color: string; name: string; value: string; label: boolean; width?: number; drawOrder?: number; opacity?: number; dash?: { dash: number; gap: number }; polyline?: readonly Vec2[] }[] = sketch.entities.map((e) => ({
      // Construction geometry is dotted, as reference lines are drawn: the
      // dots are display only, the piece itself stays exact.
      dash: e.construction ? CONSTRUCTION_DASH : undefined,
      // Coplanar transparent strokes otherwise sort by distance to their
      // midpoints. A longer profile can hide the fitted segment on the same edge.
      drawOrder: lit.has(e.id) || selected.has(e.id) ? 4.5 : (e.kind === 'line' || e.kind === 'circle' || e.kind === 'spline') && e.points?.length && !e.construction && !e.projected ? 4.25 : 4,
      opacity: (e.kind === 'line' || e.kind === 'circle' || e.kind === 'spline') && e.points?.length ? 1 : undefined,
      fit: entityFit(e),
      color: lit.has(e.id) ? palette.hover : colorOf(e),
      name: '',
      value: '',
      label: false,
      width: lit.has(e.id) ? SKETCH_LINE.hover : selected.has(e.id) ? SKETCH_LINE.selected : e.construction ? SKETCH_LINE.construction : SKETCH_LINE.piece,
    }))
    // The part's coordinate planes, as the lines they cut the sheet in:
    // what a dimension to a plane is clicked on. Drawn about the sketch —
    // or about the sheet's zero while it is empty — and named.
    const traces = datumTraces(draft.frame)
    const around = sketchBounds(sketch)
    const middle: Vec2 = around ? [(around.min[0] + around.max[0]) / 2, (around.min[1] + around.max[1]) / 2] : [0, 0]
    const reach = Math.max(100, around ? 2 * Math.hypot(around.max[0] - around.min[0], around.max[1] - around.min[1]) : 0)
    for (const t of traces) {
      const fit = lineFit(...traceSegment(t, middle, reach))
      if (!fit) continue
      const on = picks.some((p) => p.kind === 'datum' && p.plane === t.plane)
      const over = litDatums.has(t.plane)
      items.push({ fit, color: over ? palette.hover : on ? palette.selected : palette.datum, name: datumName(t.plane), value: '', label: true, width: over ? SKETCH_LINE.hover : on ? SKETCH_LINE.selected : SKETCH_LINE.datum })
    }
    // Fit primitives: the shape fitted to the brushed points, drawn solid
    // over them as it is found, before Apply — as QUICKSURFACE shows it.
    const brush = useSketchBrush.getState()
    if (brush.open && brush.preview?.ok) {
      const shapes = brush.preview.shapeSketch ? brush.preview.shapeSketch.entities : [{ ...brush.preview.entity, id: -1 } as SketchEntity]
      for (const e of shapes) {
        const fit = entityFit(e)
        if (fit) items.push({ fit, color: palette.selected, name: '', value: '', label: false, width: SKETCH_LINE.selected })
      }
    }
    // Display → Curvature: a comb along each curved piece, from the true
    // curvature (0 on a line, 1/R on an arc), teeth clamped, broken at
    // corners; optionally an offset reference line and the extreme labelled.
    const comb = useSketchCurvature.getState()
    if (comb.on) {
      const options = { scale: comb.scale, density: comb.density, maxLength: comb.maxLength, signed: comb.signed, smooth: comb.smooth, offset: comb.offsetOn ? comb.offset : null }
      for (const e of sketch.entities) {
        if (e.construction || (e.kind !== 'arc' && e.kind !== 'circle' && e.kind !== 'spline')) continue
        const c = exactComb(e, options)
        if (!c) continue
        for (const [a, b] of c.teeth) {
          const fit = lineFit(a, b)
          if (fit) items.push({ fit, color: palette.datum, name: '', value: '', label: false, width: SKETCH_LINE.datum })
        }
        for (const env of c.envelopes) {
          const fit = lineFit(env[0], env[1])
          if (fit) items.push({ fit, polyline: env, color: '#ff0000', name: '', value: '', label: false, width: SKETCH_LINE.datum })
        }
        if (c.offsetLine && c.offsetLine.length > 1) {
          const fit = lineFit(c.offsetLine[0], c.offsetLine[1])
          if (fit) items.push({ fit, polyline: c.offsetLine, color: palette.datum, name: '', value: '', label: false, width: SKETCH_LINE.datum, dash: CONSTRUCTION_DASH, opacity: 0.6 })
        }
        if (comb.labels && c.extreme && Math.abs(c.extreme.k) > 1e-12) {
          const r = 1 / Math.abs(c.extreme.k), tip = c.extreme.tip
          const text = `R ${fmtLen(r, usePrefs.getState().units, 3)}`
          const fit = lineFit(tip, [tip[0] + 1e-6, tip[1]])
          if (fit) items.push({ fit, color: palette.datum, name: '', value: text, label: true, width: 0.01, opacity: 0 })
        }
      }
    }
    // Display → Analysis: each portion of a piece coloured by how far it is
    // from the scan's section — green within the tolerance, red outside, or
    // a gradient. Portions with no section within reach stay as drawn.
    const analysis = useSketchAnalysis.getState()
    if (analysis.on) {
      const deviation = sketchDeviation(sketch, chainsOf()?.chains ?? [], analysis.toleranceMm)
      for (const run of deviation?.runs ?? []) {
        if (run.cls === 'none' || run.pts.length < 2) continue
        // A selected piece, or one the cursor would take, shows that instead:
        // the colours would otherwise hide which pieces are selected.
        if (run.entity !== undefined && (selected.has(run.entity) || lit.has(run.entity))) continue
        const pieces = analysis.mode === 'gradient' ? gradientPieces(run, analysis.toleranceMm) : [{ pts: run.pts, color: run.cls === 'pass' ? PASS_COLOR : FAIL_COLOR }]
        for (const piece of pieces) {
          // The fit only carries the item; the polyline is what is drawn.
          const fit = lineFit(piece.pts[0], piece.pts[1])
          if (fit) items.push({ fit, polyline: piece.pts, color: piece.color, name: '', value: '', label: false, width: SKETCH_LINE.selected, drawOrder: 4.6, opacity: 1 })
        }
      }
    }
    // Fitted cubic poles generally lie off the curve. Their dashed control
    // polygon explains what the square grips control without replacing the
    // exact spline with that polygon.
    for (const e of sketch.entities) {
      if (e.kind !== 'spline' || !(e.controlKnots || e.periodicControl) ||
        !sketchPointVisible(useRePrefs.getState().sketchControlPoints, selected.has(e.id), lit.has(e.id))) continue
      for (const fit of controlPolygonMarks(e.closed ? [...e.pts, e.pts[0]] : e.pts, view.unitsPerScreenPx()))
        items.push({fit, color: palette.construction, name:'', value:'', label:false, width:1, drawOrder:3.8})
    }
    view.setFlatElements(items)
    // A dot on every end of a line or an arc: where one piece stops and the
    // next begins, which a run of fitted pieces in one colour does not say.
    const dots: { at: Vec2; color: string; size: number; shape?: 'round' | 'square' }[] = []
    // A spline's fit points too: what it is drawn through, and dragged by.
    // Drawn all the time, as QUICKSURFACE does with Control Points off (read
    // live, 2026-11-10): a line's ends, an arc's ends, a circle's centre, a
    // spline's points. A line's middle grip shows only on the piece in hand.
    for (const e of sketch.entities) {
      if (e.kind === 'point') continue
      const inHand = sketchPointVisible(useRePrefs.getState().sketchControlPoints, selected.has(e.id), lit.has(e.id))
      for (const {at, point} of sketchGrips(e, selected.has(e.id) && draft.tool === 'select')) {
        if (!sketchGripShown(e.kind, at, inHand) || (e.kind === 'arc' && (at === 'p0' || at === 'center') && !inHand)) continue
        dots.push({ at: point, color: '#111111', size: SKETCH_DOT.end, shape: 'square' })
      }
    }
    // A square on every point the snap bar has switched on that has none of
    // its own: the quadrant points of circles and arcs, the middle of a
    // line, an arc's centre — something to aim a drawn end or a dimension
    // at. Lighter than the grips: they are places to land, not handles.
    const bar = useSnapFilter.getState().context
    const shown = bar && bar !== 'measure' ? snapFlags(bar) : null
    if (shown) {
      for (const e of sketch.entities) {
        if (e.kind === 'arc' && bar !== 'sketchPick' && !sketchPointVisible(useRePrefs.getState().sketchControlPoints, selected.has(e.id), lit.has(e.id))) continue
        if (shown.quadrant && !(draft.tool === 'select' && selected.has(e.id) && e.kind === 'circle')) for (const q of quadrantsOf(e)) dots.push({ at: q.point, color: SNAP_POINT_COLOR, size: SKETCH_DOT.end, shape: 'square' })
        if (bar === 'sketchPick' && shown.center && e.kind === 'arc') dots.push({ at: e.c, color: SNAP_POINT_COLOR, size: SKETCH_DOT.end, shape: 'square' })
        if (shown.midpoint && e.kind === 'line') dots.push({ at: anchorPoint(e, 'center'), color: SNAP_POINT_COLOR, size: SKETCH_DOT.end, shape: 'square' })
      }
    }
    for (const p of picks) {
      if (p.kind !== 'point') continue
      const e = entityOf(sketch, p.anchor.entity)
      if (e) dots.push({ at: anchorPoint(e, p.anchor.at), color: palette.selected, size: SKETCH_DOT.picked })
    }
    void picked
    for (const at of litPoints) dots.push({ at, color: palette.hover, size: SKETCH_DOT.hover })
    // The origin, as every CAD sketcher marks it: a dot in the datum colour
    // at the sheet's zero, where the traces cross — a snap for the tools.
    if (originOnSheet.current) dots.push({ at: [0, 0], color: palette.datum, size: SKETCH_DOT.origin })
    view.setFlatDots(dots)
  }

  const pushSketch = () => {
    const view = scene()
    const draft = useReverse.getState().sketchDraft
    if (!view) return
    if (!draft) {
      view.setFlatElements([])
      view.setFlatDots([])
      view.setFlatFills([])
      view.setDraftMarks([], null)
      view.setNotes([])
      view.setFlatDimensions([])
      view.setCursor('')
      view.setBoxSelect(false)
      hovered.current = { key: '', pick: null }
      hover.current = null
      pointed.current = null
      placing.current = null
      return
    }
    const sketch = draft.sketch
    const palette = colors()
    // With the Select tool a drag over the bare sheet draws a selection
    // box; with any other the drag pans, as it does while drawing.
    view.setBoxSelect(draft.tool === 'select')
    pushPieces()
    // Every closed region as a translucent face, its holes cut out: a
    // profile that closes reads as a face, one that does not as lines.
    view.setFlatFills(
      draft.found.map((r) => ({ polygon: r.outer.polygon, holes: r.holes.map((h) => h.polygon), color: palette.region, opacity: 0.16 })),
    )
    pushPreview()

    // Relation glyphs as notes, dimensions as callouts. A glyph is lifted a
    // few pixels off its spot (the `glyph` class), the way CAD draws a
    // constraint beside its entity: sitting on the line's middle or on a
    // corner it would take the press meant to drag the piece.
    // The display preference controls glyphs independently of dimensions.
    // A relation selected in the panel remains visible for editing.
    const showGlyphs = useRePrefs.getState().sketchRelations
    const notes: { id: number; text: string; at: Vec2; editing: boolean; className?: string; tip?: string; iconPath?: string; slot?: number }[] = []
    // With a tool in hand a click belongs to the tool: a glyph in the way
    // of a line's end or an arc's point must not take it (it took the first
    // click of an arc begun beside a rectangle's side). Glyphs are picked
    // with the Modify tool.
    const glyphClass = draft.tool === 'select' ? 'glyph unspread' : 'glyph unspread passive'
    for (const c of sketch.constraints) {
      if (isDimension(c)) continue
      if (!showGlyphs && draft.selectedConstraint !== c.id) continue
      const glyph = GLYPHS[c.kind]
      const at = glyphSpot(c, sketch)
      if (glyph && at) notes.push({ id: c.id, text: glyph, at, editing: draft.selectedConstraint === c.id, className: c.kind === 'coincident' ? glyphClass + ' coincident' : glyphClass, tip: relationName(c.kind), iconPath: sketchIconPaths[c.kind as SketchCommandIconName] })
    }
    for (const e of fixedPieces(sketch)) {
      const id = fixId(e.id)
      if (!showGlyphs && draft.selectedConstraint !== id) continue
      notes.push({ id, text: FIX_GLYPH, at: fixSpot(e), editing: draft.selectedConstraint === id, className: glyphClass, tip: 'Fix', iconPath: sketchIconPaths.fix })
    }
    // Glyphs that mark the same spot — a line's Horizontal and its Equal, a
    // corner's Coincident and its Tangent — stand side by side in a row, as
    // QUICKSURFACE and every CAD sketcher lay them out: stacked on one spot
    // only the top one could be seen or clicked, and which one was on top
    // changed as the view moved.
    const rows = new Map<string, number>()
    for (const n of notes) {
      const spot = `${n.at[0].toFixed(4)},${n.at[1].toFixed(4)}`
      const slot = rows.get(spot) ?? 0
      rows.set(spot, slot + 1)
      if (slot > 0) n.slot = slot
    }
    view.setNotes(notes)
    pushDimensions()
    // A dimension handed over for typing — just put down, or clicked again
    // with the Dimension tool — opens its number where it is.
    if (draft.dimFocus !== focusSeen.current) {
      focusSeen.current = draft.dimFocus
      if (draft.selectedConstraint !== null) view.openDimension(draft.selectedConstraint)
    }
  }

  /** The dimensions, as a drawing carries them. The one in hand is written
   *  where the cursor is, and while it is none of them takes a click — the
   *  click that puts it down goes through to the sheet. */
  const pushDimensions = () => {
    const view = scene()
    const draft = useReverse.getState().sketchDraft
    if (!view || !draft) return
    const sketch = draft.sketch
    if (placing.current && placing.current.id !== draft.dimMade) placing.current = null
    const held = placing.current
    const b = sketchBounds(sketch)
    const lift = b ? 0.03 * Math.hypot(b.max[0] - b.min[0], b.max[1] - b.min[1]) : 1
    const traces = datumTraces(draft.frame)
    // Lengths are written, and their fields open, in the units shown; what
    // is typed is read back into millimetres by the label's handler.
    const units = usePrefs.getState().units
    const dims: SketchDimensionItem[] = []
    let heldValue: { id: number; value: number } | null = null
    // A dimension the solve could not meet is marked, as QUICKSURFACE turns
    // an overdefining dimension yellow.
    const unmetIds = overdefiningOf(draft.report, sketch, traces)
    for (const c of sketch.constraints) {
      if (!isDimension(c)) continue
      if (!useRePrefs.getState().sketchDimensions && c.id !== draft.dimMade && c.id !== draft.selectedConstraint) continue
      // An angle in hand follows the cursor's sector, its arc and number live.
      const sector = held?.id === c.id && c.kind === 'angle' ? angleForSector(sketch, c.a, c.b, held.at) : null
      // A distance between two points in hand is level, plumb or straight by
      // where the cursor stands.
      const axis = held?.id === c.id ? distanceAxisAt(c, sketch, held.at) : null
      const live = sector && c.kind === 'angle' ? { ...c, sector: sector.sector, value: sector.value } : axis ? withDistanceAxis(c, axis) : c
      if (sector) heldValue = { id: c.id, value: sector.value }
      else if (axis) heldValue = { id: c.id, value: axis.value }
      const place = held?.id === c.id ? dimPlaceAt(live, sketch, held.at, traces) : null
      const shape = dimShape(place ? { ...live, place } : live, sketch, traces, lift)
      if (!shape) continue
      const text = dimensionFieldText(live, units)
      dims.push({ shape, value: dimensionText(live, units), ...(unmetIds.has(c.id) ? { className: 'overdefined' } : c.driven ? { className: 'driven' } : {}), selected: draft.selectedConstraint === c.id && draft.dimMade == null && draft.tool === 'select', ...(draft.dimMade == null && (draft.tool === 'select' || draft.tool === 'dimension') ? { edit: { id: c.id, value: c.value, ...(text !== undefined ? { text } : {}) } } : {}) })
    }
    view.setSketchDimensions(dims, { color: colors().dimension, className: 'sketch-dim unspread' })
    useHeldDimension.getState().setHeld(heldValue)
  }

  const showGrid = useRePrefs((s) => s.sketchGrid)
  const chainsVersion = useReverse((s) => s.chainsVersion)
  const draftOpen = useReverse((s) => s.sketchDraft !== null)
  useEffect(() => {
    pushSheet()
    pushSketch()
    // Runs on the listed dependencies only, not on everything it reads.
  }, [chainsVersion, draftOpen, showGrid])

  const draft = useReverse((s) => s.sketchDraft)
  // The snap bar shows the switches of the tool in hand: what a drawn point
  // lands on, or what Dimension and Coincident take.
  const snapTool = useReverse((s) => (s.sketchDraft && !s.sketchDraft.placing ? s.sketchDraft.tool : null))
  const snapRelation = useReverse((s) => s.sketchDraft?.armedRelation ?? null)
  const pickFlags = useSnapFilter((s) => s.flags.pick)
  const pickAll = useSnapFilter((s) => s.all.pick)
  const drawFlags = useSnapFilter((s) => s.flags.draw)
  const drawAll = useSnapFilter((s) => s.all.draw)
  const barContext = useSnapFilter((s) => s.context)
  useEffect(() => {
    const bar = useSnapFilter.getState()
    // While Measure is open the bar is the Measure's: the mesh's switches,
    // or a sketch's Pick switches for its Sketch way.
    if (useMeasureTool.getState().open) return
    const coincident = snapTool === 'relation' && snapRelation === 'coincident'
    const none = snapTool === null || snapTool === 'relation' || snapTool === 'fillet' || snapTool === 'chamfer' || snapTool === 'project'
    bar.setContext(snapTool === 'dimension' || coincident ? 'sketchPick' : none ? null : 'draw')
    return () => {
      if (!useMeasureTool.getState().open) useSnapFilter.getState().setContext(null)
    }
  }, [snapTool, snapRelation])
  const showRelations = useRePrefs((s) => s.sketchRelations)
  const showDimensions = useRePrefs((s) => s.sketchDimensions)
  const showControlPoints = useRePrefs((s) => s.sketchControlPoints)
  const combOn = useSketchCurvature((s) => s.on)
  const brushPreview = useSketchBrush((s) => s.preview)
  const brushOpen = useSketchBrush((s) => s.open)
  const combState = useSketchCurvature((s) => s)
  const analysisOn = useSketchAnalysis((s) => s.on)
  const analysisTolerance = useSketchAnalysis((s) => s.toleranceMm)
  const analysisMode = useSketchAnalysis((s) => s.mode)
  const dark = usePrefs((s) => s.dark)
  const units = usePrefs((s) => s.units)
  useEffect(pushSketch, [draft, pickFlags, pickAll, drawFlags, drawAll, barContext, showRelations, showDimensions, showControlPoints, combOn, combState, brushPreview, brushOpen, dark, units, analysisOn, analysisTolerance, analysisMode, chainsVersion])
  useEffect(() => {
    scene()?.setEdgeColor(colors().slice, colors().sliceOpacity)
    // Runs on the listed dependencies only, not on everything it reads.
  }, [dark])

  return {
    onReady: (view: FlatScene | null) => {
      sceneRef.current = view
      if (view) {
        // A relation's glyph or a dimension's number pointed at lights what
        // it holds.
        const point = (id: number | null) => {
          if (pointed.current === id) return
          pointed.current = id
          pushPieces()
        }
        view.onNoteHover = point
        view.onDimensionHover = point
        // A selection box lights what it would take as it is dragged, and
        // takes it when let go.
        view.onBoxDrag = (box) => {
          const sketch = useReverse.getState().sketchDraft?.sketch
          const ids = box && sketch ? piecesInBox(sketch, box.corners, box.crossing) : null
          const key = ids ? ids.join(',') : null
          if (key === (boxed.current?.key ?? null)) return
          boxed.current = ids && key !== null ? { key, ids } : null
          pushPieces()
        }
        view.onBoxSelect = (box) => useReverse.getState().sketchBoxSelect(box.corners, box.crossing, box.additive)
        // The Spline tool's points in hand are pins on the sheet, which take
        // the click themselves: the last one clicked again ends the curve,
        // the first one closes it; a pin dragged moves its point.
        view.onPinClick = (index) => {
          const s = useReverse.getState()
          const d = s.sketchDraft
          if (d?.tool !== 'spline') return
          if (index === 0 && d.pending.length >= 3) s.finishSpline(true)
          else if (index === d.pending.length - 1) s.finishSpline()
        }
        view.onPickDrag = (index, p) => {
          const s = useReverse.getState()
          if (s.sketchDraft?.tool === 'spline') s.moveSplinePoint(index, p)
        }
        // A sheet laid anew over a sketch already open opens nothing.
        focusSeen.current = useReverse.getState().sketchDraft?.dimFocus
        laidBounds.current = null
        pushSheet()
        pushSketch()
        // The sheet is framed: the part swings round to lie under it.
        // Before the sheet's first tick, so no snap gets there first.
        const v = view.sheetView()
        onView(v.centre, v.unitsPerScreenPx, true)
      }
    },
    /** The sheet panned, zoomed or was re-framed: the part follows. */
    onViewChange: (centre: Vec2, unitsPerScreenPx: number) => onView(centre, unitsPerScreenPx, false),
    /** The cursor moved over the sheet (or left it): the ghost follows. */
    onHover: (p: Vec2 | null, radius: number, raw: boolean) => {
      const before = hover.current
      hover.current = p ? { p, radius, raw } : null
      if (before === null && hover.current === null) return
      pushPreview()
    },
    /** The hand with a tangent arc in it moved, or let go (null): the arc
     *  is drawn from the chain's last end to where it would land. */
    onArcDrag: (p: Vec2 | null, radius: number, raw: boolean) => {
      arcDrag.current = p ? { p, radius, raw } : null
      pushPreview()
    },
    snapFor,
    /** What the Project tool would take at a sheet point, or null. */
    projectableAt: (p: Vec2, radius: number) => projectableAt(candidates(), p, radius),
  }
}
