// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The coordinate frame made visible: the three reference planes as
 * translucent quads sized to the part, and the global axes drawn as arrows
 * out of the origin between them.
 *
 * The two are shown apart. The axes are an alignment's preview — *which way*
 * is +X — and stand while the alignment editor is open. The planes are the
 * operator's: each is drawn when its eye in the Objects tree is open and at no
 * other time, so a plane put away stays away whatever tool is opened, and the
 * primitives behind it stay in sight. Nothing here takes a click: the stage is
 * never offered to a raycast, shown or hidden.
 *
 * The stage sits in world coordinates, or at a pose while an alignment is
 * previewed by its new frame standing on the part.
 */
import * as THREE from 'three'
import type { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js'
import { pinLabel } from './overlays'

/** Axis colours, matching the corner gizmo: X red, Y green, Z blue. Each
 *  coordinate plane wears the colour of the axis it zeroes. */
const AXIS_COLORS = [0xe5534b, 0x2e7d46, 0x1877c0] as const

/** Which planes are drawn, by the axis each one zeroes: YZ, XZ, XY. */
export type StagePlanes = readonly [yz: boolean, xz: boolean, xy: boolean]

const NO_PLANES: StagePlanes = [false, false, false]

/** A small labelled chip in the 3D view, titled in its axis's colour — the
 *  same pin the measured results wear, so the tint follows the chassis the
 *  same way. */
function stageLabel(text: string, color: number): CSS2DObject {
  return pinLabel('stage-label', text, '', '#' + color.toString(16).padStart(6, '0'))
}

export class DatumStage {
  private group: THREE.Group | null = null
  private axes: THREE.Group | null = null
  private sheets: THREE.Group[] = []
  private cleanup: (() => void)[] = []
  private radius = 0
  private axesShown = false
  private planesShown: StagePlanes = NO_PLANES
  /** Where the stage stands, column-major: on the part, in place of the
   *  part being moved onto it. Null is the world origin. */
  private pose: number[] | null = null

  constructor(private scene: THREE.Scene) {}

  /** Whether anything of the stage is drawn. */
  active(): boolean {
    return this.group !== null
  }

  /** Whether the origin axes — an alignment's preview — are drawn. */
  axesOn(): boolean {
    return this.axesShown
  }

  /** The planes drawn, by the axis each zeroes. */
  planesOn(): StagePlanes {
    return this.planesShown
  }

  /** Half the side length of the stage quads — what a camera framing the
   *  stage has to enclose. */
  extent(): number {
    return this.radius * 1.3
  }

  /** What of the stage is drawn, sized to a part of the given radius: the
   *  origin axes, and each plane by its own eye. With none of them, or no
   *  part to size it to, the stage is taken down. */
  show(radius: number, axes: boolean, planes: StagePlanes): void {
    const wanted = radius > 0 && (axes || planes.some(Boolean))
    this.axesShown = wanted && axes
    this.planesShown = wanted ? [planes[0], planes[1], planes[2]] : NO_PLANES
    if (!wanted) {
      this.tearDown()
      return
    }
    if (this.group === null || Math.abs(radius - this.radius) > 1e-9) this.build(radius)
    this.applyShown()
  }

  private build(radius: number): void {
    this.tearDown()
    this.radius = radius
    const group = new THREE.Group()
    group.name = 'datum-stage'
    this.group = group

    const half = this.extent()
    const quad = new THREE.PlaneGeometry(2 * half, 2 * half)
    const quadEdges = new THREE.EdgesGeometry(quad)
    this.cleanup.push(() => {
      quad.dispose()
      quadEdges.dispose()
    })

    // One coordinate plane per axis, each perpendicular to it: the unit quad
    // lies in XY (perpendicular to Z), so it is turned to face X and Y in turn.
    const facings: [THREE.Euler, string][] = [
      [new THREE.Euler(0, Math.PI / 2, 0), 'X = 0'],
      [new THREE.Euler(Math.PI / 2, 0, 0), 'Y = 0'],
      [new THREE.Euler(0, 0, 0), 'Z = 0'],
    ]
    // Where each plane's label sits: the corner of the quad nearest the
    // default front-top-right view, so the three do not pile up at the origin.
    const labelAt: [number, number, number][] = [
      [0, -half * 0.82, half * 0.82],
      [half * 0.82, 0, half * 0.82],
      [half * 0.82, -half * 0.82, 0],
    ]
    this.sheets = []
    for (let axis = 0; axis < 3; axis++) {
      const color = AXIS_COLORS[axis]
      const plane = new THREE.Group()
      plane.name = `reference-plane-${['yz', 'xz', 'xy'][axis]}`
      const fill = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.07,
        side: THREE.DoubleSide,
        depthWrite: false,
        // Nudged behind anything coplanar: a levelled face lies exactly on its
        // plane, and the part must win that tie without shimmering.
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
      })
      const sheet = new THREE.Mesh(quad, fill)
      sheet.rotation.copy(facings[axis][0])
      plane.add(sheet)

      const stroke = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.45 })
      const border = new THREE.LineSegments(quadEdges, stroke)
      border.rotation.copy(facings[axis][0])
      plane.add(border)
      this.cleanup.push(() => {
        fill.dispose()
        stroke.dispose()
      })

      const label = stageLabel(facings[axis][1], color)
      label.position.set(...labelAt[axis])
      plane.add(label)
      this.cleanup.push(() => label.element.remove())
      // The stage is looked through, never clicked: it is not there to a ray.
      plane.traverse((part) => { part.raycast = () => {} })
      group.add(plane)
      this.sheets.push(plane)
    }

    // The three positive axes as arrows out of the origin, so "+X" in the
    // panel is a thing on screen rather than a convention to know.
    const axes = new THREE.Group()
    axes.name = 'datum-axes'
    this.axes = axes
    const shaftLen = half * 0.62
    const shaft = new THREE.CylinderGeometry(half * 0.006, half * 0.006, shaftLen, 10)
    shaft.translate(0, shaftLen / 2, 0)
    const head = new THREE.ConeGeometry(half * 0.018, half * 0.05, 14)
    head.translate(0, shaftLen + half * 0.025, 0)
    this.cleanup.push(() => {
      shaft.dispose()
      head.dispose()
    })
    const yUp = new THREE.Vector3(0, 1, 0)
    const dirs = [
      new THREE.Vector3(1, 0, 0),
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(0, 0, 1),
    ]
    const names = ['+X', '+Y', '+Z']
    for (let axis = 0; axis < 3; axis++) {
      const color = AXIS_COLORS[axis]
      const mat = new THREE.MeshBasicMaterial({ color })
      this.cleanup.push(() => mat.dispose())
      const q = new THREE.Quaternion().setFromUnitVectors(yUp, dirs[axis])
      for (const geo of [shaft, head]) {
        const part = new THREE.Mesh(geo, mat)
        part.quaternion.copy(q)
        axes.add(part)
      }
      const label = stageLabel(names[axis], color)
      label.position.copy(dirs[axis]).multiplyScalar(shaftLen + half * 0.1)
      axes.add(label)
      this.cleanup.push(() => label.element.remove())
    }
    axes.traverse((part) => { part.raycast = () => {} })
    group.add(axes)

    this.applyPose()
    this.scene.add(group)
  }

  /** Each part's own eye. A hidden part's labels go with it: the label
   *  renderer takes an invisible object's chips, and its children's, off
   *  the page. */
  private applyShown(): void {
    if (this.axes) this.axes.visible = this.axesShown
    this.sheets.forEach((sheet, axis) => { sheet.visible = this.planesShown[axis] })
  }

  /** Stand the stage at a pose — the new coordinate system drawn on the part
   *  where it sits, as QUICKSURFACE previews an alignment — or back at the
   *  origin with null. */
  place(columnMajor: number[] | null): void {
    this.pose = columnMajor
    this.applyPose()
  }

  private applyPose(): void {
    if (!this.group) return
    this.group.matrixAutoUpdate = false
    this.group.matrix.copy(this.pose ? new THREE.Matrix4().fromArray(this.pose) : new THREE.Matrix4())
    this.group.matrixWorldNeedsUpdate = true
  }

  private tearDown(): void {
    if (!this.group) return
    for (const fn of this.cleanup) fn()
    this.cleanup = []
    this.scene.remove(this.group)
    this.group = null
    this.axes = null
    this.sheets = []
  }

  dispose(): void {
    this.tearDown()
  }
}
