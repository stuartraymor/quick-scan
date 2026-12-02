// SPDX-License-Identifier: AGPL-3.0-only
// 1.3.76: the CAD workspace's marks keep their compiled shaders. The lit
// face, edge and corner under the cursor or picked were each drawn with a
// material of their own, disposed when the marks were rebuilt — when the
// lights all went out, their shader program went with them and the next
// hover compiled it again. The body preview's material was kept from one
// preview to the next but disposed when the preview cleared, so clearing a
// pick and picking again compiled it each time. Counted here through
// WebGL's linkProgram, on three boxes imported from STEP.
//   APP_URL=http://localhost:5173/ node plugins/reverse/scripts/e2e-cad-shader-reuse.mjs
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { check, click, fail, finish, launchApp, sleep } from '../../../scripts/e2e-lib.mjs'
import { openReverse, reverseHelpers } from './lib.mjs'

const { OcctKernel } = await import('occt-wasm')
const occt = await OcctKernel.init()
const doc = occt.createXCAFDocument()
doc.addShape(occt.makeBox(30, 20, 8), { name: 'Base' })
doc.addShape(occt.translate(occt.makeBox(10, 10, 20), 40, 5, 0), { name: 'Shaft' })
doc.addShape(occt.translate(occt.makeBox(16, 16, 6), 60, 2, 0), { name: 'Cap' })
const stepPath = join(mkdtempSync(join(tmpdir(), 'scanruler-cad-shaders-')), 'assembly.step')
writeFileSync(stepPath, doc.exportSTEP())
doc.close()

const { browser, page, consoleErrors } = await launchApp({ width: 1600, height: 1000, protocolTimeout: 600_000 })
page.on('dialog', (d) => d.accept().catch(() => {}))
await page.evaluateOnNewDocument(() => {
  window.__links = 0
  for (const C of [WebGL2RenderingContext, WebGLRenderingContext]) {
    const link = C.prototype.linkProgram
    C.prototype.linkProgram = function (p) { window.__links++; return link.call(this, p) }
  }
})
await page.reload({ waitUntil: 'domcontentloaded' })
await page.waitForSelector('[data-test="project-save-status"]', { timeout: 60_000 })
const counted = async (fn) => { await sleep(600); const a = await page.evaluate(() => window.__links); await fn(); await sleep(600); return (await page.evaluate(() => window.__links)) - a }

try {
  await openReverse(page)
  const { re, screen } = reverseHelpers(page)
  await (await page.$('[data-test=feature-import-file]')).uploadFile(stepPath)
  await page.waitForSelector('[data-test=import-editor]', { timeout: 10_000 })
  await page.waitForFunction(() => window.__re.store.getState().preview.status === 'ok', { timeout: 60_000 })
  await click(page, '[data-test=import-create]')
  await page.waitForFunction(() => !window.__re.store.getState().building && window.__re.store.getState().bodies.length === 3, { timeout: 60_000 })
  await sleep(1500)
  const boxes = await re(() => window.__re.store.getState().bodies.map((b) => b.box))
  const tops = [], sides = []
  for (const b of boxes) {
    tops.push(await screen([(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, b.max[2]]))
    sides.push(await screen([(b.min[0] + b.max[0]) / 2, b.min[1], (b.min[2] + b.max[2]) / 2]))
  }
  const sweep = async () => { for (const p of [...tops, ...sides]) { await page.mouse.move(p[0], p[1], { steps: 4 }); await sleep(60) } }
  // The first sweep draws the lit face for the first time: its compile is
  // not counted.
  await sweep()
  await page.mouse.move(5, 500); await sleep(300)
  const hover = await counted(async () => { for (let r = 0; r < 3; r++) { await sweep(); await page.mouse.move(5, 500); await sleep(150) } })
  console.log('programs linked over 3 hover sweeps, the cursor leaving the bodies between:', hover)
  check(hover === 0, 'hovering the bodies again compiles no shader (3 before 1.3.76)')
  await page.mouse.click(tops[0][0], tops[0][1]); await sleep(300)
  await page.keyboard.press('Escape'); await sleep(300)
  const picks = await counted(async () => {
    for (let r = 0; r < 3; r++) {
      for (const p of tops) { await page.mouse.click(p[0], p[1]); await sleep(150) }
      await page.keyboard.press('Escape'); await sleep(200)
    }
  })
  console.log('programs linked over 3 rounds of picking the tops and clearing:', picks)
  check(picks === 0, 'picking again after a clear compiles no shader (6 before 1.3.76)')
} catch (error) {
  fail(error.stack ?? String(error))
}
await finish(browser, consoleErrors)
