// SPDX-License-Identifier: AGPL-3.0-only
import type { MultipleSectionResult, SectionGuide } from '../../../src/app/multipleSections'
import type { Vec2 } from '../../../src/core/flat/types'
import { projectCut } from '../../../src/core/section/slice'
import type { SectionPlaneRef } from '../../../src/core/section/frame'
import { documentHistoryReadOnly } from '../../../src/state/documentOrderStore'
import { historyAction } from '../../../src/state/historyStore'
import { useStore } from '../../../src/state/store'
import { addScaled, scale } from '../../../src/core/vec'
import { orthoBasis } from '../../../src/core/fit/linalg'
import { ScanPaths } from '../../../src/core/geometry/scanPath'
import { type SketchFeature, type PlaneRef } from '../core/features'
import { addEntity, emptySketch } from '../core/sketch'
import { bezierChainToBSpline } from '../core/sketchSpline'
import { chainsOfEdges } from '../core/segment'
import { fitProvisional, sampleCurve, traceCurve } from '../core/networkCurve'
import { knotsOf } from '../core/networkSpline'
import { REFERENCE_POINT_LIMIT } from '../core/stackedReference'
import { remember } from '../state/reFeatureHelpers'
import { reEditorOpen } from '../state/reDrafts'
import { useReverse } from '../state/reStore'
import { reverseSession } from './reSession'
import { curveParams, pathOfEdge } from './reConstruct'

export function multipleSectionGuides(): SectionGuide[] {
  const guides: SectionGuide[] = []
  const state = useReverse.getState()
  let paths: ScanPaths | undefined
  for (const feature of state.features) {
    if (!feature.visible || feature.suppressed) continue
    if (feature.kind === 'network' && feature.curves.length) {
      if (!paths) {
        const scene = reverseSession()?.sceneRef.current
        const positions = scene?.scanPositions(), indices = scene?.scanIndices()
        if (!positions || !indices?.length) continue
        paths = new ScanPaths(positions, indices)
      }
      const nodes = new Map(feature.nodes.map(n => [n.id, n.at]))
      for (const curve of feature.curves) {
        const a = nodes.get(curve.from), b = nodes.get(curve.to)
        if (!a || !b) continue
        const trace = traceCurve(paths, [a, ...curve.via, b])
        if (trace.points.length < 6 || !(trace.length > 0)) continue
        const fit = fitProvisional(trace, paths.edge), count = fit.spans + 3
        guides.push({ label: `${feature.name} · curve ${curve.id}`, showWhilePicking: true,
          params: [0, 0, 3, 3, count, 0, 1, ...fit.poles, ...Array<number>(count).fill(1), ...knotsOf(fit.spans)],
          polyline: Array.from(sampleCurve(fit, fit.spans * 12 + 1)) })
      }
    }
    if (feature.kind !== 'sketch') continue
    for (const entity of feature.sketch.entities) {
      const carrier = curveParams(feature, entity, false)
      if (carrier) guides.push({ label: `${feature.name} · ${entity.kind} ${entity.id}`, params: [0, 0, ...carrier] })
    }
  }
  if (!state.bodiesHidden) for (const body of state.bodies) {
    if (!body.visible) continue
    for (const edge of reverseSession()?.topologies.get(body.id)?.edges ?? []) {
      const carrier = pathOfEdge(edge)
      if (carrier) guides.push({ label: `${body.name} · edge ${edge.hash}`, params: [0, 0, ...carrier], polyline: Array.from(edge.polyline) })
    }
  }
  for (const el of useStore.getState().elements) {
    const fit = el.fit
    if (!el.visible || !fit) continue
    if (fit.kind === 'line') {
      const a = addScaled(fit.center, fit.dir, -fit.length / 2), b = addScaled(fit.center, fit.dir, fit.length / 2)
      guides.push({ label: el.name, params: [0, 0, 0, ...a, ...b], polyline: [...a, ...b] })
    } else if (fit.kind === 'circle') {
      guides.push({ label: el.name, params: [0, 0, 1, ...fit.center, ...scale(orthoBasis(fit.normal)[0], fit.radius), ...fit.normal, Math.PI * 2] })
    }
  }
  return guides
}

/** Every station is a normal CAD sketch. Its sampled reference and editable entities share a frame. */
function stationSketch(result: MultipleSectionResult, ref: SectionPlaneRef | null, id: number, batch: number, station: number): SketchFeature {
  const { frame, offset, cut, curves } = result
  const sketch = emptySketch()
  if (cut.points.length / 3 > REFERENCE_POINT_LIMIT) throw new Error('This section exceeds the supported sketch reference point count.')
  sketch.referenceChains = chainsOfEdges(projectCut(cut, frame))
  if (result.pointCloud) sketch.referencePointsOnly = true
  for (const curve of curves) {
    if (curve.kind === 'circle') addEntity(sketch, { kind: 'circle', c: curve.center, r: curve.radius })
    if (curve.kind !== 'spline') continue
    if (curve.periodicPoles) {
      addEntity(sketch, { kind: 'spline', pts: curve.periodicPoles, periodicControl: true, closed: true,
        ...(curve.periodicKnots && { controlKnots: curve.periodicKnots }) })
    } else if (curve.sectionControls) {
      addEntity(sketch, { kind: 'spline', pts: curve.sectionControls.poles, controlKnots: curve.sectionControls.knots })
    } else if (curve.beziers) {
      const spline = bezierChainToBSpline(curve.beziers.poles, curve.beziers.spans)
      addEntity(sketch, { kind: 'spline', pts: (curve.closed ? spline.poles.slice(0, -1) : spline.poles) as Vec2[], controlKnots: spline.knots,
        controlMults: spline.mults,
        ...(curve.closed ? { closed: true } : {}) })
    } else addEntity(sketch, { kind: 'spline', pts: curve.points, closed: curve.closed })
  }
  const plane: PlaneRef = typeof ref === 'string' ? { kind: 'world', axis: ref, offset }
    : typeof ref === 'number' && useStore.getState().elements.some(el => el.id === ref && el.fit?.kind === 'plane') ? { kind: 'plane', id: ref, offset }
      : { kind: 'fitted', frame }
  return { id, kind: 'sketch', name: `Multi Sections(${batch})(${station})`, frame, plane, sketch, visible: true, multipleSection: { batch, station } }
}

export function commitMultipleSections(results: readonly MultipleSectionResult[], ref: SectionPlaneRef | null): number[] {
  if (!results.length) return []
  if (documentHistoryReadOnly()) throw new Error('Restore End of Model before creating sketches.')
  const s = useReverse.getState()
  if (reEditorOpen(s) || s.rolledBack.length) throw new Error('Finish the active CAD edit before creating sketches.')
  // This command sections the active scan. The reference repeats its display
  // numbering on each invocation; feature IDs distinguish repeated names.
  const features = results.map((station, i) => stationSketch(station, ref, s.nextFeatureId + i, 1, i + 1))
  historyAction('Multiple sections', () => useReverse.setState({
    ...remember(s), features: [...s.features, ...features], nextFeatureId: s.nextFeatureId + features.length,
    buildVersion: s.buildVersion + 1,
  }))
  return features.map(feature => feature.id)
}
