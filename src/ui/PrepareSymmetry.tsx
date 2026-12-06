// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useState } from 'react'
import { Vector3 } from 'three'
import { BASE_PLANES } from '../core/basePlanes'
import type { SeedPlane, SymmetryAnalysis } from '../core/symmetry'
import { useStore } from '../state/store'
import { useLength } from '../app/useUnits'

type Pointer = { x: number; y: number }
type Preview = {
  analyze: (plane: SeedPlane) => Promise<SymmetryAnalysis>
  draw: (plane: SeedPlane | null, reading?: SymmetryAnalysis & { tolerance: number }) => void
  through: (a: Pointer, b: Pointer) => SeedPlane | null
}
const ROTATION_AXES = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)]

function SymmetryNumber({ label, value, disabled, onCommit }: {
  label: string; value: number; disabled: boolean; onCommit: (value: number) => void
}) {
  return <input aria-label={label} type="number" step="any" disabled={disabled} key={value} defaultValue={value}
    onBlur={event => {
      const n = event.target.valueAsNumber
      if (Number.isFinite(n) && n !== value) onCommit(n)
      else event.target.value = String(value)
    }}
    onKeyDown={event => {
      if (event.key !== 'Enter') return
      event.preventDefault()
      event.stopPropagation()
      event.currentTarget.blur()
    }} />
}

export function PrepareSymmetry({ rebuild, preview }: { rebuild: (plane?: SeedPlane) => Promise<void>; preview: Preview }) {
  const fit = useStore(s => s.draft?.fit)
  const working = useStore(s => s.draft?.status === 'fitting')
  const center = useStore(s => s.modelCenter)
  const [base, setBase] = useState<number | null>(null)
  const [angles, setAngles] = useState([0, 0, 0])
  const [strength, setStrength] = useState(100)
  const [interactive, setInteractive] = useState(false)
  const [analysis, setAnalysis] = useState(false)
  const [reading, setReading] = useState<SymmetryAnalysis | null>(null)
  const [error, setError] = useState('')
  const [tolerance, setTolerance] = useState(0.05)
  const [pendingTolerance, setPendingTolerance] = useState<string | null>(null)
  const units = useLength()

  const changePlane = ({ normal, point }: SeedPlane) => {
    useStore.getState().setDraftParams([...normal, ...point])
  }
  const plane = fit?.kind === 'plane' ? { normal: fit.normal, point: fit.center } : null
  const current = plane ?? { normal: BASE_PLANES[base ?? 0].normal, point: center }
  const normal = new Vector3(...current.normal)
  const offset = new Vector3(...current.point).sub(new Vector3(...center)).dot(normal)

  useEffect(() => {
    setReading(null)
    setError('')
    const shown = fit?.kind === 'plane' ? { normal: fit.normal, point: fit.center } : null
    preview.draw(shown)
    let active = true
    const timer = shown && analysis && !working ? window.setTimeout(() => {
      void preview.analyze(shown).then(result => {
        if (!active) return
        setReading(result)
        preview.draw(shown, { ...result, tolerance })
      }, issue => {
        if (active) setError(issue instanceof Error ? issue.message : String(issue))
      })
    }, 80) : undefined
    return () => {
      active = false
      window.clearTimeout(timer)
      preview.draw(null)
    }
  }, [preview, fit, analysis, tolerance, working])

  useEffect(() => {
    if (!interactive || working) return
    const stage = document.querySelector<HTMLElement>('.viewport')
    if (!stage) return
    let start: Pointer | null = null
    const down = (event: PointerEvent) => {
      if (event.button !== 0 || event.target !== stage.querySelector('canvas')) return
      event.stopImmediatePropagation()
      stage.setPointerCapture(event.pointerId)
      start = { x: event.clientX, y: event.clientY }
    }
    const move = (event: PointerEvent) => {
      if (!start) return
      event.stopImmediatePropagation()
      const next = preview.through(start, { x: event.clientX, y: event.clientY })
      if (next) {
        if (strength !== 100) {
          next.point = new Vector3(...center).lerp(new Vector3(...next.point), strength / 100).toArray()
        }
        changePlane(next)
      }
    }
    const finish = (event: PointerEvent) => {
      move(event)
      if (!start) return
      start = null
      if (stage.hasPointerCapture(event.pointerId)) stage.releasePointerCapture(event.pointerId)
      setInteractive(false)
    }
    const cancel = () => { start = null; setInteractive(false) }
    stage.addEventListener('pointerdown', down, true)
    stage.addEventListener('pointermove', move, true)
    stage.addEventListener('pointerup', finish, true)
    stage.addEventListener('pointercancel', cancel, true)
    return () => {
      stage.removeEventListener('pointerdown', down, true)
      stage.removeEventListener('pointermove', move, true)
      stage.removeEventListener('pointerup', finish, true)
      stage.removeEventListener('pointercancel', cancel, true)
    }
  }, [interactive, working, preview, strength, center])

  const limit = pendingTolerance === null ? tolerance : units.fromDisplay(Number(pendingTolerance))
  const within = reading?.distances.reduce((count, value) => count + Number(value <= tolerance), 0)
  return <div className="scan-symmetry" data-test="prepare-symmetry">
    <div className="scan-planes">{BASE_PLANES.map((p, i) =>
      <button key={p.id} aria-pressed={i === base} disabled={working} onClick={() => {
        setBase(i)
        setAngles([0, 0, 0])
        useStore.getState().setDraftSeed(p.id)
        changePlane({ normal: p.normal, point: center })
      }}>O{p.name.slice(0, 2)}</button>)}</div>
    <button aria-pressed={interactive} disabled={working} onClick={() => setInteractive(!interactive)}>Define Interactive</button>
    {interactive && <span>Drag along the symmetry line in the viewport.</span>}
    <label>Drag Strength<input aria-label="Drag Strength" type="range" min="1" max="100" value={strength} onChange={e => setStrength(+e.target.value)} /></label>
    <span>Rotation</span>
    {angles.map((v, i) => <label key={i} className="scan-axis">
      <span>{'XYZ'[i]}</span>
      <SymmetryNumber label={`Rotation ${'XYZ'[i]}`} value={v} disabled={working} onCommit={angle => {
        setAngles(previous => previous.map((value, j) => i === j ? angle : value))
        changePlane({ normal: normal.applyAxisAngle(ROTATION_AXES[i], (angle - v) * Math.PI / 180).toArray(), point: current.point })
      }} />deg
    </label>)}
    <label className="scan-axis">Offset<SymmetryNumber label="Offset" value={Number(units.toDisplay(offset).toFixed(5))} disabled={working} onCommit={v => {
      const point = new Vector3(...current.point).addScaledVector(normal, units.fromDisplay(v) - offset)
      changePlane({ normal: current.normal, point: point.toArray() })
    }} />{units.word()}</label>
    <button data-test="rebuild-symmetry" disabled={working} onClick={() => { setAngles([0, 0, 0]); void rebuild(plane ?? undefined) }}>Rebuild</button>
    <div className="scan-sym-analysis">
      <label><input type="checkbox" data-test="analyze-symmetry" checked={analysis} disabled={!plane || working} onChange={e => setAnalysis(e.target.checked)} />Analysis</label>
      <input aria-label="Analysis tolerance" type="number" min="0" step="any" disabled={!analysis} value={pendingTolerance ?? Number(units.toDisplay(tolerance).toFixed(6))} onChange={e => setPendingTolerance(e.target.value)} />{units.word()}
      <button data-test="apply-symmetry-tolerance" disabled={!analysis || working || pendingTolerance === '' || !Number.isFinite(limit) || limit < 0} onClick={() => {
        setTolerance(limit)
        setPendingTolerance(null)
      }}>Apply</button>
    </div>
    {reading && <output data-test="symmetry-analysis-result">RMS {units.fmt(reading.rms, 4)} · {within} of {reading.distances.length} within tolerance</output>}
    {error && <output>{error}</output>}
  </div>
}
