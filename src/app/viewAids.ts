// SPDX-License-Identifier: AGPL-3.0-only
// The view aids a project keeps: the reference planes' eyes. They are the
// operator's choice of what stands in the view, like an object's own eye, so
// they are saved with the project and come back with it — whatever tool was
// open when it was saved, and whether or not the project holds a scan.
import { REFERENCE_PLANES, useNavigationView, type ReferencePlaneEyes } from '../state/navigationViewStore'
import { registerProjectSection } from './projectSections'

interface SavedViewAids {
  version: 1
  /** Only the eyes that were set: a plane never touched follows the stage. */
  referencePlanes: ReferencePlaneEyes
}

/** A part as read from a file, checked; throws on anything malformed. */
export function readViewAids(value: unknown): ReferencePlaneEyes {
  if (value === undefined) return {}
  if (!value || typeof value !== 'object' || (value as SavedViewAids).version !== 1) throw new Error('Invalid view aids in the project.')
  const planes = (value as SavedViewAids).referencePlanes
  if (!planes || typeof planes !== 'object' || Array.isArray(planes)) throw new Error('Invalid reference plane visibility in the project.')
  const eyes: ReferencePlaneEyes = {}
  for (const plane of REFERENCE_PLANES) {
    const shown = (planes as Record<string, unknown>)[plane]
    if (shown === undefined) continue
    if (typeof shown !== 'boolean') throw new Error('Invalid reference plane visibility in the project.')
    eyes[plane] = shown
  }
  return eyes
}

let installed = false

/** Install once, before rendering; the returned function is for tests. */
export function installViewAids(): () => void {
  if (installed) throw new Error('View aids are already installed.')
  installed = true
  const stop = registerProjectSection<SavedViewAids>({
    key: 'viewAids',
    collect: () => {
      const eyes = useNavigationView.getState().referencePlanes
      return Object.keys(eyes).length > 0 ? { version: 1, referencePlanes: { ...eyes } } : undefined
    },
    // A project saved before the planes had eyes opens as a new document
    // does: each plane following the stage.
    prepare: (value) => {
      const eyes = readViewAids(value)
      return () => useNavigationView.getState().restoreReferencePlanes(eyes)
    },
    // An eye alone is not a document worth saving.
    hasContent: () => false,
    watch: (changed) => useNavigationView.subscribe((s, prev) => { if (s.referencePlanes !== prev.referencePlanes) changed() }),
  })
  return () => { stop(); installed = false }
}
