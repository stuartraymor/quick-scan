// SPDX-License-Identifier: AGPL-3.0-only
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { configureHistory, installHistory, redo, undo, useHistory } from '../../../src/state/historyStore'
import { useShell } from '../../../src/state/shellStore'
import { defaultMultipleSectionSettings, reconstructSection } from '../../../src/core/section/multiple'
import { evalSpline } from '../../../src/core/flat/spline'
import { referenceCut } from '../core/stackedReference'
import { findRegions } from '../core/regions'
import { splineCurve } from '../core/sketchSpline'
import { commitMultipleSections, multipleSectionGuides } from '../app/reMultipleSections'
import { createReverseSession, installReverseSession } from '../app/reSession'
import { pathStation } from '../../../src/core/elements/construct'
import type { SceneManager } from '../../../src/viewer/SceneManager'
import { validateFeatureJson } from '../app/projectSection'
import { useReverse } from '../state/reStore'
import reversePlugin from '../plugin'
import { XY } from './reKit'

let clean: () => void
beforeAll(() => reversePlugin.install?.())
beforeEach(() => {
  useReverse.setState(useReverse.getInitialState(), true)
  useShell.getState().setWorkspace('elements')
  const release = configureHistory({})
  const remove = installHistory()
  clean = () => { remove(); release() }
})
afterEach(() => clean())

const loop: [number, number][] = Array.from({ length: 61 }, (_, i) => {
  const angle = (i % 60) * Math.PI / 30
  return [6 * Math.cos(angle), 3 * Math.sin(angle) + Math.sin(2 * angle) / 5]
})
const cut = referenceCut([loop], XY)
describe('Multiple sections CAD sketches', () => {
  for (const reconstruction of ['none', 'circle', 'approximate', 'points'] as const) {
    it(`keeps the ${reconstruction} references and CAD profiles on save and edit`, () => {
      const curves = reconstructSection(cut, XY, { ...defaultMultipleSectionSettings, reconstruction })
      const [id] = commitMultipleSections([{ offset: 0, frame: XY, cut, curves }], 'z')
      const sketch = useReverse.getState().features[0]
      if (sketch.kind !== 'sketch') throw Error('Expected a sketch')
      validateFeatureJson(JSON.parse(JSON.stringify(sketch)))
      expect(sketch.name).toBe('Multi Sections(1)(1)')
      expect(sketch.sketch.referenceChains?.[0]).toHaveLength(loop.length)
      expect(sketch.sketch.entities).toHaveLength(reconstruction === 'none' ? 0 : 1)
      expect(findRegions(sketch.sketch)).toHaveLength(reconstruction === 'none' ? 0 : 1)
      const entity = sketch.sketch.entities[0], fit = curves[0]
      if (entity?.kind === 'spline' && fit.kind === 'spline') {
        const saved = splineCurve(entity)
        expect(saved.closed).toBe(true)
        for (let i = 0; i < fit.points.length; i++) for (const t of [0, 0.3, 0.75, 1]) {
          const p = evalSpline(saved, i, t), q = evalSpline(fit, i, t)
          expect(Math.hypot(p[0] - q[0], p[1] - q[1])).toBeLessThan(1e-8)
        }
      }
      useReverse.getState().editSketch(id)
      expect(useReverse.getState().sketchDraft?.sketch).toEqual(sketch.sketch)
    })
  }
  it('commits an entire stack in one undo step and moves only the sketch being edited', async () => {
    const station = { offset: 0, frame: XY, cut, curves: [] }
    const ids = commitMultipleSections([station, station], 'z')
    expect(useHistory.getState().past).toHaveLength(1)
    await undo()
    expect(useReverse.getState().features).toHaveLength(0)
    await redo()
    expect(useReverse.getState().features.map(f => f.id)).toEqual(ids)
    const r = useReverse.getState()
    r.editSketch(ids[1])
    useReverse.setState(s => ({ sketchDraft: { ...s.sketchDraft!, placing: true } }))
    expect(r.startSketchOn({ kind: 'world', axis: 'x', offset: 0 })).toBe(true)
    expect(r.commitSketch()).toBe(ids[1])
    expect(useReverse.getState().features[0]).toMatchObject({ plane: { axis: 'z' } })
    expect(useReverse.getState().features[1]).toMatchObject({ plane: { axis: 'x' }, name: 'Multi Sections(1)(2)' })
    commitMultipleSections([station], 'z')
    expect(useReverse.getState().features[2]).toMatchObject({ id: ids[1] + 1, name: 'Multi Sections(1)(1)' })
  })
  it('keeps the clamped control points of an open, fixed-count section curve', () => {
    const open = referenceCut([loop.slice(3, 34)], XY)
    const curves = reconstructSection(open, XY, { ...defaultMultipleSectionSettings, reconstruction: 'points', pointCount: 10 })
    commitMultipleSections([{ offset: 0, frame: XY, cut: open, curves }], 'z')
    const feature = useReverse.getState().features[0]
    if (feature.kind !== 'sketch') throw Error('Expected a sketch')
    const entity = feature.sketch.entities[0], fit = curves[0]
    if (entity.kind !== 'spline' || fit.kind !== 'spline') throw Error('Expected an open section spline')
    expect(entity.pts).toHaveLength(12)
    expect(entity.controlKnots).toHaveLength(10)
    validateFeatureJson(JSON.parse(JSON.stringify(feature)))
    for (let i = 0; i < 9; i++) {
      const p = evalSpline(splineCurve(entity), i, 0.37), q = evalSpline(fit, i, 0.37)
      expect(Math.hypot(p[0] - q[0], p[1] - q[1])).toBeLessThan(1e-8)
    }
  })
  it('retains the unordered capture points in a saved cloud sketch', () => {
    const cloudCut = referenceCut([[[0, 0], [2, 3], [-4, 1]]], XY)
    const [id] = commitMultipleSections([{ offset: 0, frame: XY, cut: cloudCut, curves: [], pointCloud: true }], 'z')
    const feature = useReverse.getState().features[0]
    validateFeatureJson(JSON.parse(JSON.stringify(feature)))
    useReverse.getState().editSketch(id)
    expect(useReverse.getState().sketchDraft?.sketch).toMatchObject({
      referencePointsOnly: true, referenceChains: [[[0, 0], [2, 3], [-4, 1]]], entities: [],
    })
  })
  it('uses the fitted 3D Sketch path rendered on the scan as a section guide', () => {
    const scene = {
      scanPositions: () => Float32Array.from([0,0,0, 10,0,0, 10,10,0, 0,10,0]),
      scanIndices: () => Uint32Array.from([0,1,2, 2,3,0]),
    } as SceneManager
    const release = installReverseSession(createReverseSession({ sceneRef: { current: scene } }))
    try {
      useReverse.setState({ features: [{ id: 1, name: '3D Sketch(1)', kind: 'network', visible: true,
        nodes: [{ id: 1, at: [2,2,0] }, { id: 2, at: [8,8,0] }], curves: [{ id: 1, from: 1, to: 2, via: [] }], cells: [], spans: {}, fit: { smoothness: 0 } }] })
      const [guide] = multipleSectionGuides()
      expect(guide.showWhilePicking).toBe(true)
      const start = pathStation(guide.params), end = pathStation([100, 1, ...guide.params.slice(2)])
      const drawn = guide.polyline!
      let length = 0
      for (let i = 3; i < drawn.length; i += 3) length += Math.hypot(drawn[i] - drawn[i-3], drawn[i+1] - drawn[i-2], drawn[i+2] - drawn[i-1])
      expect(start.length).toBeCloseTo(length, 7)
      expect(start.point).toEqual(drawn.slice(0, 3))
      end.point.forEach((coordinate, i) => expect(coordinate).toBeCloseTo(drawn[drawn.length - 3 + i], 8))
      expect(end.point[0]).toBeCloseTo(8)
      expect(end.point[1]).toBeCloseTo(8)
    } finally { release() }
  })
})
