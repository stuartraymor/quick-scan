// SPDX-License-Identifier: AGPL-3.0-only
// The box every feature kind past the extrude and the revolve is made and
// edited in: one case per kind — its picks, its numbers, what it does to
// the bodies — with the footer the kinds share. Lengths are shown in the
// display units; what the draft holds is millimetres.

import { objectBodies } from '../state/reFeatureHelpers'
import { useTrimDisplay, resetTrimDisplay, type TrimView } from '../state/trimDisplay'
import { useLength } from '../../../src/app/useUnits'
import { round3 } from '../../../src/core/round'
import { WORLD_AXES } from '../../../src/core/section/frame'
import type { Vec3 } from '../../../src/core/types'
import { useStore } from '../../../src/state/store'
import { Icon } from '../../../src/ui/icons'
import { InfoDot } from '../../../src/ui/InfoDot'
import { INTERACTIVE_SURFACE_FIT } from '../core/surfaceFit'
import { fittedSheetsToTrim, trimFittedSheets } from '../app/startSurfaceFit'
import { RadiusStations } from './RadiusStations'
import { emptyRoundGroups, roundRoles } from '../core/roundInputs'
import { SurfaceSelection } from './SurfaceSelection'
import { RefPicker } from '../../../src/ui/RefPicker'
import { NameField } from '../../../src/ui/RefSelect'
import { type Relation, relationsFor, relationWords } from '../core/autoConstrain'
import { type AxisRef, type ChamferMode, constrainRefs, type SketchFeature, type SplitKeep, type ThickenSide, type TrimTool } from '../core/features'
import { INSERT_SIZES, insertHole, insertSize } from '../core/inserts'
import { snapFitKind } from '../core/snapFace'
import { symmetryPlaneRef } from '../core/symmetryPlane'
import { chamferRadius, faceAgainstThread, maxThreadOffset, minorDiameter, sizeForFace, sizeOf, THREAD_STANDARDS, threadDepth, threadDesignation, threadName, threadProblem, threadSizes, threadsPerInch, type ThreadStandard } from '../core/thread'
import { describeEdgeIn, describeFaceIn } from '../core/topo'
import { DEFAULT_SPLIT_TOLERANCE_MM, manualTrimCanCommit, trimToleranceSource } from '../state/reDrafts'
import { DEFAULT_WALL_MM, type FeatureDraft, type FeatureDraftKind, featureDraftReady, filletModeSwitch, historyEditOf, snapDraftOf, snapPlanOf, trimToleranceFor, useReverse } from '../state/reStore'
import { AnalysisRow, ClearPicks, Num, OpFields, PreviewLine, StepFileKey, XyzField } from './featureFields'
import { fileSize } from './featureReading'
import { lenBare, lenShort } from './reLength'
import { PlaneSelect } from './PlaneSelect'
import { SurfaceFitFields } from './SurfaceFitFields'
import { SweepFields } from './SweepFields'
import { NetworkFields } from './NetworkEditor'
import { useFinishingInput, setFinishingFieldError } from '../state/finishingInput'
import { FinishingAnalysis } from './FinishingAnalysis'
import { useEffect, useState, type ReactElement } from 'react'

/** The box of a feature on a body, or of a body from an element: one
 *  component for the eight kinds, since each is a body, a pick or a
 *  reference, and a number — with the ghost, the map and the grips the
 *  extrude has. */
export function FeatureEditor() {
  const d = useReverse((s) => s.featureDraft)
  const trimCount = useReverse(s => fittedSheetsToTrim(s).length)
  const building = useReverse(s => s.building)
  const bodies = useReverse((s) => s.bodies)
  const features = useReverse((s) => s.features)
  const preview = useReverse((s) => s.preview)
  const results = useReverse((s) => s.results)
  const display = useTrimDisplay()
  const scanLoaded = useStore(s => !!s.fileName)
  const elements = useStore((s) => s.elements)
  const sections = useStore((s) => s.sections)
  const len = useLength()
  const re = useReverse
  const errors = useFinishingInput(s => s.errors)
  const invalidSize = Object.keys(errors).length > 0
  const gripField = useReverse(s => s.gripField)
  useEffect(() => {
    if (!gripField) setFinishingFieldError('grip', null)
    return () => setFinishingFieldError('grip', null)
  }, [gripField, d?.kind, len.units])
  const [appliedDraft, setAppliedDraft] = useState<FeatureDraft | null>(null)
  const [pending, setPending] = useState<{ draft: FeatureDraft; stay: boolean } | null>(null)
  useEffect(() => {
    if (!pending) return
    if (invalidSize) { setPending(null); return }
    const current = re.getState()
    if (pending.draft === current.featureDraft && current.preview.status === 'building') return
    setPending(null)
    if (pending.draft === current.featureDraft && !current.building && current.preview.status === 'ok' && !current.preview.failure &&
        (current.preview.closed || current.bodies.some(b => 'body' in pending.draft && b.id === pending.draft.body && b.surface))) {
      current.commitFeature(pending.stay ? 'nextFillet' : undefined)
    }
  }, [pending, d, preview, building, re, invalidSize])
  if (!d) return null
  /** A length as a row reads it, to the hundredth of a millimetre. */
  const mm = (v: number) => lenShort(v, len.units)
  /** A length to the micrometre, without its unit — a diameter after Ø. */
  const bare3 = (v: number) => lenBare(v, len.units, 3)
  const describeFace = describeFaceIn(len.units)
  const describeEdge = describeEdgeIn(len.units)
  const set = (patch: Partial<FeatureDraft>) => re.getState().setFeatureDraft(patch)
  const ready = featureDraftReady(d)
  const betweenFits = d.kind === 'surface' && !d.region.length && !!d.createdSheets?.length
  const offerTrim = betweenFits && trimCount >= 2
  const edgeTool = d.kind === 'fillet' || d.kind === 'chamfer'
  const edgePreviewReady = !edgeTool || (preview.status === 'ok' && !preview.failure && (preview.closed || bodies.some(b => b.id === d.body && b.surface)))
  // Tools that work a solid's wall, opened on a surface body: said in the
  // box at once, with the way on, in place of a build that refuses (1.4.0).
  const onSurface = 'body' in d && d.body !== null && !!bodies.find((b) => b.id === d.body)?.surface
  const needsSolid = onSurface && (d.kind === 'shell' || d.kind === 'hole' || d.kind === 'thread' || d.kind === 'draft' || d.kind === 'moveFace')
  const canCommit = !needsSolid && ready && edgePreviewReady && (d.kind !== 'surface' || (preview.status === 'ok' && !!preview.surface)) && (d.kind !== 'trim' || (preview.status === 'ok' && !!preview.trim && manualTrimCanCommit(d)))
  const canRequest = (!edgeTool || !invalidSize) && (canCommit || (edgeTool && ready && preview.status === 'building'))
  const confirm = (stay = false) => {
    if (edgeTool && Object.keys(useFinishingInput.getState().errors).length) return
    if (edgeTool && re.getState().preview.status === 'building') setPending({ draft: d, stay })
    else re.getState().commitFeature(stay ? 'nextFillet' : undefined)
  }
  const title: Record<FeatureDraftKind, string> = { network: 'Patch network', import: 'Import CAD', moveBody: 'Move body', offsetBody: 'Offset body', draft: 'Draft', moveFace: 'Move face', deleteFace: 'Delete face', duplicateFace: 'Duplicate face', shell: 'Shell', fillet: 'Fillet', chamfer: 'Chamfer', hole: 'Hole', thread: 'Thread', extract: 'Extract', cutPlane: 'Cut by plane', mirror: 'Mirror', boolean: 'Combine bodies', sheet: 'Sheet', split: 'Split', loft: 'Loft', sweep: 'Sweep', thicken: 'Thicken', pattern: 'Pattern', surface: 'Fit surface', trim: 'Trim' }
  const sketches = features.filter((f): f is SketchFeature => f.kind === 'sketch')
  const testKind = d.kind === 'cutPlane' ? 'cut-plane' : d.kind === 'moveFace' ? 'move-face' : d.kind === 'deleteFace' ? 'delete-face' : d.kind === 'offsetBody' ? 'offset-body' : d.kind === 'moveBody' ? 'move-body' : d.kind
  const bodySelect = (value: number | null, onChange: (id: number | null) => void, label = 'Body', testId = `${testKind}-body`) => (
    <label className="field">
      <span>{label}</span>
      <select data-test={testId} value={value ?? ''} onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}>
        <option value="">Select…</option>
        {bodies.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
          </option>
        ))}
      </select>
    </label>
  )
  const hintAxis = (key: string | null, options: { key: string; label: string; ref: AxisRef }[], chosen: string) => {
    const o = (key ? options.find((x) => x.key === key) : undefined) ?? options.find((x) => x.key === chosen)
    re.getState().setHint(o ? { kind: 'axis', ref: o.ref, sketchId: null, name: o.label } : null)
  }
  /** The mirror back on the symmetry plane the search found, after another
   *  plane was tried. */
  const takeSymmetryPlane = () => {
    const now = re.getState().featureDraft
    if (!now || now.kind !== 'mirror' || now.symmetry.status !== 'found') return
    const plane = symmetryPlaneRef(now.symmetry.plane)
    if (plane) set({ plane })
  }
  /** The found plane made a Measure element — the symmetry-plane method's
   *  own, with the search's numbers as its parameters, so it re-opens there
   *  as if it had been searched for there — and the mirror moved onto it. */
  const keepSymmetryPlane = () => {
    const now = re.getState().featureDraft
    if (!now || now.kind !== 'mirror' || now.symmetry.status !== 'found') return
    const r = now.symmetry.plane
    const store = useStore.getState()
    store.startDraft('plane')
    store.setDraftMethod('plane-symmetry')
    store.setDraftParams([...r.normal, ...r.point, r.rms, r.matched, r.sampled], `The mirror image fits the scan to σ ${len.fmt(r.rms, 4)}, found for a Mirror in Reverse engineer.`)
    const id = useStore.getState().commitDraft()
    if (id === null) {
      useStore.getState().cancelDraft()
      useStore.getState().setError('The symmetry plane could not be made an element.')
      return
    }
    const name = useStore.getState().elements.find((e) => e.id === id)?.name ?? 'Symmetry plane'
    set({ plane: { kind: 'plane', id }, symmetry: { status: 'element', name } })
  }
  let fields: ReactElement
  /** A moved face that goes into the history: no ghost from the kernel,
   *  no feature added — the box says what is edited instead. */
  let planned = false
  // A snapped face followed by a draft: previewed as a ghost of where the
  // face will lie, as a planned move is, not as one feature's build.
  let leaning = false
  switch (d.kind) {
    case 'shell':
      fields = (
        <>
          {bodySelect(d.body, (body) => set({ body, faces: [] }))}
          <div className="field">
            <span>Open</span>
            <span className="picked" data-test="shell-faces">
              {d.faces.length === 0 ? 'None — a closed hollow body. Click faces of the body to take them away' : `${d.faces.length} face${d.faces.length === 1 ? '' : 's'} picked`}
              {d.faces.length > 0 && <ClearPicks kind={d.kind} />}
            </span>
          </div>
          <Num label="Wall" testId="shell-thickness" slot="thickness" value={d.thickness} nominal="length" onCommit={(v) => set({ thickness: Math.abs(v), thicknessFrom: 'typed' })} hint="The wall left after the inside is taken away, inward from every face that stays. The arrow on the opened face drags it." />
          <p className="hint" data-test="shell-source">
            {d.thicknessFrom === 'map' ? 'The wall is the Thickness map’s mean over the part.' : d.thicknessFrom === 'default' ? `No Thickness map measured — ${mm(DEFAULT_WALL_MM)} to start; measure the part in Wall thickness for its own.` : 'Wall as typed.'}
          </p>
        </>
      )
      break
    case 'fillet':
    case 'chamfer': {
      // A fillet at a varying radius lists its edges, each with the radius
      // at its start and at its end.
      const varying = d.kind === 'fillet' && d.mode === 'variable'
      const rows = d.kind === 'fillet' ? (d.variable ?? []) : []
      const faceRound = d.kind === 'fillet' && d.mode === 'faceRound'
      const picked = varying ? rows.length : d.edges.length
      const setRadii = (i: number, radius: [number, number]) => set({ variable: rows.map((v, j) => (j === i ? { ...v, radius } : v)) })
      const modes = [
        ['constant', 'Constant radius fillet', 'fillet'],
        ['variable', 'Variable radius fillet', 'variableFillet'],
        ['faceRound', 'Face round fillet', 'faceRoundFillet'],
        ['chamfer', 'Chamfer', 'chamfer'],
      ] as const
      const activeMode = d.kind === 'chamfer' ? 'chamfer' : d.mode
      const choices = modes.filter(([mode]) => d.featureId === undefined || (mode === 'chamfer') === (d.kind === 'chamfer'))
      const chooseMode = (mode: typeof modes[number][0]) => {
        if (mode === activeMode) return
        if (d.kind === 'fillet' && mode !== 'chamfer') set(filletModeSwitch(d, mode))
        else if (d.featureId === undefined) {
          const edges = d.kind === 'fillet' && d.mode === 'variable' ? (d.variable ?? []).map(v => v.edge) : d.edges
          re.getState().startFeature(mode === 'chamfer' ? 'chamfer' : 'fillet')
          const next = re.getState().featureDraft
          if (next?.kind === 'fillet' && mode !== 'chamfer')
            set({ body: d.body, edges, chain: d.chain, ...filletModeSwitch({ ...next, edges }, mode) })
          else set({ body: d.body, edges, chain: d.chain })
        }
      }
      fields = (
        <>
          <div className="edge-mode-bar" role="group" aria-label="Fillet and chamfer modes">
            {choices.map(([mode, label, icon]) => (
              <button type="button" key={mode} aria-label={label} title={label} aria-pressed={activeMode === mode}
                data-test={`fillet-mode-${mode}`} onClick={() => chooseMode(mode)}>
                <Icon name={icon} size={25} />
              </button>
            ))}
          </div>
          <label className="field"><span>Type</span>
            <select data-test="fillet-mode" value={activeMode} onChange={e => chooseMode(e.target.value as typeof activeMode)}>
              {choices.map(([mode, label]) => <option key={mode} value={mode}>{label}</option>)}
            </select>
          </label>
          {bodySelect(d.body, body => set({ body, edges: [], ...(d.kind === 'fillet' ? { variable: undefined, roundFaces: undefined } : {}) }))}
          {d.kind === 'chamfer' && (
            <label className="field">
              <span>
                Type
                <InfoDot title="Chamfer type">
                  <p>
                    <b>Equal distance</b> cuts both faces back alike. <b>Two distances</b> cuts the reference face back by the first and the face across by the second; <b>Distance and angle</b> cuts the reference face back by the distance, the chamfer at the angle to it. The reference face of each edge is the face most of the edges share — a rim's top — and Flip takes the other one.
                  </p>
                </InfoDot>
              </span>
              <select data-test="chamfer-mode" value={d.mode} onChange={(e) => set({ mode: e.target.value as ChamferMode })}>
                <option value="equal">Equal distance</option>
                <option value="twoDistances">Two distances</option>
                <option value="distanceAngle">Distance and angle</option>
              </select>
            </label>
          )}
          {faceRound && d.kind === 'fillet' ? <>
            {roundRoles.map(role => <button type="button" key={role} className="block" data-test={`face-round-${role}`}
              aria-pressed={(d.roundRole ?? 'left') === role} onClick={() => set({ roundRole: role })}>
              {{left: 'Left side faces', center: 'Center faces', right: 'Right side faces'}[role]} · {d.roundFaces?.[role].length || 'Pick…'}
            </button>)}
            <p className="hint">Pick the two sides and the center strip that the round will replace. Click a selected face again to remove it.</p>
            <button type="button" onClick={() => set({ roundFaces: emptyRoundGroups(), roundRole: 'left' })}>Reset faces</button>
          </> : <div className="field">
            <span>Edges</span>
            <span className="picked" data-test={`${d.kind}-edges`}>
              {picked === 0 ? (varying ? 'Click the edges of the body to round, then set the radii along each edge. Click a picked edge again to let it go' : 'Click an edge to preview the feature. Click a selected edge again to remove it.') : `${picked} edge${picked === 1 ? '' : 's'} picked`}
              {picked > 0 && <ClearPicks kind={d.kind} />}
            </span>
          </div>}
          {d.kind === 'fillet' && varying && (
            <>
              {rows.map((v, i) => (
                <div className="varyedge" data-test="fillet-varying-edge" key={`${v.edge.hash}:${i}`}>
                  <div className="varyedge-head">
                    <span title={describeEdge(v.edge.fingerprint)}>
                      {rows.length > 1 ? `${i + 1} · ` : ''}
                      {describeEdge(v.edge.fingerprint)}
                    </span>
                    <button data-test={`fillet-varying-swap-${i}`} title="Swap the two radii — the start radius at the other end" onClick={() => set({ variable: rows.map((row, j) => j !== i ? row : { ...row, radius: [row.radius[1], row.radius[0]], points: row.points?.map(p => ({ ...p, position: 1 - p.position })).reverse() }) })}>
                      ⇄
                    </button>
                  </div>
                  <Num finishingLength label="Start" testId={`fillet-varying-start-${i}`} value={v.radius[0]} nominal="radius" onCommit={(r) => setRadii(i, [Math.abs(r), v.radius[1]])} hint="The radius at the edge's start — the end named Start on the part" />
                  <Num finishingLength label="End" testId={`fillet-varying-end-${i}`} value={v.radius[1]} nominal="radius" onCommit={(r) => setRadii(i, [v.radius[0], Math.abs(r)])} hint="The radius at the end of the selected path" />
                  <label className="field"><span>Radius transition</span>
                    <select data-test={`fillet-varying-transition-${i}`} value={v.transition ?? 'smooth'}
                      onChange={event => set({ variable: rows.map((row, j) => j === i ? { ...row, transition: event.target.value as 'linear' | 'smooth' } : row) })}>
                      <option value="smooth">Smooth</option>
                      <option value="linear">Linear between stations</option>
                    </select>
                  </label>
                  <RadiusStations edgeIndex={i} ends={v.radius} points={v.points ?? []}
                    onChange={(points, ends) => set({ variable: rows.map((row, j) => j === i ? { ...row, points, radius: ends } : row) })} />
                </div>
              ))}
              <p className="hint" data-test="fillet-varying-hint">
                {rows.length === 0 ? 'Pick an edge and insert a control point to set a radius along its length.' : `The part names each edge's Start and End, with the radius there${rows.length > 1 ? ' — numbered as listed here' : ''}. Insert a midpoint to control the radius between the ends.`}
                {d.edges.length > 0 && ` And ${d.edges.length === 1 ? 'an edge' : `${d.edges.length} edges`} at R ${mm(d.radius)}, kept — Constant shows ${d.edges.length === 1 ? 'it' : 'them'}.`}
              </p>
            </>
          )}
          {d.kind === 'fillet' && d.mode === 'constant' ? (
            <>
              <Num finishingLength label="Radius" live testId="fillet-radius" slot="radius" value={d.radius} nominal="radius" onCommit={(v) => set({ radius: Math.abs(v), radiusTyped: true })} hint="Read off the scan across the first picked edge; type your own to keep it. The arrow on the edge drags it." />
              <p className={'hint' + (d.estimate.status === 'none' ? ' warn' : '')} data-test="fillet-estimate">
                {d.radiusTyped && 'Radius as typed.'}
                {!d.radiusTyped && d.estimate.status === 'idle' && 'Pick an edge and the radius is read off the scan there.'}
                {!d.radiusTyped && d.estimate.status === 'working' && 'Reading the round off the scan…'}
                {!d.radiusTyped && d.estimate.status === 'found' && `Radius ${len.fmt(d.estimate.radius, 2)} read off the scan across the first edge (${d.estimate.points} section points).`}
                {!d.radiusTyped && d.estimate.status === 'none' && `No round found on the scan at the first edge — ${mm(d.radius)} to start.`}
              </p>
              {rows.length > 0 && (
                <p className="hint" data-test="fillet-varying">
                  And {rows.length === 1 ? 'an edge' : `${rows.length} edges`} at a varying radius — {rows.map((v) => `${mm(v.radius[0])} → ${mm(v.radius[1])}`).join(', ')} — kept; Variable shows {rows.length === 1 ? 'it' : 'them'}.
                </p>
              )}
            </>
          ) : null}
          {d.kind === 'chamfer' && (
            <>
              <Num
                label={d.mode === 'twoDistances' ? 'Distance 1' : 'Size'}
                finishingLength live testId="chamfer-distance"
                slot="distance"
                value={d.distance}
                nominal="length"
                onCommit={(v) => set({ distance: Math.abs(v) })}
                hint={d.mode === 'equal' ? 'How far back from the edge each face is cut. The arrow on the edge drags it.' : 'How far back from the edge the reference face is cut. The arrow on the edge drags it.'}
              />
              {d.mode === 'twoDistances' && <Num finishingLength label="Distance 2" testId="chamfer-distance2" slot="distance2" value={d.distance2} nominal="length" onCommit={(v) => set({ distance2: Math.abs(v) })} hint="How far back from the edge the face across from the reference is cut." />}
              {d.mode === 'distanceAngle' && <Num label="Angle" unit="°" testId="chamfer-angle" slot="angleDeg" value={d.angleDeg} nominal="angle" onCommit={(v) => set({ angleDeg: Math.min(89.9, Math.max(0.1, Math.abs(v))) })} hint="Degrees between the chamfer and the reference face, under 90 — 45° on a square edge is the equal chamfer." />}
              {d.mode !== 'equal' && (
                <label className="checkrow" title="Measure from the other face of each edge: the distances swap sides, the angle is read off the other face">
                  <input type="checkbox" data-test="chamfer-flip" checked={d.flip} onChange={(e) => set({ flip: e.target.checked })} />
                  <span>Flip — the other face is the reference</span>
                </label>
              )}
            </>
          )}
          {( !varying || rows.some(v => v.points?.length || v.chain !== undefined) || rows.length === 0) && (
            <label className="checkrow">
              <input type="checkbox" data-test={`${d.kind}-chain`} checked={varying && rows.length ? rows.every(v => v.chain ?? d.chain) : d.chain}
                onChange={(e) => set({ chain: e.target.checked, ...(varying ? { variable: rows.map(v => ({ ...v, chain: e.target.checked })) } : {}) })} />
              <span>
                {faceRound ? 'Add tangent faces' : 'Add tangent edges'}
                <InfoDot title="Tangent propagation">
                  <p>
                    The {d.kind} runs on along every edge that leaves a picked one smoothly — all the way round a rounded rectangle from one click on its rim. The edges it reaches are lit in a lighter green on the part. Off, only the edges clicked are taken.
                  </p>
                </InfoDot>
              </span>
            </label>
          )}
        </>
      )
      break
    }
    case 'deleteFace':
      fields = (
        <>
          {bodySelect(d.body, (body) => set({ body, faces: [] }))}
          <div className="field">
            <span>Faces</span>
            <span className="picked" data-test="delete-face-faces">
              {d.faces.length === 0 ? (onSurface ? 'Click the faces of the surface to take off' : 'Click a face of the round, the hole or the boss to take off') : `${d.faces.length} face${d.faces.length === 1 ? '' : 's'} picked`}
              {d.faces.length > 0 && <ClearPicks kind={d.kind} />}
            </span>
          </div>
          <label className="checkrow">
            <input type="checkbox" data-test="delete-face-tangent" checked={d.tangent} onChange={(e) => set({ tangent: e.target.checked })} />
            <span>
              Tangent faces
              <InfoDot title="What a click takes">
                <p>
                  A click takes the face, the faces it is split from on its own surface — both halves of a bore — and every face the picked ones close in on all sides: a blind hole's floor, a boss's top. With Tangent faces on, a click on a round also takes the rounds that run on from it smoothly — a fillet's whole chain, up to the flats either side — and a bore's or a boss's wall the round at its mouth or foot. Click a picked face again to let go of what that click took.
                </p>
              </InfoDot>
            </span>
          </label>
          <p className="hint" data-test="delete-face-hint">
            {onSurface
              ? 'On a surface the faces are taken off and the rest stays as it is: a patch out of the sheet, nothing run on over the gap.'
              : 'The faces are taken off and the faces round them run on to close the gap, each on its own surface.'} Pick every face of what is to go — a chamfer's faces one by one, or Shift+drag a window over them.
          </p>
        </>
      )
      break
    case 'draft':
      fields = (
        <>
          {bodySelect(d.body, (body) => set({ body, neutral: null, faces: [] }))}
          <label className="field">
            <span>
              Neutral
              <InfoDot title="The neutral plane">
                <p>
                  Where the leaned faces keep their place: they turn about the line in which they meet this plane. Click a flat face of the body — the face the part stands on in its mould, usually — or choose a plane. A positive angle leans the faces in as they go away from it.
                </p>
              </InfoDot>
            </span>
            <PlaneSelect value={d.neutral && d.neutral.kind !== 'face' ? d.neutral : null} testId="draft-neutral" placeholder={d.neutral?.kind === 'face' ? describeFace(d.neutral.face) : d.neutral?.kind === 'fitted' ? (d.neutral.label ?? 'a fitted plane') : 'Click a flat face of the body, or choose…'} onChange={(neutral) => set({ neutral })} />
          </label>
          {d.neutral !== null && (
            <div className="toolrow">
              <button data-test="draft-neutral-clear" title="Pick the neutral plane again — the next flat face clicked is it" onClick={() => set({ neutral: null })}>
                Pick another neutral face
              </button>
            </div>
          )}
          <div className="field">
            <span>Faces</span>
            <span className="picked" data-test="draft-faces">
              {d.neutral === null ? 'First the neutral face' : d.faces.length === 0 ? 'Click the faces of the body to lean' : `${d.faces.length} face${d.faces.length === 1 ? '' : 's'} picked`}
              {d.faces.length > 0 && <ClearPicks kind={d.kind} />}
            </span>
          </div>
          <Num label="Angle" unit="°" testId="draft-angle" slot="angleDeg" value={d.angleDeg} nominal="angle" onCommit={(v) => set({ angleDeg: v })} hint="Degrees the faces lean in as they go away from the neutral plane; negative leans them out" />
          {(d.groups?.length ?? 0) > 0 && (
            <p className="hint" data-test="draft-groups" title="More faces at angles of their own, set through the commands (groups); kept as they are when this box is applied">
              Then {d.groups!.map((g) => `${g.faces.length} face${g.faces.length === 1 ? '' : 's'} at ${Math.round(g.angleDeg * 100) / 100}°`).join(', ')}.
            </p>
          )}
        </>
      )
      break
    case 'moveFace': {
      const one = d.faces.length === 1 ? d.faces[0] : null
      const several = d.faces.length > 1
      const round = one?.fingerprint.kind === 'cylinder'
      const allRound = d.faces.length > 0 && d.faces.every((f) => f.fingerprint.kind === 'cylinder')
      const radius = round ? one.fingerprint.radius : undefined
      const snapping = d.snap && one !== null
      const plan = snapPlanOf(d, features, elements, len.units)
      const edit = historyEditOf(d, features, elements, len.units)
      planned = edit !== null
      const lean = d.reading?.draft ?? null
      leaning = snapDraftOf(d) !== null
      fields = (
        <>
          <div className="field">
            <span>{several ? 'Faces' : 'Face'}</span>
            <span className="picked" data-test="move-face-face">
              {d.faces.length === 0 ? 'Click the faces of the body to move — flat or round ones' : one ? describeFace(one.fingerprint) : `${d.faces.length} faces picked`}
              {d.faces.length > 0 && <ClearPicks kind={d.kind} />}
            </span>
          </div>
          {one && snapFitKind(one.fingerprint) && (
            <div className="toolrow">
              <button
                data-test="move-face-snap"
                className={snapping ? 'on' : ''}
                aria-pressed={snapping}
                title={snapping ? 'Click faces of the body again — to add to the move, or to let one go' : 'Read the move off the scan: click the scan where this face should lie, and a plane or a cylinder fitted there says how far'}
                onClick={() => set({ snap: !snapping, error: null })}
              >
                {snapping ? 'Pick faces instead' : 'Snap to scan'}
              </button>
            </div>
          )}
          <Num
            label={allRound ? 'Radius by' : several ? 'Offset' : 'Move by'}
            testId="move-face-offset" slot="offset"
            value={d.offset}
            nominal="length"
            onCommit={(v) => set({ offset: v, reading: null })}
            hint={
              several
                ? 'How far every picked face moves: a flat face along its outward normal — out adds to the body, in cuts into it — a round face in radius, a boss and a bore alike. A cylinder’s wall and its two ends together make it longer and wider at once.'
                : round
                  ? 'The change of the round face’s radius, the axis kept: a hole bored out or sleeved, a boss built up or turned down. Typed, dragged by the arrow, or read off a cylinder fitted where the scan was clicked.'
                  : 'How far along the face’s outward normal: out adds to the body, in cuts into it, the walls round the face running on as they stand. Typed, dragged by the arrow, or read off a plane fitted where the scan was clicked.'
            }
          />
          {radius !== undefined && (
            <p className="hint" data-test="move-face-diameter">
              Ø {mm(2 * radius)} → {mm(2 * (radius + d.offset))}
            </p>
          )}
          <p className={'hint' + (d.error ? ' warn' : '')} data-test="move-face-reading">
            {d.error && `⚠ ${d.error}`}
            {!d.error && d.fitting && (
              <>
                <span className="spinner" /> Fitting the scan where you clicked…
              </>
            )}
            {!d.error && !d.fitting && d.faces.length === 0 && 'Click the faces to move — one, or several to offset them together: a cylinder’s wall and both its ends, every face of a block. Shift+drag a window takes many at once.'}
            {!d.error && !d.fitting && snapping && !d.reading && 'Now click the scan where this face should lie — or type how far it moves.'}
            {!d.error && !d.fitting && !snapping && d.faces.length > 0 && (several ? 'Click a face to add it or to let it go.' : 'Type how far the face moves, or drag the arrow — or take Snap to scan and click the scan where it should lie. Click more faces to move them together.')}
            {!d.error && !d.fitting && snapping && d.reading && (
              <>
                Read off the scan: a {round ? 'cylinder' : 'plane'} fitted to σ {len.fmt(d.reading.sigma, 3)}
                {round ? `, its radius ${len.fmt(Math.abs(d.reading.offset), 3)} ${d.reading.offset >= 0 ? 'larger' : 'smaller'}` : `, ${len.fmt(Math.abs(d.reading.offset), 3)} ${d.reading.offset >= 0 ? 'outside' : 'inside'} the face`}.
                {lean
                  ? ` The scan's face leans ${lean.angleDeg.toFixed(2)}° to this one — more than its scatter accounts for (${lean.noiseDeg < 0.005 ? 'under 0.01' : lean.noiseDeg.toFixed(2)}°) — and the move alone keeps the body's direction.`
                  : d.reading.tiltDeg > 0.5 && ` The scan's face is turned ${d.reading.tiltDeg.toFixed(1)}° to this one — the move keeps the body's direction.`}
                {d.reading.axisShift !== undefined && d.reading.axisShift > 0.1 && ` Its axis stands ${len.fmt(d.reading.axisShift, 2)} off this one's — the move keeps the body's axis.`}
              </>
            )}
          </p>
          {lean && d.featureId === undefined && (
            <label className="checkrow" title={`A Draft feature after the move: the moved face turns ${lean.angleDeg.toFixed(2)}° about the line across its middle where the scan's plane crosses it, and lies on the scan. A moulded wall modelled square gets its draft this way. Everything built after builds on the leaned face; one Ctrl+Z takes the move and the draft back together.`}>
              <input type="checkbox" data-test="move-face-lean" checked={d.lean} onChange={(e) => set({ lean: e.target.checked })} />
              <span>Draft it as well, by {lean.angleDeg.toFixed(2)}°</span>
            </label>
          )}
          {plan && plan.route !== 'direct' && (
            <label className="checkrow" title="Change what made the face — the extrude's distance, the sketch's line or circle — as you would by hand, instead of adding a Move face: the rounds, shells and cuts after it build again on the moved wall">
              <input type="checkbox" data-test="move-face-history" checked={d.kind === 'moveFace' && d.history} onChange={(e) => set({ history: e.target.checked })} />
              <span>Change what made {several ? 'them' : 'it'} instead</span>
            </label>
          )}
          {plan && (
            <p className="hint" data-test="move-face-plan">
              {edit
                ? `Create edits ${edit.text} — no Move face is added. Everything built after it — rounds, shells, cuts — builds again on the moved ${several ? 'faces' : 'face'}; Ctrl+Z takes it back.`
                : `A Move face on the body: the walls round ${several ? 'each face' : 'the face'} must stand square to it, and rounds on ${several ? 'their rims' : 'its rim'} do not follow${plan.route === 'direct' ? ` — what made ${several ? 'them' : 'it'} cannot be changed instead, since ${plan.why}.` : ` — tick the box to change ${plan.text.split(':')[0]} instead, and they do.`}`}
              {leaning && lean && ` Then a Draft leans the moved face ${lean.angleDeg.toFixed(2)}° onto the scan's plane, about the line across its middle — one Ctrl+Z takes both back.`}
            </p>
          )}
        </>
      )
      break
    }
    case 'hole': {
      const options = elements
        .filter((e) => e.fit && (e.fit.kind === 'cylinder' || e.fit.kind === 'circle' || e.fit.kind === 'line'))
        .map((e) => ({ key: `element:${e.id}`, label: e.name, ref: { kind: 'element', id: e.id } as AxisRef }))
      const chosen = d.axis?.kind === 'element' ? `element:${d.axis.id}` : ''
      fields = (
        <>
          {bodySelect(d.body, (body) => set({ body }))}
          <label className="field">
            <span>Along</span>
            <RefPicker
              value={chosen || null}
              options={options.map((o) => ({ key: o.key, label: o.label, group: 'Elements' }))}
              placeholder={d.axis?.kind === 'face' ? describeFace(d.axis.face) : d.axis?.kind === 'point' ? `${describeFace(d.axis.face)}, at its centre` : 'Click a round face — or a flat one to drill into at its centre — or choose…'}
              testId="hole-axis"
              onChange={(key) => {
                const id = Number(key.split(':')[1])
                const fit = elements.find((e) => e.id === id)?.fit
                const radius = fit && (fit.kind === 'cylinder' || fit.kind === 'circle') ? fit.radius : d.radius
                set({ axis: { kind: 'element', id }, radius })
              }}
              onHover={(key) => hintAxis(key, options, chosen)}
            />
          </label>
          <label className="field" title="Size the hole for a heat-set insert: its hole diameter, and a millimetre deeper than the insert is long">
            <span>Insert</span>
            <select
              data-test="hole-insert"
              value={d.insert ?? ''}
              onChange={(e) => {
                const size = insertSize(e.target.value)
                set(size ? { insert: size.label, ...insertHole(size) } : { insert: null })
              }}
            >
              <option value="">None — a plain hole</option>
              {INSERT_SIZES.map((z) => (
                <option key={z.label} value={z.label}>
                  {`${z.label} — Ø ${bare3(z.hole)} × ${bare3(z.length)}${len.units === 'mm' ? '' : ` ${len.word()}`}`}
                </option>
              ))}
            </select>
          </label>
          <Num label="Diameter" testId="hole-diameter" slot="diameter" value={2 * d.radius} nominal={d.insert ? undefined : 'length'} onCommit={(v) => set({ radius: Math.abs(v) / 2, insert: null })} hint="The hole's diameter — the element's, to start" />
          <label className="checkrow">
            <input type="checkbox" data-test="hole-through" checked={d.depth === null} onChange={(e) => set({ depth: e.target.checked ? null : len.fromDisplay(len.step(10)), insert: null })} />
            <span>Through all</span>
          </label>
          {d.depth !== null && <Num label="Depth" testId="hole-depth" slot="depth" value={d.depth} nominal={d.insert ? undefined : 'length'} onCommit={(v) => set({ depth: Math.abs(v), insert: null })} hint={d.axis?.kind === 'point' ? 'How far into the body from the face' : 'How far each way along the axis from its point'} />}
          {d.insert && insertSize(d.insert) && <p className="hint" data-test="hole-insert-wall">Leave at least {mm(insertSize(d.insert)!.wall)} of wall round it — a boss of Ø {lenBare(insertSize(d.insert)!.hole + 2 * insertSize(d.insert)!.wall, len.units, 1)} or more.</p>}
        </>
      )
      break
    }
    case 'thread': {
      const sizes = threadSizes(d.standard)
      const size = sizeOf(d.standard, d.diameter)
      const pitchListed = size?.pitches.find((p) => Math.abs(p - d.pitch) < 1e-4)
      const problem = threadProblem(d, len.units)
      const fp = d.face?.fingerprint
      const side = d.internal === null ? '' : d.internal ? ' · a bore: a nut’s thread' : ' · a boss: a bolt’s thread'
      // The face drawn another size than the thread is brought to it.
      const against = fp?.radius && d.internal !== null ? faceAgainstThread(d, d.internal, 2 * fp.radius) : null
      const brought = !against || !fp?.radius ? '' : ` · the Ø${bare3(2 * fp.radius)} ${d.internal ? 'bore' : 'boss'} ${d.internal ? (against === 'wider' ? 'filled in to the minor' : 'bored out to the minor') : against === 'wider' ? 'turned down to the major' : 'built up to the major'}`
      /** The size a standard offers for the face — its own for the face
       *  while none was chosen, else the one nearest the diameter. */
      const sizeIn = (standard: ThreadStandard): { diameter: number; pitch: number } => {
        if (!d.sized && fp?.radius && d.internal !== null) return sizeForFace(standard, 2 * fp.radius, d.internal)
        const near = threadSizes(standard).reduce((a, b) => (Math.abs(b.diameter - d.diameter) < Math.abs(a.diameter - d.diameter) ? b : a))
        return { diameter: near.diameter, pitch: near.pitches[0] }
      }
      fields = (
        <>
          <div className="field">
            <span>Face</span>
            <b data-test="thread-face" style={{ fontSize: 12 }}>
              {fp ? `${describeFace(fp)}${side}` : 'Click a round face of the body'}
            </b>
          </div>
          <label className="field">
            <span>Type</span>
            <select
              data-test="thread-standard"
              value={d.standard}
              onChange={(e) => {
                const standard = e.target.value as ThreadStandard
                set({ standard, ...sizeIn(standard) })
              }}
            >
              {THREAD_STANDARDS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          {d.standard === 'print45' && (
            <p className="hint" data-test="thread-print-hint">
              45° flanks, a flat crest and root: printed with the axis upright, nothing overhangs past 45°. It mates only with itself.
            </p>
          )}
          <label className="field">
            <span>Size</span>
            <select
              data-test="thread-size"
              value={size ? String(size.diameter) : ''}
              onChange={(e) => {
                const s = sizes.find((x) => String(x.diameter) === e.target.value)
                if (s) set({ diameter: s.diameter, pitch: s.pitches[0], sized: true })
              }}
            >
              {!size && <option value="">Custom Ø{bare3(d.diameter)}</option>}
              {sizes.map((s) => (
                <option key={s.label} value={String(s.diameter)}>
                  {d.standard === 'metric' || d.standard === 'print45' ? s.label : `${s.label} — Ø${bare3(s.diameter)}`}
                </option>
              ))}
            </select>
          </label>
          {size && (
            <label className="field">
              <span>Designation</span>
              <select
                data-test="thread-designation"
                value={pitchListed !== undefined ? String(pitchListed) : ''}
                onChange={(e) => {
                  const pitch = Number(e.target.value)
                  if (pitch > 0) set({ pitch, sized: true })
                }}
              >
                {pitchListed === undefined && <option value="">Custom pitch {len.fmt(d.pitch, 3)}</option>}
                {size.pitches.map((p, i) => (
                  <option key={p} value={String(p)}>
                    {threadDesignation(d.standard, size.diameter, p)}
                    {d.standard === 'metric' && size.pitches.length > 1 ? (i === 0 ? ' — coarse' : ' — fine') : d.standard === 'print45' ? (i === 0 ? ' — ISO coarse depth' : ' — ISO coarse pitch') : ''}
                  </option>
                ))}
              </select>
            </label>
          )}
          <Num label="Diameter" testId="thread-diameter" slot="diameter" value={round3(d.diameter)} onCommit={(v) => set({ diameter: Math.abs(v), sized: true })} hint="The major diameter — a bolt's outside, a nut's at the bottom of its thread. Typed, the thread is cut to it, whatever the table has." />
          <Num
            label="Pitch"
            testId="thread-pitch" slot="pitch"
            value={round3(d.pitch)}
            onCommit={(v) => set({ pitch: Math.abs(v), sized: true })}
            hint={`How far the thread climbs in a turn — ${bare3(d.pitch)} ${len.word()} is ${Math.round(threadsPerInch(d.pitch) * 100) / 100} threads per inch.`}
          />
          <label className="field">
            <span>Direction</span>
            <select data-test="thread-hand" value={d.leftHanded ? 'left' : 'right'} onChange={(e) => set({ leftHanded: e.target.value === 'left' })}>
              <option value="right">Right hand</option>
              <option value="left">Left hand</option>
            </select>
          </label>
          <label className="checkrow">
            <input type="checkbox" data-test="thread-full" checked={d.fullLength} onChange={(e) => set({ fullLength: e.target.checked })} />
            <span>Full length</span>
          </label>
          {!d.fullLength && (
            <>
              <Num label="Length" testId="thread-length" slot="length" value={d.length} nominal="length" onCommit={(v) => set({ length: Math.abs(v) })} hint="How far along the face the thread runs" />
              <Num label="Start" testId="thread-start" slot="start" value={d.start} onCommit={(v) => set({ start: Math.abs(v) })} hint="How far in from the end of the face the thread starts — the end further along the face's axis, or the other one with the box below ticked" />
              <label className="checkrow">
                <input type="checkbox" data-test="thread-flip" checked={d.flip} onChange={(e) => set({ flip: e.target.checked })} />
                <span>From the other end</span>
              </label>
            </>
          )}
          <label className="checkrow" title="A 45° chamfer across the thread where it comes out of the body free — a bolt's tip, a bore's mouth at either side of a nut — from just past the root out through the crests, so the thread starts clean instead of on a knife-edge first turn. Not where the thread ends against a shoulder or a bore's floor, or short of the face's end.">
            <input type="checkbox" data-test="thread-chamfer" checked={d.chamfer} onChange={(e) => set({ chamfer: e.target.checked })} />
            <span>Chamfer the free ends (45°)</span>
          </label>
          <Num
            label="Offset"
            testId="thread-offset" slot="offset"
            value={d.offset}
            onCommit={(v) => set({ offset: Math.abs(v) })}
            hint={`A clearance for 3D printing: every face of the thread — the flanks, the crest and the root — moved into the material by this much, so a printed bolt turns into a printed nut. Small values only: under ${mm(maxThreadOffset(d.pitch, d.standard))} at this pitch, where the tooth would have nothing left at the pitch diameter. A tenth or two of a millimetre is a usual start — half each on a printed bolt and nut.`}
          />
          <p className="hint" data-test="thread-reading">
            {threadName(d.standard, d.diameter, d.pitch)}
            {d.leftHanded ? ' left-hand' : ''} · major Ø{bare3(d.diameter)} · minor Ø{bare3(minorDiameter(d.diameter, d.pitch, d.standard))} · {bare3(threadDepth(d.pitch, d.standard))} {len.word()} deep
            {brought}
            {d.offset > 0 ? ` · ${bare3(d.offset)} ${len.word()} off every face` : ''}
            {d.chamfer ? (d.internal === null ? ' · chamfered at the free ends' : ` · ${d.internal ? 'countersunk' : 'chamfered'} to Ø${bare3(2 * chamferRadius(d, d.internal))} at the free ends`) : ''}
          </p>
          {problem && (
            <p className="hint warn" data-test="thread-problem">
              ⚠ {problem}
            </p>
          )}
        </>
      )
      break
    }
    case 'extract': {
      const options = elements.filter((e) => e.fit && (e.fit.kind === 'plane' || e.fit.kind === 'cylinder' || e.fit.kind === 'cone' || e.fit.kind === 'sphere' || e.fit.kind === 'torus'))
      // A shadow section stands as its block, through the part's thickness.
      const shadows = sections.filter((x) => x.kind === 'shadow')
      const chosen = d.section === null ? options.find((e) => e.id === d.element) : undefined
      const shadow = d.section === null ? undefined : shadows.find((x) => x.id === d.section)
      const targets = bodies.filter((b) => !b.surface)
      const value = d.section !== null ? `section:${d.section}` : d.element !== null ? `element:${d.element}` : ''
      const pick = (v: string) => {
        const [what, id] = v.split(':')
        set(what === 'section' ? { section: Number(id), element: null } : what === 'element' ? { element: Number(id), section: null } : { element: null, section: null })
      }
      const ext = shadow?.cut?.shadow?.extent
      fields = (
        <>
          <label className="field">
            <span>From</span>
            <select data-test="extract-element" value={value} onChange={(e) => pick(e.target.value)}>
              <option value="">Click an element on the part, or select…</option>
              {options.length > 0 && (
                <optgroup label="Elements">
                  {options.map((e) => (
                    <option key={e.id} value={`element:${e.id}`}>
                      {e.name}
                    </option>
                  ))}
                </optgroup>
              )}
              {shadows.length > 0 && (
                <optgroup label="Shadow sections">
                  {shadows.map((x) => (
                    <option key={x.id} value={`section:${x.id}`} data-test={`extract-section-${x.id}`}>
                      {x.name}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </label>
          {shadow && (
            <p className="hint" data-test="extract-shadow-hint">
              {ext ? `The outline stood up through the part, ${mm(ext.max - ext.min)} thick — it follows the shadow as 3D Measure takes it again.` : 'The shadow is still being taken.'}
            </p>
          )}
          {chosen?.fit?.kind === 'plane' && <Num label="Thickness" testId="extract-thickness" slot="thickness" value={d.thickness} nominal="length" onCommit={(v) => set({ thickness: Math.abs(v) })} hint="A plane becomes a slab this thick, centred on it" />}
          <OpFields op={d.op} canCut={targets.length > 0} testPrefix="extract" onOp={(op) => set({ op })} />
        </>
      )
      break
    }
    case 'cutPlane':
      fields = (
        <>
          {bodySelect(d.body, (body) => set({ body }))}
          <label className="field">
            <span>At</span>
            <PlaneSelect value={d.plane} testId="cut-plane-plane" placeholder="Choose the plane…" onChange={(plane) => set({ plane })} />
          </label>
          <button className="block withicon" data-test="cut-plane-flip" onClick={() => set({ keep: d.keep > 0 ? -1 : 1 })}>
            <Icon name="flip" size={16} />
            Keep the other side
          </button>
        </>
      )
      break
    case 'mirror':
      fields = (
        <>
          {bodySelect(d.body, (body) => set({ body }))}
          <label className="field">
            <span>About</span>
            <PlaneSelect value={d.plane && d.plane.kind !== 'face' ? d.plane : null} testId="mirror-plane" placeholder={d.plane?.kind === 'face' ? describeFace(d.plane.face) : 'Click a flat face of the body, or choose…'} onChange={(plane) => set({ plane })} />
          </label>
          {d.symmetry.status === 'working' && (
            <p className="hint" data-test="mirror-symmetry">
              <span className="spinner" /> Looking for the scan's own symmetry plane…
            </p>
          )}
          {d.symmetry.status === 'found' && (
            <p className="hint" data-test="mirror-symmetry">
              {d.plane?.kind === 'fitted' && d.plane.label ? 'Set to the scan’s own symmetry plane' : 'The scan has a symmetry plane'}: its mirror image lies on the scan to σ {len.fmt(d.symmetry.plane.rms, 3)} over {d.symmetry.plane.matched.toLocaleString('en-US')} of {d.symmetry.plane.sampled.toLocaleString('en-US')} samples.{' '}
              {!(d.plane?.kind === 'fitted' && d.plane.label) && (
                <button className="chip nominal" data-test="mirror-symmetry-use" onClick={() => takeSymmetryPlane()}>
                  Use it
                </button>
              )}{' '}
              <button className="chip nominal" data-test="mirror-symmetry-keep" title="Make it a plane element in 3D Measure — Symmetry plane — for sketches, sections and dimensions to stand on; the mirror then refers to the element" onClick={() => keepSymmetryPlane()}>
                Keep as a plane element
              </button>
            </p>
          )}
          {d.symmetry.status === 'element' && (
            <p className="hint" data-test="mirror-symmetry">
              Set to {d.symmetry.name}, the symmetry plane measured on this scan.
            </p>
          )}
          {d.symmetry.status === 'none' && (
            <p className="hint" data-test="mirror-symmetry">
              The scan has no symmetry plane of its own{d.symmetry.rms !== null ? ` (the best mirror image stands off it by σ ${len.fmt(d.symmetry.rms, 2)})` : ''} — click a flat face of the body or choose a plane.
            </p>
          )}
          <label className="checkrow">
            <input type="checkbox" data-test="mirror-join" checked={d.join} onChange={(e) => set({ join: e.target.checked })} />
            <span>Join with the source</span>
          </label>
        </>
      )
      break
    case 'sheet':
      fields = (
        <>
          <label className="field">
            <span>Sketch</span>
            <select data-test="sheet-sketch" value={d.sketchId ?? ''} onChange={(e) => set({ sketchId: e.target.value === '' ? null : Number(e.target.value) })}>
              <option value="">Select…</option>
              {sketches.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          {d.projectOnto !== undefined ? <label className="field"><span>Project onto sheet</span>
            <select data-test="sheet-project-target" value={d.projectOnto} onChange={e => set({ projectOnto: Number(e.target.value) })}>
              {bodies.filter(b => b.surface && b.id !== d.featureId).map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select></label> : <label className="checkrow"><input type="checkbox" data-test="sheet-planar" checked={!!d.planar} onChange={e => set({ planar: e.target.checked })} />Planar surface from closed contour</label>}
          {!d.planar && <><Num label="From" testId="sheet-from" slot="from" value={d.from} nominal="length" onCommit={(v) => set({ from: v })} hint="How far along the sketch plane's normal the surface starts" />
          <Num label="To" testId="sheet-to" slot="to" value={d.to} nominal="length" onCommit={(v) => set({ to: v })} hint="How far along the normal it ends — past the body on both sides, so the split goes right through" />
          </>}
          <p className="hint">{d.projectOnto !== undefined ? 'Project the largest closed region along the sketch normal. The portion of the target inside the outline becomes a new trimmed sheet.' : d.planar ? 'Use the largest closed region, including its holes.' : 'Extrude the sketch edges along the sketch normal.'}</p>
        </>
      )
      break
    case 'split': {
      const sheets = bodies.filter((b) => b.id !== d.body)
      // A sheet split is trimmed: its pieces kept by the scan or by area,
      // and never what lies between — that is a solid's wall.
      const ofSheet = bodies.find((b) => b.id === d.body)?.surface === true
      const piece = ofSheet ? 'piece' : 'fragment'
      fields = (
        <>
          {bodySelect(d.body, (body) => set({ body, tools: d.tools.filter((t) => t !== body), ...(bodies.find((b) => b.id === body)?.surface && d.keep === 'between' ? { keep: 'scan' as SplitKeep } : {}) }))}
          <div className="field">
            <span>Cut with</span>
            <span className="picked" data-test="split-tools">
              {sheets.length === 0
                ? 'Make a sheet first'
                : sheets.map((b) => (
                    <label key={b.id} className="checkrow">
                      <input type="checkbox" data-test="split-tool" checked={d.tools.includes(b.id)} onChange={(e) => set({ tools: e.target.checked ? [...d.tools, b.id] : d.tools.filter((t) => t !== b.id) })} />
                      <span>{b.name}</span>
                    </label>
                  ))}
            </span>
          </div>
          <label className="field">
            <span>Keep</span>
            <select data-test="split-keep" value={d.keep} onChange={(e) => set({ keep: e.target.value as SplitKeep })}>
              <option value="scan">The {piece}s on the scan</option>
              <option value="largest">The largest {piece}{ofSheet ? ', by area' : ''}</option>
              <option value="smallest">The smallest {piece}{ofSheet ? ', by area' : ''}</option>
              {!ofSheet && <option value="between">What lies between the sheets</option>}
            </select>
          </label>
          {ofSheet && <p className="hint">The sheet is trimmed: the pieces kept are sewn into one sheet, for Thicken. A fitted skin laid past the part's edge loses its overshoot on the scan.</p>}
          {d.keep === 'scan' && (
            <>
              <Num label="Tolerance" testId="split-tolerance" slot="tolerance" value={d.tolerance} nominal="length" onCommit={(v) => set({ tolerance: Math.abs(v) })} hint="How far a sampled point of a fragment's face may lie from the scan and still count as on it — a few times the scan's scatter" />
              <Num label="Overlap" unit="%" testId="split-overlap" slot="overlap" value={Math.round(d.overlap * 100)} onCommit={(v) => set({ overlap: Math.min(1, Math.max(0.05, Math.abs(v) / 100)) })} hint="The share of a fragment's samples that must lie on the scan for it to be kept: a pocket's fragment has the pocket's roof where the scan has its floor, and falls out" />
            </>
          )}
        </>
      )
      break
    }
    case 'loft':
      fields = (
        <>
          <div className="field">
            <span>Sketches</span>
            <span className="picked" data-test="loft-sketches">
              {sketches.map((s) => (
                <label key={s.id} className="checkrow">
                  <input type="checkbox" data-test="loft-sketch" checked={d.sketches.includes(s.id)} onChange={(e) => set({ sketches: e.target.checked ? [...d.sketches, s.id] : d.sketches.filter((t) => t !== s.id) })} />
                  <span>{s.name}</span>
                </label>
              ))}
            </span>
          </div>
          <label className="checkrow">
            <input type="checkbox" data-test="loft-ruled" checked={d.ruled} onChange={(e) => set({ ruled: e.target.checked })} />
            <span>Straight between the profiles</span>
          </label>
          <label className="checkrow"><input type="checkbox" data-test="loft-surface" checked={!!d.surface} onChange={e => set({ surface: e.target.checked })} />Surface loft</label>
          {!d.surface && <OpFields op={d.op} canCut={bodies.some((b) => !b.surface)} testPrefix="loft" onOp={(op) => set({ op })} />}
          <p className="hint">In the order ticked, each sketch's one region — or its largest.</p>
        </>
      )
      break
    case 'thicken': {
      const sheets = bodies.filter((b) => b.surface)
      fields = (
        <>
          <label className="field">
            <span>Sheet</span>
            <select data-test="thicken-sheet" value={d.sheet ?? ''} onChange={(e) => set({ sheet: e.target.value === '' ? null : Number(e.target.value) })}>
              <option value="">{sheets.length === 0 ? 'Make a sheet or fit a surface first' : 'Select…'}</option>
              {sheets.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field"><span>Constraint</span>
            <select data-test="thicken-constraint" value={d.constraint?.mode ?? 'normal'} onChange={e => {
              const mode = e.target.value
              const plane = d.constraint?.plane ?? { kind: 'world' as const, axis: 'z' as const, offset: 0 }
              set({ constraint: mode === 'normal' ? undefined : mode === 'betweenPlanes'
                ? { mode, plane, end: { kind: 'world', axis: 'z', offset: d.thickness } }
                : { mode: mode === 'toPlane' ? 'toPlane' : 'direction', plane } })
            }}>
              <option value="normal">Sheet normal</option><option value="direction">Along plane normal</option>
              <option value="toPlane">Up to plane</option><option value="betweenPlanes">Between parallel planes</option>
            </select>
          </label>
          {d.constraint && <label className="field"><span>{d.constraint.mode === 'direction' ? 'Direction plane' : 'Limit plane'}</span>
            <PlaneSelect value={d.constraint.plane} testId="thicken-plane" placeholder="Choose plane…" onChange={plane => d.constraint && set({ constraint: { ...d.constraint, plane } })} />
          </label>}
          {d.constraint && d.constraint.mode !== 'direction' && d.constraint.plane.kind === 'world' &&
            <Num label="Limit coordinate" testId="thicken-limit-coordinate" slot="constraint.plane.offset" value={d.constraint.plane.offset} nominal="length" onCommit={offset => d.constraint?.plane.kind === 'world' && set({ constraint: { ...d.constraint, plane: { ...d.constraint.plane, offset } } })} />}
          {d.constraint?.mode === 'betweenPlanes' && <label className="field"><span>Second limit</span>
            <PlaneSelect value={d.constraint.end} testId="thicken-end" placeholder="Choose plane…" onChange={end => d.constraint?.mode === 'betweenPlanes' && set({ constraint: { ...d.constraint, end } })} />
          </label>}
          {d.constraint?.mode === 'betweenPlanes' && d.constraint.end.kind === 'world' &&
            <Num label="Second coordinate" testId="thicken-end-coordinate" slot="constraint.end.offset" value={d.constraint.end.offset} nominal="length" onCommit={offset => d.constraint?.mode === 'betweenPlanes' && d.constraint.end.kind === 'world' && set({ constraint: { ...d.constraint, end: { ...d.constraint.end, offset } } })} />}
          {(!d.constraint || d.constraint.mode === 'direction') && <>
          <Num label={d.constraint ? 'Sweep distance' : 'Thickness'} testId="thicken-thickness" slot="thickness" value={d.thickness} nominal="length" onCommit={(v) => set({ thickness: Math.abs(v) })} hint="The wall, through the solid — every point of the sheet that far from the far skin" />
          <label className="field">
            <span>Grows</span>
            <select data-test="thicken-side" value={d.side} onChange={(e) => set({ side: e.target.value as ThickenSide })}>
              <option value="in">{d.constraint ? 'Negative direction' : "Against the sheet's normal"}</option>
              <option value="out">{d.constraint ? 'Positive direction' : "Along the sheet's normal"}</option>
              <option value="both">Half each way</option>
            </select>
          </label>
          </>}
          <OpFields op={d.op} canCut={bodies.some((b) => !b.surface)} testPrefix="thicken" onOp={(op) => set({ op })} />
          <p className="hint">A freeform thin shell's wall from its one skin — the sheet stays a body of its own, put out of view. A face that bends tighter than the thickness towards the side it grows to is named, and the thickness it takes.</p>
        </>
      )
      break
    }
    case 'sweep':
      fields = (
        <>
          <SweepFields profile={d.profile} path={d.path} route={d.route} sketches={sketches} onChange={set} />
          {d.route && <Num label="Bend radius" testId="sweep-bend-radius" slot="route.bendRadius" value={d.route.bendRadius} nominal="radius" onCommit={(v) => d.route && set({ route: { ...d.route, bendRadius: Math.abs(v) } })} hint="On the centreline, for every bend without a radius of its own. A bend that does not fit its straights is refused, saying the most it takes." />}
          <OpFields op={d.op} canCut={bodies.some((b) => !b.surface)} testPrefix="sweep" onOp={(op) => set({ op })} />
        </>
      )
      break
    case 'pattern': {
      const options = [
        ...elements.filter((e) => e.fit && (e.fit.kind === 'line' || e.fit.kind === 'cylinder' || e.fit.kind === 'cone' || e.fit.kind === 'circle')).map((e) => ({ key: `element:${e.id}`, label: e.name, ref: { kind: 'element', id: e.id } as AxisRef })),
        ...WORLD_AXES.map((axis) => ({ key: `world:${axis}`, label: `${axis.toUpperCase()} axis`, ref: { kind: 'world', axis } as AxisRef })),
      ]
      const chosen = d.axis ? (d.axis.kind === 'element' ? `element:${d.axis.id}` : d.axis.kind === 'world' ? `world:${d.axis.axis}` : '') : ''
      fields = (
        <>
          {bodySelect(d.body, (body) => set({ body }))}
          <label className="field">
            <span>Kind</span>
            <select data-test="pattern-mode" value={d.mode} onChange={(e) => set({ mode: e.target.value as 'circular' | 'linear', step: e.target.value === 'circular' ? 360 : len.fromDisplay(len.step(10)) })}>
              <option value="circular">Circular, about an axis</option>
              <option value="linear">Linear, along a direction</option>
            </select>
          </label>
          <label className="field">
            <span>{d.mode === 'circular' ? 'About' : 'Along'}</span>
            <RefPicker
              value={chosen || null}
              options={options.map((o) => ({ key: o.key, label: o.label, group: o.key.startsWith('element:') ? 'Elements' : 'Coordinate axes' }))}
              placeholder="Choose…"
              testId="pattern-axis"
              onChange={(key) => set({ axis: options.find((o) => o.key === key)?.ref ?? null })}
              onHover={(key) => hintAxis(key, options, chosen)}
            />
          </label>
          <Num label="Count" unit="" testId="pattern-count" slot="count" value={d.count} onCommit={(v) => set({ count: Math.max(2, Math.round(Math.abs(v))) })} hint="Copies in all, the body itself counted" />
          {d.mode === 'circular' ? (
            <Num label="Over" unit="°" testId="pattern-step" slot="step" value={d.step} nominal="angle" onCommit={(v) => set({ step: Math.abs(v) })} hint="The angle from the first copy to the last: 360° spreads them evenly round" />
          ) : (
            <Num label="Spacing" testId="pattern-step" slot="step" value={d.step} nominal="length" onCommit={(v) => set({ step: Math.abs(v) })} hint="The distance from one copy to the next" />
          )}
          {d.mode === 'linear' && (
            <>
              <label className="field">
                <span>Then along</span>
                <RefPicker
                  value={d.axis2 ? (d.axis2.kind === 'element' ? `element:${d.axis2.id}` : d.axis2.kind === 'world' ? `world:${d.axis2.axis}` : null) : null}
                  options={options.map((o) => ({ key: o.key, label: o.label, group: o.key.startsWith('element:') ? 'Elements' : 'Coordinate axes' }))}
                  placeholder="Nothing — one row"
                  testId="pattern-axis2"
                  onChange={(key) => set({ axis2: options.find((o) => o.key === key)?.ref ?? null })}
                  onHover={(key) => hintAxis(key, options, chosen)}
                />
              </label>
              {d.axis2 && (
                <>
                  <button className="chip nominal" data-test="pattern-axis2-clear" title="One row only — no second direction" onClick={() => set({ axis2: null })}>
                    × one row
                  </button>
                  <Num label="Rows" unit="" testId="pattern-count2" slot="count2" value={d.count2} onCommit={(v) => set({ count2: Math.max(1, Math.round(Math.abs(v))) })} hint="Rows along the second direction, the first counted — a grid" />
                  <Num label="Row spacing" testId="pattern-step2" slot="step2" value={d.step2} nominal="length" onCommit={(v) => set({ step2: Math.abs(v) })} hint="The distance from one row to the next" />
                </>
              )}
            </>
          )}
        </>
      )
      break
    }
    case 'import':
      fields = (
        <>
          <div className="field">
            <span>File</span>
            <span className="picked" data-test="import-file">
              {d.file ? `${d.file.name} · ${fileSize(d.file.size)}` : 'No file chosen'}
            </span>
          </div>
          <div className="toolrow">
            <StepFileKey testId="import-choose" title="Read another STEP or IGES file in this one's place — the features after it keep their picks where they still find them" onFile={(file) => set({ file })}>
              {d.file ? 'Another file…' : 'Choose a STEP file…'}
            </StepFileKey>
          </div>
          <p className="hint" data-test="import-about">
            A body for every solid in the file, in the frame the file was drawn in, named as the file names its parts. Put them in place with <b>Move body</b>.
          </p>
        </>
      )
      break
    case 'moveBody': {
      const picked = d.bodies.map((id) => bodies.find((b) => b.id === id)?.name ?? features.find((f) => f.id === id)?.name ?? `body ${id}`)
      const others = bodies.filter((b) => !d.bodies.includes(b.id))
      const axis = (key: 'translate' | 'rotate', i: number, v: number) => {
        const next = [...d[key]] as Vec3
        next[i] = v
        set({ [key]: next })
      }
      fields = (
        <>
          <div className="field">
            <span>{d.bodies.length === 1 ? 'Body' : 'Bodies'}</span>
            <span className="picked" data-test="move-body-bodies">
              {d.bodies.length === 0 ? 'Click the bodies to move on the part, or their rows in the body list' : picked.join(', ')}
              {d.bodies.length > 0 && <ClearPicks kind="move-body" />}
            </span>
          </div>
          {others.length > 0 && (
            <label className="field">
              <span>Add</span>
              <select data-test="move-body-add" value="" onChange={(e) => e.target.value !== '' && re.getState().setMoveBodies([...d.bodies, Number(e.target.value)])}>
                <option value="">{d.bodies.length === 0 ? 'Or choose a body…' : 'Another body…'}</option>
                {others.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="checkrow" title="Leave the bodies where they are and move copies of them — bodies of their own">
            <input type="checkbox" data-test="move-body-copy" checked={d.copy} onChange={(e) => set({ copy: e.target.checked })} />
            <span>Copy — move a copy, the body stays where it is</span>
          </label>
          <XyzField label="Move" kind="length" slot="translate" value={d.translate} testId="move-body-translate" hint="How far along the part's X, Y and Z, after the turn — the arrows on the part drag them" onCommit={(i, v) => axis('translate', i, v)} />
          <XyzField label="Turn" unit="°" kind="angle" slot="rotate" value={d.rotate} testId="move-body-rotate" hint="Degrees about X, then about Y, then about Z, each through the middle of the bodies as they were picked — the rings on the part drag them; each ring stands about the axis its angle turns about" onCommit={(i, v) => axis('rotate', i, v)} />
          <label className="field" title="Scale body: the bodies made larger or smaller by this factor, the same in X, Y and Z, about the middle of the bodies as picked">
            <span>Scale</span>
            <input type="number" step="any" min="0" data-test="move-body-scale" value={d.scale ?? 1} onChange={(e) => { const v = Number(e.target.value); if (Number.isFinite(v) && v > 0) set({ scale: v }) }} />
          </label>
          <div className="toolrow">
            <button data-test="move-body-reset" disabled={d.translate.every((v) => v === 0) && d.rotate.every((v) => v === 0) && (d.scale ?? 1) === 1} title="Put the bodies back where they stood: every distance and angle zero, the scale 1" onClick={() => set({ translate: [0, 0, 0], rotate: [0, 0, 0], scale: undefined, exprs: undefined })}>
              Reset
            </button>
          </div>
          <p className="hint" data-test="move-body-pivot">
            Turned about {d.pivot.map((v) => lenBare(v, len.units, 2)).join(', ')} — the middle of the {d.bodies.length === 1 ? 'body' : 'bodies'} as picked.
          </p>
        </>
      )
      break
    }
    case 'duplicateFace':
      // Added and edited through the commands (reverse.feature.add,
      // reverse.feature.update): the box only reads it out.
      fields = (
        <p className="hint" data-test="duplicate-face-faces">
          {d.faces.length} face{d.faces.length === 1 ? '' : 's'} copied into a sheet body of its own, the source body unchanged.
        </p>
      )
      break
    case 'offsetBody':
      fields = (
        <>
          {bodySelect(d.body, (body) => set({ body }))}
          <Num label="Distance" testId="offset-body-distance" slot="distance" value={d.distance} nominal="length" onCommit={(v) => set({ distance: v })} hint="How far all round — out, or in with a negative one. The convex edges come out rounded, as an offset rounds them" />
          <label className="checkrow" title="Leave the body as it is and make the offset a body of its own — a keep-out round a part, or what is cut from a case to hold it with clearance (Combine, Cut by, the offset as the tool)">
            <input type="checkbox" data-test="offset-body-keep" checked={d.keep} onChange={(e) => set({ keep: e.target.checked })} />
            <span>Keep the body — the offset a new one</span>
          </label>
          <p className="hint">{d.keep ? 'Cut it from a case with Combine to leave a pocket with the clearance.' : 'The body becomes the offset.'}</p>
        </>
      )
      break
    case 'boolean':
      fields = (
        <>
          {bodySelect(d.body, (body) => set({ body }))}
          <label className="field">
            <span>Operation</span>
            <select data-test="boolean-op" value={d.op} onChange={(e) => set({ op: e.target.value as 'join' | 'cut' | 'intersect' })}>
              <option value="join">Join</option>
              <option value="cut">Cut by</option>
              <option value="intersect">Intersect with</option>
            </select>
          </label>
          {bodySelect(d.tool, (tool) => set({ tool }), 'Tool', 'boolean-tool')}
          <label className="checkrow" title="Keep the tool as a body of its own after the combine, as it was — the body is joined, cut or intersected with a copy of it">
            <input type="checkbox" data-test="boolean-keep" checked={d.keep} onChange={(e) => set({ keep: e.target.checked })} />
            <span>Keep the tool body</span>
          </label>
          <p className="hint">{d.keep || (bodies.find((b) => b.id === d.body)?.surface && d.op !== 'join') ? 'The tool body stays as it is, beside the result.' : 'The tool body goes into the result.'}</p>
          {bodies.find((b) => b.id === d.body)?.surface && (
            <p className="hint" data-test="boolean-sheet">
              {d.op === 'join' ? 'A sheet joins a sheet: the two are sewn into one where they meet edge to edge — split each by the other first.' : `The sheet is trimmed to the part of it ${d.op === 'intersect' ? 'inside' : 'outside'} the solid tool, and stays a sheet for Thicken; the tool stays a body, to trim another sheet with.`}
            </p>
          )}
        </>
      )
      break
    case 'surface': {
      // What a plane or a cylinder can be held to: the part's planes, the
      // measured elements, and the planes and cylinders fitted before this
      // one in the list — every one of them, for a surface that is new.
      const at = d.featureId === undefined ? features.length : features.findIndex((f) => f.id === d.featureId)
      const holds: { key: string; name: string; kind: 'plane' | 'axis' }[] = [
        ...constrainRefs(elements).map((r) => ({ key: r.key, name: r.name, kind: r.kind })),
        ...features.slice(0, at < 0 ? features.length : at).flatMap((f) => (f.kind === 'surface' && (f.shape === 'plane' || f.shape === 'cylinder') ? [{ key: `surface:${f.id}`, name: f.name, kind: f.shape === 'plane' ? ('plane' as const) : ('axis' as const) }] : [])),
      ]
      const holdValue = d.constrain.mode === 'force' ? `${d.constrain.relation}|${d.constrain.ref}` : d.constrain.mode
      fields = (
        <>
          <SurfaceSelection region={d.region} shape={d.awaitingType ? null : d.shape} choose={shape => {
            if (shape === d.shape && !d.awaitingType) return
            set({
              shape, awaitingType: false,
              ...(d.useShapeExpansion ? { fit: { ...d.fit, expandPct: shape === 'cylinder' ? 55 : INTERACTIVE_SURFACE_FIT.expandPct } } : {}),
              constrain: shape !== d.shape && d.constrain.mode === 'force' ? { mode: 'free' } : d.constrain,
            })
          }} />
          {!d.awaitingType && (d.shape === 'plane' || d.shape === 'cylinder') && (
            <label className="field">
              <span>Hold to</span>
              <select
                data-test="surface-constrain"
                value={holdValue}
                onChange={(e) => {
                  const v = e.target.value
                  if (v === 'auto' || v === 'free') set({ constrain: { mode: v } })
                  else set({ constrain: { mode: 'force', relation: v.slice(0, v.indexOf('|')) as Relation, ref: v.slice(v.indexOf('|') + 1) } })
                }}
              >
                <option value="auto">Auto — what it lands near</option>
                <option value="free">Nothing — the free fit</option>
                {holds.map((h) =>
                  relationsFor(d.shape === 'plane' ? 'plane' : 'cylinder', h.kind).map((relation) => (
                    <option key={`${relation}|${h.key}`} value={`${relation}|${h.key}`}>
                      {relationWords(d.shape === 'plane' ? 'plane' : 'cylinder', relation, h.kind)} {h.name}
                    </option>
                  )),
                )}
              </select>
            </label>
          )}
          {!d.awaitingType && (d.shape === 'freeform' ? (
            <SurfaceFitFields d={d} set={set} />
          ) : (
            <Num label="Expand by" unit="%" testId="surface-expand" value={d.fit.expandPct} onCommit={(v) => set({ useShapeExpansion: false, fit: { ...d.fit, expandPct: Math.min(200, Math.max(0, Math.abs(v))) } })} hint="How far past the region the surface reaches, as a share of its extent — it has to meet its neighbours for the trim" />
          ))}
        </>
      )
      break
    }
    case 'network':
      fields = <NetworkFields d={d} />
      break
    case 'trim': {
      if (d.sewOnly) {
        fields = <fieldset><legend>Surfaces to sew</legend>
          {objectBodies({ bodies, features, results }, d.featureId).filter(b => b.surface).map(body => {
            const checked = d.tools.some(t => t.kind === 'body' && t.id === body.id)
            return <label className="checkrow" key={body.id}><input type="checkbox"
              data-test={`sew-body-${body.id}`} checked={checked}
              onChange={() => set({ tools: checked ? d.tools.filter(t => t.id !== body.id)
                : [...d.tools, { kind: 'body', id: body.id }] })} />{body.name}</label>
          })}
        </fieldset>
        break
      }
      const has = (t: TrimTool) => d.tools.some((x) => x.kind === t.kind && x.id === t.id)
      const toggle = (t: TrimTool) => {
        const tools = has(t) ? d.tools.filter((x) => !(x.kind === t.kind && x.id === t.id)) : [...d.tools, t]
        resetTrimDisplay()
        set({ tools, corrections: undefined, ...(d.removed ? { removed: d.removed.filter(p => tools.some(t => t.kind === 'body' && t.id === p.body)) } : {}), ...(d.toleranceTyped ? {} : { tolerance: trimToleranceFor(tools, results) }) })
      }
      const prior = d.featureId === undefined ? features : features.slice(0, features.findIndex(f => f.id === d.featureId))
      const availableSketches = sketches.filter(s => prior.includes(s) && !s.suppressed && s.sketch.entities.some(e =>
        !e.construction && (e.kind === 'line' || e.kind === 'circle' || e.kind === 'arc' || e.kind === 'spline')))
      const manualTool = (t: TrimTool) => t.kind === 'sketch' || (t.kind === 'body' && bodies.some(b => b.id === t.id && b.surface))
      const surfaces = bodies.filter((b) => b.id !== d.featureId && (!d.removed || b.surface))
      const solids = d.removed ? [] : elements.filter((e) => e.fit && (e.fit.kind === 'plane' || e.fit.kind === 'cylinder' || e.fit.kind === 'cone' || e.fit.kind === 'sphere' || e.fit.kind === 'torus'))
      fields = (
        <>
          <fieldset>
            <legend>Automatic Trimming</legend>
            <Num label="Tolerance (±)" testId="trim-tolerance" slot="tolerance" value={d.tolerance} onCommit={(v) => set({ tolerance: Math.abs(v), toleranceTyped: true })} hint="How far a face's sampled point may lie from the scan and still count as on it; the default uses the scan's longest dimension" />
          <p className="hint" data-test="trim-tolerance-source">
            {d.toleranceTyped ? 'Tolerance as typed.' : (() => {
              const source = trimToleranceSource(d.tools, results)
              return source.kind === 'scan' ? `0.5 % of the scan’s longest side (${mm(source.span)}), to a tenth of a millimetre.`
                : source.kind === 'fits' ? 'Three times the median σ of the fitted surfaces in the set.' : `No fitted surface in the set — ${mm(DEFAULT_SPLIT_TOLERANCE_MM)} to start.`
            })()}
          </p>
          <Num label="Overlap" unit="%" testId="trim-overlap" slot="overlap" value={Math.round(d.overlap * 100)} onCommit={(v) => set({ overlap: Math.min(1, Math.abs(v) / 100) })} hint="The share of a face's samples that must lie on the scan for the face to be kept" />
            <input type="range" aria-label="Overlap with reference mesh" min="0" max="100" step="10" value={Math.round(d.overlap * 100)} onChange={e => set({ overlap: Number(e.target.value) / 100 })} />
            <button type="button" className="block" data-test="trim-auto" disabled={!scanLoaded || !d.tools.length} onClick={() => { resetTrimDisplay(); set({ singleOpenPath: true, removed: undefined, corrections: undefined }) }}>Apply Automatic Trimming</button>
          </fieldset>
          <label className="field"><span>Trim method</span><select data-test="trim-method" value={d.removed ? 'manual' : 'scan'} onChange={e => { resetTrimDisplay(); set(e.target.value === 'manual'
            ? { removed: [], corrections: undefined, tools: d.tools.filter(manualTool) }
            : { removed: undefined, corrections: undefined }) }}>
            <option value="scan" disabled={!scanLoaded}>Automatic · keep on scan</option><option value="manual">Manual · remove pieces</option>
          </select></label>
          <label className="field"><span>Display</span><select data-test="trim-view" value={display.view} disabled={preview.status !== 'ok' || !preview.trim?.pieces} onChange={e => useTrimDisplay.setState({ view: e.target.value as TrimView })}>
            <option value="remaining">Show Remaining Surfaces</option><option value="removed">Show Removed Surfaces</option><option value="all">Show All Surfaces</option>
          </select></label>
          <label className="checkrow"><input type="checkbox" data-test="trim-wireframe" checked={display.wireframe} disabled={preview.status !== 'ok' || !preview.trim?.pieces} onChange={e => useTrimDisplay.setState({ wireframe: e.target.checked })} />Show shapes wireframes</label>
          <fieldset><legend>Visibility</legend>
            {d.tools.filter(t => t.kind === 'body').map(t => <button className="block" type="button" key={t.id} aria-pressed={!display.hidden.includes(t.id)} data-test={`trim-visible-${t.id}`} disabled={preview.status !== 'ok' || !preview.trim?.pieces}
              onClick={() => useTrimDisplay.setState({ hidden: display.hidden.includes(t.id) ? display.hidden.filter(id => id !== t.id) : [...display.hidden, t.id] })}>
              {display.hidden.includes(t.id) ? '○' : '●'} {bodies.find(b => b.id === t.id)?.name}
            </button>)}
            <button type="button" data-test="trim-swap" disabled={preview.status !== 'ok' || !preview.trim?.pieces} onClick={() => useTrimDisplay.setState({ hidden: d.tools.filter(t => t.kind === 'body' && !display.hidden.includes(t.id)).map(t => t.id) })}>Swap visible</button>
          </fieldset>
          <details open><summary>Trim inputs <b data-test="trim-count">{d.tools.length} of {surfaces.length + solids.length + availableSketches.length}</b></summary>
          <div className="checklist" data-test="trim-tools">
            {surfaces.map((b) => (
              <label key={`b${b.id}`} className="checkrow">
                <input type="checkbox" data-test={`trim-tool-body-${b.id}`} checked={has({ kind: 'body', id: b.id })} onChange={() => toggle({ kind: 'body', id: b.id })} />
                <span>
                  {b.name}
                  {results[b.id]?.surface ? ` · σ ${len.fmt(results[b.id]!.surface!.rms, 3)}` : b.surface ? '' : ' · solid'}
                </span>
              </label>
            ))}
            {availableSketches.map(s => (
              <label key={`s${s.id}`} className="checkrow">
                <input type="checkbox" data-test={`trim-tool-sketch-${s.id}`} checked={has({ kind: 'sketch', id: s.id })} disabled={d.tools.some(t => t.kind === 'sketch' && t.id !== s.id)} onChange={() => toggle({ kind: 'sketch', id: s.id })} />
                <span>{s.name}</span>
              </label>
            ))}
            {solids.map((e) => (
              <label key={`e${e.id}`} className="checkrow">
                <input type="checkbox" data-test={`trim-tool-element-${e.id}`} checked={has({ kind: 'element', id: e.id })} onChange={() => toggle({ kind: 'element', id: e.id })} />
                <span>
                  {e.name} · {e.fit!.kind}
                </span>
              </label>
            ))}
            {surfaces.length + solids.length === 0 && <p className="hint">No surface to close yet — fit surfaces here, or planes and cylinders in 3D Measure.</p>}
          </div>
          </details>
          <div className="toolrow">
            <label className="checkrow" title="Merge adjacent same-domain faces when forming a solid"><input data-test="trim-merge" type="checkbox" checked={d.mergeFaces !== false} onChange={e => set({mergeFaces: e.target.checked})} />Merge faces</label>
            <label className="checkrow" title="Keep disconnected components in one result body"><input data-test="trim-group" type="checkbox" checked={d.groupFaces !== false} onChange={e => set({groupFaces: e.target.checked})} />Group faces</label>
          </div>
          <p className="hint" role="status">{d.tools.length < 2 ? 'Choose the surfaces to trim in the viewport or input list.' : display.view === 'removed' ? 'Click a removed piece to restore it.' : display.view === 'all' ? 'Click a remaining piece to remove it or a removed piece to restore it.' : 'Click a piece to remove it. Hover to highlight the piece.'}</p>
          <div className="toolrow">
            <button type="button" data-test="trim-undo-pick" disabled={!display.history.length && !d.removed?.length && !d.corrections?.length} onClick={() => {
              const previous = display.history.at(-1)
              useTrimDisplay.setState({ history: display.history.slice(0, -1) })
              set(previous ?? (d.removed ? { removed: d.removed.slice(0, -1) } : { corrections: d.corrections?.slice(0, -1) }))
            }}>Undo last pick</button>
            <button type="button" data-test="trim-reset" disabled={!d.tools.every(manualTool)} onClick={() => { resetTrimDisplay(); set({ removed: [], corrections: undefined }) }}>Reset Trim</button>
          </div>
        </>
      )
      break
    }
  }
  const bodyNamedNow = ('body' in d && d.body !== null ? bodies.find((b) => b.id === d.body)?.name : null) ?? 'This body'
  const bodyNamed = 'body' in d && d.body !== null ? (bodies.find((b) => b.id === d.body)?.name ?? features.find((f) => f.id === d.body)?.name) : null
  return (
    <div className="draftbox" data-test={`${testKind}-editor`}>
      <div className="sec-head">{d.kind === 'trim' ? (d.sewOnly ? 'Sew surfaces' : 'Trim selected objects') : d.featureId !== undefined ? `Edit ${d.name ?? title[d.kind]}` : d.kind === 'fillet' || d.kind === 'chamfer' ? 'Fillet / Chamfer' : d.kind === 'import' || d.kind === 'moveBody' ? title[d.kind] : `New ${title[d.kind].toLowerCase()}`}</div>
      {d.featureId !== undefined && <NameField value={d.name ?? ''} testId={`${testKind}-name`} onChange={(name) => set({ name })} />}
      {fields}
      {needsSolid && (
        <p className="hint warn" role="status" data-test="needs-solid">
          {bodyNamedNow} is a surface, and {title[d.kind]} works on a solid. Thicken makes a surface a solid of a thickness; Sew closes surfaces that meet all round into one.
        </p>
      )}
      {edgeTool && errors.grip && <p className="hint warn" role="status" data-test="grip-size-error">{errors.grip}</p>}
      {edgeTool && <div className="toolrow">
        <button type="button" data-test={`${d.kind}-reset`} onClick={() => { re.getState().clearDraftPicks(); setAppliedDraft(null) }}>Reset</button>
        <button type="button" data-test={`${d.kind}-apply`}
        title="Show the preview at the displayed size" disabled={invalidSize || !ready || building || preview.status === 'building'}
        onClick={() => {
          if (!edgePreviewReady) re.getState().setFeatureDraft({})
          setAppliedDraft(re.getState().featureDraft)
        }}>Apply</button></div>}
      {edgeTool && <FinishingAnalysis key={d.kind} kind={d.kind} />}
      {edgeTool && appliedDraft === d && preview.status === 'ok' && edgePreviewReady && (
        <p role="status" className="hint" data-test={`${d.kind}-applied`}>
          Preview applied. Choose OK to {d.featureId === undefined ? 'add the feature' : 'save changes'}.
        </p>
      )}
      {edgeTool && d.chain && d.edges.length > 0 && preview.status === 'failed' && (
        <button type="button" className="block" data-test={`${d.kind}-picked-only`} onClick={() => set({ chain: false })}>
          Retry with selected edges only
        </button>
      )}
      {!planned && !leaning && <PreviewLine preview={ready ? preview : { status: 'idle' }} testPrefix={testKind} manualTrim={d.kind === 'trim' && !!d.removed} />}
      {!edgeTool && d.kind !== 'trim' && (d.kind !== 'surface' || ready) && !planned && !leaning && <AnalysisRow testPrefix={testKind} />}
      {d.kind === 'surface' && d.featureId === undefined && !offerTrim && (
        <button type="button" className="block" data-test="surface-create-stay" data-confirm="0"
          disabled={!ready || preview.status !== 'ok' || !preview.surface}
          onClick={() => re.getState().commitFeature('nextSurface')}>
          Create &amp; Stay
        </button>
      )}
      {(d.kind === 'fillet' || d.kind === 'chamfer') && d.featureId === undefined && (
        <button type="button" className="block" data-test={`${d.kind}-create-stay`}
          disabled={!canRequest || building || !!pending}
          onClick={() => confirm(true)}>Create &amp; Stay</button>
      )}
      {pending?.draft === d && <p role="status" className="hint">Creating when the preview is ready…</p>}
      {offerTrim ? (
        <button type="button" className="primary block" data-test="surface-trim-fitted"
          disabled={building} onClick={trimFittedSheets}>
          Trim fitted surfaces ({trimCount})
        </button>
      ) : <button className="primary block" data-test={`${testKind}-create`} disabled={!canRequest || (edgeTool && (building || !!pending))} title="Enter does the same" onClick={() => confirm()}>
        {d.kind === 'trim' || edgeTool ? 'OK' : d.featureId !== undefined
          ? 'Save changes'
          : planned
            ? d.kind === 'moveFace' && d.faces.length > 1
              ? 'Move the faces'
              : 'Move the face'
            : d.kind === 'import'
              ? 'Import'
              : d.kind === 'moveBody'
                ? `${d.copy ? 'Copy' : 'Move'} the ${d.bodies.length > 1 ? 'bodies' : 'body'}`
                : d.kind === 'deleteFace'
                  ? `Delete the ${d.faces.length === 1 ? 'face' : 'faces'}${bodyNamed ? ` of ${bodyNamed}` : ''}`
                  : `Create ${title[d.kind].toLowerCase()}${bodyNamed ? ` on ${bodyNamed}` : ''}`}
      </button>}
      <div className="toolrow">
        <button data-test={`${testKind}-cancel`} onClick={() => re.getState().cancelFeature()}>
          {betweenFits ? 'Done' : 'Cancel'}
        </button>
      </div>
    </div>
  )
}
