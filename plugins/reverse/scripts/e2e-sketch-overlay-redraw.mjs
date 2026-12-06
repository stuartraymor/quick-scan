// SPDX-License-Identifier: AGPL-3.0-only
// 1.3.91, from the application audit: the 2D Sketch's screen-space overlays
// — the selection's quick tools, the Duplicate/Offset preview, the Trim/Slot
// previews — redid all their work on every animation frame while open, with
// nothing moving (2,000 pieces selected: ~35 ms of script a second, idle).
// They now draw when the sheet or what they show changes. Each check here
// writes over what an overlay drew while nothing moves: an overlay redrawn
// every frame puts it back at once, one drawn on change leaves it until the
// sheet moves or the pointer does — and then draws it right.
import assert from 'node:assert/strict'
import { click, launchApp, sleep } from '../../../scripts/e2e-lib.mjs'
import { openReverse, reverseHelpers } from './lib.mjs'

const { browser, page, consoleErrors } = await launchApp({ width: 1600, height: 1000 })
const { re } = reverseHelpers(page)
const key = (id) => click(page, `[data-test=${id}]`)
const at = (p) => re((p) => window.__re.sheet().sheetScreenPoint(p), p)
const line = (id, a, b) => ({ id, kind: 'line', a, b })
let passed = 0
const pass = (what) => { passed++; console.log('PASS', what) }
// Many frames: an overlay drawn every frame would have drawn it again.
const idle = () => sleep(400)
const zoom = async () => { await page.mouse.move(800, 500); await page.mouse.wheel({ deltaY: 300 }); await sleep(500); await page.mouse.move(5, 500); await sleep(150) }
async function seed(entities) {
  await re(async (entities) => {
    const s = window.__re.store.getState()
    window.__re.store.setState({ sketchDraft: null })
    s.startSketch({ kind: 'world', axis: 'z', offset: 0 }, { origin: [0, 0, 0], normal: [0, 0, 1], basisU: [1, 0, 0], basisV: [0, 1, 0] })
    window.__re.store.getState().setSketch({ entities, constraints: [], nextId: 50 }, undefined, true)
  }, entities)
  await key('sketch-tool-select')
  await page.mouse.move(5, 500)
}
const select = (ids) => re((ids) => window.__re.store.setState((s) => ({ sketchDraft: { ...s.sketchDraft, selection: ids } })), ids)

try {
  await openReverse(page)
  await seed([line(1, [-6, 3], [6, 3]), line(2, [-2, -4], [-2, 5]), line(3, [2, -4], [2, 5])])

  // The selection's quick tools.
  const bar = '[data-test=sketch-context-tools]'
  await select([1, 2]); await sleep(300)
  const placed = await page.$eval(bar, (e) => [getComputedStyle(e).visibility, e.style.transform])
  assert.equal(placed[0], 'visible', 'the quick tools show for a selection')
  await page.$eval(bar, (e) => { e.style.transform = 'translate(3px, 3px)' })
  await idle()
  assert.equal(await page.$eval(bar, (e) => e.style.transform), 'translate(3px, 3px)', 'idle, the quick tools are not placed again')
  await zoom()
  const zoomed = await page.$eval(bar, (e) => e.style.transform)
  assert.notEqual(zoomed, 'translate(3px, 3px)', 'a zoom places them again')
  assert.notEqual(zoomed, placed[1], 'where the zoomed sheet has the selection')
  await page.$eval(bar, (e) => { e.style.transform = 'translate(3px, 3px)' })
  await select([3]); await sleep(300)
  assert.notEqual(await page.$eval(bar, (e) => e.style.transform), 'translate(3px, 3px)', 'a new selection places them again')
  pass('the quick tools are placed when the sheet or the selection changes, not every frame')

  // Duplicate's preview.
  await select([1]); await key('sketch-duplicate'); await key('sketch-duplicate-xy'); await page.waitForSelector('[data-test=sketch-edit-preview] path')
  const preview = '[data-test=sketch-edit-preview] path'
  const drawn = await page.$eval(preview, (e) => e.getAttribute('d'))
  assert.ok(drawn?.includes('L'), 'the preview is drawn')
  await page.$eval(preview, (e) => e.setAttribute('d', 'M0,0'))
  await idle()
  assert.equal(await page.$eval(preview, (e) => e.getAttribute('d')), 'M0,0', 'idle, the preview is not drawn again')
  await zoom()
  const redrawn = await page.$eval(preview, (e) => e.getAttribute('d'))
  assert.ok(redrawn !== 'M0,0' && redrawn !== drawn && redrawn.includes('L'), 'a zoom draws it again, at the new scale')
  await page.$$eval('[data-test=sketch-edit-values] button', (es) => es.find((e) => e.textContent === 'Cancel').click()); await sleep(200)
  assert.equal(await page.$(preview), null)
  pass("Duplicate's preview is drawn when the sheet moves, not every frame")

  // Trim's hover preview (the Slot/Middle line/Tangent arc overlay).
  await select([]); await key('sketch-trim'); await sleep(200)
  const red = '[data-test=sketch-extra-overlay] path[stroke="#e54838"]'
  const over = await at([0, 3])
  await page.mouse.move(over.x, over.y); await sleep(250)
  const span = await page.$eval(red, (e) => e.getAttribute('d'))
  assert.ok(span?.includes('L'), 'hovering a span shows what Trim would take')
  await page.$eval(red, (e) => e.setAttribute('d', ''))
  await idle()
  assert.equal(await page.$eval(red, (e) => e.getAttribute('d')), '', 'idle, the hover preview is not drawn again')
  await page.mouse.move(over.x + 1, over.y); await sleep(250)
  assert.equal((await page.$eval(red, (e) => e.getAttribute('d')))?.includes('L'), true, 'the pointer moving draws it again')
  // Away from every piece, nothing is shown, and coming back shows it.
  await page.mouse.move(over.x, over.y - 120); await sleep(250)
  assert.equal(await page.$eval(red, (e) => e.getAttribute('d')), '')
  await page.mouse.move(over.x, over.y); await sleep(250)
  assert.ok((await page.$eval(red, (e) => e.getAttribute('d')))?.includes('L'))
  await page.keyboard.press('Escape'); await sleep(200)
  pass("Trim's hover preview is drawn when the pointer moves, not every frame")

  const errors = consoleErrors.filter((e) => !/favicon|DevTools/.test(e))
  assert.deepEqual(errors, [], 'no console errors')
  console.log(`${passed} PASS`)
} catch (e) {
  console.error('FAIL', e.message)
  process.exitCode = 1
} finally {
  await browser.close()
}
