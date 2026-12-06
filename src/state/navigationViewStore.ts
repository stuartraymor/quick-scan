// SPDX-License-Identifier: AGPL-3.0-only
import { create } from 'zustand'

/** The three reference planes through the origin, named by the axes they hold. */
export type ReferencePlane = 'xy' | 'xz' | 'yz'
export const REFERENCE_PLANES: readonly ReferencePlane[] = ['xy', 'xz', 'yz']

/** The planes' eyes as they were set. One never set follows the stage: shown
 *  on a blank stage, where the planes are all a model has to start from, and
 *  put away over a scan, which says where the part is by itself. */
export type ReferencePlaneEyes = Partial<Record<ReferencePlane, boolean>>

/** Whether a reference plane is drawn. No tool reads anything else: an open
 *  tool never shows a plane its eye has shut, nor hides one left open. */
export const referencePlaneShown = (eyes: ReferencePlaneEyes, plane: ReferencePlane, hasScan: boolean): boolean =>
  eyes[plane] ?? !hasScan

/** View aids shared by the corner menu and Objects tree. No model geometry changes. */
export const useNavigationView = create<{
  coordinates: boolean
  grid: boolean
  spacing: number
  /** Edit / View → Background style: a top-to-bottom gradient or a
   *  studio vignette, both in the theme's stage colour. */
  background: 'linear' | 'studio'
  /** The reference planes' eyes — the Objects tree's Reference Planes rows.
   *  Their own: not the Coordinate System's, not the measured planes'. Saved
   *  with the project. */
  referencePlanes: ReferencePlaneEyes
  setBackground: (style: 'linear' | 'studio') => void
  setCoordinates: (on: boolean) => void
  setGrid: (on: boolean, spacing: number) => void
  setReferencePlane: (plane: ReferencePlane, shown: boolean) => void
  /** All three at once — the master box. */
  setReferencePlanes: (shown: boolean) => void
  /** The eyes a project was saved with, or none for a new document. */
  restoreReferencePlanes: (eyes: ReferencePlaneEyes) => void
}>((set) => ({
  coordinates: false,
  grid: false,
  spacing: 10,
  background: 'linear',
  referencePlanes: {},
  setBackground: (background) => set({ background }),
  setCoordinates: (coordinates) => set({ coordinates }),
  setGrid: (grid, spacing) => {
    if (Number.isFinite(spacing) && spacing > 0) set({ grid, spacing })
  },
  setReferencePlane: (plane, shown) => set((s) => (s.referencePlanes[plane] === shown ? {} : { referencePlanes: { ...s.referencePlanes, [plane]: shown } })),
  setReferencePlanes: (shown) => set({ referencePlanes: { xy: shown, xz: shown, yz: shown } }),
  restoreReferencePlanes: (eyes) => set({
    referencePlanes: Object.fromEntries(REFERENCE_PLANES.flatMap((plane) => (typeof eyes[plane] === 'boolean' ? [[plane, eyes[plane]]] : []))),
  }),
}))
