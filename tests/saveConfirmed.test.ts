// SPDX-License-Identifier: AGPL-3.0-only
// 1.3.95, audit roadmap 13: the session was marked saved whatever became of
// the file. Saved now means seen on disk: the desktop writer reads the file
// back. A browser download is out of sight, so it is "downloaded", not
// saved (the local checkpoint stays). The bytes handed to an AI host are
// saved once the host says the file it wrote reads back as them
// (project.saved).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { startHeadless, stlBytes, type Headless } from './commandKit'
import { boxMesh } from './helpers'
import { headlessProjectIo } from '../src/app/headlessProject'
import { projectDigest, type SavedWatch } from '../src/app/persistence/projectIo'
import type { ProjectWriter } from '../src/app/persistence/writer'
import type { ProjectSnapshot } from '../src/app/persistence/snapshot'
import { useStore } from '../src/state/store'

vi.setConfig({ testTimeout: 60_000 })
const BOX = stlBytes(boxMesh(40, 40))

describe('Save says saved only for a file seen on disk', () => {
  let h: Headless
  let marks: string[]
  const watch: SavedWatch = {
    markSaved: (_s: ProjectSnapshot) => { marks.push('saved') },
    downloaded: (_s: ProjectSnapshot) => { marks.push('downloaded') },
    restored: () => {},
    dirty: () => true,
  }
  beforeEach(async () => {
    h = await startHeadless()
    marks = []
    await h.session.scan.openScan(new File([BOX as BlobPart], 'box.stl'), 'mm')
  })
  afterEach(() => h.stop())

  it('the desktop writer: saved, and the status says it was read back and where the old file is kept', async () => {
    const writer: ProjectWriter = { async saveProject(name) { return { canceled: false, name, token: 't', backup: 'box.scanruler.bak' } } }
    const io = headlessProjectIo(h.session, { saved: watch, writer: () => writer })
    const packed = await io.saveProject()
    expect('bytes' in packed).toBe(true)
    expect(marks).toEqual(['saved'])
    expect(useStore.getState().statusText).toMatch(/^Project saved — [\d.]+ MB, read back and checked\. The version before is kept as box\.scanruler\.bak\.$/)
  })

  it('a desktop writer that throws (the read-back failed): not saved, and the error says why', async () => {
    const writer: ProjectWriter = { async saveProject() { throw new Error('The saved project did not read back as it was written.') } }
    const io = headlessProjectIo(h.session, { saved: watch, writer: () => writer })
    const packed = await io.saveProject()
    expect(packed).toEqual({ error: 'The project could not be saved — The saved project did not read back as it was written.' })
    expect(marks).toEqual([])
  })

  it('a browser download: downloaded, not saved', async () => {
    let got: Uint8Array | null = null
    const io = headlessProjectIo(h.session, { saved: watch, download: (_name, bytes) => { got = bytes } })
    await io.saveProject()
    expect(got).not.toBeNull()
    expect(marks).toEqual(['downloaded'])
    expect(useStore.getState().statusText).toMatch(/^Project downloaded — [\d.]+ MB\. Not marked saved/)
  })

  it('the AI host: saved only when it confirms the bytes it was handed, once', async () => {
    const io = headlessProjectIo(h.session, { saved: watch })
    const packed = await io.packProject()
    if (!('bytes' in packed)) throw new Error(packed.error)
    expect(marks).toEqual([])
    expect(useStore.getState().statusText).toMatch(/^Project handed to the AI — [\d.]+ MB\. It counts as saved once the AI says the file is written\.$/)
    const sha = (await projectDigest(packed.bytes))!
    expect(io.confirmSaved('0'.repeat(64))).toBe(false)
    expect(marks).toEqual([])
    expect(io.confirmSaved(sha.toUpperCase(), 'C:/work/box.scanruler')).toBe(true)
    expect(marks).toEqual(['saved'])
    expect(useStore.getState().statusText).toBe('Project saved by the AI — C:/work/box.scanruler.')
    expect(io.confirmSaved(sha)).toBe(false)
    expect(marks).toEqual(['saved'])
  })
})
