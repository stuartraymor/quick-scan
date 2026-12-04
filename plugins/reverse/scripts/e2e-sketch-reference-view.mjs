// SPDX-License-Identifier: AGPL-3.0-only
// 1.3.99: the sketch view leaves only when the operator moves it. A sketch
// opened on a scan is framed, and flies once to the slice it was waiting
// on. After that the reference changing under it — the plane moved to a
// level, Clear, another section's chains — lays the sheet again and leaves
// the view where it is. Before, each of those flew the view back to a
// whole-sheet framing and took the work in hand off the screen.
//
// Prereqs: dev server running, Chrome installed.
//   APP_URL=http://localhost:5232/ node plugins/reverse/scripts/e2e-sketch-reference-view.mjs
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { writeBinarySTL } from 'meshstep'
import { check, click, finish, launchApp, loadScan, repoFile, sleep } from '../../../scripts/e2e-lib.mjs'
import { blockScan } from '../../../scripts/e2e-fixtures.mjs'
import { openReverse, reverseHelpers } from './lib.mjs'

const OUT = repoFile('e2e-out/sketch-reference-view')
mkdirSync(OUT, { recursive: true })
const SCAN = join(OUT, 'block.stl')
writeFileSync(SCAN, Buffer.from(writeBinarySTL(blockScan(40, 30, 20, { at: [-20, -15] }))))

const { browser, page, consoleErrors } = await launchApp({ width: 1600, height: 1000 })
const { re } = reverseHelpers(page)
await loadScan(page, SCAN)
await openReverse(page)
if (await page.$('[data-test=support-card] .sc-x')) await click(page, '[data-test=support-card] .sc-x')

const now = () =>
  re(() => {
    const s = window.__re.store.getState()
    const v = window.__re.sheet()?.sheetView() ?? null
    return { view: v, status: s.chainsStatus, count: s.chainCount, version: s.chainsVersion }
  })
const sliced = () => page.waitForFunction(() => { const s = window.__re.store.getState(); return s.chainsStatus === 'ready' && s.chainCount > 0 }, { timeout: 60_000 })
const sameView = (a, b) => Math.hypot(a.view.centre[0] - b.view.centre[0], a.view.centre[1] - b.view.centre[1]) < 1e-9 && Math.abs(a.view.unitsPerScreenPx - b.view.unitsPerScreenPx) < 1e-12

// ---- opened on the scan: framed on its slice ---------------------------------------------
await re(() => {
  const frame = { origin: [0, 0, 10], normal: [0, 0, 1], basisU: [1, 0, 0], basisV: [0, 1, 0] }
  window.__re.store.getState().startSketch({ kind: 'world', axis: 'z', offset: 10 }, frame)
})
await page.waitForSelector('[data-test=sketch-viewport] canvas')
await sliced()
await sleep(1200)
const opened = await now()
console.log('opened:', JSON.stringify(opened))
const canvas = await page.$eval('[data-test=sketch-viewport] canvas', (c) => { const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })
const across = opened.view.unitsPerScreenPx * Math.min(canvas.w, canvas.h)
check(Math.hypot(opened.view.centre[0], opened.view.centre[1]) < 3 && across > 40 && across < 160, `the sheet opens framed on the slice (${across.toFixed(1)} mm across, centre ${opened.view.centre.map((v) => v.toFixed(2))})`)

// ---- the operator zooms in on a corner -----------------------------------------------------
await page.mouse.move(canvas.x + canvas.w * 0.7, canvas.y + canvas.h * 0.35)
for (let i = 0; i < 8; i++) { await page.mouse.wheel({ deltaY: 120 }); await sleep(60) }
await sleep(500)
let mine = await now()
if (mine.view.unitsPerScreenPx >= opened.view.unitsPerScreenPx) {
  // The wheel's other sense on this machine's settings: go the other way.
  for (let i = 0; i < 16; i++) { await page.mouse.wheel({ deltaY: -120 }); await sleep(60) }
  await sleep(500)
  mine = await now()
}
check(mine.view.unitsPerScreenPx < opened.view.unitsPerScreenPx * 0.7 && !sameView(mine, opened), `zoomed in on a corner: ${(opened.view.unitsPerScreenPx / mine.view.unitsPerScreenPx).toFixed(2)}× closer`)

// ---- the plane moved to a level: cut again, the view stays -----------------------------------
await re(() => window.__re.store.getState().setSketchLevel(4))
await page.waitForFunction((v) => window.__re.store.getState().chainsVersion > v, {}, mine.version)
await sliced()
await sleep(900)
const levelled = await now()
check(levelled.version > mine.version && levelled.count > 0, 'the scan is cut again at the level')
check(sameView(levelled, mine), `the view stays where it was: ${JSON.stringify([mine.view, levelled.view])}`)

// ---- Clear: no reference, the view stays --------------------------------------------------------
await click(page, '[data-test=sketch-reference-clear]:not([disabled])')
await page.waitForFunction(() => window.__re.store.getState().chainCount === 0, { timeout: 30_000 })
await sleep(900)
const cleared = await now()
check(cleared.count === 0 && cleared.version > levelled.version, 'Clear takes the reference off the sheet')
check(sameView(cleared, mine), `and the view stays: ${JSON.stringify([mine.view, cleared.view])}`)
await page.screenshot({ path: join(OUT, 'cleared.png') })

// ---- another reference, far from the first: the view stays ----------------------------------------
await re(() => window.__re.store.setState((s) => ({ sketchDraft: { ...s.sketchDraft, sketch: { ...s.sketchDraft.sketch, referenceChains: [[[300, 300], [380, 300], [380, 360], [300, 360], [300, 300]]] } } })))
await page.waitForFunction(() => window.__re.store.getState().chainCount > 0, { timeout: 30_000 })
await sleep(900)
const far = await now()
check(far.count > 0 && far.version > cleared.version, 'another section’s chains are laid on the sheet')
check(sameView(far, mine), `and the view stays: ${JSON.stringify([mine.view, far.view])}`)

// ---- a sketch opened again is framed again ---------------------------------------------------------
await re(() => window.__re.store.getState().discardSketch())
await sleep(500)
const open = await re(() => window.__re.store.getState().sketchDraft !== null)
if (!open) {
  await re(() => {
    const frame = { origin: [0, 0, 10], normal: [0, 0, 1], basisU: [1, 0, 0], basisV: [0, 1, 0] }
    window.__re.store.getState().startSketch({ kind: 'world', axis: 'z', offset: 10 }, frame)
  })
  await sliced()
  await sleep(1200)
  const again = await now()
  const wide = again.view.unitsPerScreenPx * Math.min(canvas.w, canvas.h)
  check(Math.hypot(again.view.centre[0], again.view.centre[1]) < 3 && wide > 40 && wide < 160, `a sketch opened afresh is framed on its slice again (${wide.toFixed(1)} mm across)`)
} else console.log('NOTE: the sketch could not be closed from the store; the reopen check was skipped')

await finish(browser, consoleErrors)
