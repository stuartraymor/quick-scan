// SPDX-License-Identifier: AGPL-3.0-only
import { axisFromNormals } from './cylinder'
import { centroidOf, orthoBasis, symmetricEigen3 } from './linalg'
import type { Torus, Vec3 } from '../types'

export interface RegionAxis { point: Vec3; direction: Vec3 }

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const at = (a: Float32Array, index: number): Vec3 => [a[3 * index], a[3 * index + 1], a[3 * index + 2]]
const relative = (p: Vec3, origin: Vec3): Vec3 => [p[0] - origin[0], p[1] - origin[1], p[2] - origin[2]]

function angleSpan(angles: number[]): number {
  if (angles.length < 2) return 0
  angles.sort((a, b) => a - b)
  let gap = 2 * Math.PI + angles[0] - angles[angles.length - 1]
  for (let i = 1; i < angles.length; i++) gap = Math.max(gap, angles[i] - angles[i - 1])
  return 2 * Math.PI - gap
}

/** Ignore normal tessellation gaps when deciding if a circular wall is open. */
function isArcSweep(angles: number[]): boolean {
  const span = angleSpan(angles)
  const gaps = angles.slice(1).map((angle, i) => angle - angles[i]).filter(gap => gap > 1e-5).sort((a, b) => a - b)
  return gaps.length > 1 && span >= Math.PI / 12 && 2 * Math.PI - span > Math.max(Math.PI / 18, 2.5 * gaps[Math.floor(gaps.length / 2)])
}

export function hasArcProfile(positions: Float32Array, vertices: ArrayLike<number>, { point, direction }: RegionAxis): boolean {
  const [u, v] = orthoBasis(direction)
  const angles: number[] = []
  for (let i = 0; i < vertices.length; i++) {
    const r = relative(at(positions, vertices[i]), point)
    const x = dot(r, u), y = dot(r, v)
    if (Math.hypot(x, y) > 1e-8) angles.push(Math.atan2(y, x))
  }
  return isArcSweep(angles)
}

export function hasToroidalArc(torus: Torus, positions: Float32Array, vertices: number[]): boolean {
  const point: Vec3 = [torus.cx, torus.cy, torus.cz]
  const direction: Vec3 = [torus.ax, torus.ay, torus.az]
  if (hasArcProfile(positions, vertices, { point, direction })) return true
  const tubeAngles = vertices.map(vertex => {
    const p = relative(at(positions, vertex), point)
    const axial = dot(p, direction)
    const radius = Math.sqrt(Math.max(0, dot(p, p) - axial ** 2))
    return Math.atan2(axial, radius - torus.R)
  })
  return isArcSweep(tubeAngles)
}

/** A smooth extrusion with varying cross-sectional curvature. Straight
 *  stretches concentrate facet normals and remain eligible for segmentation. */
export function continuousCurve(faceNormals: Float32Array, faces: Uint32Array, flatDegrees: number): boolean {
  if (faces.length < 16) return false
  const along = axisFromNormals(faceNormals, faces)
  if (!along) return false
  const [u, v] = orthoBasis(along)
  const bins = new Uint32Array(90)
  let axialSquare = 0
  for (const face of faces) {
    const n = at(faceNormals, face)
    axialSquare += dot(n, along) ** 2
    const angle = Math.atan2(dot(n, v), dot(n, u)) + Math.PI
    bins[Math.floor(angle * bins.length / (2 * Math.PI)) % bins.length]++
  }
  const spread = Math.sin(flatDegrees * Math.PI / 540) ** 2
  return axialSquare / faces.length < spread && bins.every((count, i) => count + bins[(i + 1) % bins.length] < 0.12 * faces.length)
}

/** The normal lies in a radial plane at each point of a surface of revolution.
 *  For a proposed axis, intersect the projected normals in least squares. */
function revolvingAbout(points: Vec3[], normals: Vec3[], axis: Vec3, limit: number): boolean {
  const [u, v] = orthoBasis(axis)
  const lines = points.map((p, i) => ({ x: dot(p, u), y: dot(p, v), nu: dot(normals[i], u), nv: dot(normals[i], v) }))
  let xx = 0, xy = 0, yy = 0, bx = 0, by = 0
  for (const { x, y, nu, nv } of lines) {
    const w = nv * x - nu * y
    xx += nv * nv; xy -= nu * nv; yy += nu * nu
    bx += nv * w; by -= nu * w
  }
  const determinant = xx * yy - xy * xy
  if (determinant <= 0.002 * (xx + yy) ** 2) return false
  const cx = (yy * bx - xy * by) / determinant, cy = (xx * by - xy * bx) / determinant
  let squared = 0, weight = 0
  const angles: number[] = []
  for (const { x, y, nu, nv } of lines) {
    const rx = x - cx, ry = y - cy, radius = Math.hypot(rx, ry)
    if (radius <= 1e-8) continue
    squared += ((nv * rx - nu * ry) / radius) ** 2
    const radial = nu * nu + nv * nv
    weight += radial
    if (radial >= 0.2) angles.push(Math.atan2(ry, rx))
  }
  return weight >= points.length * 0.25 && squared <= weight * limit ** 2 && angleSpan(angles) >= 1.8
}

export function curvedRegionProfile(
  positions: Float32Array, indices: Uint32Array, faceNormals: Float32Array, faces: Uint32Array, vertices: number[], flatDegrees: number,
): { kind: 'Revolution' | 'Freeform'; profile?: 'Curve' } {
  if (faces.length < 16) return { kind: 'Freeform' }
  const along = axisFromNormals(faceNormals, faces)
  if (along) {
    const axialSquare = faces.reduce((sum, face) => sum + dot(at(faceNormals, face), along) ** 2, 0)
    if (axialSquare / faces.length < Math.sin(flatDegrees * Math.PI / 540) ** 2) {
      return { kind: 'Freeform', profile: 'Curve' }
    }
  }
  const center = centroidOf(positions, vertices)
  let xx = 0, xy = 0, xz = 0, yy = 0, yz = 0, zz = 0
  for (const vertex of vertices) {
    const [x, y, z] = relative(at(positions, vertex), center)
    xx += x * x; xy += x * y; xz += x * z
    yy += y * y; yz += y * z; zz += z * z
  }
  const axes = symmetricEigen3([xx, xy, xz, xy, yy, yz, xz, yz, zz]).vectors
  const points: Vec3[] = [], normals: Vec3[] = []
  const stride = Math.max(1, Math.ceil(faces.length / 600))
  for (let i = 0; i < faces.length; i += stride) {
    const f = 3 * faces[i]
    const a = at(positions, indices[f]), b = at(positions, indices[f + 1]), c = at(positions, indices[f + 2])
    points.push([(a[0] + b[0] + c[0]) / 3 - center[0], (a[1] + b[1] + c[1]) / 3 - center[1], (a[2] + b[2] + c[2]) / 3 - center[2]])
    normals.push(at(faceNormals, faces[i]))
  }
  const limit = Math.sin(Math.min(3.5, flatDegrees / 3) * Math.PI / 180)
  return axes.some(axis => revolvingAbout(points, normals, axis, limit)) ? { kind: 'Revolution', profile: 'Curve' } : { kind: 'Freeform' }
}
