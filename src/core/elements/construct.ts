// SPDX-License-Identifier: AGPL-3.0-only
// Every way an element is created, as the creation UI offers them — fitted to
// the scan, picked on it, or constructed from other elements and typed-in
// numbers — and the geometry of the constructed ones. A construction keeps
// only its references and parameters and is evaluated again whenever a source
// changes; even a number found on the scan, a centroid or a symmetry plane,
// is carried as a parameter, so the element rebuilds, moves and saves exactly
// like one typed in by hand.

import type { CircleFit, ConeFit, CylinderFit, ElementKind, SphereFit, FitData, LineFit, PlaneFit, PointFit, Vec3 } from '../types'
import {
  acuteAngle,
  add,
  addScaled,
  closestBetweenLines,
  cross,
  dot,
  footOnLine,
  len,
  mid,
  normalize,
  scale,
  sub,
} from '../vec'
import { orthoBasis } from '../fit/linalg'
import { curvedStation, ellipsePathSpans, splinePathSpans, type CurveSpan } from './pathCurves'
import { fmtLen, type DisplayUnits } from '../units'
import type { RefRole } from './refs'
import { refAxis, refPlane, refPoint } from './refs'

/** A degenerate construction — the message is written for the user. */
export class ConstructionError extends Error {}

export interface SlotSpec {
  role: RefRole
  also?: RefRole
  label: string
  /** Narrows the slot beyond its role to specific element kinds — an
   *  intersection with a cylinder needs the cylinder itself, not any axis. */
  kinds?: readonly ElementKind[]
}

export interface ParamSpec {
  key: string
  label: string
  /** A length: held in millimetres, typed and shown in the display units. */
  unit?: 'mm' // units-ok: an id, the field writes unitWord
  /** Not offered for typing: the number is found from the scan and carried
   *  in the params so the element rebuilds, moves and saves like any typed
   *  one — a centroid, a symmetry plane. */
  hidden?: boolean
}

const found = (p: ParamSpec): ParamSpec => ({ ...p, hidden: true })

/** One way of creating an element. `fit` and `pick` run the existing
 *  click-on-the-scan flow; `construct` builds geometry from other elements
 *  and/or typed-in numbers, evaluated by evaluateConstruction below. */
export interface CreationMethod {
  id: string
  kind: ElementKind
  mode: 'fit' | 'pick' | 'construct'
  label: string
  hint: string
  slots: SlotSpec[]
  params: ParamSpec[]
  /** Picks needed before a pick-mode method has a result — one for a point,
   *  three for a circle. Further picks refine rather than replace. */
  minPicks?: number
  /** A construction that searches the scan and can be confined to a surface
   *  marked by hand — the same brush a fit is confined with. */
  surface?: boolean
  /** False for a method no one picks: a QUICKSURFACE project's fitted
   *  primitives come in through it (qsfProject), and it is offered in no
   *  list — the Cylinder panel's methods stay as they were. */
  listed?: false
  defaults?: readonly number[]
}

/** Whether a method's draft can take a hand-marked surface: every fit, and
 *  the constructions that search the scan. */
export function takesSurface(m: CreationMethod): boolean {
  return m.mode === 'fit' || m.surface === true
}

const XYZ: ParamSpec[] = [
  { key: 'x', label: 'X', unit: 'mm' }, // units-ok: an id
  { key: 'y', label: 'Y', unit: 'mm' }, // units-ok: an id
  { key: 'z', label: 'Z', unit: 'mm' }, // units-ok: an id
]

const coordinates = (prefix: string, label: string) =>
  XYZ.map((p) => ({ ...p, key: prefix + p.key, label: label + ' ' + p.label }))
const direction = (label: string): ParamSpec[] =>
  XYZ.map((p) => ({ key: 'n' + p.key, label: label + ' ' + p.label }))
const length = (key: string, label: string): ParamSpec => ({ key, label, unit: 'mm' }) // units-ok: canonical length parameter ID
const plane = (label: string): SlotSpec => ({ label, role: 'plane' })
const axis = (label: string): SlotSpec => ({ label, role: 'axis', kinds: ['line', 'cylinder', 'cone'] })
const support = (label: string): SlotSpec => ({ ...axis(label), also: 'plane', kinds: ['plane', 'line', 'cylinder', 'cone'] })
const centre = (label: string): SlotSpec => ({ label, role: 'point' })

const basePoint = coordinates('p', 'Base point')
const axisFields = direction('Direction')
const planeFields = [...direction('Normal'), ...coordinates('p', 'Point')]
const cylinderFields = [...basePoint, ...axisFields, length('d', 'Diameter'), length('length', 'Length'), found({ key: 'solid', label: 'Solid' })]
const coneFields = [...basePoint, ...axisFields, { key: 'half', label: 'Semi-angle (°)' }, length('offset', 'Offset'), length('length', 'Length'), found({ key: 'solid', label: 'Solid' })]
const make = (kind: ElementKind, id: string, label: string, slots: SlotSpec[], params: ParamSpec[], defaults?: readonly number[]): CreationMethod =>
  ({ kind, id, label, slots, params, defaults, mode: 'construct', listed: false, hint: label })

export const CONSTRUCT_METHODS = [
  make('plane', 'plane-typed', 'Type In', [], planeFields, [0, 0, 1, 0, 0, 0, 0]),
  make('plane', 'plane-from-view', 'Plane from current view', [], planeFields),
  make('plane', 'plane-from-sketch', 'Plane from 2D sketch', [], planeFields),
  make('plane', 'plane-from-cad', 'Plane from selected CAD face', [], planeFields),
  make('plane', 'plane-relative', 'From another plane', [plane('Source plane')], [{ key: 'tilt', label: 'Tilt (°)' }, { key: 'turn', label: 'Rotate (°)' }, length('offset', 'Offset')], [0, 0, 0]),
  make('plane', 'plane-perpendicular', 'Perpendicular to', [axis('Direction'), centre('Through point')], []),
  make('plane', 'plane-primitives', 'From primitives', [support('Primitive'), centre('Through point')], []),
  make('plane', 'plane-path', 'Plane along path', [], [{ key: 'station', label: 'Offset' }, found({ key: 'relative', label: 'Relative' })], [0, 1]),
  make('plane', 'plane-sketch-line', 'Plane through sketch line', [], [{ key: 'angle', label: 'Rotation (°)' }], [90]),
  make('cylinder', 'cylinder-typed', 'Type In', [], cylinderFields, [0, 0, 0, 0, 0, 1, 2, 10, 1]),
  make('cylinder', 'cylinder-from-cad', 'Cylinder from selected CAD face', [], cylinderFields),
  make('cylinder', 'cylinder-coincident', 'From another cylinder / cone', [{ ...axis('Coincident with'), kinds: ['cylinder', 'cone'] }], cylinderFields.slice(6), [2, 10, 1]),
  make('cone', 'cone-typed', 'Type In', [], coneFields, [0, 0, 0, 0, 0, 1, 25, 10, 20, 0]),
  make('cone', 'cone-from-cad', 'Cone from selected CAD face', [], coneFields),
  make('sphere', 'sphere-typed', 'Type In', [], [...coordinates('c', 'Centre'), length('d', 'Diameter')], [0, 0, 0, 2]),
  make('sphere', 'sphere-coincident', 'From another sphere', [{ ...centre('Coincident with'), kinds: ['sphere'] }], [length('d', 'New diameter')], [2]),
  make('line', 'line-typed', 'Type In', [], [...coordinates('a', 'Start point'), ...coordinates('b', 'End point')], [0, 0, 0, 10, 0, 0]),
  make('line', 'line-primitives', 'From primitives', [support('Primitive A'), support('Primitive B')], []),
  make('line', 'line-average', 'From other primitives (average line)', [axis('Axis')], []),
  make('point', 'point-typed', 'Type In', [], XYZ, [0, 0, 0]),
  make('point', 'point-line-middle', 'Line middle point', [{ ...axis('Line'), kinds: ['line'] }], []),
  make('point', 'point-three-planes', 'Three planes', [plane('Plane A'), plane('Plane B'), plane('Plane C')], []),
]

export const CREATION_METHODS: readonly CreationMethod[] = [
  ...CONSTRUCT_METHODS,
  // ---- Point ---------------------------------------------------------------
  {
    id: 'pick',
    kind: 'point',
    mode: 'pick',
    label: 'Pick on scan',
    hint: 'Click the point on the scan you want to measure to.',
    slots: [],
    params: [],
  },
  {
    id: 'point-coords',
    kind: 'point',
    mode: 'construct',
    label: 'From coordinates',
    hint: 'A fixed reference point, e.g. a datum from the drawing.',
    slots: [],
    params: XYZ,
  },
  {
    id: 'point-centroid',
    kind: 'point',
    mode: 'construct',
    label: 'Centroid of the scan',
    hint: 'The centre of the volume the scan encloses, read off the mesh the moment this is chosen. An open scan gets the centre of its surface instead, and says so; a marked surface gets the centre of the marking.',
    slots: [],
    params: XYZ.map(found),
    surface: true,
  },
  {
    id: 'point-midpoint',
    kind: 'point',
    mode: 'construct',
    label: 'Midpoint of two points',
    hint: 'Halfway between two points or sphere centers.',
    slots: [
      { role: 'point', label: 'Point A' },
      { role: 'point', label: 'Point B' },
    ],
    params: [],
  },
  {
    id: 'point-line-plane',
    kind: 'point',
    mode: 'construct',
    label: 'Line–plane intersection',
    hint: 'Where a line or cylinder axis pierces a plane.',
    slots: [
      { role: 'axis', label: 'Line or cylinder' },
      { role: 'plane', label: 'Plane' },
    ],
    params: [],
  },
  // ---- Line ----------------------------------------------------------------
  {
    id: 'line-two-points',
    kind: 'line',
    mode: 'construct',
    label: 'Through two points',
    hint: 'The line through two points or sphere centers.',
    slots: [
      { role: 'point', label: 'Point A' },
      { role: 'point', label: 'Point B' },
    ],
    params: [],
  },
  {
    id: 'line-axis',
    kind: 'line',
    mode: 'construct',
    label: 'Cylinder axis',
    hint: "A cylinder's axis as a standalone line element.",
    slots: [{ role: 'axis', label: 'Cylinder' }],
    params: [],
  },
  {
    id: 'line-plane-plane',
    kind: 'line',
    mode: 'construct',
    label: 'Plane–plane intersection',
    hint: 'The edge line where two planes meet.',
    slots: [
      { role: 'plane', label: 'Plane A' },
      { role: 'plane', label: 'Plane B' },
    ],
    params: [],
  },
  // ---- Plane ---------------------------------------------------------------
  {
    id: 'fit',
    kind: 'line',
    mode: 'fit',
    label: 'Fit marked edge',
    hint: 'Mark a narrow edge, then fit a line to those points.',
    slots: [],
    params: [],
  },
  {
    id: 'fit',
    kind: 'plane',
    mode: 'fit',
    label: 'Fit to scan',
    hint: 'Click a point on the flat surface in the 3D view.',
    slots: [],
    params: [],
  },
  {
    id: 'plane-three-points',
    kind: 'plane',
    mode: 'construct',
    label: 'Through three points',
    hint: 'The plane spanned by three points or sphere centers.',
    slots: [
      { role: 'point', label: 'Point A' },
      { role: 'point', label: 'Point B' },
      { role: 'point', label: 'Point C' },
    ],
    params: [],
  },
  {
    id: 'plane-offset',
    kind: 'plane',
    mode: 'construct',
    label: 'Offset from plane',
    hint: 'A parallel plane, shifted along the source normal.',
    slots: [{ role: 'plane', label: 'Plane' }],
    params: [{ key: 'offset', label: 'Offset', unit: 'mm' }], // units-ok: an id
  },
  {
    id: 'plane-midplane',
    kind: 'plane',
    mode: 'construct',
    label: 'Midplane of two planes',
    hint: 'The symmetry plane between two (near-parallel) planes.',
    slots: [
      { role: 'plane', label: 'Plane A' },
      { role: 'plane', label: 'Plane B' },
    ],
    params: [],
  },
  {
    id: 'plane-coords',
    kind: 'plane',
    mode: 'construct',
    label: 'From coordinates',
    hint: 'A fixed datum plane: a normal direction and a point it passes through.',
    slots: [],
    params: [
      { key: 'nx', label: 'Normal X' },
      { key: 'ny', label: 'Normal Y' },
      { key: 'nz', label: 'Normal Z' },
      ...XYZ.map((p) => ({ ...p, key: 'p' + p.key, label: 'Point ' + p.label })),
    ],
  },
  {
    id: 'plane-symmetry',
    kind: 'plane',
    mode: 'construct',
    label: 'Symmetry plane of the scan',
    hint: 'The mirror plane the part matches itself across, found by reflecting the scan and fitting the reflection back onto it — from the best of the three principal planes, or from a plane you choose as the seed. Mark the surface by hand to keep a fixture or a broken patch out of the search.',
    slots: [],
    params: [
      found({ key: 'nx', label: 'Normal X' }),
      found({ key: 'ny', label: 'Normal Y' }),
      found({ key: 'nz', label: 'Normal Z' }),
      ...XYZ.map((p) => found({ ...p, key: 'p' + p.key, label: 'Point ' + p.label })),
      found({ key: 'rms', label: 'Mirror RMS', unit: 'mm' }), // units-ok: an id
      found({ key: 'matched', label: 'Matched samples' }),
      found({ key: 'sampled', label: 'Samples' }),
    ],
    surface: true,
  },
  // ---- Sphere / Cylinder / Cone --------------------------------------------
  {
    id: 'fit',
    kind: 'sphere',
    mode: 'fit',
    label: 'Fit to scan',
    hint: 'Click a point on the sphere in the 3D view.',
    slots: [],
    params: [],
  },
  {
    id: 'fit',
    kind: 'cylinder',
    mode: 'fit',
    label: 'Fit to scan',
    hint: 'Click a point on the cylindrical surface in the 3D view.',
    slots: [],
    params: [],
  },
  {
    id: 'fit',
    kind: 'cone',
    mode: 'fit',
    label: 'Fit to scan',
    hint: 'Click a point on the tapered surface in the 3D view.',
    slots: [],
    params: [],
  },
  {
    id: 'fit',
    kind: 'torus',
    mode: 'fit',
    label: 'Fit to scan',
    hint: 'Click a point on the middle of a round — a fillet, a bend, an O-ring seat — in the 3D view.',
    slots: [],
    params: [],
  },
  // ---- Circle ----------------------------------------------------------------
  {
    id: 'circle-points',
    kind: 'circle',
    mode: 'pick',
    label: 'Through picked points (3+)',
    hint: 'Click three or more points around the feature — a hole rim, a boss edge. More points refine the fit.',
    slots: [],
    params: [],
    minPicks: 3,
  },
  {
    id: 'circle-plane-cylinder',
    kind: 'circle',
    mode: 'construct',
    label: 'Plane–cylinder intersection',
    hint: "The circle where a cylinder crosses a plane — a bore's rim, a boss at its base.",
    slots: [
      { role: 'plane', label: 'Plane' },
      { role: 'axis', label: 'Cylinder', kinds: ['cylinder'] },
    ],
    params: [],
  },
  {
    id: 'circle-plane-sphere',
    kind: 'circle',
    mode: 'construct',
    label: 'Plane–sphere intersection',
    hint: 'The circle where a sphere crosses a plane.',
    slots: [
      { role: 'plane', label: 'Plane' },
      { role: 'point', label: 'Sphere', kinds: ['sphere'] },
    ],
    params: [],
  },
  {
    id: 'circle-coords',
    kind: 'circle',
    mode: 'construct',
    label: 'From coordinates',
    hint: 'A fixed reference circle: its diameter, the normal of its plane and its center.',
    slots: [],
    params: [
      { key: 'd', label: 'Diameter', unit: 'mm' }, // units-ok: an id
      { key: 'nx', label: 'Normal X' },
      { key: 'ny', label: 'Normal Y' },
      { key: 'nz', label: 'Normal Z' },
      ...XYZ.map((p) => ({ ...p, key: 'c' + p.key, label: 'Center ' + p.label })),
    ],
  },
  {
    id: 'cylinder-imported',
    kind: 'cylinder',
    mode: 'construct',
    label: 'From a QUICKSURFACE project',
    hint: 'A cylinder QUICKSURFACE fitted, as its project file holds it: a point on the axis where the surface starts, the axis, the radius, the length and the fit RMS.',
    slots: [],
    listed: false,
    params: [
      ...XYZ.map((p) => found({ ...p, key: 'p' + p.key, label: 'Start ' + p.label })),
      found({ key: 'ax', label: 'Axis X' }),
      found({ key: 'ay', label: 'Axis Y' }),
      found({ key: 'az', label: 'Axis Z' }),
      found({ key: 'r', label: 'Radius', unit: 'mm' }), // units-ok: an id
      found({ key: 'len', label: 'Length', unit: 'mm' }), // units-ok: an id
      found({ key: 'rms', label: 'Fit RMS', unit: 'mm' }), // units-ok: an id
    ],
  },
  {
    id: 'cone-imported',
    kind: 'cone',
    mode: 'construct',
    label: 'From a QUICKSURFACE project',
    hint: 'A cone QUICKSURFACE fitted, as its project file holds it: the apex, the axis, the half angle, how far from the apex the surface starts, its length and the fit RMS.',
    slots: [],
    listed: false,
    params: [
      ...XYZ.map((p) => found({ ...p, key: 'p' + p.key, label: 'Apex ' + p.label })),
      found({ key: 'ax', label: 'Axis X' }),
      found({ key: 'ay', label: 'Axis Y' }),
      found({ key: 'az', label: 'Axis Z' }),
      found({ key: 'half', label: 'Half angle (rad)' }),
      found({ key: 'from', label: 'Start from apex', unit: 'mm' }), // units-ok: an id
      found({ key: 'len', label: 'Length', unit: 'mm' }), // units-ok: an id
      found({ key: 'rms', label: 'Fit RMS', unit: 'mm' }), // units-ok: an id
    ],
  },
  {
    id: 'sphere-imported',
    kind: 'sphere',
    mode: 'construct',
    label: 'From a QUICKSURFACE project',
    hint: 'A sphere QUICKSURFACE fitted, as its project file holds it: the centre, the radius and the fit RMS.',
    slots: [],
    listed: false,
    params: [
      ...XYZ.map((p) => found({ ...p, key: 'c' + p.key, label: 'Center ' + p.label })),
      found({ key: 'r', label: 'Radius', unit: 'mm' }), // units-ok: an id
      found({ key: 'rms', label: 'Fit RMS', unit: 'mm' }), // units-ok: an id
    ],
  },
]

export function methodsForKind(kind: ElementKind): CreationMethod[] {
  return CREATION_METHODS.filter((m) => m.kind === kind && m.listed !== false)
}

export function creationMethod(kind: ElementKind, id: string): CreationMethod {
  const m = CREATION_METHODS.find((c) => c.kind === kind && c.id === id)
  if (!m) throw new Error(`Unknown creation method "${id}" for ${kind}.`)
  return m
}

/** Zero residual block for picked/constructed geometry. */
const NO_FIT_STATS = { sigma: 0, usedPoints: 0, regionSize: 0 }

export function rotateDirection(vector: Vec3, axis: Vec3, degrees: number): Vec3 {
  const radians = degrees * Math.PI / 180
  const cos = Math.cos(radians)
  return addScaled(addScaled(scale(vector, cos), cross(axis, vector), Math.sin(radians)), axis, dot(axis, vector) * (1 - cos))
}

type PathStation = { point: Vec3; tangent: Vec3; length: number }

function stationDistance(offset: number, relative: number, length: number): number {
  if (!Number.isFinite(length) || !(length > 1e-9)) throw new ConstructionError('The curve has no length.')
  const limit = relative ? 100 : length
  if (offset < 0 || offset > limit + 1e-9) throw new ConstructionError('The offset is outside the path.')
  return relative ? length * (Math.min(offset, 100) / 100) : Math.min(offset, length)
}

/** Shape 2 stores four world-space poles per cubic span. */
function cubicPathStation(params: number[], offset: number, relative: number): PathStation {
  if ((params.length - 3) % 12 !== 0) throw new ConstructionError('The curve data is incomplete.')
  const spans: CurveSpan[] = []
  for (let i = 3; i < params.length; i += 12) {
    const a = params.slice(i, i + 3) as Vec3
    const b = params.slice(i + 3, i + 6) as Vec3
    const c = params.slice(i + 6, i + 9) as Vec3
    const d = params.slice(i + 9, i + 12) as Vec3
    const ab = sub(b, a), bc = sub(c, b), cd = sub(d, c)
    const derivative = (u: number) => addScaled(addScaled(scale(ab, 3 * (1 - u) ** 2), bc, 6 * u * (1 - u)), cd, 3 * u * u)
    const point = (u: number) => {
      if (u === 1) return d
      const v = 1 - u
      return addScaled(addScaled(addScaled(a, ab, 1 - v ** 3), bc, u * u * (3 - 2 * u)), cd, u ** 3)
    }
    spans.push({ derivative, point })
  }
  return requireCurvedStation(spans, offset, relative)
}

function requireCurvedStation(spans: CurveSpan[], offset: number, relative: number): PathStation {
  const station = curvedStation(spans, offset, relative)
  if (!station) throw new ConstructionError('The curve or its offset is invalid.')
  return station
}

export function pathStation(params: number[]): PathStation {
  const [offset, relative, shape] = params
  const a = params.slice(3, 6) as Vec3
  const b = params.slice(6, 9) as Vec3
  if (!Number.isFinite(offset) || b.length !== 3) throw new ConstructionError('Pick a curve and enter its offset.')
  if (shape === 2) return cubicPathStation(params, offset, relative)
  if (shape === 3) return requireCurvedStation(splinePathSpans(params.slice(3)), offset, relative)
  if (shape === 4) return requireCurvedStation(ellipsePathSpans(params.slice(3)), offset, relative)
  if (shape === 1) {
    const axisValues = params.slice(9, 12)
    const axis = axisValues.length === 3 && axisValues.every(Number.isFinite) ? normalize(axisValues as Vec3) : null
    const sweep = params[12]
    const length = len(b) * Math.abs(sweep)
    const distance = stationDistance(offset, relative, length)
    if (!axis) throw new ConstructionError('The curve has no axis.')
    const fraction = distance / length
    const radial = rotateDirection(b, axis, sweep * fraction * 180 / Math.PI)
    const tangent = normalize(cross(axis, radial))
    if (!tangent) throw new ConstructionError('The curve has no tangent at this offset.')
    return { point: add(a, radial), tangent: scale(tangent, Math.sign(sweep)), length }
  }
  const segments: { a: Vec3; tangent: Vec3; length: number }[] = []
  let start = a
  let length = 0
  for (let i = 6; i + 2 < params.length; i += 3) {
    const end = params.slice(i, i + 3) as Vec3
    const span = sub(end, start)
    const tangent = normalize(span)
    if (tangent) {
      const size = len(span)
      segments.push({ a: start, tangent, length: size })
      length += size
    }
    start = end
  }
  let distance = stationDistance(offset, relative, length)
  for (const segment of segments) {
    if (distance <= segment.length + 1e-9) return { point: addScaled(segment.a, segment.tangent, Math.min(distance, segment.length)), tangent: segment.tangent, length }
    distance -= segment.length
  }
  throw new ConstructionError('The offset is outside the path.')
}

function lineThrough(a: Vec3, b: Vec3): LineFit {
  const delta = sub(b, a)
  const dir = normalize(delta)
  if (!dir) throw new ConstructionError('The two points coincide.')
  return { kind: 'line', center: mid(a, b), dir, length: len(delta), ...NO_FIT_STATS }
}

/** A plane through `center` facing `normal`, drawn at a share of the
 *  part's size since nothing was measured to give it extents. */
function planeAt(center: Vec3, normal: Vec3, fallbackSize: number) {
  const [basisU, basisV] = orthoBasis(normal)
  const extent = Math.max(fallbackSize * 0.3, 1)
  return {
    kind: 'plane' as const,
    center,
    normal,
    basisU,
    basisV,
    extentU: extent,
    extentV: extent,
  }
}

const need = <T>(v: T | null, what: string): T => {
  if (v === null) throw new ConstructionError(`Missing ${what}.`)
  return v
}

function pointOf(fit: FitData, label: string): Vec3 {
  return need(refPoint(fit), `a point from ${label}`)
}

/** Two planes are "parallel" for construction purposes below this angle. */
const INTERSECT_MIN_ANGLE = 0.2

/** How far a cylinder may lean against a plane before their intersection stops
 *  being reported as a circle. It is an ellipse the moment there is any tilt at
 *  all, but below this the major axis is within 0.4 % of the radius — inside
 *  the noise of any fit — while past it the "circle" would be a lie. */
const SECTION_MAX_TILT = 5

/**
 * Build the geometry of a constructed element from its already-resolved
 * source geometries and numeric parameters.
 *
 * `fallbackSize` is a model-scale length (the scan's bounding radius) used to
 * give elements with no inherent extent — coordinate planes and points typed
 * in by hand — something sensible to draw.
 *
 * Throws ConstructionError with a user-facing message on degenerate input.
 */
export function evaluateConstruction(
  method: string,
  refs: FitData[],
  params: number[],
  fallbackSize: number,
): FitData {
  switch (method) {
    case 'point-coords':
    case 'point-typed':
    case 'point-centroid': {
      const [x, y, z] = params
      if (![x, y, z].every(Number.isFinite))
        throw new ConstructionError(
          method === 'point-centroid' ? 'The centroid has not been measured yet.' : 'Enter all three coordinates.',
        )
      return { kind: 'point', center: [x, y, z], ...NO_FIT_STATS } satisfies PointFit
    }

    case 'point-line-middle':
      return { kind: 'point', center: need(refAxis(refs[0]), 'a line').origin, ...NO_FIT_STATS }

    case 'point-three-planes': {
      const [a, b, c] = refs.map((fit) => need(refPlane(fit), 'a plane'))
      const bc = cross(b.normal, c.normal)
      const d = dot(a.normal, bc)
      if (Math.abs(d) < 1e-8) throw new ConstructionError('The planes do not meet at a unique point.')
      const sum = addScaled(addScaled(scale(bc, dot(a.normal, a.center)), cross(c.normal, a.normal), dot(b.normal, b.center)), cross(a.normal, b.normal), dot(c.normal, c.center))
      return { kind: 'point', center: scale(sum, 1 / d), ...NO_FIT_STATS }
    }

    case 'line-typed':
      return lineThrough(params.slice(0, 3) as Vec3, params.slice(3, 6) as Vec3)

    case 'line-primitives': {
      const first = refs[0], second = refs[1]
      if (first.kind === 'plane' && second.kind === 'plane') return evaluateConstruction('line-plane-plane', refs, [], fallbackSize)
      if (first.kind === 'plane' || second.kind === 'plane') {
        const p = need(refPlane(first) ?? refPlane(second), 'a plane')
        const a = need(refAxis(first) ?? refAxis(second), 'an axis')
        const dir = normalize(addScaled(a.dir, p.normal, -dot(a.dir, p.normal)))
        if (!dir) throw new ConstructionError('The axis projects to a point on the plane.')
        const center = addScaled(a.origin, p.normal, -dot(sub(a.origin, p.center), p.normal))
        return { kind: 'line', center, dir, length: Math.max(2 * a.halfLength, fallbackSize * 0.1), ...NO_FIT_STATS }
      }
      const a = need(refAxis(first), 'the first axis'), b = need(refAxis(second), 'the second axis')
      const points = closestBetweenLines(a.origin, a.dir, b.origin, b.dir)
      if (len(sub(points.b, points.a)) > 1e-9) return lineThrough(points.a, points.b)
      const dir = normalize(cross(a.dir, b.dir))
      if (!dir) throw new ConstructionError('The axes coincide.')
      return { kind: 'line', center: points.a, dir, length: Math.max(fallbackSize * 0.1, 1), ...NO_FIT_STATS }
    }

    case 'line-average': {
      const axes = refs.map((fit) => need(refAxis(fit), 'an axis'))
      if (!axes.length) throw new ConstructionError('Select at least one axis.')
      const reference = axes[0].dir
      const dir = normalize(axes.reduce<Vec3>((sum, a) => addScaled(sum, a.dir, dot(a.dir, reference) < 0 ? -1 : 1), [0, 0, 0]))!
      const center = scale(axes.reduce<Vec3>((sum, a) => add(sum, a.origin), [0, 0, 0]), 1 / axes.length)
      return { kind: 'line', center, dir, length: Math.max(...axes.map((a) => 2 * a.halfLength), fallbackSize * 0.1), ...NO_FIT_STATS }
    }

    case 'point-midpoint': {
      const a = pointOf(refs[0], 'point A')
      const b = pointOf(refs[1], 'point B')
      return { kind: 'point', center: mid(a, b), ...NO_FIT_STATS } satisfies PointFit
    }

    case 'point-line-plane': {
      const axis = need(refAxis(refs[0]), 'a line or cylinder axis')
      const pl = need(refPlane(refs[1]), 'the plane')
      // Both are taken as unbounded, as everywhere else here — the pierce point
      // is allowed to sit beyond the measured section of either.
      if (90 - acuteAngle(axis.dir, pl.normal) < INTERSECT_MIN_ANGLE)
        throw new ConstructionError('The line runs parallel to the plane — they never meet.')
      const t = dot(sub(pl.center, axis.origin), pl.normal) / dot(axis.dir, pl.normal)
      return {
        kind: 'point',
        center: addScaled(axis.origin, axis.dir, t),
        ...NO_FIT_STATS,
      } satisfies PointFit
    }

    case 'line-two-points': {
      const a = pointOf(refs[0], 'point A')
      const b = pointOf(refs[1], 'point B')
      const dir = normalize(sub(b, a))
      if (!dir) throw new ConstructionError('The two points coincide — no line direction.')
      return {
        kind: 'line',
        center: mid(a, b),
        dir,
        length: len(sub(b, a)),
        ...NO_FIT_STATS,
      } satisfies LineFit
    }

    case 'line-axis': {
      const axis = need(refAxis(refs[0]), 'an axis from the cylinder')
      return {
        kind: 'line',
        center: axis.origin,
        dir: axis.dir,
        length: Math.max(axis.halfLength * 2, fallbackSize * 0.1),
        ...NO_FIT_STATS,
      } satisfies LineFit
    }

    case 'line-plane-plane': {
      const pa = need(refPlane(refs[0]), 'plane A')
      const pb = need(refPlane(refs[1]), 'plane B')
      if (acuteAngle(pa.normal, pb.normal) < INTERSECT_MIN_ANGLE)
        throw new ConstructionError('The planes are parallel — they have no intersection line.')
      const dirRaw = cross(pa.normal, pb.normal)
      const dir = normalize(dirRaw)!
      // A point on both planes: p = (da·(nb×d) + db·(d×na)) / |d|²
      const da = dot(pa.normal, pa.center)
      const db = dot(pb.normal, pb.center)
      const d2 = dot(dirRaw, dirRaw)
      const p = scale(add(scale(cross(pb.normal, dirRaw), da), scale(cross(dirRaw, pa.normal), db)), 1 / d2)
      // Anchor the drawn segment near the measured patches, not at the
      // algebraic point, which can sit anywhere along the line.
      const anchor = footOnLine(mid(pa.center, pb.center), p, dir)
      const length = Math.max(
        Math.max(pa.extentU, pa.extentV, pb.extentU, pb.extentV) * 2,
        fallbackSize * 0.05,
      )
      return { kind: 'line', center: anchor, dir, length, ...NO_FIT_STATS } satisfies LineFit
    }

    case 'plane-three-points': {
      const a = pointOf(refs[0], 'point A')
      const b = pointOf(refs[1], 'point B')
      const c = pointOf(refs[2], 'point C')
      const ab = sub(b, a)
      const ac = sub(c, a)
      const nRaw = cross(ab, ac)
      const span = Math.max(len(ab), len(ac))
      if (span < 1e-9 || len(nRaw) < 1e-6 * span * span)
        throw new ConstructionError('The three points are collinear — they do not span a plane.')
      const normal = normalize(nRaw)!
      const center: Vec3 = [
        (a[0] + b[0] + c[0]) / 3,
        (a[1] + b[1] + c[1]) / 3,
        (a[2] + b[2] + c[2]) / 3,
      ]
      const basisU = normalize(ab)!
      const basisV = cross(normal, basisU)
      let eu = 0
      let ev = 0
      for (const p of [a, b, c]) {
        const r = sub(p, center)
        eu = Math.max(eu, Math.abs(dot(r, basisU)))
        ev = Math.max(ev, Math.abs(dot(r, basisV)))
      }
      const pad = Math.max(eu, ev) * 0.15
      return {
        kind: 'plane',
        center,
        normal,
        basisU,
        basisV,
        extentU: eu + pad,
        extentV: ev + pad,
        ...NO_FIT_STATS,
      } satisfies PlaneFit
    }

    case 'plane-offset': {
      const p = need(refPlane(refs[0]), 'the source plane')
      const [offset] = params
      if (!Number.isFinite(offset)) throw new ConstructionError('Enter the offset distance.')
      return {
        ...p,
        ...NO_FIT_STATS,
        center: addScaled(p.center, p.normal, offset),
      } satisfies PlaneFit
    }

    case 'plane-midplane': {
      const pa = need(refPlane(refs[0]), 'plane A')
      const pb = need(refPlane(refs[1]), 'plane B')
      // At a right angle the two bisecting planes are equally valid, and the
      // sign alignment below would pick one of them arbitrarily — refuse.
      if (90 - acuteAngle(pa.normal, pb.normal) < INTERSECT_MIN_ANGLE)
        throw new ConstructionError('The planes are perpendicular — no midplane between them.')
      // Opposing faces have opposing normals; align B to A so the average
      // means something either way.
      const nb: Vec3 = dot(pa.normal, pb.normal) < 0 ? scale(pb.normal, -1) : pb.normal
      const normal = normalize(add(pa.normal, nb))!
      const center = mid(pa.center, pb.center)
      const u = normalize(addScaled(pa.basisU, normal, -dot(pa.basisU, normal)))
      const basisU = u ?? orthoBasis(normal)[0]
      const basisV = cross(normal, basisU)
      return {
        kind: 'plane',
        center,
        normal,
        basisU,
        basisV,
        extentU: Math.max(pa.extentU, pb.extentU),
        extentV: Math.max(pa.extentV, pb.extentV),
        ...NO_FIT_STATS,
      } satisfies PlaneFit
    }

    case 'plane-relative': {
      const p = need(refPlane(refs[0]), 'the source plane')
      const [tilt, turn, offset] = params
      const basisU = rotateDirection(p.basisU, p.normal, turn)
      const normal = normalize(rotateDirection(p.normal, basisU, tilt))!
      return { ...p, ...NO_FIT_STATS, center: addScaled(p.center, normal, offset), normal, basisU, basisV: cross(normal, basisU) }
    }

    case 'plane-primitives':
    case 'plane-perpendicular': {
      const source = refs[0]
      const center = pointOf(refs[1], 'the point')
      const axis = refAxis(source)
      const normal = source.kind === 'plane' ? source.normal : axis && (method === 'plane-perpendicular' ? axis.dir : normalize(cross(axis.dir, sub(center, axis.origin))))
      if (!normal) throw new ConstructionError('The references do not define a unique plane.')
      return { ...planeAt(center, normal, fallbackSize), ...NO_FIT_STATS }
    }

    case 'plane-path': {
      const { point, tangent } = pathStation(params)
      return { ...planeAt(point, tangent, fallbackSize), ...NO_FIT_STATS }
    }

    case 'plane-sketch-line': {
      const [angle] = params
      const start = params.slice(1, 4) as Vec3, end = params.slice(4, 7) as Vec3
      const base = params.slice(7, 10) as Vec3
      if (base.length !== 3) throw new ConstructionError('Pick a line from a 2D sketch.')
      const axis = normalize(sub(end, start))
      if (!axis) throw new ConstructionError('The selected line has no length.')
      const normal = normalize(rotateDirection(base, axis, angle))!
      return { ...planeAt(mid(start, end), normal, fallbackSize), basisU: axis, basisV: cross(normal, axis), ...NO_FIT_STATS }
    }

    case 'plane-typed':
    case 'plane-from-view':
    case 'plane-from-sketch':
    case 'plane-from-cad':
    case 'plane-coords': {
      const [nx, ny, nz, px, py, pz] = params
      if (![nx, ny, nz, px, py, pz].every(Number.isFinite))
        throw new ConstructionError('Enter the normal direction and a point on the plane.')
      const normal = normalize([nx, ny, nz])
      if (!normal) throw new ConstructionError('The normal direction must not be zero.')
      const fit = planeAt([px, py, pz], normal, fallbackSize)
      if (method === 'plane-typed' && params[6]) {
        const world: Vec3 = Math.abs(normal[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0]
        fit.basisU = normalize(addScaled(world, normal, -dot(world, normal)))!
        fit.basisV = cross(normal, fit.basisU)
      }
      if (method === 'plane-from-cad' && params[6] > 0 && params[7] > 0) {
        fit.extentU = params[6]
        fit.extentV = params[7]
      }
      return {
        ...fit,
        ...NO_FIT_STATS,
      } satisfies PlaneFit
    }

    case 'cylinder-typed':
    case 'cylinder-from-cad':
    case 'cylinder-coincident': {
      const linked = method === 'cylinder-coincident'
      const source = linked ? need(refAxis(refs[0]), 'a cylinder or cone') : null
      const [diameter, length, solid] = params.slice(linked ? 0 : 6)
      const axis = source?.dir ?? normalize(params.slice(3, 6) as Vec3)
      if (!axis || !(diameter > 0) || !(length > 0)) throw new ConstructionError('Enter a direction, a positive diameter and a positive length.')
      const center = source?.origin ?? addScaled(params.slice(0, 3) as Vec3, axis, length / 2)
      return { kind: 'cylinder', center, axis, radius: diameter / 2, length, coverage: 360, solid: !!solid, ...NO_FIT_STATS }
    }

    case 'cone-typed':
    case 'cone-from-cad': {
      const axis = normalize(params.slice(3, 6) as Vec3)
      const [halfAngle, offset, length, solid] = params.slice(6)
      if (!axis || !(halfAngle > 0 && halfAngle < 90) || !(offset >= 0) || !(length > 0)) throw new ConstructionError('Enter a direction, a semi-angle between 0° and 90°, a nonnegative offset and a positive length.')
      const tangent = Math.tan(halfAngle * Math.PI / 180)
      const center = addScaled(params.slice(0, 3) as Vec3, axis, offset + length / 2)
      return { kind: 'cone', center, axis, halfAngle, radius1: offset * tangent, radius2: (offset + length) * tangent, radius: (offset + length / 2) * tangent, length, coverage: 360, solid: !!solid, ...NO_FIT_STATS }
    }

    case 'sphere-typed':
    case 'sphere-coincident': {
      const linked = method === 'sphere-coincident'
      const center = linked ? pointOf(refs[0], 'the source sphere') : params.slice(0, 3) as Vec3
      const diameter = params[linked ? 0 : 3]
      if (!(diameter > 0)) throw new ConstructionError('Enter a positive diameter.')
      return { kind: 'sphere', center, radius: diameter / 2, ...NO_FIT_STATS }
    }

    case 'cylinder-imported': {
      const [px, py, pz, ax, ay, az, r, len, rms] = params
      if (![px, py, pz, ax, ay, az, r, len].every(Number.isFinite) || !(r > 0) || !(len >= 0))
        throw new ConstructionError('The imported cylinder has no valid axis, radius or length.')
      const axis = normalize([ax, ay, az])
      if (!axis) throw new ConstructionError('The imported cylinder has no axis direction.')
      return {
        kind: 'cylinder',
        center: [px + (axis[0] * len) / 2, py + (axis[1] * len) / 2, pz + (axis[2] * len) / 2],
        axis,
        radius: r,
        length: len,
        coverage: 360,
        ...NO_FIT_STATS,
        sigma: Number.isFinite(rms) && rms >= 0 ? rms : 0,
      } satisfies CylinderFit
    }

    case 'cone-imported': {
      const [px, py, pz, ax, ay, az, half, from, len, rms] = params
      if (![px, py, pz, ax, ay, az, half, from, len].every(Number.isFinite) || !(half > 0) || !(half < Math.PI / 2) || !(from >= 0) || !(len > 0))
        throw new ConstructionError('The imported cone has no valid apex, axis, angle or extent.')
      const axis = normalize([ax, ay, az])
      if (!axis) throw new ConstructionError('The imported cone has no axis direction.')
      const tan = Math.tan(half), mid = from + len / 2
      return {
        kind: 'cone',
        center: [px + axis[0] * mid, py + axis[1] * mid, pz + axis[2] * mid],
        axis,
        halfAngle: (half * 180) / Math.PI,
        radius: mid * tan,
        radius1: from * tan,
        radius2: (from + len) * tan,
        length: len,
        coverage: 360,
        ...NO_FIT_STATS,
        sigma: Number.isFinite(rms) && rms >= 0 ? rms : 0,
      } satisfies ConeFit
    }

    case 'sphere-imported': {
      const [cx, cy, cz, r, rms] = params
      if (![cx, cy, cz, r].every(Number.isFinite) || !(r > 0))
        throw new ConstructionError('The imported sphere has no valid centre or radius.')
      return { kind: 'sphere', center: [cx, cy, cz], radius: r, ...NO_FIT_STATS, sigma: Number.isFinite(rms) && rms >= 0 ? rms : 0 } satisfies SphereFit
    }

    case 'plane-symmetry': {
      const [nx, ny, nz, px, py, pz, rms, matched, sampled] = params
      if (![nx, ny, nz, px, py, pz].every(Number.isFinite))
        throw new ConstructionError('Find the symmetry plane first.')
      const normal = normalize([nx, ny, nz])
      if (!normal) throw new ConstructionError('The symmetry plane has no direction.')
      return {
        ...planeAt([px, py, pz], normal, fallbackSize),
        // The mirror registration's residual stands where a fit's sigma
        // does: how far the part is from symmetric about this plane, over
        // the samples that found their mirror image on the scan.
        sigma: Number.isFinite(rms) ? rms : 0,
        usedPoints: Number.isFinite(matched) ? matched : 0,
        regionSize: Number.isFinite(sampled) ? sampled : 0,
      } satisfies PlaneFit
    }

    case 'circle-plane-cylinder': {
      const pl = need(refPlane(refs[0]), 'the plane')
      const cyl = refs[1]
      if (cyl.kind !== 'cylinder')
        throw new ConstructionError('The second reference must be a cylinder.')
      const tilt = acuteAngle(cyl.axis, pl.normal)
      if (90 - tilt < INTERSECT_MIN_ANGLE)
        throw new ConstructionError('The cylinder runs parallel to the plane — they never meet.')
      if (tilt > SECTION_MAX_TILT)
        throw new ConstructionError(
          `The cylinder leans ${tilt.toFixed(1)}° against the plane — the section is an ellipse, not a circle.`,
        )
      const t = dot(sub(pl.center, cyl.center), pl.normal) / dot(cyl.axis, pl.normal)
      return {
        kind: 'circle',
        center: addScaled(cyl.center, cyl.axis, t),
        normal: pl.normal,
        radius: cyl.radius,
        ...NO_FIT_STATS,
      } satisfies CircleFit
    }

    case 'circle-plane-sphere': {
      const pl = need(refPlane(refs[0]), 'the plane')
      const sph = refs[1]
      if (sph.kind !== 'sphere')
        throw new ConstructionError('The second reference must be a sphere.')
      const d = dot(sub(sph.center, pl.center), pl.normal)
      if (Math.abs(d) >= sph.radius) {
        throw new ConstructionError(
          Math.abs(d) - sph.radius < sph.radius * 1e-6
            ? 'The plane only touches the sphere — the circle would have no size.'
            : 'The plane misses the sphere — there is no intersection.',
        )
      }
      return {
        kind: 'circle',
        center: addScaled(sph.center, pl.normal, -d),
        normal: pl.normal,
        radius: Math.sqrt(sph.radius * sph.radius - d * d),
        ...NO_FIT_STATS,
      } satisfies CircleFit
    }

    case 'circle-coords': {
      const [d, nx, ny, nz, cx, cy, cz] = params
      if (![d, nx, ny, nz, cx, cy, cz].every(Number.isFinite))
        throw new ConstructionError('Enter the diameter, the normal direction and the center.')
      if (!(d > 0)) throw new ConstructionError('The diameter must be positive.')
      const normal = normalize([nx, ny, nz])
      if (!normal) throw new ConstructionError('The normal direction must not be zero.')
      return {
        kind: 'circle',
        center: [cx, cy, cz],
        normal,
        radius: d / 2,
        ...NO_FIT_STATS,
      } satisfies CircleFit
    }

    default:
      throw new ConstructionError(`Unknown construction "${method}".`)
  }
}

/** "Midpoint of Sphere 1 and Point 2" — for the panel and the text report,
 *  its lengths in `units` (a position's coordinates bare). */
export function describeConstruction(
  method: string,
  refNames: string[],
  params: number[],
  units: DisplayUnits = 'mm',
): string {
  const [a, b, c] = refNames
  const bare = (v: number): string => fmtLen(v, units, 3, { bare: true })
  const at = (vs: number[]): string => `(${vs.map(bare).join(', ')})`
  switch (method) {
    case 'point-coords':
    case 'point-typed':
      return `at ${at(params)}`
    case 'point-centroid':
      return `centroid of the scan, at ${at(params)}`
    case 'point-midpoint':
      return `midpoint of ${a} and ${b}`
    case 'point-line-plane':
      return `where ${a} meets ${b}`
    case 'line-two-points':
      return `through ${a} and ${b}`
    case 'line-axis':
      return `axis of ${a}`
    case 'line-plane-plane':
      return `intersection of ${a} and ${b}`
    case 'plane-three-points':
      return `through ${a}, ${b} and ${c}`
    case 'plane-offset':
      return `${fmtLen(params[0], units, 3)} offset from ${a}`
    case 'plane-midplane':
      return `midplane of ${a} and ${b}`
    case 'plane-coords':
    case 'plane-typed':
      return `normal (${params.slice(0, 3).map((v) => v.toFixed(3)).join(', ')}) through ${at(params.slice(3))}`
    case 'plane-relative':
      return `from ${a}, tilted ${params[0]}°, rotated ${params[1]}°, offset ${fmtLen(params[2], units, 3)}`
    case 'plane-path':
      return `perpendicular to the path at ${params[1] ? params[0] + '%' : fmtLen(params[0], units, 3)}`
    case 'plane-sketch-line':
      return `through the sketch line at ${params[0]}°`
    case 'plane-symmetry': {
      const [, , , , , , rms, matched, sampled] = params
      const fit =
        Number.isFinite(rms) && Number.isFinite(matched)
          ? `, mirror image within ${fmtLen(rms, units, 4)} RMS over ${matched} of ${sampled} samples`
          : ''
      return `symmetry plane of the scan${fit}`
    }
    case 'circle-plane-cylinder':
    case 'circle-plane-sphere':
      return `where ${b} crosses ${a}`
    case 'cylinder-imported':
      return `QUICKSURFACE cylinder, Ø ${fmtLen(2 * params[6], units, 3)} × ${fmtLen(params[7], units, 3)}, fit ${fmtLen(params[8], units, 4)} RMS`
    case 'cone-imported':
      return `QUICKSURFACE cone, ${((params[6] * 180) / Math.PI).toFixed(3)}° half angle × ${fmtLen(params[8], units, 3)}, fit ${fmtLen(params[9], units, 4)} RMS`
    case 'sphere-imported':
      return `QUICKSURFACE sphere, Ø ${fmtLen(2 * params[3], units, 3)}, fit ${fmtLen(params[4], units, 4)} RMS`
    case 'circle-coords':
      return `Ø ${fmtLen(params[0], units, 3)}, normal (${params
        .slice(1, 4)
        .map((v) => v.toFixed(3))
        .join(', ')}) at ${at(params.slice(4))}`
    default:
      return CONSTRUCT_METHODS.find(candidate => candidate.id === method)?.label ?? method
  }
}
