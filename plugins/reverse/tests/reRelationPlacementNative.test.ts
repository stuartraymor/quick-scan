// SPDX-License-Identifier: AGPL-3.0-only
// Relations added to two free lines land where QUICKSURFACE 8.0.128 puts
// them: its own DXF exports of the same two lines before and after each
// relation (analysis/sketch-modify-constraints-2026-11-10/constraints-observed,
// 2026-11-10). Horizontal, Vertical and Equal match to the export's
// precision; Parallel and Perpendicular match the native angles, with the
// lengths kept (native shortens them by about 1 % for Parallel).
import { beforeEach, describe, expect, it } from 'vitest'
import type { EntityInput, Sketch, SketchLine } from '../core/sketch'
import { placeForRelation, resizeFreeAngle } from '../core/relationPlacement'
import { useReverse } from '../state/reStore'
import { XY } from './reKit'

const s = () => useReverse.getState()
const lines = () => s().sketchDraft!.sketch.entities.filter((e): e is SketchLine => e.kind === 'line')
const BASE: EntityInput[] = [
  { kind: 'line', a: [11.96067476273, 6.59965133667], b: [18.31482505798, 5.155526161194] },
  { kind: 'line', a: [11.96067476273, -0.6209737658501], b: [17.1595249176, -2.931573867798] },
]
const deg = (l: SketchLine) => (Math.atan2(l.b[1] - l.a[1], l.b[0] - l.a[0]) * 180) / Math.PI
const len = (l: SketchLine) => Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1])
const mid = (l: SketchLine) => [(l.a[0] + l.b[0]) / 2, (l.a[1] + l.b[1]) / 2]
const close = (p: readonly number[], q: readonly number[], tol: number) => p.forEach((x, i) => expect(Math.abs(x - q[i])).toBeLessThan(tol))

function relate(kind: 'horizontal' | 'vertical' | 'parallel' | 'perpendicular' | 'equal' | 'collinear', both = true) {
  useReverse.setState({ sketchDraft: { ...s().sketchDraft!, selection: both ? [1, 2] : [1] } })
  s().addRelation(kind)
  expect(s().sketchDraft!.error).toBeNull()
  return lines()
}

beforeEach(() => {
  useReverse.setState({ features: [], nextFeatureId: 1, nextOfKind: {}, results: {}, bodies: [], sketchDraft: null, extrudeDraft: null, revolveDraft: null, past: [], future: [], selection: null, gripField: null, buildVersion: 0 })
  s().startSketch({ kind: 'world', axis: 'z', offset: 0 }, XY, BASE)
})

describe('as QUICKSURFACE places the lines', () => {
  it('shares the movement between two free lines under Make Collinear', () => {
    const input: EntityInput[] = [
      { kind: 'line', a: [-1.292117834091, 4.914013385773], b: [3.090039730072, 3.749523878098] },
      { kind: 'line', a: [3.91744017601, 1.481833934784], b: [7.8399310112, -1.245522975922] },
    ]
    s().startSketch({ kind: 'world', axis: 'z', offset: 0 }, XY, input)
    const [a, b] = relate('collinear')
    close(a.a, [-0.9906573683636, 5.346486042605], 1e-8)
    close(a.b, [2.479227405503, 2.87328671926], 1e-8)
    close(b.a, [4.337711571944, 1.548631267396], 1e-8)
    close(b.b, [7.729011474108, -0.8685558065279], 1e-8)
  })
  it('Horizontal: the second end stays, the first comes onto its height', () => {
    const [l1, l2] = relate('horizontal', false)
    close(l1.a, [11.96067476273, 5.155526161194], 1e-6)
    close(l1.b, [18.31482505798, 5.155526161194], 1e-6)
    close(l2.a, BASE[1].kind === 'line' ? BASE[1].a : [], 1e-9)
  })

  it('Vertical: the second end stays, the first comes across to it', () => {
    const [l1] = relate('vertical', false)
    close(l1.a, [18.31482505798, 6.59965133667], 1e-6)
    close(l1.b, [18.31482505798, 5.155526161194], 1e-6)
  })

  it('Equal: directions and midpoints kept, both lengths the mean', () => {
    const [l1, l2] = relate('equal')
    close(l1.a, [12.1623, 6.5538], 2e-4); close(l1.b, [18.1132, 5.2013], 2e-4)
    close(l2.a, [11.7717, -0.537], 2e-4); close(l2.b, [17.3485, -3.0155], 2e-4)
    expect(deg(l1)).toBeCloseTo(-12.80, 2)
    expect(deg(l2)).toBeCloseTo(-23.96, 2)
  })

  it('Parallel: both turn about their midpoints to native’s common angle', () => {
    const [l1, l2] = relate('parallel')
    expect(deg(l1)).toBeCloseTo(-17.62, 1)
    expect(deg(l2)).toBeCloseTo(-17.62, 1)
    close(mid(l1), [15.1375, 5.8776], 1e-3)
    close(mid(l2), [14.5601, -1.7763], 1e-3)
    // Native's ends, within the 1 % it shortens the lines by.
    close(l1.a, [12.0722, 6.8513], 0.05); close(l2.b, [17.2296, -2.6242], 0.05)
  })

  it('Perpendicular: the turn shared by length², as native (21.43°, −68.57°)', () => {
    const [l1, l2] = relate('perpendicular')
    expect(Math.abs(deg(l1) - 21.43)).toBeLessThan(0.3)
    expect(Math.abs(deg(l2) + 68.57)).toBeLessThan(0.3)
    expect(Math.abs(Math.abs(deg(l1) - deg(l2)) - 90)).toBeLessThan(1e-6)
    expect(len(l1)).toBeCloseTo(21.0271315587, 6)
  })

  it('a line already Horizontal keeps its direction for Parallel; the other turns to it', () => {
    relate('horizontal', false)
    const [l1, l2] = relate('parallel')
    expect(Math.abs(deg(l1))).toBeLessThan(1e-6)
    expect(Math.abs(deg(l2))).toBeLessThan(1e-6)
    close(mid(l2), [14.5601, -1.7763], 1e-3)
    expect(len(l2)).toBeCloseTo(5.689, 3)
  })

  it('Horizontal on a line already parallel to another still keeps its second end; the other turns with it', () => {
    const [p1] = relate('parallel')
    const [l1, l2] = relate('horizontal', false)
    close(l1.b, p1.b, 1e-6)
    expect(l1.a[1]).toBeCloseTo(p1.b[1], 6)
    expect(Math.abs(deg(l2))).toBeLessThan(1e-4)
  })

  it('Undo puts both lines back', () => {
    relate('parallel')
    s().undoSketch()
    close(lines()[0].a, [11.96067476273, 6.59965133667], 1e-12)
  })
})

it('keeps the basic_part endpoints at the native 65 degree sector solution', () => {
  const dimension = { kind: 'angle', a: 1, b: 2, id: 3, value: 65, sector: { sa: 1, sb: -1, flip: false } } as const
  const sketch: Sketch = { entities: [
    { kind: 'line', id: 1, a: [226.4845428466797, 125.93770599365234], b: [216.17120361328125, 119.25569152832031] },
    { kind: 'line', id: 2, a: [244.3233184814453, 117.26470184326172], b: [238.3147735595703, 126.62430572509766] },
  ], constraints: [dimension], nextId: 4 }
  expect(resizeFreeAngle(sketch, dimension, 65)).toBe(true)
  const [first, second] = sketch.entities as SketchLine[]
  close(first.a, [225.81618137875398, 126.95009992793301], 2e-8)
  close(first.b, [216.8395650812069, 118.24329759403965], 2e-8)
  close(second.a, [243.18880531528484, 116.55282877939152], 2e-8)
  close(second.b, [239.44928672573081, 127.33617878896786], 2e-8)
})

describe('placeForRelation', () => {
  const l = (id: number, a: [number, number], b: [number, number], fixed = false): SketchLine => ({ id, kind: 'line', a, b, ...(fixed ? { fixed } : {}) })
  it('a fixed line does not move; the free one takes the whole turn', () => {
    const out = placeForRelation('parallel', [l(1, [0, 0], [10, 0], true), l(2, [0, 5], [10, 7])])!
    expect(out.has(1)).toBe(false)
    const m = out.get(2)!
    expect(m.a[1]).toBeCloseTo(m.b[1], 12)
  })
  it('takes the fixed line’s length for Equal', () => {
    const out = placeForRelation('equal', [l(1, [0, 0], [4, 0]), l(2, [0, 5], [10, 5], true)])!
    expect(Math.hypot(out.get(1)!.b[0] - out.get(1)!.a[0], 0)).toBeCloseTo(10, 12)
  })
  it('refuses degenerate or non-finite lines rather than inventing a place', () => {
    expect(placeForRelation('parallel', [l(1, [0, 0], [0, 0]), l(2, [0, 5], [10, 7])])).toBeNull()
    expect(placeForRelation('equal', [l(1, [0, 0], [Number.NaN, 0]), l(2, [0, 5], [10, 7])])).toBeNull()
    expect(placeForRelation('horizontal', [l(1, [0, 0], [0, 5], true)])).toBeNull()
  })
  it('a vertical line made horizontal is left to the solver rather than collapsed', () => {
    expect(placeForRelation('horizontal', [l(1, [3, 0], [3, 5])])!.size).toBe(0)
    expect(placeForRelation('horizontal', [l(1, [3, 5], [3, 5.0000000000001])])).toBeNull()
  })
})
