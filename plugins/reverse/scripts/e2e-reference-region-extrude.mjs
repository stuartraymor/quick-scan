// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { click, launchApp, loadScan, shotPath, sleep } from '../../../scripts/e2e-lib.mjs'
import { openReverse } from './lib.mjs'

const fixture = shotPath('extrude-to-reference-region.obj')
writeFileSync(fixture, 'v -30 -30 12\nv 30 -30 12\nv 30 30 12\nv -30 30 12\nf 1 2 3\nf 1 3 4\n')
const { browser, page, consoleErrors } = await launchApp()
page.on('dialog', dialog => dialog.type() === 'beforeunload' ? dialog.accept() : dialog.dismiss())
const inspector = '[data-test=tool-inspector]'
const dock = () => page.$eval(inspector, el => el.dataset.dock)
const pointClick = async p => {
  const pixel = await page.evaluate(p => window.__re.sheet().sheetScreenPoint(p), p)
  await page.mouse.click(pixel.x, pixel.y)
  await sleep(150)
}
try {
  await loadScan(page, fixture)
  await click(page, '[data-test=ribbon-tab-region]')
  await click(page, '[data-test=ribbon-auto-region]')
  await click(page, '[data-test=region-run-auto]')
  await click(page, '[data-region-kind=Plane] .explorer-item')
  await openReverse(page)
  await page.evaluate(() => {
    const re = window.__re.store.getState()
    re.startSketch({ kind: 'world', axis: 'z', offset: 0 }, { origin: [0, 0, 0], normal: [0, 0, 1], basisU: [1, 0, 0], basisV: [0, 1, 0] })
    window.__re.store.setState(s => ({ sketchDraft: { ...s.sketchDraft, placing: true } }))
  })
  await click(page, '[data-test=place-create]')
  await page.waitForSelector('[data-test=sketch-editor]')
  await click(page, '[data-test=dock-inspector-left]')
  assert.equal(await dock(), 'left')
  await click(page, '[data-test=sketch-tool-rectangle]')
  await pointClick([-6, -4])
  await pointClick([6, 4])
  await click(page, '[data-test=sketch-tool-select]')
  await click(page, '[data-test=sketch-extrude]')
  await page.waitForSelector('[data-test=extrude-editor]')
  assert.equal(await dock(), 'floating')
  await click(page, '[data-test=toggle-inspector-dock]')
  assert.equal(await dock(), 'right')
  await click(page, '[data-test=extrude-to-reference-region]:enabled')
  assert.match(await page.$eval('[data-test=extrude-region-snap-scope]', el => el.textContent), /Plane/)
  const target = await page.evaluate(() => window.__re.store.getState().extrudeDraft.extent)
  assert.equal(target.kind, 'toPlane')
  assert.equal(target.plane.kind, 'fitted')
  assert.ok(Math.abs(target.plane.frame.origin[2] - 12) < 1e-7)
  await click(page, '[data-test=extrude-create]:enabled')
  await page.waitForFunction(() => window.__re.store.getState().bodies.length === 1, { timeout: 120000 })
  const model = await page.evaluate(() => {
    const re = window.__re.store.getState()
    return { extent: re.features.find(f => f.kind === 'extrude').extent, volume: re.bodies[0].volume, layouts: JSON.parse(localStorage.getItem('quickscan.inspector-layouts')) }
  })
  assert.deepEqual(model.extent, target)
  assert.ok(Math.abs(model.volume - 12 * 8 * 12) < 0.1)
  assert.ok(Object.values(model.layouts).some(layout => layout.dock === 'left') && Object.values(model.layouts).some(layout => layout.dock === 'right'))
  await page.reload({ waitUntil: 'networkidle0' })
  const restored = await page.evaluate(async () => {
    const { useInspectorLayout } = await import('/src/state/inspectorLayoutStore.ts')
    return JSON.parse(JSON.stringify(useInspectorLayout.getState().layouts))
  })
  assert.deepEqual(restored, model.layouts)
  assert.deepEqual(consoleErrors, [])
  console.log('PASS Sketch and Extrude keep separate docks, and an extrusion ends at the fitted plane of the selected reference region')
} finally { await browser.close() }
