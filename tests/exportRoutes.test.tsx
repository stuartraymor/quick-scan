// SPDX-License-Identifier: AGPL-3.0-only
// The fitted elements as STEP and the scan as a point cloud, from the ribbon
// and the app menu (audit roadmap 15, 1.3.72). Before, both were keys in the
// measuring panel alone: that panel closes with Extract primitives, and the
// ribbon's Export key, the app menu's Export Model and the panel's own Export
// STEP did not agree on what they wrote. Now Export Model › Export ▾ offers both
// forms of each, the app menu offers the form last chosen and names it, and
// every elements key asks the same question of whether there is anything to
// write (`elementsStepHasContent`).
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
vi.mock('../src/state/flatStore', async (actual) => {
  const real = await actual<typeof import('../src/state/flatStore')>()
  const live = Object.assign(<T,>(select: (s: ReturnType<typeof real.useFlat.getState>) => T) => select(real.useFlat.getState()), real.useFlat)
  return { ...real, useFlat: live }
})
const { useShell } = await import('../src/state/shellStore')
const { useStore } = await import('../src/state/store')
const { useFlat } = await import('../src/state/flatStore')
const { DesktopRibbon } = await import('../src/ui/DesktopRibbon')
const { AppMenu } = await import('../src/ui/AppMenu')
const { elementsStepHasContent } = await import('../src/app/exports')
import type { Element, Section } from '../src/state/store'
import type { SphereFit } from '../src/core/types'
import type { FlatElement } from '../src/core/flat/elements'

const noop = () => {}
const props = {
  canRegister: false, registrationOpen: false,
  onFit: noop, onSection: noop, onAlign: noop, onAutoAlign: noop, onFineAlign: noop, onPointAlign: noop,
  onExport: noop, onOpen: noop, onSave: noop, onSaveAs: noop, onDeselect: noop, onSnapshot: noop, onSurfaceArea: noop, onVolume: noop, onHideSelected: noop,
  onIsolate: noop, onShowHidden: noop, savable: false, onExportElements: noop, onExportCloud: noop,
}
const ribbon = (extra: Partial<typeof props> = {}) => renderToStaticMarkup(<DesktopRibbon {...props} {...extra} />)
const menu = () => renderToStaticMarkup(
  <AppMenu onNew={noop} onSave={noop} onSaveAs={noop} onOpen={noop} onImportScan={noop} onImportCad={noop} onExportModel={noop}
    onExportMesh={noop} onExportElements={noop} onExportCloud={noop} onOpenFile={noop} savable={false} />,
)
/** A button's opening tag, by its data-test. */
const key = (html: string, test: string) => html.match(new RegExp(`<button[^>]*data-test="${test}"[^>]*>`))?.[0] ?? ''
const disabled = (tag: string) => /\sdisabled=""/.test(tag)
const label = (html: string, test: string) => html.match(new RegExp(`data-test="${test}"[^>]*>(?:<[^>]+>)*?<span>([^<]*)</span>`))?.[1]

const sphere = { kind: 'sphere', center: [0, 0, 0], radius: 5, sigma: 0.01, usedPoints: 100, regionSize: 100 } as SphereFit
const ball = {
  id: 1, kind: 'sphere', name: 'Sphere(1)', color: '#123', status: 'done', visible: true, fit: sphere,
  source: { type: 'fitted', seeds: [1], settings: { method: 'gaussian', sigma: 0 } },
} as Element
const cut: Section = {
  id: 2, name: 'Section 2', color: '#456', visible: true, ref: 'z', offset: 3,
  frame: { origin: [0, 0, 3], normal: [0, 0, 1], basisU: [1, 0, 0], basisV: [0, 1, 0] },
  cut: { points: Float32Array.from([2, 1, 3, 10, 1, 3]), offsets: Uint32Array.from([0, 2]) },
} as Section
// An extruded shadow: a block in the solids form, nothing in the surfaces form.
const block = { ...cut, id: 3, name: 'Shadow 3', kind: 'shadow', cut: { ...cut.cut, shadow: {} } } as unknown as Section
const flatEmpty = { subject: { kind: 'image' as const }, elements: [], sheets: {} }

const ELEMENT_KEYS = ['ribbon-elements-as-step-solids-and-faces', 'ribbon-elements-as-step-construction-surfaces']
const CLOUD_KEYS = ['ribbon-scan-as-point-cloud-ply', 'ribbon-scan-as-point-cloud-xyz']

describe('Export Model › Export ▾ on the ribbon', () => {
  beforeEach(() => {
    useShell.setState({ ribbonTab: 'main', workspace: 'elements', appMenuOpen: true })
    useStore.getState().beginLoad('part.stl')
    useStore.getState().finishLoad(100, 50, 20, [0, 0, 0])
    useStore.setState({ elements: [], sections: [], dimDraft: null, draft: null, sectionDraft: null, alignDraft: null, busy: false })
    useFlat.setState(flatEmpty)
  })

  it('sits in the Export Model group beside the Export key, with both forms of each export', () => {
    const html = ribbon()
    const group = html.slice(html.indexOf('data-test="ribbon-export"'), html.indexOf('>Export Model<'))
    expect(group).toContain('data-test="export-menu"')
    for (const k of [...ELEMENT_KEYS, ...CLOUD_KEYS]) expect(group, k).toContain(`data-test="${k}"`)
    expect(label(html, 'ribbon-elements-as-step-solids-and-faces')).toBe('Elements as STEP: solids and faces')
  })

  it('is on every tab with an Export Model group', () => {
    for (const tab of ['main', 'freeform', 'cad']) {
      useShell.setState({ ribbonTab: tab })
      expect(ribbon(), tab).toContain('data-test="export-menu"')
    }
  })

  it('the elements keys stand down, saying why, with nothing to write; the cloud keys are live with a scan', () => {
    const html = ribbon()
    for (const k of ELEMENT_KEYS) {
      expect(disabled(key(html, k)), k).toBe(true)
      expect(key(html, k), k).toMatch(/nothing to write yet/)
    }
    for (const k of CLOUD_KEYS) expect(disabled(key(html, k)), k).toBe(false)
  })

  it('a fitted element makes both forms live', () => {
    useStore.setState({ elements: [ball] })
    const html = ribbon()
    for (const k of ELEMENT_KEYS) expect(disabled(key(html, k)), k).toBe(false)
  })

  it('an extruded shadow alone is written only as solids', () => {
    useStore.setState({ sections: [block] })
    const html = ribbon()
    expect(disabled(key(html, ELEMENT_KEYS[0]))).toBe(false)
    expect(disabled(key(html, ELEMENT_KEYS[1]))).toBe(true)
  })

  it('no scan, no point cloud', () => {
    useStore.setState({ fileName: null })
    const html = ribbon()
    for (const k of CLOUD_KEYS) {
      expect(disabled(key(html, k)), k).toBe(true)
      expect(key(html, k)).toMatch(/Open a scan first/)
    }
  })

  it('a box with work in it holds them down; the empty box Create leaves in hand does not (1.3.73)', () => {
    useStore.setState({ elements: [ball] })
    useStore.getState().startDraft('plane')
    let html = ribbon()
    for (const k of [...ELEMENT_KEYS, ...CLOUD_KEYS]) expect(disabled(key(html, k)), k).toBe(false)
    useStore.setState({ draft: { ...useStore.getState().draft!, editId: 1 } })
    html = ribbon()
    for (const k of [...ELEMENT_KEYS, ...CLOUD_KEYS]) expect(disabled(key(html, k)), k).toBe(true)
  })

  it('without the handlers there is no menu (a host that has not wired them)', () => {
    expect(ribbon({ onExportElements: undefined, onExportCloud: undefined })).not.toContain('data-test="export-menu"')
  })
})

describe('the app menu', () => {
  beforeEach(() => {
    useShell.setState({ appMenuOpen: true })
    useStore.getState().beginLoad('part.stl')
    useStore.getState().finishLoad(100, 50, 20, [0, 0, 0])
    useStore.setState({ elements: [], sections: [], busy: false, stepStyle: 'solids', cloudFormat: 'ply' })
    useFlat.setState(flatEmpty)
  })

  it('offers Export Elements and Export Point Cloud after Export Model, named by the form they write', () => {
    useStore.setState({ elements: [ball], stepStyle: 'surfaces', cloudFormat: 'xyz' })
    const html = menu()
    const model = html.indexOf('data-test="menu-export-model"')
    expect(model).toBeGreaterThan(-1)
    expect(html.indexOf('data-test="menu-export-elements"')).toBeGreaterThan(model)
    expect(html).toContain('Export Elements (surfaces) ...')
    expect(html).toContain('Export Point Cloud (XYZ) ...')
    expect(disabled(key(html, 'menu-export-elements'))).toBe(false)
    expect(disabled(key(html, 'menu-export-cloud'))).toBe(false)
  })

  it('Export Elements stands down with nothing to write; Export Point Cloud with no scan', () => {
    useStore.setState({ fileName: null })
    const html = menu()
    expect(disabled(key(html, 'menu-export-elements'))).toBe(true)
    expect(key(html, 'menu-export-elements')).toMatch(/nothing to write yet/)
    expect(disabled(key(html, 'menu-export-cloud'))).toBe(true)
  })

  it('Export Model no longer claims to write the fitted geometry', () => {
    expect(key(menu(), 'menu-export-model')).not.toMatch(/fitted geometry/)
  })
})

describe('elementsStepHasContent — the one test every elements key asks', () => {
  it('a fitted element, in either form', () => {
    for (const style of ['solids', 'surfaces'] as const) expect(elementsStepHasContent(style, { elements: [ball], sections: [] }, flatEmpty)).toBe(true)
  })
  it('an element with no fit is nothing', () => {
    expect(elementsStepHasContent('solids', { elements: [{ ...ball, fit: undefined }], sections: [cut] }, flatEmpty)).toBe(false)
  })
  it('something measured on a section’s sheet, open or put away', () => {
    const measured = [{ id: 9, kind: 'circle', fit: { kind: 'circle' } }] as unknown as FlatElement[]
    expect(elementsStepHasContent('surfaces', { elements: [], sections: [cut] }, { subject: { kind: 'section', id: 2 }, elements: measured, sheets: {} })).toBe(true)
    expect(elementsStepHasContent('surfaces', { elements: [], sections: [cut] }, { ...flatEmpty, sheets: { 'section:2': { elements: measured } as never } })).toBe(true)
    // Measured on the sheet of a section that is gone: nothing.
    expect(elementsStepHasContent('surfaces', { elements: [], sections: [] }, { subject: { kind: 'section', id: 2 }, elements: measured, sheets: {} })).toBe(false)
  })
  it('an extruded shadow as solids only; a shadow not extruded, never', () => {
    expect(elementsStepHasContent('solids', { elements: [], sections: [block] }, flatEmpty)).toBe(true)
    expect(elementsStepHasContent('surfaces', { elements: [], sections: [block] }, flatEmpty)).toBe(false)
    const flatShadow = { ...block, extrude: false } as Section
    expect(elementsStepHasContent('solids', { elements: [], sections: [flatShadow] }, flatEmpty)).toBe(false)
  })
})
