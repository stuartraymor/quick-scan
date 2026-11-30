// SPDX-License-Identifier: AGPL-3.0-only
// Constraining a fitted primitive, as the Extract primitives dialog offers it:
// hold a plane's normal or a cylinder's / line's axis parallel or
// perpendicular to a coordinate plane (OXY, OYZ, OXZ), or — Auto Constrain —
// snap a new primitive to the ones already made when it lies within a tilt
// tolerance of parallel or perpendicular, and onto them when it lies within a
// coincidence tolerance. The primitive is measured again on the same marked
// points with the direction held, so its σ says how well the scan agrees with
// the constraint, not what it was before.

import type { CylinderFit, FitData, PlaneFit, SphereFit, Vec3 } from '../types'
import { add, cross, dot, len, normalize, scale, sub } from '../vec'
import { patchExtents } from '../fit/fitPlaneFromSeed'
import { fitCircle2d } from '../fit/circle2d'
import { orthoBasis } from '../fit/linalg'
import { coneResidual, fitConeOnAxis } from '../fit/cone'
import { coneReport } from '../fit/fitConeFromSeed'

export type ConstraintId =
  | 'origin' | `center-el${number}`
  | 'none' | 'parallel-oxy' | 'parallel-oyz' | 'parallel-oxz' | 'perpendicular-oxy' | 'perpendicular-oyz' | 'perpendicular-oxz'
  /** Held to a primitive already made, by its element id — as QUICKSURFACE
   *  lists "Parallel to Plane(1)" and "Perpendicular to Cylinder(1)". */
  | `${'parallel' | 'perpendicular'}-el${number}`

/** A primitive already made that a new one may be held to. */
export interface ConstraintRef { id: number; name: string; fit: FitData }

/** An axis primitive is constrained by its axis. QUICKSURFACE 8.0.128 lists, for
 *  a cylinder: Not constrained, Parallel to X/Y/Z Axis, Perpendicular to each
 *  plane, Parallel to each cylinder (observed on basic_part, 2026-11-06). */
const isAxisKind = (kind?: string) => kind === 'cylinder' || kind === 'cone' || kind === 'line'
const WORLD_AXIS_IDS: readonly ConstraintId[] = ['perpendicular-oyz', 'perpendicular-oxz', 'perpendicular-oxy']
export const AXIS_CONSTRAINTS: { id: ConstraintId; label: string }[] = [
  { id: 'none', label: 'Not constrained' },
  { id: 'perpendicular-oyz', label: 'Parallel to X Axis' },
  { id: 'perpendicular-oxz', label: 'Parallel to Y Axis' },
  { id: 'perpendicular-oxy', label: 'Parallel to Z Axis' },
]

export function constraintOptions(refs: readonly ConstraintRef[], kind?: string): { id: ConstraintId; label: string }[] {
  if (kind === 'sphere') {
    const options: { id: ConstraintId; label: string }[] = [{ id: 'none', label: 'Not constrained' }, { id: 'origin', label: 'Origin' }]
    for (const ref of refs) if (ref.fit.kind === 'sphere') options.push({ id: `center-el${ref.id}`, label: ref.name })
    return options
  }
  if (isAxisKind(kind)) {
    const out = [...AXIS_CONSTRAINTS]
    for (const r of refs) {
      if (r.fit.kind === 'plane') out.push({ id: `perpendicular-el${r.id}`, label: `Perpendicular to ${r.name}` })
      else if (isAxisKind(r.fit.kind)) out.push({ id: `parallel-el${r.id}`, label: `Parallel to ${r.name}` })
    }
    return out
  }
  // The dropdown walks history in creation order, including mixed types.
  const out = [...CONSTRAINTS]
  for (const r of refs) {
    if (!directionOf(r.fit)) continue
    if (r.fit.kind === 'plane') out.push({ id: `parallel-el${r.id}`, label: `Parallel to ${r.name}` })
    out.push({ id: `perpendicular-el${r.id}`, label: `Perpendicular to ${r.name}` })
  }
  return out
}

/** The words for a constraint, for the status line. */
export function constraintLabel(id: ConstraintId, refs: readonly ConstraintRef[], kind?: string): string {
  return constraintOptions(refs, kind).find((c) => c.id === id)?.label ?? constraintOptions(refs).find((c) => c.id === id)?.label ?? 'Not constrained'
}

export const CONSTRAINTS: { id: ConstraintId; label: string }[] = [
  { id: 'none', label: 'Not constrained' },
  { id: 'parallel-oxy', label: 'Parallel to (OXY)' },
  { id: 'parallel-oyz', label: 'Parallel to (OYZ)' },
  { id: 'parallel-oxz', label: 'Parallel to (OXZ)' },
  { id: 'perpendicular-oxy', label: 'Perpendicular to (OXY)' },
  { id: 'perpendicular-oyz', label: 'Perpendicular to (OYZ)' },
  { id: 'perpendicular-oxz', label: 'Perpendicular to (OXZ)' },
]

/** The normal of each coordinate plane. */
const DATUM_NORMAL: Record<'oxy' | 'oyz' | 'oxz', Vec3> = { oxy: [0, 0, 1], oyz: [1, 0, 0], oxz: [0, 1, 0] }

export interface ConstraintTolerances {
  tiltDeg: number
  coincidenceMm: number
}
export const DEFAULT_TOLERANCES: ConstraintTolerances = { tiltDeg: 0.5, coincidenceMm: 1 }

/** Plane normal or axial direction for angular comparisons. */
export function directionOf(fit: FitData): Vec3 | null {
  if (fit.kind === 'plane') return fit.normal
  if (fit.kind === 'cylinder' || fit.kind === 'cone') return fit.axis
  if (fit.kind === 'line') return fit.dir
  return null
}
export const canConstrain = (fit: FitData): boolean => fit.kind === 'plane' || fit.kind === 'sphere' || isAxisKind(fit.kind)

const unit = (v: Vec3): Vec3 | null => {
  const n = normalize(v)
  return n && Number.isFinite(n[0]) ? n : null
}
const alike = (v: Vec3, like: Vec3): Vec3 => (dot(v, like) < 0 ? scale(v, -1) : v)
const angleDeg = (a: Vec3, b: Vec3): number => (Math.atan2(len(cross(a, b)), Math.abs(dot(a, b))) * 180) / Math.PI
/** Degrees off a right angle between two directions. */
const offRightDeg = (a: Vec3, b: Vec3): number => (Math.asin(Math.min(1, Math.abs(dot(a, b)))) * 180) / Math.PI

/** The direction the constraint asks for, nearest to `current`; null when
 *  `current` leaves it undetermined (a normal along the datum's own normal
 *  cannot be made perpendicular to it) or the fit has no direction. */
export function constrainedDirection(fit: FitData, constraint: ConstraintId, refs: readonly ConstraintRef[] = []): Vec3 | null {
  const current = directionOf(fit)
  if (!current || !canConstrain(fit) || constraint === 'none' || constraint === 'origin' || constraint.startsWith('center-')) return null
  const [mode, target] = constraint.split('-') as ['parallel' | 'perpendicular', string]
  let N: Vec3 | null
  let refIsPlane = true
  if (target.startsWith('el')) {
    const ref = refs.find((r) => r.id === Number(target.slice(2)))
    N = ref ? directionOf(ref.fit) : null
    refIsPlane = ref?.fit.kind === 'plane'
  } else N = DATUM_NORMAL[target as 'oxy' | 'oyz' | 'oxz']
  if (!N) return null
  // Directions compared: a plane's normal, an axis. Plane to plane (or axis to
  // axis), parallel means the same direction; plane to axis, perpendicular does.
  const along = (fit.kind === 'plane') === refIsPlane ? mode === 'parallel' : mode === 'perpendicular'
  if (along) return alike(N, current)
  const projected = sub(current, scale(N, dot(current, N)))
  // An almost parallel plane has too little transverse direction for a
  // manual perpendicular fit. Native creation changed between 1.8121 and
  // 1.8122 degrees and also refused the two nearly parallel selected patches.
  if (fit.kind === 'plane' && refIsPlane && dot(projected, projected) < 0.001) return null
  return unit(projected)
}

const centroid = (pos: Float32Array, idx: ArrayLike<number>): Vec3 => {
  let x = 0, y = 0, z = 0
  for (let i = 0; i < idx.length; i++) { const j = idx[i] * 3; x += pos[j]; y += pos[j + 1]; z += pos[j + 2] }
  const n = Math.max(1, idx.length)
  return [x / n, y / n, z / n]
}
const point = (pos: Float32Array, i: number): Vec3 => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]

/** The residual figures of a fit, from its signed residuals. */
function figures(res: number[]): { sigma: number; formError: number; residualMin: number; residualMax: number } {
  let s = 0, lo = Infinity, hi = -Infinity
  for (const e of res) { s += e * e; if (e < lo) lo = e; if (e > hi) hi = e }
  return { sigma: Math.sqrt(s / Math.max(1, res.length)), formError: hi - lo, residualMin: lo, residualMax: hi }
}

/** A plane with its normal held to `n`, measured again on the points: through
 *  their mean, or at `offset` (n · x) when that is held too. */
function planeWith(fit: PlaneFit, pos: Float32Array, idx: ArrayLike<number>, n: Vec3, offset?: number): PlaneFit | null {
  const c = centroid(pos, idx)
  const d = offset ?? dot(n, c)
  const ext=patchExtents(pos,idx,{nx:n[0],ny:n[1],nz:n[2],d})
  if(!ext)return null
  const res=Array.from(idx,i=>dot(n,point(pos,i))-d)
  return {...fit,...figures(res),...ext,normal:n}
}

/** A cylinder with its axis held to `a`: the circle the points make seen down
 *  the axis, fitted again — or about `through`, an
 *  axis point held too, with only the radius free. */
function cylinderWith(fit: CylinderFit, pos: Float32Array, idx: ArrayLike<number>, a: Vec3, through?: Vec3): CylinderFit | null {
  // On a horizontal hold QUICKSURFACE preserves the free axis height.
  // The 0.01° control recovers both transverse degrees of freedom.
  const horizontal = Math.abs(a[2]) < 1e-12
  const bu: Vec3 = horizontal ? [-a[1], a[0], 0] : orthoBasis(a)[0]
  const bv = cross(a, bu)
  const n = idx.length
  if (n < 3) return null
  let cu: number, cv: number
  if (through) {
    cu = dot(bu, through)
    cv = dot(bv, through)
  } else {
    const x=new Float64Array(n), y=new Float64Array(n)
    for(let i=0;i<n;i++){const p=point(pos,idx[i]);x[i]=dot(bu,p);y[i]=dot(bv,p)}
    const circle=fitCircle2d(x,y,horizontal ? dot(bv, fit.center) : undefined)
    if(!circle)return null
    cu=circle.cu;cv=circle.cv
  }
  let rsum = 0, lo = Infinity, hi = -Infinity
  const dists: number[] = []
  for (let i = 0; i < n; i++) {
    const p = point(pos, idx[i])
    const r = Math.hypot(dot(bu, p) - cu, dot(bv, p) - cv)
    dists.push(r)
    rsum += r
    const t = dot(a, p)
    if (t < lo) lo = t
    if (t > hi) hi = t
  }
  const radius = rsum / n
  const t = (lo + hi) / 2
  const center = add(add(scale(bu, cu), scale(bv, cv)), scale(a, t))
  return { ...fit, ...figures(dists.map((r) => r - radius)), center, axis: a, radius, length: hi - lo }
}

/** The fit with its direction held to `dir`, measured again on the points. */
export function withDirection(fit: FitData, pos: Float32Array, idx: ArrayLike<number>, dir: Vec3, hold?: { offset?: number; through?: Vec3 }): FitData | null {
  const d = unit(dir)
  if (!d || idx.length < 3) return null
  if (fit.kind === 'plane') return planeWith(fit, pos, idx, d, hold?.offset)
  if (fit.kind === 'cylinder') return cylinderWith(fit, pos, idx, d, hold?.through)
  // Extract Ref. Line retains the measured endpoints. Native Edit and saved
  // projects agree for X/Y/Z, perpendicular-to-plane, and Coincident axis,
  // on two strips at 0.3 and 17.5 degrees to X.
  if (fit.kind === 'line') return fit
  if (fit.kind === 'cone') {
    const cone = fitConeOnAxis(pos, idx, d, hold?.through, fit.usedPoints < fit.regionSize && idx.length === fit.usedPoints)
    if (!cone || cone.phi < 1e-8) return null
    const selection = idx instanceof Uint32Array ? idx : Uint32Array.from(idx)
    const report = coneReport(pos, selection, cone)
    if (!report) return null
    // The native fit statistic is radial. Analysis measures distance to the
    // wall separately. Both were measured on the same 2,520 selected points.
    const cosine = Math.cos(cone.phi)
    const residuals = Array.from(idx, i => coneResidual(cone, pos[3*i], pos[3*i+1], pos[3*i+2]) / cosine)
    return { ...fit, ...report, ...figures(residuals) }
  }
  return null
}

/** Step 2's dropdown: the fit held parallel or perpendicular to a coordinate
 *  plane, or null when it cannot be (no direction, or it lies along the
 *  datum's normal and perpendicular is then undetermined). */
/** True when `constraint` holds a cylinder parallel to another axis
 *  (a cylinder's, cone's or line's), so "Coincident axis" can apply. */
export function canHoldCoincidentAxis(fit: FitData, constraint: ConstraintId, refs: readonly ConstraintRef[] = []): boolean {
  // "Parallel to X/Y/Z Axis" with Coincident axis puts the axis on that world axis.
  if (!isAxisKind(fit.kind)) return false
  if (WORLD_AXIS_IDS.includes(constraint)) return true
  if (!constraint.startsWith('parallel-el')) return false
  const ref = refs.find((r) => r.id === Number(constraint.slice('parallel-el'.length)))?.fit
  return !!ref && (ref.kind === 'cylinder' || ref.kind === 'cone' || ref.kind === 'line')
}

function sphereWithCenter(fit: SphereFit, pos: Float32Array, idx: ArrayLike<number>, center: Vec3): SphereFit | null {
  if (idx.length < 3) return null
  const distances = Array.from(idx, i => len(sub(point(pos,i),center)))
  const radius = distances.reduce((sum,r) => sum+r,0) / distances.length
  return { ...fit, center, radius, ...figures(distances.map(r => r-radius)) }
}

export function constrainFit(fit: FitData, pos: Float32Array, idx: ArrayLike<number>, constraint: ConstraintId, refs: readonly ConstraintRef[] = [], coincidentAxis = false): FitData | null {
  if (fit.kind === 'sphere') {
    if (constraint === 'origin') return sphereWithCenter(fit,pos,idx,[0,0,0])
    const target = refs.find(r => constraint === `center-el${r.id}`)
    return target?.fit.kind === 'sphere' ? sphereWithCenter(fit,pos,idx,target.fit.center) : null
  }
  const dir = constrainedDirection(fit, constraint, refs)
  if (!dir) return null
  const target=constraint.split('-')[1]
  const ref=target?.startsWith('el') ? refs.find(r=>r.id===Number(target.slice(2)))?.fit : undefined
  // Coincident axis: on the other primitive's axis, or on the world axis
  // through the origin, with only the radius free.
  if (coincidentAxis && canHoldCoincidentAxis(fit, constraint, refs)) {
    if (ref) return withDirection(fit, pos, idx, dir, { through: ref.center })
    if (WORLD_AXIS_IDS.includes(constraint)) return withDirection(fit, pos, idx, dir, { through: [0, 0, 0] })
  }
  // A plane held perpendicular keeps its own normal turned square to the
  // other direction (the free normal projected), as QUICKSURFACE 8.0.128 does:
  // test-models/bearinghousing, Plane(2) perpendicular to Plane(1), lands on
  // its normal within 2e-5° this way and 0.008° off when refitted across.
  return withDirection(fit,pos,idx,dir)
}

export interface Neighbour { id?: number; name: string; fit: FitData }
export interface AutoChoice { id: ConstraintId; label: string }
interface AutoFit { fit: FitData; notes: string[]; choice?: AutoChoice }

/** Auto Constrain: the new fit snapped to the primitives already made. A
 *  direction within `tiltDeg` of parallel — or of perpendicular — to one of
 *  theirs is held to it (the nearest wins); a plane then within
 *  `coincidenceMm` of a parallel one's is moved onto it, and a cylinder whose
 *  axis then lies within it of a parallel one's onto that axis. `notes` say
 *  what was done, for the status line. */
export function autoConstrainFit(fit: FitData, pos: Float32Array, idx: ArrayLike<number>, others: readonly Neighbour[], tol: ConstraintTolerances = DEFAULT_TOLERANCES): AutoFit {
  if (fit.kind === 'sphere') {
    let nearest = len(fit.center)
    let center: Vec3 = [0,0,0]
    let choice: AutoChoice = { id: 'origin', label: 'Origin' }
    for (const ref of others) {
      if (ref.fit.kind !== 'sphere' || ref.id === undefined) continue
      const distance = len(sub(ref.fit.center,fit.center))
      if (distance < nearest) {
        nearest = distance
        center = ref.fit.center
        choice = { id: `center-el${ref.id}`, label: ref.name }
      }
    }
    const held = nearest <= tol.coincidenceMm ? sphereWithCenter(fit,pos,idx,center) : null
    return held ? { fit: held, notes: [choice.label], choice } : { fit, notes: [] }
  }
  const own = directionOf(fit)
  if (!own || !canConstrain(fit)) return { fit, notes: [] }
  let best: { dir: Vec3; off: number; how: 'parallel' | 'perpendicular'; to: Neighbour } | null = null
  for (const o of others) {
    const od = directionOf(o.fit)
    if (!od) continue
    const par = angleDeg(own, od)
    if (par <= tol.tiltDeg && (!best || best.how === 'perpendicular' || par < best.off)) best = { dir: alike(od, own), off: par, how: 'parallel', to: o }
    // An axis (cylinder, line) is never held lying in a plane or across
    // another axis: QUICKSURFACE offers neither for a cylinder, so its Auto
    // Constrain cannot choose them (0.0.149 picked "Parallel to Plane(2)").
    if (isAxisKind(fit.kind)) continue
    const perp = offRightDeg(own, od)
    // A parallel hold in range beats any perpendicular one (QUICKSURFACE chose
    // "Parallel to (OXY)" over a nearer "Perpendicular to Plane(2)").
    if (perp <= tol.tiltDeg && (!best || (best.how === 'perpendicular' && perp < best.off))) {
      const flat = unit(sub(own, scale(od, dot(own, od))))
      if (flat) best = { dir: flat, off: perp, how: 'perpendicular', to: o }
    }
  }
  // A first plane can snap to OXY, OYZ or OXZ even when the history is empty.
  // The world plane supplies a direction. Fit the offset to the selected points.
  if (fit.kind === 'plane') {
    let closest = best?.off ?? Infinity
    let world: ConstraintId | undefined
    let hasParallelWorld = false
    for (const datum of ['oxy', 'oyz', 'oxz'] as const) {
      const angle = angleDeg(own, DATUM_NORMAL[datum]);
      if (angle <= tol.tiltDeg) hasParallelWorld = true
      // A world plane wins a tie, and beats a perpendicular element hold.
      if (angle <= tol.tiltDeg && (angle <= closest + 1e-9 || best?.how === 'perpendicular')) {
        world = `parallel-${datum}`;
        closest = angle;
      }
    }
    // A parallel hold determines both tilt angles. When none is in
    // range, the plane may still stand perpendicular to a coordinate plane.
    // For indistinguishable directions, prefer the world reference.
    if (!hasParallelWorld && best?.how !== 'parallel') {
      for (const datum of ['oxy', 'oyz', 'oxz'] as const) {
        const angle = offRightDeg(own, DATUM_NORMAL[datum])
        const wins = angle < closest || (!world && Math.abs(angle - closest) < 1e-9)
        if (angle <= tol.tiltDeg && wins) {
          world = `perpendicular-${datum}`
          closest = angle
        }
      }
    }
    if (world) {
      const held = constrainFit(fit, pos, idx, world);
      if (held) {
        const label = constraintLabel(world, []);
        return { fit: held, notes: [label], choice: { id: world, label } };
      }
    }
  }
  // An axis (cylinder, line) can snap to the X, Y or Z axis; a world axis wins
  // a tie, as QUICKSURFACE chose "Parallel to Z Axis" for a cylinder over a
  // plane whose normal is Z. Within the coincidence tolerance the axis is
  // moved onto the world axis too (manual, "Using Auto Constrains").
  if (isAxisKind(fit.kind)) {
    let closest = best?.off ?? Infinity
    let world: ConstraintId | undefined
    for (const datum of ['oxy', 'oyz', 'oxz'] as const) {
      const angle = angleDeg(own, DATUM_NORMAL[datum])
      const axis = DATUM_NORMAL[datum]
      const nearWorld = len(sub(fit.center,scale(axis,dot(fit.center,axis)))) <= tol.coincidenceMm
      const preferNearbyWorld = fit.kind !== 'line' && !world && nearWorld
      if (angle <= tol.tiltDeg && (angle <= closest + 1e-9 || preferNearbyWorld)) { world = `perpendicular-${datum}`; closest = angle }
    }
    if (world) {
      let held = constrainFit(fit, pos, idx, world)
      const label = constraintLabel(world, [], fit.kind)
      const notes = [label]
      if (held && isAxisKind(held.kind)) {
        const a = directionOf(held)!, c = held.center
        const across = len(sub(c, scale(a, dot(a, c))))
        if (across <= tol.coincidenceMm) {
          const on = withDirection(fit, pos, idx, a, { through: [0, 0, 0] })
          if (on) { held = on; notes.push(`on the ${label.slice('Parallel to '.length)}`) }
        }
      }
      if (held) return { fit: held, notes, choice: { id: world, label } }
    }
  }
  if (!best) return { fit, notes: [] }
  // For an axis and a plane, parallel *directions* mean that the axis is
  // perpendicular to the plane — said so, as QUICKSURFACE's dropdown says it
  // ("Perpendicular to Plane(1)" for a cylinder standing on it).
  const mixed = (fit.kind === 'plane') !== (best.to.fit.kind === 'plane');
  const parallel = (best.how === 'parallel') !== mixed;
  const notes: string[] = [`${parallel ? 'parallel' : 'perpendicular'} to ${best.to.name}${best.off > 0.005 ? ` (${best.off.toFixed(2)}° off)` : ''}`]
  let out = withDirection(fit, pos, idx, best.dir)
  if (!out) return { fit, notes: [] }
  if (best.how === 'parallel') {
    if (out.kind === 'plane' && best.to.fit.kind === 'plane') {
      const gap = dot(out.normal, sub(out.center, best.to.fit.center))
      if (Math.abs(gap) <= tol.coincidenceMm) {
        const held = withDirection(fit, pos, idx, best.dir, { offset: dot(out.normal, best.to.fit.center) })
        if (held) { out = held; notes.push(`coincident with ${best.to.name}`) }
      }
    } else if (isAxisKind(out.kind) && isAxisKind(best.to.fit.kind)) {
      const a = directionOf(out)!
      const apart = sub(out.center, best.to.fit.center)
      const across = len(sub(apart, scale(a, dot(a, apart))))
      if (across <= tol.coincidenceMm) {
        const held = withDirection(fit, pos, idx, best.dir, { through: best.to.fit.center })
        if (held) { out = held; notes.push(`on the axis of ${best.to.name}`) }
      }
    }
  }
  const mode = parallel ? 'parallel' : 'perpendicular';
  const choice: AutoChoice | undefined = best.to.id === undefined ? undefined : {
    id: `${mode}-el${best.to.id}`, label: `${parallel ? 'Parallel' : 'Perpendicular'} to ${best.to.name}`,
  };
  return { fit: out, notes, choice }
}

/** Analysis: the indices (positions in `idx`) of marked points lying further
 *  than `toleranceMm` from the fit, with the worst distance. */
export function pointsBeyond(fit: FitData, pos: Float32Array, idx: ArrayLike<number>, toleranceMm: number): { far: number[]; worst: number } {
  const far: number[] = []
  let worst = 0
  for (let i = 0; i < idx.length; i++) {
    const p = point(pos, idx[i])
    const e = Math.abs(distanceTo(fit, p))
    if (!Number.isFinite(e)) continue
    if (e > worst) worst = e
    if (e > toleranceMm) far.push(i)
  }
  return { far, worst }
}

/** How far a point lies from the fit's surface. NaN for kinds with no surface here. */
export function distanceTo(fit: FitData, p: Vec3): number {
  if (fit.kind === 'plane') return dot(fit.normal, sub(p, fit.center))
  if (fit.kind === 'sphere') return len(sub(p, fit.center)) - fit.radius
  if (fit.kind === 'cylinder') {
    const q = sub(p, fit.center)
    return len(sub(q, scale(fit.axis, dot(fit.axis, q)))) - fit.radius
  }
  if (fit.kind === 'cone') {
    const q = sub(p, fit.center)
    const t = dot(fit.axis, q)
    const rho = len(sub(q, scale(fit.axis, t)))
    const half = (fit.halfAngle * Math.PI) / 180
    // The radius at t along the axis, and the distance to the slanted wall.
    return (rho - (fit.radius + t * Math.tan(half))) * Math.cos(half)
  }
  if (fit.kind === 'line') {
    const q = sub(p, fit.center)
    return len(sub(q, scale(fit.dir, dot(fit.dir, q))))
  }
  return NaN
}

