// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useRef } from 'react'
import type { Vec2 } from '../../../src/core/flat/types'
import type { FlatScene } from '../../../src/viewer/FlatScene'
import { normalize2, sub2 } from '../../../src/core/flat/vec2'
import { extrapolateLineEnd, lineDragCrossings } from '../core/snap'
import type { SketchArc, SketchLine } from '../core/sketch'
import { outwardTangent, tangentArc } from '../core/draw'
import { anchorPoint, entityOf, entityPolyline, nearestOnEntity, emptySketch, type SketchEntity } from '../core/sketch'
import { middleLineEnds, slotFromSide, trimAt } from '../core/sketchEdits'
import { useReverse } from '../state/reStore'
import { addDirectedSketchArc, addSketchSlotFromSide, addSketchTangentArc, middleLineSketchSelection, trimSketchStroke } from '../state/sketchExtraTools'
import { useBrushingPage } from './useBrushingPage'
import { drawOnChange, sheetViewKey } from './sheetFollow'
import { useSketchPresentation } from '../state/sketchPresentation'

type End = { entity: number; at: 'a' | 'b'; point: Vec2 }
const distance = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1])

/** Tool-owned SVG ghost, with native capture on its parent for left input only.
 * Wheel and middle/right navigation are left with the existing sheet. */
export function SketchExtraOverlay({ scene }: { scene: FlatScene | null }) {
  const tool = useSketchPresentation(s => s.tool)
  useBrushingPage(tool === 'trim')
  const svg = useRef<SVGSVGElement>(null)
  const ghost = useRef<SVGPathElement>(null), highlight = useRef<SVGPathElement>(null), guide = useRef<SVGPathElement>(null)
  const label = useRef<SVGTextElement>(null)
  useEffect(() => {
    const el = svg.current, host = el?.parentElement
    if (!tool || !scene || !el || !host) return
    let cursor: Vec2 | null = null, points: Vec2[] = [], firstLine: number | null = null, start: End | null = null
    // Bumped by every pointer handler: what they change is what is drawn.
    let down = false, version = 0, pointer: number | null = null
    let extension: { line: SketchLine | SketchArc; end: 'a' | 'b'; press: Vec2; crossings: Vec2[] } | null = null
    let stroke: Vec2[] = []
    const previousCursor = host.style.cursor
    host.style.cursor = 'crosshair'
    const error = (message: string | null) => useReverse.setState(s => s.sketchDraft ? { sketchDraft: { ...s.sketchDraft, error: message } } : {})
    const radius = () => Math.max(1e-7, scene.unitsPerScreenPx() * 10)
    const pickPiece = (p: Vec2, linesOnly = false) => {
      const draft = useReverse.getState().sketchDraft
      let best: SketchEntity | null = null, miss = radius()
      for (const e of draft?.sketch.entities ?? []) {
        if (linesOnly && e.kind !== 'line') continue
        const hit = nearestOnEntity(e, p)
        if (hit.dist < miss) { best = e; miss = hit.dist }
      }
      return best
    }
    const pickEnd = (p: Vec2): End | null => {
      let best: End | null = null, miss = radius()
      for (const e of useReverse.getState().sketchDraft?.sketch.entities ?? []) {
        if (e.kind !== 'line' && !(tool === 'extrapolate' && e.kind === 'arc')) continue
        for (const at of ['a', 'b'] as const) {
          const point = anchorPoint(e, at), d = distance(point, p)
          if (d < miss) { best = { entity: e.id, at, point }; miss = d }
        }
      }
      return best
    }
    const protectedControls = 'button,input,textarea,select,[contenteditable="true"]'
    const editable = (target: EventTarget | null) => target instanceof Element && Boolean(target.closest(tool === 'trim' ? protectedControls : protectedControls + ',.viewport-label'))
    const appendStroke = (e: PointerEvent) => {
      for (const ev of [...(e.getCoalescedEvents?.() ?? []), e]) {
        const p = scene.sheetPoint(ev.clientX, ev.clientY)
        if (p && (!stroke.length || distance(stroke[stroke.length - 1], p) > scene.unitsPerScreenPx() * .25)) stroke.push(p)
      }
    }
    const clickAt = (p: Vec2) => {
      if (tool === 'extrapolate') {
        const grip = pickEnd(p), draft = useReverse.getState().sketchDraft
        const line = grip && draft ? entityOf(draft.sketch, grip.entity) : null
        if ((line?.kind === 'line' || line?.kind === 'arc') && !line.fixed && !line.projected && grip && draft) {
          extension = { line, end: grip.at, press: p, crossings: line.kind === 'line' ? lineDragCrossings(line, draft.sketch) : [] }
        }
        return
      }
      if (tool === 'slot') {
        if (points.length === 0) points = [p]
        else if (points.length === 1) {
          if (distance(points[0], p) < radius() * .1) { error('Pick a different second slot centre.'); return }
          points.push(p)
        } else if (addSketchSlotFromSide(points[0], points[1], p)) points = []
        return
      }
      if (tool === 'middle') {
        const line = pickPiece(p, true)
        if (!line) { error('Click a line for the middle-line construction.'); return }
        if (firstLine === null) {
          firstLine = line.id
          useReverse.setState(s => s.sketchDraft ? { sketchDraft: { ...s.sketchDraft, selection: [line.id], error: null } } : {})
        } else if (firstLine !== line.id) {
          useReverse.setState(s => s.sketchDraft ? { sketchDraft: { ...s.sketchDraft, selection: [firstLine!, line.id] } } : {})
          if (middleLineSketchSelection()) firstLine = null
        }
        return
      }
      if (tool === 'tangentArc') {
        if (!start && !points.length) {
          start = pickEnd(p)
          if (!start) points = [p]
          return
        }
        if (!start && points.length === 1) {
          if (distance(points[0], p) < radius() * .1) { error('Click away from the start to set a tangent direction.'); return }
          points.push(p)
          error(null)
          return
        }
        const end = pickEnd(p), q = end?.point ?? p
        const made = start
          ? addSketchTangentArc(start.entity, start.at, q, end ?? undefined)
          : addDirectedSketchArc(points[0], sub2(points[1], points[0]), q, end ?? undefined)
        if (made) { start = null; points = [] }
      }
    }
    const extended = (drag: NonNullable<typeof extension>, p: Vec2): SketchLine | SketchArc => {
      const { line, end, press, crossings } = drag
      if (line.kind === 'line') return { ...line, [end]: extrapolateLineEnd(line, end, press, p, radius(), crossings) }
      const angle = end === 'a' ? line.start : line.start + line.sweep
      const motion = sub2(p, press)
      const signedTravel = Math.sign(-Math.sin(angle) * motion[0] + Math.cos(angle) * motion[1]) * Math.hypot(...motion)
      const delta = signedTravel / line.r
      const sweep = line.sweep + (end === 'a' ? -delta : delta)
      if (sweep * line.sweep <= 0 || Math.abs(sweep) >= 2 * Math.PI) return line
      return { ...line, start: line.start + (end === 'a' ? delta : 0), sweep }
    }
    const onDown = (e: PointerEvent) => {
      version++
      if (e.button !== 0 || down || editable(e.target)) return
      const p = scene.sheetPoint(e.clientX, e.clientY)
      if (!p) return
      e.preventDefault(); e.stopImmediatePropagation()
      cursor = p; down = true; pointer = e.pointerId; stroke = tool === 'trim' ? [p] : []
      host.setPointerCapture(e.pointerId)
      clickAt(p)
    }
    const onMove = (e: PointerEvent) => {
      version++
      if (editable(e.target) || (e.buttons !== 0 && !down)) { cursor = null; return }
      cursor = scene.sheetPoint(e.clientX, e.clientY)
      if (down && e.pointerId === pointer && e.buttons === 1) {
        e.preventDefault(); e.stopImmediatePropagation()
        if (tool === 'trim') appendStroke(e)
      }
    }
    const onUp = (e: PointerEvent) => {
      version++
      if (!down || e.button !== 0 || e.pointerId !== pointer) return
      e.preventDefault(); e.stopImmediatePropagation(); down = false; pointer = null
      if (extension) {
        const drag = extension
        const { line, end, press } = drag
        extension = null
        const release = scene.sheetPoint(e.clientX, e.clientY)
        const re = useReverse.getState()
        if (release && distance(press, release) > scene.unitsPerScreenPx()) {
          const origin = anchorPoint(line, end), target = anchorPoint(extended(drag, release), end)
          if (distance(origin, target) > 1e-7 && re.sketchDragStart(origin, 1e-7)) {
            re.sketchDrag(target, radius(), { off: true })
            re.sketchDragEnd()
          }
        }
      }
      if (tool === 'trim') { appendStroke(e); trimSketchStroke(stroke, radius()); stroke = []; ghost.current?.setAttribute('d','') }
      if (host.hasPointerCapture(e.pointerId)) host.releasePointerCapture(e.pointerId)
    }
    const onCancel = (e: PointerEvent) => { version++; if (e.pointerId === pointer) { down = false; pointer = null; cursor = null; stroke = []; extension = null } }
    const onLeave = () => { version++; if (!down) cursor = null }
    const onClick = (e: MouseEvent) => { if (e.button === 0 && !editable(e.target)) { e.preventDefault(); e.stopImmediatePropagation() } }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || (e.target instanceof Element && e.target.matches('input,textarea,select,[contenteditable="true"]'))) return
      e.preventDefault(); e.stopImmediatePropagation()
      useSketchPresentation.getState().setTool(null)
    }
    host.addEventListener('pointerdown', onDown, true); host.addEventListener('pointermove', onMove, true); host.addEventListener('pointerup', onUp, true)
    host.addEventListener('pointercancel', onCancel, true); host.addEventListener('pointerleave', onLeave); host.addEventListener('click', onClick, true)
    window.addEventListener('keydown', onKey, true)
    let trimPreview: { cursor: Vec2; sketch: object; removed: SketchEntity; kept: SketchEntity[] } | null = null
    const render = () => {
      const rect = host.getBoundingClientRect(), draft = useReverse.getState().sketchDraft
      el.setAttribute('viewBox', `0 0 ${rect.width} ${rect.height}`)
      const path = (ps: Vec2[]) => ps.map((p, i) => { const q = scene.sheetScreenPoint(p); return q ? `${i ? 'L' : 'M'}${q.x - rect.left},${q.y - rect.top}` : '' }).join(' ')
      const curves = (es: SketchEntity[]) => es.map(e => path(entityPolyline(e, 96))).join(' ')
      let green = '', red = '', dashed = '', hint = ''
      if (tool === 'extrapolate') {
        hint = 'Drag a line or arc endpoint to extrapolate'
        if (extension && cursor) {
          green = curves([extended(extension, cursor)])
        }
      } else if (tool === 'slot') {
        hint = points.length === 0 ? 'Slot: click the start of the first side' : points.length === 1 ? 'Slot: click the end of the first side' : 'Slot: click the opposite side'
        if (cursor && points.length === 1) dashed = path([points[0], cursor])
        if (cursor && points.length === 2) {
          dashed = path(points)
          const preview = slotFromSide(emptySketch(), points[0], points[1], cursor)
          if (preview.ok) green = curves(preview.sketch.entities)
        }
      } else if (tool === 'middle') {
        hint = firstLine === null ? 'Middle line: click first line' : 'Middle line: click second line'
        const first = draft && firstLine !== null ? entityOf(draft.sketch, firstLine) : null, second = cursor ? pickPiece(cursor, true) : null
        if (first) dashed = curves([first])
        if (second) red = curves([second])
        if (first?.kind === 'line' && second?.kind === 'line' && first.id !== second.id) {
          const ends = middleLineEnds(first, second)
          if (ends) green = path(ends)
        }
      } else if (tool === 'trim') {
        hint = 'Drag across spans to trim. A curve without a cut is deleted.'
        if (down) green = path(stroke)
        if (!down && cursor && draft) {
          if (trimPreview?.cursor !== cursor || trimPreview.sketch !== draft.sketch) {
            const hit = pickPiece(cursor)
            if (hit) {
              const result = trimAt(draft.sketch, hit.id, nearestOnEntity(hit, cursor).point, true)
              trimPreview = { cursor, sketch: draft.sketch, removed: hit, kept: result.ok ? result.sketch.entities.filter(e => result.ids.includes(e.id)) : [] }
            } else trimPreview = null
          }
          if (trimPreview) { red = curves([trimPreview.removed]); dashed = curves(trimPreview.kept) }
        }
      } else if (tool === 'tangentArc') {
        hint = start || points.length === 2 ? 'Click the arc endpoint.' : points.length === 1 ? 'Click to set the tangent direction.' : 'Click a start point or a line endpoint.'
        if (points.length === 1 && cursor) dashed = path([points[0], cursor])
        if (!start && !points.length && cursor) {
          const end = pickEnd(cursor)
          if (end) { const r = radius() * .4; green = path([[end.point[0] - r, end.point[1]], [end.point[0] + r, end.point[1]]]) + ' ' + path([[end.point[0], end.point[1] - r], [end.point[0], end.point[1] + r]]) }
        }
        if ((start || points.length === 2) && cursor && draft) {
          const p = start?.point ?? points[0], q = pickEnd(cursor)?.point ?? cursor
          const line = start && entityOf(draft.sketch, start.entity)
          const t = start ? line && outwardTangent(line, start.at) : normalize2(sub2(points[1], p))
          const arc = t ? tangentArc(p, t, q) : null
          dashed = start ? path([p, q]) : path(points)
          if (arc) green = curves([{ kind: 'arc', id: 0, c: arc.c, r: arc.r, start: arc.start, sweep: arc.sweep }])
        }
      }
      ghost.current?.setAttribute('d', green); highlight.current?.setAttribute('d', red); guide.current?.setAttribute('d', dashed)
      if (label.current) label.current.textContent = hint
    }
    // Drawn again only when the sheet moves, the sketch changes or the
    // pointer does something: not every frame (1.3.91).
    const stop = drawOnChange(() => [sheetViewKey(scene, host), useReverse.getState().sketchDraft, version], render)
    return () => {
      stop(); host.style.cursor = previousCursor
      if (pointer !== null && host.hasPointerCapture(pointer)) host.releasePointerCapture(pointer)
      host.removeEventListener('pointerdown', onDown, true); host.removeEventListener('pointermove', onMove, true); host.removeEventListener('pointerup', onUp, true)
      host.removeEventListener('pointercancel', onCancel, true); host.removeEventListener('pointerleave', onLeave); host.removeEventListener('click', onClick, true)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [tool, scene])
  return tool ? <svg ref={svg} aria-label={`${tool} sketch preview`} data-test="sketch-extra-overlay" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 6 }}>
    <path ref={highlight} fill="none" stroke="#e54838" strokeWidth="3" />
    <path ref={guide} fill="none" stroke="#317bb7" strokeWidth="1.5" strokeDasharray="5 4" />
    <path ref={ghost} fill="none" stroke={tool === 'trim' ? '#df3434' : '#009c42'} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    <text ref={label} x="16" y="24" fill="#202020" stroke="white" strokeWidth="3" paintOrder="stroke" fontSize="13" />
  </svg> : null
}
