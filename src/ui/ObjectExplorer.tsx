// SPDX-License-Identifier: AGPL-3.0-only
// Document browser. Every eye calls the existing visibility action; the
// explorer does not own geometry or introduce a second document model.
// Menus follow QUICKSURFACE's Objects/History (analysis/quick-scan-v1.2.14/
// native/NOTES.md): object-aware commands, F2 rename in place, Delete that
// lists what goes with it, Hide All But This, Disable All Next / Enable To
// Here, and a card naming the parents and dependents of the row in focus.
import { duplicateCoreElement, elementProperties, flipCoreElement, lockCoreElement, objectDeleteKey, recolorCoreObject, renameCoreObject, sectionProperties } from '../app/objectActions'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { draftHolds, useStore } from '../state/store'
import { useShell } from '../state/shellStore'
import { REFERENCE_PLANES, referencePlaneShown, useNavigationView, type ReferencePlane } from '../state/navigationViewStore'
import { dimHolds, historyAction } from '../state/historyStore'
import { dimensionTypeInfo, type Dimension } from '../core/dimensions'
import type { ExplorerCoreItem, ExplorerHistoryEntry } from '../plugins/api'
import { ExplorerCheckbox, ExplorerGroup } from './ExplorerVisibility'
import { RegionRows, type RegionTreeActions } from './ReferenceRegionRows'
import { canDisableAllNext, documentHistoryStep, documentHistoryToEnd, endOfModelAfter, placeEndOfModelAtStart, setDocumentHistoryBoundary, useDocumentOrder } from '../state/documentOrderStore'
import { panelAllows, panelRefusal, usePanelAccess, type PanelOperation } from '../state/panelAccess'
import { useUnits } from '../app/useUnits'
import { sectionRefElement } from '../core/section/frame'
import { dependencyCard, dependencyCascade, dimensionsOn, historyTree } from '../core/explorerDependencies'
import { endOfModelActions, publishExplorerEntries, registerExplorerIsolate, useExplorer } from '../state/explorerStore'
import { ExplorerDeleteConfirm, ExplorerMenu, ExplorerProperties, explorerMenuAt, pickColor, type ExplorerMenuAt, type ExplorerMenuItem, type PropertyRow } from './ExplorerMenu'
import './object-explorer.css'

/** Where the dependency card goes: the view's top-left corner, as in
 *  QUICKSURFACE, past any panel docked in that corner (the CAD tools panel),
 *  so the card never covers a panel's own controls. */
function dependencyCardPlace(explorer: HTMLElement): { left: number; top: number } {
  const box = explorer.getBoundingClientRect()
  let left = box.right + 8
  const top = box.top + 6
  const view = document.querySelector('.viewport')
  const width = view?.getBoundingClientRect().width ?? 0
  for (let tries = 0; view && typeof document.elementsFromPoint === 'function' && tries < 3; tries++) {
    // A panel over the corner: the outermost element under the point that
    // is neither the view nor holds it, and not a layer as wide as the view.
    const under = document.elementsFromPoint(left + 4, top + 4).filter(e => e.tagName !== 'CANVAS' && e !== view && !e.contains(view) && !e.closest('.object-explorer, .explorer-dependency-card'))
    const panel = under.map(e => { let at: Element = e; while (at.parentElement && at.parentElement !== view && !at.parentElement.contains(view)) at = at.parentElement; return at })
      .find(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.width < width * 0.6 && r.right > left })
    if (!panel) break
    left = panel.getBoundingClientRect().right + 8
  }
  return { left, top }
}

function TreeMark({ kind = 'object' }: { kind?: 'object' | 'mesh' | 'plane' | 'history' }) {
  return <svg className="explorer-icon" width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true">
    {kind === 'plane' ? <path d="M2 13 7 5l11 2-5 8Z M10 2v16" /> : kind === 'history' ? <><path d="M5 5a7 7 0 1 1-2 7 M2 3v5h5" /><path d="M10 6v5l3 2" /></> : kind === 'mesh' ? <><path d="m10 2 7 5v8l-7 3-7-5V5Z M3 5l7 6 7-4 M10 11v7 M10 2v9 M3 13l14 2" /></> : <><path d="m10 2 7 4v9l-7 3-7-4V6Z M3 6l7 4 7-4 M10 10v8" /></>}
  </svg>
}

/** The reference planes' rows: each in the colour of the axis it zeroes, as
 *  the planes are drawn. */
const REFERENCE_PLANE_ROWS: Record<ReferencePlane, { label: string; color: string }> = {
  xy: { label: 'XY Plane', color: '#1877c0' },
  xz: { label: 'XZ Plane', color: '#2e7d46' },
  yz: { label: 'YZ Plane', color: '#e5534b' },
}

/** What the scan row's menu can do, supplied by the app. */
export interface ExplorerScanActions {
  edit?: () => void
  tinted?: boolean
  color?: (hex: string) => void
  defaultColor?: () => void
  seeThrough?: { on: boolean; set: (on: boolean) => void }
  mesh?: { on: boolean; set: (on: boolean) => void }
  exportMesh?: (format: 'stl' | 'ply') => void
  properties?: () => PropertyRow[]
}

/** Core row selection keys ("element:3") and their History keys ("core:element:3"). */
const docKey = (key: string) => key === 'scan' ? 'scan' : `core:${key}`
type CoreKind = 'element' | 'section'
const parseCore = (key: string): { kind: CoreKind; id: number } | null => {
  const match = /^(?:core:)?(element|section):(\d+)$/.exec(key)
  return match ? { kind: match[1] as CoreKind, id: Number(match[2]) } : null
}
const ROLLED = 'The model is rolled back. Place End of Model at the end before deleting.'

type MenuState =
  | { kind: 'core'; at: ExplorerMenuAt; key: string; location: 'object' | 'history' }
  | { kind: 'multi'; at: ExplorerMenuAt; keys: string[] }
  | { kind: 'scan'; at: ExplorerMenuAt; location: 'object' | 'history' }
  | { kind: 'group'; at: ExplorerMenuAt; label: string; group: 'element' | 'section'; ids: number[] }
  | { kind: 'end'; at: ExplorerMenuAt }

export function ObjectExplorer({ pluginObjects, pluginHistoryEntries = [], pluginCoreItems, pluginVisibility = [], coreVisibility, onEditElement, onEditSection, onDeleteElement, onDeleteSection, onPickReference, scanVisibility, scanActions, regionActions }: { pluginObjects?: ReactNode; pluginHistoryEntries?: readonly ExplorerHistoryEntry[]; pluginCoreItems?: (key: string) => readonly ExplorerCoreItem[]; pluginVisibility?: { values: readonly boolean[]; disabled: boolean; setVisible(on: boolean): void }[]; coreVisibility?: { on: boolean; set(on: boolean): void }; onDeleteElement?: (id: number) => void; onDeleteSection?: (id: number) => void; onEditElement?: (id: number) => void; onEditSection?: (id: number) => void; onPickReference?: (key: string) => boolean; scanVisibility?: { shown: boolean; toggle: () => void; disabled?: boolean;
  /** Why the workspace holds the scan's eye — the open tool works on the scan itself — for the box to say. */
  reason?: string }; scanActions?: ExplorerScanActions; regionActions?: RegionTreeActions } = {}) {
  const explorer = useRef<HTMLElement>(null)
  const coordinates = useNavigationView(s => s.coordinates)
  const [historyMode, setHistoryMode] = useState<'history' | 'parents'>('history')
  // Parent/Child view rows opened by hand; as in QUICKSURFACE, every
  // feature starts closed over the inputs it was built from.
  const [openParents, setOpenParents] = useState<ReadonlySet<string>>(new Set())
  const renaming = useExplorer(s => s.renaming)
  const [renameText, setRenameText] = useState('')
  const focus = useExplorer(s => s.focus)
  const deleting = useExplorer(s => s.deleting)
  const [properties, setProperties] = useState<{ title: string; rows: PropertyRow[] } | null>(null)
  // Shared with the box drawn on the stage: every selected key is acted on.
  const selection = useShell(s => s.selection)
  const isSelected = (key: string) => selection.includes(key)
  const [menu, setMenu] = useState<MenuState | null>(null)
  const fileName = useStore(s => s.fileName)
  const triangles = useStore(s => s.triangleCount)
  const vertices = useStore(s => s.vertexCount)
  const cloud = vertices > 0 && !triangles
  const count = cloud ? `${vertices.toLocaleString()} points` : `${triangles.toLocaleString()} triangles`
  const elements = useStore(s => s.elements)
  const sections = useStore(s => s.sections)
  const referenceRegions = useStore(s => s.referenceRegions)
  // Dimensions and GD&T tolerances, listed as QUICKSURFACE lists its objects
  // (1.3.74): before, they were seen only as pins in the view.
  const dimensions = useStore(s => s.dimensions)
  const editingDimension = useStore(s => s.dimDraft?.editId ?? null)
  const scanHidden = useStore(s => s.scanHidden)
  const elementsHidden = useStore(s => s.elementsHidden)
  const planeEyes = useNavigationView(s => s.referencePlanes)
  // The object open in its editor is marked in both trees.
  const editingElement = useStore(s => s.draft?.editId ?? null)
  const editingSection = useStore(s => s.sectionDraft?.editId ?? null)
  // What the panels may do now — state/panelAccess. No row is ever shut for
  // an open tool: only the command that cannot run is, and it says why.
  const access = usePanelAccess()
  const displayOff = access.display !== null
  /** A menu item's gate: greyed when its kind of operation is refused (or
   *  for the item's own reason), with the refusal as its tip. */
  const off = (operation: 'display' | 'annotate' | 'structure', other = false, title?: string) => ({ disabled: other || access[operation] !== null, title: access[operation] ?? title })
  /** True, with the reason in the status line, when the operation is refused. */
  const refuses = (operation: PanelOperation) => {
    const refusal = panelRefusal(operation)
    if (refusal) useStore.getState().setStatus(refusal)
    return refusal !== null
  }
  const order = useDocumentOrder(s => s.keys)
  const migrated = useDocumentOrder(s => s.migrated)
  const rollbackAt = useDocumentOrder(s => s.rollbackAt)
  const archive = useDocumentOrder(s => s.coreArchive)
  const units = useUnits()
  const rolledNow = () => useDocumentOrder.getState().rollbackAt !== null
  const pick = (key: string, add = false, reference = true) => {
    const now = useShell.getState().selection
    useShell.getState().setSelection(add ? (now.includes(key) ? now.filter(k => k !== key) : [...now, key]) : [key])
    useExplorer.getState().setFocus(docKey(key))
    // A row picked while a tool waits for a reference fills the box it has
    // armed, as a click on the object in the view does. Not a right-click:
    // opening a row's menu selects the row and changes nothing in the tool.
    if (!reference) return
    const state=useStore.getState()
    if (state.alignDraft && key.startsWith('element:')) state.selectAlignmentElement(Number(key.slice(8)))
    // An open Dimension or Tolerance box takes the element too, as a click on
    // it in the view does (the 1.3.71 rule, for core boxes from 1.3.74).
    else if (state.dimDraft && key.startsWith('element:')) state.selectDimensionElement(Number(key.slice(8)))
    else if (!add) onPickReference?.(docKey(key))
  }
  const displayBlocked = () => !panelAllows('display')
  const annotateBlocked = () => !panelAllows('annotate')
  const structureBlocked = () => !panelAllows('structure')
  const editElement = (id: number) => {
    setMenu(null)
    if (rolledNow() || !onEditElement || !useStore.getState().elements.some(el => el.id === id) || refuses('structure')) return
    const lockedEl = useStore.getState().elements.find(el => el.id === id && el.locked)
    if (lockedEl) { useStore.getState().setStatus(`${lockedEl.name} is locked. Right-click it and choose Unlock to edit it.`); return }
    useShell.getState().setWorkspace('elements')
    onEditElement(id)
  }
  const editSection = (id: number) => {
    setMenu(null)
    if (rolledNow() || !onEditSection || !useStore.getState().sections.some(sec => sec.id === id) || refuses('structure')) return
    useShell.getState().setWorkspace('elements')
    onEditSection(id)
  }
  const coreMask = !elementsHidden && coreVisibility?.on !== false
  const planeValues = REFERENCE_PLANES.map(plane => referencePlaneShown(planeEyes, plane, fileName !== null))
  const setCoreVisible = (kind: CoreKind, ids: readonly number[], shown: boolean) => {
    if (displayBlocked()) return
    historyAction(`${shown ? 'show' : 'hide'} ${kind}s`, () => {
      const store = useStore.getState()
      if (shown) { store.setElementsHidden(false); coreVisibility?.set(true) }
      for (const item of kind === 'element' ? store.elements : store.sections) {
        if (ids.includes(item.id) && item.visible !== shown) (kind === 'element' ? store.toggleElementVisible : store.toggleSectionVisible)(item.id)
      }
    })
  }
  const coreShown = (kind: CoreKind, id: number) => {
    const item = (kind === 'element' ? elements : sections).find(item => item.id === id)
    return Boolean(item?.visible && coreMask)
  }
  const toggleVisible = (kind: CoreKind, id: number) => {
    setMenu(null)
    if (refuses('display')) return
    setCoreVisible(kind, [id], !coreShown(kind, id))
  }
  const scanShown = scanVisibility?.shown ?? !scanHidden
  const scanDisabled = Boolean(displayOff || scanVisibility?.disabled)
  // A shut box says why: the panels' own refusal, or the workspace's reason
  // for keeping the scan it is working on in view.
  const scanWhy = scanDisabled ? access.display ?? scanVisibility?.reason : undefined
  const setScanVisible = (shown: boolean) => {
    if (displayBlocked() || scanVisibility?.disabled) return
    if (scanVisibility) { if (scanVisibility.shown !== shown) scanVisibility.toggle() }
    else useStore.getState().setScanHidden(!shown)
  }
  const allValues = [...(fileName ? [scanShown] : []), ...elements.map(el => el.visible && coreMask), ...sections.map(sec => sec.visible && coreMask), ...pluginVisibility.flatMap(plugin => [...plugin.values])]
  const allDisabled = displayOff || (Boolean(fileName) && scanDisabled) || pluginVisibility.some(plugin => plugin.disabled && plugin.values.length > 0)
  const setAllVisible = (shown: boolean) => {
    if (allDisabled || displayBlocked()) return
    historyAction(`${shown ? 'show' : 'hide'} all objects`, () => {
      if (fileName) setScanVisible(shown)
      setCoreVisible('element', elements.map(el => el.id), shown)
      setCoreVisible('section', sections.map(sec => sec.id), shown)
      for (const plugin of pluginVisibility) plugin.setVisible(shown)
    })
  }
  // "Hide All But This", for core and plugin rows alike: everything off,
  // then the kept object(s) on, as one undo step.
  const isolateRef = useRef<(show: () => void, label: string) => boolean>(() => false)
  isolateRef.current = (show, label) => {
    if (refuses('display')) return false
    historyAction(label, () => {
      if (fileName && !scanVisibility?.disabled) setScanVisible(false)
      const store = useStore.getState()
      for (const el of store.elements) if (el.visible) store.toggleElementVisible(el.id)
      for (const sec of store.sections) if (sec.visible) store.toggleSectionVisible(sec.id)
      for (const plugin of pluginVisibility) plugin.setVisible(false)
      show()
    })
    return true
  }
  useEffect(() => registerExplorerIsolate((show, label) => isolateRef.current(show, label)), [])
  // Where the panels end, for a tool's dialog to open beside them rather
  // than under them (styles.css, .modalback.tool-backdrop).
  useEffect(() => {
    const panel = explorer.current
    if (!panel || typeof ResizeObserver === 'undefined') return
    const tell = () => document.documentElement.style.setProperty('--explorer-right', `${Math.round(panel.getBoundingClientRect().right)}px`)
    const watch = new ResizeObserver(tell)
    watch.observe(panel)
    tell()
    return () => { watch.disconnect(); document.documentElement.style.removeProperty('--explorer-right') }
  }, [])
  const showCore = (keys: readonly string[]) => {
    const store = useStore.getState()
    if (keys.some(k => parseCore(k))) { store.setElementsHidden(false); coreVisibility?.set(true) }
    for (const key of keys) {
      if (key === 'scan' || key === 'core:scan') { setScanVisible(true); continue }
      const core = parseCore(key)
      if (!core) continue
      const item = (core.kind === 'element' ? useStore.getState().elements : useStore.getState().sections).find(item => item.id === core.id)
      if (item && !item.visible) (core.kind === 'element' ? store.toggleElementVisible : store.toggleSectionVisible)(core.id)
    }
  }
  const elementGroups = [ ['plane', 'Planes'], ['cylinder', 'Cylinders'], ['cone', 'Cones'], ['sphere', 'Spheres'], ['line', 'Ref. geometry'], ['point', 'Points'], ['circle', 'Circles'], ['torus', 'Tori'] ] as const
  const historyElements = archive?.elements ?? elements
  const historySections = archive?.sections ?? sections
  const coreKey = (id: number) => historyElements.some(el => el.id === id) ? `core:element:${id}` : `core:section:${id}`
  const elementParents = (el: (typeof elements)[number]) => [...new Set([
    ...(el.source.type === 'constructed' ? el.source.refs.map(coreKey) : []),
    ...(el.orient ? [coreKey(el.orient.ref)] : []),
  ])]

  // ---- In-place rename (F2) -------------------------------------------------
  const startRename = (key: string) => {
    setMenu(null)
    const core = parseCore(key)
    const item = core && (core.kind === 'element' ? elements : sections).find(item => item.id === core.id)
    if (!core || !item || rolledNow() || refuses('annotate')) return
    setRenameText(item.name)
    useExplorer.getState().setRenaming(`${core.kind}:${core.id}`)
  }
  const finishRename = (commit: boolean) => {
    const key = useExplorer.getState().renaming
    useExplorer.getState().setRenaming(null)
    const core = key && parseCore(key)
    if (commit && core && !annotateBlocked()) renameCoreObject(core.kind, core.id, renameText)
    explorer.current?.querySelector<HTMLButtonElement>(`[data-test="explorer-${core ? `${core.kind}-${core.id}` : ''}"]`)?.focus()
  }
  const renameInput = (key: string, label: string) => <input className="explorer-rename-inline" data-test="explorer-rename-input" aria-label={`Rename ${label}`} autoFocus value={renameText}
    onFocus={event => event.currentTarget.select()}
    onChange={event => setRenameText(event.target.value)}
    onBlur={() => { if (useExplorer.getState().renaming === key) finishRename(true) }}
    onKeyDown={event => {
      event.stopPropagation()
      if (event.key === 'Enter') { event.preventDefault(); finishRename(true) }
      if (event.key === 'Escape') { event.preventDefault(); finishRename(false) }
    }} />

  const elementRow = (el: (typeof elements)[number], location: 'object' | 'history') => {
    const rolled = !elements.some(active => active.id === el.id)
    const key = `element:${el.id}`
    return <div key={el.id} data-test={`explorer-${location === 'history' ? 'history-' : ''}element-row-${el.id}`} className={`explorer-row${isSelected(key) ? ' selected' : ''}${rolled ? ' is-rolled' : ''}${editingElement === el.id ? ' is-editing' : ''}`} onContextMenu={event => openCoreMenu(event, key, location)}>
      <ExplorerCheckbox values={[!rolled && el.visible && coreMask]} label={`${el.name} visibility`} disabled={displayOff || rolled} onSet={() => toggleVisible('element', el.id)} />
      {renaming === key && location === 'object' ? renameInput(key, el.name) : <button type="button" className="explorer-item" data-test={`explorer-${location === 'history' ? 'history-' : ''}element-${el.id}`} aria-pressed={isSelected(key)} onClick={(ev) => pick(key, ev.ctrlKey || ev.metaKey)} onDoubleClick={() => editElement(el.id)} title={rollbackAt !== null ? 'Restore End of Model before editing.' : `${el.kind} · Right-click for actions, double-click to edit, F2 to rename`}><span className="explorer-color" style={{ background: el.color }} /><span>{el.name}</span>{el.locked && <small className="explorer-locked" data-test={`explorer-locked-${el.id}`}>Locked</small>}{editingElement === el.id && <small className="explorer-editing" data-test={`explorer-editing-${el.id}`}>editing</small>}</button>}
    </div>
  }
  const sectionRow = (sec: (typeof sections)[number], location: 'object' | 'history') => {
    const rolled = !sections.some(active => active.id === sec.id)
    const key = `section:${sec.id}`
    return <div key={sec.id} data-test={`explorer-${location === 'history' ? 'history-' : ''}section-row-${sec.id}`} className={`explorer-row${isSelected(key) ? ' selected' : ''}${rolled ? ' is-rolled' : ''}${editingSection === sec.id ? ' is-editing' : ''}`} onContextMenu={event => openCoreMenu(event, key, location)}>
      <ExplorerCheckbox values={[!rolled && sec.visible && coreMask]} label={`${sec.name} visibility`} disabled={displayOff || rolled} onSet={() => toggleVisible('section', sec.id)} />
      {renaming === key && location === 'object' ? renameInput(key, sec.name) : <button type="button" className="explorer-item" data-test={`explorer-${location === 'history' ? 'history-' : ''}section-${sec.id}`} aria-pressed={isSelected(key)} onClick={(ev) => pick(key, ev.ctrlKey || ev.metaKey)} onDoubleClick={() => editSection(sec.id)} title={rollbackAt !== null ? 'Restore End of Model before editing.' : 'Right-click for actions, double-click to edit section, F2 to rename'}><TreeMark kind="plane" /><span>{sec.name}</span>{editingSection === sec.id && <small className="explorer-editing">editing</small>}</button>}
    </div>
  }
  // ---- Dimensions and GD&T -------------------------------------------------
  const dimensionKey = (id: number) => `dimension:${id}`
  const isTolerance = (d: Dimension) => dimensionTypeInfo(d.type).family === 'tolerance'
  const pickDimension = (id: number, add: boolean) => {
    const key = dimensionKey(id)
    const now = useShell.getState().selection
    useShell.getState().setSelection(add ? (now.includes(key) ? now.filter(k => k !== key) : [...now, key]) : [key])
    useExplorer.getState().setFocus(null)
  }
  const toggleDimension = (id: number) => {
    if (refuses('display')) return
    historyAction('show / hide dimension', () => useStore.getState().toggleDimensionVisible(id))
  }
  const setDimensionsVisible = (family: 'dimension' | 'tolerance', shown: boolean) => {
    if (displayBlocked()) return
    historyAction(`${shown ? 'show' : 'hide'} ${family === 'tolerance' ? 'tolerances' : 'dimensions'}`, () => useStore.getState().setAllDimensionsVisible(shown, family))
  }
  /** Double-click: open its box, as its row's Edit key does. A box with work
   *  in it is not thrown away for it. */
  const editDimensionRow = (id: number) => {
    setMenu(null)
    if (rolledNow() || refuses('structure')) return
    const s = useStore.getState()
    if (draftHolds(s.draft) || dimHolds(s.dimDraft) || s.alignDraft || s.sectionDraft) { s.setStatus('Finish or cancel the open box first.'); return }
    useShell.getState().setWorkspace('elements')
    useShell.getState().setExtractOpen(false)
    useShell.getState().setInspectorOpen(true)
    if (s.draft) s.cancelDraft()
    s.editDimension(id)
  }
  /** Delete: the selected dimensions and tolerances, one undo step. */
  const deleteDimensions = (ids: readonly number[]) => {
    if (ids.length === 0 || rolledNow() || refuses('structure')) return
    const names = ids.map(id => useStore.getState().dimensions.find(d => d.id === id)?.name).filter(Boolean)
    historyAction(names.length === 1 ? `Delete ${names[0]}` : `Delete ${names.length} measurements`, () => {
      for (const id of ids) useStore.getState().removeDimension(id)
    })
    useShell.getState().setSelection(useShell.getState().selection.filter(k => !ids.includes(Number(k.slice('dimension:'.length))) || !k.startsWith('dimension:')))
  }
  const dimensionRow = (d: Dimension) => {
    const key = dimensionKey(d.id)
    const tolerance = isTolerance(d)
    const on = elements.filter(el => d.refs.includes(el.id)).map(el => el.name).join(', ')
    return <div key={d.id} data-test={`explorer-dimension-row-${d.id}`} className={`explorer-row${isSelected(key) ? ' selected' : ''}${editingDimension === d.id ? ' is-editing' : ''}`}>
      <ExplorerCheckbox values={[d.visible !== false]} label={`${d.name} visibility`} disabled={displayOff} onSet={() => toggleDimension(d.id)} testId={`explorer-dimension-eye-${d.id}`} />
      <button type="button" className="explorer-item" data-test={`explorer-dimension-${d.id}`} aria-pressed={isSelected(key)} onClick={(ev) => pickDimension(d.id, ev.ctrlKey || ev.metaKey)} onDoubleClick={() => editDimensionRow(d.id)} title={rollbackAt !== null ? 'Restore End of Model before editing.' : `${tolerance ? 'GD&T tolerance' : 'Dimension'}${on ? ` on ${on}` : ''} · double-click to edit, Delete to remove`}><TreeMark /><span>{d.name}</span>{editingDimension === d.id && <small className="explorer-editing">editing</small>}</button>
    </div>
  }
  const measuredDimensions = dimensions.filter(d => !isTolerance(d))
  const tolerances = dimensions.filter(isTolerance)
  const scanRow = (location: 'object' | 'history') => <div className={`explorer-row${isSelected('scan') ? ' selected' : ''}`} data-test={`explorer-${location}-scan-row`} onContextMenu={event => { event.preventDefault(); pick('scan', false, false); setMenu({ kind: 'scan', at: explorerMenuAt(event, 11), location }) }}>
    <ExplorerCheckbox values={[scanShown]} label={`${fileName} visibility`} disabled={scanDisabled} onSet={setScanVisible} title={scanWhy} />
    <button type="button" className="explorer-item" data-test={`explorer-${location}-scan`} aria-pressed={isSelected('scan')} onClick={(ev) => pick('scan', ev.ctrlKey || ev.metaKey)} onDoubleClick={() => { if (scanActions?.edit && !refuses('structure')) scanActions.edit() }} title={`${fileName} · ${count} · right-click for actions`}><TreeMark kind="mesh" /><span>{fileName?.replace(/\.[^.]+$/, '')}{location === 'object' && ` (${cloud ? 'P' : 'T'}: ${(cloud ? vertices : triangles).toLocaleString()})`}</span></button>
  </div>
  const coreEntries: ExplorerHistoryEntry[] = [
    ...(fileName ? [{ key: 'scan', label: fileName.replace(/\.[^.]+$/, ''), node: scanRow('history'), setVisible: (on: boolean) => setScanVisible(on) }] : []),
    ...historyElements.map(el => ({ key: `core:element:${el.id}`, label: el.name, parents: elementParents(el), node: elementRow(el, 'history'),
      remove: onDeleteElement ? () => { if (useStore.getState().elements.some(item => item.id === el.id)) onDeleteElement(el.id) } : undefined,
      setVisible: (on: boolean) => { if (on) showCore([`core:element:${el.id}`]) } })),
    ...historySections.map(sec => ({ key: `core:section:${sec.id}`, label: sec.name, parents: sectionRefElement(sec.ref) === null ? [] : [`core:element:${sectionRefElement(sec.ref)}`], node: sectionRow(sec, 'history'),
      remove: onDeleteSection ? () => { if (useStore.getState().sections.some(item => item.id === sec.id)) onDeleteSection(sec.id) } : undefined,
      setVisible: (on: boolean) => { if (on) showCore([`core:section:${sec.id}`]) } })),
  ]
  const historyEntries: ExplorerHistoryEntry[] = [...coreEntries, ...pluginHistoryEntries]
  const orderAt = new Map(order.map((key, index) => [key, index]))
  historyEntries.sort((a, b) => (orderAt.get(a.key) ?? Number.MAX_SAFE_INTEGER) - (orderAt.get(b.key) ?? Number.MAX_SAFE_INTEGER))
  const entriesRef = useRef(historyEntries)
  entriesRef.current = historyEntries
  publishExplorerEntries(historyEntries)
  useEffect(() => () => publishExplorerEntries([]), [])
  const labelOf = (key: string) => historyEntries.find(entry => entry.key === key)?.label ?? key

  // ---- Delete: the asked objects and everything built on them ---------------
  const requestDelete = (keys: readonly string[]) => {
    setMenu(null)
    if (keys.length === 0 || refuses('structure')) return
    useExplorer.getState().requestDelete(keys)
  }
  const cascade = deleting ? dependencyCascade(deleting, historyEntries) : []
  const unremovable = cascade.find(key => !historyEntries.find(entry => entry.key === key)?.remove)
  const deleteBlocked = !deleting ? null
    : rollbackAt !== null ? ROLLED
    : access.structure ?? (unremovable ? `${labelOf(unremovable)} cannot be deleted here.` : null)
  const confirmDelete = () => {
    const keys = useExplorer.getState().deleting
    useExplorer.getState().cancelDelete()
    if (!keys || rolledNow() || structureBlocked()) return
    const entries = entriesRef.current
    const all = dependencyCascade(keys, entries)
    if (all.some(key => !entries.find(entry => entry.key === key)?.remove)) return
    historyAction(all.length === 1 ? `Delete ${labelOf(all[0])}` : `Delete ${all.length} objects`, () => {
      for (const key of [...all].reverse()) entries.find(entry => entry.key === key)?.remove?.()
    })
    useShell.getState().setSelection([])
    if (useExplorer.getState().focus && all.includes(useExplorer.getState().focus!)) useExplorer.getState().setFocus(null)
  }

  // ---- Menus ---------------------------------------------------------------
  const historyItems = (key: string, location: 'object' | 'history'): ExplorerMenuItem[] => {
    if (location !== 'history') return []
    const rolled = rollbackAt !== null && (orderAt.get(key) ?? -1) >= rollbackAt
    return rolled
      ? [{ label: '<- Enable To Here', testId: 'explorer-enable-to-here', ...off('structure'), onSelect: () => { if (!refuses('structure')) endOfModelAfter(key) } }]
      : canDisableAllNext(key) ? [{ label: '-> Disable All Next', testId: 'explorer-disable-all-next', ...off('structure'), onSelect: () => { if (!refuses('structure')) endOfModelAfter(key) } }] : []
  }
  const openCoreMenu = (event: React.MouseEvent, key: string, location: 'object' | 'history') => {
    event.preventDefault()
    const now = useShell.getState().selection
    if (now.length > 1 && now.includes(key) && location === 'object') { setMenu({ kind: 'multi', at: explorerMenuAt(event, 7), keys: [...now] }); return }
    pick(key, false, false)
    setMenu({ kind: 'core', at: explorerMenuAt(event, 12), key, location })
  }
  const recolor = (kind: CoreKind, ids: readonly number[]) => {
    const first = (kind === 'element' ? elements : sections).find(item => ids.includes(item.id))
    pickColor(first?.color, hex => { if (!refuses('display')) historyAction('Change color', () => { for (const id of ids) recolorCoreObject(kind, id, hex) }) })
  }
  const coreMenuItems = (key: string, location: 'object' | 'history'): (ExplorerMenuItem | false)[] => {
    const core = parseCore(key)!
    const item = (core.kind === 'element' ? historyElements : historySections).find(item => item.id === core.id)
    if (!item) return []
    const rolled = !(core.kind === 'element' ? elements : sections).some(active => active.id === core.id)
    const editable = rollbackAt === null && !rolled
    const shown = coreShown(core.kind, core.id)
    const element = core.kind === 'element' ? elements.find(el => el.id === core.id) : undefined
    const plane = element?.kind === 'plane'
    const extra = (pluginCoreItems?.(docKey(key)) ?? []).map(entry => ({ ...entry, disabled: entry.disabled || !editable || access.structure !== null, title: access.structure ?? entry.title }))
    return [
      { label: 'Edit ...', testId: 'explorer-core-edit', ...off('structure', !editable || Boolean(element?.locked) || (core.kind === 'element' ? !onEditElement : !onEditSection), element?.locked ? `${item.name} is locked: Unlock it to edit.` : undefined), onSelect: () => core.kind === 'element' ? editElement(core.id) : editSection(core.id) },
      { label: 'Hide All But This', testId: 'explorer-hide-all-but', ...off('display', rolled), onSelect: () => isolateRef.current(() => showCore([key]), 'Hide all but this') },
      { label: shown ? 'Hide' : 'Show', testId: 'explorer-core-visibility', ...off('display', rolled), onSelect: () => toggleVisible(core.kind, core.id) },
      ...(extra.length > 0 ? ['separator' as const, ...extra] : []),
      'separator',
      { label: 'Color ...', testId: 'explorer-core-color', ...off('display', !editable), onSelect: () => recolor(core.kind, [core.id]) },
      'separator',
      { label: 'Rename ...', shortcut: 'F2', testId: 'explorer-core-rename', ...off('annotate', !editable), onSelect: () => location === 'object' ? startRename(key) : startRenameFromHistory(key) },
      core.kind === 'element' && { label: 'Duplicate', testId: 'explorer-core-duplicate', ...off('annotate', !editable || !elements.find(el => el.id === core.id)?.fit), onSelect: () => { if (!refuses('annotate')) { const id = duplicateCoreElement(core.id); if (id !== null) pick(`element:${id}`) } } },
      plane && { label: 'Flip', testId: 'explorer-core-flip', ...off('structure', !editable || !element?.fit, 'Turn the plane over: its normal, and what is built on it, the other way'), onSelect: () => { setMenu(null); if (!refuses('structure')) flipCoreElement(core.id) } },
      element !== undefined && { label: element.locked ? 'Unlock' : 'Lock', testId: 'explorer-core-lock', ...off('annotate', !editable, element.locked ? 'Let it be moved (edited) again' : 'Keep it from being moved: Edit is refused until it is unlocked'), onSelect: () => { setMenu(null); if (!refuses('annotate')) lockCoreElement(core.id, !element.locked) } },
      ...historyItems(docKey(key), location),
      'separator',
      { label: 'Delete ...', danger: true, testId: 'explorer-core-delete', ...off('structure', !editable), onSelect: () => requestDelete([docKey(key)]) },
      { label: 'Properties ...', testId: 'explorer-core-properties', onSelect: () => setProperties({ title: item.name, rows: core.kind === 'element' ? elementProperties(core.id) : sectionProperties(core.id) }) },
    ]
  }
  // A History row renames through the same box, shown on its Objects row.
  const startRenameFromHistory = (key: string) => {
    explorer.current?.querySelectorAll<HTMLDetailsElement>('.explorer-objects details').forEach(group => { group.open = true })
    startRename(key)
  }
  const multiItems = (keys: string[]): ExplorerMenuItem[] => {
    const cores = keys.map(parseCore).filter((core): core is { kind: CoreKind; id: number } => core !== null)
    const editable = rollbackAt === null
    return [
      { label: 'Hide All But This', testId: 'explorer-hide-all-but', ...off('display'), onSelect: () => isolateRef.current(() => showCore(keys.map(docKey)), 'Hide all but these') },
      { label: 'Hide', testId: 'explorer-multi-hide', ...off('display'), onSelect: () => historyAction('hide objects', () => { for (const kind of ['element', 'section'] as const) setCoreVisible(kind, cores.filter(c => c.kind === kind).map(c => c.id), false); if (keys.includes('scan')) setScanVisible(false) }) },
      { label: 'Show', testId: 'explorer-multi-show', ...off('display'), onSelect: () => historyAction('show objects', () => { for (const kind of ['element', 'section'] as const) setCoreVisible(kind, cores.filter(c => c.kind === kind).map(c => c.id), true); if (keys.includes('scan')) setScanVisible(true) }) },
      'separator',
      { label: 'Color ...', testId: 'explorer-multi-color', ...off('display', !editable || cores.length === 0), onSelect: () => {
        const first = cores[0]
        const item = first && (first.kind === 'element' ? elements : sections).find(item => item.id === first.id)
        pickColor(item?.color, hex => { if (!refuses('display')) historyAction('Change color', () => { for (const c of cores) recolorCoreObject(c.kind, c.id, hex) }) })
      } },
      'separator',
      { label: 'Delete ...', danger: true, testId: 'explorer-multi-delete', ...off('structure', !editable || cores.length === 0), onSelect: () => requestDelete(cores.map(c => `core:${c.kind}:${c.id}`)) },
    ]
  }
  const scanItems = (location: 'object' | 'history'): (ExplorerMenuItem | false | undefined)[] => [
    scanActions?.edit && { label: 'Edit ...', testId: 'explorer-scan-edit', ...off('structure', rollbackAt !== null), onSelect: () => { if (!refuses('structure')) scanActions.edit!() } },
    { label: 'Hide All But This', testId: 'explorer-hide-all-but', ...off('display'), onSelect: () => isolateRef.current(() => setScanVisible(true), 'Hide all but this') },
    { label: scanShown ? 'Hide' : 'Show', testId: 'explorer-scan-visibility', disabled: scanDisabled, onSelect: () => setScanVisible(!scanShown) },
    'separator',
    scanActions?.color && { label: 'Color ...', testId: 'explorer-scan-color', ...off('display'), onSelect: () => pickColor('#5cc862', hex => scanActions.color!(hex)) },
    scanActions?.defaultColor && { label: 'Set Default Color', testId: 'explorer-scan-default-color', ...off('display', !scanActions.tinted), onSelect: () => scanActions.defaultColor!() },
    !cloud && scanActions?.mesh && { label: 'Wireframe', testId: 'explorer-scan-wireframe', checked: scanActions.mesh.on, ...off('display'), onSelect: () => scanActions.mesh!.set(!scanActions.mesh!.on) },
    !cloud && scanActions?.seeThrough && { label: 'Transparent', testId: 'explorer-scan-transparent', checked: scanActions.seeThrough.on, ...off('display'), onSelect: () => scanActions.seeThrough!.set(!scanActions.seeThrough!.on) },
    'separator',
    ...historyItems('scan', location),
    !cloud && scanActions?.exportMesh && { label: 'Export Binary STL ...', testId: 'explorer-scan-export', ...off('annotate'), onSelect: () => { if (!refuses('annotate')) scanActions.exportMesh!('stl') } },
    !cloud && scanActions?.exportMesh && { label: 'Export PLY ...', testId: 'explorer-scan-export-ply', ...off('annotate'), onSelect: () => { if (!refuses('annotate')) scanActions.exportMesh!('ply') } },
    scanActions?.properties && { label: 'Properties ...', testId: 'explorer-scan-properties', onSelect: () => setProperties({ title: fileName ?? 'Scan', rows: scanActions.properties!() }) },
  ]
  const groupItems = (label: string, group: 'element' | 'section', ids: number[]): ExplorerMenuItem[] => {
    const editable = rollbackAt === null
    const items: ExplorerMenuItem[] = [
      { label: 'Show All', testId: 'explorer-group-show', disabled: displayOff, onSelect: () => setCoreVisible(group, ids, true) },
      { label: 'Hide All', testId: 'explorer-group-hide', disabled: displayOff, onSelect: () => setCoreVisible(group, ids, false) },
      'separator',
      { label: 'Color ...', testId: 'explorer-group-color', disabled: !editable || displayOff, onSelect: () => recolor(group, ids) },
      'separator',
      { label: 'Delete ...', danger: true, testId: 'explorer-group-delete', disabled: !editable || ids.length === 0 || access.structure !== null, onSelect: () => requestDelete(ids.map(id => `core:${group}:${id}`)) },
    ]
    return items.map(item => item === 'separator' ? item : { ...item, title: (item.label.startsWith('Delete') ? access.structure : access.display) ?? `${item.label.replace(' ...', '')}: every object in ${label}` })
  }
  const groupMenu = (label: string, group: 'element' | 'section', ids: number[]) => (event: React.MouseEvent) => {
    setMenu({ kind: 'group', at: explorerMenuAt(event, 6), label, group, ids })
  }

  // ---- History rows and the End of Model marker -----------------------------
  const dropBoundary = (event: React.DragEvent, at: number | null) => {
    if (!event.dataTransfer.types.includes('application/x-quickscan-history-boundary')) return
    event.preventDefault()
    if (!refuses('structure')) setDocumentHistoryBoundary(at)
  }
  const dragOver = (event: React.DragEvent) => { if (access.structure === null && event.dataTransfer.types.includes('application/x-quickscan-history-boundary')) { event.preventDefault(); event.dataTransfer.dropEffect = 'move' } }
  const endMarker = <div className="explorer-end-model" data-test="explorer-end-model" draggable={access.structure === null} tabIndex={0} aria-label="End of Model boundary" title={access.structure ?? 'Drag before a History row to move the model boundary. Right-click: Place at Start / Place at End. End restores the full model; Home returns to the first step.'}
    onContextMenu={event => { event.preventDefault(); setMenu({ kind: 'end', at: explorerMenuAt(event, 2) }) }}
    onDragStart={event => { if (refuses('structure')) { event.preventDefault(); return }; event.dataTransfer.setData('application/x-quickscan-history-boundary', 'model'); event.dataTransfer.effectAllowed = 'move' }} onKeyDown={event => { if (event.key !== 'End' && event.key !== 'Home') return; if (refuses('structure')) return; if (event.key === 'End') { event.preventDefault(); documentHistoryToEnd() }; if (event.key === 'Home') { event.preventDefault(); placeEndOfModelAtStart() } }}><span aria-hidden="true">↥</span> &lt; End of Model &gt;</div>
  const historyRows: ReactNode[] = []
  let markerInserted = false
  for (const entry of historyEntries) {
    if (!markerInserted && rollbackAt !== null && (orderAt.get(entry.key) ?? Infinity) >= rollbackAt) { historyRows.push(<div key="model-end">{endMarker}</div>); markerInserted = true }
    // The marker goes before the row it is dropped on, or after it when let
    // go on the row's lower half — as the CAD panel's bar lands in the gap
    // nearest the cursor. After the last row is the end: the whole model.
    const before = orderAt.get(entry.key) ?? null
    historyRows.push(<div key={entry.key} data-order-key={entry.key} onDragOver={dragOver} onDrop={event => {
      const box = event.currentTarget.getBoundingClientRect()
      const after = before !== null && event.clientY > box.top + box.height / 2
      dropBoundary(event, after ? (before + 1 >= order.length ? null : before + 1) : before)
    }}>{entry.node}</div>)
  }
  if (!markerInserted) historyRows.push(<div key="model-end">{endMarker}</div>)
  // QUICKSURFACE's Parent/Child view: each feature at the top with what it
  // was built from inside it (Extruded(1) ▸ Sketch(1)); what nothing uses
  // stands at the top level. An input used by several features sits under
  // the first of them that came after it, and the tooltip names the rest.
  const { children, roots, consumersOf } = historyTree(historyEntries)
  const dependencyRows = (entries: typeof historyEntries): ReactNode => entries.map(entry => {
    const nested = children.get(entry.key) ?? []
    const open = openParents.has(entry.key)
    const users = consumersOf.get(entry.key) ?? []
    return <div key={entry.key} data-order-key={entry.key} className="explorer-dependency-entry" data-test={`explorer-tree-${entry.key}`} title={users.length > 1 ? `Used by: ${users.map(labelOf).join(', ')}` : undefined}>
      <div className="explorer-dependency-row">{nested.length > 0 ? <button type="button" className="explorer-dependency-toggle" data-test={`explorer-tree-toggle-${entry.key}`} aria-label={`${open ? 'Collapse' : 'Expand'} ${entry.label}`} aria-expanded={open} onClick={() => setOpenParents(current => { const next = new Set(current); if (open) next.delete(entry.key); else next.add(entry.key); return next })}>{open ? '▾' : '▸'}</button> : <span className="explorer-dependency-spacer" />}{entry.node}</div>
      {nested.length > 0 && open && <div className="explorer-dependency-children">{dependencyRows(nested)}</div>}
    </div>
  })
  const expandHistory = (expanded: boolean) => {
    const tree = explorer.current?.querySelector<HTMLDetailsElement>('.explorer-history-root')
    if (tree) tree.open = true
    setOpenParents(expanded ? new Set(children.keys()) : new Set())
  }
  const boundary = rollbackAt ?? order.length

  // The focus goes when its object does; a stale card would name nothing.
  useEffect(() => {
    if (focus && !historyEntries.some(entry => entry.key === focus)) useExplorer.getState().setFocus(null)
  })
  // Escape drops the card (and passes on: the workspace's own Escape still runs).
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape' && !useExplorer.getState().renaming) useExplorer.getState().setFocus(null) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const card = focus ? dependencyCard(focus, historyEntries) : null
  const cardBox = explorer.current ? dependencyCardPlace(explorer.current) : null

  const menuNode = menu ? (() => {
    const close = () => setMenu(null)
    const note = access.structure ?? access.annotate ?? access.display
    if (menu.kind === 'core') {
      const core = parseCore(menu.key)!
      const item = (core.kind === 'element' ? historyElements : historySections).find(item => item.id === core.id)
      return item ? <ExplorerMenu at={menu.at} head={item.name} items={coreMenuItems(menu.key, menu.location)} onClose={close} note={note} testId="explorer-core-menu" /> : null
    }
    if (menu.kind === 'multi') return <ExplorerMenu at={menu.at} head={`${menu.keys.length} objects`} items={multiItems(menu.keys)} onClose={close} note={note} testId="explorer-multi-menu" />
    if (menu.kind === 'scan') return fileName ? <ExplorerMenu at={menu.at} head={fileName.replace(/\.[^.]+$/, '')} items={scanItems(menu.location)} onClose={close} note={note} testId="explorer-scan-menu" /> : null
    if (menu.kind === 'group') return <ExplorerMenu at={menu.at} head={menu.label} items={groupItems(menu.label, menu.group, menu.ids)} onClose={close} note={note} testId="explorer-group-menu" />
    return <ExplorerMenu at={menu.at} head="End of Model" onClose={close} note={note} testId="explorer-end-menu" items={[
      { label: 'Place at Start', testId: 'explorer-end-start', ...off('structure'), onSelect: () => { if (!refuses('structure')) placeEndOfModelAtStart() } },
      { label: 'Place at End', testId: 'explorer-end-end', ...off('structure', rollbackAt === null), onSelect: () => { if (!refuses('structure')) documentHistoryToEnd() } },
      ...endOfModelActions().flatMap((a, i): (ExplorerMenuItem | 'separator')[] => [...(i === 0 ? ['separator' as const] : []), { label: a.label, testId: a.testId, disabled: a.disabled || access.structure !== null, title: access.structure ?? a.title, onSelect: () => { if (!refuses('structure')) a.onSelect() } }]),
    ]} />
  })() : null

  return <aside ref={explorer} className="object-explorer" aria-label="Object explorer" data-test="object-explorer" onKeyDown={event=>{
      const editable=(event.target as HTMLElement).closest('input,textarea,select,[contenteditable="true"]') !== null
      if(editable) return
      const keys=useShell.getState().selection.filter(key=>parseCore(key))
      // Delete, Backspace and F2 pressed with the focus in the panels are the
      // panels': they never go on to the open tool, which would take Delete
      // for what is selected in the drawing.
      if(event.key==='Delete' || event.key==='Backspace' || event.key==='F2') event.stopPropagation()
      const dims=useShell.getState().selection.filter(key=>key.startsWith('dimension:')).map(key=>Number(key.slice('dimension:'.length)))
      if(dims.length>0 && keys.length===0 && objectDeleteKey(event.key,editable,event.ctrlKey||event.altKey||event.metaKey||event.shiftKey,event.repeat)) { event.preventDefault();deleteDimensions(dims);return }
      if(event.key==='F2' && !event.ctrlKey && !event.altKey && keys.length===1) {
        event.preventDefault();startRename(keys[0]);return
      }
      if(!objectDeleteKey(event.key,editable,event.ctrlKey||event.altKey||event.metaKey||event.shiftKey,event.repeat) || keys.length===0) return
      event.preventDefault();requestDelete(keys.map(docKey))
    }}>
    <div className="explorer-heading" id="explorer-objects-heading"><span>OBJECTS</span></div>
    <div className="explorer-object-toolbar"><button type="button" aria-label="Expand all object groups" onClick={() => explorer.current?.querySelectorAll<HTMLDetailsElement>('.explorer-objects details').forEach(group => { group.open = true })}>▸</button><button type="button" aria-label="Collapse all object groups" onClick={() => explorer.current?.querySelectorAll<HTMLDetailsElement>('.explorer-objects details').forEach(group => { group.open = false })}>▾</button></div>
    <section className="explorer-content explorer-objects" id="explorer-objects" aria-labelledby="explorer-objects-heading">
      <div className="explorer-row explorer-all"><ExplorerCheckbox values={allValues} label="ALL visibility" testId="explorer-all-visible" disabled={allDisabled} onSet={setAllVisible} title={allDisabled ? scanWhy ?? access.display ?? undefined : undefined} /><TreeMark /><span>ALL</span></div>
      <div className="explorer-root-children">
      <div className="explorer-row explorer-coordinate"><ExplorerCheckbox values={[coordinates]} label="Coordinate System visibility" testId="explorer-coordinate-visible" onSet={shown => useNavigationView.getState().setCoordinates(shown)} /><TreeMark kind="plane" /><span>Coordinate System</span></div>
      {/* The reference planes' own eyes: not the Coordinate System's and not
          the measured planes'. They are view aids, live in every tool, and no
          tool opens or shuts one. */}
      <details className="explorer-group explorer-reference-planes" data-test="explorer-reference-planes">
        <summary title="The XY, XZ and YZ planes through the origin. Shown or hidden here only: no tool turns them on."><ExplorerCheckbox values={planeValues} label="Reference Planes visibility" testId="explorer-reference-planes-visible" onSet={shown => useNavigationView.getState().setReferencePlanes(shown)} /><TreeMark kind="plane" /><span>Reference Planes</span></summary>
        <div className="explorer-children">
          {REFERENCE_PLANES.map((plane, index) => <label key={plane} className="explorer-row explorer-reference-plane" data-test={`explorer-reference-plane-${plane}`}>
            <ExplorerCheckbox values={[planeValues[index]]} label={`${REFERENCE_PLANE_ROWS[plane].label} visibility`} testId={`explorer-reference-plane-${plane}-visible`} onSet={shown => useNavigationView.getState().setReferencePlane(plane, shown)} />
            <span className="explorer-color" style={{ background: REFERENCE_PLANE_ROWS[plane].color }} /><span>{REFERENCE_PLANE_ROWS[plane].label}</span>
          </label>)}
        </div>
      </details>
      <ExplorerGroup label={cloud ? "Point Clouds" : "Meshes"} values={fileName ? [scanShown] : []} disabled={scanDisabled} onSet={setScanVisible} testId="explorer-meshes" title={scanWhy}>
        {fileName && scanRow('object')}
      </ExplorerGroup>
      {fileName && !cloud && <RegionRows regions={referenceRegions} actions={regionActions} locked={rollbackAt !== null || access.structure !== null || displayOff} />}
      {pluginObjects}
      {elementGroups.map(([kind, label]) => { const items = elements.filter(el => el.kind === kind); return <ExplorerGroup key={kind} label={label} values={items.map(el => el.visible && coreMask)} disabled={displayOff} onSet={shown => setCoreVisible('element', items.map(el => el.id), shown)} testId={`explorer-${kind}-group`} onContextMenu={groupMenu(label, 'element', items.map(el => el.id))}>
        {items.map(el => elementRow(el, 'object'))}
      </ExplorerGroup> })}
      <ExplorerGroup label="Sections" values={sections.map(sec => sec.visible && coreMask)} disabled={displayOff} onSet={shown => setCoreVisible('section', sections.map(sec => sec.id), shown)} testId="explorer-sections" onContextMenu={groupMenu('Sections', 'section', sections.map(sec => sec.id))}>
        {sections.map(sec => sectionRow(sec, 'object'))}
      </ExplorerGroup>
      <ExplorerGroup label="Dimensions" values={measuredDimensions.map(d => d.visible !== false)} disabled={displayOff} onSet={shown => setDimensionsVisible('dimension', shown)} testId="explorer-dimensions">
        {measuredDimensions.map(dimensionRow)}
      </ExplorerGroup>
      <ExplorerGroup label="GD&T" values={tolerances.map(d => d.visible !== false)} disabled={displayOff} onSet={shown => setDimensionsVisible('tolerance', shown)} testId="explorer-tolerances">
        {tolerances.map(dimensionRow)}
      </ExplorerGroup>
      </div>
    </section>
    <section className="explorer-history-panel" aria-labelledby="explorer-history-heading">
      <div className="explorer-object-toolbar" id="explorer-history-heading">
        <button type="button" aria-label="History View" aria-pressed={historyMode === 'history'} onClick={() => setHistoryMode('history')}>▤</button>
        <button type="button" aria-label="Parent/Child View" aria-pressed={historyMode === 'parents'} onClick={() => setHistoryMode('parents')}>↳</button>
        <button type="button" aria-label="Expand History" disabled={historyMode !== 'parents'} onClick={() => expandHistory(true)}>▸</button>
        <button type="button" aria-label="Collapse History" disabled={historyMode !== 'parents'} onClick={() => expandHistory(false)}>▾</button>
        {historyMode === 'history' && <>
          <button type="button" aria-label="Previous model step" title={access.structure ?? 'Previous model step'} disabled={access.structure !== null || boundary <= (fileName ? 1 : 0)} onClick={() => { if (!refuses('structure')) documentHistoryStep(-1) }}>◀</button>
          <button type="button" aria-label="Next model step" title={access.structure ?? 'Next model step'} disabled={access.structure !== null || rollbackAt === null} onClick={() => { if (!refuses('structure')) documentHistoryStep(1) }}>▶</button>
        </>}
      </div>
      <div className="explorer-content" id="explorer-history" title={migrated ? 'This older document did not record a common creation order; the recovered order is approximate.' : 'Document model history'}>
      <details className="explorer-group explorer-history-root" open>
        <summary><ExplorerCheckbox values={allValues} label="History visibility" testId="explorer-history-visible" disabled={allDisabled} onSet={setAllVisible} title={allDisabled ? scanWhy ?? access.display ?? undefined : undefined} /><TreeMark kind="history" /><span>History</span></summary>
        <div className="explorer-history-entries">{historyMode === 'history' ? <>{historyRows}<div className="explorer-history-end-drop" data-test="explorer-history-end-drop" onDragOver={dragOver} onDrop={event => dropBoundary(event, null)} /></> : dependencyRows(roots)}</div>
      </details>
      </div>
    </section>
    <div className="explorer-footer">{fileName ? count : 'No scan loaded'}<span>{units}</span></div>
    {menuNode}
    {deleting && <ExplorerDeleteConfirm asked={deleting.map(labelOf)} also={[...cascade.filter(key => !deleting.includes(key)).map(labelOf), ...dimensionsOn(cascade, dimensions)]} blocked={deleteBlocked} onYes={confirmDelete} onNo={() => useExplorer.getState().cancelDelete()} />}
    {properties && <ExplorerProperties title={properties.title} rows={properties.rows} onClose={() => setProperties(null)} />}
    {card && (card.parents.length > 0 || card.children.length > 0) && cardBox && createPortal(<div className="explorer-dependency-card" data-test="explorer-dependency-card" style={{ left: cardBox.left, top: cardBox.top }}>
      <div className="dep-title">{card.label}</div>
      {card.parents.map((label, i) => <div key={`p${i}`}>&lt;-- {label}</div>)}
      {card.children.length > 0 && <div className="dep-dim">{card.children.length === 1 ? 'Dependent:' : 'Dependents:'}</div>}
      {card.children.map((label, i) => <div key={`c${i}`}>--&gt; {label}</div>)}
    </div>, document.body)}
  </aside>
}
