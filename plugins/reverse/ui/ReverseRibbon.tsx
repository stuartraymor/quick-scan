import { useConstructReferenceActions } from '../app/reConstruct'
import { useFreeformEditor } from '../state/freeformEditorStore'
import { change } from '../app/reCommandCore'
import { cagePatches } from '../core/freeform/patches'
import { MAX_SAMPLED_QUADS, MAX_STEPS } from '../core/freeform/make'
import type { FreeformFeature } from '../core/features'
// SPDX-License-Identifier: AGPL-3.0-only
// The CAD workspace exposes its own actions; the shell knows no plugin state.
import { fittedSheetsToTrim, startSurfaceFit, trimFittedSheets } from '../app/startSurfaceFit'
import { useZebra } from '../state/zebraStore'
import { nameBodies, objectBodies } from '../state/reFeatureHelpers'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { Icon, type IconName } from '../../../src/ui/icons'
import { useStore } from '../../../src/state/store'
import { useShell } from '../../../src/state/shellStore'
import { useExplorer } from '../../../src/state/explorerStore'
import type { ReverseSession } from '../app/reSession'
import { useDeviation } from '../../../src/state/deviationStore'
import { reEditorOpen, useReverse } from '../state/reStore'
import { boundLength } from '../../../src/app/useUnits'
import type { PluginHost, PluginRuntime } from '../../../src/plugins/api'
import { useNotes } from '../state/noteStore'
import { usePrefs } from '../../../src/state/prefsStore'
import { throughPart } from './PlaceSketch'
import { useExtendDialog } from './ExtendSurfaceDialog'
import { usePipeDialog } from './PipeDialog'
import { chooseFreeformObj } from './FreeformImport'
import { useAutoFreeformDialog } from './AutoFreeformDialog'
import { openWrapSurface } from './WrapSurfaceDialog'
import { useFreeformSketchDialog } from './FreeformSketchDialog'
import { reverseSession } from '../app/reSession'
import { shellWallFromMap } from '../app/shellWall'
import { useMark } from '../../../src/state/markStore'
import { bodiesOfPick } from '../core/bodyFolders'
import { selectionItems } from '../state/reTypes'
import { flattenSheet } from '../core/flattenSheet'
import { projectFaceOutline } from '../core/project'
import { addEntity, emptySketch } from '../core/sketch'
import { frameOnFace, SURFACE_MIN_REGION } from '../core/features'

let convertingFreeform = false

async function convertFreeform(source: FreeformFeature) {
  if (convertingFreeform) return
  const client = reverseSession()?.client()
  if (!client) return
  convertingFreeform = true
  const setStatus = useStore.getState().setStatus
  setStatus('Converting editable cage to a CAD body…')
  try {
    const cage = { positions: Float64Array.from(source.positions), faces: source.faces, creases: source.creases }
    let steps = source.steps
    let result: Awaited<ReturnType<typeof client.freeformConvert>>
    for (;;) {
      try {
        const patches = cagePatches(cage, steps)
        result = await client.freeformConvert(patches, source.name, true)
        break
      } catch (error) {
        if (!(error instanceof Error && /does not follow/.test(error.message) &&
            steps < MAX_STEPS && cage.faces.length * 4 ** (steps + 1) <= MAX_SAMPLED_QUADS)) throw error
        steps++
      }
    }
    if (!result.report.valid || !result.step || !result.check?.ok) throw new Error('The converted CAD surface did not pass STEP verification.')
    const text = result.step
    await change(() => {
      const store = useReverse.getState()
      if (!store.features.includes(source) || store.building) throw new Error('The Freeform surface changed during conversion. Try again.')
      const file = store.addStepFile(`${source.name} CAD Body.step`, text)
      if (store.addConvertedFreeform(source.id, file) === null) throw new Error('The Freeform surface is no longer available.')
      useFreeformEditor.getState().setOpen(false)
    })
    setStatus('CAD body created. Its editable Freeform is hidden in History.')
  } catch (error) {
    setStatus(error instanceof Error ? error.message : String(error))
  } finally {
    convertingFreeform = false
  }
}

/** Shared workflow buttons still call plugin-owned verbs and prerequisites. */
export function useReverseRibbonActions(onExport: () => void, onCompare: () => void, showReadout?: PluginHost['showReadout']): NonNullable<PluginRuntime['ribbonActions']> {
  // Only what the keys read: this hook runs in the host's render, so a
  // whole-store subscription re-rendered the application on every CAD-store
  // write — a hover, a grip or a sketch point dragged (1.3.75). The drafts
  // are read as flags: an open sketch changes on every edit.
  const state = useReverse(useShallow((s) => ({
    bodies: s.bodies, bodyFolders: s.bodyFolders, building: s.building, features: s.features, rolledBack: s.rolledBack, results: s.results,
    kernelStatus: s.kernelStatus, listSelection: s.listSelection, playback: s.playback, selection: s.selection,
    editing: reEditorOpen(s), featureBoxOpen: !!s.extrudeDraft || !!s.revolveDraft || !!s.featureDraft,
    sheetsToTrim: fittedSheetsToTrim(s).length,
    startFeature: s.startFeature, startExtrude: s.startExtrude, startRevolve: s.startRevolve, startSketchOn: s.startSketchOn,
  })))
  useMark(s => s.count)
  const agentLink = usePrefs((s) => s.agentLink)
  const primitivesToTrim = useStore((s) => s.elements.some((e) => ['plane', 'cylinder', 'cone', 'sphere'].includes(e.fit?.kind ?? '')))
  const busy = useStore((s) => s.busy)
  const fileName = useStore((s) => s.fileName)
  const hasWrapRegions = useStore(s => s.referenceRegions.some(region => region.visible))
  const extractable = useStore((s) => s.elements.some((e) => e.fit && ['plane', 'cylinder', 'cone', 'sphere', 'torus'].includes(e.fit.kind)) || s.sections.some((x) => x.kind === 'shadow'))
  const picking = useDeviation((s) => s.picking)
  const locked = busy || state.building || state.playback !== null || picking || state.editing
  const ready = state.kernelStatus === 'ready'
  const sketches = state.features.filter((f) => f.kind === 'sketch').length
  const editorOpen = useFreeformEditor(s => s.open)
  const editedId = useFreeformEditor(s => s.targetId)
  const selection = state.selection
  const selectedId = selection && 'bodyId' in selection ? Math.floor(selection.bodyId) : null
  const freeforms = state.features.filter((f): f is FreeformFeature => f.kind === 'freeform' && !f.suppressed && f.faces.length > 0)
  const visibleFreeforms = freeforms.filter(f => f.visible)
  const conversionTarget = editorOpen ? freeforms.find(f => f.id === editedId)
    : selectedId !== null ? freeforms.find(f => f.id === selectedId)
    : visibleFreeforms.length === 1 ? visibleFreeforms[0] : undefined
  const action = (run: () => void, requirement = true, reason = '') => ({
    run: () => {
      const now = useReverse.getState()
      if (locked || !requirement || now.kernelStatus !== 'ready' || now.building || reEditorOpen(now)) return
      run()
    },
    disabled: locked || !ready || !requirement,
    title: locked ? 'Finish the current operation first.' : !ready ? 'Open the CAD workspace to load the CAD kernel.' : !requirement ? reason : undefined,
  })
  const objects = useMemo(() => objectBodies({ bodies: state.bodies, features: state.features, results: state.results }), [state.bodies, state.features, state.results])
  const analysis = useShell(s => s.ribbonTab === 'analysis')
  const inspectHistory = analysis && state.rolledBack.length > 0
  const historyFocus = useExplorer(s => inspectHistory ? s.focus : null)
  const [inspection, setInspection] = useState<{
    model: NonNullable<Awaited<ReturnType<ReverseSession['inspectionModel']>>>
    destinations: Map<number, number>
    features: typeof state.features
    parked: typeof state.rolledBack
    signal: AbortSignal
  } | null>(null)
  useEffect(() => {
    const session = reverseSession()
    if (!inspectHistory || !ready || state.building || !session) return
    const controller = new AbortController()
    const { features, rolledBack } = state
    const all = [...features, ...rolledBack]
    session.inspectionModel(all, controller.signal).then(model => {
      if (!model || controller.signal.aborted) return
      const bodies = nameBodies(model.bodies, all, useReverse.getState().bodyStyles).filter(body => !body.consumed)
      setInspection({ model: { ...model, bodies }, destinations: new Map(model.destinations), features, parked: rolledBack, signal: controller.signal })
    }).catch(error => {
      if (!controller.signal.aborted) useStore.getState().setStatus(error instanceof Error ? error.message : String(error))
    })
    return () => { controller.abort(); setInspection(null) }
  }, [inspectHistory, ready, state.building, state.features, state.rolledBack])
  const finished = inspectHistory && inspection && !inspection.signal.aborted && inspection.features === state.features && inspection.parked === state.rolledBack ? inspection.model : null
  const picked = bodiesOfPick(state.bodyFolders, state.listSelection)
  if (!picked.size) for (const item of selectionItems(selection)) picked.add(item.bodyId)
  const selectedObjects = objects.filter(body => picked.has(body.id))
  let target: { id: number; name: string } | undefined = selectedObjects.length === 1 ? selectedObjects[0] : objects.length === 1 ? objects[0] : undefined
  if (inspectHistory) {
    const ids = new Set(selectedObjects.map(body => body.id))
    if (!ids.size && historyFocus?.startsWith('reverse:feature:')) {
      const feature = Number(historyFocus.slice('reverse:feature:'.length))
      // An import may own several distinct components. History focus alone
      // identifies its body only when it has a unique object.
      const matches = objects.filter(body => Math.floor(body.id) === feature)
      if (matches.length === 1) ids.add(matches[0].id)
      else if (!matches.length) ids.add(feature)
    }
    const destinations = finished ? inspection?.destinations : undefined
    const resolved = new Set<number>()
    for (let id of ids) {
      const seen = new Set<number>()
      while (destinations?.has(id) && !seen.has(id)) {
        seen.add(id)
        id = destinations.get(id)!
      }
      resolved.add(id)
    }
    target = resolved.size === 1 ? finished?.bodies.find(body => resolved.has(body.id)) : undefined
    if (!target && !selectedObjects.length && finished?.bodies.length === 1) target = finished.bodies[0]
  }
  const latestMeasure = useRef(0)
  const measure = async (kind: 'area' | 'volume') => {
    const session = reverseSession()
    if (!target || !session) return
    const request = ++latestMeasure.current
    const selected = target
    const signal = finished ? inspection?.signal : undefined
    const current = () => request === latestMeasure.current && reverseSession() === session &&
      (signal ? !signal.aborted : useReverse.getState().bodies.some(body => body === selected))
    try {
      const measured = await (finished ? finished.measure(selected.id, kind) : session.measureBody(selected.id, kind))
      if (!current()) return
      const units = boundLength(usePrefs.getState().units)
      const label = kind === 'area' ? 'Surface Area' : 'Volume'
      const value = kind === 'area' ? units.area(measured, 4) : units.vol(measured, 4)
      useStore.getState().setStatus(`${target.name} · ${label}: ${value}`)
      showReadout?.(target.name, label, value)
    } catch (error) {
      if (current()) useStore.getState().setStatus(error instanceof Error ? error.message : String(error))
    }
  }
  const construction = useConstructReferenceActions(busy || state.building || state.playback !== null || picking || state.featureBoxOpen)
  return {
    ...construction,
    ...(objects.length || inspectHistory ? {
      cadSurfaceArea: action(() => void measure('area'), !!target, 'Select one CAD body to measure its surface area.'),
      cadVolume: action(() => void measure('volume'), !!target, 'Select one CAD body to measure its volume.'),
    } : {}),
    rebuild: action(() => {
      useReverse.setState((s) => ({ buildVersion: s.buildVersion + 1 }))
      useStore.getState().setStatus('Rebuilding the whole history…')
    }, state.features.length > 0, 'Nothing to rebuild yet — add a feature first.'),
    envMap: {
      run: () => { useZebra.getState().toggle('envmap'); useStore.getState().setStatus(useZebra.getState().mode === 'envmap' ? 'Environment Map on — a wobble in the reflected horizon shows waviness.' : 'Environment Map off.') },
      disabled: state.bodies.length === 0,
      title: state.bodies.length === 0 ? 'Build a CAD body first — Environment Map shows its surface quality.' : 'Environment Map: the CAD bodies as polished metal',
    },
    draftAnalysis: {
      run: () => { useZebra.getState().toggle('draft'); useStore.getState().setStatus(useZebra.getState().mode === 'draft' ? 'Draft: green opens to +Z, red undercuts, yellow is within 1° of vertical.' : 'Draft analysis off.') },
      disabled: state.bodies.length === 0,
      title: state.bodies.length === 0 ? 'Build a CAD body first — Draft colours its faces by angle to Z.' : 'Draft: colour the CAD faces by their angle to the Z pull direction',
    },
    zebra: {
      run: () => { useZebra.getState().toggle('zebra'); useStore.getState().setStatus(useZebra.getState().mode === 'zebra' ? 'Zebra Stripes on — kinks in the bands show curvature jumps between faces.' : 'Zebra Stripes off.') },
      disabled: state.bodies.length === 0,
      title: state.bodies.length === 0 ? 'Build a CAD body first — Zebra Stripes shows its surface quality.' : 'Zebra Stripes: reflection bands on the CAD bodies',
    },
    sketch: action(() => {
      if (state.startSketchOn(throughPart('z'))) {
        useReverse.setState((s) => (s.sketchDraft ? { sketchDraft: { ...s.sketchDraft, placing: true } } : {}))
        useStore.getState().setStatus('Create Sketch: pick the plane, drag the yellow arrow through the part, then Create.')
      }
    }),
    convertFreeform: action(() => { if (conversionTarget) void convertFreeform(conversionTarget) },
      !!conversionTarget, 'Select one Freeform surface first.'),
    freeformObj: action(chooseFreeformObj),
    freeformSketch: action(() => useFreeformSketchDialog.getState().setOpen(true), !!fileName && state.features.some(f => f.kind === 'network'), 'Create a 3D sketch on the scan first.'),
    wrapSurface: action(openWrapSurface, !!fileName && (hasWrapRegions || (reverseSession()?.sceneRef.current?.paintedVertices().length ?? 0) >= SURFACE_MIN_REGION), 'Select a region of the scan first.'),
    newFreeform: action(() => useFreeformEditor.getState().setOpen(true), !!fileName, 'Import a scan first.'),
    autoFreeform: action(() => useAutoFreeformDialog.getState().setOpen(true), !!fileName, 'Import a scan first.'),
    surface: action(startSurfaceFit, !!fileName, 'Import a scan first.'),
    network: action(() => state.startFeature('network'), !!fileName, 'Import a scan first.'),
    extrude: action(() => state.startExtrude(), sketches > 0, 'Create a sketch first.'),
    revolve: action(() => state.startRevolve(), sketches > 0, 'Create a sketch first.'),
    fillet: action(() => state.startFeature('fillet'), state.bodies.length > 0, 'Create or import a body first.'),
    chamfer: action(() => state.startFeature('chamfer'), state.bodies.length > 0, 'Create or import a body first.'),
    moveFace: action(() => state.startFeature('moveFace'), state.bodies.length > 0, 'Create or import a body first.'),
    note: action(() => { useNotes.getState().setPinsShown(true); useNotes.getState().setPlacing(true) }, agentLink, 'Switch the AI connection on first (AI tab).'),
    notes: action(() => { useNotes.getState().setPinsShown(true); useStore.getState().setStatus('Notes for the AI are listed in the CAD panel, under Notes; their pins are on the part.') }, agentLink, 'Switch the AI connection on first (AI tab).'),
    trim: state.sheetsToTrim >= 2 ? {
      run: trimFittedSheets, disabled: busy || state.building || !ready || !!state.playback || picking,
      title: 'Trim the surfaces just created',
    } : action(() => state.startFeature('trim', fileName ? undefined : { removed: [] }), state.bodies.filter(b => b.surface).length >= 2 || (!!fileName && (state.bodies.some((b) => b.surface) || primitivesToTrim)), 'Fit surfaces or primitives first.'),
    duplicateFace: action(() => state.startFeature('duplicateFace', selection?.kind === 'bodyFace'
      ? { body: selection.bodyId, faces: [selection.face] } : undefined), state.bodies.length > 0, 'Create or import a body first.'),
    sewSurfaces: action(() => {
      const selected = bodiesOfPick(state.bodyFolders, state.listSelection)
      for (const item of selectionItems(state.selection)) selected.add(item.bodyId)
      const sheets = objects.filter(b => b.surface && selected.has(b.id))
      state.startFeature('trim', {
        name: 'Sew surfaces', sewOnly: true, removed: undefined, tolerance: 0.001, toleranceTyped: true,
        tools: sheets.map(b => ({ kind: 'body' as const, id: b.id })),
      })
    }, objects.some(b => b.surface), 'Create or import surfaces first.'),
    deleteFace: action(() => state.startFeature('deleteFace'), state.bodies.length > 0, 'Create or import a body first.'),
    thread: action(() => state.startFeature('thread'), state.bodies.length > 0, 'Create or import a body first.'),
    loft: action(() => state.startFeature('loft'), sketches >= 2, 'Create at least two sketches first.'),
    sweep: action(() => state.startFeature('sweep'), sketches >= 2, 'Create at least two sketches first.'),
    extendSurface: action(() => useExtendDialog.getState().setOpen(true), state.bodies.some(b => b.surface), 'Create a sheet first.'),
    pipe: action(() => usePipeDialog.getState().setOpen(true), sketches > 0, 'Draw the path in a 2D sketch first.'),
    flatten: action(() => {
      const s = useReverse.getState()
      const picked = s.selection?.kind === 'bodyFace' ? s.selection : undefined
      const candidates = s.bodies.filter(b => b.surface && b.visible)
      const body = picked ? s.bodies.find(b => b.id === picked.bodyId) : candidates.length === 1 ? candidates[0] : undefined
      const session = reverseSession()
      const topology = body && session?.topologies.get(body.id)
      const mesh = body && session?.meshes.get(body.id)
      const face = picked?.face ?? (topology?.faces.length === 1 ? topology.faces[0] : undefined)
      if (!body || !face || !topology || !mesh) { useStore.getState().setStatus('Select one CAD face to flatten.'); return }
      try {
        const frame = frameOnFace(face.fingerprint)
        const edges = topology.edges.filter(e => e.faces.includes(face.hash))
        const outline = frame && edges.length ? projectFaceOutline(edges, frame) : null
        let sketch
        let strain = 0
        if (outline && !outline.skipped && outline.entities.length === edges.length) {
          sketch = emptySketch()
          for (const e of outline.entities) addEntity(sketch, { ...e, fixed: false, projected: false })
        } else {
          const developed = flattenSheet(mesh, face.hash)
          sketch = developed.sketch
          strain = developed.maxStrain
        }
        if (s.startSketchOn({ kind: 'world', axis: 'z', offset: 0 })) {
          s.setSketch(sketch)
          const distortion = strain ? ` Maximum edge length change: ${(100 * strain).toFixed(2)}%.` : ''
          useStore.getState().setStatus('Flattened outline in an XY sketch.' + distortion + ' Finish the sketch to keep it.')
        }
      } catch (error) { useStore.getState().setStatus(error instanceof Error ? error.message : String(error)) }
    }, selection?.kind === 'bodyFace' || state.bodies.some(b => b.surface && b.visible), 'Select a CAD face to flatten.'),
    projectSketch: action(() => state.startFeature('sheet', { planar: true, projectOnto: state.bodies.find(b => b.surface && b.id === selectedId)?.id ?? state.bodies.find(b => b.surface)!.id }), sketches > 0 && state.bodies.some(b => b.surface), 'Create a closed sketch and a target sheet first.'),
    planarSheet: action(() => state.startFeature('sheet', { planar: true }), sketches > 0, 'Create a closed sketch first.'),
    surfaceLoft: action(() => state.startFeature('loft', { surface: true, op: 'new' }), sketches >= 2, 'Create two section sketches first.'),
    sheet: action(() => state.startFeature('sheet'), sketches > 0, 'Create a sketch first.'),
    thicken: action(() => state.startFeature('thicken'), state.bodies.some(b => b.surface), 'Create a surface body first.'),
    boolean: action(() => state.startFeature('boolean'), state.bodies.length >= 2, 'Create or import at least two bodies first.'),
    // Combine, Cut and Intersect are three keys in QUICKSURFACE: the same
    // editor, opened on that operation (audit 2026-11-07, W-02).
    booleanJoin: action(() => state.startFeature('boolean', { op: 'join' }), state.bodies.length >= 2, 'Create or import at least two bodies first.'),
    booleanCut: action(() => state.startFeature('boolean', { op: 'cut' }), state.bodies.length >= 2, 'Create or import at least two bodies first.'),
    booleanIntersect: action(() => state.startFeature('boolean', { op: 'intersect' }), state.bodies.length >= 2, 'Create or import at least two bodies first.'),
    pattern: action(() => state.startFeature('pattern'), state.bodies.length > 0, 'Create or import a body first.'),
    patternCircular: action(() => state.startFeature('pattern', { mode: 'circular' }), state.bodies.length > 0, 'Create or import a body first.'),
    patternLinear: action(() => state.startFeature('pattern', { mode: 'linear' }), state.bodies.length > 0, 'Create or import a body first.'),
    mirror: action(() => state.startFeature('mirror'), state.bodies.length > 0, 'Create or import a body first.'),
    shell: action(() => state.startFeature('shell', shellWallFromMap()), state.bodies.length > 0, 'Create or import a body first.'),
    draft: action(() => state.startFeature('draft'), state.bodies.length > 0, 'Create or import a body first.'),
    moveBody: action(() => state.startFeature('moveBody', { bodies: state.bodies.filter((b) => b.visible).map((b) => b.id) }), state.bodies.length > 0, 'Create or import a body first.'),
    scaleBody: action(() => { state.startFeature('moveBody', { bodies: state.bodies.filter((b) => b.visible).map((b) => b.id) }); useReverse.setState((s) => (s.featureDraft?.kind === 'moveBody' ? { featureDraft: { ...s.featureDraft, scale: 1 } } : {})); useStore.getState().setStatus('Scale body: type the factor in Scale — 2 doubles every size, 0.5 halves it — then Create.') }, state.bodies.length > 0, 'Create or import a body first.'),
    split: action(() => state.startFeature('split'), state.bodies.length > 0, 'Create or import a body first.'),
    // The panel's Extract, Hole and Cut by plane, on the CAD tab from 1.3.74;
    // the same requirements as the panel's keys (ReversePanel).
    extract: action(() => state.startFeature('extract'), Boolean(fileName) && extractable, 'Measure a plane, cylinder, cone, sphere or torus, or make a shadow section, first.'),
    hole: action(() => state.startFeature('hole'), state.bodies.length > 0, 'Create or import a body first.'),
    cutPlane: action(() => state.startFeature('cutPlane'), state.bodies.length > 0, 'Create or import a body first.'),
    offsetBody: action(() => state.startFeature('offsetBody'), state.bodies.length > 0, 'Create or import a body first.'),
    compareCad: action(onCompare, !!fileName && state.features.some(f => f.kind !== 'sketch'), 'Load a scan and show a CAD surface or solid first.'),
    // Always there, as QUICKSURFACE's Export Model is: its window says so
    // where the model holds nothing for the type picked.
    export: action(onExport, true, ''),
  }
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  return <div className="desktop-ribbon-group"><div className="desktop-ribbon-tools">{children}</div><div className="desktop-ribbon-label">{label}</div></div>
}

/** The same entry points as ReversePanel, with explicit prerequisite messages. */
export function ReverseRibbon() {
  const state = useReverse()
  const busy = useStore((s) => s.busy)
  const fileName = useStore((s) => s.fileName)
  const picking = useDeviation((s) => s.picking)
  const editor = reEditorOpen(state)
  const blocked = busy || state.building || state.playback !== null || picking || editor || state.kernelStatus !== 'ready'
  const blockedReason = editor ? 'Finish or cancel the current feature first.' : state.kernelStatus !== 'ready' ? 'Wait for the CAD kernel to be ready.' : 'Wait for the current operation to finish.'
  const sketches = state.features.filter((f) => f.kind === 'sketch').length
  const hasBody = state.bodies.length > 0
  function tool(id: string, label: string, icon: IconName, action: () => void, requirement = true, reason = '', description = label) {
    const disabled = blocked || !requirement
    return <button key={id} type="button" className="desktop-ribbon-tool" data-test={`ribbon-cad-${id}`} disabled={disabled}
      title={disabled ? (blocked ? blockedReason : reason) : description} onClick={action}>
      <Icon name={icon} size={26} /><span>{label}</span>
    </button>
  }
  const startSketch = () => {
    if (useReverse.getState().startSketchOn(throughPart('z'))) {
      useReverse.setState((s) => (s.sketchDraft ? { sketchDraft: { ...s.sketchDraft, placing: true } } : {}))
      useStore.getState().setStatus('Create Sketch: pick the plane, drag the yellow arrow through the part, then Create.')
    } else useStore.getState().setError('The XY sketch plane is not available.')
  }
  return <>
    <Group label="Sketch & solids">
      {tool('sketch', 'XY sketch', 'sketch', startSketch, true, '', 'Start a 2D sketch on the XY coordinate plane. Other planes are available in the tool panel.')}
      {tool('extrude', 'Extrude', 'extrude', () => state.startExtrude(), sketches > 0, 'Create a sketch first.', 'Pick sketch regions and extrude into a solid.')}
      {tool('revolve', 'Revolve', 'revolve', () => state.startRevolve(), sketches > 0, 'Create a sketch first.', 'Revolve sketch regions about an axis.')}
    </Group>
    <Group label="Surface reconstruction">
      {tool('surface', 'Fit surface', 'surface', startSurfaceFit, !!fileName, 'Import a scan first.', 'Fit a smooth surface to a selected or marked scan region.')}
      {tool('network', 'Patch network', 'spline', () => state.startFeature('network'), !!fileName, 'Import a scan first.', 'Draw curves on the scan and fit connected surface patches.')}
      {tool('loft', 'Loft', 'loft', () => state.startFeature('loft'), sketches >= 2, 'Create at least two sketches first.')}
      {tool('sheet', 'Sheet', 'sheet', () => state.startFeature('sheet'), sketches > 0, 'Create a sketch first.')}
    </Group>
    <Group label="Modify bodies">
      {tool('fillet', 'Fillet', 'fillet', () => state.startFeature('fillet'), hasBody, 'Create or import a body first.')}
      {tool('chamfer', 'Chamfer', 'chamfer', () => state.startFeature('chamfer'), hasBody, 'Create or import a body first.')}
      {tool('move-face', 'Move face', 'moveFace', () => state.startFeature('moveFace'), hasBody, 'Create or import a body first.')}
      {tool('combine', 'Combine', 'combine', () => state.startFeature('boolean'), state.bodies.length >= 2, 'Create or import at least two bodies first.')}
      {tool('trim', 'Trim', 'trim', () => state.startFeature('trim'), !!fileName, 'Import a scan and fit surfaces or primitives first.', 'Trim fitted surfaces and primitives against each other into a solid.')}
      {tool('delete-faces', 'Delete Faces', 'erase', () => state.startFeature('deleteFace'), hasBody, 'Create or import a body first.', 'Click faces of a body to delete them; the faces around heal over.')}
      {tool('helix', 'Helix / Thread', 'spline', () => state.startFeature('thread'), hasBody, 'Create or import a body first.', 'A modelled screw thread on a round face.')}
      {tool('pattern', 'Pattern', 'pattern', () => state.startFeature('pattern'), hasBody, 'Create or import a body first.')}
    </Group>
  </>
}
