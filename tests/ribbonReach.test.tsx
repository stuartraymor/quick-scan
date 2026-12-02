// SPDX-License-Identifier: AGPL-3.0-only
// 1.3.74, audit roadmap 15: the last measuring-panel-only actions reach the
// ribbon, and the empty box Create leaves in hand gives way to every key that
// starts another tool, as the panel's own keys always have.
//  - Extract primitives, the Construct items and Align ▾ stood down for that
//    empty box (Circle, Torus and the exports stopped doing so in 1.3.73), and
//    startConstruction refused any box, so the key would have done nothing.
//  - Align ▾ › Move / rotate by numbers opens the panel's box, its numbers
//    now held in a store (state/manualMoveStore) rather than the panel's own.
//  - Restore marking / Forget marking beside Extract primitives.
//  - CAD › Create ends with Reverse's Extract, Hole and Cut by plane.
import { beforeEach, describe, expect, it, vi } from 'vitest'
const g = globalThis as unknown as { window?: object }
g.window ??= Object.assign(globalThis, { innerWidth: 1600, innerHeight: 900, addEventListener() {}, removeEventListener() {} })
import { renderToStaticMarkup } from 'react-dom/server'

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
const { useManualMove } = await import('../src/state/manualMoveStore')
const { startConstruction } = await import('../src/app/startConstruction')
const { DesktopRibbon } = await import('../src/ui/DesktopRibbon')

const noop = () => {}
const props = {
  canRegister: false, registrationOpen: false,
  onFit: noop, onSection: noop, onAlign: noop, onAutoAlign: noop, onFineAlign: noop, onPointAlign: noop,
  onExport: noop, onOpen: noop, onSave: noop, onSaveAs: noop, onDeselect: noop, onSnapshot: noop, onSurfaceArea: noop, onVolume: noop, onHideSelected: noop,
  onIsolate: noop, onShowHidden: noop, savable: false, onResetAlignment: noop, onRestoreDraft: noop as (() => void) | undefined,
}
const render = (tab: string, extra: Partial<typeof props> & { cadActions?: Record<string, { run: () => void; disabled: boolean; title?: string }> } = {}) => {
  useShell.setState({ ribbonTab: tab })
  return renderToStaticMarkup(<DesktopRibbon {...props} {...extra} />)
}
const key = (html: string, test: string) => html.match(new RegExp(`<button[^>]*data-test="${test}"[^>]*>`))?.[0] ?? ''
const disabled = (tag: string) => /\sdisabled=""/.test(tag)
const menu = (html: string, test: string) => html.match(new RegExp(`data-test="${test}"[\\s\\S]*?</details>`))?.[0] ?? ''

const fresh = () => {
  useShell.setState({ workspace: 'elements' })
  useStore.getState().beginLoad('part.stl')
  useStore.getState().finishLoad(100, 50, 20, [0, 0, 0])
  useStore.setState({ elements: [], draft: null, dimDraft: null, sectionDraft: null, alignDraft: null, discarded: null, busy: false, appliedAlignment: null })
  useManualMove.getState().close()
}

describe('the empty box gives way', () => {
  beforeEach(fresh)

  const starters = (html: string, main: string) => ({
    extract: key(html, 'ribbon-extract-primitives'),
    plane: key(html, 'ribbon-plane'),
    cylinder: key(html, 'ribbon-cylinder'),
    menuPlane: key(main, 'construct-menu-plane'),
    alignCs: key(main, 'ribbon-align-by-coordinate-system-'),
    interactive: key(main, 'ribbon-align-interactive-'),
    auto: key(main, 'ribbon-auto-align-'),
    manual: key(main, 'ribbon-move-rotate-by-numbers-'),
  })

  it('Extract primitives, Construct and Align ▾ stay live with the empty box in hand', () => {
    useStore.getState().startDraft('circle')
    for (const [k, tag] of Object.entries(starters(render('construct'), render('main')))) {
      expect(tag, k).not.toBe('')
      expect(disabled(tag), k).toBe(false)
    }
  })

  it('a box with work in it holds them down', () => {
    useStore.getState().startDraft('plane')
    useStore.setState({ draft: { ...useStore.getState().draft!, picks: [[0, 0, 0]] as never } })
    for (const [k, tag] of Object.entries(starters(render('construct'), render('main')))) expect(disabled(tag), k).toBe(true)
  })

  it('startConstruction replaces the empty box and refuses one with work in it', () => {
    useStore.getState().startDraft('circle')
    startConstruction('plane', 'plane-typed')
    expect(useStore.getState().draft?.kind).toBe('plane')
    useStore.setState({ draft: { ...useStore.getState().draft!, editId: 3 } })
    startConstruction('cylinder', 'cylinder-typed')
    expect(useStore.getState().draft?.kind).toBe('plane')
  })
})

describe('Align ▾ › Move / rotate by numbers', () => {
  beforeEach(fresh)

  it('sits after the methods, before Reset alignment', () => {
    const m = menu(render('main'), 'align-menu')
    const at = m.indexOf('data-test="ribbon-move-rotate-by-numbers-"')
    expect(at).toBeGreaterThan(m.indexOf('data-test="ribbon-fine-align-reference-mesh-"'))
    expect(at).toBeLessThan(m.indexOf('data-test="ribbon-reset-alignment"'))
  })

  it('greyed without a scan', () => {
    useStore.setState({ fileName: null })
    expect(disabled(key(render('main'), 'ribbon-move-rotate-by-numbers-'))).toBe(true)
  })

  it('its box is held in a store: opened empty, closed by a new scan', () => {
    useManualMove.getState().open()
    expect(useManualMove.getState().values).toHaveLength(6)
    expect(useManualMove.getState().values!.every((v) => Number.isNaN(v))).toBe(true)
    useManualMove.getState().close()
    expect(useManualMove.getState().values).toBeNull()
  })
})

describe('Restore marking and Forget marking', () => {
  beforeEach(fresh)
  const marked = () => {
    useStore.getState().startDraft('plane')
    useStore.setState({ draft: { ...useStore.getState().draft!, selection: new Uint32Array([1, 2, 3, 4]) } })
    useStore.getState().cancelDraft()
  }

  it('beside Extract primitives on Main and Construct, greyed with nothing kept', () => {
    for (const tab of ['main', 'construct']) {
      const html = render(tab)
      expect(html.indexOf('data-test="ribbon-restore-marking"'), tab).toBeGreaterThan(html.indexOf('data-test="ribbon-extract-primitives"'))
      expect(disabled(key(html, 'ribbon-restore-marking')), tab).toBe(true)
      expect(disabled(key(html, 'ribbon-forget-marking')), tab).toBe(true)
    }
  })

  it('live when a closed box kept its marking; Forget lets it go', () => {
    marked()
    expect(useStore.getState().discarded?.selection).toHaveLength(4)
    let html = render('main')
    expect(disabled(key(html, 'ribbon-restore-marking'))).toBe(false)
    expect(key(html, 'ribbon-restore-marking')).toMatch(/4 points marked/)
    expect(disabled(key(html, 'ribbon-forget-marking'))).toBe(false)
    useStore.getState().forgetDiscarded()
    html = render('main')
    expect(disabled(key(html, 'ribbon-restore-marking'))).toBe(true)
  })

  it('held down while another box is open, absent where the host has not wired Restore', () => {
    marked()
    useStore.getState().startAlignment()
    expect(disabled(key(render('main'), 'ribbon-restore-marking'))).toBe(true)
    expect(render('main', { onRestoreDraft: undefined })).not.toContain('ribbon-restore-marking')
  })
})

describe('CAD › Create: Extract, Hole and Cut by plane', () => {
  beforeEach(fresh)

  it('after QUICKSURFACE’s keys, reaching the plugin through its ribbon actions', () => {
    const action = { run: noop, disabled: false }
    const html = render('cad', { cadActions: { split: action, extract: action, hole: action, cutPlane: action } })
    const at = (t: string) => html.indexOf(`data-test="${t}"`)
    expect(at('ribbon-extract')).toBeGreaterThan(at('ribbon-split-solid'))
    expect(at('ribbon-hole')).toBeGreaterThan(at('ribbon-extract'))
    expect(at('ribbon-cut-by-plane')).toBeGreaterThan(at('ribbon-hole'))
    for (const t of ['ribbon-extract', 'ribbon-hole', 'ribbon-cut-by-plane']) expect(disabled(key(html, t)), t).toBe(false)
  })

  it('greyed with the plugin’s reason when it says so', () => {
    const html = render('cad', { cadActions: { hole: { run: noop, disabled: true, title: 'Create or import a body first.' } } })
    expect(disabled(key(html, 'ribbon-hole'))).toBe(true)
    expect(key(html, 'ribbon-hole')).toMatch(/Create or import a body first/)
    expect(disabled(key(html, 'ribbon-extract'))).toBe(true)
  })
})
