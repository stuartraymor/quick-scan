// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Surface marking: the brush, the window and the lasso, and the footprint and
 * rubber band drawn for them.
 *
 * The marking itself — which vertices are covered, what colour they wear — is
 * the compositor's (see regionColors); this module owns the gestures that lay
 * it down. It talks to the rest of the viewport only through the context it is
 * handed: the mesh and its colour attribute, the pick ray, the part group's
 * frame, and the drag claim on the camera.
 */
import * as THREE from 'three'
import { INTERSECTED, NOT_INTERSECTED } from 'three-mesh-bvh'
import type { RegionColors } from './regionColors'
import { buildTriangleGraph, enlargeVertices, resizeFaceSelection, shrinkVertices, wandGrowBoth, type TriangleGraph } from '../core/geometry/wand'
import { segmentCurvature, segmentLabels } from '../core/geometry/segments'
import { DEFAULT_THEME, type ViewTheme } from './viewThemes'

/** How a marking gesture takes surface: dragged over it with a round brush,
 *  swept with a rectangular window, or ringed with a freehand lasso. The last
 *  two are screen-space and take everything they enclose in one go, which is
 *  what makes excluding a whole riser or a run of spray practical. */
export type MarkGesture = 'segments' | 'brush' | 'window' | 'lasso' | 'wand' | 'circle' | 'line'

/** The surface marking: a fit is measured on exactly what it covers, instead
 *  of on a region grown from a click or on the whole scan. */
export interface PaintBrush {
  segmentSensitivity?: number
  toggleWand?: boolean
  selectWandFaces?: boolean
  /** Tint of the marked surface — the colour the pending element will get. */
  color: string
  /** Width of the brush on the surface, in the scan's own units (mm). */
  diameter: number
  /** Screen-sized freehand selection in Extract Primitives. */
  pixelDiameter?: number
  /** Left-drag rubs the marking out instead of laying it down. Right-drag
   *  always rubs out, and Alt inverts whichever way the switch is set. */
  erase: boolean
  /** Which gesture marks. Defaults to the brush.
   *
   *  Explicitly null means armed but idle: the marking stays on the part and
   *  keeps its tint, no gesture takes or gives back surface, and the camera
   *  keeps both plain drags. That is the state both marking sessions — a
   *  hand-marked element and the local fine fit — open in and return to
   *  between markings; a tool that quietly held the mouse buttons hostage for
   *  as long as its panel was open would be a trap. */
  gesture?: MarkGesture | null
  /** Take triangles facing away from the camera as well. Off by default,
   *  because a window dragged over a closed part would otherwise mark the far
   *  wall along with the near one — and on a scan the far wall is usually the
   *  one that cannot be seen to judge. */
  backfaces?: boolean
  /** Magic Wand sensitivity: the most a neighbouring triangle may turn, in
   *  degrees, and still be taken with the one clicked. */
  wandDegrees?: number
}

/** A window or lasso being dragged: where it started, the outline so far, and
 *  which way it will go — decided when the button went down, so that letting
 *  go of Alt half way through does not turn a rub-out into a marking. */
interface Marquee {
  gesture: 'window' | 'lasso' | 'circle' | 'line'
  erase: boolean
  /** Container-local pixels, the same frame the outline is drawn in. */
  points: { x: number; y: number }[]
  /** Where the container sat when the drag began, so client coordinates can be
   *  converted without asking the layout engine on every move. */
  origin: { left: number; top: number }
}

/** A colour string as the compositor's byte triple. */
export function colorToRgb(color: string): [number, number, number] {
  const c = new THREE.Color(color)
  return [Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255)]
}

/** The four corners of the window, from the two the user dragged between. */
function rectanglePoints(
  a: { x: number; y: number },
  b: { x: number; y: number },
): { x: number; y: number }[] {
  return [
    { x: a.x, y: a.y },
    { x: b.x, y: a.y },
    { x: b.x, y: b.y },
    { x: a.x, y: b.y },
  ]
}

/** A circle drawn from its centre out to the cursor, as a polygon. */
function circlePoints(c: { x: number; y: number }, rim: { x: number; y: number }): { x: number; y: number }[] {
  const r = Math.hypot(rim.x - c.x, rim.y - c.y)
  const n = 48
  return Array.from({ length: n }, (_, i) => ({ x: c.x + r * Math.cos((2 * Math.PI * i) / n), y: c.y + r * Math.sin((2 * Math.PI * i) / n) }))
}

/** QUICKSURFACE's "select by drawing a line": a narrow band along it. */
const LINE_HALF_WIDTH = 6
function linePoints(a: { x: number; y: number }, b: { x: number; y: number }): { x: number; y: number }[] {
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1
  const nx = (-(b.y - a.y) / len) * LINE_HALF_WIDTH, ny = ((b.x - a.x) / len) * LINE_HALF_WIDTH
  return [{ x: a.x + nx, y: a.y + ny }, { x: b.x + nx, y: b.y + ny }, { x: b.x - nx, y: b.y - ny }, { x: a.x - nx, y: a.y - ny }]
}

// Test a projected triangle against the full width of a line gesture.
// After checking the two stroke axes, only the three triangle edges can separate them.
function rectangleTriangleTester(outline: { x: number; y: number }[]) {
  const [a, b, c, d] = outline
  const hx = (b.x - a.x) / 2, hy = (b.y - a.y) / 2
  const vx = (d.x - a.x) / 2, vy = (d.y - a.y) / 2
  if ((hx === 0 && hy === 0) || (vx === 0 && vy === 0)) return () => false
  const cx = (a.x + c.x) / 2, cy = (a.y + c.y) / 2
  const ex = Math.abs(hx) + Math.abs(vx), ey = Math.abs(hy) + Math.abs(vy)
  return (ax: number, ay: number, bx: number, by: number, dx: number, dy: number) => {
    ax -= cx; ay -= cy; bx -= cx; by -= cy; dx -= cx; dy -= cy
    if (Math.min(ax, bx, dx) > ex || Math.max(ax, bx, dx) < -ex ||
        Math.min(ay, by, dy) > ey || Math.max(ay, by, dy) < -ey) return false
    const separated = (nx: number, ny: number) => {
      const radius = Math.abs(hx * nx + hy * ny) + Math.abs(vx * nx + vy * ny)
      const p = ax * nx + ay * ny, q = bx * nx + by * ny, r = dx * nx + dy * ny
      return Math.min(p, q, r) > radius || Math.max(p, q, r) < -radius
    }
    return !separated(hx, hy) && !separated(vx, vy) &&
      !separated(ay - by, bx - ax) && !separated(by - dy, dx - bx) && !separated(dy - ay, ax - dx)
  }
}

/** The closed outline a two-point marquee gesture stands for. */
function twoPointOutline(gesture: 'window' | 'circle' | 'line', a: { x: number; y: number }, b: { x: number; y: number }, diameter: boolean) {
  const center = diameter ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : a
  return gesture === 'window' ? rectanglePoints(a, b) : gesture === 'circle' ? circlePoints(center, b) : linePoints(a, b)
}

/** Point-in-polygon by crossing number, with the outline's bounding box in
 *  front of it. The box rejects the great majority of a part's triangles for
 *  four comparisons, which matters when the test runs once per triangle of a
 *  million-triangle scan. A lasso that crosses itself is filled by the
 *  odd-even rule — the same thing every drawing program does with one. */
function polygonTester(outline: { x: number; y: number }[]): (x: number, y: number) => boolean {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (const p of outline) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x)
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y)
  }
  const n = outline.length
  return (x, y) => {
    if (x < minX || x > maxX || y < minY || y > maxY) return false
    let inside = false
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const yi = outline[i].y
      const yj = outline[j].y
      if (yi > y === yj > y) continue
      const xi = outline[i].x
      if (x < ((outline[j].x - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
    }
    return inside
  }
}

/** A triangle's raw (unnormalised) normal from its winding — the one edge
 *  cross product both the facing test and the brush's face check run on. */
function rawFaceNormal(
  pos: Float32Array,
  a: number,
  b: number,
  c: number,
  out: THREE.Vector3,
): THREE.Vector3 {
  const ax = pos[a * 3], ay = pos[a * 3 + 1], az = pos[a * 3 + 2]
  const ux = pos[b * 3] - ax, uy = pos[b * 3 + 1] - ay, uz = pos[b * 3 + 2] - az
  const vx = pos[c * 3] - ax, vy = pos[c * 3 + 1] - ay, vz = pos[c * 3 + 2] - az
  return out.set(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx)
}

/** Scratch for the facing test, which runs once per triangle of the scan and
 *  must not allocate. */
const facingScratch = new THREE.Vector3()

/** Whether a triangle's front side is the one being looked at, from its
 *  winding and the view direction in the same (part-local) frame. */
function facesCamera(
  pos: Float32Array,
  a: number,
  b: number,
  c: number,
  view: THREE.Vector3,
): boolean {
  return rawFaceNormal(pos, a, b, c, facingScratch).dot(view) < 0
}

/** Work in scan coordinates so a rotated or translated scan keeps the same selection depth. */
function selectionDepth(mesh: THREE.Mesh, camera: THREE.OrthographicCamera) {
  const inverse = new THREE.Matrix4().copy(mesh.matrixWorld).invert()
  const towardEye = camera.getWorldDirection(new THREE.Vector3()).transformDirection(inverse).negate()
  const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material
  const planes = (material.clippingPlanes ?? []).map((plane: THREE.Plane) => plane.clone().applyMatrix4(inverse))
  const ray = new THREE.Ray(new THREE.Vector3(), towardEye)
  const bvh = mesh.geometry.boundsTree
  const epsilon = Math.max(1e-7, (mesh.geometry.boundingSphere?.radius ?? 1) * 1e-8)
  const includes = (point: THREE.Vector3, through: boolean) => {
    let far = Infinity
    for (const plane of planes) {
      const distance = plane.distanceToPoint(point)
      if (distance < -epsilon) return false
      const slope = plane.normal.dot(towardEye)
      if (slope < 0) far = Math.min(far, -distance / slope)
    }
    if (through || !bvh) return true
    ray.origin.copy(point)
    return !bvh.raycastFirst(ray, THREE.DoubleSide, epsilon, far)
  }
  return { inverse, includes }
}

/** Everything the marking is allowed to touch outside itself. */
export interface MarkingContext {
  container: HTMLDivElement
  camera: THREE.OrthographicCamera
  partGroup: THREE.Group
  raycaster: THREE.Raycaster
  regions: RegionColors
  setPickRay(clientX: number, clientY: number): void
  mesh(): THREE.Mesh | null
  /** The mesh's paint-mask attribute — flagged dirty after every gesture that
   *  moved the marking. */
  paintAttr(): THREE.BufferAttribute | null
  /** The scan's own vertex behind an index off the render mesh: a corner
   *  split for sharp shading names a copy, and the marking is kept on the
   *  vertex it was cut from — see core/geometry/crease.ts. */
  graphVertex(v: number): number
  /** The colour the shader lays the marking down in — a uniform, so a recolour
   *  costs nothing per vertex. */
  setPaintColor(rgb: [number, number, number]): void
  invalidate(): void
  /** Take the plain drags off the camera while a gesture is live. */
  claimDrag(on: boolean): void
  /** Ask for a hover pass on the next frame (the footprint follows settings
   *  even if the cursor never moves again). */
  requestHover(): void
  /** How many vertices the marking covers, reported when a gesture ends. */
  onPaintChange(count: number): void
  /** A successful additive wand hit, in viewport client coordinates. */
  onWandPick?(point: { x: number; y: number }): void
}

export class SurfaceMarking {
  private paint: PaintBrush | null = null
  /** The scheme's colours for the footprint and the marquee — marks drawn on
   *  the bare surface, so they are the theme's to choose, not the marking's. */
  private accents: ViewTheme['accents'] = DEFAULT_THEME.accents
  private painting = false
  private paintLast: { x: number; y: number } | null = null
  /** The opening dab of a touch stroke, held back until the finger proves it
   *  meant to mark — see handlePointerDown. */
  private pendingDab: { x: number; y: number; erase: boolean } | null = null
  /** Pointer positions a stroke has covered since the last frame. Dabs are
   *  laid from here once per frame rather than per pointermove: a gaming mouse
   *  reports up to a thousand moves a second, each dab is a raycast plus a BVH
   *  sweep, and nothing between two frames is ever seen anyway. */
  private strokeQueue: { x: number; y: number; erase: boolean }[] = []
  private paintSphere = new THREE.Sphere()
  /** Scratch for the per-triangle brush test, which runs thousands of times
   *  per stroke and must not allocate. */
  private scratchA = new THREE.Vector3()
  private scratchB = new THREE.Vector3()
  private scratchC = new THREE.Vector3()
  /** Scratch carrying a hit point into the part's frame. Separate from the
   *  trio above so a dab can hold its centre while the brush test churns
   *  through those. */
  private scratchD = new THREE.Vector3()
  /** Whether the brush would rub out right now — from the switch, from Alt, or
   *  from the right button being the one that is down. Drives the ring colour. */
  private paintErasing = false
  /** Footprint of the brush on the surface: a ring the size of a stroke, laid
   *  flat on the face under the cursor. Rides in the part's group, so it stays
   *  put on the scan whatever the alignment does. */
  private brushRing: THREE.LineLoop
  private brushRingMaterial: THREE.LineBasicMaterial
  /** The window or lasso in flight, and the outline drawn for it. An SVG over
   *  the canvas rather than a line in the scene: the gesture is a screen-space
   *  one, and a rubber band that swung about with the part would be unusable. */
  private marquee: Marquee | null = null
  private marqueeSvg: SVGSVGElement
  private marqueeShape: SVGPolygonElement

  // Right-click removes a marked region. Let that click finish without also
  // opening the stage menu over the next selection.
  private onMarkContextMenu = (event: MouseEvent): void => {
    if (event.target instanceof HTMLCanvasElement && this.pointerGesture() && !event.shiftKey && !event.ctrlKey && !event.metaKey) {
      event.preventDefault()
      event.stopPropagation()
    }
  }

  constructor(private ctx: MarkingContext) {
    ctx.container.addEventListener('contextmenu', this.onMarkContextMenu)
    const NS = 'http://www.w3.org/2000/svg'
    this.marqueeSvg = document.createElementNS(NS, 'svg')
    this.marqueeSvg.setAttribute('class', 'marquee')
    this.marqueeShape = document.createElementNS(NS, 'polygon')
    this.marqueeSvg.append(this.marqueeShape)
    this.marqueeSvg.style.display = 'none'
    ctx.container.appendChild(this.marqueeSvg)

    // Unit circle in XY, turned to lie on whatever face it is over. Drawn over
    // the part rather than into it: a ring that lost the depth test against
    // the very surface it is lying on would flicker with every wobble of the
    // scan.
    const ringPoints: THREE.Vector3[] = []
    for (let i = 0; i < 96; i++) {
      const a = (i / 96) * Math.PI * 2
      ringPoints.push(new THREE.Vector3(Math.cos(a), Math.sin(a), 0))
    }
    this.brushRingMaterial = new THREE.LineBasicMaterial({
      color: 0xffffff,
      depthTest: false,
      transparent: true,
      opacity: 0.95,
    })
    this.brushRing = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(ringPoints),
      this.brushRingMaterial,
    )
    this.brushRing.renderOrder = 5
    this.brushRing.visible = false
    ctx.partGroup.add(this.brushRing)

    // A stroke that runs off the edge of the viewport keeps painting, and one
    // released outside it still ends — same reasoning as the navigator's. A
    // cancelled pointer (a finger the system takes back) ends it too, or the
    // brush would keep laying marking down after the hand has left.
    document.addEventListener('pointermove', this.onPaintMove)
    document.addEventListener('pointerup', this.onPaintUp)
    document.addEventListener('pointercancel', this.onPaintUp)
  }

  /** Whether the brush is armed at all — footprint updates hang off this. */
  armed(): boolean {
    return this.paint !== null
  }

  /** Whether a gesture is armed, never mind the scan's visibility — this is
   *  what decides whether a grip may light up under the cursor. */
  gestureArmed(): boolean {
    return this.paint !== null && this.gestureOf(this.paint) !== null
  }

  /** The gesture a pointerdown would start. Nothing is marked on a scan that
   *  is switched off: a gesture over a hidden part would take surface the user
   *  cannot see to judge, and the window and lasso do not raycast, so nothing
   *  else would stop them. */
  pointerGesture(): MarkGesture | null {
    return this.paint && this.ctx.mesh()?.visible ? this.gestureOf(this.paint) : null
  }

  /**
   * A pointerdown while a gesture is live. With the brush armed, a plain drag
   * is a stroke: left lays the marking down, right takes it away — the
   * navigator has stepped both of those bindings aside for exactly this.
   * Anything with a modifier still belongs to the camera. Returns whether the
   * event was taken.
   */
  handlePointerDown(e: PointerEvent): boolean {
    const gesture = this.pointerGesture()
    if (!gesture) return false
    if (gesture === 'segments' && (e.button === 0 || e.button === 2) && !e.metaKey && !e.ctrlKey) {
      this.pickSegment(e.clientX, e.clientY, e.button === 2 || Boolean(this.paint?.erase) !== e.altKey)
      return true
    }
    if (gesture === 'segments') return false
    if ((e.button !== 0 && e.button !== 2) || e.shiftKey || e.ctrlKey || e.metaKey) return false
    const erase = this.eraseFor(e.button === 2, e.altKey)
    if (gesture === 'wand') {
      this.wandAt(e.clientX, e.clientY, erase)
      return true
    }
    this.lastWand = null
    if (!this.paint?.selectWandFaces) this.clearWandFaces()
    this.painting = true
    if (gesture === 'brush') {
      this.paintLast = null
      // A finger that has just landed cannot yet say whether it is a stroke or
      // the first half of a pinch, so its opening dab waits: it lands on the
      // first move, or on the release if the tap never moved, and a second
      // finger arriving before either calls the whole gesture off with nothing
      // marked. A mouse has no such ambiguity and dabs at once.
      if (e.pointerType === 'touch') this.pendingDab = { x: e.clientX, y: e.clientY, erase }
      else this.stroke(e.clientX, e.clientY, erase)
    } else {
      this.beginMarquee(gesture, erase, e.clientX, e.clientY)
    }
    return true
  }

  /** Land the held-back opening dab of a touch stroke, if there is one. */
  private flushPendingDab(): void {
    if (!this.pendingDab) return
    this.strokeQueue.push(this.pendingDab)
    this.pendingDab = null
  }

  /**
   * Arm the brush, change what it does, or (with null) put it away.
   *
   * Re-arming keeps whatever is already marked: the panel calls this on every
   * change of radius or of the erase switch, and a stroke the user has already
   * laid down must survive reaching for the slider.
   */
  setPaintBrush(brush: PaintBrush | null): void {
    if (!brush?.selectWandFaces) this.clearWandFaces()
    if (this.paint?.gesture === 'segments' && brush?.gesture !== 'segments') {
      this.clearSegmentOverlay()
      this.clearPaint()
      this.ctx.onPaintChange(0)
    }
    this.paint = brush
    if (brush?.gesture === 'segments') this.updateSegments(brush.segmentSensitivity ?? 25)
    // Only a live gesture takes the plain drags away from the camera. Idle —
    // and that is the state both marking sessions open in — the camera keeps
    // everything it normally has.
    const gesture = brush && this.gestureOf(brush)
    this.ctx.claimDrag(gesture !== null)
    if (!brush) {
      this.painting = false
      this.paintLast = null
      this.pendingDab = null
      this.strokeQueue.length = 0
      this.paintErasing = false
      this.brushRing.visible = false
      this.endMarquee()
      this.clearPaint()
      return
    }
    // Switching gesture mid-session leaves the marking alone but takes the
    // footprint of the old one off the part, and abandons anything in flight.
    if (gesture !== 'brush') this.brushRing.visible = false
    if (gesture === null) {
      this.painting = false
      this.paintLast = null
      this.strokeQueue.length = 0
      this.endMarquee()
    }
    // The footprint follows the settings even if the cursor never moves again.
    this.ctx.requestHover()
    this.paintErasing = brush.erase
    this.updateRingColor()
    // A uniform write: a recolour shows on whatever is already marked without
    // a pass over the mask.
    this.ctx.setPaintColor(colorToRgb(brush.color))
    this.ctx.invalidate()
  }

  /** Which gesture a marker is set to, with the brush standing in for a caller
   *  that never said. Null is a deliberate idle, not an omission. */
  private gestureOf(brush: PaintBrush): MarkGesture | null {
    return brush.gesture === undefined ? 'brush' : brush.gesture
  }

  /**
   * Put a marking back on the part — the surface an element was measured on,
   * when that element is re-opened for editing.
   *
   * Called before the brush itself is armed (the panel does that on its next
   * render), so it sets up the mask and the colour the same way arming would;
   * setPaintBrush then finds both in place and leaves them alone.
   */
  setPaintedVertices(vertices: Uint32Array, colorHex: string): void {
    this.lastWand = null
    if (this.wandFaces && (vertices.length !== this.ctx.regions.paintCount ||
        !vertices.every(v => this.ctx.regions.isMarked(v)))) this.clearWandFaces()
    if (!this.ctx.mesh()) return
    this.ctx.setPaintColor(colorToRgb(colorHex))
    if (!this.ctx.regions.setPaintedVertices(vertices)) return
    const attr = this.ctx.paintAttr()
    if (!attr) return
    attr.needsUpdate = true
    this.ctx.invalidate()
  }

  /** Rub out the whole marking. */
  clearPaint(): void {
    this.lastWand = null
    this.clearWandFaces()
    if (!this.ctx.regions.clearPaint()) return
    const attr = this.ctx.paintAttr()
    if (attr) attr.needsUpdate = true
    this.ctx.invalidate()
  }

  /** Magic Wand: take (or, erasing, give back) the smoothly turning patch
   *  under the cursor — see core/geometry/wand. Reported like a gesture's. */
  private wandAt(clientX: number, clientY: number, erase: boolean): void {
    const mesh = this.ctx.mesh()
    const attr = this.ctx.paintAttr()
    if (!this.paint || !mesh || !attr) return
    this.ctx.setPickRay(clientX, clientY)
    const hit = this.ctx.raycaster.intersectObject(mesh, false)[0]
    const graph = this.triangleGraph()
    if (!hit || typeof hit.faceIndex !== 'number' || !graph) return
    // Remembered so the degrees slider can grow or shrink this pick live.
    const toggleOff = this.paint.toggleWand && hit.face && [hit.face.a, hit.face.b, hit.face.c].every(v => this.ctx.regions.isMarked(v))
    const beforeFaces = this.paint.selectWandFaces
      ? this.copyFaceSelection(mesh.geometry.getIndex()!, graph)
      : undefined
    this.lastWand = { seed: hit.faceIndex, erase: erase || Boolean(toggleOff), before: this.ctx.regions.paintedVertices(), beforeFaces }
    this.applyWand()
    if (!erase && !toggleOff) this.ctx.onWandPick?.({ x: clientX, y: clientY })
  }

  /** The triangle graph of the scan as drawn, built once and kept until the
   *  triangle list changes (another scan, Hide Selected, Show Hidden). */
  private graphCache: { index: THREE.BufferAttribute; graph: TriangleGraph } | null = null
  private triangleGraph(): TriangleGraph | null {
    const mesh = this.ctx.mesh()
    const geometry = mesh?.geometry as THREE.BufferGeometry | undefined
    const index = geometry?.getIndex()
    if (!geometry || !index) return null
    if (this.graphCache?.index !== index) {
      const pos = (geometry.getAttribute('position') as THREE.BufferAttribute).array as Float32Array
      this.graphCache = { index, graph: buildTriangleGraph(index.array, pos, this.ctx.graphVertex) }
    }
    return this.graphCache.graph
  }

  private segmentMesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial[]> | null = null
  private segmentOutline: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial> | null = null
  private segmentEdges = new Map<number, number[]>()
  private hoverSegment = 0
  private segments: { graph: TriangleGraph; score: Float32Array; labels: Int32Array; sensitivity: number } | null = null

  private clearSegmentOverlay(): void {
    const outline = this.segmentOutline
    if (outline) {
      outline.removeFromParent()
      outline.geometry.deleteAttribute('position')
      outline.geometry.dispose()
      outline.material.dispose()
      this.segmentOutline = null
    }
    this.segmentEdges.clear()
    this.hoverSegment = 0
    const overlay = this.segmentMesh
    if (!overlay) return
    overlay.removeFromParent()
    overlay.geometry.deleteAttribute('position')
    overlay.geometry.dispose()
    for (const material of overlay.material) material.dispose()
    this.segmentMesh = null
  }

  private updateSegments(sensitivity: number): void {
    const mesh = this.ctx.mesh()
    const index = mesh?.geometry.getIndex()
    const graph = this.triangleGraph()
    if (!mesh || !index || !graph) return
    if (this.segmentMesh && this.segments?.graph === graph && this.segments.sensitivity === sensitivity) return
    if (this.segmentMesh) {
      this.clearPaint()
      this.ctx.onPaintChange(0)
    }
    this.clearSegmentOverlay()
    const score = this.segments?.graph === graph ? this.segments.score : segmentCurvature(graph, index.array, mesh.geometry.getAttribute('position').array)
    const labels = segmentLabels(graph, score, sensitivity)
    this.segments = { graph, score, labels, sensitivity }
    const colors = [0xc35251, 0x77da89, 0x64c4d1, 0x9296df, 0xd573c5, 0xf3c663]
    const counts = new Uint32Array(colors.length)
    const groupFor = (label: number) => label ? 1 + (label - 1) % (colors.length - 1) : 0
    for (const label of labels) counts[groupFor(label)] += 3
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', mesh.geometry.getAttribute('position'))
    const offsets = new Uint32Array(colors.length)
    let start = 0
    for (let group = 0; group < colors.length; group++) {
      offsets[group] = start
      geometry.addGroup(start, counts[group], group)
      start += counts[group]
    }
    const indices = new Uint32Array(index.count)
    for (let face = 0; face < labels.length; face++) {
      const group = groupFor(labels[face])
      const label = labels[face]
      for (let k = 0; k < 3; k++) {
        const i = 3 * face + k
        indices[offsets[group]++] = index.getX(i)
        const neighbor = graph.next[i]
        if (!label || (neighbor >= 0 && labels[neighbor] === label)) continue
        let edges = this.segmentEdges.get(label)
        if (!edges) {
          edges = []
          this.segmentEdges.set(label, edges)
        }
        edges.push(index.getX(i), index.getX(3 * face + (k + 1) % 3))
      }
    }
    geometry.setIndex(new THREE.BufferAttribute(indices, 1))
    const materials = colors.map(color => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.52,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, depthWrite: false, side: THREE.DoubleSide }))
    const overlay = new THREE.Mesh(geometry, materials)
    overlay.raycast = () => {}
    mesh.add(overlay)
    this.segmentMesh = overlay
  }

  private updateSegmentHover(at: { x: number; y: number } | null): void {
    const mesh = this.ctx.mesh()
    if (!mesh || !this.segmentMesh || !this.segments) return
    let label = 0
    if (at && mesh.visible) {
      this.ctx.setPickRay(at.x, at.y)
      const hit = this.ctx.raycaster.intersectObject(mesh, false)[0]
      if (hit?.faceIndex != null) label = this.segments.labels[hit.faceIndex]
    }
    if (label === this.hoverSegment) return
    this.hoverSegment = label
    const edges = this.segmentEdges.get(label)
    if (!edges) {
      if (this.segmentOutline) this.segmentOutline.visible = false
      return
    }
    if (!this.segmentOutline) {
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', mesh.geometry.getAttribute('position'))
      const material = new THREE.LineBasicMaterial({ color: 0xffdc61, depthWrite: false })
      this.segmentOutline = new THREE.LineSegments(geometry, material)
      this.segmentOutline.raycast = () => {}
      this.segmentOutline.renderOrder = this.segmentMesh.renderOrder + 1
      mesh.add(this.segmentOutline)
    }
    const geometry = this.segmentOutline.geometry
    // Release the previous GPU index before setting up a different outline.
    geometry.deleteAttribute('position')
    geometry.dispose()
    geometry.setAttribute('position', mesh.geometry.getAttribute('position'))
    geometry.setIndex(edges)
    this.segmentOutline.visible = true
  }

  private pickSegment(x: number, y: number, erase: boolean): void {
    const mesh = this.ctx.mesh()
    const index = mesh?.geometry.getIndex()
    if (!mesh || !index) return
    this.updateSegments(this.paint?.segmentSensitivity ?? 25)
    if (!this.segments) return
    this.ctx.setPickRay(x, y)
    const hit = this.ctx.raycaster.intersectObject(mesh, false)[0]
    const { labels, graph } = this.segments
    const label = hit?.faceIndex == null ? 0 : labels[hit.faceIndex]
    this.clearPaint()
    if (erase || label === 0) {
      this.ctx.onPaintChange(0)
      return
    }
    const mask = new Uint8Array(graph.count)
    for (let face = 0; face < labels.length; face++) {
      if (labels[face] !== label) continue
      mask[face] = 1
      for (let k = 0; k < 3; k++) this.ctx.regions.markVertex(graph.corners[face * 3 + k], false)
    }
    this.finishFaceSelection(graph, mask, false)
    const attr = this.ctx.paintAttr()
    if (attr) attr.needsUpdate = true
    this.ctx.invalidate()
    this.ctx.onPaintChange(this.ctx.regions.paintCount)
  }

  /** The last wand pick, and the marking as it stood before it. */
  private lastWand: { seed: number; erase: boolean; before: Uint32Array; beforeFaces?: Uint8Array } | null = null
  private wandFrame = 0
  private wandFaces: { index: THREE.BufferAttribute; mask: Uint8Array } | null = null
  private unmarkedFaces: THREE.Mesh | null = null

  selectedWandFaces(index: THREE.BufferAttribute): Uint8Array | undefined {
    return this.wandFaces?.index === index ? this.wandFaces.mask : undefined
  }

  setExactFaces(mask: Uint8Array, colorHex: string): void {
    const graph = this.triangleGraph()
    if (!graph || mask.length !== graph.count) return
    this.clearPaint()
    this.ctx.setPaintColor(colorToRgb(colorHex))
    this.finishFaceSelection(graph, mask, true)
    const attr = this.ctx.paintAttr()
    if (attr) attr.needsUpdate = true
    this.ctx.invalidate()
    this.ctx.onPaintChange(this.ctx.regions.paintCount)
  }

  private copyFaceSelection(index: THREE.BufferAttribute, graph: TriangleGraph): Uint8Array {
    const current = this.selectedWandFaces(index)
    if (current) return current.slice()
    const mask = new Uint8Array(graph.count)
    if (!this.ctx.regions.paintCount) return mask
    for (let face = 0; face < graph.count; face++) {
      const i = 3 * face
      if (this.ctx.regions.isMarked(graph.corners[i]) && this.ctx.regions.isMarked(graph.corners[i + 1]) &&
          this.ctx.regions.isMarked(graph.corners[i + 2])) mask[face] = 1
    }
    return mask
  }

  private clearWandFaces(): void {
    this.wandFaces = null
    const correction = this.unmarkedFaces
    if (!correction) return
    correction.removeFromParent()
    // The scan owns its position, normal, color and tint attributes.
    for (const name of Object.keys(correction.geometry.attributes)) {
      if (name !== 'paint') correction.geometry.deleteAttribute(name)
    }
    correction.geometry.dispose()
    this.unmarkedFaces = null
  }

  private showWandFaces(graph: TriangleGraph, mask: Uint8Array): void {
    const mesh = this.ctx.mesh()
    const index = mesh?.geometry.getIndex()
    if (!mesh || !index) return
    this.clearWandFaces()
    this.wandFaces = { index, mask }
    // A selected vertex can belong to several faces. Where all three corners
    // were reached by different paths, redraw the unreached face in scan color.
    const bare: number[] = []
    for (let t = 0; t < graph.count; t++) {
      const j = 3 * t
      if (!mask[t] && this.ctx.regions.isMarked(graph.corners[j]) &&
          this.ctx.regions.isMarked(graph.corners[j + 1]) && this.ctx.regions.isMarked(graph.corners[j + 2])) {
        bare.push(index.getX(j), index.getX(j + 1), index.getX(j + 2))
      }
    }
    if (bare.length === 0) return
    const geometry = new THREE.BufferGeometry()
    for (const [name, attr] of Object.entries(mesh.geometry.attributes)) geometry.setAttribute(name, attr)
    geometry.setAttribute('paint', new THREE.Uint8BufferAttribute(new Uint8Array(mesh.geometry.getAttribute('position').count), 1))
    geometry.setIndex(bare)
    const correction = new THREE.Mesh(geometry, mesh.material)
    correction.renderOrder = mesh.renderOrder + 1
    correction.raycast = () => {}
    correction.frustumCulled = false
    mesh.add(correction)
    this.unmarkedFaces = correction
  }

  /** The last wand pick laid down again at the current degrees: the marking
   *  goes back to how it was before the pick, then takes (or gives back) the
   *  patch the degrees now reach. */
  private applyWand(): void {
    const w = this.lastWand
    const attr = this.ctx.paintAttr()
    const graph = this.triangleGraph()
    if (!w || !this.paint || !attr || !graph) return
    const patch = wandGrowBoth(graph, w.seed, this.paint.wandDegrees ?? 2)
    if (!this.ctx.regions.setPaintedVertices(w.before)) return
    for (const v of patch.vertices) this.ctx.regions.markVertex(v, w.erase)
    if (w.beforeFaces) {
      const mask = w.beforeFaces.slice()
      for (const t of patch.triangles) mask[t] = w.erase ? 0 : 1
      this.finishFaceSelection(graph, mask, w.erase)
    }
    attr.needsUpdate = true
    this.ctx.invalidate()
    this.ctx.onPaintChange(this.ctx.regions.paintCount)
  }

  /** The degrees slider moved: the setting changes, and the last wand pick
   *  follows it — once a frame however fast the slider is dragged. */
  setWandDegrees(degrees: number): void {
    if (!this.paint || !Number.isFinite(degrees) || this.paint.wandDegrees === degrees) return
    this.paint = { ...this.paint, wandDegrees: degrees }
    if (!this.lastWand || this.wandFrame) return
    this.wandFrame = requestAnimationFrame(() => {
      this.wandFrame = 0
      this.applyWand()
    })
  }

  /** Enlarge (+1) or Shrink (-1) the marking by one ring of triangles. */
  resizePaint(direction: 1 | -1): void {
    this.lastWand = null
    const mesh = this.ctx.mesh()
    const attr = this.ctx.paintAttr()
    const index = (mesh?.geometry as THREE.BufferGeometry | undefined)?.getIndex()
    if (!this.paint || !attr || !index) return
    const mask = this.selectedWandFaces(index)
    const graph = mask && this.triangleGraph()
    if (mask && graph) {
      const resized = resizeFaceSelection(graph, mask, direction)
      if (!this.ctx.regions.setPaintedVertices(resized.vertices)) return
      this.showWandFaces(graph, resized.mask)
    } else {
      this.clearWandFaces()
      const now = this.ctx.regions.paintedVertices()
      const resize = direction > 0 ? enlargeVertices : shrinkVertices
      if (!this.ctx.regions.setPaintedVertices(resize(index.array, now, this.ctx.graphVertex))) return
    }
    attr.needsUpdate = true
    this.ctx.invalidate()
    this.ctx.onPaintChange(this.ctx.regions.paintCount)
  }

  /** Turn the marking inside out — see RegionColors.invertPaint. Reported like
   *  the end of a gesture, so whatever follows the marking (an element that
   *  re-fits on it, a region being measured) takes the new one up the same way
   *  it would a stroke. Only a marking session's marking is turned. */
  invertPaint(): void {
    this.lastWand = null
    this.clearWandFaces()
    const mesh = this.ctx.mesh()
    const attr = this.ctx.paintAttr()
    if (!this.paint || !mesh || !attr) return
    if (mesh.geometry.userData.pointCloud) {
      const count = mesh.geometry.getAttribute('position').count
      for (let i = 0; i < count; i++) this.ctx.regions.markVertex(i, this.ctx.regions.isMarked(i))
      attr.needsUpdate = true
      this.ctx.invalidate()
      this.ctx.onPaintChange(this.ctx.regions.paintCount)
      return
    }
    const index = (mesh.geometry as THREE.BufferGeometry).getIndex()
    if (!index || !this.ctx.regions.invertPaint(index.array, this.ctx.graphVertex)) return
    attr.needsUpdate = true
    this.ctx.invalidate()
    this.ctx.onPaintChange(this.ctx.regions.paintCount)
  }

  /** One dab per few pixels along the segment the pointer covered, so a fast
   *  drag paints a stroke rather than a dotted line. */
  private stroke(x: number, y: number, erase: boolean): void {
    const index = this.ctx.mesh()?.geometry.getIndex()
    const graph = this.paint?.pixelDiameter && this.paint.selectWandFaces && index ? this.triangleGraph() : null
    const mask = graph && index ? this.copyFaceSelection(index, graph) : null
    let changed = false
    const last = this.paintLast
    const steps = last
      ? Math.min(24, Math.max(1, Math.round(Math.hypot(x - last.x, y - last.y) / 5)))
      : 1
    for (let i = 1; i <= steps; i++) {
      const t = i / steps
      const touched = this.dab(last ? last.x + (x - last.x) * t : x, last ? last.y + (y - last.y) * t : y, erase, mask, graph || null)
      changed ||= touched === true
    }
    if (graph && mask && changed) this.finishFaceSelection(graph, mask, erase)
    this.paintLast = { x, y }
    const attr = this.ctx.paintAttr()
    if (attr) attr.needsUpdate = true
    this.ctx.invalidate()
  }

  /** Physical pixel rows recovered from the two native freehand tools.
   * A subpixel triangle contributes at its projected center. Larger faces
   * can also cover one of the brush's pixel centers. */
  private screenBrushHit(clientX: number, clientY: number, diameter: number, mesh: THREE.Mesh) {
    const { camera, container } = this.ctx
    const rect = container.getBoundingClientRect()
    const scale = window.devicePixelRatio * 19.4 / diameter
    const matrix = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(mesh.matrixWorld)
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
    const project = (out: THREE.Vector3, v: THREE.Vector3) => {
      out.copy(v).applyMatrix4(matrix)
      out.x = ((out.x + 1) * rect.width / 2 + rect.left - clientX) * scale
      out.y = ((1 - out.y) * rect.height / 2 + rect.top - clientY) * scale
    }
    const halfWidths = [4, 5, 7, 7, 8, 9, 9, 9, 9, 9, 9, 9, 9, 9, 8, 7, 7, 5]
    const edge = (u: THREE.Vector3, v: THREE.Vector3, x: number, y: number) =>
      (v.x - u.x) * (y - u.y) - (v.y - u.y) * (x - u.x)
    return (tri: THREE.Triangle) => {
      project(a, tri.a); project(b, tri.b); project(c, tri.c)
      const row = Math.round((a.y + b.y + c.y) / 3) + 9
      if (Math.abs(Math.round((a.x + b.x + c.x) / 3)) <= halfWidths[row]) {
        const subpixel = Math.max(a.x, b.x, c.x) - Math.min(a.x, b.x, c.x) < 1 &&
          Math.max(a.y, b.y, c.y) - Math.min(a.y, b.y, c.y) < 1
        return subpixel ? 1 : 2
      }
      const minX = Math.ceil(Math.min(a.x, b.x, c.x)), maxX = Math.floor(Math.max(a.x, b.x, c.x))
      const last = Math.min(8, Math.floor(Math.max(a.y, b.y, c.y)))
      for (let y = Math.max(-9, Math.ceil(Math.min(a.y, b.y, c.y))); y <= last; y++) {
        const w = halfWidths[y + 9]
        for (let x = Math.max(-w, minX); x <= Math.min(w, maxX); x++) {
          const ab = edge(a, b, x, y), bc = edge(b, c, x, y), ca = edge(c, a, x, y)
          if ((ab >= 0 && bc >= 0 && ca >= 0) || (ab <= 0 && bc <= 0 && ca <= 0)) return 2
        }
      }
      return 0
    }
  }

  private brushRadius(brush: PaintBrush): number {
    if (brush.pixelDiameter === undefined) return Math.max(brush.diameter / 2, 1e-6)
    const { camera, container } = this.ctx
    const physicalHeight = Math.max(1, container.clientHeight * window.devicePixelRatio)
    return brush.pixelDiameter * (camera.top - camera.bottom) / (2 * camera.zoom * physicalHeight)
  }

  /**
   * Mark (or unmark) every triangle the brush touches, by marking its corners.
   *
   * Triangles rather than corners on their own, because a triangle is what the
   * user sees change colour: the shader tints exactly the triangles with all
   * three corners marked, so a vertex-only rule would show nothing until the
   * brush happened to cover a whole triangle, while handing the fit the two or
   * three corners that fell inside it. What is marked has to be what is
   * measured — and what is measured has to show.
   *
   * A ball around the hit point would also reach straight through a thin wall
   * and mark the far side, which is invisible from here and would quietly
   * corrupt the fit — so a triangle has to face roughly the way the surface
   * under the cursor does. That same test keeps a stroke near an edge from
   * spilling onto the face around the corner.
   */
  private dab(clientX: number, clientY: number, erase: boolean, mask: Uint8Array | null, graph: TriangleGraph | null): boolean | void {
    const mesh = this.ctx.mesh()
    const brush = this.paint
    if (!mesh || !brush || !this.ctx.paintAttr()) return

    this.ctx.setPickRay(clientX, clientY)
    const geometry = mesh.geometry as THREE.BufferGeometry
    if (geometry.userData.pointCloud) {
      this.ctx.partGroup.updateWorldMatrix(true, false)
      const localRay = this.ctx.raycaster.ray.clone().applyMatrix4(this.ctx.partGroup.matrixWorld.clone().invert())
      const radiusSq = this.brushRadius(brush) ** 2
      const position = geometry.getAttribute('position')
      const point = new THREE.Vector3()
      for (let i = 0; i < position.count; i++) {
        point.fromBufferAttribute(position, i)
        if (localRay.distanceSqToPoint(point) <= radiusSq) this.ctx.regions.markVertex(i, erase)
      }
      return
    }
    const bvh = geometry.boundsTree
    const index = geometry.getIndex()
    if (!bvh || !index) return
    const idx = index.array
    const pos = geometry.getAttribute('position').array as Float32Array
    const { inverse, includes } = selectionDepth(mesh, this.ctx.camera)
    const through = brush.backfaces === true
    const radius = this.brushRadius(brush)
    const footprint = brush.pixelDiameter && brush.selectWandFaces
      ? this.screenBrushHit(clientX, clientY, brush.pixelDiameter, mesh) : null
    const brushFaces = footprint && graph ? new Set<number>() : null
    const subpixelFaces = new Set<number>()
    let centerFace: number | undefined
    let touched = false
    const ray = this.ctx.raycaster.ray.clone().applyMatrix4(inverse)
    const box = new THREE.Box3()
    const midpoint = new THREE.Vector3()
    let face: THREE.Vector3 | null = null
    const centre = this.paintSphere.center
    if (!through) {
      const hit = this.ctx.raycaster.intersectObject(mesh, false)[0]
      if (typeof hit?.faceIndex !== 'number') return
      centerFace = hit.faceIndex
      centre.copy(hit.point).applyMatrix4(inverse)
      const f = hit.faceIndex * 3
      face = this.faceNormal(pos, idx[f], idx[f + 1], idx[f + 2])
      if (!face) return
    }
    this.paintSphere.radius = radius
    const sphere = this.paintSphere
    const regions = this.ctx.regions
    const near = this.scratchA
    const edge1 = this.scratchB
    const edge2 = this.scratchC
    const own = this.ctx.graphVertex

    bvh.shapecast({
      intersectsBounds: bounds => {
        const touches = through || footprint ? ray.intersectsBox(box.copy(bounds).expandByScalar(radius * (footprint ? 1.5 : 1))) : sphere.intersectsBox(bounds)
        return touches ? INTERSECTED : NOT_INTERSECTED
      },
      intersectsTriangle: (tri, triIndex) => {
        let sample = 0
        if (footprint) {
          sample = footprint(tri)
          if (!sample) return false
          if (face && edge1.subVectors(tri.b, tri.a).cross(edge2.subVectors(tri.c, tri.a)).dot(face) <= 0) return false
        } else if (through) {
          // A circular footprint swept along the viewing ray reaches every depth,
          // including a rear sheet when the centre of the dab is over a gap.
          if (!ray.intersectTriangle(tri.a, tri.b, tri.c, false, near) &&
              ray.distanceSqToSegment(tri.a, tri.b) > radius * radius &&
              ray.distanceSqToSegment(tri.b, tri.c) > radius * radius &&
              ray.distanceSqToSegment(tri.c, tri.a) > radius * radius) return false
        } else {
          tri.closestPointToPoint(centre, near)
          if (near.distanceToSquared(centre) > radius * radius) return false
          edge1.subVectors(tri.b, tri.a)
          edge2.subVectors(tri.c, tri.a)
          if (edge1.cross(edge2).dot(face!) <= 0) return false
        }
        if (!includes(tri.getMidpoint(midpoint), through)) return false
        if (brushFaces) {
          brushFaces.add(triIndex)
          if (sample === 1) subpixelFaces.add(triIndex)
          return false
        }
        const f = triIndex * 3
        if (mask) mask[triIndex] = erase ? 0 : 1
        touched = true
        regions.markVertex(own(idx[f]), erase)
        regions.markVertex(own(idx[f + 1]), erase)
        regions.markVertex(own(idx[f + 2]), erase)
        return false
      },
    })
    if (brushFaces && mask && graph) {
      for (const face of brushFaces) {
        const j = 3 * face
        // A centroid in a corner pixel can reach a lone subpixel facet
        // across a vertex. Keep direct picks, separate mesh islands and
        // boundary facets sharing an edge with the rest of this dab.
        if (subpixelFaces.has(face) && face !== centerFace && brushFaces.size > 1) {
          const a = graph.next[j], b = graph.next[j + 1], c = graph.next[j + 2]
          if (a >= 0 && b >= 0 && c >= 0 && !brushFaces.has(a) && !brushFaces.has(b) && !brushFaces.has(c)) continue
        }
        mask[face] = erase ? 0 : 1
        for (let k = 0; k < 3; k++) regions.markVertex(graph.corners[j + k], erase)
        touched = true
      }
    }
    return touched
  }

  private finishFaceSelection(graph: TriangleGraph, mask: Uint8Array, erase: boolean): void {
    if (erase) {
      for (let face = 0; face < mask.length; face++) if (mask[face]) {
        for (let k = 0; k < 3; k++) this.ctx.regions.markVertex(graph.corners[3 * face + k], false)
      }
    }
    this.showWandFaces(graph, mask)
  }

  /** A triangle's unit normal, or null for a degenerate sliver that has no
   *  direction to compare anything against. */
  private faceNormal(
    pos: Float32Array,
    a: number,
    b: number,
    c: number,
  ): THREE.Vector3 | null {
    const n = rawFaceNormal(pos, a, b, c, new THREE.Vector3())
    if (n.lengthSq() < 1e-24) return null
    return n.normalize()
  }

  // ---- window and lasso ----------------------------------------------------

  private beginMarquee(
    gesture: 'window' | 'lasso' | 'circle' | 'line',
    erase: boolean,
    clientX: number,
    clientY: number,
  ): void {
    const box = this.ctx.container.getBoundingClientRect()
    const origin = { left: box.left, top: box.top }
    this.marquee = {
      gesture,
      erase,
      origin,
      points: [{ x: clientX - origin.left, y: clientY - origin.top }],
    }
    this.marqueeShape.setAttribute('class', erase ? 'erase' : '')
    this.marqueeSvg.style.display = ''
    this.drawMarquee()
  }

  private extendMarquee(clientX: number, clientY: number): void {
    const m = this.marquee
    if (!m) return
    const p = { x: clientX - m.origin.left, y: clientY - m.origin.top }
    if (m.gesture !== 'lasso') {
      // A window, a circle and a line are two points and nothing else,
      // however the cursor got from one to the other.
      m.points[1] = p
    } else {
      // Thinning the trail keeps the point-in-polygon test — which runs once
      // per vertex of the scan — from carrying a thousand edges for a gesture
      // a hundred would describe.
      const last = m.points[m.points.length - 1]
      if (Math.hypot(p.x - last.x, p.y - last.y) < 4) return
      m.points.push(p)
    }
    this.drawMarquee()
  }

  private drawMarquee(): void {
    const m = this.marquee
    if (!m) return
    const outline =
      m.gesture !== 'lasso' ? twoPointOutline(m.gesture, m.points[0], m.points[1] ?? m.points[0], !!this.paint?.selectWandFaces) : m.points
    this.marqueeShape.setAttribute('points', outline.map((p) => `${p.x},${p.y}`).join(' '))
  }

  private endMarquee(): void {
    this.marquee = null
    this.marqueeSvg.style.display = 'none'
  }

  /**
   * Take every triangle the outline encloses.
   *
   * Area gestures on face selections include triangles with a corner inside.
   * Other gestures use the triangle center.
   * Visible-only gestures test occlusion at each candidate centre. Select
   * through uses the same outline at every depth of the displayed mesh.
   */
  private markMarquee(outline: { x: number; y: number }[], erase: boolean, gesture: string): void {
    const mesh = this.ctx.mesh()
    const marker = this.paint
    if (!mesh || !marker || !this.ctx.paintAttr() || outline.length < 3) return
    const geometry = mesh.geometry as THREE.BufferGeometry
    const index = geometry.getIndex()
    if (!index) return
    const pos = (geometry.getAttribute('position') as THREE.BufferAttribute).array as Float32Array
    const idx = index.array as ArrayLike<number>
    const vertexCount = pos.length / 3

    const w = this.ctx.container.clientWidth || 1
    const h = this.ctx.container.clientHeight || 1
    this.ctx.partGroup.updateWorldMatrix(true, false)
    this.ctx.camera.updateMatrixWorld()
    const toClip = new THREE.Matrix4()
      .multiplyMatrices(this.ctx.camera.projectionMatrix, this.ctx.camera.matrixWorldInverse)
      .multiply(this.ctx.partGroup.matrixWorld)

    // Every vertex projected once, rather than three times per triangle: at a
    // million triangles that is the difference between a gesture that lands
    // and one that stalls the frame. The projection is affine (parallel
    // camera), so a triangle's centre on screen is the mean of its corners'.
    const sx = new Float32Array(vertexCount)
    const sy = new Float32Array(vertexCount)
    const clipped = new Uint8Array(vertexCount)
    const p = new THREE.Vector3()
    for (let v = 0; v < vertexCount; v++) {
      p.set(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]).applyMatrix4(toClip)
      sx[v] = ((p.x + 1) / 2) * w
      sy[v] = ((1 - p.y) / 2) * h
      // Outside the depth range is behind a clipping plane, so it is not on
      // screen and must not be marked from here.
      clipped[v] = p.z < -1 || p.z > 1 ? 1 : 0
    }

    if (geometry.userData.pointCloud) {
      const test = polygonTester(outline)
      for (let v = 0; v < vertexCount; v++) {
        if (!clipped[v] && test(sx[v], sy[v])) this.ctx.regions.markVertex(v, erase)
      }
      this.ctx.paintAttr()!.needsUpdate = true
      this.ctx.invalidate()
      return
    }

    // The view direction in the part's own coordinates, so the facing test is
    // a dot product against the triangle's own normal with no per-triangle
    // matrix work.
    const viewLocal = new THREE.Vector3(0, 0, -1)
      .applyQuaternion(this.ctx.camera.quaternion)
      .applyMatrix3(new THREE.Matrix3().setFromMatrix4(this.ctx.partGroup.matrixWorld).invert())
    const through = marker.backfaces === true
    const depth = selectionDepth(mesh, this.ctx.camera)

    const test = polygonTester(outline)
    const regions = this.ctx.regions
    const own = this.ctx.graphVertex
    const before = regions.paintCount
    const boxHit = marker.selectWandFaces && (gesture === 'line' || (gesture === 'window' && !through))
      ? rectangleTriangleTester(outline) : null
    const useCorners = marker.selectWandFaces && !boxHit
    const inside = useCorners ? Uint8Array.from(sx, (x, v) => Number(test(x, sy[v]))) : null
    const stroke = marker.selectWandFaces && gesture === 'lasso' && !through
      ? outline.slice(1).map((end, i) => rectangleTriangleTester(linePoints(outline[i], end)))
      : []
    let strokeLeft = Infinity, strokeTop = Infinity, strokeRight = -Infinity, strokeBottom = -Infinity
    if (stroke.length) for (const point of outline) {
      strokeLeft = Math.min(strokeLeft, point.x - LINE_HALF_WIDTH)
      strokeRight = Math.max(strokeRight, point.x + LINE_HALF_WIDTH)
      strokeTop = Math.min(strokeTop, point.y - LINE_HALF_WIDTH)
      strokeBottom = Math.max(strokeBottom, point.y + LINE_HALF_WIDTH)
    }
    const graph = marker.selectWandFaces ? this.triangleGraph() : null
    const mask = graph ? this.copyFaceSelection(index, graph) : null
    let touched = false
    for (let f = 0; f < idx.length; f += 3) {
      const a = idx[f], b = idx[f + 1], c = idx[f + 2]
      if (clipped[a] || clipped[b] || clipped[c]) continue
      const hit = boxHit ? boxHit(sx[a], sy[a], sx[b], sy[b], sx[c], sy[c])
        : inside ? inside[a] || inside[b] || inside[c] : test((sx[a] + sx[b] + sx[c]) / 3, (sy[a] + sy[b] + sy[c]) / 3)
      if (!hit) {
        if (!stroke.length || Math.max(sx[a], sx[b], sx[c]) < strokeLeft || Math.min(sx[a], sx[b], sx[c]) > strokeRight
          || Math.max(sy[a], sy[b], sy[c]) < strokeTop || Math.min(sy[a], sy[b], sy[c]) > strokeBottom) continue
        let crosses = false
        for (const overlaps of stroke) {
          if (overlaps(sx[a], sy[a], sx[b], sy[b], sx[c], sy[c])) { crosses = true; break }
        }
        if (!crosses) continue
      }
      if (!through && !facesCamera(pos, a, b, c, viewLocal)) continue
      p.set(
        (pos[3 * a] + pos[3 * b] + pos[3 * c]) / 3,
        (pos[3 * a + 1] + pos[3 * b + 1] + pos[3 * c + 1]) / 3,
        (pos[3 * a + 2] + pos[3 * b + 2] + pos[3 * c + 2]) / 3,
      )
      if (!depth.includes(p, through)) continue
      if (mask) mask[f / 3] = erase ? 0 : 1
      touched = true
      regions.markVertex(own(a), erase)
      regions.markVertex(own(b), erase)
      regions.markVertex(own(c), erase)
    }
    if (graph && mask && touched) {
      this.finishFaceSelection(graph, mask, erase)
      this.ctx.invalidate()
    }
    if (regions.paintCount !== before) {
      this.ctx.paintAttr()!.needsUpdate = true
      this.ctx.invalidate()
    }
  }

  /** Whether the brush takes marking away rather than laying it down: the
   *  right button always does, the switch says what the left one does, and Alt
   *  turns whichever of those applies around. */
  private eraseFor(rightButton: boolean, alt: boolean): boolean {
    if (!this.paint) return false
    return rightButton ? !alt : this.paint.erase !== alt
  }

  private onPaintMove = (e: PointerEvent): void => {
    if (!this.paint || this.gestureOf(this.paint) === null) return
    if (this.marquee) {
      this.extendMarquee(e.clientX, e.clientY)
      return
    }
    const erasing = this.eraseFor((e.buttons & 2) !== 0, e.altKey)
    if (erasing !== this.paintErasing) {
      this.paintErasing = erasing
      this.updateRingColor()
    }
    if (!this.painting) return
    // Buffered, not painted here: pointermove can outrun the display several
    // times over, and each dab is a raycast plus a BVH sweep. The rAF loop
    // drains the buffer once per frame — the same coalescing the hover path
    // gets.
    this.flushPendingDab()
    this.strokeQueue.push({ x: e.clientX, y: e.clientY, erase: erasing })
  }

  /** Land the dabs for every position a stroke buffered since the last frame.
   *  Positions that have not covered a dab's worth of ground are folded into
   *  the segment their successor draws — the stroke stays continuous, the work
   *  stays proportional to distance covered rather than to the mouse's report
   *  rate. The last position is always dabbed: it is where the cursor is, and
   *  where the stroke must end. */
  drainStroke(): void {
    const queue = this.strokeQueue
    if (queue.length === 0) return
    this.strokeQueue = []
    for (let i = 0; i < queue.length; i++) {
      const p = queue[i]
      const last = this.paintLast
      if (i < queue.length - 1 && last && Math.hypot(p.x - last.x, p.y - last.y) < 4) continue
      this.stroke(p.x, p.y, p.erase)
    }
  }

  private onPaintUp = (e: PointerEvent): void => {
    if (!this.painting || (e.button !== 0 && e.button !== 2)) return
    this.endStroke()
  }

  /**
   * Abandon the live gesture: a second finger has landed, so the hand is
   * navigating and never meant to mark at all.
   *
   * Dropped rather than finished — the opening dab is still being held, the
   * marquee is thrown away instead of committed, and anything the finger did
   * manage to lay down in the moment before its partner arrived stays, because
   * marking has no undo finer than the rub-out brush.
   */
  endGesture(): void {
    this.pendingDab = null
    if (!this.painting) return
    this.strokeQueue.length = 0
    this.painting = false
    this.paintLast = null
    this.endMarquee()
    this.ctx.onPaintChange(this.ctx.regions.paintCount)
  }

  private endStroke(): void {
    // A tap that never moved still marks: its dab has been waiting for exactly
    // this. A short fast stroke can likewise end with its tail still buffered
    // for the next frame — land both now, or the mark stops short of where the
    // gesture got to.
    this.flushPendingDab()
    this.drainStroke()
    this.painting = false
    this.paintLast = null
    const m = this.marquee
    if (m) {
      // A window needs its second corner and a lasso needs enough of a loop to
      // enclose anything; either way an accidental click marks nothing rather
      // than sweeping the whole part.
      const outline =
        m.gesture !== 'lasso'
          ? m.points.length > 1
            ? twoPointOutline(m.gesture, m.points[0], m.points[1], !!this.paint?.selectWandFaces)
            : []
          : m.points
      this.endMarquee()
      if (outline.length >= 3) this.markMarquee(outline, m.erase, m.gesture)
    }
    // One report per gesture: the fit behind it is worth running when the user
    // lifts the button, not sixty times a second while they draw.
    this.ctx.onPaintChange(this.ctx.regions.paintCount)
  }

  /**
   * Lay the brush footprint on the surface under the cursor.
   *
   * The ring is flat and the scan is not, so it is a reading of where a stroke
   * would land rather than a tracing of it — the same bargain every CAD brush
   * cursor makes, and at a brush width that is small against the feature being
   * marked the difference does not show.
   */
  updateBrushRing(at: { x: number; y: number } | null): void {
    // Runs at most once per frame, and only because the cursor (or the brush's
    // settings) moved — either way the ring is worth redrawing, even when the
    // change is just the ring going away.
    this.ctx.invalidate()
    const mesh = this.ctx.mesh()
    if (this.paint?.gesture === 'segments') this.updateSegmentHover(at)
    if (!this.paint || this.gestureOf(this.paint) !== 'brush' || !at || !mesh?.visible) {
      this.brushRing.visible = false
      return
    }
    this.ctx.setPickRay(at.x, at.y)
    const hit = this.ctx.raycaster.intersectObject(mesh, false)[0]
    if (!hit || hit.faceIndex === undefined || hit.faceIndex === null) {
      this.brushRing.visible = false
      return
    }
    const geometry = mesh.geometry as THREE.BufferGeometry
    const index = geometry.getIndex()
    if (!index) {
      this.brushRing.visible = false
      return
    }
    const pos = (geometry.getAttribute('position') as THREE.BufferAttribute).array as Float32Array
    const f = hit.faceIndex * 3
    const normal = this.faceNormal(pos, index.getX(f), index.getX(f + 1), index.getX(f + 2))
    if (!normal) {
      this.brushRing.visible = false
      return
    }
    this.ctx.partGroup.updateWorldMatrix(true, false)
    const centre = this.ctx.partGroup.worldToLocal(this.scratchD.copy(hit.point))
    this.brushRing.position.copy(centre)
    this.brushRing.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal)
    this.brushRing.scale.setScalar(this.brushRadius(this.paint))
    this.brushRing.visible = true
  }

  /** Dress the footprint and the marquee in the scheme's accents. The window
   *  and lasso outlines are CSS, so the theme lands on them as custom
   *  properties — the stylesheet's own values are the default scheme's. */
  setTheme(theme: ViewTheme): void {
    this.accents = theme.accents
    const s = this.marqueeSvg.style
    s.setProperty('--marquee-stroke', theme.accents.marqueeStroke)
    s.setProperty('--marquee-fill', theme.accents.marqueeFill)
    s.setProperty('--marquee-erase-stroke', theme.accents.marqueeEraseStroke)
    s.setProperty('--marquee-erase-fill', theme.accents.marqueeEraseFill)
    this.updateRingColor()
  }

  /** Erasing shows in the ring's own colour, so the mode is visible where the
   *  user is looking rather than only in the panel. */
  private updateRingColor(): void {
    if (!this.paint) return
    this.brushRingMaterial.color.set(
      this.paintErasing ? this.accents.brushErase : this.accents.brushRing ?? this.paint.color,
    )
    this.ctx.invalidate()
  }

  /** Abandon whatever gesture is in flight — the mesh it was marking is gone.
   *  The mask itself is the compositor's to drop. */
  meshDisposed(): void {
    this.clearSegmentOverlay()
    this.segments = null
    this.painting = false
    this.paintLast = null
    this.strokeQueue.length = 0
    this.endMarquee()
  }

  dispose(): void {
    this.clearSegmentOverlay()
    this.segments = null
    this.clearWandFaces()
    this.ctx.container.removeEventListener('contextmenu', this.onMarkContextMenu)
    document.removeEventListener('pointermove', this.onPaintMove)
    document.removeEventListener('pointerup', this.onPaintUp)
    document.removeEventListener('pointercancel', this.onPaintUp)
    this.brushRing.geometry.dispose()
    this.brushRingMaterial.dispose()
    this.marqueeSvg.remove()
  }
}
