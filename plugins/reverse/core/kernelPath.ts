// SPDX-License-Identifier: AGPL-3.0-only
import { splinePathSpans } from '../../../src/core/elements/pathCurves'
import type { Vec3 } from '../../../src/core/types'
import { addScaled, len, mid, scale, sub } from '../../../src/core/vec'
import { vec } from './kernelMath'
import type { OcctLike } from './occtTypes'

/** Preserve the model curve independently of OCCT's drawing deflection. */
export function readCadPath(o: OcctLike, edge: number, kind: string, first: number, last: number, length: number): number[] | undefined {
  if (!(length > 1e-9) || ![first, last, length].every(Number.isFinite) || first === last) return
  const at = (t: number) => vec(o.curvePointAtParam(edge, t))
  if (kind === 'ellipse') {
    // The adapter evaluates the untrimmed ellipse at any angle.
    const positive = at(0), negative = at(Math.PI)
    const center = mid(positive, negative)
    return [4, ...center, ...sub(positive, center), ...sub(at(Math.PI / 2), center), first, last - first]
  }
  if (kind === 'bspline' || kind === 'bezier') {
    try {
      const curve = o.getNurbsCurveData(edge)
      const poles = Array.from(curve.poles)
      const count = poles.length / 3
      const weights = curve.rational ? Array.from(curve.weights) : Array<number>(count).fill(1)
      const knots = Array.from(curve.knots).flatMap((k, i) => Array<number>(curve.multiplicities[i]).fill(k))
      const data = [curve.degree, count, first, last, ...poles, ...weights, ...knots]
      // Match the carrier against the edge to account for OCCT locations and trim.
      const spans = curve.periodic ? [] : splinePathSpans(data)
      const tolerance = Math.max(1e-7, length * 1e-9)
      if (spans.length && len(sub(spans[0].point(0), at(first))) <= tolerance &&
          len(sub(spans.at(-1)!.point(1), at(last))) <= tolerance) return [3, ...data]
    } catch {
      // Older kernels only extract a B-spline and may refuse a Bézier.
    }
  }
  return approximateCadPath(at, first, last, Math.max(1e-7, length * 1e-8))
}

/** Smooth approximation for kernel curves whose analytic data is unavailable.
 *  Validate the Hermite spans against independently evaluated interior points. */
function approximateCadPath(at: (t: number) => Vec3, first: number, last: number, tolerance: number): number[] | undefined {
  type Span = [Vec3, Vec3, Vec3, Vec3]
  const result: Span[] = []
  const tangent = (t: number, h: number) => {
    const a = at(t), b = at(t + h), c = at(t + 2 * h)
    return scale(sub(scale(sub(b, a), 4), sub(c, a)), 1 / (2 * h))
  }
  const read = (a: number, b: number, depth: number): boolean => {
    const delta = b - a
    const p = at(a), q = at(b)
    const u = addScaled(p, tangent(a, delta / 512), delta / 3)
    const v = addScaled(q, tangent(b, -delta / 512), -delta / 3)
    const within = [0.25, 0.5, 0.75].every(t => {
      const r = 1 - t
      const point = addScaled(addScaled(addScaled(scale(p, r ** 3), u, 3 * r * r * t), v, 3 * r * t * t), q, t ** 3)
      return len(sub(point, at(a + delta * t))) <= tolerance
    })
    if (within) {
      result.push([p, u, v, q])
      return true
    }
    if (depth >= 10 || result.length >= 256) return false
    const middle = a + delta / 2
    return read(a, middle, depth + 1) && read(middle, b, depth + 1)
  }
  // A single span could straddle a full cycle and match only its test points.
  try {
    for (let i = 0; i < 4; i++) {
      const a = first + (last - first) * i / 4, b = first + (last - first) * (i + 1) / 4
      if (!read(a, b, 0)) return
    }
    return [2, ...result.flat(2)]
  } catch {
    return
  }
}
