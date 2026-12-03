// SPDX-License-Identifier: AGPL-3.0-only
// 1.3.90, from the application audit: View › Show scan / Hide scan and
// Transparent set the app's own scan switches, which the CAD workspace (and
// Mesh Tools) ignore — they show and ghost the scan their own way, through
// the view bar's Scan key. In CAD, Hide scan did nothing; the scan then
// vanished later, on the next visit to a workspace that reads the app's
// switch. The keys now go through the workspace's switch.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import { launchApp, loadScan, sleep, shotPath } from './e2e-lib.mjs'

const out = shotPath('view-scan-switch'); fs.mkdirSync(out, { recursive: true })
const v = [[-10, -10, -5], [10, -10, -5], [10, 10, -5], [-10, 10, -5], [-10, -10, 5], [10, -10, 5], [10, 10, 5], [-10, 10, 5]]
const f = [[1, 3, 2], [1, 4, 3], [5, 6, 7], [5, 7, 8], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 4, 8], [3, 8, 7], [4, 1, 5], [4, 5, 8]]
const meshPath = out + '/block.obj'
fs.writeFileSync(meshPath, [...v.map((p) => `v ${p.join(' ')}`), ...f.map((t) => `f ${t.join(' ')}`)].join('\n'))

const { browser, page, consoleErrors } = await launchApp({ width: 1600, height: 1000 })
page.on('dialog', (d) => d.accept())
let passed = 0
const pass = (what) => { passed++; console.log('PASS', what) }
const shown = () => page.evaluate(() => window.__scanruler.scene().scanShown())
const ribbon = async (id) => {
  await page.evaluate(() => window.__scanruler.shell.getState().setRibbonTab('view')); await sleep(150)
  const disabled = await page.$eval(`[data-test=ribbon-${id}]`, (b) => b.disabled)
  assert.equal(disabled, false, `View › ${id} is live`)
  await page.click(`[data-test=ribbon-${id}]`); await sleep(400)
}

try {
  await loadScan(page, meshPath)
  await page.click('[data-test=workspace-reverse]')
  await page.waitForFunction(() => /ready/.test(document.querySelector('[data-test=kernel-status]')?.textContent ?? ''), { timeout: 180_000 })
  // Something besides the scan to look at: a sketch, so the scan may be put away.
  const XY = { origin: [0, 0, 10], normal: [0, 0, 1], basisU: [1, 0, 0], basisV: [0, 1, 0] }
  await page.evaluate((XY) => window.__re.store.setState({ features: [{ id: 1, kind: 'sketch', name: 'Sketch 1', plane: { kind: 'world', axis: 'z', offset: 10 }, frame: XY, sketch: { entities: [{ id: 1, kind: 'line', a: [-5, -5], b: [5, -5] }, { id: 2, kind: 'line', a: [5, -5], b: [5, 5] }], constraints: [], nextId: 3 }, visible: true }], nextFeatureId: 2, nextOfKind: { sketch: 1 } }), XY)
  await sleep(800)
  assert.equal(await shown(), true, 'the scan is shown to start')
  const coreBefore = await page.evaluate(() => window.__scanruler.measure.getState().scanHidden)

  await ribbon('hide-scan')
  assert.equal(await shown(), false, 'Hide scan hides the scan in CAD')
  assert.equal(await page.evaluate(() => window.__re.store.getState().scanHidden), true, "the CAD workspace's own switch is set")
  assert.equal(await page.evaluate(() => window.__scanruler.measure.getState().scanHidden), coreBefore, "the app's switch is left alone")
  await page.screenshot({ path: out + '/01-cad-hidden.png' })
  pass('View › Hide scan hides the scan in the CAD workspace')
  await ribbon('show-scan')
  assert.equal(await shown(), true, 'Show scan shows it again')
  pass('View › Show scan shows it again')

  const before = await page.evaluate(() => window.__re.store.getState().scanSeeThrough)
  const label = await page.evaluate(() => document.querySelector('[data-test=ribbon-transparent]') ? 'transparent' : 'opaque')
  await ribbon(label)
  const after = await page.evaluate(() => window.__re.store.getState().scanSeeThrough)
  assert.equal(after, label === 'transparent', `View › ${label} sets the CAD workspace's see-through (${before} → ${after})`)
  pass(`View › ${label === 'transparent' ? 'Transparent' : 'Opaque'} sets the CAD scan's see-through`)

  // Hidden in CAD, the scan does not vanish later in another workspace.
  await ribbon('hide-scan')
  await page.evaluate(() => window.__scanruler.shell.getState().setWorkspace('elements')); await sleep(600)
  assert.equal(await shown(), true, 'the scan is still shown in the elements workspace')
  pass('hidden in CAD, the scan still shows in the elements workspace')
  // There, the keys work the app's own switch as before.
  await ribbon('hide-scan')
  assert.equal(await shown(), false, 'Hide scan in the elements workspace')
  await ribbon('show-scan')
  assert.equal(await shown(), true)
  pass('in the elements workspace the keys work as before')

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
