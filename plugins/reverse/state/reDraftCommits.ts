// SPDX-License-Identifier: AGPL-3.0-only
// What OK in the Sketch, Extrude and Revolve boxes does to the feature list,
// worked out without doing it. The commits in the slices put these in the
// store; a save puts them in the file while the box stays open, so work in
// an open sketch or a previewed extrude is never left out of a project (the
// user's report, 1.3.70: lines and extrusions "don't show up after I save").
// Pure: nothing here touches the store.

import { frameKey } from '../../../src/core/section/frame'
import type { Feature, SketchFeature } from '../core/features'
import { replaceSketch } from '../core/parameters'
import { cloneSketch } from '../core/sketch'
import { extrudeDraftReady, revolveDraftReady } from './reDrafts'
import { coilOf, hideSketches, nameFor, withExprs, withoutCoil, withoutTarget } from './reFeatureHelpers'
import type { ReState } from './reStore'

/** The document fields a commit writes. */
export type DocFields = Pick<ReState, 'features' | 'nextFeatureId' | 'nextOfKind'>

/** OK in the Sketch box: `empty` — nothing drawn, no feature made (an edited
 *  one is left as it was); `unchanged` — an edit opened and closed with
 *  nothing done; else the feature list with the sketch in it. */
export type SketchCommit =
  | { kind: 'empty' }
  | { kind: 'unchanged'; id: number }
  | { kind: 'write'; id: number; doc: DocFields }

export function sketchCommitOf(s: Pick<ReState, 'sketchDraft' | 'features' | 'nextFeatureId' | 'nextOfKind'>): SketchCommit | null {
  const d = s.sketchDraft
  if (!d) return null
  // Nothing drawn is nothing to keep: the box closes and no feature is
  // made — Finish on an empty sketch is how a sketch opened by mistake
  // goes away. A sketch that held only a picture, the picture taken away,
  // is written back so: empty.
  const held = d.featureId !== undefined ? s.features.find((f) => f.id === d.featureId) : undefined
  if (d.sketch.entities.length === 0 && !d.sketch.referenceChains?.some((chain) => chain.length > 0) && !d.image && !(held?.kind === 'sketch' && (held.image || held.sketch.referenceChains !== undefined))) {
    return { kind: 'empty' }
  }
  if (d.featureId !== undefined) {
    const id = d.featureId
    // Opened and closed with nothing done — every edit leaves a step in
    // the sketch's history — the feature is left exactly as it was, not
    // even solved again.
    const stored = s.features.find((f) => f.id === id)
    const samePlace = stored?.kind === 'sketch' && JSON.stringify(stored.plane) === JSON.stringify(d.plane) && frameKey(stored.frame) === frameKey(d.frame) && stored.exprs?.offset === d.exprs?.offset && stored.image === d.image
    if (d.history.length === 0 && stored?.kind === 'sketch' && samePlace && (d.name.trim() || stored.name) === stored.name) return { kind: 'unchanged', id }
    // The features built on this sketch keep their faces: every pick is
    // matched to the region it names in the sketch as it is now (see
    // replaceSketch).
    return {
      kind: 'write',
      id,
      doc: {
        features: replaceSketch(s.features, id, cloneSketch(d.sketch), { name: d.name.trim() || stored?.name, plane: d.plane, frame: d.frame, exprs: d.exprs, image: d.image }),
        nextFeatureId: s.nextFeatureId,
        nextOfKind: s.nextOfKind,
      },
    }
  }
  const id = s.nextFeatureId
  const { nextOfKind } = nameFor(s, 'sketch')
  const feature: SketchFeature = {
    id,
    kind: 'sketch',
    name: d.name.trim() || `Sketch(${nextOfKind.sketch})`,
    plane: d.plane,
    frame: d.frame,
    sketch: cloneSketch(d.sketch),
    ...(d.exprs ? { exprs: { ...d.exprs } } : {}),
    ...(d.image ? { image: d.image } : {}),
    visible: true,
  }
  return { kind: 'write', id, doc: { features: [...s.features, feature], nextFeatureId: id + 1, nextOfKind } }
}

/** OK in the Extrude box: the feature list with the extrude in it, or null
 *  while the box is not ready. */
export function extrudeCommitOf(s: Pick<ReState, 'extrudeDraft' | 'features' | 'nextFeatureId' | 'nextOfKind'>): { id: number; doc: DocFields } | null {
  const d = s.extrudeDraft
  if (!d || !extrudeDraftReady(d)) return null
  if (d.featureId !== undefined) {
    const id = d.featureId
    return {
      id,
      doc: {
        features: s.features.map((f) => {
          if (f.id !== id || f.kind !== 'extrude') return f
          const { face: _face, direction: _direction, ...kept } = withoutTarget(f)
          void _face
          void _direction
          return withExprs({ ...kept, name: d.name?.trim() || f.name, sketchId: d.face ? 0 : d.sketchId!, regions: d.face ? [] : [...d.regions], ...(d.face ? { face: d.face } : {}), extent: d.extent, draftDeg: d.draftDeg, ...(d.direction ? { direction: d.direction } : {}), op: d.op }, d.exprs)
        }),
        nextFeatureId: s.nextFeatureId,
        nextOfKind: s.nextOfKind,
      },
    }
  }
  const id = s.nextFeatureId
  if (d.surface && d.sketchId !== null) {
    // The Solid box unticked: the sketch's pieces swept as a surface.
    const e = d.extent
    const [from, to] = e.kind === 'symmetric' ? [-e.total / 2, e.total / 2] : e.kind === 'distance' ? [e.from, e.to] : [0, 0]
    const sheet = nameFor(s, 'sheet')
    return { id, doc: { features: [...hideSketches(s.features, [d.sketchId]), { id, kind: 'sheet', name: d.name?.trim() || sheet.name, sketchId: d.sketchId, from, to, visible: true }], nextFeatureId: id + 1, nextOfKind: sheet.nextOfKind } }
  }
  const { name, nextOfKind } = nameFor(s, 'extrude')
  return {
    id,
    doc: {
      features: [
        ...hideSketches(s.features, d.face ? [] : [d.sketchId!]),
        { id, kind: 'extrude', name: d.name?.trim() || name, sketchId: d.face ? 0 : d.sketchId!, regions: d.face ? [] : [...d.regions], ...(d.face ? { face: d.face } : {}), extent: d.extent, draftDeg: d.draftDeg, ...(d.direction ? { direction: d.direction } : {}), op: d.op, ...(d.exprs ? { exprs: d.exprs } : {}), visible: true },
      ],
      nextFeatureId: id + 1,
      nextOfKind,
    },
  }
}

/** OK in the Revolve box: the feature list with the revolve in it, or null
 *  while the box is not ready. */
export function revolveCommitOf(s: Pick<ReState, 'revolveDraft' | 'features' | 'nextFeatureId' | 'nextOfKind'>): { id: number; doc: DocFields } | null {
  const d = s.revolveDraft
  if (!d || !revolveDraftReady(d)) return null
  if (d.featureId !== undefined) {
    const id = d.featureId
    return {
      id,
      doc: {
        features: s.features.map((f) =>
          f.id === id && f.kind === 'revolve'
            ? withExprs({ ...withoutCoil(withoutTarget(f)), name: d.name?.trim() || f.name, sketchId: d.sketchId!, regions: [...d.regions], axis: d.axis!, angleDeg: d.angleDeg, ...coilOf(d), op: d.op }, d.exprs)
            : f,
        ),
        nextFeatureId: s.nextFeatureId,
        nextOfKind: s.nextOfKind,
      },
    }
  }
  const id = s.nextFeatureId
  const { name, nextOfKind } = nameFor(s, d.pitch ? 'coil' : 'revolve')
  return {
    id,
    doc: {
      features: [
        ...hideSketches(s.features, [d.sketchId!]),
        { id, kind: 'revolve', name: d.name?.trim() || name, sketchId: d.sketchId!, regions: [...d.regions], axis: d.axis!, angleDeg: d.angleDeg, ...coilOf(d), op: d.op, ...(d.exprs ? { exprs: d.exprs } : {}), visible: true },
      ],
      nextFeatureId: id + 1,
      nextOfKind,
    },
  }
}

/** The document as a save writes it: the feature list with whatever is open
 *  in the Sketch, Extrude or Revolve box put in as OK would put it, the box
 *  left open. `included` names what went in that is not in the list yet;
 *  `left` what is open and could not go in — a box not ready. */
export function documentWithOpenWork(s: Pick<ReState, 'sketchDraft' | 'extrudeDraft' | 'revolveDraft' | 'features' | 'nextFeatureId' | 'nextOfKind'>): DocFields & { included: string[]; left: string[] } {
  let doc: DocFields = { features: s.features, nextFeatureId: s.nextFeatureId, nextOfKind: s.nextOfKind }
  const included: string[] = []
  const left: string[] = []
  const named = (features: readonly Feature[], id: number) => features.find((f) => f.id === id)?.name ?? 'the open feature'
  if (s.sketchDraft) {
    const c = sketchCommitOf({ ...doc, sketchDraft: s.sketchDraft })
    if (c?.kind === 'write') { doc = c.doc; included.push(named(doc.features, c.id)) }
  }
  if (s.extrudeDraft) {
    const c = extrudeCommitOf({ ...doc, extrudeDraft: s.extrudeDraft })
    if (c) { doc = c.doc; included.push(named(doc.features, c.id)) } else left.push('the Extrude box')
  }
  if (s.revolveDraft) {
    const c = revolveCommitOf({ ...doc, revolveDraft: s.revolveDraft })
    if (c) { doc = c.doc; included.push(named(doc.features, c.id)) } else left.push('the Revolve box')
  }
  return { ...doc, included, left }
}
