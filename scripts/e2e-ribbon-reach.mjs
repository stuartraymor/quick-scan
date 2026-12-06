// SPDX-License-Identifier: AGPL-3.0-only
// 1.3.74, audit roadmap 15 and the Objects tree, clicked as a user would:
//  - the empty box Create (or a Construct key) leaves in hand gives way to
//    Extract primitives and the Construct keys, and goes with them;
//  - Align ▾ › Move / rotate by numbers opens the measuring panel's box and
//    moves the scan by what is typed;
//  - Restore marking / Forget marking beside Extract primitives;
//  - CAD › Create ends with Reverse's Extract, Hole and Cut by plane;
//  - Dimensions and GD&T are rows in the Objects tree: a row picked into an
//    open Dimension box fills it, the made dimension is listed, selected,
//    hidden, edited by a double-click and deleted with Delete, one undo step.
// Before 1.3.74 every one of these was in the measuring panel alone, which
// closes with Extract primitives, or not reachable at all.
//
//   APP_URL=http://localhost:5173 node scripts/e2e-ribbon-reach.mjs
import { canvasRect, check, click, fail, finish, fitBall, launchApp, loadScan, MOD, shotPath, sleep, startDimension } from './e2e-lib.mjs'
import { ballPairScan } from './e2e-fixtures.mjs'

const { browser, page, consoleErrors } = await launchApp({ width: 1600, height: 1000 })
page.on('dialog', (d) => d.accept())
const store = (fn, ...args) => page.evaluate(fn, ...args)
const state = () => store(() => { const s = window.__scanruler.measure.getState(); return { draft: s.draft && { kind: s.draft.kind, editId: s.draft.editId ?? null, selection: s.draft.selection?.length ?? 0 }, dimDraft: s.dimDraft && { refs: s.dimDraft.refs, editId: s.dimDraft.editId ?? null }, discarded: s.discarded?.selection?.length ?? 0, dimensions: s.dimensions.map((d) => ({ id: d.id, name: d.name, visible: d.visible !== false })), alignment: s.appliedAlignment, elements: s.elements.map((e) => ({ id: e.id, name: e.name })) } })
const keyOf = (test) => page.$eval(`[data-test="${test}"]`, (b) => ({ disabled: b.disabled, title: b.title })).catch(() => null)
const boxHead = () => page.$eval('.draftbox .sec-head', (el) => el.textContent.trim()).catch(() => null)
const main = async () => { await click(page, '[data-test="workspace-elements"]'); await sleep(250) }
// The box a kind opens: the Construct dialog for Plane, the panel's box else.
const cancelBox = async () => { await click(page, '[data-test="cancel-construct"], [data-test="cancel-draft"]'); await sleep(300) }
const constructTab = async () => { await click(page, '[data-test="ribbon-tab-construct"]'); await sleep(250) }

try {
  await loadScan(page, ballPairScan({ distance: 148.64 }))
  await page.evaluate(() => document.querySelector('[data-test=support-card] button')?.click())
  const rect = await canvasRect(page)

  // ---- the empty box gives way ----------------------------------------------
  await constructTab()
  await click(page, '[data-test="ribbon-circle"]')
  await sleep(300)
  check((await boxHead()) === 'New circle', `Construct › Circle leaves an empty box in hand: "${await boxHead()}"`)
  await click(page, '[data-test="ribbon-plane"]')
  await sleep(300)
  check((await state()).draft?.kind === 'plane', 'Construct › Plane replaces the empty box (before, it did nothing)')
  await main()
  const extractKey = await keyOf('ribbon-extract-primitives')
  check(extractKey && !extractKey.disabled, 'Extract primitives stays live with the empty box in hand')
  const alignKey = await keyOf('ribbon-align-by-coordinate-system-')
  check(alignKey && !alignKey.disabled, 'so does Align ▾ › Align by Coordinate System')
  await click(page, '[data-test="ribbon-extract-primitives"]')
  await page.waitForSelector('[data-test="extract-dialog"]', { visible: true })
  check((await state()).draft === null, 'and Extract primitives puts the empty box down')

  // Two balls, for the dimension below.
  const one = await fitBall(page, rect, false, 1)
  const two = await fitBall(page, rect, true, 2)
  check(!!one && !!two, 'both balls fitted')
  await click(page, '[data-test="extract-close"]').catch(() => {})
  await sleep(300)

  // ---- Restore marking / Forget marking -------------------------------------
  // A fitting box with a marking, cancelled — what a brush stroke in a box
  // closed unfinished leaves (the Construct dialog's reference plane marks
  // nothing on the scan): set up through the store, the keys under test.
  await store(() => {
    const m = window.__scanruler.measure
    m.getState().startDraft('plane')
    m.setState({ draft: { ...m.getState().draft, selection: new Uint32Array([1, 2, 3, 4, 5, 6]) } })
    m.getState().cancelDraft()
  })
  await sleep(300)
  check((await state()).discarded === 6, 'a cancelled box keeps its marking')
  await main()
  let restore = await keyOf('ribbon-restore-marking')
  check(restore && !restore.disabled && /6 points marked/.test(restore.title), `Main › Restore marking is offered: "${restore?.title}"`)
  await click(page, '[data-test="ribbon-restore-marking"]')
  await sleep(400)
  const back = await state()
  check(back.draft?.kind === 'plane' && back.draft.selection === 6, `it reopens the box with the marking (${JSON.stringify(back.draft)})`)
  await store(() => window.__scanruler.measure.getState().cancelDraft())
  await sleep(300)
  await constructTab()
  check(!(await keyOf('ribbon-forget-marking'))?.disabled, 'Construct › Forget marking is offered too')
  await click(page, '[data-test="ribbon-forget-marking"]')
  await sleep(300)
  restore = await keyOf('ribbon-restore-marking')
  check((await state()).discarded === 0 && restore?.disabled, 'Forget marking lets it go, and Restore greys')

  // ---- Align ▾ › Move / rotate by numbers -----------------------------------
  await main()
  await click(page, '[data-test="align-menu"] > summary')
  await sleep(250)
  await click(page, '[data-test="ribbon-move-rotate-by-numbers-"]:not([disabled])')
  await page.waitForSelector('[data-test="manual-mx"]', { visible: true })
  check(true, 'Align ▾ › Move / rotate by numbers opens the box')
  const mx = await page.$('[data-test="manual-mx"]')
  await mx.click({ count: 3 })
  await mx.type('10')
  await click(page, '[data-test="apply-manual"]:not([disabled])')
  await sleep(600)
  const moved = (await state()).alignment
  check(moved && Math.abs(moved.t[0] - 10) < 1e-6 && Math.abs(moved.t[1]) < 1e-6 && Math.abs(moved.t[2]) < 1e-6, `Apply moves the scan 10 mm in X (t = ${JSON.stringify(moved?.t)})`)
  await page.keyboard.down(MOD); await page.keyboard.press('KeyZ'); await page.keyboard.up(MOD)
  await sleep(600)
  check((await state()).alignment === null, 'one undo puts it back')

  // ---- CAD › Create: Extract, Hole, Cut by plane ----------------------------
  await click(page, '[data-test="workspace-reverse"]')
  await sleep(600)
  const at = await page.evaluate(() => ['ribbon-split-solid', 'ribbon-extract', 'ribbon-hole', 'ribbon-cut-by-plane'].map((t) => {
    const all = [...document.querySelectorAll('[data-test]')]
    return all.findIndex((el) => el.getAttribute('data-test') === t)
  }))
  check(at.every((i) => i >= 0) && at[0] < at[1] && at[1] < at[2] && at[2] < at[3], `CAD › Create ends with Extract, Hole and Cut by plane (${at.join(', ')})`)
  for (const t of ['ribbon-extract', 'ribbon-hole', 'ribbon-cut-by-plane']) {
    const k = await keyOf(t)
    check(k && (!k.disabled || k.title.length > 0), `${t} is ${k?.disabled ? `greyed, saying why: "${k.title}"` : 'live'}`)
  }
  await page.screenshot({ path: shotPath('ribbon-reach-cad.png') })
  await main()

  // ---- Dimensions in the Objects tree ---------------------------------------
  const { elements } = await state()
  const [s1, s2] = elements
  await startDimension(page)
  await page.select('[data-test="dim-type"]', 'dist-point-point')
  await sleep(200)
  // A tree row picked while the box is open goes into it, as a click on the
  // element in the view does (before, it only selected the row).
  await click(page, `button.explorer-item[data-test="explorer-element-${s1.id}"]`)
  await sleep(200)
  await click(page, `button.explorer-item[data-test="explorer-element-${s2.id}"]`)
  await sleep(300)
  const refs = (await state()).dimDraft?.refs ?? []
  check(refs.includes(s1.id) && refs.includes(s2.id), `Objects rows picked fill the Dimension box (${JSON.stringify(refs)})`)
  await click(page, '[data-test="add-dimension"]:not([disabled])')
  await sleep(400)
  await click(page, '[data-test="cancel-dimension"]').catch(() => {})
  await sleep(200)
  const dim = (await state()).dimensions[0]
  check(!!dim, `the dimension is made (${dim?.name})`)
  const row = `[data-test="explorer-dimension-${dim.id}"]`
  check(await page.$eval('[data-test="explorer-dimensions"]', (g, sel) => !!g.closest('section, div')?.querySelector(sel) || !!document.querySelector(sel), row), 'it is listed under Dimensions in the Objects tree')
  const title = await page.$eval(row, (b) => b.title)
  check(title.includes(s1.name) && title.includes(s2.name), `its row names what it stands on: "${title}"`)

  await click(page, row)
  await sleep(250)
  const selection = await page.evaluate(() => window.__scanruler.shell.getState().selection)
  check(selection.length === 1 && selection[0] === `dimension:${dim.id}`, `a click selects it (${JSON.stringify(selection)})`)
  check(await page.$eval(`[data-test="explorer-dimension-row-${dim.id}"]`, (r) => r.classList.contains('selected')), 'and the row reads as selected')

  await click(page, `[data-test="explorer-dimension-eye-${dim.id}"]`)
  await sleep(250)
  check((await state()).dimensions[0]?.visible === false, 'its eye hides it')
  await click(page, `[data-test="explorer-dimension-eye-${dim.id}"]`)
  await sleep(250)
  check((await state()).dimensions[0]?.visible === true, 'and shows it again')

  await page.click(row, { count: 2 })
  await sleep(400)
  check((await state()).dimDraft?.editId === dim.id, 'a double-click opens it for editing')
  check(await page.$eval(`[data-test="explorer-dimension-row-${dim.id}"]`, (r) => r.classList.contains('is-editing')), 'and its row says so')
  await click(page, '[data-test="cancel-dimension"]')
  await sleep(250)

  await click(page, row)
  await sleep(200)
  await page.keyboard.press('Delete')
  await sleep(400)
  check((await state()).dimensions.length === 0, 'Delete removes it')
  check(!(await page.$(row)), 'and its row')
  await page.screenshot({ path: shotPath('ribbon-reach-tree.png') })
  await page.keyboard.down(MOD); await page.keyboard.press('KeyZ'); await page.keyboard.up(MOD)
  await sleep(500)
  check((await state()).dimensions.length === 1 && !!(await page.$(row)), 'one undo brings it back')

  // Deleting a sphere names the dimension that goes with it.
  await page.click(`[data-test="explorer-element-row-${s1.id}"]`, { button: 'right' })
  await click(page, '[data-test="explorer-core-delete"]')
  await sleep(300)
  const confirmText = await page.$eval('[data-test="explorer-delete-also"]', (el) => el.textContent).catch(() => '')
  check(confirmText.includes(dim.name), `the delete confirmation names ${dim.name}: "${confirmText.replace(/\s+/g, ' ').slice(0, 120)}"`)
  await click(page, '[data-test="explorer-delete-no"]').catch(() => page.keyboard.press('Escape'))
} catch (error) {
  fail(error.stack ?? String(error))
}
await finish(browser, consoleErrors)
