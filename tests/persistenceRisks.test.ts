// SPDX-License-Identifier: AGPL-3.0-only
// Audit roadmap 13 (1.3.74), the persistence risks:
//  - a scan opened over work not saved let it go without a word (a project
//    asked; a scan, the commonest open, did not);
//  - a checkpoint outlived the save that made it pointless, and the one a
//    restore came from was offered again on the next start;
//  - a project that failed after it had begun to replace the session left
//    it half-open: the old work gone, the new not whole.
// (Checkpoints carried over an update: tests/desktop-startup.test.cjs.)
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { startHeadless, stlBytes, type Headless } from './commandKit'
import { boxMesh } from './helpers'
import { headlessProjectIo } from '../src/app/headlessProject'
import type { ProjectIo } from '../src/app/persistence/projectIo'
import { checkpointStep } from '../src/app/useRecovery'
import { imageSheetHoldsWork, workAtRisk, watchUnsaved } from '../src/app/project'
import { useFlat } from '../src/state/flatStore'
import { registerProjectSection } from '../src/app/projectSections'
import { useStore } from '../src/state/store'
import { useDocument } from '../src/state/documentStore'

vi.setConfig({ testTimeout: 60_000 })
const BOX = stlBytes(boxMesh(40, 40))
const BIG = stlBytes(boxMesh(80, 20))
const plane = { id: 1, name: 'Plane(1)', kind: 'plane', visible: true, color: '#88aaff', source: { type: 'region', selection: new Uint32Array(0) } } as never

describe('the checkpoint pass', () => {
  it('writes unsaved work, and lets the slot go once what is on screen is what was saved', () => {
    expect(checkpointStep({ signature: 'a', saved: 's', written: '', held: false, hadContent: true })).toBe('write')
    expect(checkpointStep({ signature: 'a', saved: 's', written: 'a', held: true, hadContent: true })).toBe('none')
    // Saved: a checkpoint already written for this very state goes too.
    expect(checkpointStep({ signature: 'a', saved: 'a', written: 'a', held: true, hadContent: true })).toBe('clear')
    expect(checkpointStep({ signature: 'a', saved: 'a', written: '', held: false, hadContent: true })).toBe('none')
    expect(checkpointStep({ signature: 'a', saved: 's', written: '', held: false, hadContent: false })).toBe('none')
  })
})

describe('work at risk: the one test opening asks on', () => {
  beforeEach(() => useStore.setState({ elements: [], dimensions: [], sections: [] }))
  afterEach(() => useStore.setState({ elements: [] }))

  it('no work, nothing at risk; work with nothing watching (headless), at risk', () => {
    expect(workAtRisk()).toBe(false)
    useStore.setState({ elements: [plane] })
    expect(workAtRisk()).toBe(true)
  })

  it('work saved is not at risk; work not saved is', () => {
    useStore.setState({ elements: [plane] })
    let unsaved = false
    const stop = watchUnsaved(() => unsaved)
    try {
      expect(workAtRisk()).toBe(false)
      unsaved = true
      expect(workAtRisk()).toBe(true)
    } finally { stop() }
  })
})

describe('another image lets go of the image sheet alone', () => {
  const blank = { elements: [], dimensions: [], counts: [], notes: [] }
  afterEach(() => useFlat.setState({ subject: { kind: 'image' }, ...blank, sheets: {} } as never))

  it('work on the image sheet, in hand or put aside, is what it asks about', () => {
    useFlat.setState({ subject: { kind: 'image' }, ...blank, sheets: {} } as never)
    expect(imageSheetHoldsWork()).toBe(false)
    useFlat.setState({ notes: [{ id: 1 }] } as never)
    expect(imageSheetHoldsWork()).toBe(true)
    expect(workAtRisk(imageSheetHoldsWork)).toBe(true)
    // On a section's sheet, the image's own is put aside in sheets.image.
    useFlat.setState({ subject: { kind: 'section', id: 3 }, ...blank, sheets: { image: { ...blank, notes: [{ id: 1 }] } } } as never)
    expect(imageSheetHoldsWork()).toBe(true)
    useFlat.setState({ notes: [{ id: 2 }], sheets: {} } as never)
    expect(imageSheetHoldsWork()).toBe(false)
  })
})

describe('opening a scan over work not saved asks first', () => {
  let h: Headless
  const g = globalThis as unknown as { window?: { confirm?: (m: string) => boolean } }
  let hadWindow: boolean
  let ask: ReturnType<typeof vi.fn>
  beforeEach(async () => {
    h = await startHeadless()
    hadWindow = 'window' in globalThis
    g.window ??= globalThis as never
    ask = vi.fn(() => false)
    g.window!.confirm = ask as never
  })
  afterEach(() => {
    delete g.window!.confirm
    if (!hadWindow) delete g.window
    h.stop()
  })
  const open = (name: string, bytes: Uint8Array, settled = false) => h.session.scan.openScan(new File([bytes as BlobPart], name), 'mm', settled)

  it('Cancel keeps the scan and the work; OK opens the new scan', async () => {
    await open('box.stl', BOX)
    expect(ask).not.toHaveBeenCalled()
    useStore.setState({ elements: [plane] })
    await open('other.stl', BIG)
    expect(ask).toHaveBeenCalledWith(expect.stringMatching(/Opening a scan replaces the measurements/))
    expect(useStore.getState().fileName).toBe('box.stl')
    expect(useStore.getState().elements).toHaveLength(1)
    expect(useStore.getState().statusText).toMatch(/other\.stl not opened/)
    ask.mockReturnValue(true)
    await open('other.stl', BIG)
    expect(useStore.getState().fileName).toBe('other.stl')
  })

  it('a scan alone is no work; the agent’s scan.open (settled by discard) is not asked', async () => {
    await open('box.stl', BOX)
    await open('other.stl', BIG)
    expect(ask).not.toHaveBeenCalled()
    useStore.setState({ elements: [plane] })
    await open('box.stl', BOX, true)
    expect(ask).not.toHaveBeenCalled()
    expect(useStore.getState().fileName).toBe('box.stl')
  })
})

describe('a project that fails part-way puts the session back', () => {
  let h: Headless
  let io: ProjectIo
  let part: { fail: boolean } | undefined
  let stop: () => void
  beforeEach(async () => {
    h = await startHeadless()
    io = headlessProjectIo(h.session)
    part = undefined
    stop = registerProjectSection<{ fail: boolean }>({
      key: 'persistence-test',
      collect: () => part,
      prepare: () => () => {},
      restore: async (value) => { if (value.fail) throw new Error('The test section could not be restored.') },
    })
  })
  afterEach(() => { stop(); h.stop() })

  it('the scan, the name and the document as they were; the failure said', async () => {
    part = { fail: true }
    await h.session.scan.openScan(new File([BIG as BlobPart], 'other.stl'), 'mm', true)
    const packed = await io.packProject()
    if ('error' in packed) throw new Error(packed.error)
    const broken = new File([packed.bytes as BlobPart], 'broken.scanruler')

    part = undefined
    await h.session.scan.openScan(new File([BOX as BlobPart], 'box.stl'), 'mm', true)
    useStore.setState({ projectName: 'Before' })
    const generation = useDocument.getState().generation
    await io.openProject(broken, false, true)

    const s = useStore.getState()
    expect(s.errorText).toMatch(/could not be restored/)
    expect(s.statusText).toMatch(/broken\.scanruler could not be opened\. The session as it was before is back\./)
    expect(s.fileName).toBe('box.stl')
    expect(s.projectName).toBe('Before')
    expect(s.busy).toBe(false)
    expect(useDocument.getState()).toMatchObject({ origin: 'scan', file: null, token: null })
    expect(useDocument.getState().generation).toBeGreaterThan(generation)
  })

  it('a project that fails with nothing before leaves a new project, said so', async () => {
    part = { fail: true }
    await h.session.scan.openScan(new File([BIG as BlobPart], 'other.stl'), 'mm', true)
    const packed = await io.packProject()
    if ('error' in packed) throw new Error(packed.error)
    await io.newProject(true)
    part = undefined
    await io.openProject(new File([packed.bytes as BlobPart], 'broken.scanruler'), false, true)
    expect(useStore.getState().fileName).toBeNull()
    expect(useStore.getState().statusText).toMatch(/could not be put back: a new project is open/)
  })
})
