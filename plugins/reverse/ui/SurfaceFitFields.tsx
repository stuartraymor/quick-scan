// SPDX-License-Identifier: AGPL-3.0-only
// The fit controls of a freeform Fit Surface, in the order and words of
// QUICKSURFACE 8.0.128's edit dialog (read live, 2026-11-09): Method; U, the
// lock that ties V to it, and Auto…; Degree with Max degree; Expand by;
// Surface smoothness; Surface orientation; "Fit with the new parameters";
// Control Net. As there, a change waits for the button — the surface is not
// fitted again at every keystroke — and the button is dimmed until something
// has changed.

import { useEffect, useState } from 'react'
import { useLength } from '../../../src/app/useUnits'
import type { SurfaceFitParams, SurfaceOrientation } from '../core/features'
import { MAX_DEGREE, NET_MAX, NET_MIN } from '../core/surfaceFit'
import { useControlNet } from '../state/controlNetStore'
import { type FeatureDraft, useReverse } from '../state/reStore'
import { Num } from './featureFields'

type SurfaceDraft = Extract<FeatureDraft, { kind: 'surface' }>

/** The orientations as QUICKSURFACE's list words them. */
export const ORIENTATIONS: { value: SurfaceOrientation; label: string }[] = [
  { value: 'bounds', label: 'Selection bounds' },
  { value: 'axis', label: 'Axis aligned' },
  { value: 'oxy', label: 'OXY' },
  { value: 'oyz', label: 'OYZ' },
  { value: 'oxz', label: 'OXZ' },
]

/** QUICKSURFACE's Auto… box opens on this target tolerance, mm. */
export const AUTO_TOLERANCE_MM = 0.1

/** A net size typed in: the number is taken when the box is left or Enter is pressed, not at every digit (typing 10 passes through 1). */
function NetBox({ testId, title, value, disabled, onCommit }: { testId: string; title: string; value: number; disabled?: boolean; onCommit: (n: number) => void }) {
  const [text, setText] = useState(String(value))
  useEffect(() => setText(String(value)), [value])
  const take = () => {
    const n = Math.round(Number(text))
    if (!Number.isFinite(n) || n <= 0) return setText(String(value))
    const taken = Math.max(NET_MIN, Math.min(NET_MAX, n))
    setText(String(taken))
    if (taken !== value) onCommit(taken)
  }
  return (
    <input
      type="number"
      data-test={testId}
      title={title}
      min={NET_MIN}
      max={NET_MAX}
      style={{ width: 52 }}
      value={text}
      disabled={disabled}
      onChange={(e) => setText(e.target.value)}
      onBlur={take}
      onKeyDown={(e) => {
        if (e.key === 'Enter') take()
      }}
    />
  )
}

export function SurfaceFitFields({ d, set }: { d: SurfaceDraft; set: (patch: Partial<FeatureDraft>) => void }) {
  const len = useLength()
  const preview = useReverse((s) => s.preview)
  const controlNetOn = useControlNet((s) => s.on)
  const strength = useControlNet((s) => s.strength)
  const frame = useControlNet((s) => s.frame)
  const [pending, setPending] = useState<SurfaceFitParams | null>(null)
  const [degreeDisplay, setDegreeDisplay] = useState<number | null>(null)
  const [locked, setLocked] = useState(true)
  const [autoOpen, setAutoOpen] = useState(false)
  const [tolerance, setTolerance] = useState(AUTO_TOLERANCE_MM)
  // Another feature in the box starts from its own numbers.
  useEffect(() => {
    setPending(null)
    setDegreeDisplay(null)
    setAutoOpen(false)
  }, [d.featureId])

  const fit = pending ?? d.fit
  const edit = (patch: Partial<SurfaceFitParams>) => setPending({ ...fit, ...patch })
  const changed = pending !== null && JSON.stringify(pending) !== JSON.stringify(d.fit)
  const fitted = preview.status === 'ok' ? preview.surface?.net : undefined
  const net = fit.net ?? fitted ?? { u: 5, v: 5 }
  // Native holds the last displayed degree while net edits wait for Apply.
  // Turning Max degree off explicitly selects cubic; turning it on keeps
  // that manual display until the new surface has been requested.
  const appliedNet = d.fit.net ?? fitted ?? { u: 5, v: 5 }
  const appliedDegree = d.fit.maxDegree ? Math.max(1, Math.min(MAX_DEGREE, Math.min(appliedNet.u, appliedNet.v) - 1)) : Math.round(d.fit.degree)
  const degree = degreeDisplay ?? appliedDegree
  const setNet = (u: number, v: number) => edit({ net: { u: Math.max(NET_MIN, Math.min(NET_MAX, u)), v: Math.max(NET_MIN, Math.min(NET_MAX, v)) }, tolerance: undefined })
  const apply = (next: SurfaceFitParams) => {
    set({ fit: next, ...(next.expandPct !== d.fit.expandPct ? { useShapeExpansion: false } : {}) })
    setPending(null)
    setDegreeDisplay(null)
  }

  return (
    <>
      <label className="field">
        <span>Method</span>
        {/* Picking a method, even the one already there, puts U and V back to 10, as QUICKSURFACE does. */}
        <select data-test="surface-method" value={fit.method ?? 'refined'} onChange={(e) => edit({ method: e.target.value as 'simple' | 'refined', net: { u: 10, v: 10 }, tolerance: undefined })}>
          <option value="simple">Simple</option>
          <option value="refined">Refined</option>
        </select>
      </label>
      <div className="netrow" style={{ display: 'flex', alignItems: 'center', gap: 6, margin: '4px 0' }}>
        <span>U</span>
        <NetBox testId="surface-net-u" title="Control points across the region's long side, 3 to 20" value={net.u} onCommit={(u) => setNet(u, locked ? u : net.v)} />
        <button
          className="chip"
          data-test="surface-net-lock"
          aria-pressed={locked}
          title={locked ? 'V follows U — click to set them apart' : 'U and V are set apart — click to keep V equal to U'}
          onClick={() => {
            setLocked(!locked)
            if (!locked) setNet(net.u, net.u)
          }}
        >
          {locked ? '🔒' : '🔓'}
        </button>
        <span>V</span>
        <NetBox testId="surface-net-v" title="Control points across the short side, 3 to 20" value={net.v} disabled={locked} onCommit={(v) => setNet(net.u, v)} />
        <button data-test="surface-auto-open" title="Find the smallest net that fits within a target tolerance" onClick={() => setAutoOpen(true)}>
          Auto ...
        </button>
      </div>
      {autoOpen && (
        <div data-test="surface-auto-box" role="group" aria-label="Automatically find the best U and V">
          <span>Automatically find the best U and V</span>
          <Num label="Target tolerance" testId="surface-auto-tolerance" kind="length" value={tolerance} onCommit={(v) => setTolerance(Math.max(0.001, Math.abs(v)))} hint="The smallest net whose worst point stands within this of the surface" />
          <span className="unitfield">
            <button
              data-test="surface-auto-ok"
              onClick={() => {
                setAutoOpen(false)
                apply({ ...fit, net: null, tolerance })
              }}
            >
              OK
            </button>
            <button data-test="surface-auto-cancel" onClick={() => setAutoOpen(false)}>
              Cancel
            </button>
          </span>
        </div>
      )}
      {d.fit.tolerance !== undefined && preview.status === 'ok' && preview.surface && (
        <p data-test="surface-tolerance-result" role="status">
          {preview.surface.max <= d.fit.tolerance ? 'Target met' : 'Target exceeded'} · maximum deviation {len.fmt(preview.surface.max, 4)} · target {len.fmt(d.fit.tolerance, 4)}
        </p>
      )}
      <div className="surface-degree-row" data-test="surface-degree-row">
        {fit.maxDegree ? (
          <label className="field">
            <span>Degree</span>
            <span className="unitfield"><input data-test="surface-degree" value={degree} disabled readOnly /></span>
          </label>
        ) : (
          <Num label="Degree" unit="" testId="surface-degree" value={degree} onCommit={(v) => { const next = Math.max(1, Math.min(MAX_DEGREE, Math.round(Math.abs(v)))); setDegreeDisplay(next); edit({ degree: next }) }} />
        )}
        <label className="checkrow">
          <input type="checkbox" data-test="surface-max-degree" checked={fit.maxDegree === true} onChange={(e) => { if (e.target.checked) edit({ maxDegree: true }); else { setDegreeDisplay(3); edit({ maxDegree: false, degree: 3 }) } }} />
          <span>Max degree</span>
        </label>
      </div>
      <Num label="Expand by" unit="" testId="surface-expand" value={fit.expandPct} onCommit={(v) => edit({ expandPct: Math.min(200, Math.max(0, Math.abs(v))) })} hint="How far past the region the surface reaches, as a share of its extent — it has to meet its neighbours for the trim" />
      {fit.smoothingLevel === undefined ? (
        <>
          <Num label="Surface smoothness" unit="" testId="surface-smooth" value={fit.smoothness} onCommit={(v) => edit({ smoothness: Math.max(0, Math.abs(v)) })} hint="The smoothing weight saved with this surface" />
          <button type="button" data-test="surface-use-smoothing-levels" onClick={() => edit({ smoothingLevel: 0 })}>Use smoothing levels</button>
        </>
      ) : (
        <label className="field">
          <span>Surface smoothness</span>
          <input type="range" data-test="surface-smooth-level" aria-label="Surface smoothness" min={0} max={5} step={1} value={fit.smoothingLevel} onChange={e => edit({ smoothingLevel: Number(e.target.value) })} />
        </label>
      )}
      <label className="field">
        <span>Surface orientation</span>
        <select data-test="surface-orientation" value={fit.orientation ?? 'bounds'} onChange={(e) => edit({ orientation: e.target.value as SurfaceOrientation })}>
          {ORIENTATIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
      <button className="block" data-test="surface-fit-apply" disabled={!changed} onClick={() => pending && apply(pending)}>
        Fit with the new parameters
      </button>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
      <label className="checkrow" title="Draw the surface's control net over the part: its poles joined row by row and column by column. The surface is the B-spline of these poles.">
        <input type="checkbox" data-test="surface-control-net" checked={controlNetOn} onChange={(e) => useControlNet.getState().set(e.target.checked)} />
        <span>Control Net</span>
      </label>
      {controlNetOn && <select style={{ width: 165 }} data-test="surface-pole-frame" aria-label="Control pole frame" value={frame} onChange={e => {
          const value=e.target.value
          if(value==='World' || value==='Screen' || value==='Local') useControlNet.getState().setFrame(value)
        }}>
          <option>World</option><option>Screen</option><option>Local</option>
        </select>}
      </div>
      {controlNetOn && <label className="field">
        <span>Strength</span>
        <span className="unitfield">
          <input type="range" data-test="surface-pole-strength" aria-label="Control pole strength" min={0} max={100} value={strength} onChange={e => useControlNet.getState().setStrength(Number(e.target.value))} />
          <output>{strength}%</output>
        </span>
      </label>}
    </>
  )
}
