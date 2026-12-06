// SPDX-License-Identifier: AGPL-3.0-only
// Where the lines go when a relation is added, as QUICKSURFACE 8.0.128 puts
// them (its own DXF exports before and after each relation, read 2026-11-10,
// analysis/sketch-modify-constraints-2026-11-10/constraints-observed):
//
// - Horizontal / Vertical: the line's second end stays; the first end moves
//   along one axis only, onto the second's height (or across).
// - Equal: each line keeps its direction and its midpoint; every length
//   becomes their mean.
// - Two free carriers keep their midpoints. Their endpoints move as the
//   cross-product or cosine equation is projected to its target.
//
// Fixed lines do not move; the others take the whole turn or change. The
// result is where the solver starts and what its pull holds; this module
// only reads the sketch it is given and returns new lines.
import { measureAngleDimension } from './angleSector'
import type { Vec2 } from '../../../src/core/flat/types'
import { constraintEntities, entityOf, type Constraint, type Sketch, type SketchLine } from './sketch'

export type PlacedRelation = 'horizontal' | 'vertical' | 'parallel' | 'perpendicular' | 'equal'

const mid = (l: SketchLine): Vec2 => [(l.a[0] + l.b[0]) / 2, (l.a[1] + l.b[1]) / 2]
const len = (l: SketchLine): number => Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1])
const angle = (l: SketchLine): number => Math.atan2(l.b[1] - l.a[1], l.b[0] - l.a[0])

/** The line about its midpoint at `theta`, `length` long. */
function lineAt(l: SketchLine, theta: number, length: number): SketchLine {
  const [mx, my] = mid(l)
  const hx = (Math.cos(theta) * length) / 2, hy = (Math.sin(theta) * length) / 2
  return { ...l, a: [mx - hx, my - hy], b: [mx + hx, my + hy] }
}

/** An angle brought into (-π, π]. */
function wrap(a: number): number {
  const t = ((a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI
  return t === -Math.PI ? Math.PI : t
}

/** The turn, in (-π/2, π/2], that brings direction `a` onto the undirected
 *  direction `b` (a line has no arrow). */
function undirectedTurn(a: number, b: number): number {
  let t = wrap(b - a)
  if (t > Math.PI / 2) t -= Math.PI
  if (t <= -Math.PI / 2) t += Math.PI
  return t
}

const finite = (l: SketchLine): boolean => [...l.a, ...l.b].every(Number.isFinite) && len(l) > 1e-12

/** Project two free line directions onto the relation while their midpoints stay fixed.
 * Parallel uses the cross product. Perpendicular uses the cosine of the angle.
 * The minimum endpoint displacement of each Newton step can also change length. */
function freePair(kind: 'parallel' | 'perpendicular' | 'angle', lines: readonly SketchLine[], targetCosine = 0): Map<number, SketchLine> | null {
  const directions = lines.map(l => [l.b[0] - l.a[0], l.b[1] - l.a[1]] as Vec2)
  for (let iteration = 0; iteration < 32; iteration++) {
    const [u, v] = directions
    const uu = u[0] ** 2 + u[1] ** 2, vv = v[0] ** 2 + v[1] ** 2
    const scale = Math.sqrt(uu * vv)
    if (!(scale > 1e-20)) return null
    const parallel = kind === 'parallel'
    const cosine = (u[0] * v[0] + u[1] * v[1]) / scale
    const residual = parallel ? u[0] * v[1] - u[1] * v[0] : cosine - targetCosine
    if (Math.abs(residual) <= 1e-14 * (parallel ? scale : 1)) {
      return new Map(lines.map((l, i) => {
        const [x, y] = mid(l), [dx, dy] = directions[i]
        return [l.id, { ...l, a: [x - dx / 2, y - dy / 2], b: [x + dx / 2, y + dy / 2] }]
      }))
    }
    const a: Vec2 = parallel ? [v[1], -v[0]] : [v[0] / scale - cosine * u[0] / uu, v[1] / scale - cosine * u[1] / uu]
    const b: Vec2 = parallel ? [-u[1], u[0]] : [u[0] / scale - cosine * v[0] / vv, u[1] / scale - cosine * v[1] / vv]
    const norm = a[0] ** 2 + a[1] ** 2 + b[0] ** 2 + b[1] ** 2
    if (!Number.isFinite(norm) || norm <= 1e-24 * (parallel ? uu + vv : 1 / uu + 1 / vv)) return null
    const step = residual / norm
    directions[0] = [u[0] - step * a[0], u[1] - step * a[1]]
    directions[1] = [v[0] - step * b[0], v[1] - step * b[1]]
  }
  return null
}

/** Placement of two unconstrained lines under Make Collinear. At each
 * step, remove both the cross product and the signed distance of the
 * first endpoint to the second carrier by minimum endpoint displacement. */
export function placeFreeCollinear(first: SketchLine, second: SketchLine): SketchLine[] | undefined {
  const p = [...first.a, ...first.b, ...second.a, ...second.b]
  for (let iter = 0; iter < 32; iter++) {
    const ux = p[2] - p[0], uy = p[3] - p[1], vx = p[6] - p[4], vy = p[7] - p[5]
    const wx = p[0] - p[4], wy = p[1] - p[5]
    const length = Math.hypot(vx, vy), firstLength = Math.hypot(ux, uy)
    if (length <= 1e-10 || firstLength <= 1e-10) return
    const cross = ux * vy - uy * vx, distance = (vx * wy - vy * wx) / length
    if (Math.abs(cross) <= 1e-12 * firstLength * length && Math.abs(distance) <= 1e-10) {
      return [{ ...first, a: [p[0], p[1]], b: [p[2], p[3]] }, { ...second, a: [p[4], p[5]], b: [p[6], p[7]] }]
    }
    const nx = -vy / length, ny = vx / length
    const dx = (wy - distance * vx / length) / length, dy = (-wx - distance * vy / length) / length
    const g = [-vy, vx, vy, -vx, uy, -ux, -uy, ux]
    const h = [nx, ny, 0, 0, -nx - dx, -ny - dy, dx, dy]
    const dot = (a: number[], b: number[]) => a.reduce((sum, x, i) => sum + x * b[i], 0)
    const gg = dot(g, g), gh = dot(g, h), hh = dot(h, h)
    const determinant = gg * hh - gh * gh
    if (!(determinant > 1e-12 * gg * hh)) return
    const alongG = (hh * cross - gh * distance) / determinant
    const alongH = (gg * distance - gh * cross) / determinant
    for (let i = 0; i < p.length; i++) p[i] -= alongG * g[i] + alongH * h[i]
  }
}

/**
 * The lines as the relation puts them, keyed by id; lines that do not move
 * are left out. Null when nothing can be placed (a degenerate or non-finite
 * line, or everything fixed) — the caller then leaves the solver to it.
 */
export function placeForRelation(kind: PlacedRelation, lines: readonly SketchLine[], freeDirections = true): Map<number, SketchLine> | null {
  const out = new Map<number, SketchLine>()
  if (lines.length === 0 || !lines.every(finite)) return null
  const free = lines.filter((l) => !l.fixed)
  if (free.length === 0) return null

  if (kind === 'horizontal' || kind === 'vertical') {
    for (const l of free) {
      // The fitted carrier in the native sketch runs from greater to lesser
      // sheet X, independently of the section traversal or brush stroke.
      // Drawn lines retain their authored endpoint order.
      const reverse = Boolean(l.points?.length) && l.a[0] < l.b[0]
      const held = reverse ? l.a : l.b, moving = reverse ? l.b : l.a
      const placed: Vec2 = kind === 'horizontal' ? [moving[0], held[1]] : [held[0], moving[1]]
      if (Math.hypot(held[0] - placed[0], held[1] - placed[1]) <= 1e-12) continue
      out.set(l.id, reverse ? { ...l, b: placed } : { ...l, a: placed })
    }
    return out
  }

  if (kind === 'equal') {
    if (lines.length < 2) return null
    const fixedLens = lines.filter((l) => l.fixed).map(len)
    // A fixed line's length is the one the others take; otherwise the mean.
    const target = fixedLens.length ? fixedLens[0] : lines.reduce((s, l) => s + len(l), 0) / lines.length
    if (!(target > 1e-12) || !Number.isFinite(target)) return null
    for (const l of free) out.set(l.id, lineAt(l, angle(l), target))
    return out
  }

  // Parallel and perpendicular, between the first line and each other one.
  if (lines.length < 2) return null
  if (freeDirections && free.length === 2 && lines.length === 2) {
    const placed = freePair(kind, lines)
    if (placed) return placed
  }
  const first = lines[0]
  const quarter = kind === 'perpendicular' ? Math.PI / 2 : 0
  // Each line's direction measured as the first's would be: the others
  // turned back by the quarter they should stand at.
  const aim = lines.map((l, i) => (i === 0 ? angle(first) : angle(first) + undirectedTurn(angle(first), angle(l) - quarter)))
  const fixed = lines.findIndex((l) => l.fixed)
  let common: number
  if (fixed >= 0) common = aim[fixed]
  else {
    // The least motion of the ends: each line's turn weighted by its length².
    const w = lines.map((l) => len(l) ** 2)
    const total = w.reduce((s, x) => s + x, 0)
    if (!(total > 0)) return null
    common = aim[0] + lines.reduce((s, _l, i) => s + w[i] * (aim[i] - aim[0]), 0) / total
  }
  lines.forEach((l, i) => {
    if (l.fixed) return
    const theta = angle(l) + (common - aim[i])
    if (Math.abs(common - aim[i]) > 1e-15) out.set(l.id, lineAt(l, theta, len(l)))
  })
  return out
}

/** Place a driving angle between two otherwise free carriers in its selected sector. */
export function resizeFreeAngle(sketch: Sketch, dim: Extract<Constraint, { kind: 'angle' }>, degrees: number): boolean {
  const a = entityOf(sketch, dim.a), b = entityOf(sketch, dim.b)
  if (a?.kind !== 'line' || b?.kind !== 'line' || a.fixed || b.fixed || a.projected || b.projected) return false
  if (sketch.constraints.some(c => !c.driven && c.id !== dim.id && constraintEntities(c).some(id => id === a.id || id === b.id))) return false
  const sign = dim.sector ? dim.sector.sa * dim.sector.sb : 1
  const placed = freePair('angle', [a, b], sign * Math.cos(degrees * Math.PI / 180))
  if (!placed) return false
  const entities = sketch.entities.map(e => placed.get(e.id) ?? e)
  const measured = measureAngleDimension({ ...sketch, entities }, a.id, b.id, dim.sector)
  if (measured == null || Math.abs(measured - degrees) > 1e-7) return false
  sketch.entities = entities
  return true
}

/** Resize a level or upright line about its midpoint when its ends are free. */
export function resizeAxisLine(sketch: Sketch, dimension: Constraint, length: number): boolean {
  const endpoints = dimension.kind === 'distance' && 'entity' in dimension.q &&
    dimension.p.entity === dimension.q.entity &&
    ((dimension.p.at === 'a' && dimension.q.at === 'b') || (dimension.p.at === 'b' && dimension.q.at === 'a'))
  const entity = dimension.kind === 'length' ? dimension.entity : endpoints ? dimension.p.entity : undefined
  if (entity === undefined) return false
  const line = entityOf(sketch, entity)
  if (line?.kind !== 'line' || line.fixed || line.projected) return false
  const related = sketch.constraints.filter(c => !c.driven && c.id !== dimension.id && constraintEntities(c).includes(entity))
  if (related.length !== 1) return false
  const relation = related[0]
  if (relation.kind !== 'horizontal' && relation.kind !== 'vertical') return false
  const axis = relation.kind === 'horizontal' ? 0 : 1
  if (dimension.kind === 'distance' && dimension.axis && dimension.axis !== (axis === 0 ? 'x' : 'y')) return false
  if (line.a[1 - axis] !== line.b[1 - axis]) return false
  const center = (line.a[axis] + line.b[axis]) / 2
  const half = Math.sign(line.b[axis] - line.a[axis]) * length / 2
  if (!half) return false
  line.a = [...line.a]
  line.b = [...line.b]
  line.a[axis] = center - half
  line.b[axis] = center + half
  return true
}