// SPDX-License-Identifier: AGPL-3.0-only
// The ways measurements leave the tool as geometry: the created elements as
// analytic STEP, and the scan itself as a mesh (STL or 3MF) or a point cloud
// in the pose it is shown in.
import type { RefObject } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { drawnFit } from '../core/elements/assumed'
import type { StepSection, StepStyle } from '../core/exportStep'
import { buildMeshFile, type MeshFormat } from '../core/exportMesh'
import { MAP_Z_TO_Y, mapPoints, MODEL_PRIMITIVE_KINDS, type ModelExportFile, type ModelExportLine, type ModelExportPrimitive, pointsAsc } from '../core/exportModel'
import type { CloudFormat } from '../core/exportPointCloud'
import { rigidApplyToPoints } from '../core/deviation/rigid'
import { computeVertexNormals } from '../core/geometry/normals'
import { liftFlatFit } from '../core/section/lift'
import { shadowRegions } from '../core/section/shadow'
import type { PrismInput } from '../core/stepBrep'
import { documentStem, fileSafe } from '../core/project/manifest'
import { useDocument } from '../state/documentStore'
import { isExtruded } from '../state/sectionModel'
import { useStore, type Section } from '../state/store'
import { useDeviation } from '../state/deviationStore'
import { sectionElementsOf, useFlat } from '../state/flatStore'
import type { SceneManager } from '../viewer/SceneManager'

/** Hand a built file to the browser. The link goes into the document for the
 *  length of the click — WebKit ignores `download` on an anchor that was never
 *  in the page — and the object URL outlives it by long enough for the
 *  download to start, then goes. */
export const saveFile = (name: string, blob: Blob) => {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.style.display = 'none'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** The stem every export is built on: the project's name, else the project
 *  file it was opened from or saved to, else the scan's without its
 *  extension, else `fallback`. Before 1.3.74 an unnamed project opened from
 *  `part.scanruler` exported under its scan's name while its title bar read
 *  "part". */
export const exportStem = (fallback = 'scan'): string => {
  const s = useStore.getState()
  const named = s.projectName ? fileSafe(s.projectName) : ''
  if (named !== '') return named
  const file = documentStem(useDocument.getState().name)
  if (file !== '') return file
  return s.fileName ? s.fileName.replace(/\.[^.]+$/, '') : fallback
}

/** Lazy export modules can fail to load (for example after a deployment).
 *  Keep the session usable and report the failure through the normal UI. */
export async function runExport(job: () => Promise<void>): Promise<void> {
  try { await job() }
  catch (error) {
    useStore.getState().setError(`Export failed — ${error instanceof Error ? error.message : String(error)}`)
  }
}

/** Every section with something measured on its sheet, the elements stood
 *  up in the part under the section's name — what the STEP export writes
 *  beside the 3D elements — and every extruded shadow's blocks. Hidden ones
 *  come too, as hidden 3D elements do: hiding is a way of looking, not a
 *  way of unmeasuring. */
const sectionStepGroups = (): StepSection[] => {
  const flat = useFlat.getState()
  return useStore
    .getState()
    .sections.map((sec) => ({
      name: sec.name,
      elements: sectionElementsOf(flat, sec.id)
        .filter((el) => el.fit)
        .map((el) => ({ name: el.name, fit: liftFlatFit(sec.frame, el.fit!) })),
      prisms: sectionPrisms(sec),
    }))
    .filter((group) => group.elements.length > 0 || group.prisms.length > 0)
}

/** An extruded shadow as blocks, one per outer loop with its holes, standing
 *  through the part's thickness along the plane's normal. None for anything
 *  else. */
export function sectionPrisms(sec: Section): PrismInput[] {
  const sh = sec.cut?.shadow
  if (!isExtruded(sec) || !sh) return []
  return shadowRegions(sh).map(({ outer, holes }) => ({
    frame: sh.frame,
    outer: outer.pieces,
    holes: holes.map((h) => h.pieces),
    from: sh.extent.min,
    to: sh.extent.max,
  }))
}

/** A file an export built, before anyone saves it: what the panel's button
 *  hands the browser to download, and what a command hands back as bytes. */
export interface BuiltFile {
  name: string
  mimeType: string
  bytes: Uint8Array
  /** What the status line says once it is out. */
  status: string
}

export const textBytes = (text: string) => new TextEncoder().encode(text)

/** Save a built file the way every export button does, and say so. */
export const saveBuilt = (file: BuiltFile | null) => {
  if (!file) return
  saveFile(file.name, new Blob([file.bytes as BlobPart], { type: file.mimeType }))
  useStore.getState().setStatus(file.status)
}

/** Whether the elements' STEP file would hold anything in that style: a
 *  fitted element, something measured on a section's sheet in 2D Measure, or,
 *  as solids, a section's extruded shadow. Every Export-elements key asks
 *  this — the measuring panel's, the ribbon's and the app menu's — so they
 *  agree on when there is nothing to write (1.3.72; before, only the panel had
 *  the key). */
export function elementsStepHasContent(
  style: StepStyle,
  { elements, sections }: { elements: readonly { fit?: unknown }[]; sections: readonly Section[] },
  flat: Parameters<typeof sectionElementsOf>[0],
): boolean {
  if (elements.some((e) => e.fit)) return true
  if (sections.some((sec) => sectionElementsOf(flat, sec.id).some((el) => el.fit))) return true
  return style === 'solids' && sections.some((sec) => isExtruded(sec) && !!sec.cut?.shadow)
}

/** The same, live, for a key's disabled state. */
export function useElementsStepReady(style: StepStyle): boolean {
  const store = useStore(useShallow((s) => ({ elements: s.elements, sections: s.sections })))
  const flat = useFlat(useShallow((f) => ({ subject: f.subject, elements: f.elements, sheets: f.sheets })))
  return elementsStepHasContent(style, store, flat)
}

/** The created elements as analytic STEP geometry — and with them, in a
 *  group per section, what was measured on the sections. Null with nothing
 *  to export. */
export async function buildElementsStep(): Promise<BuiltFile | null> {
  const store = useStore.getState()
  const els = store.elements.filter((e) => e.fit)
  const groups = sectionStepGroups()
  const onSections = groups.reduce((n, g) => n + g.elements.length, 0)
  const blocks = groups.reduce((n, g) => n + (g.prisms?.length ?? 0), 0)
  if (els.length === 0 && onSections === 0 && (blocks === 0 || store.stepStyle !== 'solids')) return null
  const assumed = els.filter((e) => e.assumed !== undefined).length
  const name = `${exportStem()}-elements.step`
  const { buildStepFile } = await import('../core/exportStep')
  const text = buildStepFile(
    // What is exported is what is on screen, extensions and all — with the
    // assumed diameter swapped in wherever the user gave one.
    els.map((e) => ({
      name: e.name,
      fit: drawnFit(e.fit!, e.assumed, e.extend),
    })),
    store.fileName ?? 'scan',
    new Date().toISOString().slice(0, 19),
    store.stepStyle,
    groups,
  )
  const what: string[] = []
  if (els.length) what.push(`${els.length} element${els.length === 1 ? '' : 's'}`)
  if (onSections) {
    const measured = groups.filter((g) => g.elements.length > 0)
    const where = measured.length === 1 ? measured[0].name : `${measured.length} sections`
    what.push(`${onSections} on ${where}`)
  }
  if (blocks && store.stepStyle === 'solids') what.push(`${blocks} extruded shadow${blocks === 1 ? '' : 's'}`)
  return {
    name,
    mimeType: 'model/step',
    bytes: textBytes(text),
    status: `${what.join(' and ')} exported to ${name} as ${
      store.stepStyle === 'solids' ? 'solids and faces' : 'construction surfaces'
    }${assumed ? ` — ${assumed} at ${assumed === 1 ? 'its' : 'their'} assumed Ø` : ''}.`,
  }
}

/** The fitted primitives Export Model writes with the CAD model, as
 *  QUICKSURFACE writes the primitives it extracted: every shown plane as a
 *  bounded face, every shown cylinder, cone, sphere and torus as a closed
 *  solid — at the extents drawn, with an assumed diameter where one was
 *  given — each a STEP file of its own. Points, lines and circles are
 *  measurements, not model: those stay Export Elements'. */
export async function buildModelPrimitives(): Promise<ModelExportPrimitive[]> {
  const store = useStore.getState()
  if (store.elementsHidden) return []
  const els = store.elements.filter((e) => e.visible && e.fit && MODEL_PRIMITIVE_KINDS.has(e.fit.kind))
  if (els.length === 0) return []
  const { buildStepFile } = await import('../core/exportStep')
  const stamp = new Date().toISOString().slice(0, 19)
  return els.map((e) => ({
    id: e.id,
    name: e.name,
    color: e.color,
    step: buildStepFile([{ name: e.name, fit: drawnFit(e.fit!, e.assumed, e.extend) }], store.fileName ?? 'scan', stamp, 'solids'),
  }))
}

/** The visible fitted lines as Export Model's IGES writes them: each the
 *  stretch that is drawn, end to end. */
export function buildModelLines(): ModelExportLine[] {
  const store = useStore.getState()
  if (store.elementsHidden) return []
  return store.elements.flatMap((e) => {
    if (!e.visible || e.fit?.kind !== 'line' || !(e.fit.length > 0)) return []
    const { center: c, dir: d, length } = e.fit
    const h = length / 2
    return [{ name: e.name, a: [c[0] - d[0] * h, c[1] - d[1] * h, c[2] - d[2] * h], b: [c[0] + d[0] * h, c[1] + d[1] * h, c[2] + d[2] * h] } satisfies ModelExportLine]
  })
}

/** Hand the created elements over as analytic STEP geometry. */
export const exportElementsStep = () => runExport(async () => saveBuilt(await buildElementsStep()))

/** The ribbon's and the app menu's Elements as STEP: the form is chosen with
 *  the command, and remembered as the panel's STEP form is. */
export const exportElementsStepAs = (style: StepStyle) => {
  useStore.getState().setStepStyle(style)
  return exportElementsStep()
}

/** The scan as a mesh file — an STL or a 3MF — in the pose it is being
 *  shown in. Null with no scan on the viewport.
 *
 *  A 3-2-1 or typed-in alignment is already baked into the vertices, so it
 *  comes along for free. The deviation workspace's best fit is not: it rides
 *  on the scan's group matrix so the fit can be watched and undone, and it
 *  has to be applied on the way out. Either way what lands on disk is the
 *  part where the user can see it. A 3MF keeps the scan's own colours, a
 *  textured scan's. `shownOnly` leaves out the triangles hidden on the
 *  viewport (Export Visible); otherwise every triangle is written. */
export function buildScanMesh(scene: SceneManager | null, format: MeshFormat, shownOnly = false): BuiltFile | null {
  const store = useStore.getState()
  const geometry = scene?.scanGeometry()
  if (!scene || !geometry || !store.fileName) return null
  const positions = geometry.getAttribute('position')?.array as Float32Array | undefined
  if (!positions) return null
  // The whole scan: triangles hidden by Hide Selected / Isolate are still
  // the scan's (Export Visible is the command that leaves them out).
  const index = (shownOnly ? geometry.getIndex() : scene.scanWholeIndex())?.array as Uint32Array | Uint16Array | undefined
  const colors = geometry.getAttribute('surface')?.array as Uint8Array | undefined
  const align = useDeviation.getState().align
  const moved = align !== null || store.appliedAlignment !== null
  const stem = exportStem()
  const file = buildMeshFile(
    format,
    [{ name: stem, positions, indices: index ?? null, colors: colors ?? null }],
    align?.transform ?? null,
    `Quick Scan scan export - ${stem}`,
  )
  if (!file) return null
  // Never the name it came in under, however little has happened to it: the
  // export lands in the same folder the scan was picked from, and silently
  // shadowing the original there is not a thing a measuring tool should do.
  const name = `${stem}-${moved ? 'aligned' : 'export'}.${file.extension}`
  return {
    name,
    mimeType: file.mimeType,
    bytes: file.bytes,
    status: `Scan exported to ${name} — ${file.triangles.toLocaleString('en-US')} triangles${
      moved ? ', in its aligned position' : ''
    }.`,
  }
}

/** Hand the scan back as a mesh file in the pose it is being shown in. */
export const exportScanMesh = (sceneRef: RefObject<SceneManager | null>, format: MeshFormat) =>
  runExport(async () => saveBuilt(buildScanMesh(sceneRef.current, format)))

/** Scan Data › Export Visible: the scan as it is shown — triangles hidden by
 *  Hide Selected / Isolate are already out of the drawn index, so they stay
 *  out of the file — as an STL. With the scan itself hidden there is nothing
 *  visible to write, and the status line says so instead of saving. */
export const exportVisibleScan = (sceneRef: RefObject<SceneManager | null>) =>
  runExport(async () => {
    const scene = sceneRef.current
    if (scene && !scene.scanShown()) {
      useStore.getState().setStatus('Nothing to export — the scan is hidden. Show it, then Export Visible.')
      return
    }
    saveBuilt(buildScanMesh(scene, 'stl', true))
  })

/** The scan as a point cloud — every vertex with its normal, in the pose it
 *  is being shown in, as a binary PLY or an XYZ text file — for the
 *  reverse-engineering tools that model over points rather than triangles.
 *  The pose comes along the way it does for the mesh: a datum alignment is in
 *  the vertices already, the deviation best fit is applied on the way out.
 *  The normals are the scan's own, oriented out of the part when it was
 *  loaded. Null with no scan on the viewport. */
export async function buildScanPointCloud(scene: SceneManager | null, format: CloudFormat): Promise<BuiltFile | null> {
  const { buildPointCloudPly, buildPointCloudXyz } = await import('../core/exportPointCloud')
  // Geometry can be transformed in place; read it and its alignment together
  // after loading the writer, with no async gap before serialization.
  const store = useStore.getState()
  const geometry = scene?.scanGeometry()
  if (!scene || !geometry || !store.fileName) return null
  const drawn = geometry.getAttribute('position')?.array as Float32Array | undefined
  if (!drawn) return null
  const index = geometry.getIndex()?.array as Uint32Array | Uint16Array | undefined
  const onMesh = geometry.getAttribute('normal')?.array as Float32Array | undefined
  const drawnNormals =
    onMesh ??
    (index ? computeVertexNormals(drawn, index instanceof Uint32Array ? index : Uint32Array.from(index)) : null)
  // The scan's own vertices only: past them the render arrays carry the
  // copies its sharp edges were split into for shading (see
  // core/geometry/crease.ts), and a cloud wants each point once.
  const own = scene.scanVertexCount() * 3
  const positions = drawn.subarray(0, own)
  const normals = drawnNormals ? drawnNormals.subarray(0, own) : null
  const align = useDeviation.getState().align
  const moved = align !== null || store.appliedAlignment !== null
  const stem = exportStem()
  const name = `${stem}-${moved ? 'aligned' : 'export'}.${format}`
  const transform = align?.transform ?? null
  const bytes =
    format === 'ply'
      ? new Uint8Array(buildPointCloudPly(positions, normals, transform, `Quick Scan point cloud - ${stem}`))
      : textBytes(buildPointCloudXyz(positions, normals, transform))
  const points = positions.length / 3
  return {
    name,
    mimeType: format === 'ply' ? 'application/octet-stream' : 'text/plain',
    bytes,
    status: `Point cloud exported to ${name} — ${points.toLocaleString('en-US')} points${
      normals ? ' with normals' : ''
    }${moved ? ', in its aligned position' : ''}.`,
  }
}

/** Export Model › Scan or Sketch points: the scan's own vertices, a line
 *  each as `x,y,z` — the ASC QUICKSURFACE writes — in the pose the scan is
 *  shown in. Null with no scan on the viewport. */
export function buildScanAsc(scene: SceneManager | null, mapZToY: boolean): ModelExportFile | null {
  const store = useStore.getState()
  const geometry = scene?.scanGeometry()
  if (!scene || !geometry || !store.fileName) return null
  const drawn = geometry.getAttribute('position')?.array as Float32Array | undefined
  if (!drawn) return null
  let xyz = drawn.subarray(0, scene.scanVertexCount() * 3)
  if (xyz.length === 0) return null
  const align = useDeviation.getState().align
  if (align) {
    xyz = new Float32Array(xyz)
    rigidApplyToPoints(align.transform, xyz)
  }
  if (mapZToY) xyz = mapPoints(xyz, MAP_Z_TO_Y)
  const points = xyz.length / 3
  return { mimeType: 'text/plain', bytes: textBytes(pointsAsc(xyz)), what: `${points.toLocaleString('en-US')} scan point${points === 1 ? '' : 's'}` }
}

/** Hand the scan back as a point cloud. */
export const exportScanPointCloud = (sceneRef: RefObject<SceneManager | null>, format: CloudFormat) =>
  runExport(async () => saveBuilt(await buildScanPointCloud(sceneRef.current, format)))
