// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { calculateMultipleSections, sectionsMesh, type MultipleSectionResult, type SectionGuide } from '../app/multipleSections'
import { onScan } from '../app/scanEvents'
import { useLengthDraft } from '../app/useLengthDraft'
import { useLength } from '../app/useUnits'
import { pathStation } from '../core/elements/construct'
import { distToSegment2 } from '../core/flat/vec2'
import { canCutAlong, sectionFrameAlong, sectionRefAxis, type SectionPlaneRef, type SectionRef } from '../core/section/frame'
import { defaultMultipleSectionSettings as defaults, type MultipleSectionSettings } from '../core/section/multiple'
import { useMark } from '../state/markStore'
import { useStore } from '../state/store'
import type { SceneManager } from '../viewer/SceneManager'
import { MultipleSectionsOverlay } from '../viewer/multipleSectionsOverlay'
import { PlaneTile } from './PlaneTile'
import { useDialogDrag } from './useDialogDrag'
import './multiple-sections.css'

export { sectionOffsets } from '../core/section/multiple'

let rememberedCapture = defaults.cloudCapture
let rememberedPointCount = defaults.pointCount
let rememberedTolerance = defaults.tolerance

const validPointCount = (n: number) => Number.isInteger(n) && n >= 3 && n <= 500

const AXES = [
  { id: 'z', label: 'OXY' }, { id: 'x', label: 'OYZ' }, { id: 'y', label: 'OXZ' },
] as const
const RECONSTRUCTIONS = [
  ['none', 'None'], ['approximate', 'Approximate within'], ['points', 'Build with'], ['circle', 'Circle'],
] as const

type Props = {
  scene: SceneManager
  onClose: () => void
  guides: readonly SectionGuide[]
  commit: (results: readonly MultipleSectionResult[], ref: SectionPlaneRef | null) => number[]
}

function guideStroke(guide: SectionGuide): readonly number[] {
  if (guide.polyline) return guide.polyline
  if (guide.params[2] === 0) return guide.params.slice(3)
  try {
    const carrier = guide.params.slice(2)
    return Array.from({ length: 49 }, (_, i) => pathStation([100 * i / 48, 1, ...carrier]).point).flat()
  } catch { return [] }
}

function pickGuide(scene: SceneManager, guides: readonly SectionGuide[], x: number, y: number): SectionGuide | null {
  let best: SectionGuide | null = null
  let reach = 9
  for (const guide of guides) {
    const points = guideStroke(guide)
    let a: { x: number; y: number } | null = null
    for (let i = 0; i + 2 < points.length; i += 3) {
      const b = scene.screenPointOf([points[i], points[i + 1], points[i + 2]])
      if (a && b) {
        const distance = distToSegment2([x, y], [a.x, a.y], [b.x, b.y])
        if (distance < reach) { reach = distance; best = guide }
      }
      a = b
    }
  }
  return best
}

export function MultipleSections({ scene, guides, commit, onClose }: Props) {
  const len = useLength()
  const elements = useStore(s => s.elements)
  const marked = useMark(s => s.count)
  const [ref, setRef] = useState<SectionRef>('z')
  const [guided, setGuided] = useState(false)
  const [guide, setGuide] = useState<SectionGuide | null>(null)
  const [picking, setPicking] = useState(false)
  const [offset, setOffset, typedOffset] = useLengthDraft(defaults.offset)
  const [appliedOffset, applyOffset] = useState(defaults.offset)
  const [spacing, setSpacing, spacingMm] = useLengthDraft(defaults.spacing)
  const [capture, setCapture, captureMm] = useLengthDraft(rememberedCapture)
  const [cloudCapture, applyCapture] = useState(rememberedCapture)
  const [toleranceText, setTolerance, tolerance] = useLengthDraft(rememberedTolerance)
  const [pointCount, setPointCount] = useState(String(rememberedPointCount))
  const fitInputs = useRef({ pointCount, tolerance })
  fitInputs.current = { pointCount, tolerance }
  const [direction, setDirection] = useState(defaults.direction)
  const [selectionOnly, setSelectionOnly] = useState(marked > 0)
  const [closeCurves, setCloseCurves] = useState(false)
  const [reconstruction, setReconstruction] = useState(defaults.reconstruction)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const overlay = useRef<MultipleSectionsOverlay | null>(null)
  const callbacks = useRef({ onClose, commit, setOffset, len })
  callbacks.current = { onClose, commit, setOffset, len }
  const guidesRef = useRef(guides)
  guidesRef.current = guides
  const bounds = scene.layerHost().container.getBoundingClientRect()
  const drag = useDialogDrag({ left: Math.min(bounds.left + 12, Math.max(0, window.innerWidth - 310)), top: bounds.top + 8 })
  const axis = useMemo(() => sectionRefAxis(ref, elements, [0, 0, 0]), [ref, elements])
  const referenceElements = elements.filter(e => e.fit && canCutAlong(e.kind))
  const activeGuide = guided ? guide : null
  const throughSelection = selectionOnly && marked > 0
  const settings = useMemo<MultipleSectionSettings>(() => ({
    offset: appliedOffset, spacing: spacingMm, direction, throughSelection, closeCurves, cloudCapture,
    reconstruction, tolerance, pointCount: Number(pointCount),
  }), [appliedOffset, spacingMm, direction, throughSelection, closeCurves, cloudCapture, reconstruction, tolerance, pointCount])
  const requestKey = useMemo(() => ({ settings, axis, activeGuide, guided, marked: throughSelection ? marked : 0 }),
    [settings, axis, activeGuide, guided, throughSelection, marked])
  const [action, setAction] = useState<{ key: typeof requestKey; create: boolean; fitted: boolean } | null>(null)
  const requested = action?.key === requestKey ? action : null
  const validGeometry = axis !== null && (!guided || activeGuide !== null) && Number.isFinite(spacingMm) && spacingMm > 0 && Number.isFinite(cloudCapture) && cloudCapture > 0
  const validFits = reconstruction === 'approximate' ? Number.isFinite(tolerance) && tolerance > 0
    : reconstruction !== 'points' || validPointCount(Number(pointCount))
  const validOffset = offset.trim() !== '' && Number.isFinite(typedOffset)
  const validPlacement = validOffset && capture.trim() !== '' && Number.isFinite(captureMm) && captureMm > 0
  const pendingPlacement = validPlacement && (typedOffset !== appliedOffset || captureMm !== cloudCapture)

  useEffect(() => () => {
    const values = fitInputs.current
    const count = Number(values.pointCount)
    if (validPointCount(count)) rememberedPointCount = count
    if (Number.isFinite(values.tolerance) && values.tolerance > 0) rememberedTolerance = values.tolerance
  }, [])

  useEffect(() => {
    const layer = new MultipleSectionsOverlay(scene)
    overlay.current = layer
    const stop = onScan({ loaded: () => callbacks.current.onClose(), swapping: () => callbacks.current.onClose() })
    return () => { stop(); layer.dispose(); overlay.current = null }
  }, [scene])

  useEffect(() => {
    overlay.current?.setPickGuides(picking && guided ? guides.filter(g => g.showWhilePicking).map(guideStroke) : [])
  }, [guides, picking, guided])

  useEffect(() => {
    if (!picking || !guided) return
    const host = scene.layerHost()
    host.setCursor('crosshair')
    const remove = scene.addLayer({
      order: 1,
      click: (x, y) => {
        const hit = pickGuide(scene, guidesRef.current, x, y)
        if (hit) {
          setGuide(hit)
          setPicking(false)
          setMessage('')
        } else setMessage('Pick a visible guide curve.')
        return true
      },
      dispose: () => host.setCursor(''),
    })
    return remove
  }, [scene, picking, guided])

  useEffect(() => {
    let frame = axis && sectionFrameAlong(axis, appliedOffset)
    if (guided) {
      frame = null
      if (activeGuide) {
        try {
          const at = pathStation([appliedOffset, 0, ...activeGuide.params.slice(2)])
          frame = sectionFrameAlong({origin: at.point, dir: at.tangent}, 0)
        } catch { /* The entered station is outside the guide. */ }
      }
    }
    overlay.current?.setPlane(frame, appliedOffset, guided, next => {
      const { len, setOffset } = callbacks.current
      const display = Number(len.toDisplay(next).toFixed(6))
      applyOffset(len.fromDisplay(display))
      setOffset(String(display))
    })
  }, [axis, appliedOffset, guided, activeGuide])

  useEffect(() => {
    const controller = new AbortController()
    const layer = overlay.current
    setBusy(false)
    setMessage('')
    layer?.setResults([], false)
    if (!validGeometry || !axis) return
    const fitted = Boolean(requested?.fitted) || reconstruction === 'circle'
    const selectedSettings = fitted ? settings : { ...settings, reconstruction: 'none' as const }
    const run = async () => {
      setBusy(true)
      try {
        const mesh = sectionsMesh(scene, throughSelection)
        const result = await calculateMultipleSections(mesh, axis, selectedSettings, activeGuide?.params, controller.signal)
        if (controller.signal.aborted) return
        layer?.setResults(result, fitted && reconstruction !== 'none')
        if (!result.length) setMessage('No section crosses the scan at these settings.')
        else if (requested?.create) {
          const ids = callbacks.current.commit(result, guided ? null : ref)
          if (ids.length) callbacks.current.onClose()
          else setMessage('The sections could not be created.')
        }
      } catch (error) {
        if (!controller.signal.aborted) setMessage(error instanceof Error ? error.message : String(error))
      } finally { if (!controller.signal.aborted) setBusy(false) }
    }
    const timer = window.setTimeout(() => void run(), requested ? 0 : 35)
    return () => { window.clearTimeout(timer); controller.abort() }
  }, [scene, requestKey, requested, settings, axis, activeGuide, guided, ref, throughSelection, validGeometry, reconstruction])

  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopImmediatePropagation()
      callbacks.current.onClose()
    }
    window.addEventListener('keydown', escape, true)
    return () => window.removeEventListener('keydown', escape, true)
  }, [])

  const submit = (create: boolean) => setAction({ key: requestKey, create, fitted: !create || Boolean(requested?.fitted) || reconstruction === 'circle' })
  const applyPlacement = () => {
    if (!validPlacement) return
    applyOffset(typedOffset)
    applyCapture(captureMm)
    rememberedCapture = captureMm
  }
  const validAction = validGeometry && validFits && validPlacement && !pendingPlacement && !(requested?.create && busy)
  const unit = len.word()
  const sourceName = (kind: string, name: string) => kind === 'plane' ? 'Parallel to ' + name : 'Normal to ' + name

  return createPortal(<section role="dialog" aria-label="Multiple sections" className="qs-dialog multiple-sections" data-test="multiple-sections"
    aria-busy={busy} style={{ left: drag.position.left, top: drag.position.top, maxHeight: 'calc(100dvh - ' + drag.position.top + 'px - 6px)' }}>
    <header {...drag.handle}><b>Multiple sections</b><button type="button" className="qs-x" aria-label="Close Multiple sections" onClick={onClose}>×</button></header>
    <div className="ms-body">
      <div className="ms-tiles" role="group" aria-label="Starting plane">
        {AXES.map(a => <button key={a.id} type="button" disabled={guided} aria-pressed={ref === a.id} data-test={'sections-' + a.label} onClick={() => setRef(a.id)}>
          <PlaneTile axis={a.id} /><span>{a.label}</span>
        </button>)}
      </div>
      <select aria-label="Starting plane or axis" data-test="sections-parallel" disabled={guided} value={ref} onChange={e => {
        const value = e.target.value
        setRef(value === 'x' || value === 'y' || value === 'z' ? value : Number(value))
      }}>
        {AXES.map(a => <option key={a.id} value={a.id}>Parallel to {a.label}</option>)}
        {referenceElements.map(e => <option key={e.id} value={e.id}>{sourceName(e.kind, e.name)}</option>)}
      </select>
      <div className="ms-guided"><label><input type="checkbox" data-test="sections-guided" checked={guided} onChange={e => {
        setGuided(e.target.checked); setGuide(null); setPicking(e.target.checked)
      }} />Curve guided</label>
        {guided && <button type="button" data-test="sections-pick" aria-pressed={picking} title={guide?.label ?? 'Pick a guide curve in the viewport'} onClick={() => setPicking(!picking)}>Pick …</button>}
      </div>
      <div className="ms-fields">
        <div><label htmlFor="ms-offset">Offset</label><input id="ms-offset" type="number" step="any" data-test="sections-offset" value={offset}
          onChange={e => setOffset(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); applyPlacement() } }} /><span>{unit}</span>
          <button type="button" disabled={!pendingPlacement} data-test="sections-apply" onClick={applyPlacement}>Apply</button></div>
        <div><label htmlFor="ms-spacing">Spacing</label><input id="ms-spacing" type="number" step="any" min="0" data-test="sections-spacing" value={spacing} onChange={e => setSpacing(e.target.value)} /><span>{unit}</span></div>
        <div><label htmlFor="ms-direction">Direction</label><select id="ms-direction" value={direction} data-test="sections-direction" onChange={e => setDirection(e.target.value as MultipleSectionSettings['direction'])}>
          <option value="both">Both</option><option value="positive">Forward</option><option value="negative">Backward</option>
        </select></div>
        <div><label htmlFor="ms-cloud">Cloud Capture</label><input id="ms-cloud" type="number" min="0" step="any" value={capture} data-test="sections-cloud" onChange={e => setCapture(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); applyPlacement() } }} /><span>{unit}</span></div>
      </div>
      <div className="ms-checks">
        <label><input type="checkbox" disabled={!marked} checked={throughSelection} data-test="sections-selection" onChange={e => setSelectionOnly(e.target.checked)} />Through selection only</label>
        <label><input type="checkbox" checked={closeCurves} data-test="sections-close-curves" onChange={e => setCloseCurves(e.target.checked)} />Close section curves</label>
      </div>
      <fieldset className="ms-reconstruction"><legend>Reconstructed Freeform curves</legend>
        {RECONSTRUCTIONS.map(([id, label]) => <div className="ms-fit" key={id}>
          <label><input type="radio" name="section-reconstruction" data-test={'sections-' + id} checked={reconstruction === id} onChange={() => setReconstruction(id)} />{label}</label>
          {id === 'approximate' && <><input aria-label="Approximation tolerance" type="number" step="any" data-test="sections-tolerance" disabled={reconstruction !== id}
            value={toleranceText} onChange={e => setTolerance(e.target.value)} /><span>{unit}</span></>}
          {id === 'points' && <><input aria-label="Fit point count" type="number" min="3" max="500" data-test="sections-point-count" disabled={reconstruction !== id}
            value={pointCount} onChange={e => setPointCount(e.target.value)} /><span>points</span></>}
        </div>)}
      </fieldset>
      <button className="ms-preview" type="button" data-test="sections-preview" disabled={!validAction} onClick={() => submit(false)}>Preview</button>
      {message && <p role="status" className="ms-message">{message}</p>}
      <footer><button type="button" data-test="sections-create" disabled={!validAction} onClick={() => submit(true)}>Create</button>
        <button type="button" data-test="sections-close" onClick={onClose}>Close</button></footer>
    </div>
  </section>, document.body)
}
