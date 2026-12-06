// SPDX-License-Identifier: AGPL-3.0-only
// Independent brush selection and fitting, using the application's measured
// section points and established TLS/circle kernels. No display-only geometry.
import type { Vec2 } from '../../../src/core/flat/types'
import { fitArcPoints, fitCirclePoints, fitLinePoints } from '../../../src/core/flat/fit'
import { addConstraint, addEntity, cloneSketch, nearestOnEntity, renumbered, type ConstraintInput, type EntityInput, type Sketch, type SketchEntity } from './sketch'
import { splineScatter } from './sketchSpline'
import { thin } from './solver'
import { fitControlSpline } from './controlSpline'
import { fitBrushClosedShape } from './sketchBrushShapes'

export type BrushPrimitive = 'line' | 'arc' | 'circle' | 'curve' | 'rectangle' | 'slot' | 'hexagon'
export interface BrushPoint { key: string; chain: number; index: number; period?: number; p: Vec2 }
export interface BrushFitOptions { tolerance: number; axisDegrees: number; curvePoints: number }
export type BrushFit = { ok: true; entity: EntityInput; maxDeviation: number; axis?: 'horizontal' | 'vertical'; shapeSketch?: Sketch } | { ok: false; error: string }

export function brushPoints(chains: readonly (readonly Vec2[])[]): BrushPoint[] {
  return chains.flatMap((chain, c) => {
    const first = chain[0], last = chain.at(-1)
    const period = chain.length > 3 && first[0] === last![0] && first[1] === last![1] ? chain.length - 1 : undefined
    return chain.flatMap((p, i) => p.every(Number.isFinite)
      ? [{ key: `${c}:${i}`, chain: c, index: i, period, p: [p[0], p[1]] as Vec2 }] : [])
  })
}

/** Distance to a swept brush, so fast pointer motion leaves no holes. */
export function brushedPoints(points: readonly BrushPoint[], from: Vec2, to: Vec2, radius: number): BrushPoint[] {
  if (!(radius > 0) || ![...from, ...to, radius].every(Number.isFinite)) return []
  const dx = to[0] - from[0], dy = to[1] - from[1], length2 = dx * dx + dy * dy
  return points.filter(({ p }) => {
    const t = length2 > 0 ? Math.max(0, Math.min(1, ((p[0] - from[0]) * dx + (p[1] - from[1]) * dy) / length2)) : 0
    return (p[0] - from[0] - dx * t) ** 2 + (p[1] - from[1] - dy * t) ** 2 <= radius ** 2
  })
}

/**
 * Orthogonal least-squares line with each point weighted by the length of
 * section it stands for: half the distance to each neighbour along its chain
 * that is also highlighted. QUICKSURFACE 8.0.128's Fit Line weighs points
 * this way, measured 2026-11-04 (analysis/fit-accuracy-2026-11-04,
 * make-profile.mjs): on an edge whose one half was sectioned 8× denser and
 * stood 0.03 mm low it lay 0.09 µm from the length-weighted line and 11 µm
 * from the one counting points. A point with no highlighted neighbour counts
 * as the median spacing.
 */
function lineByLength(selected: readonly BrushPoint[], unique: readonly BrushPoint[]): { center: Vec2; dir: Vec2; weights: number[] } {
  const at = new Map(selected.map((p) => [`${p.chain}:${p.index}`, p.p]))
  const gaps: number[] = []
  const halves = selected.map((s) => {
    let sum = 0, sides = 0
    for (const d of [-1, 1]) {
      const j = s.period ? (s.index + d + s.period) % s.period : s.index + d
      const q = at.get(`${s.chain}:${j}`)
      if (q) { const g = Math.hypot(q[0] - s.p[0], q[1] - s.p[1]); sum += g / 2; sides++; if (g > 0) gaps.push(g) }
    }
    return sides ? sum : NaN
  })
  gaps.sort((a, b) => a - b)
  const lone = gaps.length ? gaps[Math.floor(gaps.length / 2)] : 1
  // Compute adjacency BEFORE merging coordinates. Repeated section vertices
  // contribute zero-length edges, not artificial gaps or extra median weights.
  const combined = new Map<string, number>()
  selected.forEach((s, i) => {
    const key = `${s.p[0]}:${s.p[1]}`
    combined.set(key, (combined.get(key) ?? 0) + (Number.isFinite(halves[i]) ? halves[i] : lone))
  })
  // A coordinate represented only by zero-length runs is still an isolated
  // sample. Apply the fallback once per coordinate, not per repeated vertex.
  const w = unique.map(s => combined.get(`${s.p[0]}:${s.p[1]}`) || lone)
  const origin = unique[0].p
  let sw = 0, mx = 0, my = 0
  unique.forEach((s, i) => { sw += w[i]; mx += w[i] * (s.p[0] - origin[0]); my += w[i] * (s.p[1] - origin[1]) })
  mx /= sw; my /= sw
  let sxx = 0, sxy = 0, syy = 0
  unique.forEach((s, i) => { const x = s.p[0] - origin[0] - mx, y = s.p[1] - origin[1] - my; sxx += w[i] * x * x; sxy += w[i] * x * y; syy += w[i] * y * y })
  const theta = 0.5 * Math.atan2(2 * sxy, sxx - syy)
  let dir: Vec2 = [Math.cos(theta), Math.sin(theta)]
  if (dir[0] < 0 || (dir[0] === 0 && dir[1] < 0)) dir = [-dir[0], -dir[1]]
  return { center: [mx + origin[0], my + origin[1]], dir, weights: w }
}

/** For a fixed direction, the median normal projection minimizes the sum of
 * absolute perpendicular distances. Search over a half turn because a line
 * has the same residual in either direction. */
function freeBrushLine(points: Vec2[], initial: {center: Vec2; dir: Vec2}) {
  const origin = points[0]
  const offsets = points.map(([x, y]) => [x - origin[0], y - origin[1]])
  const projected = new Float64Array(points.length)
  function at(angle: number) {
    const dx = Math.cos(angle), dy = Math.sin(angle)
    for (let i = 0; i < offsets.length; i++) projected[i] = dx * offsets[i][1] - dy * offsets[i][0]
    projected.sort()
    const mid = Math.floor(projected.length / 2)
    const median = (projected[mid] + projected[(projected.length - 1) >> 1]) / 2
    let cost = 0
    for (const distance of projected) cost += Math.abs(distance - median)
    return { angle, median, cost }
  }
  let best = at(Math.atan2(initial.dir[1], initial.dir[0]))
  if (best.cost <= points.length * 1e-12) return initial
  const step = Math.PI / 32
  const samples = Array.from({length: 32}, (_, i) => at(i * step))
  for (let i = 0; i < samples.length; i++) {
    const sample = samples[i]
    if (sample.cost > samples[(i + 31) % 32].cost || sample.cost > samples[(i + 1) % 32].cost) continue
    let lo = sample.angle - step, hi = sample.angle + step
    if (sample.cost < best.cost) best = sample
    for (let j = 0; j < 52; j++) {
      const left = at(lo + (hi - lo) / 3), right = at(hi - (hi - lo) / 3)
      if (left.cost < best.cost) best = left
      if (right.cost < best.cost) best = right
      if (left.cost < right.cost) hi = right.angle
      else lo = left.angle
    }
  }
  const dx = Math.cos(best.angle), dy = Math.sin(best.angle)
  const dir: Vec2 = dx < 0 ? [-dx, -dy] : [dx, dy]
  const center: Vec2 = [origin[0] - dy * best.median, origin[1] + dx * best.median]
  return { dir, center }
}

/** The least-squares circle through `points`, from a first fit: the sum of
 *  squared distances off the circle taken to its minimum (Levenberg–
 *  Marquardt). The kernel's circle fit approaches that minimum by a fixed-
 *  point step that crawls on a short arc and stops after 100 rounds, short
 *  of it by millimetres when the brush took in strays. The sketch solver
 *  holds a fitted arc to these same points and does reach the minimum, so
 *  an arc left short of it jumped there at the next edit. The points are
 *  those the solver uses (thinned to its cap), so the arc Fit Arc puts down
 *  is the one that stays. */
export function leastSquaresCircle(all: readonly Vec2[], c0: Vec2, r0: number): { c: Vec2; r: number } {
  const points = thin(all), n = points.length
  let cx = c0[0], cy = c0[1], r = r0
  const cost = (x: number, y: number, q: number) => { let s = 0; for (const p of points) s += (Math.hypot(p[0] - x, p[1] - y) - q) ** 2; return s }
  let now = cost(cx, cy, r), lambda = 1e-3
  for (let iter = 0; iter < 400; iter++) {
    // Normal equations of f = |p - c| - r: J = [-ux, -uy, -1], step = (JᵀJ)⁻¹ Jᵀf.
    let a00 = 0, a01 = 0, a02 = 0, a11 = 0, a12 = 0, g0 = 0, g1 = 0, g2 = 0
    for (const p of points) {
      const dx = p[0] - cx, dy = p[1] - cy, d = Math.hypot(dx, dy)
      if (d < 1e-12) continue
      const ux = dx / d, uy = dy / d, f = d - r
      a00 += ux * ux; a01 += ux * uy; a02 += ux; a11 += uy * uy; a12 += uy
      g0 += ux * f; g1 += uy * f; g2 += f
    }
    let stepped = false, moved = 0
    for (let tries = 0; tries < 40 && !stepped; tries++) {
      const m00 = a00 * (1 + lambda), m11 = a11 * (1 + lambda), m22 = n * (1 + lambda)
      const det = m00 * (m11 * m22 - a12 * a12) - a01 * (a01 * m22 - a12 * a02) + a02 * (a01 * a12 - m11 * a02)
      if (Math.abs(det) > 1e-300) {
        const sx = (g0 * (m11 * m22 - a12 * a12) - a01 * (g1 * m22 - a12 * g2) + a02 * (g1 * a12 - m11 * g2)) / det
        const sy = (m00 * (g1 * m22 - a12 * g2) - g0 * (a01 * m22 - a12 * a02) + a02 * (a01 * g2 - g1 * a02)) / det
        const sr = (m00 * (m11 * g2 - a12 * g1) - a01 * (a01 * g2 - g1 * a02) + g0 * (a01 * a12 - m11 * a02)) / det
        const nx = cx + sx, ny = cy + sy, nr = r + sr, next = cost(nx, ny, nr)
        if (Number.isFinite(next) && nr > 0 && next <= now) {
          moved = Math.hypot(sx, sy, sr)
          cx = nx; cy = ny; r = nr; now = next; lambda = Math.max(lambda / 4, 1e-12); stepped = true
          break
        }
      }
      lambda *= 6
    }
    if (!stepped || moved < 1e-13 * Math.max(1, r)) break
  }
  return { c: [cx, cy], r }
}

/** An arc's start and sweep on a circle about `c`: the points' angles, the
 *  largest gap between neighbours left out (as the kernel's arc fit does). */
function arcSpan(points: readonly Vec2[], c: Vec2): { start: number; sweep: number } {
  const angles = points.map((p) => Math.atan2(p[1] - c[1], p[0] - c[0])).sort((a, b) => a - b)
  let gapAt = angles.length - 1, gap = angles[0] + 2 * Math.PI - angles[angles.length - 1]
  for (let i = 1; i < angles.length; i++) if (angles[i] - angles[i - 1] > gap) { gap = angles[i] - angles[i - 1]; gapAt = i - 1 }
  return { start: angles[(gapAt + 1) % angles.length], sweep: 2 * Math.PI - gap }
}

export function fitBrushPrimitive(kind: BrushPrimitive, selected: readonly BrushPoint[], options: BrushFitOptions): BrushFit {
  // The panel enables Target tolerance for Fit Curve only. A value left there
  // must not block the other fits, whose field is disabled and cannot be fixed.
  const toleranceOk = options.tolerance > 0 && Number.isFinite(options.tolerance)
  if (kind === 'curve' && (!Number.isFinite(options.tolerance) || options.tolerance < 0)) return { ok: false, error: 'Target tolerance must be zero or positive.' }
  const indexed = kind === 'line' ? selected.map(p => p.period && p.index === p.period ? { ...p, index: 0 } : p) : selected
  const identities = [...new Map(indexed.map((p) => [`${p.chain}:${p.index}`, p])).values()]
  const unique = [...new Map(identities.map((p) => [`${p.p[0]}:${p.p[1]}`, p])).values()]
  const points = unique.map((p) => p.p)
  const min = kind === 'line' ? 2 : kind === 'curve' ? 4 : 3
  if (points.length < min) return { ok: false, error: `Highlight at least ${min} distinct section points to fit ${kind === 'curve' ? 'a curve' : `a ${kind}`}.` }
  if (points.some((p) => !p.every(Number.isFinite))) return { ok: false, error: 'The selected points contain invalid coordinates.' }
  if (kind === 'rectangle' || kind === 'slot' || kind === 'hexagon') {
    // 0 keeps the shapes' existing 0.001 scatter floor for an unusable value.
    const fit = fitBrushClosedShape(kind, points, toleranceOk ? options.tolerance : 0)
    if (typeof fit === 'string') return { ok: false, error: fit }
    const { id: _id, ...entity } = fit.sketch.entities.find((e) => !e.construction)!
    return { ok: true, entity, shapeSketch: fit.sketch, maxDeviation: fit.maxDeviation }
  }
  let entity: EntityInput
  let axis: 'horizontal' | 'vertical' | undefined
  try {
    if (kind === 'line') {
      fitLinePoints(points) // its checks and messages for degenerate points
      const weighted = lineByLength(identities, unique)
      // An uninterrupted span has a measured absolute-distance fit. For
      // separate strokes keep their existing independent segment weights.
      const ordered = [...identities].sort((a, b) => a.index - b.index)
      const first = ordered[0], last = ordered[ordered.length - 1]
      let singleSpan = identities.every(p => p.chain === first.chain) && last.index - first.index + 1 === ordered.length
      if (!singleSpan && first.period && first.index === 0 && last.index === first.period - 1 &&
          ordered.every(p => p.chain === first.chain && p.period === first.period)) {
        const gap = ordered.findIndex((p, i) => i > 0 && p.index !== ordered[i - 1].index + 1)
        if (gap > 0 && ordered.slice(gap + 1).every((p, i) => p.index === ordered[gap + i].index + 1)) {
          // The stored seam lies inside the painted span. Traverse the tail
          // then the head so identical picks retain their physical order.
          ordered.push(...ordered.splice(0, gap))
          singleSpan = true
        }
      }
      const visits = ordered.filter(({p}, i) => !i || p[0] !== ordered[i - 1].p[0] || p[1] !== ordered[i - 1].p[1])
      const coordinateKey = (p: Vec2) => p[0] + ',' + p[1]
      const multiplicity = new Map<string, number>()
      for (const {p} of visits) {
        const key = coordinateKey(p)
        multiplicity.set(key, (multiplicity.get(key) ?? 0) + 1)
      }
      // A brush can catch an isolated vertex just beyond its main stroke.
      // It contributes a distance observation without defining another wall.
      const oneChain = ordered.every(p => p.chain === first.chain)
      const strokes = ordered.filter((p, i) => ordered[i + 1]?.index === p.index + 1 &&
        (i === 0 || ordered[i - 1].index !== p.index - 1))
      const useFreeFit = singleSpan || (oneChain && strokes.length === 1)
      const fit = useFreeFit ? freeBrushLine(visits.map(s => s.p), weighted) : weighted
      const angle = Math.atan2(fit.dir[1], fit.dir[0])
      const limit = Math.max(0, Math.min(45, options.axisDegrees)) * Math.PI / 180
      let dir = fit.dir
      if (limit > 0 && Math.abs(Math.sin(angle)) < Math.sin(limit)) { dir = [1, 0]; axis = 'horizontal' }
      else if (limit > 0 && Math.abs(Math.cos(angle)) < Math.sin(limit)) { dir = [0, 1]; axis = 'vertical' }
      // A tilted free line turns about the middle of its projected span.
      // For an already axis-aligned terrace retain its length-weighted offset.
      const across = axis === 'vertical' ? 0 : 1
      const rotate = axis && useFreeFit && Math.abs(fit.dir[across]) > 1e-10
      const carrier = axis && !rotate ? weighted.center : fit.center
      const projectionDir = rotate ? fit.dir : dir
      const projections = points.map(p => (p[0] - carrier[0]) * projectionDir[0] + (p[1] - carrier[1]) * projectionDir[1])
      const endpoint = (distance: number): Vec2 => [carrier[0] + distance * projectionDir[0], carrier[1] + distance * projectionDir[1]]
      let a = endpoint(Math.min(...projections)), b = endpoint(Math.max(...projections))
      const center: Vec2 = [...carrier]
      if (rotate) {
        center[across] = (a[across] + b[across]) / 2
        a[across] = b[across] = center[across]
        if (a[1 - across] > b[1 - across]) [a, b] = [b, a]
      }
      // Scatter describes this final carrier, including an inferred H/V hold.
      // Using the free TLS direction understates its residual after snapping.
      const sumSquared = points.reduce((sum, p) => sum + (-(p[0] - center[0]) * dir[1] + (p[1] - center[1]) * dir[0]) ** 2, 0)
      // The sketch solver minimizes weighted squared distances. At the
      // absolute-distance solution its equivalent local weights are 1/|d|.
      // Reusing length weights here would pull the line off its fitted
      // carrier on the first dimension or constraint edit.
      const pointWeights = axis || fit === weighted ? weighted.weights : points.map(p => {
        const residual = Math.abs((p[1] - center[1]) * dir[0] - (p[0] - center[0]) * dir[1])
        return (multiplicity.get(coordinateKey(p)) ?? 1) / Math.max(1e-10, residual)
      })
      let axisFitOffset: Vec2 | undefined
      if (rotate) {
        // The midpoint can even lie outside the sample envelope. Preserve
        // that transverse offset during constraint edits without moving the
        // observations used by deviation analysis.
        axisFitOffset = [0, 0]
        axisFitOffset[across] = center[across] - weighted.center[across]
      }
      entity = { kind: 'line', a, b, ...(axisFitOffset ? { axisFitOffset } : {}), points: points.map((p) => [...p]), pointWeights, scatter: Math.max(Math.sqrt(sumSquared / points.length), 0.001) }
    } else if (kind === 'curve') {
      if (new Set(identities.map((p) => p.chain)).size !== 1) return { ok: false, error: 'Fit Curve needs one connected section chain. Highlight one contour at a time.' }
      const orderedPoints = [...identities].sort((a, b) => a.index - b.index)
      if (orderedPoints.some((p, i) => i > 0 && p.index > orderedPoints[i - 1].index + 1)) return { ok: false, error: 'Fit Curve needs a continuous highlighted run. Fill the gaps between the selected points.' }
      // Zero-length edges are continuous. Collapse only adjacent duplicates
      // after checking the original indices; retain nonadjacent revisits.
      const ordered = orderedPoints.filter((p, i) => !i || p.p[0] !== orderedPoints[i - 1].p[0] || p.p[1] !== orderedPoints[i - 1].p[1]).map((p) => p.p)
      const count = Math.max(4, Math.min(64, Math.round(options.curvePoints)))
      const curve = fitControlSpline(ordered, count)
      const data = ordered.map((p): Vec2 => [...p])
      entity = { kind: 'spline', ...curve, points: data, scatter: Math.max(splineScatter({ ...curve, points: data }), 0.001) }
    } else {
      const fit = kind === 'arc' ? fitArcPoints(points) : fitCirclePoints(points)
      // Finished to the least-squares circle the solver holds the piece to.
      const best = leastSquaresCircle(points, fit.center, fit.radius)
      const sigma = Math.max(Math.sqrt(points.reduce((sum, p) => sum + (Math.hypot(p[0] - best.c[0], p[1] - best.c[1]) - best.r) ** 2, 0) / points.length), 0.001)
      entity = kind === 'arc' && fit.kind === 'arc'
        ? { kind: 'arc', c: best.c, r: best.r, ...arcSpan(points, best.c), points: points.map((p) => [...p]), scatter: sigma }
        : { kind: 'circle', c: best.c, r: best.r, points: points.map((p) => [...p]), scatter: sigma }
    }
    const candidate = { ...entity, id: 0 } as SketchEntity
    let maxDeviation = 0
    for (const p of points) maxDeviation = Math.max(maxDeviation, nearestOnEntity(candidate, p).dist)
    // As in QUICKSURFACE, the target tolerance governs Fit Curve only: a line,
    // arc or circle is the best fit to the points, however far they stray —
    // the panel says by how much.
    if (!Number.isFinite(maxDeviation)) return { ok: false, error: `The highlighted points do not define this ${kind}.` }
    // units-ok: kernel/API diagnostic reports model-space millimetres explicitly.
  if (kind === 'curve' && toleranceOk && maxDeviation > options.tolerance) return { ok: false, error: `The curve misses the highlighted points by ${maxDeviation.toFixed(3)} mm; target tolerance is ${options.tolerance} mm.` }
    return { ok: true, entity, maxDeviation, ...(axis ? { axis } : {}) }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'The highlighted points do not define this primitive.' }
  }
}

/** Copy before mutation. Invalid fits never enter history or alter a draft. */
export function sketchWithBrushFit(sketch: Sketch, fit: BrushFit): Sketch | null {
  if (!fit.ok) return null
  const next = cloneSketch(sketch)
  if (fit.shapeSketch) {
    const ids = new Map<number, number>()
    for (const { id, ...entity } of fit.shapeSketch.entities) ids.set(id, addEntity(next, entity))
    for (const { id: _id, ...constraint } of fit.shapeSketch.constraints) addConstraint(next, renumbered(constraint as ConstraintInput, (id) => ids.get(id)!))
    return next
  }
  const id = addEntity(next, fit.entity)
  if (fit.axis) addConstraint(next, { kind: fit.axis, entity: id, inferred: true })
  return next
}
