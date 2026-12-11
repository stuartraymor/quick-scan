// SPDX-License-Identifier: AGPL-3.0-only
import { create } from 'zustand'
import { useStore } from './store'
import type { ReferenceRegionHover } from '../viewer/SceneManager'

/** Selection is shared by the tree, viewport and modeling commands. Region
 * membership lives in the project and remains in original scan face order. */
export const useRegionSelection = create<{ ids: readonly number[] }>(() => ({ ids: [] }))
export const useRegionHover = create<{ hover: ReferenceRegionHover | null }>(() => ({ hover: null }))

export function selectedReferenceRegions() {
  const ids = useRegionSelection.getState().ids
  return useStore.getState().referenceRegions.filter(region => region.visible && ids.includes(region.id))
}
