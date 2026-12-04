// SPDX-License-Identifier: AGPL-3.0-only
// File › Export Model for the CAD tools: the model as it stands written in
// the format the window asked for (src/core/exportModel). The rule is
// QUICKSURFACE's: what is written is what is visible of the CAD model — the
// solids and surfaces, or for the kinds that say so the sketches, the
// freeform cages, the sketch points — and never the scan's mesh.
//
//   STEP    the kernel's file under the protocol asked for, each body a part;
//           and with the bodies, here and in IGES and STL, the fitted
//           primitives the app lists — QUICKSURFACE writes the primitives
//           it extracted with its solids and surfaces — less any a body
//           already stands for (an Extract of that element)
//   IGES    that STEP file's faces as trimmed surfaces (exchange/stepToIges),
//           and beside them the visible sketches' curves and the fitted
//           lines, which QUICKSURFACE's IGES carries and its STEP does not
//   STL     the bodies cut to the tolerance, one binary file
//   DXF     the visible sketches, each in its own plane (sketchExport)
//   OBJ     the visible freeform surfaces' cages as quads (freeform/cageIO)
//   ASC     the visible sketches' points; with none, null — the app then
//           writes the scan's
import { MAP_Z_TO_Y, mapPoints, type ModelExportFile, type ModelExportRequest, pointsAsc, stepHeaderNamed, stepProtocolOf, writesBodies } from '../../../src/core/exportModel'
import { buildMeshFile } from '../../../src/core/exportMesh'
import { exportStem } from '../../../src/app/exports'
import { stepToIges } from '../core/exchange/stepToIges'
import { bodyMaker, type Feature, type FreeformFeature, type SketchFeature } from '../core/features'
import type { Cage } from '../core/freeform/cage'
import { writeQuadObj } from '../core/freeform/cageIO'
import { sketchCurves3d, sketchesToDxf, sketchPoints3d } from '../core/sketchExport'
import { useReverse } from '../state/reStore'
import type { ReverseSession } from './reSession'

const text = (s: string) => new TextEncoder().encode(s)
const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`

/** The features that are built and shown: not suppressed, not below the
 *  rollback bar (those are out of `features`), and with the eye open. */
function shown<T extends Feature>(features: readonly Feature[], kind: T['kind'], bodyShown: (featureId: number) => boolean | undefined): T[] {
  return features.filter((f): f is T => f.kind === kind && !f.suppressed && (bodyShown(f.id) ?? (f as { visible?: boolean }).visible !== false))
}

/** Several cages as one, the later ones' vertices counted on. */
function mergeCages(cages: readonly Cage[]): Cage {
  const total = cages.reduce((n, c) => n + c.positions.length, 0)
  const positions = new Float64Array(total)
  const faces: number[][] = []
  const creases: [number, number][] = []
  let at = 0
  for (const c of cages) {
    positions.set(c.positions, at)
    const base = at / 3
    for (const f of c.faces) faces.push(f.map((v) => v + base))
    for (const [a, b] of c.creases) creases.push([a + base, b + base])
    at += c.positions.length
  }
  return { positions, faces, creases }
}

/** The model written as asked, or null with nothing of that kind to write.
 *  A visible body that is neither a closed solid nor a surface — a solid a
 *  feature left open — is not written; the file's note says how many. */
export async function buildModelExport(session: ReverseSession, request: ModelExportRequest): Promise<ModelExportFile | null> {
  const file = await writeModel(session, request)
  if (!file || !writesBodies(request.format)) return file
  const open = useReverse.getState().bodies.filter((b) => b.visible && !b.closed && !b.surface).length
  if (open === 0) return file
  const left = `${count(open, 'body that is not closed', 'bodies that are not closed')} left out: close ${open === 1 ? 'it' : 'them'}, or make ${open === 1 ? 'it a surface' : 'them surfaces'}, to export ${open === 1 ? 'it' : 'them'}.`
  return { ...file, note: file.note ? `${file.note} ${left}` : left }
}

async function writeModel(session: ReverseSession, request: ModelExportRequest): Promise<ModelExportFile | null> {
  const re = useReverse.getState()
  const matrix = request.mapZToY ? MAP_Z_TO_Y : undefined
  const bodies = re.bodies.filter((b) => b.visible && (b.closed || b.surface))
  const ids = bodies.map((b) => b.id)
  // A primitive an Extract made a body of is that body: not written twice.
  const extracted = new Set(re.features.flatMap((f) => (f.kind === 'extract' && !f.suppressed && f.element !== undefined ? [f.element] : [])))
  const primitives = (request.primitives ?? []).filter((p) => !extracted.has(p.id))
  const extras = primitives.map((p) => ({ name: p.name, ...(p.color ? { color: p.color } : {}), step: p.step }))
  const bodyWords = () => {
    const solids = bodies.filter((b) => !b.surface).length
    const sheets = bodies.length - solids
    return [solids ? count(solids, 'solid') : '', sheets ? count(sheets, 'surface') : '', primitives.length ? count(primitives.length, 'fitted primitive') : ''].filter(Boolean).join(' and ')
  }
  // Primitives alone — nothing built in the CAD tools yet — still need the
  // kernel that writes them.
  const kernel = async () => {
    if (!session.client() && primitives.length > 0) await session.startKernel()
    return session.client()
  }
  const protocol = stepProtocolOf(request.format)

  // The sketches that are shown, each where it lies; one being drawn is
  // written as it stands, in place of its saved self.
  const inSpace = (f: Pick<SketchFeature, 'name' | 'frame' | 'sketch'>) => ({ name: f.name, frame: f.frame, entities: f.sketch.entities, ...(f.sketch.referenceChains ? { referenceChains: f.sketch.referenceChains } : {}) })
  const sketches = shown<SketchFeature>(re.features, 'sketch', () => undefined)
  const sketchesListed = () => {
    const draft = re.sketchDraft && !re.sketchDraft.placing ? re.sketchDraft : null
    return [...sketches.filter((f) => f.id !== draft?.featureId).map(inSpace), ...(draft ? [inSpace(draft)] : [])]
  }

  if (protocol) {
    if ((ids.length === 0 && primitives.length === 0) || !(await kernel())) return null
    const step = await session.stepFile(ids, false, protocol !== 'AP214' ? protocol : undefined, matrix, extras)
    return { mimeType: 'model/step', bytes: text(stepHeaderNamed(step.text)), what: `${bodyWords()} as STEP ${protocol}` }
  }

  if (request.format === 'iges' || request.format === 'igs') {
    const turned = (p: readonly number[]): [number, number, number] => (matrix ? (Array.from(mapPoints(Float64Array.from(p), matrix)) as [number, number, number]) : [p[0], p[1], p[2]])
    const sketchCurves = sketchCurves3d(sketchesListed(), matrix)
    const lines = (request.lines ?? []).map((l) => ({ kind: 'line' as const, a: turned(l.a), b: turned(l.b) }))
    const curves = [...sketchCurves, ...lines]
    const withBodies = ids.length > 0 || primitives.length > 0
    if (!withBodies && curves.length === 0) return null
    if (withBodies && !(await kernel())) return null
    const step = withBodies ? (await session.stepFile(ids, false, undefined, matrix, extras)).text : ''
    const stem = exportStem('model')
    const made = stepToIges(step, { product: stem, fileName: `${stem}.${request.format}`, curves })
    if (withBodies && made.faces === 0) throw new Error('none of the model’s faces could be written as IGES.')
    const left = Object.entries(made.skipped)
    const curveWords = [sketchCurves.length ? count(sketchCurves.length, 'sketch curve') : '', lines.length ? count(lines.length, 'fitted line') : ''].filter(Boolean)
    return {
      mimeType: 'model/iges',
      bytes: text(made.iges),
      what: [...(withBodies ? [`${bodyWords()} as IGES (${count(made.faces, 'trimmed surface')})`] : []), ...curveWords].join(' and ') + (withBodies ? '' : ' as IGES'),
      ...(left.length > 0 ? { note: `${count(left.reduce((n, [, k]) => n + k, 0), 'face')} left out: ${left.map(([why, k]) => `${k} with ${why}`).join('; ')}.` } : {}),
    }
  }

  if (request.format === 'stl') {
    if (ids.length === 0 && primitives.length === 0) return null
    const client = await kernel()
    if (!client) return null
    const meshes = await client.referenceMeshes(ids, request.tolerance, true, false, extras)
    const parts = meshes.map((m, i) => ({ name: bodies[i]?.name ?? primitives[i - bodies.length]?.name ?? `Body ${i + 1}`, positions: matrix ? mapPoints(m.positions, matrix) : m.positions, indices: m.indices }))
    const file = buildMeshFile('stl', parts, null, 'Quick Scan - CAD model')
    if (!file) return null
    return { mimeType: file.mimeType, bytes: file.bytes, what: `${bodyWords()} as a binary STL of ${count(file.triangles, 'triangle')}` }
  }

  const bodyShown = (featureId: number): boolean | undefined => {
    const made = re.bodies.filter((b) => bodyMaker(b.id) === featureId)
    return made.length > 0 ? made.some((b) => b.visible) : undefined
  }

  if (request.format === 'obj') {
    const freeforms = shown<FreeformFeature>(re.features, 'freeform', bodyShown)
    if (freeforms.length === 0) return null
    const cage = mergeCages(
      freeforms.map((f) => {
        const positions = Float64Array.from(f.positions)
        return { positions: matrix ? mapPoints(positions, matrix) : positions, faces: f.faces, creases: f.creases }
      }),
    )
    return { mimeType: 'model/obj', bytes: text(writeQuadObj(cage, 'Quick Scan freeform surfaces as quads')), what: `${count(freeforms.length, 'freeform surface')} as ${count(cage.faces.length, 'quad face', 'faces')}` }
  }

  if (request.format === 'dxf') {
    const dxf = sketchesToDxf(sketchesListed(), matrix)
    if (dxf === null) return null
    return { mimeType: 'application/dxf', bytes: text(dxf.text), what: `${count(dxf.sketches, 'sketch', 'sketches')} as DXF (${count(dxf.entities, 'curve')})` }
  }
  if (request.format === 'asc') {
    // "Scan or Sketch points": the reference writes the scan's vertices and
    // then the visible sketches' slice points, where they lie in the part
    // (its p12 file: 93,940 vertices, then the sketch's 36). The scan's are
    // the app's to write, before these; a sketch being drawn is written as
    // it stands, in place of its saved self.
    const points = sketchPoints3d(sketchesListed())
    if (points.length === 0) return null
    const xyz = Float64Array.from(points.flat())
    return { mimeType: 'text/plain', bytes: text(pointsAsc(matrix ? mapPoints(xyz, matrix) : xyz)), what: `${count(points.length, 'sketch point')}` }
  }
  return null
}
