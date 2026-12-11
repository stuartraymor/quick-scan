// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useRef, useState, type RefObject } from 'react'
import { appendRegions, DEFAULT_REGION_OPTIONS, regionContainsFace, type ReferenceRegion, type RegionCut, type RegionPatch } from '../core/referenceRegions'
import type { MeshWorkerClient } from '../core/workerClient'
import { historyAction } from '../state/historyStore'
import { EXTRACT_MARK_COLOR, useMark } from '../state/markStore'
import { useShell, type RegionTool } from '../state/shellStore'
import { useStore } from '../state/store'
import { useRegionSelection } from '../state/regionSelectionStore'
import type { PickHit, SceneManager } from '../viewer/SceneManager'

const NONE: readonly number[] = []
const NO_OVERLAYS: readonly ReferenceRegion[] = []
export type RegionAction = 'auto' | 'group' | 'split-auto' | 'split-selection' | 'split-line' | 'insert'

function partition(faces: Uint32Array, marked: Uint8Array): [Uint32Array, Uint32Array] {
  return [faces.filter(face => marked[face] === 1), faces.filter(face => marked[face] === 0)]
}

export function useReferenceRegions({ clientRef, sceneRef, clearPaint, blocked }: {
  clientRef: RefObject<MeshWorkerClient | null>
  sceneRef: RefObject<SceneManager | null>
  clearPaint: () => void
  blocked: boolean
}) {
  const regions = useStore(s => s.referenceRegions)
  const file = useStore(s => s.fileName)
  const triangles = useStore(s => s.triangleCount)
  const scanHidden = useStore(s => s.scanHidden)
  const workspace = useShell(s => s.workspace)
  const tool = useShell(s => s.extractOpen || s.workspace !== 'elements' ? null : s.regionTool)
  const active = Boolean(file && triangles && tool && !blocked)
  const selected = useRegionSelection(s => s.ids)
  const setSelected = (ids: readonly number[]) => useRegionSelection.setState({ ids })
  const [picking, setPicking] = useState(false)
  const [linePick, setLinePick] = useState<'first' | { start: PickHit; ids: readonly number[] } | null>(null)
  const [limitLine, setLimitLine] = useState(true)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')
  const [options, setOptions] = useState(DEFAULT_REGION_OPTIONS)
  const running = useRef(false)
  const scanVersion = useRef(clientRef.current?.scanVersion)
  const epoch = useRef(0)

  useEffect(() => {
    if (scanVersion.current !== clientRef.current?.scanVersion) {
      scanVersion.current = clientRef.current?.scanVersion
      setSelected(NONE)
      setLinePick(null)
      setMessage('')
    } else if (selected.some(id => !regions.some(r => r.id === id && r.visible))) {
      setSelected(selected.filter(id => regions.some(r => r.id === id && r.visible)))
    }
  }, [clientRef, file, regions, selected])

  useEffect(() => {
    if (active) return
    epoch.current++
    setPicking(false)
    setLinePick(null)
    setMessage('')
  }, [active])

  useEffect(() => {
    if (active && tool === 'select' && useMark.getState().gesture === null) setPicking(true)
  }, [active, tool])

  useEffect(() => {
    const showRegions = !scanHidden && (workspace === 'elements' || workspace === 'reverse')
    sceneRef.current?.setReferenceRegions(showRegions ? regions : NO_OVERLAYS, showRegions ? selected : NONE, workspace === 'reverse')
  }, [regions, scanHidden, sceneRef, selected, workspace])

  const pick = (id: number, multi: boolean) => {
    if (running.current || !useStore.getState().referenceRegions.some(r => r.id === id && r.visible)) return
    const previous = useRegionSelection.getState().ids
    setSelected(multi ? previous.includes(id) ? previous.filter(n => n !== id) : [...previous, id] : [id])
  }
  const armPicking = () => { setLinePick(null); setPicking(true); useMark.getState().setGesture(null) }
  const open = (next: RegionTool) => {
    if (running.current) return
    useShell.getState().setRegionTool(next)
    setMessage('')
    setLinePick(null)
    if (next === 'group' || next === 'split') armPicking()
    if (next === 'auto') { setPicking(false); useMark.getState().setGesture(null) }
    if (next === 'insert' && !useMark.getState().gesture) { setPicking(false); useMark.getState().setGesture('brush') }
  }
  const clear = () => { setSelected(NONE); setLinePick(null); clearPaint() }
  const close = () => {
    epoch.current++
    clear()
    useMark.getState().setGesture(null)
    useShell.getState().setRegionTool(null)
  }
  const toggleLine = () => {
    if (linePick) { armPicking(); setMessage(''); return }
    setLinePick('first')
    setPicking(false)
    setMessage('Pick the first point on the region to split.')
    useMark.getState().setGesture(null)
  }
  const pickFace = (hit: PickHit) => {
    if (!active || running.current || (!picking && !linePick) || useMark.getState().gesture !== null) return
    const face = sceneRef.current?.referenceFaceId(hit.faceIndex)
    const region = useStore.getState().referenceRegions.find(r => r.visible && face != null && regionContainsFace(r.faces, face))
    if (linePick === 'first') {
      if (!region) { setMessage('Pick a point on the region you want to split.'); return }
      const ids = limitLine ? [region.id] : selected.length ? selected : regions.filter(r => r.visible).map(r => r.id)
      setLinePick({ start: hit, ids })
      setMessage('Pick the second point to split across the region.')
    } else if (linePick) {
      const scene = sceneRef.current
      const cut = scene?.referenceCut(linePick.start, hit)
      if (!scene || !cut) { setMessage('Pick a second point farther from the first.'); return }
      let ids = linePick.ids
      if (!limitLine && ids.length > 1) {
        const crossed = [...scene.referenceFacesAlong(linePick.start, hit)]
        ids = regions.filter(r => ids.includes(r.id) && crossed.some(face => regionContainsFace(r.faces, face))).map(r => r.id)
      }
      void run('split-line', { cut, ids })
    } else if (region) pick(region.id, hit.ctrlKey)
    else if (!hit.ctrlKey) setSelected(NONE)
  }

  const update = (id: number, patch: Partial<Pick<ReferenceRegion, 'name' | 'visible' | 'color'>>) => {
    if (running.current || useStore.getState().busy) return
    const label = patch.color ? 'Change region color' : patch.name ? 'Rename region' : patch.visible ? 'Show region' : 'Hide region'
    historyAction(label, () => useStore.setState(s => ({
      referenceRegions: s.referenceRegions.map(r => r.id === id ? { ...r, ...patch } : r),
    })), { independent: patch.visible !== undefined })
  }

  const setVisibility = (visible: boolean) => {
    if (running.current || useStore.getState().busy) return
    historyAction(visible ? 'Show reference regions' : 'Hide reference regions', () => useStore.setState(s => ({
      referenceRegions: s.referenceRegions.map(region => region.visible === visible ? region : { ...region, visible }),
    })), { independent: true })
  }

  const remove = (id: number) => {
    if (running.current || useStore.getState().busy || !useStore.getState().referenceRegions.some(region => region.id === id)) return
    historyAction('Delete reference region', () => useStore.setState(s => ({
      referenceRegions: s.referenceRegions.filter(region => region.id !== id),
    })), { independent: true })
  }

  const selectTriangles = (id: number) => {
    const region = useStore.getState().referenceRegions.find(region => region.id === id && region.visible)
    if (!region || running.current) return
    const shell = useShell.getState()
    if (shell.workspace !== 'elements' || !shell.regionTool) shell.setRibbonTab('region', 'elements')
    sceneRef.current?.markReferenceRegion(region.faces, EXTRACT_MARK_COLOR)
  }

  const run = async (action: RegionAction, line?: { cut: RegionCut; ids: readonly number[] }) => {
    const client = clientRef.current
    const scene = sceneRef.current
    const state = useStore.getState()
    if (!active || !client || !scene || state.busy || running.current) return
    const current = state.referenceRegions
    const startTool = useShell.getState().regionTool
    const version = client.scanVersion, request = epoch.current
    const usesMarking = action !== 'auto' && !line
    const markedFaces = usesMarking ? scene.markedReferenceFaces() : new Uint32Array(0)
    const marked = new Uint8Array(usesMarking ? state.triangleCount : 0)
    for (const face of markedFaces) marked[face] = 1
    const targets = action !== 'auto' && action !== 'insert'
      ? current.filter(r => r.visible && (line ? line.ids.includes(r.id) : selected.includes(r.id) || (!selected.length && r.faces.some(face => marked[face] === 1))))
      : []
    running.current = true
    setPending(true)
    setLinePick(null)
    if (line) setPicking(true)
    setMessage('')
    const stillCurrent = () => epoch.current === request && clientRef.current === client && client.scanVersion === version &&
      useShell.getState().regionTool === startTool && useStore.getState().referenceRegions === current
    try {
      let next: ReferenceRegion[]
      let added: RegionPatch[] = []
      const classify = async (scopes: Uint32Array[]) => (await client.referenceRegions('classify', options, scopes)).flat()
      if (action === 'auto') {
        const [patches] = await client.referenceRegions('segment', options)
        added = patches
        if (!added.length) throw new Error('No mesh regions found.')
        next = appendRegions([], added)
      } else if (action === 'group') {
        if (targets.length < 2) throw new Error('Select two or more regions in the tree, or mark triangles in each region.')
        const union = new Uint32Array(targets.reduce((sum, region) => sum + region.faces.length, 0))
        let at = 0
        for (const region of targets) { union.set(region.faces, at); at += region.faces.length }
        added = await classify([union.sort()])
        next = appendRegions(current, added).filter(r => !targets.includes(r))
      } else if (action === 'insert') {
        if (!markedFaces.length) throw new Error('Mark scan triangles to create a region.')
        const changed = current.flatMap(region => region.faces.some(face => marked[face] === 1)
          ? [{ region, remaining: region.faces.filter(face => marked[face] === 0) }] : [])
        const kept = changed.filter(p => p.remaining.length)
        const [inserted, ...rest] = await classify([markedFaces, ...kept.map(p => p.remaining)])
        const replacements = new Map(kept.map((p, i) => [p.region.id, { ...p.region, ...rest[i], profile: rest[i].profile }]))
        const affected = new Set(changed.map(p => p.region.id))
        added = [inserted]
        next = appendRegions(current, added).flatMap(r => affected.has(r.id) ? replacements.get(r.id) ?? [] : r)
      } else {
        if (!targets.length) throw new Error(line ? 'The line did not cross a selected region.' : 'Select a region in the tree or mark part of it on the scan.')
        let replaced: ReferenceRegion[]
        if (action === 'split-auto' || line) {
          const groups = await client.referenceRegions('segment', options, targets.map(r => r.faces), line?.cut)
          replaced = targets.filter((_, i) => groups[i].length > 1)
          added = groups.filter(g => g.length > 1).flat()
          if (!added.length) throw new Error(line ? 'The line did not pass through the region. Pick two points across it.' : 'No distinct surfaces found. Try drawing a line or marking an area.')
        } else {
          const splits = targets.map(region => ({ region, parts: partition(region.faces, marked) })).filter(s => s.parts.every(p => p.length > 0))
          if (!splits.length) throw new Error('Mark only the part of the region you want to separate.')
          replaced = splits.map(s => s.region)
          added = await classify(splits.flatMap(s => s.parts))
        }
        next = appendRegions(current, added).filter(r => !replaced.includes(r))
      }
      if (!stillCurrent()) return
      const command = action === 'auto' ? 'Auto Region' : action === 'group' ? 'Group regions' : action === 'insert' ? 'Insert region' : 'Split regions'
      historyAction(command, () => useStore.setState({ referenceRegions: next }))
      clear()
      setMessage(`${added.length.toLocaleString()} ${added.length === 1 ? 'region' : 'regions'} ${action === 'auto' ? 'found' : 'created'}.`)
    } catch (error) {
      if (stillCurrent()) setMessage(error instanceof Error ? error.message : String(error))
    } finally {
      running.current = false
      setPending(false)
    }
  }

  const stopPicking = () => { setPicking(false); if (linePick) { setLinePick(null); setMessage('') } }
  return { active, tool, regions, selected, picking, linePicking: linePick !== null, lineStart: typeof linePick === 'object' ? linePick?.start.point : undefined, limitLine, setLimitLine, pending, message, options, setOptions, pick, pickFace, armPicking, toggleLine, open, clear, close, update, remove, selectTriangles, setVisibility, run, stopPicking }
}
