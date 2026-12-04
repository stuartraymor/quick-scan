// SPDX-License-Identifier: AGPL-3.0-only
// Extract primitives' step-2 options beyond the type: the constraint a fit is
// held to, Auto Constrain and its tolerances, and Analysis (points further
// than a tolerance from the previewed primitive). Session state, not saved
// with the project.

import { create } from 'zustand'
import { DEFAULT_TOLERANCES, type ConstraintId } from '../core/elements/constrain'

export const DEFAULT_ANALYSIS_MM = 0.1

interface ExtractState {
  constraint: ConstraintId
  autoConstrain: boolean
  /** QUICKSURFACE's "Coincident axis": a cylinder held parallel to another
   *  axis is held on that axis too, with only its radius free. */
  coincidentAxis: boolean
  tiltDeg: number
  coincidenceMm: number
  analysis: boolean
  analysisMm: number
  appliedAnalysisMm: number
  solid: boolean
  /** What Analysis found on the preview on show, until it is changed. */
  analysed: { far: number; total: number; worst: number } | null
  setConstraint: (c: ConstraintId) => void
  setAutoConstrain: (on: boolean) => void
  setCoincidentAxis: (on: boolean) => void
  setTiltDeg: (v: number) => void
  setCoincidenceMm: (v: number) => void
  setAnalysis: (on: boolean) => void
  setAnalysisMm: (v: number) => void
  applyAnalysis: () => void
  setSolid: (solid: boolean) => void
  setAnalysed: (a: ExtractState['analysed']) => void
}

export const useExtract = create<ExtractState>((set) => ({
  constraint: 'none',
  // On, as a fresh QUICKSURFACE 8.0.128 starts (2026-11-11: settings never
  // changed — Auto Constrain ticked, 0.5° and 1 mm).
  autoConstrain: true,
  coincidentAxis: false,
  tiltDeg: DEFAULT_TOLERANCES.tiltDeg,
  coincidenceMm: DEFAULT_TOLERANCES.coincidenceMm,
  analysis: false,
  analysisMm: DEFAULT_ANALYSIS_MM,
  appliedAnalysisMm: DEFAULT_ANALYSIS_MM,
  solid: true,
  analysed: null,
  setConstraint: (constraint) => set({ constraint, autoConstrain: false }),
  setAutoConstrain: (autoConstrain) => set({ autoConstrain, constraint: 'none', coincidentAxis: false }),
  setCoincidentAxis: (coincidentAxis) => set({ coincidentAxis }),
  setTiltDeg: (tiltDeg) => set({ tiltDeg }),
  setCoincidenceMm: (coincidenceMm) => set({ coincidenceMm }),
  setAnalysis: (analysis) => set(s => ({ analysis, appliedAnalysisMm: s.analysisMm, analysed: null })),
  setAnalysisMm: (analysisMm) => set({ analysisMm, analysed: null }),
  applyAnalysis: () => set(s => ({ appliedAnalysisMm: s.analysisMm })),
  setSolid: (solid) => set({ solid }),
  setAnalysed: (analysed) => set({ analysed }),
}))
