// SPDX-License-Identifier: AGPL-3.0-only
// The angle a revolve's box takes: kept as typed, its sign the way round.
import { describe, expect, it } from 'vitest'
import { coilOf, withoutCoil } from '../state/reFeatureHelpers'
import { REVOLVE_MIN_DEG, revolveAngle, revolveShown, revolveTyped } from '../state/reDrafts'

describe('a revolve’s angle as typed', () => {
  it('keeps every decimal typed', () => {
    for (const deg of [33.75, 22.5, 12.345, 7.03125, 0.05, 359.99]) expect(revolveAngle(deg, 0)).toBe(deg)
  })

  it('stops a plain revolve at a full turn and lets a coil wind on', () => {
    expect(revolveAngle(400, 0)).toBe(360)
    expect(revolveAngle(1080, 2)).toBe(1080)
    expect(revolveAngle(0, 0)).toBe(REVOLVE_MIN_DEG)
  })

  it('takes a negative angle as the other way round, and shows it so', () => {
    const back = revolveTyped(-45, 0)
    expect(back).toEqual({ angleDeg: 45, reversed: true })
    expect(revolveShown({ ...back, pitch: 0 })).toBe(-45)
    const on = revolveTyped(45, 0)
    expect(on).toEqual({ angleDeg: 45, reversed: false })
    expect(revolveShown({ ...on, pitch: 0 })).toBe(45)
  })

  it('leaves a coil’s way round to its hand', () => {
    expect(revolveTyped(-720, 5)).toEqual({ angleDeg: 720, reversed: false })
    expect(revolveShown({ angleDeg: 720, pitch: 5, reversed: true })).toBe(720)
  })

  it('saves the way round with a plain revolve only, and takes it off again', () => {
    expect(coilOf({ pitch: 0, leftHanded: false, reversed: true })).toEqual({ reversed: true })
    expect(coilOf({ pitch: 0, leftHanded: false, reversed: false })).toEqual({})
    expect(coilOf({ pitch: 4, leftHanded: true, reversed: true })).toEqual({ pitch: 4, leftHanded: true })
    expect(withoutCoil({ id: 1, pitch: 4, leftHanded: true, reversed: true })).toEqual({ id: 1 })
  })
})
