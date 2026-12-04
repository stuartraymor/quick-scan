// SPDX-License-Identifier: AGPL-3.0-only
// 1.4.1: IGES files that place a part by subfigure, hold a hollow solid, or
// mark a face hidden, imported through File › Import CAD. The files are
// written by the unit test (no program at hand writes them):
//   IGES_FIXTURE_DIR=<dir> npx vitest run plugins/reverse/tests/reIgesSubfigures.test.ts
//   IGES_FIXTURE_DIR=<dir> APP_URL=http://localhost:5173 node plugins/reverse/scripts/e2e-iges-subfigures.mjs
// Without the directory the script writes them itself through vitest.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writeBinarySTL } from 'meshstep'
import { writeFileSync } from 'node:fs'
import { check, click, finish, launchApp, loadScan, repoFile, sleep } from '../../../scripts/e2e-lib.mjs'
import { blockScan } from '../../../scripts/e2e-fixtures.mjs'
import { openReverse } from './lib.mjs'

const dir = process.env.IGES_FIXTURE_DIR ?? mkdtempSync(join(tmpdir(), 'qs-iges-'))
if (!existsSync(join(dir, 'blocks.igs'))) {
  execFileSync(process.execPath, [repoFile('node_modules/vitest/vitest.mjs'), 'run', 'plugins/reverse/tests/reIgesSubfigures.test.ts'], { cwd: repoFile('.'), env: { ...process.env, IGES_FIXTURE_DIR: dir.split(String.fromCharCode(92)).join('/') }, stdio: 'ignore' })
}
check(existsSync(join(dir, 'blocks.igs')) && existsSync(join(dir, 'hollow.igs')) && existsSync(join(dir, 'hidden.igs')), 'the three IGES files are written')
const scan = join(dir, 'block.stl')
writeFileSync(scan, Buffer.from(writeBinarySTL(blockScan(40, 30, 20, { at: [-20, -15] }))))

const { browser, page, consoleErrors } = await launchApp({ width: 1600, height: 1000 })
await loadScan(page, scan)
await openReverse(page)

const bodies = () => page.evaluate(() => window.__re.store.getState().bodies.map((b) => ({ closed: b.closed, surface: !!b.surface, volume: b.volume, faces: b.faces, box: b.box })))
const status = () => page.$eval('.strip', (e) => e.textContent ?? '').catch(() => '')
async function importCad(name, expectBodies) {
  await (await page.$('[data-test=import-cad-input]')).uploadFile(join(dir, name))
  await page.waitForSelector('[data-test=import-editor]', { timeout: 30_000 })
  await page.waitForFunction(() => window.__re.store.getState().preview.status === 'ok', { timeout: 120_000 })
  const said = await status()
  await click(page, '[data-test=import-create]')
  await page.waitForFunction((n) => !window.__re.store.getState().building && window.__re.store.getState().bodies.length === n, { timeout: 120_000 }, expectBodies)
  await sleep(300)
  return said
}

// ---- a block defined once and placed three times, one at a scale ----
let said = await importCad('blocks.igs', 2)
let all = await bodies()
console.log('blocks:', JSON.stringify(all), '|', said)
check(all.length === 2 && all.every((b) => b.closed && Math.abs(b.volume - 6000) < 1e-3), `two copies come in, each a closed 6000 mm³ block (${all.map((b) => b.volume.toFixed(1))})`)
const spans = all.map((b) => [b.box.min[0], b.box.max[0], b.box.min[1], b.box.max[1]].map((v) => Math.round(v)).join(','))
check(spans.includes('100,110,0,20') && spans.includes('-20,0,200,210'), `each where its instance puts it, the second turned a quarter turn (${spans.join(' | ')})`)
check(/blocks\.igs: 2 solids read; 1 left out \(1 with a subfigure placed at a scale other than 1\)/.test(said), `the copy at a scale is left out and the note says so (“${said.trim().slice(0, 140)}”)`)

// ---- a block with a void ----
said = await importCad('hollow.igs', 3)
all = await bodies()
const hollow = all[2]
check(hollow.closed && Math.abs(hollow.volume - (6000 - 216)) < 1e-3, `the hollow block comes in hollow: ${hollow.volume.toFixed(1)} mm³ of 5784`)

// ---- a face hidden in the file ----
said = await importCad('hidden.igs', 5)
all = await bodies()
check(all.slice(3).every((b) => b.surface) && all.slice(3).map((b) => b.faces).join() === '1,1', 'the shown face and the hidden one both come in, a surface each')
check(/1 was hidden in the file \(blanked\) and is shown here/.test(said), `and the note says one was hidden (“${said.trim().slice(0, 140)}”)`)
await page.screenshot({ path: repoFile('e2e-out/iges-subfigures.png') })

await finish(browser, consoleErrors)
