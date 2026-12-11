// SPDX-License-Identifier: AGPL-3.0-only
import { ScanPaths } from '../../../../src/core/geometry/scanPath'

/** Snapshot of original scan triangles. Face order in the scene can change
 * with visibility or acceleration structures; vertex triplets survive that. */
export interface FreeformScanPatch {
  vertexCount: number
  triangles: number[]
}

export function scanPatchPaths(positions: Float32Array, patch: FreeformScanPatch): ScanPaths {
  if (patch.vertexCount !== positions.length / 3 || !patch.triangles.length || patch.triangles.length % 3 ||
      patch.triangles.some(index => !Number.isInteger(index) || index < 0 || index >= patch.vertexCount)) {
    throw new Error('The reference scan for this wrapped region has changed.')
  }
  return new ScanPaths(positions, Uint32Array.from(patch.triangles))
}
