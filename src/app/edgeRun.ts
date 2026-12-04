// SPDX-License-Identifier: AGPL-3.0-only
// What an edge detection on the 2D sheet's image came to, and the answer a
// caller that asked for one waits for. A detection can be overtaken — the
// slider moved, the scale changed, another image opened — and then the
// newer one answers; a detection that failed says why; an image closed
// before any answered says so. Kept apart from App so the three ends can be
// tested without a worker.

/** What an edge detection on the image came to. */
export type EdgeRun = { kind: 'found'; chains: number } | { kind: 'superseded' } | { kind: 'failed'; message: string }

/** What is said when the image went before its edges were found. */
export const EDGE_IMAGE_CLOSED = 'The image was closed before its edges were found.'

/** The chain count of the detection `first` started, or of whichever
 *  overtook it: `latest` is the newest detection there is (none once the
 *  image is closed). Throws the worker's own message when a detection
 *  failed, and EDGE_IMAGE_CLOSED when one was overtaken by nothing. */
export async function edgeRunAnswer(first: Promise<EdgeRun>, latest: () => Promise<EdgeRun> | undefined): Promise<number> {
  let done = first
  for (;;) {
    const run = await done
    if (run.kind === 'found') return run.chains
    if (run.kind === 'failed') throw new Error(run.message)
    const next = latest()
    if (!next || next === done) throw new Error(EDGE_IMAGE_CLOSED)
    done = next
  }
}
