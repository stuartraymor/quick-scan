// SPDX-License-Identifier: AGPL-3.0-only
import { emptyRoundGroups, mapRoundGroups, roundRoles } from '../core/roundInputs'
// The feature box's actions: a feature of any kind past the extrude and
// the revolve started, edited, its draft changed and its picks made, and
// committed to the list; the bodies a Move carries.

import { usePrefs } from '../../../src/state/prefsStore'
import { snapFinishingSize } from './finishingInput'
import type { StoreApi } from 'zustand'
import { bodyMaker, builtOn, type Feature, movableFace, partialRound, type SketchFeature, type TrimTool, withKeptQueries } from '../core/features'
import { combineFreeforms } from '../core/freeform/combine'
import { useFreeformEditor } from './freeformEditorStore'
import { findRegions } from '../core/regions'
import { DEFAULT_SURFACE_FIT } from '../core/surfaceFit'
import { emptyNetworkDraft, networkDraftOf } from './reNetworkDraft'
import { DEFAULT_DRAFT_DEG, DEFAULT_FILLET_MM, DEFAULT_SPLIT_OVERLAP, DEFAULT_SPLIT_TOLERANCE_MM, DEFAULT_WALL_MM, featureDraftReady, manualTrimCanCommit, featureOfDraft, historyEditOf, movePivot, reEditorOpen, roundFaceLength, trimToleranceFor, withMoveBodies } from './reDrafts'
import { CLOSE_OTHERS, eyesSet, hideElement, hideSection, hideSketches, KIND_LABELS, lastSolid, leanAfterSnap, nameBodies, nameFor, reconcileSewInputs, remember, sewnInputs, sketchesUsedBy, withExprs } from './reFeatureHelpers'
import { previewAfterTrimEdit } from './trimDisplay'
import { unplacedEdge } from './reSketchDraft'
import type { ReState } from './reStore'
import { bodiesOfPick } from '../core/bodyFolders'
import { DEFAULT_FLOOD_DEG, selectionItems, type FeatureDraft } from './reTypes'

/** A surface's box let go, with the expressions on its numbers: the region
 *  painted by hand is not the box's any more. */
function unboxed(d: Extract<FeatureDraft, { kind: 'surface' }>): Extract<FeatureDraft, { kind: 'surface' }> {
  d = { ...d, controlSurface: undefined }
  if (!d.regionBox && !d.regionStale) return d
  const { regionBox: _box, regionStale: _stale, exprs, ...rest } = d
  void _box
  void _stale
  const kept = Object.fromEntries(Object.entries(exprs ?? {}).filter(([k]) => !k.startsWith('region.box.')))
  return { ...rest, ...(Object.keys(kept).length > 0 ? { exprs: kept } : {}) }
}

/** The radii an edge newly picked at a varying radius starts at: the last
 *  such edge's, or the fillet's one radius at both ends, to type over. */
function varyingRadii(d: Extract<FeatureDraft, { kind: 'fillet' }>, varying: readonly { radius: [number, number] }[]): [number, number] {
  const last = varying[varying.length - 1]
  return last ? [last.radius[0], last.radius[1]] : [d.radius, d.radius]
}

type StoreSet = StoreApi<ReState>['setState']
type StoreGet = StoreApi<ReState>['getState']

export const featureSlice = (set: StoreSet, get: StoreGet): Pick<ReState, 'featureDraft' | 'startFeature' | 'editFeature' | 'setFeatureDraft' | 'cancelFeature' | 'commitFeature' | 'addToRegion' | 'setRegion' | 'toggleDraftFace' | 'addDraftEdges' | 'addDraftFaces' | 'toggleDraftEdge' | 'clearDraftPicks' | 'setMoveBodies' | 'editNetwork' | 'addFreeform' | 'addConvertedFreeform' | 'updateFreeform' | 'mergeFreeforms' | 'addFill' | 'addExtend'> => ({

  featureDraft: null,
  startFeature: (kind, init) =>
    set((s) => {
      // The last solid is what a feature most likely works on; a surface is
      // the default only when there is nothing else.
      const solid = lastSolid(s.bodies)
      const body = solid ?? s.bodies[s.bodies.length - 1]?.id ?? null
      const visible = s.bodies.filter(b => b.visible)
      const finishingBody = visible.length === 1 ? visible[0].id : null
      const startingFinishSize = snapFinishingSize(DEFAULT_FILLET_MM, usePrefs.getState().units)
      let draft: FeatureDraft
      switch (kind) {
        case 'shell':
          draft = { kind, body, faces: [], thickness: DEFAULT_WALL_MM, thicknessFrom: 'default' }
          break
        case 'fillet':
          draft = { kind, body: finishingBody, edges: [], radius: startingFinishSize, chain: false, radiusTyped: false, estimate: { status: 'idle' }, mode: 'constant' }
          break
        case 'chamfer':
          draft = { kind, body: finishingBody, edges: [], distance: startingFinishSize, chain: true, mode: 'equal', distance2: startingFinishSize, angleDeg: 45, flip: false }
          break
        case 'hole':
          draft = { kind, body, axis: null, radius: 3, depth: null, insert: null }
          break
        case 'thread':
          draft = { kind, body, face: null, internal: null, standard: 'metric', diameter: 10, pitch: 1.5, leftHanded: false, fullLength: true, length: 10, start: 0, flip: false, offset: 0, chamfer: false, sized: false }
          break
        case 'extract':
          // A body of its own: an element is extracted as a tool more often
          // than as a piece of the part — a cylinder to take a bore out of
          // the scan with would vanish into a body it overlaps.
          draft = { kind, element: null, section: null, thickness: DEFAULT_WALL_MM, op: 'new' }
          break
        case 'cutPlane':
          draft = { kind, body, plane: null, keep: 1 }
          break
        case 'mirror':
          draft = { kind, body, plane: null, join: true, symmetry: { status: 'idle' } }
          break
        case 'boolean': {
          const selected = bodiesOfPick(s.bodyFolders, s.listSelection)
          if (!selected.size) for (const item of selectionItems(s.selection)) selected.add(item.bodyId)
          const picked = [...selected].filter(id => s.bodies.some(b => b.id === id && !b.surface))
          const target = init && 'body' in init && typeof init.body === 'number' ? init.body : picked[0] ?? body
          const selectingCutter = picked.length === 1 && init && 'op' in init && init.op === 'cut'
          const tool = picked.find(id => id !== target) ?? (selectingCutter ? null : s.bodies.find(b => b.id !== target && !b.surface)?.id ?? null)
          draft = { kind, op: 'join', divideClosedCylinders: 'export', body: target, tool, keep: false }
          break
        }
        case 'sheet': {
          const sketches = s.features.filter((f): f is SketchFeature => f.kind === 'sketch')
          draft = { kind, sketchId: sketches[sketches.length - 1]?.id ?? null, from: -10, to: 10 }
          break
        }
        case 'split':
          draft = { kind, body, tools: [], keep: 'scan', tolerance: DEFAULT_SPLIT_TOLERANCE_MM, overlap: DEFAULT_SPLIT_OVERLAP }
          break
        case 'loft':
          draft = { kind, sketches: [], ruled: true, op: 'join' }
          break
        case 'sweep': {
          // The last two sketches: the one that closes a region the profile,
          // the other the path — the box swaps them if that guessed wrong.
          const [a, b] = s.features.filter((f): f is SketchFeature => f.kind === 'sketch').slice(-2)
          const closes = (f: SketchFeature | undefined) => f !== undefined && findRegions(f.sketch).length > 0
          const [profile, path] = closes(b) && !closes(a) ? [b, a] : [a, b]
          draft = { kind, profile: profile?.id ?? null, path: path?.id ?? null, op: 'join' }
          break
        }
        case 'thicken': {
          // The last sheet there is, made a body of its own: a wall from a
          // skin is a part of its own more often than a boss on another.
          const sheets = s.bodies.filter((b) => b.surface)
          draft = { kind, sheet: sheets[sheets.length - 1]?.id ?? null, thickness: DEFAULT_WALL_MM, side: 'in', op: 'new' }
          break
        }
        case 'pattern':
          draft = { kind, body, mode: 'circular', axis: null, count: 4, step: 360, axis2: null, count2: 2, step2: 10 }
          break
        case 'draft':
          draft = { kind, body, neutral: null, faces: [], angleDeg: DEFAULT_DRAFT_DEG }
          break
        case 'moveFace':
          draft = { kind, body, faces: [], snap: false, offset: 0, reading: null, fitting: false, error: null, lean: false, history: false }
          break
        case 'deleteFace':
          draft = { kind, body, faces: [], tangent: true }
          break
        case 'duplicateFace':
          draft = { kind, body, faces: [] }
          break
        case 'offsetBody':
          // A keep-out a millimetre round the body, the body left as it is.
          draft = { kind, body, distance: 1, keep: true }
          break
        case 'import':
          draft = { kind, file: null, simplifyPolygonBoundaries: true, restorePeriodicBands: true }
          break
        case 'moveBody': {
          // The bodies asked for, or none: a Move is opened on what is to
          // move, not on a guess. The pivot is their middle.
          const bodies = ((init as { bodies?: number[] } | undefined)?.bodies ?? []).filter((id) => s.bodies.some((b) => b.id === id))
          draft = { kind, bodies, pivot: movePivot(s.bodies, bodies), translate: [0, 0, 0], rotate: [0, 0, 0], copy: false }
          break
        }
        case 'surface':
          draft = { kind, region: new Uint32Array(0), floodDeg: DEFAULT_FLOOD_DEG, paint: false, fit: { ...DEFAULT_SURFACE_FIT, primitiveSolver: 'extract' }, shape: 'freeform', constrain: { mode: 'auto' } }
          break
        case 'network':
          draft = { kind, ...emptyNetworkDraft() }
          break
        case 'trim': {
          const selected = new Set(selectionItems(s.selection).map(item => item.bodyId))
          if (!selected.size) for (const id of bodiesOfPick(s.bodyFolders, s.listSelection)) selected.add(id)
          const sheets = s.bodies.filter(b => b.surface)
          const picked = sheets.filter(b => selected.has(b.id))
          const tools: TrimTool[] = (picked.length ? picked : sheets).map(b => ({ kind: 'body', id: b.id }))
          const selectedSketch = s.selection?.kind === 'region' || s.selection?.kind === 'sketchLine' ? s.selection.sketchId : undefined
          if (selectedSketch !== undefined) tools.push({ kind: 'sketch', id: selectedSketch })
          draft = { kind, tools, singleOpenPath: true, ...(picked.length || selectedSketch !== undefined ? { removed: [] } : {}), tolerance: trimToleranceFor(tools, s.results), toleranceTyped: false, overlap: 0.1 }
          break
        }
      }
      if ((draft.kind === 'fillet' || draft.kind === 'chamfer') && !init) {
        const picked = selectionItems(s.selection).filter(item => item.type === 'edge')
        const first = picked[0]
        if (first && picked.every(item => item.bodyId === first.bodyId) && s.bodies.some(b => b.id === first.bodyId)) {
          draft = { ...draft, body: first.bodyId, edges: picked.map(item => item.edge), chain: false }
        }
      }
      // A Move's bodies were taken as asked above, its pivot with them.
      const given = kind === 'moveBody' && init ? (({ bodies: _b, ...rest }) => (void _b, rest))(init as { bodies?: number[] }) : init
      return { ...CLOSE_OTHERS, featureDraft: { ...draft, ...(given as object) } as FeatureDraft }
    }),
  editFeature: (id) =>
    set((s) => {
      const f = s.features.find((x) => x.id === id)
      if (!f || f.kind === 'sketch' || f.kind === 'extrude' || f.kind === 'revolve' || f.kind === 'freeform' || f.kind === 'fill' || f.kind === 'extend') return {}
      const head = { featureId: f.id, name: f.name, ...('exprs' in f && f.exprs ? { exprs: f.exprs } : {}) }
      // The picks come back as fingerprints alone: the hashes of the last
      // build name faces of the body as it stands after this feature,
      // which is not the body the feature was picked on. The part is built
      // again as it stood before the feature (featuresToBuild), and the
      // app fills the hashes in from that body.
      let draft: FeatureDraft
      switch (f.kind) {
        case 'shell':
          draft = { kind: 'shell', ...head, body: f.body, faces: f.faces.map((fp) => ({ hash: -1, fingerprint: fp })), thickness: f.thickness, thicknessFrom: 'typed' }
          break
        case 'fillet':
          // Opened on the varying edges when it has nothing else.
          draft = { kind: 'fillet', ...head, body: f.body, edges: f.edges.map((fp) => unplacedEdge(fp)), radius: f.radius, chain: f.chain, ...(f.skipFailing ? { skipFailing: true } : {}), radiusTyped: true, estimate: { status: 'idle' }, ...(f.variable ? { variable: f.variable.map((v) => ({ ...v, edge: unplacedEdge(v.edge), radius: [v.radius[0], v.radius[1]] as [number, number] })) } : {}), ...(f.roundFaces ? { roundFaces: mapRoundGroups(f.roundFaces, fingerprint => ({ hash: -1, fingerprint })), roundRole: 'left' as const } : {}), mode: f.roundFaces ? 'faceRound' : f.edges.length === 0 && (f.variable?.length ?? 0) > 0 ? 'variable' : 'constant' }
          break
        case 'chamfer':
          draft = { kind: 'chamfer', ...head, body: f.body, edges: f.edges.map((fp) => unplacedEdge(fp)), distance: f.distance, chain: f.chain, ...(f.skipFailing ? { skipFailing: true } : {}), mode: f.mode ?? 'equal', distance2: f.distance2 ?? f.distance, angleDeg: f.angleDeg ?? 45, flip: f.flip ?? false }
          break
        case 'hole':
          draft = { kind: 'hole', ...head, body: f.body, axis: f.axis, radius: f.radius, depth: f.depth, insert: f.insert ?? null }
          break
        case 'thread':
          draft = { kind: 'thread', ...head, body: f.body, face: { hash: -1, fingerprint: f.face }, internal: null, standard: f.standard, diameter: f.diameter, pitch: f.pitch, leftHanded: f.leftHanded, fullLength: f.length === null, length: f.length ?? roundFaceLength(f.face), start: f.start, flip: f.flip, offset: f.offset, chamfer: f.chamfer ?? false, sized: true }
          break
        case 'extract':
          draft = { kind: 'extract', ...head, element: f.element ?? null, section: f.section ?? null, thickness: f.thickness, op: f.op }
          break
        case 'cutPlane':
          draft = { kind: 'cutPlane', ...head, body: f.body, plane: f.plane, keep: f.keep }
          break
        case 'mirror':
          draft = { kind: 'mirror', ...head, body: f.body, plane: f.plane, join: f.join, symmetry: { status: 'idle' } }
          break
        case 'boolean':
          draft = { kind: 'boolean', ...head, divideClosedCylinders: f.divideClosedCylinders, op: f.op, body: f.body, tool: f.tool, keep: f.keep ?? false }
          break
        case 'sheet':
          draft = { kind: 'sheet', ...head, planar: f.planar, projectOnto: f.projectOnto, sketchId: f.sketchId, from: f.from, to: f.to }
          break
        case 'split':
          draft = { kind: 'split', ...head, body: f.body, tools: [...f.tools], keep: f.keep, tolerance: f.tolerance, overlap: f.overlap, ...(f.within !== undefined ? { within: f.within } : {}) }
          break
        case 'loft':
          draft = { kind: 'loft', ...head, surface: f.surface, sketches: [...f.sketches], ruled: f.ruled, op: f.op }
          break
        case 'sweep':
          draft = { kind: 'sweep', ...head, profile: f.profile, path: f.path ?? null, ...(f.route ? { route: f.route } : {}), op: f.op }
          break
        case 'thicken':
          draft = { kind: 'thicken', ...head, sheet: f.sheet, thickness: f.thickness, side: f.side, ...(f.constraint ? { constraint: f.constraint } : {}), op: f.op }
          break
        case 'pattern':
          draft = { kind: 'pattern', ...head, body: f.body, mode: f.mode, axis: f.axis, count: f.count, step: f.step, axis2: f.axis2 ?? null, count2: f.count2 ?? 2, step2: f.step2 ?? 10 }
          break
        case 'draft':
          draft = { kind: 'draft', ...head, body: f.body, neutral: f.neutral, faces: f.faces.map((fp) => ({ hash: -1, fingerprint: fp })), angleDeg: f.angleDeg, ...(f.groups?.length ? { groups: f.groups.map((g) => ({ faces: g.faces.map((fp) => ({ hash: -1, fingerprint: fp })), angleDeg: g.angleDeg })) } : {}) }
          break
        case 'moveFace':
          draft = { kind: 'moveFace', ...head, body: f.body, faces: f.faces.map((fp) => ({ hash: -1, fingerprint: fp })), snap: false, offset: f.offset, reading: null, fitting: false, error: null, lean: false, history: false }
          break
        case 'deleteFace':
          draft = { kind: 'deleteFace', ...head, body: f.body, faces: f.faces.map((fp) => ({ hash: -1, fingerprint: fp })), tangent: true }
          break
        case 'duplicateFace':
          draft = { kind: 'duplicateFace', ...head, body: f.body, faces: f.faces.map((fp) => ({ hash: -1, fingerprint: fp })) }
          break
        case 'offsetBody':
          draft = { kind: 'offsetBody', ...head, body: f.body, distance: f.distance, keep: f.keep }
          break
        case 'import':
          draft = { kind: 'import', ...head, file: { ...f.file }, alignment: f.alignment, simplifyPolygonBoundaries: f.simplifyPolygonBoundaries, restorePeriodicBands: f.restorePeriodicBands }
          break
        case 'moveBody':
          draft = { kind: 'moveBody', ...head, bodies: [...f.bodies], pivot: [...f.pivot], translate: [...f.translate], rotate: [...f.rotate], ...(f.scale !== undefined ? { scale: f.scale } : {}), copy: f.copy }
          break
        case 'surface':
          draft = { kind: 'surface', ...head, region: f.region, floodDeg: DEFAULT_FLOOD_DEG, paint: false, fit: { ...f.fit, net: f.fit.net ? { ...f.fit.net } : null }, ...(f.controlSurface ? { controlSurface: structuredClone(f.controlSurface) } : {}), shape: f.shape ?? 'freeform', constrain: f.constrain ? { ...f.constrain } : { mode: 'auto' }, ...(f.regionBox ? { regionBox: f.regionBox } : {}), ...(f.regionStale ? { regionStale: f.regionStale } : {}) }
          break
        case 'trim':
          draft = { kind: 'trim', ...head, ...(f.singleOpenPath ? { singleOpenPath: true } : {}), ...(f.sewOnly ? { sewOnly: true } : {}), ...(f.mergeFaces === false ? { mergeFaces: false } : {}), ...(f.groupFaces === false ? { groupFaces: false } : {}), ...(f.removed ? { removed: f.removed } : {}), ...(f.corrections?.length ? { corrections: f.corrections } : {}), tools: f.tools.map((t) => ({ ...t })), tolerance: f.tolerance, toleranceTyped: true, overlap: f.overlap }
          break
        case 'network':
          draft = { kind: 'network', ...head, ...networkDraftOf(f) }
          break
      }
      return { ...CLOSE_OTHERS, featureDraft: draft, buildVersion: s.buildVersion + 1 }
    }),
  setFeatureDraft: (patch) =>
    set((s) => {
      const d = s.featureDraft
      if (!d) return {}
      const changedFit = d.kind === 'surface' && ('fit' in patch || 'region' in patch || ('shape' in patch && patch.shape !== d.shape))
      return { ...(d.kind === 'trim' ? { preview: previewAfterTrimEdit(d, patch, s.preview) } : d.kind === 'fillet' || d.kind === 'chamfer' ? { preview: { status: 'building' as const } } : {}), featureDraft: { ...d, ...(changedFit ? { controlSurface: undefined } : {}), ...(d.kind === 'surface' && 'shape' in patch ? { awaitingType: false } : {}), ...(patch as object) } as FeatureDraft }
    }),
  cancelFeature: () => set((s) => ({ featureDraft: null, preview: { status: 'idle' }, gripField: null, bodyPick: null, hint: null, ...(s.featureDraft?.featureId !== undefined ? { buildVersion: s.buildVersion + 1 } : {}) })),
  commitFeature: (after) => {
    const s = get()
    const d = s.featureDraft
    if (!d || !featureDraftReady(d)) return null
    if ((d.kind === 'fillet' || d.kind === 'chamfer') && s.preview.status === 'failed') return null
    if (after === 'nextSurface' && (d.kind !== 'surface' || d.featureId !== undefined || s.preview.status !== 'ok' || !s.preview.surface)) return null
    if (after === 'nextFillet' && ((d.kind !== 'fillet' && d.kind !== 'chamfer') || d.featureId !== undefined || s.building || s.preview.status !== 'ok')) return null
    if (d.kind === 'trim' && (s.preview.status === 'failed' || (s.preview.status === 'building' && s.preview.trimDisplay) || !manualTrimCanCommit(d))) return null
    // A moved face goes into what made it where the box was ticked to:
    // the extrude's distance, the sketch's line or circle. No feature is
    // added — the list is edited, as the operator would have edited it by
    // hand, and the rounds and shells after it build again on the moved
    // wall. Unticked, it is a Move face like any feature.
    const plan = historyEditOf(d, s.features, s.elementRefs)
    if (plan) {
      set({ ...remember(s), ...leanAfterSnap(s, plan.features, d), featureDraft: null, preview: { status: 'idle' }, gripField: null, bodyPick: null, hint: null, buildVersion: s.buildVersion + 1 })
      return d.kind === 'moveFace' ? (d.faces[0]?.fingerprint.origin ?? null) : null
    }
    if (d.featureId !== undefined) {
      const id = d.featureId
      const old = s.features.find((f) => f.id === id)
      const next = withExprs(featureOfDraft(d, id, d.name?.trim() || old?.name || KIND_LABELS[d.kind]), d.exprs)
      if (!next || !old) return null
      set({
        ...remember(s),
        features: s.features.map((f) => (f.id === id ? { ...withKeptQueries(old, next), visible: old.visible, ...(old.suppressed ? { suppressed: true } : {}) } : f)),
        featureDraft: null,
        preview: { status: 'idle' },
        gripField: null,
        bodyPick: null,
        hint: null,
        buildVersion: s.buildVersion + 1,
      })
      return id
    }
    const id = s.nextFeatureId
    const { name, nextOfKind } = nameFor(s, d.kind)
    const next = withExprs(featureOfDraft(d, id, d.name?.trim() || name), d.exprs)
    if (!next) return null
    const trimInputs = next.kind === 'trim'
      ? s.bodies.filter(b => b.surface && b.visible && next.tools.some(t => t.kind === 'body' && t.id === b.id)).map(b => b.id)
      : []
    const sew = next.kind === 'trim' && next.sewOnly
    const visibility = trimInputs.length ? eyesSet(s, trimInputs, false) : {}
    if (sew) {
      const active = new Set([...Object.keys(s.sewInputVisibility).map(Number), ...sewnInputs([next])])
      Object.assign(visibility, reconcileSewInputs(s.hiddenBodies, s.sewInputVisibility, active))
    }
    // Publish the accepted shape and hide its inputs in one document update.
    // finishBuild supplies the exact topology and any separate component bodies.
    const preview = s.preview.status === 'ok' ? s.preview : undefined
    const accepted = preview?.confirmedMesh
    const mesh = accepted?.draft === d && accepted.buildVersion === s.buildVersion ? accepted.mesh : undefined
    const confirmedBodies = mesh && preview && nameBodies([...(visibility.bodies ?? s.bodies), {
      id, name: next.name, visible: !s.hiddenBodies.includes(id), surface: !preview.closed, closed: preview.closed,
      faces: preview.trim?.kept ?? 1, volume: preview.volume, triangles: mesh.indices.length / 3, confirmedMesh: mesh,
    }], [...s.features, next], s.bodyStyles)
    set({
      ...remember(s, sew ? undefined : trimInputs),
      ...visibility,
      ...(confirmedBodies ? { bodies: confirmedBodies } : {}),
      ...leanAfterSnap({ nextFeatureId: id + 1, nextOfKind }, [...hideSketches(s.features, sketchesUsedBy(next)), next], d),
      featureDraft: after === 'nextSurface' && d.kind === 'surface' ? {
        kind: 'surface', createdSheets: [...(d.createdSheets ?? []), id], awaitingType: true, shape: d.shape, fit: d.fit, constrain: d.constrain,
        paint: d.paint, floodDeg: d.floodDeg, useShapeExpansion: d.useShapeExpansion,
        region: new Uint32Array(0),
      } : after === 'nextFillet' && d.kind === 'fillet' ? {
        kind: 'fillet', mode: d.mode, ...(d.mode === 'faceRound' ? { roundFaces: emptyRoundGroups(), roundRole: 'left' as const } : {}), body: d.body, edges: [], radius: d.radius,
        chain: d.chain, radiusTyped: true, estimate: { status: 'idle' },
        ...(d.exprs?.radius ? { exprs: { radius: d.exprs.radius } } : {}),
      } : after === 'nextFillet' && d.kind === 'chamfer' ? {
        ...d, edges: [],
      } : null,
      preview: { status: 'idle' },
      gripField: null,
      bodyPick: null,
      hint: null,
      buildVersion: s.buildVersion + 1,
    })
    if (next.kind === 'extract' && next.element !== undefined) hideElement(next.element)
    if (next.kind === 'extract' && next.section !== undefined) hideSection(next.section)
    // The sheet thickened is put out of view as a used sketch is: its face
    // is the wall's own skin, and drawn twice the two flicker — and a sheet
    // in view goes into a STEP export. The body list's eye brings it back.
    if (next.kind === 'thicken') get().setBodiesVisible([next.sheet], false)
    return id
  },
  addToRegion: (vertices, remove) =>
    set((s) => {
      const d = s.featureDraft
      if (!d || d.kind !== 'surface') return {}
      if (remove) {
        const gone = new Set(vertices)
        return { featureDraft: { ...unboxed(d), region: d.region.filter((v) => !gone.has(v)) } }
      }
      const have = new Set(d.region)
      const added: number[] = []
      for (const v of vertices) if (!have.has(v)) { have.add(v); added.push(v) }
      if (added.length === 0) return {}
      const region = new Uint32Array(d.region.length + added.length)
      region.set(d.region)
      region.set(added, d.region.length)
      return { featureDraft: { ...unboxed(d), region } }
    }),
  setRegion: (region) =>
    set((s) => (s.featureDraft?.kind === 'surface' ? { featureDraft: { ...unboxed(s.featureDraft), region } } : {})),
  toggleDraftFace: (bodyId, face, group) =>
    set((s) => {
      const d = s.featureDraft
      if (!d) return {}
      if (d.kind === 'fillet' && d.mode === 'faceRound') {
        const groups = d.body === bodyId && d.roundFaces ? d.roundFaces : emptyRoundGroups<typeof face>()
        const role = d.roundRole ?? 'left'
        if (roundRoles.some(key => key !== role && groups[key].some(f => f.hash === face.hash))) return {}
        const picks = groups[role]
        const faces = picks.some(f => f.hash === face.hash) ? picks.filter(f => f.hash !== face.hash) : [...picks, face]
        return { featureDraft: { ...d, body: bodyId, roundFaces: { ...groups, [role]: faces } } }
      }
      if (d.kind === 'deleteFace' || d.kind === 'duplicateFace') {
        // A click takes the whole round, hole or boss the face is part of,
        // and on a face picked lets go of all that one took.
        const faces = d.body === bodyId ? d.faces : []
        const all = group && group.length > 0 ? group : [face]
        const has = faces.some((f) => f.hash === face.hash)
        const out = new Set(all.map((f) => f.hash))
        return { featureDraft: { ...d, body: bodyId, faces: has ? faces.filter((f) => !out.has(f.hash)) : [...faces, ...all.filter((f) => !faces.some((x) => x.hash === f.hash))] } }
      }
      if (d.kind === 'shell') {
        const faces = d.body === bodyId ? d.faces : []
        const has = faces.some((f) => f.hash === face.hash)
        return { featureDraft: { ...d, body: bodyId, faces: has ? faces.filter((f) => f.hash !== face.hash) : [...faces, face] } }
      }
      if (d.kind === 'hole') {
        // A flat face is drilled into at its centre — a boss's top, a pad;
        // a round one along its axis.
        if (face.fingerprint.kind === 'plane') return { featureDraft: { ...d, body: bodyId, axis: { kind: 'point', face: face.fingerprint, at: face.fingerprint.centroid }, depth: d.depth ?? 10 } }
        if (face.fingerprint.kind !== 'cylinder') return {}
        return { featureDraft: { ...d, body: bodyId, axis: { kind: 'face', face: face.fingerprint }, radius: d.radius === 3 && face.fingerprint.radius && !d.insert ? face.fingerprint.radius : d.radius } }
      }
      if (d.kind === 'mirror') {
        if (face.fingerprint.kind !== 'plane') return {}
        return { featureDraft: { ...d, plane: { kind: 'face', face: face.fingerprint } } }
      }
      if (d.kind === 'thread') {
        // A round face, on any body: whether it is a boss or a bore — and so
        // the size it takes — is read off the body's mesh by the app. A
        // fillet's part of a turn takes none.
        if (face.fingerprint.kind !== 'cylinder' || partialRound(face)) return {}
        return { featureDraft: { ...d, body: bodyId, face, internal: null, length: d.face ? d.length : roundFaceLength(face.fingerprint) } }
      }
      if (d.kind === 'draft') {
        // The first flat face clicked is the neutral plane; the faces
        // clicked after it are leaned.
        if (d.neutral === null || d.body !== bodyId) {
          if (face.fingerprint.kind !== 'plane') return {}
          return { featureDraft: { ...d, body: bodyId, neutral: { kind: 'face', face: face.fingerprint }, faces: d.body === bodyId ? d.faces : [] } }
        }
        const has = d.faces.some((f) => f.hash === face.hash)
        return { featureDraft: { ...d, faces: has ? d.faces.filter((f) => f.hash !== face.hash) : [...d.faces, face] } }
      }
      if (d.kind === 'moveBody') return { featureDraft: withMoveBodies(d, d.bodies.includes(bodyId) ? d.bodies.filter((b) => b !== bodyId) : [...d.bodies, bodyId], s.bodies) }
      if (d.kind === 'moveFace') {
        if (!movableFace(face.fingerprint)) return { featureDraft: { ...d, error: 'Only a flat or a cylindrical face can be moved.' } }
        if (partialRound(face)) return { featureDraft: { ...d, error: 'A round face is resized whole — this one stops short of a full turn, as a fillet’s does.' } }
        const faces = d.body === bodyId ? d.faces : []
        const has = faces.some((f) => f.hash === face.hash)
        // A reading off the scan was for the one face there was.
        return { featureDraft: { ...d, body: bodyId, faces: has ? faces.filter((f) => f.hash !== face.hash) : [...faces, face], snap: false, reading: null, lean: false, error: null } }
      }
      return {}
    }),
  addDraftEdges: (bodyId, added) =>
    set((s) => {
      const d = s.featureDraft
      if (!d || (d.kind !== 'fillet' && d.kind !== 'chamfer') || added.length === 0) return {}
      const edges = d.body === bodyId ? d.edges : []
      const varying = d.kind === 'fillet' && d.body === bodyId ? (d.variable ?? []) : []
      const fresh = added.filter((e) => !edges.some((x) => x.hash === e.hash) && !varying.some((v) => v.edge.hash === e.hash))
      if (fresh.length === 0) return {}
      if (d.kind === 'fillet' && d.mode === 'variable') return { featureDraft: { ...d, body: bodyId, edges, variable: [...varying, ...fresh.map((edge) => ({ edge, radius: varyingRadii(d, varying) }))] } }
      const next = [...edges, ...fresh]
      if (d.kind === 'fillet') return { featureDraft: { ...d, body: bodyId, edges: next, variable: varying.length > 0 ? varying : undefined, estimate: d.edges.length === 0 ? { status: 'idle' } : d.estimate } }
      return { featureDraft: { ...d, body: bodyId, edges: next } }
    }),
  addDraftFaces: (bodyId, added) =>
    set((s) => {
      const d = s.featureDraft
      if (d?.kind === 'fillet' && d.mode === 'faceRound') {
        const groups = d.body === bodyId && d.roundFaces ? d.roundFaces : emptyRoundGroups<typeof added[number]>()
        const role = d.roundRole ?? 'left'
        const used = new Set(roundRoles.flatMap(key => groups[key].map(f => f.hash)))
        const fresh = added.filter(f => !used.has(f.hash))
        return fresh.length ? { featureDraft: { ...d, body: bodyId, roundFaces: { ...groups, [role]: [...groups[role], ...fresh] } } } : {}
      }
      if (!d || (d.kind !== 'shell' && d.kind !== 'draft' && d.kind !== 'moveFace' && d.kind !== 'deleteFace') || added.length === 0) return {}
      const faces = d.body === bodyId ? d.faces : []
      const fresh = added.filter((f) => !faces.some((x) => x.hash === f.hash) && (d.kind !== 'moveFace' || (movableFace(f.fingerprint) && !partialRound(f))))
      if (fresh.length === 0) return {}
      if (d.kind === 'moveFace') return { featureDraft: { ...d, body: bodyId, faces: [...faces, ...fresh], snap: false, reading: null, lean: false, error: null } }
      return { featureDraft: { ...d, body: bodyId, faces: [...faces, ...fresh] } }
    }),
  toggleDraftEdge: (bodyId, edge) =>
    set((s) => {
      const d = s.featureDraft
      if (!d || (d.kind !== 'fillet' && d.kind !== 'chamfer')) return {}
      const edges = d.body === bodyId ? d.edges : []
      const has = edges.some((e) => e.hash === edge.hash)
      if (d.kind === 'fillet') {
        // An edge picked either way is let go; a new one goes in at the
        // one radius or at a varying one, as the box is set.
        const varying = d.body === bodyId ? (d.variable ?? []) : []
        const varies = varying.some((v) => v.edge.hash === edge.hash)
        const rest = varying.filter((v) => v.edge.hash !== edge.hash)
        if (has || varies) return { featureDraft: { ...d, body: bodyId, edges: edges.filter((e) => e.hash !== edge.hash), variable: rest.length > 0 ? rest : undefined } }
        if (d.mode === 'variable') return { featureDraft: { ...d, body: bodyId, edges, variable: [...varying, { edge, radius: varyingRadii(d, varying) }] } }
        return { featureDraft: { ...d, body: bodyId, edges: [...edges, edge], variable: varying.length > 0 ? varying : undefined, estimate: { status: 'idle' } } }
      }
      const next = has ? edges.filter((e) => e.hash !== edge.hash) : [...edges, edge]
      return { featureDraft: { ...d, body: bodyId, edges: next } }
    }),
  clearDraftPicks: () =>
    set((s) => {
      const d = s.featureDraft
      if (!d) return {}
      if (d.kind === 'fillet') return { featureDraft: d.mode === 'variable' ? { ...d, variable: undefined } : { ...d, edges: [], estimate: { status: 'idle' } } }
      if (d.kind === 'chamfer') return { featureDraft: { ...d, edges: [] } }
      if (d.kind === 'shell' || d.kind === 'draft' || d.kind === 'deleteFace') return { featureDraft: { ...d, faces: [] } }
      if (d.kind === 'thread') return { featureDraft: { ...d, face: null, internal: null } }
      if (d.kind === 'moveFace') return { featureDraft: { ...d, faces: [], snap: false, reading: null, lean: false, error: null } }
      if (d.kind === 'moveBody') return { featureDraft: withMoveBodies(d, [], s.bodies) }
      return {}
    }),
  addConvertedFreeform: (sourceId, file) => {
    const state = get()
    const source = state.features.find(feature => feature.id === sourceId)
    if (!source || source.kind !== 'freeform' || source.suppressed || state.building) return null
    const id = state.nextFeatureId
    const { nextOfKind } = nameFor(state, 'import')
    const converted: Feature = { id, kind: 'import', name: `${source.name} CAD Body`, file, freeformSource: sourceId, visible: true }
    set({
      ...remember(state),
      features: [...state.features.map(feature => feature === source ? { ...feature, visible: false } : feature), converted],
      nextFeatureId: id + 1,
      nextOfKind,
      selection: null,
      buildVersion: state.buildVersion + 1,
    })
    return id
  },
  addFreeform: (data, name) => {
    const s = get()
    const id = s.nextFeatureId
    const named = nameFor(s, 'freeform')
    const next: Feature = { id, kind: 'freeform', name: name?.trim() || named.name, ...data, visible: true }
    set({ ...remember(s), features: [...s.features, next], nextFeatureId: id + 1, nextOfKind: named.nextOfKind, buildVersion: s.buildVersion + 1 })
    return id
  },
  mergeFreeforms: ids => {
    const s = get()
    if (s.building) throw new Error('Wait for the current surface build before Merge.')
    if (s.playback || s.rolledBack.length) throw new Error('Finish history playback and restore the full feature history before Merge.')
    if (reEditorOpen(s) || useFreeformEditor.getState().open) throw new Error('Finish or close the current editor before merging Freeform objects.')
    if (ids.length < 2 || new Set(ids).size !== ids.length || ids.some(id => !Number.isInteger(id))) throw new Error('Select at least two different Freeform surfaces to merge.')
    const sources = ids.map(id => {
      const f = s.features.find(f => f.id === id)
      if (!f || f.kind !== 'freeform') throw new Error('Every selected object must be an existing Freeform surface.')
      return f
    })
    const chosen = new Set(ids)
    const dependent = [...s.features, ...s.rolledBack].find(f => !chosen.has(f.id) && builtOn(f).some(id => chosen.has(id)))
    if (dependent) throw new Error(`Cannot merge these Freeform surfaces while “${dependent.name}” depends on them.`)
    const merged = combineFreeforms(sources), removed = new Set(ids.slice(1))
    const bodyStyles = Object.fromEntries(Object.entries(s.bodyStyles).filter(([id]) => !removed.has(bodyMaker(Number(id)))))
    const bodyFolders = s.bodyFolders.map(folder => ({ ...folder, bodies: folder.bodies.filter(id => !removed.has(bodyMaker(id))) }))
    set({ ...remember(s), features: s.features.flatMap(f => f.id === merged.id ? [merged] : removed.has(f.id) ? [] : [f]),
      bodyStyles, bodyFolders, selection: null, bodyPick: null, preview: { status: 'idle' }, buildVersion: s.buildVersion + 1 })
    return merged.id
  },
  addFill: (data, name) => {
    const s = get()
    const id = s.nextFeatureId
    const named = nameFor(s, 'fill')
    const next: Feature = { id, kind: 'fill', name: name?.trim() || named.name, ...data, visible: true }
    set({ ...remember(s), features: [...s.features, next], nextFeatureId: id + 1, nextOfKind: named.nextOfKind, buildVersion: s.buildVersion + 1 })
    return id
  },
  addExtend: (data, name) => {
    const s = get()
    const id = s.nextFeatureId
    const named = nameFor(s, 'extend')
    const next: Feature = { id, kind: 'extend', name: name?.trim() || named.name, ...data, visible: true }
    // Hide the input in the same history action that adds the extension.
    set({ ...remember(s), ...eyesSet(s, [data.sheet], false), features: [...s.features, next], nextFeatureId: id + 1, nextOfKind: named.nextOfKind, buildVersion: s.buildVersion + 1 })
    return id
  },
  updateFreeform: (id, data) => {
    const s = get()
    const old = s.features.find((f) => f.id === id)
    if (!old || old.kind !== 'freeform') return false
    const { name, ...rest } = data
    const next: Feature = { ...old, ...rest, ...(name !== undefined ? { name } : {}) }
    if (rest.ask === undefined && 'ask' in data) delete (next as { ask?: unknown }).ask
    set({ ...remember(s), features: s.features.map((f) => (f.id === id ? next : f)), buildVersion: s.buildVersion + 1 })
    return true
  },
  editNetwork: (change) =>
    set((s) => (s.featureDraft?.kind === 'network' ? { featureDraft: change(s.featureDraft) } : {})),
  setMoveBodies: (bodies) =>
    set((s) => {
      const d = s.featureDraft
      if (!d || d.kind !== 'moveBody') return {}
      const known = bodies.filter((id, i) => bodies.indexOf(id) === i && s.bodies.some((b) => b.id === id))
      return { featureDraft: withMoveBodies(d, known, s.bodies) }
    }),
})
