// SPDX-License-Identifier: AGPL-3.0-only
// The app on screen: the session (app/session.ts) made once and drawn — the
// top bar, the panel of the workspace that is up, the 3D viewport, the 2D
// sheet, the legends and the prompts on the stage. The workspaces' verbs are
// the session's, and an agent's commands are handed the same session, so a
// button and a command run the same code. What stays here needs the page:
// clicks routed to whichever editor is open, the image on the 2D sheet and
// its edges, project files, each plugin's hook (called in the same order
// every render) and the agent connection.

import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { useProjectHistory } from './app/useProjectHistory'
import { useDocumentOrder } from './state/documentOrderStore'
import { clearHistory, historyAction } from './state/historyStore'
import { MeshWorkerClient } from './core/workerClient'
import { creaseSetting, type CreaseSetting } from './core/geometry/crease'
import { buildSummary } from './core/summary'
import { packHidden } from './core/hiddenTriangles'
import { IMAGE_ACCEPT, REFERENCE_ACCEPT, isIgesFile } from './core/formats'
import { EdgeClient } from './core/flat/edgeClient'
import { EDGE_MIN_FEATURE_MM } from './core/flat/edges'
import { chainCount, type EdgeChains } from './core/flat/edges'
import { EdgeIndex } from './core/flat/snap'
import { buildFlatReport, scaleLine, titleLine } from './core/flat/report'
import type { FlatDrawingInput } from './core/flat/drawing'
import type { Vec2 } from './core/flat/types'
import {
  canCutAlong,
  offsetThrough,
  turnAxis,
  type CutAxis,
  type WorldAxis,
} from './core/section/frame'
import { chainBounds, projectCut } from './core/section/slice'
import { shadowFlatFits } from './core/section/shadow'
import { elementKindInfo } from './core/elements/kinds'
import { openWorkOf } from './app/openWork'
import { edgeRunAnswer, type EdgeRun } from './app/edgeRun'
import { creationMethod, pathStation, takesSurface } from './core/elements/construct'
import { defaultExtractExtension, extensionOf, fitWindow, isExtendable, sideValue } from './core/elements/extend'
import { roleOf } from './core/elements/refs'
import { type AutoChoice, autoConstrainFit, canConstrain, constrainFit, constraintLabel, pointsBeyond, canHoldCoincidentAxis } from './core/elements/constrain'
import { useExtract } from './state/extractStore'
import { evaluateDimensions } from './core/dimensions'
import { attachSurfaceScene, forgetSurface, surfaceSource } from './app/surfaces'
import type { ElementKind, FitData, PointFit, SigmaPreset, Vec3 } from './core/types'
import {
  blockedRefs,
  sectionDraftReady,
  useStore,
  type SelectMode,
} from './state/store'
import { dimensionRefsOf, isShadow } from './state/sectionModel'
import type { GripSide, SceneManager, PickHit } from './viewer/SceneManager'
import { isCoreSide } from './viewer/extendGrips'
import { schemeById } from './viewer/navSchemes'
import { sceneTheme } from './viewer/viewThemes'
import { Viewer } from './ui/Viewer'
import { Panel } from './ui/Panel'
import { TopBar } from './ui/TopBar'
import { ExplorerProperties } from './ui/ExplorerMenu'
import { DesktopRibbon } from './ui/DesktopRibbon'
import { ObjectExplorer } from './ui/ObjectExplorer'
import { explorerConfirms, useExplorer } from './state/explorerStore'
import { ToolInspector } from './ui/ToolInspector'
import { ReferenceRegionPanel } from './ui/ReferenceRegionPanel'
import { useReferenceRegions } from './app/useReferenceRegions'
import { ReferenceRegionLabels } from './ui/ReferenceRegionLabels'
import { ReferenceRegionCutPreview } from './ui/ReferenceRegionSplit'
import { useRegionHover } from './state/regionSelectionStore'
import { RecoveryBar } from './ui/RecoveryBar'
import { ModelRolledBar } from './ui/ModelRolledBar'
import { AgentDataWarning } from './ui/AgentDataWarning'
import { ConnectorBar } from './ui/ConnectorBar'
import { StatusStrip } from './ui/StatusStrip'
import { ViewportMenu } from './ui/ViewportMenu'
import { BoxSelect } from './ui/BoxSelect'
import { ALIGN_HINT_LINES, ExtractHints } from './ui/ExtractHints'
import { MeasureDialog } from './ui/MeasureDialog'
import { useMeasureTool } from './state/measureToolStore'
import { SnapBar } from './ui/SnapBar'
import { MultipleSections } from './ui/MultipleSections'
import { BusyOverlay } from './ui/BusyOverlay'
import { ImprintModal } from './ui/Imprint'
import { SettingsModal } from './ui/SettingsModal'
import { UnitsModal } from './ui/UnitsModal'
import { ExportModelDialog, type ModelExportOutcome } from './ui/ExportModelDialog'
import { type ModelExportRequest, writesBodies, writesCurves } from './core/exportModel'
import { ViewBar } from './ui/ViewBar'
import { DeviationPanel } from './ui/DeviationPanel'
import { ThicknessPanel } from './ui/ThicknessPanel'
import { FlatPanel } from './ui/FlatPanel'
import { FlatViewer } from './ui/FlatViewer'
import type { FlatScene } from './viewer/FlatScene'
import { MapLegend, type LegendStat } from './ui/MapLegend'
import { fetchReferenceExample } from './app/referenceExamples'
import { fetchSampleScan } from './app/sampleScan'
import { StartPane, type StartSlot } from './ui/StartPane'
import { CompareView } from './ui/CompareView'
import { formatSigned } from './ui/format'
import { HoverReadout, type HoverReading } from './ui/HoverReadout'
import { SplitPicker } from './ui/SplitPicker'
import { Registration, type RegistrationMode } from './ui/Registration'
import { MARK_COLOR, useDeviation } from './state/deviationStore'
import { usePrefs } from './state/prefsStore'
import { boundLength, useLength } from './app/useUnits'
import { tetraVolume6, triangleAreaSum } from './core/geometry/centroid'
import { lengthInputText, unitWord, type DisplayUnits } from './core/units'
import { useNavigationView } from './state/navigationViewStore'
import { useShell } from './state/shellStore'
import { panelRefusal, panelTool } from './state/panelAccess'
import { EXTRACT_MARK_COLOR, useMark } from './state/markStore'
import {useInteractiveAlign} from './state/interactiveAlignStore'
import { PrepareSymmetry } from './ui/PrepareSymmetry'
import { PrepareScanWizard } from './ui/PrepareScanWizard'
import { ExtractPrimitives, ExtractToleranceLegend } from './ui/ExtractPrimitives'
import { useThickness } from './state/thicknessStore'
import { imageScaleX, useFlat } from './state/flatStore'
import { sectionViewFrames, useSectionView } from './state/sectionViewStore'
import type { FieldScale } from './core/field/colormap'
import { deviationScale } from './core/deviation/deviation'
import { thicknessScale } from './core/thickness/thickness'
import { rigidToColumnMajor } from './core/deviation/rigid'
import type { CloudFormat } from './core/exportPointCloud'
import { buildModelLines, buildModelPrimitives, buildScanAsc, exportElementsStep, exportElementsStepAs, exportScanMesh, exportScanPointCloud, exportStem, exportVisibleScan, runExport, saveBuilt, saveFile, textBytes, type BuiltFile } from './app/exports'
import type { MeshFormat } from './core/exportMesh'
import { PICK_MARK_TOOL_STATUS } from './app/deviationWorkspace'
import { useElementField } from './app/useElementField'
import { useSceneSync } from './app/useSceneSync'
import { createSession, type AppSession } from './app/session'
import { installCommandHost, type FlatHost, type FlatSheetView, type ProjectHost } from './commands/host'
import { commandRunning } from './commands/activity'
import { takePairingLink } from './commands/agentLink'
import { creaseNote } from './app/scanImport'
import { useFlatSceneSync, type SheetView } from './app/useFlatSceneSync'
import { buildFlatCsvFile, drawnSummary, flatExportStem, flatReportInput } from './app/flatReport'
import { sheetAlignment, sheetElements, sheetFrame, sheetLoupeActive, sheetNotes, sheetPoseOf, sheetScale } from './app/flatSheet'
import { useHintChip } from './app/useHints'
import { useGlobalShortcuts } from './app/useGlobalShortcuts'
import { useDragDrop } from './app/useDragDrop'
import { useOpenFromAddress } from './app/useOpenFromAddress'
import { useProject } from './app/useProject'
import { prepareImage, runImport, type PreparedImage } from './app/imports'
import { imageSheetHoldsWork, workAtRisk } from './app/project'
import { plugins } from './plugins/registry'
import type { PluginHost, PluginRuntime, RegistrationTarget } from './plugins/api'
import { markHintOf, openSlotHintOf, paintHintOf, stageHintOf } from './app/stageHints'

/** What a plugin without a hook adds: nothing. */
const NO_RUNTIME: PluginRuntime = {}

/** How long the sharp-edge setting has to stand still before the scan is
 *  split for it again, ms: a slider dragged across splits it once. */
const CREASE_SETTLE_MS = 250

export default function App() {
  const [registration, setRegistration] = useState<{ mode: RegistrationMode; selectedVertices?: Uint32Array } | null>(null)
  const clientRef = useRef<MeshWorkerClient | null>(null)
  if (!clientRef.current) clientRef.current = new MeshWorkerClient()
  const sceneRef = useRef<SceneManager | null>(null)
  const multipleSectionsOpen = useShell((s) => s.multipleSectionsOpen)
  // The worker, the viewport, the models' files, the maps and the
  // workspaces' verbs, wired once — see app/session. The commands an agent
  // runs are handed the same session, so they run the panel's code.
  const sessionRef = useRef<AppSession | null>(null)
  if (!sessionRef.current) sessionRef.current = createSession({ clientRef, sceneRef })
  const session = sessionRef.current
  const { imports, sources, maps, fieldDirections } = session
  const { deviation, deviationRgb, elementField, elementRgb, elementScope, thickness, thicknessRgb } = maps
  const {
    draftRegion,
    draftUsed,
    draftSeq,
    clearPreview,
    clearPaint,
    runFit,
    runDraftFit,
    runPickFit,
    runDraftPaintFit,
    refitDraftInWindow,
    startDraft: handleStartDraft,
    confirmDraft: handleConfirmDraft,
    cancelDraft: handleCancelDraft,
    findSymmetry: handleFindSymmetry,
    symmetryPreview,
  } = session.measure
  const regionDrafting = useStore(s => Boolean(s.draft || s.dimDraft || s.alignDraft || s.sectionDraft))
  const regionPicker = useDeviation(s => s.picking)
  const regionAlign = useInteractiveAlign(s => s.open)
  const regionRollback = useDocumentOrder(s => s.rollbackAt !== null)
  const regionSections = useShell(s => s.multipleSectionsOpen)
  const region = useReferenceRegions({ clientRef, sceneRef, clearPaint, blocked: regionDrafting || regionPicker || regionAlign || regionRollback || regionSections })
  const { commitScan, openScan: openFile } = session.scan
  // In development the viewport, the worker and the Measure store are
  // reachable from the console and the browser checks — nothing in a
  // production build.
  if (import.meta.env.DEV) {
    ;(window as unknown as { __scanruler?: unknown }).__scanruler = {
      scene: () => sceneRef.current,
      client: () => clientRef.current,
      measure: useStore,
      // For the panel checks (e2e-panels-in-tools): the shell, the view aids
      // and what the Objects and History panels would refuse right now.
      shell: useShell,
      view: useNavigationView,
      panel: { refusal: panelRefusal, tool: panelTool },
    }
  }
  // The 2D Measure viewport and its decoded scan image. The bitmap stays out
  // of the store like every other big buffer; the scene ref is separate from
  // sceneRef because this viewport, unlike the 3D one, mounts and unmounts
  // with its workspace.
  const flatSceneRef = useRef<FlatScene | null>(null)
  const flatBitmapRef = useRef<ImageBitmap | null>(null)
  // Edge detection: its own worker, the grayscale cached for sensitivity
  // re-runs, and the resulting chains — all big buffers, all in refs.
  const edgeClientRef = useRef<EdgeClient | null>(null)
  if (!edgeClientRef.current) edgeClientRef.current = new EdgeClient()
  const flatGrayRef = useRef<{ gray: Uint8Array; width: number; height: number } | null>(null)
  // The edges detected on the image, and the index over them for snapping.
  const imageChainsRef = useRef<EdgeChains | null>(null)
  const imageIndexRef = useRef<EdgeIndex | null>(null)
  // The latest edge detection started: on which image, asking what, and what
  // it came to — what the edge command waits on (1.3.93).
  const edgeRunRef = useRef<{ source: object; key: string; done: Promise<EdgeRun> } | null>(null)
  // The section on the 2D stage laid flat — its chains, their index and the
  // bounds of the sheet to draw them on — kept until the cut it came from
  // changes. Only ever one: the sheet holds one subject at a time.
  const sectionSheetRef = useRef<{
    id: number
    key: string
    chains: EdgeChains
    index: EdgeIndex
    bounds: { min: Vec2; max: Vec2 }
  } | null>(null)

  // The hover label subscribes to this instead of taking a prop, so a reading
  // that changes every frame does not re-render the workspace around it.
  const hoverSink = useRef<((reading: HoverReading | null) => void) | null>(null)

  useEffect(() => {
    clientRef.current!.restoreState = () => ({
      scan: sources.current.scan ? {
        ...sources.current.scan,
        crease: creaseSetting(useStore.getState()),
        transform: useStore.getState().appliedAlignment,
      } : null,
      nominal: sources.current.reference,
    })
    clientRef.current!.onProgress = (text, fraction) => useStore.setState({ statusText: text, progress: fraction ?? null })
    // Each refinement pose, straight onto the scan's group. The reference is
    // the datum and stays put, so watching the fit means watching the scan
    // walk onto it — and it costs one matrix write per pass.
    clientRef.current!.onAlignProgress = (transform) => {
      sceneRef.current?.setAlignment(rigidToColumnMajor(transform))
    }
  }, [])

  // The sharp-edge setting changed under a loaded scan: the worker lays the
  // render geometry out again as it now says, and the scene swaps it in
  // under everything measured on it — once the angle has stopped moving, so
  // a slider dragged across does not split the scan at every step. A scan
  // still loading takes the setting as it stands when the load began, and
  // is left to it.
  const creaseMode = useStore((s) => s.creaseMode)
  const creaseAngle = useStore((s) => s.creaseAngle)
  const creaseSettled = useRef(false)
  useEffect(() => {
    if (!creaseSettled.current) {
      creaseSettled.current = true
      return
    }
    const crease: CreaseSetting = { mode: creaseMode, angleDeg: creaseAngle }
    let stale = false
    const timer = setTimeout(async () => {
      const store = useStore.getState()
      if (!store.fileName || store.busy || !sceneRef.current?.scanGeometry()) return
      const scanVersion = clientRef.current!.scanVersion
      try {
        const mesh = await clientRef.current!.recrease(crease)
        if (stale || scanVersion !== clientRef.current!.scanVersion) return
        sceneRef.current?.resplitScan(
          mesh.positions,
          mesh.indices,
          mesh.normals,
          mesh.wireSlots,
          mesh.copyOf,
        )
        useStore.getState().setStatus(creaseNote(mesh.crease, crease) ?? 'Sharp edges drawn sharp.')
      } catch (e) {
        useStore.getState().setStatus(e instanceof Error ? e.message : String(e))
      }
    }, CREASE_SETTLE_MS)
    return () => {
      stale = true
      clearTimeout(timer)
    }
  }, [creaseMode, creaseAngle])

  /** Open a flatbed scan image in the 2D Measure workspace: decode it, read
   *  the resolution it declares about itself, and hand it to the flat scene.
   *  Decoded with a vertical flip because the document frame is y-up and an
   *  ImageBitmap bypasses the GPU-side flip — see FlatScene.setImage. */
  const commitImage = (image: PreparedImage | null) => {
    flatBitmapRef.current?.close()
    flatBitmapRef.current = image?.bitmap ?? null
    flatGrayRef.current = image?.gray ?? null
    imageChainsRef.current = null
    imageIndexRef.current = null
    sources.current.image = image?.source ?? null
    if (image) {
      useFlat.getState().finishImageLoad(image.source.name, image.bitmap.width, image.bitmap.height, image.meta)
    } else {
      useFlat.getState().imageFailed()
      useFlat.getState().failEdges()
      flatSceneRef.current?.setBlankSheet([-10, -10], [10, 10])
    }
    clearHistory()
  }

  // Another image lets go of what was measured on the image sheet (the other
  // sheets stay): asked first when that is not saved, as a scan is (1.3.74).
  const openImage = (file: File) => runImport(imports, 'Reading image…', async () => {
    const image = await prepareImage(file)
    commitImage(image)
    useShell.getState().setWorkspace('flat')
    void runEdgeDetect()
    useStore.getState().setStatus(`Image loaded — ${file.name}.`)
  }, () => !workAtRisk(imageSheetHoldsWork) || window.confirm('Opening an image replaces the measurements on the 2D image sheet, which are not saved. Continue?')).then(() => undefined)

  /** A section laid flat for the 2D sheet: its cut projected into its own
   *  plane, indexed for snapping, and the bounds of a sheet with room round
   *  it. Computed once per cut and kept — null while the section has no cut
   *  yet (it is being taken again after a project load). */
  const sectionSheetOf = (id: number) => {
    const sec = useStore.getState().sections.find((x) => x.id === id)
    if (!sec?.cut || !sec.cutKey) return null
    const cached = sectionSheetRef.current
    if (cached && cached.id === id && cached.key === sec.cutKey) return cached
    const chains = projectCut(sec.cut, sec.frame)
    const raw = chainBounds(chains) ?? { min: [-10, -10] as Vec2, max: [10, 10] as Vec2 }
    // The sheet is what a click lands on, so it reaches past the last edge —
    // by a hand's width on a small cut, by a share of a large one.
    const pad = Math.max(5, 0.08 * Math.hypot(raw.max[0] - raw.min[0], raw.max[1] - raw.min[1]))
    const entry = {
      id,
      key: sec.cutKey,
      chains,
      index: new EdgeIndex(chains),
      bounds: {
        min: [raw.min[0] - pad, raw.min[1] - pad] as Vec2,
        max: [raw.max[0] + pad, raw.max[1] + pad] as Vec2,
      },
    }
    sectionSheetRef.current = entry
    return entry
  }
  /** What is on the 2D stage right now, as the viewport wants it. */
  const activeSheet = (): SheetView | null => {
    const subject = useFlat.getState().subject
    if (subject.kind === 'section') {
      const sheet = sectionSheetOf(subject.id)
      return sheet ? { kind: 'section', bounds: sheet.bounds, chains: sheet.chains } : null
    }
    const bitmap = flatBitmapRef.current
    return bitmap ? { kind: 'image', bitmap, chains: imageChainsRef.current } : null
  }
  /** The edges a pick on the 2D stage snaps to — the subject's own. */
  const activeEdgeIndex = (): EdgeIndex | null => {
    const subject = useFlat.getState().subject
    return subject.kind === 'section' ? (sectionSheetOf(subject.id)?.index ?? null) : imageIndexRef.current
  }

  // The flat store holds the truth; useFlatSceneSync repeats it to the 2D
  // viewport, and app/flatSheet says what each layer draws.
  const flatSync = useFlatSceneSync({ sceneRef: flatSceneRef, sheetOf: activeSheet })

  // What the plugins add, for this render: each plugin's hook, called in the
  // same order every time — see plugins/api.ts. The verbs they are handed
  // are defined further down and bound there; a plugin calls them only from
  // handlers and effects, after this render has run.
  const hostVerbs = useRef<Pick<PluginHost, 'openScan' | 'openReference' | 'runFit' | 'runDeviation' | 'runThickness' | 'clearPreview' | 'swapScan' | 'remapScan' | 'remeasureScan'> | null>(null)
  const [readout, setReadout] = useState<{ subject: string; label: string; value: string } | null>(null)
  const host = useRef<PluginHost>({
    showReadout: (subject, label, value) => setReadout({ subject, label, value }),
    clientRef,
    sceneRef,
    sources,
    imports,
    maps,
    openScan: (file, units) => hostVerbs.current!.openScan(file, units),
    openReference: (file, units, options) => hostVerbs.current!.openReference(file, units, options),
    runFit: (...args) => hostVerbs.current!.runFit(...args),
    runDeviation: () => hostVerbs.current!.runDeviation(),
    runThickness: () => hostVerbs.current!.runThickness(),
    clearPreview: () => hostVerbs.current!.clearPreview(),
    swapScan: (source, transform) => hostVerbs.current!.swapScan(source, transform),
    remapScan: (vertexMap) => hostVerbs.current!.remapScan(vertexMap),
    remeasureScan: (refit) => hostVerbs.current!.remeasureScan(refit),
  }).current
  const runtimes: PluginRuntime[] = plugins().map((p) => p.usePlugin?.(host) ?? NO_RUNTIME)
  const prepareStep = useShell(s => s.prepareStep)
  const shellWorkspace = useShell((s) => s.workspace)
  const activeIndex = plugins().findIndex((p) => p.workspace?.id === shellWorkspace)
  /** The runtime of the plugin whose workspace is on screen, if one is. */
  const active: PluginRuntime | null = activeIndex >= 0 ? runtimes[activeIndex] : null
  // The same, for handlers that run after this render.
  const activeRef = useRef(active)
  activeRef.current = active
  const runtimesRef = useRef(runtimes)
  runtimesRef.current = runtimes
  const flatLoupeActive = useFlat(sheetLoupeActive)
  const flatSubject = useFlat((s) => s.subject)

  /** Run (or re-run) edge detection on the cached grayscale. Superseded
   *  requests come back null and change nothing. The detector only ever
   *  runs on the image; while a section is on the stage the result is kept
   *  for the image's return and the stage's edge status is left alone. */
  /** Resolves with what the run came to: the image's chain count, superseded
   *  (a newer run, another image, none), or failed. With `sameAsLast`, a run
   *  asking what the last one on this image asked is not started again: the
   *  last one's outcome stands for it. */
  const runEdgeDetect = (opts: { sameAsLast?: boolean } = {}): Promise<EdgeRun> => {
    const source = flatGrayRef.current
    if (!source) return Promise.resolve({ kind: 'superseded' })
    const flat = useFlat.getState()
    const scale = imageScaleX(flat)
    const options = {
      sensitivity: flat.edgeSensitivity,
      // A chain has to be a feature's worth of millimetres to count —
      // 1 mm at the scale in force, or its 600 dpi equivalent before any.
      minLength: scale ? EDGE_MIN_FEATURE_MM * scale : undefined,
    }
    const key = `${options.sensitivity}|${options.minLength}`
    const last = edgeRunRef.current
    if (opts.sameAsLast && last && last.source === source && last.key === key) return last.done
    if (flat.subject.kind === 'image') flat.beginEdges()
    const done = (async (): Promise<EdgeRun> => {
      let failure = ''
      const chains = await edgeClientRef.current!.detect(
        // The worker takes the buffer by transfer; the cache keeps its own.
        source.gray.slice(),
        source.width,
        source.height,
        options,
      ).catch((error) => {
        failure = error instanceof Error ? error.message : String(error)
        if (flatGrayRef.current === source) {
          useFlat.getState().failEdges()
          useStore.getState().setError(failure)
        }
        return null
      })
      if (failure && flatGrayRef.current === source) return { kind: 'failed', message: failure }
      if (!chains || flatGrayRef.current !== source) return { kind: 'superseded' }
      imageChainsRef.current = chains
      imageIndexRef.current = new EdgeIndex(chains)
      if (useFlat.getState().subject.kind === 'image') useFlat.getState().resolveEdges(chainCount(chains))
      return { kind: 'found', chains: chainCount(chains) }
    })()
    edgeRunRef.current = { source, key, done }
    return done
  }

  // The sensitivity slider re-detects, and so does a change of the image's
  // scale (the minimum feature length is in millimetres); the overlay redraws
  // when chains land or the toggle moves. A detection the edge command
  // already started for the new sensitivity is not started twice.
  const edgeSensitivity = useFlat((s) => s.edgeSensitivity)
  const edgeScaleX = useFlat(imageScaleX)
  useEffect(() => {
    // On mount there is nothing loaded yet and the detect returns untouched.
    void runEdgeDetect({ sameAsLast: true })
  }, [edgeSensitivity, edgeScaleX])

  // The subject changed, or the section on the stage got its cut: the edge
  // status says what there is to snap to now — the image's detected chains,
  // the section's cut, or nothing yet.
  const activeCutKey = useStore((s) =>
    flatSubject.kind === 'section'
      ? (s.sections.find((x) => x.id === flatSubject.id)?.cutKey ?? null)
      : null,
  )
  useEffect(() => {
    const flat = useFlat.getState()
    if (flatSubject.kind === 'section') {
      const sheet = sectionSheetOf(flatSubject.id)
      if (sheet) flat.resolveEdges(chainCount(sheet.chains))
      else flat.beginEdges()
      return
    }
    const chains = imageChainsRef.current
    if (chains) flat.resolveEdges(chainCount(chains))
    else if (flat.edgeStatus !== 'running') flat.failEdges()
    // Runs on the listed dependencies only, not on everything it reads.
  }, [flatSubject, activeCutKey])

  // A section deleted in the 3D workspace — or every one, with a new scan —
  // takes its sheet with it; one that was on the stage gives way to the image.
  const sectionIds = useStore((s) => s.sections.map((sec) => sec.id).join(','))
  useEffect(() => {
    useFlat.getState().dropSections(sectionIds === '' ? [] : sectionIds.split(',').map(Number))
  }, [sectionIds])

  // Cuts are taken in the mesh worker, for the draft and for sections that
  // arrive from a project with their planes only; a centroid draft measures
  // itself — see app/sectionCuts and app/measureWorkspace.
  useEffect(() => session.watch(), [session])

  // The report and the CSV are written in the units shown.
  const handleFlatCopyReport = () => {
    void navigator.clipboard.writeText(buildFlatReport(flatReportInput(usePrefs.getState().units)))
    useStore.getState().setStatus('2D measurement report copied to the clipboard.')
  }

  const handleFlatExportCsv = () => saveBuilt(buildFlatCsvFile(usePrefs.getState().units))

  /** The sheet gathered for a drawing export — see core/flat/drawing. What
   *  is on the sheet is what is exported: the edges while they are shown,
   *  the visible elements (one open for editing is not yet an element), the
   *  whole of it aligned and turned as shown. Null with nothing on the stage. */
  /** The sheet on the stage as the commands see it — see FlatSheetView. */
  const flatSheetView = (): FlatSheetView | null => {
    const sheet = activeSheet()
    if (!sheet) return null
    if (sheet.kind === 'section') return { kind: 'section', bitmap: null, bounds: sheet.bounds, chains: sheet.chains }
    // Document units per chain unit: millimetres per pixel on the image. A
    // section's chains are millimetres already, and its sheet scale is 1.
    const scale = sheetScale(useFlat.getState())
    return {
      kind: 'image',
      bitmap: sheet.bitmap,
      bounds: { min: [0, 0], max: [sheet.bitmap.width * scale.x, sheet.bitmap.height * scale.y] },
      chains: sheet.chains,
    }
  }

  /** The sheet as a drawing, its values written in `units` — millimetres for
   *  the SVG, which declares them, and for the agent. */
  const flatDrawingInput = (units: DisplayUnits = 'mm'): FlatDrawingInput | null => {
    const s = useFlat.getState()
    const sheet = flatSheetView()
    if (!sheet) return null
    const report = flatReportInput()
    // A shadow's outline goes out as the lines and arcs it was read as.
    const subject = s.subject
    const shadow = subject.kind === 'section' ? useStore.getState().sections.find((x) => x.id === subject.id)?.cut?.shadow : undefined
    return {
      bounds: sheet.bounds,
      chains: s.showEdges ? sheet.chains : null,
      chainUnit: sheetScale(s),
      ...(shadow ? { edgePieces: s.showEdges ? shadowFlatFits(shadow) : null } : {}),
      elements: sheetElements(s, units),
      notes: sheetNotes(s).filter((n) => n.text.trim() !== ''),
      alignDir: sheetAlignment(s),
      turns: s.turns,
      mirror: s.mirror,
      unit: s.pxPerMm ? 'mm' : 'px', // units-ok: the sheet's document unit, an id
      title: titleLine(report),
      scaleNote: scaleLine(report),
    }
  }

  /** The sheet as an SVG at true scale — for a vector editor, a laser or a
   *  print at 1:1. Null with nothing on the stage. */
  const buildFlatSvgFile = async (): Promise<BuiltFile | null> => {
    const input = flatDrawingInput()
    if (!input) return null
    const name = `${flatExportStem()}-sheet.svg`
    const summary = drawnSummary(input)
    const { buildFlatSvg } = await import('./core/flat/svg')
    return { name, mimeType: 'image/svg+xml', bytes: textBytes(buildFlatSvg(input)), status: `Sheet exported to ${name} — ${summary}.` }
  }
  const handleFlatExportSvg = () => runExport(async () => saveBuilt(await buildFlatSvgFile()))

  /** The sheet as a DXF — for CAD: in `units` by declaration (the person's
   *  display units from the button, millimetres for the agent), y up, the
   *  origin on the alignment, the edges thinned to a sketch's worth. Null
   *  with nothing on the stage. */
  const buildFlatDxfFile = async (units: DisplayUnits = 'mm'): Promise<BuiltFile | null> => {
    const input = flatDrawingInput(units)
    if (!input) return null
    const s = useFlat.getState()
    const origin = sheetFrame(s)?.origin ?? null
    const name = `${flatExportStem()}-sheet.dxf`
    const { buildFlatDxf, DXF_EDGE_TOLERANCE } = await import('./core/flat/dxf')
    const tolerance = DXF_EDGE_TOLERANCE[input.unit]
    // The thinning said in the file's units on a sheet in millimetres.
    const thinned = input.unit === 'px' ? `${tolerance} px` : `${lengthInputText(tolerance, units)} ${unitWord(units)}`
    const dxf = buildFlatDxf({
      ...input,
      origin,
      edgeTolerance: tolerance,
      units,
    })
    return {
      name,
      mimeType: 'application/dxf',
      bytes: textBytes(dxf),
      status: `Drawing exported to ${name} — ${drawnSummary(input, input.edgePieces ? '' : `thinned to ${thinned}`, s.showEdges)}.`,
    }
  }
  const handleFlatExportDxf = () => runExport(async () => saveBuilt(await buildFlatDxfFile(usePrefs.getState().units)))


  /** A marking gesture ended: re-fit on what is marked now, or fall back to an
   *  empty draft once the last of the marking has been rubbed out. */
  const handlePaintChange = (count: number) => {
    // The same marking layer and the same tools serve both workspaces; only who
    // is listening differs — an element re-fits on every stroke, a local best
    // fit waits to be asked, and the measured region of an element map follows
    // the brush stroke by stroke.
    useMark.getState().setCount(count)
    // A plugin's workspace may take the marking for its own.
    if (activeRef.current?.paintChange?.()) return
    const dev = useDeviation.getState()
    if (dev.marking) {
      if (useShell.getState().workspace === 'deviation' && dev.source === 'element' && dev.targetScope === 'marked') {
        const marked = sceneRef.current?.paintedVertices() ?? new Uint32Array(0)
        historyAction('Deviation: mark region', () => {
          elementScope.current = marked
          dev.markScope(marked.length)
        })
      }
      return
    }
    const store = useStore.getState()
    const draft = store.draft
    if (!draft) return
    const method = creationMethod(draft.kind, draft.method)
    if (!takesSurface(method)) return
    const selection = sceneRef.current?.paintedVertices() ?? new Uint32Array(0)
    if (selection.length === 0) {
      draftSeq.current++
      draftRegion.current = null
      store.setDraftSelection(null)
      return
    }
    // A construction that searches the scan keeps the marking as the surface
    // to search: the centroid measures itself again on it, the symmetry
    // plane waits to be asked.
    if (method.mode !== 'fit') {
      store.setDraftSelection(selection)
      return
    }
    void runDraftPaintFit(draft.kind, selection)
  }

  const { applyAlignment: handleApplyAlignment, applyManual: handleApplyManual, resetAlignment: handleResetAlignment } = session.alignment

  const handleStartAlignment = () => {
    clearPreview()
    useStore.getState().startAlignment()
    // The dialog opens on Top, as QUICKSURFACE's does: the primary's outward
    // normal becomes +Z.
    useStore.getState().setAlignmentAxis('primary', 'z+')
    useStore.getState().setAlignmentAxis('secondary', 'y+')
    useStore.getState().beginAlignmentReferencePick('primary')
    useStore.getState().setStatus(ALIGN_HINT_LINES.join(' '))
  }

  // The exports live in src/app/exports.ts — they read the stores directly,
  // and the STL one needs the scene for the geometry as shown.
  const handleExportStep = exportElementsStep
  const handleExportMesh = (format: MeshFormat) => exportScanMesh(sceneRef, format)
  const handleExportCloud = () => exportScanPointCloud(sceneRef, useStore.getState().cloudFormat)
  /** File › Export Model, once its window says what to write: the CAD
   *  tools' model in that format — and for the points, with no sketch to
   *  write, the scan's. Nothing of the kind writes no file. */
  const runModelExport = async (request: ModelExportRequest, name: string): Promise<ModelExportOutcome> => {
    const cad = runtimesRef.current.find((r) => r.modelExport)
    // The fitted primitives go with the solids and surfaces, as the
    // reference writes the ones it extracted.
    const primitives = cad?.modelExport && writesBodies(request.format) ? await buildModelPrimitives() : []
    const lines = cad?.modelExport && writesCurves(request.format) ? buildModelLines() : []
    let file = cad?.modelExport ? await cad.modelExport({ ...request, ...(primitives.length > 0 ? { primitives } : {}), ...(lines.length > 0 ? { lines } : {}) }) : null
    // Scan or Sketch points: the scan's vertices, then the sketches' points
    // the CAD tools gave — one file, as the reference writes it.
    if (request.format === 'asc') {
      const scan = buildScanAsc(sceneRef.current, request.mapZToY)
      if (scan && file) {
        const bytes = new Uint8Array(scan.bytes.length + file.bytes.length)
        bytes.set(scan.bytes, 0)
        bytes.set(file.bytes, scan.bytes.length)
        file = { mimeType: scan.mimeType, bytes, what: `${scan.what} and ${file.what}` }
      } else if (scan) file = scan
    }
    if (!file) {
      useStore.getState().setStatus('Nothing has been exported.')
      return { name: null }
    }
    saveFile(name, new Blob([file.bytes as BlobPart], { type: file.mimeType }))
    useStore.getState().setStatus(`${file.what} exported to ${name}${request.mapZToY ? ', Z mapped to the Y axis' : ''}.${file.note ? ` ${file.note}` : ''}`)
    return { name }
  }
  // The ribbon's and the app menu's: the format is picked with the command and
  // remembered, as the panel's selector remembers it.
  const exportCloudAs = (format: CloudFormat) => {
    useStore.getState().setCloudFormat(format)
    return exportScanPointCloud(sceneRef, format)
  }


  // ---- Deviation workspace -------------------------------------------------

  const {
    openNominal,
    commitNominal,
    runAlign,
    abortAlign,
    startPicking,
    stopPicking,
    runDeviation,
    runVolume,
    setMapFacing,
    runLocalAlign,
    handleStartMarking,
    handleStopMarking,
    handleClearMarking,
    handleRevertLocal,
    handleCopyReport,
    selectTarget: handleSelectTarget,
  } = session.deviation

  // ---- Deviation from a fitted element -------------------------------------

  useElementField({ sceneRef, elementField, elementRgb, elementScope, fieldDirections })


  /** Switch the element map between measuring the whole scan and measuring a
   *  hand-marked region of it. Choosing the marked scope opens the marking
   *  tools with whatever region was chosen before back on the part. */
  const handleScopeChange = (scope: 'all' | 'marked') => historyAction('Deviation: change region', () => {
    const dev = useDeviation.getState()
    if (scope === 'marked') {
      dev.setTargetScope('marked')
      useMark.getState().reset()
      dev.startMarking()
      const region = elementScope.current
      if (region && region.length > 0) {
        sceneRef.current?.setPaintedVertices(region, MARK_COLOR)
        useMark.getState().setCount(region.length)
      }
      dev.markScope(region?.length ?? 0)
      useStore.getState().setStatus(PICK_MARK_TOOL_STATUS)
      return
    }
    dev.setTargetScope('all')
    dev.stopMarking()
    sceneRef.current?.clearPaint()
    useMark.getState().reset()
    elementScope.current = null
    dev.clearScope()
    useStore.getState().setStatus('')
  })

  /** Put the marking tools away, keeping the region: the map goes on showing
   *  what was chosen, and the pointer goes back to pinning readings. */
  const handleScopeDone = () => {
    useDeviation.getState().stopMarking()
    sceneRef.current?.clearPaint()
    useMark.getState().reset()
    useStore.getState().setStatus('')
  }

  /** Rub the whole region out and start marking it afresh. */
  const handleScopeClear = () => historyAction('Deviation: clear region', () => {
    sceneRef.current?.clearPaint()
    useMark.getState().setCount(0)
    elementScope.current = new Uint32Array(0)
    useDeviation.getState().markScope(0)
  })

  // ---- Wall thickness workspace --------------------------------------------

  const { runThickness, handleCopyThicknessReport } = session.thickness

  // Another version of the scan put in place under the session — see
  // app/scanSwap.
  const { swapScan, remapScan, remeasureScan } = session.swap

  hostVerbs.current = { openScan: openFile, openReference: openNominal, runFit, runDeviation, runThickness, clearPreview, swapScan, remapScan, remeasureScan }

  useProjectHistory({ clientRef, sceneRef, elementScope, deviation, deviationRgb, referenceMap: maps.referenceMap, referenceRgb: maps.referenceRgb,
    thickness, thicknessRgb, imports, sources, runFit, runDeviation, runThickness, swapScan, remeasureScan })

  /** Whichever map the workspace is showing, at a point on the scan:
   *  interpolated across the triangle the click landed in rather than snapped
   *  to a vertex, and written the way that map is written. Null where there is
   *  no map, or where the vertices around the hit carry no measurement. */
  const readingAt = (hit: PickHit): (HoverReading & { value: number }) | null => {
    const dev = useDeviation.getState()
    const workspace = useShell.getState().workspace
    // A plugin's workspace reads its own map.
    const plugin = activeRef.current
    if (plugin?.readingAt) return plugin.readingAt(hit)
    const onThickness = workspace === 'thickness'
    const values = onThickness
      ? thickness.current
      : dev.source === 'element'
        ? elementField.current
        : deviation.current
    if (!values) return null
    const [a, b, c] = hit.vertices
    const [wa, wb, wc] = hit.weights
    const value = values[a] * wa + values[b] * wb + values[c] * wc
    if (!Number.isFinite(value)) return null
    const at = { value, x: hit.clientX, y: hit.clientY }
    // Written in the units shown at the moment of the reading.
    const len = boundLength(usePrefs.getState().units)
    if (onThickness) return { ...at, text: len.fmt(value, 3), muted: false }
    const matched = Math.abs(value) <= dev.maxDistance
    return {
      ...at,
      text: matched
        ? `${formatSigned(value, len.units)} ${len.word()}`
        : dev.source === 'element'
          ? 'too far off the element'
          : 'no reference in range',
      muted: !matched,
    }
  }

  const handleHover = (hit: PickHit | null) => {
    activeRef.current?.hover?.(hit)
    hoverSink.current?.(hit ? readingAt(hit) : null)
  }

  const handlePick = (hit: PickHit) => {
    // An agent's command has the panel's box open: a click now would land in
    // it. The person watches until it is done.
    if (commandRunning()) return
    if (region.active) { region.pickFace(hit); return }
    const store = useStore.getState()
    // On either map a click pins the reading under it; alignment points are
    // picked in the split view, which has its own scenes.
    const workspace = useShell.getState().workspace
    const plugin = activeRef.current
    if (plugin?.pick) {
      plugin.pick(hit)
      return
    }
    if (workspace !== 'elements') {
      const reading = readingAt(hit)
      if (!reading) return
      if (workspace === 'thickness') useThickness.getState().addProbe(hit.point, reading.value)
      else useDeviation.getState().addProbe(hit.point, reading.value)
      return
    }
    const faceVertices = hit.vertices
    if (!store.fileName || store.busy) return
    // A slot of the alignment editor collecting points takes the raw click.
    if (store.alignDraft?.pickSlot) {
      store.addAlignmentPick(hit.point, hit.normal)
      return
    }
    if (store.sectionDraft && !store.draft) {
      moveSectionTo(hit.point)
      return
    }
    if (!store.draft) {
      store.setStatus(
        store.dimDraft
          ? 'Nothing selectable there — click a fitted element (coloured surface or shape).'
          : 'Pick an element type in the panel to start a new fit.',
      )
      return
    }
    const method = creationMethod(store.draft.kind, store.draft.method)
    // Constructions are assembled in the panel; clicks on the scan are not
    // theirs to consume — unless a point slot has asked for one, in which
    // case the click becomes a picked Point element that fills the slot.
    if (method.mode === 'construct') {
      const coordinate = store.draft.pickCoordinates
      if (coordinate !== undefined) {
        const params = [...store.draft.params]
        if (coordinate === -1) params.splice(0, 6, ...hit.normal, ...hit.point)
        else params.splice(coordinate, 3, ...hit.point)
        store.setDraftParams(params)
        useStore.setState(s => s.draft ? { draft: { ...s.draft, pickCoordinates: undefined } } : {})
      } else if (!store.draft.constructPanel && store.draft.pickSlot != null && method.slots[store.draft.pickSlot]?.role === 'point') store.pickDraftPoint(hit.point)
      return
    }
    if (method.mode === 'pick') {
      if (store.draft.kind === 'point') {
        // A picked point is the exact raycast hit — no worker round-trip, and
        // clicking again moves it rather than adding to it.
        store.setDraftPicks([faceVertices], [hit.point])
        const fit: PointFit = {
          kind: 'point',
          center: hit.point,
          sigma: 0,
          usedPoints: 0,
          regionSize: 0,
        }
        useStore.getState().resolveDraft({ ...fit, region: new Uint32Array(0) })
        return
      }
      // A multi-point pick method (a circle): every click adds a point, and
      // the fit follows as soon as there are enough of them.
      const picks: [number, number, number][] = [...store.draft.picks, faceVertices]
      const points = [...store.draft.pickPoints, hit.point]
      store.setDraftPicks(picks, points)
      if (points.length >= (method.minPicks ?? 1)) runPickFit(points)
      return
    }
    // The exact hit rides along with the seed triangle: the fit itself only
    // wants the triangle, but the spot that was clicked is what gets marked on
    // the part while the element is being made.
    const picks: [number, number, number][] = [...store.draft.picks, faceVertices]
    const points = [...store.draft.pickPoints, hit.point]
    store.setDraftPicks(picks, points)
    void runDraftFit(store.draft.kind, picks)
  }

  /** A spot clicked on the part while a section is being made: the plane
   *  slides there, its direction and tilt kept, to pass through the point. */
  const moveSectionTo = (point: Vec3) => {
    const store = useStore.getState()
    const section = store.sectionDraft
    if (!section) return
    if (!section.axis) {
      store.setStatus('Choose what to cut across first — an element or a coordinate plane — then click the scan to move the plane there.')
    } else if (isShadow(section)) {
      store.setStatus('A shadow is the same outline wherever its plane lies — it is drawn in the middle of the part.')
    } else {
      const offset = offsetThrough(section.axis, point)
      if (offset !== null) store.setSectionDraftOffset(offset)
    }
  }

  /** A viewport click that landed on an existing element: hand it to whichever
   *  editor is collecting references — the dimension draft, or a construction
   *  draft's slots. Clicking an element that is already used takes it out. */
  const handleElementPick = (id: number, clientX = 0, clientY = 0) => {
    if (commandRunning()) return
    // A plugin that has armed a pick of its own takes the click first.
    for (const r of runtimesRef.current) if (r.claimElementPick?.(id)) return
    const store = useStore.getState()
    // A section's cut, clicked while a dimension takes it as a plane.
    if (store.dimDraft && !store.draft && store.sections.some((sec) => sec.id === id)) {
      store.selectDimensionElement(id)
      return
    }
    // A section's cut, clicked while a construction has a plane slot open,
    // stands in as the plane it was cut on.
    const sec = store.draft ? store.sections.find((x) => x.id === id) : undefined
    const el: { kind: ElementKind; name: string } | undefined = sec
      ? { kind: 'plane', name: sec.name }
      : store.elements.find((e) => e.id === id && e.fit)
    if (!el) return
    // A plugin's workspace takes the click as it will.
    const plugin = activeRef.current
    if (plugin?.elementPick) {
      plugin.elementPick(id, clientX, clientY)
      return
    }
    // Over an element map the elements on offer are drawn on the part precisely
    // so that one can be chosen by clicking it, which is the whole setup here.
    if (useShell.getState().workspace === 'deviation') {
      if (useDeviation.getState().source === 'element') handleSelectTarget(id)
      return
    }
    // A section being made takes the element to cut along; clicking the one
    // already chosen lets it go again. One with no direction is a spot on
    // the part like any other once the plane has one: the plane moves there.
    if (store.sectionDraft && !store.draft) {
      if (!canCutAlong(el.kind)) {
        const hit = store.sectionDraft.axis ? sceneRef.current?.scanHitAt(clientX, clientY) : null
        if (hit) {
          moveSectionTo(hit.point)
          return
        }
        store.setStatus(
          `${el.name} has no direction to cut across — choose a plane, cylinder, cone, line or circle.`,
        )
        return
      }
      store.setSectionDraftRef(store.sectionDraft.ref === id ? null : id)
      return
    }
    if (store.draft) {
      const method = creationMethod(store.draft.kind, store.draft.method)
      if (method.mode !== 'construct') return
      if (blockedRefs(store.draft.editId, store.elements).has(id)) {
        store.setStatus(
          id === store.draft.editId
            ? `${el.name} cannot be built on itself.`
            : `${el.name} is built on the element being edited — it cannot be a source of it.`,
        )
        return
      }
      const usedSlot = store.draft.refs.indexOf(id)
      if (store.draft.method === 'line-average' && usedSlot >= 0) {
        store.setDraftRefs(store.draft.refs.filter((ref): ref is number => ref !== null && ref !== id))
        return
      }
      if (usedSlot >= 0) {
        store.setDraftRef(usedSlot, null)
        return
      }
      // A slot takes the click when the element plays its role — and, for the
      // slots narrowed to specific kinds (the cylinder of an intersection
      // circle), when it is one of those kinds. A circle plays the point role
      // on a click but also provides an axis, so slots of either kind take it.
      const fitsSlot = (sl: typeof method.slots[number]) =>
        (sl.role === roleOf(el.kind) || sl.also === roleOf(el.kind) || (sl.role === 'axis' && el.kind === 'circle')) &&
        (!sl.kinds || sl.kinds.includes(el.kind))
      if (store.draft.method === 'line-average' && fitsSlot(method.slots[0])) {
        store.setDraftRefs([...store.draft.refs.filter((ref): ref is number => ref !== null), id])
        return
      }
      const waiting = store.draft.pickSlot
      const slot = waiting != null && method.slots[waiting] && fitsSlot(method.slots[waiting])
        ? waiting
        : method.slots.findIndex((sl, i) => store.draft!.refs[i] === null && fitsSlot(sl))
      if (slot >= 0) store.setDraftRef(slot, id)
      else store.setStatus(`No open slot takes ${el.name} in this construction.`)
      return
    }
    if (store.alignDraft) {
      store.selectAlignmentElement(id)
      // The tree follows the view inside the tool too: the row of what was
      // clicked is the selected one.
      useShell.getState().setSelection([`element:${id}`])
      return
    }
    if (store.dimDraft) store.selectDimensionElement(id)
    else if (!useShell.getState().extractOpen && !store.busy) {
      // The tree follows the view: the clicked element is the selected row.
      useShell.getState().setSelection([`element:${id}`])
      useExplorer.getState().setFocus(`core:element:${id}`)
      handleEditElement(id)
      useMark.getState().setGesture(null)
    }
  }

  /** Re-open an element in the box it was created in. Everything it was made
   *  from comes back with it — the seeds re-fit into a live preview, a
   *  hand-marked surface goes back onto the part under the marking tools, a
   *  construction's references and numbers into their fields — so changing it
   *  is the same work as making it was. */
  const handleEditElement = (id: number) => {
    const store = useStore.getState()
    const el = store.elements.find((e) => e.id === id)
    if (!el) return
    // QUICKSURFACE's Lock: a locked element is not moved until unlocked.
    if (el.locked) { store.setStatus(`${el.name} is locked. Right-click it in Objects and choose Unlock to edit it.`); return }
    clearPreview()
    clearPaint()
    store.editElement(id)
    const draft = useStore.getState().draft
    if (!draft) return
    const method = creationMethod(draft.kind, draft.method)
    if (takesSurface(method)) {
      if (draft.selection) {
        // Straight back onto the part, in the element's own colour: the brush
        // arms itself around it on the next render.
        sceneRef.current?.setPaintedVertices(draft.selection, EXTRACT_MARK_COLOR)
        useMark.getState().setCount(draft.selection.length)
      } else if (method.mode === 'fit' && draft.picks.length > 0) {
        // Back on the part go the spots the element was measured from. Only the
        // seed triangles are kept — an element outlives the session it was made
        // in — so each marker sits in the middle of its triangle rather than on
        // the pixel that was clicked, which is well inside the click itself.
        store.setDraftPickPoints(sceneRef.current?.pickPointsOf(draft.picks) ?? [])
        void runDraftFit(draft.kind, draft.picks)
      }
    }
    store.setStatus(
      method.mode === 'construct'
        ? `Editing ${el.name} — change its sources or numbers, then save.`
        : draft.selection
          ? `Editing ${el.name} — add to or rub out the marked surface, then save.`
          : method.mode === 'pick'
            ? draft.kind === 'point'
              ? `Editing ${el.name} — click the scan to move the point, then save.`
              : `Editing ${el.name} — click the scan to pick a fresh set of points, then save.`
            : `Editing ${el.name} — click the scan to re-pick the surface, then save.`,
    )
  }

  /** "+ Pick point on scan…" inside the dimension editor: start a point draft
   *  whose committed element drops into the waiting slot. */
  const handleDimensionPick = (slot: number) => {
    clearPreview()
    useStore.getState().beginDimensionPick(slot)
    useStore.getState().setStatus('Click the point on the scan you want to measure to.')
  }

  /** Switch between clicking a point and marking the surface by hand. Both
   *  start the fit over: what one of them collected means nothing to the
   *  other. */
  /** Extract primitives, step 2: the type clicked is fitted to the area
   *  selected in step 1 and previewed until Create or Create & Stay. */
  const [extractFitting, setExtractFitting] = useState(false)
  /** The primitive fitted in Extract primitives and shown, not yet created. */
  const [extractPreview, setExtractPreview] = useState<{ kind: ElementKind; sigma: number | null; selection: Uint32Array; problem?: string; autoChoice?: AutoChoice; autoCoincident?: boolean } | null>(null)
  const createExtracted = (stay = true) => {
    const draft = useStore.getState().draft
    if (extractPreview && !extractPreview.problem && (draft?.fit?.kind === 'cone' || draft?.fit?.kind === 'cylinder')) {
      useStore.setState({ draft: { ...draft, fit: { ...draft.fit, solid: useExtract.getState().solid } } })
    }
    const made = extractPreview && !extractPreview.problem ? handleConfirmDraft() : null
    if (!extractPreview || made === null) return false
    // Ordinary primitive editing keeps the same type armed after a commit.
    // Extraction owns the next type choice; a fresh hidden draft blocks it.
    if (useStore.getState().draft) useStore.getState().cancelDraft()
    // Named as the Objects tree names it — Plane(1).
    const madeElement = useStore.getState().elements.find((e) => e.id === made)
    const name = madeElement?.name ?? extractPreview.kind[0].toUpperCase() + extractPreview.kind.slice(1)
    // Held by Auto Constrain or a constraint: said once more as it is kept, as a
    // tolerance read on it will say (1.3.74).
    const hold = madeElement?.fit?.constraint ? ` It is held ${madeElement.fit.constraint.to}.` : ''
    setExtractPreview(null)
    useExtract.getState().setAnalysed(null)
    clearPaint()
    useStore.getState().setStatus(stay ? `${name} created.${hold} Select the next area, or Close.` : `${name} created.${hold}`)
    return true
  }
  /** Clear the fit, keeping the marked area available for the next type. */
  const clearExtractedPreview = () => {
    if (!extractPreview || extractFitting) return
    const selection = extractPreview.selection.slice()
    handleCancelDraft()
    setExtractPreview(null)
    useExtract.getState().setAnalysed(null)
    sceneRef.current?.setPaintedVertices(selection, EXTRACT_MARK_COLOR)
    useMark.getState().setCount(selection.length)
    useStore.getState().setStatus('Preview cleared — the selected area is kept. Choose a primitive type to fit it again.')
  }
  /** The fit held to the constraint chosen in step 2 and, with Auto Constrain on,
   *  snapped to the primitives already made — measured again on the same marked
   *  points. Null when nothing applies. */
  const constrainedPreview = (fit: FitData, selection: Uint32Array): { fit: FitData; notes: string[]; autoChoice?: AutoChoice; problem?: string } | null => {
    const ex = useExtract.getState()
    const pos = sceneRef.current?.scanPositions()
    if (ex.constraint === 'none' && !ex.autoConstrain) return null
    if (!pos || !canConstrain(fit)) return ex.constraint === 'none' ? null : { fit, notes: [], problem: 'This primitive cannot use the selected direction.' }
    let next = fit
    const notes: string[] = []
    // Refit on the points the free fit kept, not the whole marking: the
    // outliers it dropped must stay dropped (QUICKSURFACE keeps a coaxial
    // cylinder's radius; 0.0.147 re-admitted them and moved it 0.0018 mm).
    const used = draftUsed.current
    if (used && used.length >= 3 && used.length <= selection.length) selection = used
    if (ex.constraint !== 'none') {
      const refs = useStore.getState().elements.filter((e) => e.fit).map((e) => ({ id: e.id, name: e.name, fit: e.fit as FitData }))
      const label = constraintLabel(ex.constraint, refs, fit.kind).toLowerCase()
      const held = constrainFit(next, pos, selection, ex.constraint, refs, ex.coincidentAxis)
      if (held) {
        const coincident = ex.coincidentAxis && canHoldCoincidentAxis(fit, ex.constraint, refs)
        notes.push(coincident ? `${label}, coincident axis` : label)
        // Recorded on the fit, so a tolerance read on it can say so (1.3.74).
        next = { ...held, constraint: { to: notes.join(', '), auto: false, coincident: coincident || ex.constraint.startsWith('center-') } }
      }
      else return { fit, notes, problem: `Cannot fit the selection ${label}.` }
    } else if (ex.autoConstrain) {
      const others = useStore.getState().elements.filter((e) => e.fit).map((e) => ({ id: e.id, name: e.name, fit: e.fit as FitData }))
      const auto = autoConstrainFit(next, pos, selection, others, { tiltDeg: ex.tiltDeg, coincidenceMm: ex.coincidenceMm })
      if (!auto.notes.length) return null
      const coincident = auto.fit.kind === 'sphere' || auto.notes.some((n) => n.startsWith('coincident with') || n.startsWith('on the '))
      // A sphere is held at a centre: the origin's, or another sphere's.
      const to = auto.fit.kind === 'sphere' ? (auto.choice?.id === 'origin' ? 'at the origin' : `at the centre of ${auto.notes[0]}`) : auto.notes.join(', ')
      return { fit: { ...auto.fit, constraint: { to, auto: true, coincident } }, notes: auto.notes, autoChoice: auto.choice }
    }
    return next === fit && notes.length === 0 ? null : { fit: next, notes }
  }
  /** Recount the fit selection and apply the entered tolerance to the scan. */
  const applyExtractAnalysis = () => {
    const fit = useStore.getState().draft?.fit
    const pos = sceneRef.current?.scanPositions()
    if (!extractPreview || !fit || !pos) return
    const ex = useExtract.getState()
    const { far, worst } = pointsBeyond(fit, pos, extractPreview.selection, ex.analysisMm)
    ex.applyAnalysis()
    const units = boundLength(usePrefs.getState().units)
    ex.setAnalysed({ far: far.length, total: extractPreview.selection.length, worst })
    useStore.getState().setStatus(`${far.length.toLocaleString('en-US')} of ${extractPreview.selection.length.toLocaleString('en-US')} marked points lie more than ${units.fmt(ex.analysisMm, 3)} from the ${extractPreview.kind} — the worst ${units.fmt(worst, 3)}.`)
  }
  /** Analysis off, or its tolerance changed: the marked area comes back whole. */
  const clearExtractAnalysis = () => {
    const ex = useExtract.getState()
    if (!ex.analysed || !extractPreview) return
    ex.setAnalysed(null)
    sceneRef.current?.setPaintedVertices(extractPreview.selection, EXTRACT_MARK_COLOR)
    useMark.getState().setCount(extractPreview.selection.length)
  }
  const handleExtractType = async (kind: ElementKind) => {
    // While Analysis shows only the far points, the marked area is the one the
    // preview was fitted to.
    const selection = (useExtract.getState().analysed && extractPreview ? extractPreview.selection : sceneRef.current?.paintedVertices()) ?? new Uint32Array(0)
    // What is fitted, as QUICKSURFACE fits it: every marked vertex, each once,
    // no outliers dropped (test-models: basic_part's and bearinghousing's
    // planes; machine_part's hole, whose held cylinder lands on native's radius
    // and axis within 2e-6 mm and on the fit RMS QUICKSURFACE saves to 2e-11).
    useExtract.getState().setAnalysed(null)
    const store = useStore.getState()
    if (extractFitting) return
    // Another type while one is previewed: drop that preview and fit this one.
    if (extractPreview) { if (store.draft) store.cancelDraft(); setExtractPreview(null) }
    if (selection.length === 0 || useStore.getState().draft) return
    setExtractFitting(true)
    try {
      store.startDraft(kind)
      if (kind === 'line') store.setDraftMethod('fit')
      store.setSelectMode('paint')
      useStore.setState((s) => (s.draft ? { draft: { ...s.draft, settings: { ...s.draft.settings, sigma: 0, extractPrimitive: true } } } : {}))
      await runDraftPaintFit(kind, selection)
      let d = useStore.getState().draft
      const held = d && d.status !== 'failed' && d.fit ? constrainedPreview(d.fit, selection) : null
      if (held?.problem) {
        store.cancelDraft()
        setExtractPreview({ kind, sigma: null, selection, problem: held.problem })
        sceneRef.current?.setPaintedVertices(selection, EXTRACT_MARK_COLOR)
        useMark.getState().setCount(selection.length)
        store.setStatus(held.problem + ' Change the constraint or mark a different area.')
        return
      }
      if (held) {
        useStore.setState((s) => (s.draft ? { draft: { ...s.draft, fit: held.fit } } : {}))
        d = useStore.getState().draft
      }
      // As in QUICKSURFACE, a new extraction is drawn past the selected patch.
      // Carried as the draft's extension, so the fit stays the measurement and
      // the preview, grips, Create, save, undo and export all read the same
      // numbers. Computed from this (possibly constrained) fit and set, never
      // added: every type click starts a fresh draft, so a refit cannot stack it.
      const positions = d?.fit?.kind === 'plane' ? sceneRef.current?.scanPositions() : undefined
      const extractExtent = d?.status === 'ready' ? defaultExtractExtension(d.fit, positions ? { positions, selection } : undefined) : undefined
      if (extractExtent) {
        useStore.setState((s) => (s.draft ? { draft: { ...s.draft, extend: extractExtent } } : {}))
        d = useStore.getState().draft
      }
      if (d && d.status !== 'failed') {
        // As in QUICKSURFACE: the fit is a preview until Create.
        setExtractPreview({ kind, sigma: d.fit?.sigma ?? null, selection, autoChoice: held?.autoChoice, autoCoincident: !!held?.notes.some((n) => n.startsWith('on the ')) })
        const name = kind[0].toUpperCase() + kind.slice(1)
        useStore.getState().setStatus(`${name} preview${d.fit?.sigma != null ? ` — σ ${boundLength(usePrefs.getState().units).fmt(d.fit.sigma, 4)}` : ''}${held?.notes.length ? ` — ${held.notes.join(', ')}` : ''}. Create to keep it, or pick another type.`)
        sceneRef.current?.setPaintedVertices(selection, EXTRACT_MARK_COLOR)
        useMark.getState().setCount(selection.length)
      } else {
        const why = d && 'message' in d ? String((d as { message?: string }).message ?? '') : ''
        useStore.getState().cancelDraft()
        useStore.getState().setStatus(`Could not fit a ${kind} to the selection${why ? `: ${why}` : '.'} The selection is kept — adjust it and try again.`)
        sceneRef.current?.setPaintedVertices(selection, EXTRACT_MARK_COLOR)
        useMark.getState().setCount(selection.length)
      }
    } finally {
      setExtractFitting(false)
    }
  }
  /** Hide Selected / Isolate / Show Hidden — QUICKSURFACE's selection options. */
  const handleHideTriangles = (which: 'selected' | 'unselected') => {
    const n = sceneRef.current?.hideTriangles(which) ?? 0
    if (n === 0) {
      useStore.getState().setStatus(which === 'selected' ? 'Select triangles first, then Hide Selected.' : 'Select the area to keep, then Isolate.')
      return
    }
    clearPaint()
    useShell.getState().setHiddenTriangles(n)
    useStore.getState().setStatus(`${n.toLocaleString('en-US')} triangles hidden — Show Hidden brings them back.`)
  }
  const handleInvertHidden = () => {
    const n = sceneRef.current?.invertHiddenTriangles() ?? 0
    if (n === 0) { useStore.getState().setStatus('Nothing is hidden — Hide Selected or Isolate first.'); return }
    useShell.getState().setHiddenTriangles(n)
    useStore.getState().setStatus(`Hidden and shown swapped — ${n.toLocaleString('en-US')} triangles hidden.`)
  }
  // Scan Data → Colors. One scan per project here, so Auto colorize gives it
  // the first colour of the series; Set Default Color takes it off.
  // The colour is the project's (store.scanTint, saved since 1.3.98); the
  // viewport wears it.
  const scanTint = useStore((s) => s.scanTint)
  const scanTinted = scanTint !== null
  useEffect(() => { sceneRef.current?.setScanTint(scanTint) }, [scanTint])
  const translucentOn = useStore((s) => s.translucent)
  const wireframeOn = useStore((s) => s.wireframe)
  const handleAutoColorize = () => useStore.getState().setScanTint([92, 200, 98])
  const handleDefaultColor = () => useStore.getState().setScanTint(null)
  const handleShowHidden = () => {
    sceneRef.current?.showHiddenTriangles()
    useShell.getState().setHiddenTriangles(0)
  }
  /** Snapshot to clipboard: the view as a PNG, saved as a file where the clipboard refuses it. */
  // Analysis → Surface Area / Volume: one readout of the whole scan, in the
  // display units, on the status line.
  const handleMeshReadout = (what: 'area' | 'volume') => {
    const g = sceneRef.current?.scanGeometry()
    const pos = g?.getAttribute('position')
    if (!g || !pos) return
    const positions = pos.array as Float32Array
    const indices = g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: pos.count }, (_, i) => i)
    const len = boundLength(usePrefs.getState().units)
    if (what === 'area') {
      useStore.getState().setStatus(`Surface area of the scan: ${len.area(triangleAreaSum(positions, indices))}.`)
      return
    }
    let v6 = 0
    for (let t = 0; t + 2 < indices.length; t += 3) v6 += tetraVolume6(positions, indices[t] * 3, indices[t + 1] * 3, indices[t + 2] * 3)
    useStore.getState().setStatus(`Volume of the scan: ${len.vol(Math.abs(v6) / 6)} — exact only for a closed (watertight) mesh.`)
  }

  /** The scan row's Properties: QUICKSURFACE's mesh dialog (name, points,
   *  triangles, size along X/Y/Z, volume), in the display units. */
  const scanProperties = (): (readonly [string, string])[] => {
    const s = useStore.getState()
    const g = sceneRef.current?.scanGeometry()
    const pos = g?.getAttribute('position')
    const len = boundLength(usePrefs.getState().units)
    const rows: (readonly [string, string])[] = [['Name', (s.fileName ?? 'Scan').replace(/\.[^.]+$/, '')], ['File', s.fileName ?? '—'], ['Points', s.vertexCount.toLocaleString('en-US')], ['Triangles', s.triangleCount.toLocaleString('en-US')]]
    if (g && pos) {
      g.computeBoundingBox()
      const box = g.boundingBox
      if (box) rows.push(['X', len.fmt(box.max.x - box.min.x, 3)], ['Y', len.fmt(box.max.y - box.min.y, 3)], ['Z', len.fmt(box.max.z - box.min.z, 3)])
      const positions = pos.array as Float32Array
      const indices = g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: pos.count }, (_, i) => i)
      let v6 = 0
      for (let t = 0; t + 2 < indices.length; t += 3) v6 += tetraVolume6(positions, indices[t] * 3, indices[t + 1] * 3, indices[t + 2] * 3)
      rows.push(['Surface area', len.area(triangleAreaSum(positions, indices))], ['Volume', `${len.vol(Math.abs(v6) / 6)} (closed mesh only)`])
    }
    return rows
  }
  const scanColor = (hex: string) => {
    const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number]
    useStore.getState().setScanTint(rgb)
  }

  const handleSnapshot = async () => {
    const scene = sceneRef.current
    if (!scene) return
    try {
      const bytes = await scene.capture()
      const blob = new Blob([new Uint8Array(bytes)], { type: 'image/png' })
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
        useStore.getState().setStatus('Snapshot copied to the clipboard — paste it into a document or an image editor.')
      } catch {
        const a = document.createElement('a')
        a.href = URL.createObjectURL(blob)
        a.download = 'quick-scan-snapshot.png'
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 10000)
        useStore.getState().setStatus('The clipboard refused the picture — the snapshot was saved as a PNG instead.')
      }
    } catch (e) {
      useStore.getState().setError(`Snapshot failed: ${e instanceof Error ? e.message : String(e)}`)
    }
  }
  /** File → Import CAD: the STEP or IGES file goes to the CAD plugin as bodies once its kernel is up. */
  const handleImportCad = (file: File) => {
    const blockedImport = () => {
      if (useDocumentOrder.getState().rollbackAt === null) return false
      useStore.getState().setStatus('Restore End of Model in History before importing CAD into this document.')
      return true
    }
    if (blockedImport()) return
    if (!runtimesRef.current.some((r) => r.importCad)) {
      if (isIgesFile(file.name)) useStore.getState().setError(`${file.name} is an IGES file, which only the CAD tools read — they are not loaded in this build.`)
      else void openFile(file)
      return
    }
    useShell.getState().setWorkspace('reverse')
    useStore.getState().setStatus(`Preparing the CAD tools to import ${file.name}…`)
    let tries = 0
    const attempt = () => {
      if (blockedImport()) return
      if (runtimesRef.current.find((r) => r.importCad)?.importCad?.(file)) {
        useStore.getState().setStatus(`Importing ${file.name} as CAD bodies.`)
        return
      }
      if (++tries > 240) {
        useStore.getState().setError(`The CAD tools did not get ready to import ${file.name}. Try File › Import CAD again.`)
        return
      }
      setTimeout(attempt, 250)
    }
    attempt()
  }
  /** Each Prepare Scan step opens the tool it guides through. */
  const handlePrepareStep = async (step: number | null, keepSymmetry = false) => {
    const shell = useShell.getState()
    if (shell.editScanOpen && active?.commitPanelEdits && !await active.commitPanelEdits()) return
    if (shell.prepareStep === 1 && useStore.getState().draft?.status === 'fitting') return
    if (keepSymmetry && (useStore.getState().draft?.params.length ?? 0) >= 6 && !handleConfirmDraft()) return
    if (shell.extractOpen) closeExtract()
    if (useStore.getState().alignDraft) useStore.getState().cancelAlignment()
    if (useStore.getState().draft) handleCancelDraft()
    if (step === 0) shell.openEditScan(true)
    else {
      shell.setWorkspace('elements')
      if (step === 1) {
        handleStartDraft('plane')
        useStore.getState().setDraftMethod('plane-symmetry')
      }
      if (step === 2) shell.setExtractOpen(true)
      if (step === 3) handleStartAlignment()
      shell.setPrepareStep(step)
      shell.setInspectorOpen(step !== null)
    }
  }
  const closeExtract = () => {
    useShell.getState().setExtractOpen(false)
    // Close ends the mode entirely, as QUICKSURFACE's does: no element editor
    // is left open to grey out the ribbon.
    if (useStore.getState().draft) useStore.getState().cancelDraft()
    setExtractPreview(null)
    useExtract.getState().setAnalysed(null)
    clearPaint()
    useMark.getState().setGesture(null)
  }

  const handleSelectMode = (mode: SelectMode) => {
    const store = useStore.getState()
    if (mode === store.selectMode) return
    clearPreview()
    clearPaint()
    store.setSelectMode(mode)
    if (store.draft) store.setDraftPicks([])
    store.setStatus(
      mode === 'paint' ? PICK_MARK_TOOL_STATUS : 'Click a point on the surface you want to measure.',
    )
  }

  /** The box emptied and the kind kept in hand — Escape's first step on a
   *  new draft with picks in it. */
  const handleRestartDraft = () => {
    const store = useStore.getState()
    const draft = store.draft
    if (!draft || draft.editId !== undefined) return
    clearPreview()
    clearPaint()
    store.restartDraft()
    const method = creationMethod(draft.kind, draft.method)
    store.setStatus(method.mode === 'construct' ? 'Select the source elements in the panel.' : method.hint)
  }

  const handleUndoPick = () => {
    const store = useStore.getState()
    if (!store.draft || store.draft.picks.length === 0) return
    const kind = store.draft.kind
    const method = creationMethod(kind, store.draft.method)
    const picks = store.draft.picks.slice(0, -1)
    const points = store.draft.pickPoints.slice(0, -1)
    store.setDraftPicks(picks, points)
    clearPreview()
    if (picks.length === 0) return
    if (method.mode === 'pick') {
      if (points.length >= (method.minPicks ?? 1)) runPickFit(points)
    } else {
      void runDraftFit(kind, picks)
    }
  }

  /** The draft put aside with its marking, back where it was: the marking
   *  goes back onto the part in the draft's colour and the draft is measured
   *  on it again — a fit re-fits, a search of the scan starts over on it. */
  const handleRestoreDraft = () => {
    const store = useStore.getState()
    const selection = store.discarded?.selection
    if (!selection || store.draft) return
    clearPreview()
    clearPaint()
    store.restoreDraft()
    const draft = useStore.getState().draft
    if (!draft) return
    // Straight back onto the part; the brush arms itself around it on the
    // next render, the way a re-opened element's marking does.
    sceneRef.current?.setPaintedVertices(selection, EXTRACT_MARK_COLOR)
    useMark.getState().setCount(selection.length)
    const method = creationMethod(draft.kind, draft.method)
    if (method.mode === 'fit') void runDraftPaintFit(draft.kind, selection)
    else useStore.getState().setDraftSelection(selection)
    const editing = draft.editId !== undefined
    useStore
      .getState()
      .setStatus(
        `${editing ? 'The edit is' : `The ${elementKindInfo(draft.kind).noun} is`} back with its ${selection.length.toLocaleString('en-US')} marked points — add to or rub out the marking, then ${editing ? 'save' : 'create'}.`,
      )
  }

  // ---- Sections ------------------------------------------------------------

  const handleStartSection = () => {
    // The store first, as in handleCancelDraft: an element draft this closes
    // is put aside with its marking, if it has one.
    useStore.getState().startSection()
    clearPreview()
    clearPaint()
    useStore
      .getState()
      .setStatus(
        'Click the element or coordinate plane to cut along in the viewport, or choose it in the panel.',
      )
  }

  const handleEditSection = (id: number) => {
    useStore.getState().editSection(id)
    clearPreview()
    clearPaint()
    const sec = useStore.getState().sections.find((x) => x.id === id)
    if (sec)
      useStore
        .getState()
        .setStatus(`Editing ${sec.name} — slide or tilt the plane, click the scan to move it there, or choose another element, then save.`)
  }

  const handleDeleteSection = (id: number) => useStore.getState().removeSection(id)

  const handleCancelSection = () => {
    useStore.getState().cancelSection()
    useStore.getState().setStatus('')
  }

  /** Create the section — and put it on the 2D sheet, so switching to that
   *  workspace finds it there rather than the image it was measuring before.
   *  An edit leaves the sheet where it is. */
  const handleConfirmSection = () => {
    const store = useStore.getState()
    if (!sectionDraftReady(store.sectionDraft)) return
    const editing = store.sectionDraft?.editId !== undefined
    const id = store.commitSection()
    if (id === null) return
    if (!editing) useFlat.getState().setSubject({ kind: 'section', id })
    const sec = useStore.getState().sections.find((x) => x.id === id)
    useStore
      .getState()
      .setStatus(
        `${sec?.name ?? 'Section'} ${editing ? 'updated' : 'created'} — measure it in the 2D Measure workspace.`,
      )
  }

  /** A click on one of the coordinate planes offered while the section has
   *  nothing to cut across: the plane is taken there. */
  const handleWorldPlanePick = (axis: WorldAxis) => {
    const store = useStore.getState()
    if (store.alignDraft?.referencePickSlot) {
      store.selectAlignmentElement(axis === 'x' ? -1001 : axis === 'y' ? -1002 : -1003)
      return
    }
    if (!store.sectionDraft || store.draft) return
    store.setSectionDraftRef(axis)
  }

  // Changing "Used points" is a change to the open draft alone: it re-fits on
  // the surface it already has, and every other element keeps the cut-off it
  // was measured with. The choice is also remembered for the next new element.
  const handleDraftSigma = (k: SigmaPreset) => {
    useStore.getState().setDraftSigma(k)
    refitDraft()
  }
  // A known diameter typed in or cleared works the same way: the draft alone
  // re-fits on the surface it has, now holding it or no longer.
  const handleDraftKnownDiameter = (mm: number | undefined) => {
    useStore.getState().setDraftKnownDiameter(mm)
    refitDraft()
  }
  const refitDraft = () => {
    const store = useStore.getState()
    const draft = store.draft
    if (!draft || creationMethod(draft.kind, draft.method).mode !== 'fit') return
    if (draft.selection) void runDraftPaintFit(draft.kind, draft.selection)
    else if (draft.picks.length > 0) {
      // The picks are unchanged and so are the marks on them — only how
      // the fit is made moved.
      store.setDraftPicks(draft.picks, draft.pickPoints)
      void runDraftFit(draft.kind, draft.picks)
    }
  }

  // Where the side being dragged stood when the drag began. The viewport
  // reports how far the grip has come rather than where it is, so every move
  // is start + delta — which is what lets a drag run into the clamp and come
  // back out again without losing anything on the way.
  const extendStart = useRef<Record<string, number>>({})
  /** A grip is held: the span moves every frame, and a fit confined to it
   *  waits for the hand to let go rather than running under it. */
  const extendDragging = useRef(false)
  const refitAfterDrag = useRef(false)
  /** The line a section plane slid along when a ring was taken hold of, and
   *  the axis the ring turns it about: every move turns that line by the
   *  whole angle so far, so the plane never drifts under a hand that goes
   *  back and forth. */
  const turnStart = useRef<{ axis: CutAxis; about: Vec3; offset: number } | null>(null)
  const pathDrag = useRef<{ distance: number; length: number; relative: boolean } | null>(null)
  const handleExtendDrag =(side: GripSide, delta: number, phase: 'start' | 'move' | 'end', pointer?: { x: number; y: number }) => {
    if (side === 'construct-path') {
      const store = useStore.getState()
      const draft = store.draft
      if (phase === 'end' || draft?.method !== 'plane-path' || draft.status !== 'ready') {
        pathDrag.current = null
        return
      }
      if (phase === 'start') {
        const { length } = pathStation(draft.params)
        const relative = Boolean(draft.params[1])
        pathDrag.current = { relative, length, distance: relative ? length * draft.params[0] / 100 : draft.params[0] }
        useStore.setState({ draft: { ...draft, pathOffset: undefined } })
      } else if (pathDrag.current) {
        const { distance, relative, length } = pathDrag.current
        const moved = Math.min(length, Math.max(0, distance + delta))
        store.setDraftParams([relative ? 100 * moved / length : moved, ...draft.params.slice(1)], draft.note)
      }
      return
    }
    if (side.startsWith('align-')) { useInteractiveAlign.getState().drag(side, delta, phase); return }
    // A plugin's manipulator — see PluginRuntime.gripDrag.
    for (const r of runtimesRef.current) if (r.gripDrag?.(side, delta, phase, pointer)) return
    if (side === 'planeRotate') {
      const store = useStore.getState()
      if (store.draft?.fit?.kind !== 'plane') return
      if (phase === 'start') extendStart.current[side] = store.draft.extend?.kind === 'plane' ? store.draft.extend.rotation ?? 0 : 0
      else if (phase === 'move') store.setDraftPlaneRotation(extendStart.current[side] + delta)
      return
    }
    // A plugin's grip no plugin took has nowhere to go.
    if (!isCoreSide(side)) return
    const store = useStore.getState()
    // A section plane's gizmo is the section being made's while one is open,
    // and the section view's otherwise — see SceneManager.applyPlaneHandles.
    const view = useSectionView.getState()
    const plane = store.sectionDraft
      ? {
          axis: store.sectionDraft.axis,
          offset: store.sectionDraft.offset,
          frame: store.sectionDraft.frame,
          setOffset: store.setSectionDraftOffset,
          setAxis: store.setSectionDraftAxis,
        }
      : view.on
        ? { axis: view.axis, offset: view.offset, frame: sectionViewFrames(view)?.gizmo ?? null, setOffset: view.setOffset, setAxis: view.setAxis }
        : null
    // The arrow on a section plane: the drag slides it along its normal, and
    // the worker cuts a section being made again behind it — see useSections.
    if (side === 'offset') {
      if (!plane) return
      if (phase === 'start') extendStart.current[side] = plane.offset
      else if (phase === 'move') plane.setOffset(extendStart.current[side] + delta)
      return
    }
    // A ring on it: the drag tilts the plane about one of its own axes,
    // through the point the gizmo sits on. `delta` is degrees.
    if (side === 'tiltU' || side === 'tiltV') {
      if (!plane?.axis || !plane.frame) return
      if (phase === 'start') {
        turnStart.current = {
          axis: plane.axis,
          about: side === 'tiltU' ? plane.frame.basisU : plane.frame.basisV,
          offset: plane.offset,
        }
      } else if (phase === 'move' && turnStart.current) {
        const t = turnStart.current
        plane.setAxis(turnAxis(t.axis, t.offset, t.about, delta))
      } else if (phase === 'end') {
        turnStart.current = null
      }
      return
    }
    const fit = store.draft?.fit
    if (!isExtendable(fit)) return
    if (phase === 'start') {
      extendStart.current[side] = sideValue(extensionOf(fit, store.draft?.extend), side)
      extendDragging.current = true
      refitAfterDrag.current = false
    } else if (phase === 'move') {
      store.setDraftExtend(side, extendStart.current[side] + delta)
    } else {
      extendDragging.current = false
      if (refitAfterDrag.current) {
        refitAfterDrag.current = false
        void refitDraftInWindow()
      }
    }
  }

  // With the fit confined to the drawn span, the two extend numbers are part
  // of the recipe: whenever they change with the option on, or the option is
  // switched either way, the draft measures again. Keyed on the span itself
  // rather than the extension, so a plane's edges and a cylinder's ends with
  // the option off never trigger it. What a draft opens with is what its fit
  // was made with — the first key of a draft's life is recorded, not acted
  // on. A field commits once and re-fits at once; a grip changes the span on
  // every move and re-fits once, when it is let go.
  const draftOpen = useStore((s) => s.draft !== null)
  const windowKey = useStore((s) => {
    const w = fitWindow(s.draft?.extend)
    return w ? `${w.start}:${w.end}` : ''
  })
  const seenWindow = useRef<string | null>(null)
  useEffect(() => {
    if (!draftOpen) {
      seenWindow.current = null
      return
    }
    if (seenWindow.current === null || seenWindow.current === windowKey) {
      seenWindow.current = windowKey
      return
    }
    seenWindow.current = windowKey
    if (extendDragging.current) refitAfterDrag.current = true
    else void refitDraftInWindow()
    // Runs on the listed dependencies only, not on everything it reads.
  }, [draftOpen, windowKey])

  // Everything the scene is told after a render lives in useSceneSync; the
  // subscriptions here are the ones the JSX below still reads itself.
  const elements = useStore((s) => s.elements)
  const storeSections = useStore((s) => s.sections)
  const draft = useStore((s) => s.draft)
  const dimDraft = useStore((s) => s.dimDraft)
  const alignDraft = useStore((s) => s.alignDraft)
  const sectionDraft = useStore((s) => s.sectionDraft)
  // Whether a fit draft is collecting its surface by hand — it decides which
  // hint rides above the model.
  const painting = useStore(
    (s) =>
      s.selectMode === 'paint' &&
      s.draft !== null &&
      takesSurface(creationMethod(s.draft.kind, s.draft.method)),
  )
  const marking = useDeviation((s) => s.marking)
  const markGesture = useMark((s) => s.gesture)
  const workspace = useShell((s) => s.workspace)
  const range = useDeviation((s) => s.range)
  const maxDistance = useDeviation((s) => s.maxDistance)
  const bands = useDeviation((s) => s.bands)
  const thickLow = useThickness((s) => s.low)
  const thickHigh = useThickness((s) => s.high)
  const thickBands = useThickness((s) => s.bands)
  // Held stable across renders, because it is what tells the repaint in
  // useSceneSync whether anything actually changed.
  const thickScale = useMemo(
    () => thicknessScale(thickLow, thickHigh, thickBands),
    [thickLow, thickHigh, thickBands],
  )
  // How each map writes a number, wherever one is shown — on the scale, in the
  // hover label, on a pin. A deviation is signed against a zero that is the
  // whole point of it; a wall thickness is a plain positive length.
  // In the units shown, bare: the legend's head carries the unit word.
  const len = useLength()
  const mm = (v: number): string => formatSigned(v, len.units)
  const wall = (v: number): string => len.fmt(v, 3, { bare: true })
  const align = useDeviation((s) => s.align)
  const nominalName = useDeviation((s) => s.nominalName)
  const nominalIsCad = useDeviation((s) => s.nominalStep !== null)
  const nominalVisible = useDeviation((s) => s.showNominal)
  const picking = useDeviation((s) => s.picking)
  const split = useDeviation((s) => s.split)
  const hasThicknessMap = useThickness((s) => s.status === 'ready')

  useSceneSync({
    sceneRef,
    deviation,
    deviationRgb,
    referenceMap: maps.referenceMap,
    referenceRgb: maps.referenceRgb,
    elementField,
    elementRgb,
    fieldDirections,
    thickness,
    thicknessRgb,
    thickScale,
    plugin: active,
    cancelDraft: handleCancelDraft,
  })

  // Error toasts clear themselves.
  const errorText = useStore((s) => s.errorText)
  useEffect(() => {
    if (!errorText) return
    const t = setTimeout(() => useStore.getState().setError(null), 6000)
    return () => clearTimeout(t)
  }, [errorText])

  // Enter or a middle-mouse click confirms the pending element, Escape backs
  // out — the whole keymap lives in useGlobalShortcuts.
  // Every plugin's named ribbon actions in one lookup (ids are distinct per plugin).
  const ribbonActions = Object.assign({}, ...runtimes.map((r) => r.ribbonActions ?? {})) as NonNullable<PluginRuntime['ribbonActions']>
  useGlobalShortcuts({
    stopMarking: handleStopMarking,
    abortAlign,
    stopPicking,
    cancelDraft: handleCancelDraft,
    restartDraft: handleRestartDraft,
    confirmDraft: handleConfirmDraft,
    cancelSection: handleCancelSection,
    confirmSection: handleConfirmSection,
    viewFrom: (view) => sceneRef.current?.viewFrom(view),
    fitView: () => sceneRef.current?.fitToView(),
    deselectAll: clearPaint,
    cycleUnderCursor: (step) => sceneRef.current?.cycleUnderCursor(step) ?? false,
    viewTurn: (kind, deg) => sceneRef.current?.rotateView(kind, deg),
  })

  // Drag & drop anywhere.
  const { saveProject, saveProjectAs, packProject, confirmSaved, openProject, newProject, recovery } = useProject({
    sources,
    clientRef,
    sceneRef,
    elementScope,
    imports,
    commitScan,
    commitNominal,
    commitImage,
    runEdgeDetect: async () => { await runEdgeDetect() },
    runFit,
    runDeviation,
    runThickness,
    openWork: () => openWorkOf({ confirmDraft: handleConfirmDraft, confirmSection: handleConfirmSection }),
  })

  const dragging = useDragDrop({ openFile, openNominal, openImage, openProject, importCad: handleImportCad })
  // A file the address names — a shared link — goes the same way as a drop.
  useOpenFromAddress({ openFile, openNominal, openImage, openProject, importCad: handleImportCad })

  // The commands an agent runs (src/commands) work through the session, and
  // through the same handlers as the buttons for what only the browser has:
  // project files and the 2D sheet's image. Bound through a ref, as the
  // plugins' verbs are, since the handlers are this render's.
  const commandVerbs = useRef<{ project: ProjectHost; flat: FlatHost } | null>(null)
  commandVerbs.current = {
    project: {
      save: packProject,
      confirmSaved,
      open: (file, discard) => openProject(file, false, discard),
    },
    flat: {
      openImage,
      closeImage: () => commitImage(null),
      detectEdges: async (sensitivity) => {
        const flat = useFlat.getState()
        if (flat.subject.kind !== 'image' || !flatGrayRef.current) return flat.edgeCount
        // The answer is this detection's own: it waited on the stage's edge
        // counter before, so a section put on the sheet meanwhile answered
        // with the section's chain count (1.3.93). The effect above sees the
        // new sensitivity and leaves this run be.
        if (sensitivity !== flat.edgeSensitivity) flat.setEdgeSensitivity(sensitivity)
        // Overtaken — the slider, a new scale, another image: the newer
        // detection answers. None, and the image was closed.
        return edgeRunAnswer(runEdgeDetect(), () => edgeRunRef.current?.done)
      },
      edgeIndex: () => activeEdgeIndex(),
      sheet: flatSheetView,
      gray: () => (useFlat.getState().subject.kind === 'image' ? flatGrayRef.current : null),
      buildSvg: buildFlatSvgFile,
      buildDxf: buildFlatDxfFile,
    },
  }
  useEffect(() => {
    const verbs = () => commandVerbs.current!
    return installCommandHost({
      session,
      project: { save: () => verbs().project.save(), confirmSaved: (sha256, path) => verbs().project.confirmSaved?.(sha256, path) ?? false, open: (file, discard) => verbs().project.open(file, discard) },
      flat: {
        openImage: (file) => verbs().flat.openImage(file),
        closeImage: () => verbs().flat.closeImage(),
        detectEdges: (sensitivity) => verbs().flat.detectEdges(sensitivity),
        edgeIndex: () => verbs().flat.edgeIndex(),
        sheet: () => verbs().flat.sheet(),
        gray: () => verbs().flat.gray(),
        buildSvg: () => verbs().flat.buildSvg(),
        buildDxf: () => verbs().flat.buildDxf(),
      },
    })
  }, [session])

  // The agent connection, while it is switched on — see commands/bridge. A
  // pairing link in the address switches it on first.
  const agentLink = usePrefs((s) => s.agentLink)
  const agentPort = usePrefs((s) => s.agentPort)
  const agentToken = usePrefs((s) => s.agentToken)
  useEffect(() => {
    takePairingLink()
  }, [])
  useEffect(() => {
    if (!agentLink) return
    // The link's code comes with the link — see commands/agentLink.
    let stop: (() => void) | null = null
    let dropped = false
    void import('./commands/bridge').then(({ startBridge }) => {
      if (!dropped) stop = startBridge({ port: agentPort, token: agentToken })
    })
    return () => {
      dropped = true
      stop?.()
    }
  }, [agentLink, agentPort, agentToken])

  const handleCopy = () => {
    const store = useStore.getState()
    // Copied in the units shown; the agent's report is in millimetres.
    const units = usePrefs.getState().units
    const text = buildSummary(
      store.fileName ?? '',
      store.elements,
      evaluateDimensions(store.dimensions, dimensionRefsOf(store.elements, store.sections), surfaceSource, units),
      store.sections,
      units,
    )
    void navigator.clipboard?.writeText(text)
  }

  const handleDelete = (id: number) => {
    forgetSurface(id)
    sceneRef.current?.clearElement(id)
    useStore.getState().removeElement(id)
  }
  // The Elements panel's own delete asks the way the Objects panel's does,
  // listing everything built on the object (constructions, sketches on a
  // plane and what was made from them). With no browser up to ask, as before.
  const askDeleteElement = (id: number) => { if (explorerConfirms()) useExplorer.getState().requestDelete([`core:element:${id}`]); else handleDelete(id) }
  const askDeleteSection = (id: number) => { if (explorerConfirms()) useExplorer.getState().requestDelete([`core:section:${id}`]); else handleDeleteSection(id) }

  // The instruction of the moment rides above the model (app/stageHints);
  // everything else the tool has to say goes to the status strip.
  const fileName = useStore((s) => s.fileName)
  const backgroundStyle = useNavigationView((s) => s.background)
  useEffect(() => { sceneRef.current?.setBackgroundStyle(backgroundStyle) }, [backgroundStyle])
  const vertexCountLoaded = useStore((s) => s.vertexCount > 0)
  const draftMode = draft ? creationMethod(draft.kind, draft.method).mode : null
  const openSlotHint = openSlotHintOf({ draft, draftMode, sectionDraft, alignDraft, dimDraft, elements, sections: storeSections })
  const markCount = useMark((s) => s.count)
  const editingDraft = draft?.editId !== undefined
  const paintHint = paintHintOf({ draft, painting, markGesture, markCount, editingDraft })
  const interactiveAlignOpen = useInteractiveAlign(s => s.open)
  const stageHint = stageHintOf({ draft, draftMode, openSlotHint, painting, paintHint, editingDraft })
  const markHint = markHintOf({ marking, markGesture, markCount, source: useDeviation.getState().source })

  // The guided hints: which control is ringing is the control's own business
  // (usePulse), but the sentence that goes with it belongs on the stage, and
  // this is also where a workspace is retired once it has been carried through.
  // The other workspaces already say their outstanding step in a chip below, so
  // only the measure workspace's steps come from here.
  const hintText = useHintChip()

  const source = useDeviation((s) => s.source)
  const targetId = useDeviation((s) => s.targetId)
  // Whichever map this workspace is reading — the legend, the hover readout and
  // the pins all follow the source rather than whichever was measured last.
  const mapReady = useDeviation((s) =>
    s.source === 'element' ? s.elementStatus === 'ready' : s.mapStatus === 'ready',
  )
  const showHistogram = useDeviation((s) => s.showHistogram)
  const stats = useDeviation((s) => s.stats)
  const histogram = useDeviation((s) => s.histogram)
  // With the colour plot off the scale goes too, and the histogram and the
  // figures under it with it: it is the key to colours that are not on the part
  // any more, and the whole point of switching them off is to be left looking at
  // the part. Nothing is lost — the map is still measured, the reading under the
  // cursor still reports it, and the scale comes back exactly as it was.
  const showMap = useDeviation((s) => s.showMap)
  const onDeviation = workspace === 'deviation'
  const onThickness = workspace === 'thickness'
  const onFlat = workspace === 'flat'
  const flatImageName = useFlat((s) => s.imageName)
  const flatCalSource = useFlat((s) => s.calSource)

  // The two legends, built from the same instrument — they differ in the scale
  // they are read through and in which figures belong underneath.
  const deviationLegend: { scale: FieldScale; stats: LegendStat[] | null } = {
    scale: deviationScale(range, maxDistance, bands),
    stats: stats && [
      { label: 'min', value: mm(stats.min) },
      { label: 'max', value: mm(stats.max) },
      { label: 'mean', value: mm(stats.mean) },
      { label: 'RMS', value: wall(stats.rms) },
      { label: 'sigma', value: wall(stats.sigma) },
      {
        label: `±${wall(stats.tolerance)}`,
        value: stats.measured
          ? `${((stats.withinTolerance / stats.measured) * 100).toFixed(1)} %`
          : '—',
      },
      {
        label: 'matched',
        value: `${stats.measured.toLocaleString('en-US')} / ${stats.total.toLocaleString('en-US')}`,
        wide: true,
      },
    ],
  }
  const thickStats = useThickness((s) => s.stats)
  const thickHistogram = useThickness((s) => s.histogram)
  const thickShowHistogram = useThickness((s) => s.showHistogram)
  const thicknessLegend: { stats: LegendStat[] | null } = {
    stats: thickStats && [
      { label: 'min', value: wall(thickStats.min) },
      { label: 'max', value: wall(thickStats.max) },
      { label: 'mean', value: wall(thickStats.mean) },
      { label: 'sigma', value: wall(thickStats.sigma) },
      {
        label: `under ${lengthInputText(thickStats.limit, len.units)}`,
        value: thickStats.measured
          ? `${((thickStats.belowLimit / thickStats.measured) * 100).toFixed(1)} %`
          : '—',
      },
      {
        label: 'thin pts',
        value: thickStats.belowLimit.toLocaleString('en-US'),
      },
      {
        label: 'measured',
        value: `${thickStats.measured.toLocaleString('en-US')} / ${thickStats.total.toLocaleString('en-US')}`,
        wide: true,
      },
    ],
  }

  const scanGeometry = sceneRef.current?.scanGeometry() ?? null
  const nominalGeometry = sceneRef.current?.nominalGeometry() ?? null
  const references: RegistrationTarget[] = runtimes.flatMap(runtime => runtime.registrationTargets ?? [])
  const sectionSketches = runtimes.find(runtime => runtime.sectionSketches)?.sectionSketches
  if (nominalName && nominalGeometry?.index && nominalVisible) references.push({
    id: 'external-reference', name: nominalName, kind: nominalIsCad ? 'cad' : 'mesh', version: nominalGeometry,
    read: async () => [{
      positions: Float32Array.from(nominalGeometry.getAttribute('position').array),
      indices: Uint32Array.from(nominalGeometry.index!.array),
    }],
  })
  // Both parts, side by side, in two viewports held in one pose. Only where
  // there is a second part to stand beside the scan: measuring against a fitted
  // element there is no reference model in the question at all, and the point
  // picker has the stage to itself while it is up.
  const splitOpen =
    split && onDeviation && source === 'reference' && !picking && Boolean(nominalGeometry)
  // A plugin's workspace may put a view of its own beside the viewport.
  const pluginSplit = !picking && active?.split ? active.split : null
  const anySplit = splitOpen || pluginSplit !== null
  // Stable, so the readout's subscription is not torn down every render.
  const registerHover = useRef((fn: ((r: HoverReading | null) => void) | null) => {
    hoverSink.current = fn
  }).current
  const scanSlot: StartSlot = {
    role: 'Scan',
    what: 'The part as measured',
    name: fileName,
    onOpen: (f) => void openFile(f),
  }
  const startSlots: StartSlot[] =
    onDeviation && source === 'reference'
      ? [
          scanSlot,
          {
            role: 'Reference',
            what: 'The nominal CAD part — mesh or STEP',
            name: nominalName,
            accept: REFERENCE_ACCEPT,
            onOpen: (f) => void openNominal(f),
          },
        ]
      : [scanSlot]
  // The stage prompt is a front door and nothing else: it says what the
  // workspace is for and takes the first file. The moment there is a part to
  // look at it gets out of the way for good — a card over the model is a card
  // over the thing the user came to see, and whatever else the workspace still
  // needs has its own row in the panel to say so.
  const needsModels = !fileName && elements.length === 0 && !draft && !runtimes.some(r => r.canSave)
  const measuringGeometry = useMeasureTool(s => s.open) && runtimes.some(r => r.measure?.modes.some(mode => !mode.disabled))
  const [exampleBusy, setExampleBusy] = useState(false)
  const openExample = async (id: string) => {
    if (exampleBusy || useStore.getState().busy) return
    setExampleBusy(true)
    try {
      const file = await fetchReferenceExample(id)
      await openFile(file, 'mm') // units-ok: generated example mesh coordinates are millimetres, not display values.
    } catch (error) {
      useStore.setState({ errorText: error instanceof Error ? error.message : String(error) })
    } finally { setExampleBusy(false) }
  }
  const openSample = () =>
    fetchSampleScan()
      .then(openFile)
      .catch((e: unknown) => useStore.setState({ errorText: e instanceof Error ? e.message : String(e) }))

  return (
    <div className="app">
      <TopBar
        recovery={recovery}
        onNewProject={() => void newProject()}
        onSaveProject={saveProject}
        onSaveProjectAs={saveProjectAs}
        onOpenProject={openProject}
        onOpenScan={openFile}
        onOpenImage={openImage}
        onExportModel={() => { if (runtimes.some((r) => r.modelExport)) useShell.getState().setExportModelOpen(true); else handleExportStep() }}
        onExportMesh={handleExportMesh}
        onExportElements={exportElementsStepAs}
        onExportCloud={exportCloudAs}
        onImportCadFile={handleImportCad}
        savable={(fileName !== null && vertexCountLoaded) || elements.length > 0 || flatImageName !== null || runtimes.some((r) => r.canSave)}
      />
      {readout && <ExplorerProperties heading={readout.label} title={readout.subject} rows={[[readout.label, readout.value]]} onClose={() => setReadout(null)} />}
      <DesktopRibbon
        onRegionTool={region.open}
        scanKey={active?.scanKey}
        onExample={id => void openExample(id)}
        exampleBusy={exampleBusy}
        onView={(view) => sceneRef.current?.viewFrom(view)}
        onFitView={() => sceneRef.current?.fitToView()}
        currentPlane={() => {
          const scene = sceneRef.current
          return scene ? [...scene.viewDirection().map(v => -v), ...scene.stageCentre()] : [0, 0, 1, 0, 0, 0]
        }}
        onOpen={() => document.querySelector<HTMLInputElement>('[data-test="project-input"]')?.click()}
        onFit={handleStartDraft}
        onSection={handleStartSection}
        onAlign={handleStartAlignment}
        onAutoAlign={() => void session.alignment.proposeAutoAlign()}
        onFineAlign={() => setRegistration({ mode: 'fine', selectedVertices: sceneRef.current?.paintedVertices() })}
        onPointAlign={() => setRegistration({ mode: 'points' })}
        onResetAlignment={() => void handleResetAlignment()}
        canRegister={references.length > 0}
        registrationOpen={Boolean(registration)}
        onExport={handleExportStep}
        onExportVisible={() => exportVisibleScan(sceneRef)}
        onExportElements={exportElementsStepAs}
        onExportCloud={exportCloudAs}
        onRestoreDraft={handleRestoreDraft}
        cadActions={ribbonActions}
        measureReady={runtimes.some((r) => r.measure?.modes.some((m) => !m.disabled) ?? false)}
        onSave={saveProject}
        onSaveAs={saveProjectAs}
        savable={(fileName !== null && vertexCountLoaded) || elements.length > 0 || flatImageName !== null || runtimes.some((r) => r.canSave)}
        onDeselect={clearPaint}
        onSnapshot={() => void handleSnapshot()}
        onSurfaceArea={() => handleMeshReadout('area')}
        onVolume={() => handleMeshReadout('volume')}
        onHideSelected={() => handleHideTriangles('selected')}
        onIsolate={() => handleHideTriangles('unselected')}
        onShowHidden={handleShowHidden}
        onInvertHidden={handleInvertHidden}
        onAutoColorize={handleAutoColorize}
        onDefaultColor={scanTinted ? handleDefaultColor : undefined}
      />
      <ModelRolledBar />
      <RecoveryBar recovery={recovery} />
      <ConnectorBar />

      <ExtractPrimitives onType={(k) => void handleExtractType(k)} preview={extractPreview} onCreate={createExtracted} onClearPreview={clearExtractedPreview} onClose={closeExtract} onClear={clearPaint} fitting={extractFitting} onHide={() => handleHideTriangles('selected')} onIsolate={() => handleHideTriangles('unselected')} onShowAll={handleShowHidden} onAnalyse={applyExtractAnalysis} onAnalysisOff={clearExtractAnalysis} />
      <div className="mid desktop-mid">
        <ObjectExplorer
          regionActions={{ ...region, onGroup: () => {
            useShell.getState().setRibbonTab('region', 'elements')
            region.open('group')
          } }}
          pluginObjects={runtimes.map((runtime, index) => <Fragment key={index}>{runtime.explorerObjects}</Fragment>)}
          pluginHistoryEntries={runtimes.flatMap(runtime => [...(runtime.explorerHistoryEntries ?? [])])}
          pluginCoreItems={key => runtimes.flatMap(runtime => [...(runtime.explorerCoreItems?.(key) ?? [])])}
          pluginVisibility={runtimes.flatMap(runtime => runtime.explorerVisibility ? [runtime.explorerVisibility] : [])}
          coreVisibility={active?.explorerCoreVisibility}
          onDeleteElement={handleDelete}
          onDeleteSection={handleDeleteSection}
          onEditElement={handleEditElement}
          onEditSection={handleEditSection}
          onPickReference={key => runtimes.some(runtime => runtime.explorerPick?.(key) === true)}
          scanVisibility={active?.scanKey?.shown ? { shown: active.scanKey.shown.on, toggle: () => active.scanKey!.shown!.set(!active.scanKey!.shown!.on), disabled: Boolean(active.scanKey.shown.disabled), reason: typeof active.scanKey.shown.disabled === 'string' ? active.scanKey.shown.disabled : undefined } : undefined}
          scanActions={{
            edit: () => useShell.getState().openEditScan(),
            tinted: scanTinted,
            color: scanColor,
            defaultColor: handleDefaultColor,
            seeThrough: active?.scanKey?.seeThrough ? { on: active.scanKey.seeThrough.on, set: active.scanKey.seeThrough.set } : { on: translucentOn, set: (on) => useStore.getState().setTranslucent(on) },
            mesh: { on: wireframeOn, set: (on) => useStore.getState().setWireframe(on) },
            exportMesh: (format) => handleExportMesh(format),
            properties: scanProperties,
          }}
        />
        <ToolInspector regionCommand={region.active && region.tool ? {
          title: ({ select: 'Reference Regions', auto: 'Auto Region', group: 'Group', split: 'Split Region', insert: 'Insert' })[region.tool],
          layoutKey: region.tool === 'split' ? 'split-region' : undefined,
          body: <ReferenceRegionPanel region={region} selection={{ onClear: region.clear, onHide: () => handleHideTriangles('selected'), onIsolate: () => handleHideTriangles('unselected'), onShowAll: handleShowHidden }} />,
        } : undefined} suspended={picking} context={active?.toolContext} onScanStep={handlePrepareStep} scanFooter={<PrepareScanWizard onStep={handlePrepareStep} commitBlocked={active?.panelCommitBlocked} />}>
        {onDeviation ? (
          <DeviationPanel
            onOpenScan={(f) => void openFile(f)}
            onOpenNominal={(f) => void openNominal(f)}
            onAlign={() => void runAlign(false)}
            onStopAlign={abortAlign}
            onPickPoints={startPicking}
            onMeasure={() => void runDeviation()}
            onMapFacing={setMapFacing}
            onStartMarking={handleStartMarking}
            onStopMarking={handleStopMarking}
            onClearMarking={handleClearMarking}
            onLocalFit={() => void runLocalAlign()}
            onRevertLocal={handleRevertLocal}
            onSelectTarget={handleSelectTarget}
            onScopeChange={handleScopeChange}
            onScopeDone={handleScopeDone}
            onScopeClear={handleScopeClear}
            onGoToMeasure={() => useShell.getState().setWorkspace('elements')}
            onCopy={handleCopyReport}
            onExportMesh={handleExportMesh}
            onMeasureVolume={() => void runVolume()}
            onFrame={(min, max) => sceneRef.current?.fitBox(min, max)}
          />
        ) : onThickness ? (
          <ThicknessPanel
            onOpenScan={(f) => void openFile(f)}
            onMeasure={() => void runThickness()}
            onCopy={handleCopyThicknessReport}
          />
        ) : prepareStep === 1 ? (
          <PrepareSymmetry rebuild={handleFindSymmetry} preview={symmetryPreview}/>
        ) : active?.panel ? (
          active.panel
        ) : onFlat ? (
          <FlatPanel
            onOpenImage={(f) => void openImage(f)}
            onCopy={handleFlatCopyReport}
            onExportCsv={handleFlatExportCsv}
            onExportSvg={handleFlatExportSvg}
            onExportDxf={handleFlatExportDxf}
          />
        ) : (
          <Panel
            onOpenScan={(f) => void openFile(f)}
            onStartDraft={handleStartDraft}
            onSelectMode={handleSelectMode}
            onDraftSigma={handleDraftSigma}
            onDraftKnownDiameter={handleDraftKnownDiameter}
            onClearPaint={clearPaint}
            onUndoPick={handleUndoPick}
            onCancelDraft={handleCancelDraft}
            onRestoreDraft={handleRestoreDraft}
            onConfirmDraft={handleConfirmDraft}
            onPickPoint={handleDimensionPick}
            onDelete={askDeleteElement}
            onEditElement={handleEditElement}
            onStartSection={handleStartSection}
            onEditSection={handleEditSection}
            onDeleteSection={askDeleteSection}
            onCancelSection={handleCancelSection}
            onConfirmSection={handleConfirmSection}
            onCopy={handleCopy}
            onAutoAlign={() => void session.alignment.proposeAutoAlign()}
            onAlignSymmetry={() => void session.alignment.proposeSymmetry()}
            onStartAlignment={handleStartAlignment}
            onApplyAlignment={handleApplyAlignment}
            onApplyManual={handleApplyManual}
            onAlignCurrentView={() => { const scene = sceneRef.current; if (scene) { useInteractiveAlign.getState().orientToView(scene.alignmentFromCurrentView()); scene.setAlignPreview(rigidToColumnMajor(useInteractiveAlign.getState().rigid)); scene.viewFrom('top'); scene.fitToView() } }}
            onResetAlignment={() => void handleResetAlignment()}
            onExportStep={handleExportStep}
            onExportMesh={handleExportMesh}
            onExportCloud={handleExportCloud}
            onFindSymmetry={handleFindSymmetry}
            symmetryPreview={symmetryPreview}
          />
        )}
        </ToolInspector>
        <div className={anySplit ? 'stage split' : 'stage'}>
          {/* The viewport stays mounted behind the picker: unmounting it would
              throw away the mesh and its BVH, and both are expensive. It keeps
              its place in the tree when the split view opens for the same
              reason — it becomes the left half where it stands, rather than
              being moved into one. */}
          <div className={anySplit ? 'viewslot split' : 'viewslot'} hidden={picking || onFlat || Boolean(active?.hideViewport)}>
            <Viewer
              onReady={(s) => {
                sceneRef.current = s
                s.onReferenceRegionHover = (hover) => useRegionHover.setState({ hover })
                // What is hidden is the viewport's to hold; the count the
                // ribbon reads and the mask the project saves follow it,
                // whoever hid, showed or replaced the scan.
                s.onHiddenChange = (hidden) => {
                  useShell.getState().setHiddenTriangles(hidden)
                  const mask = hidden > 0 ? s.hiddenTriangleMask() : null
                  useStore.setState({ scanHiddenTriangles: mask ? packHidden(mask) : null })
                }
                s.setScanTint(useStore.getState().scanTint)
                useShell.setState({ scanPointAt: (x, y, vertex) => {
                  const hit = sceneRef.current?.scanHitAt(x, y)
                  if (!hit) return null
                  if (!vertex) return hit.point
                  // Ctrl: the corner of the triangle nearest the hit — QUICKSURFACE's
                  // "Hold Ctrl to pick vertices from the meshes".
                  const k = hit.weights.indexOf(Math.max(...hit.weights))
                  const pos = sceneRef.current?.scanGeometry()?.getAttribute('position')
                  const v = hit.vertices[k]
                  return pos ? [pos.getX(v), pos.getY(v), pos.getZ(v)] : hit.point
                }, screenPointOf: (p) => sceneRef.current?.screenPointOf(p) ?? null, gripPointOf: (side) => sceneRef.current?.gripShownAt(side) ?? null })
                attachSurfaceScene(() => sceneRef.current)
                s.setNavScheme(schemeById(useStore.getState().navScheme))
                s.setViewTheme(sceneTheme(useStore.getState().viewTheme, usePrefs.getState().dark))
                s.setSectionLineWidth(usePrefs.getState().sectionLines)
                s.setReverseZoom(usePrefs.getState().reverseZoom)
                s.setWheelSensitivity(usePrefs.getState().wheelSensitivity)
                s.setNavigationCube(usePrefs.getState().navigationCube)
              }}
              onPick={handlePick}
              onHover={handleHover}
              onElementPick={handleElementPick}
              onWorldPlanePick={handleWorldPlanePick}
              onPaintChange={handlePaintChange}
              onExtendDrag={handleExtendDrag}
            />
            {!splitOpen && pluginSplit}
            {splitOpen && (
              <>
                <div className="splitcap">
                  <b>Scan</b>
                  <span>{fileName}</span>
                </div>
                <CompareView
                  scene={sceneRef.current!}
                  geometry={nominalGeometry!}
                  role="Reference"
                  name={nominalName ?? 'reference'}
                />
              </>
            )}
          </div>
          {/* The flat viewport mounts with its workspace — there is no BVH to
              protect here, and a hidden second WebGL canvas would still hold
              its context. The 3D viewport above merely hides. */}
          {onFlat && (
            <div className="viewslot">
              <FlatViewer
                onReady={flatSync.onReady}
                onPick={(p, meta) => useFlat.getState().stageClick(p, meta, activeEdgeIndex())}
                onPickDrag={(i, p, meta) =>
                  useFlat.getState().stageDrag(i, p, meta, activeEdgeIndex())
                }
                onPinClick={(i) => useFlat.getState().clickDraftPin(i)}
                onHandleDrag={(i, end, p, meta) => useFlat.getState().stageHandleDrag(i, end, p, meta)}
                onHandleReset={(i) => useFlat.getState().setDraftTangent(i, null)}
                onNoteDrag={(id, p) => useFlat.getState().stageNoteDrag(id, p)}
                onNoteSelect={(id) => useFlat.getState().editNote(id)}
                onRegion={(min, max) => useFlat.getState().stageRegion(min, max, activeEdgeIndex())}
                onHover={flatSync.onHover}
                loupe={{
                  bitmap: () => flatBitmapRef.current,
                  docPxPerUnit: () => useFlat.getState().pxPerMm ?? { x: 1, y: 1 },
                  pose: () => sheetPoseOf(useFlat.getState()),
                  active: flatLoupeActive,
                }}
              />
            </div>
          )}
          {extractPreview && !extractPreview.problem && <ExtractToleranceLegend />}
          {active?.stage}
          {registration && scanGeometry && fileName && <Registration key={`${registration.mode}:${fileName}:${clientRef.current?.scanVersion}`}
            mode={registration.mode} source={fileName} scan={scanGeometry} targets={references} selectedVertices={registration.selectedVertices}
            apply={transform => session.alignment.applyAlignment(transform, { features: false, importedCad: false, keepOtherMeshes: true })}
            close={() => setRegistration(null)} />}
          {picking && sceneRef.current && scanGeometry && nominalGeometry && (
            <SplitPicker
              scene={sceneRef.current}
              scanGeometry={scanGeometry}
              nominalGeometry={nominalGeometry}
              scanName={fileName ?? 'scan'}
              nominalName={nominalName ?? 'reference'}
              onAlign={() => void runAlign(true)}
              onStop={abortAlign}
              onClearSelection={clearPaint}
              onCancel={stopPicking}
            />
          )}
          {!picking && onDeviation && mapReady && showMap && (
            <MapLegend
              id="deviation"
              kind="length"
              scale={deviationLegend.scale}
              stats={deviationLegend.stats}
              format={mm}
              histogram={histogram}
              showHistogram={showHistogram}
              zeroAt={0}
              // The sign is the one thing a deviation map cannot leave implicit.
              // Against a reference part it names a side of that surface; against
              // a fitted element there is no solid to be outside of, only more or
              // less material than the ideal shape accounts for.
              ends={
                source === 'element'
                  ? { high: 'too much material', low: 'too little material' }
                  : { high: 'outside the reference', low: 'inside the reference' }
              }
            />
          )}
          {!picking && active?.overlay}
          {/* The snap bar, bottom centre of the graphics window: what a
              click may land on, for whichever tool is in hand. */}
          {!picking && <SnapBar />}
          {!picking && onThickness && hasThicknessMap && (
            <MapLegend
              id="thickness"
              kind="length"
              unit="wall"
              scale={thickScale}
              stats={thicknessLegend.stats}
              format={wall}
              histogram={thickHistogram}
              showHistogram={thickShowHistogram}
            />
          )}
          {onFlat && !flatImageName && flatSubject.kind === 'image' && (
            <StartPane
              title="Measuring a flatbed scan"
              blurb="Scan the part face-down on a flatbed scanner and open the image — then fit points, lines and circles to its edges and measure between them, the way a measuring microscope does. PNG or JPEG, at the highest optical resolution you have."
              slots={[
                {
                  role: 'Image',
                  what: 'The flatbed scan of the part',
                  name: flatImageName,
                  accept: IMAGE_ACCEPT,
                  onOpen: (f) => void openImage(f),
                },
              ]}
            />
          )}
          {needsModels && !measuringGeometry && !picking && !onFlat && active?.startPane !== null && (
            <StartPane
              skip={active?.startPane?.skip}
              title={
                active?.startPane
                  ? active.startPane.title
                  : onDeviation
                  ? source === 'element'
                    ? 'Deviation from a fitted element'
                    : 'Deviation from a nominal part'
                  : onThickness
                    ? 'Wall thickness'
                    : 'Fitting elements'
              }
              blurb={
                active?.startPane
                  ? active.startPane.blurb
                  : onDeviation
                  ? source === 'element'
                    ? 'Load a scan, fit a plane, cylinder or sphere on it in the 3D Measure workspace, then map how far the surface strays from that ideal. No reference model, no alignment. STL, PLY, OBJ, 3MF or STEP, in millimetres.'
                    : 'Load both, then best-fit the scan onto the reference and read the difference off the part. Scan and reference as STL, PLY, OBJ, 3MF in millimetres or a STEP file straight from CAD.'
                  : onThickness
                    ? 'Load a scan and measure how thick its walls are, everywhere at once. No reference model, no alignment. STL, PLY, OBJ, 3MF or STEP, in millimetres.'
                      : 'Load a scan, then pick features on it to fit spheres, cylinders and planes and measure between them. STL, PLY, OBJ, 3MF or STEP, in millimetres.'
              }
              slots={startSlots}
              onOpenSample={openSample}
            />
          )}
          {(onDeviation || onThickness || Boolean(active?.hoverReadout)) && !picking && <HoverReadout register={registerHover} />}
          {/* The bottom-left corner: the view bar at the very bottom, where a
              hand learns to find it, and the support card stacked above it so
              neither ever covers the other. Before the error toast below it:
              the CSS keeps the toast clear of the card with a sibling
              combinator, which only reaches forwards. The point picker takes
              the stage and both go with it; the 2D sheet has no surface for
              the bar's switches to act on. */}
          <div className="stagecorner">
            {!picking && !onFlat && <ViewBar partKeys={active?.partKeys} sideKeys={active?.viewKeys} scanKey={active?.scanKey} hideModelKeys={active?.hideModelKeys} viewDirection={() => sceneRef.current?.viewDirection() ?? [0, 0, -1]} stageCentre={() => sceneRef.current?.stageCentre() ?? [0, 0, 0]} />}
          </div>
          {/* With no card on the stage any more, the step that is still
              outstanding says so here instead — the reference that has yet to be
              loaded, or the element that has yet to be chosen. */}
          {onDeviation && source === 'reference' && !picking && fileName && !nominalName && (
            <div className="hintchip" data-test="need-reference-chip">
              Scan loaded — open the reference model in the panel, or drop it anywhere
            </div>
          )}
          {onDeviation && source === 'reference' && !picking && !align && fileName && nominalName && (
            <div className="hintchip" data-test="ready-chip">
              Both models loaded — align to fit the scan onto the reference
            </div>
          )}
          {onDeviation && source === 'element' && !picking && fileName && targetId === null && (
            <div className="hintchip" data-test="need-element-chip">
              {elements.some((e) => e.fit && e.kind !== 'point' && e.kind !== 'line')
                ? 'Click the element to measure against — or choose it in the panel'
                : 'No plane, cylinder or sphere yet — fit one in the 3D Measure workspace'}
            </div>
          )}
          {onThickness && !picking && !hasThicknessMap && fileName && (
            <div className="hintchip" data-test="thickness-ready-chip">
              Part loaded — measure its wall thickness in the panel
            </div>
          )}
          {/* Not a hint but an alarm: every number this workspace shows rests
              on the scale, and until one has been measured the scale is only
              what the file claims about itself — or nothing at all. */}
          {onFlat && flatSubject.kind === 'image' && flatImageName && flatCalSource !== 'measured' && (
            <div className="warnchip" data-test="flat-uncalibrated-chip">
              {flatCalSource === 'metadata'
                ? 'UNCALIBRATED — sizes use the file’s nominal dpi. Calibrate against a known length in the panel.'
                : 'UNCALIBRATED — the file declares no scale, so sizes are pixels. Calibrate against a known length in the panel.'}
            </div>
          )}
          {(workspace === 'elements' || workspace === 'reverse') && <ReferenceRegionLabels scene={sceneRef} regions={region.regions} selected={region.selected} />}
          {region.active && region.lineStart && <ReferenceRegionCutPreview start={region.lineStart} scene={sceneRef} />}
          {!region.active && !interactiveAlignOpen && stageHint && workspace === 'elements' && <div className="hintchip">{stageHint}</div>}
          {!region.active && !interactiveAlignOpen && !stageHint && workspace === 'elements' && fileName && hintText && (
            <div className="hintchip" data-test="hint-chip">
              {hintText}
            </div>
          )}
          {markHint && !picking && (
            <div className="hintchip" data-test="mark-chip">
              {markHint}
            </div>
          )}
          <BusyOverlay />
          {errorText && <div className="toast">{errorText}</div>}
          {dragging && (
            <div className="drop-overlay">
              {onFlat
                ? 'Drop your PNG / JPEG scan here'
                : `Drop your STL / PLY / OBJ / 3MF${onDeviation ? ' / STEP' : ''} here`}
            </div>
          )}
        </div>
      </div>
      <BoxSelect scene={() => sceneRef.current} />
      <ExtractHints />
      <MeasureDialog plugins={runtimes.flatMap((r) => (r.measure ? [r.measure] : []))} />
      {multipleSectionsOpen && sceneRef.current && sectionSketches && <MultipleSections key={`${fileName}:${clientRef.current?.scanVersion}`}
        scene={sceneRef.current} guides={sectionSketches.guides} commit={sectionSketches.commit}
        onClose={() => useShell.getState().setMultipleSectionsOpen(false)} />}
      <ViewportMenu
        hasScan={Boolean(fileName)}
        onZoomFit={() => sceneRef.current?.fitToView()}
        onHideSelected={() => handleHideTriangles('selected')}
        onIsolate={() => handleHideTriangles('unselected')}
        onShowHidden={handleShowHidden}
        onToggleScans={active?.scanKey?.shown && !active.scanKey.shown.disabled ? () => active.scanKey!.shown!.set(!active.scanKey!.shown!.on) : undefined}
        onExtract={() => { useShell.getState().setWorkspace('elements'); useShell.getState().setExtractOpen(true) }}
        onSketch={ribbonActions.sketch && !ribbonActions.sketch.disabled ? () => { useShell.getState().setWorkspace('reverse'); ribbonActions.sketch!.run() } : undefined}
      />
      <StatusStrip />
      <SettingsModal />
      <UnitsModal />
      <ExportModelDialog stem={() => exportStem('model')} onExport={runModelExport} />
      <AgentDataWarning />
      <ImprintModal />
    </div>
  )
}
