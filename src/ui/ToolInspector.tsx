// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useShell } from '../state/shellStore'
import { useStore } from '../state/store'
import { documentHistoryToEnd, useDocumentOrder } from '../state/documentOrderStore'
import {useInteractiveAlign} from '../state/interactiveAlignStore'
import type { PluginRuntime } from '../plugins/api'
import { Icon } from './icons'
import { constructTitle } from './ConstructEditor'
import { dimensionTypeInfo } from '../core/dimensions'
import './tool-inspector.css'
import './command-widgets.css'

// Keep a floating inspector above the active snap switches, including
// after the bar wraps on a narrow sheet or the panel is dragged.
function inspectorBottom(parent: HTMLElement): number {
  return parseFloat(parent.style.getPropertyValue('--snapbar-clearance')) || 0
}

/** Modeless controls: docking changes CSS, never the editor or viewport tree. */
export function ToolInspector({ context, children, scanFooter, onScanStep, regionCommand, suspended = false }: { suspended?: boolean; regionCommand?: { title: string; body: ReactNode }; scanFooter?: ReactNode; onScanStep?: (step: number | null) => void; context?: PluginRuntime['toolContext']; children: ReactNode }) {
  const modelRolled = useDocumentOrder(s => s.rollbackAt !== null)
  const open = useShell(s => s.inspectorOpen)
  const mode = useShell(s => s.inspectorMode)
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
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null)
  const drag = useRef<{ x: number; y: number; startX: number; startY: number } | null>(null)

  useEffect(() => { if (active || docked) useShell.getState().setInspectorOpen(true) }, [activity, active, workspace, docked])
  useLayoutEffect(() => {
    // A command opens at its first parameter, even if the preceding panel
    // was scrolled to the bottom. Keep the mounted editor and canvas intact.
    const body = node.current?.querySelector('.inspector-body')
    if (body) body.scrollTop = 0
  }, [activity, workspace, docked])
  useLayoutEffect(() => {
    const parent = node.current?.parentElement
    if (!parent) return
    const fit = () => setPosition(old => {
      if (!old || !node.current) return old
      const x = Math.max(0, Math.min(old.x, Math.max(0, parent.clientWidth - node.current.offsetWidth)))
      const y = Math.max(0, Math.min(old.y, Math.max(0, parent.clientHeight - inspectorBottom(parent) - node.current.offsetHeight)))
      return x === old.x && y === old.y ? old : { x, y }
    })
    const observer = new ResizeObserver(fit)
    observer.observe(parent)
    if (node.current) observer.observe(node.current)
    const clearance = new MutationObserver(fit)
    clearance.observe(parent, { attributes: true, attributeFilter: ['style'] })
    fit()
    return () => { observer.disconnect(); clearance.disconnect() }
  }, [open, mode])

  return <>
    {!open && !suspended && <button className="inspector-reopen" data-test="show-tool-inspector" onClick={() => useShell.getState().setInspectorOpen(true)} title={`Show ${title}`}><Icon name="settings" size={16}/><span>{title}</span></button>}
    <section ref={node} className="tool-inspector" hidden={!open || suspended} data-scan-panel={scanPanel ? step ?? 'edit' : undefined} data-mode={mode} data-command={extracting ? 'extract' : regionCommand ? 'region' : active ? 'active' : 'dashboard'} data-test="tool-inspector" aria-label={title}
      style={mode === 'floating' && position ? { left: position.x, top: position.y } : undefined}>
      <div className="inspector-titlebar" data-test="inspector-drag-handle"
        onPointerDown={event => {
          if (mode !== 'floating' || event.button !== 0 || (event.target as HTMLElement).closest('button')) return
          const el = node.current!
          drag.current = { x: event.clientX, y: event.clientY, startX: el.offsetLeft, startY: el.offsetTop }
          event.currentTarget.setPointerCapture(event.pointerId)
          event.preventDefault()
        }}
        onPointerMove={event => {
          const start = drag.current, el = node.current, parent = el?.parentElement
          if (!start || !el || !parent) return
          setPosition({ x: Math.max(0, Math.min(parent.clientWidth - el.offsetWidth, start.startX + event.clientX - start.x)), y: Math.max(0, Math.min(parent.clientHeight - inspectorBottom(parent) - el.offsetHeight, start.startY + event.clientY - start.y)) })
        }}
        onPointerUp={() => { drag.current = null }} onLostPointerCapture={() => { drag.current = null }}>
        <Icon name="settings" size={14}/><strong>{title}</strong>
        <button data-test="toggle-inspector-dock" title={mode === 'floating' ? 'Dock tool controls on the right' : 'Float tool controls beside Objects'} aria-label={mode === 'floating' ? 'Dock tool controls' : 'Float tool controls'} onClick={() => useShell.getState().setInspectorMode(mode === 'floating' ? 'docked' : 'floating')}><Icon name="splitView" size={14}/></button>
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
      <div id="inspector-command-slot" className="inspector-command-slot" data-test="inspector-command-slot" hidden={!docked}>{regionCommand?.body}</div>
      <div className="inspector-body" hidden={docked}>{modelRolled && <p className="empty" data-test="model-history-edit-lock">Restore End of Model in History before creating or editing geometry. <button type="button" data-test="model-history-to-end" onClick={() => documentHistoryToEnd()}>To End of Model</button></p>}<div className="inspector-model-controls" style={{ display: 'contents' }} inert={modelRolled || undefined} aria-disabled={modelRolled || undefined}>{children}</div></div>
      {scanPanel && scanFooter}
    </section>
  </>
}
