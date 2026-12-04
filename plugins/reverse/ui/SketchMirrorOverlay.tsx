// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useRef } from 'react'
import type { FlatScene } from '../../../src/viewer/FlatScene'
import type { Vec2 } from '../../../src/core/flat/types'
import { liveAxis, mirrorPieces, mirrorPreview, useSketchMirror } from '../state/sketchMirrorStore'
import { useReverse } from '../state/reStore'
import { pieceNear } from '../state/reSketchDraft'
import { datumTraces } from '../core/datums'
import { mirrorAxisChoices, mirrorAxisNear, type MirrorAxisChoice } from '../core/mirrorAxes'
import { entityOf, entityPolyline } from '../core/sketch'

/** Mirror mode on the sheet. The pieces are the sketch's selection, picked
 *  as in Modify (click, Ctrl+click, a box) — those presses go on to the
 *  sheet. A press on a construction line, or on a sheet axis or a plane
 *  trace where no piece is, is the mirror line's instead: it takes that
 *  line, replacing the one held, or lets the held one go. Hovering one
 *  lights it and previews the copies it would make. Enter accepts, Esc
 *  cancels. Navigation (middle button, wheel) still belongs to the scene. */
export function SketchMirrorOverlay({ scene }: { scene: FlatScene | null }) {
  const open = useSketchMirror((s) => s.open)
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const el = canvas.current, host = el?.parentElement
    if (!open || !scene || !el || !host) return
    let hover: { x: number; y: number } | null = null, frame = 0, suppressClick = false
    const reachPx = 8
    const accent = () => getComputedStyle(host).getPropertyValue('--accent').trim() || '#3f93d6'
    /** The mirror line a press at `hover` would take, or null when the
     *  press is the selection's: a piece that is not a construction line is
     *  nearer, or nothing is there. */
    const target = (rect: DOMRect): MirrorAxisChoice | null => {
      const d = useReverse.getState().sketchDraft
      if (!hover || !d) return null
      const p = scene.sheetPoint(hover.x + rect.left, hover.y + rect.top)
      if (!p) return null
      const reach = reachPx * scene.unitsPerScreenPx()
      const choices = mirrorAxisChoices(d.sketch, d.frame ? datumTraces(d.frame) : [])
      const piece = pieceNear(d.sketch, p, reach)
      if (piece) return piece.kind === 'line' && piece.construction ? choices.find((c) => c.entity === piece.id) ?? null : null
      return mirrorAxisNear(choices.filter((c) => c.infinite), p, reach)
    }
    const draw = () => {
      frame = 0
      const ctx = el.getContext('2d'), rect = host.getBoundingClientRect(), ratio = window.devicePixelRatio || 1
      if (!ctx) return
      el.width = Math.round(rect.width * ratio); el.height = Math.round(rect.height * ratio)
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      ctx.clearRect(0, 0, rect.width, rect.height)
      const draft = useReverse.getState().sketchDraft, held = useSketchMirror.getState().axis
      if (!draft) return
      const blue = accent(), units = scene.unitsPerScreenPx()
      const local = (p: Vec2) => { const at = scene.sheetScreenPoint(p); return at ? { x: at.x - rect.left, y: at.y - rect.top } : null }
      const polyline = (pts: readonly Vec2[]) => {
        ctx.beginPath()
        pts.forEach((p, i) => { const at = local(p); if (at) { if (!i) ctx.moveTo(at.x, at.y); else ctx.lineTo(at.x, at.y) } })
        ctx.stroke()
      }
      /** The whole straight line a mirror line lies on, across the view. */
      const across = (c: { a: Vec2; b: Vec2 }): Vec2[] => {
        const dx = c.b[0] - c.a[0], dy = c.b[1] - c.a[1], l = Math.hypot(dx, dy) || 1, far = 4000 * units
        const mid = scene.sheetPoint(rect.left + rect.width / 2, rect.top + rect.height / 2) ?? c.a
        const t = ((mid[0] - c.a[0]) * dx + (mid[1] - c.a[1]) * dy) / l
        const o: Vec2 = [c.a[0] + t * dx / l, c.a[1] + t * dy / l]
        return [[o[0] - far * dx / l, o[1] - far * dy / l], [o[0] + far * dx / l, o[1] + far * dy / l]]
      }
      ctx.lineCap = 'round'
      // The pieces Mirror would copy, lit faintly under the selection's own
      // highlight, so the construction lines left out read as left out.
      ctx.strokeStyle = blue; ctx.lineWidth = 6; ctx.globalAlpha = 0.25
      for (const id of mirrorPieces(draft, held)) { const e = entityOf(draft.sketch, id); if (e) polyline(entityPolyline(e, 96)) }
      ctx.globalAlpha = 1
      const over = target(rect)
      const shown = over ?? held
      // The mirror line: hovered solid, held dash-dot; the straight line it
      // stands for runs on faintly past a construction line's ends.
      const line = (c: MirrorAxisChoice, width: number, dash: number[]) => {
        const at = liveAxis(draft.sketch, c)
        if (!at) return
        ctx.strokeStyle = blue
        ctx.globalAlpha = 0.45; ctx.lineWidth = 1; ctx.setLineDash([4, 6]); polyline(across(at))
        ctx.globalAlpha = 1; ctx.lineWidth = width; ctx.setLineDash(dash); polyline(c.infinite ? across(at) : [at.a, at.b])
        ctx.setLineDash([])
      }
      if (held && held !== over) line(held, 2.5, [10, 4, 2, 4])
      if (over) line(over, 3.5, [])
      // The copies the line would make, dashed.
      const preview = shown ? mirrorPreview(draft, shown) : null
      if (preview?.ok) {
        ctx.strokeStyle = blue; ctx.lineWidth = 2.5; ctx.setLineDash([6, 4])
        for (const id of preview.ids) { const e = entityOf(preview.sketch, id); if (e) polyline(entityPolyline(e, 96)) }
        ctx.setLineDash([])
      }
    }
    const request = () => { if (!frame) frame = requestAnimationFrame(draw) }
    const track = (e: PointerEvent | MouseEvent) => { const rect = host.getBoundingClientRect(); hover = { x: e.clientX - rect.left, y: e.clientY - rect.top } }
    const down = (e: PointerEvent) => {
      if (e.button !== 0 || e.altKey) return
      track(e)
      const pick = target(host.getBoundingClientRect())
      request()
      // Anything but a mirror line is the selection's: click, Ctrl+click
      // and the box work as in Modify.
      if (!pick) return
      e.preventDefault(); e.stopImmediatePropagation(); suppressClick = true
      useSketchMirror.getState().pick(pick)
    }
    const move = (e: PointerEvent) => { track(e); request() }
    const up = (e: PointerEvent) => { if (e.button === 0 && suppressClick) { e.preventDefault(); e.stopImmediatePropagation() } }
    const click = (e: MouseEvent) => { if (suppressClick && e.button === 0) { suppressClick = false; e.preventDefault(); e.stopImmediatePropagation() } }
    const leave = () => { hover = null; request() }
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest('input,textarea,[contenteditable="true"]')) return
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); useSketchMirror.getState().cancel() }
      else if (e.key === 'Enter') { e.preventDefault(); e.stopImmediatePropagation(); useSketchMirror.getState().accept() }
    }
    const redraw = () => request()
    // A box can sweep up construction lines: they are mirror lines, never
    // pieces, so they are let go from the selection at once.
    const strip = () => {
      const d = useReverse.getState().sketchDraft
      if (!d) return
      const kept = mirrorPieces(d, null)
      if (kept.length !== d.selection.length) useReverse.setState((s) => (s.sketchDraft ? { sketchDraft: { ...s.sketchDraft, selection: kept } } : {}))
      request()
    }
    host.addEventListener('pointerdown', down, true); host.addEventListener('pointermove', move, true); host.addEventListener('pointerup', up, true)
    host.addEventListener('click', click, true); host.addEventListener('pointerleave', leave); host.addEventListener('wheel', redraw, { passive: true })
    window.addEventListener('keydown', key, true)
    const unsubscribe = useReverse.subscribe(strip), unsubscribeMirror = useSketchMirror.subscribe(redraw)
    request()
    return () => {
      if (frame) cancelAnimationFrame(frame)
      el.getContext('2d')?.clearRect(0, 0, el.width, el.height)
      unsubscribe(); unsubscribeMirror()
      host.removeEventListener('pointerdown', down, true); host.removeEventListener('pointermove', move, true); host.removeEventListener('pointerup', up, true)
      host.removeEventListener('click', click, true); host.removeEventListener('pointerleave', leave); host.removeEventListener('wheel', redraw)
      window.removeEventListener('keydown', key, true)
    }
  }, [open, scene])
  return open ? <canvas ref={canvas} aria-label="Mirror preview" data-test="sketch-mirror-overlay" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 6 }} /> : null
}
