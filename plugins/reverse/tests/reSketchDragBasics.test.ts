// SPDX-License-Identifier: AGPL-3.0-only
// The basic drags the user set out (1.3.78), each on drawn pieces and on
// the same pieces fitted to slice points, as Extract Primitives makes them:
// a dimensioned width leaves the height free, an arc held by its centre and
// radius lets its ends run round, two lines joined at a corner both follow
// it, and a free end moves without its other end.
import { describe, expect, it } from 'vitest'
import { useReverse } from '../state/reStore'
import { addConstraint, addEntity, addRectangle, anchorPoint, emptySketch, type AnchorAt, type Sketch, type SketchEntity } from '../core/sketch'
import type { Vec2 } from '../../../src/core/flat/types'
import { XY } from './reKit'

const s = () => useReverse.getState()
const d = () => s().sketchDraft!
const piece = (id: number) => d().sketch.entities.find((e) => e.id === id)!
const line = (id: number) => piece(id) as Extract<SketchEntity, { kind: 'line' }>
const arc = (id: number) => piece(id) as Extract<SketchEntity, { kind: 'arc' }>

/** Slice points along a segment, a hundredth either side. */
function along(a: Vec2, b: Vec2, n = 30): Vec2[] {
  const nx = -(b[1] - a[1]), ny = b[0] - a[0], l = Math.hypot(nx, ny)
  return Array.from({ length: n }, (_, i) => {
    const t = (i + 0.5) / n, w = 0.01 * Math.sin(i * 2.3)
    return [a[0] + (b[0] - a[0]) * t + (nx / l) * w, a[1] + (b[1] - a[1]) * t + (ny / l) * w] as Vec2
  })
}

/** Every line given the slice points it lies on: the extracted variant. */
function fitAll(sketch: Sketch) {
  sketch.entities = sketch.entities.map((e) => (e.kind === 'line' ? { ...e, points: along(e.a, e.b), scatter: 0.01 } : e))
  // The Fit tools infer the axis relations they find; a placed one would
  // replace the fit across its line.
  sketch.constraints = sketch.constraints.map((c) => (c.kind === 'horizontal' || c.kind === 'vertical' ? { ...c, inferred: true } : c))
}

function open(sketch: Sketch) {
  useReverse.setState({ ...useReverse.getInitialState() }, true)
  useReverse.setState({ features: [{ id: 1, kind: 'sketch', name: 'Sketch(1)', plane: { kind: 'world', axis: 'z', offset: 0 }, frame: XY, sketch, visible: true }] as never, nextFeatureId: 2 })
  s().editSketch(1)
}

function drag(from: Vec2, to: Vec2) {
  expect(s().sketchDragStart(from, 0.3)).toBe(true)
  for (let i = 1; i <= 8; i++) s().sketchDrag([from[0] + (to[0] - from[0]) * i / 8, from[1] + (to[1] - from[1]) * i / 8], 0.3, {})
  s().sketchDragEnd()
  expect(d().error ?? null).toBeNull()
}

const at = (e: SketchEntity, where: AnchorAt) => anchorPoint(e, where)
const near = (p: Vec2, q: Vec2, tol = 1e-3) => expect(Math.hypot(p[0] - q[0], p[1] - q[1])).toBeLessThan(tol)

for (const fitted of [false, true]) {
  describe(fitted ? 'extracted (fitted) pieces' : 'drawn pieces', () => {
    it('a dimensioned width leaves the height free: the top side goes up, the width stays', () => {
      const sketch = emptySketch()
      const [bottom, right, top, left] = addRectangle(sketch, [0, 0], [100, 50])
      addConstraint(sketch, { kind: 'horizontal', entity: bottom })
      addConstraint(sketch, { kind: 'vertical', entity: right })
      addConstraint(sketch, { kind: 'horizontal', entity: top })
      addConstraint(sketch, { kind: 'vertical', entity: left })
      addConstraint(sketch, { kind: 'length', entity: bottom, value: 100 })
      if (fitted) fitAll(sketch)
      open(sketch)
      drag([50, 50], [50, 70])
      near(at(line(top), 'a'), [100, 70])
      near(at(line(top), 'b'), [0, 70])
      near(at(line(bottom), 'a'), [0, 0])
      near(at(line(bottom), 'b'), [100, 0])
      // And by its corner, straight up: the height again, never the width.
      drag([100, 70], [100, 80])
      expect(Math.abs(line(bottom).b[0] - line(bottom).a[0])).toBeCloseTo(100, 6)
      near(at(line(right), 'b'), [100, 80])
      near(at(line(left), 'a'), [0, 80])
    })

    it('an arc held by its centre and radius: an end runs round the circle, the other end stays', () => {
      const sketch = emptySketch()
      const a = addEntity(sketch, { kind: 'arc', c: [0, 0], r: 10, start: 0, sweep: Math.PI / 2 })
      addConstraint(sketch, { kind: 'pointOn', p: { entity: a, at: 'center' }, on: { datum: 'yz' } })
      addConstraint(sketch, { kind: 'pointOn', p: { entity: a, at: 'center' }, on: { datum: 'zx' } })
      addConstraint(sketch, { kind: 'radius', entity: a, value: 10 })
      open(sketch)
      drag([0, 10], [-8, 8])
      near(arc(a).c, [0, 0], 1e-6)
      expect(arc(a).r).toBeCloseTo(10, 6)
      near(at(arc(a), 'a'), [10, 0])
      near(at(arc(a), 'b'), [-10 / Math.SQRT2, 10 / Math.SQRT2])
    })

    it('two lines joined at a corner both follow it, their far ends staying', () => {
      const sketch = emptySketch()
      const l1 = addEntity(sketch, { kind: 'line', a: [0, 0], b: [10, 10] })
      const l2 = addEntity(sketch, { kind: 'line', a: [10, 10], b: [20, 0] })
      addConstraint(sketch, { kind: 'coincident', p: { entity: l1, at: 'b' }, q: { entity: l2, at: 'a' } })
      if (fitted) fitAll(sketch)
      open(sketch)
      drag([10, 10], [11, 14])
      near(at(line(l1), 'b'), [11, 14])
      near(at(line(l2), 'a'), [11, 14])
      near(at(line(l1), 'a'), [0, 0])
      near(at(line(l2), 'b'), [20, 0])
    })

    it('a free end moves; the other end stays where it was', () => {
      const sketch = emptySketch()
      const l = addEntity(sketch, { kind: 'line', a: [0, 0], b: [20, 0] })
      if (fitted) fitAll(sketch)
      open(sketch)
      drag([20, 0], [20, 8])
      near(at(line(l), 'b'), [20, 8])
      near(at(line(l), 'a'), [0, 0], 1e-6)
    })
  })
}
