// SPDX-License-Identifier: AGPL-3.0-only
import { coneAxisFromNormals, coneResidual, fitConeOnAxis, refineConeGeometric } from './fit/cone'
import { axisFromNormals, cylinderResidual, fitCylinderOnAxis, refineCylinderGeometric } from './fit/cylinder'
import { rmsOver } from './fit/linalg'
import { fitPlaneTLS, planeResidual } from './fit/plane'
import { fitSphereClipped } from './fit/sphere'
import { ransacTorus, torusCoverage, torusResidual } from './fit/torus'
import { continuousCurve, curvedRegionProfile, hasArcProfile, hasToroidalArc, type RegionAxis } from './fit/regionProfiles'
import { buildTriangleGraph, type TriangleGraph } from './geometry/wand'
import { weldIds } from './geometry/weld'
import type { MeshGraph, Vec3 } from './types'

export const REGION_KINDS = ['Plane', 'Cylinder', 'Sphere', 'Cone', 'Torus', 'Revolution', 'Freeform'] as const
export const REGION_PROFILES = ['Arc', 'Curve'] as const
export type RegionKind = typeof REGION_KINDS[number]
export type RegionProfile = typeof REGION_PROFILES[number]
interface RegionShape { kind: RegionKind; profile?: RegionProfile }
export interface RegionPatch extends RegionShape { faces: Uint32Array }
export interface ReferenceRegion extends RegionPatch { id: number; name: string; color: string; visible: boolean }
export interface RegionOptions { sensitivity: number; roughness: number }
export interface RegionCut { point: Vec3; normal: Vec3 }
export const DEFAULT_REGION_OPTIONS: RegionOptions = { sensitivity: 5, roughness: 3 }

const PALETTE = ['#54a9ed', '#ef9e59', '#59c5a5', '#c58be1', '#e9cc67', '#ec8594', '#72c78b', '#8a9cf0', '#50c5d6']
export function appendRegions(existing: readonly ReferenceRegion[], patches: readonly RegionPatch[]): ReferenceRegion[] {
  const names = new Set(existing.map(r => r.name))
  const nextNumber = new Map<RegionKind, number>()
  let id = existing.reduce((max, region) => Math.max(max, region.id), 0)
  return [...existing, ...patches.map(patch => {
    let number = nextNumber.get(patch.kind) ?? 1
    while (names.has(`${patch.kind} ${number}`)) number++
    const name = `${patch.kind} ${number}`
    nextNumber.set(patch.kind, number + 1)
    names.add(name)
    return { ...patch, id: ++id, name, color: PALETTE[(id - 1) % PALETTE.length], visible: true }
  })]
}

type AnalyticFit = RegionShape & { rms: number; planarError: number; axis?: RegionAxis; residual: (x: number, y: number, z: number) => number }
type RegionSample = { faces: Uint32Array; vertices: number[] }

/** Region ownership is per triangle. Adjacent regions can share edge vertices. */
export class RegionClassifier {
  private graph: TriangleGraph | null = null
  private readonly vertexSeen: Uint32Array
  private sampleNumber = 0

  constructor(private readonly mesh: MeshGraph) {
    this.vertexSeen = new Uint32Array(mesh.vertexCount)
  }

  private topology(): TriangleGraph {
    if (this.graph) return this.graph
    const { indices, positions } = this.mesh
    // OBJ and CAD tessellations can duplicate coordinates at material and
    // shading seams. Join those edges without renumbering the actual faces.
    const { id } = weldIds(positions)
    return this.graph = buildTriangleGraph(indices, positions, v => id[v])
  }

  private sample(faces: ArrayLike<number>): RegionSample {
    const { indices } = this.mesh
    const vertices: number[] = []
    const sample = new Uint32Array(Math.min(faces.length, 2400))
    const stamp = ++this.sampleNumber
    for (let i = 0; i < sample.length; i++) {
      const t = sample[i] = faces[Math.floor(i * faces.length / sample.length)]
      for (let e = 0; e < 3; e++) {
        const vertex = indices[3 * t + e]
        if (this.vertexSeen[vertex] === stamp) continue
        this.vertexSeen[vertex] = stamp
        vertices.push(vertex)
      }
    }
    return { faces: sample, vertices }
  }

  private fit({ faces: sample, vertices }: RegionSample, tolerance: number, flatDegrees: number, tryTorus = false): AnalyticFit | null {
    const { positions } = this.mesh
    const { normals } = this.topology()
    const plane = fitPlaneTLS(positions, vertices)
    if (!plane) return null
    const planar = (x: number, y: number, z: number) => planeResidual(plane, x, y, z)
    const planarError = rmsOver(positions, vertices, planar)
    const flatLimit = Math.cos(flatDegrees * Math.PI / 180)
    let flat = 0
    for (const t of sample) {
      const at = t * 3
      if (Math.abs(plane.nx * normals[at] + plane.ny * normals[at + 1] + plane.nz * normals[at + 2]) >= flatLimit) flat++
    }
    if (planarError <= tolerance && flat >= sample.length * 0.9) return { kind: 'Plane', rms: planarError, planarError, residual: planar }
    if (vertices.length < 8 || sample.length < 5) return null

    // A cylinder's facet normals stay square to its axis. Checking that first
    // keeps a shallow patch of a sphere from being labelled cylindrical.
    const axis = axisFromNormals(normals, sample)
    const axialLimit = Math.sin(flatDegrees * Math.PI / 180)
    let cylinderError = Infinity
    let cylinderFit: AnalyticFit | null = null
    if (axis) {
      let axialSq = 0
      for (const t of sample) {
        const at = 3 * t
        axialSq += (axis[0] * normals[at] + axis[1] * normals[at + 1] + axis[2] * normals[at + 2]) ** 2
      }
      const guess = axialSq / sample.length <= axialLimit ** 2 && fitCylinderOnAxis(positions, vertices, axis)
      if (guess) {
        const cylinder = refineCylinderGeometric(positions, vertices, guess, 12)
        const residual = (x: number, y: number, z: number) => cylinderResidual(cylinder, x, y, z)
        cylinderError = rmsOver(positions, vertices, residual)
        if (cylinderError <= tolerance && cylinderError < planarError * 0.72) {
          const { px, py, pz, ax, ay, az } = cylinder
          cylinderFit = { kind: 'Cylinder', rms: cylinderError, planarError, residual, axis: { point: [px, py, pz], direction: [ax, ay, az] } }
          if (cylinderError <= tolerance * 0.025) return cylinderFit
        }
      }
    }
    const ball = fitSphereClipped(positions, vertices, 0)
    if (ball && ball.sigma <= tolerance && ball.sigma < planarError * 0.72 && (!cylinderFit || ball.sigma < cylinderError * 0.65)) {
      const { cx, cy, cz, r } = ball.sphere
      return { kind: 'Sphere', rms: ball.sigma, planarError, residual: (x, y, z) => Math.hypot(x - cx, y - cy, z - cz) - r }
    }
    const coneAxis = coneAxisFromNormals(normals, sample)
    const initialCone = coneAxis && fitConeOnAxis(positions, vertices, coneAxis)
    if (initialCone && Math.abs(initialCone.phi) >= Math.PI / 360) {
      const cone = refineConeGeometric(positions, vertices, initialCone, 12)
      const residual = (x: number, y: number, z: number) => coneResidual(cone, x, y, z)
      const error = rmsOver(positions, vertices, residual)
      if (Math.abs(cone.phi) >= Math.PI / 360 && error <= tolerance && error < Math.min(planarError * 0.65, cylinderError * 0.6)) {
        const { px, py, pz, ax, ay, az } = cone
        return { kind: 'Cone', rms: error, planarError, residual, axis: { point: [px, py, pz], direction: [ax, ay, az] } }
      }
    }
    if (cylinderFit || !tryTorus || vertices.length < 24 || planarError < 3 * tolerance) return cylinderFit
    const probe = Uint32Array.from({ length: Math.min(vertices.length, 320) }, (_, i) => vertices[Math.floor(i * Math.max(1, vertices.length / 320))])
    const round = ransacTorus(positions, this.mesh.normals, probe, { iterations: 80 })
    if (!round) return null
    const residual = (x: number, y: number, z: number) => torusResidual(round.torus, x, y, z)
    const error = rmsOver(positions, vertices, residual)
    if (error > tolerance || error >= 0.45 * planarError) return null
    const { spineDeg, tubeDeg } = torusCoverage(round.torus, positions, vertices)
    if (spineDeg < 18 || tubeDeg < 18) return null
    return { kind: 'Torus', ...(hasToroidalArc(round.torus, positions, vertices) ? { profile: 'Arc' } : {}), rms: error, planarError, residual }
  }

  private describe(fit: AnalyticFit | null, sample: RegionSample, flatDegrees: number): RegionShape {
    const { positions, indices } = this.mesh
    if (!fit) return curvedRegionProfile(positions, indices, this.topology().normals, sample.faces, sample.vertices, flatDegrees)
    const profile = fit.profile ?? (fit.axis && hasArcProfile(positions, sample.vertices, fit.axis) ? 'Arc' : undefined)
    return { kind: fit.kind, ...(profile ? { profile } : {}) }
  }

  private criteria(options: RegionOptions) {
    const sensitivity = Math.min(10, Math.max(1, options.sensitivity))
    const roughness = Math.min(10, Math.max(1, options.roughness))
    return {
      tolerance: Math.max(1e-7, this.mesh.bboxDiag * (0.00015 + roughness * roughness * 0.000035) * (1.3 - sensitivity * 0.06)),
      flatDegrees: 4 + roughness * 1.5,
      join: Math.cos((59 - 4 * sensitivity + roughness * 0.6) * Math.PI / 180),
      minimumShare: 0.034 - sensitivity * 0.0028,
    }
  }

  classify(faces: Uint32Array, options: RegionOptions): RegionPatch {
    this.checkFaces(faces)
    const { tolerance, flatDegrees, join } = this.criteria(options)
    const sample = this.sample(faces)
    const fit = this.fit(sample, tolerance, flatDegrees, true)
    const description = this.describe(fit, sample, flatDegrees)
    if (!fit && description.profile && !this.connectedSmoothly(faces, join)) return { faces, kind: 'Freeform' }
    return { faces, ...description }
  }

  private connectedSmoothly(faces: Uint32Array, join: number) {
    const { count, next, normals } = this.topology()
    const available = new Uint8Array(count)
    for (const face of faces) available[face] = 1
    const queue = new Uint32Array(faces.length)
    available[faces[0]] = 0
    queue[0] = faces[0]
    let size = 1
    for (let head = 0; head < size; head++) {
      const a = queue[head] * 3
      for (let e = 0; e < 3; e++) {
        const n = next[a + e]
        if (n < 0 || !available[n]) continue
        const b = n * 3
        if (normals[a] * normals[b] + normals[a + 1] * normals[b + 1] + normals[a + 2] * normals[b + 2] < join) continue
        available[n] = 0
        queue[size++] = n
      }
    }
    return size === faces.length
  }

  /** The picked line defines a plane along the camera's viewing direction.
   *  Keep original triangle IDs and place straddling faces by their centroid. */
  splitByLine(scope: Uint32Array, { point, normal }: RegionCut, options: RegionOptions): RegionPatch[] {
    this.checkFaces(scope)
    const { indices, positions } = this.mesh
    const [nx, ny, nz] = normal
    const offset = 3 * (point[0] * nx + point[1] * ny + point[2] * nz)
    const left: number[] = [], right: number[] = []
    for (const face of scope) {
      let side = -offset
      for (let k = face * 3; k < face * 3 + 3; k++) {
        const at = indices[k] * 3
        side += nx * positions[at] + ny * positions[at + 1] + nz * positions[at + 2]
      }
      const half = side < 0 ? left : right
      half.push(face)
    }
    if (!left.length || !right.length) return []
    return [left, right].map(faces => this.classify(Uint32Array.from(faces), options))
  }

  segment(options: RegionOptions, scope?: Uint32Array): RegionPatch[] {
    if (scope) this.checkFaces(scope)
    const { count, normals, next } = this.topology()
    const { tolerance, flatDegrees, join, minimumShare } = this.criteria(options)
    const labels = new Uint8Array(count)
    if (scope) for (const face of scope) labels[face] = 1
    else labels.fill(1)
    const result: RegionPatch[] = []
    const queue = new Uint32Array(count)
    const walk = (seed: number, available: number, claim: number, limit: number, accepts: (face: number) => boolean) => {
      let size = 1
      labels[seed] = claim
      queue[0] = seed
      for (let head = 0; head < size && size < limit; head++) {
        const at = queue[head] * 3
        for (let e = 0; e < 3 && size < limit; e++) {
          const n = next[at + e]
          if (n < 0 || labels[n] !== available) continue
          const j = n * 3
          if (normals[at] * normals[j] + normals[at + 1] * normals[j + 1] + normals[at + 2] * normals[j + 2] < join || !accepts(n)) continue
          labels[n] = claim
          queue[size++] = n
        }
      }
      return queue.subarray(0, size)
    }
    const any = () => true
    const save = (fit: AnalyticFit | null, sample: RegionSample, faces: Uint32Array) => result.push({ ...this.describe(fit, sample, flatDegrees), faces: faces.slice().sort() })
    const { positions, indices } = this.mesh
    for (let i = 0; i < (scope?.length ?? count); i++) {
      const seed = scope ? scope[i] : i
      if (labels[seed] !== 1) continue
      const component = walk(seed, 1, 2, count, any).slice()
      const wholeSample = this.sample(component)
      const whole = this.fit(wholeSample, tolerance, flatDegrees, true)
      if (whole || component.length < 24) { save(whole, wholeSample, component); continue }
      if (continuousCurve(normals, wholeSample.faces, flatDegrees)) {
        result.push({ kind: 'Freeform', profile: 'Curve', faces: component.sort() })
        continue
      }

      // A smooth join can connect several primitives. Fit local patches and
      // grow them along the mesh while their corners agree with the fit.
      // Sample the component in traversal order so work is bounded on rough scans.
      const step = Math.max(1, Math.floor(component.length / 320))
      const minimumFaces = component.length * minimumShare
      const sampleFaces = Math.min(240, Math.max(36, Math.ceil(Math.sqrt(component.length) / 2)))
      for (let k = 0; k < component.length; k += step) {
        const localSeed = component[k]
        if (labels[localSeed] !== 2) continue
        const local = walk(localSeed, 2, 3, sampleFaces, any)
        for (const face of local) labels[face] = 2
        if (local.length < 12) continue
        const model = this.fit(this.sample(local), tolerance * 0.55, flatDegrees)
        if (!model) continue
        const accepts = (face: number) => {
          for (let e = 0; e < 3; e++) {
            const v = indices[3 * face + e] * 3
            if (!(Math.abs(model.residual(positions[v], positions[v + 1], positions[v + 2])) <= tolerance * 2)) return false
          }
          return true
        }
        if (!accepts(localSeed)) continue
        const grown = walk(localSeed, 2, 3, count, accepts)
        const grownSample = grown.length >= Math.max(24, local.length * 1.2) ? this.sample(grown) : null
        const fit = grownSample && this.fit(grownSample, tolerance, flatDegrees)
        // An arbitrary patch on a sculpted surface can fit nearly any model
        // if it stays small enough. Require meaningful support in a smooth
        // component, unless the fit is close to an exact tessellation.
        const clearCurvature = fit && fit.kind !== 'Plane' && fit.planarError > 8 * tolerance && fit.rms < 0.5 * tolerance
        if (fit && grownSample && (grown.length >= minimumFaces || fit.rms <= tolerance * 0.09 || clearCurvature)) save(fit, grownSample, grown)
        else for (const face of grown) labels[face] = 2
      }
      for (const face of component) {
        if (labels[face] !== 2) continue
        const rest = walk(face, 2, 3, count, any)
        const sample = this.sample(rest)
        save(this.fit(sample, tolerance, flatDegrees, true), sample, rest)
      }
    }
    return result.sort((a, b) => b.faces.length - a.faces.length || a.faces[0] - b.faces[0])
  }

  private checkFaces(faces: Uint32Array) {
    for (const face of faces) if (face >= this.mesh.triangleCount) throw new Error('The selected triangles belong to a different scan.')
  }
}
