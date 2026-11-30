// SPDX-License-Identifier: AGPL-3.0-only
import type { RegistrationMesh } from '../../plugins/api'
import { icpSteps, sampleScan } from './icp'
import { identityRigid } from './rigid'
import { runSteps } from './steps'
import { NominalSurface } from './surface'

export function combineRegistrationMeshes(meshes: readonly RegistrationMesh[]): RegistrationMesh {
  const positions = new Float32Array(meshes.reduce((n, mesh) => n + mesh.positions.length, 0))
  const indices = new Uint32Array(meshes.reduce((n, mesh) => n + mesh.indices.length, 0))
  let pointOffset = 0
  let faceOffset = 0
  for (const mesh of meshes) {
    positions.set(mesh.positions, pointOffset)
    const vertexOffset = pointOffset / 3
    for (let i = 0; i < mesh.indices.length; i++) indices[faceOffset + i] = mesh.indices[i] + vertexOffset
    pointOffset += mesh.positions.length
    faceOffset += mesh.indices.length
  }
  if (!positions.length || !indices.length) throw new Error('The reference has no triangles.')
  return { positions, indices }
}

export interface FineRegistrationInput {
  scan: Float32Array
  target: RegistrationMesh
  tolerance: number
}

/** Local point-to-plane registration in the current document coordinates. */
export function fineRegistration({ scan, target, tolerance }: FineRegistrationInput) {
  if (!Number.isFinite(tolerance) || tolerance <= 0) throw new Error('Enter a positive search tolerance.')
  const samples = sampleScan(scan, null, 25_000)
  if (samples.count < 3) throw new Error('At least three scan vertices are required.')
  const surface = new NominalSurface(target.positions, target.indices, { joinSeams: true })
  const fit = runSteps(icpSteps(surface, samples, identityRigid(), {
    maxIterations: 70,
    rejectMedianFactor: 3,
    maxPairDistance: tolerance,
    scoreCap: tolerance,
  }))
  const minimum = Math.min(samples.count, Math.max(6, Math.ceil(samples.count * 0.05)))
  if (fit.matched < minimum) throw new Error('Too little overlap within the search tolerance. Align the scan roughly first or raise the tolerance.')
  return { transform: fit.transform, rms: fit.rms, matched: fit.matched, sampled: samples.count }
}
