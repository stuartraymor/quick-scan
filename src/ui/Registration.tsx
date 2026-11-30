// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { BufferAttribute, BufferGeometry } from 'three'
import { absoluteOrientation } from '../core/deviation/absoluteOrientation'
import { rigidApply, type Rigid } from '../core/deviation/rigid'
import { combineRegistrationMeshes, type FineRegistrationInput, type fineRegistration } from '../core/deviation/registration'
import { lengthInputText } from '../core/units'
import type { Vec3 } from '../core/types'
import type { RegistrationMesh, RegistrationTarget } from '../plugins/api'
import { useLength } from '../app/useUnits'
import { usePrefs } from '../state/prefsStore'
import { useStore } from '../state/store'
import { PickScene, type PickMarker } from '../viewer/PickScene'
import { schemeById } from '../viewer/navSchemes'
import { sceneTheme } from '../viewer/viewThemes'
import { FitButton } from './FitButton'
import './registration.css'

export type RegistrationMode = 'points' | 'fine'
type Side = 'scan' | 'reference'
type Pick = { point: Vec3; side: Side }
type Visibility = 'both' | Side
type Result = PickResult | ReturnType<typeof fineRegistration>
type PickResult = { transform: Rigid; rms: number }
type TargetOption = { id: string; name: string; targets: readonly RegistrationTarget[] }

function meshGeometry(mesh: RegistrationMesh): BufferGeometry {
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(mesh.positions, 3))
  g.setIndex(new BufferAttribute(mesh.indices, 1))
  g.computeVertexNormals()
  return g
}

function RegistrationView({ scan, target, transform, visibility, markers, onPick }: {
  scan: BufferGeometry
  target: BufferGeometry
  transform: Rigid | null
  visibility: Visibility
  markers: PickMarker[]
  onPick: (point: Vec3, side: Side) => void
}) {
  const root = useRef<HTMLDivElement>(null)
  const scene = useRef<PickScene | null>(null)
  const pick = useRef(onPick)
  pick.current = onPick
  const dark = usePrefs(s => s.dark)
  const theme = useStore(s => s.viewTheme)
  const nav = useStore(s => s.navScheme)
  useEffect(() => {
    const view = new PickScene(root.current!, scan, sceneTheme(useStore.getState().viewTheme, usePrefs.getState().dark), undefined, target)
    view.onPick = (point, side) => pick.current(point, side)
    scene.current = view
    return () => { view.dispose(); scene.current = null }
  }, [scan, target])
  useEffect(() => { scene.current?.setViewTheme(sceneTheme(theme, dark)) }, [dark, theme, scan, target])
  useEffect(() => { scene.current?.setNavScheme(schemeById(nav)) }, [nav, scan, target])
  useEffect(() => {
    scene.current?.setRegistrationView(transform, visibility)
    scene.current?.setMarkers(markers)
  }, [transform, visibility, markers, scan, target])
  return <div className="registration-view" data-test="registration-view" ref={root}>
    <FitButton onFit={() => scene.current?.fitToView()} />
  </div>
}

export function Registration({ mode, source, scan, targets, selectedVertices, apply, close }: {
  mode: RegistrationMode
  source: string
  scan: BufferGeometry
  targets: readonly RegistrationTarget[]
  selectedVertices?: Uint32Array
  apply: (transform: Rigid) => Promise<boolean>
  close: () => void
}) {
  const meshes = targets.filter(t => t.kind === 'mesh')
  const options: TargetOption[] = [
    ...(mode === 'fine' && meshes.length ? [{ id: 'visible-meshes', name: 'All other visible meshes', targets: meshes }] : []),
    ...targets.map(t => ({ id: t.id, name: t.name, targets: [t] })),
  ]
  const [selected, setSelected] = useState(options.find(t => t.targets[0]?.kind === 'cad')?.id ?? options[0]?.id ?? '')
  const target = options.find(option => option.id === selected) ?? options[0]
  const [applying, setApplying] = useState(false)
  const cancel = useRef(close)
  cancel.current = close
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopImmediatePropagation()
      if (!applying) cancel.current()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [applying])
  const active = useRef(target)
  active.current = target
  return <div className="registration" role="dialog" aria-modal="true" aria-label={mode === 'points' ? 'Align by points' : 'Fine alignment'}>
    {target ? <RegistrationRun key={target.id} {...{ mode, source, scan, target, selectedVertices, applying, setApplying, apply, close }}
      targetCurrent={() => {
        const latest = active.current
        return latest?.id === target.id && latest.targets.length === target.targets.length &&
          latest.targets.every((next, i) => next.id === target.targets[i].id && next.version === target.targets[i].version)
      }}
      choose={<select aria-label="Registration reference" value={target.id} disabled={applying} onChange={e => setSelected(e.target.value)}>
        {options.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
      </select>} /> : <div className="registration-controls panel">
      <p>Show a reference mesh or CAD body.</p>
      <button onClick={close}>Close</button>
    </div>}
  </div>
}

function RegistrationRun({ mode, source, scan, target, selectedVertices, targetCurrent, choose, applying, setApplying, apply, close }: {
  mode: RegistrationMode
  source: string
  scan: BufferGeometry
  target: TargetOption
  selectedVertices?: Uint32Array
  targetCurrent: () => boolean
  choose: React.ReactNode
  applying: boolean
  setApplying: (value: boolean) => void
  apply: (transform: Rigid) => Promise<boolean>
  close: () => void
}) {
  const len = useLength()
  const [tolerance, setTolerance] = useState(() => lengthInputText(3, len.units))
  const [geometry, setGeometry] = useState<BufferGeometry | null>(null)
  const targetData = useRef<RegistrationMesh | null>(null)
  const worker = useRef<Worker | null>(null)
  const [picks, setPicks] = useState<Pick[]>([])
  const [coordinateText, setCoordinateText] = useState('')
  const [visibility, setVisibility] = useState<Visibility>('both')
  const [result, setResult] = useState<Result | null>(null)
  const [error, setError] = useState('')
  const [running, setRunning] = useState(false)
  const opened = useRef({ target, targetCurrent })
  const sourcePose = useRef(useStore.getState().appliedAlignment)
  const inputsCurrent = () => {
    if (sourcePose.current !== useStore.getState().appliedAlignment || !opened.current.targetCurrent()) {
      setError('The scan or reference changed. Reopen alignment to load the current geometry.')
      return false
    }
    return true
  }
  useEffect(() => {
    let cancelled = false
    let loaded: BufferGeometry | null = null
    Promise.all(opened.current.target.targets.map(t => t.read())).then(values => {
      if (cancelled) return
      targetData.current = combineRegistrationMeshes(values.flat())
      loaded = meshGeometry(targetData.current)
      setGeometry(loaded)
    }).catch(e => { if (!cancelled) setError(e instanceof Error ? e.message : String(e)) })
    return () => {
      cancelled = true
      worker.current?.terminate()
      loaded?.dispose()
    }
  }, [])
  const scanPoints = useMemo(() => picks.filter(p => p.side === 'scan').map(p => p.point), [picks])
  const referencePoints = useMemo(() => picks.filter(p => p.side === 'reference').map(p => p.point), [picks])
  const solved = useMemo(() => {
    if (scanPoints.length < 3 || scanPoints.length !== referencePoints.length) return null
    const fit = absoluteOrientation(scanPoints, referencePoints)
    const reverse = absoluteOrientation(referencePoints, scanPoints)
    return fit && reverse && Math.min(fit.conditioning, reverse.conditioning) > 1e-6 ? fit : null
  }, [scanPoints, referencePoints])
  const markers = useMemo(() => {
    const moved = new Float64Array(3)
    return (['scan', 'reference'] as const).flatMap(side => {
      if (visibility !== 'both' && visibility !== side) return []
      const points = side === 'scan' ? scanPoints : referencePoints
      return points.map((point, i) => {
        if (side === 'scan' && result) {
          rigidApply(result.transform, ...point, moved)
          point = [moved[0], moved[1], moved[2]]
        }
        return { point, label: String(i + 1), color: side === 'scan' ? '#eb9b38' : '#4ab5ed' }
      })
    })
  }, [scanPoints, referencePoints, result, visibility])
  const distance = len.fromDisplay(Number(tolerance))
  function loadPointPairs() {
    const rows = coordinateText.trim().split(/\r?\n/).filter(line => line.trim())
    const input: Pick[] = []
    for (const [index, row] of rows.entries()) {
      const fields = row.split(',').map(value => value.trim())
      const coordinates = fields.map(value => len.fromDisplay(Number(value)))
      if (fields.length !== 6 || fields.some(value => !value) || !coordinates.every(Number.isFinite)) {
        setError(`Row ${index + 1} needs six comma-separated coordinates.`)
        return
      }
      input.push({ side: 'scan', point: [coordinates[0], coordinates[1], coordinates[2]] })
      input.push({ side: 'reference', point: [coordinates[3], coordinates[4], coordinates[5]] })
    }
    if (rows.length < 3) {
      setError('Enter at least three point pairs.')
      return
    }
    setError('')
    setPicks(input)
  }
  function preview(event: FormEvent) {
    event.preventDefault()
    if (running || applying || result || !targetData.current) return
    setError('')
    if (!inputsCurrent()) return
    setVisibility('both')
    if (mode === 'points') {
      if (solved) setResult(solved)
      return
    }
    if (!Number.isFinite(distance) || distance <= 0) return
    const positions = scan.getAttribute('position')
    const scanPoints = selectedVertices?.length
      ? new Float32Array(selectedVertices.length * 3)
      : Float32Array.from(positions.array)
    if (selectedVertices?.length) {
      selectedVertices.forEach((vertex, i) => {
        scanPoints[i * 3] = positions.getX(vertex)
        scanPoints[i * 3 + 1] = positions.getY(vertex)
        scanPoints[i * 3 + 2] = positions.getZ(vertex)
      })
    }
    const target = { positions: targetData.current.positions.slice(), indices: targetData.current.indices.slice() }
    const input: FineRegistrationInput = { scan: scanPoints, target, tolerance: distance }
    const next = new Worker(new URL('../core/deviation/registrationWorker.ts', import.meta.url), { type: 'module' })
    worker.current = next
    setRunning(true)
    const finish = () => { next.terminate(); worker.current = null; setRunning(false) }
    next.onmessage = ({ data }) => { finish(); if (data.error) setError(data.error); else setResult(data.result) }
    next.onerror = e => { finish(); setError(e.message || 'Fine alignment failed.') }
    next.postMessage(input, [scanPoints.buffer, target.positions.buffer, target.indices.buffer])
  }
  async function commit() {
    if (!result || applying) return
    if (!inputsCurrent()) return
    setApplying(true)
    try {
      if (await apply(result.transform)) close()
      else setError('Could not apply the alignment.')
    } finally { setApplying(false) }
  }
  const pointMode = mode === 'points'
  return <>
    {geometry && <RegistrationView {...{ scan, visibility, markers }} target={geometry} transform={result?.transform ?? null}
      onPick={(point, side) => {
        if (pointMode && !result && !applying) setPicks(p => [...p, { point, side }])
      }} />}
    <form className="registration-controls panel" data-test="registration-panel" onSubmit={preview}>
      <h3>{pointMode ? 'Align by points' : 'Fine alignment'}</h3>
      <label>Scan <strong>{source}</strong></label>
      <label>Reference {choose}</label>
      {pointMode ? <>
        <p>Pick three or more corresponding points in the same order on each object.</p>
        <div className="registration-counts" aria-live="polite">
          <span>Scan <b>{scanPoints.length}</b></span>
          <span>Reference <b>{referencePoints.length}</b></span>
        </div>
        <label>Show <select aria-label="Visible registration objects" value={visibility} onChange={e => setVisibility(e.target.value as Visibility)}>
          <option value="both">Both objects</option><option value="scan">Scan only</option><option value="reference">Reference only</option>
        </select></label>
        <div className="registration-actions">
          <button type="button" disabled={!picks.length || Boolean(result)} onClick={() => setPicks(p => p.slice(0, -1))}>Remove last</button>
          <button type="button" disabled={!picks.length || Boolean(result)} onClick={() => setPicks([])}>Clear points</button>
        </div>
        <details className="registration-point-list">
          <summary>Enter point pairs</summary>
          <p>One pair per row in {len.word()}, with scan X, Y, Z followed by reference X, Y, Z.</p>
          <textarea aria-label="Point pair coordinates" spellCheck={false} rows={4} value={coordinateText}
            disabled={Boolean(result) || applying} onChange={event => setCoordinateText(event.target.value)} />
          <button type="button" onClick={loadPointPairs} disabled={!coordinateText.trim() || Boolean(result) || applying}>
            Use point pairs
          </button>
        </details>
      </> : <>
        <label>Search tolerance
          <input aria-label="Search tolerance" inputMode="decimal" type="text" value={tolerance} disabled={running || applying || Boolean(result)}
            onChange={e => setTolerance(e.target.value)} /> {len.word()}
        </label>
        {!!selectedVertices?.length && <p>Using the selected scan area ({selectedVertices.length.toLocaleString()} vertices).</p>}
      </>}
      <div className="registration-message" role="status">{error ||
        (running ? 'Fitting the scan to the reference…' : !geometry ? 'Loading reference…' :
          result ? `RMS ${len.fmt(result.rms, 4)}${'matched' in result ? ` · ${result.matched.toLocaleString()} of ${result.sampled.toLocaleString()} samples matched` : ''}` :
          scanPoints.length >= 3 && scanPoints.length === referencePoints.length && !solved ? 'Spread the points away from a line on both objects.' : '')}</div>
      <div className="registration-actions">
        {result ? <button type="button" disabled={applying} onClick={() => setResult(null)}>Reset preview</button> :
          <button type="submit" disabled={running || !geometry || (pointMode ? !solved : !Number.isFinite(distance) || distance <= 0)}>Preview</button>}
        <button type="button" disabled={!result || applying} onClick={() => void commit()}>Apply</button>
        <button type="button" disabled={applying} onClick={close}>Cancel</button>
      </div>
    </form>
  </>
}
