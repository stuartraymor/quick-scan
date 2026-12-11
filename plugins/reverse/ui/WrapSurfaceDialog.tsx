// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useRef, useState } from 'react'
import { create } from 'zustand'
import { FreeformSurfaceDisplay } from './FreeformSurfaceDisplay'
import { useFreeformNavigation } from './useFreeformNavigation'
import { runCommand } from '../../../src/commands/registry'
import { commandHost } from '../../../src/commands/host'
import { useStore } from '../../../src/state/store'
import { useMark } from '../../../src/state/markStore'
import { selectedReferenceRegions, useRegionSelection } from '../../../src/state/regionSelectionStore'
import type { ReferenceRegion } from '../../../src/core/referenceRegions'
import { reverseSession } from '../app/reSession'
import { change, ready } from '../app/reCommandCore'
import { prepareWrapCage } from '../app/reFreeformWrapCommand'
import { reSceneOf } from '../viewer/reScene'
import { SURFACE_MIN_REGION } from '../core/features'
import type { WrapDensity } from '../core/freeform/wrap'
import type { FreeformScanPatch } from '../core/freeform/scanPatch'
import { reEditorOpen, useReverse } from '../state/reStore'

interface WrapSelection { vertices: number[]; scanVersion: number; regionId?: number; patch?: FreeformScanPatch }
export const useWrapSurfaceDialog = create<{ selection: WrapSelection | null; close: () => void }>(set => ({
  selection: null, close: () => set({ selection: null }),
}))

function wrapSelection(region?: ReferenceRegion): WrapSelection | null {
  const scene = reverseSession()?.sceneRef.current
  const scan = scene?.scanPositions()
  const scanVersion = commandHost().session.clientRef.current?.scanVersion ?? -1
  if (!scene || !scan) return null
  if (region) {
    const triangles = scene.referenceRegionTriangles(region.faces)
    if (!triangles) return null
    const vertices = [...new Set(triangles)]
    return { vertices, scanVersion, regionId: region.id, patch: { vertexCount: scan.length / 3, triangles: Array.from(triangles) } }
  }
  const vertices = Array.from(scene.paintedVertices())
  return vertices.length < SURFACE_MIN_REGION ? null : { vertices, scanVersion }
}

export function openWrapSurface(): void {
  const picked = selectedReferenceRegions()
  const regions = useStore.getState().referenceRegions.filter(r => r.visible)
  const selection = (picked.length === 1 ? wrapSelection(picked[0]) : wrapSelection()) ??
    (regions.length ? { vertices: [], scanVersion: commandHost().session.clientRef.current?.scanVersion ?? -1 } : null)
  if (!selection) {
    useStore.getState().setStatus('Select a region of the scan before using Wrap Surface.')
    return
  }
  useWrapSurfaceDialog.setState({ selection })
}

export function WrapSurfaceDialog() {
  const selection = useWrapSurfaceDialog(s => s.selection)
  const regions = useStore(s => s.referenceRegions)
  const [density, setDensity] = useState<WrapDensity>('low')
  const backdrop = useFreeformNavigation()
  const [working, setWorking] = useState(false)
  const [error, setError] = useState('')
  const [previewReady, setPreviewReady] = useState(false)
  const alive = useRef(true)
  const form = useRef<HTMLFormElement>(null)
  const [displayPositions, setDisplayPositions] = useState<Float32Array | null>(null)
  const canApply = Boolean(selection && selection.vertices.length >= SURFACE_MIN_REGION)
  const hasMarks = useMark(s => s.count >= SURFACE_MIN_REGION)
  const clearMesh = () => {
    setDisplayPositions(null)
    const scene = reverseSession()?.sceneRef.current
    if (scene) reSceneOf(scene).setBodyPreview(null, '#ffffff')
  }
  useEffect(() => { clearMesh(); setPreviewReady(false) }, [density, selection])
  useEffect(() => { alive.current = true; return () => { alive.current = false; clearMesh() } }, [])
  async function preview() {
    if (!selection || !canApply || working) return
    form.current?.focus()
    setWorking(true); setError(''); clearMesh(); setPreviewReady(false)
    try {
      const state = useReverse.getState()
      if (useStore.getState().busy || state.building || state.playback !== null || reEditorOpen(state)) throw new Error('Finish the current operation first.')
      if (commandHost().session.clientRef.current?.scanVersion !== selection.scanVersion) throw new Error('The scan changed. Close this dialog and select the region again.')
      const session = await ready()
      const { cage, snapRegion } = await prepareWrapCage(session, selection.vertices, density, undefined, undefined, undefined, selection.patch)
      const result = await session.client()!.preview({ kind: 'freeform', id: -1, name: 'Wrap Surface preview', positions: Array.from(cage.positions), faces: cage.faces, creases: cage.creases, steps: 2, snap: true, snapRegion: snapRegion ?? undefined, snapPatch: selection.patch }, undefined)
      if (!alive.current) return
      if (commandHost().session.clientRef.current?.scanVersion !== selection.scanVersion) throw new Error('The scan changed. Close this dialog and select the region again.')
      if (!result) throw new Error('The preview was superseded. Preview again.')
      const scene = session.sceneRef.current
      if (!scene) throw new Error('The viewport is unavailable.')
      reSceneOf(scene).setBodyPreview(result.mesh, '#5da9d6', { cage })
      setDisplayPositions(result.mesh.positions)
      setPreviewReady(true)
    } catch (e) { if (alive.current) setError(e instanceof Error ? e.message : String(e)) }
    finally { if (alive.current) setWorking(false) }
  }
  const close = () => { if (!working) useWrapSurfaceDialog.getState().close() }
  async function generate() {
    if (!selection || !canApply || working) return
    const state = useReverse.getState()
    if (commandHost().session.clientRef.current?.scanVersion !== selection.scanVersion) {
      setError('The scan changed. Close this dialog and select the region again.'); return
    }
    if (useStore.getState().busy || state.building || state.playback !== null || reEditorOpen(state)) {
      setError('Finish the current operation first.'); return
    }
    setWorking(true); setError('')
    try {
      if (selection.patch) {
        const session = await ready()
        const { cage, snapRegion } = await prepareWrapCage(session, selection.vertices, density, undefined, undefined, undefined, selection.patch)
        if (commandHost().session.clientRef.current?.scanVersion !== selection.scanVersion) throw new Error('The scan changed. Select the region again.')
        await change(() => useReverse.getState().addFreeform({
          positions: Array.from(cage.positions), faces: cage.faces, creases: cage.creases, steps: 2, snap: true,
          snapRegion: snapRegion ?? undefined, snapPatch: selection.patch,
        }))
      } else {
        await runCommand('reverse.freeform.wrap', { region: selection.vertices, density }, text => useStore.getState().setStatus(text))
      }
      useStore.getState().setStatus('Wrap Surface created.')
      useWrapSurfaceDialog.getState().close()
    } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
    finally { setWorking(false) }
  }
  return <div ref={backdrop} className="modalback tool-backdrop" style={{ background: 'transparent', alignItems: 'flex-start', justifyContent: 'flex-start', paddingTop: 176, paddingLeft: 'min(244px, max(12px, calc(100vw - 350px)))' }} data-test="wrap-surface-dialog" onKeyDown={e => {
    e.stopPropagation()
    if (e.key === 'Escape') { e.preventDefault(); close() }
  }}>
    <form ref={form} tabIndex={-1} className="modal" role="dialog" aria-modal="true" aria-labelledby="wrap-surface-title"
      style={{ width: 300, display: 'grid', gap: 12, padding: 14 }}
      onSubmit={e => { e.preventDefault(); void generate() }}>
      <header id="wrap-surface-title" style={{ fontWeight: 600 }}>Wrap Surface</header>
      {regions.some(r => r.visible) && <label>Reference region <select data-test="wrap-reference-region" value={selection?.regionId ?? ''} disabled={working} onChange={event => {
        const region = regions.find(r => r.id === Number(event.target.value) && r.visible)
        const next = wrapSelection(event.target.value ? region : undefined)
        if (next) {
          useWrapSurfaceDialog.setState({ selection: next })
          if (region) useRegionSelection.setState({ ids: [region.id] })
          setError('')
        } else setError('Mark scan triangles or choose a reference region.')
      }}>
        <option value="" disabled={!hasMarks}>{hasMarks ? 'Marked triangles' : 'Choose a reference region…'}</option>
        {regions.filter(r => r.visible).map(r => <option key={r.id} value={r.id}>{r.name} ({r.kind})</option>)}
      </select></label>}
      <small data-test="wrap-selection-count">{selection?.patch ? `${(selection.patch.triangles.length / 3).toLocaleString()} selected triangles` : `${selection?.vertices.length.toLocaleString()} selected points`}</small>
      {selection && selection.vertices.length > 0 && !canApply && <small>A wrap needs at least {SURFACE_MIN_REGION} scan points.</small>}
      <label>Details <select autoFocus aria-label="Details" disabled={working} value={density} onChange={e => setDensity(e.target.value as WrapDensity)}>
        <option value="low">Low</option><option value="medium">Medium</option><option value="fine">Fine</option>
      </select></label>
      <button type="button" data-test="wrap-surface-preview" disabled={working || !canApply} onClick={() => void preview()}>Preview</button>
      {previewReady && <small data-test="wrap-surface-preview-ready">Preview ready</small>}
      {displayPositions && <FreeformSurfaceDisplay positions={displayPositions} />}
      {error && <small role="alert">{error}</small>}
      {working && <small role="status">Creating wrap surface…</small>}
      <footer style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button type="button" disabled={working} onClick={close}>Cancel</button>
        <button type="submit" data-test="wrap-surface-ok" disabled={working || !canApply}>OK</button>
      </footer>
    </form>
  </div>
}
