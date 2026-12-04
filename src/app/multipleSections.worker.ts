// SPDX-License-Identifier: AGPL-3.0-only
import { buildSectionStation, sectionCloudOrder, sectionStackFrames } from '../core/section/multiple'
import type { MultipleSectionResult, SectionsAnswer, SectionsJob } from './multipleSections'

self.onmessage = ({ data }: MessageEvent<SectionsJob>) => {
  try {
    const { mesh, axis, settings, guide } = data
    const cloudOrder = mesh.isCloud && settings.reconstruction === 'circle' ? sectionCloudOrder(mesh.positions, mesh.bounds) : undefined
    const results: MultipleSectionResult[] = []
    const transfer: ArrayBuffer[] = []
    for (const station of sectionStackFrames(axis, mesh.bounds, settings, guide)) {
      const result = buildSectionStation(mesh.positions, mesh.indices, station.frame, settings, mesh.isCloud, cloudOrder)
      if (result.cut.offsets.length <= 1) continue
      results.push({ ...station, ...result, ...(mesh.isCloud ? { pointCloud: true as const } : {}) })
      transfer.push(result.cut.points.buffer as ArrayBuffer, result.cut.offsets.buffer as ArrayBuffer)
      if (result.cut.normals) transfer.push(result.cut.normals.buffer as ArrayBuffer)
    }
    self.postMessage({ results } satisfies SectionsAnswer, { transfer })
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : String(error) } satisfies SectionsAnswer)
  }
}
