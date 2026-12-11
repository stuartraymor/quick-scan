// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react'
import { useShell } from '../state/shellStore'
import { useStore } from '../state/store'
import { documentHistoryToEnd, useDocumentOrder } from '../state/documentOrderStore'
import {useInteractiveAlign} from '../state/interactiveAlignStore'
import type { PluginRuntime } from '../plugins/api'
import { Icon } from './icons'
import { constructTitle } from './ConstructEditor'
import { dimensionTypeInfo } from '../core/dimensions'
import { useInspectorLayout, type InspectorLayout, type PanelDock } from '../state/inspectorLayoutStore'
import './tool-inspector.css'
import './command-widgets.css'

// Keep a floating inspector above the active snap switches, including
// after the bar wraps on a narrow sheet or the panel is dragged.
function inspectorBottom(parent: HTMLElement): number {
  return parseFloat(parent.style.getPropertyValue('--snapbar-clearance')) || 0
}

/** Modeless controls: docking changes CSS, never the editor or viewport tree. */
export function ToolInspector({ context, children, scanFooter, onScanStep, regionCommand, suspended = false }: { suspended?: boolean; regionCommand?: { title: string; body: ReactNode; layoutKey?: string }; scanFooter?: ReactNode; onScanStep?: (step: number | null) => void; context?: PluginRuntime['toolContext']; children: ReactNode }) {
  const modelRolled = useDocumentOrder(s => s.rollbackAt !== null)
  const open = useShell(s => s.inspectorOpen)
  const defaultMode = useShell(s => s.inspectorMode)
  const workspace = useShell(s => s.workspace)
  // A command takes over this modeless container; docking remains an extra
  // QuickScan option, while the reference normally uses floating dialogs.
  const extracting = useShell(s => s.extractOpen)
  const docked = extracting || Boolean(regionCommand)
  const draft = useStore(s => s.draft)
  const section = useStore(s => s.sectionDraft)
  const align = useStore(s => s.alignDraft)
  const dimension = useStore(s => s.dimDraft)
  const interactive = useInteractiveAlign(s => s.open)
  // The core's boxes live in the measuring panel, which the Analysis
  // workspaces replace with their own. A box left open there is not on
  // screen, so it does not name the inspector: before 1.3.71 a click on the
  // Analysis tab with a dimension box open showed Compare titled "Dimension".
  const corePanel = !['deviation', 'thickness', 'flat'].includes(workspace)
  const coreTitle = !corePanel ? null : interactive ? 'Align Interactive' : draft ? constructTitle(draft.kind, draft.method) : section ? 'Cross section' : align ? 'Align by coordinate system' : dimension ? (dimensionTypeInfo(dimension.type).family === 'tolerance' ? 'GD&T tolerance' : 'Dimension') : null
  const step = useShell(s => s.prepareStep)
  const edit = useShell(s => s.editScanOpen)
  const file = useStore(s => s.fileName)
  const scanPanel = edit || step !== null
  const detailTitle = edit && context?.active ? context.title : null
  const title = detailTitle || (edit ? `Edit '${file ?? ''}'` : step === 1 ? 'Symmetry Plane' : step === 3 ? 'Align by Coordinate System' : extracting ? 'Extract primitives' : regionCommand?.title || context?.title || coreTitle || ({ elements: 'Primitives & measurement', deviation: 'Compare', thickness: 'Wall thickness', flat: '2D Measure', reverse: 'CAD tools', mesh: 'Edit scan' } as Record<string, string>)[workspace] || 'Tool properties')
  const activity = regionCommand?.title || context?.key || coreTitle || ''
  const active = Boolean(context?.active || coreTitle)
  const node = useRef<HTMLElement>(null)
  const layoutKey = extracting ? 'extract-primitives' : regionCommand ? regionCommand.layoutKey ?? 'reference-regions' : step !== null ? `prepare-scan:${step}` : activity ? `${workspace}:${activity}` : `${workspace}:tools`
  const saved = useInspectorLayout(s => s.layouts[layoutKey])
  const [live, setLive] = useState<InspectorLayout | null>(null)
  const dock: PanelDock = live?.dock ?? saved?.dock ?? (defaultMode === 'docked' ? 'right' : 'floating')
  const mode = dock === 'floating' ? 'floating' : 'docked'
  const drag = useRef<{ kind: 'move' | 'left' | 'right'; dock: PanelDock; screenX: number; screenY: number; x: number; y: number; width: number; patch: InspectorLayout | null } | null>(null)
  const [bounds, setBounds] = useState({ width: 0, height: 0, panelWidth: 0, panelHeight: 0, bottom: 0 })

  useEffect(() => { if (active || docked) useShell.getState().setInspectorOpen(true) }, [activity, active, workspace, docked])
  useLayoutEffect(() => {
    // A command opens at its first parameter, even if the preceding panel
    // was scrolled to the bottom. Keep the mounted editor and canvas intact.
    const body = node.current?.querySelector(docked ? '.inspector-command-slot' : '.inspector-body')
    if (body) body.scrollTop = 0
  }, [activity, workspace, docked])
  useLayoutEffect(() => {
    const parent = node.current?.parentElement
    if (!parent) return
    const fit = () => {
      if (!node.current) return
      const next = { width: parent.clientWidth, height: parent.clientHeight, panelWidth: node.current.offsetWidth, panelHeight: node.current.offsetHeight, bottom: inspectorBottom(parent) }
      setBounds(old => old.width === next.width && old.height === next.height && old.panelWidth === next.panelWidth && old.panelHeight === next.panelHeight && old.bottom === next.bottom ? old : next)
    }
    const observer = new ResizeObserver(fit)
    observer.observe(parent)
    if (node.current) observer.observe(node.current)
    const clearance = new MutationObserver(fit)
    clearance.observe(parent, { attributes: true, attributeFilter: ['style'] })
    fit()
    return () => { observer.disconnect(); clearance.disconnect() }
  }, [open, mode])

  const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max))
  const width = live?.width ?? saved?.width
  const x = live?.x ?? saved?.x
  const y = live?.y ?? saved?.y
  const style = {
    ...(width !== undefined ? { '--inspector-width': `${width}px` } : {}),
    ...(mode === 'floating' && x !== undefined ? { left: clamp(x, 0, bounds.width - bounds.panelWidth) } : {}),
    ...(mode === 'floating' && y !== undefined ? { top: clamp(y, 0, bounds.height - bounds.panelHeight - bounds.bottom) } : {}),
  } as CSSProperties
  const save = (patch: InspectorLayout) => useInspectorLayout.getState().save(layoutKey, patch)
  const begin = (event: PointerEvent<HTMLElement>, kind: 'move' | 'left' | 'right') => {
    const el = node.current
    if (!el || event.button !== 0 || (kind === 'move' && (event.target as HTMLElement).closest('button'))) return
    drag.current = { kind, dock, screenX: event.clientX, screenY: event.clientY, x: el.offsetLeft, y: el.offsetTop, width: el.offsetWidth, patch: null }
    event.currentTarget.setPointerCapture(event.pointerId)
    event.preventDefault()
  }
  const move = (event: PointerEvent<HTMLElement>) => {
    const start = drag.current
    if (!start) return
    const dx = event.clientX - start.screenX
    if (start.kind === 'move') {
      const dy = event.clientY - start.screenY
      if (!start.patch && Math.hypot(dx, dy) < 5) return
      start.patch = {
        dock: 'floating',
        ...(start.dock !== 'floating' ? { width: start.width } : {}),
        x: clamp(start.x + dx, 0, bounds.width - bounds.panelWidth),
        y: clamp(start.y + dy, 0, bounds.height - bounds.panelHeight - bounds.bottom),
      }
    } else {
      const left = start.kind === 'left'
      const available = mode === 'docked' ? bounds.width - 380 : left ? start.x + start.width : bounds.width - start.x
      const width = clamp(start.width + (left ? -dx : dx), 220, available)
      start.patch = { width, ...(mode === 'floating' && left ? { x: start.x + start.width - width } : {}) }
    }
    setLive(start.patch)
  }
  const finish = (event: PointerEvent<HTMLElement>) => {
    const moving = drag.current
    const parent = node.current?.parentElement?.getBoundingClientRect()
    if (moving?.patch) {
      const edge = event.type === 'pointerup' && parent && moving.kind === 'move'
        ? event.clientX <= parent.left + 24 ? 'left' : event.clientX >= parent.right - 24 ? 'right' : null
        : null
      save(edge ? { ...moving.patch, dock: edge } : moving.patch)
    }
    drag.current = null
    setLive(null)
  }

  return <>
    {!open && !suspended && <button className="inspector-reopen" data-test="show-tool-inspector" onClick={() => useShell.getState().setInspectorOpen(true)} title={`Show ${title}`}><Icon name="settings" size={16}/><span>{title}</span></button>}
    <section ref={node} className="tool-inspector" hidden={!open || suspended} data-scan-panel={scanPanel ? step ?? 'edit' : undefined} data-mode={mode} data-dock={dock} data-command={extracting ? 'extract' : regionCommand ? 'region' : active ? 'active' : 'dashboard'} data-test="tool-inspector" aria-label={title}
      style={style}>
      <div className="inspector-titlebar" data-test="inspector-drag-handle"
        onPointerDown={event => begin(event, 'move')} onPointerMove={move} onPointerUp={finish} onLostPointerCapture={finish}>
        <Icon name="settings" size={14}/><strong>{title}</strong>
        <button className="inspector-dock-left" data-test="dock-inspector-left" title={dock === 'left' ? 'Float tool controls' : 'Dock tool controls on the left'} aria-label={dock === 'left' ? 'Float tool controls' : 'Dock tool controls on the left'} onClick={() => save({ dock: dock === 'left' ? 'floating' : 'left' })}><span aria-hidden="true">◧</span></button>
        <button data-test="toggle-inspector-dock" title={dock === 'right' ? 'Float tool controls' : 'Dock tool controls on the right'} aria-label={dock === 'right' ? 'Float tool controls' : 'Dock tool controls on the right'} onClick={() => save({ dock: dock === 'right' ? 'floating' : 'right' })}><span aria-hidden="true">◨</span></button>
        <button data-test="hide-tool-inspector" aria-label={docked || active ? 'Close command' : 'Hide tool controls'} title={docked || active ? 'Close the current command' : 'Hide controls; the current operation stays open'} onClick={() => {
          if (scanPanel) onScanStep?.(null)
          else if (docked) node.current?.querySelector<HTMLButtonElement>('[data-command-close]')?.click()
          else {
            const cancel = Array.from(node.current?.querySelectorAll<HTMLButtonElement>('button[data-command-close],button[data-test^="cancel-"],button[data-test$="-cancel"]') ?? []).find(button => !button.disabled && button.getClientRects().length > 0)
            if (active && cancel) cancel.click()
            useShell.getState().setInspectorOpen(false)
          }
        }}>×</button>
      </div>
      {(['left', 'right'] as const).filter(side => side !== dock).map(side => <div key={side} className={`inspector-resize inspector-resize-${side}`} data-test={`inspector-resize-${side}`} role="separator" aria-label={`Resize tool controls from the ${side}`} aria-orientation="vertical" tabIndex={0}
        onPointerDown={event => begin(event, side)} onPointerMove={move} onPointerUp={finish} onLostPointerCapture={finish}
        onKeyDown={event => {
          if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
          event.preventDefault()
          save({ width: clamp(bounds.panelWidth + (event.key === 'ArrowLeft' ? -16 : 16) * (side === 'left' ? -1 : 1), 220, bounds.width - (mode === 'docked' ? 380 : 16)) })
        }} />)}
      <div id="inspector-command-slot" className="inspector-command-slot" data-test="inspector-command-slot" hidden={!docked}>{regionCommand?.body}</div>
      <div className="inspector-body" hidden={docked}>{modelRolled && <p className="empty" data-test="model-history-edit-lock">Restore End of Model in History before creating or editing geometry. <button type="button" data-test="model-history-to-end" onClick={() => documentHistoryToEnd()}>To End of Model</button></p>}<div className="inspector-model-controls" style={{ display: 'contents' }} inert={modelRolled || undefined} aria-disabled={modelRolled || undefined}>{children}</div></div>
      {scanPanel && scanFooter}
    </section>
  </>
}
