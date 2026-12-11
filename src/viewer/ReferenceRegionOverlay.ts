// SPDX-License-Identifier: AGPL-3.0-only
import * as THREE from 'three'
import { LineMaterial } from 'three/addons/lines/LineMaterial.js'
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js'
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js'
import { weldIds } from '../core/geometry/weld'
import type { ReferenceRegion } from '../core/referenceRegions'

interface DrawnRegion {
  region: ReferenceRegion
  start: number
  count: number
}

function regionBoundary(
  source: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
  indices: ArrayLike<number>,
  faces: Uint32Array,
  drawn: (face: number) => boolean,
  vertexKey: (vertex: number) => number,
  view?: THREE.Vector3,
): Float32Array {
  const edges = new Map<number, number>()
  const silhouette: number[] = []
  for (const face of faces) {
    if (!drawn(face)) continue
    let facing = 1
    if (view) {
      const a = indices[3 * face], b = indices[3 * face + 1], c = indices[3 * face + 2]
      const ux = source.getX(b) - source.getX(a), uy = source.getY(b) - source.getY(a), uz = source.getZ(b) - source.getZ(a)
      const vx = source.getX(c) - source.getX(a), vy = source.getY(c) - source.getY(a), vz = source.getZ(c) - source.getZ(a)
      const projected = view.x * (uy * vz - uz * vy) + view.y * (uz * vx - ux * vz) + view.z * (ux * vy - uy * vx)
      if (projected < 0) facing = -1
    }
    for (let corner = 0; corner < 3; corner++) {
      const a = indices[3 * face + corner]
      const b = indices[3 * face + (corner + 1) % 3]
      const first = vertexKey(a), second = vertexKey(b)
      if (first === second) continue
      const edge = Math.min(first, second) * source.count + Math.max(first, second)
      const previous = edges.get(edge)
      // The winding direction makes the face comparison insensitive to a
      // flipped triangle. A silhouette edge has a face turned each way.
      const direction = (first < second ? 1 : -1) * facing
      const ends = a * source.count + b + 1
      if (previous === undefined) edges.set(edge, direction * ends)
      else {
        edges.delete(edge)
        if (view && Math.sign(previous) === direction) silhouette.push(ends)
      }
    }
  }
  const boundary = new Float32Array((edges.size + silhouette.length) * 6)
  let offset = 0
  const writeEdge = (edge: number) => {
    const ends = Math.abs(edge) - 1
    const a = Math.floor(ends / source.count), b = ends % source.count
    boundary[offset++] = source.getX(a)
    boundary[offset++] = source.getY(a)
    boundary[offset++] = source.getZ(a)
    boundary[offset++] = source.getX(b)
    boundary[offset++] = source.getY(b)
    boundary[offset++] = source.getZ(b)
  }
  for (const edge of edges.values()) writeEdge(edge)
  for (const edge of silhouette) writeEdge(edge)
  return boundary
}

/** Draw per-face colours so adjacent patches keep a crisp shared edge. */
export class ReferenceRegionOverlay {
  private readonly mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, opacity: 0.57, depthWrite: false,
    side: THREE.DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  }))
  private readonly outline = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({
    color: '#79deff', depthWrite: false, transparent: true, opacity: 0.95,
  }))
  private readonly hover = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({
    color: '#88e7ff', transparent: true, opacity: 0.44, depthWrite: false,
    side: THREE.DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
  }))
  private readonly hoverBorder = new LineSegments2(new LineSegmentsGeometry(), new LineMaterial({
    linewidth: 3, transparent: true, depthWrite: false, toneMapped: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
  }))
  private readonly ranges = new Map<number, DrawnRegion>()
  private readonly welded = new WeakMap<THREE.BufferAttribute, Int32Array>()
  private boundaryFor: ((region: ReferenceRegion, view?: THREE.Vector3) => Float32Array) | null = null
  private hoveredRegion: DrawnRegion | undefined
  private borderedRegion: number | null = null
  private readonly borderDirection = new THREE.Vector3()
  private readonly localDirection = new THREE.Vector3()
  private readonly inverseScan = new THREE.Matrix4()
  readonly anchors = new Map<number, [number, number, number]>()

  constructor() {
    this.mesh.renderOrder = 1
    this.mesh.visible = false
    this.outline.renderOrder = 3
    this.outline.visible = false
    this.hover.renderOrder = 2
    this.hover.visible = false
    this.hover.frustumCulled = false
    this.hover.raycast = () => {}
    this.hoverBorder.renderOrder = 4
    this.hoverBorder.visible = false
    this.hoverBorder.raycast = () => {}
  }

  draw(scan: THREE.Mesh, indices: ArrayLike<number>, regions: readonly ReferenceRegion[], selected: readonly number[], hidden: Uint8Array | null, planes: THREE.Plane[] | null, canonicalVertex: (id: number) => number, focusOnly: boolean) {
    const source = scan.geometry.getAttribute('position')
    const selection = new Set(selected)
    const shown = regions.filter(region => region.visible && (!focusOnly || selection.has(region.id)))
    const drawn = (face: number) => face < indices.length / 3 && !hidden?.[face]
    let count = 0
    for (const region of shown) for (const face of region.faces) if (drawn(face)) count++
    this.clearHoverGeometry()
    this.mesh.geometry.dispose()
    this.outline.geometry.dispose()
    const geometry = this.mesh.geometry = new THREE.BufferGeometry()
    this.outline.geometry = new THREE.BufferGeometry()
    this.outline.visible = false
    this.anchors.clear()
    this.mesh.visible = count > 0
    if (!count) return
    this.boundaryFor = (region, view) => {
      let welded: Int32Array | undefined
      if (source instanceof THREE.BufferAttribute && source.array instanceof Float32Array) {
        welded = this.welded.get(source)
        if (!welded) {
          welded = weldIds(source.array).id
          this.welded.set(source, welded)
        }
      }
      return regionBoundary(source, indices, region.faces, drawn, vertex => welded?.[canonicalVertex(vertex)] ?? canonicalVertex(vertex), view)
    }
    const positions = new Float32Array(count * 9)
    const colors = new Uint8Array(count * 9)
    const accent = new THREE.Color('#79deff')
    const selectedBoundaries: Float32Array[] = []
    const centre = (face: number): [number, number, number] => {
      const a = indices[3 * face], b = indices[3 * face + 1], c = indices[3 * face + 2]
      return [(source.getX(a) + source.getX(b) + source.getX(c)) / 3,
        (source.getY(a) + source.getY(b) + source.getY(c)) / 3,
        (source.getZ(a) + source.getZ(b) + source.getZ(c)) / 3]
    }
    let offset = 0
    for (const region of shown) {
      const start = offset / 3
      const color = new THREE.Color(region.color)
      const focused = selection.has(region.id)
      const boundary = focused ? this.boundaryFor(region) : undefined
      if (focused) {
        color.lerp(accent, 0.6)
        if (boundary) selectedBoundaries.push(boundary)
        let x = 0, y = 0, z = 0, total = 0
        for (const face of region.faces) {
          if (!drawn(face)) continue
          const p = centre(face)
          x += p[0]; y += p[1]; z += p[2]; total++
        }
        if (total) {
          x /= total; y /= total; z /= total
          let nearest = Infinity
          for (const face of region.faces) {
            if (!drawn(face)) continue
            const p = centre(face)
            const dist = (p[0] - x) ** 2 + (p[1] - y) ** 2 + (p[2] - z) ** 2
            if (dist < nearest) { nearest = dist; this.anchors.set(region.id, p) }
          }
        }
      }
      const r = Math.round(255 * color.r), g = Math.round(255 * color.g), b = Math.round(255 * color.b)
      for (const face of region.faces) {
        if (!drawn(face)) continue
        for (let corner = 0; corner < 3; corner++) {
          const v = indices[face * 3 + corner]
          positions[offset] = source.getX(v)
          positions[offset + 1] = source.getY(v)
          positions[offset + 2] = source.getZ(v)
          colors[offset] = r
          colors[offset + 1] = g
          colors[offset + 2] = b
          offset += 3
        }
      }
      if (offset / 3 > start) this.ranges.set(region.id, { region, start, count: offset / 3 - start })
    }
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3, true))
    this.hover.geometry.setAttribute('position', geometry.getAttribute('position'))
    const boundary = new Float32Array(selectedBoundaries.reduce((size, part) => size + part.length, 0))
    let boundaryOffset = 0
    for (const part of selectedBoundaries) {
      boundary.set(part, boundaryOffset)
      boundaryOffset += part.length
    }
    this.outline.geometry.setAttribute('position', new THREE.BufferAttribute(boundary, 3))
    this.outline.visible = boundary.length > 0
    this.clip(planes)
    if (this.mesh.parent !== scan) scan.add(this.mesh)
    if (this.outline.parent !== scan) scan.add(this.outline)
    if (this.hover.parent !== scan) scan.add(this.hover)
    if (this.hoverBorder.parent !== scan) scan.add(this.hoverBorder)
  }

  hasRegions(): boolean { return this.ranges.size > 0 }
  showsRegion(id: number): boolean { return this.ranges.has(id) }

  setHovered(id: number | null): void {
    const range = id === null ? undefined : this.ranges.get(id)
    this.hoveredRegion = range
    this.hover.visible = range !== undefined
    this.hoverBorder.visible = false
    this.borderedRegion = null
    if (range) this.hover.geometry.setDrawRange(range.start, range.count)
  }

  updateHoverBorder(camera: THREE.Camera): boolean {
    const region = this.hoveredRegion?.region
    const scan = this.hoverBorder.parent
    if (!region || !scan || !this.boundaryFor) return false
    scan.updateWorldMatrix(true, false)
    const view = camera.getWorldDirection(this.localDirection).transformDirection(this.inverseScan.copy(scan.matrixWorld).invert())
    if (this.borderedRegion === region.id && this.borderDirection.dot(view) > 1 - 1e-10) return false
    const boundary = this.boundaryFor(region, view)
    this.hoverBorder.geometry.dispose()
    this.hoverBorder.geometry = boundary.length ? new LineSegmentsGeometry().setPositions(boundary) : new LineSegmentsGeometry()
    this.hoverBorder.material.color.set(region.color)
    this.hoverBorder.visible = boundary.length > 0
    this.borderedRegion = region.id
    this.borderDirection.copy(view)
    return true
  }

  private clearHoverGeometry(): void {
    this.hover.visible = false
    this.hover.geometry.deleteAttribute('position')
    this.hoverBorder.visible = false
    this.hoverBorder.geometry.dispose()
    this.hoverBorder.geometry = new LineSegmentsGeometry()
    this.hoveredRegion = undefined
    this.borderedRegion = null
    this.boundaryFor = null
    this.ranges.clear()
  }

  clip(planes: THREE.Plane[] | null) {
    if (this.mesh.material.clippingPlanes === planes) return
    this.mesh.material.clippingPlanes = planes
    this.mesh.material.needsUpdate = true
    this.outline.material.clippingPlanes = planes
    this.outline.material.needsUpdate = true
    this.hover.material.clippingPlanes = planes
    this.hover.material.needsUpdate = true
    this.hoverBorder.material.clippingPlanes = planes
    this.hoverBorder.material.needsUpdate = true
  }

  clear() {
    this.clearHoverGeometry()
    this.hover.removeFromParent()
    this.hoverBorder.removeFromParent()
    this.mesh.visible = false
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    this.mesh.geometry = new THREE.BufferGeometry()
    this.outline.visible = false
    this.outline.removeFromParent()
    this.outline.geometry.dispose()
    this.outline.geometry = new THREE.BufferGeometry()
    this.anchors.clear()
  }

  dispose() {
    this.clear()
    this.mesh.material.dispose()
    this.outline.material.dispose()
    this.hover.geometry.dispose()
    this.hover.material.dispose()
    this.hoverBorder.geometry.dispose()
    this.hoverBorder.material.dispose()
  }
}
