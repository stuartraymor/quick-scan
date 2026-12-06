// SPDX-License-Identifier: AGPL-3.0-only
import { expect, it } from 'vitest'
import { addConstraint, addEntity, anchorPoint, type EntityInput } from '../core/sketch'
import { sketchDragSnap } from '../state/reSketchSlice'
import { useReverse } from '../state/reStore'
import { XY } from './reKit'
import type { Vec2 } from '../../../src/core/flat/types'

const state = () => useReverse.getState()
const draft = () => state().sketchDraft!
function open(target: EntityInput, fitted: boolean) {
  useReverse.setState({ ...useReverse.getInitialState() }, true)
  state().startSketch({ kind: 'world', axis: 'z', offset: 0 }, XY, [
    { kind: 'line', a: [10, 10], b: [20, 10], ...(fitted ? { points: [[11, 10], [19, 10]] as Vec2[] } : {}) }, target,
  ])
}
const beforePress: Vec2 = [15, 10]
it('carries a selected midpoint freely with snapping disabled', () => {
  open({kind:'line', a:[23,4], b:[23,16]}, false)
  state().sketchClick(beforePress, 0.2, false)
  expect(state().sketchDragStart(beforePress, 0.2)).toBe(true)
  state().sketchDrag([23,8], 0.2, {off:true})
  expect(sketchDragSnap()).toBeNull()
  state().sketchDragEnd()
  expect(anchorPoint(draft().sketch.entities[0], 'center')).toEqual([23,8])
  expect(draft().sketch.constraints).toHaveLength(0)
})

it('leaves a midpoint free to slide along a target it is already constrained to', () => {
  open({kind:'line', a:[5,10], b:[35,10], fixed:true}, false)
  const sk = structuredClone(draft().sketch)
  for (const at of ['a','b'] as const)
    addConstraint(sk, {kind:'pointOn', p:{entity:1, at}, on:{line:2}})
  state().setSketch(sk)
  state().sketchClick(beforePress, 0.2, false)
  expect(state().sketchDragStart(beforePress, 0.2)).toBe(true)
  state().sketchDrag([18,10], 0.2, {})
  state().sketchDragEnd()
  expect(draft().sketch.constraints).toEqual(sk.constraints)
  expect(draft().report?.ok).toBe(true)
  expect(anchorPoint(draft().sketch.entities[0], 'center')[0]).toBeCloseTo(18,4)
})

for (const fitted of [false, true]) {
  it(`keeps the fixed vertex and length of a ${fitted ? 'fitted' : 'drawn'} side when its midpoint cannot reach a guide`, () => {
    open({kind:'line', a:[25,6], b:[25,22], construction:true}, fitted)
    const sk = structuredClone(draft().sketch)
    const pin = addEntity(sk, {kind:'point', p:[10,10], fixed:true})
    addConstraint(sk, {kind:'coincident', p:{entity:1,at:'a'}, q:{entity:pin,at:'center'}})
    addConstraint(sk, {kind:'length', entity:1, value:10})
    state().setSketch(sk)
    state().sketchClick(beforePress, 0.2, false)
    expect(state().sketchDragStart(beforePress,0.2)).toBe(true)
    state().sketchDrag([25,16],0.2,{})
    state().sketchDragEnd()
    const pieces = draft().sketch.entities
    const a=anchorPoint(pieces[0],'a'), b=anchorPoint(pieces[0],'b')
    expect(Math.hypot(a[0]-10,a[1]-10)).toBeLessThan(1e-5)
    expect(Math.hypot(b[0]-a[0],b[1]-a[1])).toBeCloseTo(10,5)
    expect(pieces[1]).toEqual(sk.entities[1])
    expect(draft().sketch.constraints).toEqual(sk.constraints)
    expect(draft().report?.ok).toBe(true)
  })
  for (const destination of ['construction', 'line', 'endpoint', 'midpoint'] as const) {
    it(`snaps a ${fitted ? 'fitted' : 'drawn'} midpoint to a ${destination} and restores it with undo/redo`, () => {
      const target: EntityInput = { kind: 'line', a: [23, 4], b: [23, 16], construction: destination === 'construction' }
      const to: Vec2 = [23, destination === 'endpoint' ? 16 : destination === 'midpoint' ? 10 : 8]
      open(target, fitted)
      const before = structuredClone(draft().sketch)
      expect(state().sketchDragStart(beforePress, 0.2)).toBe(true)
      for (let step = 1; step <= 8; step++) state().sketchDrag([15 + step, 10 + (to[1] - 10) * step / 8], 0.2, {})
      const point = destination === 'midpoint' || destination === 'endpoint'
      expect(sketchDragSnap()).toMatchObject({ at: to, kind: point ? 'point' : 'curve' })
      state().sketchDragEnd()
      expect(draft().error).toBeFalsy()
      expect(draft().report?.ok).toBe(true)
      expect(draft().sketch.constraints).toHaveLength(1)
      expect(draft().sketch.constraints[0]).toMatchObject(point
        ? {kind:'coincident', p:{entity:1, at:'center'}, q:{entity:2, at:destination === 'midpoint' ? 'center' : 'b'}}
        : {kind:'pointOn', p:{entity:1, at:'center'}, on:{line:2}})
      const actual = anchorPoint(draft().sketch.entities[0], 'center')
      expect(Math.hypot(actual[0]-to[0], actual[1]-to[1])).toBeLessThan(1e-5)
      expect(draft().sketch.entities[1]).toEqual(before.entities[1])
      const after = structuredClone(draft().sketch)
      state().undoSketch()
      expect(draft().sketch).toEqual(before)
      state().redoSketch()
      expect(draft().sketch).toEqual(after)
    })
  }
}

