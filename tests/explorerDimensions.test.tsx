// SPDX-License-Identifier: AGPL-3.0-only
// 1.3.74: dimensions and GD&T tolerances are listed in the Objects tree, as
// QUICKSURFACE lists every object it makes. Before, they were seen only as
// pins in the view: no row to select, hide, edit or delete them by, and an
// element's delete confirmation did not say its dimensions went with it.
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
vi.mock('../src/state/explorerStore', async (actual) => {
  const real = await actual<typeof import('../src/state/explorerStore')>()
  const live = Object.assign(<T,>(select: (s: ReturnType<typeof real.useExplorer.getState>) => T) => select(real.useExplorer.getState()), real.useExplorer)
  return { ...real, useExplorer: live }
})
const { useShell } = await import('../src/state/shellStore')
const { useStore } = await import('../src/state/store')
const { useExplorer } = await import('../src/state/explorerStore')
const { ObjectExplorer } = await import('../src/ui/ObjectExplorer')
const { dimensionsOn } = await import('../src/core/explorerDependencies')

const plane = (id: number, name: string) => ({
  id, name, kind: 'plane', visible: true, color: '#88aaff', source: { type: 'region', selection: new Uint32Array(0) },
  fit: { kind: 'plane', center: [0, 0, 0], normal: [0, 0, 1], extentU: 10, extentV: 10, sigma: 0, usedPoints: 1, regionSize: 1, formError: 0 },
}) as never

const render = () => renderToStaticMarkup(<ObjectExplorer />)
const group = (html: string, test: string) => html.match(new RegExp(`data-test="${test}"[\\s\\S]*?(?=data-test="explorer-(?:dimensions|tolerances)"|$)`))?.[0] ?? ''

beforeEach(() => {
  useStore.getState().beginLoad('part.stl')
  useStore.getState().finishLoad(100, 50, 20, [0, 0, 0])
  useStore.setState({
    elements: [plane(1, 'Plane(1)'), plane(2, 'Plane(2)')],
    dimensions: [
      { id: 7, type: 'dist-point-point', name: 'Distance 1', refs: [1, 2] },
      { id: 8, type: 'orient-parallelism', name: 'Parallelism 1', refs: [2, 1], visible: false },
    ] as never,
    draft: null, dimDraft: null, alignDraft: null, sectionDraft: null,
  })
  useShell.setState({ selection: [] })
  useExplorer.setState({ deleting: null })
})

describe('Dimensions and GD&T in the Objects tree', () => {
  it('two groups after Sections, split by family', () => {
    const html = render()
    const at = (t: string) => html.indexOf(`data-test="${t}"`)
    expect(at('explorer-dimensions')).toBeGreaterThan(at('explorer-sections'))
    expect(at('explorer-tolerances')).toBeGreaterThan(at('explorer-dimensions'))
    expect(group(html, 'explorer-dimensions')).toContain('data-test="explorer-dimension-7"')
    expect(group(html, 'explorer-dimensions')).not.toContain('data-test="explorer-dimension-8"')
    expect(group(html, 'explorer-tolerances')).toContain('data-test="explorer-dimension-8"')
  })

  it('a row names what it stands on and how to edit it', () => {
    const row = render().match(/<button[^>]*data-test="explorer-dimension-7"[^>]*>/)?.[0] ?? ''
    expect(row).toMatch(/Dimension on Plane\(1\), Plane\(2\)/)
    expect(row).toMatch(/double-click to edit/)
  })

  it('the eye follows the dimension’s own visibility, and the store keys flip it', () => {
    useStore.getState().toggleDimensionVisible(7)
    expect(useStore.getState().dimensions.find((d) => d.id === 7)?.visible).toBe(false)
    useStore.getState().setAllDimensionsVisible(true, 'tolerance')
    expect(useStore.getState().dimensions.find((d) => d.id === 8)?.visible).toBe(true)
    expect(useStore.getState().dimensions.find((d) => d.id === 7)?.visible).toBe(false)
  })

  it('a selected row reads as selected; an edited one says so', () => {
    useShell.setState({ selection: ['dimension:7'] })
    useStore.setState({ dimDraft: { type: 'orient-parallelism', refs: [2, 1], editId: 8 } as never })
    const html = render()
    expect(html).toMatch(/data-test="explorer-dimension-row-7" class="explorer-row selected"/)
    expect(html).toMatch(/data-test="explorer-dimension-row-8" class="explorer-row is-editing"/)
  })

  it('deleting an element names the dimensions that go with it', () => {
    const dims = useStore.getState().dimensions
    expect(dimensionsOn(['core:element:1'], dims)).toEqual(['Distance 1', 'Parallelism 1'])
    expect(dimensionsOn(['core:section:1', 'scan'], dims)).toEqual([])
  })
})
