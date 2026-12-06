// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useMemo, useRef, useState } from 'react'
import type { PluginHost } from '../../../src/plugins/api'
import { useShell } from '../../../src/state/shellStore'
import { useStore } from '../../../src/state/store'
import { useLength } from '../../../src/app/useUnits'
import { lengthInputText } from '../../../src/core/units'
import { COMPARE_CHORD_MM } from '../core/compare'
import { reverseSession } from './reSession'
import { reEditorOpen, useReverse } from '../state/reStore'
import './cad-compare.css'

export function useCadCompare(host: PluginHost) {
  const [requested, setRequested] = useState(false)
  const [values, setValues] = useState<Float32Array | null>(null)
  const [error, setError] = useState('')
  const [tolerance, setTolerance] = useState(0.1)
  const len = useLength()
  const [draft, setDraft] = useState('')
  useEffect(() => setDraft(lengthInputText(tolerance, len.units)), [tolerance, len.units])
  const reverse = useShell(s => s.workspace === 'reverse')
  const editing = useReverse(reEditorOpen)
  const building = useReverse(s => s.building)
  const version = useReverse(s => s.bodiesVersion)
  const ids = useReverse(s => s.bodies.filter(b => b.visible).map(b => b.id).join(','))
  const file = useStore(s => s.fileName)
  const alignment = useStore(s => s.appliedAlignment)
  const busy = useStore(s => s.busy)
  const active = requested && reverse && !editing && !!file && !busy
  const rgb = useRef<Uint8Array | null>(null)
  useEffect(() => { if (!active) setRequested(false) }, [active])
  useEffect(() => {
    if (!active) return
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') setRequested(false) }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [active])
  useEffect(() => {
    setValues(null)
    setError('')
    if (!active || building) return
    const client = reverseSession()?.client()
    const positions = host.sceneRef.current?.scanPositions()?.slice()
    if (!client || !positions || !ids) {
      setError('Show a CAD surface or solid and its scan to compare them.')
      return
    }
    let cancelled = false
    let worker: Worker | undefined
    client.referenceMeshes(ids.split(',').map(Number), COMPARE_CHORD_MM, true).then(meshes => {
      if (cancelled) return
      worker = new Worker(new URL('../core/cadCompareWorker.ts', import.meta.url), { type: 'module' })
      worker.onmessage = ({ data }: MessageEvent<Float32Array>) => { if (!cancelled) setValues(data); worker?.terminate() }
      worker.onerror = e => { if (!cancelled) setError(e.message || 'Could not measure the scan.'); worker?.terminate() }
      worker.postMessage({ meshes, positions }, [positions.buffer])
    }).catch(e => { if (!cancelled) setError(String(e)) })
    return () => { cancelled = true; worker?.terminate() }
  }, [active, building, ids, version, file, alignment, host.sceneRef])
  const field = useMemo(() => {
    if (!active || !values) return null
    const reach = 5 * tolerance
    const colors = new Uint8Array(3 * values.length)
    let within = 0, measured = 0, sumAbs = 0, maxAbs = 0
    for (let i = 0; i < values.length; i++) {
      const d = values[i], a = Math.abs(d), j = 3 * i
      if (a <= reach) { measured++; sumAbs += a; maxAbs = Math.max(maxAbs, a) }
      if (a <= tolerance) { colors[j + 1] = 232; within++; continue }
      if (!(a <= reach)) { colors.fill(76, j, j + 3); continue }
      const mid = Math.round(255 * (reach - a) / (reach - tolerance))
      colors[j + (d > 0 ? 0 : 2)] = 255
      colors[j + 1] = mid
    }
    return { values, rgb, colors, within, measured, meanAbs: measured ? sumAbs / measured : 0, maxAbs, scale: { low: -reach, high: reach, validMin: -reach, validMax: reach, bands: null } }
  }, [active, values, tolerance])
  const apply = len.fromDisplay(Number(draft))
  const panel = <section className="panel" data-test="cad-compare-panel">
    <h3>Discrete (fast)</h3>
    <label>Tolerance (+/−) <input aria-label="Compare tolerance" type="text" inputMode="decimal" value={draft} onChange={e => setDraft(e.target.value)} /> {len.word()}</label>
    <button disabled={!Number.isFinite(apply) || apply <= 0 || apply === tolerance} onClick={() => setTolerance(apply)}>Apply</button>
    <p>{error || (field ? field.within.toLocaleString() + ' / ' + field.values.length.toLocaleString() + ' points in tolerance' : 'Measuring scan against visible surfaces and solids…')}</p>
    {field && field.measured > 0 && <p data-test="cad-compare-deviations">
      Mean absolute deviation {len.fmt(field.meanAbs, 4)} · Maximum {len.fmt(field.maxAbs, 4)}
      <br />{field.measured.toLocaleString()} scan points within {len.fmt(5 * tolerance, 3)}
    </p>}
    <button data-command-close onClick={() => setRequested(false)}>Close</button>
  </section>
  const legend = field && <div className="cad-compare-scale" data-test="cad-compare-scale">{[5,1,-1,-5].map(k => <span key={k}>{len.fmt(k*tolerance, 3)}</span>)}</div>
  return { active, field, legend, panel, open: () => setRequested(true) }
}
