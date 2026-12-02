// SPDX-License-Identifier: AGPL-3.0-only
// Audit roadmap 14 (found by e2e-gdt in 1.3.71): Extract primitives' Auto
// Constrain, on by default as in QUICKSURFACE, held a pin made 0.1 mm off its
// shaft onto the shaft's axis, and its coaxiality read 0 instead of Ø 0.200.
// From 1.3.74 the fit records the hold, and a tolerance read on a held fit
// keeps its value but says so, in the box, the rows, the summary, the agent's
// readout and on the pin.
import { describe, expect, it } from 'vitest'
import { evaluateTolerance } from '../src/core/tolerances'
import { pinNotes } from '../src/core/dimensions'
import type { CylinderFit, FitHold, PlaneFit } from '../src/core/types'

const measured = { sigma: 0.002, usedPoints: 1234, regionSize: 1300, formError: 0.01 }
const cylinder = (center: [number, number, number], constraint?: FitHold): CylinderFit => ({
  kind: 'cylinder', center, axis: [0, 0, 1], radius: 5, length: 40, coverage: 360, ...measured, ...(constraint ? { constraint } : {}),
}) as CylinderFit
const plane = (constraint?: FitHold): PlaneFit => ({
  kind: 'plane', center: [0, 0, 0], normal: [0, 0, 1], extentU: 40, extentV: 40, ...measured, ...(constraint ? { constraint } : {}),
}) as PlaneFit

describe('a tolerance read on a held fit says so', () => {
  it('a free fit carries no warning', () => {
    const v = evaluateTolerance('loc-coaxiality', [cylinder([0.1, 0, 0]), cylinder([0, 0, 0])])
    expect(v.invalid).toBeUndefined()
    expect(v.warning ?? '').not.toMatch(/held/)
  })

  it('held on its datum’s axis by Auto Constrain: coaxiality reads 0, and the warning says why and what to do', () => {
    const pin = cylinder([0, 0, 0], { to: 'parallel to Cylinder(1), on the axis of Cylinder(1)', auto: true, coincident: true })
    const v = evaluateTolerance('loc-coaxiality', [pin, cylinder([0, 0, 0])])
    expect(v.value).toMatch(/^Ø ?0\.000/)
    expect(v.warning).toMatch(/Auto Constrain held \(parallel to Cylinder\(1\), on the axis of Cylinder\(1\)\)/)
    expect(v.warning).toMatch(/can read 0 by construction/)
    expect(v.warning).toMatch(/Untick Auto Constrain/)
  })

  it('a form tolerance on a held fit is read on the held shape', () => {
    const v = evaluateTolerance('form-flatness', [plane({ to: 'Parallel to OXY', auto: false, coincident: false })])
    expect(v.value).toBeDefined()
    expect(v.warning).toMatch(/a constraint held \(Parallel to OXY\), not on the free fit/)
  })

  it('the pin carries a short line too', () => {
    const pin = cylinder([0, 0, 0], { to: 'on the axis of Cylinder(1)', auto: true, coincident: true })
    const value = evaluateTolerance('loc-coaxiality', [pin, cylinder([0, 0, 0])])
    const notes = pinNotes({ dim: { id: 1, type: 'loc-coaxiality', name: 'Coaxiality 1', refs: [2, 1] }, title: 'Coaxiality to A', value } as never)
    expect(notes).toContain('⚠ on a held fit')
  })
})
