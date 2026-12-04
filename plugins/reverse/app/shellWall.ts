// SPDX-License-Identifier: AGPL-3.0-only
// The wall a Shell box opens with, wherever it is opened from (1.4.2: the
// ribbon's Shell opened at the default wall while the CAD panel's key
// opened at the measured one).
import { boundLength } from '../../../src/app/useUnits'
import { usePrefs } from '../../../src/state/prefsStore'
import { useThickness } from '../../../src/state/thicknessStore'

/** The shell's wall from the Thickness map's reading of the part, when one
 *  was measured: its mean, to the twentieth of a millimetre — or, in inches,
 *  to the round inch step beside it (0.005 in). Nothing when no map was
 *  measured: the box then opens at its own default. */
export function shellWallFromMap(): { thickness: number; thicknessFrom: 'map' } | Record<string, never> {
  const t = useThickness.getState()
  const mean = t.status === 'ready' && t.stats && Number.isFinite(t.stats.mean) && t.stats.mean > 0 ? t.stats.mean : null
  if (mean === null) return {}
  const len = boundLength(usePrefs.getState().units)
  const inchStep = len.step(0.05)
  const wall = len.units === 'mm' ? Math.round(mean * 20) / 20 : len.fromDisplay(Math.round(len.toDisplay(mean) / inchStep) * inchStep)
  return { thickness: wall, thicknessFrom: 'map' }
}
