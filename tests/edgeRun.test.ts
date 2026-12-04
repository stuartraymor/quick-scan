// SPDX-License-Identifier: AGPL-3.0-only
// 1.3.99: the three ends of flat.detect_edges that had no test — the worker
// failing, the image closed mid-run, and a run overtaken by a newer one.
import { describe, expect, it } from 'vitest'
import { EDGE_IMAGE_CLOSED, edgeRunAnswer, type EdgeRun } from '../src/app/edgeRun'

const settled = (run: EdgeRun): Promise<EdgeRun> => Promise.resolve(run)

describe('the answer flat.detect_edges waits for', () => {
  it('is the chain count of the detection it started', async () => {
    const first = settled({ kind: 'found', chains: 7 })
    expect(await edgeRunAnswer(first, () => first)).toBe(7)
  })

  it('is the worker’s own message when the detection fails', async () => {
    const first = settled({ kind: 'failed', message: 'The image is too large to trace.' })
    await expect(edgeRunAnswer(first, () => first)).rejects.toThrow('The image is too large to trace.')
  })

  it('says the image was closed when the run is overtaken and nothing took its place', async () => {
    const first = settled({ kind: 'superseded' })
    await expect(edgeRunAnswer(first, () => undefined)).rejects.toThrow(EDGE_IMAGE_CLOSED)
    // The same run still the newest: it was let go with no successor.
    await expect(edgeRunAnswer(first, () => first)).rejects.toThrow(EDGE_IMAGE_CLOSED)
  })

  it('takes the answer of the detection that overtook it, however many did', async () => {
    const third = settled({ kind: 'found', chains: 12 })
    const second = settled({ kind: 'superseded' })
    const first = settled({ kind: 'superseded' })
    const order = [second, third, third]
    let asked = 0
    expect(await edgeRunAnswer(first, () => order[asked++])).toBe(12)
    expect(asked).toBe(2)
  })

  it('fails with the newer detection’s message when that is the one that failed', async () => {
    const second = settled({ kind: 'failed', message: 'out of memory' })
    const first = settled({ kind: 'superseded' })
    await expect(edgeRunAnswer(first, () => second)).rejects.toThrow('out of memory')
  })

  it('waits for a detection still running', async () => {
    let finish: (run: EdgeRun) => void = () => {}
    const first = new Promise<EdgeRun>((resolve) => { finish = resolve })
    let answer: number | null = null
    const waiting = edgeRunAnswer(first, () => first).then((n) => { answer = n })
    await Promise.resolve()
    expect(answer).toBeNull()
    finish({ kind: 'found', chains: 3 })
    await waiting
    expect(answer).toBe(3)
  })
})
