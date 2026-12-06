// SPDX-License-Identifier: AGPL-3.0-only
import { computeDeviation } from '../../../src/core/deviation/deviation'
import { identityRigid } from '../../../src/core/deviation/rigid'
import { surfaceOfMeshes } from './liveMap'
import type { KernelMesh } from './kernel'

self.onmessage = ({ data }: MessageEvent<{ meshes: KernelMesh[]; positions: Float32Array }>) => {
  const surface = surfaceOfMeshes(data.meshes)
  if (!surface) throw new Error('The selected bodies contain no triangles.')
  const values = computeDeviation(surface, data.positions, identityRigid())
  self.postMessage(values, { transfer: [values.buffer] })
}
