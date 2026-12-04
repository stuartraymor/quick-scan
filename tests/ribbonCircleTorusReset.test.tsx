// SPDX-License-Identifier: AGPL-3.0-only
// Circle, Torus and Reset alignment on the ribbon (audit roadmap 15, 1.3.73).
// Before, their only keys were in the measuring panel: Circle and Torus in its
// Create element row, Reset alignment in its Alignment group. That panel
// closes whenever Extract primitives closes it. Extract primitives keeps
// QUICKSURFACE's five shapes, so Circle and Torus join Construct: at the end
// of the Construct tab's Primitives group, after QUICKSURFACE's own keys, and
// in the Main tab's Construct menu. Reset alignment joins the Align menu.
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
const { DesktopRibbon } = await import('../src/ui/DesktopRibbon')

const noop = () => {}
const props = {
  canRegister: false, registrationOpen: false,
  onFit: noop, onSection: noop, onAlign: noop, onAutoAlign: noop, onFineAlign: noop, onPointAlign: noop,
  onExport: noop, onOpen: noop, onSave: noop, onSaveAs: noop, onDeselect: noop, onSnapshot: noop, onSurfaceArea: noop, onVolume: noop, onHideSelected: noop,
  onIsolate: noop, onShowHidden: noop, savable: false, onResetAlignment: noop,
}
const render = (tab: string, extra: Partial<typeof props> = {}) => { useShell.setState({ ribbonTab: tab }); return renderToStaticMarkup(<DesktopRibbon {...props} {...extra} />) }
const key = (html: string, test: string) => html.match(new RegExp(`<button[^>]*data-test="${test}"[^>]*>`))?.[0] ?? ''
const disabled = (tag: string) => /\sdisabled=""/.test(tag)
const groups = (html: string) => [...html.matchAll(/class="desktop-ribbon-label">([^<]*)</g)].map((m) => m[1])
const keysOf = (html: string) => [...html.matchAll(/<button class="(?:desktop-ribbon-tool|ribbon-text-key(?: with-icon)?)"[^>]*>(?:<[^>]+>)*?<span>([^<]*)<\/span>/g)].map((m) => m[1])
const menu = (html: string, test: string) => html.match(new RegExp(`data-test="${test}"[\\s\\S]*?</details>`))?.[0] ?? ''

describe('Circle and Torus join Construct', () => {
  beforeEach(() => {
    useShell.setState({ workspace: 'elements' })
    useStore.getState().beginLoad('part.stl')
    useStore.getState().finishLoad(100, 50, 20, [0, 0, 0])
    useStore.setState({ elements: [], draft: null, dimDraft: null, sectionDraft: null, alignDraft: null, busy: false, appliedAlignment: null })
  })

  it('on the Construct tab, after QUICKSURFACE’s keys, its groups unchanged', () => {
    const html = render('construct')
    expect(groups(html)).toEqual(['From scan data', 'Primitives', 'Assistant'])
    const keys = keysOf(html)
    expect(keys.slice(0, 16)).toContain('Cone from CAD')
    expect(keys.indexOf('Circle')).toBeGreaterThan(keys.indexOf('Cone from CAD'))
    expect(keys.indexOf('Torus')).toBe(keys.indexOf('Circle') + 1)
  })

  it('in the Main tab’s Construct menu', () => {
    const m = menu(render('main'), 'construct-menu')
    expect(m).toContain('data-test="construct-menu-circle"')
    expect(m).toContain('data-test="construct-menu-torus"')
  })

  it('live with a scan; the empty box Create leaves in hand does not hold them, a box with work in it does', () => {
    let html = render('construct')
    for (const k of ['ribbon-circle', 'ribbon-torus']) expect(disabled(key(html, k)), k).toBe(false)
    expect(key(html, 'ribbon-torus')).toMatch(/fillet, a bend, an O-ring seat/)
    useStore.getState().startDraft('circle')
    html = render('construct')
    for (const k of ['ribbon-circle', 'ribbon-torus']) expect(disabled(key(html, k)), k).toBe(false)
    expect(disabled(key(render('main'), 'construct-menu-circle'))).toBe(false)
    // An element being edited holds them, as it holds the panel's kind keys.
    useStore.setState({ draft: { ...useStore.getState().draft!, editId: 7 } })
    html = render('construct')
    for (const k of ['ribbon-circle', 'ribbon-torus']) expect(disabled(key(html, k)), k).toBe(true)
    expect(disabled(key(render('main'), 'construct-menu-circle'))).toBe(true)
    useStore.setState({ draft: null, fileName: null })
    html = render('construct')
    for (const k of ['ribbon-circle', 'ribbon-torus']) expect(disabled(key(html, k)), k).toBe(true)
  })
})

describe('Align › Reset alignment', () => {
  beforeEach(() => {
    useStore.getState().beginLoad('part.stl')
    useStore.getState().finishLoad(100, 50, 20, [0, 0, 0])
    useStore.setState({ elements: [], draft: null, dimDraft: null, sectionDraft: null, alignDraft: null, busy: false, appliedAlignment: null })
  })

  it('is in the Align menu, after its methods', () => {
    const m = menu(render('main'), 'align-menu')
    expect(m.indexOf('data-test="ribbon-reset-alignment"')).toBeGreaterThan(m.indexOf('data-test="ribbon-fine-align-reference-mesh-"'))
  })

  it('greyed, saying why, until the part has been aligned or moved', () => {
    const k = key(render('main'), 'ribbon-reset-alignment')
    expect(disabled(k)).toBe(true)
    expect(k).toMatch(/Nothing to reset/)
  })

  it('live once it has', () => {
    useStore.setState({ appliedAlignment: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 5, 0, 0, 1] as never })
    expect(disabled(key(render('main'), 'ribbon-reset-alignment'))).toBe(false)
    // The empty box Create leaves in hand does not hold it (1.3.74, as for the
    // Align menu's other keys); a box with work in it does.
    useStore.getState().startDraft('plane')
    expect(disabled(key(render('main'), 'ribbon-reset-alignment'))).toBe(false)
    useStore.setState({ draft: { ...useStore.getState().draft!, picks: [[0, 0, 0]] as never } })
    expect(disabled(key(render('main'), 'ribbon-reset-alignment'))).toBe(true)
  })

  it('absent where the host has not wired it', () => {
    expect(render('main', { onResetAlignment: undefined })).not.toContain('ribbon-reset-alignment')
  })
})
