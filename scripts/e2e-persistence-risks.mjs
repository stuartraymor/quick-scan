// SPDX-License-Identifier: AGPL-3.0-only
// Audit roadmap 13 (1.3.74), in the browser:
//  - a scan opened over work not saved asks first; Cancel keeps everything,
//    and once the work is saved it opens without asking;
//  - a project that fails after it has begun to replace the session puts the
//    session back, saying what failed and what was done.
// (Checkpoints cleared by Save and by a restore: e2e-recovery. Checkpoints
// carried over an update: tests/desktop-startup.test.cjs and the installed
// check.)
//
//   APP_URL=http://localhost:5173 node scripts/e2e-persistence-risks.mjs
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { awaitDownload, canvasRect, check, click, downloadsTo, fail, finish, fitBall, launchApp, loadScan, shotPath, sleep } from './e2e-lib.mjs'
import { ballPairScan } from './e2e-fixtures.mjs'

const dir = mkdtempSync(join(tmpdir(), 'qs-persistence-'))
const { browser, page, consoleErrors } = await launchApp()
await downloadsTo(page, dir)
let answer = false
const asked = []
page.on('dialog', async (d) => { asked.push(d.message()); if (answer) await d.accept(); else await d.dismiss() })
const state = () => page.evaluate(() => { const s = window.__scanruler.measure.getState(); return { fileName: s.fileName, elements: s.elements.length, projectName: s.projectName, status: s.statusText, error: s.errorText, busy: s.busy } })
const saveStatus = () => page.$eval('[data-test="project-save-status"]', (el) => el.textContent)
const upload = async (path) => {
  const input = await page.$('input[type=file]')
  await input.uploadFile(path)
  await sleep(2500)
  await page.waitForFunction(() => !window.__scanruler.measure.getState().busy, { timeout: 60_000 })
}
const drop = (name, bytes) => page.evaluate((n, b) => {
  const dataTransfer = new DataTransfer()
  dataTransfer.items.add(new File([new Uint8Array(b)], n))
  window.dispatchEvent(new DragEvent('drop', { dataTransfer, bubbles: true, cancelable: true }))
}, name, [...bytes])

try {
  const first = ballPairScan({ distance: 148.64 })
  const other = ballPairScan({ distance: 120 })
  await loadScan(page, first)
  await page.evaluate(() => document.querySelector('[data-test=support-card] button')?.click())
  const rect = await canvasRect(page)
  check(!!(await fitBall(page, rect, false, 1)), 'a ball fitted: work not saved')
  await click(page, '[data-test="extract-close"]').catch(() => {})
  await sleep(300)
  const firstName = (await state()).fileName

  // ---- a scan over work not saved asks ----------------------------------------
  answer = false
  await upload(other)
  check(asked.some((m) => /Opening a scan replaces the measurements in this session, which are not saved/.test(m)), `opening another scan asks first: "${asked.at(-1)}"`)
  let s = await state()
  check(s.fileName === firstName && s.elements === 1, 'Cancel keeps the scan and the ball')
  check(/not opened — the session is as it was/.test(s.status), `and says so: "${s.status}"`)

  // ---- saved, it opens without asking ------------------------------------------
  await click(page, '[data-test="save-project"]')
  const saved = await awaitDownload(dir, '.scanruler')
  // 1.3.95: a browser download is not marked saved (out of sight), but it
  // is not asked about again either.
  await page.waitForFunction(() => document.querySelector('[data-test="project-save-status"]')?.textContent.includes('Downloaded, not confirmed saved'))
  check(!!saved, `Save Project wrote ${saved}`)
  asked.length = 0
  await upload(other)
  s = await state()
  check(asked.length === 0 && s.elements === 0 && !s.busy, `with the work downloaded, the scan opens without asking (${s.fileName}, ${s.elements} elements)`)

  // ---- a project that fails part-way puts the session back ----------------------
  // A section of the project that cannot be restored stands in for one whose
  // member turns out bad after the models are in place (a mesh edit that does
  // not fit the scan, say).
  await page.evaluate(async () => {
    const { registerProjectSection } = await import('/src/app/projectSections.ts')
    window.__breakPart = { fail: true }
    registerProjectSection({
      key: 'e2e-persistence',
      collect: () => window.__breakPart,
      prepare: () => () => {},
      restore: async (value) => { if (value.fail) throw new Error('The e2e section could not be restored.') },
    })
  })
  for (const f of readdirSync(dir)) rmSync(join(dir, f))
  await click(page, '[data-test="save-project"]')
  const brokenName = await awaitDownload(dir, '.scanruler')
  const broken = readFileSync(join(dir, brokenName))
  await page.evaluate(() => { window.__breakPart = undefined })
  // The session before: the other scan, a ball on it and a name, not saved.
  check(!!(await fitBall(page, await canvasRect(page), false, 1)), 'a ball fitted on the other scan')
  await click(page, '[data-test="extract-close"]').catch(() => {})
  await sleep(300)
  await page.evaluate(() => window.__scanruler.measure.setState({ projectName: 'Before the failed open' }))
  await page.waitForFunction(() => document.querySelector('[data-test="project-save-status"]')?.textContent.includes('Unsaved changes'))
  const before = await state()
  answer = true
  asked.length = 0
  await drop('broken.scanruler', broken)
  await sleep(1500)
  await page.waitForFunction(() => !window.__scanruler.measure.getState().busy, { timeout: 60_000 })
  await sleep(800)
  s = await state()
  check(asked.some((m) => /Opening a project replaces the measurements in this session, which are not saved/.test(m)), 'opening the project over work not saved asks first')
  check(/could not be restored/.test(s.error ?? ''), `the failure stays on the error line: "${s.error}"`)
  check(/broken\.scanruler could not be opened\. The session as it was before is back\./.test(s.status), `the status says what was done: "${s.status}"`)
  check(s.fileName === before.fileName && s.projectName === before.projectName && s.elements === before.elements, `the session is back: ${s.fileName}, "${s.projectName}", ${s.elements} element(s)`)
  check((await saveStatus()).includes('Unsaved changes'), 'still not saved, as it was')
  await page.screenshot({ path: shotPath('persistence-put-back.png') })
} catch (error) {
  fail(error.stack ?? String(error))
}
rmSync(dir, { recursive: true, force: true })
await finish(browser, consoleErrors)
