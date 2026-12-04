// SPDX-License-Identifier: AGPL-3.0-only
import { startConstruction } from '../../../src/app/startConstruction'
import { orthoBasis } from '../../../src/core/fit/linalg'
import { addScaled, cross, dot, len, normalize, scale, sub } from '../../../src/core/vec'
import { useStore } from '../../../src/state/store'
import { useExplorer } from '../../../src/state/explorerStore'
import { historyAction } from '../../../src/state/historyStore'
import { useDocumentOrder } from '../../../src/state/documentOrderStore'
import type { FaceInfo, EdgeInfo } from '../core/buildTypes'
import { faceTriangles } from '../core/curvedEdge'
import type { SketchEntity } from '../core/sketch'
import { splineCurve, splineEnd, splineStretchBeziers } from '../core/sketchSpline'
import type { SketchFeature } from '../core/features'
import { useReverse } from '../state/reStore'
import { reverseSession } from './reSession'

type Sketch = Pick<SketchFeature, 'frame' | 'sketch' | 'name'> & { id?: number }
type Choice = { label: string; params: number[] }
type FaceKind = 'plane' | 'cylinder' | 'cone'

function sketchChoices() {
  const state = useReverse.getState()
  const live = state.sketchDraft
  const saved = state.features.filter((f): f is SketchFeature => f.kind === 'sketch' && !f.suppressed)
  return live && !live.placing ? [live, ...saved.filter(f => f.id !== live.featureId)] : saved
}

export function curveParams(sketch: Sketch, entity: SketchEntity, through: boolean): number[] | undefined {
  const { origin, basisU, basisV, normal } = sketch.frame
  const ray = ([u, v]: readonly number[]) => addScaled(scale(basisU, u), basisV, v)
  const at = (p: readonly number[]) => addScaled(origin, ray(p), 1)
  if (entity.kind === 'line') return through ? [...at(entity.a), ...at(entity.b), ...normal] : [0, ...at(entity.a), ...at(entity.b)]
  if (through || entity.kind === 'point') return
  if (entity.kind === 'spline') {
    const fit = splineCurve(entity)
    const { pieces } = splineStretchBeziers(fit, 0, splineEnd(fit))
    if (pieces.length) return [2, ...pieces.flatMap(piece => piece.flatMap(at))]
    return
  }
  const start = entity.kind === 'arc' ? entity.start : 0
  const sweep = entity.kind === 'arc' ? entity.sweep : 2 * Math.PI
  return [1, ...at(entity.c), ...ray([entity.r * Math.cos(start), entity.r * Math.sin(start)]), ...normal, sweep]
}

export function pathOfEdge(edge: EdgeInfo): number[] | undefined {
  const { center, ends, endTangents, fingerprint } = edge
  if (fingerprint.kind === 'circle' && center && ends && endTangents && fingerprint.radius) {
    const radial = sub(ends[0], center)
    const direction = dot(cross(fingerprint.dir, radial), endTangents[0]) >= 0 ? 1 : -1
    return [1, ...center, ...radial, ...fingerprint.dir, direction * fingerprint.length / fingerprint.radius]
  }
  if (ends && fingerprint.kind === 'line') return [0, ...ends.flat()]
  if (edge.pathCarrier) return edge.pathCarrier
  const path = edge.polyline
  if (path && path.length >= 6) return [0, ...path]
}

function acceptPickedCurve(params: number[], label: string) {
  const store = useStore.getState()
  store.setDraftParams(params, label)
  useStore.setState(s => s.draft ? { draft: { ...s.draft, pickSource: false, pathOffset: undefined } } : {})
}

export function applySketchPlanePick(sketchId: number, entityId: number): boolean {
  const draft = useStore.getState().draft
  if (!draft?.pickSource || (draft.method !== 'plane-path' && draft.method !== 'plane-sketch-line')) return false
  const through = draft.method === 'plane-sketch-line'
  const sketch = sketchChoices().find(candidate => ('featureId' in candidate ? candidate.featureId : 'id' in candidate ? candidate.id : undefined) === sketchId)
  const entity = sketch?.sketch.entities.find(item => item.id === entityId)
  const params = sketch && entity && curveParams(sketch, entity, through)
  if (params && sketch && entity) acceptPickedCurve([...(through ? [draft.params[0]] : [0, draft.params[1]]), ...params], `${sketch.name} · ${entity.kind} ${entity.id}`)
  return true
}

export function applyEdgePlanePick(edge: EdgeInfo): boolean {
  const draft = useStore.getState().draft
  if (draft?.method !== 'plane-path' || !draft.pickSource) return false
  const params = pathOfEdge(edge)
  if (params) acceptPickedCurve([0, draft.params[1], ...params], 'Selected CAD edge')
  return true
}

function paramsFromFace(kind: FaceKind, body: number, face: FaceInfo): number[] | undefined {
  const fp = face.fingerprint
  if (fp.kind !== kind) return
  const axis = normalize(fp.dir)
  if (!axis) return
  const mesh = reverseSession()?.meshes.get(body)
  const triangles = mesh && faceTriangles(mesh, face.hash)
  if (kind === 'plane') {
    const params = [...axis, ...fp.centroid]
    if (!triangles) return params
    const [u, v] = orthoBasis(axis)
    let extentU = 0, extentV = 0
    for (let i = 0; i < triangles.positions.length; i += 3) {
      const xyz = triangles.positions
      const at = sub([xyz[i], xyz[i + 1], xyz[i + 2]], fp.centroid)
      extentU = Math.max(extentU, Math.abs(dot(at, u)))
      extentV = Math.max(extentV, Math.abs(dot(at, v)))
    }
    return [...params, extentU, extentV]
  }
  const center = fp.center
  if (!triangles || !center) return
  let lower = Infinity, upper = -Infinity, radiusLow = 0, radiusHigh = 0
  const xyz = triangles.positions
  for (let i = 0; i < xyz.length; i += 3) {
    const offset = sub([xyz[i], xyz[i + 1], xyz[i + 2]], center)
    const station = dot(offset, axis)
    const radius = len(addScaled(offset, axis, -station))
    if (station < lower) { lower = station; radiusLow = radius }
    if (station > upper) { upper = station; radiusHigh = radius }
  }
  const length = upper - lower
  if (!(length > 1e-9)) return
  if (kind === 'cylinder' && fp.radius && fp.radius > 0)
    return [...addScaled(center, axis, lower), ...axis, fp.radius * 2, length, 0]
  if (kind !== 'cone') return
  if (face.cone) {
    const { apex, axis: expanding, angle } = face.cone
    const corner = addScaled(center, axis, dot(axis, expanding) > 0 ? lower : upper)
    const offset = Math.max(0, dot(sub(corner, apex), expanding))
    return [...apex, ...expanding, angle, offset, length, 0]
  }
  const sign = radiusHigh >= radiusLow ? 1 : -1
  const slope = Math.abs(radiusHigh - radiusLow) / length
  if (!(slope > 1e-9)) return
  const expanding = scale(axis, sign)
  const start = addScaled(center, axis, sign > 0 ? lower : upper)
  const offset = Math.min(radiusLow, radiusHigh) / slope
  const apex = addScaled(start, expanding, -offset)
  return [...apex, ...expanding, Math.atan(slope) * 180 / Math.PI, offset, length, 0]
}

export function createPlaneFromSketch(sketchId: number): void {
  const sketch = useReverse.getState().features.find((feature): feature is SketchFeature =>
    feature.kind === 'sketch' && feature.id === sketchId && !feature.suppressed)
  const store = useStore.getState()
  if (!sketch || store.draft || store.busy || useDocumentOrder.getState().rollbackAt !== null) return
  historyAction('Plane from 2D sketch', () => {
    startConstruction('plane', 'plane-from-sketch', {
      params: [...sketch.frame.normal, ...sketch.frame.origin],
      note: sketch.name,
    })
    const id = useStore.getState().commitDraft(false)
    if (id !== null) store.setStatus('Plane from 2D sketch created.')
  })
}

export function useConstructReferenceActions(blocked: boolean) {
  const state = useReverse.getState()
  const selected = state.selection
  const live = state.sketchDraft
  const sketches = sketchChoices()
  const focus = useExplorer(s => s.focus)
  const rolledBack = useDocumentOrder(s => s.rollbackAt !== null)
  const treeSketch = focus?.match(/^reverse:feature:(\d+)$/)?.[1]
  const pickedSketch = state.features.find((feature): feature is SketchFeature =>
    feature.kind === 'sketch' && feature.id === Number(treeSketch) && !feature.suppressed)
  const available = (run: () => void, enabled: boolean, title: string) => ({
    run: () => { if (!blocked && enabled) run() },
    disabled: blocked || !enabled,
    title,
  })
  const curveActions = (through: boolean) => available(() => {
    const method = through ? 'plane-sketch-line' : 'plane-path'
    const choices: Choice[] = []
    let initial: Choice | undefined
    for (const sketch of sketches) {
      for (const entity of sketch.sketch.entities) {
        const params = curveParams(sketch, entity, through)
        if (!params) continue
        const choice = { label: `${sketch.name} · ${entity.kind} ${entity.id}`, params }
        choices.push(choice)
        if ((live && sketch === live && live.selection.length === 1 && live.selection[0] === entity.id) ||
            (selected?.kind === 'sketchLine' && 'id' in sketch && selected.sketchId === sketch.id && selected.entity === entity.id)) initial = choice
      }
    }
    if (!through && selected?.kind === 'bodyEdge') {
      const params = pathOfEdge(selected.edge)
      if (params) initial = { label: 'Selected CAD edge', params }
    }
    const opts = initial ? { params: [...(through ? [90] : [0, 1]), ...initial.params], note: initial.label } : {}
    startConstruction('plane', method, { ...opts, choices })
  }, true, through ? 'Pick a sketch line and rotate a plane around it' : 'Pick a curve and create a plane perpendicular to it at an offset')
  const cadAction = (kind: FaceKind) => available(() => {
    if (selected?.kind !== 'bodyFace') return
    const params = paramsFromFace(kind, selected.bodyId, selected.face)
    if (!params) { useStore.getState().setStatus('The selected CAD face has no usable geometric extent.'); return }
    startConstruction(kind, `${kind}-from-cad`, { params })
  }, selected?.kind === 'bodyFace' && selected.face.fingerprint.kind === kind, `Select a ${kind === 'plane' ? 'planar' : kind === 'cylinder' ? 'cylindrical' : 'conical'} CAD face`)
  return {
    planeAlongPath: curveActions(false),
    planeThroughSketchLine: curveActions(true),
    planeFromSketch: available(() => { if (pickedSketch) createPlaneFromSketch(pickedSketch.id) },
      pickedSketch !== undefined && !rolledBack, 'Select a 2D sketch in Objects or History'),
    planeFromCad: cadAction('plane'),
    cylinderFromCad: cadAction('cylinder'),
    coneFromCad: cadAction('cone'),
  }
}
