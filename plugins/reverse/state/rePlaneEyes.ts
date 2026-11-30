// SPDX-License-Identifier: AGPL-3.0-only
// The coordinate planes' eyes are the app's Reference Planes (the Objects
// tree's rows, src/state/navigationViewStore): one choice of what stands in
// the view, read here by the axis each plane stands on. The stage draws them
// where they can be clicked to sketch on; the app's own sheets stand down
// here (PluginRuntime.referencePlanesOwned), so no plane is drawn twice.
import type { WorldAxis } from '../../../src/core/section/frame'
import { useNavigationView, type ReferencePlane, type ReferencePlaneEyes } from '../../../src/state/navigationViewStore'

/** The reference plane each axis's coordinate plane is: the plane through
 *  the origin that the axis stands on. */
export const PLANE_OF_AXIS: Record<WorldAxis, ReferencePlane> = { x: 'yz', y: 'xz', z: 'xy' }

/** The eyes as set, by axis — a plane never set is absent, and follows the
 *  stage (coordinatePlaneShown). */
export function planeEyesByAxis(eyes: ReferencePlaneEyes): Partial<Record<WorldAxis, boolean>> {
  const out: Partial<Record<WorldAxis, boolean>> = {}
  for (const axis of ['x', 'y', 'z'] as const) {
    const shown = eyes[PLANE_OF_AXIS[axis]]
    if (shown !== undefined) out[axis] = shown
  }
  return out
}

/** The coordinate planes' eyes, live. */
export function usePlaneEyes(): Partial<Record<WorldAxis, boolean>> {
  return planeEyesByAxis(useNavigationView((s) => s.referencePlanes))
}

export function setPlaneEye(axis: WorldAxis, shown: boolean): void {
  useNavigationView.getState().setReferencePlane(PLANE_OF_AXIS[axis], shown)
}
