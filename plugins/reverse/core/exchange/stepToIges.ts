// SPDX-License-Identifier: AGPL-3.0-only
// The CAD kernel's STEP file as an IGES file: the way bodies go out as
// IGES. The kernel writes STEP and has no IGES writer (its build leaves that
// module out), but every face in its STEP file — a surface and the edge
// loops that bound it — is what IGES calls a trimmed surface. So each face
// is written as one (144), on the same geometry: a plane as a plane (108), a
// cylinder as its circle swept along its axis (a tabulated cylinder, 122), a
// cone, sphere or torus as a surface of revolution (120) about its axis, a
// swept profile as a tabulated cylinder (122), a spline surface with its own
// poles and knots (128); bounded by lines (110), arcs (100), ellipse arcs
// (104) and splines (126) in model space. Nothing is tessellated and nothing
// refitted: a radius read from the IGES file is the radius in the model.
//
// The boundary is given in model space only (the 142's preference says
// so), which is how planes are written by the reference too; a reader lays
// the curves on the surface itself.
//
// Why a cylinder is not a surface of revolution here, though the reference
// application writes it as one (its files are the OpenCASCADE IGES
// processor's: a 120 under a placement, with each boundary in the surface's
// (u, v) as well): the reference's own Import CAD leaves out every
// cylinder, cone and torus written as a 120 — from its own files too
// (measured 3 Dec 2026 on v8.0.128: its own extruded cylinder comes back as
// two discs and no wall). Laid out as the reference lays them (placement,
// (u, v) boundaries, both, neither, the axis through the origin) they are
// left out all the same. A cylinder written as a 122 comes in there as a
// true cylinder and its solid closes; a sphere as a 120 comes in. Cones and
// tori have no other exact form the reference takes whole (as spline
// surfaces they came in mis-trimmed), so they stay surfaces of revolution:
// other systems read them, and for the reference STEP is the way.

import { writeIges, type IgesOut, type IgesRef } from './igesFile'
import {
  add,
  cross,
  curvePoint,
  curveRange,
  dist,
  dot,
  expandKnots,
  frameOf,
  movePiece,
  mul,
  nearestParam,
  norm,
  pieceLength,
  planeThrough,
  reverseCurve,
  rotateAbout,
  sampleCurve,
  samplePiece,
  startOf,
  sub,
  subCurve,
  transformCurve,
  unit,
  type Curve3,
  type Frame,
  type NurbsCurve,
  type NurbsSurface,
  type V3,
} from './nurbs'
import { isRef, parseStep, type StepArg, type StepEntity, type StepFile } from './stepFile'

/** A curve written on its own beside the model's faces: a sketch's piece
 *  where it lies in the part, or a fitted line. An arc runs anticlockwise
 *  about `x` × `y` from the angle `from` to `to`, measured from `x`. */
export type IgesLooseCurve =
  | { kind: 'line'; a: [number, number, number]; b: [number, number, number] }
  | { kind: 'arc'; center: [number, number, number]; x: [number, number, number]; y: [number, number, number]; radius: number; from: number; to: number }
  | { kind: 'spline'; degree: number; knots: number[]; poles: [number, number, number][] }

export interface IgesExportResult {
  iges: string
  /** Faces written. */
  faces: number
  /** Curves of their own written (the `curves` asked for). */
  curves: number
  /** Bodies (shells) written. */
  bodies: number
  /** Faces left out, by reason, with how many. */
  skipped: Record<string, number>
}

class Unsupported extends Error {
  constructor(readonly what: string) {
    super(what)
  }
}

const TWO_PI = 2 * Math.PI

/** A curve as STEP gives it: whole, with no ends of its own. */
type Curve =
  | { kind: 'line'; p: V3; d: V3 }
  | { kind: 'circle'; f: Frame; r: number }
  | { kind: 'ellipse'; f: Frame; a: number; b: number }
  | { kind: 'parabola'; f: Frame; focal: number }
  | { kind: 'hyperbola'; f: Frame; a: number; b: number }
  | { kind: 'nurbs'; c: NurbsCurve }

type Surface =
  | { kind: 'plane'; f: Frame }
  | { kind: 'cylinder'; f: Frame; r: number }
  | { kind: 'cone'; f: Frame; r: number; semi: number }
  | { kind: 'sphere'; f: Frame; r: number }
  | { kind: 'torus'; f: Frame; major: number; minor: number }
  | { kind: 'revolution'; curve: Curve; o: V3; z: V3 }
  | { kind: 'extrusion'; curve: Curve; d: V3 }
  | { kind: 'nurbs'; s: NurbsSurface }

const num = (a: StepArg | undefined, fallback = 0): number => (typeof a === 'number' ? a : fallback)
const list = (a: StepArg | undefined): StepArg[] => (Array.isArray(a) ? a : [])
const flip = (f: Frame): Frame => ({ o: f.o, x: f.x, y: mul(f.y, -1), z: mul(f.z, -1) })

/** The whole curve on knots that start and end at its ends. */
function clamped(c: NurbsCurve): NurbsCurve {
  const [a, b] = curveRange(c)
  const p = c.degree
  const n = c.knots.length
  return c.knots[0] === c.knots[p] && c.knots[n - 1] === c.knots[n - 1 - p] ? c : subCurve(c, a, b)
}

// ---- reading STEP geometry ------------------------------------------------------

class Geo {
  readonly k: number

  constructor(readonly file: StepFile) {
    this.k = file.unitMm
  }

  point(r: StepArg | undefined): V3 {
    const e = this.file.get(r)
    if (e.type !== 'CARTESIAN_POINT') throw new Unsupported(`a ${e.type.toLowerCase()} where a point belongs`)
    const c = list(e.args[1])
    return [num(c[0]) * this.k, num(c[1]) * this.k, num(c[2]) * this.k]
  }

  dir(r: StepArg | undefined): V3 {
    const e = this.file.get(r)
    const c = list(e.args[1])
    return unit([num(c[0]), num(c[1]), num(c[2])])
  }

  frame(r: StepArg | undefined): Frame {
    const e = this.file.get(r)
    if (e.type !== 'AXIS2_PLACEMENT_3D') throw new Unsupported(`a ${e.type.toLowerCase()} where a placement belongs`)
    const o = this.point(e.args[1])
    const z = isRef(e.args[2]) ? this.dir(e.args[2]) : ([0, 0, 1] as V3)
    const x = isRef(e.args[3]) ? this.dir(e.args[3]) : undefined
    return frameOf(o, z, x)
  }

  private spline(degree: number, points: StepArg[], mults: StepArg[] | null, knots: StepArg[] | null, weights: StepArg[] | null): NurbsCurve {
    const poles = points.map((p) => this.point(p))
    const full = mults && knots ? expandKnots(knots.map((v) => num(v)), mults.map((v) => num(v))) : [...new Array<number>(degree + 1).fill(0), ...new Array<number>(degree + 1).fill(1)]
    if (full.length !== poles.length + degree + 1 || poles.length < degree + 1) throw new Unsupported('a spline curve whose knots do not match its poles')
    const c: NurbsCurve = { degree, knots: full, poles }
    if (weights) c.weights = weights.map((w) => num(w, 1))
    return c
  }

  curve(r: StepArg | undefined, depth = 0): Curve {
    if (depth > 6) throw new Unsupported('curves nested too deep')
    const e = this.file.get(r)
    const a = e.args
    switch (e.type) {
      case 'LINE': {
        const v = this.file.get(a[2])
        return { kind: 'line', p: this.point(a[1]), d: this.dir(v.args[1]) }
      }
      case 'CIRCLE':
        return { kind: 'circle', f: this.frame(a[1]), r: num(a[2]) * this.k }
      case 'ELLIPSE':
        return { kind: 'ellipse', f: this.frame(a[1]), a: num(a[2]) * this.k, b: num(a[3]) * this.k }
      case 'PARABOLA':
        return { kind: 'parabola', f: this.frame(a[1]), focal: num(a[2]) * this.k }
      case 'HYPERBOLA':
        return { kind: 'hyperbola', f: this.frame(a[1]), a: num(a[2]) * this.k, b: num(a[3]) * this.k }
      case 'B_SPLINE_CURVE_WITH_KNOTS':
        return { kind: 'nurbs', c: this.spline(num(a[1]), list(a[2]), list(a[6]), list(a[7]), null) }
      case 'BEZIER_CURVE':
        return { kind: 'nurbs', c: this.spline(num(a[1]), list(a[2]), null, null, null) }
      case 'COMPLEX': {
        const part = (name: string) => e.parts?.find((p) => p.type === name)?.args
        const base = part('B_SPLINE_CURVE')
        if (!base) throw new Unsupported('an edge on a curve of a kind that is not written')
        const withKnots = part('B_SPLINE_CURVE_WITH_KNOTS')
        const rational = part('RATIONAL_B_SPLINE_CURVE')
        return { kind: 'nurbs', c: this.spline(num(base[0]), list(base[1]), withKnots ? list(withKnots[0]) : null, withKnots ? list(withKnots[1]) : null, rational ? list(rational[0]) : null) }
      }
      case 'SURFACE_CURVE':
      case 'SEAM_CURVE':
      case 'INTERSECTION_CURVE':
      case 'BOUNDED_SURFACE_CURVE':
      case 'TRIMMED_CURVE':
        return this.curve(a[1], depth + 1)
      default:
        throw new Unsupported(`an edge on a ${e.type.toLowerCase().replace(/_/g, ' ')}`)
    }
  }

  private splineSurface(du: number, dv: number, rows: StepArg[], um: StepArg[] | null, vm: StepArg[] | null, uk: StepArg[] | null, vk: StepArg[] | null, weights: StepArg[] | null): NurbsSurface {
    const poles = rows.map((row) => list(row).map((p) => this.point(p)))
    const clamp = (d: number) => [...new Array<number>(d + 1).fill(0), ...new Array<number>(d + 1).fill(1)]
    const knotsU = um && uk ? expandKnots(uk.map((v) => num(v)), um.map((v) => num(v))) : clamp(du)
    const knotsV = vm && vk ? expandKnots(vk.map((v) => num(v)), vm.map((v) => num(v))) : clamp(dv)
    if (poles.length < du + 1 || poles[0].length < dv + 1 || knotsU.length !== poles.length + du + 1 || knotsV.length !== poles[0].length + dv + 1) throw new Unsupported('a spline surface whose knots do not match its poles')
    const s: NurbsSurface = { degreeU: du, degreeV: dv, knotsU, knotsV, poles }
    if (weights) s.weights = weights.map((row) => list(row).map((w) => num(w, 1)))
    return s
  }

  surface(r: StepArg | undefined, depth = 0): Surface {
    if (depth > 4) throw new Unsupported('surfaces nested too deep')
    const e = this.file.get(r)
    const a = e.args
    switch (e.type) {
      case 'PLANE':
        return { kind: 'plane', f: this.frame(a[1]) }
      case 'CYLINDRICAL_SURFACE':
        return { kind: 'cylinder', f: this.frame(a[1]), r: num(a[2]) * this.k }
      case 'CONICAL_SURFACE': {
        const semi = num(a[3])
        // Radians, as every writer here gives them; a value past a right
        // angle can only be degrees.
        return { kind: 'cone', f: this.frame(a[1]), r: num(a[2]) * this.k, semi: Math.abs(semi) > Math.PI / 2 ? (semi * Math.PI) / 180 : semi }
      }
      case 'SPHERICAL_SURFACE':
        return { kind: 'sphere', f: this.frame(a[1]), r: num(a[2]) * this.k }
      case 'TOROIDAL_SURFACE':
      case 'DEGENERATE_TOROIDAL_SURFACE':
        return { kind: 'torus', f: this.frame(a[1]), major: num(a[2]) * this.k, minor: num(a[3]) * this.k }
      case 'SURFACE_OF_REVOLUTION': {
        const axis = this.file.get(a[2])
        return { kind: 'revolution', curve: this.curve(a[1]), o: this.point(axis.args[1]), z: isRef(axis.args[2]) ? this.dir(axis.args[2]) : [0, 0, 1] }
      }
      case 'SURFACE_OF_LINEAR_EXTRUSION': {
        const v = this.file.get(a[2])
        return { kind: 'extrusion', curve: this.curve(a[1]), d: this.dir(v.args[1]) }
      }
      case 'B_SPLINE_SURFACE_WITH_KNOTS':
        return { kind: 'nurbs', s: this.splineSurface(num(a[1]), num(a[2]), list(a[3]), list(a[8]), list(a[9]), list(a[10]), list(a[11]), null) }
      case 'BEZIER_SURFACE':
        return { kind: 'nurbs', s: this.splineSurface(num(a[1]), num(a[2]), list(a[3]), null, null, null, null, null) }
      case 'COMPLEX': {
        const part = (name: string) => e.parts?.find((p) => p.type === name)?.args
        const base = part('B_SPLINE_SURFACE')
        if (!base) throw new Unsupported('a face on a surface of a kind that is not written')
        const k = part('B_SPLINE_SURFACE_WITH_KNOTS')
        const rational = part('RATIONAL_B_SPLINE_SURFACE')
        return {
          kind: 'nurbs',
          s: this.splineSurface(num(base[0]), num(base[1]), list(base[2]), k ? list(k[0]) : null, k ? list(k[1]) : null, k ? list(k[2]) : null, k ? list(k[3]) : null, rational ? list(rational[0]) : null),
        }
      }
      case 'RECTANGULAR_TRIMMED_SURFACE':
      case 'CURVE_BOUNDED_SURFACE':
        return this.surface(a[1], depth + 1)
      default:
        throw new Unsupported(`a face on a ${e.type.toLowerCase().replace(/_/g, ' ')}`)
    }
  }
}

// ---- an edge as the piece of its curve between its ends ---------------------------

const SAME = 1e-7

/** The conic's angle at `p`, in the frame given. */
const conicAngle = (f: Frame, rx: number, ry: number, p: V3) => Math.atan2(dot(sub(p, f.o), f.y) / ry, dot(sub(p, f.o), f.x) / rx)

/** The curve from `S` to `E`, run with the curve (`forward`) or against it. */
function piecesOf(curve: Curve, S: V3, E: V3, forward: boolean): Curve3[] {
  switch (curve.kind) {
    case 'line':
      return [{ kind: 'line', a: S, b: E }]
    case 'circle':
    case 'ellipse': {
      const rx = curve.kind === 'circle' ? curve.r : curve.a
      const ry = curve.kind === 'circle' ? curve.r : curve.b
      const f = forward ? curve.f : flip(curve.f)
      const t0 = conicAngle(f, rx, ry, S)
      let t1 = conicAngle(f, rx, ry, E)
      if (dist(S, E) <= SAME) t1 = t0 + TWO_PI
      else if (t1 <= t0) t1 += TWO_PI
      return [{ kind: 'arc', f, rx, ry, t0, t1 }]
    }
    case 'parabola': {
      // C + F (u² x + 2u y): one quadratic piece between any two of its points.
      const { f, focal } = curve
      const u = (p: V3) => dot(sub(p, f.o), f.y) / (2 * focal)
      const at = (ux: number, uy: number): V3 => add(f.o, add(mul(f.x, focal * ux), mul(f.y, focal * uy)))
      const [u0, u1] = [u(S), u(E)]
      return [{ kind: 'nurbs', c: { degree: 2, knots: [0, 0, 0, 1, 1, 1], poles: [S, at(u0 * u1, u0 + u1), E] } }]
    }
    case 'hyperbola': {
      // C + a cosh(u) x + b sinh(u) y: one rational quadratic piece.
      const { f, a, b } = curve
      const u = (p: V3) => Math.asinh(dot(sub(p, f.o), f.y) / b)
      const [u0, u1] = [u(S), u(E)]
      const mid = (u0 + u1) / 2
      const w = Math.cosh((u1 - u0) / 2)
      const corner = add(f.o, add(mul(f.x, (a * Math.cosh(mid)) / w), mul(f.y, (b * Math.sinh(mid)) / w)))
      return [{ kind: 'nurbs', c: { degree: 2, knots: [0, 0, 0, 1, 1, 1], poles: [S, corner, E], weights: [1, w, 1] } }]
    }
    case 'nurbs': {
      const c = curve.c
      const [a, b] = curveRange(c)
      const A = curvePoint(c, a)
      const B = curvePoint(c, b)
      const tol = 1e-5
      if (forward && dist(A, S) <= tol && dist(B, E) <= tol) return [{ kind: 'nurbs', c: clamped(c) }]
      if (!forward && dist(B, S) <= tol && dist(A, E) <= tol) return [{ kind: 'nurbs', c: reverseCurve(clamped(c)) }]
      const closed = dist(A, B) <= tol
      const eps = (b - a) * 1e-9
      let tS = nearestParam(c, S)
      let tE = nearestParam(c, E)
      const out: NurbsCurve[] = []
      if (forward) {
        if (closed && Math.abs(tS - b) <= eps) tS = a
        if (closed && Math.abs(tE - a) <= eps) tE = b
        if (tE > tS + eps) out.push(subCurve(c, tS, tE))
        else if (closed) {
          if (b - tS > eps) out.push(subCurve(c, tS, b))
          if (tE - a > eps) out.push(subCurve(c, a, tE))
        } else throw new Unsupported('an edge that runs against its curve')
      } else {
        if (closed && Math.abs(tS - a) <= eps) tS = b
        if (closed && Math.abs(tE - b) <= eps) tE = a
        if (tS > tE + eps) out.push(reverseCurve(subCurve(c, tE, tS)))
        else if (closed) {
          if (tS - a > eps) out.push(reverseCurve(subCurve(c, a, tS)))
          if (b - tE > eps) out.push(reverseCurve(subCurve(c, tE, b)))
        } else throw new Unsupported('an edge that runs against its curve')
      }
      return out.map((n) => ({ kind: 'nurbs', c: n }) as Curve3)
    }
  }
}

interface LoopEdge {
  /** The STEP edge: the same edge twice in a loop is a seam. */
  id: number
  pieces: Curve3[]
}
interface Loop {
  outer: boolean
  /** Which side of the run the face lies on, seen against the surface's own
   *  normal: 1 to the left (the face and its boundary both as the surface
   *  goes, or both against it), -1 to the right. */
  left: 1 | -1
  edges: LoopEdge[]
}

/** The same piece run the other way. */
function reversedPiece(p: Curve3): Curve3 {
  if (p.kind === 'line') return { kind: 'line', a: p.b, b: p.a }
  if (p.kind === 'arc') return { kind: 'arc', f: flip(p.f), rx: p.rx, ry: p.ry, t0: -p.t1, t1: -p.t0 }
  return { kind: 'nurbs', c: reverseCurve(p.c) }
}

/** The same boundary run the other way: the face is then on its other side. */
function reversedLoop(l: Loop): Loop {
  return { outer: l.outer, left: l.left === 1 ? -1 : 1, edges: [...l.edges].reverse().map((e) => ({ id: e.id, pieces: [...e.pieces].reverse().map(reversedPiece) })) }
}

/**
 * How the written surface's own normal (its first parameter's direction
 * crossed with its second's) stands to the STEP surface's: 1 the same, -1
 * against it, 0 where the written surface has no parameters to speak of (an
 * unbounded plane). A surface of revolution (120) runs along its generatrix
 * first and about its axis second, so its normal points at the axis where
 * STEP's cone, sphere and torus point away; a swept curve (122) and a spline
 * surface go as STEP's do.
 */
function normalSense(surf: Surface): 1 | -1 | 0 {
  switch (surf.kind) {
    case 'plane':
      return 0
    case 'cone':
    case 'sphere':
    case 'torus':
    case 'revolution':
      return -1
    case 'extrusion':
      return surf.curve.kind === 'line' ? 0 : 1
    default:
      return 1
  }
}

/**
 * Where a sphere face is exactly a patch of the written surface — between
 * two latitudes and all the turn the surface makes, a pole standing in for a
 * latitude — the latitudes it lies between; null for any other face.
 *
 * Such a face needs no boundary written at all: the surface, its meridian cut
 * to those latitudes, is the face. That matters at a pole, where every turn
 * is the same point: the boundary in space does not say where along the
 * pole's side of the parameters it arrives, and a reader left to work that
 * out trims the face wrongly (Rhino kept a third of each half sphere, and
 * two thirds of each rounded corner).
 */
function spherePatch(l: Loop, o: V3, z: V3, x1: V3, r: number, sweep: number): [number, number] | null {
  const y1 = cross(z, x1)
  const tol = 1e-7
  const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
  /** Each piece as a straight run in (latitude, turn): a meridian or a circle of latitude. */
  const runs: { u0: number; u1: number; v0: number; v1: number; either: boolean }[] = []
  for (const ed of l.edges)
    for (const piece of ed.pieces) {
      const pts = samplePiece(piece, 8)
      const lat = pts.map((p) => Math.asin(Math.max(-1, Math.min(1, dot(sub(p, o), z) / r))))
      const turns = pts
        .map((p) => {
          const rel = sub(p, o)
          const px = dot(rel, x1)
          const py = dot(rel, y1)
          return Math.hypot(px, py) < r * 1e-9 ? NaN : Math.atan2(py, px)
        })
        .filter((t) => !Number.isNaN(t))
      if (turns.length === 0) return null
      // The turn along the piece, unwound from its first point off a pole.
      const run = [turns[0]]
      for (let i = 1; i < turns.length; i++) run.push(run[i - 1] + wrap(turns[i] - turns[i - 1]))
      const lo = Math.min(...run)
      const hi = Math.max(...run)
      const fits = [-1, 0, 1].filter((k) => lo + k * TWO_PI >= -tol && hi + k * TWO_PI <= sweep + tol)
      if (fits.length === 0) return null
      const k = fits[0] * TWO_PI
      const meridian = hi - lo <= tol
      if (!meridian && Math.max(...lat) - Math.min(...lat) > tol) return null
      // On a face that goes all the way round, the seam is the first turn and the last.
      runs.push({ u0: lat[0], u1: lat[lat.length - 1], v0: run[0] + k, v1: run[run.length - 1] + k, either: meridian && fits.length > 1 })
    }
  const lo = Math.min(...runs.map((s) => Math.min(s.u0, s.u1)))
  const hi = Math.max(...runs.map((s) => Math.max(s.u0, s.u1)))
  if (!(hi - lo > tol)) return null
  // Every side of the patch covered once, and nothing inside it.
  let first = 0
  let last = 0
  let seam = 0
  let low = 0
  let high = 0
  for (const s of runs) {
    const along = Math.abs(s.u1 - s.u0)
    const round = Math.abs(s.v1 - s.v0)
    if (round <= tol) {
      if (s.either) seam += along
      else if (Math.abs(s.v0) <= tol) first += along
      else if (Math.abs(s.v0 - sweep) <= tol) last += along
      else return null
    } else if (Math.abs(s.u0 - lo) <= tol) low += round
    else if (Math.abs(s.u0 - hi) <= tol) high += round
    else return null
  }
  const near = (a: number, b: number) => Math.abs(a - b) <= 1e-6
  const pole = (u: number) => Math.abs(Math.abs(u) - Math.PI / 2) <= tol
  const sides = seam > 0 ? first === 0 && last === 0 && near(seam, 2 * (hi - lo)) : near(first, hi - lo) && near(last, hi - lo)
  const ends = (pole(lo) ? low === 0 : near(low, sweep)) && (pole(hi) ? high === 0 : near(high, sweep))
  return sides && ends ? [lo, hi] : null
}

/** Values along a boundary as the range they cover. Where the range is set
 *  by the inside of an edge rather than by an end of one, it is widened a
 *  little: the samples may have stepped over the true extreme, and a surface
 *  a little larger than its face costs nothing. */
function extent(perPiece: number[][]): [number, number] | null {
  let lo = Infinity
  let hi = -Infinity
  let loEnd = Infinity
  let hiEnd = -Infinity
  for (const v of perPiece) {
    if (v.length === 0) continue
    for (const x of v) {
      if (x < lo) lo = x
      if (x > hi) hi = x
    }
    for (const x of [v[0], v[v.length - 1]]) {
      if (x < loEnd) loEnd = x
      if (x > hiEnd) hiEnd = x
    }
  }
  if (!(lo <= hi)) return null
  const pad = (hi - lo) * 0.04
  const eps = (hi - lo) * 1e-9
  return [lo < loEnd - eps ? lo - pad : lo, hi > hiEnd + eps ? hi + pad : hi]
}

/** The turn about an axis that a face's boundary covers: where it starts
 *  (measured from `x`) and how far it goes. A loop that runs one edge both
 *  ways has a seam: the face goes all the way round, from the seam. */
function sweepOf(loops: Loop[], o: V3, z: V3, x: V3, normal?: (p: V3) => V3): { start: number; sweep: number } {
  const y = cross(z, x)
  const raw = (p: V3): number => {
    const rel = sub(p, o)
    const px = dot(rel, x)
    const py = dot(rel, y)
    return Math.hypot(px, py) < 1e-9 ? NaN : Math.atan2(py, px)
  }
  for (const l of loops) {
    const seen = new Set<number>()
    for (const ed of l.edges) {
      if (seen.has(ed.id)) {
        const th = ed.pieces.flatMap((p) => samplePiece(p, 4)).map(raw).filter((t) => Number.isFinite(t))
        if (th.length > 0) return { start: th[th.length >> 1], sweep: TWO_PI }
      }
      seen.add(ed.id)
    }
  }
  // A boundary that only runs along meridians (half a sphere between two of
  // them, pole to pole) is at two angles half a turn or so apart, and its
  // run does not say which way round the face goes between them: the side
  // the face lies on does.
  if (normal) {
    const stands: { th: number; p: V3; t: V3; left: number }[] = []
    let meridians = true
    for (const l of loops)
      for (const ed of l.edges)
        for (const piece of ed.pieces) {
          const pts = samplePiece(piece, 8)
          let at = -1
          let reach = 0
          let first = NaN
          pts.forEach((p, i) => {
            const t = raw(p)
            if (Number.isNaN(t)) return
            if (Number.isNaN(first)) first = t
            if (Math.abs(Math.atan2(Math.sin(t - first), Math.cos(t - first))) > 1e-7) meridians = false
            const rel = sub(p, o)
            const r = Math.hypot(dot(rel, x), dot(rel, y))
            if (r > reach) {
              reach = r
              at = i
            }
          })
          if (at < 0) continue
          stands.push({ th: raw(pts[at]), p: pts[at], t: sub(pts[Math.min(at + 1, pts.length - 1)], pts[Math.max(at - 1, 0)]), left: l.left })
        }
    const a = stands[0]
    const other = a && stands.find((q) => Math.abs(Math.atan2(Math.sin(q.th - a.th), Math.cos(q.th - a.th))) > 1e-6)
    if (meridians && a && other) {
      const inside = mul(cross(normal(a.p), a.t), a.left)
      const gap = (((other.th - a.th) % TWO_PI) + TWO_PI) % TWO_PI
      return dot(inside, cross(z, sub(a.p, o))) > 0 ? { start: a.th, sweep: gap } : { start: other.th, sweep: TWO_PI - gap }
    }
  }
  const ranges: [number, number][] = []
  for (const l of loops) {
    let prev = NaN
    const perPiece: number[][] = []
    for (const ed of l.edges)
      for (const piece of ed.pieces) {
        const vals: number[] = []
        for (const p of samplePiece(piece, 8)) {
          let t = raw(p)
          if (Number.isNaN(t)) continue
          if (!Number.isNaN(prev)) t += TWO_PI * Math.round((prev - t) / TWO_PI)
          prev = t
          vals.push(t)
        }
        perPiece.push(vals)
      }
    const r = extent(perPiece)
    if (r) ranges.push(r)
  }
  if (ranges.length === 0) return { start: 0, sweep: TWO_PI }
  ranges.sort((p, q) => q[1] - q[0] - (p[1] - p[0]))
  let [lo, hi] = ranges[0]
  for (const [a, b] of ranges.slice(1)) {
    const k = Math.round(((lo + hi) / 2 - (a + b) / 2) / TWO_PI)
    lo = Math.min(lo, a + TWO_PI * k)
    hi = Math.max(hi, b + TWO_PI * k)
  }
  if (hi - lo >= TWO_PI - 1e-7 || hi - lo < 1e-9) return { start: lo, sweep: TWO_PI }
  return { start: lo, sweep: hi - lo }
}

// ---- writing IGES ---------------------------------------------------------------

const clean = (x: number) => (Math.abs(x) < 1e-13 ? 0 : x)

class Emit {
  readonly list: IgesOut[] = []
  maxCoordinate = 0

  add(e: IgesOut): number {
    this.list.push(e)
    return this.list.length - 1
  }

  private xyz(p: V3): number[] {
    for (const v of p) if (Math.abs(v) > this.maxCoordinate) this.maxCoordinate = Math.abs(v)
    return [clean(p[0]), clean(p[1]), clean(p[2])]
  }

  /** The frame as a transformation: definition space's x, y, z to the frame's. */
  matrix(f: Frame): number {
    const o = this.xyz(f.o)
    return this.add({ type: 124, params: [clean(f.x[0]), clean(f.y[0]), clean(f.z[0]), o[0], clean(f.x[1]), clean(f.y[1]), clean(f.z[1]), o[1], clean(f.x[2]), clean(f.y[2]), clean(f.z[2]), o[2]] })
  }

  line(a: V3, b: V3): number {
    return this.add({ type: 110, params: [...this.xyz(a), ...this.xyz(b)], subordinate: true })
  }

  spline(c: NurbsCurve): number {
    const n = c.poles.length
    const closed = dist(c.poles[0], c.poles[n - 1]) <= 1e-9
    const [v0, v1] = curveRange(c)
    return this.add({
      type: 126,
      params: [
        { int: n - 1 },
        { int: c.degree },
        { int: 0 },
        { int: closed ? 1 : 0 },
        { int: c.weights ? 0 : 1 },
        { int: 0 },
        ...c.knots,
        ...(c.weights ?? new Array<number>(n).fill(1)),
        ...c.poles.flatMap((p) => this.xyz(p)),
        v0,
        v1,
        0,
        0,
        0,
      ],
      subordinate: true,
    })
  }

  curve(c: Curve3): number {
    if (c.kind === 'line') return this.line(c.a, c.b)
    if (c.kind === 'nurbs') return this.spline(c.c)
    const full = c.t1 - c.t0 >= TWO_PI - 1e-12
    const sx = c.rx * Math.cos(c.t0)
    const sy = c.ry * Math.sin(c.t0)
    const ex = full ? sx : c.rx * Math.cos(c.t1)
    const ey = full ? sy : c.ry * Math.sin(c.t1)
    const transform = this.matrix(c.f)
    const reach = norm(c.f.o) + Math.max(c.rx, c.ry)
    if (reach > this.maxCoordinate) this.maxCoordinate = reach
    if (Math.abs(c.rx - c.ry) <= 1e-12 * c.rx) return this.add({ type: 100, params: [0, 0, 0, clean(sx), clean(sy), clean(ex), clean(ey)], transform, subordinate: true })
    // An ellipse in standard position: b²x² + a²y² − a²b² = 0.
    return this.add({ type: 104, form: 1, params: [c.ry * c.ry, 0, c.rx * c.rx, 0, 0, -c.rx * c.rx * c.ry * c.ry, 0, clean(sx), clean(sy), clean(ex), clean(ey)], transform, subordinate: true })
  }

  splineSurface(s: NurbsSurface): number {
    const nu = s.poles.length
    const nv = s.poles[0].length
    const closedU = s.poles[0].every((p, j) => dist(p, s.poles[nu - 1][j]) <= 1e-9)
    const closedV = s.poles.every((row) => dist(row[0], row[nv - 1]) <= 1e-9)
    const weights: number[] = []
    const poles: number[] = []
    // The first index runs fastest.
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        weights.push(s.weights ? s.weights[i][j] : 1)
        poles.push(...this.xyz(s.poles[i][j]))
      }
    return this.add({
      type: 128,
      params: [
        { int: nu - 1 },
        { int: nv - 1 },
        { int: s.degreeU },
        { int: s.degreeV },
        { int: closedU ? 1 : 0 },
        { int: closedV ? 1 : 0 },
        { int: s.weights ? 0 : 1 },
        { int: 0 },
        { int: 0 },
        ...s.knotsU,
        ...s.knotsV,
        ...weights,
        ...poles,
        s.knotsU[s.degreeU],
        s.knotsU[nu],
        s.knotsV[s.degreeV],
        s.knotsV[nv],
      ],
      subordinate: true,
    })
  }

  /** A surface of revolution: the generatrix where the turn starts, turned
   *  right-handed about the axis from `o` along `z`. */
  revolution(o: V3, z: V3, generatrix: Curve3, sweep: number): number {
    const axis = this.line(o, add(o, z))
    const gen = this.curve(generatrix)
    return this.add({ type: 120, params: [{ ref: axis }, { ref: gen }, 0, sweep], subordinate: true })
  }
}

const ref = (i: number): IgesRef => ({ ref: i })

/** The surface a face stands on, as an IGES entity sized to the face. For a
 *  sphere, `patch` cuts its meridian to the latitudes the face lies between. */
function emitSurface(out: Emit, surf: Surface, loops: Loop[], patch?: [number, number] | null): number {
  const pieces = loops.flatMap((l) => l.edges.flatMap((e) => e.pieces))
  const along = (o: V3, d: V3) => extent(pieces.map((p) => samplePiece(p, 8).map((q) => dot(sub(q, o), d))))
  switch (surf.kind) {
    case 'plane': {
      const { o, z } = surf.f
      const at = [clean(o[0]), clean(o[1]), clean(o[2])]
      return out.add({ type: 108, form: 0, params: [clean(z[0]), clean(z[1]), clean(z[2]), clean(dot(o, z)), { int: 0 }, at[0], at[1], at[2], 0], subordinate: true })
    }
    case 'cylinder':
    case 'cone': {
      const { o, x, y, z } = surf.f
      const h = along(o, z)
      if (!h || !(h[1] - h[0] > 1e-9)) throw new Unsupported('a face of no height on its cylinder or cone')
      const turn = sweepOf(loops, o, z, x)
      const x1 = add(mul(x, Math.cos(turn.start)), mul(y, Math.sin(turn.start)))
      const slope = surf.kind === 'cone' ? Math.tan(surf.semi) : 0
      let [h0, h1] = h
      // A cone ends at its apex: its other half is another surface.
      if (surf.kind === 'cone' && Math.abs(slope) > 1e-12) {
        const apex = -surf.r / slope
        if (surf.r + h0 * slope < 0 && surf.r + h1 * slope > 0) h0 = apex
        if (surf.r + h1 * slope < 0 && surf.r + h0 * slope > 0) h1 = apex
      }
      const at = (hh: number): V3 => add(o, add(mul(x1, surf.r + hh * slope), mul(z, hh)))
      if (surf.kind === 'cylinder') {
        // A cylinder is its circle swept along its axis (122): see the note
        // at the top on why not a surface of revolution.
        const arc = out.curve({ kind: 'arc', f: { o: add(o, mul(z, h0)), x: x1, y: cross(z, x1), z }, rx: surf.r, ry: surf.r, t0: 0, t1: turn.sweep })
        const end = add(at(h0), mul(z, h1 - h0))
        return out.add({ type: 122, params: [{ ref: arc }, clean(end[0]), clean(end[1]), clean(end[2])], subordinate: true })
      }
      return out.revolution(o, z, { kind: 'line', a: at(h0), b: at(h1) }, turn.sweep)
    }
    case 'sphere': {
      const { o, x, y, z } = surf.f
      const turn = sweepOf(loops, o, z, x, (p) => unit(sub(p, o)))
      const x1 = add(mul(x, Math.cos(turn.start)), mul(y, Math.sin(turn.start)))
      // The meridian in the plane of x1 and z, from the south pole to the
      // north or between the latitudes the face is a patch of.
      const [lat0, lat1] = patch ?? [-Math.PI / 2, Math.PI / 2]
      return out.revolution(o, z, { kind: 'arc', f: { o, x: x1, y: z, z: cross(x1, z) }, rx: surf.r, ry: surf.r, t0: lat0, t1: lat1 }, turn.sweep)
    }
    case 'torus': {
      const { o, x, y, z } = surf.f
      const turn = sweepOf(loops, o, z, x)
      const x1 = add(mul(x, Math.cos(turn.start)), mul(y, Math.sin(turn.start)))
      return out.revolution(o, z, { kind: 'arc', f: { o: add(o, mul(x1, surf.major)), x: x1, y: z, z: cross(x1, z) }, rx: surf.minor, ry: surf.minor, t0: 0, t1: TWO_PI }, turn.sweep)
    }
    case 'revolution': {
      const { o } = surf
      const z = unit(surf.z)
      const foot = (p: V3) => add(o, mul(z, dot(sub(p, o), z)))
      // The generatrix as it stands, and the half-plane through the axis it
      // lies in (when it lies in one).
      const c = surf.curve
      const whole: V3[] = c.kind === 'nurbs' ? sampleCurve(c.c, 6) : c.kind === 'line' ? [c.p, add(c.p, c.d)] : c.kind === 'circle' || c.kind === 'ellipse' ? samplePiece({ kind: 'arc', f: c.f, rx: c.kind === 'circle' ? c.r : c.a, ry: c.kind === 'circle' ? c.r : c.b, t0: 0, t1: TWO_PI }, 6) : []
      if (whole.length === 0) throw new Unsupported('a surface of revolution about a profile of a kind that is not written')
      let far = whole[0]
      for (const p of whole) if (dist(p, foot(p)) > dist(far, foot(far))) far = p
      const reach = dist(far, foot(far))
      if (!(reach > 1e-9)) throw new Unsupported('a surface of revolution whose profile lies on its axis')
      const x = unit(sub(far, foot(far)))
      const yy = cross(z, x)
      const size = Math.max(reach, ...whole.map((p) => dist(p, far)))
      const inPlane = c.kind === 'line' ? Math.abs(dot(c.d, yy)) < 1e-9 && Math.abs(dot(sub(c.p, o), yy)) < size * 1e-7 : whole.every((p) => Math.abs(dot(sub(p, o), yy)) < size * 1e-7 && dot(sub(p, o), x) > -size * 1e-7)
      const turn = inPlane ? sweepOf(loops, o, z, x) : { start: 0, sweep: TWO_PI }
      const back = (p: V3): V3 => {
        const rel = sub(p, o)
        const r = Math.hypot(dot(rel, x), dot(rel, yy))
        return add(foot(p), mul(x, r))
      }
      let generatrix: Curve3
      if (c.kind === 'nurbs') generatrix = { kind: 'nurbs', c: clamped(c.c) }
      else if (!inPlane) throw new Unsupported('a surface of revolution whose profile is not in a plane through its axis')
      else if (c.kind === 'line') {
        const t = extent(pieces.map((p) => samplePiece(p, 8).map((q) => dot(sub(back(q), c.p), c.d))))
        if (!t || !(t[1] - t[0] > 1e-9)) throw new Unsupported('a face of no extent on its surface of revolution')
        generatrix = { kind: 'line', a: add(c.p, mul(c.d, t[0])), b: add(c.p, mul(c.d, t[1])) }
      } else if (c.kind === 'circle' || c.kind === 'ellipse') {
        const rx = c.kind === 'circle' ? c.r : c.a
        const ry = c.kind === 'circle' ? c.r : c.b
        let prev = NaN
        const t = extent(
          pieces.map((p) =>
            samplePiece(p, 8).map((q) => {
              let a = conicAngle(c.f, rx, ry, back(q))
              if (!Number.isNaN(prev)) a += TWO_PI * Math.round((prev - a) / TWO_PI)
              prev = a
              return a
            }),
          ),
        )
        if (!t) throw new Unsupported('a face of no extent on its surface of revolution')
        generatrix = t[1] - t[0] >= TWO_PI - 1e-7 ? { kind: 'arc', f: c.f, rx, ry, t0: 0, t1: TWO_PI } : { kind: 'arc', f: c.f, rx, ry, t0: t[0], t1: t[1] }
      } else throw new Unsupported('a surface of revolution about a profile of a kind that is not written')
      const moved = movePiece(
        generatrix,
        (p) => rotateAbout(p, o, z, turn.start),
        (d) => rotateAbout(d, [0, 0, 0], z, turn.start),
      )
      return out.revolution(o, z, moved, turn.sweep)
    }
    case 'extrusion': {
      const e = unit(surf.d)
      const c = surf.curve
      if (c.kind === 'line') {
        // A line swept along a line is a plane.
        const n = cross(c.d, e)
        if (!(norm(n) > 1e-9)) throw new Unsupported('a line swept along itself')
        const z = unit(n)
        return out.add({ type: 108, form: 0, params: [clean(z[0]), clean(z[1]), clean(z[2]), clean(dot(c.p, z)), { int: 0 }, clean(c.p[0]), clean(c.p[1]), clean(c.p[2]), 0], subordinate: true })
      }
      let directrix: Curve3
      let v: [number, number] | null
      if (c.kind === 'nurbs') {
        const whole = clamped(c.c)
        const flat = planeThrough(whole.poles)
        if (flat && Math.abs(dot(flat.z, e)) > 1e-6) {
          v = extent(pieces.map((p) => samplePiece(p, 8).map((q) => dot(sub(q, flat.o), flat.z) / dot(e, flat.z))))
        } else {
          // Not in a plane across the sweep: each point is laid back onto the
          // profile as seen along the sweep.
          const squash = (p: V3): V3 => sub(p, mul(e, dot(p, e)))
          const seen = transformCurve(whole, squash)
          v = extent(pieces.map((p) => samplePiece(p, 4).map((q) => dot(sub(q, curvePoint(whole, nearestParam(seen, squash(q)))), e))))
        }
        directrix = { kind: 'nurbs', c: whole }
      } else if (c.kind === 'circle' || c.kind === 'ellipse') {
        const rx = c.kind === 'circle' ? c.r : c.a
        const ry = c.kind === 'circle' ? c.r : c.b
        const lean = dot(e, c.f.z)
        if (Math.abs(lean) < 1e-6) throw new Unsupported('a conic swept within its own plane')
        const height = (q: V3) => dot(sub(q, c.f.o), c.f.z) / lean
        v = extent(pieces.map((p) => samplePiece(p, 8).map(height)))
        let prev = NaN
        const t = extent(
          pieces.map((p) =>
            samplePiece(p, 8).map((q) => {
              let a = conicAngle(c.f, rx, ry, sub(q, mul(e, height(q))))
              if (!Number.isNaN(prev)) a += TWO_PI * Math.round((prev - a) / TWO_PI)
              prev = a
              return a
            }),
          ),
        )
        if (!t) throw new Unsupported('a face of no extent on its swept surface')
        directrix = t[1] - t[0] >= TWO_PI - 1e-7 ? { kind: 'arc', f: c.f, rx, ry, t0: 0, t1: TWO_PI } : { kind: 'arc', f: c.f, rx, ry, t0: t[0], t1: t[1] }
      } else throw new Unsupported('a swept surface along a profile of a kind that is not written')
      if (!v || !(v[1] - v[0] > 1e-9)) throw new Unsupported('a face of no height on its swept surface')
      const [v0, v1] = v
      const placed = movePiece(
        directrix,
        (p) => add(p, mul(e, v0)),
        (d) => d,
      )
      const curve = out.curve(placed)
      const end = add(startOf(placed), mul(e, v1 - v0))
      return out.add({ type: 122, params: [{ ref: curve }, clean(end[0]), clean(end[1]), clean(end[2])], subordinate: true })
    }
    case 'nurbs':
      return out.splineSurface(surf.s)
  }
}

/**
 * The STEP file's faces as an IGES file in millimetres. Each shell of the
 * STEP file is a group in the IGES file, as the reference application
 * writes them. Faces that cannot be written are left out and counted.
 */
export function stepToIges(step: string, meta: { product: string; fileName: string; author?: string; date?: Date; curves?: readonly IgesLooseCurve[] }): IgesExportResult {
  // Curves alone — sketches with no body built yet — are a file of their own.
  const file = parseStep(step || 'ISO-10303-21;HEADER;ENDSEC;DATA;ENDSEC;END-ISO-10303-21;')
  const geo = new Geo(file)
  const out = new Emit()
  const skipped: Record<string, number> = {}
  const done = new Set<number>()

  const face = (e: StepEntity): number | null => {
    try {
      const surf = geo.surface(e.args[2])
      const loops: Loop[] = []
      for (const b of list(e.args[1])) {
        const bound = file.get(b)
        const loop = file.get(bound.args[1])
        if (loop.type === 'VERTEX_LOOP') continue
        if (loop.type !== 'EDGE_LOOP') throw new Unsupported(`a boundary that is a ${loop.type.toLowerCase().replace(/_/g, ' ')}`)
        const edges: LoopEdge[] = []
        for (const o of list(loop.args[1])) {
          const oriented = file.get(o)
          const edge = file.get(oriented.args[3])
          if (edge.type !== 'EDGE_CURVE') throw new Unsupported(`an edge that is a ${edge.type.toLowerCase().replace(/_/g, ' ')}`)
          const along = oriented.args[4] !== false
          const sense = edge.args[4] !== false
          const v1 = geo.point(file.get(edge.args[1]).args[1])
          const v2 = geo.point(file.get(edge.args[2]).args[1])
          const pieces = piecesOf(geo.curve(edge.args[3]), along ? v1 : v2, along ? v2 : v1, along === sense).filter((p) => pieceLength(p) > 1e-9)
          if (pieces.length > 0) edges.push({ id: edge.id, pieces })
        }
        if (edges.length > 0) loops.push({ outer: bound.type === 'FACE_OUTER_BOUND', left: (e.args[3] !== false) === (bound.args[2] !== false) ? 1 : -1, edges })
      }
      // Entities are only added once the whole face is known to be writable:
      // a face left out leaves nothing of itself behind.
      const mark = out.list.length
      try {
        // The outer boundary: the one the file names, else the widest.
        let outer = loops.findIndex((l) => l.outer)
        if (outer < 0 && loops.length > 0) {
          // By its box: reach from a loop's own first point would make a long
          // slot wider than the outline around it when that starts mid-side.
          const span = (l: Loop) => {
            const lo: V3 = [Infinity, Infinity, Infinity]
            const hi: V3 = [-Infinity, -Infinity, -Infinity]
            for (const ed of l.edges)
              for (const piece of ed.pieces)
                for (const p of samplePiece(piece, 4))
                  for (let k = 0; k < 3; k++) {
                    lo[k] = Math.min(lo[k], p[k])
                    hi[k] = Math.max(hi[k], p[k])
                  }
            return dist(lo, hi)
          }
          const spans = loops.map(span)
          outer = spans.indexOf(Math.max(...spans))
        }
        // A sphere face that is a patch of its sphere is written as that
        // patch, with no outer boundary: see spherePatch.
        let patch: [number, number] | null = null
        if (surf.kind === 'sphere' && outer >= 0) {
          const { o, x, y, z } = surf.f
          const turn = sweepOf(loops, o, z, x, (p) => unit(sub(p, o)))
          patch = spherePatch(loops[outer], o, z, add(mul(x, Math.cos(turn.start)), mul(y, Math.sin(turn.start))), surf.r, turn.sweep)
        }
        const surface = emitSurface(out, surf, loops, patch)
        // Each boundary runs with the face on its left, seen against the
        // written surface's own normal: anticlockwise round the outside in
        // the surface's parameters, as the reference application writes it.
        // Where a boundary alone does not say which side it encloses — a
        // circle round a sphere — a reader goes by the way it runs (Rhino
        // kept the wrong side of every cut sphere).
        const sense = normalSense(surf)
        const boundaries = loops.map((listed, i) => {
          if (patch && i === outer) return -1
          const l = sense !== 0 && listed.left * sense < 0 ? reversedLoop(listed) : listed
          const curves = l.edges.flatMap((ed) => ed.pieces.map((p) => out.curve(p)))
          const composite = out.add({ type: 102, params: [{ int: curves.length }, ...curves.map(ref)], subordinate: true })
          return out.add({ type: 142, params: [{ int: 0 }, ref(surface), { int: 0 }, ref(composite), { int: 2 }], subordinate: true, use: 5 })
        })
        const inner = boundaries.filter((_, i) => i !== outer)
        return out.add({
          type: 144,
          params: [ref(surface), { int: outer >= 0 && !patch ? 1 : 0 }, { int: inner.length }, outer >= 0 && !patch ? ref(boundaries[outer]) : { int: 0 }, ...inner.map(ref)],
          member: true,
        })
      } catch (err) {
        out.list.length = mark
        throw err
      }
    } catch (err) {
      if (!(err instanceof Unsupported)) throw err
      skipped[err.what] = (skipped[err.what] ?? 0) + 1
      return null
    }
  }

  const bodies: number[][] = []
  const shellOf = (e: StepEntity) => {
    const faces: number[] = []
    for (const f of list(e.args[1])) {
      const fe = file.get(f)
      // An oriented shell's faces are wrapped once more.
      if (fe.type !== 'ADVANCED_FACE' && fe.type !== 'FACE_SURFACE') continue
      if (done.has(fe.id)) continue
      done.add(fe.id)
      const id = face(fe)
      if (id !== null) faces.push(id)
    }
    if (faces.length > 0) bodies.push(faces)
  }
  for (const type of ['CLOSED_SHELL', 'OPEN_SHELL']) for (const e of file.ofType(type)) shellOf(e)
  // Faces under no shell.
  const loose: number[] = []
  for (const e of file.ofType('ADVANCED_FACE')) {
    if (done.has(e.id)) continue
    done.add(e.id)
    const id = face(e)
    if (id !== null) loose.push(id)
  }
  for (const id of loose) bodies.push([id])

  // A body of several faces is a group; several bodies are a group of those.
  const tops: number[] = []
  for (const faces of bodies) {
    if (faces.length === 1) tops.push(faces[0])
    else tops.push(out.add({ type: 402, form: 7, params: [{ int: faces.length }, ...faces.map(ref)], member: true }))
  }
  // The curves of their own, after the bodies and in the same top group, as
  // the reference application lists a sketch's line beside its faces.
  let curves = 0
  for (const c of meta.curves ?? []) {
    const id =
      c.kind === 'line' ? out.line(c.a, c.b)
      : c.kind === 'arc' ? out.curve({ kind: 'arc', f: { o: c.center, x: c.x, y: c.y, z: cross(c.x, c.y) }, rx: c.radius, ry: c.radius, t0: c.from, t1: c.to })
      : out.spline({ degree: c.degree, knots: c.knots, poles: c.poles })
    out.list[id].subordinate = false
    out.list[id].member = true
    tops.push(id)
    curves++
  }
  if (tops.length > 1) out.add({ type: 402, form: 7, params: [{ int: tops.length }, ...tops.map(ref)] })
  else if (tops.length === 1) out.list[tops[0]].member = false

  return {
    iges: writeIges(out.list, { product: meta.product, fileName: meta.fileName, system: 'Quick Scan', author: meta.author, date: meta.date, maxCoordinate: out.maxCoordinate }),
    faces: bodies.reduce((n, b) => n + b.length, 0),
    curves,
    bodies: bodies.length,
    skipped,
  }
}
