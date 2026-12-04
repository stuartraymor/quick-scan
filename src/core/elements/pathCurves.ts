// SPDX-License-Identifier: AGPL-3.0-only
import { integrateCurveSpeed } from '../flat/spline'
import type { Vec3 } from '../types'
import { addScaled, len, normalize, scale } from '../vec'

export type CurveSpan = { point: (t: number) => Vec3; derivative: (t: number) => Vec3 }

/** Integrate each smooth span separately, including trimmed end spans. */
export function curvedStation(spans: CurveSpan[], offset: number, relative: number) {
  const measured = spans.map(span => {
    const speed = (t: number) => len(span.derivative(t))
    const arc = (t: number) => integrateCurveSpeed(speed, t)
    return { ...span, arc, length: arc(1) }
  })
  const length = measured.reduce((sum, span) => sum + span.length, 0)
  if (!Number.isFinite(length) || length <= 1e-9) return null
  const limit = relative ? 100 : length
  if (offset < 0 || offset > limit + 1e-9) return null
  let distance = relative ? length * (Math.min(offset, 100) / 100) : Math.min(offset, length)
  for (const span of measured) {
    if (span.length <= 1e-12) continue
    if (distance > span.length + 1e-10) { distance -= span.length; continue }
    let t = 0
    if (distance >= span.length) t = 1
    else if (distance > 0) {
      let low = 0, high = 1
      for (let i = 0; i < 36; i++) {
        const mid = (low + high) / 2
        if (span.arc(mid) < distance) low = mid
        else high = mid
      }
      t = (low + high) / 2
    }
    const tangent = normalize(span.derivative(t)) ?? normalize(span.derivative(t < 0.999999 ? t + 1e-6 : t - 1e-6))
    return tangent ? { point: span.point(t), tangent, length } : null
  }
  return null
}

type Pole = [number, number, number, number]

function deBoor(degree: number, knots: number[], poles: Pole[], span: number, t: number): Pole {
  const row = poles.slice(span - degree, span + 1).map(p => [...p] as Pole)
  for (let level = 1; level <= degree; level++) {
    for (let j = degree; j >= level; j--) {
      const k = span - degree + j
      const width = knots[k + degree - level + 1] - knots[k]
      const weight = width > 0 ? (t - knots[k]) / width : 0
      for (let c = 0; c < 4; c++) row[j][c] = (1 - weight) * row[j - 1][c] + weight * row[j][c]
    }
  }
  return row[degree]
}

/** Shape 3 stores degree, pole count, trim limits, world poles, weights and expanded knots. */
export function splinePathSpans(data: number[]): CurveSpan[] {
  const [degree, count, first, last] = data
  if (!Number.isInteger(degree) || degree < 1 || degree > 25 || !Number.isInteger(count) ||
      count <= degree || data.length !== 5 + 5 * count + degree || !data.every(Number.isFinite)) return []
  const weights = data.slice(4 + 3 * count, 4 + 4 * count)
  const knots = data.slice(4 + 4 * count)
  if (weights.some(w => w <= 0) || knots.some((k, i) => i > 0 && k < knots[i - 1]) || first === last) return []
  const reversed = last < first
  const low = Math.min(first, last), high = Math.max(first, last)
  const tolerance = 1e-10 * (knots[count] - knots[degree])
  if (low < knots[degree] - tolerance || high > knots[count] + tolerance) return []
  const poles = weights.map((w, i): Pole => [w * data[4 + 3 * i], w * data[5 + 3 * i], w * data[6 + 3 * i], w])
  const slopeKnots = knots.slice(1, -1)
  const slopes = poles.slice(1).map((p, i): Pole => {
    const span = knots[i + degree + 1] - knots[i + 1]
    return p.map((v, c) => span > 0 ? degree * (v - poles[i][c]) / span : 0) as Pole
  })
  const spans: CurveSpan[] = []
  for (let i = degree; i < count; i++) {
    const a = Math.max(knots[i], low), b = Math.min(knots[i + 1], high)
    if (a >= b) continue
    const width = reversed ? a - b : b - a
    const begin = reversed ? b : a
    const homogeneous = (t: number) => deBoor(degree, knots, poles, i, begin + t * width)
    spans.push({
      point: (t) => {
        const [x, y, z, w] = homogeneous(t)
        return [x / w, y / w, z / w]
      },
      derivative: (t) => {
        const [x, y, z, w] = homogeneous(t)
        const [dx, dy, dz, dw] = deBoor(degree - 1, slopeKnots, slopes, i - 1, begin + t * width)
        return scale([dx - x * dw / w, dy - y * dw / w, dz - z * dw / w], width / w)
      },
    })
  }
  return reversed ? spans.reverse() : spans
}

/** Shape 4 stores an ellipse's center, axes and angular trim. */
export function ellipsePathSpans(data: number[]): CurveSpan[] {
  if (data.length !== 11 || !data.every(Number.isFinite)) return []
  const center = data.slice(0, 3) as Vec3, a = data.slice(3, 6) as Vec3, b = data.slice(6, 9) as Vec3
  const [start, sweep] = data.slice(9)
  if (Math.abs(sweep) > 2 * Math.PI + 1e-8 || !len(a) || !len(b)) return []
  const count = Math.ceil(Math.abs(sweep) / (Math.PI / 4))
  const width = sweep / count
  return Array.from({ length: count }, (_, i) => {
    const at = (t: number) => start + (i + t) * width
    return {
      point: (t: number) => addScaled(addScaled(center, a, Math.cos(at(t))), b, Math.sin(at(t))),
      derivative: (t: number) => addScaled(scale(a, -Math.sin(at(t)) * width), b, Math.cos(at(t)) * width),
    }
  })
}
