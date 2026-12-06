// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest'
import type { Vec2 } from '../src/core/flat/types'
import { approximateSectionControls } from '../src/core/section/sectionApproximate'

describe('Multiple sections freeform approximation', () => {
  it('retains the nonuniform periodic control polygon on a sparse triangular section', () => {
    const data: Vec2[] = [[-1, -1], [3.5, 0], [8, 1], [5, 3.5], [2, 6], [.5, 2.5], [-1, -1]]
    const curve = approximateSectionControls(data, true, .05)!
    const poles = [[1.49419992, 2.26417557], [-4.34589313, -2.45048313], [13.90321780, -.46678729], [.30638496, 8.43339677]]
    const knots = [0, .311940445, .599051169, .799525584, 1]
    expect(curve.closed).toBe(true)
    expect(curve.knots).toHaveLength(knots.length)
    expect(curve.poles).toHaveLength(poles.length)
    curve.knots.forEach((k, i) => expect(k).toBeCloseTo(knots[i], 8))
    curve.poles.forEach(([x, y], i) => expect(Math.hypot(x - poles[i][0], y - poles[i][1])).toBeLessThan(1e-7))
  })

  it('represents a three-point open section as a cubic on its chord-length domain', () => {
    const curve = approximateSectionControls([[0, 20], [4, 23], [9, 19]], false, .05)!
    expect(curve.knots).toEqual([0, 5, 5 + Math.sqrt(41)])
    expect(curve.poles).toHaveLength(5)
    expect(curve.poles[1][0]).toBeCloseTo(1.34731429, 7)
    expect(curve.poles[3][1]).toBeCloseTo(21.80113274, 7)
  })

  it('reconstructs two distinct endpoints with the measured quarter-point handles', () => {
    const curve = approximateSectionControls([[0, 0], [4, 3]], false, .05)!
    expect(curve.knots).toEqual([0, 1])
    expect(curve.poles).toEqual([[0, 0], [1, .75], [3, 2.25], [4, 3]])
  })

  it('rejects invalid tolerances and coincident points', () => {
    expect(approximateSectionControls([[0, 0], [0, 0]], false, .05)).toBeNull()
    expect(approximateSectionControls([[0, 0], [1, 1]], false, NaN)).toBeNull()
    expect(approximateSectionControls([], false, 1)).toBeNull()
  })
})

