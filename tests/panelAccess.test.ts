// SPDX-License-Identifier: AGPL-3.0-only
// 1.3.17: what the Objects and History panels may do while a tool is open —
// one answer for every row, by what the operation does. QUICKSURFACE 8.0.128
// keeps its panels live inside every tool and greys Edit and Delete alone
// (analysis/quick-scan-v1.3.17/native/NOTES.md).
import { afterEach, describe, expect, it } from 'vitest'
import { useCommandActivity } from '../src/commands/activity'
import { useHistory } from '../src/state/historyStore'
import { useInteractiveAlign } from '../src/state/interactiveAlignStore'
import { panelAllows, panelDialogs, panelDo, panelHold, panelRefusal, panelRefuses, panelTool, registerPanelTools } from '../src/state/panelAccess'
import { useShell } from '../src/state/shellStore'
import { useStore } from '../src/state/store'

const base = { busy: false, draft: null, alignDraft: null, sectionDraft: null, dimDraft: null, statusText: '' }
const reset = () => {
  useStore.setState(base as never)
  useShell.setState({ extractOpen: false, editScanOpen: false, prepareStep: null })
  useHistory.setState({ restoring: false })
  useCommandActivity.setState({ running: null, progress: null })
  useInteractiveAlign.setState({ open: false })
  panelDialogs.setState({ titles: [] })
}

describe('panel access', () => {
  afterEach(reset)

  it('refuses nothing with no tool open', () => {
    reset()
    expect(panelTool()).toBeNull()
    for (const operation of ['inspect', 'display', 'annotate', 'structure'] as const) expect(panelRefusal(operation)).toBeNull()
  })

  it('keeps showing, hiding and renaming inside a tool, and refuses only what the tool stands on, by name', () => {
    useStore.setState({ alignDraft: {} } as never)
    expect(panelTool()).toBe('Align by Coordinate System')
    expect(panelRefusal('inspect')).toBeNull()
    expect(panelRefusal('display')).toBeNull()
    expect(panelRefusal('annotate')).toBeNull()
    expect(panelRefusal('structure')).toBe('Finish or cancel Align by Coordinate System first.')
    expect(panelAllows('display')).toBe(true)
    expect(panelAllows('structure')).toBe(false)
  })

  it('names each of the app\'s own tools', () => {
    useShell.setState({ extractOpen: true })
    expect(panelTool()).toBe('Extract Primitives')
    reset()
    useInteractiveAlign.setState({ open: true })
    expect(panelTool()).toBe('Align Interactive')
    reset()
    useStore.setState({ sectionDraft: {} } as never)
    expect(panelTool()).toBe('Cross section')
    reset()
    useStore.setState({ draft: { kind: 'plane' } } as never)
    expect(panelTool()).toBe('the plane editor')
    reset()
    useShell.setState({ editScanOpen: true, prepareStep: null })
    expect(panelTool()).toBe('Edit Scan')
    useShell.setState({ editScanOpen: true, prepareStep: 1 })
    expect(panelTool()).toBe('Prepare Scan')
  })

  it('holds everything but inspecting while the document is in flux', () => {
    useStore.setState({ busy: true, statusText: 'Saving project…' } as never)
    expect(panelHold()).toBe('Saving project…')
    expect(panelRefusal('inspect')).toBeNull()
    expect(panelRefusal('display')).toBe('Wait a moment: Saving project.')
    expect(panelRefusal('annotate')).toBe('Wait a moment: Saving project.')
    expect(panelRefusal('structure')).toBe('Wait a moment: Saving project.')
    reset()
    useHistory.setState({ restoring: true })
    expect(panelRefusal('display')).toBe('Wait a moment: a step of the history is being restored.')
    reset()
    useCommandActivity.setState({ running: { name: 'element.fit', title: 'Fit element', since: 0 }, progress: null })
    expect(panelRefusal('display')).toBe('Wait a moment: Fit element is running.')
  })

  it('takes a workspace\'s open tool and its hold through the registry', () => {
    let tool: string | null = 'Extrude'
    let hold: string | null = null
    const stop = registerPanelTools('test-workspace', { tool: () => tool, hold: () => hold })
    try {
      expect(panelTool()).toBe('Extrude')
      expect(panelRefusal('display')).toBeNull()
      expect(panelRefusal('structure')).toBe('Finish or cancel Extrude first.')
      // The app's own tool is named first.
      useStore.setState({ alignDraft: {} } as never)
      expect(panelTool()).toBe('Align by Coordinate System')
      reset()
      tool = null
      hold = 'the feature list is being played back'
      expect(panelRefusal('display')).toBe('Wait a moment: the feature list is being played back.')
      expect(() => registerPanelTools('test-workspace', { tool: () => null })).toThrow(/share the id/)
    } finally { stop() }
    expect(panelTool()).toBeNull()
    expect(panelRefusal('display')).toBeNull()
  })

  it('names a dialog that keeps its own state, ahead of the Edit Scan it was opened from (1.3.18)', () => {
    panelDialogs.setState({ titles: ['Mirror'] })
    expect(panelTool()).toBe('Mirror')
    expect(panelRefusal('display')).toBeNull()
    expect(panelRefusal('structure')).toBe('Finish or cancel Mirror first.')
    useShell.setState({ editScanOpen: true, prepareStep: null })
    expect(panelTool()).toBe('Mirror')
    panelDialogs.setState({ titles: [] })
    expect(panelTool()).toBe('Edit Scan')
    // An editor of the app's own still comes first.
    panelDialogs.setState({ titles: ['Scale'] })
    useShell.setState({ editScanOpen: false })
    useStore.setState({ alignDraft: {} } as never)
    expect(panelTool()).toBe('Align by Coordinate System')
  })

  it('says a provider that throws nothing', () => {
    const stop = registerPanelTools('broken', { tool: () => { throw new Error('no') } })
    try { expect(panelTool()).toBeNull() } finally { stop() }
  })

  it('puts the reason in the status line when a click or key is refused', () => {
    useShell.setState({ extractOpen: true })
    expect(panelRefuses('display')).toBe(false)
    expect(useStore.getState().statusText).toBe('')
    expect(panelRefuses('structure')).toBe(true)
    expect(useStore.getState().statusText).toBe('Finish or cancel Extract Primitives first.')
    let ran = 0
    expect(panelDo('structure', () => { ran++ })).toBe(false)
    expect(panelDo('display', () => { ran++ })).toBe(true)
    expect(ran).toBe(1)
  })
})
