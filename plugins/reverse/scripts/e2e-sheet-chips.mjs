// SPDX-License-Identifier: AGPL-3.0-only
// End-to-end test of what a face's chips offer on a sheet (1.3.66): a
// click on a solid block's face offers Shell, Delete faces, Hole and the
// rest; a click on a sheet's face — an L drawn as a sketch sheet — offers
// only what builds on a sheet (Sketch, Extrude, Mirror, Move…), not the
// commands the build refuses with "This operation requires a solid".
//
// Prereqs: dev server running (npm run dev), Chrome installed.
//   node plugins/reverse/scripts/e2e-sheet-chips.mjs
// Env: CHROME (chrome.exe path), APP_URL, SHOT_DIR.
import { check, finish, launchApp, shotPath, sleep } from '../../../scripts/e2e-lib.mjs'
import { openReverse, reverseHelpers } from './lib.mjs'

const { browser, page, consoleErrors } = await launchApp({ width: 1600, height: 1000, protocolTimeout: 600_000 })
const { re, built, screen } = reverseHelpers(page)

await openReverse(page)

// A 40 × 20 × 10 block, and beside it an L of two lines made a sheet 10 high.
await re(() => {
  const s = () => window.__re.store.getState()
  const xy = { origin: [0, 0, 0], normal: [0, 0, 1], basisU: [1, 0, 0], basisV: [0, 1, 0] }
  s().startSketch({ kind: 'world', axis: 'z', offset: 0 }, xy)
  s().setSketchTool('rectangle')
  s().sketchClick([0, 0], 0.01, false, { off: true })
  s().sketchClick([40, 20], 0.01, false, { off: true })
  const id = s().commitSketch()
  s().startExtrude(id)
  if (s().extrudeDraft.regions.length === 0) s().pickAllDraftRegions()
  s().setExtrude({ extent: { kind: 'distance', from: 0, to: 10 } })
  s().commitExtrude()
  s().startSketch({ kind: 'world', axis: 'z', offset: 0 }, xy)
  s().setSketchTool('line')
  s().sketchClick([60, 0], 0.01, false, { off: true })
  s().sketchClick([60, 20], 0.01, false, { off: true })
  s().sketchClick([80, 20], 0.01, false, { off: true })
  s().commitSketch()
  s().startFeature('sheet')
  s().setFeatureDraft({ from: 0, to: 10 })
  s().commitFeature()
})
await built()
await re(() => window.__re.scene().frameAll())
await sleep(800)

const bodies = await re(() => window.__re.store.getState().bodies.map((b) => ({ id: b.id, name: b.name, surface: !!b.surface })))
check(bodies.length === 2 && bodies.filter((b) => b.surface).length === 1, `a solid and a sheet are built (${JSON.stringify(bodies)})`)

const chipsAt = async (p) => {
  await re(() => window.__re.store.getState().setSelection(null))
  const [x, y] = await screen(p)
  await page.mouse.click(x, y)
  await sleep(300)
  const sel = await re(() => { const s = window.__re.store.getState().selection; return s && { kind: s.kind, body: s.bodyId } })
  const keys = await page.$$eval('[data-test=context-chips] button', (bs) => bs.map((b) => (b.getAttribute('data-test') ?? '').replace(/^chip-/, '')))
  return { sel, keys }
}
const SOLID_ONLY = ['move-face', 'snap', 'shell', 'hole', 'thread', 'draft']

// The block's top face.
const solid = await chipsAt([20, 10, 10])
check(solid.sel?.kind === 'bodyFace' && !bodies.find((b) => b.id === solid.sel.body)?.surface, `a click on the block takes a face of the solid (${JSON.stringify(solid.sel)})`)
check(['shell', 'delete-face', 'move-face', 'draft'].every((k) => solid.keys.includes(k)), `the solid's face offers Shell, Delete faces, Move faces and Draft (${solid.keys.join(', ')})`)
await page.screenshot({ path: shotPath('sheet-chips-solid.png') })

// The sheet's long wall, half way up.
const sheet = await chipsAt([60, 10, 5])
check(sheet.sel?.kind === 'bodyFace' && !!bodies.find((b) => b.id === sheet.sel.body)?.surface, `a click on the L takes a face of the sheet (${JSON.stringify(sheet.sel)})`)
check(sheet.keys.length > 0 && SOLID_ONLY.every((k) => !sheet.keys.includes(k)), `the sheet's face offers none of what needs a solid (${sheet.keys.join(', ')})`)
check(['sketch-here', 'extrude-face', 'mirror', 'move-body'].every((k) => sheet.keys.includes(k)), `and still offers Sketch, Extrude, Mirror and Move (${sheet.keys.join(', ')})`)
await page.screenshot({ path: shotPath('sheet-chips-sheet.png') })

// ---- 1.4.0: Delete face on the sheet takes the face off and leaves the rest --------------
check(sheet.keys.includes('delete-face'), 'the sheet’s face offers Delete face')
const sheetId = sheet.sel.body
const facesOf = (id) => re((id) => window.__re.store.getState().bodies.find((b) => b.id === id)?.faces ?? null, id)
check((await facesOf(sheetId)) === 2, 'the L is two faces')
await page.click('[data-test=chip-delete-face]')
await page.waitForSelector('[data-test=delete-face-editor]')
const box = await page.evaluate(() => ({ hint: document.querySelector('[data-test=delete-face-hint]')?.textContent ?? '', picked: document.querySelector('[data-test=delete-face-faces]')?.textContent ?? '' }))
check(/On a surface the faces are taken off and the rest stays/.test(box.hint) && /1 face picked/.test(box.picked), `the box says what Delete face does on a surface, one face picked (${box.picked})`)
await page.click('[data-test=delete-face-create]:not([disabled])')
await page.waitForFunction(() => !window.__re.store.getState().featureDraft && !window.__re.store.getState().building, { timeout: 60_000 })
await sleep(500)
const after = await re(() => { const s = window.__re.store.getState(); return { bodies: s.bodies.map((b) => ({ id: b.id, surface: !!b.surface, faces: b.faces })), last: s.features.at(-1)?.kind, failed: Object.values(s.featureStatus ?? {}).filter((r) => r?.status === 'failed').length } })
console.log('after Delete face:', JSON.stringify(after))
const left = after.bodies.find((b) => b.surface)
check(after.last === 'deleteFace' && left?.faces === 1 && after.bodies.length === 2, 'built: the sheet is the one face left, still a surface, the solid untouched')
await page.screenshot({ path: shotPath('sheet-chips-deleted.png') })

// ---- Shell opened on a surface says at once that it needs a solid ------------------------
await re((id) => window.__re.store.getState().startFeature('shell', { body: id, faces: [] }), left.id)
await page.waitForSelector('[data-test=shell-editor]')
const shell = await page.evaluate(() => ({ note: document.querySelector('[data-test=needs-solid]')?.textContent ?? '', create: document.querySelector('[data-test=shell-create]')?.disabled ?? null }))
check(/is a surface, and Shell works on a solid\. Thicken/.test(shell.note) && shell.create === true, `Shell on the surface: "${shell.note.trim()}", and Create is off`)
// The solid picked instead: the note goes and Create is there.
await page.select('[data-test=shell-body]', String(after.bodies.find((b) => !b.surface).id))
await sleep(300)
const onSolid = await page.evaluate(() => ({ note: document.querySelector('[data-test=needs-solid]') !== null, create: document.querySelector('[data-test=shell-create]')?.disabled ?? null }))
check(!onSolid.note && onSolid.create === false, 'with the solid picked the note goes and Create is on')
await re(() => window.__re.store.getState().cancelFeature())

// ---- Suppress from the History tree's own menu -------------------------------------------------
const del = await re(() => window.__re.store.getState().features.at(-1).id)
const row = await page.$(`[data-test=explorer-history-row-${del}]`)
if (row) {
  await row.click({ button: 'right' })
  await page.waitForSelector('[data-test=explorer-feature-suppress]')
  check((await page.$eval('[data-test=explorer-feature-suppress]', (b) => b.textContent)).includes('Suppress'), 'the History tree’s menu offers Suppress')
  await page.click('[data-test=explorer-feature-suppress]')
  await page.waitForFunction((id) => window.__re.store.getState().features.find((f) => f.id === id)?.suppressed === true && !window.__re.store.getState().building, { timeout: 60_000 }, del)
  await sleep(400)
  check((await facesOf(left.id)) === 2 || (await re(() => window.__re.store.getState().bodies.find((b) => b.surface)?.faces)) === 2, 'suppressed, the sheet has both faces again')
  await (await page.$(`[data-test=explorer-history-row-${del}]`)).click({ button: 'right' })
  await page.waitForSelector('[data-test=explorer-feature-suppress]')
  check((await page.$eval('[data-test=explorer-feature-suppress]', (b) => b.textContent)).includes('Build Again'), 'and then offers Build Again')
  await page.click('[data-test=explorer-feature-suppress]')
  await page.waitForFunction((id) => !window.__re.store.getState().features.find((f) => f.id === id)?.suppressed && !window.__re.store.getState().building, { timeout: 60_000 }, del)
  await sleep(400)
  check((await re(() => window.__re.store.getState().bodies.find((b) => b.surface)?.faces)) === 1, 'built again, the face is off again')
} else check(false, `the History tree has a row for the Delete face (explorer-history-row-${del})`)

// ---- the ribbon's Shell opens at the Thickness map's wall, as the panel's does (1.4.2) ----
await page.evaluate(async () => {
  const { useThickness } = await import('/src/state/thicknessStore.ts')
  const { thicknessStats } = await import('/src/core/thickness/thickness.ts')
  // A map's reading as the measurement leaves it: every point 2.337 mm thick.
  useThickness.setState({ status: 'ready', stats: thicknessStats(new Float32Array(64).fill(2.337), 1) })
})
await page.click('[data-test=tab-cad]').catch(() => {})
const shellKey = await page.$('[data-test=ribbon-shell]')
if (shellKey) {
  await shellKey.click()
  await page.waitForSelector('[data-test=shell-editor]')
  const wall = await re(() => { const d = window.__re.store.getState().featureDraft; return d && { thickness: d.thickness, from: d.thicknessFrom } })
  check(wall?.from === 'map' && Math.abs(wall.thickness - 2.35) < 1e-9, `the ribbon’s Shell opens at the map’s mean to the twentieth: ${JSON.stringify(wall)}`)
  await re(() => window.__re.store.getState().cancelFeature())
} else check(false, 'the CAD ribbon has a Shell key (ribbon-shell)')

// ---- Play History from the End of Model marker's menu (1.4.2) -----------------------------------
const marker = await page.$('[data-test=explorer-end-model]')
if (marker) {
  await marker.click({ button: 'right' })
  await page.waitForSelector('[data-test=explorer-end-play]')
  check(await page.$eval('[data-test=explorer-end-play]', (b) => !b.disabled && /Play History/.test(b.textContent ?? '')), 'End of Model’s menu offers Play History')
  await page.click('[data-test=explorer-end-play]')
  await page.waitForFunction(() => window.__re.store.getState().playback !== null, { timeout: 10_000 })
  await page.waitForSelector('[data-test=playback-bar]', { timeout: 10_000 })
  check(true, 'the playback runs and its keys are on the CAD panel')
  await page.click('[data-test=playback-stop]')
  await page.waitForFunction(() => window.__re.store.getState().playback === null && !window.__re.store.getState().building, { timeout: 60_000 })
  const end = await re(() => { const s = window.__re.store.getState(); return { rolled: s.rolledBack.length, features: s.features.length } })
  check(end.rolled === 0 && end.features >= 4, `stopped, the model is whole again (${JSON.stringify(end)})`)
} else check(false, 'the History tree has the End of Model marker (explorer-end-model)')

await finish(browser, consoleErrors)
