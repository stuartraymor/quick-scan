// SPDX-License-Identifier: AGPL-3.0-only
// Work open in a box when the project is saved (the user's report, 1.3.70:
// lines and extrusions "don't show up after I save"). A sketch open with
// pieces in it, and an Extrude or Revolve box with its preview, go into the
// file as their OK would put them, the box left open and the store as it
// was; what the file cannot take as it stands — another kind of box, an
// Extrude not ready — is named for Save to ask about. Plain zustand, no DOM.

import { beforeEach, describe, expect, it } from 'vitest'
import { applyReversePart, collectReversePart, reverseSection, validateReversePart } from '../app/projectSection'
import { useReverse } from '../state/reStore'
import type { FeatureDraft } from '../state/reTypes'
import { XY } from './reKit'

const s = () => useReverse.getState()

function drawSquare(size = 10) {
  s().setSketchTool('rectangle')
  s().sketchClick([0, 0], 0.5, false, { off: true })
  s().sketchClick([size, size], 0.5, false, { off: true })
}

function finishSquare(size = 10): number {
  s().startSketch({ kind: 'world', axis: 'z', offset: 0 }, XY)
  drawSquare(size)
  const id = s().commitSketch()
  if (id === null) throw new Error('the square did not finish')
  return id
}

/** The part as the file holds it, through JSON, put back in a fresh store. */
function reopen() {
  const part = validateReversePart(JSON.parse(JSON.stringify(collectReversePart())))
  s().reset()
  applyReversePart(part)
  return s()
}

beforeEach(() => {
  s().reset()
  useReverse.setState({ features: [], rolledBack: [], featureDraft: null, nextFeatureId: 1, nextOfKind: {}, results: {}, bodies: [], sketchDraft: null, extrudeDraft: null, revolveDraft: null, past: [] })
})

describe('a save with a sketch open', () => {
  it('holds the sketch as it stands, and leaves the box open and the list as it was', () => {
    s().startSketch({ kind: 'world', axis: 'z', offset: 0 }, XY)
    drawSquare()
    const draft = s().sketchDraft
    const part = collectReversePart()!
    expect(part.features).toHaveLength(1)
    expect(part.features[0]).toMatchObject({ kind: 'sketch', name: 'Sketch(1)', visible: true })
    expect((part.features[0] as { sketch: { entities: unknown[] } }).sketch.entities).toHaveLength(4)
    expect(part.nextFeatureId).toBe(2)
    expect(part.nextOfKind).toMatchObject({ sketch: 1 })
    // Nothing in the session moved: the box is open, nothing is committed.
    expect(s().sketchDraft).toBe(draft)
    expect(s().features).toHaveLength(0)
    expect(s().nextFeatureId).toBe(1)
    expect(reverseSection.hasDraft!()).toBe(false)
    expect(reverseSection.openWork!()).toEqual([])
  })

  it('opens again with the sketch finished, named and numbered as OK would have', () => {
    s().startSketch({ kind: 'world', axis: 'z', offset: 0 }, XY)
    drawSquare()
    const back = reopen()
    expect(back.features.map((f) => [f.kind, f.name])).toEqual([['sketch', 'Sketch(1)']])
    expect(back.sketchDraft).toBeNull()
    // The next sketch is the second.
    s().startSketch({ kind: 'world', axis: 'z', offset: 5 }, XY)
    drawSquare(4)
    expect(s().commitSketch()).toBe(2)
    expect(s().features.map((f) => f.name)).toEqual(['Sketch(1)', 'Sketch(2)'])
  })

  it('holds the pieces added to a sketch opened for an edit, the old one still in the list', () => {
    const id = finishSquare()
    s().editSketch(id)
    s().setSketchTool('line')
    s().sketchClick([2, 5], 0.5, false, { off: true })
    s().sketchClick([8, 5], 0.5, false, { off: true })
    s().setSketchTool('select')
    const saved = collectReversePart()!.features.find((f) => f.id === id) as { sketch: { entities: unknown[] } }
    expect(saved.sketch.entities.length).toBeGreaterThan(4)
    const kept = s().features.find((f) => f.id === id) as { sketch: { entities: unknown[] } }
    expect(kept.sketch.entities).toHaveLength(4)
  })

  it('leaves out an empty sketch, as OK does', () => {
    s().startSketch({ kind: 'world', axis: 'z', offset: 0 }, XY)
    expect(collectReversePart()).toBeUndefined()
  })

  it('tells the unsaved-changes watch about a piece drawn, a cancel, not a selection', () => {
    let changed = 0
    const stop = reverseSection.watch!(() => changed++, () => {})
    try {
      s().startSketch({ kind: 'world', axis: 'z', offset: 0 }, XY)
      drawSquare()
      const drawn = changed
      expect(drawn).toBeGreaterThan(0)
      s().setSketchTool('select')
      s().clearSelection()
      expect(changed).toBe(drawn)
      s().discardSketch()
      expect(changed).toBeGreaterThan(drawn)
    } finally {
      stop()
    }
  })
})

describe('a save with the Extrude box open', () => {
  it('holds the extrude as its OK would make it, the sketch used put away', () => {
    const sketch = finishSquare()
    s().startExtrude(sketch)
    s().setExtrude({ extent: { kind: 'distance', from: 0, to: 12 } })
    const part = collectReversePart()!
    expect(part.features.map((f) => [f.kind, f.name, f.visible])).toEqual([['sketch', 'Sketch(1)', false], ['extrude', 'Extrude 1', true]])
    expect(part.features[1]).toMatchObject({ sketchId: sketch, extent: { kind: 'distance', from: 0, to: 12 } })
    expect(s().extrudeDraft).not.toBeNull()
    expect(s().features).toHaveLength(1)
    // What the file holds is what OK makes.
    s().commitExtrude()
    expect(JSON.parse(JSON.stringify(collectReversePart()!.features))).toEqual(JSON.parse(JSON.stringify(part.features)))
  })

  it('names a box that is not ready, which the file cannot hold', () => {
    const sketch = finishSquare()
    s().startExtrude(sketch, [])
    expect(collectReversePart()!.features).toHaveLength(1)
    expect(reverseSection.openWork!()).toEqual([{ name: 'the Extrude box' }])
    expect(reverseSection.hasDraft!()).toBe(true)
  })
})

describe('a save with another box open', () => {
  it('names it, with the box’s OK to finish it', () => {
    useReverse.setState({ featureDraft: { kind: 'shell' } as unknown as FeatureDraft })
    const open = reverseSection.openWork!()
    expect(open.map((w) => w.name)).toEqual(['the Shell box'])
    expect(typeof open[0].finish).toBe('function')
    expect(reverseSection.hasDraft!()).toBe(true)
    expect(reverseSection.saveSays!()).toEqual(['The Shell box is still open and is not in the file.'])
  })
})
