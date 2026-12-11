// SPDX-License-Identifier: AGPL-3.0-only
import { nativeTip } from './nativeTips'
import { useMeasureTool } from '../state/measureToolStore'
import { useEffect, useState, type ReactNode } from 'react'
import { draftHolds, useStore } from '../state/store'
import { useDocumentOrder } from '../state/documentOrderStore'
import { useNavigationView } from '../state/navigationViewStore'
import { useShell, type RegionTool } from '../state/shellStore'
import { usePrefs } from '../state/prefsStore'
import { useDeviation } from '../state/deviationStore'
import { useMark } from '../state/markStore'
import {useInteractiveAlign} from '../state/interactiveAlignStore'
import { useManualMove } from '../state/manualMoveStore'
import { plugins } from '../plugins/registry'
import type { ElementKind } from '../core/types'
import type { PluginRuntime } from '../plugins/api'
import { startConstruction } from '../app/startConstruction'
import { useElementsStepReady } from '../app/exports'
import type { StepStyle } from '../core/exportStep'
import type { CloudFormat } from '../core/exportPointCloud'
import { dimensionRefsOf } from '../state/sectionModel'
import { dimHolds } from '../state/historyStore'
import { CREATION_METHODS } from '../core/elements/construct'
import { Icon, type IconName } from './icons'
import { AiWizard } from './AiWizard'
import { useAgentConnectionHint } from '../commands/agentSetup'
import { useUpdater } from './UpdateButton'
import { libraryBridge, libraryChanged, type Library, BUNDLED_EXAMPLES, REFERENCE_CATALOG, installedExamples, localFolderPicker } from '../app/referenceExamples'
import { APP_VERSION } from '../version'
import { AGENT_STATUS, useAgentLink } from '../commands/agentLink'
import { UndoRedo } from './UndoRedo'
import { HelpDialog, dialogKeys, type HelpDialogId } from './HelpDialogs'
import { useDismiss } from './useDismiss'
import type { StandardView } from '../viewer/orthoViewport'

type Props = {
  onFit: (kind: ElementKind) => void
  onRegionTool?: (tool: RegionTool) => void
  /** A single section — a cut or a shadow, kept for the 2D sheet, DXF and
   *  STEP: the Analysis tab's Section key (Inspection group). The view bar's Section key is the
   *  look-inside view, and Multiple sections has its own dialog. */
  onSection?: () => void
  onAlign: () => void
  onAutoAlign: () => void
  onFineAlign: () => void
  onPointAlign: () => void
  /** Align › Reset alignment: the part back in the coordinates the scanner
   *  delivered it in. Before 1.3.73 only the measuring panel had the key. */
  onResetAlignment?: () => void
  canRegister: boolean
  registrationOpen: boolean
  onExport: () => void
  /** Scan Data › Export Visible: the scan as shown, hidden triangles left out, as a mesh. Not the elements STEP (`onExport`). */
  onExportVisible?: () => void
  /** Export Model › Export ▾: the fitted elements as STEP, in the form chosen there. */
  onExportElements?: (style: StepStyle) => void
  /** Export Model › Export ▾: the scan as a point cloud, in the format chosen there. */
  onExportCloud?: (format: CloudFormat) => void
  onExample?: (id: string) => void
  exampleBusy?: boolean
  onOpen: () => void
  /** The active workspace's hand on the scan, as the view bar's Scan key
   *  has it: the CAD and mesh workspaces show and ghost the scan their own
   *  way. View › Show scan / Hide scan / Transparent go through it; before
   *  1.3.90 they set the app's switch, which those workspaces ignore. */
  scanKey?: PluginRuntime['scanKey']
  onSave: () => void
  onSaveAs: () => void
  onDeselect: () => void
  onSnapshot: () => void
  onSurfaceArea: () => void
  onInvertHidden?: () => void
  onAutoColorize?: () => void
  onDefaultColor?: () => void
  onVolume: () => void
  onHideSelected: () => void
  onIsolate: () => void
  onShowHidden: () => void
  onView?: (view: StandardView) => void
  onFitView?: () => void
  currentPlane?: () => number[]
  savable: boolean
  /** Bring back the marking a closed box left behind (the panel's Restore). */
  onRestoreDraft?: () => void
  cadActions?: PluginRuntime['ribbonActions']
  /** A plugin offers a way to measure that needs no scan (a sketch). */
  measureReady?: boolean
}
function Group({ label, children }: { label: string; children: ReactNode }) {
  return <div className="desktop-ribbon-group"><div className="desktop-ribbon-tools">{children}</div><span className="desktop-ribbon-label">{label}</span></div>
}

/** Familiar command positions, backed by the existing session and plugin verbs. */
export function DesktopRibbon({ scanKey, onFit, onRegionTool, onSection, onAlign, onAutoAlign, onFineAlign, onPointAlign, onResetAlignment, onRestoreDraft, canRegister, registrationOpen, onExport, onExportVisible, onExportElements, onExportCloud, onOpen, onExample, exampleBusy = false, onSave, onSaveAs, onDeselect, onSnapshot, onSurfaceArea, onVolume, onHideSelected, onIsolate, onShowHidden, onInvertHidden, onAutoColorize, onDefaultColor, onView, onFitView, currentPlane, savable, cadActions, measureReady = false }: Props) {
  const file = useStore(s => s.fileName)
  const busy = useStore(s => s.busy)
  const interactive = useInteractiveAlign(s => s.open)
  const drafting = useStore(s => Boolean(s.draft || s.sectionDraft || s.alignDraft || s.dimDraft)) || interactive
  const tab = useShell(s => s.ribbonTab)
  const extractOpen = useShell(s => s.extractOpen)
  const coordinates = useNavigationView(s => s.coordinates)
  const picking = useDeviation(s => s.picking)
  const wireframe = useStore(s => s.wireframe)
  const translucent = useStore(s => s.translucent)
  const scanShown = scanKey?.shown
  const seeThrough = scanKey?.seeThrough ?? { on: translucent, set: (on: boolean) => useStore.getState().setTranslucent(on), disabled: false as boolean | string }
  const [pending, setPending] = useState<string | null>(null)
  const [aiWizard, setAiWizard] = useState(false)
  const [about, setAbout] = useState(false)
  useDismiss(about, () => setAbout(false))
  const [helpDialog, setHelpDialog] = useState<HelpDialogId | null>(null)
  const updater = useUpdater()
  const hiddenTriangles = useShell(s => s.hiddenTriangles)
  const marked = useMark(s => s.count)
  const agentLink = usePrefs(s => s.agentLink)
  const units = usePrefs(s => s.units)
  const agent = useAgentLink()
  const agentHint = useAgentConnectionHint()
  const modelRolled = useDocumentOrder(s => s.rollbackAt !== null)
  const rolledTools = modelRolled && !['view', 'help', 'settings', 'ai', 'analysis'].includes(tab)
  const inspectionLocked = busy || picking || drafting || registrationOpen
  const locked = inspectionLocked || modelRolled
  const cloud = useStore(s => s.vertexCount > 0 && s.triangleCount === 0)
  const needsScan = locked || !file || cloud
  const aligned = useStore(s => s.appliedAlignment !== null)
  // Circle and Torus stand down as the panel's kind keys do: not for the empty
  // box Create leaves in hand for the next one, which they may replace (the
  // test Save and Undo use), but for a box with work in it or another tool.
  const holdsWork = useStore(s => draftHolds(s.draft) || Boolean(s.sectionDraft || s.alignDraft) || dimHolds(s.dimDraft)) || interactive || busy || picking || modelRolled || registrationOpen
  const kindLocked = holdsWork || !file || cloud
  // From 1.3.74 the other keys that start a tool give way to that empty box
  // too — Extract primitives, the Construct items, Align ▾ — as the panel's
  // own keys always have: they close it and start theirs. A box with work
  // in it still holds them down.
  const dropEmptyBox = () => {
    const s = useStore.getState()
    if (s.draft && !draftHolds(s.draft)) s.cancelDraft()
    if (s.dimDraft && !dimHolds(s.dimDraft)) s.cancelDimension()
  }
  const alignLocked = holdsWork || !file || cloud
  // The marking a closed box left behind, kept until the next element is
  // started (the panel's Discarded group).
  const discardedPoints = useStore(s => s.discarded?.selection?.length ?? 0)
  const boxOpen = useStore(s => Boolean(s.draft || s.alignDraft || s.sectionDraft) || dimHolds(s.dimDraft))
  const markingLocked = discardedPoints === 0 || boxOpen || interactive || busy || picking || modelRolled || registrationOpen
  // What a dimension or a tolerance can stand on: the side panel's own keys
  // ask the same (DimensionSection, ToleranceSection).
  const dimensionable = useStore(s => dimensionRefsOf(s.elements, s.sections).some(e => e.fit))
  const tolerable = useStore(s => s.elements.some(e => e.fit))
  // Add leaves an empty box of its kind in hand for the next one. It holds
  // nothing, so Dimension or Tolerance may replace it — a diameter after a
  // flatness without a Cancel first. A box with something in it, or any other
  // tool open, still holds both keys down.
  const dimensionLocked = useStore(s => Boolean(s.draft || s.sectionDraft || s.alignDraft) || dimHolds(s.dimDraft)) || interactive || busy || picking || modelRolled || registrationOpen
  const go = (id: string) => useShell.getState().setWorkspace(id)
  const mesh = plugins().find(p => p.id === 'mesh-tools')?.workspace
  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.altKey) return
      const target = event.target as HTMLElement | null
      const editingText = target instanceof Element && Boolean(target.closest('input,textarea,select,[contenteditable="true"]'))
      const key = event.key.toLowerCase()
      if ((event.ctrlKey || event.metaKey) && key === 's') {
        event.preventDefault()
        if (!busy && !registrationOpen && savable) (event.shiftKey ? onSaveAs : onSave)()
        return
      }
      if ((event.ctrlKey || event.metaKey) && !event.shiftKey) {
        if (key === 'o') { event.preventDefault(); if (!busy && !picking && !registrationOpen) onOpen() }
        return
      }
      if (editingText || event.ctrlKey || event.metaKey || event.shiftKey || kindLocked || useShell.getState().workspace !== 'elements') return
      const kind = ({ p: 'plane', c: 'cylinder', o: 'cone', e: 'sphere' } as Record<string, ElementKind>)[key]
      if (kind) { event.preventDefault(); onFit(kind) }
    }
    window.addEventListener('keydown', keydown)
    return () => window.removeEventListener('keydown', keydown)
  }, [busy, picking, registrationOpen, savable, kindLocked, onFit, onSave, onSaveAs, onOpen])
  // `small` is QUICKSURFACE's compact key: just the icon, three to a column. The
  // label stays in the DOM for assistive technology and for the title tooltip.
  const tool = (label: string, icon: IconName, action: () => void, disabled = false, hint = label, small = false, tipKey = label, openInspector = true) => (
    <button className={small ? 'desktop-ribbon-tool ribbon-stack-tool' : 'desktop-ribbon-tool'} key={label} disabled={disabled} aria-label={small ? label : undefined} onClick={event => { event.currentTarget.closest('details')?.removeAttribute('open'); if (openInspector) useShell.getState().setInspectorOpen(true); useStore.getState().setStatus(''); action() }}
      title={nativeTip(tipKey, hint, disabled)} data-test={`ribbon-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}>
      <Icon name={icon} size={small ? 18 : 30} /><span>{label}</span>
    </button>
  )
  // QUICKSURFACE's text-only keys (Help tab, System and About groups).
  const textKey = (label: string, action: () => void, hint = label) => (
    <button className="ribbon-text-key" key={label} title={nativeTip(label, hint)} data-test={`ribbon-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`} onClick={action}>{label}</button>
  )
  // Ribbon menus behave like desktop menus: one open at a time, dismissed by an
  // outside click or Escape (Escape is consumed so it does not also cancel an
  // operation), and kept inside the window.
  useEffect(() => {
    const open = () => Array.from(document.querySelectorAll<HTMLDetailsElement>('.desktop-ribbon details.ribbon-dropdown[open]'))
    const place = (menu: HTMLDetailsElement) => {
      const panel = menu.querySelector<HTMLElement>('.ribbon-menu')
      if (!panel) return
      const anchor = menu.getBoundingClientRect()
      panel.style.left = '0px'; panel.style.top = '0px'
      const size = panel.getBoundingClientRect()
      const left = Math.max(4, Math.min(anchor.left, window.innerWidth - size.width - 4))
      const top = Math.max(4, Math.min(anchor.bottom, window.innerHeight - size.height - 4))
      panel.style.left = `${left}px`; panel.style.top = `${top}px`
    }
    const toggle = (event: Event) => {
      const menu = event.target as HTMLDetailsElement
      if (!menu.matches?.('details.ribbon-dropdown') || !menu.open) return
      open().forEach(other => { if (other !== menu) other.removeAttribute('open') })
      place(menu)
    }
    const pointer = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null
      open().forEach(menu => { if (!menu.contains(target)) menu.removeAttribute('open') })
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      const menus = open()
      if (!menus.length) return
      event.preventDefault(); event.stopPropagation()
      menus.forEach(menu => { menu.removeAttribute('open'); menu.querySelector<HTMLElement>('summary')?.focus() })
    }
    const resize = () => open().forEach(place)
    document.addEventListener('toggle', toggle, true)
    document.addEventListener('pointerdown', pointer, true)
    window.addEventListener('keydown', escape, true)
    window.addEventListener('resize', resize)
    document.addEventListener('scroll', resize, true)
    return () => {
      document.removeEventListener('toggle', toggle, true)
      document.removeEventListener('pointerdown', pointer, true)
      window.removeEventListener('keydown', escape, true)
      window.removeEventListener('resize', resize)
      document.removeEventListener('scroll', resize, true)
    }
  }, [])
  // A scan-to-CAD command can start the kernel on first use, then opens the
  // requested editor. The operator does not have to find the command again.
  useEffect(() => {
    if (!pending) return
    if (useDocumentOrder.getState().rollbackAt !== null) { setPending(null); return }
    const action = cadActions?.[pending]
    if (!action) { setPending(null); return }
    if (action.title?.includes('CAD kernel') || action.title === 'Finish the current operation first.') return
    if (action.disabled) useStore.getState().setStatus(action.title || 'Finish the current operation first.')
    else action.run()
    setPending(null)
  }, [pending, cadActions, modelRolled])
  useEffect(() => {
    if (!pending) return
    const timer = setTimeout(() => { setPending(null); useStore.getState().setStatus('CAD initialization is taking longer than expected. Check the CAD tool panel.'); }, 30000)
    return () => clearTimeout(timer)
  }, [pending])
  const cad = (id: string, label: string, icon: IconName, scanRequired = false, small = false, tipKey = label) => {
    const action = cadActions?.[id]
    const loading = action?.title?.includes('CAD kernel')
    const disabled = locked || !!pending || !action || (scanRequired && (!file || cloud)) || (action.disabled && !loading)
    return tool(label, icon, () => {
      go('reverse')
      if (loading) { setPending(id); useStore.getState().setStatus(`Preparing CAD tools for ${label}…`) }
      else action?.run()
    }, disabled, action?.title || `${label} — open its contextual editor`, small, tipKey)
  }
  // A plain button, as in QUICKSURFACE: it opens the Extract primitives dialog
  // (select the area, then click the primitive type).
  const primitives = tool('Extract primitives', 'extract', () => { dropEmptyBox(); go('elements'); useShell.getState().setExtractOpen(true) }, kindLocked, 'Select an area of the scan, then click the primitive type to fit')
  const used = new Set<string>()
  const method = (id: string) => {
    const m = CREATION_METHODS.find((x) => x.id === id)
    if (!m) return null
    used.add(id)
    return () => { go('elements'); onFit(m.kind); useStore.getState().setDraftMethod(m.id) }
  }
  const localConstruct = (kind: ElementKind, id: string, title: string, params?: () => number[], scan = false) => ({
    title, disabled: holdsWork || (scan && !file), ownLock: true as const, run: () => { dropEmptyBox(); startConstruction(kind, id, { params: params?.() }) },
  })
  const construction = {
    plane: localConstruct('plane', 'plane-typed', 'Construct a plane'),
    middle: localConstruct('plane', 'plane-midplane', 'Construct a plane between two planes'),
    view: { ...localConstruct('plane', 'plane-from-view', 'Create a plane parallel to the current view', currentPlane), disabled: holdsWork || !currentPlane },
    path: cadActions?.planeAlongPath,
    linePlane: cadActions?.planeThroughSketchLine,
    sketch: cadActions?.planeFromSketch,
    planeCad: cadActions?.planeFromCad,
    symmetry: localConstruct('plane', 'plane-symmetry', 'Find the scan’s symmetry plane', undefined, true),
    cylinder: localConstruct('cylinder', 'cylinder-typed', 'Construct a cylinder'),
    cylinderCad: cadActions?.cylinderFromCad,
    cone: localConstruct('cone', 'cone-typed', 'Construct a cone'),
    coneCad: cadActions?.coneFromCad,
    sphere: localConstruct('sphere', 'sphere-typed', 'Construct a sphere'),
    line: localConstruct('line', 'line-primitives', 'Construct a reference line'),
    point: localConstruct('point', 'point-typed', 'Construct a reference point'),
    // Quick Scan's own element kinds, which Extract primitives (QUICKSURFACE's
    // five shapes) does not offer: before 1.3.73 their only keys were in the
    // measuring panel, out of sight once Extract primitives closes it. The box
    // they open offers each kind's other methods.
    circle: { title: 'Fit a circle: through points picked around a hole rim or a boss edge, or where a plane crosses a cylinder or a sphere', disabled: kindLocked, ownLock: true, run: () => { go('elements'); onFit('circle') } },
    torus: { title: 'Fit a torus to a round on the scan: a fillet, a bend, an O-ring seat', disabled: kindLocked, ownLock: true, run: () => { go('elements'); onFit('torus') } },
  }
  const constructionIcons = {
    plane: 'constructPlane',
    middle: 'constructMiddle',
    view: 'constructView',
    path: 'constructPath',
    linePlane: 'constructThroughLine',
    sketch: 'constructSketch',
    planeCad: 'constructCadPlane',
    symmetry: 'constructSymmetry',
    cylinder: 'constructCylinder',
    cylinderCad: 'constructCadCylinder',
    cone: 'constructCone',
    coneCad: 'constructCadCone',
    sphere: 'constructSphere',
    line: 'constructLine',
    point: 'constructPoint',
    circle: 'elCircle',
    torus: 'elTorus',
  } as const satisfies Record<keyof typeof construction, IconName>
  type ConstructAction = (typeof construction)[keyof typeof construction]
  const constructItem = (label: string, action: ConstructAction, icon?: IconName) => (
    <button key={label} disabled={(!(action && 'ownLock' in action) && locked) || !action || action.disabled} title={action?.title}
      data-test={`construct-menu-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-$/, '')}`}
      onClick={event => { event.currentTarget.closest('details')?.removeAttribute('open'); action?.run() }}>{icon && <Icon name={icon} size={16} />}<span>{label}</span></button>
  )
  const moreMethods = CREATION_METHODS.filter((m) => m.mode === 'construct' && ['plane-three-points', 'plane-offset', 'point-centroid', 'point-midpoint', 'point-line-plane', 'line-axis', 'line-plane-plane'].includes(m.id) && !used.has(m.id))
  const construct = <details className="ribbon-dropdown" data-test="construct-menu"><summary className="desktop-ribbon-tool" title="Construct reference geometry"><Icon name="constructPrimitives" size={25}/><span>Construct ▾</span></summary><div className="ribbon-menu construct-menu">
    {constructItem('Plane …', construction.plane, constructionIcons.plane)}
    {constructItem('Middle plane …', construction.middle, constructionIcons.middle)}
    {constructItem('Plane from current view', construction.view, constructionIcons.view)}
    {constructItem('Plane along path …', construction.path, constructionIcons.path)}
    {constructItem('Plane through sketch line …', construction.linePlane, constructionIcons.linePlane)}
    {constructItem('Plane from 2D sketch', construction.sketch, constructionIcons.sketch)}
    {constructItem('Plane from selected CAD face', construction.planeCad, constructionIcons.planeCad)}
    {constructItem('Symmetry Plane …', construction.symmetry, constructionIcons.symmetry)}
    <hr />
    {constructItem('Cylinder …', construction.cylinder, constructionIcons.cylinder)}
    {constructItem('Cylinder from selected CAD face', construction.cylinderCad, constructionIcons.cylinderCad)}
    <hr />
    {constructItem('Cone …', construction.cone, constructionIcons.cone)}
    {constructItem('Cone from selected CAD face', construction.coneCad, constructionIcons.coneCad)}
    <hr />
    {constructItem('Sphere …', construction.sphere, constructionIcons.sphere)}
    <hr />
    {constructItem('Reference Line …', construction.line, constructionIcons.line)}
    {constructItem('Reference Point …', construction.point, constructionIcons.point)}
    <hr />
    {moreMethods.map(m => {
      const run = method(m.id)
      return constructItem(m.label, run ? { run, disabled: kindLocked, title: m.hint, ownLock: true as const } : undefined)
    })}
    <hr />
    {constructItem('Circle …', construction.circle, constructionIcons.circle)}
    {constructItem('Torus …', construction.torus, constructionIcons.torus)}
  </div></details>
  const editScan = () => { if (mesh) useShell.getState().openEditScan() }
  const alignCoordinates = () => { go('elements'); onAlign() }
  const alignMenu = <details className="ribbon-dropdown" data-test="align-menu"><summary className="desktop-ribbon-tool" title="Choose an alignment method"><Icon name="coordinateSystem" size={25}/><span>Align ▾</span></summary><div className="ribbon-menu">
    {tool('Align by Coordinate System …', 'coordinateSystem', alignCoordinates, alignLocked, 'Pick primary, secondary and tertiary features, preview, then Apply')}
    {tool('Align Interactive…', 'navigate', () => { dropEmptyBox(); go('elements'); useShell.getState().setExtractOpen(false); useMark.getState().setGesture(null); useInteractiveAlign.getState().start(useStore.getState().modelCenter) }, alignLocked, 'Drag a colored axis arrow or rotation arc to position the scan; OK applies and Cancel restores the original pose')}
    {tool('Auto Align …', 'coordinateSystem', () => { dropEmptyBox(); go('elements'); onAutoAlign() }, alignLocked, 'Find the scan’s axes and preview its alignment to the coordinate system')}
    {tool('By N points …', 'pickPoints', onPointAlign, needsScan || !canRegister, 'Match corresponding points on the scan and reference')}
    {tool('Fine-align reference mesh …', 'compare', onFineAlign, needsScan || !canRegister, 'Refine the scan against a CAD body or all other visible meshes')}
    {cadActions?.addRegistrationMesh && tool('Add reference mesh …', 'load', cadActions.addRegistrationMesh.run,
      needsScan || cadActions.addRegistrationMesh.disabled, 'Load one or more stationary scan meshes into this project')}
    <hr />
    {tool('Move / rotate by numbers …', 'rotateCcw', () => { dropEmptyBox(); go('elements'); useShell.getState().setExtractOpen(false); useManualMove.getState().open() }, alignLocked, 'Move and turn the part by distances and angles you already know, along the global axes', false, 'Move / rotate by numbers')}
    {onResetAlignment && tool('Reset alignment', 'rotateCw', onResetAlignment, holdsWork || !file || !aligned, aligned ? 'Put the part back in the coordinates the scanner delivered it in. Elements and dimensions move with it' : 'Nothing to reset: the part has not been aligned or moved', false, 'Reset alignment', false)}
  </div></details>
  const surfacingMenu = <details className="ribbon-dropdown"><summary className="desktop-ribbon-tool" title="Surface creation and editing"><Icon name="loft" size={25}/><span>Surfacing ▾</span></summary><div className="ribbon-menu">
    {/* QUICKSURFACE 8.0.128's Main → Surfacing ▾, in its order (recorded live, 2026-11-03); Fit Surface, From 2D sketch and Thicken are on the Surfacing tab. */}{cad('network','3D Sketch …','sketch3',true)}{cad('thread','Helix …','rotateCw')}{cad('surfaceLoft','Loft …','loft')}{cad('sweep','Sweep …','spline')}{cad('pipe','Pipe …','elCylinder')}{tool('Fill Surface …', 'fillHoles', () => {}, true, 'Fill Surface is not built in Quick Scan yet')}{cad('extendSurface', 'Extend Surface …', 'extendSurface')}{cad('flatten', 'Flatten …', 'sheet')}
  </div></details>
  const patternMenu = <details className="ribbon-dropdown"><summary className="desktop-ribbon-tool" title="Patterns and mirror"><Icon name="pattern" size={25}/><span>Pattern ▾</span></summary><div className="ribbon-menu">{cad('pattern','Linear / circular pattern','pattern')}{cad('mirror','Mirror','mirror',false,false,'CAD:Mirror')}</div></details>
  const [localExamples, setLocalExamples] = useState<typeof BUNDLED_EXAMPLES>([])
  const [library,setLibrary]=useState<Library|null>(null)
  useEffect(() => {
    if (tab !== 'help') return
    let active = true
    const update=async()=>{const lib=await libraryBridge()?.exampleLibrary?.();const items=await installedExamples();if(active){setLibrary(lib??null);setLocalExamples(items)}}
    const refresh=()=>{void update().catch(()=>{if(active){setLibrary(null);setLocalExamples([])}})}
    refresh();window.addEventListener(libraryChanged,refresh)
    return () => { active = false;window.removeEventListener(libraryChanged,refresh) }
  }, [tab])
  const examplesMenu = <details className="ribbon-dropdown" data-test="examples-menu">
    <summary className="desktop-ribbon-tool" title="Open an example model" aria-label="Examples" aria-disabled={busy || picking || exampleBusy}
      onClick={e => { if (busy || picking || exampleBusy) e.preventDefault() }}><Icon name="load" size={25}/><span>Examples ▾</span></summary>
    <div className="ribbon-menu" role="menu" aria-label="Examples">
      {[localFolderPicker() ? REFERENCE_CATALOG : localExamples, BUNDLED_EXAMPLES].map((items, index) => items.length > 0 && <div role="group" aria-label={index ? 'Included with Quick Scan' : 'Local reference examples'} key={index}>
      <div className="example-group-label">{index ? 'Included with Quick Scan' : 'Local reference examples'}</div>
      {items.map(item => {
        const mapped=index===0 ? library?.slots[item.id] : undefined
        const missing = index === 0 && !mapped && !localExamples.some(i => i.id === item.id)
        return <button key={item.id} role="menuitem" title={missing ? 'Choose the local folder containing ' + item.file : mapped?.label ?? item.file} data-test={`example-${item.id}`} disabled={!onExample || busy || picking || exampleBusy}
          onClick={async event => {
            event.currentTarget.closest('details')?.removeAttribute('open')
            if (missing) {
              try {
                if (!await localFolderPicker()?.()) return
                const lib=await libraryBridge()?.exampleLibrary?.();setLibrary(lib??null)
                const found = await installedExamples(); setLocalExamples(found)
                const m=lib?.slots[item.id]
                if(m && !m.verify){onExample?.('local:'+m.key+':'+m.file);return}
                if (!found.some(i => i.id === item.id)) { useStore.setState({errorText:item.file+' was not found. Check My examples or change the mapped folder in Settings.'}); return }
              } catch { useStore.setState({errorText:'Could not read that folder. Check the mapping in Settings.'}); return }
            }
            onExample?.(mapped && !mapped.verify ? 'local:'+mapped.key+':'+mapped.file : item.id)
          }}>{item.label}{missing && <span aria-hidden="true" style={{float:'right', color:'var(--dim)'}}>&hellip;</span>}</button>
      })}
      </div>)}
      {library?.entries.some(e=>!Object.values(library.slots).some(s=>s.verify && s.key===e.key)) && <div role="group" aria-label="My examples"><div className="example-group-label">My examples</div>
        {library.entries.filter(e=>!Object.values(library.slots).some(s=>s.verify && s.key===e.key)).map(e=><button key={e.key} role="menuitem" title={e.label} disabled={busy||picking||exampleBusy} onClick={ev=>{ev.currentTarget.closest('details')?.removeAttribute('open');onExample?.('local:'+e.key+':'+e.file)}}>{e.label}</button>)}
      </div>}
    </div>
  </details>
  const fileGroup = <Group label="File">{tool('Open', 'load', onOpen, busy || picking || registrationOpen, 'Open a scan or project')}{tool('Save', 'save', onSave, busy || registrationOpen || !savable, 'Save the entire Quick Scan project')}</Group>
  const analysis = <Group label="Analysis">{cad('compareCad', 'Compare', 'compare', true)}</Group>
  // Export ▸ the CAD model is the big key. Its arrow (a split key, kept narrow
  // so Main grows by no more than the arrow) holds the exports that were only in the measuring panel, out of sight once Extract
  // primitives closes it (audit roadmap 15, 1.3.72): the fitted elements as
  // STEP in either form, and the scan as a point cloud.
  const solidsReady = useElementsStepReady('solids')
  const surfacesReady = useElementsStepReady('surfaces')
  const nothingToWrite = 'Fit an element, measure on a section in 2D Measure, or extrude a section’s shadow first: there is nothing to write yet'
  const elementsKey = (label: string, style: StepStyle, ready: boolean, hint: string) =>
    tool(label, 'exportStep', () => onExportElements?.(style), holdsWork || !onExportElements || !ready, ready ? hint : nothingToWrite, false, label, false)
  const cloudKey = (label: string, format: CloudFormat, hint: string) =>
    tool(label, 'scan', () => onExportCloud?.(format), holdsWork || !file || !onExportCloud, file ? hint : 'Open a scan first: there is no scan to export', false, label, false)
  const moreExports = (onExportElements || onExportCloud) && <details className="ribbon-dropdown ribbon-split" data-test="export-menu"><summary className="desktop-ribbon-tool" aria-label="More exports" title="More exports: the fitted elements as STEP, or the scan as a point cloud"><span aria-hidden="true">▾</span></summary><div className="ribbon-menu">
    {elementsKey('Elements as STEP: solids and faces', 'solids', solidsReady, 'The fitted elements, what was measured on the sections and the extruded shadows as STEP bodies CAD can build on: bounded faces and closed solids')}
    {elementsKey('Elements as STEP: construction surfaces', 'surfaces', surfacesReady, 'The fitted elements and what was measured on the sections as STEP reference geometry: trimmed surfaces and curves with no topology')}
    <hr />
    {cloudKey('Scan as point cloud: PLY', 'ply', 'Every vertex of the scan with its normal, in a binary PLY, where the scan now stands')}
    {cloudKey('Scan as point cloud: XYZ', 'xyz', 'Every vertex of the scan with its normal, as x y z nx ny nz text, where the scan now stands')}
  </div></details>
  const exportGroup = <Group label="Export Model">{cadActions ? cad('export', 'Export', 'exportStep', false, false, 'Export Model') : tool('Export', 'exportStep', onExport, needsScan, 'Export', false, 'Export Model')}{moreExports}</Group>
  const scanGroup = <Group label="Scan Data">{tool('Prepare Scan', 'prepareScan', () => { if (mesh) useShell.getState().openEditScan(true) }, needsScan, 'Prepare Scan: a four-step guide — mesh quality, symmetry, alignment primitives, alignment')}{tool('Edit Scan', 'wsMesh', editScan, locked || !file || !mesh, 'Open scan selection and editing')}{tool('Deselect All', 'select', onDeselect, locked || !file || marked === 0, 'Clear the painted scan selection')}</Group>
  // QUICKSURFACE's small key with a visible label: a 16 px icon and the name,
  // three to a column (Scan Data's Tools, Align and Colors groups).
  const smallText = (label: string, icon: IconName, action: () => void, disabled = false, hint = label, tipKey = label) => (
    <button className="ribbon-text-key with-icon" key={label} disabled={disabled} title={nativeTip(tipKey, hint, disabled)} data-test={`ribbon-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`} onClick={action}>
      <Icon name={icon} size={16} /><span>{label}</span>
    </button>
  )
  const constructButton = (label: string, icon: IconName, action: ConstructAction, compact = false) => {
    const run = () => action?.run()
    const disabled = (!(action && 'ownLock' in action) && locked) || !action || action.disabled
    return compact ? smallText(label, icon, run, disabled, action?.title) : tool(label, icon, run, disabled, action?.title)
  }
  // A CAD-plugin action as a small labelled key, as QUICKSURFACE draws most of
  // its CAD commands; the same first-use kernel loading as cad().
  const cadText = (id: string, label: string, icon: IconName, scanRequired = false, tipKey = label) => {
    const action = cadActions?.[id]
    const loading = action?.title?.includes('CAD kernel')
    const disabled = locked || !!pending || !action || (scanRequired && (!file || cloud)) || (!!action.disabled && !loading)
    return smallText(label, icon, () => {
      go('reverse')
      if (loading) { setPending(id); useStore.getState().setStatus(`Preparing CAD tools for ${label}…`) }
      else action?.run()
    }, disabled, action?.title || `${label} — open its contextual editor`, tipKey)
  }
  const soonText = (label: string, icon: IconName) => smallText(label, icon, () => {}, true, `${label} is not built in Quick Scan yet`)
  const sectionsAction = cadActions?.multipleSections
  const multiSectionsButton = tool('Multiple sections', 'multipleSections', () => sectionsAction?.run(),
    locked || !file || !sectionsAction || sectionsAction.disabled, 'Create multiple slices on the scan data using starting plane, axis or guide curve', false, 'Multiple sections', false)
  const markingKeys = onRestoreDraft && <div className="ribbon-text-stack" data-test="ribbon-marking">
    {smallText('Restore marking', 'undo', onRestoreDraft, markingLocked, discardedPoints ? `Bring back the box closed unfinished, with the ${discardedPoints.toLocaleString('en-US')} points marked for it` : 'No marking to restore: a box closed unfinished keeps its marked surface until the next element is started')}
    {smallText('Forget marking', 'bin', () => useStore.getState().forgetDiscarded(), markingLocked, discardedPoints ? 'Let go of the kept marking' : 'No kept marking to forget')}
  </div>
  const main = <>
    {fileGroup}{scanGroup}
    <Group label="Primitives">{primitives}{construct}{markingKeys}</Group>
    <Group label="Align">{alignMenu}</Group>
    <Group label="Cross sections">{cad('sketch', '2D Sketch', 'sketch')}{multiSectionsButton}</Group>
    <Group label="Surfacing">{cad('surface', 'Fit Surface', 'surface', true)}{surfacingMenu}</Group>
    <Group label="Freeform">{cad('newFreeform', 'New Freeform', 'freeform', true)}{cad('autoFreeform', 'Auto Freeform', 'autoFreeform', true)}</Group>
    <Group label="Part Design"><div className="ribbon-text-stack">{cadText('extrude', 'Extrude', 'extrude')}{cadText('revolve', 'Revolve', 'revolve')}{cadText('moveFace', 'Move face', 'moveFace')}</div>{cad('trim', 'Trim', 'trim')}<div className="ribbon-text-stack">{cadText('booleanJoin', 'Combine', 'opJoin')}{cadText('booleanCut', 'Cut', 'opCut')}{cadText('booleanIntersect', 'Intersect', 'opIntersect')}</div>{patternMenu}{cad('fillet', 'Fillet / Chamfer', 'fillet')}</Group>
    {analysis}{exportGroup}
  </>
  // A command QUICKSURFACE has in this place that Quick Scan has not built yet:
  // shown greyed in its position so the layout matches.
  const smallSoon = (label: string, icon: IconName) => smallText(label, icon, () => {}, true, `${label} is not built in Quick Scan yet`)
  const meshAction = (id: string) => cadActions?.[id]
  const meshTool = (id: string, label: string, icon: IconName, hint: string, small = false) => {
    const a = meshAction(id)
    const run = () => a?.run()
    const off = needsScan || !a || a.disabled
    return small ? smallText(label, icon, run, off, a?.title ?? hint) : tool(label, icon, run, off, a?.title ?? hint)
  }
  // The Scan Data tab as QUICKSURFACE lays it out: Edit Scan data, Tools, Align,
  // Colors, Export Visible. Hide Selected and Isolate are Quick Scan's own extra
  // keys and keep a group of their own at the end.
  const scanDataTab = <>
    <Group label="Edit Scan data">
      {tool('Edit', 'wsMesh', editScan, locked || !file || !mesh, 'Open scan selection and editing')}
      <div className="ribbon-text-stack">
        {smallText('Deselect All', 'select', onDeselect, locked || !file || marked === 0, 'Clear the painted scan selection')}
        {smallText('Show Hidden', 'eye', onShowHidden, hiddenTriangles === 0, 'Show all hidden triangles')}
        {smallText('Invert Hidden', 'markInvert', () => onInvertHidden?.(), !onInvertHidden || hiddenTriangles === 0, 'Swap hidden and shown triangles')}
      </div>
    </Group>
    <Group label="Tools">
      {meshTool('meshReduce', 'Reduce polygons', 'reduceMesh', 'Make a lighter mesh within a tolerance of the scan')}
      {meshTool('meshSmooth', 'Reduce noise', 'smoothMesh', 'Smooth the scatter on the scan')}
      <div className="ribbon-text-grid">
        {meshTool('meshScale', 'Scale', 'dimLength', 'Make the scan bigger or smaller, as a value or a percentage', true)}
        {meshTool('meshFlip', 'Flip Normals', 'flip', 'Turn a surface that faces the wrong way', true)}
        {smallSoon('Re-polygonize', 'mesh')}
        {smallSoon('Average Mesh', 'mesh')}
        {meshTool('meshMirror', 'Mirror', 'mirror', 'Reflect the scan in the OXY, OYZ or OXZ plane', true)}
        {smallSoon('Unroll', 'sheet')}
      </div>
    </Group>
    <Group label="Align">
      {tool('Align by Coordinate System', 'coordinateSystem', alignCoordinates, alignLocked, 'Pick primary, secondary and tertiary features, preview, then Apply')}
      {tool('Align Interactive', 'navigate', () => { dropEmptyBox(); go('elements'); useShell.getState().setExtractOpen(false); useMark.getState().setGesture(null); useInteractiveAlign.getState().start(useStore.getState().modelCenter) }, alignLocked, 'Drag a colored axis arrow or rotation arc to position the scan; OK applies and Cancel restores the original pose')}
      <div className="ribbon-text-stack">
        {smallText('By N points', 'pickPoints', onPointAlign, needsScan || !canRegister, 'Match corresponding points on the scan and reference')}
        {smallText('Fine-align', 'compare', onFineAlign, needsScan || !canRegister, 'Refine the scan against a CAD body or all other visible meshes')}
        {smallSoon('Global Fine Align', 'compare')}
      </div>
    </Group>
    <Group label="Colors"><div className="ribbon-text-stack">{smallText('Auto colorize', 'scanColours', () => onAutoColorize?.(), needsScan || !onAutoColorize, 'Give each mesh a colour of its own')}{smallText('Set Default Color', 'colourPlot', () => onDefaultColor?.(), needsScan || !onDefaultColor, 'Put the default scan colour back')}</div></Group>
    <Group label="Export Visible">{tool('Export', 'exportStep', () => onExportVisible?.(), needsScan || !onExportVisible, 'Export the visible scan data as an STL mesh (hidden triangles are left out)', false, 'Export Visible')}</Group>
    <Group label="Visibility">{tool('Hide Selected', 'eyeOff', onHideSelected, needsScan || marked === 0, 'Hide the selected triangles')}{tool('Isolate', 'model', onIsolate, needsScan || marked === 0, 'Leave the selected triangles and hide the rest')}</Group>
  </>
  // Freeform and Surfacing as seen live in QUICKSURFACE 8.0.128 (2026-11-02):
  // large keys first, then columns of small labelled keys; no File or Export.
  const freeformTab = <>
    <Group label="Create New Freeform">{cad('newFreeform', 'New Freeform', 'freeform', true)}{cad('autoFreeform', 'Auto Freeform', 'autoFreeform', true)}
      <div className="ribbon-text-stack">{cadText('wrapSurface', 'Wrap Surface', 'elCylinder', true)}{cadText('freeformSketch', 'From 3D Sketch', 'sketch3', true)}{cadText('freeformObj', 'From quad OBJ ...', 'load')}</div></Group>
    <Group label="Tools"><div className="ribbon-text-stack">{cadText('thicken', 'Thicken', 'shell', false, 'Freeform:Thicken')}{cadText('offsetBody', 'Offset', 'sheet', false, 'Freeform:Offset')}{cadText('convertFreeform', 'Convert to CAD body', 'exportStep')}</div></Group>
    {exportGroup}
  </>
  const surfacingTab = <>
    <Group label="Create">{cad('surface', 'Fit Surface', 'surface', true)}{cad('surfaceLoft', 'Loft', 'loft')}
      <div className="ribbon-text-stack">{soonText('Fill Surface', 'fillHoles')}{cadText('sweep', 'Sweep', 'spline')}{cadText('pipe', 'Pipe', 'elCylinder')}</div>
      <div className="ribbon-text-stack">{cadText('planarSheet', 'From 2D sketch', 'sheet')}</div>
      {cad('network', '3D Sketch', 'sketch3', true)}
      <div className="ribbon-text-stack">{cadText('thread', 'Helix', 'rotateCw')}{soonText('Roll Sketch', 'revolve')}</div></Group>
    <Group label="Tools">
      <div className="ribbon-text-stack">{cadText('duplicateFace', 'Duplicate Face', 'deleteSurface')}{cadText('offsetBody', 'Offset', 'sheet', false, 'Surfacing:Offset')}{cadText('thicken', 'Thicken', 'shell', false, 'Surfacing:Thicken')}</div>
      <div className="ribbon-text-stack">{cadText('extendSurface', 'Extend Surface', 'extendSurface')}{cadText('sewSurfaces', 'Sew surfaces', 'opJoin')}{cadText('projectSketch', 'Project sketch', 'project')}</div>
      <div className="ribbon-text-stack">{cadText('flatten', 'Flatten', 'sheet')}{cadText('trim', 'Trim', 'trim')}{cadText('sheet', 'Extrude Surface', 'extrude')}</div></Group>
  </>
  // The CAD tab as QUICKSURFACE lays it out: Create is columns of small
  // labelled keys around a large Trim, and Patterns a stack.
  const cadTab = <>
    <Group label="Cross sections">{cad('sketch', '2D Sketch', 'sketch')}{multiSectionsButton}</Group>
    <Group label="Create">
      <div className="ribbon-text-stack">{cadText('extrude', 'Extrude', 'extrude')}{cadText('revolve', 'Revolve', 'revolve')}</div>
      {cad('trim', 'Trim', 'trim')}
      <div className="ribbon-text-stack">{cadText('booleanJoin', 'Combine', 'opJoin')}{cadText('booleanCut', 'Cut', 'opCut')}{cadText('booleanIntersect', 'Intersect', 'opIntersect')}</div>
      <div className="ribbon-text-stack">{cadText('shell', 'Shell', 'shell')}{cadText('draft', 'Draft', 'draft', false, 'CAD:Draft')}{cadText('deleteFace', 'Delete faces', 'deleteSurface')}</div>
      <div className="ribbon-text-stack">{cadText('moveBody', 'Move body', 'navigate')}{cadText('moveFace', 'Move face', 'moveFace')}{soonText('Separate bodies', 'islands')}</div>
      <div className="ribbon-text-stack">{cadText('scaleBody', 'Scale body', 'dimLength')}{cadText('split', 'Split solid', 'split')}</div>
      <div className="ribbon-text-stack">{cadText('extract', 'Extract', 'extract')}{cadText('hole', 'Hole', 'hole')}{cadText('cutPlane', 'Cut by plane', 'cutPlane')}</div>
    </Group>
    <Group label="Edges">{cad('fillet', 'Fillet / Chamfer', 'fillet')}</Group>
    <Group label="Patterns"><div className="ribbon-text-stack">{cadText('patternCircular', 'Circular pattern', 'rotateCcw')}{cadText('patternLinear', 'Linear pattern', 'pattern')}{cadText('mirror', 'Mirror', 'mirror', false, 'CAD:Mirror')}</div></Group>
    {exportGroup}</>
  const settingsTab = <>
    {/* units-ok: setUnits receives the stored unit identifier. */}
        <Group label="Display Units">{tool('Millimetres', 'dimLength', () => usePrefs.getState().setUnits('mm'), units === 'mm', 'Show and type lengths in millimetres')}{tool('Inches', 'dimLength', () => usePrefs.getState().setUnits('in'), units === 'in', 'Show and type lengths in inches')}{tool('Metres', 'dimLength', () => usePrefs.getState().setUnits('m'), units === 'm', 'Show and type lengths in metres')}</Group>
    <Group label="Software Options">{tool('Options', 'settings', () => usePrefs.getState().openSettings(true), false, 'Navigation, display, files and agent options')}{tool('Mouse controls', 'navigate', () => usePrefs.getState().openSettings(true, 'navigation'), false, 'Navigation scheme and display options')}</Group></>
  const analysisTab = <>
    <Group label="Tools">
      {tool('Measure', 'wsMeasure', () => useMeasureTool.getState().setOpen(true), locked || (!file && !measureReady), 'Measure sketch points, solid edges and faces, or points on a scan')}
      <div className="ribbon-text-stack">
        {smallText('Surface Area', 'surface', cadActions?.cadSurfaceArea?.run ?? onSurfaceArea,
          cadActions?.cadSurfaceArea ? inspectionLocked || cadActions.cadSurfaceArea.disabled : needsScan,
          cadActions?.cadSurfaceArea ? cadActions.cadSurfaceArea.title ?? 'Surface area of the CAD body' : 'Surface area of the scan mesh')}
        {smallText('Volume', 'model', cadActions?.cadVolume?.run ?? onVolume,
          cadActions?.cadVolume ? inspectionLocked || cadActions.cadVolume.disabled : needsScan,
          cadActions?.cadVolume ? cadActions.cadVolume.title ?? 'Volume enclosed by the CAD body' : 'Volume enclosed by the scan mesh')}
      </div>
      <div className="ribbon-text-stack">{cadText('zebra', 'Zebra Stripes', 'curvature')}{cadText('envMap', 'Environment Map', 'scanColours')}{cadText('draftAnalysis', 'Draft', 'draft', false, 'Analysis:Draft')}</div>
      {tool('Snapshot', 'splitView', onSnapshot, modelRolled || !file, 'Snapshot to clipboard — copy the view as a picture')}
    </Group>
    <Group label="Control">{cad('compareCad', 'Compare', 'compare', true)}{tool('Compare to other meshes', 'compare', () => go('deviation'), locked, 'Compare the scan with a second mesh in Surface Deviation')}</Group>
    {/* Section is Quick Scan's own: one cut or shadow kept as a section, for
        2D Measure beside it. The side panel's Section key was its only way
        in, and the desktop layout does not show that panel, so from the
        ribbon redesign until 1.3.68 only an AI app (section_cut) could make
        one. Construct stays QUICKSURFACE's own groups. Dimension and
        Tolerance came the same way in 1.3.71: before, their only keys were
        in that panel too, which closes with Extract primitives and comes
        back only through its chip. */}
    <Group label="Inspection">{tool('Section', 'section', () => { go('elements'); onSection?.() }, needsScan || !onSection, 'Cut the scan with a plane, or take its shadow on the plane, and keep it as a section for 2D Measure, DXF and STEP')}{tool('Dimension', 'dimDistance', () => { go('elements'); useStore.getState().startDimension('dist-point-point') }, dimensionLocked || !dimensionable, dimensionable ? 'Measure a distance, angle or diameter between fitted elements and keep it as a dimension' : 'Fit an element first: a dimension is measured between fitted elements and sections')}{tool('Tolerance', 'note', () => { go('elements'); useStore.getState().startDimension('form-flatness') }, dimensionLocked || !tolerable, tolerable ? 'Check a fitted element against a GD&T tolerance: form, orientation, location or runout' : 'Fit an element first: a tolerance is read off a fitted element')}{tool('Wall thickness', 'wsThickness', () => go('thickness'), locked, 'Map the wall thickness of the part itself — no reference needed')}{tool('2D Measure', 'wsFlat', () => go('flat'), locked, 'Measure a flatbed scan the way a measuring microscope would')}</Group></>
  return <div className="desktop-ribbon" aria-label="Workspace tools" inert={rolledTools || undefined} aria-disabled={rolledTools || undefined} title={rolledTools ? 'Restore End of Model in History before creating or editing geometry.' : undefined} style={rolledTools ? { opacity: .55 } : undefined}>
    {tab === 'main' ? main : tab === 'view' ? <>
      <Group label="Edit"><div className="ribbon-text-stack"><UndoRedo ribbon text />{cadText('rebuild', 'Rebuild', 'rotateCw')}</div></Group>
      <Group label="View">
        {tool('Zoom To Fit', 'fitAll', () => onFitView?.(), !onFitView)}
        {tool('Isometric', 'model', () => onView?.('iso'), !onView)}
        {/* The six standard views as small text keys, three to a column, as QUICKSURFACE lays them out. */}
        <div className="ribbon-text-grid" role="group" aria-label="Standard views">
          {([
            ['top', 'Top'], ['left', 'Left'], ['front', 'Front'], ['bottom', 'Bottom'], ['right', 'Right'], ['rear', 'Back'],
          ] as [StandardView, string][]).map(([view, label]) => (
            <button key={view} className="ribbon-text-key" data-test={`ribbon-${label.toLowerCase()}`} disabled={!onView} title={`${label} view`} onClick={() => onView?.(view)}>{label}</button>
          ))}
        </div>
        <button className="desktop-ribbon-tool" data-test="ribbon-coordinate-system" aria-pressed={coordinates}
          title={nativeTip('Coordinate System', 'Show or hide the world coordinate system', false)}
          onClick={() => useNavigationView.getState().setCoordinates(!coordinates)}>
          <Icon name="coordinateSystem" size={30} /><span>Coordinate System</span>
        </button>
      </Group>
      <Group label="Background style"><div className="ribbon-text-stack">{smallText('Linear', 'mesh', () => useNavigationView.getState().setBackground('linear'), false, 'Background: a gradient from top to bottom')}{smallText('Studio', 'mesh', () => useNavigationView.getState().setBackground('studio'), false, 'Background: a studio vignette, lighter in the middle')}</div></Group>
      <Group label="Display">{tool(wireframe ? 'Solid view' : 'Wireframe', 'mesh', () => useStore.getState().setWireframe(!wireframe), !file || cloud)}{tool(seeThrough.on ? 'Opaque' : 'Transparent', 'transparent', () => seeThrough.set(!seeThrough.on), !file || cloud || Boolean(seeThrough.disabled))}{tool('Show scan', 'eye', () => scanShown ? scanShown.set(true) : useStore.getState().setScanHidden(false), !file || Boolean(scanShown?.disabled))}{tool('Hide scan', 'eyeOff', () => scanShown ? scanShown.set(false) : useStore.getState().setScanHidden(true), !file || Boolean(scanShown?.disabled))}</Group>
    </> : tab === 'scan' ? scanDataTab
      : tab === 'construct' ? <>
        <Group label="From scan data">{primitives}{markingKeys}</Group>
        <Group label="Primitives">
          {constructButton('Plane', constructionIcons.plane, construction.plane)}
          <div className="ribbon-text-stack">
            {constructButton('Middle plane', constructionIcons.middle, construction.middle, true)}
            {constructButton('Plane along path', constructionIcons.path, construction.path, true)}
            {constructButton('Plane through sketch line', constructionIcons.linePlane, construction.linePlane, true)}
          </div>
          <div className="ribbon-text-stack">
            {constructButton('Plane from 2D sketch', constructionIcons.sketch, construction.sketch, true)}
            {constructButton('Plane from current view', constructionIcons.view, construction.view, true)}
          </div>
          {constructButton('Cylinder', constructionIcons.cylinder, construction.cylinder)}
          {constructButton('Cone', constructionIcons.cone, construction.cone)}
          {constructButton('Sphere', constructionIcons.sphere, construction.sphere)}
          {constructButton('Symmetry Plane', constructionIcons.symmetry, construction.symmetry)}
          <span className="ribbon-construction-divider" aria-hidden="true" />
          {constructButton('Reference Line', constructionIcons.line, construction.line)}
          {constructButton('Reference Point', constructionIcons.point, construction.point)}
          <span className="ribbon-construction-divider" aria-hidden="true" />
          <div className="ribbon-text-stack">
            {constructButton('Plane from CAD', constructionIcons.planeCad, construction.planeCad, true)}
            {constructButton('Cylinder from CAD', constructionIcons.cylinderCad, construction.cylinderCad, true)}
            {constructButton('Cone from CAD', constructionIcons.coneCad, construction.coneCad, true)}
          </div>
          <span className="ribbon-construction-divider" aria-hidden="true" />
          <div className="ribbon-text-stack">
            {constructButton('Circle', constructionIcons.circle, construction.circle, true)}
            {constructButton('Torus', constructionIcons.torus, construction.torus, true)}
          </div>
        </Group>
      </>
      : tab === 'region' ? <>{fileGroup}<Group label="Reference Regions">
        {tool('Auto Region', 'scan', () => { dropEmptyBox(); onRegionTool?.('auto') }, holdsWork || !file || cloud || extractOpen, 'Find and classify regions across the scan')}
        {tool('Group', 'pattern', () => { dropEmptyBox(); onRegionTool?.('group') }, holdsWork || !file || cloud || extractOpen, 'Combine selected regions')}
        {tool('Split', 'splitView', () => { dropEmptyBox(); onRegionTool?.('split') }, holdsWork || !file || cloud || extractOpen, 'Split regions by geometry, picked line, or selection')}
        {tool('Insert', 'select', () => { dropEmptyBox(); onRegionTool?.('insert') }, holdsWork || !file || cloud || extractOpen, 'Create a region from selected triangles')}
      </Group></>
      : tab === 'freeform' ? freeformTab
      : tab === 'surfacing' ? surfacingTab
      : tab === 'cad' ? cadTab
      : tab === 'settings' ? settingsTab
      : tab === 'help' ? <>
        <Group label="Help">{tool('Help', 'note', () => window.open('https://github.com/stuartraymor/quick-scan#readme', '_blank'), false, 'Quick Scan documentation on GitHub (opens your browser)')}{tool('Shortcuts', 'navigate', () => setHelpDialog('shortcuts'), false, 'Keyboard shortcuts')}{examplesMenu}{updater ? tool(updater.label === 'Check for updates' ? 'Check for update' : updater.label, 'rotateCw', updater.run, updater.busy, updater.title) : tool('Check for update', 'rotateCw', () => {}, true, 'Updates are checked by the Windows app')}</Group>
        <Group label="System"><div className="ribbon-text-stack">{textKey('System Log ...', () => setHelpDialog('log'), 'Warnings and errors since Quick Scan started')}{textKey('Reset layout...', () => { if (window.confirm('Reset the layout? The ribbon returns to the Main tab and the tool panel is put back.')) useShell.getState().resetLayout() }, 'Put the ribbon tab and tool panel back as they start')}{textKey('Change log', () => setHelpDialog('changelog'), 'What changed in each release')}</div></Group>
        <Group label="About"><div className="ribbon-text-stack">{textKey('Credits ...', () => useStore.getState().openImprint(true), 'Licences, attribution and imprint')}{textKey('About ...', () => setAbout(true), 'Version and licence')}</div></Group></>
      : tab === 'ai' ? <>{fileGroup}
        <Group label="Connection">{tool(agentLink ? 'Disconnect AI' : 'Connect AI', 'navigate', () => usePrefs.getState().setAgentLink(!agentLink), busy, agentLink ? `${AGENT_STATUS[agent.status]} — click to switch the AI connection off` : 'Let an AI app on this computer drive Quick Scan (scanruler connector)')}{tool('AI settings', 'settings', () => usePrefs.getState().openSettings(true, 'agents'), false, 'Port, token and data permissions (Settings → Agents)')}</Group>
        <Group label="Rebuild">{tool('Rebuild with AI', 'model', () => setAiWizard(true), false, 'Step by step: connect, add the connector to your AI app, leave notes, ask it to rebuild')}</Group>
        <Group label="Notes">{agentLink ? <>{cad('note', 'Add note', 'note')}{cad('notes', 'Notes', 'labels')}</> : <>{tool('Add note', 'note', () => {}, true, 'Switch the AI connection on first')}{tool('Notes', 'labels', () => {}, true, 'Switch the AI connection on first')}</>}</Group>
        <div className="desktop-ribbon-group ai-status" data-test="ai-ribbon-status"><span title={agentHint}>{!agentLink?'AI connection off':agent.status==='refused'?'AI: check pairing':agentHint.includes("isn't running")?'AI: restart your AI app':`AI: ${AGENT_STATUS[agent.status]}`}</span>{agentLink&&(agent.status==='refused'||agentHint.includes("isn't running"))&&<button onClick={()=>setAiWizard(true)}>Set up my AI app</button>}</div></>
      // Analysis, and the former Wall Thickness / 2D Measure tabs, which now live in it.
      : analysisTab}
    {helpDialog && <HelpDialog id={helpDialog} onClose={() => setHelpDialog(null)} />}
    {about && <div className="modalback" data-test="about-dialog" onClick={() => setAbout(false)}><div className="modal about-quick-scan" role="dialog" aria-label="About Quick Scan" {...dialogKeys} onClick={e => e.stopPropagation()}><h2>Quick Scan v{APP_VERSION}</h2><p>Reverse engineering for 3D scans, laid out for QUICKSURFACE users. Built on ScanRuler by Stefan Hermann (CNC Kitchen), AGPL-3.0-only.</p><p>Quick Scan is independent and is not affiliated with or endorsed by KVS Ltd / QUICKSURFACE.</p><div className="toolrow"><button onClick={() => useStore.getState().openImprint(true)}>Credits</button><button className="primary" data-test="about-close" onClick={() => setAbout(false)}>Close</button></div></div></div>}
    <AiWizard open={aiWizard} onClose={() => setAiWizard(false)} onAddNote={cadActions?.note && !cadActions.note.disabled ? () => { go('reverse'); cadActions.note?.run() } : null} noteDisabledReason={cadActions?.note?.title} />
    <div className="desktop-ribbon-group desktop-ribbon-assistant"><div className="desktop-ribbon-tools">{tool('AI', 'model', () => useShell.getState().setRibbonTab('ai'), false, 'AI tab: connect an AI app, leave notes for it, rebuild with AI')}</div><span className="desktop-ribbon-label">Assistant</span></div>
  </div>
}
