// SPDX-License-Identifier: AGPL-3.0-only
import * as THREE from 'three'
import type { ReferenceRegion } from '../core/referenceRegions'

/** Draw per-face colours so adjacent patches keep a crisp shared edge. */
export class ReferenceRegionOverlay {
  private readonly mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, opacity: 0.57, depthWrite: false,
    side: THREE.DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  }))

  constructor() {
    this.mesh.renderOrder = 1
    this.mesh.visible = false
  }

  draw(scan: THREE.Mesh, indices: ArrayLike<number>, regions: readonly ReferenceRegion[], selected: readonly number[], hidden: Uint8Array | null, planes: THREE.Plane[] | null) {
    const source = scan.geometry.getAttribute('position')
    const shown = regions.filter(region => region.visible)
    const drawn = (face: number) => face < indices.length / 3 && !hidden?.[face]
    let count = 0
    for (const region of shown) for (const face of region.faces) if (drawn(face)) count++
    this.mesh.geometry.dispose()
    const geometry = this.mesh.geometry = new THREE.BufferGeometry()
    this.mesh.visible = count > 0
    if (!count) return
    const positions = new Float32Array(count * 9)
    const colors = new Uint8Array(count * 9)
    const white = new THREE.Color('#ffffff')
    const selection = new Set(selected)
    let offset = 0
    for (const region of shown) {
      const color = new THREE.Color(region.color)
      if (selection.has(region.id)) color.lerp(white, 0.65)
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
    }
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3, true))
    this.clip(planes)
    if (this.mesh.parent !== scan) scan.add(this.mesh)
  }

  clip(planes: THREE.Plane[] | null) {
    if (this.mesh.material.clippingPlanes === planes) return
    this.mesh.material.clippingPlanes = planes
    this.mesh.material.needsUpdate = true
  }

  clear() {
    this.mesh.visible = false
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    this.mesh.geometry = new THREE.BufferGeometry()
  }

  dispose() {
    this.clear()
    this.mesh.material.dispose()
  }
}
