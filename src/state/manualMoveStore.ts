// SPDX-License-Identifier: AGPL-3.0-only
// The Move / rotate by numbers box: six typed-in numbers — the moves in the
// units shown, the turns in degrees — NaN while a field is empty, or null
// while the box is closed. Before 1.3.74 this was local to the panel's
// Alignment group, so only that group could open it; held here, the ribbon's
// Align ▾ opens the same box.
import { create } from 'zustand'

interface ManualMoveState {
  values: number[] | null
  /** Open the box empty. */
  open: () => void
  setValues: (values: number[] | null) => void
  close: () => void
}

export const MANUAL_EMPTY: readonly number[] = [NaN, NaN, NaN, NaN, NaN, NaN]

export const useManualMove = create<ManualMoveState>((set) => ({
  values: null,
  open: () => set({ values: [...MANUAL_EMPTY] }),
  setValues: (values) => set({ values }),
  close: () => set({ values: null }),
}))
