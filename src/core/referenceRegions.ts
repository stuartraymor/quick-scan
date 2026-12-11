// SPDX-License-Identifier: AGPL-3.0-only
import { coneAxisFromNormals, coneResidual, fitConeOnAxis, refineConeGeometric } from './fit/cone'
import { axisFromNormals, cylinderResidual, fitCylinderOnAxis, refineCylinderGeometric } from './fit/cylinder'
import { rmsOver } from './fit/linalg'
import { fitPlaneTLS, planeResidual } from './fit/plane'
import { fitSphereClipped } from './fit/sphere'
import { segmentPlanes } from './fit/segment'
import { ransacTorus, torusCoverage, torusResidual } from './fit/torus'
import { continuousCurve, curvedRegionProfile, hasArcProfile, hasToroidalArc, type RegionAxis } from './fit/regionProfiles'
import { buildTriangleGraph, type TriangleGraph } from './geometry/wand'
import { weldIds } from './geometry/weld'
import type { MeshGraph, Plane, Vec3 } from './types'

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

export function regionContainsFace(faces: Uint32Array, face: number): boolean {
  let start = 0, end = faces.length
  while (start < end) {
    const at = start + Math.floor((end - start) / 2)
    if (faces[at] < face) start = at + 1
    else end = at
  }
  return faces[start] === face
}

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

function hasCoarseCurvature(normals: Float32Array, faces: Uint32Array): boolean {
  const directions: number[] = []
  const agreement = Math.cos(8 * Math.PI / 180)
  for (const face of faces) {
    const j = 3 * face
    if (directions.some(k => normals[j] * normals[k] + normals[j + 1] * normals[k + 1] + normals[j + 2] * normals[k + 2] >= agreement)) continue
    directions.push(j)
    if (directions.length === 5) return true
  }
  return false
}

/** Region ownership is per triangle. Adjacent regions can share edge vertices. */
export class RegionClassifier {
  private graph: TriangleGraph | null = null
  private readonly vertexSeen: Uint32Array
  private sampleNumber = 0
  private areas: Float32Array | null = null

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

  private faceAreas(): Float32Array {
    if (this.areas) return this.areas
    const { indices, positions, triangleCount } = this.mesh
    return this.areas = Float32Array.from({ length: triangleCount }, (_, face) => {
      const a = indices[3 * face] * 3, b = indices[3 * face + 1] * 3, c = indices[3 * face + 2] * 3
      const ux = positions[b] - positions[a], uy = positions[b + 1] - positions[a + 1], uz = positions[b + 2] - positions[a + 2]
      const vx = positions[c] - positions[a], vy = positions[c + 1] - positions[a + 1], vz = positions[c + 2] - positions[a + 2]
      return Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2
    })
  }

  private plane({ faces, vertices }: RegionSample, tolerance: number, flatDegrees: number) {
    const { positions } = this.mesh
    const { normals } = this.topology()
    const plane = fitPlaneTLS(positions, vertices)
    if (!plane) return null
    const residual = (x: number, y: number, z: number) => planeResidual(plane, x, y, z)
    const rms = rmsOver(positions, vertices, residual)
    // Facet normals amplify positional noise on small triangles. The plane
    // still has to fit the vertices within the scan's distance tolerance.
    const flatLimit = Math.cos((flatDegrees + 8) * Math.PI / 180)
    const areas = this.faceAreas()
    let flat = 0, area = 0
    for (const t of faces) {
      const at = t * 3
      area += areas[t]
      if (Math.abs(plane.nx * normals[at] + plane.ny * normals[at + 1] + plane.nz * normals[at + 2]) >= flatLimit) flat += areas[t]
    }
    const fit: AnalyticFit | null = rms <= tolerance && flat >= area * 0.8 ? { kind: 'Plane', rms, planarError: rms, residual } : null
    return { plane, rms, fit }
  }

  private fit(input: RegionSample, tolerance: number, flatDegrees: number, tryTorus = false, planeTolerance = tolerance * 2): AnalyticFit | null {
    const { positions } = this.mesh
    const { normals } = this.topology()
    const { faces: sample, vertices } = input
    const flat = this.plane(input, planeTolerance, flatDegrees)
    if (!flat) return null
    if (flat.fit) return flat.fit
    const planarError = flat.rms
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
        const nearlyFlat = planarError <= planeTolerance * 2
        const curvatureIsClear = cylinderError < planarError * (nearlyFlat ? 0.35 : 0.56)
        if (cylinderError <= tolerance && curvatureIsClear && (!nearlyFlat || cylinder.r <= this.mesh.bboxDiag)) {
          const { px, py, pz, ax, ay, az } = cylinder
          cylinderFit = { kind: 'Cylinder', rms: cylinderError, planarError, residual, axis: { point: [px, py, pz], direction: [ax, ay, az] } }
          if (cylinderError <= tolerance * 0.025) return cylinderFit
        }
      }
    }
    const ball = fitSphereClipped(positions, vertices, 0)
    const sphere = ball && ball.sigma <= tolerance && ball.sigma < planarError * 0.72 &&
      (!cylinderFit || ball.sigma < cylinderError * 0.65) ? ball : null
    const coneAxis = coneAxisFromNormals(normals, sample)
    const initialCone = coneAxis && fitConeOnAxis(positions, vertices, coneAxis)
    if (initialCone && Math.abs(initialCone.phi) >= Math.PI / 360) {
      const cone = refineConeGeometric(positions, vertices, initialCone, 12)
      const residual = (x: number, y: number, z: number) => coneResidual(cone, x, y, z)
      const error = rmsOver(positions, vertices, residual)
      // A two-ring bevel can place every vertex on a sphere. Its facets
      // still form a straight taper, which takes precedence for equal fits.
      const agreesWithTaper = !sphere || error <= sphere.sigma + tolerance * 0.002
      if (agreesWithTaper && Math.abs(cone.phi) >= Math.PI / 360 && error <= tolerance && error < Math.min(planarError * 0.65, cylinderError * 0.6)) {
        const { px, py, pz, ax, ay, az } = cone
        return { kind: 'Cone', rms: error, planarError, residual, axis: { point: [px, py, pz], direction: [ax, ay, az] } }
      }
    }
    if (sphere) {
      const { cx, cy, cz, r } = sphere.sphere
      return { kind: 'Sphere', rms: sphere.sigma, planarError, residual: (x, y, z) => Math.hypot(x - cx, y - cy, z - cz) - r }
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
    const creaseDegrees = 59 - 4 * sensitivity + roughness * (0.6 + Math.max(0, sensitivity - 5) * 0.36)
    return {
      tolerance: Math.max(1e-7, this.mesh.bboxDiag * (0.00015 + roughness * roughness * 0.000035) * (1.3 - sensitivity * 0.06)),
      flatDegrees: 6 + roughness * 2,
      planeTolerance: Math.max(1e-7, this.mesh.bboxDiag * (0.00025 + roughness * roughness * 0.000085) * (1.15 - sensitivity * 0.035)),
      join: Math.cos(creaseDegrees * Math.PI / 180),
      minimumShare: 0.034 - sensitivity * 0.0028,
    }
  }

  classify(faces: Uint32Array, options: RegionOptions): RegionPatch {
    this.checkFaces(faces)
    const { tolerance, flatDegrees, join, planeTolerance } = this.criteria(options)
    const sample = this.sample(faces)
    const fit = this.fit(sample, tolerance, flatDegrees, true, planeTolerance)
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
    const { tolerance, flatDegrees, join, minimumShare, planeTolerance } = this.criteria(options)
    const labels = new Uint8Array(count)
    if (scope) for (const face of scope) labels[face] = 1
    else labels.fill(1)
    const result: RegionPatch[] = []
    const edgeFragments = new Set<RegionPatch>()
    const queue = new Uint32Array(count)
    const walk = (seed: number, available: number, claim: number, limit: number, accepts: (face: number) => boolean, edgeLimit = join) => {
      let size = 1
      labels[seed] = claim
      queue[0] = seed
      for (let head = 0; head < size && size < limit; head++) {
        const at = queue[head] * 3
        for (let e = 0; e < 3 && size < limit; e++) {
          const n = next[at + e]
          if (n < 0 || labels[n] !== available) continue
          const j = n * 3
          if (normals[at] * normals[j] + normals[at + 1] * normals[j + 1] + normals[at + 2] * normals[j + 2] < edgeLimit || !accepts(n)) continue
          labels[n] = claim
          queue[size++] = n
        }
      }
      return queue.subarray(0, size)
    }
    const any = () => true
    const save = (fit: AnalyticFit | null, sample: RegionSample, faces: Uint32Array) => {
      const patch = { ...this.describe(fit, sample, flatDegrees), faces: faces.slice().sort() }
      result.push(patch)
      return patch
    }
    const { positions, indices } = this.mesh
    let planarCores: ReturnType<RegionClassifier['planarCores']> | undefined

    // High sensitivity can cut a clean, coarse cylinder at every tessellation
    // edge. Test moderate-angle components first, requiring several normal
    // directions and an accurate curved fit before bypassing the crease limit.
    const roundJoin = Math.cos(32 * Math.PI / 180)
    if (join > roundJoin) {
      const seeds = scope ?? labels
      for (let i = 0; i < seeds.length; i++) {
        const seed = scope ? scope[i] : i
        if (labels[seed] !== 1) continue
        const component = walk(seed, 1, 4, count, any, roundJoin)
        if (component.length < 12) continue
        const sample = this.sample(component)
        if (!hasCoarseCurvature(normals, sample.faces)) continue
        const fit = this.fit(sample, tolerance * 0.06, flatDegrees, false, planeTolerance)
        if (!fit || fit.kind === 'Plane') continue
        save(fit, sample, component)
        for (const face of component) labels[face] = 3
      }
      for (let i = 0; i < seeds.length; i++) {
        const face = scope ? scope[i] : i
        if (labels[face] === 4) labels[face] = 1
      }
    }

    for (let i = 0; i < (scope?.length ?? count); i++) {
      const seed = scope ? scope[i] : i
      if (labels[seed] !== 1) continue
      const component = walk(seed, 1, 2, count, any).slice()
      const wholeSample = this.sample(component)
      const whole = this.fit(wholeSample, tolerance, flatDegrees, true, planeTolerance)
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
      const fitsCorners = (fit: AnalyticFit, maxError: number, face: number) => {
        for (let e = 0; e < 3; e++) {
          const v = indices[3 * face + e] * 3
          if (!(Math.abs(fit.residual(positions[v], positions[v + 1], positions[v + 2])) <= maxError)) return false
        }
        return true
      }
      // Give planar faces first claim. A shallow cylinder can fit a noisy
      // fragment well enough locally and otherwise steal the rest of a plane.
      const planeSampleSize = Math.min(200, Math.max(32, Math.ceil(Math.sqrt(component.length))))
      const planeNormalLimit = Math.cos((flatDegrees + 14) * Math.PI / 180)
      const growPlane = (seed: number, candidate: ReturnType<RegionClassifier['plane']>, maxError = planeTolerance * 2.8, insideCore: (face: number) => boolean = any) => {
        if (!candidate?.fit) return null
        const { fit, plane } = candidate
        const accepts = (face: number) => {
          const j = face * 3
          const agreement = Math.abs(plane.nx * normals[j] + plane.ny * normals[j + 1] + plane.nz * normals[j + 2])
          return insideCore(face) && agreement >= planeNormalLimit && fitsCorners(fit, maxError, face)
        }
        return accepts(seed) ? walk(seed, 2, 3, count, accepts) : null
      }
      // Recover the broad flat interiors first on densely tessellated scans.
      // A locally tilted seed can otherwise claim several strips of one face
      // before growth reaches the flatter part of the same surface.
      let planesFromCores = 0, facesFromCores = 0
      if (!scope && component.length >= 12000) {
        planarCores ??= this.planarCores(planeTolerance, flatDegrees, options.sensitivity)
        const { models, vertexCore } = planarCores
        const seedsByCore = new Map<number, number[]>()
        const coreOf = (face: number) => {
          const at = 3 * face
          const first = vertexCore[indices[at]], second = vertexCore[indices[at + 1]], third = vertexCore[indices[at + 2]]
          if (first === second || first === third) return first
          return second === third ? second : 0
        }
        for (const face of component) {
          const id = coreOf(face)
          if (!id) continue
          const seeds = seedsByCore.get(id)
          if (seeds) seeds.push(face)
          else seedsByCore.set(id, [face])
        }
        for (const [index, model] of models.entries()) {
          const seeds = seedsByCore.get(index + 1)
          if (!model || !seeds || seeds.length < 24) continue
          const seed = seeds.find(face => labels[face] === 2)
          if (seed === undefined) continue
          const insideCore = (face: number) => {
            const id = coreOf(face)
            return id === 0 || id === index + 1
          }
          const grown = growPlane(seed, model, Math.max(planeTolerance * 2.15, model.rms * 4), insideCore)
          if (!grown) continue
          const sample = grown.length >= 24 ? this.sample(grown) : null
          const fit = sample && this.plane(sample, planeTolerance, flatDegrees)?.fit
          if (fit && sample) {
            save(fit, sample, grown)
            planesFromCores++
            facesFromCores += grown.length
          } else for (const face of grown) labels[face] = 2
        }
      }

      const usedPlanarCores = planesFromCores >= 3 && facesFromCores >= component.length * 0.2
      for (let k = 0; !usedPlanarCores && k < component.length; k += step) {
        const seed = component[k]
        if (labels[seed] !== 2) continue
        const local = walk(seed, 2, 3, planeSampleSize, any)
        for (const face of local) labels[face] = 2
        if (local.length < 12) continue
        const grown = growPlane(seed, this.plane(this.sample(local), planeTolerance, flatDegrees))
        if (!grown) continue
        const sample = grown.length >= Math.max(planeSampleSize * 1.5, minimumFaces) ? this.sample(grown) : null
        const refined = sample && this.plane(sample, planeTolerance, flatDegrees)
        if (!refined?.fit || !sample) {
          for (const face of grown) labels[face] = 2
          continue
        }
        // A local seed can tilt slightly on a scan. Re-grow from the fitted
        // plane across the whole patch before claiming its boundary.
        const prior = grown.slice()
        for (const face of prior) labels[face] = 2
        const expanded = growPlane(seed, refined)
        const expandedSample = expanded && expanded.length > prior.length ? this.sample(expanded) : null
        const final = expandedSample && this.plane(expandedSample, planeTolerance, flatDegrees)?.fit
        if (final && expandedSample && expanded) {
          save(final, expandedSample, expanded)
        } else {
          if (expanded) for (const face of expanded) labels[face] = 2
          for (const face of prior) labels[face] = 3
          save(refined.fit, sample, prior)
        }
      }
      for (let k = 0; k < component.length; k += step) {
        const localSeed = component[k]
        if (labels[localSeed] !== 2) continue
        const local = walk(localSeed, 2, 3, sampleFaces, any)
        for (const face of local) labels[face] = 2
        if (local.length < 12) continue
        const model = this.fit(this.sample(local), tolerance * 0.55, flatDegrees, false, planeTolerance * 0.6)
        if (!model || (usedPlanarCores && model.kind === 'Plane')) continue
        const maxError = model.kind === 'Plane' ? planeTolerance * 2 : tolerance * 2
        const accepts = (face: number) => fitsCorners(model, maxError, face)
        if (!accepts(localSeed)) continue
        const grown = walk(localSeed, 2, 3, count, accepts)
        const grownSample = grown.length >= Math.max(24, local.length * 1.2) ? this.sample(grown) : null
        const fit = grownSample && this.fit(grownSample, tolerance, flatDegrees, false, planeTolerance)
        // An arbitrary patch on a sculpted surface can fit nearly any model
        // if it stays small enough. Require meaningful support in a smooth
        // component, unless the fit is close to an exact tessellation.
        const clearCurvature = fit && fit.kind !== 'Plane' && fit.planarError > 8 * tolerance && fit.rms < 0.5 * tolerance
        if (fit && grownSample && (!usedPlanarCores || fit.kind !== 'Plane') && (grown.length >= minimumFaces || fit.rms <= tolerance * 0.09 || clearCurvature)) save(fit, grownSample, grown)
        else for (const face of grown) labels[face] = 2
      }
      for (const face of component) {
        if (labels[face] !== 2) continue
        const rest = walk(face, 2, 3, count, any)
        const sample = this.sample(rest)
        const fit = this.fit(sample, tolerance, flatDegrees, true)
        const patch = save(fit, sample, rest)
        if (usedPlanarCores && (!fit || fit.rms > planeTolerance * 0.1)) edgeFragments.add(patch)
      }
    }
    return this.absorbFragments(result, options, Boolean(scope), edgeFragments).sort((a, b) => b.faces.length - a.faces.length || a.faces[0] - b.faces[0])
  }

  private planarCores(tolerance: number, flatDegrees: number, sensitivity: number) {
    const { regions, vertices, offsets } = segmentPlanes(this.mesh, {
      minArea: this.mesh.bboxDiag ** 2 * (0.0045 - 0.0003 * Math.min(10, Math.max(1, sensitivity))),
      maxRms: tolerance,
      maxDeg: flatDegrees + 8,
    })
    const vertexCore = new Uint32Array(this.mesh.vertexCount)
    const models = regions.map((region, index) => {
      if (region.curved || (region.curve && region.curve.sagitta > 2.1 * tolerance)) {
        return null
      }
      const [nx, ny, nz] = region.normal
      const d = nx * region.point[0] + ny * region.point[1] + nz * region.point[2]
      const plane = { nx, ny, nz, d }
      for (const vertex of vertices.subarray(offsets[index], offsets[index + 1])) vertexCore[vertex] = index + 1
      const fit: AnalyticFit = {
        kind: 'Plane', rms: region.sigma, planarError: region.sigma,
        residual: (x, y, z) => planeResidual(plane, x, y, z),
      }
      return { plane, rms: region.sigma, fit }
    })
    return { models, vertexCore }
  }

  /** Attach scan specks to an adjoining patch across their strongest shared
   *  boundary. Disconnected specks retain their original faces as Freeform. */
  private absorbFragments(patches: RegionPatch[], options: RegionOptions, preserveIslands: boolean, edgeFragments: ReadonlySet<RegionPatch>): RegionPatch[] {
    if (patches.length < 2) return patches
    const { count, next, normals } = this.topology()
    const { sensitivity, roughness } = options
    const { planeTolerance } = this.criteria(options)
    const { positions } = this.mesh
    const areas = this.faceAreas()
    const patchAreas = patches.map(patch => patch.faces.reduce((area, face) => area + areas[face], 0))
    const totalArea = patchAreas.reduce((a, b) => a + b, 0)
    const minimumArea = totalArea * (0.00028 + 0.000025 * Math.min(10, Math.max(1, roughness)) - 0.000022 * Math.min(10, Math.max(1, sensitivity)))
    const owner = new Int32Array(count).fill(-1)
    for (let i = 0; i < patches.length; i++) for (const face of patches[i].faces) owner[face] = i
    // Growing the confirmed planes leaves strips around their rounded edges.
    // Use physical area to keep those strips from showing up as tiny planes.
    const detailArea = this.mesh.bboxDiag ** 2 * (0.0034 - 0.00024 * Math.min(10, Math.max(1, sensitivity)))
    const destinations = patches.map((patch, i) => {
      const sliver = patch.faces.length < 20 && patchAreas[i] < totalArea * 0.0009
      const minimum = edgeFragments.has(patch) ? Math.max(minimumArea, detailArea) : minimumArea
      return patchAreas[i] >= minimum && !sliver ? i : -1
    })
    const fragments = destinations.flatMap((id, i) => id < 0 ? [i] : [])
    if (!fragments.length) return patches
    const borders = fragments.map(i => {
      const weights = new Map<number, number>()
      for (const face of patches[i].faces) {
        const a = 3 * face
        for (let e = 0; e < 3; e++) {
          const neighbor = next[a + e]
          if (neighbor < 0 || owner[neighbor] < 0 || owner[neighbor] === i) continue
          const b = 3 * neighbor
          const agreement = normals[a] * normals[b] + normals[a + 1] * normals[b + 1] + normals[a + 2] * normals[b + 2]
          const target = owner[neighbor]
          weights.set(target, (weights.get(target) ?? 0) + 0.06 + Math.max(0, agreement) ** 4)
        }
      }
      return weights
    })
    const planes = new Map<number, Plane | null>()
    const planeOf = (target: number) => {
      if (patches[target].kind !== 'Plane') return null
      if (!planes.has(target)) planes.set(target, fitPlaneTLS(positions, this.sample(patches[target].faces).vertices))
      return planes.get(target)
    }
    // Resolve outward from supported surfaces so a chain of specks can be
    // joined to the same surface even when it has no direct contact with it.
    let pending = fragments.map((id, i) => ({ id, border: borders[i] }))
    while (pending.length) {
      const attached: [number, number][] = []
      const remaining = pending.filter(({ id, border }) => {
        let best = -1, score = 0
        let vertices: number[] | undefined
        for (const [neighbor, weight] of border) {
          const target = destinations[neighbor]
          if (target < 0) continue
          let match = weight
          const alongPlane = edgeFragments.has(patches[id])
          const plane = (alongPlane || border.size > 1) && planeOf(target)
          if (plane) {
            vertices ??= this.sample(patches[id].faces).vertices
            const error = rmsOver(positions, vertices, (x, y, z) => planeResidual(plane, x, y, z))
            if (alongPlane && error > 2.8 * planeTolerance) continue
            match /= 1 + (error / (2 * planeTolerance)) ** 2
          }
          if (match < score || (match === score && patchAreas[target] <= patchAreas[best])) continue
          best = target
          score = match
        }
        if (best === -1) return true
        attached.push([id, best])
        return false
      })
      if (!attached.length) break
      for (const [id, target] of attached) destinations[id] = target
      pending = remaining
    }
    const additions = new Map<number, Uint32Array[]>()
    for (const [index, i] of fragments.entries()) {
      const target = destinations[i]
      const patch = patches[i]
      // A detailed detached analytic surface is real geometry even when its
      // area is tiny compared with the rest of the scan.
      const detachedSurface = borders[index].size === 0 && patch.faces.length >= 24 &&
        patch.kind !== 'Freeform' && patch.kind !== 'Revolution'
      if (target === -1 && (preserveIslands || detachedSurface)) { destinations[i] = i; continue }
      const list = additions.get(target) ?? []
      list.push(patches[i].faces)
      additions.set(target, list)
    }
    const merge = (parts: readonly Uint32Array[]) => {
      const faces = new Uint32Array(parts.reduce((size, part) => size + part.length, 0))
      let offset = 0
      for (const part of parts) { faces.set(part, offset); offset += part.length }
      return faces.sort()
    }
    const result = patches.flatMap((patch, i) => destinations[i] === i ? [{ ...patch, faces: additions.has(i) ? merge([patch.faces, ...additions.get(i)!]) : patch.faces }] : [])
    const orphaned = additions.get(-1)
    if (orphaned) result.push({ kind: 'Freeform', faces: merge(orphaned) })
    return result
  }

  private checkFaces(faces: Uint32Array) {
    for (const face of faces) if (face >= this.mesh.triangleCount) throw new Error('The selected triangles belong to a different scan.')
  }
}
