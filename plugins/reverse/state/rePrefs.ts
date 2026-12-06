// SPDX-License-Identifier: AGPL-3.0-only
// The Reverse engineer workspace's settings: how the operator likes to draw
// and see, in this browser — the same rule the app's own settings follow
// (src/state/prefsStore.ts). Each is remembered under the key it has always
// had, so nothing an operator set is lost, and falls back to the default
// when storage is unavailable or holds something this version cannot read.

import { create } from 'zustand'
import { sanitizeFitOptions, type FitOptions } from '../core/fitOptions'
import { LIVE_MAP_MIN_RANGE_MM, LIVE_MAP_RANGE_MM } from '../core/liveMap'
import { DEFAULT_DRAW_MODES, type DrawModes } from '../core/draw'
import { POLYGON_MAX_SIDES } from '../core/sketch'

const GRID_SNAP_KEY = 'scanruler.gridsnap'
const SKETCH_GRID_KEY = 'scanruler.sketchgrid'
const SKETCH_RELATIONS_KEY = 'scanruler.sketchrelations'
const SKETCH_DIMENSIONS_KEY = 'scanruler.sketchdimensions'
const SKETCH_CONTROL_POINTS_KEY = 'scanruler.sketchcontrolpoints'
const FIT_OPTIONS_KEY = 'scanruler.fitoptions'
const LIVE_MAP_KEY = 'scanruler.livemap'
const EXTRUDE_SNAP_KEY = 'scanruler.extrudesnap'
const LIVE_MAP_RANGE_KEY = 'scanruler.livemaprange'
const DRAW_MODES_KEY = 'scanruler.drawmodes'
const POLYGON_SIDES_KEY = 'scanruler.polygonsides'
const PLAYBACK_STEP_KEY = 'scanruler.playbackstep'
const PLAYBACK_CAPTION_KEY = 'scanruler.playbackcaption'
const PLAYBACK_SKIP_SKETCHES_KEY = 'scanruler.playbackskipsketches'

/** How long the playback holds each step, in milliseconds, once its build
 *  has landed — the choices the panel offers. */
export const PLAYBACK_STEPS_MS = [500, 1000, 1500, 2000, 3000, 5000] as const
const clampPlaybackStep = (ms: number): number => (Number.isFinite(ms) && ms >= 0 ? Math.min(ms, 60_000) : 1500)

/** A polygon's sides, a whole number from three up — six, a hexagon, when
 *  nothing sensible was given. */
function clampSides(n: number): number {
  return Number.isFinite(n) && n >= 3 ? Math.min(POLYGON_MAX_SIDES, Math.round(n)) : 6
}

const read = (key: string): string | null => {
  try {
    return localStorage.getItem(key)
  } catch {
    // Storage blocked: every preference reads as its default.
    return null
  }
}

const write = (key: string, value: string): void => {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Not being able to remember the choice is no reason to refuse it — the
    // setting still holds for this session.
  }
}

/** A stored or typed range, or the default when it is not a usable one. */
const clampLiveMapRange = (mm: number): number =>
  Number.isFinite(mm) && mm >= LIVE_MAP_MIN_RANGE_MM ? Math.min(mm, 100) : LIVE_MAP_RANGE_MM

function storedFitOptions(): FitOptions {
  try {
    return sanitizeFitOptions(JSON.parse(read(FIT_OPTIONS_KEY) ?? 'null'))
  } catch {
    return sanitizeFitOptions(null)
  }
}

/** The stored ways of drawing, each one this version knows or its default. */
function storedDrawModes(): DrawModes {
  const known: { [K in keyof DrawModes]: readonly DrawModes[K][] } = {
    rectangle: ['corners', 'center', 'threePoint'],
    circle: ['center', 'twoPoint', 'threePoint'],
    arc: ['threePoint', 'center'],
    polygon: ['inscribed', 'circumscribed', 'diameter'],
  }
  let stored: Partial<Record<keyof DrawModes, unknown>> = {}
  try {
    stored = JSON.parse(read(DRAW_MODES_KEY) ?? '{}') ?? {}
  } catch {
    stored = {}
  }
  const pick = <K extends keyof DrawModes>(k: K): DrawModes[K] =>
    (known[k] as readonly unknown[]).includes(stored[k]) ? (stored[k] as DrawModes[K]) : DEFAULT_DRAW_MODES[k]
  return { rectangle: pick('rectangle'), circle: pick('circle'), arc: pick('arc'), polygon: pick('polygon') }
}

interface RePrefsState {
  /** Whether a point drawn on the sketch sheet snaps to the grid as well as
   *  to ends, the slice and pieces. Off by default: a scan's own points
   *  are what a profile is drawn to; a hand
   *  that wants round numbers switches it on with the key by the sketch
   *  tools. */
  gridSnap: boolean
  /** Optional display grid. Reference fitting starts on an unruled sheet. */
  sketchGrid: boolean
  /** Whether relations are drawn beside their pieces. On for new profiles;
   *  an existing stored choice is preserved. Selected relations stay visible. */
  sketchRelations: boolean
  /** Dimension callouts, independent of the relation glyphs. A dimension
   *  being placed or edited stays visible while this is off. */
  sketchDimensions: boolean
  /** All endpoint and spline control-point handles. Selected and hovered
   *  pieces keep their handles visible even with this off. */
  sketchControlPoints: boolean
  /** How Fit all chains cuts a slice — the Fit options window's fields, see
   *  core/fitOptions.ts. */
  fitOptions: FitOptions
  /** Whether the ghost of a feature being set up colours the scan near it by
   *  its deviation, and the range the ramp reads at, ± millimetres. On by
   *  default: the map is how the operator sees a feature settle onto the
   *  scan. */
  surfaceMap: boolean
  setSurfaceMap: (on: boolean) => void
  liveMap: boolean
  liveMapRange: number
  /** Snapping on an extrude (QUICKSURFACE's checkbox, off by default): an
   *  arrow dragged over the scan puts its end through the scan point under
   *  the cursor. */
  extrudeSnap: boolean
  /** How the rectangle, the circle and the arc are drawn — two corners or
   *  centre and corner, and so on; each tool keeps the way last chosen. */
  drawModes: DrawModes
  /** How many sides the Polygon tool draws. */
  polygonSides: number
  /** How long the feature list's playback holds each step once it is
   *  built, whether the viewport carries a caption naming the step, and
   *  whether the sketches' steps are passed over — only a step that changes
   *  the geometry shown. */
  playbackStepMs: number
  playbackCaption: boolean
  playbackSkipSketches: boolean
  setGridSnap: (on: boolean) => void
  setSketchGrid: (on: boolean) => void
  setSketchRelations: (on: boolean) => void
  setSketchDimensions: (on: boolean) => void
  setSketchControlPoints: (on: boolean) => void
  setFitOptions: (options: FitOptions) => void
  setLiveMap: (on: boolean) => void
  setExtrudeSnap: (on: boolean) => void
  setLiveMapRange: (mm: number) => void
  setDrawMode: <K extends keyof DrawModes>(tool: K, mode: DrawModes[K]) => void
  setPolygonSides: (sides: number) => void
  setPlaybackStepMs: (ms: number) => void
  setPlaybackCaption: (on: boolean) => void
  setPlaybackSkipSketches: (on: boolean) => void
}

export const useRePrefs = create<RePrefsState>()((set) => ({
  gridSnap: read(GRID_SNAP_KEY) === '1',
  // Preserve the grid for operators who already opted into grid snapping.
  sketchGrid: (read(SKETCH_GRID_KEY) ?? read(GRID_SNAP_KEY)) === '1',
  sketchRelations: read(SKETCH_RELATIONS_KEY) !== '0',
  sketchDimensions: read(SKETCH_DIMENSIONS_KEY) !== '0',
  sketchControlPoints: read(SKETCH_CONTROL_POINTS_KEY) === '1',
  fitOptions: storedFitOptions(),
  // Off until asked for, as QUICKSURFACE's Analysis box starts unticked;
  // an operator who turned it on keeps it on.
  surfaceMap: read('scanruler.surfaceAnalysis') === '1',
  setSurfaceMap: (surfaceMap) => {
    write('scanruler.surfaceAnalysis', surfaceMap ? '1' : '0')
    set({ surfaceMap })
  },
  liveMap: read(LIVE_MAP_KEY) === '1',
  extrudeSnap: read(EXTRUDE_SNAP_KEY) === '1',
  liveMapRange: clampLiveMapRange(Number(read(LIVE_MAP_RANGE_KEY))),
  drawModes: storedDrawModes(),
  polygonSides: clampSides(Number(read(POLYGON_SIDES_KEY) ?? 6)),
  playbackStepMs: clampPlaybackStep(Number(read(PLAYBACK_STEP_KEY) ?? 1500)),
  playbackCaption: read(PLAYBACK_CAPTION_KEY) !== '0',
  playbackSkipSketches: read(PLAYBACK_SKIP_SKETCHES_KEY) === '1',

  setSketchGrid: (sketchGrid) => {
    write(SKETCH_GRID_KEY, sketchGrid ? '1' : '0')
    set({ sketchGrid })
  },
  setGridSnap: (gridSnap) => {
    write(GRID_SNAP_KEY, gridSnap ? '1' : '0')
    set({ gridSnap })
  },
  setSketchRelations: (sketchRelations) => {
    write(SKETCH_RELATIONS_KEY, sketchRelations ? '1' : '0')
    set({ sketchRelations })
  },
  setSketchDimensions: (sketchDimensions) => {
    write(SKETCH_DIMENSIONS_KEY, sketchDimensions ? '1' : '0')
    set({ sketchDimensions })
  },
  setSketchControlPoints: (sketchControlPoints) => {
    write(SKETCH_CONTROL_POINTS_KEY, sketchControlPoints ? '1' : '0')
    set({ sketchControlPoints })
  },
  setFitOptions: (options) => {
    const fitOptions = sanitizeFitOptions(options)
    write(FIT_OPTIONS_KEY, JSON.stringify(fitOptions))
    set({ fitOptions })
  },
  setLiveMap: (liveMap) => {
    write(LIVE_MAP_KEY, liveMap ? '1' : '0')
    set({ liveMap })
  },
  setExtrudeSnap: (extrudeSnap) => {
    write(EXTRUDE_SNAP_KEY, extrudeSnap ? '1' : '0')
    set({ extrudeSnap })
  },
  setLiveMapRange: (mm) => {
    const liveMapRange = clampLiveMapRange(mm)
    write(LIVE_MAP_RANGE_KEY, String(liveMapRange))
    set({ liveMapRange })
  },
  setDrawMode: (tool, mode) =>
    set((s) => {
      const drawModes = { ...s.drawModes, [tool]: mode }
      write(DRAW_MODES_KEY, JSON.stringify(drawModes))
      return { drawModes }
    }),
  setPolygonSides: (sides) => {
    const polygonSides = clampSides(sides)
    write(POLYGON_SIDES_KEY, String(polygonSides))
    set({ polygonSides })
  },
  setPlaybackStepMs: (ms) => {
    const playbackStepMs = clampPlaybackStep(ms)
    write(PLAYBACK_STEP_KEY, String(playbackStepMs))
    set({ playbackStepMs })
  },
  setPlaybackCaption: (playbackCaption) => {
    write(PLAYBACK_CAPTION_KEY, playbackCaption ? '1' : '0')
    set({ playbackCaption })
  },
  setPlaybackSkipSketches: (playbackSkipSketches) => {
    write(PLAYBACK_SKIP_SKETCHES_KEY, playbackSkipSketches ? '1' : '0')
    set({ playbackSkipSketches })
  },
}))
