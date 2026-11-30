import { useHistoryBlocked } from '../../../src/ui/useHistoryBlocked'
import { BoundarySketches } from './boundarySketches'
// SPDX-License-Identifier: AGPL-3.0-only
// The Mesh Tools workspace's part in the app, for one render: the
// workspace's verbs (useMeshWorkspace), the two maps it shows — how far the
// reduced mesh strays from the scan, and how far the edited copy is from the
// scan in use — the marking it asks for, the reduced mesh standing in for
// the scan, Trim to scan's piece and break, and what it puts on the stage and
// in the view bar — see src/plugins/api.ts.

import { meshHotkeys } from './meshHotkeys'
import { meshSceneOf } from '../viewer/meshScene'
import { useEffect, useRef, useState } from 'react'
import type { PluginHost, PluginRuntime } from '../../../src/plugins/api'
import { useStore } from '../../../src/state/store'
import { useShell } from '../../../src/state/shellStore'
import { useMark } from '../../../src/state/markStore'
import { MapLegend } from '../../../src/ui/MapLegend'
import { formatSigned } from '../../../src/ui/format'
import { useLength } from '../../../src/app/useUnits'
import { lengthInputText } from '../../../src/core/units'
import { Icon, type IconName } from '../../../src/ui/icons'
import type { PickHit } from '../../../src/viewer/SceneManager'
import { DELETE_MARK_COLOR, FLIP_MARK_COLOR, OFFSET_MARK_COLOR, SMOOTH_MARK_COLOR, TRIM_MARK_COLOR, useMeshTools, type MeshView, type TrimView } from '../state/meshStore'
import { reductionScale } from '../core/reduce'
import { SelectionMeshes, createSelectionMesh, usePieces } from './selectionMeshes'
import { rigidApplyToPoints, rigidInvert } from '../../../src/core/deviation/rigid'
import { prepareNominal, runImport } from '../../../src/app/imports'
import { isModelFile, isStepFile } from '../../../src/core/formats'
import { meshUnitsFor } from '../../../src/state/unitsPromptStore'
import { historyAsync } from '../../../src/state/historyStore'
import { boundaryLoops } from '../core/boundary'
import { MeshPanel, type ScanDetail } from '../ui/MeshPanel'
import { ScaleDialog } from '../ui/ScaleDialog'
import { PolygonReductionDialog } from '../ui/PolygonReductionDialog'
import { ReduceNoiseDialog } from '../ui/ReduceNoiseDialog'
import { MirrorDialog, MIRROR_FACTORS } from '../ui/MirrorDialog'
import { exportReducedMesh } from './exportReduced'
import { exportTrimmedMesh } from './exportTrimmed'
import { exportEditedMesh } from './exportEdited'
import { useMeshWorkspace } from './useMeshWorkspace'
import { createMeshToolsSession, installMeshToolsSession } from './meshToolsSession'

const MESH_VIEWS: { id: MeshView; icon: IconName; label: string; title: string }[] = [
  {
    id: 'reduced',
    icon: 'wsMesh',
    label: 'Reduced',
    title: 'The reduced mesh with every triangle edge drawn — what goes to CAD',
  },
  {
    id: 'deviation',
    icon: 'compare',
    label: 'Accuracy',
    title: 'The scan coloured by how far the reduced mesh strays from it — green on it, a dark cap past the tolerance',
  },
  {
    id: 'scan',
    icon: 'scan',
    label: 'Scan',
    title: 'The scan as it is, at its full density',
  },
]

const TRIM_VIEWS: { id: TrimView; icon: IconName; label: string; title: string }[] = [
  {
    id: 'piece',
    icon: 'combine',
    label: 'Piece',
    title: 'The piece cut to fit the break, its mating face in teal, over the scan ghosted — what goes to print',
  },
  {
    id: 'gap',
    icon: 'compare',
    label: 'Gap',
    title: 'The piece’s mating face coloured by how far it is from the part, against the offset — read where it lies over the break, grey past its rim',
  },
  {
    id: 'break',
    icon: 'scan',
    label: 'Break',
    title: 'The scan with the break marked on it, and the bodies on offer — to put the break right, or pick another body',
  },
]

export function useMeshPlugin(host: PluginHost): PluginRuntime {
  const pieces = usePieces(s => s.pieces)
  const pose = useStore(s => s.appliedAlignment)
  const referenceInput = useRef<HTMLInputElement | null>(null)
  const importReferences = async (files: File[]) => {
    const client = host.clientRef.current
    if (!client || !useStore.getState().fileName) return
    const currentScan = client.scanVersion
    for (const file of files) {
      if (!isModelFile(file.name) || isStepFile(file.name)) {
        useStore.getState().setError('Choose an STL, PLY, OBJ or 3MF reference mesh.')
        continue
      }
      const units = await meshUnitsFor(file.name)
      if (!units) continue
      await runImport(host.imports, `Reading ${file.name}…`, async () => {
        const { id, mesh } = await prepareNominal(client, null, file, units)
        await client.discardImport([id])
        const alignment = useStore.getState().appliedAlignment
        if (alignment) rigidApplyToPoints(rigidInvert(alignment), mesh.positions)
        await historyAsync('Add reference mesh', async () => {
          usePieces.setState(({ pieces }) => ({ pieces: [...pieces, {
            name: file.name, shown: true, positions: mesh.positions, indices: mesh.indices,
          }] }))
        })
        useStore.getState().setStatus(`Added reference mesh ${file.name}.`)
      }, () => client.scanVersion === currentScan)
    }
  }
  const historyBusy=useHistoryBlocked()
  const pendingCopy=useMeshTools(s=>s.copyTriangles!==null)

  const editScan = useShell(s => s.editScanOpen)
  const [detail,setDetail] = useState<ScanDetail>(null)
  useEffect(() => {
    setDetail(null)
    if (editScan) useMeshTools.getState().setTool(null)
  }, [editScan])
  const detailTitle = detail && { islands: 'Multiple meshes', holes: 'Fill holes', boundaries: 'Edit boundaries', boolean: 'Split Mesh' }[detail]
  const { sceneRef } = host
  // The workspace's verbs, which its commands run too — see
  // meshToolsSession. The maps it shows are the session's: how far the
  // reduced mesh strays from each scan vertex, and how far the edited copy
  // is from the scan in use at each of the copy's vertices.
  const [scaleOpen, setScaleOpen] = useState(false)
  const [reductionOpen, setReductionOpen] = useState(false)
  const [noiseOpen, setNoiseOpen] = useState(false)
  const [mirrorOpen, setMirrorOpen] = useState(false)
  const [tools] = useState(() =>
    createMeshToolsSession({
      clientRef: host.clientRef,
      sceneRef,
      sources: host.sources,
      imports: host.imports,
      swapScan: host.swapScan,
      remapScan: host.remapScan,
      remeasureScan: host.remeasureScan,
    }),
  )
  useEffect(() => installMeshToolsSession(tools), [tools])
  useEffect(() => tools.watch(), [tools])
  useEffect(() => {
    meshHotkeys.smooth = () => { useMeshTools.setState({ smoothScope: 'marked' }); void tools.smoothScan(undefined, { units: unitsRef.current }) }
    meshHotkeys.defeature = () => void tools.defeatureMarked({ units: unitsRef.current })
    meshHotkeys.removeDuplicates = () => void tools.removeDuplicates({ units: unitsRef.current })
    meshHotkeys.projectBoundaries = () => void tools.projectBoundaries({ units: unitsRef.current })
    meshHotkeys.saveSelection = (name) => tools.saveSelection(name)
    meshHotkeys.applySelection = (name) => void tools.applySelection(name)
    meshHotkeys.hide = (which) => {
      const n = sceneRef.current?.hideTriangles(which) ?? 0
      if (n === 0) return
      sceneRef.current?.clearPaint()
      useShell.getState().setHiddenTriangles(n)
      useStore.getState().setStatus(`${n.toLocaleString('en-US')} triangles hidden — Show all hidden brings them back.`)
    }
    meshHotkeys.showAll = () => { sceneRef.current?.showHiddenTriangles(); useShell.getState().setHiddenTriangles(0) }
    meshHotkeys.swapHidden = () => { const n = sceneRef.current?.invertHiddenTriangles() ?? 0; if (n > 0) useShell.getState().setHiddenTriangles(n) }
    meshHotkeys.deselect = () => sceneRef.current?.clearPaint()
    meshHotkeys.clip = {
      set: (box) => sceneRef.current?.setClipBox(box),
      bounds: () => sceneRef.current?.scanBounds() ?? null,
      screen: (p) => sceneRef.current?.screenPointOf(p) ?? null,
      deleteOutside: (box) => {
        const out = sceneRef.current?.verticesOutside(box)
        if (out && out.length > 0) void tools.deleteMarked(out, { units: unitsRef.current })
      },
      hideOutside: (box) => {
        const scene = sceneRef.current
        const out = scene?.verticesOutside(box)
        if (!scene || !out || out.length === 0) return
        scene.setPaintedVertices(out, DELETE_MARK_COLOR)
        const n = scene.hideTriangles('selected')
        scene.clearPaint()
        if (n > 0) useShell.getState().setHiddenTriangles(n)
        useStore.getState().setStatus(`${n.toLocaleString('en-US')} triangles outside the box hidden — Show all hidden brings them back.`)
      },
    }
    return () => { Object.keys(meshHotkeys).forEach((k) => { (meshHotkeys as Record<string, unknown>)[k] = null }) }
  }, [tools, sceneRef])
  const { reduceField, reduceRgb, copyField, copyRgb } = tools
  const {
    runReduce, removeIslands, deleteMarked, flipScan, cutScan, fillScanHoles, smoothScan, offsetScan, shellScan, booleanScan, trimScan,
    adoptEditedCopy, discardEditedCopy,
  } = useMeshWorkspace(tools)
  // The units on screen: the maps' figures and the status lines of the
  // panel's runs are in them. A command's run leaves them out, and is in mm.
  const len = useLength()
  const units = len.units
  const unitsRef = useRef(units)
  unitsRef.current = units
  const signed = (v: number) => formatSigned(v, units)
  const mapRange = useMeshTools((s) => s.mapRange)

  const onMesh = useShell((s) => s.workspace === 'mesh')
  const fileName = useStore((s) => s.fileName)
  const report = useMeshTools((s) => s.report)
  const tool = useMeshTools((s) => s.tool)
  const meshView = useMeshTools((s) => s.view)
  const setMeshView = useMeshTools((s) => s.setView)
  const resultVersion = useMeshTools((s) => s.resultVersion)
  // The reduction's result three ways while Reduce mesh is in hand: the
  // reduced mesh as it will go to CAD, the scan painted with how far it
  // strays, or the scan alone; with any other tool, the scan as it is.
  const view: MeshView = tool === 'reduce' ? meshView : 'scan'
  const reductionShown = report !== null && view !== 'scan'
  const reduceMapShown = report !== null && view === 'deviation'
  // The edited copy against the scan in use — on offer whatever the tool,
  // and taking the stage from a view of the reduction when asked.
  const hasCopy = useMeshTools((s) => s.copyTriangles !== null)
  const copyDeviation = useMeshTools((s) => s.copyDeviation)
  const setCopyDeviation = useMeshTools((s) => s.setCopyDeviation)
  const copyStats = useMeshTools((s) => (s.copyDeviation ? s.copyDeviationStats : null))
  const copyMapVersion = useMeshTools((s) => s.copyDeviationVersion)
  const copyMapShown = copyStats !== null && !reductionShown
  const copyKeyOn = hasCopy && copyDeviation && !reductionShown

  // The reduced mesh stands in for the scan while it is what is being looked
  // at: the two lie on the same surface, and drawn together each would show
  // through the other in patches. A fresh result is a fresh mesh, which
  // arrives hidden. With no tool in hand the parts list says which of the
  // two is shown, or neither.
  const listing = onMesh && tool === null && fileName !== null
  const reducedListed = useMeshTools((s) => listing && s.report !== null && s.shownReduced)
  const scanListed = useMeshTools((s) => s.shownScan)
  const showReduced = (onMesh && report !== null && view === 'reduced') || reducedListed
  useEffect(() => {
    meshSceneOf(sceneRef.current)?.setReducedVisible(showReduced)
  }, [showReduced, resultVersion, sceneRef])

  // The surface Delete marked is to take, the region Flip normals is to turn
  // over, the one Smooth is to smooth alone, the one Shrink / expand is to
  // move, or the break Trim to scan is to cut with — a marking of one of
  // them, never carried from one to another: orange marked to go is not
  // amber marked to flip, blue marked to smooth, violet marked to move, nor
  // teal marked as the break.
  const markingFor = useMeshTools((s) =>
    s.tool === 'delete'
      ? 'delete'
      : s.tool === 'flip'
        ? 'flip'
        : s.tool === 'smooth' && s.smoothScope === 'marked'
        ? 'smooth'
        : s.tool === 'offset' && s.offsetScope === 'marked'
          ? 'offset'
          : s.tool === 'trim'
            ? 'trim'
            // QUICKSURFACE's Edit Scan selects with any tool in hand, or
            // none: a plain selection, for Hide, Isolate, Smooth selected,
            // Defeature and the rest.
            : 'select',
  )
  // Trim to scan's piece and how it is looked at: over it, the break stays
  // marked on the ghosted scan, the marking tools stood down.
  const made = useMeshTools((s) => s.trimMade)
  const trimMade = made !== null
  const trimView = useMeshTools((s) => s.trimView)
  const setTrimView = useMeshTools((s) => s.setTrimView)
  const onPiece = trimMade && trimView !== 'break'
  const gapLegend = onMesh && tool === 'trim' && made !== null && trimView === 'gap' && made.report.fit !== null ? made : null
  const session = onMesh ? markingFor : null
  const lastSession = useRef(session)
  useEffect(() => {
    if (lastSession.current === session) return
    const was = lastSession.current
    lastSession.current = session
    // A plain selection carries into a tool and back, as QUICKSURFACE's does;
    // one tool's marking is not another's.
    if (was !== null && session !== null && was !== 'select' && session !== 'select') {
      sceneRef.current?.clearPaint()
      useMark.getState().setCount(0)
    }
  }, [session, sceneRef])

  // A click on a hole's ring fills that hole alone.
  useEffect(() => {
    const scene = sceneRef.current
    if (scene) meshSceneOf(scene).onHolePick = (index) => void fillScanHoles(index, { units })
  })

  /** The map on show at a point of the part: the reduction's while Reduce
   *  mesh shows it, else the edited copy's while that is asked for. */
  const readingAt = (hit: PickHit) => {
    const m = useMeshTools.getState()
    const shown = m.tool === 'reduce' && m.report !== null && m.view !== 'scan'
    const values = shown ? (m.view === 'deviation' ? reduceField.current : null) : m.copyDeviation && m.copyDeviationStats ? copyField.current : null
    if (!values) return null
    const [a, b, c] = hit.vertices
    const [wa, wb, wc] = hit.weights
    const value = values[a] * wa + values[b] * wb + values[c] * wc
    if (!Number.isFinite(value)) return null
    return {
    value, x: hit.clientX, y: hit.clientY, text: `${signed(value)} ${len.word()}`, muted: false }
  }

  // The shared Scan Data ribbon's mesh keys: each puts its tool in hand in this
  // workspace, as the panel's Tools row does.
  const meshKey = (meshTool: 'reduce' | 'smooth' | 'flip', title: string) => ({
    run: () => {
      useMeshTools.getState().setTool(meshTool)
      useShell.getState().setWorkspace('mesh')
    },
    disabled: !fileName,
    title: fileName ? title : 'Load a scan first',
  })

  return {
    ribbonActions: {
      addRegistrationMesh: { run: () => referenceInput.current?.click(), disabled: !fileName || historyBusy },
      meshReduce: { ...meshKey('reduce', 'Reduce polygons: reduce the mesh to a number of triangles'), run: () => { useMeshTools.getState().setTool('reduce'); useShell.getState().setWorkspace('mesh'); setReductionOpen(true) } },
      meshSmooth: { ...meshKey('smooth', 'Reduce noise: smooth the scatter on the scan by a number of iterations'), run: () => { useShell.getState().setWorkspace('mesh'); setNoiseOpen(true) } },
      meshFlip: meshKey('flip', 'Flip normals: turn a surface that faces the wrong way'),
      meshMirror: {
        run: () => { useShell.getState().setWorkspace('mesh'); setMirrorOpen(true) },
        disabled: !fileName,
        title: fileName ? 'Mirror: reflect the scan in the OXY, OYZ or OXZ plane' : 'Load a scan first',
      },
      meshScale: {
        run: () => { useShell.getState().setWorkspace('mesh'); setScaleOpen(true) },
        disabled: !fileName,
        title: fileName ? 'Scale Mesh: make the scan bigger or smaller, as a value or a percentage' : 'Load a scan first',
      },
    },
    readingAt,
    toolContext: { title: editScan && detailTitle ? detailTitle : tool ? `Edit scan · ${tool}` : 'Edit scan', key: detail ?? tool ?? '', active: !!detailTitle || tool !== null },
    // The maps are read by hovering; they have no pins to set.
    pick: () => {},
    hoverReadout: reduceMapShown || copyMapShown,
    hideScan: showReduced || (listing && !scanListed),
    // The view bar's Scan key: with no tool in hand, the same switch as the
    // scan's eye in the parts list; with one, what is on the stage is the
    // tool's to say.
    scanKey: {
      shown: {
        on: !showReduced && (!listing || scanListed),
        set: (on) => useMeshTools.getState().setPartShown('scan', on),
        disabled: !fileName
          ? 'Load a scan first'
          : listing
            ? undefined
            // Mirror, Scale and Reduce Noise work on the scan whatever tool
            // the panel last had in hand: theirs is the second reason.
            : tool === 'reduce' && !(mirrorOpen || scaleOpen || noiseOpen)
              ? 'The view keys say what is shown of the reduction'
              : 'The scan is what the tool works on — close the tool to put it away',
      },
    },
    marking: session
      ? {
          color: editScan ? '#d53534' :
            session === 'smooth'
              ? SMOOTH_MARK_COLOR
              : session === 'offset'
                ? OFFSET_MARK_COLOR
                : session === 'trim'
                  ? TRIM_MARK_COLOR
                  : session === 'flip'
                    ? FLIP_MARK_COLOR
                    : DELETE_MARK_COLOR,
          gestures: !(session === 'trim' && onPiece),
        }
      : null,
    // Read as the paint runs: the maps land in the refs before the store says
    // so.
    get field() {
      if (reduceMapShown && reduceField.current && report) {
        return { values: reduceField.current, rgb: reduceRgb, scale: reductionScale(useMeshTools.getState().mapRange ?? report.settings.tolerance) }
      }
      // Grey where an edit made surface the scan never had.
      if (copyMapShown && copyStats && copyField.current) {
        return { values: copyField.current, rgb: copyRgb, scale: reductionScale(useMeshTools.getState().mapRange ?? copyStats.range) }
      }
      return null
    },
    fieldVersion: `${view}:${resultVersion}:${copyMapShown}:${copyMapVersion}:${mapRange}`,
    startPane: {
      title: 'Cleaning up and reducing a scan',
      blurb:
        'Load a scan and clean it up — clear the stray islands, delete what is not the part, turn it the right way out, cut off the base it stood on, fill its holes, smooth out the scatter, expand or shrink it, hollow it — and reduce it to a light mesh to model over in CAD, held within a tolerance you set, measured against the scan to prove it, and exported where you aligned it. STL, PLY, OBJ or 3MF, in millimetres — everything stays in this browser.',
    },
    panelCommitBlocked:pendingCopy&&historyBusy,
    commitPanelEdits: async () => !useMeshTools.getState().editing && (useMeshTools.getState().copyTriangles === null || await adoptEditedCopy()),
    registrationTargets: pieces.flatMap((piece, index) => piece.shown ? [{
      id: `mesh-tools:${index}`, kind: 'mesh', name: piece.name, version: piece,
      read: async () => {
        const positions = piece.positions.slice()
        if (pose) rigidApplyToPoints(pose, positions)
        return [{ positions, indices: piece.indices }]
      },
    }] : []),
    explorerObjects: <>
      <input ref={referenceInput} type="file" accept=".stl,.ply,.obj,.3mf" multiple hidden
        data-test="registration-mesh-input" onChange={event => {
          const files = Array.from(event.currentTarget.files ?? [])
          event.currentTarget.value = ''
          void importReferences(files)
        }} />
      <SelectionMeshes scene={sceneRef.current} /><BoundarySketches scene={sceneRef.current}/>
    </>,
    panel: (
      <MeshPanel detail={detail} setDetail={setDetail}
        scene={sceneRef.current}
        removeRegion={v=>void deleteMarked(v,{units})}
        splitActions={{blocked:historyBusy,preview:tools.previewSplit,commit:async(p,m,n)=>Boolean(await tools.commitSplit(p,m,n,{units}))}}
        rimActions={{
          change:async operation=>Boolean(await tools.editBoundary(operation,{units})),
          fill:async (start,method,diameter)=>Boolean(await tools.fillScanHoles(undefined,{units},{start,method,diameter}))
        }}
        onCreateSelection={cut => void createSelectionMesh(sceneRef.current, cut ? marked => deleteMarked(marked, {units, inStep: true}) : undefined)}
        onBoundaries={() => {
          const geom = sceneRef.current?.scanGeometry(), index = geom?.getIndex()
          if (!geom || !index) return
          const selected = new Set<number>()
          for (const loop of boundaryLoops(Uint32Array.from(index.array), geom.getAttribute('position').count).loops)
            for (const v of loop.vertices) selected.add(v)
          sceneRef.current?.setPaintedVertices(Uint32Array.from(selected), '#d53534')
          useMark.getState().setCount(selected.size)
        }}
        onOpenScan={(f) => void host.openScan(f)}
        onReduce={() => void runReduce(units)}
        onExport={(format) => exportReducedMesh(sceneRef, format, units)}
        onRemoveIslands={() => void removeIslands({ units })}
        onDeleteMarked={() => void deleteMarked(undefined, { units })}
        onFlip={(scope) => void flipScan(scope === 'marked' ? 'marked' : null, { units })}
        onClearMarking={() => {
          sceneRef.current?.clearPaint()
          useMark.getState().setCount(0)
          useMeshTools.getState().setConfirming(false)
        }}
        onCut={() => void cutScan({ units })}
        onFillHoles={() => void fillScanHoles(undefined, { units })}
        onSmooth={() => void smoothScan(undefined, { units })}
        onOffset={() => void offsetScan(undefined, { units })}
        onShell={(mode) => void shellScan(mode, { units })}
        onBoolean={() => void booleanScan({ units })}
        onTrim={() => void trimScan(undefined, units)}
        onExportTrimmed={(format) => exportTrimmedMesh(sceneRef, format, units)}
        onExportEdited={exportEditedMesh}
        onUseEdited={() => void adoptEditedCopy()}
        onDiscardEdited={() => void discardEditedCopy()}
      />
    ),
    overlay: (
      <>
        {mirrorOpen && (
          <MirrorDialog
            planes={useStore.getState().elements.flatMap((e) => (e.fit?.kind === 'plane' ? [{ id: e.id, name: e.name, center: e.fit.center as [number, number, number], normal: e.fit.normal as [number, number, number] }] : []))}
            onApply={(p) => void tools.scaleScan(MIRROR_FACTORS[p], [0, 0, 0])}
            onApplyPlane={(p) => void tools.mirrorScan(p.center, p.normal, p.name)}
            onClose={() => setMirrorOpen(false)}
          />
        )}
        {noiseOpen && <ReduceNoiseDialog onRun={(n, b, sel) => tools.reduceNoise(n, b, sel, { units })} onClose={() => setNoiseOpen(false)} />}
        {reductionOpen && <PolygonReductionDialog onPreview={() => runReduce(units)} onReplace={() => tools.replaceWithReduced({ units })} onClose={() => setReductionOpen(false)} />}
        {scaleOpen && (() => {
          const g = sceneRef.current?.scanGeometry()
          if (g && !g.boundingBox) g.computeBoundingBox()
          const b = g?.boundingBox
          const size: [number, number, number] | null = b ? [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z] : null
          return <ScaleDialog size={size} onApply={(f) => void tools.scaleScan([f, f, f])} onClose={() => setScaleOpen(false)} />
        })()}
        {reduceMapShown && report && (
          <MapLegend
            id="reduce"
            unit={len.word()}
            // The ends of the ramp are the tolerance: past it is a dark cap.
            scale={reductionScale(report.settings.tolerance)}
            stats={[
              {
                label: `±${lengthInputText(report.settings.tolerance, units)}`,
                value: `${((report.within / report.measured) * 100).toFixed(2)} %`,
              },
              { label: '99.9 %', value: len.fmt(report.p999, 3, { bare: true }) },
              { label: 'max', value: len.fmt(report.max, 3, { bare: true }) },
              { label: 'RMS', value: len.fmt(report.rms, 3, { bare: true }) },
            ]}
            format={signed}
            histogram={null}
            showHistogram={false}
            zeroAt={0}
            // Signed from the reduced mesh's side: a scan point outside it is
            // the mesh cutting into the part there.
            ends={{ high: 'mesh inside the scan', low: 'mesh outside the scan' }}
          />
        )}
        {copyMapShown && copyStats && (
          <MapLegend
            id="copy"
            unit={len.word()}
            scale={reductionScale(copyStats.range)}
            stats={[
              { label: 'max', value: len.fmt(copyStats.maxAbs, 3, { bare: true }) },
              { label: 'RMS', value: len.fmt(copyStats.rms, 3, { bare: true }) },
              ...(copyStats.added > 0
                ? [{ label: 'added', value: `${((copyStats.added / (copyStats.added + copyStats.measured)) * 100).toFixed(1)} %` }]
                : []),
            ]}
            format={signed}
            histogram={null}
            showHistogram={false}
            zeroAt={0}
            // Signed from the scan's side: a point of the copy outside the
            // scan is surface an edit moved out.
            ends={{ high: 'copy outside the scan', low: 'copy inside the scan' }}
          />
        )}
        {gapLegend && gapLegend.report.fit && (
          <MapLegend
            id="trim-gap"
            unit={len.word()}
            scale={reductionScale(gapLegend.gapRange)}
            stats={[
              { label: 'median', value: signed(gapLegend.report.fit.median) },
              { label: '5 %', value: signed(gapLegend.report.fit.p05) },
              { label: '95 %', value: signed(gapLegend.report.fit.p95) },
              { label: 'least', value: signed(gapLegend.report.fit.min) },
            ]}
            format={signed}
            histogram={null}
            showHistogram={false}
            zeroAt={0}
            // Against the offset: a point further off the part than it is
            // reads high, one nearer reads low.
            ends={{ high: 'further off the part', low: 'nearer the part' }}
          />
        )}
        {tool === 'reduce' && !report && fileName && (
          <div className="hintchip" data-test="mesh-ready-chip">
            Part loaded — reduce the mesh in the panel
          </div>
        )}
      </>
    ),
    viewKeys: (
      <>
        {tool === 'reduce' && (
          <div className="keys" role="radiogroup" aria-label="What to show of the reduction">
            {MESH_VIEWS.map((v) => (
              <button
                key={v.id}
                role="radio"
                aria-checked={meshView === v.id}
                className={meshView === v.id ? 'on' : undefined}
                data-test={`mesh-view-${v.id}`}
                disabled={report === null}
                onClick={() => setMeshView(v.id)}
                title={report !== null ? v.title : 'Reduce the scan first — the view keys show the result'}
              >
                <Icon name={v.icon} size={16} />
                {v.label}
              </button>
            ))}
          </div>
        )}
        {tool === 'trim' && (
          <div className="keys" role="radiogroup" aria-label="What to show of the trim">
            {TRIM_VIEWS.map((v) => (
              <button
                key={v.id}
                role="radio"
                aria-checked={trimMade && trimView === v.id}
                className={trimMade && trimView === v.id ? 'on' : undefined}
                data-test={`trim-view-${v.id}`}
                disabled={!trimMade}
                onClick={() => setTrimView(v.id)}
                title={trimMade ? v.title : 'Trim a body to the break first — the view keys show the piece'}
              >
                <Icon name={v.icon} size={16} />
                {v.label}
              </button>
            ))}
          </div>
        )}
        <div className="keys">
          <button
            className={copyKeyOn ? 'on' : undefined}
            data-test="toggle-copy-deviation"
            aria-pressed={copyKeyOn}
            disabled={!hasCopy}
            onClick={() => {
              if (copyKeyOn) {
                setCopyDeviation(false)
                return
              }
              if (reductionShown) setMeshView('scan')
              setCopyDeviation(true)
            }}
            title={
              hasCopy
                ? 'Colour the edited copy by how far it is from the scan in use — what smoothing moved, where a patch stands off the surface; surface an edit added is grey'
                : 'Edit the scan first — the deviation shows how far the edited copy is from the scan in use'
            }
          >
            <Icon name="compare" size={16} />
            Deviation
          </button>
        </div>
      </>
    ),
  }
}
