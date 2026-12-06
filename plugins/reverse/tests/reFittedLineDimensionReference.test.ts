// SPDX-License-Identifier: AGPL-3.0-only
import { expect, it } from 'vitest'
import { useReverse } from '../state/reStore'
import { XY } from './reKit'
import machineLine from './fixtures/machine-part-fitted-line.json'
import type { SketchLine } from '../core/sketch'

it('keeps the native fitted endpoint on Make Horizontal and grows the dimension about the measured midpoint', () => {
  // Native basic_part at Z=295, section indices 671 and 672, then a 12.5 mm dimension.
  const store = () => useReverse.getState()
  const start: [number, number] = [226.4845428466797, 125.93770599365234]
  const end: [number, number] = [216.17120361328125, 119.25569152832031]
  store().reset()
  store().startSketch({ kind: 'world', axis: 'z', offset: 295 }, { ...XY, origin: [0, 0, 295] }, [
    { kind: 'line', a: [...end], b: [...start], points: [start, end], pointWeights: [1, 1], scatter: 0.001 },
  ])
  const line = () => {
    const e = store().sketchDraft!.sketch.entities[0]
    if (e.kind !== 'line') throw Error('Missing fitted line')
    return e
  }
  useReverse.setState({ sketchDraft: { ...store().sketchDraft!, selection: [line().id] } })
  store().addRelation('horizontal')
  expect(line().a).toEqual(end)
  expect(line().b).toEqual([start[0], end[1]])
  useReverse.setState({ sketchDraft: { ...store().sketchDraft!, selection: [line().id] } })
  store().addDimension('length')
  const dimension = store().sketchDraft!.sketch.constraints.find(c => c.kind === 'length')!
  store().setDimensionValue(dimension.id, 12.5)
  expect(line().a).toEqual([215.07787322998047, end[1]])
  expect(line().b).toEqual([227.57787322998047, end[1]])
  expect(line().b[0] - line().a[0]).toBe(12.5)
})


it('places the machine_part fitted line the same way for either brush traversal', () => {
  for (const reversed of [false, true]) {
    const store = () => useReverse.getState()
    const line = structuredClone(machineLine) as SketchLine
    if (reversed) { line.points!.reverse(); line.pointWeights!.reverse() }
    store().reset()
    store().startSketch({ kind: 'world', axis: 'z', offset: 0 }, XY)
    store().setSketch({ entities: [line], constraints: [], nextId: 2 }, undefined, true)
    useReverse.setState({ sketchDraft: { ...store().sketchDraft!, selection: [1] } })
    store().addRelation('horizontal')
    const l = store().sketchDraft!.sketch.entities[0]
    if (l.kind !== 'line') throw Error('Missing fitted line')
    expect(l.b[1]).toBe(l.a[1])
    expect(l.a[1]).toBe(machineLine.a[1])
    expect(Math.abs(l.a[1] - 0.016501015866462243)).toBeLessThan(5e-8)
  }
})
