// SPDX-License-Identifier: AGPL-3.0-only
import { solveLinear } from '../fit/linalg'
import type { Vec2 } from '../flat/types'

export interface SectionSplineControls {
  poles: Vec2[]
  knots: number[]
  closed: boolean
}

const distance = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1])

/** Select chords in contour order, retaining the last measured edge at the seam. */
function simplify(input: Vec2[], closed: boolean, tolerance: number): Vec2[] {
  const last = input.length - 1 - Number(closed)
  if (last <= 1) return input.slice()
  const selected: Vec2[] = [input[0]]
  let first = 0
  while (first < last - 1) {
    let near = first + 1, far = last
    while (far - near > 1) {
      const candidate = Math.floor((near + far) / 2)
      const a = input[first], b = input[candidate]
      const dx = b[0] - a[0], dy = b[1] - a[1], limit = tolerance * Math.hypot(dx, dy)
      let fits = true
      for (let j = first + 1; j < candidate; j++) {
        const p = input[j]
        if (Math.abs(dx * (p[1] - a[1]) - dy * (p[0] - a[0])) > limit) { fits = false; break }
      }
      if (fits) near = candidate
      else far = candidate
    }
    selected.push(input[near])
    first = near
  }
  selected.push(input[last])
  if (closed) selected.push(input[0])
  return selected
}

function centripetal(points: Vec2[]): number[] {
  const t = [0]
  for (let i = 1; i < points.length; i++) t.push(t[i - 1] + Math.sqrt(distance(points[i - 1], points[i])))
  return t.map(s => s / t[t.length - 1])
}

/** Four cubic basis polynomials local to a knot interval, in powers of the local parameter. */
type Polynomial = [number, number, number, number]
interface SplineBasis {
  knots: number[]
  spans: Polynomial[][]
}
function splineBasis(knots: number[], periodic: boolean): SplineBasis {
  const extended = periodic
    ? [...knots.slice(-4, -1).map(k => k - 1), ...knots, ...knots.slice(1, 4).map(k => k + 1)]
    : [0, 0, 0, ...knots, 1, 1, 1]
  const spans = knots.slice(0, -1).map((start, j) => {
    const width = knots[j + 1] - start, index = j + 3
    let values: Polynomial[] = [[1, 0, 0, 0]]
    for (let degree = 1; degree <= 3; degree++) {
      const next: Polynomial[] = []
      for (let a = 0; a <= degree; a++) {
        const i = index - degree + a
        const out: Polynomial = [0, 0, 0, 0]
        const add = (poly: Polynomial, value: number, slope: number, denominator: number) => {
          for (let k = 0; k < degree; k++) {
            out[k] += poly[k] * value / denominator
            out[k + 1] += poly[k] * slope / denominator
          }
        }
        if (a > 0) add(values[a - 1], start - extended[i], width, extended[i + degree] - extended[i])
        if (a < degree) add(values[a], extended[i + degree + 1] - start, -width, extended[i + degree + 1] - extended[i + 1])
        next.push(out)
      }
      values = next
    }
    return values
  })
  return { knots, spans }
}

function spanAt(basis: SplineBasis, t: number): number {
  let lo = 0, hi = basis.spans.length
  while (hi - lo > 1) {
    const mid = (lo + hi) >>> 1
    if (t >= basis.knots[mid]) lo = mid
    else hi = mid
  }
  return lo
}
function value(p: Polynomial, t: number, derivative: number): number {
  if (derivative === 1) return (3 * p[3] * t + 2 * p[2]) * t + p[1]
  if (derivative === 2) return 6 * p[3] * t + 2 * p[2]
  return ((p[3] * t + p[2]) * t + p[1]) * t + p[0]
}
function basisRow(basis: SplineBasis, t: number, order = 0) {
  const j = spanAt(basis, t), width = basis.knots[j + 1] - basis.knots[j]
  const u = (t - basis.knots[j]) / width, scale = width ** -order
  return { j, weights: basis.spans[j].map(p => value(p, u, order) * scale) }
}

function solveFit(points: Vec2[], t: number[], basis: SplineBasis, closed: boolean) {
  const count = basis.spans.length + 3, n = count + (closed ? 3 : 0)
  const matrix = new Float64Array(n * n), x = new Float64Array(n), y = new Float64Array(n)
  for (let i = 0; i < t.length; i++) {
    const { j, weights } = basisRow(basis, t[i])
    for (let k = 0; k < 4; k++) {
      const row = j + k, weight = weights[k]
      for (let l = 0; l < 4; l++) matrix[row * n + j + l] += weight * weights[l]
      x[row] += weight * points[i][0]
      y[row] += weight * points[i][1]
    }
  }
  // The seam can move during projection. Match derivatives at the current
  // endpoint parameters, then remove the three redundant poles when storing.
  if (closed) {
    for (let derivative = 0; derivative < 3; derivative++) {
      const constraint = count + derivative, row = new Float64Array(count)
      for (const [endpoint, sign] of [[t[0], 1], [t[t.length - 1], -1]]) {
        const { j, weights } = basisRow(basis, endpoint, derivative)
        weights.forEach((w, k) => { row[j + k] += w * sign })
      }
      const max = Math.max(...row.map(Math.abs))
      if (max === 0) return null
      for (let j = 0; j < count; j++) matrix[j * n + constraint] = matrix[constraint * n + j] = row[j] / max
    }
  }
  const px = solveLinear(n, matrix.slice(), x), py = solveLinear(n, matrix, y)
  if (!px || !py) return null
  const poles = Array.from(px.subarray(0, count), (v, j): Vec2 => [v, py[j]])
  const pieces = basis.spans.map((weights, j) => {
    const coef: Vec2[] = Array.from({ length: 4 }, () => [0, 0])
    for (let k = 0; k < 4; k++) for (let l = 0; l < 4; l++) {
      coef[l][0] += weights[k][l] * poles[j + k][0]
      coef[l][1] += weights[k][l] * poles[j + k][1]
    }
    return coef
  })
  const coordinate = (coef: Vec2[], s: number, dim: 0 | 1) => ((coef[3][dim] * s + coef[2][dim]) * s + coef[1][dim]) * s + coef[0][dim]
  function residual(i: number, parameter: number) {
    const j = spanAt(basis, parameter), width = basis.knots[j + 1] - basis.knots[j]
    const s = (parameter - basis.knots[j]) / width, c = pieces[j]
    return { c, s, width, dx: coordinate(c, s, 0) - points[i][0], dy: coordinate(c, s, 1) - points[i][1] }
  }
  let mean = 0, worst = 0
  for (let i = 0; i < t.length; i++) {
    const { dx, dy } = residual(i, t[i]), error = Math.hypot(dx, dy)
    mean += error; worst = Math.max(worst, error)
  }
  function project(parameter: number, i: number): number {
    let next = parameter
    for (let k = 0; k < 10; k++) {
      const { c, s, width, dx, dy } = residual(i, next)
      const vx = (3 * c[3][0] * s + 2 * c[2][0]) * s + c[1][0], vy = (3 * c[3][1] * s + 2 * c[2][1]) * s + c[1][1]
      const ax = 6 * c[3][0] * s + 2 * c[2][0], ay = 6 * c[3][1] * s + 2 * c[2][1]
      const step = -width * (dx * vx + dy * vy) / (vx * vx + vy * vy + dx * ax + dy * ay)
      next += step
      if (!(next >= 0 && next <= 1)) return parameter
      if (Math.abs(step) <= 1e-6) break
    }
    return next
  }
  return { poles, mean: mean / t.length, worst, project }
}

function interpolateSmall(points: Vec2[], closed: boolean, parameters: number[]): SectionSplineControls | null {
  if (points.length < (closed ? 4 : 2)) return null
  if (!closed && points.length === 2) {
    const [a, b] = points
    const poles = [0, .25, .75, 1].map((t): Vec2 => [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])])
    return { closed, knots: [0, 1], poles }
  }
  // Three points determine a quadratic at chord-length parameters. The sketch
  // stores its degree-elevated cubic with a knot at the middle measurement.
  const quadratic = !closed && points.length === 3
  let domain = 1
  const second: Vec2 = [0, 0]
  if (quadratic) {
    const first = distance(points[0], points[1]), last = distance(points[1], points[2])
    domain = first + last
    const middle = first / domain
    parameters = [0, middle, 1]
    for (const axis of [0, 1] as const) {
      second[axis] = 2 * ((points[2][axis] - points[1][axis]) / (1 - middle) - (points[1][axis] - points[0][axis]) / middle)
    }
  }
  // Natural-end interpolation uses knot averaging. The data parameters
  // remain centripetal, independent of where the knot intervals meet.
  const knots = parameters.map((t, i) => closed || quadratic || i === 0 || i === parameters.length - 1 ? t
    : (parameters[i - 1] + t + parameters[i + 1]) / 3)
  const basis = splineBasis(knots, closed), count = closed ? knots.length - 1 : knots.length + 2
  const matrix = new Float64Array(count * count), x = new Float64Array(count), y = new Float64Array(count)
  for (let i = 0; i < knots.length - Number(closed); i++) {
    const { j, weights } = basisRow(basis, parameters[i])
    weights.forEach((w, k) => { matrix[i * count + (j + k) % count] += w })
    x[i] = points[i][0]; y[i] = points[i][1]
  }
  if (!closed) {
    for (const [row, end] of [[count - 2, 0], [count - 1, 1]]) {
      const { j, weights } = basisRow(basis, end, 2)
      weights.forEach((w, k) => { matrix[row * count + j + k] = w })
      x[row] = second[0]
      y[row] = second[1]
    }
  }
  const px = solveLinear(count, matrix.slice(), x), py = solveLinear(count, matrix, y)
  if (!px || !py) return null
  const poles = Array.from(px, (v, j): Vec2 => [v, py[j]])
  return { closed, knots: domain === 1 ? knots : knots.map(k => k * domain), poles }
}

export function approximateSectionControls(input: Vec2[], closed: boolean, tolerance: number): SectionSplineControls | null {
  if (input.length < 2 || !Number.isFinite(tolerance) || tolerance <= 0) return null
  tolerance = Math.max(.0001, tolerance)
  const points = simplify(input, closed, tolerance), initial = centripetal(points)
  if (!initial.every((v, i) => Number.isFinite(v) && (i === 0 || v > initial[i - 1]))) return null
  if (points.length <= 5) return interpolateSmall(points, closed, initial)
  for (let count = Math.min(8, points.length); count <= Math.min(100, points.length); count++) {
    const spans = count - 3
    const knots = Array.from({ length: spans + 1 }, (_, i) => i / spans)
    const basis = splineBasis(knots, closed)
    let t = initial, fit = solveFit(points, t, basis, closed)
    if (!fit) continue
    let previous = 2 * fit.worst
    for (let pass = 0; pass < 10 && (previous - fit.worst) / Math.max(fit.worst, 1e-6) > .001; pass++) {
      previous = fit.worst
      t = t.map(fit.project)
      fit = solveFit(points, t, basis, closed)
      if (!fit) break
    }
    if (fit && fit.mean <= tolerance) return { poles: closed ? fit.poles.slice(0, spans) : fit.poles, knots, closed }
  }
  return null
}

