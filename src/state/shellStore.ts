// SPDX-License-Identifier: AGPL-3.0-only
// Which workspace is on screen. This is the one piece of state every part of
// the app reads — the top bar to draw the switch, the panels to know which of
// them is up, the scene sync to know what belongs on the part — so it lives in
// a store of its own rather than inside any one workspace's state, where the
// others would have to reach for it.

import { create } from 'zustand'
import { useInspectorLayout } from './inspectorLayoutStore'

/** The things this tool does of itself. The mesh workspaces share the scan,
 *  the scene and the camera, differing only in what is drawn on top of the
 *  part; the flat workspace measures a 2D scan image in a viewport of its
 *  own. */
export type CoreWorkspace = 'elements' | 'deviation' | 'thickness' | 'flat'

export const CORE_WORKSPACES: readonly CoreWorkspace[] = ['elements', 'deviation', 'thickness', 'flat']

/** A core workspace, or one a plugin adds under its own id — see
 *  plugins/api.ts. */
export type Workspace = CoreWorkspace | (string & {})
export type RegionTool = 'select' | 'auto' | 'group' | 'split' | 'insert'

/** The workspaces the Analysis ribbon tab opens: see setRibbonTab. */
const ANALYSIS_WORKSPACES: readonly Workspace[] = ['deviation', 'thickness', 'flat']

interface ShellState {
  workspace: Workspace
  ribbonTab: string
  setRibbonTab: (tab: string, workspace?: Workspace) => void
  setWorkspace: (w: Workspace) => void
  inspectorOpen: boolean
  /** The application menu opened from the Quick Scan mark (ui/AppMenu). */
  appMenuOpen: boolean
  /** File › Export Model's dialog (ui/ExportModelDialog) is up. */
  exportModelOpen: boolean
  setExportModelOpen: (open: boolean) => void
  /** The Extract primitives dialog (ui/ExtractPrimitives) is open. */
  extractOpen: boolean
  regionTool: RegionTool | null
  setRegionTool: (tool: RegionTool | null) => void
  /** What is selected in the Objects tree and by a box drawn on the stage:
   *  'scan', 'element:<id>', 'section:<id>'. */
  selection: string[]
  /** Main → Multiple sections' dialog is up. */
  multipleSectionsOpen: boolean
  setMultipleSectionsOpen: (open: boolean) => void
  /** The point on the scan under a client position, from the main viewport —
   *  for a one-click pick in a dialog (Align's Translate Pick…). */
  scanPointAt: ((x: number, y: number, vertex?: boolean) => [number, number, number] | null) | null
  /** Where a point of the part is drawn on screen (client px), or null off
   *  the view — for labels laid over the viewport. */
  screenPointOf: ((p: readonly [number, number, number]) => { x: number; y: number } | null) | null
  /** Where a feature grip's arrow is drawn, in the part's coordinates — it
   *  slides along its face to stay in view — for words laid beside it. */
  gripPointOf: ((side: string) => [number, number, number] | null) | null
  setSelection: (keys: string[]) => void
  /** Triangles of the scan hidden by Hide Selected / Isolate (a view state). */
  hiddenTriangles: number
  setHiddenTriangles: (n: number) => void
  setExtractOpen: (open: boolean) => void
  /** The Prepare Scan wizard's step (0–3), or null when it is not running. */
  editScanOpen: boolean
  openEditScan: (prepare?: boolean) => void
  prepareStep: number | null
  setPrepareStep: (step: number | null) => void
  setAppMenuOpen: (open: boolean) => void
  inspectorMode: 'floating' | 'docked'
  setInspectorOpen: (open: boolean) => void
  setInspectorMode: (mode: 'floating' | 'docked') => void
  /** Help > Reset layout: back to the Main tab, the tool panel open and floating. */
  resetLayout: () => void
}

export const useShell = create<ShellState>()((set) => ({
  workspace: 'elements',
  ribbonTab: 'main',
  // Closed at start, as QUICKSURFACE opens on an empty stage: a command
  // opens it, and the reopen key brings the dashboard back.
  inspectorOpen: false,
  appMenuOpen: false,
  exportModelOpen: false,
  setExportModelOpen: (exportModelOpen) => set({ exportModelOpen }),
  extractOpen: false,
  regionTool: null,
  setRegionTool: (regionTool) => set({ regionTool, ...(regionTool ? { inspectorOpen: true } : {}) }),
  selection: [],
  multipleSectionsOpen: false,
  setMultipleSectionsOpen: (multipleSectionsOpen) => set({ multipleSectionsOpen }),
  scanPointAt: null,
  screenPointOf: null,
  gripPointOf: null,
  setSelection: (selection) => set({ selection }),
  editScanOpen: false,
  openEditScan: (prepare = false) => set({ workspace: 'mesh', inspectorOpen: true, editScanOpen: true, extractOpen: false, regionTool: null, prepareStep: prepare ? 0 : null }),
  prepareStep: null,
  setPrepareStep: (prepareStep) => set({ prepareStep }),
  hiddenTriangles: 0,
  setHiddenTriangles: (hiddenTriangles) => set({ hiddenTriangles }),
  // The dialog brings the panel; closing it takes the panel away again, as
  // QUICKSURFACE's dialog goes — the stage is left as it was.
  setExtractOpen: (extractOpen) => set((s) => ({ extractOpen, ...(extractOpen ? { inspectorOpen: true, regionTool: null } : s.extractOpen ? { inspectorOpen: false } : {}) })),
  setAppMenuOpen: (appMenuOpen) => set({ appMenuOpen }),
  inspectorMode: 'floating',
  setInspectorOpen: (inspectorOpen) => set({ inspectorOpen }),
  resetLayout: () => {
    useInspectorLayout.getState().reset()
    set({ ribbonTab: 'main', workspace: 'elements', inspectorMode: 'floating', inspectorOpen: true, appMenuOpen: false, regionTool: null })
  },
  setInspectorMode: (inspectorMode) => set({ inspectorMode, inspectorOpen: true }),
  // A tab shows its commands and nothing else, as QUICKSURFACE's do: the tool
  // panel stays as it was until a command opens it.
  // The Analysis tab holds three workspaces: Compare's deviation map, Wall
  // thickness and 2D Measure. Coming back to the tab, or clicking it while
  // there, keeps the one in use, as QUICKSURFACE keeps a command open across
  // its ribbon tabs; the tab's Compare key is the way to the deviation map.
  setRibbonTab: (ribbonTab, workspace) => set((s) => ({
    ribbonTab,
    regionTool: ribbonTab === 'region' ? s.regionTool ?? 'select' : null,
    ...(ribbonTab === 'region' ? { inspectorOpen: true } : {}),
    ...(workspace && !(ANALYSIS_WORKSPACES.includes(workspace) && ANALYSIS_WORKSPACES.includes(s.workspace)) ? { workspace } : {}),
  })),
  // Starting a command keeps the ribbon tab it was started from, as in QUICKSURFACE.
  setWorkspace: (workspace) => set({ workspace, inspectorOpen: true, editScanOpen: false, prepareStep: null, ...(workspace !== 'elements' ? { regionTool: null } : {}) }),
}))
