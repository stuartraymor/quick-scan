// SPDX-License-Identifier: AGPL-3.0-only
// An IGES file's surfaces as a STEP file the CAD kernel reads: the way an
// IGES model comes in as bodies. The kernel has no IGES reader of its own
// (its build leaves that module out), but it reads STEP, and what IGES says
// of a trimmed surface — the surface, and the curves that bound it — STEP
// says too, as a face and its edge loops. So each IGES face is written as a
// STEP face on the same geometry, exactly: a plane stays a plane, a
// cylinder a cylinder, a spline surface keeps its poles and knots. The
// kernel then does what it does for any STEP file — lays the edge curves on
// the surface and checks the face — and the faces are sewn into bodies.
//
// Read: trimmed surfaces (144, with 142 boundaries), bounded surfaces (143,
// with 141), solids by topology (186, with 514/510/508/504/502), and
// surfaces standing on their own; on spline surfaces (128), surfaces of
// revolution (120), tabulated cylinders (122), ruled surfaces between two
// lines or matching splines (118), planes (108) and the analytic surfaces
// (190-198); bounded by lines (110), arcs (100), ellipses (104 form 1),
// polylines (106), parametric cubics (112), splines (126) and composites
// (102), each under its transformation (124). What is left out is counted
// and said, never passed over in silence.

import { igesUnitMm, parseIges, type IgesEntity, type IgesFile, type IgesParam } from './igesFile'
import {
  add,
  cross,
  curvePoint,
  curveRange,
  dist,
  dot,
  extrudeSurface,
  frameOf,
  mul,
  norm,
  packKnots,
  polylineCurve,
  pieceLength,
  planeThrough,
  reverseCurve,
  reversed,
  revolveSurface,
  sampleCurve,
  startOf,
  endOf,
  toNurbs,
  sub,
  subCurve,
  surfacePoint,
  surfaceRange,
  unit,
  type Curve3,
  type Frame,
  type NurbsCurve,
  type NurbsSurface,
  type V3,
} from './nurbs'
import { stepReal, StepWriter } from './stepFile'

/** What the STEP text made of an IGES file says of itself in its header:
 *  its faces came each with edges of its own, and are to be sewn into
 *  bodies when read (Builder.partsOf). */
export const IGES_IMPORT_MARK = 'Quick Scan IGES import'

/** The widest gap between two faces' edges that are still taken as one, mm. */
export const IGES_SEW_MM = 1e-3

/** Whether a stored STEP text was made of an IGES file. */
export const isIgesImport = (step: string): boolean => step.slice(0, 400).includes(IGES_IMPORT_MARK)

/** A file that cannot be brought in, with the reason to show. */
export class IgesImportError extends Error {}

class Unsupported extends Error {
  constructor(readonly what: string) {
    super(what)
  }
}

export interface IgesImportResult {
  /** The STEP file to hand the kernel. */
  step: string
  /** Faces written. */
  faces: number
  /** Solids written whole: those the file gives by topology (entity 186),
   *  and faces that close on themselves (a whole sphere). */
  solids: number
  /** What was left out, by reason, with how many. */
  skipped: Record<string, number>
  /** Curves standing on their own (wireframe), which are not bodies. */
  looseCurves: number
  /** Faces and solids read from entities the file marks blanked (hidden in
   *  the program that wrote it). They are read all the same. */
  blanked: number
  /** The unit the file was written in. */
  unit: string
}

// ---- transformations --------------------------------------------------------

interface Mat {
  r: number[]
  t: V3
}
const IDENTITY: Mat = { r: [1, 0, 0, 0, 1, 0, 0, 0, 1], t: [0, 0, 0] }
const applyMat = (m: Mat, p: V3): V3 => [
  m.r[0] * p[0] + m.r[1] * p[1] + m.r[2] * p[2] + m.t[0],
  m.r[3] * p[0] + m.r[4] * p[1] + m.r[5] * p[2] + m.t[1],
  m.r[6] * p[0] + m.r[7] * p[1] + m.r[8] * p[2] + m.t[2],
]
const turnMat = (m: Mat, d: V3): V3 => [m.r[0] * d[0] + m.r[1] * d[1] + m.r[2] * d[2], m.r[3] * d[0] + m.r[4] * d[1] + m.r[5] * d[2], m.r[6] * d[0] + m.r[7] * d[1] + m.r[8] * d[2]]
/** a after b. */
function compose(a: Mat, b: Mat): Mat {
  const r: number[] = []
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r.push(a.r[i * 3] * b.r[j] + a.r[i * 3 + 1] * b.r[3 + j] + a.r[i * 3 + 2] * b.r[6 + j])
  return { r, t: applyMat(a, b.t) }
}

// ---- geometry between the two files -------------------------------------------

type Surf =
  | { kind: 'plane'; f: Frame }
  | { kind: 'cylinder'; f: Frame; r: number }
  | { kind: 'cone'; f: Frame; r: number; semi: number }
  | { kind: 'sphere'; f: Frame; r: number }
  | { kind: 'torus'; f: Frame; major: number; minor: number }
  | { kind: 'revolution'; profile: NurbsCurve; point: V3; dir: V3 }
  | { kind: 'extrusion'; profile: NurbsCurve; dir: V3; length: number }
  | { kind: 'nurbs'; s: NurbsSurface }

interface SurfaceRead {
  surf: Surf
  /** The surface as poles and knots over its own extent: what its natural
   *  boundary is taken from. Absent for a surface with no extent (a plane). */
  patch?: NurbsSurface
  /** The file's own (u, v) on the surface as the patch's: a surface of
   *  revolution is written generatrix first, angle second, and its patch
   *  the other way; a tabulated cylinder runs 0 to 1 along its length. */
  toPatch?: (u: number, v: number) => [number, number]
}

const num = (p: IgesParam | undefined, fallback = 0): number => (typeof p === 'number' ? p : fallback)

const curveLength = pieceLength

class Reader {
  readonly skipped: Record<string, number> = {}
  private readonly k: number
  /** Where the geometry being read is put: the placement of the subfigure
   *  instance (408) it is read under, the identity outside one. An entity's
   *  own matrix is applied first, then this. */
  base: Mat = IDENTITY

  constructor(readonly file: IgesFile) {
    this.k = igesUnitMm(file.global)
  }

  skip(reason: string) {
    this.skipped[reason] = (this.skipped[reason] ?? 0) + 1
  }

  entity(de: number): IgesEntity {
    const e = this.file.entities.get(de)
    if (!e) throw new Unsupported('a pointer to an entity that is not in the file')
    return e
  }

  /** The entity's own transformation, in the file's units. */
  matrix(e: IgesEntity, seen = 0): Mat {
    if (!e.transform || seen > 8) return IDENTITY
    const m = this.file.entities.get(e.transform)
    if (!m || m.type !== 124) return IDENTITY
    const p = m.params
    const own: Mat = { r: [num(p[0], 1), num(p[1]), num(p[2]), num(p[4]), num(p[5], 1), num(p[6]), num(p[8]), num(p[9]), num(p[10], 1)], t: [num(p[3]), num(p[7]), num(p[11])] }
    // A matrix may itself stand under another.
    return m.transform ? compose(this.matrix(m, seen + 1), own) : own
  }

  /** A point of the file in model space, in millimetres. */
  private place(m: Mat, p: V3): V3 {
    return mul(applyMat(m, p), this.k)
  }

  // ---- curves ----

  /** The curve as its pieces in order, in model space and millimetres. */
  curves(de: number, parent: Mat = this.base, depth = 0): Curve3[] {
    if (depth > 12) throw new Unsupported('curves nested too deep')
    const e = this.entity(de)
    const m = compose(parent, this.matrix(e))
    const p = e.params
    switch (e.type) {
      case 110:
        return [{ kind: 'line', a: this.place(m, [num(p[0]), num(p[1]), num(p[2])]), b: this.place(m, [num(p[3]), num(p[4]), num(p[5])]) }]
      case 100: {
        const z = num(p[0])
        const c: V3 = [num(p[1]), num(p[2]), z]
        const s: V3 = [num(p[3]), num(p[4]), z]
        const t: V3 = [num(p[5]), num(p[6]), z]
        const r = Math.hypot(s[0] - c[0], s[1] - c[1])
        if (!(r > 0)) throw new Unsupported('an arc of no radius')
        const t0 = Math.atan2(s[1] - c[1], s[0] - c[0])
        let t1 = Math.atan2(t[1] - c[1], t[0] - c[0])
        if (dist(s, t) <= r * 1e-9 || t1 <= t0 + 1e-12) t1 += 2 * Math.PI
        if (t1 - t0 > 2 * Math.PI + 1e-9) t1 -= 2 * Math.PI
        const o = this.place(m, c)
        const x = unit(turnMat(m, [1, 0, 0]))
        const y = unit(turnMat(m, [0, 1, 0]))
        const scale = norm(turnMat(m, [1, 0, 0])) * this.k
        return [{ kind: 'arc', f: { o, x, y, z: cross(x, y) }, rx: r * scale, ry: r * scale, t0, t1 }]
      }
      case 104: {
        // An ellipse in standard position: A x² + C y² + F = 0.
        const [A, B, C, D, E, F] = [num(p[0]), num(p[1]), num(p[2]), num(p[3]), num(p[4]), num(p[5])]
        if (e.form !== 1 || Math.abs(B) > 1e-12 || Math.abs(D) > 1e-12 || Math.abs(E) > 1e-12 || !(-F / A > 0) || !(-F / C > 0)) throw new Unsupported('a conic that is not an ellipse in standard position (104)')
        const rx = Math.sqrt(-F / A)
        const ry = Math.sqrt(-F / C)
        const z = num(p[6])
        const s: V3 = [num(p[7]), num(p[8]), z]
        const t: V3 = [num(p[9]), num(p[10]), z]
        const t0 = Math.atan2(s[1] / ry, s[0] / rx)
        let t1 = Math.atan2(t[1] / ry, t[0] / rx)
        if (dist(s, t) <= Math.max(rx, ry) * 1e-9 || t1 <= t0 + 1e-12) t1 += 2 * Math.PI
        const o = this.place(m, [0, 0, z])
        const x = unit(turnMat(m, [1, 0, 0]))
        const y = unit(turnMat(m, [0, 1, 0]))
        const scale = norm(turnMat(m, [1, 0, 0])) * this.k
        return [{ kind: 'arc', f: { o, x, y, z: cross(x, y) }, rx: rx * scale, ry: ry * scale, t0, t1 }]
      }
      case 106: {
        const ip = num(p[0])
        const n = num(p[1])
        const pts: V3[] = []
        if (ip === 1) {
          const z = num(p[2])
          for (let i = 0; i < n; i++) pts.push(this.place(m, [num(p[3 + i * 2]), num(p[4 + i * 2]), z]))
        } else {
          const stride = ip === 3 ? 6 : 3
          for (let i = 0; i < n; i++) pts.push(this.place(m, [num(p[2 + i * stride]), num(p[3 + i * stride]), num(p[4 + i * stride])]))
        }
        if (pts.length < 2) throw new Unsupported('a polyline of fewer than two points (106)')
        return pts.length === 2 ? [{ kind: 'line', a: pts[0], b: pts[1] }] : [{ kind: 'nurbs', c: polylineCurve(pts) }]
      }
      case 112: {
        // Cubic pieces by their coefficients: each as a Bezier, joined on
        // triple knots.
        const n = num(p[3])
        const T: number[] = []
        for (let i = 0; i <= n; i++) T.push(num(p[4 + i]))
        const base = 5 + n
        const poles: V3[] = []
        const knots: number[] = [T[0], T[0], T[0], T[0]]
        for (let i = 0; i < n; i++) {
          const q = base + i * 12
          const h = T[i + 1] - T[i]
          const co = (axis: number) => [num(p[q + axis * 4]), num(p[q + axis * 4 + 1]), num(p[q + axis * 4 + 2]), num(p[q + axis * 4 + 3])]
          const [X, Y, Z] = [co(0), co(1), co(2)]
          const bez = (k: number): V3 => {
            const f = (c: number[]) => (k === 0 ? c[0] : k === 1 ? c[0] + (c[1] * h) / 3 : k === 2 ? c[0] + (2 * c[1] * h) / 3 + (c[2] * h * h) / 3 : c[0] + c[1] * h + c[2] * h * h + c[3] * h * h * h)
            return this.place(m, [f(X), f(Y), f(Z)])
          }
          if (i === 0) poles.push(bez(0))
          poles.push(bez(1), bez(2), bez(3))
          knots.push(T[i + 1], T[i + 1], T[i + 1])
        }
        knots.push(T[n])
        if (poles.length < 4) throw new Unsupported('a parametric spline with no piece (112)')
        return [{ kind: 'nurbs', c: { degree: 3, knots, poles } }]
      }
      case 126: {
        const K = num(p[0])
        const M = num(p[1])
        const count = K + 1
        const nk = K + M + 2
        let at = 6
        const knots = p.slice(at, at + nk).map((v) => num(v))
        at += nk
        const weights = p.slice(at, at + count).map((v) => num(v, 1))
        at += count
        const poles: V3[] = []
        for (let i = 0; i < count; i++) poles.push(this.place(m, [num(p[at + i * 3]), num(p[at + i * 3 + 1]), num(p[at + i * 3 + 2])]))
        at += count * 3
        if (poles.length < M + 1 || knots.length !== nk) throw new Unsupported('a spline curve with too few poles or knots (126)')
        const rational = weights.some((w) => Math.abs(w - weights[0]) > 1e-12)
        let c: NurbsCurve = { degree: M, knots, poles, ...(rational ? { weights } : {}) }
        const v0 = num(p[at], knots[M])
        const v1 = num(p[at + 1], knots[count])
        const span = knots[count] - knots[M]
        if (v0 > knots[M] + span * 1e-9 || v1 < knots[count] - span * 1e-9) c = subCurve(c, v0, v1)
        else if (knots[0] !== knots[M] || knots[count] !== knots[nk - 1]) c = subCurve(c, knots[M], knots[count])
        if (M === 1 && poles.length === 2) return [{ kind: 'line', a: poles[0], b: poles[1] }]
        return [{ kind: 'nurbs', c }]
      }
      case 102: {
        const n = num(p[0])
        const out: Curve3[] = []
        for (let i = 0; i < n; i++) out.push(...this.curves(num(p[1 + i]), m, depth + 1))
        return out
      }
      default:
        throw new Unsupported(`a curve of type ${e.type}`)
    }
  }

  // ---- surfaces ----

  private line(de: number, parent: Mat): { a: V3; b: V3 } {
    const c = this.curves(de, parent)
    if (c.length !== 1 || c[0].kind !== 'line') throw new Unsupported('an axis that is not a line')
    return c[0]
  }

  private point(de: number, parent: Mat): V3 {
    const e = this.entity(de)
    if (e.type !== 116) throw new Unsupported('a location that is not a point (116)')
    return this.place(compose(parent, this.matrix(e)), [num(e.params[0]), num(e.params[1]), num(e.params[2])])
  }

  private direction(de: number, parent: Mat): V3 {
    const e = this.entity(de)
    if (e.type !== 123) throw new Unsupported('a direction that is not one (123)')
    return unit(turnMat(compose(parent, this.matrix(e)), [num(e.params[0]), num(e.params[1]), num(e.params[2])]))
  }

  surface(de: number, parent: Mat = this.base): SurfaceRead {
    const e = this.entity(de)
    const m = compose(parent, this.matrix(e))
    const p = e.params
    switch (e.type) {
      case 128: {
        const K1 = num(p[0])
        const K2 = num(p[1])
        const M1 = num(p[2])
        const M2 = num(p[3])
        const nu = K1 + 1
        const nv = K2 + 1
        let at = 9
        const knotsU = p.slice(at, at + K1 + M1 + 2).map((v) => num(v))
        at += K1 + M1 + 2
        const knotsV = p.slice(at, at + K2 + M2 + 2).map((v) => num(v))
        at += K2 + M2 + 2
        // Weights and poles run with the first index fastest.
        const weights: number[][] = Array.from({ length: nu }, () => new Array<number>(nv).fill(1))
        let rational = false
        const w0 = num(p[at], 1)
        for (let j = 0; j < nv; j++)
          for (let i = 0; i < nu; i++) {
            const w = num(p[at + j * nu + i], 1)
            weights[i][j] = w
            if (Math.abs(w - w0) > 1e-12) rational = true
          }
        at += nu * nv
        const poles: V3[][] = Array.from({ length: nu }, () => new Array<V3>(nv))
        for (let j = 0; j < nv; j++)
          for (let i = 0; i < nu; i++) {
            const q = at + (j * nu + i) * 3
            poles[i][j] = this.place(m, [num(p[q]), num(p[q + 1]), num(p[q + 2])])
          }
        if (nu < M1 + 1 || nv < M2 + 1 || p.length < at + nu * nv * 3) throw new Unsupported('a spline surface with too few poles (128)')
        const s: NurbsSurface = { degreeU: M1, degreeV: M2, knotsU, knotsV, poles, ...(rational ? { weights } : {}) }
        const flat = planeThrough(poles.flat())
        return flat ? { surf: { kind: 'plane', f: flat }, patch: s } : { surf: { kind: 'nurbs', s }, patch: s }
      }
      case 120: {
        const axis = this.line(num(p[0]), m)
        const gen = this.curves(num(p[1]), m)
        if (gen.length !== 1) throw new Unsupported('a surface of revolution about a profile of several pieces (120)')
        const sa = num(p[2])
        let ta = num(p[3], 2 * Math.PI)
        if (ta <= sa) ta += 2 * Math.PI
        // The turn is counter-clockwise about the axis as the entity defines
        // it; under a placement that mirrors (the reference application
        // writes them), the placed surface turns the other way about the
        // placed axis.
        const r = m.r
        const mirrored = r[0] * (r[4] * r[8] - r[5] * r[7]) - r[1] * (r[3] * r[8] - r[5] * r[6]) + r[2] * (r[3] * r[7] - r[4] * r[6]) < 0
        const dir = mul(unit(sub(axis.b, axis.a)), mirrored ? -1 : 1)
        const profile = toNurbs(gen[0])
        const patch = revolveSurface(profile, axis.a, dir, sa, Math.min(ta, sa + 2 * Math.PI))
        // The file's (u, v) is the profile's parameter, then the angle. An
        // arc's parameter is its angle from 0 to 2π in the file; here it
        // starts where atan2 puts it.
        const g = gen[0]
        const shift = g.kind === 'arc' && g.t0 < 0 ? 2 * Math.PI : 0
        return { surf: revolutionOf(g, profile, axis.a, dir), patch, toPatch: (u, v) => [v, u - shift] }
      }
      case 122: {
        const gen = this.curves(num(p[0]), m)
        if (gen.length !== 1) throw new Unsupported('a tabulated cylinder along a profile of several pieces (122)')
        const end = this.place(m, [num(p[1]), num(p[2]), num(p[3])])
        const sweep = sub(end, startOf(gen[0]))
        const length = norm(sweep)
        if (!(length > 0)) throw new Unsupported('a tabulated cylinder of no length (122)')
        const profile = toNurbs(gen[0])
        const patch = extrudeSurface(profile, sweep, 0, length)
        const along01 = (u: number, v: number): [number, number] => [u, v * length]
        const g = gen[0]
        if (g.kind === 'line') {
          const along = unit(sub(g.b, g.a))
          const n = cross(along, unit(sweep))
          if (norm(n) > 1e-9) return { surf: { kind: 'plane', f: frameOf(g.a, n, along) }, patch, toPatch: along01 }
        }
        if (g.kind === 'arc' && Math.abs(g.rx - g.ry) <= 1e-9 * g.rx && Math.abs(Math.abs(dot(unit(sweep), g.f.z)) - 1) < 1e-12) return { surf: { kind: 'cylinder', f: frameOf(g.f.o, g.f.z, g.f.x), r: g.rx }, patch, toPatch: along01 }
        return { surf: { kind: 'extrusion', profile, dir: unit(sweep), length }, patch, toPatch: along01 }
      }
      case 118: {
        const a = this.curves(num(p[0]), m)
        const b = this.curves(num(p[1]), m)
        if (a.length !== 1 || b.length !== 1) throw new Unsupported('a ruled surface between curves of several pieces (118)')
        let ca = toNurbs(a[0])
        let cb = toNurbs(b[0])
        if (num(p[2]) === 1) cb = reverseCurve(cb)
        const same = ca.degree === cb.degree && ca.poles.length === cb.poles.length && sameKnots(ca.knots, cb.knots) && !ca.weights === !cb.weights
        if (!same) throw new Unsupported('a ruled surface between curves that do not match (118)')
        ca = { ...ca }
        const s: NurbsSurface = { degreeU: ca.degree, degreeV: 1, knotsU: [...ca.knots], knotsV: [0, 0, 1, 1], poles: ca.poles.map((q, i) => [q, cb.poles[i]]) }
        if (ca.weights && cb.weights) s.weights = ca.weights.map((w, i) => [w, cb.weights![i]])
        const flat = planeThrough(s.poles.flat())
        return flat ? { surf: { kind: 'plane', f: flat }, patch: s } : { surf: { kind: 'nurbs', s }, patch: s }
      }
      case 108: {
        const n: V3 = [num(p[0]), num(p[1]), num(p[2])]
        const len = norm(n)
        if (!(len > 0)) throw new Unsupported('a plane with no normal (108)')
        const o = this.place(m, mul(n, num(p[3]) / (len * len)))
        return { surf: { kind: 'plane', f: frameOf(o, unit(turnMat(m, n))) } }
      }
      case 190: {
        const o = this.point(num(p[0]), m)
        const z = this.direction(num(p[1]), m)
        return { surf: { kind: 'plane', f: frameOf(o, z, p[2] ? this.direction(num(p[2]), m) : undefined) } }
      }
      case 192: {
        const o = this.point(num(p[0]), m)
        const z = this.direction(num(p[1]), m)
        return { surf: { kind: 'cylinder', f: frameOf(o, z, p[3] ? this.direction(num(p[3]), m) : undefined), r: num(p[2]) * this.k } }
      }
      case 194: {
        const o = this.point(num(p[0]), m)
        const z = this.direction(num(p[1]), m)
        return { surf: { kind: 'cone', f: frameOf(o, z, p[4] ? this.direction(num(p[4]), m) : undefined), r: num(p[2]) * this.k, semi: (num(p[3]) * Math.PI) / 180 } }
      }
      case 196: {
        const o = this.point(num(p[0]), m)
        const z = p[2] ? this.direction(num(p[2]), m) : ([0, 0, 1] as V3)
        return { surf: { kind: 'sphere', f: frameOf(o, z, p[3] ? this.direction(num(p[3]), m) : undefined), r: num(p[1]) * this.k } }
      }
      case 198: {
        const o = this.point(num(p[0]), m)
        const z = this.direction(num(p[1]), m)
        return { surf: { kind: 'torus', f: frameOf(o, z, p[4] ? this.direction(num(p[4]), m) : undefined), major: num(p[2]) * this.k, minor: num(p[3]) * this.k } }
      }
      default:
        throw new Unsupported(`a surface of type ${e.type}`)
    }
  }

  /** A boundary given only in the surface's own (u, v): walked on the
   *  surface and kept as a fine polyline. */
  onSurface(de: number, s: SurfaceRead): Curve3[] {
    if (!s.patch) throw new Unsupported('a boundary given only in parameter space on a surface with no extent')
    // Parameter-space curves are plain numbers: no unit, no placement.
    const raw = new Reader({ global: { ...this.file.global, unitFlag: 2, unitName: 'MM' }, entities: this.file.entities })
    const out: Curve3[] = []
    for (const piece of raw.curves(de)) {
      const uv = sampleCurve(toNurbs(piece), 24)
      const pts = uv.map((q) => {
        const [u, v] = s.toPatch ? s.toPatch(q[0], q[1]) : [q[0], q[1]]
        return surfacePoint(s.patch!, u, v)
      })
      out.push({ kind: 'nurbs', c: polylineCurve(pts) })
    }
    return out
  }

  /** A boundary's own run in the surface's (u, v), as the patch's
   *  parameters, sampled finely; null where the surface has no patch. */
  uvLoop(de: number, s: SurfaceRead): [number, number][] | null {
    if (!s.patch) return null
    const raw = new Reader({ global: { ...this.file.global, unitFlag: 2, unitName: 'MM' }, entities: this.file.entities })
    const out: [number, number][] = []
    for (const piece of raw.curves(de)) for (const q of sampleCurve(toNurbs(piece), 24)) out.push(s.toPatch ? s.toPatch(q[0], q[1]) : [q[0], q[1]])
    return out
  }
}

const sameKnots = (a: readonly number[], b: readonly number[]) => {
  if (a.length !== b.length) return false
  const sa = a[a.length - 1] - a[0]
  const sb = b[b.length - 1] - b[0]
  if (!(sa > 0) || !(sb > 0)) return false
  return a.every((k, i) => Math.abs((k - a[0]) / sa - (b[i] - b[0]) / sb) < 1e-9)
}

/** What a profile turned about an axis is, named where it has a name. */
function revolutionOf(gen: Curve3, profile: NurbsCurve, point: V3, dir: V3): Surf {
  const foot = (q: V3) => add(point, mul(dir, dot(sub(q, point), dir)))
  const radius = (q: V3) => dist(q, foot(q))
  if (gen.kind === 'line') {
    const [r1, r2] = [radius(gen.a), radius(gen.b)]
    const [h1, h2] = [dot(sub(gen.a, point), dir), dot(sub(gen.b, point), dir)]
    const size = Math.max(dist(gen.a, gen.b), r1, r2)
    // Both ends on the axis side-by-side would be a line on the axis: no surface.
    if (Math.abs(r1 - r2) <= size * 1e-10 && r1 > size * 1e-10) {
      const radial = unit(sub(gen.a, foot(gen.a)))
      return { kind: 'cylinder', f: frameOf(foot(gen.a), dir, radial), r: r1 }
    }
    if (Math.abs(h1 - h2) <= size * 1e-10) {
      const far = r1 > r2 ? gen.a : gen.b
      return { kind: 'plane', f: frameOf(foot(far), dir, unit(sub(far, foot(far)))) }
    }
    // A cone: its frame at the end of smaller radius, opening along +z.
    const [near, farEnd, rn, rf, hn, hf] = r1 <= r2 ? [gen.a, gen.b, r1, r2, h1, h2] : [gen.b, gen.a, r2, r1, h2, h1]
    const z = hf > hn ? dir : mul(dir, -1)
    const radialSeed = rn > size * 1e-10 ? sub(near, foot(near)) : sub(farEnd, foot(farEnd))
    return { kind: 'cone', f: frameOf(foot(near), z, unit(radialSeed)), r: rn, semi: Math.atan2(rf - rn, Math.abs(hf - hn)) }
  }
  if (gen.kind === 'arc' && Math.abs(gen.rx - gen.ry) <= 1e-9 * gen.rx) {
    const c = gen.f.o
    const off = radius(c)
    const inPlane = Math.abs(dot(gen.f.z, dir)) < 1e-9
    if (inPlane && off <= gen.rx * 1e-9) return { kind: 'sphere', f: frameOf(c, dir), r: gen.rx }
    if (inPlane && off > gen.rx * (1 + 1e-9)) return { kind: 'torus', f: frameOf(foot(c), dir, unit(sub(c, foot(c)))), major: off, minor: gen.rx }
  }
  return { kind: 'revolution', profile, point, dir }
}

// ---- writing STEP -------------------------------------------------------------

class Out {
  readonly w = new StepWriter()
  private points = new Map<string, number>()

  pt(p: V3): number {
    return this.w.add(`CARTESIAN_POINT('',(${stepReal(p[0])},${stepReal(p[1])},${stepReal(p[2])}))`)
  }
  dir(d: V3): number {
    return this.w.add(`DIRECTION('',(${stepReal(d[0])},${stepReal(d[1])},${stepReal(d[2])}))`)
  }
  axis2(f: Frame): number {
    return this.w.add(`AXIS2_PLACEMENT_3D('',#${this.pt(f.o)},#${this.dir(f.z)},#${this.dir(f.x)})`)
  }
  /** One vertex for points that are the same place to a hundredth of a micron. */
  vertex(p: V3): number {
    const key = p.map((v) => Math.round(v * 1e5)).join(',')
    let id = this.points.get(key)
    if (id === undefined) {
      id = this.w.add(`VERTEX_POINT('',#${this.pt(p)})`)
      this.points.set(key, id)
    }
    return id
  }
  nurbsCurve(c: NurbsCurve): number {
    const pts = c.poles.map((q) => `#${this.pt(q)}`).join(',')
    const { knots, mults } = packKnots(c.knots)
    const km = `(${mults.join(',')}),(${knots.map(stepReal).join(',')}),.UNSPECIFIED.`
    if (!c.weights) return this.w.add(`B_SPLINE_CURVE_WITH_KNOTS('',${c.degree},(${pts}),.UNSPECIFIED.,.F.,.F.,${km})`)
    return this.w.add(
      `(BOUNDED_CURVE() B_SPLINE_CURVE(${c.degree},(${pts}),.UNSPECIFIED.,.F.,.F.) B_SPLINE_CURVE_WITH_KNOTS(${km}) CURVE() GEOMETRIC_REPRESENTATION_ITEM() RATIONAL_B_SPLINE_CURVE((${c.weights.map(stepReal).join(',')})) REPRESENTATION_ITEM(''))`,
    )
  }
  curve(c: Curve3): number {
    if (c.kind === 'line') {
      const d = sub(c.b, c.a)
      return this.w.add(`LINE('',#${this.pt(c.a)},#${this.w.add(`VECTOR('',#${this.dir(unit(d))},${stepReal(norm(d))})`)})`)
    }
    if (c.kind === 'arc') {
      const f = frameOf(c.f.o, c.f.z, c.f.x)
      if (Math.abs(c.rx - c.ry) <= 1e-12 * c.rx) return this.w.add(`CIRCLE('',#${this.axis2(f)},${stepReal(c.rx)})`)
      return this.w.add(`ELLIPSE('',#${this.axis2(f)},${stepReal(c.rx)},${stepReal(c.ry)})`)
    }
    return this.nurbsCurve(c.c)
  }
  nurbsSurface(s: NurbsSurface): number {
    const rows = s.poles.map((row) => `(${row.map((q) => `#${this.pt(q)}`).join(',')})`).join(',')
    const u = packKnots(s.knotsU)
    const v = packKnots(s.knotsV)
    const km = `(${u.mults.join(',')}),(${v.mults.join(',')}),(${u.knots.map(stepReal).join(',')}),(${v.knots.map(stepReal).join(',')}),.UNSPECIFIED.`
    if (!s.weights) return this.w.add(`B_SPLINE_SURFACE_WITH_KNOTS('',${s.degreeU},${s.degreeV},(${rows}),.UNSPECIFIED.,.F.,.F.,.F.,${km})`)
    const ws = s.weights.map((row) => `(${row.map(stepReal).join(',')})`).join(',')
    return this.w.add(
      `(BOUNDED_SURFACE() B_SPLINE_SURFACE(${s.degreeU},${s.degreeV},(${rows}),.UNSPECIFIED.,.F.,.F.,.F.) B_SPLINE_SURFACE_WITH_KNOTS(${km}) GEOMETRIC_REPRESENTATION_ITEM() RATIONAL_B_SPLINE_SURFACE((${ws})) REPRESENTATION_ITEM('') SURFACE())`,
    )
  }
  surface(s: Surf): number {
    switch (s.kind) {
      case 'plane':
        return this.w.add(`PLANE('',#${this.axis2(s.f)})`)
      case 'cylinder':
        return this.w.add(`CYLINDRICAL_SURFACE('',#${this.axis2(s.f)},${stepReal(s.r)})`)
      case 'cone':
        return this.w.add(`CONICAL_SURFACE('',#${this.axis2(s.f)},${stepReal(s.r)},${stepReal(s.semi)})`)
      case 'sphere':
        return this.w.add(`SPHERICAL_SURFACE('',#${this.axis2(s.f)},${stepReal(s.r)})`)
      case 'torus':
        return this.w.add(`TOROIDAL_SURFACE('',#${this.axis2(s.f)},${stepReal(s.major)},${stepReal(s.minor)})`)
      case 'revolution':
        return this.w.add(`SURFACE_OF_REVOLUTION('',#${this.nurbsCurve(s.profile)},#${this.w.add(`AXIS1_PLACEMENT('',#${this.pt(s.point)},#${this.dir(s.dir)})`)})`)
      case 'extrusion':
        return this.w.add(`SURFACE_OF_LINEAR_EXTRUSION('',#${this.nurbsCurve(s.profile)},#${this.w.add(`VECTOR('',#${this.dir(s.dir)},${stepReal(s.length)})`)})`)
      case 'nurbs':
        return this.nurbsSurface(s.s)
    }
  }
  /** A loop of pieces in order as an edge loop. Pieces of no length are
   *  dropped; a null when nothing is left. */
  loop(pieces: readonly Curve3[], tol: number): number | null {
    const real = pieces.filter((c) => curveLength(c) > tol)
    if (real.length === 0) return null
    const edges: string[] = []
    // An edge used a second time the other way round — a seam — is the same
    // edge, turned.
    // A closed piece ends where it starts: which way it runs is told by its
    // quarter points — the first of one is the third of its twin turned
    // (a whole torus's two seams, each a full circle used once each way).
    const made: { a: V3; b: V3; mid: V3; q1: V3; q3: V3; id: number }[] = []
    for (const c of real) {
      const a = startOf(c)
      const b = endOf(c)
      const n = toNurbs(c)
      const r = curveRange(n)
      const at = (t: number) => curvePoint(n, r[0] + (r[1] - r[0]) * t)
      const mid = at(0.5)
      const q1 = at(0.25)
      const q3 = at(0.75)
      const twin = made.find((e) => dist(e.a, b) <= tol && dist(e.b, a) <= tol && dist(e.mid, mid) <= tol && (dist(a, b) > tol || (dist(e.q1, q3) <= tol && dist(e.q3, q1) <= tol && dist(q1, q3) > tol)))
      if (twin) {
        edges.push(`#${this.w.add(`ORIENTED_EDGE('',*,*,#${twin.id},.F.)`)}`)
        continue
      }
      const id = this.w.add(`EDGE_CURVE('',#${this.vertex(a)},#${this.vertex(b)},#${this.curve(c)},.T.)`)
      made.push({ a, b, mid, q1, q3, id })
      edges.push(`#${this.w.add(`ORIENTED_EDGE('',*,*,#${id},.T.)`)}`)
    }
    return this.w.add(`EDGE_LOOP('',(${edges.join(',')}))`)
  }
}

/** The four sides of a patch as a loop: u-low to u-high along v-low, up
 *  the u-high side, back along v-high, down the u-low side. */
function naturalLoop(s: NurbsSurface): Curve3[] {
  const nu = s.poles.length
  const nv = s.poles[0].length
  const row = (j: number): NurbsCurve => ({ degree: s.degreeU, knots: [...s.knotsU], poles: s.poles.map((r) => r[j]), ...(s.weights ? { weights: s.weights.map((r) => r[j]) } : {}) })
  const col = (i: number): NurbsCurve => ({ degree: s.degreeV, knots: [...s.knotsV], poles: [...s.poles[i]], ...(s.weights ? { weights: [...s.weights[i]] } : {}) })
  const clamp = (c: NurbsCurve): NurbsCurve => {
    const [a, b] = curveRange(c)
    return c.knots[0] === a && c.knots[c.knots.length - 1] === b && c.knots[c.degree] === c.knots[0] ? c : subCurve(c, a, b)
  }
  return [
    { kind: 'nurbs', c: clamp(row(0)) },
    { kind: 'nurbs', c: clamp(col(nu - 1)) },
    { kind: 'nurbs', c: reverseCurve(clamp(row(nv - 1))) },
    { kind: 'nurbs', c: reverseCurve(clamp(col(0))) },
  ]
}

/** A side of a patch as the line or the arc of a circle it is, where it is
 *  one: a meridian or a circle of latitude of a sphere, a cone's straight
 *  side. The kernel places a circle on a sphere through its poles where it
 *  loses a spline there (half a sphere came back as the whole of it). */
function plainSide(side: Curve3): Curve3 {
  if (side.kind !== 'nurbs') return side
  const c = side.c
  const [a, b] = curveRange(c)
  if (!(b > a)) return side
  const N = 16
  const pts: V3[] = []
  for (let i = 0; i <= N; i++) pts.push(curvePoint(c, a + ((b - a) * i) / N))
  const length = pts.reduce((n, q, i) => (i ? n + dist(q, pts[i - 1]) : 0), 0)
  if (!(length > 0)) return side
  const tol = length * 1e-9
  const [S, E] = [pts[0], pts[N]]
  if (dist(S, E) > tol && pts.every((q) => norm(cross(sub(q, S), sub(E, S))) <= tol * dist(S, E))) return { kind: 'line', a: S, b: E }
  // The circle through three of its points, a quarter of the way apart.
  const [A, B, C] = [pts[0], pts[N / 4], pts[N / 2]]
  const ab = sub(B, A)
  const ac = sub(C, A)
  const n = cross(ab, ac)
  const n2 = dot(n, n)
  if (!(n2 > 1e-24 * length ** 4)) return side
  const o = add(A, mul(add(mul(cross(n, ab), dot(ac, ac)), mul(cross(ac, n), dot(ab, ab))), 1 / (2 * n2)))
  const r = dist(o, A)
  const z = unit(n)
  if (!pts.every((q) => Math.abs(dist(q, o) - r) <= tol && Math.abs(dot(sub(q, o), z)) <= tol)) return side
  const x = unit(sub(A, o))
  const y = cross(z, x)
  // The turn to each point in order: it goes one way, anticlockwise about z.
  let turned = 0
  let prev = 0
  for (let i = 1; i <= N; i++) {
    const rel = sub(pts[i], o)
    let t = Math.atan2(dot(rel, y), dot(rel, x))
    while (t < prev - 1e-9) t += 2 * Math.PI
    if (t - prev > Math.PI) return side
    prev = t
    turned = t
  }
  if (dist(S, E) <= tol) turned = 2 * Math.PI
  return turned > 1e-9 ? { kind: 'arc', f: { o, x, y, z }, rx: r, ry: r, t0: 0, t1: turned } : side
}

/**
 * A boundary the file gives no run in (u, v) for, running the way a STEP
 * face wants it. Such a boundary is written with the face to its left seen
 * against the surface's own normal as the file's parameters give it —
 * anticlockwise round the outside, clockwise round a hole — and on a
 * sphere, a torus or a turned profile that is all that says which side of
 * it the face is. Where the STEP surface's normal is the other way, the
 * boundary is turned round.
 */
function conventionLoop(pieces: Curve3[], s: SurfaceRead): Curve3[] {
  const patch = s.patch
  if (!patch || pieces.length === 0 || s.surf.kind === 'plane' || s.surf.kind === 'cylinder') return pieces
  const { u: [u0, u1], v: [v0, v1] } = surfaceRange(patch)
  const hu = (u1 - u0) * 1e-3
  const hv = (v1 - v0) * 1e-3
  let normal: { at: V3; n: V3 } | null = null
  let most = 0
  for (const [a, b] of [[0.5, 0.5], [0.31, 0.43], [0.72, 0.64]]) {
    const u = u0 + (u1 - u0) * a
    const v = v0 + (v1 - v0) * b
    const su = sub(surfacePoint(patch, u + hu, v), surfacePoint(patch, u - hu, v))
    const sv = sub(surfacePoint(patch, u, v + hv), surfacePoint(patch, u, v - hv))
    const n = cross(su, sv)
    const weight = norm(n) / Math.max(norm(su) * norm(sv), 1e-300)
    if (weight > most) { most = weight; normal = { at: surfacePoint(patch, u, v), n } }
  }
  if (!normal || !(most > 1e-6)) return pieces
  const agree = dot(normal.n, stepNormal(s.surf, normal.at, normal.n)) > 0
  // The file's (u, v) against the patch's: the same way round, or turned over.
  let same = true
  if (s.toPatch) {
    const [o, a, b] = [s.toPatch(0, 0), s.toPatch(1, 0), s.toPatch(0, 1)]
    same = (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]) > 0
  }
  return agree === same ? pieces : pieces.map(reversed).reverse()
}

/** Whether a patch closes on itself with no edge left free: each of its
 *  sides is a point, or is the side across from it run the other way. */
function closesOnItself(s: NurbsSurface): boolean {
  const sides = naturalLoop(s)
  const size = Math.max(...sides.map((c) => pieceLength(c)))
  const tol = size * 1e-7
  const mid = (c: Curve3) => {
    const n = toNurbs(c)
    const r = curveRange(n)
    return curvePoint(n, (r[0] + r[1]) / 2)
  }
  const met = (p: Curve3, q: Curve3) => (pieceLength(p) <= tol && pieceLength(q) <= tol) || (dist(startOf(p), endOf(q)) <= tol && dist(endOf(p), startOf(q)) <= tol && dist(mid(p), mid(q)) <= tol)
  return size > 0 && met(sides[0], sides[2]) && met(sides[1], sides[3])
}

/** Whether a boundary runs every one of its pieces once each way — a
 *  closed surface's seams and nothing else, as a whole torus is written
 *  when its one face is given a boundary (STEP's own form: the circle round
 *  the tube and the circle along the spine, each used twice). Such a loop
 *  cuts nothing off: the face is the whole surface. */
function cancelsItself(pieces: Curve3[]): boolean {
  if (pieces.length < 2 || pieces.length % 2 !== 0) return false
  const size = Math.max(...pieces.map((c) => pieceLength(c)))
  const tol = size * 1e-6
  const mid = (c: Curve3) => {
    const n = toNurbs(c)
    const r = curveRange(n)
    return curvePoint(n, (r[0] + r[1]) / 2)
  }
  const quarter = (c: Curve3, t: number) => {
    const n = toNurbs(c)
    const r = curveRange(n)
    return curvePoint(n, r[0] + (r[1] - r[0]) * t)
  }
  const left = pieces.map((_, i) => i)
  while (left.length > 0) {
    const a = pieces[left.shift()!]
    const at = left.findIndex((j) => dist(startOf(a), endOf(pieces[j])) <= tol && dist(endOf(a), startOf(pieces[j])) <= tol && dist(mid(a), mid(pieces[j])) <= tol && dist(quarter(a, 0.25), quarter(pieces[j], 0.75)) <= tol)
    if (at < 0) return false
    left.splice(at, 1)
  }
  return size > 0
}

/** A boundary less the stretches it runs out along and straight back: on a
 *  sphere those are its seam, written by the systems that cut a sphere open
 *  along one. The kernel puts a sphere's seam where it wants it, and a seam
 *  given in two parts (a sphere cut by a plane along its axis) it could not
 *  place: the face came back larger than the sphere. Nothing is taken from
 *  a boundary that is all seam. */
function withoutSeams(pieces: Curve3[]): Curve3[] {
  const size = Math.max(0, ...pieces.map((c) => pieceLength(c)))
  const tol = size * 1e-6
  const at = (c: Curve3, t: number) => {
    const n = toNurbs(c)
    const r = curveRange(n)
    return curvePoint(n, r[0] + (r[1] - r[0]) * t)
  }
  const back = (a: Curve3, b: Curve3) => dist(startOf(a), endOf(b)) <= tol && dist(endOf(a), startOf(b)) <= tol && dist(at(a, 0.5), at(b, 0.5)) <= tol && dist(at(a, 0.25), at(b, 0.75)) <= tol
  const left = [...pieces]
  for (let again = true; again && left.length > 2; ) {
    again = false
    for (let i = 0; i < left.length; i++) {
      const j = (i + 1) % left.length
      if (!back(left[i], left[j])) continue
      left.splice(Math.max(i, j), 1)
      left.splice(Math.min(i, j), 1)
      again = true
      break
    }
  }
  return left.length > 0 && left.length < pieces.length ? left : pieces
}

/** Whether a sphere's patch goes all the way round and from pole to pole:
 *  two of its sides are points, the other two the same meridian. */
function wholeSphere(s: NurbsSurface, r: number): boolean {
  const sides = naturalLoop(s)
  const lengths = sides.map((c) => pieceLength(c))
  const tol = r * 1e-7
  const [a, b] = [sides[0], sides[2]]
  const [c, d] = [sides[1], sides[3]]
  // The same meridian, not two of them pole to pole (a half, a quarter of
  // a sphere): they meet half way up as well as at the poles.
  const mid = (c: Curve3) => {
    const n = toNurbs(c)
    const range = curveRange(n)
    return curvePoint(n, (range[0] + range[1]) / 2)
  }
  const pair = (p: Curve3, q: Curve3, i: number, j: number, k: number, l: number) => lengths[i] > r && lengths[j] > r && lengths[k] <= tol && lengths[l] <= tol && dist(startOf(p), endOf(q)) <= tol && dist(endOf(p), startOf(q)) <= tol && dist(mid(p), mid(q)) <= tol
  return pair(a, b, 0, 2, 1, 3) || pair(c, d, 1, 3, 0, 2)
}

/** The surface's normal as the STEP file's surface has it, at a point on
 *  it: the named surfaces' by their shape (outward of a cylinder, a cone, a
 *  sphere, a torus' tube), the others' as the patch's own — they are
 *  written with the patch's parameters. */
function stepNormal(surf: Surf, at: V3, patchNormal: V3): V3 {
  switch (surf.kind) {
    case 'plane':
      return surf.f.z
    case 'cylinder': {
      const rel = sub(at, surf.f.o)
      return sub(rel, mul(surf.f.z, dot(rel, surf.f.z)))
    }
    case 'cone': {
      const rel = sub(at, surf.f.o)
      const radial = sub(rel, mul(surf.f.z, dot(rel, surf.f.z)))
      const r = norm(radial)
      if (!(r > 0)) return patchNormal
      return sub(mul(radial, Math.cos(surf.semi) / r), mul(surf.f.z, Math.sin(surf.semi)))
    }
    case 'sphere':
      return sub(at, surf.f.o)
    case 'torus': {
      const rel = sub(at, surf.f.o)
      const radial = sub(rel, mul(surf.f.z, dot(rel, surf.f.z)))
      const r = norm(radial)
      if (!(r > 0)) return patchNormal
      return sub(at, add(surf.f.o, mul(radial, surf.major / r)))
    }
    default:
      return patchNormal
  }
}

/**
 * A boundary's pieces running the way a STEP face wants them: the outer one
 * with the face to its left seen from the surface's normal, a hole the
 * other way. Which side of a boundary the face lies on is said by the
 * boundary's run in the surface's own (u, v) — the region it encloses
 * there. On a plane or a cylinder the kernel finds the side for itself (the
 * other side has no end); on a torus, a sphere, a turned profile, both
 * sides are faces, and a boundary run the wrong way is the rest of the
 * surface. `uv` is that run as the patch's parameters; the pieces come back
 * as they are when it does not lie on them, or does not say.
 */
function orientedLoop(pieces: Curve3[], uv: readonly [number, number][], s: SurfaceRead, outer: boolean): Curve3[] {
  const patch = s.patch
  if (!patch || uv.length < 3 || pieces.length === 0) return pieces
  // The boundary in space, sampled with its direction.
  const PER = 12
  const samples: { p: V3; t: V3 }[] = []
  for (const c of pieces) {
    const n = toNurbs(c)
    const [a, b] = curveRange(n)
    if (!(b > a)) continue
    const h = (b - a) / (4 * PER)
    for (let k = 0; k < PER; k++) {
      const t = a + ((k + 0.5) / PER) * (b - a)
      samples.push({ p: curvePoint(n, t), t: sub(curvePoint(n, t + h), curvePoint(n, t - h)) })
    }
  }
  if (samples.length === 0) return pieces
  const lo: V3 = [Infinity, Infinity, Infinity]
  const hi: V3 = [-Infinity, -Infinity, -Infinity]
  for (const q of samples) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], q.p[k]); hi[k] = Math.max(hi[k], q.p[k]) }
  const size = dist(lo, hi)
  if (!(size > 0)) return pieces
  const { u: [u0, u1], v: [v0, v1] } = surfaceRange(patch)
  // A run outside the patch is one in parameters that are not the patch's.
  const slackU = (u1 - u0) * 1e-6
  const slackV = (v1 - v0) * 1e-6
  if (uv.some((q) => q[0] < u0 - slackU || q[0] > u1 + slackU || q[1] < v0 - slackV || q[1] > v1 + slackV)) return pieces
  const on = uv.map((q) => surfacePoint(patch, q[0], q[1]))
  const nearest = (p: V3) => {
    let best = 0
    let bd = Infinity
    samples.forEach((q, i) => { const d = dist(q.p, p); if (d < bd) { bd = d; best = i } })
    return { i: best, d: bd }
  }
  // The run in (u, v) has to be this boundary: each lies along the other.
  const reach = 0.08 * size
  if (on.some((p) => nearest(p).d > reach)) return pieces
  if (samples.some((q) => !on.some((p) => dist(p, q.p) <= reach))) return pieces
  let area = 0
  for (let i = 0; i < uv.length; i++) {
    const [a, b] = [uv[i], uv[(i + 1) % uv.length]]
    area += a[0] * b[1] - b[0] * a[1]
  }
  if (!(Math.abs(area) > 1e-9 * (u1 - u0) * (v1 - v0))) return pieces
  // Whether the pieces run the way the (u, v) run does: a seam is walked
  // both ways, so its steps cancel and the rest decide.
  let vote = 0
  let votes = 0
  for (let i = 0; i < on.length; i++) {
    const d = sub(on[(i + 1) % on.length], on[i])
    if (!(norm(d) > 1e-9 * size)) continue
    const near = samples[nearest(mul(add(on[i], on[(i + 1) % on.length]), 0.5)).i]
    const side = dot(d, near.t)
    if (side === 0) continue
    vote += side > 0 ? 1 : -1
    votes++
  }
  if (votes === 0 || Math.abs(vote) < 0.2 * votes) return pieces
  // The patch's normal against the STEP surface's, where the patch has one.
  let normal: { at: V3; n: V3 } | null = null
  let most = 0
  const hu = (u1 - u0) * 1e-3
  const hv = (v1 - v0) * 1e-3
  for (let k = 0; k < 16; k++) {
    const q = uv[Math.floor(((k + 0.37) / 16) * uv.length)]
    const su = sub(surfacePoint(patch, Math.min(q[0] + hu, u1), q[1]), surfacePoint(patch, Math.max(q[0] - hu, u0), q[1]))
    const sv = sub(surfacePoint(patch, q[0], Math.min(q[1] + hv, v1)), surfacePoint(patch, q[0], Math.max(q[1] - hv, v0)))
    const n = cross(su, sv)
    const weight = norm(n) / Math.max(norm(su) * norm(sv), 1e-300)
    if (weight > most) { most = weight; normal = { at: surfacePoint(patch, q[0], q[1]), n } }
  }
  if (!normal || !(most > 1e-6)) return pieces
  const agree = dot(normal.n, stepNormal(s.surf, normal.at, normal.n)) > 0
  const turnsLeft = (area > 0) === (vote > 0) === agree
  return turnsLeft === outer ? pieces : pieces.map(reversed).reverse()
}

/** Pieces of a boundary put end to start: a piece that only fits turned
 *  round is turned (some systems write a boundary's curves each its own way). */
function chain(pieces: Curve3[], tol: number): Curve3[] {
  if (pieces.length < 2) return pieces
  const out: Curve3[] = [pieces[0]]
  // The first piece may itself be the wrong way round for the second.
  const second = pieces[1]
  const gapKeep = Math.min(dist(endOf(pieces[0]), startOf(second)), dist(endOf(pieces[0]), endOf(second)))
  const gapTurn = Math.min(dist(startOf(pieces[0]), startOf(second)), dist(startOf(pieces[0]), endOf(second)))
  if (gapTurn + tol < gapKeep) out[0] = reversed(pieces[0])
  for (let i = 1; i < pieces.length; i++) {
    const at = endOf(out[i - 1])
    const c = pieces[i]
    out.push(dist(at, endOf(c)) + tol < dist(at, startOf(c)) ? reversed(c) : c)
  }
  return out
}

/**
 * The IGES file's surfaces as STEP text. `name` goes in the STEP header and
 * names the product. Throws IgesImportError when the file holds no surface
 * that can be brought in.
 */
export function igesToStep(text: string, name: string): IgesImportResult {
  let file: IgesFile
  try {
    file = parseIges(text)
  } catch (e) {
    throw new IgesImportError(e instanceof Error ? e.message : String(e))
  }
  const reader = new Reader(file)
  const out = new Out()
  const tol = 1e-6
  let looseCurves = 0
  let blanked = 0
  /** Whether what is being read was hidden in the file. */
  let hiding = false

  /** A face from a surface and its boundaries (the first the outer one). */
  /** Faces that are a body each on their own: a whole sphere, a whole torus. */
  const closedFaces = new Set<number>()

  const face = (surfaceDe: number, loops: (() => Curve3[])[], natural: boolean, uvs: ((s: SurfaceRead) => [number, number][] | null)[] = []): number | null => {
    try {
      let closing = false
      const s = reader.surface(surfaceDe)
      const bounds: number[] = []
      const all = [...loops]
      const runs = [...uvs]
      if (natural) {
        if (!s.patch) throw new Unsupported('a surface with no extent and no boundary')
        // A whole sphere has no edge at all: its boundary is a pole, as the
        // kernel's own STEP files say it.
        if (s.surf.kind === 'sphere' && loops.length === 0 && wholeSphere(s.patch, s.surf.r)) {
          const pole = add(s.surf.f.o, mul(s.surf.f.z, s.surf.r))
          const bound = out.w.add(`FACE_BOUND('',#${out.w.add(`VERTEX_LOOP('',#${out.vertex(pole)})`)},.T.)`)
          closedFaces.add(out.w.add(`ADVANCED_FACE('',(#${bound}),#${out.surface(s.surf)},.T.)`))
          if (hiding) blanked++
          return null
        }
        all.unshift(() => naturalLoop(s.patch!).map(plainSide))
        // The patch's own outline runs u-low to u-high first: to the left.
        runs.unshift((read) => {
          const { u: [u0, u1], v: [v0, v1] } = surfaceRange(read.patch!)
          const out: [number, number][] = []
          const N = 16
          for (let i = 0; i < N; i++) out.push([u0 + ((u1 - u0) * i) / N, v0])
          for (let i = 0; i < N; i++) out.push([u1, v0 + ((v1 - v0) * i) / N])
          for (let i = 0; i < N; i++) out.push([u1 - ((u1 - u0) * i) / N, v1])
          for (let i = 0; i < N; i++) out.push([u0, v1 - ((v1 - v0) * i) / N])
          return out
        })
        // A whole torus closes on itself the same way: every side of its
        // patch is met by the side across.
        if (loops.length === 0 && closesOnItself(s.patch)) closing = true
      }
      all.forEach((get, index) => {
        let pieces = chain(get.call(null), 1e-4)
        // The same whole torus, written with its seams as its boundary.
        if (!natural && all.length === 1 && s.patch && closesOnItself(s.patch) && cancelsItself(pieces)) closing = true
        const run = runs[index]?.(s)
        pieces = run ? orientedLoop(pieces, run, s, index === 0) : conventionLoop(pieces, s)
        if (s.surf.kind === 'sphere') pieces = withoutSeams(pieces)
        const id = out.loop(pieces, tol)
        if (id !== null) bounds.push(out.w.add(`${index === 0 ? 'FACE_OUTER_BOUND' : 'FACE_BOUND'}('',#${id},.T.)`))
      })
      if (bounds.length === 0) throw new Unsupported('a face with no boundary of any length')
      const made = out.w.add(`ADVANCED_FACE('',(${bounds.map((b) => `#${b}`).join(',')}),#${out.surface(s.surf)},.T.)`)
      if (hiding) blanked++
      if (!closing) return made
      closedFaces.add(made)
      return null
    } catch (e) {
      if (e instanceof Unsupported) {
        reader.skip(e.what)
        return null
      }
      throw e
    }
  }

  /** A 142 curve on a surface as its pieces in model space. */
  const boundary142 = (de: number, surfaceDe: number): Curve3[] => {
    const e = reader.entity(de)
    if (e.type !== 142) throw new Unsupported(`a boundary of type ${e.type} where a curve on a surface (142) belongs`)
    const c = num(e.params[3])
    if (c) return reader.curves(c)
    const b = num(e.params[2])
    if (!b) throw new Unsupported('a boundary with no curve')
    return reader.onSurface(b, reader.surface(surfaceDe))
  }

  const faces: number[] = []
  const used = new Set<number>()
  const solids: number[] = []

  /** The face written of each trimmed surface, by its entry. */
  const faceOf = new Map<number, number>()
  const SURFACES = new Set([128, 120, 122, 118])

  // Subfigures: a definition (308) lists entities that are in the model only
  // where an instance (408) puts them, once for each instance.
  const definitions = new Map<number, number[]>()
  const defined = new Set<number>()
  for (const e of file.entities.values()) {
    if (e.type !== 308) continue
    const members = Array.from({ length: num(e.params[2]) }, (_, i) => num(e.params[3 + i])).filter((de) => file.entities.has(de))
    definitions.set(e.de, members)
    for (const de of members) defined.add(de)
  }

  /** The bodies of a list of entities: the file's own (`top`), or a
   *  subfigure's, read under the instance's placement. */
  const read = (list: readonly IgesEntity[], top: boolean, hidden: boolean) => {
    // Solids by topology first: their faces share edges as written.
    for (const e of list) {
      if (e.type !== 186) continue
      hiding = hidden || e.status.slice(0, 2) === '01'
      try {
        const shellId = msboShell(reader, out, num(e.params[0]), used)
        if (shellId === null) continue
        // The shells inside it: a hollow in the solid each.
        const voids: number[] = []
        for (let i = 0; i < num(e.params[2]); i++) {
          const inner = msboShell(reader, out, num(e.params[3 + i * 2]), used)
          if (inner !== null) voids.push(out.w.add(`ORIENTED_CLOSED_SHELL('',*,#${inner},${num(e.params[4 + i * 2], 1) ? '.T.' : '.F.'})`))
        }
        solids.push(out.w.add(voids.length > 0 ? `BREP_WITH_VOIDS('${stepName(e.label)}',#${shellId},(${voids.map((v) => `#${v}`).join(',')}))` : `MANIFOLD_SOLID_BREP('${stepName(e.label)}',#${shellId})`))
        if (hiding) blanked++
      } catch (err) {
        if (err instanceof Unsupported) reader.skip(err.what)
        else throw err
      }
    }

    for (const e of list) {
      hiding = hidden || e.status.slice(0, 2) === '01'
      if (e.type === 144) {
        const p = e.params
        const surfaceDe = num(p[0])
        const n1 = num(p[1])
        const n2 = num(p[2])
        const loops: (() => Curve3[])[] = []
        const uvs: ((s: SurfaceRead) => [number, number][] | null)[] = []
        /** The boundary's run in the surface's (u, v), where the file gives it. */
        const run142 = (de: number) => (s: SurfaceRead) => {
          const b = reader.entity(de)
          const uv = b.type === 142 ? num(b.params[2]) : 0
          try {
            return uv ? reader.uvLoop(uv, s) : null
          } catch (err) {
            if (err instanceof Unsupported) return null
            throw err
          }
        }
        const bounds = [...(n1 !== 0 && num(p[3]) ? [num(p[3])] : []), ...Array.from({ length: n2 }, (_, i) => num(p[4 + i]))]
        for (const de of bounds) {
          loops.push(() => boundary142(de, surfaceDe))
          uvs.push(run142(de))
        }
        used.add(surfaceDe)
        const id = face(surfaceDe, loops, n1 === 0 || !num(p[3]), uvs)
        if (id !== null) {
          faces.push(id)
          if (top) faceOf.set(e.de, id)
        }
      } else if (e.type === 143) {
        const p = e.params
        const surfaceDe = num(p[1])
        const n = num(p[2])
        const loops: (() => Curve3[])[] = []
        for (let i = 0; i < n; i++) {
          const bde = num(p[3 + i])
          loops.push(() => {
            const b = reader.entity(bde)
            if (b.type !== 141) throw new Unsupported(`a boundary of type ${b.type} where a boundary (141) belongs`)
            const count = num(b.params[3])
            const pieces: Curve3[] = []
            let at = 4
            for (let k = 0; k < count; k++) {
              const curveDe = num(b.params[at])
              const sense = num(b.params[at + 1], 1)
              const pcurves = num(b.params[at + 2])
              const part = reader.curves(curveDe)
              pieces.push(...(sense === 2 ? part.map(reversed).reverse() : part))
              at += 3 + pcurves
            }
            return pieces
          })
        }
        used.add(surfaceDe)
        const id = face(surfaceDe, loops, n === 0)
        if (id !== null) {
          faces.push(id)
          if (top) faceOf.set(e.de, id)
        }
      }
    }
    // Surfaces standing on their own: independent, and under no trim.
    for (const e of list) {
      if (!SURFACES.has(e.type) || used.has(e.de)) continue
      // In the file at large one under another entity is that entity's; a
      // subfigure's own list names what it holds.
      if (top && e.status.slice(2, 4) !== '00') continue
      hiding = hidden || e.status.slice(0, 2) === '01'
      const id = face(e.de, [], true)
      if (id !== null) faces.push(id)
    }
  }
  read([...file.entities.values()].filter((e) => !defined.has(e.de)), true, false)

  /** A definition's entities where an instance puts them. */
  const place = (instance: IgesEntity, base: Mat, depth: number, hidden: boolean) => {
    const members = definitions.get(num(instance.params[0]))
    if (!members) return reader.skip('a subfigure instance with no definition (408)')
    if (depth > 8) return reader.skip('subfigures nested too deep')
    if (Math.abs((num(instance.params[4], 1) || 1) - 1) > 1e-9) return reader.skip('a subfigure placed at a scale other than 1')
    // The instance's move first, then the matrix the instance itself stands under.
    const at = compose(base, compose(reader.matrix(instance), { r: IDENTITY.r, t: [num(instance.params[1]), num(instance.params[2]), num(instance.params[3])] }))
    const within = hidden || instance.status.slice(0, 2) === '01'
    const list = members.map((de) => reader.entity(de))
    reader.base = at
    try {
      read(list.filter((e) => e.type !== 408), false, within)
    } finally {
      reader.base = IDENTITY
    }
    for (const e of list) if (e.type === 408) place(e, at, depth + 1, within)
  }
  for (const e of file.entities.values()) {
    if (defined.has(e.de)) continue
    if (e.type === 408) place(e, IDENTITY, 0, false)
    else if (e.type === 412 || e.type === 414) reader.skip(`an array of subfigures (${e.type})`)
  }
  hiding = false

  const CURVES = new Set([100, 102, 104, 106, 110, 112, 126])
  for (const e of file.entities.values()) if (CURVES.has(e.type) && e.status.slice(2, 4) === '00') looseCurves++

  for (const id of closedFaces) solids.push(out.w.add(`MANIFOLD_SOLID_BREP('',#${out.w.add(`CLOSED_SHELL('',(#${id}))`)})`))

  if (faces.length === 0 && solids.length === 0) {
    const why = Object.entries(reader.skipped)
      .map(([reason, n]) => `${n} with ${reason}`)
      .join('; ')
    throw new IgesImportError(
      looseCurves > 0 && !why
        ? `This IGES file holds ${looseCurves} curve${looseCurves === 1 ? '' : 's'} and no surface: there is no body to import.`
        : `This IGES file holds no surface that can be imported${why ? ` (${why})` : ''}.`,
    )
  }

  // The products and their shapes. A group of the file (402: a body of the
  // program that wrote it) is a part of its own, so its faces are sewn on
  // their own — two bodies that touch, or lie one on the other, stay two.
  // The solids as they are and the faces in no group are one part more.
  const w = out.w
  const appContext = w.add("APPLICATION_CONTEXT('core data for automotive mechanical design processes')")
  w.add(`APPLICATION_PROTOCOL_DEFINITION('international standard','automotive_design',2000,#${appContext})`)
  const productContext = w.add(`PRODUCT_CONTEXT('',#${appContext},'mechanical')`)
  const defContext = w.add(`PRODUCT_DEFINITION_CONTEXT('part definition',#${appContext},'design')`)
  const lengthUnit = w.add('(LENGTH_UNIT() NAMED_UNIT(*) SI_UNIT(.MILLI.,.METRE.))')
  const angleUnit = w.add('(NAMED_UNIT(*) PLANE_ANGLE_UNIT() SI_UNIT($,.RADIAN.))')
  const solidAngle = w.add('(NAMED_UNIT(*) SI_UNIT($,.STERADIAN.) SOLID_ANGLE_UNIT())')
  const uncertainty = w.add(`UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-07),#${lengthUnit},'distance_accuracy_value','confusion accuracy')`)
  const context = w.add(
    `(GEOMETRIC_REPRESENTATION_CONTEXT(3) GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((#${uncertainty})) GLOBAL_UNIT_ASSIGNED_CONTEXT((#${lengthUnit},#${angleUnit},#${solidAngle})) REPRESENTATION_CONTEXT('Context #1','3D Context with UNIT and UNCERTAINTY'))`,
  )
  const part = (partName: string, wholeSolids: readonly number[], looseFaces: readonly number[]) => {
    const product = w.add(`PRODUCT('${stepName(partName)}','${stepName(partName)}','',(#${productContext}))`)
    const formation = w.add(`PRODUCT_DEFINITION_FORMATION('','',#${product})`)
    const definition = w.add(`PRODUCT_DEFINITION('design','',#${formation},#${defContext})`)
    const shape = w.add(`PRODUCT_DEFINITION_SHAPE('','',#${definition})`)
    const origin = out.axis2({ o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] })
    const items = [`#${origin}`, ...wholeSolids.map((s) => `#${s}`)]
    if (looseFaces.length > 0) {
      const shell = w.add(`OPEN_SHELL('',(${looseFaces.map((f) => `#${f}`).join(',')}))`)
      items.push(`#${w.add(`SHELL_BASED_SURFACE_MODEL('',(#${shell}))`)}`)
    }
    const kind = wholeSolids.length > 0 && looseFaces.length === 0 ? 'ADVANCED_BREP_SHAPE_REPRESENTATION' : 'MANIFOLD_SURFACE_SHAPE_REPRESENTATION'
    const rep = w.add(`${kind}('',(${items.join(',')}),#${context})`)
    w.add(`SHAPE_DEFINITION_REPRESENTATION(#${shape},#${rep})`)
  }
  const grouped = new Set<number>()
  const groups: { name: string; faces: number[] }[] = []
  for (const e of file.entities.values()) {
    if (e.type !== 402 || ![1, 7, 14, 15].includes(e.form)) continue
    const members: number[] = []
    for (let i = 0; i < num(e.params[0]); i++) {
      const id = faceOf.get(num(e.params[1 + i]))
      if (id !== undefined && !grouped.has(id)) members.push(id)
    }
    if (members.length === 0) continue
    for (const id of members) grouped.add(id)
    groups.push({ name: e.label.trim(), faces: members })
  }
  const rest = faces.filter((f) => !grouped.has(f))
  const single = groups.length + (rest.length > 0 || solids.length > 0 ? 1 : 0) === 1
  groups.forEach((g, i) => part(single ? name : g.name || `${name} ${i + 1}`, [], g.faces))
  if (rest.length > 0 || solids.length > 0) part(name, solids, rest)
  const unitNames: Record<number, string> = { 1: 'inches', 2: 'millimetres', 4: 'feet', 6: 'metres', 10: 'centimetres' }
  return {
    step: w.file(IGES_IMPORT_MARK, name),
    faces: faces.length + closedFaces.size,
    solids: solids.length,
    skipped: reader.skipped,
    looseCurves,
    blanked,
    unit: unitNames[file.global.unitFlag] ?? (file.global.unitName || 'millimetres'),
  }
}

const stepName = (s: string) => s.replace(/'/g, "''").replace(/[^\x20-\x7e]/g, '?')

/**
 * A shell written by topology (514): faces (510) on surfaces, bounded by
 * loops (508) of edges from an edge list (504) between vertices of a vertex
 * list (502). Written as a STEP closed shell on the same edges and
 * vertices, so the solid arrives sewn as it left.
 */
function msboShell(reader: Reader, out: Out, shellDe: number, used: Set<number>): number | null {
  const shell = reader.entity(shellDe)
  if (shell.type !== 514) throw new Unsupported(`a shell of type ${shell.type} where a shell (514) belongs`)
  const k = igesUnitMm(reader.file.global)
  const vertexOf = (listDe: number, index: number): V3 => {
    const list = reader.entity(listDe)
    if (list.type !== 502) throw new Unsupported('a vertex list that is not one (502)')
    const m = compose(reader.base, reader.matrix(list))
    const at = 1 + (index - 1) * 3
    return mul(applyMat(m, [num(list.params[at]), num(list.params[at + 1]), num(list.params[at + 2])]), k)
  }
  const edgeIds = new Map<string, number>()
  /** The edge's STEP id: its curve as written, between its two vertices. */
  const edgeOf = (listDe: number, index: number): number => {
    const key = `${listDe}:${index}`
    const have = edgeIds.get(key)
    if (have !== undefined) return have
    const list = reader.entity(listDe)
    if (list.type !== 504) throw new Unsupported('an edge list that is not one (504)')
    const at = 1 + (index - 1) * 5
    const curveDe = num(list.params[at])
    const a = vertexOf(num(list.params[at + 1]), num(list.params[at + 2]))
    const b = vertexOf(num(list.params[at + 3]), num(list.params[at + 4]))
    const pieces = reader.curves(curveDe)
    if (pieces.length !== 1) throw new Unsupported('an edge on a curve of several pieces')
    const id = out.w.add(`EDGE_CURVE('',#${out.vertex(a)},#${out.vertex(b)},#${out.curve(pieces[0])},.T.)`)
    edgeIds.set(key, id)
    return id
  }
  const faces: number[] = []
  const count = num(shell.params[0])
  for (let i = 0; i < count; i++) {
    const faceDe = num(shell.params[1 + i * 2])
    const faceFlag = num(shell.params[2 + i * 2], 1)
    const f = reader.entity(faceDe)
    if (f.type !== 510) throw new Unsupported(`a face of type ${f.type} where a face (510) belongs`)
    const surfaceDe = num(f.params[0])
    used.add(surfaceDe)
    const s = reader.surface(surfaceDe)
    const loops = num(f.params[1])
    const bounds: number[] = []
    for (let l = 0; l < loops; l++) {
      const loop = reader.entity(num(f.params[3 + l]))
      if (loop.type !== 508) throw new Unsupported(`a loop of type ${loop.type} where a loop (508) belongs`)
      const n = num(loop.params[0])
      const edges: string[] = []
      let at = 1
      for (let e = 0; e < n; e++) {
        const type = num(loop.params[at])
        const listDe = num(loop.params[at + 1])
        const index = num(loop.params[at + 2])
        const flag = num(loop.params[at + 3], 1)
        const pcurves = num(loop.params[at + 4])
        at += 5 + pcurves * 2
        if (type !== 0) continue
        edges.push(`#${out.w.add(`ORIENTED_EDGE('',*,*,#${edgeOf(listDe, index)},${flag ? '.T.' : '.F.'})`)}`)
      }
      if (edges.length === 0) continue
      const loopId = out.w.add(`EDGE_LOOP('',(${edges.join(',')}))`)
      bounds.push(out.w.add(`${l === 0 && num(f.params[2]) === 1 ? 'FACE_OUTER_BOUND' : 'FACE_BOUND'}('',#${loopId},.T.)`))
    }
    if (bounds.length === 0) continue
    faces.push(out.w.add(`ADVANCED_FACE('',(${bounds.map((b) => `#${b}`).join(',')}),#${out.surface(s.surf)},${faceFlag ? '.T.' : '.F.'})`))
  }
  if (faces.length === 0) return null
  return out.w.add(`CLOSED_SHELL('',(${faces.map((f) => `#${f}`).join(',')}))`)
}
