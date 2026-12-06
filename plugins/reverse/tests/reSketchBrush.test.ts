// SPDX-License-Identifier: AGPL-3.0-only
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { brushPoints, brushedPoints, fitBrushPrimitive, sketchWithBrushFit } from '../core/sketchBrush'
import { addConstraint, addEntity, emptySketch, type SketchLine } from '../core/sketch'
import { fitBrushClosedShape } from '../core/sketchBrushShapes'
import type { Vec2 } from '../../../src/core/flat/types'
import { useSketchBrush } from '../state/sketchBrushStore'
import { useReverse } from '../state/reStore'
import { XY } from './reKit'
import nativeBasicLine from './fixtures/basic-part-line-117.json'

const options = { tolerance: 0.1, axisDegrees: 1, curvePoints: 8 }
it('keeps curve painting immediate and commits the latest full selection before its preview timer', () => {
  vi.useFakeTimers()
  try {
    useReverse.getState().startSketch({kind:'world',axis:'z',offset:0},XY,[])
    const brush=useSketchBrush.getState()
    brush.setOpen(true);brush.setPrimitive('curve')
    const points=brushPoints([Array.from({length:51},(_,i):Vec2=>[i/5,Math.sin(i/10)])])
    brush.setSelected(points.slice(0,25))
    expect(useSketchBrush.getState().preview).toBeNull()
    expect(useSketchBrush.getState().selected).toHaveLength(25)
    vi.advanceTimersByTime(60)
    brush.setSelected(points)
    expect(useSketchBrush.getState().preview).toBeNull()
    expect(brush.apply()).toBe(true)
    const before=structuredClone(useReverse.getState().sketchDraft!.sketch)
    expect(before.entities[0]).toMatchObject({kind:'spline',points:points.map(p=>p.p)})
    vi.advanceTimersByTime(500)
    expect(useReverse.getState().sketchDraft!.sketch).toEqual(before)
    expect(useSketchBrush.getState().preview).toBeNull()
    brush.setSelected(points)
    vi.advanceTimersByTime(120)
    expect(useSketchBrush.getState().preview?.ok).toBe(true)
    brush.setSelected(points.slice(0,25));brush.clear()
    vi.advanceTimersByTime(500)
    expect(useSketchBrush.getState().preview).toBeNull()
  } finally { useSketchBrush.getState().setOpen(false);vi.useRealTimers() }
})
const sample = (points: Vec2[]) => brushPoints([points])
const arc = (start = 0, sweep = Math.PI / 2, count = 50): Vec2[] => Array.from({ length: count }, (_, i) => { const a = start + sweep * i / (count - 1); return [3 + 10 * Math.cos(a), -2 + 10 * Math.sin(a)] })
const transform = (p: Vec2): Vec2 => [25 + p[0] * Math.cos(0.37) - p[1] * Math.sin(0.37), -18 + p[0] * Math.sin(0.37) + p[1] * Math.cos(0.37)]
const polygonPoints = (corners: Vec2[]): Vec2[] => corners.flatMap((a, j) => Array.from({ length: 30 }, (_, i): Vec2 => { const b = corners[(j + 1) % corners.length], u = i / 30; return transform([a[0] * (1 - u) + b[0] * u, a[1] * (1 - u) + b[1] * u]) }))

describe('section-point brush geometry', () => {
  it('matches the saved QUICKSURFACE basic_part line with all 117 picked samples', () => {
    const fit = fitBrushPrimitive('line', sample(nativeBasicLine.points.map(([x,y]) => [x,y])), options)
    if (!fit.ok || fit.entity.kind !== 'line') throw Error('Expected a fitted line')
    for (const end of ['a', 'b'] as const) {
      const [x, y] = nativeBasicLine[end]
      expect(Math.hypot(fit.entity[end][0] - x, fit.entity[end][1] - y)).toBeLessThan(0.000002)
    }
    expect(fit.axis).toBeUndefined()
  })
  it('keeps a continuous curve selectable across repeated section vertices', () => {
    const data=Array.from({length:41},(_,i):Vec2=>[i/2,.02*Math.sin(i*.2)])
    const baseline=fitBrushPrimitive('curve',sample(data),options)
    const repeated=sample(data.flatMap((p,i)=>i===0||i===20||i===40?[p,p,p]:[p]))
    const fitted=fitBrushPrimitive('curve',[...repeated].reverse(),options)
    expect(fitted).toEqual(baseline)
    expect(fitBrushPrimitive('curve',repeated.filter(p=>p.index!==10),options).ok).toBe(false)
    const overlap=brushPoints([data,data])
    expect(fitBrushPrimitive('curve',overlap,options).ok).toBe(false)
  })
  it('retains length-weighted wall geometry when section vertices repeat', () => {
    const data=Array.from({length:21},(_,i):Vec2=>[98.7+.03*Math.sin(i*.4),i*5])
    const original=fitBrushPrimitive('line',sample(data),options)
    const repeated=sample(data.flatMap((p,i)=>i===0||i===10||i===20?[p,p,p]:[p]))
    const fitted=fitBrushPrimitive('line',[...repeated,...repeated],options)
    if(!original.ok||original.entity.kind!=='line'||!fitted.ok||fitted.entity.kind!=='line')throw Error('Expected fitted lines')
    expect(fitted.entity.a).toEqual(original.entity.a)
    expect(fitted.entity.b).toEqual(original.entity.b)
    expect(fitted.entity.points).toEqual(original.entity.points)
    expect(fitted.entity.pointWeights).toEqual(original.entity.pointWeights)
    expect(fitted.maxDeviation).toEqual(original.maxDeviation)
  })
  it('does not assign segment-length weight across an actual selection gap', () => {
    const selected=sample([[0,0],[0,1],[2,50],[2,99],[2,100]]).filter(p=>p.index!==2)
    const fit=fitBrushPrimitive('line',selected,options)
    if(!fit.ok||fit.entity.kind!=='line')throw Error('Expected fitted line')
    expect(fit.entity.pointWeights).toEqual([.5,.5,.5,.5])
  })
  it('keeps isolated zero-length runs usable as distinct line samples', () => {
    const isolated=brushPoints([[[0,0]],[[2,5]]])
    const repeated=brushPoints([[[0,0],[0,0]],[[2,5],[2,5],[2,5]]])
    const baseline=fitBrushPrimitive('line',isolated,options)
    expect(baseline.ok).toBe(true)
    expect(fitBrushPrimitive('line',repeated,options)).toEqual(baseline)
  })
  it('selects the whole swept circle without skipping fast pointer movement', () => {
    const pts = sample([[0, 0], [5, 0.8], [10, 0], [5, 1.1], [-1.1, 0]])
    expect(brushedPoints(pts, [0, 0], [10, 0], 1).map((p) => p.index)).toEqual([0, 1, 2])
    expect(brushedPoints(pts, [5, 0], [5, 0], 1).map((p) => p.index)).toEqual([1])
    expect(brushedPoints(pts, [0, 0], [10, 0], NaN)).toEqual([])
  })
  it('fits the actual selected line points and records data for the solver', () => {
    const fit = fitBrushPrimitive('line', sample([[0, 2], [5, 2], [10, 2]]), options)
    expect(fit.ok).toBe(true)
    if (!fit.ok || fit.entity.kind !== 'line') throw new Error('Expected line')
    expect(fit.entity.a[1]).toBeCloseTo(2)
    expect(fit.entity.b[1]).toBeCloseTo(2)
    expect(fit.entity.points).toHaveLength(3)
    expect(fit.axis).toBe('horizontal')
    const original = emptySketch()
    const made = sketchWithBrushFit(original, fit)!
    expect(original.entities).toHaveLength(0)
    expect(made.constraints).toMatchObject([{ kind: 'horizontal', entity: 1, inferred: true }])
  })
  it('retains an independent return visit within an open section', () => {
    // Original obj_000015 section, translated to the native verification frame.
    const points: Vec2[] = [
      [1.873250961, 1.443238139], [-1.440198898, 9.16528511], [-1.369411469, 8.810884476],
      [-1.192779541, 7.916795254], [-1.053186417, 7.448885441], [-0.7896080613, 6.496637344],
      [-0.6688271165, 6.115690231], [-0.4354382157, 5.431370735], [-0.3660116792, 5.245923996],
      [-0.3253908753, 5.13595295], [-0.04228407145, 4.564693928], [0.3751839995, 3.642709732],
      [0.8598155379, 2.894886017], [1.287602425, 2.216831207], [1.414032936, 2.026978493],
      [1.873250961, 1.443238139],
    ]
    const result = fitBrushPrimitive('line', sample([...points, [40, 40]]).slice(0, -1), { ...options, axisDegrees: 0 })
    if (!result.ok || result.entity.kind !== 'line') throw Error('Expected line')
    expect(result.entity.a[0]).toBeCloseTo(-1.96193663, 6)
    expect(result.entity.a[1]).toBeCloseTo(8.91205890, 6)
    expect(result.entity.b[0]).toBeCloseTo(1.70313950, 6)
    expect(result.entity.b[1]).toBeCloseTo(1.36067428, 6)
  })
  it('fits the same selected perimeter across a change of ring start', () => {
    const ring: Vec2[] = [[0, 0], [2, 0.1], [3, -0.1], [5, 0], [5, 4], [0, 4]]
    const ends = (offset: number) => {
      const reordered = [...ring.slice(offset), ...ring.slice(0, offset)]
      const selected = sample([...reordered, reordered[0]]).filter(point => point.p[1] < 1)
      const fit = fitBrushPrimitive('line', selected, { ...options, axisDegrees: 0 })
      if (!fit.ok || fit.entity.kind !== 'line') throw Error('Expected line')
      return [fit.entity.a, fit.entity.b].sort((a, b) => a[0] - b[0])
    }
    expect(ends(2)).toEqual(ends(0))
  })
  it('includes an isolated picked vertex beyond the painted run in the free fit', () => {
    const points: Vec2[] = [[0, 1], [2, 0], [3, 0.1], [4, 0], [7, 1]]
    const withGap = sample([...points.slice(0, 4), [5, 3], points[4]]).filter(p => p.index !== 4)
    const free = (selected: ReturnType<typeof sample>) => {
      const fit = fitBrushPrimitive('line', selected, { ...options, axisDegrees: 0 })
      if (!fit.ok || fit.entity.kind !== 'line') throw Error('Expected line')
      return [fit.entity.a, fit.entity.b]
    }
    expect(free(withGap)).toEqual(free(sample(points)))
  })
  it('snaps a tilted fit through the midpoint of its projected ends', () => {
    const points: Vec2[] = [[0, 0], [2, 0.02], [5, 0.14], [10, 0.1]]
    for (const flip of [false, true]) {
      const stroke = sample(points.map(([x, y]): Vec2 => flip ? [y, x] : [x, y]))
      const free = fitBrushPrimitive('line', stroke, { ...options, axisDegrees: 0 })
      const snap = fitBrushPrimitive('line', stroke, options)
      if (!free.ok || !snap.ok || free.entity.kind !== 'line' || snap.entity.kind !== 'line') throw Error('Expected lines')
      const across = flip ? 0 : 1, along = 1 - across
      const offset = (free.entity.a[across] + free.entity.b[across]) / 2
      expect(snap.entity.a[across]).toBeCloseTo(offset, 8)
      expect(snap.entity.b[across]).toBeCloseTo(offset, 8)
      expect(snap.entity.a[along]).toBeCloseTo(Math.min(free.entity.a[along], free.entity.b[along]), 8)
      expect(snap.entity.b[along]).toBeCloseTo(Math.max(free.entity.a[along], free.entity.b[along]), 8)
    }
  })
  it('applies axis inference only within the configured angle', () => {
    const points = sample([[0, 0], [10, 0.1]])
    const on = fitBrushPrimitive('line', points, options)
    const off = fitBrushPrimitive('line', points, { ...options, axisDegrees: 0 })
    expect(on.ok && on.axis).toBe('horizontal')
    expect(off.ok && off.axis).toBeUndefined()
  })
  it('fits circle and partial arc from highlighted samples', () => {
    const circle = fitBrushPrimitive('circle', sample(arc(0, Math.PI * 2)), options)
    const fit = fitBrushPrimitive('arc', sample(arc()), options)
    expect(circle.ok && circle.entity.kind === 'circle' && circle.entity.r).toBeCloseTo(10, 7)
    expect(fit.ok && fit.entity.kind === 'arc' && fit.entity.sweep).toBeCloseTo(Math.PI / 2, 7)
    expect(circle.ok && circle.maxDeviation).toBeLessThan(1e-7)
  })
  it('rejects insufficient, coincident and collinear circle data without mutating', () => {
    const sketch = emptySketch()
    for (const [kind, points] of [
      ['line', [[0, 0], [0, 0]]],
      ['circle', [[0, 0], [1, 0], [2, 0]]],
      ['arc', [[0, 0], [1, 0]]],
    ] as const) {
      const fit = fitBrushPrimitive(kind, sample(points.map((p) => [p[0], p[1]])), options)
      expect(fit.ok).toBe(false)
      expect(sketchWithBrushFit(sketch, fit)).toBeNull()
    }
    expect(sketch.entities).toHaveLength(0)
  })
  it('fits a line to scattered points anyway, as QUICKSURFACE does, saying how far off it is', () => {
    // The target tolerance is Fit Curve's only: a line is the best fit, shown.
    const fit = fitBrushPrimitive('line', sample([[0, 0], [5, 5], [10, 0]]), options)
    expect(fit.ok).toBe(true)
    if (fit.ok) expect(fit.maxDeviation).toBeGreaterThan(options.tolerance)
  })
  it('keeps ordered single-contour curve data and refuses to bridge separate contours', () => {
    const points = Array.from({ length: 30 }, (_, i): Vec2 => [i / 3, 2 + i / 6])
    const fit = fitBrushPrimitive('curve', sample(points), options)
    expect(fit.ok && fit.entity.kind === 'spline' && fit.entity.pts.length).toBe(8)
    expect(fitBrushPrimitive('curve', brushPoints([points.slice(0, 15), points.slice(15)]), options).ok).toBe(false)
  })
  it('fits a complete rotated rectangle and keeps closed-contour relations', () => {
    const points = polygonPoints([[-10, -4], [10, -4], [10, 4], [-10, 4]])
    const fit = fitBrushPrimitive('rectangle', sample(points), options)
    expect(fit.ok, !fit.ok ? fit.error : undefined).toBe(true)
    if (!fit.ok) return
    expect(fit.shapeSketch!.entities).toHaveLength(4)
    expect(fit.maxDeviation).toBeLessThan(0.01)
    const next = sketchWithBrushFit(emptySketch(), fit)!
    expect(next.constraints.filter((c) => c.kind === 'coincident')).toHaveLength(4)
    expect(next.constraints.filter((c) => c.kind === 'perpendicular')).toHaveLength(1)
  })
  it('fits a rotated slot from straight walls and round ends with tangent joins', () => {
    const points: Vec2[] = []
    for (let i = 0; i < 30; i++) { const u = i / 29; points.push(transform([-8 + 16 * u, 3]), transform([-8 + 16 * u, -3])); const a = -Math.PI / 2 + u * Math.PI; points.push(transform([8 + 3 * Math.cos(a), 3 * Math.sin(a)]), transform([-8 - 3 * Math.cos(a), 3 * Math.sin(a)])) }
    const fit = fitBrushPrimitive('slot', sample(points), options)
    expect(fit.ok, !fit.ok ? fit.error : undefined).toBe(true)
    if (!fit.ok) return
    expect(fit.shapeSketch!.entities.filter((e) => e.kind === 'arc')).toHaveLength(2)
    expect(fit.shapeSketch!.constraints.filter((c) => c.kind === 'tangent')).toHaveLength(4)
    expect(fit.maxDeviation).toBeLessThan(0.01)
  })
  it('fits an arbitrary rotated regular hexagon and rejects incomplete contours', () => {
    const corners = Array.from({ length: 6 }, (_, i): Vec2 => [10 * Math.cos(i * Math.PI / 3), 10 * Math.sin(i * Math.PI / 3)])
    const fit = fitBrushPrimitive('hexagon', sample(polygonPoints(corners)), options)
    expect(fit.ok, !fit.ok ? fit.error : undefined).toBe(true)
    if (fit.ok) expect(fit.shapeSketch!.entities.filter((e) => e.kind === 'line')).toHaveLength(6)
    const incomplete = fitBrushClosedShape('rectangle', Array.from({ length: 30 }, (_, i): Vec2 => [i / 3, 2]), 0.1)
    expect(typeof incomplete).toBe('string')
  })
  it('closes a rectangle brushed on three sides where the points end, as QUICKSURFACE does', () => {
    // A bar's outline from its section: both long sides and one end, the
    // other end running on into the head and left out.
    const u: Vec2[] = []
    for (let i = 0; i <= 40; i++) u.push([0, i * 2], [10, i * 2])
    for (let i = 1; i < 10; i++) u.push([i, 0])
    const fit = fitBrushClosedShape('rectangle', u, 0.1)
    if (typeof fit === 'string') throw new Error(fit)
    const xs = fit.sketch.entities.flatMap((e) => (e.kind === 'line' ? [e.a[0], e.b[0]] : []))
    const ys = fit.sketch.entities.flatMap((e) => (e.kind === 'line' ? [e.a[1], e.b[1]] : []))
    expect(Math.min(...xs)).toBeCloseTo(0, 1)
    expect(Math.max(...xs)).toBeCloseTo(10, 1)
    expect(Math.min(...ys)).toBeCloseTo(0, 1)
    expect(Math.max(...ys)).toBeCloseTo(80, 0)
    // Two sides missing is still too little to say what the rectangle is.
    const two: Vec2[] = Array.from({ length: 41 }, (_, i): Vec2 => [0, i * 2]).concat(Array.from({ length: 9 }, (_, i): Vec2 => [i + 1, 0]))
    expect(typeof fitBrushClosedShape('rectangle', two, 0.1)).toBe('string')
  })
})

beforeEach(() => {
  useReverse.setState({ features: [], nextFeatureId: 1, nextOfKind: {}, results: {}, bodies: [], sketchDraft: null, extrudeDraft: null, revolveDraft: null, past: [], future: [], selection: null, gripField: null, buildVersion: 0 })
  useReverse.getState().startSketch({ kind: 'world', axis: 'z', offset: 0 }, XY)
  useSketchBrush.setState({ open: false, primitive: 'line', brushPx: 52, instant: true, tolerance: 0.1, axisDegrees: 1, curvePoints: 8, selected: [], selectionOverflow: false, preview: null, message: null })
})

describe('brush fit draft commit', () => {
  it('keeps an existing fitted corner exact when appending a brush primitive, including undo and reopen', () => {
    const state = () => useReverse.getState()
    const sketch = state().sketchDraft!.sketch
    const h = addEntity(sketch, {kind:'line',a:[20,-30],b:[-10,-30],points:[[20,-30.001],[5,-29.998],[-10,-30.001]],pointWeights:[1,1,1],scatter:.001})
    const v = addEntity(sketch, {kind:'line',a:[-10,-30],b:[-10,20],points:[[-10.002,-30],[-9.998,0],[-10.001,20]],pointWeights:[1,1,1],scatter:.001})
    addConstraint(sketch,{kind:'horizontal',entity:h})
    addConstraint(sketch,{kind:'vertical',entity:v})
    addConstraint(sketch,{kind:'coincident',p:{entity:h,at:'b'},q:{entity:v,at:'a'}})
    const before = structuredClone(sketch)
    useSketchBrush.getState().setSelected(sample([[30,-20],[30,0],[30,20]]))
    expect(useSketchBrush.getState().apply()).toBe(true)
    const after = structuredClone(state().sketchDraft!.sketch)
    expect(after.entities.slice(0,2)).toEqual(before.entities)
    expect(state().sketchDraft!.report?.ok).toBe(true)
    state().undoSketch(); expect(state().sketchDraft!.sketch).toEqual(before)
    state().redoSketch(); expect(state().sketchDraft!.sketch).toEqual(after)
    const id=state().commitSketch()!
    state().editSketch(id); expect(state().sketchDraft!.sketch).toEqual(after)
  })
  it('adds one undoable measured primitive and restores it on redo', () => {
    const s = useSketchBrush.getState()
    s.setOpen(true)
    s.setSelected(sample([[0, 2], [5, 2], [10, 2]]))
    expect(s.apply()).toBe(true)
    expect(useReverse.getState().sketchDraft!.sketch.entities).toHaveLength(1)
    expect(useSketchBrush.getState().selected).toHaveLength(0)
    useReverse.getState().undoSketch()
    expect(useReverse.getState().sketchDraft!.sketch.entities).toHaveLength(0)
    useReverse.getState().redoSketch()
    expect(useReverse.getState().sketchDraft!.sketch.entities).toHaveLength(1)
  })
  it('preserves the draft and history for a rejected fit', () => {
    const before = JSON.stringify(useReverse.getState().sketchDraft)
    useSketchBrush.getState().setPrimitive('circle')
    useSketchBrush.getState().setSelected(sample([[0, 0], [1, 0], [2, 0]]))
    expect(useSketchBrush.getState().apply()).toBe(false)
    expect(JSON.stringify(useReverse.getState().sketchDraft)).toBe(before)
    expect(useSketchBrush.getState().message).toBeTruthy()
  })
  it('commits a measured closed rectangle through the actual solver and keeps undo atomic', () => {
    const points = polygonPoints([[-10, -4], [10, -4], [10, 4], [-10, 4]])
    useSketchBrush.getState().setPrimitive('rectangle')
    useSketchBrush.getState().setSelected(sample(points))
    expect(useSketchBrush.getState().apply()).toBe(true)
    const draft = useReverse.getState().sketchDraft!
    expect(draft.sketch.entities).toHaveLength(4)
    expect(draft.report?.ok).toBe(true)
    expect(draft.found).toHaveLength(1)
    useReverse.getState().undoSketch()
    expect(useReverse.getState().sketchDraft!.sketch.entities).toHaveLength(0)
  })
  it('does not let a curve-only tolerance left at zero block the other fits', () => {
    // Panel route: the field is editable only under Fit Curve, then disabled.
    const s = () => useSketchBrush.getState()
    s().setPrimitive('curve'); s().setTolerance(0); s().setPrimitive('line')
    s().setSelected(sample([[0, 2], [5, 2], [10, 2]]))
    expect(s().preview?.ok).toBe(true)
    expect(s().apply()).toBe(true)
    expect(useReverse.getState().sketchDraft!.sketch.entities).toHaveLength(1)
    for (const tolerance of [0, -1, NaN]) {
      const o = { ...options, tolerance }
      expect(fitBrushPrimitive('line', sample([[0, 2], [5, 2], [10, 2]]), o).ok).toBe(true)
      expect(fitBrushPrimitive('arc', sample(arc()), o).ok).toBe(true)
      expect(fitBrushPrimitive('circle', sample(arc(0, Math.PI * 2)), o).ok).toBe(true)
      const rect = fitBrushPrimitive('rectangle', sample(polygonPoints([[-10, -4], [10, -4], [10, 4], [-10, 4]])), o)
      expect(rect.ok).toBe(true)
      if (rect.ok) expect(rect.shapeSketch!.entities.every((e) => e.kind === 'point' || e.scatter === 0.001)).toBe(true)
      // Zero accepts the measured curve. Negative or nonfinite tolerances are invalid.
      expect(fitBrushPrimitive('curve', sample(Array.from({ length: 30 }, (_, i): Vec2 => [i / 3, 2 + i / 6])), o).ok).toBe(tolerance === 0)
    }
  })
  it('does not commit a truncated selection after the brush point budget is exceeded', () => {
    useSketchBrush.getState().setSelected(sample([[0, 2], [5, 2], [10, 2]]))
    useSketchBrush.setState({ selectionOverflow: true, preview: null })
    const before = JSON.stringify(useReverse.getState().sketchDraft)
    expect(useSketchBrush.getState().apply()).toBe(false)
    expect(JSON.stringify(useReverse.getState().sketchDraft)).toBe(before)
    useSketchBrush.getState().clear()
    expect(useSketchBrush.getState().selectionOverflow).toBe(false)
  })
})
describe('Fit Line weighs points by the section they stand for, as QUICKSURFACE does', () => {
  it('records scatter against the actual axis-snapped line, not the unsnapped TLS line', () => {
    for (const vertical of [false,true]) {
      const points:Vec2[]=[[-10,-.1],[0,0],[10,.1]].map(([x,y])=>vertical?[y,x]:[x,y])
      const fit=fitBrushPrimitive('line',sample(points),options)
      if(!fit.ok || fit.entity.kind!=='line') throw Error('Expected line')
      expect(fit.axis).toBe(vertical?'vertical':'horizontal')
      expect(fit.entity.scatter).toBeCloseTo(Math.sqrt(.02/3),12)
      expect(fit.maxDeviation).toBeCloseTo(.1,12)
      const free=fitBrushPrimitive('line',sample(points),{...options,axisDegrees:0})
      expect(free.ok && (free.entity as SketchLine).scatter).toBe(.001)
    }
  })
  // An edge along y = 0 whose left half was sectioned 8× denser and lies
  // 0.03 mm low: counted by point the line sits near the dense half; weighted by
  // length, half way. QUICKSURFACE 8.0.128 put it 0.09 µm from the length-
  // weighted line (analysis/fit-accuracy-2026-11-04, make-profile.mjs).
  const edge: Vec2[] = [...Array.from({ length: 640 }, (_, i): Vec2 => [-40 + i * 0.0625, -0.03]), ...Array.from({ length: 81 }, (_, i): Vec2 => [i * 0.5, 0])]
  it('lies at the length-weighted height and snaps through it', () => {
    const fit = fitBrushPrimitive('line', sample(edge), options)
    expect(fit.ok && fit.axis).toBe('horizontal')
    if (!fit.ok || fit.entity.kind !== 'line') throw new Error('no line')
    // Each point stands for half of each gap to its neighbours.
    const w = edge.map((p, i) => ((i > 0 ? Math.hypot(p[0] - edge[i - 1][0], p[1] - edge[i - 1][1]) : 0) + (i + 1 < edge.length ? Math.hypot(edge[i + 1][0] - p[0], edge[i + 1][1] - p[1]) : 0)) / 2)
    const y = edge.reduce((s, p, i) => s + w[i] * p[1], 0) / w.reduce((s, x) => s + x, 0)
    expect(fit.entity.a[1]).toBeCloseTo(y, 9)
    expect(fit.entity.b[1]).toBeCloseTo(y, 9)
    expect(Math.abs(y + 0.015)).toBeLessThan(0.001)
    expect(fit.entity.a[0]).toBeCloseTo(-40, 9)
    expect(fit.entity.b[0]).toBeCloseTo(40, 9)
  })
})
