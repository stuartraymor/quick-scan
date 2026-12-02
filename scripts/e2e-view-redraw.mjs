// SPDX-License-Identifier: AGPL-3.0-only
// 1.3.75: Measure's figures and the clipping box's handles are drawn over the
// view and follow it as it turns. They used to re-render on every animation
// frame while open; now they re-render when the view moves (src/ui/useViewRedraw).
//   APP_URL=http://localhost:5173/ node e2e-view-redraw.mjs
import { launchApp, sleep, check, click, finish } from './e2e-lib.mjs'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writeBinarySTL } from 'meshstep'
import { blockScan } from './e2e-fixtures.mjs'

// A block centred on the origin, so a click in the middle of the view lands on it.
const SCAN = join(mkdtempSync(join(tmpdir(), 'scanruler-view-redraw-')), 'block.stl')
writeFileSync(SCAN, Buffer.from(writeBinarySTL(blockScan(60, 40, 20, { at: [-30, -20] }))))

const { browser, page, consoleErrors } = await launchApp({ width: 1600, height: 1000 })
// React's commits, counted through the hook its DevTools use.
await page.evaluateOnNewDocument(() => {
  const w = { commits: 0 }
  window.__commits = w
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    supportsFiber: true, renderers: new Map(), isDisabled: false,
    inject() { return 1 }, checkDCE() {}, onCommitFiberUnmount() {}, onPostCommitFiberRoot() {}, onScheduleFiberRoot() {},
    onCommitFiberRoot() { w.commits++ },
  }
})
page.on('dialog', (d) => d.accept().catch(() => {}))
await page.reload({ waitUntil: 'domcontentloaded' })
await page.waitForSelector('[data-test="project-save-status"]', { timeout: 60_000 })
await (await page.$('input[type=file]')).uploadFile(SCAN)
await page.waitForFunction(() => /[1-9][\d,]* triangles/.test(document.querySelector('.file-info')?.textContent ?? ''), { timeout: 60_000 })
await sleep(1500)

const canvas = await page.$eval('.viewport canvas', (c) => { const b = c.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height } })
const commitsOver = async (ms) => {
  const c0 = await page.evaluate(() => window.__commits.commits)
  await sleep(ms)
  return (await page.evaluate(() => window.__commits.commits)) - c0
}
const positions = (sel) => page.$$eval(sel, (els) => els.map((e) => { const r = e.getBoundingClientRect(); return `${Math.round(r.x)},${Math.round(r.y)}` }).join(' '))
// A turn of the view, as the navigation corner's Rotate view left key makes
// it (the corner is not shown in every layout; the dev build's scene handle).
const orbit = async () => {
  await page.evaluate(() => window.__scanruler.scene().orbitView('left'))
  await sleep(1200)
}

// ---- Measure (on the Analysis tab) -------------------------------------------
await click(page, '[data-test=workspace-deviation]')
await click(page, '[data-test=ribbon-measure]')
await page.waitForSelector('[data-test=measure-dialog]', { visible: true })
let picked = ''
for (const [fx, fy] of [[0.47, 0.5], [0.53, 0.5]]) {
  await page.mouse.click(canvas.x + canvas.w * fx, canvas.y + canvas.h * fy)
  await sleep(300)
}
picked = await positions('.measure-label')
console.log('measure labels:', picked)
check(picked.length > 0, 'Measure draws its figures over the view')
await sleep(600)
const still = await commitsOver(1000)
console.log('commits in 1 s with Measure open and the view still:', still)
check(still <= 3, 'with the view still, Measure does not re-render every frame')
await orbit()
const turned = await positions('.measure-label')
console.log('measure labels after a turn:', turned)
check(turned.length > 0 && turned !== picked, "Measure's figures follow the view as it turns")
await click(page, '[data-test=measure-close]')
await sleep(400)

// ---- the clipping box --------------------------------------------------------
await click(page, '[data-test=workspace-mesh]').catch(() => {})
await sleep(800)
const opener = await page.$('[data-test=clipping-box-open]')
if (!opener) {
  check(false, 'the clipping box key is reachable on the Mesh tab')
} else {
  await opener.evaluate((b) => b.scrollIntoView({ block: 'center' }))
  await opener.click()
  await page.waitForSelector('[data-test=clipping-box]', { visible: true })
  await sleep(600)
  const handles = await positions('[data-test^=clip-handle-]')
  check(handles.split(' ').length === 6, 'the clipping box shows its six handles')
  const quiet = await commitsOver(1000)
  console.log('commits in 1 s with the clipping box open and the view still:', quiet)
  check(quiet <= 3, 'with the view still, the clipping box does not re-render every frame')
  await orbit()
  const moved = await positions('[data-test^=clip-handle-]')
  check(moved !== handles, 'its handles follow the view as it turns')
}

await finish(browser, consoleErrors)
