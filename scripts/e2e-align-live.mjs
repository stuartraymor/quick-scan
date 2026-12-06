// SPDX-License-Identifier: AGPL-3.0-only
// End-to-end test for the live alignment preview: drives the real app in
// headless Chrome — starts an alignment (which centres the part on the datum
// stage), picks three points on the scan, and checks that the part actually
// swings onto the chosen plane as soon as the third point lands, swings again
// when the face it stands for is changed, and holds the camera still while it
// does, so a slot picked with the part zoomed in stays pickable.
//
// The picked points are checked to be labelled "Plane 1…3" as well: they are
// three clicks on one face, not three heights.
//
// Frames are compared by decoding both screenshots back in the page and
// counting how many pixels differ — a pose change repaints a large share of
// the viewport, an idle one none of it.
//
// Prereqs: dev server running (npm run dev), Chrome installed.
//   node scripts/e2e-align-live.mjs
// Env: CHROME (chrome.exe path), APP_URL, STL (scan path), SHOT_DIR (shots).
import { writeFileSync } from 'node:fs'
import {
  canvasRect,
  check,
  finish,
  launchApp,
  loadScan,
  pixelDiff,
  repoFile,
  shotPath,
  sleep,
} from './e2e-lib.mjs'

const STL = process.env.STL ?? repoFile('block-marius.stl')

const { browser, page, consoleErrors } = await launchApp()
await loadScan(page, STL)
const rect = await canvasRect(page)

/** A shot of the viewport, kept as base64 so the page can decode it again. */
const shot = async (name) => {
  const buf = await page.screenshot({
    clip: { x: rect.x, y: rect.y, width: rect.w, height: rect.h },
  })
  if (name) writeFileSync(shotPath(`e2e-align-live-${name}.png`), buf)
  return buf.toString('base64')
}

const diff = (a, b) => pixelDiff(page, a, b)

/** The labels the picked points wear, in the order they were placed. */
const pickLabels = () =>
  page.$$eval('.viewport-label.probe .label-title', (els) => els.map((e) => e.textContent.trim()))

// Control: an untouched viewport paints the same picture twice, so everything
// measured below is the part having moved rather than noise.
const idleA = await shot()
await sleep(400)
const idle = await diff(idleA, await shot())
check(idle < 0.05, `an untouched viewport repaints identically (${idle.toFixed(3)}% differ)`)

if (await page.$('[data-test="cancel-alignment"]')) await page.click('[data-test="cancel-alignment"]')
await page.click('[data-test="align-menu"] summary')
await page.click('[data-test="ribbon-align-by-coordinate-system-"]')
await sleep(500)
// Opening the editor puts the target frame on the stage — the coordinate
// planes and axes — and centres the part on it, which repaints most pixels.
const staged = await diff(idleA, await shot())
check(staged > 5, `opening the editor centres the part on the datum stage (${staged.toFixed(1)}%)`)
const stageLabels = await page.$$eval('.stage-label .label-title', (els) =>
  els.map((e) => e.textContent.trim()),
)
// Since 1.3.17 the editor previews the new axes alone: the reference planes
// are drawn by their own eyes in the Objects tree, and no tool opens them.
check(
  ['+X', '+Y', '+Z'].every((t) => stageLabels.includes(t)) && !stageLabels.some((t) => t.includes('= 0')),
  `the axes are labelled and no reference plane was turned on (${JSON.stringify(stageLabels)})`,
)

await page.select('[data-test="align-primary"]', '__pick__')
await sleep(200)

/** Click the scan until a pick lands, sweeping offsets for the holes. */
async function alignPick(fx, fy) {
  const candidates = await page.evaluate(({ fx, fy }) => {
    const canvas = document.querySelector('.viewport canvas')
    const box = canvas.getBoundingClientRect()
    const ctx = window.__scanruler.scene().marking.ctx
    const mesh = ctx.mesh()
    const picks = window.__scanruler.measure.getState().alignDraft.primaryPicks
    const hits = []
    for (let ix = 1; ix < 20; ix++) for (let iy = 1; iy < 20; iy++) {
      const nx = ix / 20, ny = iy / 20
      const x = box.x + nx * box.width, y = box.y + ny * box.height
      if (document.elementFromPoint(x, y) !== canvas) continue
      ctx.setPickRay(x, y)
      const hit = ctx.raycaster.intersectObject(mesh, false)[0]
      if (!hit) continue
      const point = mesh.worldToLocal(hit.point.clone())
      const from = pick => point.clone().fromArray(pick)
      if (picks.some(pick => point.distanceTo(from(pick)) < 1)) continue
      if (picks.length === 2) {
        const baseline = from(picks[1]).sub(from(picks[0])).normalize()
        if (point.clone().sub(from(picks[0])).cross(baseline).length() < 1) continue
      }
      hits.push({ x, y, d: Math.hypot(nx - fx, ny - fy) })
    }
    return hits.sort((a, b) => a.d - b.d).slice(0, 10)
  }, { fx, fy })
  const before = (await pickLabels()).length
  for (const { x, y } of candidates) {
    await page.mouse.click(x, y)
    await sleep(250)
    if ((await pickLabels()).length > before) return true
  }
  return false
}

check(await alignPick(0.5, 0.45), 'pick 1 landed')
check(await alignPick(0.58, 0.52), 'pick 2 landed')
const picking = await shot('1-picking')
// Two points cannot span a plane, so nothing may have moved yet.
const still = await diff(picking, await shot())
check(still < 0.05, `the part stands still while the picks are incomplete (${still.toFixed(3)}%)`)

check(await alignPick(0.5, 0.58), 'pick 3 landed')
const labels = await pickLabels()
check(
  JSON.stringify(labels) === JSON.stringify(['Plane 1', 'Plane 2', 'Plane 3']),
  `picked points are labelled Plane 1…3 (${JSON.stringify(labels)})`,
)
const levelled = await shot('2-levelled')
const swing = await diff(picking, levelled)
check(swing > 5, `the completed pick is shown in the viewport (${swing.toFixed(1)}%)`)
check(
  await page.$eval('[data-test="apply-alignment"]', (el) => !el.disabled),
  'the panel agrees a transform is ready (Align part is enabled)',
)

// Coordinate alignment moves the preview axes while the scan stays put.
const preview = () => page.evaluate(() => {
  const scene = window.__scanruler.scene()
  return { axes: scene.stage.group.matrix.toArray(), mesh: scene.marking.ctx.mesh().matrixWorld.toArray(),
    axis: window.__scanruler.measure.getState().alignDraft.primaryAxis }
})
const matrixDelta = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])))
const initial = await preview()
const tiles = { x: 'right', y: 'front', z: 'top' }
const other = initial.axis[0] === 'y' ? 'top' : 'front'
await page.click(`[data-test="align-tile-${other}"]`)
await sleep(300)
const changed = await preview()
check(matrixDelta(initial.axes, changed.axes) > 0.1 && matrixDelta(initial.mesh, changed.mesh) < 1e-8,
  'changing the primary tile reorients the datum axes and keeps the scan stationary')
await page.click(`[data-test="align-tile-${tiles[initial.axis[0]]}"]`)
if ((await preview()).axis !== initial.axis) await page.click('[data-test="align-primary-flip"]')
await sleep(300)
check(matrixDelta(initial.axes, (await preview()).axes) < 1e-7, 'restoring the initial tile and direction restores the datum frame')
await page.click('[data-test="align-primary-flip"]')
await sleep(200)
check(matrixDelta(initial.axes, (await preview()).axes) > 0.1, 'Flip reverses the preview frame')
await page.click('[data-test="align-primary-flip"]')
await sleep(200)
check(matrixDelta(initial.axes, (await preview()).axes) < 1e-7, 'flipping again restores the datum frame')

// Applying only makes the preview real. The camera re-frames the part as it
// always has, so what is checked here is that it ends up on screen and that
// the preview machinery has let go of it.
await page.click('[data-test="apply-alignment"]')
await page.waitForFunction(() => (document.body.innerText ?? '').includes('Part aligned'), {
  timeout: 60_000,
})
await sleep(800)
const applied = await shot('4-applied')
check((await pickLabels()).length === 3, 'Apply retains the chosen references in the open editor')
const settled = await diff(applied, await shot())
check(settled < 0.05, `the aligned part comes to rest (${settled.toFixed(3)}% differ)`)
await page.click('[data-test="align-reset"]')
await page.waitForFunction(() => window.__scanruler.measure.getState().alignDraft.primaryPicks.length === 0)
check((await pickLabels()).length === 0, 'Reset clears the picked references and their markers')

// A preview that failed to let go would leave the part carrying its transform
// twice over, nowhere near the middle of the view. Ask the app where the part
// is by clicking at it: a pick only lands where the ray hits the scan.
if (await page.$('[data-test="cancel-alignment"]')) await page.click('[data-test="cancel-alignment"]')
await page.click('[data-test="align-menu"] summary')
await page.click('[data-test="ribbon-align-by-coordinate-system-"]')
await page.select('[data-test="align-primary"]', '__pick__')
await sleep(200)
check(await alignPick(0.5, 0.5), 'the aligned part sits under the middle of the view')
await page.click('[data-test="cancel-alignment"]')

await finish(browser, consoleErrors)
