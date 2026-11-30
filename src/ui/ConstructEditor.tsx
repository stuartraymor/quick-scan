// SPDX-License-Identifier: AGPL-3.0-only
import { useState, type ReactNode } from 'react'
import { useLength } from '../app/useUnits'
import { creationMethod, pathStation, rotateDirection } from '../core/elements/construct'
import type { ElementKind, Vec3 } from '../core/types'
import { addScaled, dot, normalize, scale } from '../core/vec'
import { dimensionRefsOf } from '../state/sectionModel'
import { blockedRefs, useStore, type Draft } from '../state/store'
import { ExtendFields } from './ExtendFields'
import { NameField, providersFor } from './RefSelect'
import './construct-editor.css'

const WORLD: Vec3[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]
const AXES = ['X', 'Y', 'Z']
const PLANE_MODES = [['plane-midplane', 'Middle Plane'], ['plane-perpendicular', 'Perpendicular to'], ['plane-primitives', 'From primitives'], ['plane-three-points', 'Three Points']]
const POINT_MODES = [['point-line-middle', 'Line Middle Point'], ['point-line-plane', 'From primitives'], ['point-midpoint', 'Midpoint of two points']]

function ConstructNumber({ label, value, onChange, testId, disabled }: {
  label: string; value: number; onChange: (value: number) => void; testId?: string; disabled?: boolean
}) {
  const [raw, setRaw] = useState<string | null>(null)
  return <input type="text" inputMode="decimal" autoComplete="off" aria-label={label} data-test={testId} disabled={disabled}
    value={raw ?? (Number.isFinite(value) ? String(value) : '')}
    onBlur={() => setRaw(null)}
    onChange={e => {
      const text = e.target.value
      setRaw(text)
      const value = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(text.trim()) ? Number(text) : NaN
      onChange(Number.isFinite(value) ? value : NaN)
    }} />
}

export function constructTitle(kind: ElementKind, method: string): string {
  if (method === 'plane-path') return 'Plane along path'
  if (method === 'plane-sketch-line') return 'Plane through sketch line'
  if (method === 'plane-symmetry') return 'Symmetry Plane'
  if (method.includes('-from-')) return creationMethod(kind, method).label
  return kind === 'line' ? 'Reference Line' : kind === 'point' ? 'Reference Point' : kind[0].toUpperCase() + kind.slice(1)
}

export function ConstructEditor({ draft, onConfirm, onCancel }: { draft: Draft; onConfirm: (stay?: boolean) => void; onCancel: () => void }) {
  const elements = useStore(s => s.elements)
  const sections = useStore(s => s.sections)
  const scan = useStore(s => s.fileName)
  const len = useLength()
  const [rotationAxis, setRotationAxis] = useState(2)
  const [rotationStep, setRotationStep] = useState(1)
  const method = creationMethod(draft.kind, draft.method)
  const { kind, params } = draft
  const store = useStore.getState()
  const pool = dimensionRefsOf(elements, sections)
  const blocked = blockedRefs(draft.editId, elements)
  const path = method.id === 'plane-path'
  const through = method.id === 'plane-sketch-line'
  const relative = Boolean(params[1])
  const curveReady = params.length >= (path ? 9 : 10)
  const pending = draft.pathOffset
  const setPending = (value?: number) =>
    useStore.setState(s => s.draft ? { draft: { ...s.draft, pathOffset: value } } : {})
  const pathLength = path && curveReady ? validPathLength(params) : null
  const pathOffsetValid = pending === undefined ||
    (Number.isFinite(pending) && pending >= 0 && pending <= (relative ? 100 : pathLength ?? 0))
  const draftReady = draft.status === 'ready' && pathOffsetValid
  const sourceCarrier = method.id.includes('-from-')

  const input = (i: number, label?: string, isLength = method.params[i]?.unit === 'mm', disabled = false) => {
    const p = method.params[i]
    const value = params[i]
    return <ConstructNumber testId={`draft-param-${p?.key ?? i}`} label={label ?? p?.label ?? 'Value'} disabled={disabled}
      value={isLength && Number.isFinite(value) ? Number(len.toDisplay(value).toFixed(8)) : value}
      onChange={v => store.setDraftParam(i, isLength ? len.fromDisplay(v) : v)} />
  }
  const row = (label: string, children: ReactNode, key?: string) => <div key={key} className="construct-row"><span>{label}</span><div>{children}</div></div>
  const vector = (label: string, first: number) => row(label, <div className="construct-vector">
    {AXES.map((axis, i) => <span key={axis}>{input(first + i, `${label} ${axis}`)}</span>)}
  </div>)
  const scalar = (i: number, label: string, unit?: string) => row(label, <div className="construct-scalar">{input(i, label)}{unit && <span>{unit}</span>}</div>)
  const group = (label: string, active: boolean, choose: string, children?: ReactNode) => <fieldset className="construct-group">
    <legend><label><input type="radio" name={`construct-${kind}`} checked={active} onChange={() => store.setDraftMethod(choose)} />{label}</label></legend>
    {active && children}
  </fieldset>
  const modeSelect = (modes: string[][]) => <select aria-label="Construction method" data-test="draft-method" value={method.id} onChange={e => store.setDraftMethod(e.target.value)}>
    {modes.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
  </select>
  const optionsFor = (i: number) => {
    const slot = method.slots[i]
    return providersFor(slot.also ? [slot.role, slot.also] : [slot.role], pool, blocked, slot.kinds)
  }
  const slots = () => method.slots.map((slot, i) => row(slot.label, <div className="construct-pick">
    <select aria-label={slot.label} data-test={`draft-ref-${i}`} value={draft.refs[i] ?? ''} onChange={e => store.setDraftRef(i, e.target.value === '' ? null : Number(e.target.value))}>
      <option value="">Select…</option>
      {optionsFor(i).map(ref => <option key={ref.id} value={ref.id} disabled={draft.refs.includes(ref.id) && draft.refs[i] !== ref.id}>{ref.name}</option>)}
    </select>
    <button type="button" data-test={`construct-pick-${i}`} aria-pressed={draft.pickSlot === i} onClick={() => draft.pickSlot === i ? store.cancelDraftPick() : store.beginDraftPick(i)}>Pick …</button>
  </div>, slot.label))
  const armCoordinates = (start: number, label: string) => <button type="button" className="construct-pick-coordinates"
    disabled={!scan} aria-pressed={draft.pickCoordinates === start} onClick={() => useStore.setState(s => s.draft ? {
      draft: { ...s.draft, pickCoordinates: s.draft.pickCoordinates === start ? undefined : start },
    } : {})}>{draft.pickCoordinates === start ? 'Click the scan …' : label}</button>
  const writeDirection = (first: number, next: Vec3) => {
    const p = [...params]
    p.splice(first, 3, ...next)
    store.setDraftParams(p)
  }
  const align = (first: number) => {
    const dir = params.slice(first, first + 3) as Vec3
    const index = [0, 1, 2].sort((a, b) => Math.abs(dir[b]) - Math.abs(dir[a]))[0]
    writeDirection(first, scale(WORLD[index], dir[index] < 0 ? -1 : 1))
  }
  const directionControls = (first: number, rotate: boolean, snap = true) => <>
    {snap && row('', <button type="button" disabled={!params.slice(first, first + 3).every(Number.isFinite)} onClick={() => align(first)}>Align to closest axis</button>)}
    {rotate && row('Rotate around', <div className="construct-rotation">
      <select aria-label="Rotation axis" value={rotationAxis} onChange={e => setRotationAxis(Number(e.target.value))}>
        {AXES.map((axis, i) => <option key={axis} value={i}>{axis} Axis</option>)}
      </select>
      <div className="construct-rotate-step">
        <ConstructNumber label="Rotation step in degrees" value={rotationStep} onChange={setRotationStep} />
        <span>°</span>
        {[-1, 1].map(sign => <button type="button" key={sign} disabled={!Number.isFinite(rotationStep) || !params.slice(first, first + 3).every(Number.isFinite)}
          aria-label={sign < 0 ? 'Rotate back' : 'Rotate forward'}
          onClick={() => writeDirection(first, rotateDirection(params.slice(first, first + 3) as Vec3, WORLD[rotationAxis], sign * rotationStep))}>{sign < 0 ? '‹‹' : '››'}</button>)}
      </div>
    </div>)}
  </>
  const solid = (i: number) => <label className="construct-solid"><input type="checkbox" checked={!!params[i]} onChange={e => store.setDraftParam(i, Number(e.target.checked))} />Solid</label>

  const typedPlane = () => {
    const normal = params.slice(0, 3) as Vec3
    const unit = normalize(normal)
    const point = params.slice(3, 6) as Vec3
    const offset = unit && dot(unit, point)
    return <>
      {row('Coordinate plane', <div className="construct-vector">
        {['XY', 'XZ', 'YZ'].map((name, i) => <button key={name} type="button" onClick={() => writeDirection(0, WORLD[2 - i])}>{name}</button>)}
      </div>)}
      {row('', armCoordinates(-1, 'Define interactive'))}
      {vector('Normal', 0)}
      {directionControls(0, false)}
      {row('Offset from origin', <div className="construct-scalar">
        <ConstructNumber label="Offset from origin" disabled={!unit || !normal.every(Number.isFinite)}
          value={offset === null ? NaN : Number(len.toDisplay(offset).toFixed(8))}
          onChange={v => {
            if (!unit) return
            const value = len.fromDisplay(v)
            const current = point.every(Number.isFinite) ? point : [0, 0, 0] as Vec3
            store.setDraftParams([...normal, ...(Number.isFinite(value) ? addScaled(current, unit, value - dot(unit, current)) : [NaN, NaN, NaN]), ...params.slice(6)])
          }} /><span>{len.word()}</span>
      </div>)}
      {directionControls(0, true, false)}
      {row('', <button type="button" aria-pressed={Boolean(params[6])} onClick={() => store.setDraftParams([...params.slice(0, 6), Number(!params[6])])}>Align to world axis</button>)}
    </>
  }
  const fromSketchCurve = () => {
    const choiceIndex = draft.sourceChoices?.findIndex(choice => choice.label === draft.note) ?? -1
    const value = pending ?? params[0]
    return <>
      <div className="construct-source-prompt">
        <span>{curveReady ? (path ? 'Adjust the position or create the plane' : 'Set the rotation or create the plane')
          : path ? 'Pick a curve to create a plane' : 'Select a line from a 2D sketch'}</span>
        <button type="button" data-test="construct-pick-source" aria-pressed={!!draft.pickSource}
          onClick={() => useStore.setState(s => s.draft ? { draft: { ...s.draft, pickSource: !s.draft.pickSource } } : {})}>Pick …</button>
      </div>
      {draft.sourceChoices?.length ? row(path ? 'Path curve' : 'Sketch line', <select aria-label={path ? 'Path curve' : 'Sketch line'} data-test="construct-source"
        value={choiceIndex < 0 ? '' : String(choiceIndex)} onChange={e => {
          const choice = draft.sourceChoices?.[Number(e.target.value)]
          if (!choice) return
          store.setDraftParams([...(path ? [0, Number(relative)] : [params[0]]), ...choice.params], choice.label)
          useStore.setState(s => s.draft ? { draft: { ...s.draft, pickSource: false, pathOffset: undefined } } : {})
        }}><option value="" disabled>Choose from sketches …</option>{draft.sourceChoices.map((choice, i) => <option key={i} value={i}>{choice.label}</option>)}</select>) : null}
      {path ? <>
        {row('Offset', <div className="construct-path-offset">
          <ConstructNumber label="Offset" testId="draft-param-station" disabled={!pathLength}
            value={relative || !Number.isFinite(value) ? value : Number(len.toDisplay(value).toFixed(8))}
            onChange={v => setPending(relative ? v : len.fromDisplay(v))} />
          <span>{relative ? '%' : len.word()}</span>
          <button type="button" data-test="construct-apply-offset" disabled={pending === undefined || !pathOffsetValid || !pathLength} onClick={() => {
            store.setDraftParams([pending!, ...params.slice(1)], draft.note)
            setPending()
          }}>Apply</button>
        </div>)}
        {row('Offset mode', <select aria-label="Offset mode" value={relative ? 'relative' : 'absolute'} onChange={e => {
          const toRelative = e.target.value === 'relative'
          const convert = (offset: number) => pathLength === null ? offset : toRelative ? 100 * offset / pathLength : offset * pathLength / 100
          store.setDraftParams([convert(params[0]), Number(toRelative), ...params.slice(2)], draft.note)
          if (pending !== undefined) setPending(convert(pending))
        }}><option value="relative">Relative</option><option value="absolute">Absolute</option></select>)}
        {!pathOffsetValid && <p role="status" className="construct-status">Enter an offset within the selected path.</p>}
      </> : row('Rotation', <div className="construct-scalar">{input(0, 'Rotation', false, !curveReady)}<span>°</span></div>)}
    </>
  }

  const planeControls = () => {
    if (path || through) return fromSketchCurve()
    if (sourceCarrier) return <>{vector('Normal', 0)}{vector('Point', 3)}</>
    const built = PLANE_MODES.some(([id]) => id === method.id)
    return <>
      {group('Constructed', built, 'plane-midplane', <>{modeSelect(PLANE_MODES)}{built && slots()}</>)}
      {group('From another plane', method.id === 'plane-relative', 'plane-relative',
        method.id === 'plane-relative' && <>{slots()}{scalar(0, 'Tilt', '°')}{scalar(1, 'Rotate', '°')}{scalar(2, 'Offset', len.word())}</>)}
      {group('Type In', !built && method.id !== 'plane-relative', 'plane-typed',
        !built && method.id !== 'plane-relative' && typedPlane())}
    </>
  }

  const roundControls = () => {
    const cylinder = kind === 'cylinder'
    const sphere = kind === 'sphere'
    const coincident = method.id.endsWith('-coincident')
    const typedMethod = `${kind}-typed`
    const relatedMethod = `${kind}-coincident`
    const typed = sphere ? <>{vector('Centre', 0)}{scalar(3, 'Diameter', len.word())}</> : <>
      {vector('Base point', 0)}{vector('Direction', 3)}
      {directionControls(3, cylinder)}
      {cylinder ? scalar(6, 'Diameter', len.word()) : <>{scalar(6, 'Semi-angle', '°')}{scalar(7, 'Offset', len.word())}{scalar(8, 'Length', len.word())}</>}
    </>
    return <>
      {!sphere && <div className="construct-round-header">{solid(cylinder ? (coincident ? 2 : 8) : 9)}
        {cylinder && scalar(coincident ? 1 : 7, 'Length', len.word())}</div>}
      {sourceCarrier ? typed : group('Type In', !coincident, typedMethod, typed)}
      {!sourceCarrier && (cylinder || sphere) && group(cylinder ? 'From another cylinder / cone' : 'From another sphere',
        coincident, relatedMethod, coincident && <>{slots()}{scalar(0, 'New diameter', len.word())}</>)}
    </>
  }

  const referenceControls = () => {
    if (kind === 'point') {
      const built = POINT_MODES.some(([id]) => id === method.id)
      return <>
        {group('Type In', method.id === 'point-typed', 'point-typed', <>{vector('Coordinates', 0)}{row('', armCoordinates(0, 'Pick …'))}</>)}
        {group('Constructed', built, 'point-line-middle', <>{modeSelect(POINT_MODES)}{built && slots()}</>)}
        {group('Three planes', method.id === 'point-three-planes', 'point-three-planes', method.id === 'point-three-planes' && slots())}
      </>
    }
    const built = method.id === 'line-primitives' || method.id === 'line-two-points'
    const average = method.id === 'line-average'
    return <>
      {draft.fit?.kind === 'line' && row('Length', <output>{len.fmt(draft.fit.length, 4)}</output>)}
      {group('Type In', method.id === 'line-typed', 'line-typed', <>
        {vector('Start point', 0)}{row('', armCoordinates(0, 'Pick from scan …'))}
        {vector('End point', 3)}{row('', armCoordinates(3, 'Pick from scan …'))}
      </>)}
      {group('Constructed', built, 'line-primitives', <>{modeSelect([['line-primitives', 'From primitives'], ['line-two-points', 'Through two points']])}{built && slots()}</>)}
      {group('From other primitives (average line)', average, 'line-average', average && <>
        <div className="construct-average">{optionsFor(0).map(ref => <label key={ref.id}><input type="checkbox" checked={draft.refs.includes(ref.id)} onChange={e => {
          const current = draft.refs.filter((id): id is number => id !== null)
          store.setDraftRefs(e.target.checked ? [...current, ref.id] : current.filter(id => id !== ref.id))
        }} />{ref.name}</label>)}</div>
        <button type="button" onClick={() => store.setDraftRefs([])}>Reset</button>
      </>)}
    </>
  }

  const canStay = draft.editId === undefined && ['plane', 'line', 'point'].includes(kind) && method.id !== 'plane-sketch-line' && !sourceCarrier
  return <div className="construct-editor" data-test="construct-editor">
    {draft.editId !== undefined && <NameField testId="draft-name" value={draft.name ?? ''} onChange={store.setDraftName} />}
    {kind === 'plane' ? planeControls() : kind === 'line' || kind === 'point' ? referenceControls() : roundControls()}
    {draft.note && <p className="construct-status">{draft.note}</p>}
    {draft.message && <p role="status" className="construct-status">{draft.message}</p>}
    {draft.fit?.kind === 'plane' && <details className="construct-extent"><summary>Plane size</summary><ExtendFields fit={draft.fit} /></details>}
    {kind === 'plane' && !sourceCarrier && method.id !== 'plane-path' && method.id !== 'plane-sketch-line' && <label className="construct-solid">
      <input type="checkbox" checked={!!draft.lockOnCreate} onChange={e => {
        const lockOnCreate = e.target.checked
        useStore.setState(s => s.draft ? { draft: { ...s.draft, lockOnCreate } } : {})
      }} />Lock
    </label>}
    <div className="construct-footer">
      {canStay && <button type="button" disabled={!draftReady} data-test="construct-create-stay" onClick={() => onConfirm(true)}>Create &amp; Stay</button>}
      <div><button type="button" className="primary" data-test="create-element" disabled={!draftReady} onClick={() => onConfirm(false)}>{method.id === 'plane-path' ? 'Create' : 'OK'}</button>
        <button type="button" data-test="cancel-construct" onClick={onCancel}>Cancel</button></div>
    </div>
  </div>
}

function validPathLength(params: number[]): number | null {
  try { return pathStation([0, 1, ...params.slice(2)]).length }
  catch { return null }
}
