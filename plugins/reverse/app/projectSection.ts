// SPDX-License-Identifier: AGPL-3.0-only
import { validate as validateControlSurface, type PolynomialSurface } from '../core/surfaceStep'
// The Reverse engineer workspace's part of a project file, under the key
// `reverse`: the feature list by reference — the sketches with their pieces
// and relations, every pick as a fingerprint, every plane and axis by the id
// of the section or element it names — and the counters the names run on.
// The bodies are rebuilt on load once the kernel arrives; nothing of the
// kernel's is saved. Absent in projects saved before the workspace existed,
// and in those with no feature. The STEP files the Imports brought in go
// beside it in the archive, all in one member (STEP_MEMBER): an archive
// holds a handful of members, and a project of a dozen bought-in parts
// would have used them up.

import { strFromU8, strToU8 } from 'fflate'
import type { CollectContext, ProjectSection, RestoreContext } from '../../../src/app/projectSections'
import { array, entries, fields, indices, invalid, object, vector } from '../../../src/core/project/validation'
import { fullTurn, type FaceRef, type Feature, type MoveFaceFeature } from '../core/features'
import { validateFolders, type BodyFolder } from '../core/bodyFolders'
import { evaluateParameters, type Parameter } from '../core/parameters'
import { useReverse, type BodyStyles } from '../state/reStore'
import { documentWithOpenWork } from '../state/reDraftCommits'
import { KIND_LABELS, reconcileSewInputs, sewnInputs } from '../state/reFeatureHelpers'
import { validControlSpline } from '../core/controlSpline'

/** A feature as the file holds it: a surface's region — a typed array in
 *  the store — as a plain list, the way an element's marked surface
 *  travels; everything else is plain data already. A Move face saved
 *  before several faces could be picked holds its one `face`. */
export type FeatureJson =
  | Exclude<Feature, { kind: 'surface' }>
  | (Omit<Extract<Feature, { kind: 'surface' }>, 'region'> & { region: number[] })
  | (Omit<MoveFaceFeature, 'faces'> & { face: FaceRef })

export function featureToJson(f: Feature): FeatureJson {
  return f.kind === 'surface' ? { ...f, region: Array.from(f.region) } : f
}

function featureFromJson(f: FeatureJson): Feature {
  if (f.kind === 'surface') return { ...f, region: Uint32Array.from(f.region) }
  if (f.kind === 'moveFace' && 'face' in f) {
    const { face, ...rest } = f
    return { ...rest, faces: [face] }
  }
  return f
}

/** The version of the part as this build writes it. 2: a circular
 *  pattern's step is its span, first copy to last (it was pitch × count).
 *  3: a mirror not joined makes a body of its own, under the mirror's id
 *  (its copy took its source's id, and the source was gone). */
export const PART_VERSION = 3

export interface ReversePart {
  /** PART_VERSION as the part was written; absent before version 2. */
  version?: number
  /** Every feature, those below the rollback bar included. */
  features: FeatureJson[]
  /** How many of them stand above the rollback bar; absent: all of them. */
  rolledTo?: number
  nextFeatureId: number
  nextOfKind: Record<string, number>
  /** The model's parameters (core/parameters.ts); absent in a project
   *  saved before there were any, or with none. The expressions a feature
   *  or a sketch dimension reads them by travel inside the feature, beside
   *  the numbers they last came to. */
  parameters?: Parameter[]
  nextParameterId?: number
  /** The names and colours given to bodies, by body id; absent with none. */
  bodyStyles?: BodyStyles
  /** The bodies put out of view, by id — a sheet a thicken was made from,
   *  a feature's bodies hidden — so the export and the comparison, which
   *  take the visible ones, leave them out after the project opens again;
   *  absent with none. */
  hiddenBodies?: number[]
  /** Visibility to restore as an input leaves Sew. Older projects stored only the resulting eyes. */
  sewInputVisibility?: Record<number, boolean>
  /** The body list's components (core/bodyFolders); absent with none. */
  bodyFolders?: BodyFolder[]
  /** How the workspace was being looked at: the scan and the bodies
   *  see-through — the scan's absent while it follows the bodies, as the
   *  workspace opens. */
  scanSeeThrough?: boolean
  bodiesSeeThrough?: boolean
  /** The single key the two were before, in a project saved then: the
   *  bodies solid under a see-through scan, or the other way round. Read,
   *  never written. */
  bodyOpaque?: boolean
  /** Where the bodies run into each other left undrawn — present, false,
   *  only then. */
  overlapsShown?: boolean
  /** The workspace's scan eye and its all-bodies eye, present (true) only
   *  when shut; absent in projects saved before 1.2.15, which open with
   *  both shown. */
  scanHidden?: boolean
  bodiesHidden?: boolean
  elementsShown: boolean
  /** The archive member the imported STEP files are in, as JSON of their
   *  texts by key; absent with no Import. */
  stepFiles?: string
}

/** The member the imported STEP files travel in. */
export const STEP_MEMBER = 'reverse-steps.json'

/** Check one feature as a file holds it — what the commands hold a feature
 *  handed in to as well. Throws on what would not load. */
export function validateFeatureJson(e: Record<string, unknown>): void {
  fields(e, 'kind name', 'string', 'feature')
  if (e.kind === 'sketch') {
    const sketch = object(e.sketch, 'feature.sketch')
    entries(sketch.entities, 'sketch.entities', (p) => {
      if (p.kind === 'spline' && !validControlSpline(p)) invalid('sketch.entities.controlKnots')
    })
    entries(sketch.constraints, 'sketch.constraints')
    if (sketch.referenceChains !== undefined) {
      let count = 0
      const chains = array(sketch.referenceChains, 'sketch.referenceChains')
      if (chains.length > 100_000) invalid('sketch.referenceChains exceeds the supported chain count')
      for (const [i, chain] of chains.entries()) for (const p of array(chain, `sketch.referenceChains[${i}]`)) {
        if (++count > 1_000_000) invalid('sketch.referenceChains exceeds the supported point count')
        vector(p, 2, `sketch.referenceChains[${i}]`)
      }
    }
    object(e.plane, 'sketch.plane')
    object(e.frame, 'sketch.frame')
  }
  if (e.kind === 'trim' && e.corrections !== undefined) {
    for (const value of array(e.corrections, 'trim.corrections')) {
      const edit = object(value, 'trim correction')
      vector(edit.at, 3, 'trim correction point')
      if (typeof edit.keep !== 'boolean') invalid('trim correction keep')
    }
  }
  if (e.kind === 'trim' && e.removed !== undefined) {
    for (const value of array(e.removed, 'trim.removed')) {
      const pick = object(value, 'trim pick')
      if (typeof pick.body !== 'number' || !Number.isFinite(pick.body) || pick.body < 1) invalid('trim pick body')
      vector(pick.at, 3, 'trim pick point')
    }
  }
  if (e.kind === 'thicken' && e.constraint !== undefined) {
    const c = object(e.constraint, 'thicken.constraint')
    if (!['direction', 'toPlane', 'betweenPlanes'].includes(String(c.mode))) invalid('thicken.constraint mode')
    object(c.plane, 'thicken.constraint plane')
    if (c.mode === 'betweenPlanes') object(c.end, 'thicken.constraint end')
  }
  if (e.kind === 'sheet' && e.projectOnto !== undefined && (!Number.isSafeInteger(e.projectOnto) || Number(e.projectOnto) < 1)) invalid('sheet.projectOnto')
  if (e.kind === 'surface') {
    indices(e.region, 'surface.region')
    // Older documents keep their unbounded legacy smoothing weight. Only the
    // explicit six-position field opts into the new model.
    if (e.fit && typeof e.fit === 'object' && 'smoothingLevel' in e.fit) {
      const level = (e.fit as Record<string, unknown>).smoothingLevel
      if (level !== undefined && (typeof level !== 'number' || !Number.isInteger(level) || level < 0 || level > 5)) invalid('surface.fit.smoothingLevel must be an integer from 0 to 5')
    }
    if (e.controlSurface !== undefined) {
      try { validateControlSurface(e.controlSurface as PolynomialSurface) }
      catch { invalid('surface.controlSurface') }
      if (e.shape !== undefined && e.shape !== 'freeform') invalid('surface.controlSurface requires freeform')
    }
  }
  // The queries a feature's picks were given by, each with what it found,
  // and how an extrude's or a revolve's regions were asked for.
  for (const key of ['edgesWhere', 'facesWhere'])
    if (e[key] !== undefined)
      for (const item of array(e[key], `${e.kind as string}.${key}`)) {
        const q = object(item, `${key}`)
        object(q.where, `${key}.where`)
        array(q.found, `${key}.found`)
      }
  if (e.regionPick !== undefined) {
    const pick = object(e.regionPick, `${e.kind as string}.regionPick`)
    if (pick.given !== 'all' && pick.given !== 'largest') array(pick.given, 'regionPick.given')
    array(pick.keys, 'regionPick.keys')
  }
  if (e.kind === 'sweep' && e.route !== undefined) {
    const route = object(e.route, 'sweep.route')
    for (const p of array(route.points, 'sweep.route.points')) vector(p, 3, 'sweep.route.points')
    fields(route, 'bendRadius', 'number', 'sweep.route')
  }
  if (e.kind === 'import') {
    if (e.simplifyPolygonBoundaries !== undefined && typeof e.simplifyPolygonBoundaries !== 'boolean') invalid('import.simplifyPolygonBoundaries')
    if (e.restorePeriodicBands !== undefined && typeof e.restorePeriodicBands !== 'boolean') invalid('import.restorePeriodicBands')
    if(e.alignment!==undefined){
        const pose=object(e.alignment,'import.alignment')
        for(const [key,n] of [['r',9],['t',3]] as const)if(!Array.isArray(pose[key])||pose[key].length!==n||!pose[key].every(Number.isFinite))invalid('import.alignment')
      }
      const file = object(e.file, 'import.file')
    fields(file, 'key name', 'string', 'import.file')
    fields(file, 'size', 'number', 'import.file')
    if (e.freeformSource !== undefined && (!Number.isSafeInteger(e.freeformSource) || Number(e.freeformSource) < 1)) invalid('import.freeformSource')
  }
  if (e.kind === 'moveBody') {
    for (const n of array(e.bodies, 'moveBody.bodies')) if (typeof n !== 'number' || !Number.isFinite(n)) invalid('moveBody.bodies')
    for (const k of ['pivot', 'translate', 'rotate']) vector(e[k], 3, `moveBody.${k}`)
    fields(e, 'copy', 'boolean', 'moveBody')
  }
  // A patch network: its nodes and curves by id and position, its cells
  // by their seeds — positions in the scan's frame. A cell has no id of
  // its own, its place in the list being what names it.
  if (e.kind === 'network') {
    entries(e.nodes, 'network.nodes', (n) => {
      fields(n, 'id', 'number', 'network.node')
      vector(n.at, 3, 'network.node.at')
    })
    entries(e.curves, 'network.curves', (c) => {
      fields(c, 'id from to', 'number', 'network.curve')
      for (const p of array(c.via, 'network.curve.via')) vector(p, 3, 'network.curve.via')
    })
    for (const item of array(e.cells, 'network.cells')) {
      const c = object(item, 'network.cell')
      vector(c.seed, 3, 'network.cell.seed')
      if (c.centre !== undefined) vector(c.centre, 3, 'network.cell.centre')
      if (c.corners !== undefined) indices(c.corners, 'network.cell.corners')
    }
    object(e.spans, 'network.spans')
    const fit = object(e.fit, 'network.fit')
    fields(fit, 'smoothness', 'number', 'network.fit')
    if (fit.tolerance !== undefined) fields(fit, 'tolerance', 'number', 'network.fit')
  }
  // A Fill Surface: its grid of points, rows × cols of x y z.
  if (e.kind === 'fill') {
    const points = array(e.points, 'fill.points')
    fields(e, 'rows', 'number', 'fill')
    fields(e, 'cols', 'number', 'fill')
    const { rows, cols } = e as { rows: number; cols: number }
    if (!Number.isInteger(rows) || !Number.isInteger(cols) || rows < 4 || cols < 4 || rows > 257 || cols > 257) invalid('fill.rows')
    if (points.length !== rows * cols * 3 || !points.every((v) => typeof v === 'number' && Number.isFinite(v))) invalid('fill.points')
  }
  // An Extend Surface: the sheet it runs on, the offset, the type, the edges and the samples.
  if (e.kind === 'extend') {
    fields(e, 'sheet', 'number', 'extend')
    fields(e, 'offset', 'number', 'extend')
    fields(e, 'samples', 'number', 'extend')
    const { sheet, offset, samples, type } = e as { sheet: number; offset: number; samples: number; type: unknown }
    if (!Number.isInteger(sheet) || !(offset > 0) || !Number.isFinite(offset) || !Number.isInteger(samples) || samples < 8 || samples > 129) invalid('extend')
    if (type !== 'natural' && type !== 'soft' && type !== 'linear') invalid('extend.type')
    const sides = array(e.sides, 'extend.sides')
    if (sides.length === 0 || sides.length > 4 || !sides.every((x) => x === 'u0' || x === 'u1' || x === 'v0' || x === 'v1') || new Set(sides).size !== sides.length) invalid('extend.sides')
  }
  // A freeform cage: points flat, faces and creases by vertex index, held to
  // the cage's own bounds so that nothing read can reach past it.
  if (e.kind === 'freeform') {
    const positions = array(e.positions, 'freeform.positions')
    if (positions.length % 3 !== 0 || positions.length > 3_000_000 || !positions.every((v) => typeof v === 'number' && Number.isFinite(v))) invalid('freeform.positions')
    const n = positions.length / 3
    const faces = array(e.faces, 'freeform.faces')
    if (faces.length > 500_000) invalid('freeform.faces exceeds the supported face count')
    for (const f of faces) {
      indices(f, 'freeform.face')
      const face = f as number[]
      if (face.length < 3 || face.length > 64 || face.some((v) => v >= n)) invalid('freeform.face')
    }
    for (const c of array(e.creases, 'freeform.creases')) {
      indices(c, 'freeform.crease')
      if ((c as number[]).length !== 2 || (c as number[]).some((v) => v >= n)) invalid('freeform.crease')
    }
    fields(e, 'steps', 'number', 'freeform')
    if (!Number.isInteger(e.steps) || (e.steps as number) < 1 || (e.steps as number) > 4) invalid('freeform.steps')
    fields(e, 'snap', 'boolean', 'freeform')
    if (e.snapType !== undefined && e.snapType !== 'ray') invalid('freeform.snapType')
    if (e.fitToScan !== undefined) fields(e, 'fitToScan', 'boolean', 'freeform')
    if (e.autoFreeform !== undefined) fields(e, 'autoFreeform', 'boolean', 'freeform')
    if (e.refitTolerance !== undefined && (typeof e.refitTolerance !== 'number' || !Number.isFinite(e.refitTolerance) || e.refitTolerance <= 0)) throw new Error('Invalid freeform refit tolerance.')
    if (e.snapRegion !== undefined) {
      const r = object(e.snapRegion, 'freeform.snapRegion')
      for (const k of ['point', 'dir', 'u', 'v']) {
        const p = array(r[k], `freeform.snapRegion.${k}`)
        if (p.length !== 3 || !p.every((x) => typeof x === 'number' && Number.isFinite(x))) invalid(`freeform.snapRegion.${k}`)
      }
      for (const k of ['radius', 't0', 't1', 'start', 'sweep', 'margin']) fields(r, k, 'number', 'freeform.snapRegion')
    }
    if (e.snapPatch !== undefined) {
      const patch = object(e.snapPatch, 'freeform.snapPatch')
      const triangles = array(patch.triangles, 'freeform.snapPatch.triangles')
      const count = patch.vertexCount
      if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 3 || !triangles.length || triangles.length % 3 ||
          triangles.some(v => typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v >= count)) invalid('freeform.snapPatch')
    }
    if (e.fromSketch !== undefined) {
      const from = object(e.fromSketch, 'freeform.fromSketch')
      fields(from, 'network', 'number', 'freeform.fromSketch')
      fields(from, 'resolution', 'number', 'freeform.fromSketch')
      if (!Number.isInteger(from.resolution) || (from.resolution as number) < 1 || (from.resolution as number) > 4) invalid('freeform.fromSketch.resolution')
    }
    if (e.ask !== undefined) {
      const ask = object(e.ask, 'freeform.ask')
      if (ask.kind === 'offset') fields(ask, 'distance', 'number', 'freeform.ask')
      else if (ask.kind === 'thicken') {
        fields(ask, 'thickness', 'number', 'freeform.ask')
        if (!['in', 'out', 'both'].includes(ask.side as string) || !['auto', 'x', 'y', 'z'].includes(ask.direction as string)) invalid('freeform.ask')
      } else invalid('freeform.ask.kind')
    }
  }
}

/** Check a part as read from a file. */
export function validateReversePart(raw: unknown): ReversePart {
  if (typeof raw !== 'object' || raw === null || !Array.isArray((raw as ReversePart).features)) {
    throw new Error('Malformed project: reverse engineer entry.')
  }
  const r = object(raw, 'reverse')
  fields(r, 'nextFeatureId', 'number', 'reverse')
  if (r.version !== undefined && (typeof r.version !== 'number' || !Number.isFinite(r.version))) invalid('reverse.version')
  // Written by a build that came after this one: its features may mean what
  // this build does not know, and reading them as its own would change the
  // model without saying so.
  if (typeof r.version === 'number' && r.version > PART_VERSION) {
    throw new Error(`This project's CAD model was saved by a newer Quick Scan (model format ${r.version}; this version reads up to ${PART_VERSION}). Update Quick Scan to open it.`)
  }
  object(r.nextOfKind, 'reverse.nextOfKind')
  entries(r.features, 'reverse.features', validateFeatureJson)
  if (r.rolledTo !== undefined && (!Number.isSafeInteger(r.rolledTo) || (r.rolledTo as number) < 0 || (r.rolledTo as number) > (r.features as unknown[]).length)) invalid('reverse.rolledTo')
  if (r.parameters !== undefined) {
    // The shape only: a parameter whose expression no longer evaluates is
    // loaded with its row saying so, and the numbers it drove stand.
    const names = new Set<string>()
    entries(r.parameters, 'reverse.parameters', (p) => {
      fields(p, 'id', 'number', 'parameter')
      fields(p, 'name kind expression', 'string', 'parameter')
      if (!['length', 'angle', 'integer', 'number'].includes(p.kind as string)) invalid('parameter.kind')
      if (names.has(p.name as string)) invalid('parameter.name')
      names.add(p.name as string)
    })
    if (r.nextParameterId !== undefined) fields(r, 'nextParameterId', 'number', 'reverse')
  }
  if (r.stepFiles !== undefined && typeof r.stepFiles !== 'string') invalid('reverse.stepFiles')
  if (r.sewInputVisibility !== undefined) {
    for (const [key, value] of Object.entries(object(r.sewInputVisibility, 'reverse.sewInputVisibility'))) {
      const id = Number(key)
      if (!Number.isFinite(id) || id <= 0 || String(id) !== key || typeof value !== 'boolean') invalid('reverse.sewInputVisibility')
    }
  }
  if (r.hiddenBodies !== undefined) for (const n of array(r.hiddenBodies, 'reverse.hiddenBodies')) if (typeof n !== 'number' || !Number.isFinite(n)) invalid('reverse.hiddenBodies')
  for (const k of ['scanSeeThrough', 'bodiesSeeThrough', 'bodyOpaque', 'overlapsShown', 'scanHidden', 'bodiesHidden'] as const) {
    if (r[k] !== undefined && typeof r[k] !== 'boolean') invalid(`reverse.${k}`)
  }
  if (r.bodyStyles !== undefined) {
    const styles = object(r.bodyStyles, 'reverse.bodyStyles')
    for (const [id, style] of Object.entries(styles)) {
      if (!Number.isFinite(Number(id))) invalid('reverse.bodyStyles')
      const st = object(style, 'reverse.bodyStyles')
      if ((st.name !== undefined && typeof st.name !== 'string') || (st.color !== undefined && typeof st.color !== 'string') || (st.transparent !== undefined && typeof st.transparent !== 'boolean')) invalid('reverse.bodyStyles')
    }
  }
  if (r.bodyFolders !== undefined) {
    try {
      validateFolders(r.bodyFolders)
    } catch {
      invalid('reverse.bodyFolders')
    }
  }
  return raw as ReversePart
}

/** The keys of the STEP files the features import. */
function importedKeys(features: readonly Feature[]): string[] {
  return [...new Set(features.flatMap((f) => (f.kind === 'import' ? [f.file.key] : [])))]
}

/** The workspace as the file is to hold it, or undefined when it holds
 *  nothing: no feature, no parameter and no feature ever made — with `ctx`, the STEP files its Imports name put into the archive
 *  beside it. A sketch, extrude or revolve open in its box goes in as its
 *  OK would put it, the box left open: what is on the screen is what is
 *  saved (documentWithOpenWork). */
export function collectReversePart(ctx?: Pick<CollectContext, 'addMember'>): ReversePart | undefined {
  const re = useReverse.getState()
  // A playback shows the part a step at a time, no box open.
  const doc = re.playback ? re : documentWithOpenWork(re)
  const all = [...doc.features, ...re.rolledBack]
  // Parameters are typed into a table that is there before any feature, and
  // the feature counter outlives deleted features (notes keep their bodies'
  // ids): before 1.3.90 a part with no feature was not written at all, so
  // both were lost on Save while it said saved, and new features reopened
  // under ids a note still pointed at.
  if (all.length === 0 && re.parameters.length === 0 && doc.nextFeatureId <= 1) return undefined
  const keys = importedKeys(all)
  const texts = Object.fromEntries(keys.flatMap((k) => (re.stepFiles[k] !== undefined ? [[k, re.stepFiles[k]]] : [])))
  const steps = ctx && Object.keys(texts).length > 0
  if (steps) ctx.addMember(STEP_MEMBER, strToU8(JSON.stringify(texts)))
  // A playback moves the bar for the camera: the file has it where it stood.
  const rolledTo = re.playback?.origin ?? doc.features.length
  // The lasting set: bodies a failed build or a rollback lacks now too.
  // A save can race a pending rebuild or capture a different history position
  // during playback. Store eyes for the feature list actually written.
  const savedFeatures = all.slice(0, rolledTo).filter(f => re.results[f.id]?.status !== 'failed')
  const eyes = reconcileSewInputs(re.hiddenBodies, re.sewInputVisibility, sewnInputs(savedFeatures), all.slice(rolledTo))
  const hidden = eyes.hiddenBodies
  return {
    version: PART_VERSION,
    features: all.map(featureToJson),
    ...(rolledTo < all.length ? { rolledTo } : {}),
    nextFeatureId: doc.nextFeatureId,
    nextOfKind: doc.nextOfKind,
    ...(re.parameters.length > 0 ? { parameters: re.parameters, nextParameterId: re.nextParameterId } : {}),
    ...(Object.keys(re.bodyStyles).length > 0 ? { bodyStyles: re.bodyStyles } : {}),
    ...(hidden.length > 0 ? { hiddenBodies: hidden } : {}),
    ...(all.some(f => f.kind === 'trim' && f.sewOnly) ? { sewInputVisibility: eyes.sewInputVisibility } : {}),
    ...(re.bodyFolders.length > 0 ? { bodyFolders: re.bodyFolders } : {}),
    ...(re.scanSeeThrough !== null ? { scanSeeThrough: re.scanSeeThrough } : {}),
    bodiesSeeThrough: re.bodiesSeeThrough,
    ...(re.overlapsShown ? {} : { overlapsShown: false }),
    ...(re.scanHidden ? { scanHidden: true } : {}),
    ...(re.bodiesHidden ? { bodiesHidden: true } : {}),
    elementsShown: re.elementsShown,
    ...(steps ? { stepFiles: STEP_MEMBER } : {}),
  }
}

/** The STEP files a part's member holds, by key — none where the part
 *  names none, or the archive lacks it: an Import whose file is missing
 *  fails by itself in the build, and the rest of the project opens. */
function stepFilesOf(p: ReversePart | undefined, ctx: RestoreContext | undefined): Record<string, string> {
  const bytes = p?.stepFiles !== undefined ? ctx?.members.get(p.stepFiles) : undefined
  if (!bytes) return {}
  let parsed: unknown
  try {
    parsed = JSON.parse(strFromU8(bytes))
  } catch {
    invalid('reverse.stepFiles')
  }
  const files = object(parsed, 'reverse.stepFiles')
  for (const text of Object.values(files)) if (typeof text !== 'string') invalid('reverse.stepFiles')
  return files as Record<string, string>
}

/** How see-through the scan and the bodies were, from a project saved
 *  with the two switches or with the one key before them. */
function seeThroughOf(p: ReversePart): { scanSeeThrough: boolean | null; bodiesSeeThrough: boolean } {
  if (p.bodiesSeeThrough !== undefined || p.scanSeeThrough !== undefined) {
    return { scanSeeThrough: p.scanSeeThrough ?? null, bodiesSeeThrough: p.bodiesSeeThrough ?? false }
  }
  return p.bodyOpaque === false ? { scanSeeThrough: false, bodiesSeeThrough: true } : { scanSeeThrough: null, bodiesSeeThrough: false }
}

/** A feature from a part written before `version`, as this build reads
 *  it. Before 2 the kernel spread a circular pattern's step as pitch ×
 *  count: an open one becomes its span, step·(count−1)/count, so the
 *  copies stand where they stood — an expression driving it too. */
export function migrateFeature(f: Feature, version: number): Feature {
  if (version >= 2 || f.kind !== 'pattern' || f.mode !== 'circular' || fullTurn(f.step) || !(f.count >= 2)) return f
  const n = Math.round(f.count)
  const step = (f.step * (n - 1)) / n
  const expr = f.exprs?.step
  if (expr === undefined) return { ...f, step }
  const count = f.exprs?.count ?? String(n)
  return { ...f, step, exprs: { ...f.exprs, step: `(${expr}) * ((${count}) - 1) / (${count})` } }
}

/** The body fields a feature names bodies by, at any depth but a
 *  sketch's own drawing. */
const BODY_KEYS = new Set(['body', 'tool', 'target'])

/** `value` with every body field naming `from` naming `to` instead. */
function renameBody<T>(value: T, from: number, to: number): T {
  if (Array.isArray(value)) return value.map((v) => renameBody(v, from, to)) as T
  if (typeof value !== 'object' || value === null || ArrayBuffer.isView(value)) return value
  return Object.fromEntries(
    Object.entries(value).map(([k, v]) => {
      if (k === 'sketch') return [k, v]
      if (BODY_KEYS.has(k) && v === from) return [k, to]
      if (k === 'bodies' && Array.isArray(v)) return [k, v.map((b) => (b === from ? to : b))]
      return [k, renameBody(v, from, to)]
    }),
  ) as T
}

/** The feature list from a part written before `version`, as this build
 *  reads it: each feature by migrateFeature, and — before 3 — what came
 *  after a mirror not joined pointed at its copy by its source's id, the
 *  copy having taken it; it now names the copy by the mirror's id, and
 *  the source stands beside it. */
export function migrateFeatures(features: readonly Feature[], version: number): Feature[] {
  let out = features.map((f) => migrateFeature(f, version))
  if (version >= 3) return out
  for (let i = 0; i < out.length; i++) {
    const m = out[i]
    if (m.kind !== 'mirror' || m.join) continue
    out = [...out.slice(0, i + 1), ...out.slice(i + 1).map((f) => renameBody(f, m.body, m.id))]
  }
  return out
}

/** The features as the store holds them, split at the rollback bar. */
function reversePartState(p: ReversePart | undefined, ctx?: RestoreContext) {
  if (!p) return null
  const version = p.version ?? 1
  const all = migrateFeatures(p.features.map(featureFromJson), version)
  const at = p.rolledTo === undefined ? all.length : Math.min(all.length, Math.max(0, p.rolledTo))
  const parameters = p.parameters ?? []
  return {
    features: all.slice(0, at),
    rolledBack: all.slice(at),
    nextFeatureId: p.nextFeatureId,
    nextOfKind: p.nextOfKind,
    parameters,
    nextParameterId: p.nextParameterId ?? parameters.reduce((m, q) => Math.max(m, q.id + 1), 1),
    parameterTable: evaluateParameters(parameters),
    bodyStyles: Object.fromEntries(Object.entries(p.bodyStyles ?? {}).map(([id, st]) => [Number(id), st])) as BodyStyles,
    hiddenBodies: p.hiddenBodies ?? [],
    // Old files recorded the hidden inputs but did not record their eyes before
    // sewing. Preserve the saved display and use the normal visible default on release.
    sewInputVisibility: p.sewInputVisibility ?? Object.fromEntries([...sewnInputs(all)].map(id => [id, true])),
    bodyFolders: p.bodyFolders ?? [],
    ...seeThroughOf(p),
    overlapsShown: p.overlapsShown ?? true,
    scanHidden: p.scanHidden === true,
    bodiesHidden: p.bodiesHidden === true,
    elementsShown: p.elementsShown,
    stepFiles: stepFilesOf(p, ctx),
  }
}

/** The features onto a loaded scan — or none, for a project without them.
 *  The bodies follow: the build runs once the kernel is up, which the
 *  store's build version asks for. */
export function applyReversePart(p: ReversePart | undefined, ctx?: RestoreContext): void {
  const prepared = reversePartState(p, ctx)
  useReverse.getState().reset()
  if (prepared) useReverse.setState((s) => ({ ...prepared, buildVersion: s.buildVersion + 1 }))
}

// hiddenBodies is saved (collect) and so watched: a body hidden or shown is
// an unsaved change and a recovery checkpoint, as a sketch's eye is.
const PERSISTED = ['features', 'rolledBack', 'nextFeatureId', 'nextOfKind', 'parameters', 'nextParameterId', 'bodyStyles', 'bodyFolders', 'scanSeeThrough', 'bodiesSeeThrough', 'overlapsShown', 'elementsShown', 'stepFiles', 'hiddenBodies', 'sewInputVisibility', 'scanHidden', 'bodiesHidden'] as const
const DRAFTS = ['sketchDraft', 'extrudeDraft', 'revolveDraft', 'featureDraft'] as const

/** What of an open sketch goes into the file: a click that only selects
 *  or picks a tool changes none of it, and is no unsaved change. */
function sketchSaved(d: ReturnType<typeof useReverse.getState>['sketchDraft']): readonly unknown[] {
  return d ? [d.sketch, d.name, d.plane, d.frame, d.exprs, d.image, d.featureId] : []
}

/** Work open in a box that the file does not take as it stands: the boxes
 *  other than Sketch, Extrude and Revolve (a round, a surface, a trim…),
 *  and an Extrude or Revolve box not ready. Save asks to finish them. */
function reverseOpenWork(): { name: string; finish?: () => boolean }[] {
  const r = useReverse.getState()
  const open: { name: string; finish?: () => boolean }[] = []
  if (!r.playback) for (const left of documentWithOpenWork(r).left) open.push({ name: left })
  const d = r.featureDraft
  if (d) {
    const label = KIND_LABELS[d.kind as keyof typeof KIND_LABELS] ?? 'feature'
    open.push({ name: `the ${label} box`, finish: () => useReverse.getState().commitFeature() !== null })
  }
  return open
}

export const reverseSection: ProjectSection<ReversePart> = {
  key: 'reverse',
  collect: (ctx) => collectReversePart(ctx),
  members: (value) => (value.stepFiles !== undefined ? [value.stepFiles] : []),
  prepare(value, ctx) {
    const part = value === undefined ? undefined : validateReversePart(value)
    const prepared = reversePartState(part, ctx)
    return () => {
      useReverse.getState().reset()
      if (prepared) useReverse.setState((s) => ({ ...prepared, buildVersion: s.buildVersion + 1 }))
    }
  },
  // Features or parameters are work; a part written only for its feature
  // counter (every feature deleted) is not, on its own.
  hasContent: (value) => value.features.length > 0 || (value.parameters?.length ?? 0) > 0,
  holdsWork: () => useReverse.getState().features.length > 0 || useReverse.getState().parameters.length > 0,
  holds: () => ({ features: useReverse.getState().features.length, parameters: useReverse.getState().parameters.length }),
  // An open sketch, extrude or revolve is saved as it stands (collect), so
  // only what the file cannot take is unfinished work.
  hasDraft: () => reverseOpenWork().length > 0,
  openWork: reverseOpenWork,
  saveSays: () => reverseOpenWork().map((w) => `${w.name[0].toUpperCase()}${w.name.slice(1)} is still open and is not in the file.`),
  watch(changed, draft) {
    return useReverse.subscribe((s, prev) => {
      const now = sketchSaved(s.sketchDraft), was = sketchSaved(prev.sketchDraft)
      const sketchChanged = now.length !== was.length || now.some((v, i) => v !== was[i])
      if (PERSISTED.some((k) => s[k] !== prev[k]) || sketchChanged || s.extrudeDraft !== prev.extrudeDraft || s.revolveDraft !== prev.revolveDraft) changed()
      if (DRAFTS.some((k) => s[k] !== prev[k])) draft()
    })
  },
}
