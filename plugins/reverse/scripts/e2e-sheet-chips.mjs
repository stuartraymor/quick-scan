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
const SOLID_ONLY = ['move-face', 'snap', 'shell', 'delete-face', 'hole', 'thread', 'draft']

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

await finish(browser, consoleErrors)
