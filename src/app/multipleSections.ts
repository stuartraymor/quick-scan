// SPDX-License-Identifier: AGPL-3.0-only
import type { FlatFit } from '../core/flat/types'
import type { CutAxis, SectionFrame, SectionPlaneRef } from '../core/section/frame'
import type { MultipleSectionSettings } from '../core/section/multiple'
import type { SectionCut } from '../core/section/slice'
import type { Vec3 } from '../core/types'
import type { SceneManager } from '../viewer/SceneManager'

export interface MultipleSectionResult {
  offset: number
  frame: SectionFrame
  cut: SectionCut
  curves: FlatFit[]
  pointCloud?: true
}

export interface SectionGuide {
  label: string
  params: number[]
  polyline?: readonly number[]
  showWhilePicking?: boolean
}

export interface SectionSketchActions {
  guides: readonly SectionGuide[]
  commit: (results: readonly MultipleSectionResult[], ref: SectionPlaneRef | null) => number[]
}

export interface SectionsMesh {
  positions: Float32Array
  indices: Uint32Array
  bounds: { min: Vec3; max: Vec3 }
  isCloud: boolean
}

/** Keep the original scan triangle order for directed section tracing. */
export function sectionsMesh(scene: SceneManager, throughSelection: boolean): SectionsMesh {
  const geometry = scene.scanGeometry()
  const isCloud = scene.isPointCloud()
  let positions = scene.scanPositions()
  if (!positions || !geometry) throw new Error('Open a scan to create sections.')
  const indices = isCloud ? new Uint32Array() : throughSelection ? scene.selectedScanIndices(true) : scene.scanIndices(true)
  if (!indices) throw new Error('The scan has no triangles to section.')
  if (throughSelection) {
    if (isCloud) {
      const selected = scene.paintedVertices()
      const subset = new Float32Array(selected.length * 3)
      for (let i = 0; i < selected.length; i++) {
        const at = selected[i] * 3
        subset.set(positions.subarray(at, at + 3), i * 3)
      }
      positions = subset
    }
    if (isCloud ? !positions.length : !indices.length) throw new Error('Mark an area of the scan to cut through the selection.')
  }
  if (!geometry.boundingBox) geometry.computeBoundingBox()
  const box = geometry.boundingBox!
  return { positions, indices, bounds: { min: box.min.toArray(), max: box.max.toArray() }, isCloud }
}

export interface SectionsJob {
  mesh: SectionsMesh
  axis: CutAxis
  settings: MultipleSectionSettings
  guide?: number[]
}
export type SectionsAnswer = { results: MultipleSectionResult[] } | { error: string }

/** The worker owns a snapshot. Closing the tool can interrupt even a large single cut. */
export function calculateMultipleSections(mesh: SectionsMesh, axis: CutAxis, settings: MultipleSectionSettings,
  guide?: number[], signal?: AbortSignal): Promise<MultipleSectionResult[]> {
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted()
    const worker = new Worker(new URL('./multipleSections.worker.ts', import.meta.url), { type: 'module' })
    const finish = () => {
      signal?.removeEventListener('abort', cancel)
      worker.terminate()
    }
    const cancel = () => {
      finish()
      reject(new DOMException('Section calculation cancelled.', 'AbortError'))
    }
    signal?.addEventListener('abort', cancel, { once: true })
    worker.onerror = event => { finish(); reject(new Error(event.message || 'The section worker stopped.')) }
    worker.onmessage = (event: MessageEvent<SectionsAnswer>) => {
      finish()
      if ('error' in event.data) reject(new Error(event.data.error))
      else resolve(event.data.results)
    }
    try {
      worker.postMessage({ mesh, axis, settings, guide } satisfies SectionsJob)
    } catch (error) {
      finish()
      reject(error)
    }
  })
}
