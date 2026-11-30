// SPDX-License-Identifier: AGPL-3.0-only
import * as THREE from 'three'
import { Line2 } from 'three/addons/lines/Line2.js'
import { LineGeometry } from 'three/addons/lines/LineGeometry.js'
import { LineMaterial } from 'three/addons/lines/LineMaterial.js'
import type { SectionFrame } from '../core/section/frame'
import { liftFlatFit, sectionStroke } from '../core/section/lift'
import type { MultipleSectionResult } from '../app/multipleSections'
import type { SceneManager } from './SceneManager'
import { frameQuaternion, onFramePlane } from './frameBasis'
import { SliceArrow } from './sliceArrow'
import { cloudPointMaterial } from './cloudPoints'

export const SECTION_CONTOUR_COLOR = '#fafcd3'
export const SECTION_FIT_COLOR = '#3a4546'

export function sectionDots(points: Float32Array | number[]): THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial> {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  const material = cloudPointMaterial(SECTION_CONTOUR_COLOR, 3)
  material.depthTest = false
  material.depthWrite = false
  material.transparent = true
  const dots = new THREE.Points(geometry, material)
  dots.renderOrder = 6
  return dots
}

/** The placement and cut graphics belong to this editor session alone. */
export class MultipleSectionsOverlay {
  private readonly group = new THREE.Group()
  private readonly sheet = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
    color: 0xffffff, transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false, toneMapped: false,
  }))
  private readonly border = new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-.5, -.5, 0), new THREE.Vector3(.5, -.5, 0),
      new THREE.Vector3(.5, .5, 0), new THREE.Vector3(-.5, .5, 0),
    ]),
    new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, toneMapped: false }),
  )
  private readonly raw = this.stroke(SECTION_CONTOUR_COLOR, 2)
  private readonly fit = this.stroke(SECTION_FIT_COLOR, 2)
  private readonly contours = new THREE.Group()
  private readonly guides = new THREE.Group()
  private readonly guideMaterial = this.stroke('#3d8fd6', 2)
  private readonly arrow: SliceArrow
  private readonly removeLayer: () => void

  constructor(private scene: SceneManager) {
    const host = scene.layerHost()
    this.sheet.name = 'multiple-sections-plane'
    this.contours.name = 'multiple-sections-contours'
    this.sheet.renderOrder = 2
    this.border.renderOrder = 3
    this.sheet.add(this.border)
    this.sheet.visible = false
    this.group.name = 'multiple-sections-preview'
    this.group.add(this.sheet, this.contours, this.guides)
    host.partGroup.add(this.group)
    this.arrow = new SliceArrow(host)
    const arrowLayer = this.arrow.layer()
    this.removeLayer = scene.addLayer({
      ...arrowLayer,
      tick: (w, h) => {
        this.guideMaterial.resolution.set(w, h)
        this.raw.resolution.set(w, h)
        this.fit.resolution.set(w, h)
        arrowLayer.tick?.(w, h)
      },
    })
  }

  private stroke(color: string, width: number) {
    return new LineMaterial({ color, linewidth: width, depthTest: false, depthWrite: false, transparent: true, toneMapped: false })
  }

  setPlane(frame: SectionFrame | null, offset: number, guided: boolean, move: (offset: number) => void) {
    const host = this.scene.layerHost()
    this.sheet.visible = frame !== null
    if (frame) {
      const origin = guided ? new THREE.Vector3(...frame.origin) : onFramePlane(frame, host.modelCenter())
      this.sheet.position.copy(origin)
      this.sheet.quaternion.copy(frameQuaternion(frame))
      this.sheet.scale.setScalar(2.2 * host.modelRadius())
      this.arrow.set({ origin: [origin.x, origin.y, origin.z], normal: frame.normal, offset }, move)
    } else this.arrow.set(null)
    host.invalidate()
  }

  setPickGuides(paths: readonly (readonly number[])[]) {
    for (const child of this.guides.children) if (child instanceof Line2) child.geometry.dispose()
    this.guides.clear()
    for (const path of paths) {
      if (path.length < 6) continue
      const line = new Line2(new LineGeometry().setPositions(Array.from(path)), this.guideMaterial)
      line.renderOrder = 5
      this.guides.add(line)
    }
    this.scene.layerHost().invalidate()
  }

  setResults(results: readonly MultipleSectionResult[], showFits: boolean) {
    for (const child of this.contours.children) {
      if (child instanceof THREE.Points) child.material.dispose()
      if (child instanceof Line2 || child instanceof THREE.Points) child.geometry.dispose()
    }
    this.contours.clear()
    const add = (points: Float32Array | number[], material: LineMaterial) => {
      if (points.length < 6) return
      const geometry = new LineGeometry().setPositions(points)
      const line = new Line2(geometry, material)
      line.renderOrder = material === this.raw ? 6 : 7
      this.contours.add(line)
    }
    for (const { cut, curves, frame, pointCloud } of results) {
      if (pointCloud && (!showFits || !curves.length)) {
        this.contours.add(sectionDots(cut.points))
        continue
      }
      if (!showFits) for (let i = 1; i < cut.offsets.length; i++) {
        add(cut.points.subarray(3 * cut.offsets[i-1], 3 * cut.offsets[i]), this.raw)
      }
      if (showFits) for (const curve of curves) {
        const stroke = sectionStroke(liftFlatFit(frame, curve))
        if (stroke) add(stroke, this.fit)
      }
    }
    this.scene.layerHost().invalidate()
  }

  dispose() {
    this.removeLayer()
    this.arrow.dispose()
    this.setPickGuides([])
    this.guideMaterial.dispose()
    this.setResults([], false)
    this.group.removeFromParent()
    this.sheet.material.dispose()
    this.sheet.geometry.dispose()
    this.border.material.dispose()
    this.border.geometry.dispose()
    this.raw.dispose()
    this.fit.dispose()
    this.scene.layerHost().invalidate()
  }
}
