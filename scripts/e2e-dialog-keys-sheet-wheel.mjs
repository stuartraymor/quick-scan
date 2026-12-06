// SPDX-License-Identifier: AGPL-3.0-only
// 1.3.89, two wiring faults found by the application audit:
// - Settings → Navigation → Mouse wheel sensitivity reached the 3D view
//   only; the 2D sheets (2D Sketch, 2D Measure) zoomed at full speed. And
//   Reverse zoom direction did nothing under the default navigation schemes,
//   in the 3D view and on the sheets (orthoNav compared with `undefined`).
// - The Help dialogs (Shortcuts, System Log, Change log) and About let keys
//   through to the work behind: Escape left the dialog open and cleared the
//   sketch selection; P in the elements workspace started a fit.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import { launchApp, loadScan, sleep, shotPath } from './e2e-lib.mjs'

const out = shotPath('dialog-keys-sheet-wheel'); fs.mkdirSync(out, { recursive: true })
// A plain block as the scan, so the CAD workspace and a sketch can open.
const v = [[-10, -10, -5], [10, -10, -5], [10, 10, -5], [-10, 10, -5], [-10, -10, 5], [10, -10, 5], [10, 10, 5], [-10, 10, 5]]
const f = [[1, 3, 2], [1, 4, 3], [5, 6, 7], [5, 7, 8], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 4, 8], [3, 8, 7], [4, 1, 5], [4, 5, 8]]
const meshPath = out + '/block.obj'
fs.writeFileSync(meshPath, [...v.map((p) => `v ${p.join(' ')}`), ...f.map((t) => `f ${t.join(' ')}`)].join('\n'))

const { browser, page, consoleErrors } = await launchApp({ width: 1600, height: 1000 })
page.on('dialog', (d) => d.accept())
let passed = 0
const pass = (what) => { passed++; console.log('PASS', what) }
const tab = (id) => page.evaluate((id) => window.__scanruler.shell.getState().setRibbonTab(id), id)
const clickText = (text) => page.evaluate((text) => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === text && x.offsetParent); if (!b) throw new Error(`no button ${text}`); b.click() }, text)
const scale = () => page.evaluate(() => { const s = window.__re.sheet(); const a = s.sheetScreenPoint([0, 0]), b = s.sheetScreenPoint([10, 0]); return Math.hypot(b.x - a.x, b.y - a.y) })
const notch = async (deltaY) => {
  const a = await page.evaluate(() => window.__re.sheet().sheetScreenPoint([0, 0]))
  assert.equal(await page.evaluate((a) => document.elementFromPoint(a.x, a.y)?.tagName, a), 'CANVAS', 'the sheet origin is on the canvas')
  await page.mouse.move(a.x, a.y); await sleep(80)
  const s0 = await scale()
  await page.mouse.wheel({ deltaY }); await sleep(400)
  return (await scale()) / s0
}

try {
  await loadScan(page, meshPath)
  await page.click('[data-test=workspace-reverse]')
  await page.waitForFunction(() => /ready/.test(document.querySelector('[data-test=kernel-status]')?.textContent ?? ''), { timeout: 180_000 })
  const square = { entities: [{ id: 1, kind: 'line', a: [-5, -5], b: [5, -5] }, { id: 2, kind: 'line', a: [5, -5], b: [5, 5] }], constraints: [], nextId: 3, referenceChains: [] }
  await page.evaluate((sk) => { const r = window.__re.store; r.setState({ sketchDraft: null }); r.getState().startSketch({ kind: 'world', axis: 'z', offset: 0 }, { origin: [0, 0, 0], normal: [0, 0, 1], basisU: [1, 0, 0], basisV: [0, 1, 0] }); r.getState().setSketch(sk); r.setState((s) => ({ sketchDraft: { ...s.sketchDraft, history: [], future: [] } })) }, square)
  await sleep(800)

  // ONLY_KEYS=1 leaves the wheel out (a control run of the dialog checks).
  if (!process.env.ONLY_KEYS) {
  // ---- the wheel on the 2D Sketch sheet -------------------------------------
  const plain = await notch(-100)
  await notch(100)
  assert.ok(Math.abs(Math.abs(Math.log(plain)) - Math.log(1.1)) < 1e-3, `a default notch zooms 10 % (${plain})`)
  pass(`default notch on the sheet: ×${plain.toFixed(4)}`)
  await tab('settings'); await sleep(150)
  await clickText('Options'); await page.waitForSelector('[data-test=settings-modal]')
  await page.click('[data-test=settings-page-navigation]'); await sleep(100)
  if (!(await page.$eval('[data-test=reverse-zoom]', (e) => e.checked))) await page.click('[data-test=reverse-zoom]')
  await page.focus('[data-test=wheel-sensitivity]'); await page.keyboard.press('Home'); await sleep(100)
  assert.equal(await page.$eval('[data-test=wheel-sensitivity]', (e) => e.value), '0.1')
  await page.screenshot({ path: out + '/01-settings.png' })
  await page.keyboard.press('Escape'); await page.waitForSelector('[data-test=settings-modal]', { hidden: true })
  const set = await notch(-100)
  assert.ok(Math.sign(Math.log(set)) === -Math.sign(Math.log(plain)), `Reverse zoom turns the sheet's wheel round (${plain} then ${set})`)
  pass(`Reverse zoom reaches the sheet: ×${set.toFixed(4)} against ×${plain.toFixed(4)}`)
  assert.ok(Math.abs(Math.abs(Math.log(set)) - Math.log(1.01)) < 1e-3, `Min sensitivity zooms 1 % (${set})`)
  pass('Min sensitivity reaches the sheet: a notch is 1 %')
  await notch(100)
  await tab('settings'); await sleep(150)
  await clickText('Options'); await page.waitForSelector('[data-test=settings-modal]')
  await page.click('[data-test=settings-page-navigation]'); await page.click('[data-test=navigation-defaults]'); await sleep(100)
  await page.keyboard.press('Escape'); await page.waitForSelector('[data-test=settings-modal]', { hidden: true })
  const back = await notch(-100)
  assert.ok(Math.abs(back - plain) < 1e-3, `Defaults put the sheet's wheel back (${back})`)
  pass('Navigation Defaults put the sheet wheel back')

  }

  // ---- keys in the Help dialogs and About -------------------------------------
  await page.evaluate(() => window.__re.store.setState((s) => ({ sketchDraft: { ...s.sketchDraft, selection: [1, 2] } })))
  await tab('help'); await sleep(150)
  await page.click('[data-test=ribbon-shortcuts]'); await page.waitForSelector('[data-test=help-dialog]')
  await page.keyboard.press('Escape'); await sleep(250)
  assert.equal(await page.$('[data-test=help-dialog]'), null, 'Escape closes Shortcuts')
  assert.deepEqual(await page.evaluate(() => window.__re.store.getState().sketchDraft?.selection), [1, 2], 'Escape in Shortcuts leaves the sketch selection')
  pass('Escape closes Shortcuts and leaves the sketch selection')
  await clickText('About ...'); await page.waitForSelector('[data-test=about-dialog]')
  await page.keyboard.press('Escape'); await sleep(250)
  assert.equal(await page.$('[data-test=about-dialog]'), null, 'Escape closes About')
  assert.deepEqual(await page.evaluate(() => window.__re.store.getState().sketchDraft?.selection), [1, 2], 'Escape in About leaves the sketch selection')
  pass('Escape closes About and leaves the sketch selection')
  await page.evaluate(() => { const r = window.__re.store.getState(); r.cancelSketch?.() ?? window.__re.store.setState({ sketchDraft: null }) }); await sleep(400)

  if (!process.env.ONLY_KEYS) {
  // The 3D view: Reverse zoom turns its wheel round too.
  const zoom3 = async (deltaY) => {
    const r = await page.evaluate(() => { const c = window.__scanruler.scene().viewport.renderer.domElement.getBoundingClientRect(); return { x: c.left + c.width / 2, y: c.top + c.height / 2 } })
    await page.mouse.move(r.x, r.y); await sleep(80)
    const z0 = await page.evaluate(() => window.__scanruler.scene().viewport.camera.zoom)
    await page.mouse.wheel({ deltaY }); await sleep(400)
    return (await page.evaluate(() => window.__scanruler.scene().viewport.camera.zoom)) / z0
  }
  const z3plain = await zoom3(-100); await zoom3(100)
  await tab('settings'); await sleep(150)
  await clickText('Options'); await page.waitForSelector('[data-test=settings-modal]')
  await page.click('[data-test=settings-page-navigation]'); await sleep(100)
  if (!(await page.$eval('[data-test=reverse-zoom]', (e) => e.checked))) await page.click('[data-test=reverse-zoom]')
  await page.keyboard.press('Escape'); await page.waitForSelector('[data-test=settings-modal]', { hidden: true })
  const z3rev = await zoom3(-100); await zoom3(100)
  assert.ok(Math.sign(Math.log(z3plain)) === -Math.sign(Math.log(z3rev)), `Reverse zoom turns the 3D view's wheel round (${z3plain} then ${z3rev})`)
  pass(`Reverse zoom reaches the 3D view: ×${z3rev.toFixed(4)} against ×${z3plain.toFixed(4)}`)
  await tab('settings'); await sleep(150)
  await clickText('Options'); await page.waitForSelector('[data-test=settings-modal]')
  await page.click('[data-test=settings-page-navigation]'); await page.click('[data-test=navigation-defaults]'); await sleep(100)
  await page.keyboard.press('Escape'); await page.waitForSelector('[data-test=settings-modal]', { hidden: true })

  }

  // P starts a plane fit in the elements workspace, but not from a dialog.
  await page.evaluate(() => window.__scanruler.shell.getState().setWorkspace('elements')); await sleep(500)
  const fitOpen = () => page.evaluate(() => window.__scanruler.measure.getState().draft?.kind === 'plane')
  assert.equal(await fitOpen(), false)
  await tab('help'); await sleep(150)
  await page.click('[data-test=ribbon-shortcuts]'); await page.waitForSelector('[data-test=help-dialog]')
  await page.keyboard.press('p'); await sleep(300)
  assert.equal(await fitOpen(), false, 'P in Shortcuts starts no fit')
  // A click on the dialog's title, not a control, keeps the keyboard there too.
  const h = await page.$eval('[data-test=help-dialog] h2', (e) => { const r = e.getBoundingClientRect(); return { x: r.left + 10, y: r.top + r.height / 2 } })
  await page.mouse.click(h.x, h.y); await sleep(100)
  await page.keyboard.press('p'); await sleep(300)
  assert.equal(await fitOpen(), false, 'P after a click on the title starts no fit')
  await page.screenshot({ path: out + '/02-shortcuts-keys.png' })
  pass('P pressed in Shortcuts (focus on Close, then on the title) starts no fit')
  await page.keyboard.press('Escape'); await sleep(250)
  assert.equal(await page.$('[data-test=help-dialog]'), null)
  await page.mouse.move(800, 500)
  await page.keyboard.press('p'); await sleep(500)
  assert.equal(await fitOpen(), true, 'P with the dialog closed still starts a plane fit')
  pass('P with no dialog still starts a plane fit (the shortcut works)')

  const errors = consoleErrors.filter((e) => !/favicon|DevTools/.test(e))
  assert.deepEqual(errors, [], 'no console errors')
  console.log(`${passed} PASS`)
} catch (e) {
  await page.screenshot({ path: out + '/failure.png' }).catch(() => {})
  console.error('FAIL', e.message)
  process.exitCode = 1
} finally {
  await browser.close()
}
