// SPDX-License-Identifier: AGPL-3.0-only
// Save with a box still open (the user's report, 1.3.70: planes "don't show
// up after I save"). A plane typed into the Plane box but not OK'd was left
// out of the file without a word. Save now names it and asks: OK finishes
// it as the box's OK does and saves it; Cancel saves nothing. The box
// Create leaves in hand for the next plane holds nothing and is not asked
// about, so a save after Create never makes a second plane.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { startHeadless, stlBytes, type Headless } from './commandKit'
import { boxMesh } from './helpers'
import { headlessProjectIo } from '../src/app/headlessProject'
import type { ProjectWriter } from '../src/app/persistence/writer'
import { elementDraftHolds, openWorkOf, openWorkQuestion } from '../src/app/openWork'
import { unpackProject } from '../src/core/project/archive'
import { useStore } from '../src/state/store'
import { installDocumentOrder } from '../src/state/documentOrderStore'
import { useHistory } from '../src/state/historyStore'

vi.setConfig({ testTimeout: 60_000 })
const BOX = stlBytes(boxMesh(40, 40))

describe('Save with a box open', () => {
  let h: Headless
  let written: Uint8Array[]
  let asked: string[]
  const writer: ProjectWriter = {
    async saveProject(name, bytes) {
      written.push(bytes)
      return { canceled: false, name, token: 'tok' }
    },
  }
  const io = (answer: boolean) => headlessProjectIo(h.session, {
    writer: () => writer,
    confirm: (message) => { asked.push(message); return answer },
    openWork: () => openWorkOf({ confirmDraft: () => useStore.getState().commitDraft(), confirmSection: () => {} }),
  })
  const planes = async (bytes: Uint8Array) => (await unpackProject(bytes)).manifest.scan!.elements.filter((e) => e.kind === 'plane').map((e) => e.name)
  const typePlane = (offset: number) => {
    const s = useStore.getState()
    s.startDraft('plane')
    useStore.getState().setDraftMethod('plane-typed')
    useStore.getState().setDraftParams([0, 0, 1, 0, 0, offset, 0])
  }

  let uninstall: () => void
  let unlink: () => void
  beforeEach(async () => {
    h = await startHeadless()
    // As in the app (main.tsx, useProjectHistory): the history order, and
    // the history standing still while a job of the queue runs.
    uninstall = installDocumentOrder()
    const queue = h.session.imports
    unlink = queue.subscribe(() => useHistory.setState({ importing: queue.busy }))
    written = []
    asked = []
    await h.session.scan.openScan(new File([BOX as BlobPart], 'box.stl'), 'mm')
  })
  afterEach(() => { unlink(); uninstall(); h.stop() })

  it('asks about a plane typed in and not OK’d; OK makes it and saves it', async () => {
    typePlane(7)
    expect(elementDraftHolds(useStore.getState().draft)).toBe(true)
    expect(openWorkOf().map((w) => w.name)).toEqual(['the new plane'])
    const out = await io(true).saveProject()
    expect(out).not.toHaveProperty('error')
    expect(asked).toHaveLength(1)
    expect(asked[0]).toMatch(/the new plane/)
    expect(asked[0]).toMatch(/OK finishes it as its OK key does and saves/)
    expect(await planes(written[0])).toEqual(['Plane(1)'])
    const plane = useStore.getState().elements.find((e) => e.name === 'Plane(1)')!
    expect(plane).toBeDefined()
    // Finished before the save's job, so it is a row of the history order
    // in the file — finished inside it, the order stood still and the file
    // held the plane without its row.
    const order = (await unpackProject(written[0])).manifest.documentOrder as { keys: string[] } | undefined
    expect(order?.keys).toContain(`core:element:${plane.id}`)
  })

  it('Cancel saves nothing and leaves the box as it was', async () => {
    typePlane(7)
    const draft = useStore.getState().draft
    const out = await io(false).saveProject()
    expect(out).toEqual({ error: 'Save canceled.' })
    expect(written).toHaveLength(0)
    expect(useStore.getState().draft).toBe(draft)
    expect(useStore.getState().elements.filter((e) => e.kind === 'plane')).toHaveLength(0)
  })

  it('does not ask about the box Create leaves in hand, so no second plane is made', async () => {
    typePlane(7)
    expect(useStore.getState().commitDraft(true)).not.toBeNull()
    expect(useStore.getState().draft).not.toBeNull()
    expect(elementDraftHolds(useStore.getState().draft)).toBe(false)
    await io(true).saveProject()
    expect(asked).toHaveLength(0)
    expect(await planes(written[0])).toEqual(['Plane(1)'])
  })

  it('does not ask about a box opened and left as it opened', async () => {
    useStore.getState().startDraft('plane')
    useStore.getState().setDraftMethod('plane-typed')
    expect(elementDraftHolds(useStore.getState().draft)).toBe(false)
    await io(true).saveProject()
    expect(asked).toHaveLength(0)
    expect(written).toHaveLength(1)
  })

  it('the agent’s project.save never asks', async () => {
    typePlane(7)
    const out = await io(true).packProject()
    expect(out).not.toHaveProperty('error')
    expect(asked).toHaveLength(0)
  })

  it('says what cannot be finished from the question', () => {
    expect(openWorkQuestion([{ name: 'the new plane', finish: () => true }, { name: 'the alignment in progress' }])).toBe([
      'Not finished yet, so not in the project file:',
      '•  the new plane',
      '•  the alignment in progress (finish or cancel it yourself — it cannot be finished from here)',
      '',
      'OK finishes it as its OK key does and saves the rest without what cannot be finished. Cancel goes back without saving.',
    ].join('\n'))
  })
})
