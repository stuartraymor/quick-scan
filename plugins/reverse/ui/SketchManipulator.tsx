// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useMemo, useRef } from 'react'
import type { FlatScene } from '../../../src/viewer/FlatScene'
import type { Vec2 } from '../../../src/core/flat/types'
import { detached, rotateEntity, translateEntity } from '../core/drag'
import { anchorPoint, anchorsOf, cloneSketch, entityPolyline, sketchBounds, type SketchEntity } from '../core/sketch'
import { datumTraces } from '../core/datums'
import { solveSketch, type Pull } from '../core/solver'
import { useSketchPresentation } from '../state/sketchPresentation'
import { useReverse } from '../state/reStore'

type Handle = 'x' | 'y' | 'plane' | 'rotate'

/** Sheet-space translation and rotation of the current selection. The preview
 * and final edit share the solver, including fixed anchors and sheet datums. */
export function SketchManipulator({ scene }: { scene: FlatScene | null }) {
  const enabled = useSketchPresentation(s => s.manipulator)
  const tool = useReverse(s => s.sketchDraft?.tool)
  const entities = useReverse(s => s.sketchDraft?.sketch.entities)
  const selection = useReverse(s => s.sketchDraft?.selection)
  const svg = useRef<SVGSVGElement>(null)
  const grip = useRef<SVGGElement>(null)
  const preview = useRef<SVGPathElement>(null)
  const pieces = useMemo(() => enabled && tool === 'select' && selection && entities
    ? entities.filter(e => selection.includes(e.id))
    : [], [enabled, tool, selection, entities])
  useEffect(() => {
    const draft = useReverse.getState().sketchDraft
    const el = svg.current, group = grip.current, path = preview.current
    if (!scene || !draft || !el || !group || !path || !pieces.length) return
    const bounds = sketchBounds({ entities: pieces })
    if (!bounds) return
    const pivot: Vec2 = [(bounds.min[0] + bounds.max[0]) / 2, (bounds.min[1] + bounds.max[1]) / 2]
    const ids = new Set(pieces.filter(e => !e.fixed).map(e => e.id))
    let drag: { handle: Handle; origin: Vec2; pointer: number } | null = null
    let pending: Vec2 | null = null, frame = 0, position = ''
    const moved = (e: SketchEntity, delta: Vec2, angle: number) => {
      const free = detached(e)
      if (!angle) return translateEntity(free, delta)
      return translateEntity(rotateEntity(translateEntity(free, [-pivot[0], -pivot[1]]), angle), pivot)
    }
    const candidate = (at: Vec2, quick: boolean) => {
      if (!drag || !ids.size) return
      const { origin, handle } = drag
      const delta: Vec2 = [handle === 'y' ? 0 : at[0] - origin[0], handle === 'x' ? 0 : at[1] - origin[1]]
      const angle = handle === 'rotate' ? Math.atan2(at[1] - pivot[1], at[0] - pivot[0]) - Math.atan2(origin[1] - pivot[1], origin[0] - pivot[0]) : 0
      if (handle === 'rotate' ? Math.abs(angle) < 1e-10 : Math.hypot(...delta) < 1e-10) return
      const next = cloneSketch(draft.sketch), pull: Pull[] = []
      next.entities = next.entities.map(e => {
        if (!ids.has(e.id)) return e
        const target = moved(e, delta, angle)
        for (const key of anchorsOf(target)) pull.push({ anchor: { entity: e.id, at: key }, to: anchorPoint(target, key) })
        return target
      })
      const report = solveSketch(next, { pull, quick, rest: draft.sketch.entities, datums: datumTraces(draft.frame) })
      return report.ok ? next : undefined
    }
    const paint = () => {
      const rect = el.getBoundingClientRect(), origin = scene.sheetScreenPoint(pivot)
      if (origin) {
        const transform = 'translate(' + (origin.x - rect.left) + ' ' + (origin.y - rect.top) + ')'
        if (transform !== position) { group.setAttribute('transform', transform); position = transform }
      }
      if (pending) {
        const next = candidate(pending, true)
        pending = null
        path.setAttribute('d', next?.entities.filter(e => ids.has(e.id)).map(e =>
          entityPolyline(e).map((p, i) => {
            const xy = scene.sheetScreenPoint(p)
            return xy ? (i ? 'L' : 'M') + (xy.x - rect.left) + ' ' + (xy.y - rect.top) : ''
          }).join(' ')
        ).join(' ') ?? '')
      }
      frame = 0
    }
    const requestPaint = () => { if (!frame) frame = requestAnimationFrame(paint) }
    const down = (event: PointerEvent) => {
      const handle = (event.target as SVGElement).closest('[data-handle]')?.getAttribute('data-handle') as Handle | null
      const origin = scene.sheetPoint(event.clientX, event.clientY)
      if (!handle || !origin || !ids.size || event.button !== 0 || drag) return
      event.preventDefault(); event.stopPropagation()
      drag = { handle, origin, pointer: event.pointerId }
      el.setPointerCapture(event.pointerId)
    }
    const move = (event: PointerEvent) => {
      if (drag?.pointer === event.pointerId) {
        pending = scene.sheetPoint(event.clientX, event.clientY)
        requestPaint()
      }
    }
    const cancel = () => { drag = null; pending = null; path.setAttribute('d', '') }
    const finish = (event: PointerEvent) => {
      if (drag?.pointer !== event.pointerId) return
      const at = scene.sheetPoint(event.clientX, event.clientY)
      const next = at && candidate(at, false)
      cancel()
      if (next && useReverse.getState().sketchDraft?.sketch === draft.sketch) {
        useReverse.getState().setSketch(next, undefined, true)
        useReverse.setState(s => s.sketchDraft ? { sketchDraft: { ...s.sketchDraft, selection: [...draft.selection] } } : {})
      }
    }
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape' && drag) cancel() }
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', finish); el.addEventListener('pointercancel', cancel)
    el.addEventListener('lostpointercapture', cancel); window.addEventListener('keydown', key)
    const host = el.parentElement
    host?.addEventListener('sketchviewchange', requestPaint)
    const resize = new ResizeObserver(requestPaint)
    resize.observe(el)
    paint()
    return () => {
      host?.removeEventListener('sketchviewchange', requestPaint); resize.disconnect()
      cancelAnimationFrame(frame); cancel()
      el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', finish); el.removeEventListener('pointercancel', cancel)
      el.removeEventListener('lostpointercapture', cancel); window.removeEventListener('keydown', key)
    }
  }, [scene, pieces])
  if (!pieces.length) return null
  return <svg ref={svg} data-test="sketch-manipulator" aria-label="Sketch manipulator" style={{ position:'absolute', inset:0, width:'100%', height:'100%', zIndex:5, pointerEvents:'none' }}>
    <path ref={preview} fill="none" stroke="#ffda63" strokeWidth="2" strokeDasharray="4 3"/>
    <g ref={grip} style={{pointerEvents:'visiblePainted',cursor:'grab',touchAction:'none'}}>
      <path data-handle="x" aria-label="Move along X" fill="#cf4242" d="M25 -2 H52 V-5 L65 0 L52 5 V2 H25 Z"/>
      <path data-handle="y" aria-label="Move along Y" fill="#41bd54" d="M-2 -25 V-52 H-5 L0 -65 L5 -52 H2 V-25 Z"/>
      <rect data-handle="plane" aria-label="Move in plane" x="9" y="-34" width="25" height="25" fill="#d5d3ca" stroke="#aaa99f"/>
      <path data-handle="rotate" aria-label="Rotate about selection" d="M14 -51 A53 53 0 0 1 51 -14" stroke="#6584ff" strokeWidth="6" fill="none"/>
    </g>
  </svg>
}
