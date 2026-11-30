// SPDX-License-Identifier: AGPL-3.0-only
import type { FlatCircleFit, Vec2 } from '../flat/types'
import { estimateSectionCircle } from './sectionCircleEstimate'

type Circle = { center: Vec2; radius: number }

function throughThree(a: Vec2, b: Vec2, p: Vec2): Circle | null {
  const ax = a[0] - p[0], ay = a[1] - p[1]
  const bx = b[0] - p[0], by = b[1] - p[1]
  const aa = ax * ax + ay * ay, bb = bx * bx + by * by
  const det = 2 * (ax * by - ay * bx)
  if (Math.abs(det) <= Number.EPSILON * Math.max(aa, bb) * 8) return null
  const dx = (aa * by - bb * ay) / det, dy = (ax * bb - bx * aa) / det
  return { center: [p[0] + dx, p[1] + dy], radius: Math.hypot(dx, dy) }
}

/** Choose arc end directions around the fit and the measured point furthest
 * from their chord. The editable section circle passes through those three
 * supports, even when disconnected rims or short open arcs share the plane. */
function sectionSupports(points: readonly Vec2[], estimate: Circle): Circle {
  const [cx, cy] = estimate.center
  let sx = 0, sy = 0
  for (const [x, y] of points) { sx += x; sy += y }
  const mx = sx / points.length - cx, my = sy / points.length - cy
  let min = 0, max = 0
  let a: Vec2 = [cx, cy], b: Vec2 = [cx, cy]
  for (const [x, y] of points) {
    // The projected scan stores plane coordinates and radial offsets at
    // single precision. Keep that precision when distinguishing close rays.
    const dx = Math.fround(x - cx), dy = Math.fround(y - cy), d = Math.hypot(dx, dy)
    if (!d) continue
    const ux = dx / d, uy = dy / d
    const angle = Math.atan2(mx * uy - my * ux, mx * ux + my * uy)
    if (angle < min) { min = angle; a = [cx + estimate.radius * ux, cy + estimate.radius * uy] }
    if (angle > max) { max = angle; b = [cx + estimate.radius * ux, cy + estimate.radius * uy] }
  }
  if (min === max) return estimate
  const dx = b[0] - a[0], dy = b[1] - a[1]
  let farthest = points[0], maxArea = 0
  for (const p of points) {
    const area = Math.abs(dx * (p[1] - a[1]) - dy * (p[0] - a[0]))
    if (area > maxArea) { maxArea = area; farthest = p }
  }
  return throughThree(a, b, farthest) ?? estimate
}

/** All measured points on the station, including a loop's repeated end. */
export function fitSectionCircle(points: readonly Vec2[]): FlatCircleFit | null {
  if (points.length < 3) return null
  const estimate = points.length === 3
    ? throughThree(points[0], points[1], points[2])
    : estimateSectionCircle(points)
  if (!estimate) return null
  const circle = points.length === 3 ? estimate : sectionSupports(points, estimate)
  let sumSq = 0, min = Infinity, max = -Infinity
  for (const p of points) {
    const error = Math.hypot(p[0] - circle.center[0], p[1] - circle.center[1]) - circle.radius
    sumSq += error * error
    min = Math.min(min, error)
    max = Math.max(max, error)
  }
  return { kind: 'circle', ...circle, usedPoints: points.length, sigma: Math.sqrt(sumSq / points.length), formError: max - min }
}
