// SPDX-License-Identifier: AGPL-3.0-only
// 1.3.92, from the application audit:
// - Settings › Mouse controls opened whichever Settings page was last shown,
//   not Navigation (the mouse controls' page);
// - the Settings number boxes (Ctrl/Alt + arrow steps, save warning minutes,
//   AI port) wrote every keystroke: cleared, the box snapped to its default,
//   and a new value typed in was appended to that default;
// - Ctrl/Alt + arrow turned the 3D camera during a 2D Sketch, whose sheet
//   holds the view still (the bare view keys already stood down there).
import assert from 'node:assert/strict'
import { launchApp, loadScan, sleep, shotPath } from './e2e-lib.mjs'
import fs from 'node:fs'

const out = shotPath('settings-keys'); fs.mkdirSync(out, { recursive: true })
const v = [[-10, -10, -5], [10, -10, -5], [10, 10, -5], [-10, 10, -5], [-10, -10, 5], [10, -10, 5], [10, 10, 5], [-10, 10, 5]]
const f = [[1, 3, 2], [1, 4, 3], [5, 6, 7], [5, 7, 8], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 4, 8], [3, 8, 7], [4, 1, 5], [4, 5, 8]]
fs.writeFileSync(out + '/block.obj', [...v.map((p) => `v ${p.join(' ')}`), ...f.map((t) => `f ${t.join(' ')}`)].join('\n'))

const { browser, page, consoleErrors } = await launchApp({ width: 1600, height: 1000 })
page.on('dialog', (d) => d.accept())
let passed = 0
const pass = (what) => { passed++; console.log('PASS', what) }
const only = process.env.ONLY ? new Set(process.env.ONLY.split(',')) : null
const part = (name) => !only || only.has(name)
// What the setters keep, read from the storage they write: a module imported
// here would be a second copy of the store once the dev server has reloaded it.
const prefs = () => page.evaluate(() => {
  const n = (k) => Number(localStorage.getItem(k))
  return { arrowRotateDeg: n('scanruler.nav.arrowRotate') || 10, arrowRollDeg: n('scanruler.nav.arrowRoll') || 10, saveWarnMinutes: n('scanruler.saveWarnMinutes'), agentPort: n('scanruler.agentport') || Number(document.querySelector('[data-test=agent-port]')?.value) }
})
const ribbon = async (tab, id) => {
  await page.evaluate((tab) => window.__scanruler.shell.getState().setRibbonTab(tab), tab); await sleep(150)
  await page.click(`[data-test=ribbon-${id}]`); await sleep(300)
}
const pageShown = () => page.$eval('[data-test=settings-modal] [role=tab][aria-selected=true]', (b) => b.getAttribute('data-test'))
const closeSettings = async () => { await page.click('[data-test=settings-close]'); await sleep(200) }
/** Select all in a box and delete it, as a person does. */
const clear = async (sel) => {
  await page.click(sel); await page.keyboard.down('Control'); await page.keyboard.press('a'); await page.keyboard.up('Control')
  await page.keyboard.press('Backspace'); await sleep(100)
}
/** Clear a box and type a value as a person does, then leave it with Enter. */
const retype = async (sel, text) => {
  await clear(sel)
  const cleared = await page.$eval(sel, (e) => e.value)
  await page.keyboard.type(text); await sleep(100)
  const typed = await page.$eval(sel, (e) => e.value)
  await page.keyboard.press('Enter'); await sleep(200)
  return { cleared, typed, left: await page.$eval(sel, (e) => e.value) }
}
const quat = () => page.evaluate(() => window.__scanruler.scene().camera.quaternion.toArray().map((x) => +x.toFixed(6)))

try {
  await loadScan(page, out + '/block.obj')
  assert.ok((await prefs()).arrowRotateDeg > 0, 'the prefs store is reachable')

  if (part('page')) {
    // Leave Settings on another page, then ask for the mouse controls.
    await ribbon('settings', 'options')
    await page.click('[data-test=settings-page-display]'); await sleep(150)
    assert.equal(await pageShown(), 'settings-page-display')
    await closeSettings()
    await ribbon('settings', 'mouse-controls')
    assert.equal(await pageShown(), 'settings-page-navigation', 'Mouse controls opens Navigation')
    await closeSettings()
    // Options still opens where it was left; AI settings still opens its page.
    await ribbon('settings', 'options')
    await page.click('[data-test=settings-page-other]'); await sleep(150); await closeSettings()
    await ribbon('settings', 'options')
    assert.equal(await pageShown(), 'settings-page-other', 'Options opens the page last shown')
    await closeSettings()
    await ribbon('ai', 'ai-settings')
    assert.equal(await pageShown(), 'settings-page-agents', 'AI settings opens AI & beta')
    await closeSettings()
    pass('Mouse controls opens the Navigation page, whichever page was left open')
  }

  if (part('numbers')) {
    await ribbon('settings', 'mouse-controls')
    const before = await prefs()
    let r = await retype('[data-test=arrow-rotate]', '30')
    assert.equal(r.cleared, '', 'a cleared box stays clear while typing')
    assert.equal(r.typed, '30')
    assert.equal((await prefs()).arrowRotateDeg, 30, `Ctrl + arrow step is 30 (was ${before.arrowRotateDeg})`)
    r = await retype('[data-test=arrow-roll]', '7')
    assert.equal((await prefs()).arrowRollDeg, 7)
    // Cleared and left empty: the value stands, and the box shows it again.
    await clear('[data-test=arrow-rotate]')
    await page.click('[data-test=settings-page-navigation]'); await sleep(200)
    assert.equal((await prefs()).arrowRotateDeg, 30, 'left empty, the step stands')
    assert.equal(await page.$eval('[data-test=arrow-rotate]', (e) => e.value), '30', 'and the box shows it again')
    // Out of range: kept to the range, and the box shows what was kept.
    r = await retype('[data-test=arrow-roll]', '999')
    assert.equal((await prefs()).arrowRollDeg, 180)
    assert.equal(r.left, '180')
    pass('the Ctrl/Alt + arrow step boxes take a value typed over a cleared box')

    await page.click('[data-test=settings-page-other]'); await sleep(200)
    if (!(await page.$eval('[data-test=save-warn]', (e) => e.checked))) { await page.click('[data-test=save-warn]'); await sleep(150) }
    r = await retype('[data-test=save-warn-minutes]', '45')
    assert.equal(r.cleared, ''); assert.equal((await prefs()).saveWarnMinutes, 45)
    pass('the save warning minutes box takes a value typed over a cleared box')

    await page.click('[data-test=settings-page-agents]'); await sleep(200)
    const portBefore = (await prefs()).agentPort
    const seen = []
    // Every port written, from now on.
    await page.evaluate(() => {
      window.__ports = []
      const set = Storage.prototype.setItem
      Storage.prototype.setItem = function (k, v) { if (k === 'scanruler.agentport') window.__ports.push(Number(v)); return set.call(this, k, v) }
    })
    r = await retype('[data-test=agent-port]', '8123')
    assert.equal(r.cleared, '')
    assert.equal((await prefs()).agentPort, 8123)
    assert.deepEqual(await page.evaluate(() => window.__ports), [8123], `the port changed once, to 8123 (from ${portBefore}), not at every key`)
    await retype('[data-test=agent-port]', String(portBefore))
    await closeSettings()
    pass('the AI port box takes a port typed over a cleared box, in one change')
  }

  if (part('arrows')) {
    await page.click('[data-test=workspace-reverse]')
    await page.waitForFunction(() => /ready/.test(document.querySelector('[data-test=kernel-status]')?.textContent ?? ''), { timeout: 180_000 })
    await page.mouse.move(800, 500); await sleep(200)
    // Outside a sketch, Ctrl + arrow turns the view (QUICKSURFACE's key).
    let q0 = await quat()
    await page.keyboard.down('Control'); await page.keyboard.press('ArrowLeft'); await page.keyboard.up('Control'); await sleep(700)
    assert.notDeepEqual(await quat(), q0, 'Ctrl + arrow turns the view outside a sketch')
    // In a 2D Sketch the sheet holds the view: neither key turns the camera.
    await page.evaluate(() => window.__re.store.getState().startSketch({ kind: 'world', axis: 'z', offset: 0 }, { origin: [0, 0, 0], normal: [0, 0, 1], basisU: [1, 0, 0], basisV: [0, 1, 0] }))
    await sleep(1500)
    q0 = await quat()
    await page.keyboard.down('Control'); await page.keyboard.press('ArrowLeft'); await page.keyboard.up('Control'); await sleep(700)
    await page.keyboard.down('Alt'); await page.keyboard.press('ArrowRight'); await page.keyboard.up('Alt'); await sleep(700)
    await page.screenshot({ path: out + '/sketch-after-arrows.png' })
    assert.deepEqual(await quat(), q0, 'Ctrl/Alt + arrow leave the camera still in a sketch')
    assert.ok(await page.evaluate(() => window.__re.store.getState().sketchDraft !== null), 'the sketch is still open')
    pass('Ctrl/Alt + arrow do not turn the camera out from under a 2D Sketch')
  }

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
