// SPDX-License-Identifier: AGPL-3.0-only
// Dimension and Tolerance on the Analysis tab (Inspection group), 1.3.71.
// Before, their only keys were New dimension and New tolerance in the
// measuring panel, which closes with Extract primitives and comes back only
// through a chip at the edge of the view: easy to miss. The keys stand down as the
// panel's did, except for the empty box Add leaves in hand for the next one,
// which holds nothing and may be replaced. The tool inspector names the box
// that is open, and only where that box is on screen.
import { beforeEach, describe, expect, it, vi } from 'vitest'
const g = globalThis as unknown as { window?: object }
g.window ??= Object.assign(globalThis, { innerWidth: 1600, innerHeight: 900, addEventListener() {}, removeEventListener() {} })
import { renderToStaticMarkup } from 'react-dom/server'

// Server rendering reads a store's initial state; these read the state each
// test sets instead.
vi.mock('../src/state/shellStore', async (actual) => {
  const real = await actual<typeof import('../src/state/shellStore')>()
  const live = Object.assign(<T,>(select: (s: ReturnType<typeof real.useShell.getState>) => T) => select(real.useShell.getState()), real.useShell)
  return { ...real, useShell: live }
})
vi.mock('../src/state/store', async (actual) => {
  const real = await actual<typeof import('../src/state/store')>()
  const live = Object.assign(<T,>(select: (s: ReturnType<typeof real.useStore.getState>) => T) => select(real.useStore.getState()), real.useStore)
  return { ...real, useStore: live }
})
const { useShell } = await import('../src/state/shellStore')
const { useStore } = await import('../src/state/store')
const { DesktopRibbon } = await import('../src/ui/DesktopRibbon')
const { ToolInspector } = await import('../src/ui/ToolInspector')
import type { Element, Section } from '../src/state/store'
import type { PlaneFit, SphereFit } from '../src/core/types'

const noop = () => {}
const props = {
  canRegister: false, registrationOpen: false,
  onFit: noop, onSection: noop, onAlign: noop, onAutoAlign: noop, onFineAlign: noop, onPointAlign: noop,
  onExport: noop, onOpen: noop, onSave: noop, onSaveAs: noop, onDeselect: noop, onSnapshot: noop, onSurfaceArea: noop, onVolume: noop, onHideSelected: noop,
  onIsolate: noop, onShowHidden: noop, savable: false,
}
const ribbon = () => renderToStaticMarkup(<DesktopRibbon {...props} />)
/** The key's opening tag: its title and whether it is disabled. */
const key = (html: string, test: string) => html.match(new RegExp(`<button[^>]*data-test="${test}"[^>]*>`))?.[0] ?? ''
const disabled = (tag: string) => /\sdisabled=""/.test(tag)

const sphere: SphereFit = { kind: 'sphere', center: [0, 0, 0], radius: 5, sigma: 0.01, usedPoints: 100, regionSize: 100 } as SphereFit
const ball: Element = {
  id: 1, kind: 'sphere', name: 'Sphere(1)', color: '#123', status: 'done', visible: true, fit: sphere,
  source: { type: 'fitted', seeds: [1], settings: { method: 'gaussian', sigma: 0 } },
} as Element
const plane: PlaneFit = {
  kind: 'plane', center: [0, 0, 0], normal: [0, 0, 1], basisU: [1, 0, 0], basisV: [0, 1, 0], extentU: 5, extentV: 5,
  sigma: 0.01, usedPoints: 100, regionSize: 100, residualMin: -0.02, residualMax: 0.03,
}
const section: Section = {
  id: 2, name: 'Section 2', color: '#456', visible: true, ref: 'z', offset: 3,
  frame: { origin: [0, 0, 3], normal: [0, 0, 1], basisU: [1, 0, 0], basisV: [0, 1, 0] },
  cut: { points: Float32Array.from([2, 1, 3, 10, 1, 3, 10, 5, 3, 2, 1, 3]), offsets: Uint32Array.from([0, 4]) },
} as Section
void plane

describe('Analysis › Inspection: Dimension and Tolerance', () => {
  beforeEach(() => {
    useShell.setState({ ribbonTab: 'analysis', workspace: 'elements' })
    useStore.getState().beginLoad('part.stl')
    useStore.getState().finishLoad(100, 50, 20, [0, 0, 0])
    useStore.setState({ elements: [], sections: [], dimDraft: null, draft: null, sectionDraft: null, alignDraft: null, busy: false })
  })

  it('both keys are in the Inspection group, beside Section', () => {
    const html = ribbon()
    const inspection = html.slice(html.indexOf('data-test="ribbon-section"'), html.indexOf('data-test="ribbon-2d-measure"'))
    expect(inspection).toContain('data-test="ribbon-dimension"')
    expect(inspection).toContain('data-test="ribbon-tolerance"')
  })

  it('stand down, saying why, until something is fitted', () => {
    const html = ribbon()
    for (const k of ['ribbon-dimension', 'ribbon-tolerance']) {
      expect(disabled(key(html, k)), k).toBe(true)
      expect(key(html, k)).toMatch(/Fit an element first/)
    }
  })

  it('are offered once an element is fitted', () => {
    useStore.setState({ elements: [ball] })
    const html = ribbon()
    expect(disabled(key(html, 'ribbon-dimension'))).toBe(false)
    expect(disabled(key(html, 'ribbon-tolerance'))).toBe(false)
  })

  it('a section is enough for a dimension, not for a tolerance — as in the panel', () => {
    useStore.setState({ sections: [section] })
    const html = ribbon()
    expect(disabled(key(html, 'ribbon-dimension'))).toBe(false)
    expect(disabled(key(html, 'ribbon-tolerance'))).toBe(true)
  })

  it('the empty box Add leaves in hand does not hold them down; a box with work in it does', () => {
    useStore.setState({ elements: [ball] })
    useStore.getState().startDimension('form-flatness')
    let html = ribbon()
    expect(disabled(key(html, 'ribbon-dimension'))).toBe(false)
    expect(disabled(key(html, 'ribbon-tolerance'))).toBe(false)
    useStore.getState().setDimensionRef(0, 1)
    html = ribbon()
    expect(disabled(key(html, 'ribbon-dimension'))).toBe(true)
    expect(disabled(key(html, 'ribbon-tolerance'))).toBe(true)
  })

  it('an element box open holds them down', () => {
    useStore.setState({ elements: [ball] })
    useStore.getState().startDraft('plane')
    const html = ribbon()
    expect(disabled(key(html, 'ribbon-dimension'))).toBe(true)
    expect(disabled(key(html, 'ribbon-tolerance'))).toBe(true)
  })
})

describe('the tool inspector names the box on screen', () => {
  const title = () => renderToStaticMarkup(<ToolInspector><p>content</p></ToolInspector>).match(/data-test="tool-inspector" aria-label="([^"]*)"/)?.[1]
  beforeEach(() => {
    useShell.setState({ ribbonTab: 'analysis', workspace: 'elements', extractOpen: false, inspectorOpen: true, editScanOpen: false, prepareStep: null })
    useStore.setState({ elements: [ball], dimDraft: null, draft: null, sectionDraft: null, alignDraft: null })
  })

  it('Dimension for a dimension, GD&T tolerance for a tolerance', () => {
    useStore.getState().startDimension('dist-point-point')
    expect(title()).toBe('Dimension')
    useStore.getState().startDimension('form-flatness')
    expect(title()).toBe('GD&amp;T tolerance')
  })

  it('an Analysis workspace shows its own panel under its own name, though a box is left open', () => {
    useStore.getState().startDimension('dist-point-point')
    useShell.setState({ workspace: 'deviation' })
    expect(title()).toBe('Compare')
    useShell.setState({ workspace: 'thickness' })
    expect(title()).toBe('Wall thickness')
  })
})
