// SPDX-License-Identifier: AGPL-3.0-only
// 1.3.98: the scan as it was left is the project's. Hide part of a scan
// (Hide Selected), colour it (Auto colorize), save, reload, open the file:
// the same triangles are hidden, the scan wears the same colour, and the
// project just opened has nothing to save. Then the same with Isolate and
// Invert Hidden, a project that hides nothing, and a mask that is not the
// scan's.
//
// Prereqs: dev server running, Chrome installed.
//   APP_URL=http://localhost:5232/ node scripts/e2e-saved-display.mjs
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { writeBinarySTL } from 'meshstep'
import { check, click, downloadsTo, finish, launchApp, loadScan, repoFile, sleep } from './e2e-lib.mjs'
import { blockScan } from './e2e-fixtures.mjs'

const OUT = repoFile('e2e-out/saved-display')
rmSync(OUT, { recursive: true, force: true })
mkdirSync(OUT, { recursive: true })
const SCAN = join(OUT, 'block.stl')
writeFileSync(SCAN, Buffer.from(writeBinarySTL(blockScan(40, 30, 20, { at: [-20, -15] }))))

const { browser, page, consoleErrors } = await launchApp()
page.on('dialog', (d) => void d.accept())
await downloadsTo(page, OUT)
await loadScan(page, SCAN)

/** What the viewport draws of the scan and what the app holds about it. */
const state = () =>
  page.evaluate(() => {
    const k = window.__scanruler
    const scene = k.scene()
    const index = scene.scanGeometry().getIndex().array
    // The drawn triangles whatever their order: each a key, the keys sorted.
    const keys = []
    for (let t = 0; t + 2 < index.length; t += 3) keys.push(`${index[t]},${index[t + 1]},${index[t + 2]}`)
    keys.sort()
    let h = 2166136261
    for (const key of keys) for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619)
    const s = k.measure.getState()
    return {
      drawn: index.length / 3,
      print: h >>> 0,
      hiddenCount: k.shell.getState().hiddenTriangles,
      saved: s.scanHiddenTriangles ? { triangles: s.scanHiddenTriangles.triangles, hidden: s.scanHiddenTriangles.hidden } : null,
      tint: s.scanTint,
      sceneTint: scene.scanTintColor(),
      unsaved: document.querySelector('.topbar, header')?.textContent.includes('Unsaved changes') ?? null,
      showHiddenOff: document.querySelector('[data-test="ribbon-show-hidden"]')?.disabled ?? null,
    }
  })

/** Mark every vertex with x below `limit`, as a brush would. */
const markBelow = (limit) =>
  page.evaluate((limit) => {
    const scene = window.__scanruler.scene()
    const pos = scene.scanGeometry().getAttribute('position')
    const picked = []
    for (let v = 0; v < pos.count; v++) if (pos.getX(v) < limit) picked.push(v)
    scene.setPaintedVertices(Uint32Array.from(picked), '#3b82f6')
    scene.onPaintChange?.(picked.length)
    return picked.length
  }, limit)

const saveProject = async (name) => {
  for (const f of readdirSync(OUT)) if (f.endsWith('.scanruler')) rmSync(join(OUT, f))
  await click(page, '[data-test="save-project"]')
  let file = null
  for (let i = 0; i < 100 && !file; i++) {
    await sleep(200)
    file = readdirSync(OUT).find((f) => f.endsWith('.scanruler')) ?? null
  }
  if (!file) return null
  const kept = join(OUT, name)
  writeFileSync(kept, readFileSync(join(OUT, file)))
  rmSync(join(OUT, file))
  return kept
}

const manifestOf = (file) => JSON.parse(strFromU8(unzipSync(readFileSync(file))['project.json']))

const reopen = async (file) => {
  await page.reload({ waitUntil: 'networkidle0' })
  await page.waitForSelector('.panel')
  const input = await page.$('[data-test="project-input"]')
  await input.uploadFile(file)
  await page.waitForFunction(() => /Project opened/.test(document.querySelector('.strip')?.textContent ?? ''), { timeout: 120_000 })
  await sleep(900)
}

const ribbonTab = async (name) => {
  await page.evaluate((name) => {
    const tab = [...document.querySelectorAll('[role="tab"], .desktop-ribbon-tab, .ribbon-tab')].find((el) => el.textContent.trim() === name)
    tab?.click()
  }, name)
  await sleep(200)
}

// ---- a scan loaded: nothing hidden, the stage's own colour ---------------------------
const whole = await state()
console.log('whole:', JSON.stringify(whole))
check(whole.drawn > 1000 && whole.hiddenCount === 0 && whole.saved === null && whole.tint === null, `the scan opens whole, in the stage's own colour (${whole.drawn} triangles)`)

// ---- Hide Selected, Auto colorize ------------------------------------------------------
await ribbonTab('Scan Data')
const marked = await markBelow(-5)
check(marked > 0, `${marked} vertices marked`)
await click(page, '[data-test="ribbon-hide-selected"]:not([disabled])')
await sleep(300)
await click(page, '[data-test="ribbon-auto-colorize"]:not([disabled])')
await sleep(600)
const hid = await state()
console.log('hidden:', JSON.stringify(hid))
check(hid.drawn < whole.drawn && hid.hiddenCount === whole.drawn - hid.drawn, `Hide Selected puts ${hid.hiddenCount} triangles away`)
check(hid.saved?.triangles === whole.drawn && hid.saved?.hidden === hid.hiddenCount, 'the project’s own record of them follows the viewport')
check(JSON.stringify(hid.tint) === '[92,200,98]' && JSON.stringify(hid.sceneTint) === '[92,200,98]', 'Auto colorize is the project’s colour, and the scan wears it')
check(hid.unsaved === true, 'a hide and a colour are changes to save')

const first = await saveProject('hidden.scanruler')
check(first !== null, 'the project is written')
if (!first) await finish(browser, consoleErrors)
const m1 = manifestOf(first)
check(m1.scan.hiddenTriangles?.triangles === whole.drawn && m1.scan.hiddenTriangles?.hidden === hid.hiddenCount && typeof m1.scan.hiddenTriangles?.mask === 'string', `the file names ${m1.scan.hiddenTriangles?.hidden} of ${m1.scan.hiddenTriangles?.triangles} triangles hidden`)
check(JSON.stringify(m1.scan.scanTint) === '[92,200,98]', 'and the colour')

// ---- reload, open: as it was left -----------------------------------------------------------
await reopen(first)
await ribbonTab('Scan Data')
const back = await state()
console.log('reopened:', JSON.stringify(back))
check(back.drawn === hid.drawn && back.print === hid.print, 'reopened, the same triangles are drawn and the same hidden')
check(back.hiddenCount === hid.hiddenCount && back.showHiddenOff === false, 'the ribbon counts them, and Show Hidden is there to bring them back')
check(JSON.stringify(back.tint) === '[92,200,98]' && JSON.stringify(back.sceneTint) === '[92,200,98]', 'the scan wears its colour again')
check(back.unsaved === false, 'a project just opened has nothing to save')
await page.screenshot({ path: join(OUT, 'reopened.png') })

// ---- Show Hidden, Set Default Color: saved again, it opens whole ------------------------------
await click(page, '[data-test="ribbon-show-hidden"]:not([disabled])')
await click(page, '[data-test="ribbon-set-default-color"]:not([disabled])')
await sleep(600)
const shown = await state()
check(shown.drawn === whole.drawn && shown.print === whole.print && shown.hiddenCount === 0 && shown.saved === null, 'Show Hidden brings every triangle back, and the record goes')
check(shown.tint === null && shown.sceneTint === null && shown.unsaved === true, 'Set Default Color takes the colour off; both are changes to save')
const second = await saveProject('whole.scanruler')
const m2 = second ? manifestOf(second) : null
check(m2 !== null && !('hiddenTriangles' in m2.scan) && !('scanTint' in m2.scan), 'saved whole and plain, the file says nothing of either')

// ---- Isolate, then Invert Hidden ---------------------------------------------------------------
await markBelow(0)
await click(page, '[data-test="ribbon-isolate"]:not([disabled])')
await sleep(300)
const isolated = await state()
await click(page, '[data-test="ribbon-invert-hidden"]:not([disabled])')
await sleep(600)
const inverted = await state()
console.log('isolated:', JSON.stringify(isolated), 'inverted:', JSON.stringify(inverted))
check(isolated.drawn + inverted.drawn === whole.drawn && inverted.saved?.hidden === inverted.hiddenCount && inverted.hiddenCount === isolated.drawn, 'Isolate then Invert Hidden: the record is of what is hidden now')
const third = await saveProject('inverted.scanruler')
if (third) {
  await reopen(third)
  const again = await state()
  check(again.drawn === inverted.drawn && again.print === inverted.print && again.hiddenCount === inverted.hiddenCount && again.unsaved === false, 'reopened, the inverted hide is as it was left')

  // ---- a mask that is not this scan's: the scan opens whole ---------------------------------------
  const files = unzipSync(readFileSync(third))
  const m3 = JSON.parse(strFromU8(files['project.json']))
  m3.scan.hiddenTriangles = { ...m3.scan.hiddenTriangles, triangles: m3.scan.hiddenTriangles.triangles + 3 }
  const wrong = join(OUT, 'wrong-mask.scanruler')
  writeFileSync(wrong, Buffer.from(zipSync({ ...files, 'project.json': strToU8(JSON.stringify(m3)) })))
  await reopen(wrong)
  const other = await state()
  check(other.drawn === whole.drawn && other.hiddenCount === 0 && other.saved === null, 'a mask made on another scan is let go: the scan opens whole')
} else check(false, 'the inverted project is written')

await finish(browser, consoleErrors)
