// SPDX-License-Identifier: AGPL-3.0-only
// 1.3.90, from the application audit: the CAD part with no feature in it.
// Its parameter table is there before any feature, yet a part with no
// feature was not written at all — parameters typed in were lost on Save
// (and in the recovery checkpoint) while the status said saved, and with no
// scan Save refused outright. The feature counter went too, so features
// made after reopening took ids that notes on deleted bodies still named.
// And the Overlaps switch, named an undo step, made none: Ctrl+Z after it
// undid the step before.
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { clearHistory, configureHistory, historyAction, installHistory, undo } from '../../../src/state/historyStore'
import { collectReversePart, reverseSection, validateReversePart } from '../app/projectSection'
import { useReverse } from '../state/reStore'
import reversePlugin from '../plugin'
import { rectangleSketch } from './reKit'
import { resetReverse } from './reReset'

const s = () => useReverse.getState()
const roundTrip = () => validateReversePart(JSON.parse(JSON.stringify(collectReversePart())))
const reopen = (part: ReturnType<typeof roundTrip>) => { resetReverse(); reverseSection.prepare!(part, undefined as never)() }

beforeAll(() => reversePlugin.install?.())
afterEach(resetReverse)

describe('a CAD part with no feature', () => {
  beforeEach(resetReverse)

  it('writes nothing in a fresh session, which holds no work', () => {
    expect(collectReversePart()).toBeUndefined()
    expect(reverseSection.holdsWork!()).toBe(false)
  })

  it('keeps parameters typed in before any feature, through save and reopen', () => {
    // As the table does it: a row added, then named and given its value.
    expect(s().setParameter(s().addParameter('length'), { name: 'wall', expression: '2' })).toBeNull()
    expect(s().setParameter(s().addParameter('length'), { name: 'boss', expression: 'wall * 6' })).toBeNull()
    expect(reverseSection.holdsWork!()).toBe(true)
    expect(reverseSection.holds!()).toEqual({ features: 0, parameters: 2 })
    const part = roundTrip()
    expect(part.features).toEqual([])
    expect(part.parameters?.map((p) => p.name)).toEqual(['wall', 'boss'])
    expect(reverseSection.hasContent!(part)).toBe(true)
    reopen(part)
    expect(s().parameters.map((p) => [p.name, p.expression])).toEqual([['wall', '2'], ['boss', 'wall * 6']])
    expect(s().parameterTable.readings.map((r) => r.value)).toEqual([2, 12])
  })

  it('keeps the feature counter after every feature is deleted, so new ids stay new', () => {
    useReverse.setState({ features: [rectangleSketch(1, 10, 10)], nextFeatureId: 6, nextOfKind: { sketch: 5 } })
    s().removeFeature(1)
    expect(s().features).toEqual([])
    const part = roundTrip()
    expect(part.nextFeatureId).toBe(6)
    // Nothing in it is work: no prompt to save a session with nothing in it.
    expect(reverseSection.hasContent!(part)).toBe(false)
    expect(reverseSection.holdsWork!()).toBe(false)
    reopen(part)
    expect(s().nextFeatureId).toBe(6)
  })
})

describe('the Overlaps switch', () => {
  let stops: (() => void)[] = []
  beforeEach(() => {
    resetReverse()
    clearHistory()
    stops = [configureHistory({}), installHistory()]
    useReverse.setState({ features: [rectangleSketch(1, 10, 10)], nextFeatureId: 2 })
  })
  afterEach(() => { for (const stop of stops.reverse()) stop() })

  it('is its own undo step, and Ctrl+Z takes it back rather than the step before', async () => {
    historyAction('See-through', () => s().setBodiesSeeThrough(false))
    const seeThrough = s().bodiesSeeThrough
    s().setOverlapsShown(false)
    expect(s().overlapsShown).toBe(false)
    await undo()
    expect(s().overlapsShown).toBe(true)
    expect(s().bodiesSeeThrough).toBe(seeThrough)
  })
})
