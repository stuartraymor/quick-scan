// SPDX-License-Identifier: AGPL-3.0-only
// The Analysis ribbon tab holds three workspaces. Clicking the tab while one
// of them is open, or coming back to it from Settings, keeps that one: before
// 1.3.69 it threw Wall thickness and 2D Measure out for the deviation map.
import { beforeEach, describe, expect, it } from 'vitest'
import { useShell } from '../src/state/shellStore'

describe('setRibbonTab', () => {
  beforeEach(() => useShell.setState({ workspace: 'elements', ribbonTab: 'main' }))

  it('opens the deviation map when the Analysis tab is entered from elsewhere', () => {
    useShell.getState().setRibbonTab('analysis', 'deviation')
    expect(useShell.getState()).toMatchObject({ ribbonTab: 'analysis', workspace: 'deviation' })
  })

  it.each(['thickness', 'flat'])('keeps %s open when the Analysis tab is clicked again', (workspace) => {
    useShell.setState({ workspace, ribbonTab: 'analysis' })
    useShell.getState().setRibbonTab('analysis', 'deviation')
    expect(useShell.getState().workspace).toBe(workspace)
  })

  it('keeps Wall thickness open across a visit to the Settings tab', () => {
    useShell.setState({ workspace: 'thickness', ribbonTab: 'analysis' })
    useShell.getState().setRibbonTab('settings', undefined)
    expect(useShell.getState().workspace).toBe('thickness')
    useShell.getState().setRibbonTab('analysis', 'deviation')
    expect(useShell.getState()).toMatchObject({ ribbonTab: 'analysis', workspace: 'thickness' })
  })

  it('still leaves Analysis for another tab’s workspace', () => {
    useShell.setState({ workspace: 'thickness', ribbonTab: 'analysis' })
    useShell.getState().setRibbonTab('main', 'elements')
    expect(useShell.getState().workspace).toBe('elements')
  })
})
