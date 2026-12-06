// SPDX-License-Identifier: AGPL-3.0-only
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { create } from 'zustand'
import { useLength } from '../../../src/app/useUnits'
import { useLengthDraft } from '../../../src/app/useLengthDraft'
import { lengthInputText } from '../../../src/core/units'
import { addScaled } from '../../../src/core/vec'
import { reverseSession } from '../app/reSession'
import { bodiesOfPick } from '../core/bodyFolders'
import { EXTEND_SAMPLES, EXTEND_TYPES, type ExtendBoundaryEdge, type ExtendSide, type ExtendType } from '../core/extend'
import { bodyColor, selectionItems, useReverse } from '../state/reStore'
import { reSceneOf } from '../viewer/reScene'

export const EXTEND_EDGE_COLOR = '#ffd54a'

interface ExtendDialogState {
  open: boolean
  sheet?: number
  boundary: readonly ExtendBoundaryEdge[] | null
  sides: readonly ExtendSide[]
  picking: boolean
  wholeBoundary: boolean
  dragOffset?: (delta: number, phase: 'start' | 'move' | 'end') => void
  setOpen: (open: boolean) => void
  setSheet: (sheet: number) => void
  toggleEdge: (bodyId: number, hash: number) => void
  addEdges: (edges: readonly { bodyId: number; edge: { hash: number } }[]) => void
}

export const useExtendDialog = create<ExtendDialogState>((set) => ({
  open: false,
  boundary: null,
  sides: [],
  picking: true,
  wholeBoundary: false,
  setOpen: open => {
    if (!open) {
      set({ open, sheet: undefined, boundary: null, sides: [] })
      return
    }
    const state = useReverse.getState()
    const sheets = state.bodies.filter(body => body.surface)
    const viewportEdges = selectionItems(state.selection).filter(item => item.type === 'edge' && sheets.some(body => body.id === item.bodyId))
    const picked = viewportEdges.length ? new Set(viewportEdges.map(edge => edge.bodyId)) : bodiesOfPick(state.bodyFolders, state.listSelection)
    if (!picked.size) for (const item of selectionItems(state.selection)) picked.add(item.bodyId)
    const selected = sheets.filter(body => picked.has(body.id))
    const sheet = selected.length === 1 ? selected[0].id : sheets.find(body => body.visible)?.id ?? sheets[0]?.id
    set({ open, sheet, boundary: null, sides: [], picking: true, wholeBoundary: false })
  },
  setSheet: sheet => set({ sheet, boundary: null, sides: [], picking: true }),
  toggleEdge: (bodyId, hash) => set(state => {
    if (!state.picking || state.sheet !== bodyId) return state
    const side = state.boundary?.find(edge => edge.hash === hash)?.side
    if (!side) return state
    return { sides: state.sides.includes(side) ? state.sides.filter(picked => picked !== side) : [...state.sides, side] }
  }),
  addEdges: edges => set(state => {
    if (!state.picking || !state.boundary) return state
    const hashes = new Set(edges.filter(hit => hit.bodyId === state.sheet).map(hit => hit.edge.hash))
    return { sides: [...new Set([...state.sides, ...state.boundary.filter(edge => hashes.has(edge.hash)).map(edge => edge.side)])] }
  }),
}))

export function ExtendSurfaceDialog() {
  const { sheet, boundary, sides, picking, wholeBoundary, setSheet, setOpen } = useExtendDialog()
  const bodies = useReverse(s => s.bodies)
  const building = useReverse(s => s.building)
  const bodiesVersion = useReverse(s => s.bodiesVersion)
  const buildVersion = useReverse(s => s.buildVersion)
  const sheets = bodies.filter(body => body.surface)
  const input = sheets.find(body => body.id === sheet)
  const [type, setType] = useState<ExtendType>('natural')
  const [text, setText, offset] = useLengthDraft(0)
  const [boundaryError, setBoundaryError] = useState('')
  const [preview, setPreview] = useState<{ key: string; state: 'waiting' | 'ready' | 'error'; message?: string } | null>(null)
  const [dragPreview, setDragPreview] = useState(false)
  const length = useLength()
  const session = reverseSession()
  const viewport = session?.sceneRef.current
  const scene = viewport ? reSceneOf(viewport) : null
  const selectedBeforeOpen = useRef(selectionItems(useReverse.getState().selection))
  const effectiveSides = useMemo(() => wholeBoundary && sides.length > 0 ? [...new Set(boundary?.map(edge => edge.side))] : sides, [wholeBoundary, boundary, sides])
  const key = JSON.stringify([sheet, offset, type, effectiveSides, input?.visible, buildVersion, bodiesVersion])
  const activeKey = useRef<string | null>(null)
  const dragBase = useRef<number | null>(null)
  const dragInput = useRef({ offset, units: length.units, setText })
  dragInput.current = { offset, units: length.units, setText }
  const inputExists = input !== undefined
  const close = () => setOpen(false)
  const anchor = boundary?.find(edge => edge.side === sides.at(-1))?.grip
  const gripVisible = Boolean(input?.visible && !building && anchor)

  useEffect(() => {
    useExtendDialog.setState({ dragOffset: (delta, phase) => {
      const input = dragInput.current
      if (phase === 'start') {
        dragBase.current = Number.isFinite(input.offset) ? Math.max(0, input.offset) : 0
      } else if (phase === 'move' && dragBase.current !== null && Number.isFinite(delta)) {
        const mm = Math.max(0, Math.round((dragBase.current + delta) * 100) / 100)
        input.setText(lengthInputText(mm, input.units))
      } else if (phase === 'end' && dragBase.current !== null) {
        dragBase.current = null
        setDragPreview(true)
      }
    } })
    return () => { useExtendDialog.setState({ dragOffset: undefined }) }
  }, [])

  useEffect(() => () => viewport?.setFeatureGrips([], EXTEND_EDGE_COLOR), [viewport])
  useEffect(() => {
    if (!viewport) return
    if (!anchor || !gripVisible) {
      viewport.setFeatureGrips([], EXTEND_EDGE_COLOR)
      return
    }
    const distance = Number.isFinite(offset) ? Math.max(0, offset) : 0
    viewport.setFeatureGrips([{
      side: 'surface-extension', shape: 'arrow', position: addScaled(anchor.position, anchor.direction, distance),
      dir: anchor.direction, size: 28, pixels: true, shaft: true,
    }], EXTEND_EDGE_COLOR)
  }, [viewport, anchor, gripVisible, offset])

  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      setOpen(false)
    }
    window.addEventListener('keydown', escape, true)
    return () => window.removeEventListener('keydown', escape, true)
  }, [setOpen])

  useEffect(() => {
    let active = true
    setBoundaryError('')
    useExtendDialog.setState({ boundary: null })
    if (building || sheet === undefined || !inputExists || !session) return
    const client = session.client()
    if (!client) return
    void client.extendBoundary(sheet).then(edges => {
      if (!active || !useExtendDialog.getState().open) return
      const state = useExtendDialog.getState()
      const before = selectedBeforeOpen.current
      selectedBeforeOpen.current = []
      const preselected = new Set(before.flatMap(item => item.type === 'edge' && item.bodyId === sheet ? [item.edge.hash] : []))
      const valid = new Set(edges.map(edge => edge.side))
      const kept = state.sides.filter(side => valid.has(side))
      useExtendDialog.setState({ boundary: edges, sides: [...new Set([...kept, ...edges.filter(edge => preselected.has(edge.hash)).map(edge => edge.side)])] })
    }).catch(error => {
      if (active) setBoundaryError(error instanceof Error ? error.message : String(error))
    })
    return () => { active = false }
  }, [building, bodiesVersion, inputExists, session, sheet])

  useEffect(() => () => {
    activeKey.current = null
    scene?.setBodyPreview(null, '#ffffff')
  }, [key, scene])

  const current = preview?.key === key ? preview : null
  const acceptable = sheet !== undefined && !!input && input.visible && !!boundary?.length && effectiveSides.length > 0 &&
    Number.isFinite(offset) && offset > 0 && !building
  const ready = acceptable && current?.state === 'ready'

  const apply = useCallback(async () => {
    if (!acceptable || sheet === undefined || current?.state === 'waiting') return
    const client = session?.client()
    if (!client) return
    setPreview({ key, state: 'waiting' })
    activeKey.current = key
    try {
      const result = await client.preview({ id: -1, kind: 'extend', name: 'Preview', sheet, offset, sides: [...effectiveSides], type, samples: EXTEND_SAMPLES }, undefined)
      if (activeKey.current !== key || !useExtendDialog.getState().open) return
      if (!result) {
        setPreview(null)
        return
      }
      scene?.setBodyPreview(result.mesh, bodyColor(sheet), { replaces: [sheet], edges: true, keepSourceEdges: true })
      setPreview({ key, state: 'ready' })
    } catch (error) {
      if (activeKey.current !== key) return
      scene?.setBodyPreview(null, '#ffffff')
      setPreview({ key, state: 'error', message: error instanceof Error ? error.message : String(error) })
    }
  }, [acceptable, sheet, current?.state, session, key, offset, effectiveSides, type, scene])

  useEffect(() => {
    if (!dragPreview) return
    setDragPreview(false)
    void apply()
  }, [dragPreview, apply])

  const reset = () => {
    activeKey.current = null
    scene?.setBodyPreview(null, '#ffffff')
    useExtendDialog.setState({ sides: [], picking: true })
    dragBase.current = null
    setDragPreview(false)
    setText('0')
    setPreview(null)
  }
  const commit = (stay: boolean) => {
    if (!ready || sheet === undefined || useReverse.getState().buildVersion !== buildVersion) return
    const id = useReverse.getState().addExtend({ sheet, offset, sides: [...effectiveSides], type, samples: EXTEND_SAMPLES })
    if (stay) {
      reset()
      setSheet(id)
    } else close()
  }

  const issue = boundaryError || current?.message
  const status = current?.state === 'waiting' ? 'Building preview…'
    : building ? 'Building surface…'
    : input && !input.visible ? 'Show this sheet in Objects to select its edges.'
    : !boundary ? 'Reading the sheet boundary…'
    : !boundary.length ? 'This sheet has no extendable boundary edges.'
    : effectiveSides.length ? `${effectiveSides.length} ${effectiveSides.length === 1 ? 'edge' : 'edges'} selected`
    : 'Click an edge in the viewport. Click again to remove it.'

  return (
    <form className="qs-dialog docked extend-surface-dialog" data-test="extend-dialog" aria-label="Extend Surface"
      onSubmit={event => { event.preventDefault(); if (ready) commit(false); else void apply() }}>
      <label className="extend-field">Sheet
        <select data-test="extend-sheet" value={sheet ?? ''} disabled={building}
          onChange={event => { reset(); setSheet(Number(event.target.value)) }}>
          {!input && <option value={sheet ?? ''} disabled>{building ? 'Building surface…' : 'Choose a sheet'}</option>}
          {sheets.map(body => <option key={body.id} value={body.id}>{body.name}</option>)}
        </select>
      </label>
      <label className="extend-field">Scope
        <select data-test="extend-scope" value={wholeBoundary ? 'whole' : 'picked'}
          onChange={event => useExtendDialog.setState({ wholeBoundary: event.target.value === 'whole' })}>
          <option value="picked">Selected edges</option>
          <option value="whole">Whole boundary</option>
        </select>
      </label>
      <label className="checkrow">
        <input type="checkbox" checked={picking} onChange={event => useExtendDialog.setState({ picking: event.target.checked })} />
        <span>Select edge chain</span>
      </label>
      <div className="qs-count" data-test="extend-selection" aria-live="polite">{status}</div>
      {gripVisible && <p className="qs-count">Drag the yellow arrow to set the offset.</p>}
      <label className="extend-field">Extend type
        <select data-test="extend-type" value={type} onChange={event => setType(event.target.value as ExtendType)}>
          {EXTEND_TYPES.map(mode => <option key={mode} value={mode}>{mode[0].toUpperCase() + mode.slice(1)}</option>)}
        </select>
      </label>
      <label className="extend-field">Offset
        <input type="number" min="0" step="any" data-test="extend-offset" aria-label={`Offset (${length.word()})`}
          value={text} onChange={event => setText(event.target.value)} />
        <span>{length.word()}</span>
      </label>
      {issue && <small role="alert">{issue}</small>}
      <div className="extend-actions">
        <button type="button" data-test="extend-reset" onClick={reset}>Reset</button>
        <button type="button" data-test="extend-apply" disabled={!acceptable || current?.state === 'waiting'} onClick={() => void apply()}>Apply</button>
      </div>
      <hr />
      <button type="button" data-test="extend-stay" disabled={!ready} onClick={() => commit(true)}>Create &amp; Stay</button>
      <footer>
        <button type="submit" data-test="extend-ok" disabled={!ready}>OK</button>
        <button type="button" data-test="extend-cancel" onClick={close}>Cancel</button>
      </footer>
    </form>
  )
}

