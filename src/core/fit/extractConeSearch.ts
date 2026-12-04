// SPDX-License-Identifier: AGPL-3.0-only
import { minimizeConeSimplex } from './coneSimplex'
import type { Cone, Vec3 } from '../types'

export interface ExtractConeSeed {
  axis: Vec3
  /** Distance between the sample centroid and the initial apex along the seed axis. */
  apexDistance: number
  /** Initial cone half-angle in radians. */
  halfAngle: number
}

/** Search on the representatives of an Extract Primitives marking. The
 * preliminary fits rank axes by absolute radial deviation. The final fit
 * minimizes squared radial deviation with both orientation angles free. */
export function fitExtractConeDirections(
  samples: Float32Array | Float64Array,
  centroid: Vec3,
  seeds: readonly ExtractConeSeed[],
): Cone | null {
  if (samples.length < 18) return null
  const local = new Float64Array(samples.length)
  for (let i = 0; i < samples.length; i += 3) {
    local[i] = samples[i] - centroid[0]
    local[i+1] = samples[i+1] - centroid[1]
    local[i+2] = samples[i+2] - centroid[2]
  }
  function loss(
    px: number, py: number, pz: number, ax: number, ay: number, az: number,
    angle: number, squared: boolean,
  ): number {
    const slope = Math.tan(angle)
    let sum = 0
    for (let i = 0; i < local.length; i += 3) {
      const x = local[i] - px, y = local[i+1] - py, z = local[i+2] - pz
      const t = x*ax + y*ay + z*az
      const u = x-t*ax, v = y-t*ay, w = z-t*az
      const residual = Math.sqrt(u*u + v*v + w*w) - t*slope
      sum += squared ? residual*residual : Math.abs(residual)
    }
    return sum
  }

  let best: { axis: Vec3; point: number[]; cost: number } | undefined
  for (const seed of seeds) {
    if (!(seed.halfAngle > 0 && seed.halfAngle < Math.PI/2 && seed.apexDistance > 0)) continue
    const [ax, ay, az] = seed.axis
    const initial = [seed.halfAngle, -ax*seed.apexDistance, -ay*seed.apexDistance, -az*seed.apexDistance]
    const evaluate = (p: number[]) => loss(p[1], p[2], p[3], ax, ay, az, p[0], false)
    const point = minimizeConeSimplex(initial, evaluate, 1200, 51)
    const cost = evaluate(point)
    if (Number.isFinite(cost) && (!best || cost < best.cost)) best = {axis: seed.axis, point, cost}
  }
  if (!best) return null
  const [angle, x, y, z] = best.point
  const azimuth = Math.atan2(best.axis[1], best.axis[0])
  const polar = Math.acos(Math.max(-1, Math.min(1, best.axis[2])))
  // The preliminary result is a world-space apex. Recenter it for refinement.
  const initial = [
    angle, azimuth, polar,
    (centroid[0] + x) - centroid[0],
    (centroid[1] + y) - centroid[1],
    (centroid[2] + z) - centroid[2],
  ]
  const direction = (p: number[]): Vec3 => {
    const sine = Math.sin(p[2])
    return [sine*Math.cos(p[1]), sine*Math.sin(p[1]), Math.cos(p[2])]
  }
  const result = minimizeConeSimplex(initial, p => {
    const [ax, ay, az] = direction(p)
    return loss(p[3], p[4], p[5], ax, ay, az, p[0], true)
  }, 3000, 2001, 1e-12)
  const [ax, ay, az] = direction(result)
  const [phi, , , apexX, apexY, apexZ] = result
  const height = -(apexX*ax + apexY*ay + apexZ*az)
  const radius = height*Math.tan(phi)
  if (!(phi > 0 && phi < Math.PI/2 && radius > 0 && Number.isFinite(radius))) return null
  return {
    px: centroid[0] + apexX + height*ax,
    py: centroid[1] + apexY + height*ay,
    pz: centroid[2] + apexZ + height*az,
    ax, ay, az, r: radius, phi,
  }
}
