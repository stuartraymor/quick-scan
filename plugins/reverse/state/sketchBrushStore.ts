// SPDX-License-Identifier: AGPL-3.0-only
import { fmtLen } from '../../../src/core/units'
import { usePrefs } from '../../../src/state/prefsStore'
import { create } from 'zustand'
import { fitBrushPrimitive, sketchWithBrushFit, type BrushFit, type BrushPoint, type BrushPrimitive } from '../core/sketchBrush'
import { lineIntersection } from '../core/corners'
import { buildCornerTrim } from '../core/sketchCornerTrim'
import { entityOf, lineLength, type Sketch, type SketchEntity, type SketchLine } from '../core/sketch'
import { useReverse } from './reStore'

interface SketchBrushState {
  open: boolean
  primitive: BrushPrimitive
  brushPx: number
  instant: boolean
  instantJoin: boolean
  minimumRadius: number
  setInstantJoin: (on: boolean) => void
  setMinimumRadius: (radius: number) => void
  tolerance: number
  axisDegrees: number
  curvePoints: number
  selected: BrushPoint[]
  selectionOverflow: boolean
  preview: BrushFit | null
  message: string | null
  setOpen: (open: boolean) => void
  setPrimitive: (primitive: BrushPrimitive) => void
  setBrushPx: (pixels: number) => void
  setInstant: (instant: boolean) => void
  setTolerance: (tolerance: number) => void
  setAxisDegrees: (degrees: number) => void
  setCurvePoints: (points: number) => void
  setSelected: (selected: BrushPoint[]) => void
  apply: () => boolean
  clear: () => void
}

// An open cubic with N distinct clamped knots has N + 2 control poles.
function brushOptions(s: SketchBrushState) {
  return { axisDegrees: s.axisDegrees, tolerance: s.tolerance, curvePoints: s.curvePoints + 2 }
}

const openFit = (e: SketchEntity) => e.kind === 'line' || e.kind === 'arc' || (e.kind === 'spline' && !e.closed)

/** Fit a tangent round supported by the ends of two consecutive brushed
 * lines. Below the minimum radius, the fitted carriers meet sharply. */
function joinBrushLines(sketch: Sketch, a: SketchLine, b: SketchLine, minimum: number): Sketch {
  const corner = lineIntersection(a, b)
  if (!corner) return sketch
  const side = (line: SketchLine) => {
    const ends = [line.a, line.b].map(p => ({ x: p[0] - corner[0], y: p[1] - corner[1] }))
    const [near, far] = ends.sort((p, q) => Math.hypot(p.x, p.y) - Math.hypot(q.x, q.y))
    const reach = Math.hypot(far.x, far.y)
    return { x: far.x / reach, y: far.y / reach, gap: (near.x * far.x + near.y * far.y) / reach }
  }
  const left = side(a), right = side(b)
  const cos = Math.max(-1, Math.min(1, left.x * right.x + left.y * right.y))
  const setback = Math.min(left.gap, right.gap)
  const radius = setback * Math.tan(Math.acos(cos) / 2)
  const round = radius > 0 && radius + 1e-8 >= minimum && setback <= Math.min(lineLength(a), lineLength(b))
  const result = buildCornerTrim(sketch, [a.id, b.id], { mode: round ? 'fixedFillet' : 'trim', radiusMm: radius, addDimension: false })
  return result.ok ? result.sketch : sketch
}

export const useSketchBrush = create<SketchBrushState>()((set, get) => {
  let previousFit: { sketch: Sketch; id: number } | null = null
  let fitTimer: ReturnType<typeof setTimeout> | null = null
  const cancelFit = () => { if (fitTimer !== null) clearTimeout(fitTimer); fitTimer = null }
  const preview = () => {
    cancelFit()
    const s = get()
    if (s.selectionOverflow) { set({ preview: null }); return }
    set({ preview: s.selected.length ? fitBrushPrimitive(s.primitive, s.selected, brushOptions(s)) : null, message: null })
  }
  return {
    open: false, primitive: 'line', brushPx: 52, instant: true,
    instantJoin: false, minimumRadius: 1,
    setInstantJoin: (instantJoin) => set({ instantJoin }),
    setMinimumRadius: (minimumRadius) => { if (Number.isFinite(minimumRadius) && minimumRadius >= 0) set({ minimumRadius }) },
    tolerance: 0, axisDegrees: 1, curvePoints: 30, selected: [], selectionOverflow: false, preview: null, message: null,
    setOpen: (open) => {
      previousFit = null
      cancelFit()
      if (open) useReverse.getState().setSketchTool('select')
      set({ open, selected: [], selectionOverflow: false, preview: null, message: null })
    },
    setPrimitive: (primitive) => { set({ primitive }); preview() },
    setBrushPx: (brushPx) => set({ brushPx: Math.max(8, Math.min(200, brushPx)) }),
    setInstant: (instant) => set({ instant }),
    setTolerance: (tolerance) => { set({ tolerance }); preview() },
    setAxisDegrees: (axisDegrees) => { set({ axisDegrees: Math.max(0, Math.min(45, axisDegrees)) }); preview() },
    setCurvePoints: (curvePoints) => { set({ curvePoints: Math.max(4, Math.min(62, Math.round(curvePoints))) }); preview() },
    setSelected: (selected) => {
      cancelFit()
      const kind = get().primitive
      set({ selected, selectionOverflow: false })
      // Curve and closed-shape optimization wait until a stroke pauses; painting
      // thousands of points must remain responsive. Release/Apply always
      // performs a fresh full-data fit synchronously before committing.
      if (kind === 'curve' || kind === 'rectangle' || kind === 'slot' || kind === 'hexagon') {
        set({ preview: null, message: null })
        fitTimer = setTimeout(preview, 120)
      } else preview()
    },
    clear: () => { cancelFit(); set({ selected: [], selectionOverflow: false, preview: null, message: null }) },
    apply: () => {
      cancelFit()
      const s = get(), draft = useReverse.getState().sketchDraft
      if (s.selectionOverflow) { set({ message: 'The brush selection exceeded 12,000 points. Clear the selection and fit a smaller area.' }); return false }
      if (!draft || !s.selected.length) { set({ message: 'Highlight section points with the circular brush first.' }); return false }
      const fit = fitBrushPrimitive(s.primitive, s.selected, brushOptions(s))
      let sketch = sketchWithBrushFit(draft.sketch, fit)
      if (!sketch || !fit.ok) { set({ preview: fit, message: fit.ok ? 'The primitive could not be fitted.' : fit.error }); return false }
      const added = sketch.entities[sketch.entities.length - 1]
      const previous = previousFit?.sketch === draft.sketch ? entityOf(sketch, previousFit.id) : null
      if (s.instantJoin && previous && added && !fit.shapeSketch) {
        if (previous.kind === 'line' && added.kind === 'line') {
          sketch = joinBrushLines(sketch, previous, added, s.minimumRadius)
        } else if (openFit(previous) && openFit(added)) {
          const joined = buildCornerTrim(sketch, [previous.id, added.id], { mode: 'trim', radiusMm: 0, addDimension: false })
          if (joined.ok) sketch = joined.sketch
        }
      }
      // The brush already fitted the new primitive. Appending it must not
      // refit unrelated, satisfied geometry. Unsatisfied relations still solve.
      useReverse.getState().setSketch(sketch, undefined, true)
      const committed = useReverse.getState().sketchDraft?.sketch
      previousFit = committed && added && openFit(added) && !fit.shapeSketch ? { sketch: committed, id: added.id } : null
      set({ preview: null, selected: [], message: `Fitted ${s.primitive === 'curve' ? 'curve' : s.primitive} to ${s.selected.length} points (maximum deviation ${fmtLen(fit.maxDeviation, usePrefs.getState().units)}).` })
      return true
    },
  }
})
