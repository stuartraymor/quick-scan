// SPDX-License-Identifier: AGPL-3.0-only
// The fitted elements as STEP and the scan as a point cloud, through the
// ribbon's Export Model › Export ▾ and the app menu (audit roadmap 15, 1.3.72).
// Before, both exports were keys in the measuring panel alone, which closes
// with Extract primitives. Each route is clicked as a user would, and what
// lands on disk is read back: the form or format the route names is the one
// written, and is remembered for the next.
//
//   APP_URL=http://localhost:5173 node scripts/e2e-export-routes.mjs
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { awaitDownload, canvasRect, check, click, downloadsTo, finish, fitBall, launchApp, loadScan, shotPath, sleep } from './e2e-lib.mjs'
import { ballPairScan } from './e2e-fixtures.mjs'

const dir = mkdtempSync(join(tmpdir(), 'qs-export-routes-'))
const empty = () => { for (const f of readdirSync(dir)) rmSync(join(dir, f)) }
const { browser, page, consoleErrors } = await launchApp()
await downloadsTo(page, dir)
await loadScan(page, ballPairScan({ distance: 148.64 }))

const keyState = (test) => page.$eval(`[data-test="${test}"]`, (b) => ({ disabled: b.disabled, title: b.title }))
const openMore = async () => {
  await page.$eval('[data-test="export-menu"]', (d) => { d.open = true })
  await sleep(150)
}
const viaMore = async (test, ext) => {
  empty()
  await openMore()
  await click(page, `[data-test="${test}"]:not([disabled])`)
  const name = await awaitDownload(dir, ext)
  return name ? { name, text: readFileSync(join(dir, name), 'latin1') } : null
}
const viaMenu = async (test, ext) => {
  empty()
  await click(page, '[data-app-menu-button]')
  await click(page, `[data-test="${test}"]:not([disabled])`)
  const name = await awaitDownload(dir, ext)
  return name ? { name, text: readFileSync(join(dir, name), 'latin1') } : null
}
const menuLabel = async (test) => {
  await click(page, '[data-app-menu-button]')
  const label = await page.$eval(`[data-test="${test}"]`, (b) => ({ text: b.textContent.trim(), disabled: b.disabled }))
  await page.keyboard.press('Escape')
  await sleep(150)
  return label
}

// ---- nothing fitted yet ----------------------------------------------------
check(await page.$('[data-test="export-menu"]') !== null, 'Export Model › Export ▾ is on the Main ribbon')
for (const k of ['ribbon-elements-as-step-solids-and-faces', 'ribbon-elements-as-step-construction-surfaces']) {
  const s = await keyState(k)
  check(s.disabled && /nothing to write yet/.test(s.title), `${k} stands down, saying why, with nothing fitted`)
}
for (const k of ['ribbon-scan-as-point-cloud-ply', 'ribbon-scan-as-point-cloud-xyz']) check(!(await keyState(k)).disabled, `${k} is live with a scan open`)
check((await menuLabel('menu-export-elements')).disabled, 'the app menu’s Export Elements stands down with nothing fitted')

// ---- two balls fitted --------------------------------------------------------
const rect = await canvasRect(page)
check(!!(await fitBall(page, rect, false, 1)) && !!(await fitBall(page, rect, true, 2)), 'both balls fitted')
// Extract primitives has closed the measuring panel, where the only export keys were.
const panelKey = await page.$eval('[data-test="export-step"]', (b) => { const r = b.getBoundingClientRect(); return r.width * r.height }).catch(() => 0)
console.log(`  (the measuring panel's Export STEP measures ${panelKey} px² here)`)

const surfaces = await viaMore('ribbon-elements-as-step-construction-surfaces', '.step')
check(surfaces !== null, 'Export ▾ › Elements as STEP: construction surfaces downloads a STEP file')
check(/^ISO-10303-21;/.test(surfaces?.text ?? '') && (surfaces?.text.match(/SPHERICAL_SURFACE\(/g) ?? []).length === 2, 'it holds both spheres')
check(!/MANIFOLD_SOLID_BREP/.test(surfaces?.text ?? ''), 'as construction surfaces: no solid bodies')

const solids = await viaMore('ribbon-elements-as-step-solids-and-faces', '.step')
check(solids !== null && /MANIFOLD_SOLID_BREP/.test(solids.text) && (solids.text.match(/SPHERICAL_SURFACE\(/g) ?? []).length === 2, 'Export ▾ › Elements as STEP: solids and faces writes the spheres as solid bodies')

check((await menuLabel('menu-export-elements')).text === 'Export Elements (solids) ...', 'the app menu names the form chosen last on the ribbon')
const fromMenu = await viaMenu('menu-export-elements', '.step')
check(fromMenu !== null && /MANIFOLD_SOLID_BREP/.test(fromMenu.text), 'the app menu’s Export Elements writes that form')

// ---- the scan as a point cloud ---------------------------------------------
const xyz = await viaMore('ribbon-scan-as-point-cloud-xyz', '.xyz')
const lines = (xyz?.text ?? '').trim().split(/\r?\n/)
check(xyz !== null && lines.length > 1000 && lines.every((l) => l.trim().split(/\s+/).length === 6), `Export ▾ › Scan as point cloud: XYZ writes x y z nx ny nz text (${lines.length} points)`)
check((await menuLabel('menu-export-cloud')).text === 'Export Point Cloud (XYZ) ...', 'the app menu names the format chosen last')
const ply = await viaMore('ribbon-scan-as-point-cloud-ply', '.ply')
const plyCount = Number(ply?.text.match(/element vertex (\d+)/)?.[1] ?? NaN)
check(ply !== null && /^ply\nformat binary_little_endian/.test(ply.text) && plyCount === lines.length, `Export ▾ › Scan as point cloud: PLY writes a binary PLY with the same ${plyCount} points`)
const plyMenu = await viaMenu('menu-export-cloud', '.ply')
check(plyMenu !== null, 'the app menu’s Export Point Cloud writes the PLY chosen last')

// ---- an opened project names its exports after its file (1.3.74) ------------
// Unnamed, a project's exports went by the scan inside it (ball-pair.step)
// whatever the file was called; now by the file, as QUICKSURFACE names them.
empty()
await click(page, '[data-test="save-project"]')
const savedAs = await awaitDownload(dir, '.scanruler')
await page.waitForFunction(() => document.querySelector('[data-test="project-save-status"]')?.textContent.includes('Downloaded, not confirmed saved'))
const projectBytes = readFileSync(join(dir, savedAs))
await page.evaluate((b) => {
  const dataTransfer = new DataTransfer()
  dataTransfer.items.add(new File([new Uint8Array(b)], 'check-elements.scanruler'))
  window.dispatchEvent(new DragEvent('drop', { dataTransfer, bubbles: true, cancelable: true }))
}, [...projectBytes])
await page.waitForFunction(() => /Project opened — check-elements\.scanruler/.test(document.querySelector('.msg.grow')?.textContent ?? ''), { timeout: 60_000 })
const byFile = await viaMore('ribbon-elements-as-step-solids-and-faces', '.step')
check(byFile?.name === 'check-elements-elements.step', `an opened project's STEP is named after its file: ${byFile?.name} (was ${savedAs.replace(/\.scanruler$/, '-elements.step')})`)
const cloudByFile = await viaMore('ribbon-scan-as-point-cloud-ply', '.ply')
check(cloudByFile?.name === 'check-elements-export.ply', `and so is its point cloud: ${cloudByFile?.name}`)

await openMore()
await page.screenshot({ path: shotPath('export-routes-more.png') })
await page.$eval('[data-test="export-menu"]', (d) => { d.open = false })
rmSync(dir, { recursive: true, force: true })
await finish(browser, consoleErrors)
