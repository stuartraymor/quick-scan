// SPDX-License-Identifier: AGPL-3.0-only
import { pathStation } from '../elements/construct'
import { boundsOf } from '../geometry/bounds'
import type { FlatFit, Vec2 } from '../flat/types'
import type { Vec3 } from '../types'
import { boxOnSheet, sectionFrameAlong, type CutAxis, type SectionFrame } from './frame'
import { reconstructSection } from './reconstruct'
import { fitSectionCircle } from './sectionCircle'
export { periodicSectionSpline, reconstructSection } from './reconstruct'
import { projectCut, sliceMesh, type SectionCut } from './slice'

export type SectionDirection = 'both' | 'positive' | 'negative'
export interface MultipleSectionSettings {
  offset: number
  spacing: number
  direction: SectionDirection
  throughSelection: boolean
  closeCurves: boolean
  cloudCapture: number
  reconstruction: 'none' | 'approximate' | 'points' | 'circle'
  tolerance: number
  pointCount: number
}

export const defaultMultipleSectionSettings: MultipleSectionSettings = {
  offset: 0, spacing: 10, direction: 'both', throughSelection: false, closeCurves: false,
  cloudCapture: 10, reconstruction: 'none', tolerance: 0.05, pointCount: 10,
}

export function sectionOffsets(offset: number, spacing: number, direction: SectionDirection, lo: number, hi: number, max = 500): number[] {
  if (![offset, spacing, lo, hi].every(Number.isFinite) || lo > hi) return []
  if (spacing <= 0) return [offset]
  const first = Math.max(direction === 'positive' ? 0 : -Infinity, Math.ceil((lo - offset) / spacing - 1e-11))
  const last = Math.min(direction === 'negative' ? 0 : Infinity, Math.floor((hi - offset) / spacing + 1e-11))
  if (!Number.isSafeInteger(first) || !Number.isSafeInteger(last)) throw new Error('Spacing is too small for this extent.')
  const count = Math.max(0, Math.min(max, last - first + 1))
  return Array.from({ length: count }, (_, i) => offset + (first + i) * spacing)
}

export interface SectionStation { frame: SectionFrame; offset: number }

/** Guide carriers are the same serialized lines, arcs and splines accepted by Plane Along Path. */
export function sectionStackFrames(axis: CutAxis, bounds: { min: Vec3; max: Vec3 }, settings: MultipleSectionSettings, guide?: number[]): SectionStation[] {
  if (!Number.isFinite(settings.offset) || !Number.isFinite(settings.spacing) || settings.spacing <= 0) {
    throw new Error('Enter a finite offset and a positive spacing.')
  }
  const base = sectionFrameAlong(axis, 0)
  if (!base) throw new Error('The starting plane has no direction.')
  const carrier = guide?.slice(2)
  const extent = boxOnSheet(base, bounds)
  const lo = carrier ? 0 : extent.min[2]
  const hi = carrier ? pathStation([0, 0, ...carrier]).length : extent.max[2]
  const offsets = sectionOffsets(settings.offset, settings.spacing, settings.direction, lo, hi, 501)
  if (offsets.length > 500) throw new Error('This spacing produces more than 500 sections. Increase the spacing.')
  return offsets.map(offset => {
    if (!carrier) return { frame: sectionFrameAlong(axis, offset)!, offset }
    const station = pathStation([Math.min(hi, Math.max(0, offset)), 0, ...carrier])
    return { frame: sectionFrameAlong({ origin: station.point, dir: station.tangent }, 0)!, offset }
  })
}

/** Triangle IDs correspond to the original scan. Keep the original welded vertex indices. */
export function selectSectionTriangles(indices: Uint32Array, faceIds: ArrayLike<number>): Uint32Array {
  const selected = new Uint32Array(faceIds.length * 3)
  const seen = new Set<number>()
  let written = 0
  for (let i = 0; i < faceIds.length; i++) {
    const id = faceIds[i]
    if (!Number.isInteger(id) || id < 0 || id * 3 + 2 >= indices.length || seen.has(id)) continue
    seen.add(id)
    selected.set(indices.subarray(id * 3, id * 3 + 3), written)
    written += 3
  }
  return selected.subarray(0, written)
}

function closeSectionChains(cut: SectionCut): SectionCut {
  const add = Array.from(cut.offsets.slice(1), (end, c) => {
    const first = cut.offsets[c], last = end - 1
    return Number(last - first >= 2 && [0, 1, 2].some(k => cut.points[first * 3 + k] !== cut.points[last * 3 + k]))
  })
  const extra = add.reduce((sum, n) => sum + n, 0)
  if (!extra) return cut
  const offsets = new Uint32Array(cut.offsets.length)
  for (let c = 0; c < add.length; c++) offsets[c + 1] = offsets[c] + cut.offsets[c + 1] - cut.offsets[c] + add[c]
  const expand = (source: Float32Array) => {
    const out = new Float32Array(source.length + 3 * extra)
    for (let c = 0; c < add.length; c++) {
      const start = cut.offsets[c] * 3, end = cut.offsets[c + 1] * 3
      out.set(source.subarray(start, end), offsets[c] * 3)
      if (add[c]) out.set(source.subarray(start, start + 3), (offsets[c + 1] - 1) * 3)
    }
    return out
  }
  return { points: expand(cut.points), offsets, normals: cut.normals && expand(cut.normals) }
}

/** Order the scan samples by ten levels of its spatial octree. A symmetric
 * cloud can have several equally good circle supports, so traversal order
 * matters even when the coordinates in the captured slab are identical. */
export function sectionCloudOrder(positions: Float32Array, bounds: { min: Vec3; max: Vec3 } = boundsOf(positions)): Uint32Array {
  const { min, max } = bounds
  const side = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2])
  const half = side / 2
  const center = min.map((lo, axis) => Math.fround((lo + max[axis]) / 2 - half) + half)
  const count = positions.length / 3, keys = new Uint32Array(count), order = new Uint32Array(count)
  for (let i = 0; i < count; i++) {
    const x = positions[3 * i], y = positions[3 * i + 1], z = positions[3 * i + 2]
    let cx = center[0], cy = center[1], cz = center[2], shift = half, key = 0
    for (let depth = 0; depth < 10; depth++) {
      const lowerX = x <= cx, lowerY = y <= cy, lowerZ = z <= cz
      key = key * 8 + Number(lowerX) + 2 * Number(lowerY) + 4 * Number(lowerZ)
      shift /= 2
      cx += lowerX ? -shift : shift
      cy += lowerY ? -shift : shift
      cz += lowerZ ? -shift : shift
    }
    keys[i] = key
    order[i] = i
  }
  return order.sort((a, b) => keys[a] - keys[b])
}

function projectCloud(positions: Float32Array, frame: SectionFrame, capture: number, order?: Uint32Array): SectionCut {
  if (!Number.isFinite(capture) || capture <= 0) throw new Error('Enter a positive cloud capture distance.')
  const [nx, ny, nz] = frame.normal, [ox, oy, oz] = frame.origin
  const points: number[] = []
  for (let j = 0; j < positions.length / 3; j++) {
    const i = (order ? order[j] : j) * 3
    const x = positions[i], y = positions[i + 1], z = positions[i + 2]
    const offset = (x - ox) * nx + (y - oy) * ny + (z - oz) * nz
    if (Math.abs(offset) <= capture) points.push(x - nx * offset, y - ny * offset, z - nz * offset)
  }
  return { points: Float32Array.from(points), offsets: Uint32Array.from(points.length ? [0, points.length / 3] : [0]) }
}

export function buildSectionStation(positions: Float32Array, indices: Uint32Array, frame: SectionFrame, settings: MultipleSectionSettings, isCloud = false, cloudOrder?: Uint32Array): { cut: SectionCut; curves: FlatFit[] } {
  if (isCloud) {
    const order = settings.reconstruction === 'circle' ? cloudOrder ?? sectionCloudOrder(positions) : undefined
    const cut = projectCloud(positions, frame, settings.cloudCapture, order)
    if (settings.reconstruction !== 'circle') return { cut, curves: [] }
    // Several cloud returns at different depths can share a projected point.
    // Each return contributes one observation to the fit.
    const flat = projectCut(cut, frame).points
    const samples = Array.from({ length: flat.length / 2 }, (_, i): Vec2 => [flat[i * 2], flat[i * 2 + 1]])
    const fit = fitSectionCircle(samples)
    return { cut, curves: fit ? [fit] : [] }
  }
  const raw = sliceMesh(positions, indices, frame.origin, frame.normal, { approximationFrame: settings.reconstruction === 'approximate' ? frame : undefined })
  // The native raw preview keeps the measured ends. Closing is applied
  // when a freeform reconstruction is previewed and saved with its data.
  const fitted = settings.reconstruction === 'points' || settings.reconstruction === 'approximate'
  const cut = settings.closeCurves && fitted ? closeSectionChains(raw) : raw
  return { cut, curves: reconstructSection(cut, frame, settings, raw) }
}
