// SPDX-License-Identifier: AGPL-3.0-only
import { create } from 'zustand'

export type PanelDock = 'floating' | 'left' | 'right'
export interface InspectorLayout { dock?: PanelDock; width?: number; x?: number; y?: number }
const KEY = 'quickscan.inspector-layouts'
const validNumber = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0

function loadLayouts(): Record<string, InspectorLayout> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return {}
    return Object.fromEntries(Object.entries(saved).flatMap(([key, value]) => {
      if (!value || typeof value !== 'object') return []
      const { dock, width, x, y } = value as InspectorLayout
      return [[key, {
        dock: dock === 'left' || dock === 'right' || dock === 'floating' ? dock : undefined,
        width: validNumber(width) && width >= 220 ? width : undefined,
        x: validNumber(x) ? x : undefined, y: validNumber(y) ? y : undefined,
      }]]
    }))
  } catch { return {} }
}

function saveLayouts(layouts: Record<string, InspectorLayout>) {
  try { localStorage.setItem(KEY, JSON.stringify(layouts)) } catch { /* keep the session layout */ }
  return layouts
}

export const useInspectorLayout = create<{
  layouts: Record<string, InspectorLayout>
  save: (key: string, patch: InspectorLayout) => void
  reset: () => void
}>(set => ({
  layouts: loadLayouts(),
  save: (key, patch) => set(s => ({ layouts: saveLayouts({ ...s.layouts, [key]: { ...s.layouts[key], ...patch } }) })),
  reset: () => set({ layouts: saveLayouts({}) }),
}))
