// SPDX-License-Identifier: AGPL-3.0-only
// Extracted (fitted) sketch pieces drag like drawn ones (1.3.78).
//
// A sketch made with the Fit tools keeps each piece's slice points, and the
// solver keeps the piece on them. The drag's guard against moving "fully
// constrained" pieces counted those points as definitions, so every piece of
// an extracted profile was fully constrained, and any drag that settled one
// of them by a micron was refused: the user could select the ends but not
// move them. Only a Fix, a dimension, a relation or a datum holds a piece
// against the hand. Reproduced first on a user's 17-piece extracted profile;
// built again here from made-up geometry of the same kind.
import { describe, expect, it } from 'vitest'
import { useReverse } from '../state/reStore'
import { addConstraint, addEntity, anchorPoint, emptySketch, type AnchorAt, type Sketch, type SketchEntity } from '../core/sketch'
import type { Vec2 } from '../../../src/core/flat/types'
import { XY } from './reKit'

const s = () => useReverse.getState()
const d = () => s().sketchDraft!
const piece = (id: number) => d().sketch.entities.find((e) => e.id === id)!

/** Slice points along a segment, scattered a hundredth either side. */
function along(a: Vec2, b: Vec2, n = 40): Vec2[] {
  const nx = -(b[1] - a[1]), ny = b[0] - a[0], l = Math.hypot(nx, ny)
  return Array.from({ length: n }, (_, i) => {
    const t = (i + 0.5) / n, wobble = 0.01 * Math.sin(i * 2.3)
    return [a[0] + (b[0] - a[0]) * t + (nx / l) * wobble, a[1] + (b[1] - a[1]) * t + (ny / l) * wobble] as Vec2
  })
}

/** An extracted L with a filleted corner, and a separate extracted line
 *  (axis relations inferred, as the Fit tools make them: a placed one
 *  replaces the fit across the line)
 *  standing half a millimetre off the L's far end. */
function profile() {
  const sketch: Sketch = emptySketch()
  const fit = (a: Vec2, b: Vec2) => addEntity(sketch, { kind: 'line', a, b, points: along(a, b), scatter: 0.01 })
  const h = fit([2, 0], [20, 0])
  const v = fit([0, 2], [0, 15])
  const corner = addEntity(sketch, { kind: 'arc', c: [2, 2], r: 2, start: Math.PI, sweep: Math.PI / 2 })
  const g = fit([20.5, 0.5], [20.5, 10])
  addConstraint(sketch, { kind: 'horizontal', entity: h, inferred: true })
  addConstraint(sketch, { kind: 'vertical', entity: v, inferred: true })
  addConstraint(sketch, { kind: 'vertical', entity: g, inferred: true })
  addConstraint(sketch, { kind: 'coincident', p: { entity: v, at: 'a' }, q: { entity: corner, at: 'a' } })
  addConstraint(sketch, { kind: 'coincident', p: { entity: h, at: 'a' }, q: { entity: corner, at: 'b' } })
  addConstraint(sketch, { kind: 'tangent', a: h, b: corner })
  addConstraint(sketch, { kind: 'tangent', a: v, b: corner })
  return { sketch, h, v, corner, g }
}

function open(sketch: Sketch) {
  useReverse.setState({ ...useReverse.getInitialState() }, true)
  useReverse.setState({ features: [{ id: 1, kind: 'sketch', name: 'Sketch(1)', plane: { kind: 'world', axis: 'z', offset: 0 }, frame: XY, sketch, visible: true }] as never, nextFeatureId: 2 })
  s().editSketch(1)
}

function drag(entity: number, at: AnchorAt, to: Vec2) {
  const from = anchorPoint(piece(entity), at)
  const took = s().sketchDragStart(from, 0.3)
  for (let i = 1; i <= 8; i++) s().sketchDrag([from[0] + (to[0] - from[0]) * i / 8, from[1] + (to[1] - from[1]) * i / 8], 0.3, {})
  s().sketchDragEnd()
  return took
}

const near = (p: Vec2, q: Vec2, tol: number) => expect(Math.hypot(p[0] - q[0], p[1] - q[1])).toBeLessThan(tol)

describe('extracted pieces drag like drawn ones', () => {
  it('takes one fitted line’s end onto another’s and holds it there', () => {
    const { sketch, h, g } = profile()
    open(sketch)
    const before = structuredClone(d().sketch)
    expect(drag(g, 'a', [20, 0])).toBe(true)
    expect(d().error ?? null).toBeNull()
    near(anchorPoint(piece(g), 'a'), [20, 0], 1e-3)
    // Dropped on the end it snapped to: one coincidence, nothing more.
    const added = d().sketch.constraints.filter((c) => !before.constraints.some((b) => b.id === c.id))
    expect(added).toEqual([expect.objectContaining({ kind: 'coincident' })])
    // The line it was dropped on stays on its slice points.
    near(anchorPoint(piece(h), 'b'), [20, 0], 1e-3)
    expect(d().report?.ok).toBe(true)
  })

  it('moves a fitted line’s end off its line', () => {
    const { sketch, g } = profile()
    open(sketch)
    expect(drag(g, 'b', [23, 9])).toBe(true)
    expect(d().error ?? null).toBeNull()
    near(anchorPoint(piece(g), 'b'), [23, 9], 1e-5)
  })

  it('drags the corner a fitted line shares with its fillet, the fillet giving by its radius', () => {
    const { sketch, h, corner } = profile()
    open(sketch)
    expect(drag(h, 'a', [3, 0])).toBe(true)
    expect(d().error ?? null).toBeNull()
    near(anchorPoint(piece(h), 'a'), [3, 0], 1e-5)
    near(anchorPoint(piece(corner), 'b'), [3, 0], 1e-5)
    expect((piece(corner) as Extract<SketchEntity, { kind: 'arc' }>).r).toBeCloseTo(3, 3)
    expect(d().report?.ok).toBe(true)
  })

  it('moves a fitted line by its body', () => {
    const { sketch, g } = profile()
    open(sketch)
    expect(drag(g, 'mid' as AnchorAt, [22, 5.25])).toBe(true)
    expect(d().error ?? null).toBeNull()
    expect((piece(g) as Extract<SketchEntity, { kind: 'line' }>).a[0]).toBeCloseTo(22, 6)
  })

  it('still holds what a Fix holds: a fillet between two fixed fitted lines does not move', () => {
    const { sketch, h, v, corner } = profile()
    sketch.entities = sketch.entities.map((e) => (e.id === h || e.id === v ? { ...e, fixed: true } : e))
    open(sketch)
    const before = structuredClone(piece(corner)) as Extract<SketchEntity, { kind: 'arc' }>
    drag(corner, 'center', [4, 4])
    const after = piece(corner) as typeof before
    near(after.c, before.c, 1e-9)
    expect(after.r).toBeCloseTo(before.r, 9)
  })
})
