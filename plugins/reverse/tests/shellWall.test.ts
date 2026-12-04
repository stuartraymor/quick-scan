// SPDX-License-Identifier: AGPL-3.0-only
// 1.4.2: the wall a Shell box opens with is the same from the ribbon as
// from the CAD panel: the Thickness map's mean, rounded, when one was
// measured.
import { afterEach, describe, expect, it } from 'vitest'
import { usePrefs } from '../../../src/state/prefsStore'
import { useThickness } from '../../../src/state/thicknessStore'
import { shellWallFromMap } from '../app/shellWall'

const before = { thickness: useThickness.getState(), units: usePrefs.getState().units }
afterEach(() => {
  useThickness.setState({ status: before.thickness.status, stats: before.thickness.stats })
  usePrefs.setState({ units: before.units })
})
const measured = (mean: number) => useThickness.setState({ status: 'ready', stats: { mean } as never })

describe('the wall a Shell opens with', () => {
  it('is nothing when no Thickness map was measured', () => {
    useThickness.setState({ status: 'idle', stats: null })
    expect(shellWallFromMap()).toEqual({})
    // Stale numbers of a map that is being measured again do not count.
    useThickness.setState({ status: 'idle', stats: { mean: 2 } as never })
    expect(shellWallFromMap()).toEqual({})
  })

  it('is the map’s mean to the twentieth of a millimetre', () => {
    usePrefs.setState({ units: 'mm' })
    measured(2.337)
    expect(shellWallFromMap()).toEqual({ thickness: 2.35, thicknessFrom: 'map' })
    measured(0.874)
    expect(shellWallFromMap().thickness).toBeCloseTo(0.85, 12)
  })

  it('is a round inch step when the display is in inches', () => {
    usePrefs.setState({ units: 'in' })
    measured(2.337)
    const wall = shellWallFromMap().thickness as number
    // 2.337 mm is 0.09201 in: 0.090 in to the 0.005 in step, 2.286 mm.
    expect(wall / 25.4).toBeCloseTo(0.09, 9)
  })

  it('is nothing for a mean that is no size', () => {
    measured(0)
    expect(shellWallFromMap()).toEqual({})
    measured(Number.NaN)
    expect(shellWallFromMap()).toEqual({})
  })
})
