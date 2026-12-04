// SPDX-License-Identifier: AGPL-3.0-only
// Save with work still open in a box, through the ribbon and real clicks,
// then the page reloaded and the saved file opened (the user's report,
// 1.3.70: lines, extrusions and planes "don't show up after I save").
//  - A sketch left open with lines in it: saved as it stands, the sketch
//    stays open, the session reads saved, and the reopened project has it.
//  - The Extrude box left open with its preview: the extrude is saved and
//    builds its body on reopening; the box stays open after the save.
//  - The Plane box with an offset typed in, OK not pressed: Save asks,
//    OK there makes the plane, and the reopened project has it.
//  - Everything finished: all of it comes back.
// The dev hooks only read state and map sketch coordinates to the screen.
//   APP_URL=http://localhost:5173 node plugins/reverse/scripts/e2e-save-open-work.mjs
import { writeFileSync } from 'node:fs'
import { check, click, fail, finish, launchApp, loadScan, shotPath, sleep } from '../../../scripts/e2e-lib.mjs'
import { notchedBlockScan } from '../../../scripts/e2e-fixtures.mjs'
import { openReverse, reverseHelpers } from './lib.mjs'

const state = (page) => page.evaluate(async () => {
  const { useStore } = await import('/src/state/store.ts')
  const s = useStore.getState()
  const re = window.__re?.store.getState()
  return {
    elements: s.elements.map((e) => e.name),
    features: (re?.features ?? []).map((f) => ({ kind: f.kind, name: f.name, entities: f.sketch?.entities?.length })),
    bodies: (re?.bodies ?? []).length,
    sketchOpen: !!re?.sketchDraft,
    sketchEntities: re?.sketchDraft?.sketch?.entities?.length ?? 0,
    extrudeOpen: !!re?.extrudeDraft,
    elementDraft: s.draft?.kind ?? null,
    saveStatus: document.querySelector('[data-test=project-save-status]')?.childNodes[0]?.textContent ?? '',
  }
})

async function saveAndReopen(page, tag) {
  await page.evaluate(() => {
    window.__saved = null
    const old = URL.createObjectURL
    URL.createObjectURL = (b) => { window.__saved = b; return old(b) }
    HTMLAnchorElement.prototype.click = function () {}
  })
  await page.waitForFunction(() => !document.querySelector('[data-test=save-project]')?.disabled, { timeout: 20000 })
  await page.click('[data-test=save-project]')
  await page.waitForFunction(() => window.__saved instanceof Blob, { timeout: 60000 })
  await sleep(900)
  const afterSave = await state(page)
  const bytes = await page.evaluate(async () => [...new Uint8Array(await window.__saved.arrayBuffer())])
  const file = shotPath(`save-open-work-${tag}.scanruler`)
  writeFileSync(file, Buffer.from(bytes))
  await page.reload({ waitUntil: 'networkidle0' })
  await (await page.$('[data-test=project-input]')).uploadFile(file)
  await page.waitForFunction(() => /Project opened/.test(document.body.innerText), { timeout: 120000 }).catch(() => {})
  await sleep(1500)
  await page.waitForFunction(() => { const s = window.__re?.store.getState(); return !s || (!s.building && s.preview?.status !== 'building' && s.kernelStatus === 'ready') }, { timeout: 180000 }).catch(() => {})
  await sleep(1500)
  return { afterSave, reopened: await state(page) }
}

async function scenario(name, build, verify) {
  const { browser, page, consoleErrors } = await launchApp({ width: 1500, height: 960, protocolTimeout: 600_000 })
  const dialogs = []
  page.on('dialog', (d) => { dialogs.push(d.message()); void d.accept() })
  const { re } = reverseHelpers(page)
  const at = (p) => re((q) => window.__re.sheet().sheetScreenPoint(q), p)
  const pointClick = async (p) => { const px = await at(p); await page.mouse.move(px.x, px.y); await sleep(60); await page.mouse.click(px.x, px.y); await sleep(150) }
  try {
    await loadScan(page, notchedBlockScan())
    await page.click('[data-test=support-card] .sc-x').catch(() => {})
    await build({ page, pointClick })
    const before = await state(page)
    const { afterSave, reopened } = await saveAndReopen(page, name)
    await page.screenshot({ path: shotPath(`save-open-work-${name}.png`) })
    console.log(`${name}: before ${JSON.stringify(before)}\n  after save ${JSON.stringify(afterSave)}\n  reopened ${JSON.stringify(reopened)}\n  dialogs ${JSON.stringify(dialogs)}`)
    verify({ before, afterSave, reopened, dialogs })
  } catch (e) {
    fail(`${name}: ${e.message.split(/\r?\n/)[0]}`)
  } finally {
    await finish(browser, consoleErrors)
  }
}

// ---- building blocks, through the ribbon ----------------------------------
async function constructPlane(page, keepOpen = false) {
  await click(page, '[data-test="ribbon-tab-construct"]')
  await click(page, '[data-test="ribbon-plane"]')
  await page.waitForSelector('[data-test="create-element"]', { visible: true })
  if (!keepOpen) { await sleep(300); await click(page, '[data-test="create-element"]'); await sleep(400) }
}
async function sketchWithLines({ page, pointClick }, close = true) {
  await openReverse(page)
  await click(page, '[data-test="ribbon-2d-sketch"]')
  await page.waitForSelector('[data-test=place-create]', { visible: true, timeout: 30000 })
  if (await page.$eval('[data-test=tool-inspector]', (el) => el.dataset.mode === 'floating').catch(() => false)) await click(page, '[data-test=toggle-inspector-dock]')
  await click(page, '[data-test=place-create]')
  await page.waitForSelector('[data-test=sketch-editor]'); await sleep(800)
  // A rectangle — four lines — and one line across it.
  await click(page, '[data-test=sketch-tool-rectangle]'); await pointClick([-8, -5]); await pointClick([8, 5])
  await click(page, '[data-test=sketch-tool-line]'); await pointClick([-6, 0]); await pointClick([6, 0])
  await click(page, '[data-test=sketch-tool-select]'); await sleep(300)
  if (close) { await click(page, '[data-test=sketch-finish]'); await sleep(1200) }
}
async function extrude(page, keepOpen = false) {
  await click(page, '[data-test="workspace-reverse"]').catch(() => {})
  await click(page, '[data-test="ribbon-extrude"]')
  await page.waitForSelector('[data-test=extrude-editor]', { visible: true, timeout: 30000 })
  await sleep(2500)
  if (!keepOpen) { await click(page, '[data-test=extrude-create]'); await sleep(2500) }
}

// finish() closes each scenario's browser; one pass/fail flag spans the run.
await scenario('sketch-open', async (ctx) => { await sketchWithLines(ctx, false) }, ({ before, afterSave, reopened, dialogs }) => {
  check(before.sketchOpen && before.sketchEntities === 5, `five lines drawn in the open sketch (${before.sketchEntities})`)
  check(dialogs.length === 0, 'an open sketch saves without a question')
  check(afterSave.sketchOpen && afterSave.sketchEntities === 5, 'the sketch is still open after the save, its lines in it')
  check(afterSave.saveStatus === 'Downloaded, not confirmed saved', `the session reads downloaded (not unsaved) with the sketch still open ("${afterSave.saveStatus}")`)
  check(reopened.features.length === 1 && reopened.features[0].kind === 'sketch' && reopened.features[0].entities === 5, `the reopened project has the sketch with its five lines (${JSON.stringify(reopened.features)})`)
})
await scenario('extrude-open', async (ctx) => { await sketchWithLines(ctx); await extrude(ctx.page, true) }, ({ before, afterSave, reopened, dialogs }) => {
  check(before.extrudeOpen && before.features.length === 1, 'the Extrude box is open on the finished sketch')
  check(dialogs.length === 0, 'an open extrude saves without a question')
  check(afterSave.extrudeOpen, 'the Extrude box is still open after the save')
  check(reopened.features.map((f) => f.kind).join() === 'sketch,extrude', `the reopened project has the sketch and the extrude (${reopened.features.map((f) => f.name).join(', ')})`)
  check(reopened.bodies === 1, `the extrude builds its body on reopening (${reopened.bodies})`)
})
await scenario('plane-typed-open', async ({ page }) => {
  await constructPlane(page, true)
  const box = await page.$('input[aria-label="Offset from origin"]')
  await box.click({ clickCount: 3 }); await box.type('7'); await page.keyboard.press('Tab'); await sleep(500)
}, ({ before, reopened, dialogs }) => {
  check(before.elementDraft === 'plane' && before.elements.length === 0, 'the Plane box is open with an offset typed, no plane made')
  check(dialogs.length === 1 && /the new plane/.test(dialogs[0]) && /OK finishes it/.test(dialogs[0]), `Save names the open plane and offers to finish it (${JSON.stringify(dialogs[0] ?? '')})`)
  check(reopened.elements.includes('Plane(1)'), `OK there made the plane and the reopened project has it (${reopened.elements.join(', ')})`)
})
await scenario('finished', async (ctx) => { await constructPlane(ctx.page); await sketchWithLines(ctx); await extrude(ctx.page) }, ({ before, reopened, dialogs }) => {
  check(dialogs.length === 0, 'nothing open, nothing asked')
  check(JSON.stringify(reopened.elements) === JSON.stringify(before.elements), `the elements come back (${reopened.elements.join(', ')})`)
  check(JSON.stringify(reopened.features) === JSON.stringify(before.features), `the features come back (${reopened.features.map((f) => f.name).join(', ')})`)
  check(reopened.bodies === before.bodies && reopened.bodies === 1, 'the body comes back')
})
