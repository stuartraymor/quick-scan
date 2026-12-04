// SPDX-License-Identifier: AGPL-3.0-only
// Each project given (a QUICKSURFACE .qsf or a Quick Scan .scanruler) opened
// through Open, and its model written through File › Export Model in every
// type the window lists, and its scan through Export Scan Data — the files
// kept, to be held against the reference application's files of the same
// project (1.3.96 exchange study). A tool for that study, not a CI check.
//
//   APP_URL=http://localhost:5199/ OUT=<folder> node plugins/reverse/scripts/e2e-exchange-qsf.mjs name=<file> [name=<file> …]
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { awaitDownload, click, downloadsTo, launchApp, shotPath, sleep } from '../../../scripts/e2e-lib.mjs'
import { openReverse } from './lib.mjs'

const jobs = process.argv.slice(2).map((a) => { const i = a.indexOf('='); return { name: a.slice(0, i), file: a.slice(i + 1) } })
const OUT = process.env.OUT ?? shotPath('exchange-qsf')
mkdirSync(OUT, { recursive: true })
const dl = mkdtempSync(join(tmpdir(), 'qs-exchange-'))
const empty = () => { for (const f of readdirSync(dl)) rmSync(join(dl, f)) }

const { browser, page } = await launchApp({ width: 1600, height: 1000, protocolTimeout: 1_800_000 })
page.on('dialog', (d) => void d.accept())
await downloadsTo(page, dl)

async function settle() {
  let last = -1
  for (let quiet = 0; quiet < 4;) {
    await page.waitForFunction(() => {
      const re = window.__re?.store?.getState?.()
      if (!re) return false
      if (re.features.length === 0 && re.rolledBack.length === 0) return true
      if ([...re.features, ...re.rolledBack].every((f) => f.kind === 'sketch') && re.kernelStatus === 'idle') return true
      return re.kernelStatus === 'ready' && !re.building && (re.bodiesVersion > 0 || !!re.buildError)
    }, { timeout: 900_000, polling: 500 })
    const v = await page.evaluate(() => window.__re.store.getState().bodiesVersion)
    quiet = v === last ? quiet + 1 : 0
    last = v
    await sleep(500)
  }
}

const status = () => page.$eval('.strip', (e) => e.textContent ?? '').catch(() => '')

async function exportAs(format, ext) {
  empty()
  await click(page, '[data-app-menu-button]')
  await click(page, '[data-test="menu-export-model"]:not([disabled])')
  await page.waitForSelector('[data-test="export-model-dialog"]', { timeout: 10_000 })
  await page.select('[data-test="export-model-type"]', format)
  if (await page.$eval('[data-test="export-model-map"]', (i) => i.checked)) await click(page, '[data-test="export-model-map"]')
  const t0 = Date.now()
  await click(page, '[data-test="export-model-save"]:not([disabled])')
  if (format === 'stl') await click(page, '[data-test="export-model-tolerance-ok"]:not([disabled])')
  for (let i = 0; i < 6000; i++) {
    await sleep(100)
    if (await page.$('[data-test="export-model-notice"]')) {
      const message = await page.$eval('[data-test="export-model-message"]', (e) => e.textContent)
      await click(page, '[data-test="export-model-ok"]')
      await sleep(150)
      return { format, written: false, message }
    }
    if (!(await page.$('[data-test="export-model-dialog"]')) && !(await page.$('[data-test="export-model-tolerance"]')) && !(await page.$('[data-test="export-model-working"]'))) break
  }
  const file = await awaitDownload(dl, ext)
  return { format, written: !!file, file, ms: Date.now() - t0, status: (await status()).replace(/\s+/g, ' ').slice(0, 200) }
}

async function scanAs(format, ext) {
  empty()
  await click(page, '[data-app-menu-button]')
  const item = await page.$('[data-test="menu-export-scan"]:not([disabled])')
  if (!item) { await page.keyboard.press('Escape'); return { format: `scan-${format}`, written: false, message: 'no scan to export' } }
  await item.click()
  const t0 = Date.now()
  await click(page, `[data-test="menu-export-scan-${format}"]`)
  const file = await awaitDownload(dl, ext)
  return { format: `scan-${format}`, written: !!file, file, ms: Date.now() - t0 }
}

const report = []
for (const job of jobs) {
  const row = { name: job.name, file: job.file, exports: [] }
  report.push(row)
  try {
    await page.goto(page.url(), { waitUntil: 'networkidle0' })
    await page.waitForSelector('.panel')
    const t0 = Date.now()
    await (await page.$('[data-test=project-input]')).uploadFile(job.file)
    // A project Quick Scan refuses (a QUICKSURFACE file with no scan, say) says so on the status line.
    const opened = await page.waitForFunction(() => (window.__scanruler.measure.getState().vertexCount ?? 0) > 0 || (window.__re?.store?.getState?.().features.length ?? 0) > 0, { timeout: Number(process.env.OPEN_MS ?? 120_000) }).then(() => true, () => false)
    if (!opened) throw new Error(`did not open: ${(await status()).replace(/\s+/g, ' ').slice(0, 400)}`)
    await settle()
    await openReverse(page)
    await settle()
    row.openSeconds = (Date.now() - t0) / 1000
    row.state = await page.evaluate(() => {
      const re = window.__re.store.getState()
      const m = window.__scanruler.measure.getState()
      return {
        scan: { vertices: m.vertexCount, triangles: m.triangleCount },
        elements: m.elements.map((e) => ({ name: e.name, kind: e.kind, visible: e.visible, fitted: !!e.fit })),
        features: re.features.map((f) => `${f.kind}:${f.name}`),
        bodies: re.bodies.map((b) => ({ name: b.name, visible: b.visible, closed: b.closed, surface: !!b.surface, faces: b.faces, volume: b.volume })),
        buildError: re.buildError ?? null,
      }
    })
    const dir = join(OUT, job.name)
    mkdirSync(dir, { recursive: true })
    await page.screenshot({ path: join(dir, 'screen.png') })
    const keep = (r, to) => { if (r.written) { copyFileSync(join(dl, r.file), join(dir, to)); r.bytes = statSync(join(dir, to)).size; r.kept = to }; row.exports.push(r); console.log(`${job.name.padEnd(20)} ${String(r.format).padEnd(12)} ${r.written ? `${String(r.bytes).padStart(9)} bytes ${String(r.ms).padStart(6)} ms` : `— ${r.message ?? 'nothing written'}`}`) }
    keep(await exportAs('step-ap214', '.stp'), `${job.name}-qsf-ap214.stp`)
    keep(await exportAs('step-ap203', '.stp'), `${job.name}-qsf-ap203.stp`)
    keep(await exportAs('step-ap242', '.stp'), `${job.name}-qsf-ap242.stp`)
    keep(await exportAs('iges', '.iges'), `${job.name}-qsf.iges`)
    keep(await exportAs('igs', '.igs'), `${job.name}-qsf.igs`)
    keep(await exportAs('stl', '.stl'), `${job.name}-qsf-model.stl`)
    keep(await exportAs('dxf', '.dxf'), `${job.name}-qsf.dxf`)
    keep(await exportAs('obj', '.obj'), `${job.name}-qsf-quads.obj`)
    keep(await exportAs('asc', '.asc'), `${job.name}-qsf.asc`)
    keep(await scanAs('stl', '.stl'), `${job.name}-qsf-scan.stl`)
    keep(await scanAs('ply', '.ply'), `${job.name}-qsf-scan.ply`)
    keep(await scanAs('obj', '.obj'), `${job.name}-qsf-scan.obj`)
  } catch (e) {
    row.error = String(e?.message ?? e)
    console.log(`${job.name}: FAILED — ${row.error}`)
    await page.screenshot({ path: join(OUT, `${job.name}-error.png`) }).catch(() => {})
  }
  writeFileSync(join(OUT, 'report.json'), JSON.stringify(report, null, 1))
}
await browser.close()
console.log('DONE')
