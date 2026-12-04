// SPDX-License-Identifier: AGPL-3.0-only
// Two readouts that misreported (found by the 1.3.71 installed check):
// - the title bar read "Untitled project" for a project opened from a file,
//   though Save wrote back to it. It now goes by that file until it is given
//   a name of its own, and by the file it was last saved to;
// - the status strip's DIM tally counted a GD&T tolerance as a dimension. It
//   now counts them apart.
import { beforeEach, describe, expect, it, vi } from 'vitest'
const g = globalThis as unknown as { window?: object }
g.window ??= Object.assign(globalThis, { innerWidth: 1600, innerHeight: 900, addEventListener() {}, removeEventListener() {} })
import { renderToStaticMarkup } from 'react-dom/server'

vi.mock('../src/state/store', async (actual) => {
  const real = await actual<typeof import('../src/state/store')>()
  const live = Object.assign(<T,>(select: (s: ReturnType<typeof real.useStore.getState>) => T) => select(real.useStore.getState()), real.useStore)
  return { ...real, useStore: live }
})
vi.mock('../src/state/documentStore', async (actual) => {
  const real = await actual<typeof import('../src/state/documentStore')>()
  const live = Object.assign(<T,>(select: (s: ReturnType<typeof real.useDocument.getState>) => T) => select(real.useDocument.getState()), real.useDocument)
  return { ...real, useDocument: live }
})
const { useStore } = await import('../src/state/store')
const { useDocument } = await import('../src/state/documentStore')
const { TopBar } = await import('../src/ui/TopBar')
const { StatusStrip } = await import('../src/ui/StatusStrip')
import type { Element } from '../src/state/store'
import type { SphereFit } from '../src/core/types'

const noop = () => {}
const bar = () => renderToStaticMarkup(
  <TopBar onNewProject={noop} onSaveProject={noop} onSaveProjectAs={noop} onOpenProject={noop} onOpenScan={noop} onOpenImage={noop}
    onExportModel={noop} onExportMesh={noop} onExportElements={noop} onExportCloud={noop} savable={false}
    recovery={{ state: 'idle' } as never} />,
)
const nameField = (html: string) => html.match(/<input[^>]*data-test="project-name"[^>]*>/)?.[0] ?? ''
const attr = (tag: string, name: string) => tag.match(new RegExp(`${name}="([^"]*)"`))?.[1]

describe('the title bar names the document by its file', () => {
  beforeEach(() => {
    useStore.setState({ projectName: null, fileName: 'ball-pair.stl' })
    useDocument.getState().startNew('new')
  })

  it('a new document is an untitled project', () => {
    expect(attr(nameField(bar()), 'placeholder')).toBe('Untitled project')
  })

  it('a project opened from a file goes by that file', () => {
    useDocument.getState().openedProject(new File([], 'seed-ball-pair.scanruler'), null)
    const field = nameField(bar())
    expect(attr(field, 'placeholder')).toBe('seed-ball-pair')
    expect(attr(field, 'title')).toContain('Its file: seed-ball-pair.scanruler.')
  })

  it('then by the file it was saved to, and a name of its own wins', () => {
    useDocument.getState().openedProject(new File([], 'seed-ball-pair.scanruler'), null)
    useDocument.getState().savedTo('token-1', 'pins and balls.scanruler')
    expect(attr(nameField(bar()), 'placeholder')).toBe('pins and balls')
    useStore.setState({ projectName: 'Fixture 7' })
    expect(attr(nameField(bar()), 'value')).toBe('Fixture 7')
  })

  it('a save that does not report a name keeps the name it had', () => {
    useDocument.getState().openedProject(new File([], 'a.scanruler'), null)
    useDocument.getState().savedTo('token-2')
    expect(useDocument.getState().name).toBe('a.scanruler')
  })

  it('a scan opened in its place starts an untitled document again', () => {
    useDocument.getState().openedProject(new File([], 'a.scanruler'), null)
    useDocument.getState().startNew('scan')
    expect(attr(nameField(bar()), 'placeholder')).toBe('Untitled project')
  })
})

describe('the status strip counts dimensions and tolerances apart', () => {
  const sphere = { kind: 'sphere', center: [0, 0, 0], radius: 5, sigma: 0.01, usedPoints: 100, regionSize: 100 } as SphereFit
  const ball = { id: 1, kind: 'sphere', name: 'Sphere(1)', color: '#123', status: 'done', visible: true, fit: sphere } as Element
  const dim = (id: number, type: string) => ({ id, type, name: `D${id}`, refs: [1] }) as never
  const strip = () => renderToStaticMarkup(<StatusStrip />)
  const count = (html: string, test: string) => html.match(new RegExp(`data-test="${test}">(\\d+)<`))?.[1]

  beforeEach(() => useStore.setState({ elements: [ball], dimensions: [], errorText: null, busy: false }))

  it('dimensions alone: no GD&T count', () => {
    useStore.setState({ dimensions: [dim(1, 'dist-point-point')] })
    const html = strip()
    expect(count(html, 'tally-dimensions')).toBe('1')
    expect(html).not.toContain('tally-tolerances')
  })

  it('a tolerance is counted as GD&T, not as a dimension', () => {
    useStore.setState({ dimensions: [dim(1, 'dist-point-point'), dim(2, 'form-sphericity'), dim(3, 'form-flatness')] })
    const html = strip()
    expect(count(html, 'tally-dimensions')).toBe('1')
    expect(count(html, 'tally-tolerances')).toBe('2')
  })
})

// 1.3.74: exports and Save go by the project file too. The 1.3.72 installed
// check exported `ball-pair-elements.step` from an unnamed project opened as
// export-check.scanruler, while its title bar read "export-check".
describe('an unnamed project is exported and saved under its file', () => {
  beforeEach(() => {
    useStore.setState({ projectName: null, fileName: 'ball-pair.stl' })
    useDocument.getState().startNew('new')
  })

  it('a scan on its own exports under the scan', async () => {
    const { exportStem } = await import('../src/app/exports')
    expect(exportStem()).toBe('ball-pair')
  })

  it('a project opened from a file exports and saves under that file', async () => {
    const { exportStem } = await import('../src/app/exports')
    const { projectStem } = await import('../src/core/project/manifest')
    useDocument.getState().openedProject(new File([], 'export-check.scanruler'), null)
    expect(exportStem()).toBe('export-check')
    expect(projectStem(null, 'ball-pair.stl', null, useDocument.getState().name)).toBe('export-check')
    expect(attr(nameField(bar()), 'title')).toContain('Unnamed, they go by the file: “export-check”.')
  })

  it('a name of its own still wins, and a new document forgets the file', async () => {
    const { exportStem } = await import('../src/app/exports')
    useDocument.getState().openedProject(new File([], 'export-check.scanruler'), null)
    useStore.setState({ projectName: 'Fixture 7' })
    expect(exportStem()).toBe('Fixture 7')
    useStore.setState({ projectName: null })
    useDocument.getState().startNew('scan')
    expect(exportStem()).toBe('ball-pair')
  })

  it('a file name a file system refuses is made safe', async () => {
    const { documentStem } = await import('../src/core/project/manifest')
    expect(documentStem('a:b?.scanruler')).toBe('a-b-')
    expect(documentStem(null)).toBe('')
  })
})
