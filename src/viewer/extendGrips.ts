// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Grips for extending the element being made — one per end of a cylinder,
 * one per edge of a plane — the gizmo a section plane wears: an arrow
 * that slides it, two rings that tilt it — and the grips a plugin puts on
 * something of its own being set up: arrows and rings, named by the plugin.
 * Live only while a draft is open, and always on top of everything — a grip
 * that could hide inside the part it belongs to would be a grip that cannot
 * be grabbed.
 */
import * as THREE from 'three'
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js'
import { CYLINDER_SIDES, PLANE_SIDES, type ExtendSide } from '../core/elements/extend'
import type { SectionFrame } from '../core/section/frame'
import type { FitData, Vec3 } from '../core/types'
import { lengthDecimals } from '../core/units'
import { MaterialRetirement } from './retireMaterials'

/** A plugin grip's side: a name of the plugin's own, none of the app's. */
export type PluginGripSide = string & {}

/** What a grip moves: one side of an element being extended; on the gizmo
 *  a section plane wears, its offset along its normal (the arrow) or its
 *  tilt about one of its in-plane axes (the two rings); on something a
 *  plugin sets up, whatever the plugin names the grip for. */
export type GripSide = ExtendSide | 'offset' | 'tiltU' | 'tiltV' | PluginGripSide

/** A grip a plugin puts on something of its own: an arrow along `dir`, or a
 *  ring about it, in the part's coordinates. */
export interface PluginGrip {
  side: PluginGripSide
  shape: 'arrow' | 'ring' | 'arc'
  basis?: Vec3
  shaft?: boolean
  position: Vec3
  dir: Vec3
  /** An arrow's length, or a ring's radius: millimetres on the part, or
   *  pixels on the screen with `pixels`. */
  size: number
  /** Held at its size on the screen as the view zooms — `size` and
   *  `standoff` in pixels: an arrow on a small face that does not bury it,
   *  one on a large part still big enough to take hold of. */
  pixels?: boolean
  /** How far along `dir` an arrow stands off `position`, in the units of
   *  `size` — kept clear of a ring about the same point. */
  standoff?: number
  /** Its own colour, where it is not the one all the grips wear — the axes
   *  of a gizmo told apart. */
  color?: string
  /** The face an arrow held on the screen stands on, as closed loops in the
   *  part's coordinates, in the plane through `position` square to `dir`:
   *  zoomed in until `position` is off the screen, the arrow slides within
   *  the face to a spot in view, so it can still be taken hold of. Where it
   *  is drawn changes; what its drag does does not. */
  face?: Vec3[][]
}

/** How far inside the viewport's edges an arrow held on the screen keeps
 *  its base, in pixels, before it slides along its face: room for the
 *  arrow and the words beside it. */
const SLIDE_MARGIN_PX = 70
/** A slid arrow is drawn this share of the way from the nearest spot in
 *  view towards the viewport's middle — clear of the edges and of a panel
 *  floating over one side. */
const SLIDE_PULL = 0.3

/** How far the number field stands off its arrow's tip, in pixels. */
const FIELD_GAP_PX = 6

/** The section plane's gizmo on the screen, at any zoom: its arrow's
 *  length and its rings' radius, in pixels. */
const SECTION_ARROW_PX = 36
const SECTION_RING_PX = 90
/** The arrow on an end of a cylinder being made, its length and its width at
 *  the base, and the thickness of the bar on an edge of a plane, in pixels. Sized
 *  on the part, a grip on a bore in a large scan was wider than the bore; held on
 *  the screen it covers none of it zoomed in and can be taken hold of zoomed out. */
const END_ARROW_PX = 28
const PLANE_ARROW_PX = 18
const EDGE_BAR_PX = 6
/** An edge's bar is never shorter than this on the screen, or it could not be
 *  taken hold of on a small patch seen from far off. */
const EDGE_BAR_MIN_PX = 24

const ELEMENT_SIDES: readonly string[] = [...CYLINDER_SIDES, ...PLANE_SIDES]

/** The gizmo's own sides, as against an element's. */
export function isSectionSide(side: GripSide | null): side is 'offset' | 'tiltU' | 'tiltV' {
  return side === 'offset' || side === 'tiltU' || side === 'tiltV'
}

/** One of the app's own sides — an element's or the gizmo's. */
export function isCoreSide(side: GripSide | null): side is ExtendSide | 'offset' | 'tiltU' | 'tiltV' {
  return side !== null && (isSectionSide(side) || ELEMENT_SIDES.includes(side))
}

/** A side a plugin named. */
export function isPluginSide(side: GripSide | null): side is PluginGripSide {
  return side !== null && !isCoreSide(side)
}

/** One grip on an element being extended: where it sits, which way its side
 *  grows, and the mesh the cursor has to find to grab it. All in the part's own
 *  coordinates, like every other overlay. */
interface ExtendGrip {
  side: GripSide
  position: THREE.Vector3
  dir: THREE.Vector3
  mesh: THREE.Mesh
  material: THREE.MeshBasicMaterial
  /** A ring, turned about `dir`, as against an arrow or a bar pulled along it. */
  ring: boolean
  /** The colour it wears when it is not lit. */
  color: string
  /** Held on the screen: its length or radius, and how far an arrow stands
   *  off `position`, in pixels — the mesh scaled again as the view zooms. */
  screen: { size: number; standoff: number } | null
  /** A bar along an edge, its length the edge's own and its thickness in pixels. */
  bar?: { span: number }
  corner?: { uSide: ExtendSide; vSide: ExtendSide; u: THREE.Vector3; v: THREE.Vector3 }
  anchor?: { position: THREE.Vector3; dir: THREE.Vector3; standoff: number }
  anchors?: { position: THREE.Vector3; dir: THREE.Vector3; standoff: number }[]
  /** The face an arrow may slide within (PluginGrip.face), and where its
   *  base is drawn now — `position` unless it slid. */
  face?: THREE.Vector3[][]
  shown?: THREE.Vector3
}

/** Everything the grips are allowed to touch outside themselves. */
export interface ExtendGripsContext {
  partGroup: THREE.Group
  raycaster: THREE.Raycaster
  /** Which way the view looks — the field on an arrow stands off its tip
   *  the way the tip points on the screen. */
  camera: THREE.Camera
  /** Millimetres one pixel spans at the current zoom. */
  worldPerPixel(): number
  /** The canvas — the grips own its cursor while one is lit or held. */
  canvas: HTMLElement
  setPickRay(clientX: number, clientY: number): void
  modelRadius(): number
  invalidate(): void
  /** Take the plain left-drag off the camera while a grip is under the cursor. */
  claimDrag(on: boolean): void
  /** Ask for a hover pass on the next frame (the cursor may have left the grip
   *  while it was held). */
  requestHover(): void
  /** A grip being dragged: which side, and how far it has come since the
   *  drag began — millimetres pulled out (negative in) for an arrow or a
   *  bar, degrees turned for a ring. `pointer` is where the cursor is, in
   *  client pixels, on an arrow's move — for a plugin that snaps the end to
   *  what lies under it. */
  onExtendDrag(side: GripSide, delta: number, phase: 'start' | 'move' | 'end', pointer?: { x: number; y: number }): void
  /** The grip the user has hold of — lit under the cursor, or held in a drag
   *  after the cursor has wandered off it — or null for none. The ghost marks
   *  that side of itself, so a hand on a grip can see the edge it is moving. */
  onActiveSide(side: GripSide | null): void
  /** The number field on a feature grip: the text typed and entered — a
   *  number, or whatever the owner's numbers are written as — or the field
   *  closed with Escape. */
  onFieldCommit(side: GripSide, text: string, quiet?: boolean, restoring?: boolean): boolean | void
  onFieldClose(): void
}

export class ExtendGrips {
  private handleGroup = new THREE.Group()
  private handles: ExtendGrip[] = []
  /** The grip meshes alone, kept beside the grips: the hover test runs every
   *  frame the cursor moves, and mapping the list out afresh each time is a
   *  per-frame allocation for an array that only changes when the grips do. */
  private handleMeshes: THREE.Mesh[] = []
  private handleCleanup: (() => void)[] = []
  /** A grip's material is disposed after the next render, so the grips
   *  built again for a refit reuse its compiled shader: see retireMaterials. */
  private retired = new MaterialRetirement()
  private handleColor = '#ffffff'
  /** What the grips are currently built for: the element being extended,
   *  and/or the section plane being offset. Kept so either can be changed
   *  without the other being forgotten. */
  private fit: FitData | null = null
  private plane: SectionFrame | null = null
  private planeSlides = true
  private feature: readonly PluginGrip[] = []
  private alignment: readonly PluginGrip[] = []
  /** The number field on a feature grip — its DOM label, the input in it,
   *  and which grip it stands on. Kept apart from the grips, which are
   *  rebuilt on every change of the number: the field moves with its grip
   *  and keeps what is being typed. */
  private fieldGroup = new THREE.Group()
  private field: { side: GripSide; label: CSS2DObject; input: HTMLInputElement; unit: HTMLElement; value: number; expression?: string; typed: boolean; live: boolean } | null = null
  private hoveredHandle: GripSide | null = null
  private pathStation: { point: Vec3; tangent: Vec3 } | null = null
  /** The view the grips held on the screen were last fitted to: what a
   *  pixel was worth, and which way the camera looked. */
  private pixel = 0
  private viewTurn = new THREE.Quaternion()
  private viewAt = new THREE.Vector3()
  private viewSize = new THREE.Vector2()
  /** How far each side's arrow slid off its `position`, as last placed: a
   *  drag keeps it, so the arrow does not wander from under the hand while
   *  its face moves. */
  private slid = new Map<GripSide, THREE.Vector3>()
  /** What was last reported through onActiveSide, so it is only said when it
   *  changes. */
  private activeSide: GripSide | null = null
  private handleDrag: {
    side: GripSide
    /** Where the grip sat and which way it grows — or, for a ring, the pivot
     *  and the axis it turns about — in world coordinates, where the pointer
     *  ray is cast. */
    origin: THREE.Vector3
    dir: THREE.Vector3
    /** Where the drag started — a line parameter, or an angle about the
     *  ring's axis — so what is reported is how far it has come rather than
     *  where it is. */
    start: number
    /** A ring's angle basis in its plane, and the turn so far: angles come
     *  back modulo a full circle and are unwrapped step by step, so a hand
     *  that goes round past the seam is not thrown back. */
    ring: { b1: THREE.Vector3; b2: THREE.Vector3; last: number; turned: number } | null
    /** An arrow's last reading and the cursor it was read at: a view moved
     *  under a still hand reads again there, and a cursor looking straight
     *  down the arrow, where the line gives no reading, keeps the last. */
    last?: { delta: number; x: number; y: number }
    corner?: { plane: THREE.Plane; start: THREE.Vector3; u: THREE.Vector3; v: THREE.Vector3; uSide: ExtendSide; vSide: ExtendSide }
  } | null = null
  /** Grip shapes: an arrow for an end that grows along an axis, a bar for an
   *  edge that grows across itself. Both unit-sized about their own middle. */
  private unitCone = new THREE.ConeGeometry(0.5, 1, 20)
  /** Original shaft-and-head shape for the reference-style plane edge arrows. */
  private unitPlaneArrow = (() => {
    const shaftSource = new THREE.CylinderGeometry(0.045, 0.045, 0.65, 12).translate(0, -0.175, 0)
    const headSource = new THREE.ConeGeometry(0.18, 0.35, 16).translate(0, 0.325, 0)
    const shaft = shaftSource.toNonIndexed()
    const head = headSource.toNonIndexed()
    shaftSource.dispose()
    headSource.dispose()
    const positions = new Float32Array(shaft.attributes.position.array.length + head.attributes.position.array.length)
    positions.set(shaft.attributes.position.array)
    positions.set(head.attributes.position.array, shaft.attributes.position.array.length)
    const geometry = new THREE.BufferGeometry()
    geometry.name = 'plane-arrow-handle'
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.computeVertexNormals()
    shaft.dispose()
    head.dispose()
    return geometry
  })()
  /** A feature's arrow: longer and slimmer than an element's grip, the
   *  shape of a CAD manipulator, so it reads as a direction and leaves the
   *  face it stands on in view. */
  private unitSlimCone = new THREE.ConeGeometry(0.22, 1, 20)
  private unitBox = new THREE.BoxGeometry(1, 1, 1)
  /** A ring of unit radius, its tube a fixed share of it — thick enough to
   *  take hold of, thin enough to read as a line. */
  private unitRing = new THREE.TorusGeometry(1, 0.045, 10, 72)
  private unitAxisArc = new THREE.TorusGeometry(1, 0.065, 10, 32, Math.PI / 2)
  private unitPlaneTurn = (() => {
    const arc = new THREE.TorusGeometry(1, 0.12, 8, 32, Math.PI * 1.4)
    const parts: THREE.BufferGeometry[] = [arc]
    for (const [angle, sign] of [[0, -1], [Math.PI * 1.4, 1]]) {
      const direction = new THREE.Vector3(-Math.sin(angle) * sign, Math.cos(angle) * sign, 0)
      const head = new THREE.ConeGeometry(0.34, 0.65, 12)
      head.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction))
      head.translate(Math.cos(angle), Math.sin(angle), 0)
      parts.push(head)
    }
    const arrays = parts.map(p => { const flat = p.toNonIndexed(); const a = new Float32Array(flat.attributes.position.array); flat.dispose(); p.dispose(); return a })
    const positions = new Float32Array(arrays.reduce((n,a) => n+a.length,0))
    let offset = 0
    for (const a of arrays) { positions.set(a, offset); offset += a.length }
    const result = new THREE.BufferGeometry()
    result.name = 'plane-rotation-handle'
    result.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    result.computeVertexNormals()
    return result
  })()

  constructor(private ctx: ExtendGripsContext) {
    ctx.partGroup.add(this.handleGroup)
    ctx.partGroup.add(this.fieldGroup)
    // A grip dragged off the edge of the viewport keeps pulling, and one
    // released outside it — or taken back by the system mid-drag — still lets
    // go rather than staying stuck to the pointer.
    document.addEventListener('pointermove', this.onHandleMove)
    document.addEventListener('pointerup', this.onHandleUp)
    document.addEventListener('pointercancel', this.onHandleUp)
  }

  /**
   * Put grips on the element being made, or take them away with null.
   *
   * The fit handed in is the one being *drawn* — already carrying whatever it
   * has been extended by — so the grips sit on the ends and edges the user can
   * see, and follow them as the numbers change. Anything else (a sphere, a
   * point, a line) has no size to give and gets none.
   */
  setHandles(fit: FitData | null, color: string): void {
    this.fit = fit
    this.handleColor = color
    this.rebuild()
  }

  /** Put the gizmo on a section plane — an arrow along its normal whose drag
   *  is the offset, and a ring about each in-plane axis whose drag tilts the
   *  plane about it — or take it away with null. A plane that does not
   *  `slide` (a shadow's, drawn where the part is) has the rings alone. */
  setPlaneHandles(frame: SectionFrame | null, color: string, slides = true): void {
    this.plane = frame
    this.planeSlides = slides
    this.handleColor = color
    this.rebuild()
  }

  /** Put a plugin's grips on something of its own being set up, in the
   *  part's coordinates — or take them away with an empty list. */
  setFeatureGrips(grips: readonly PluginGrip[], color: string): void {
    this.feature = grips
    this.handleColor = color
    this.rebuild()
  }

  setConstructPathGrip(station: { point: Vec3; tangent: Vec3 } | null): void {
    this.pathStation = station
    this.rebuild()
  }

  setAlignmentGrips(grips: readonly PluginGrip[]): void {
    this.alignment = grips
    this.rebuild()
  }

  /**
   * The number field on a feature grip, or none. While the grip is being
   * dragged the field only reads; once the hand lets go it takes typing —
   * Enter commits, Escape closes — and is left where it is, since the grip
   * stays where the number put it. A field with a value being typed is
   * not written over by the store's value, or the keystrokes would be
   * lost to the very number they are changing; one only focused — as it
   * is after every drag — follows the number set anywhere else.
   */
  setField(field: { side: GripSide; value: number; unit: string; text?: string; live?: boolean } | null): void {
    if (!field) {
      this.dropField()
      return
    }
    if (!this.field || this.field.side !== field.side) {
      this.dropField()
      const div = document.createElement('div')
      div.className = 'viewport-label grip-field'
      const input = document.createElement('input')
      input.type = 'text'
      input.inputMode = 'decimal'
      input.spellcheck = false
      input.dataset.test = 'grip-field'
      input.title = 'The number this grip drags — type a value and press Enter; Escape closes the field'
      const unit = document.createElement('i')
      div.append(input, unit)
      // The label layer takes no pointer events, so a field on it has to
      // ask for them itself — and keep them from the viewport under it,
      // whose navigator would otherwise take the press.
      div.style.pointerEvents = 'auto'
      const stop = (e: Event) => e.stopPropagation()
      div.addEventListener('pointerdown', stop)
      div.addEventListener('pointerup', stop)
      div.addEventListener('wheel', stop)
      let original = ''
      let lastApplied: string | null = null
      const commit = (quiet = false) => {
        const text = input.value.trim()
        if (!this.field || this.field.input !== input || (!text && !this.field.live)) return
        if (text === lastApplied && !input.validity.customError) return
        const accepted = this.ctx.onFieldCommit(this.field.side, text, quiet) !== false
        input.setCustomValidity(accepted ? '' : 'Check this dimension.')
        if (accepted) lastApplied = text
        return accepted
      }
      input.addEventListener('input', () => {
        if (this.field?.input !== input) return
        this.field.typed = true
        if (this.field.live) commit(true)
      })
      input.addEventListener('focus', () => {
        original = this.field?.live ? this.field.expression ?? String(this.field.value) : input.value
        lastApplied = null
        if (this.field?.input === input) this.field.typed = false
      })
      input.addEventListener('blur', () => {
        if (this.field?.input === input && this.field.live && this.field.typed) commit()
      })
      input.addEventListener('keydown', (e) => {
        e.stopPropagation()
        if (e.key === 'Enter') {
          if ((!this.field?.live || this.field.typed) && commit() === false) return
          if (this.field?.input === input) this.field.typed = false
          input.blur()
        } else if (e.key === 'Escape') {
          if (this.field?.live && lastApplied !== null) this.ctx.onFieldCommit(this.field.side, original, false, true)
          if (this.field?.input === input) this.field.typed = false
          this.ctx.onFieldClose()
        }
      })
      const label = new CSS2DObject(div)
      this.fieldGroup.add(label)
      this.field = { side: field.side, label, input, unit, value: Number.NaN, typed: false, live: false }
    }
    const f = this.field
    f.live = !!field.live
    f.expression = field.text
    f.unit.textContent = field.unit
    f.input.readOnly = this.handleDrag !== null
    // Only a settled value is shown: not the one under a hand still typing.
    // Given text — what the number is written as — the field shows that,
    // with the value it comes to as its tooltip.
    // Two decimals in millimetres; in inches one more, as every length reads.
    const mmPlaces = field.live && field.side === 'radius' ? 5 : 2
    const places = field.unit === 'in' ? lengthDecimals(mmPlaces, 'in') : mmPlaces
    const round = (v: number): number => Math.round(v * 10 ** places) / 10 ** places
    const shown = field.text ?? String(round(field.value))
    const focused = document.activeElement === f.input
    if (!(focused && f.typed) && (f.value !== field.value || f.input.value !== shown)) {
      f.input.value = shown
      // Still in hand, the new number is selected as the old one was, so
      // what is typed next replaces it.
      if (focused) f.input.select()
    }
    f.input.title = f.live ? 'Type a size to preview it on the part' : field.text ? `${field.text} = ${round(field.value)} ${field.unit}` : 'The number this grip drags — type a value and press Enter; Escape closes the field'
    f.value = field.value
    this.placeField()
  }

  private dropField(): void {
    if (!this.field) return
    this.fieldGroup.remove(this.field.label)
    this.field.label.element.remove()
    this.field = null
    this.ctx.invalidate()
  }

  /** The field stands off the tip of its grip's arrow — its edge nearest
   *  the tip a few pixels past it, the way the tip points on the screen, so
   *  it covers none of the arrow — or on its ring's middle. */
  private placeField(): void {
    const f = this.field
    if (!f) return
    const grip = this.handles.find((h) => h.side === f.side)
    if (!grip) {
      f.label.visible = false
      this.ctx.invalidate()
      return
    }
    f.label.visible = true
    if (grip.ring) {
      f.label.position.copy(grip.position)
      f.label.center.set(0.5, 0.5)
    } else {
      const length = grip.mesh.scale.y
      f.label.position
        .copy(grip.mesh.position)
        .addScaledVector(grip.dir, length / 2 + FIELD_GAP_PX * this.pixel)
      this.ctx.partGroup.updateWorldMatrix(true, false)
      const onScreen = grip.dir
        .clone()
        .transformDirection(this.ctx.partGroup.matrixWorld)
        .applyQuaternion(this.ctx.camera.quaternion.clone().invert())
      // Scaled so the larger part is 1: a field off a slanting tip puts its
      // corner there. Seen end on, the arrow points nowhere on the screen,
      // and the field stands to its right.
      const m = Math.max(Math.abs(onScreen.x), Math.abs(onScreen.y))
      const [x, y] = m < 0.2 ? [1, 0] : [onScreen.x / m, onScreen.y / m]
      f.label.center.set(0.5 - x / 2, 0.5 + y / 2)
    }
    this.ctx.invalidate()
  }

  /**
   * Keep the grips held on the screen at their size as the view zooms, and
   * the field off its arrow's tip as the view turns. Called every frame;
   * a no-op on the frames the view has not moved.
   */
  /** Put the grips away while the brush has both plain drags: they could not be
   *  taken hold of, and nothing should stand in the way of what is being brushed.
   *  Called every frame. */
  putAwayWhile(marking: boolean): void {
    if (this.handleGroup.visible !== marking) return
    this.handleGroup.visible = !marking
    this.ctx.invalidate()
  }

  followView(): void {
    const pixel = this.ctx.worldPerPixel()
    const zoomed = pixel !== this.pixel
    const turned = !this.viewTurn.equals(this.ctx.camera.quaternion)
    const panned = !this.viewAt.equals(this.ctx.camera.position)
    const resized = this.viewSize.x !== this.ctx.canvas.clientWidth || this.viewSize.y !== this.ctx.canvas.clientHeight
    if (!zoomed && !turned && !panned && !resized) return
    this.pixel = pixel
    this.viewTurn.copy(this.ctx.camera.quaternion)
    this.viewAt.copy(this.ctx.camera.position)
    this.viewSize.set(this.ctx.canvas.clientWidth, this.ctx.canvas.clientHeight)
    let held = false
    for (const h of this.handles) {
      if (!h.screen && !h.bar) continue
      if (!zoomed && !turned && !h.face) continue
      this.fitToScreen(h)
      held = true
    }
    if (held) this.ctx.invalidate()
    if (this.field) this.placeField()
    // The view moved under a hand holding an arrow still: what lies under
    // the cursor now is read again, so a snapped end follows the zoom.
    const drag = this.handleDrag
    if (drag && !drag.ring && !drag.corner && drag.last) {
      const t = this.paramAlong(drag.origin, drag.dir, drag.last.x, drag.last.y)
      if (t !== null && Number.isNaN(drag.start)) drag.start = t - drag.last.delta
      const delta = t === null ? drag.last.delta : t - drag.start
      drag.last.delta = delta
      this.ctx.onExtendDrag(drag.side, delta, 'move', { x: drag.last.x, y: drag.last.y })
    }
  }

  /** Where an arrow's base is drawn in part coordinates — its own place, or
   *  the spot on its face it slid to; null for no such grip. */
  shownAt(side: GripSide): THREE.Vector3 | null {
    const h = this.handles.find((g) => g.side === side && !g.ring)
    return h ? (h.shown ?? h.position).clone() : null
  }

  /**
   * Where an arrow with a face draws its base: its own `position` while the
   * arrow (base to tip, `reach` long along `dir`) is well inside the view;
   * otherwise the spot of the face nearest to where the base would show,
   * pulled into the view and a little towards its middle. While a drag is
   * on, the arrow keeps the slide it had, so it stays under the hand.
   */
  private slideBase(h: ExtendGrip, reach: number): THREE.Vector3 {
    const kept = this.slid.get(h.side)
    if (this.handleDrag && kept) return h.position.clone().add(kept)
    const placed = this.slidePoint(h, reach) ?? h.position.clone()
    this.slid.set(h.side, placed.clone().sub(h.position))
    return placed
  }

  private slidePoint(h: ExtendGrip, reach: number): THREE.Vector3 | null {
    const face = h.face
    const rect = this.ctx.canvas.getBoundingClientRect()
    if (!face || rect.width < 2 * SLIDE_MARGIN_PX + 10 || rect.height < 2 * SLIDE_MARGIN_PX + 10) return null
    this.ctx.partGroup.updateWorldMatrix(true, false)
    const world = this.ctx.partGroup.matrixWorld
    const camera = this.ctx.camera
    camera.updateMatrixWorld()
    // Client pixels of a point of the part.
    const screen = (p: THREE.Vector3) => {
      const q = p.clone().applyMatrix4(world).project(camera)
      return new THREE.Vector2(rect.left + ((q.x + 1) / 2) * rect.width, rect.top + ((1 - q.y) / 2) * rect.height)
    }
    const x0 = rect.left + SLIDE_MARGIN_PX, x1 = rect.right - SLIDE_MARGIN_PX
    const y0 = rect.top + SLIDE_MARGIN_PX, y1 = rect.bottom - SLIDE_MARGIN_PX
    const inView = (p: THREE.Vector2) => p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1
    const base = screen(h.position)
    const tip = screen(h.position.clone().addScaledVector(h.dir, reach))
    if (inView(base) && inView(tip)) return null
    const target = new THREE.Vector2(Math.min(x1, Math.max(x0, base.x)), Math.min(y1, Math.max(y0, base.y)))
    target.lerp(new THREE.Vector2((rect.left + rect.right) / 2, (rect.top + rect.bottom) / 2), SLIDE_PULL)
    // The face on the screen: inside it, the spot under the target on the
    // face's plane; outside, the nearest point of its outline.
    const loops = face.map((loop) => loop.map((p) => ({ p, s: screen(p) })))
    let inside = false
    for (const loop of loops) {
      for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
        const a = loop[i].s, b = loop[j].s
        if ((a.y > target.y) !== (b.y > target.y) && target.x < a.x + ((target.y - a.y) / (b.y - a.y)) * (b.x - a.x)) inside = !inside
      }
    }
    if (inside) {
      this.ctx.setPickRay(target.x, target.y)
      const normal = h.dir.clone().transformDirection(world).normalize()
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, h.position.clone().applyMatrix4(world))
      const ray = this.ctx.raycaster.ray
      if (Math.abs(ray.direction.dot(normal)) > 0.05) {
        const hit = ray.intersectPlane(plane, new THREE.Vector3())
        if (hit) return hit.applyMatrix4(world.clone().invert())
      }
    }
    let best: THREE.Vector3 | null = null
    let bestD = Infinity
    for (const loop of loops) {
      for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
        const a = loop[j], b = loop[i]
        const ab = b.s.clone().sub(a.s)
        const l2 = ab.lengthSq()
        const t = l2 > 0 ? Math.min(1, Math.max(0, target.clone().sub(a.s).dot(ab) / l2)) : 0
        const d = a.s.clone().addScaledVector(ab, t).distanceTo(target)
        if (d < bestD) {
          bestD = d
          // A parallel view keeps proportions along a line: the point that
          // far along the side on the part.
          best = a.p.clone().lerp(b.p, t)
        }
      }
    }
    return best
  }

  /** A grip held on the screen, scaled to what a pixel is worth now — a
   *  ring about its middle, an arrow's base still its standoff off its
   *  point. */
  private fitToScreen(h: ExtendGrip): void {
    if (h.bar) {
      const thick = Math.max(EDGE_BAR_PX * this.pixel, 1e-5)
      h.mesh.scale.set(Math.max(h.bar.span, EDGE_BAR_MIN_PX * this.pixel), thick, thick)
      return
    }
    if (!h.screen) return
    const size = Math.max(h.screen.size * this.pixel, 1e-5)
    h.mesh.scale.setScalar(size)
    if (!h.ring) {
      const base = h.face ? this.slideBase(h, h.screen.standoff * this.pixel + size) : h.position
      h.shown = base.clone()
      h.mesh.position.copy(base).addScaledVector(h.dir, h.screen.standoff * this.pixel + size / 2)
    }
    if (h.anchors) {
      // Keep the small turn control on the rightmost edge in the current view,
      // away from the command panel at the left of the viewport.
      this.ctx.partGroup.updateWorldMatrix(true, false)
      h.anchor = h.anchors.reduce((best, a) => {
        const x = (p: THREE.Vector3) => p.clone().applyMatrix4(this.ctx.partGroup.matrixWorld).project(this.ctx.camera).x
        return x(a.position) > x(best.position) ? a : best
      })
    }
    if (h.anchor) h.mesh.position.copy(h.anchor.position).addScaledVector(h.anchor.dir, h.anchor.standoff * this.pixel)
  }

  private rebuild(): void {
    for (const fn of this.handleCleanup) fn()
    this.handleCleanup = []
    this.handleGroup.clear()
    this.handles = []
    this.handleMeshes = []
    this.ctx.invalidate()
    if (this.hoveredHandle !== null && this.handleDrag === null) this.setHoveredHandle(null)
    // The grips are placed below; the field follows them once they are.
    queueMicrotask(() => this.placeField())
    this.pixel = this.ctx.worldPerPixel()

    for (const g of [...this.feature, ...this.alignment]) {
      const position = new THREE.Vector3(...g.position)
      const dir = new THREE.Vector3(...g.dir).normalize()
      const screen = g.pixels ? { size: g.size, standoff: g.standoff ?? 0 } : null
      if (g.shape === 'ring' || g.shape === 'arc') {
        this.addRing(g.side, position, dir, Math.max(g.size, 1e-5), { color: g.color, screen })
        if (g.shape === 'arc') {
          const h = this.handles[this.handles.length - 1]
          h.mesh.geometry = this.unitAxisArc
          if (g.basis) {
            const u = new THREE.Vector3(...g.basis).normalize()
            h.mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(u, dir.clone().cross(u).normalize(), dir))
          }
        }
      }
      // On the part, sized to what the arrow stands on, never smaller than
      // a grip on the part would be — a hairline profile still needs a
      // handle.
      else this.addGrip(g.side, position, dir, Math.max(g.size, this.ctx.modelRadius() * 0.05, 1e-5), { slim: true, planeArrow: g.shaft, color: g.color, standoff: g.standoff, screen, face: g.face?.map((loop) => loop.map((p) => new THREE.Vector3(...p))) })
    }

    if (this.pathStation) {
      const { point, tangent } = this.pathStation
      this.addGrip('construct-path', new THREE.Vector3(...point), new THREE.Vector3(...tangent), SECTION_ARROW_PX, {
        color: '#ffc53d',
        planeArrow: true,
        screen: { size: SECTION_ARROW_PX, standoff: 3 },
      })
    }

    if (this.plane) {
      // Held on the screen at its size as the view zooms: sized on the part,
      // a gizmo zoomed in on took half the viewport, and zoomed out was a
      // speck.
      const origin = new THREE.Vector3(...this.plane.origin)
      if (this.planeSlides) {
        this.addGrip('offset', origin, new THREE.Vector3(...this.plane.normal).normalize(), SECTION_ARROW_PX, {
          screen: { size: SECTION_ARROW_PX, standoff: 0 },
        })
      }
      // A ring about each in-plane axis, both through the arrow: dragging a
      // ring carries the arrow's tip round it, so a hand on one sees where
      // the normal is going. Wider than the arrow, so neither hides it.
      const ring = { screen: { size: SECTION_RING_PX, standoff: 0 } }
      this.addRing('tiltU', origin, new THREE.Vector3(...this.plane.basisU).normalize(), SECTION_RING_PX, ring)
      this.addRing('tiltV', origin, new THREE.Vector3(...this.plane.basisV).normalize(), SECTION_RING_PX, ring)
    }

    const fit = this.fit
    if (!fit) return

    // Drawn on top of everything, so a grip on the far side of the element is
    // still grabbable.
    if (fit.kind === 'cylinder') {
      const axis = new THREE.Vector3(...fit.axis).normalize()
      const length = Math.max(fit.length, 1e-5)
      const centre = new THREE.Vector3(...fit.center)
      const half = length / 2
      const screen = { size: END_ARROW_PX, standoff: 0 }
      this.addGrip('start', centre.clone().addScaledVector(axis, -half), axis.clone().negate(), END_ARROW_PX, { screen })
      this.addGrip('end', centre.clone().addScaledVector(axis, half), axis.clone(), END_ARROW_PX, { screen })
      return
    }

    if (fit.kind === 'plane') {
      const u = new THREE.Vector3(...fit.basisU).normalize()
      const v = new THREE.Vector3(...fit.basisV).normalize()
      const eu = Math.max(fit.extentU, 1e-5)
      const ev = Math.max(fit.extentV, 1e-5)
      const centre = new THREE.Vector3(...fit.center)
      // An outward arrow at each edge, held at a usable size while zooming.
      // Keep the existing side identities and drag maths: resizing is not refitting.
      const options = { planeArrow: true, color: '#ffd400', screen: { size: PLANE_ARROW_PX, standoff: 2 } }
      this.addGrip('uMin', centre.clone().addScaledVector(u, -eu), u.clone().negate(), PLANE_ARROW_PX, options)
      this.addGrip('uMax', centre.clone().addScaledVector(u, eu), u.clone(), PLANE_ARROW_PX, options)
      this.addGrip('vMin', centre.clone().addScaledVector(v, -ev), v.clone().negate(), PLANE_ARROW_PX, options)
      this.addGrip('vMax', centre.clone().addScaledVector(v, ev), v.clone(), PLANE_ARROW_PX, options)
      for (const su of [-1, 1]) for (const sv of [-1, 1]) {
        const uSide = su < 0 ? 'uMin' : 'uMax', vSide = sv < 0 ? 'vMin' : 'vMax'
        const du = u.clone().multiplyScalar(su), dv = v.clone().multiplyScalar(sv)
        this.addGrip(`${uSide}:${vSide}`, centre.clone().addScaledVector(u, su * eu).addScaledVector(v, sv * ev), du.clone().add(dv).normalize(), PLANE_ARROW_PX, options)
        this.handles[this.handles.length - 1].corner = { uSide, vSide, u: du, v: dv }
      }
      this.addRing('planeRotate', centre, new THREE.Vector3(...fit.normal), 9, { color: '#ffd400', screen: { size: 9, standoff: 0 } })
      const turn = this.handles[this.handles.length - 1]
      turn.mesh.geometry = this.unitPlaneTurn
      turn.mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(u, v, new THREE.Vector3(...fit.normal)))
      turn.anchors = [u.clone(), u.clone().negate(), v.clone(), v.clone().negate()].map((dir, i) => ({ position: centre.clone().addScaledVector(dir, i < 2 ? eu : ev), dir, standoff: 26 }))
      this.fitToScreen(turn)
    }
  }

  /** One grip: an arrow on an axis, or a bar along an edge when the side it
   *  belongs to has an edge to lie on — `standoff` millimetres along `dir`
   *  from `position`, or held on the screen, `size` and all, with `screen`. */
  private addGrip(
    side: GripSide,
    position: THREE.Vector3,
    dir: THREE.Vector3,
    size: number,
    {
      edge,
      slim = false,
      planeArrow = false,
      color = this.handleColor,
      standoff = 0,
      screen = null,
      face,
    }: {
      edge?: { along: THREE.Vector3; span: number }
      slim?: boolean
      planeArrow?: boolean
      color?: string
      standoff?: number
      screen?: { size: number; standoff: number } | null
      face?: THREE.Vector3[][]
    } = {},
  ): void {
    const material = new THREE.MeshBasicMaterial({
      // A rebuild in the middle of a drag must not put the lit grip out.
      color: side === this.hoveredHandle ? (side.startsWith('align-') ? 0xffff00 : 0xffffff) : color,
      transparent: true,
      opacity: 0.95,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
    const mesh = new THREE.Mesh(edge ? this.unitBox : planeArrow ? this.unitPlaneArrow : slim ? this.unitSlimCone : this.unitCone, material)
    if (edge) {
      // The bar lies in the plane, along the edge, and reaches a little past it
      // on the outside so the shape it will grow into is legible.
      mesh.quaternion.setFromRotationMatrix(
        new THREE.Matrix4().makeBasis(edge.along, dir, edge.along.clone().cross(dir).normalize()),
      )
      mesh.position.copy(position)
    } else {
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)
      mesh.scale.setScalar(size)
      // Base on the end face, tip pointing the way the drag will take it.
      mesh.position.copy(position).addScaledVector(dir, standoff + size / 2)
    }
    mesh.renderOrder = 6
    mesh.userData.extendSide = side
    this.handleGroup.add(mesh)
    const grip: ExtendGrip = { side, position: position.clone(), dir: dir.clone(), mesh, material, ring: false, color, screen: edge ? null : screen, bar: edge ? { span: edge.span } : undefined, ...(face && face.length > 0 && screen && !edge ? { face } : {}) }
    this.fitToScreen(grip)
    this.handles.push(grip)
    this.handleMeshes.push(mesh)
    this.handleCleanup.push(() => this.retired.retire(material))
  }

  /** One ring: a torus about `about` through `centre`, whose drag turns the
   *  plane about that axis — which is what its `dir` records. */
  private addRing(
    side: GripSide,
    centre: THREE.Vector3,
    about: THREE.Vector3,
    radius: number,
    { color = this.handleColor, screen = null }: { color?: string; screen?: { size: number; standoff: number } | null } = {},
  ): void {
    const material = new THREE.MeshBasicMaterial({
      color: side === this.hoveredHandle ? (side.startsWith('align-') ? 0xffff00 : 0xffffff) : color,
      transparent: true,
      opacity: 0.85,
      depthTest: false,
      depthWrite: false,
    })
    const mesh = new THREE.Mesh(this.unitRing, material)
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), about)
    mesh.scale.setScalar(radius)
    mesh.position.copy(centre)
    mesh.renderOrder = 6
    mesh.userData.extendSide = side
    this.handleGroup.add(mesh)
    const grip: ExtendGrip = { side, position: centre.clone(), dir: about.clone(), mesh, material, ring: true, color, screen }
    this.fitToScreen(grip)
    this.handles.push(grip)
    this.handleMeshes.push(mesh)
    this.handleCleanup.push(() => this.retired.retire(material))
  }

  /** The grip under the cursor, if the cursor is on one. Grips are tested
   *  before anything else and ignore what is in front of them: they are drawn
   *  on top, so they have to be grabbable on top. */
  private handleAt(clientX: number, clientY: number): ExtendGrip | null {
    if (this.handles.length === 0) return null
    this.ctx.setPickRay(clientX, clientY)
    // Grips are built and moved between frames; the ray has to meet them where
    // they are now, not where the last render left them.
    this.handleGroup.updateWorldMatrix(true, true)
    const hits = this.ctx.raycaster.intersectObjects(this.handleMeshes, false)
    if (hits.length === 0) return null
    const side = hits[0].object.userData.extendSide as GripSide
    return this.handles.find((h) => h.side === side) ?? null
  }

  /** Resolve the grip under the cursor, once per frame from the hover pass.
   *  Only when nothing is being marked: while a marking gesture is armed both
   *  plain drags are the brush's, so a grip that lit up would be one the user
   *  could not grab. A grip that has gone away is still worth resolving — that
   *  is where a lit one hands the drag back after the draft it belonged to was
   *  closed under it. */
  updateHover(at: { x: number; y: number } | null, marking: boolean): void {
    if (this.handleDrag !== null) return
    if (this.handles.length === 0 && this.hoveredHandle === null) return
    this.setHoveredHandle(marking || !at ? null : (this.handleAt(at.x, at.y)?.side ?? null))
  }

  /** Light the grip under the cursor and say so with the pointer, and take the
   *  plain left-drag off the camera for as long as one is under it. */
  private setHoveredHandle(side: GripSide | null): void {
    if (this.hoveredHandle === side) return
    this.hoveredHandle = side
    this.ctx.invalidate()
    for (const h of this.handles) h.material.color.set(h.side === side ? (h.side.startsWith('align-') ? 0xffff00 : 0xffffff) : h.color)
    this.ctx.claimDrag(side !== null)
    this.ctx.canvas.style.cursor = side !== null ? 'grab' : ''
    this.syncActiveSide()
  }

  /** The side in hand is the one being dragged while a drag is on — the hover
   *  is frozen for its duration — and the lit one otherwise. */
  private syncActiveSide(): void {
    const side = this.handleDrag?.side ?? this.hoveredHandle
    if (side === this.activeSide) return
    this.activeSide = side
    this.ctx.onActiveSide(side)
  }

  /** Whether a grip is lit under the cursor or held — what is under it is
   *  the grip's, not anything drawn beneath. */
  isHovered(): boolean {
    return this.hoveredHandle !== null || this.handleDrag !== null
  }

  /** The pointer a grip in hand or under the cursor asks for, or null. The
   *  layers behind it set theirs when what they light changes — a profile
   *  region going out as an arrow slid onto it comes over it, say — so the
   *  hover pass gives the grip the last word. */
  cursor(): string | null {
    return this.handleDrag !== null ? 'grabbing' : this.hoveredHandle !== null ? 'grab' : null
  }

  /** A grip under the cursor takes the plain left-drag — the navigator has
   *  already stepped aside for it, the same way it does for the brush.
   *  Returns whether the event was taken. */
  handlePointerDown(e: PointerEvent): boolean {
    if (this.hoveredHandle === null) return false
    if (e.button !== 0 || e.shiftKey || e.ctrlKey || e.metaKey) return false
    const grip = this.handles.find((h) => h.side === this.hoveredHandle)
    if (!grip) return false
    this.beginHandleDrag(grip, e.clientX, e.clientY)
    return true
  }

  private beginHandleDrag(grip: ExtendGrip, clientX: number, clientY: number): void {
    const world = this.gripLine(grip)
    if (grip.corner) {
      const c = grip.corner
      const u = c.u.clone().transformDirection(this.ctx.partGroup.matrixWorld)
      const v = c.v.clone().transformDirection(this.ctx.partGroup.matrixWorld)
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(u.clone().cross(v).normalize(), world.origin)
      this.ctx.setPickRay(clientX, clientY)
      const start = this.ctx.raycaster.ray.intersectPlane(plane, new THREE.Vector3())
      if (!start) return
      this.handleDrag = { side: grip.side, origin: world.origin, dir: world.dir, start: 0, ring: null, corner: { plane, start, u, v, uSide: c.uSide, vSide: c.vSide } }
    } else if (grip.ring) {
      // Any two perpendiculars of the axis do for reading angles — only
      // differences are reported — as long as (b1, b2, axis) is right-handed,
      // so the angle grows with the turn it is asking for.
      const b1 = perpendicularTo(world.dir)
      const b2 = world.dir.clone().cross(b1).normalize()
      const a = this.angleAround(world.origin, world.dir, b1, b2, clientX, clientY)
      if (a === null) return
      this.handleDrag = {
        side: grip.side,
        origin: world.origin,
        dir: world.dir,
        start: a,
        ring: { b1, b2, last: a, turned: 0 },
      }
    } else {
      // Looking straight down the arrow the line gives no reading; the drag
      // starts all the same, so the end can still be snapped to the scan.
      const t = this.paramAlong(world.origin, world.dir, clientX, clientY) ?? Number.NaN
      this.handleDrag = { side: grip.side, origin: world.origin, dir: world.dir, start: t, ring: null, last: { delta: 0, x: clientX, y: clientY } }
    }
    this.ctx.canvas.style.cursor = 'grabbing'
    this.syncActiveSide()
    if (grip.corner) {
      this.ctx.onExtendDrag(grip.corner.uSide, 0, 'start')
      this.ctx.onExtendDrag(grip.corner.vSide, 0, 'start')
    } else this.ctx.onExtendDrag(grip.side, 0, 'start')
    if (this.field) this.field.input.readOnly = true
  }

  /** A grip's line in world space — the part can be sitting under an alignment,
   *  and the pointer ray is cast in world coordinates. */
  private gripLine(grip: ExtendGrip): { origin: THREE.Vector3; dir: THREE.Vector3 } {
    this.ctx.partGroup.updateWorldMatrix(true, false)
    const origin = (grip.shown ?? grip.position).clone().applyMatrix4(this.ctx.partGroup.matrixWorld)
    const dir = grip.dir
      .clone()
      .transformDirection(this.ctx.partGroup.matrixWorld)
      .normalize()
    return { origin, dir }
  }

  /**
   * Where the cursor is along a line, in millimetres from its origin: the point
   * on the line closest to the ray under the pointer.
   *
   * Null when the two are within a few degrees of parallel — looking straight
   * down the axis being dragged, the answer runs off to infinity and the grip
   * would jump. Holding still is the honest response.
   */
  private paramAlong(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    clientX: number,
    clientY: number,
  ): number | null {
    this.ctx.setPickRay(clientX, clientY)
    const ray = this.ctx.raycaster.ray
    const b = dir.dot(ray.direction)
    const denom = 1 - b * b
    if (Math.abs(denom) < 1e-3) return null
    const w = origin.clone().sub(ray.origin)
    return (b * w.dot(ray.direction) - w.dot(dir)) / denom
  }

  /**
   * Where the cursor is around an axis, in radians: the pointer ray meets the
   * plane through the pivot square to the axis, and that point's angle about
   * the pivot is read in the (b1, b2) basis — growing with a right-handed
   * turn about the axis, the sense the plane is turned in.
   *
   * Null when the ray runs nearly in that plane — the ring is seen edge on,
   * and a hair of pointer travel would swing the plane wildly. Holding still
   * is the honest response, as it is for an arrow seen end on.
   */
  private angleAround(
    pivot: THREE.Vector3,
    axis: THREE.Vector3,
    b1: THREE.Vector3,
    b2: THREE.Vector3,
    clientX: number,
    clientY: number,
  ): number | null {
    this.ctx.setPickRay(clientX, clientY)
    const ray = this.ctx.raycaster.ray
    const denom = ray.direction.dot(axis)
    if (Math.abs(denom) < 0.1) return null
    const t = pivot.clone().sub(ray.origin).dot(axis) / denom
    const w = ray.origin.clone().addScaledVector(ray.direction, t).sub(pivot)
    if (w.lengthSq() < 1e-12) return null
    return Math.atan2(w.dot(b2), w.dot(b1))
  }

  private onHandleMove = (e: PointerEvent): void => {
    const drag = this.handleDrag
    if (!drag) return
    if (drag.corner) {
      this.ctx.setPickRay(e.clientX, e.clientY)
      const hit = this.ctx.raycaster.ray.intersectPlane(drag.corner.plane, new THREE.Vector3())
      if (!hit) return
      const delta = hit.sub(drag.corner.start)
      this.ctx.onExtendDrag(drag.corner.uSide, delta.dot(drag.corner.u), 'move')
      this.ctx.onExtendDrag(drag.corner.vSide, delta.dot(drag.corner.v), 'move')
      return
    }
    if (drag.ring) {
      const a = this.angleAround(drag.origin, drag.dir, drag.ring.b1, drag.ring.b2, e.clientX, e.clientY)
      if (a === null) return
      // The step since the last reading, taken the short way round.
      let step = a - drag.ring.last
      if (step > Math.PI) step -= 2 * Math.PI
      else if (step < -Math.PI) step += 2 * Math.PI
      drag.ring.last = a
      drag.ring.turned += step
      this.ctx.onExtendDrag(drag.side, (drag.ring.turned * 180) / Math.PI, 'move')
      return
    }
    const t = this.paramAlong(drag.origin, drag.dir, e.clientX, e.clientY)
    // End on, the arrow holds its last length, and the cursor still goes
    // with it — for an end that snaps to what lies under the cursor.
    // A drag begun end on takes its start from the first reading.
    if (t !== null && Number.isNaN(drag.start)) drag.start = t - (drag.last?.delta ?? 0)
    const delta = t === null ? (drag.last?.delta ?? 0) : t - drag.start
    drag.last = { delta, x: e.clientX, y: e.clientY }
    this.ctx.onExtendDrag(drag.side, delta, 'move', { x: e.clientX, y: e.clientY })
  }

  private onHandleUp = (): void => {
    const drag = this.handleDrag
    if (!drag) return
    this.handleDrag = null
    this.ctx.canvas.style.cursor = this.hoveredHandle !== null ? 'grab' : ''
    this.syncActiveSide()
    if (drag.corner) {
      this.ctx.onExtendDrag(drag.corner.uSide, 0, 'end')
      this.ctx.onExtendDrag(drag.corner.vSide, 0, 'end')
    } else this.ctx.onExtendDrag(drag.side, 0, 'end')
    // The hand let go: the field on the grip takes typing now, and the
    // cursor is put in it so the number can be typed straight over.
    if (this.field && this.field.side === drag.side) {
      this.field.input.readOnly = false
      this.field.input.focus()
      this.field.input.select()
    }
    // The cursor may have left the grip while it was held; settle the hover
    // from where it actually is now.
    this.ctx.requestHover()
  }

  /** After each render of the view: what the frame replaced can go now. */
  afterRender(): void {
    this.retired.flush()
  }

  dispose(): void {
    document.removeEventListener('pointermove', this.onHandleMove)
    document.removeEventListener('pointerup', this.onHandleUp)
    document.removeEventListener('pointercancel', this.onHandleUp)
    this.plane = null
    this.feature = []
    this.alignment = []
    this.dropField()
    this.setHandles(null, '#ffffff')
    this.retired.flush()
    this.unitCone.dispose()
    this.unitPlaneArrow.dispose()
    this.unitSlimCone.dispose()
    this.unitBox.dispose()
    this.unitRing.dispose()
    this.unitAxisArc.dispose()
    this.unitPlaneTurn.dispose()
  }
}

/** Some unit vector square to `v`: the cross with whichever axis `v` leans
 *  least along, so it is never degenerate. */
function perpendicularTo(v: THREE.Vector3): THREE.Vector3 {
  const ax = Math.abs(v.x)
  const ay = Math.abs(v.y)
  const az = Math.abs(v.z)
  const helper =
    ax <= ay && ax <= az
      ? new THREE.Vector3(1, 0, 0)
      : ay <= az
        ? new THREE.Vector3(0, 1, 0)
        : new THREE.Vector3(0, 0, 1)
  return helper.cross(v).normalize()
}
