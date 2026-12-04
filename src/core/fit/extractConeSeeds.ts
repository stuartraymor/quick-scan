// SPDX-License-Identifier: AGPL-3.0-only
import type { Vec3 } from '../types'
import { cross, dot, solveLinear, symmetricEigen3 } from './linalg'
import type { ExtractConeSeed } from './extractConeSearch'

function reverse(a: Vec3): Vec3 {
  return [-a[0], -a[1], -a[2]]
}

function seedOnAxis(points: Float64Array, axis: Vec3): ExtractConeSeed | null {
  let minHeight = Infinity, minRadius = Infinity, maxRadius = -Infinity
  let heightAtMinRadius = 0, heightAtMaxRadius = 0
  for (let i = 0; i < points.length; i += 3) {
    const x = points[i], y = points[i + 1], z = points[i + 2]
    const h = x * axis[0] + y * axis[1] + z * axis[2]
    const u = x - h * axis[0], v = y - h * axis[1], w = z - h * axis[2]
    const r = Math.sqrt(u * u + v * v + w * w)
    minHeight = Math.min(minHeight, h)
    if (r < minRadius) { minRadius = r; heightAtMinRadius = h }
    if (r > maxRadius) { maxRadius = r; heightAtMaxRadius = h }
  }
  if (!(maxRadius > minRadius)) return null
  const apexDistance = -minHeight + minRadius * Math.abs(heightAtMaxRadius - heightAtMinRadius) / (maxRadius - minRadius)
  const halfAngle = (Math.atan2(minRadius, heightAtMinRadius + apexDistance) + Math.atan2(maxRadius, heightAtMaxRadius + apexDistance)) / 2
  return apexDistance > 0 && halfAngle > 0 && halfAngle < Math.PI / 2 ? { axis, apexDistance, halfAngle } : null
}

/** Recover the meridian of the opening from the xz and yz terms of a
 * constant-normalized implicit surface. The scan stores coordinates and
 * products in single precision before the double-precision least squares. */
function quadricMeridian(local: Float64Array, scale: number): [number, number] | null {
  const normal = new Float64Array(81), rhs = new Float64Array(9)
  const row = new Float64Array(9), scale2 = scale * scale
  for (let i = 0; i < local.length; i += 3) {
    const x = Math.fround(local[i]), y = Math.fround(local[i + 1]), z = Math.fround(local[i + 2])
    row[0] = Math.fround(x * x) / scale2; row[1] = Math.fround(y * y) / scale2
    row[2] = Math.fround(z * z) / scale2; row[3] = 2 * Math.fround(x * y) / scale2
    row[4] = 2 * Math.fround(x * z) / scale2; row[5] = 2 * Math.fround(y * z) / scale2
    row[6] = 2 * x / scale; row[7] = 2 * y / scale; row[8] = 2 * z / scale
    for (let j = 0; j < 9; j++) {
      rhs[j] -= row[j]
      for (let k = 0; k <= j; k++) normal[j * 9 + k] += row[j] * row[k]
    }
  }
  for (let j = 0; j < 9; j++) {
    for (let k = 0; k < j; k++) normal[k * 9 + j] = normal[j * 9 + k]
  }
  const coef = solveLinear(9, normal, rhs)
  if (!coef) return null
  const magnitude = Math.hypot(coef[4], coef[5])
  return magnitude > 0 ? [coef[4] / magnitude, coef[5] / magnitude] : null
}

/** Fit an implicit quadric with trace one. Its unique-sign quadratic eigendirection
 * gives a cone opening axis independent of mesh connectivity and point order. */
function quadricDirection(local: Float64Array, scale: number): Vec3 | null {
  const normal = new Float64Array(81), rhs = new Float64Array(9)
  const row = new Float64Array(9)
  for (let i = 0; i < local.length; i += 3) {
    const x = local[i] / scale, y = local[i + 1] / scale, z = local[i + 2] / scale
    const zz = z * z
    row[0] = x * x - zz; row[1] = y * y - zz
    row[2] = 2 * x * y; row[3] = 2 * x * z; row[4] = 2 * y * z
    row[5] = 2 * x; row[6] = 2 * y; row[7] = 2 * z; row[8] = 1
    for (let j = 0; j < 9; j++) {
      rhs[j] -= row[j] * zz
      for (let k = 0; k <= j; k++) normal[j * 9 + k] += row[j] * row[k]
    }
  }
  for (let j = 0; j < 9; j++) {
    for (let k = 0; k < j; k++) normal[k * 9 + j] = normal[j * 9 + k]
  }
  const coef = solveLinear(9, normal, rhs)
  if (!coef) return null
  const [xx, yy, xy, xz, yz, dx, dy, dz, constant] = coef
  const zz = 1 - xx - yy
  const { values, vectors } = symmetricEigen3([xx, xy, xz, xy, yy, yz, xz, yz, zz])
  if (!(values[0] < 0 && values[2] > 0)) return null
  let direction = values[1] > 0 ? vectors[0] : vectors[2]
  const apex = solveLinear(3, Float64Array.of(xx, xy, xz, xy, yy, yz, xz, yz, zz), Float64Array.of(-dx, -dy, -dz))
  if (!apex) return null
  if (direction[0] * apex[0] + direction[1] * apex[1] + direction[2] * apex[2] > 0) direction = reverse(direction)

  // Keep a coordinate axis when its tilt across the marking lies within the
  // measured surface noise. Use the implicit residual divided by its gradient.
  let heightMin = Infinity, heightMax = -Infinity, residual2 = 0, count = 0
  for (let i = 0; i < local.length; i += 3) {
    const x = local[i] / scale, y = local[i + 1] / scale, z = local[i + 2] / scale
    const h = direction[0] * x + direction[1] * y + direction[2] * z
    heightMin = Math.min(heightMin, h); heightMax = Math.max(heightMax, h)
    const gx = xx * x + xy * y + xz * z + dx
    const gy = xy * x + yy * y + yz * z + dy
    const gz = xz * x + yz * y + zz * z + dz
    const gradient2 = 4 * (gx * gx + gy * gy + gz * gz)
    if (gradient2 > 0) {
      const error = x * (gx + dx) + y * (gy + dy) + z * (gz + dz) + constant
      residual2 += (error * error) / gradient2
      count++
    }
  }
  let component = 0
  if (Math.abs(direction[1]) > Math.abs(direction[component])) component = 1
  if (Math.abs(direction[2]) > Math.abs(direction[component])) component = 2
  const offAxis = Math.hypot(direction[(component + 1) % 3], direction[(component + 2) % 3])
  if (count && (heightMax - heightMin) * offAxis <= Math.sqrt(residual2 / count)) {
    const aligned: Vec3 = [0, 0, 0]
    aligned[component] = Math.sign(direction[component])
    return aligned
  }
  const meridian = quadricMeridian(local, scale)
  if (meridian) {
    const horizontal = Math.hypot(direction[0], direction[1])
    const sign = direction[0] * meridian[0] + direction[1] * meridian[1] >= 0 ? 1 : -1
    direction = [sign * horizontal * meridian[0], sign * horizontal * meridian[1], direction[2]]
  }
  return direction
}

export function extractConeSeeds(samples: Float32Array | Float64Array, centroid: Vec3): ExtractConeSeed[] {
  if (samples.length < 18 || samples.length % 3) return []
  const local = new Float64Array(samples.length)
  const covariance = new Float64Array(9)
  let scale = 0
  for (let i = 0; i < local.length; i += 3) {
    const x = local[i] = samples[i] - centroid[0]
    const y = local[i + 1] = samples[i + 1] - centroid[1]
    const z = local[i + 2] = samples[i + 2] - centroid[2]
    scale = Math.max(scale, Math.abs(x), Math.abs(y), Math.abs(z))
    covariance[0] += x * x; covariance[1] += x * y; covariance[2] += x * z
    covariance[4] += y * y; covariance[5] += y * z; covariance[8] += z * z
  }
  if (!(scale > 0 && Number.isFinite(scale))) return []
  covariance[3] = covariance[1]; covariance[6] = covariance[2]; covariance[7] = covariance[5]
  const { vectors } = symmetricEigen3(covariance)
  const pole = quadricDirection(local, scale)
  const result: ExtractConeSeed[] = []
  function add(axis: Vec3) {
    const seed = seedOnAxis(local, axis)
    if (seed) result.push(seed)
  }
  if (pole) {
    add(pole)
    const minor = dot(vectors[0], pole) >= 0 ? vectors[0] : reverse(vectors[0])
    const major = dot(vectors[2], pole) >= 0 ? vectors[2] : reverse(vectors[2])
    add(minor); add(cross(minor, major)); add(major)
  } else {
    for (const axis of vectors) { add(axis); add(reverse(axis)) }
  }
  return result
}
