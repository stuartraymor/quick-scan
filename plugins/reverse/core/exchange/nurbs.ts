// SPDX-License-Identifier: AGPL-3.0-only
// The little of NURBS the file exchange needs: a curve or a surface held as
// poles, weights and a full knot vector; a point on either; a curve cut to a
// span, turned round, or found nearest a point; and the exact rational forms
// of the shapes CAD files name instead of spelling out — a line, an arc of a
// circle or an ellipse, a plane's patch, a curve swept along a line or
// turned about an axis. IGES and STEP each say these their own way; between
// them everything goes through here.

export type V3 = [number, number, number]

export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
export const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const norm = (a: V3): number => Math.hypot(a[0], a[1], a[2])
export const unit = (a: V3): V3 => {
  const n = norm(a)
  return n > 0 ? mul(a, 1 / n) : [0, 0, 0]
}
export const dist = (a: V3, b: V3): number => norm(sub(a, b))

/** A direction square to `z`, as steady a choice as any. */
export function anyNormal(z: V3): V3 {
  const seed: V3 = Math.abs(z[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]
  return unit(sub(seed, mul(z, dot(seed, z))))
}

/** A right-handed frame: an origin, and x, y, z of length one. */
export interface Frame {
  o: V3
  x: V3
  y: V3
  z: V3
}

export function frameOf(o: V3, z: V3, xHint?: V3): Frame {
  const zz = unit(z)
  let x = xHint ? sub(xHint, mul(zz, dot(xHint, zz))) : anyNormal(zz)
  if (norm(x) < 1e-12) x = anyNormal(zz)
  x = unit(x)
  return { o, x, y: cross(zz, x), z: zz }
}

/** A curve: `knots` is the full vector, poles.length + degree + 1 long. */
export interface NurbsCurve {
  degree: number
  knots: number[]
  poles: V3[]
  /** One per pole; absent for a polynomial curve. */
  weights?: number[]
}

/** A surface: `poles[i][j]`, i along u. Knot vectors in full. */
export interface NurbsSurface {
  degreeU: number
  degreeV: number
  knotsU: number[]
  knotsV: number[]
  poles: V3[][]
  weights?: number[][]
}

/** The knot span holding `t`: the last i with knots[i] <= t < knots[i+1],
 *  the last real span at the far end. */
function findSpan(n: number, degree: number, t: number, knots: readonly number[]): number {
  if (t >= knots[n + 1]) {
    let i = n
    while (i > degree && knots[i] >= knots[n + 1]) i--
    return i
  }
  if (t <= knots[degree]) {
    let i = degree
    while (i < n && knots[i + 1] <= knots[degree]) i++
    return i
  }
  let lo = degree
  let hi = n + 1
  let mid = (lo + hi) >> 1
  while (t < knots[mid] || t >= knots[mid + 1]) {
    if (t < knots[mid]) hi = mid
    else lo = mid
    mid = (lo + hi) >> 1
  }
  return mid
}

/** The degree + 1 basis functions that are not zero at `t` (The NURBS Book A2.2). */
function basis(span: number, t: number, degree: number, knots: readonly number[]): number[] {
  const N = new Array<number>(degree + 1).fill(0)
  const left = new Array<number>(degree + 1).fill(0)
  const right = new Array<number>(degree + 1).fill(0)
  N[0] = 1
  for (let j = 1; j <= degree; j++) {
    left[j] = t - knots[span + 1 - j]
    right[j] = knots[span + j] - t
    let saved = 0
    for (let r = 0; r < j; r++) {
      const den = right[r + 1] + left[j - r]
      const temp = den !== 0 ? N[r] / den : 0
      N[r] = saved + right[r + 1] * temp
      saved = left[j - r] * temp
    }
    N[j] = saved
  }
  return N
}

/** The curve's parameter range. */
export function curveRange(c: NurbsCurve): [number, number] {
  return [c.knots[c.degree], c.knots[c.poles.length]]
}

export function curvePoint(c: NurbsCurve, t: number): V3 {
  const n = c.poles.length - 1
  const [t0, t1] = curveRange(c)
  const u = Math.min(Math.max(t, t0), t1)
  const span = findSpan(n, c.degree, u, c.knots)
  const N = basis(span, u, c.degree, c.knots)
  let x = 0
  let y = 0
  let z = 0
  let w = 0
  for (let k = 0; k <= c.degree; k++) {
    const i = span - c.degree + k
    const wi = (c.weights ? c.weights[i] : 1) * N[k]
    const p = c.poles[i]
    x += p[0] * wi
    y += p[1] * wi
    z += p[2] * wi
    w += wi
  }
  return [x / w, y / w, z / w]
}

export function surfaceRange(s: NurbsSurface): { u: [number, number]; v: [number, number] } {
  return { u: [s.knotsU[s.degreeU], s.knotsU[s.poles.length]], v: [s.knotsV[s.degreeV], s.knotsV[s.poles[0].length]] }
}

export function surfacePoint(s: NurbsSurface, u: number, v: number): V3 {
  const nu = s.poles.length - 1
  const nv = s.poles[0].length - 1
  const r = surfaceRange(s)
  const uu = Math.min(Math.max(u, r.u[0]), r.u[1])
  const vv = Math.min(Math.max(v, r.v[0]), r.v[1])
  const su = findSpan(nu, s.degreeU, uu, s.knotsU)
  const sv = findSpan(nv, s.degreeV, vv, s.knotsV)
  const Nu = basis(su, uu, s.degreeU, s.knotsU)
  const Nv = basis(sv, vv, s.degreeV, s.knotsV)
  let x = 0
  let y = 0
  let z = 0
  let w = 0
  for (let a = 0; a <= s.degreeU; a++) {
    const i = su - s.degreeU + a
    for (let b = 0; b <= s.degreeV; b++) {
      const j = sv - s.degreeV + b
      const wij = (s.weights ? s.weights[i][j] : 1) * Nu[a] * Nv[b]
      const p = s.poles[i][j]
      x += p[0] * wij
      y += p[1] * wij
      z += p[2] * wij
      w += wij
    }
  }
  return [x / w, y / w, z / w]
}

/** The surface's normal at (u, v), by differences: enough to tell a side. */
export function surfaceNormal(s: NurbsSurface, u: number, v: number): V3 {
  const r = surfaceRange(s)
  const du = (r.u[1] - r.u[0]) * 1e-4
  const dv = (r.v[1] - r.v[0]) * 1e-4
  const u0 = Math.max(r.u[0], u - du)
  const u1 = Math.min(r.u[1], u + du)
  const v0 = Math.max(r.v[0], v - dv)
  const v1 = Math.min(r.v[1], v + dv)
  return unit(cross(sub(surfacePoint(s, u1, v), surfacePoint(s, u0, v)), sub(surfacePoint(s, u, v1), surfacePoint(s, u, v0))))
}

// ---- making curves ----------------------------------------------------------

export function lineCurve(a: V3, b: V3): NurbsCurve {
  return { degree: 1, knots: [0, 0, 1, 1], poles: [a, b] }
}

/** A polyline through the points, its parameter the point's index. */
export function polylineCurve(points: readonly V3[]): NurbsCurve {
  const n = points.length
  const knots = [0]
  for (let i = 0; i < n; i++) knots.push(i)
  knots.push(n - 1)
  return { degree: 1, knots, poles: points.map((p) => [...p] as V3) }
}

/**
 * An arc of the ellipse `o + rx·cos(t)·x + ry·sin(t)·y` from t0 to t1
 * (t1 > t0, a turn at most), exact: rational quadratic pieces of a quarter
 * turn or less. Its parameter is the angle itself.
 */
export function arcCurve(f: Frame, rx: number, ry: number, t0: number, t1: number): NurbsCurve {
  const sweep = Math.min(t1 - t0, 2 * Math.PI)
  const pieces = Math.max(1, Math.ceil(sweep / (Math.PI / 2) - 1e-9))
  const step = sweep / pieces
  const wMid = Math.cos(step / 2)
  const at = (c: number, s: number): V3 => add(f.o, add(mul(f.x, rx * c), mul(f.y, ry * s)))
  const poles: V3[] = [at(Math.cos(t0), Math.sin(t0))]
  const weights = [1]
  const knots = [t0, t0, t0]
  for (let i = 0; i < pieces; i++) {
    const a = t0 + i * step
    const m = a + step / 2
    const b = a + step
    poles.push(at(Math.cos(m) / wMid, Math.sin(m) / wMid), at(Math.cos(b), Math.sin(b)))
    weights.push(wMid, 1)
    knots.push(b, b)
  }
  knots.push(t0 + sweep)
  return { degree: 2, knots, poles, weights }
}

// ---- changing curves ----------------------------------------------------------

/** The curve run the other way, over the same parameter range. */
export function reverseCurve(c: NurbsCurve): NurbsCurve {
  const [a, b] = [c.knots[0], c.knots[c.knots.length - 1]]
  return {
    degree: c.degree,
    knots: c.knots.map((k) => a + b - k).reverse(),
    poles: [...c.poles].reverse(),
    ...(c.weights ? { weights: [...c.weights].reverse() } : {}),
  }
}

/** One knot put in once (Boehm), in homogeneous coordinates. */
function insertKnot(c: NurbsCurve, t: number): NurbsCurve {
  const p = c.degree
  const n = c.poles.length - 1
  const k = findSpan(n, p, t, c.knots)
  const w = (i: number) => (c.weights ? c.weights[i] : 1)
  const poles: V3[] = []
  const weights: number[] = []
  for (let i = 0; i <= n + 1; i++) {
    if (i <= k - p) {
      poles.push(c.poles[i])
      weights.push(w(i))
    } else if (i > k) {
      poles.push(c.poles[i - 1])
      weights.push(w(i - 1))
    } else {
      const den = c.knots[i + p] - c.knots[i]
      const a = den !== 0 ? (t - c.knots[i]) / den : 0
      const w0 = w(i - 1) * (1 - a)
      const w1 = w(i) * a
      const ww = w0 + w1
      const q0 = c.poles[i - 1]
      const q1 = c.poles[i]
      poles.push([(q0[0] * w0 + q1[0] * w1) / ww, (q0[1] * w0 + q1[1] * w1) / ww, (q0[2] * w0 + q1[2] * w1) / ww])
      weights.push(ww)
    }
  }
  const knots = [...c.knots.slice(0, k + 1), t, ...c.knots.slice(k + 1)]
  return { degree: p, knots, poles, ...(c.weights ? { weights } : {}) }
}

/** How many times `t` stands in the knot vector, to a tolerance of the range. */
function multiplicity(knots: readonly number[], t: number, eps: number): number {
  let m = 0
  for (const k of knots) if (Math.abs(k - t) <= eps) m++
  return m
}

/** The piece of the curve between t0 and t1 (t0 < t1), a clamped curve of
 *  its own over that range. Each cut is a knot put in until the curve passes
 *  through its point there (multiplicity = degree); the piece is then the
 *  poles and knots between the two. */
export function subCurve(c: NurbsCurve, t0: number, t1: number): NurbsCurve {
  const [a, b] = curveRange(c)
  const eps = Math.max(b - a, 1e-300) * 1e-12
  const p = c.degree
  let cur = c
  const snap = (t: number) => {
    for (const k of cur.knots) if (Math.abs(k - t) <= eps) return k
    return t
  }
  const tLo = snap(Math.max(a, Math.min(t0, t1)))
  const tHi = snap(Math.min(b, Math.max(t0, t1)))
  if (!(tHi - tLo > eps)) return c
  for (const t of [tLo, tHi]) while (multiplicity(cur.knots, t, eps) < p) cur = insertKnot(cur, t)
  const run = (t: number): [number, number] => {
    let first = -1
    let last = -1
    cur.knots.forEach((k, i) => {
      if (Math.abs(k - t) <= eps) {
        if (first < 0) first = i
        last = i
      }
    })
    return [first, last]
  }
  const [, loEnd] = run(tLo)
  const [hiStart] = run(tHi)
  const startPole = loEnd - p
  const endPole = hiStart - 1
  if (startPole < 0 || endPole >= cur.poles.length || endPole - startPole < p) return c
  const knots = [...new Array<number>(p + 1).fill(tLo), ...cur.knots.slice(loEnd + 1, hiStart), ...new Array<number>(p + 1).fill(tHi)]
  const out: NurbsCurve = { degree: p, knots, poles: cur.poles.slice(startPole, endPole + 1) }
  if (cur.weights) out.weights = cur.weights.slice(startPole, endPole + 1)
  return out
}

/** The parameter of the curve's point nearest `p`: a coarse walk, then
 *  golden-section in the best stretch. */
export function nearestParam(c: NurbsCurve, p: V3, samples?: number): number {
  const [a, b] = curveRange(c)
  const n = samples ?? Math.max(64, c.poles.length * 8)
  let best = a
  let bestD = Infinity
  for (let i = 0; i <= n; i++) {
    const t = a + ((b - a) * i) / n
    const d = dist(curvePoint(c, t), p)
    if (d < bestD) {
      bestD = d
      best = t
    }
  }
  let lo = Math.max(a, best - (b - a) / n)
  let hi = Math.min(b, best + (b - a) / n)
  const g = (Math.sqrt(5) - 1) / 2
  let x1 = hi - g * (hi - lo)
  let x2 = lo + g * (hi - lo)
  let f1 = dist(curvePoint(c, x1), p)
  let f2 = dist(curvePoint(c, x2), p)
  for (let i = 0; i < 60; i++) {
    if (f1 < f2) {
      hi = x2
      x2 = x1
      f2 = f1
      x1 = hi - g * (hi - lo)
      f1 = dist(curvePoint(c, x1), p)
    } else {
      lo = x1
      x1 = x2
      f1 = f2
      x2 = lo + g * (hi - lo)
      f2 = dist(curvePoint(c, x2), p)
    }
  }
  const t = (lo + hi) / 2
  // The ends exactly, where the point is an end.
  if (dist(curvePoint(c, a), p) <= dist(curvePoint(c, t), p)) return a
  if (dist(curvePoint(c, b), p) <= dist(curvePoint(c, t), p)) return b
  return t
}

/** Points along the curve, ends included: enough of each span to bound it. */
export function sampleCurve(c: NurbsCurve, perSpan = 8): V3[] {
  const [a, b] = curveRange(c)
  const breaks = [...new Set(c.knots.filter((k) => k >= a && k <= b))].sort((x, y) => x - y)
  const out: V3[] = []
  for (let i = 0; i + 1 < breaks.length; i++) {
    for (let k = 0; k < perSpan; k++) out.push(curvePoint(c, breaks[i] + ((breaks[i + 1] - breaks[i]) * k) / perSpan))
  }
  out.push(curvePoint(c, b))
  return out
}

export function transformCurve(c: NurbsCurve, map: (p: V3) => V3): NurbsCurve {
  return { ...c, knots: [...c.knots], poles: c.poles.map(map), ...(c.weights ? { weights: [...c.weights] } : {}) }
}

// ---- making surfaces ----------------------------------------------------------

/** The plane's patch over [u0,u1] x [v0,v1] of its frame. */
export function planePatch(f: Frame, u0: number, u1: number, v0: number, v1: number): NurbsSurface {
  const at = (u: number, v: number): V3 => add(f.o, add(mul(f.x, u), mul(f.y, v)))
  return {
    degreeU: 1,
    degreeV: 1,
    knotsU: [u0, u0, u1, u1],
    knotsV: [v0, v0, v1, v1],
    poles: [
      [at(u0, v0), at(u0, v1)],
      [at(u1, v0), at(u1, v1)],
    ],
  }
}

/**
 * `profile` turned about the axis (a point and a direction) from angle a0 to
 * a1, measured from where the profile stands, right-handed about the axis.
 * u is the angle, v the profile's own parameter. Exact.
 */
export function revolveSurface(profile: NurbsCurve, axisPoint: V3, axisDir: V3, a0: number, a1: number): NurbsSurface {
  const z = unit(axisDir)
  // The angle's rational form on a unit circle, reused for every pole.
  const arc = arcCurve({ o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, 1, 1, a0, a1)
  const poles: V3[][] = arc.poles.map(() => [])
  const weights: number[][] = arc.poles.map(() => [])
  profile.poles.forEach((p, j) => {
    const rel = sub(p, axisPoint)
    const along = dot(rel, z)
    const foot = add(axisPoint, mul(z, along))
    const radial = sub(p, foot)
    const r = norm(radial)
    const e1 = r > 1e-12 ? mul(radial, 1 / r) : anyNormal(z)
    const e2 = cross(z, e1)
    const wp = profile.weights ? profile.weights[j] : 1
    arc.poles.forEach((q, i) => {
      poles[i][j] = add(foot, add(mul(e1, r * q[0]), mul(e2, r * q[1])))
      weights[i][j] = arc.weights![i] * wp
    })
  })
  return { degreeU: 2, degreeV: profile.degree, knotsU: arc.knots, knotsV: [...profile.knots], poles, weights }
}

/** `profile` swept along `dir` from v0 to v1 of its length. u is the
 *  profile's parameter, v the distance along. */
export function extrudeSurface(profile: NurbsCurve, dir: V3, v0: number, v1: number): NurbsSurface {
  const d = unit(dir)
  const poles = profile.poles.map((p) => [add(p, mul(d, v0)), add(p, mul(d, v1))])
  const out: NurbsSurface = { degreeU: profile.degree, degreeV: 1, knotsU: [...profile.knots], knotsV: [v0, v0, v1, v1], poles }
  if (profile.weights) out.weights = profile.weights.map((w) => [w, w])
  return out
}

/** The surface with u run the other way: its normal turned over. */
export function reverseSurfaceU(s: NurbsSurface): NurbsSurface {
  const a = s.knotsU[0]
  const b = s.knotsU[s.knotsU.length - 1]
  const out: NurbsSurface = {
    degreeU: s.degreeU,
    degreeV: s.degreeV,
    knotsU: s.knotsU.map((k) => a + b - k).reverse(),
    knotsV: [...s.knotsV],
    poles: [...s.poles].reverse(),
  }
  if (s.weights) out.weights = [...s.weights].reverse()
  return out
}

export function transformSurface(s: NurbsSurface, map: (p: V3) => V3): NurbsSurface {
  const out: NurbsSurface = { ...s, knotsU: [...s.knotsU], knotsV: [...s.knotsV], poles: s.poles.map((row) => row.map(map)) }
  if (s.weights) out.weights = s.weights.map((row) => [...row])
  return out
}

/** A full knot vector from STEP's distinct knots and their multiplicities. */
export function expandKnots(knots: readonly number[], mults: readonly number[]): number[] {
  const out: number[] = []
  knots.forEach((k, i) => {
    for (let m = 0; m < mults[i]; m++) out.push(k)
  })
  return out
}

/** The reverse: distinct knots with how often each stands. */
export function packKnots(full: readonly number[]): { knots: number[]; mults: number[] } {
  const knots: number[] = []
  const mults: number[] = []
  for (const k of full) {
    const last = knots.length - 1
    if (last >= 0 && Math.abs(knots[last] - k) <= 1e-12 * Math.max(1, Math.abs(k))) mults[last]++
    else {
      knots.push(k)
      mults.push(1)
    }
  }
  return { knots, mults }
}

// ---- a boundary's pieces ------------------------------------------------------

/** One piece of a boundary, run from its start to its end. An arc runs
 *  counter-clockwise in its own frame: o + rx·cos(t)·x + ry·sin(t)·y, t from
 *  t0 up to t1. */
export type Curve3 =
  | { kind: 'line'; a: V3; b: V3 }
  | { kind: 'arc'; f: Frame; rx: number; ry: number; t0: number; t1: number }
  | { kind: 'nurbs'; c: NurbsCurve }

export const arcPoint = (c: Extract<Curve3, { kind: 'arc' }>, t: number): V3 => add(c.f.o, add(mul(c.f.x, c.rx * Math.cos(t)), mul(c.f.y, c.ry * Math.sin(t))))
export const startOf = (c: Curve3): V3 => (c.kind === 'line' ? c.a : c.kind === 'arc' ? arcPoint(c, c.t0) : curvePoint(c.c, curveRange(c.c)[0]))
export const endOf = (c: Curve3): V3 => (c.kind === 'line' ? c.b : c.kind === 'arc' ? arcPoint(c, c.t1) : curvePoint(c.c, curveRange(c.c)[1]))
export const toNurbs = (c: Curve3): NurbsCurve => (c.kind === 'line' ? lineCurve(c.a, c.b) : c.kind === 'arc' ? arcCurve(c.f, c.rx, c.ry, c.t0, c.t1) : c.c)

/** The piece run the other way. An arc keeps being an arc: its frame is
 *  turned over, so that it still runs counter-clockwise. */
export function reversed(c: Curve3): Curve3 {
  if (c.kind === 'line') return { kind: 'line', a: c.b, b: c.a }
  if (c.kind === 'arc') return { kind: 'arc', f: { o: c.f.o, x: c.f.x, y: mul(c.f.y, -1), z: mul(c.f.z, -1) }, rx: c.rx, ry: c.ry, t0: -c.t1, t1: -c.t0 }
  return { kind: 'nurbs', c: reverseCurve(c.c) }
}

/** Points along the piece, both ends included. */
export function samplePiece(c: Curve3, perSpan = 8): V3[] {
  if (c.kind === 'line') return [c.a, c.b]
  if (c.kind === 'arc') {
    const n = Math.max(4, Math.ceil(((c.t1 - c.t0) / (Math.PI / 2)) * perSpan))
    const out: V3[] = []
    for (let i = 0; i <= n; i++) out.push(arcPoint(c, c.t0 + ((c.t1 - c.t0) * i) / n))
    return out
  }
  return sampleCurve(c.c, perSpan)
}

export function pieceLength(c: Curve3): number {
  const pts = samplePiece(c, 6)
  let len = 0
  for (let i = 1; i < pts.length; i++) len += dist(pts[i - 1], pts[i])
  return len
}

/** `p` turned about the axis through `o` along `z` (a unit vector), right-handed. */
export function rotateAbout(p: V3, o: V3, z: V3, angle: number): V3 {
  const rel = sub(p, o)
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  const along = dot(rel, z)
  // Rodrigues.
  return add(o, add(add(mul(rel, c), mul(cross(z, rel), s)), mul(z, along * (1 - c))))
}

/** The piece moved rigidly: points by `point`, directions by `turn`. */
export function movePiece(c: Curve3, point: (p: V3) => V3, turn: (d: V3) => V3): Curve3 {
  if (c.kind === 'line') return { kind: 'line', a: point(c.a), b: point(c.b) }
  if (c.kind === 'arc') return { ...c, f: { o: point(c.f.o), x: turn(c.f.x), y: turn(c.f.y), z: turn(c.f.z) } }
  return { kind: 'nurbs', c: transformCurve(c.c, point) }
}

/** The plane every point lies in (to a millionth of their spread), or null. */
export function planeThrough(points: readonly V3[]): Frame | null {
  if (points.length < 3) return null
  const c = mul(
    points.reduce((s, q) => add(s, q), [0, 0, 0] as V3),
    1 / points.length,
  )
  let spread = 0
  for (const q of points) spread = Math.max(spread, dist(q, c))
  if (!(spread > 0)) return null
  // The two points farthest apart give one direction; the point farthest
  // from that line gives the second.
  let far = points[0]
  for (const q of points) if (dist(q, c) > dist(far, c)) far = q
  const x = unit(sub(far, c))
  let off: V3 | null = null
  let offD = 0
  for (const q of points) {
    const rel = sub(q, c)
    const perp = sub(rel, mul(x, dot(rel, x)))
    if (norm(perp) > offD) {
      offD = norm(perp)
      off = perp
    }
  }
  if (!off || offD < spread * 1e-9) return null
  const z = unit(cross(x, off))
  for (const q of points) if (Math.abs(dot(sub(q, c), z)) > spread * 1e-9 + 1e-9) return null
  return frameOf(c, z, x)
}
