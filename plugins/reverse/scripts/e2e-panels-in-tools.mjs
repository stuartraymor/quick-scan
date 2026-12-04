// SPDX-License-Identifier: AGPL-3.0-only
// The Objects and History panels inside every tool, and the Reference Planes
// rows. One document — a scan with extracted planes and cylinders, a sketch,
// a solid and a second sketch — is taken through each tool in turn; in each,
// the panels are driven with the mouse and the keyboard and the open tool is
// checked to be exactly as it was.
//
//   FIXTURE=<a project with a scan, three planes and two cylinders> \
//     node plugins/reverse/scripts/e2e-panels-in-tools.mjs
//
// The fixture is not committed (a third-party scan): a QUICKSURFACE .qsf or a
// Quick Scan project. Env: APP_URL, VERIFY_OUT (evidence folder), ONLY=<tool>.
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { launchApp, check, finish, requireFixture, sleep } from '../../../scripts/e2e-lib.mjs'

const FIXTURE = resolve(process.env.FIXTURE ?? '')
requireFixture(FIXTURE)
const out = resolve(process.env.VERIFY_OUT ?? '../panels-in-tools-evidence')
mkdirSync(out, { recursive: true })
const ONLY = process.env.ONLY ?? null

const { browser, page, consoleErrors } = await launchApp({ protocolTimeout: 240000 })
// A reload asks about unsaved work: answered Leave, as the operator would.
page.on('dialog', (dialog) => { void dialog.accept().catch(() => {}) })
const results = []
const record = (ok, label) => { check(ok, label); results.push({ ok: !!ok, label }) }
const ev = (fn, ...args) => page.evaluate(fn, ...args)
const shot = (name) => page.screenshot({ path: resolve(out, `${name}.png`) })
const frames = () => ev(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))))

const openProject = async (path) => {
  await (await page.$('[data-test=project-input]')).uploadFile(path)
  await page.waitForFunction(() => window.__scanruler?.measure.getState().elements.length >= 5 && !window.__scanruler.measure.getState().busy, { timeout: 180000 })
  await sleep(1200)
}
const core = () => ev(() => {
  const s = window.__scanruler.measure.getState()
  return { elements: s.elements.map((e) => ({ id: e.id, kind: e.kind, name: e.name, visible: e.visible })), status: s.statusText, scanHidden: s.scanHidden }
})
const tool = () => ev(() => window.__scanruler.panel.tool())
const refusal = (op) => ev((op) => window.__scanruler.panel.refusal(op), op)
const eyes = () => ev(() => window.__scanruler.view.getState().referencePlanes)
const drawn = () => ev(() => window.__scanruler.scene().referencePlanesShown())
const reDrawn = () => ev(() => [...(window.__re.reScene().planes?.shown ?? [])])
const workspace = (name) => ev((name) => window.__scanruler.shell.getState().setWorkspace(name), name)
const visibleOf = (id) => ev((id) => window.__scanruler.measure.getState().elements.find((e) => e.id === id)?.visible, id)
const boxChecked = (sel) => page.$eval(sel, (e) => e.checked)
const onScreen = (sel) => page.$eval(sel, (e) => { e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return at === e || e.contains(at) || at?.contains(e) })
const clickSel = async (sel, options) => { await onScreen(sel); await page.click(sel, options) }

/** Everything an open tool holds, as text: unchanged means the panels left
 *  the tool, its picks and its numbers alone. */
const signature = () => ev(() => {
  const s = window.__scanruler.measure.getState(), sh = window.__scanruler.shell.getState(), r = window.__re.store.getState()
  const plain = (v) => JSON.stringify(v, (key, value) => (typeof value === 'function' ? undefined : ArrayBuffer.isView(value) ? `[${value.constructor.name} ${value.length}]` : value))
  const sketch = r.sketchDraft && { featureId: r.sketchDraft.featureId, tool: r.sketchDraft.tool, entities: r.sketchDraft.sketch.entities.length, constraints: r.sketchDraft.sketch.constraints?.length ?? 0, selection: r.sketchDraft.selection, pending: r.sketchDraft.pending, history: r.sketchDraft.history.length, placing: r.sketchDraft.placing ?? false }
  return plain({ draft: s.draft, align: s.alignDraft, section: s.sectionDraft, dim: s.dimDraft, extract: sh.extractOpen, editScan: sh.editScanOpen, prepare: sh.prepareStep, sketch, extrude: r.extrudeDraft, revolve: r.revolveDraft, feature: r.featureDraft, painted: window.__scanruler.scene().paintedVertices?.().length ?? null })
})

/** Shut whatever is open, without saving it. */
const closeAll = async () => {
  await ev(() => {
    const s = window.__scanruler.measure.getState(), sh = window.__scanruler.shell.getState(), r = window.__re.store.getState()
    if (r.extrudeDraft) r.cancelExtrude()
    if (r.revolveDraft) r.cancelRevolve()
    if (r.featureDraft) r.cancelFeature()
    if (r.sketchDraft) r.discardSketch()
    if (s.alignDraft) s.cancelAlignment()
    if (s.sectionDraft) s.cancelSection?.()
    if (s.draft) s.cancelDraft?.()
    if (sh.extractOpen) sh.setExtractOpen(false)
    if (sh.multipleSectionsOpen) sh.setMultipleSectionsOpen(false)
  })
  // The dialogs that keep their own state: shut by their own Close or Cancel.
  await ev(() => {
    for (const sel of ['[data-test=freeform-editor]', '[data-test=auto-freeform-dialog]', '[data-test=freeform-sketch-dialog]', '[data-test=wrap-surface-dialog]']) {
      const dialog = document.querySelector(sel)
      const key = dialog && [...dialog.querySelectorAll('footer button')].find((b) => /^(Close|Cancel)$/.test(b.textContent.trim()))
      key?.click()
    }
  })
  for (const sel of ['[data-test=interactive-cancel]', '[data-test=extract-close-cancel]']) { const b = await page.$(sel); if (b) await b.click().catch(() => {}) }
  await sleep(300)
}

let P1, P2, C1, SKETCH = null, SKETCH2 = null, BODY = null

/** The panels worked through inside the tool that is open now. */
async function exercise(label, expected, { selects = true } = {}) {
  const prefix = `${label}:`
  await frames()
  const named = await tool()
  record(named === expected, `${prefix} the panels name the open tool (${named})`)
  record(await refusal('display') === null, `${prefix} showing and hiding is allowed`)
  const why = await refusal('structure')
  record(typeof why === 'string' && why.includes(expected), `${prefix} editing and deleting are refused by name ("${why}")`)
  const before = await signature()

  const rows = await page.$$eval('.object-explorer .explorer-item', (els) => ({ n: els.length, off: els.filter((e) => e.disabled).length }))
  record(rows.n > 0 && rows.off === 0, `${prefix} no Objects or History row is shut (${rows.off} of ${rows.n} disabled)`)
  // A box may be shut for a reason of the tool's own — a scan dialog keeps
  // the scan it works on in view — but then it says so; none is shut silently.
  const shut = await page.$$eval('.object-explorer .explorer-checkbox', (els) => els.filter((e) => e.disabled && !e.closest('.is-rolled')).map((e) => ({ label: e.getAttribute('aria-label'), why: e.title })))
  const dead = shut.filter((box) => !box.why).map((box) => box.label)
  record(dead.length === 0, `${prefix} every visibility box is live or says why it is not${dead.length ? ` (shut without a reason: ${dead.join(', ')})` : ''}`)
  if (shut.length > 0) record(shut.every((box) => /^(ALL|History|Meshes|.+\.(obj|stl|ply)) visibility$/i.test(box.label ?? '')), `${prefix} only the scan's own eye is held: "${shut[0].why}" (${shut.length} boxes)`)

  // An extracted plane hidden from Objects and shown again from History.
  await clickSel(`[data-test="explorer-element-row-${P1}"] .explorer-checkbox`)
  record(await visibleOf(P1) === false, `${prefix} an extracted plane is hidden from Objects`)
  record(await boxChecked(`[data-test="explorer-history-element-row-${P1}"] .explorer-checkbox`) === false, `${prefix} History shows the same eye shut`)
  await clickSel(`[data-test="explorer-history-element-row-${P1}"] .explorer-checkbox`)
  record(await visibleOf(P1) === true, `${prefix} and shown again from History`)

  // A whole group, by its own box.
  await clickSel('[data-test="explorer-cylinder-group"] > summary .explorer-checkbox')
  record(await visibleOf(C1) === false, `${prefix} the Cylinders group hides its cylinders`)
  await clickSel('[data-test="explorer-cylinder-group"] > summary .explorer-checkbox')
  record(await visibleOf(C1) === true, `${prefix} and shows them again`)

  // The scan's eye.
  const scanBox = '[data-test="explorer-object-scan-row"] .explorer-checkbox'
  const scanWas = await boxChecked(scanBox)
  if (await page.$eval(scanBox, (e) => e.disabled)) {
    record((await page.$eval(scanBox, (e) => e.title)).length > 0, `${prefix} the mesh this tool works on stays in view, and its box says so`)
  } else {
    await clickSel(scanBox)
    record(await boxChecked(scanBox) === !scanWas, `${prefix} the mesh is ${scanWas ? 'hidden' : 'shown'} from its row`)
    await clickSel(scanBox)
    record(await boxChecked(scanBox) === scanWas, `${prefix} and put back`)
  }

  // The reference planes, which no tool may touch and every tool allows.
  const eyesWas = JSON.stringify(await eyes())
  await clickSel('[data-test="explorer-reference-planes-visible"]')
  const flipped = await eyes()
  record(flipped.xy === flipped.xz && flipped.xz === flipped.yz && typeof flipped.xy === 'boolean' && JSON.stringify(flipped) !== eyesWas, `${prefix} the Reference Planes box sets all three (${JSON.stringify(flipped)})`)
  await ev((was) => window.__scanruler.view.getState().restoreReferencePlanes(was), JSON.parse(eyesWas))

  // A body and a sketch, when the document has them.
  if (BODY !== null && await page.$(`[data-test="explorer-body-row-${BODY}"] .explorer-checkbox`)) {
    const sel = `[data-test="explorer-body-row-${BODY}"] .explorer-checkbox`
    const was = await boxChecked(sel)
    await clickSel(sel)
    record(await boxChecked(sel) === !was, `${prefix} the solid's eye works`)
    await clickSel(sel)
    record(await boxChecked(sel) === was, `${prefix} and is put back`)
  }
  if (SKETCH2 !== null && await page.$(`[data-test="explorer-object-row-${SKETCH2}"] .explorer-checkbox`)) {
    const sel = `[data-test="explorer-object-row-${SKETCH2}"] .explorer-checkbox`
    const was = await boxChecked(sel)
    await clickSel(sel)
    record(await boxChecked(sel) === !was, `${prefix} a sketch's eye works`)
    await clickSel(sel)
  }

  // Selecting a row.
  if (selects) {
    await clickSel(`[data-test="explorer-element-${P2}"]`)
    record(await page.$eval(`[data-test="explorer-element-${P2}"]`, (e) => e.getAttribute('aria-pressed') === 'true'), `${prefix} a row is selected by a click`)
    record(await page.$eval(`[data-test="explorer-history-element-${P2}"]`, (e) => e.getAttribute('aria-pressed') === 'true'), `${prefix} and its History row with it`)
    record(await ev((id) => window.__scanruler.scene().highlightedElements.includes(id), P2), `${prefix} and its object is outlined in the view`)
  }

  // The right-click menu: open, Edit and Delete greyed with the reason, the
  // rest live; Escape shuts the menu and nothing else.
  await clickSel(`[data-test="explorer-history-element-${P2}"]`, { button: 'right' })
  await page.waitForSelector('[data-test=explorer-core-menu]', { timeout: 4000 }).catch(() => {})
  const menu = await page.$('[data-test=explorer-core-menu]')
  record(menu !== null, `${prefix} a row's right-click menu opens`)
  if (menu) {
    const items = await page.$$eval('[data-test=explorer-core-menu] button', (els) => Object.fromEntries(els.map((e) => [e.getAttribute('data-test'), { off: e.disabled, title: e.title }])))
    record(items['explorer-core-edit']?.off && items['explorer-core-edit'].title.includes(expected), `${prefix} Edit is greyed and says why ("${items['explorer-core-edit']?.title}")`)
    record(items['explorer-core-delete']?.off && items['explorer-core-delete'].title.includes(expected), `${prefix} Delete is greyed and says why`)
    record(items['explorer-core-visibility']?.off === false && items['explorer-hide-all-but']?.off === false && items['explorer-core-color']?.off === false, `${prefix} Hide, Hide All But This and Color stay live`)
    record(items['explorer-core-properties']?.off === false, `${prefix} Properties stays live`)
    const note = await page.$eval('[data-test=explorer-menu-note]', (e) => e.textContent).catch(() => null)
    record(note !== null && note.includes(expected), `${prefix} the menu says what it waits for ("${note}")`)
    await shot(`menu-${label.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`)
    await page.keyboard.press('Escape')
    await sleep(150)
    record(await page.$('[data-test=explorer-core-menu]') === null, `${prefix} Escape shuts the menu`)
    record(await tool() === expected, `${prefix} and leaves the tool open`)
  }

  // Double-click (Edit) and the Delete key are refused, saying why; Delete
  // pressed in the panel never reaches the tool.
  const count = (await core()).elements.length
  if (selects) {
    await clickSel(`[data-test="explorer-element-${P2}"]`, { count: 2 })
    await sleep(200)
    record(await tool() === expected, `${prefix} a double-click does not open another editor`)
    // A tool reporting its own progress writes over the line at once.
    const said = (await core()).status ?? ''
    record(said.includes(expected) || /Finding the symmetry plane/.test(said), `${prefix} and the status line says why ("${said}")`)
    await clickSel(`[data-test="explorer-element-${P2}"]`)
    await page.focus(`[data-test="explorer-element-${P2}"]`)
    await page.keyboard.press('Delete')
    await sleep(200)
    record(await page.$('[data-test=explorer-delete-confirm]') === null && (await core()).elements.length === count, `${prefix} the Delete key deletes nothing`)
  }
  record(await tool() === expected, `${prefix} the tool is still open`)
  const after = await signature()
  record(after === before, `${prefix} the tool's picks and numbers are untouched`)
  if (after !== before) writeFileSync(resolve(out, `signature-${label.replace(/[^a-z0-9]+/gi, '-')}.json`), JSON.stringify({ before: JSON.parse(before), after: JSON.parse(after) }, null, 1))
  await ev(() => window.__scanruler.shell.getState().setSelection([]))
}

const want = (name) => ONLY === null || ONLY.split(',').includes(name)

try {
  await openProject(FIXTURE)
  const start = await core()
  ;[P1, P2] = start.elements.filter((e) => e.kind === 'plane').map((e) => e.id)
  C1 = start.elements.find((e) => e.kind === 'cylinder').id
  record(start.elements.filter((e) => e.kind === 'plane').length >= 3 && start.elements.filter((e) => e.kind === 'cylinder').length >= 2, `the fixture has several planes and cylinders (${start.elements.map((e) => e.name).join(', ')})`)

  // ---- Reference Planes, no tool open --------------------------------------
  if (want('planes')) {
    await workspace('elements')
    await frames()
    record(JSON.stringify(await eyes()) === '{}' && Object.values(await drawn()).every((on) => !on), 'over a scan the reference planes start hidden')
    record(await page.$eval('[data-test=explorer-reference-planes]', (e) => !e.open), 'the Reference Planes section starts folded')
    await clickSel('[data-test=explorer-reference-planes] > summary > span')
    record(await page.$eval('[data-test=explorer-reference-planes]', (e) => e.open) && await onScreen('[data-test=explorer-reference-plane-xz-visible]'), 'and unfolds to the XY, XZ and YZ rows')
    await clickSel('[data-test=explorer-reference-planes-visible]')
    await frames()
    record(JSON.stringify(await drawn()) === '{"xy":true,"xz":true,"yz":true}', 'the master box shows all three planes in the view')
    const labels = await page.$$eval('.stage-label .label-title', (els) => els.filter((e) => e.closest('.stage-label').style.display !== 'none').map((e) => e.textContent.trim()).sort())
    // A label off the edge of the view is not drawn; none may be an axis.
    record(labels.length > 0 && labels.every((text) => ['X = 0', 'Y = 0', 'Z = 0'].includes(text)), `the planes are labelled and the alignment axes are not drawn (${JSON.stringify(labels)})`)
    await shot('planes-all-shown')
    await clickSel('[data-test=explorer-reference-plane-xz-visible]')
    await frames()
    record(JSON.stringify(await drawn()) === '{"xy":true,"xz":false,"yz":true}', 'the XZ row hides the XZ plane alone')
    record(await page.$eval('[data-test=explorer-reference-planes-visible]', (e) => e.indeterminate && e.getAttribute('aria-checked') === 'mixed'), 'and the master box reads mixed')
    // Independent of the Coordinate System and of the extracted planes.
    await clickSel('[data-test=explorer-coordinate-visible]')
    record(JSON.stringify(await drawn()) === '{"xy":true,"xz":false,"yz":true}' && await ev(() => window.__scanruler.view.getState().coordinates) === true, 'the Coordinate System box leaves the reference planes alone')
    await clickSel('[data-test=explorer-reference-planes-visible]')
    await clickSel('[data-test=explorer-reference-planes-visible]')
    record(await ev(() => window.__scanruler.view.getState().coordinates) === true && Object.values(await drawn()).every((on) => !on), 'and hiding the reference planes leaves the Coordinate System on')
    await clickSel('[data-test=explorer-coordinate-visible]')
    await clickSel('[data-test="explorer-plane-group"] > summary .explorer-checkbox')
    record(await visibleOf(P1) === false && JSON.stringify(await eyes()) === '{"xy":false,"xz":false,"yz":false}', 'hiding the extracted Planes group leaves the reference planes as set')
    await clickSel('[data-test=explorer-reference-plane-xy-visible]')
    record(await visibleOf(P1) === false && (await drawn()).xy === true, 'and showing a reference plane does not show an extracted one')
    await clickSel('[data-test="explorer-plane-group"] > summary .explorer-checkbox')
    await clickSel('[data-test=explorer-all-visible]')
    await clickSel('[data-test=explorer-all-visible]')
    record((await drawn()).xy === true && await visibleOf(P1) === true, 'the ALL box does not hide or show reference planes')
    await clickSel('[data-test=explorer-reference-plane-xy-visible]')
  }

  // ---- Align by Coordinate System --------------------------------------------
  if (want('align')) {
    await workspace('elements')
    const openAlign = async () => { await clickSel('[data-test=align-menu]'); await clickSel('[data-test="ribbon-align-by-coordinate-system-"]'); await page.waitForFunction(() => window.__scanruler.measure.getState().alignDraft !== null); await sleep(600) }
    await openAlign()
    record(Object.values(await drawn()).every((on) => !on), 'opening Align by Coordinate System does not turn the reference planes on')
    const axes = await page.$$eval('.stage-label .label-title', (els) => els.filter((e) => e.closest('.stage-label').style.display !== 'none').map((e) => e.textContent.trim()).sort())
    record(JSON.stringify(axes) === '["+X","+Y","+Z"]', `the new axes are previewed without the planes (${JSON.stringify(axes)})`)
    await shot('align-planes-hidden')

    // A click through where a plane would stand reaches the cylinder behind it.
    const at = await ev((id) => {
      const scene = window.__scanruler.scene(), el = window.__scanruler.measure.getState().elements.find((e) => e.id === id)
      const fit = el.fit, p = fit.center ?? fit.point ?? fit.origin ?? fit.position
      if (!p) return { keys: Object.keys(fit) }
      const v = scene.camera.position.clone().set(p[0], p[1], p[2]).applyMatrix4(scene.partGroup.matrixWorld).project(scene.camera)
      const r = scene.viewport.renderer.domElement.getBoundingClientRect()
      return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height }
    }, C1)
    const slotOf = (id) => ev((id) => { const a = window.__scanruler.measure.getState().alignDraft; return a ? ['primary', 'secondary', 'origin'].find((slot) => a[slot] === id) ?? null : null }, id)
    const pickedNow = () => ev(() => { const a = window.__scanruler.measure.getState().alignDraft; return a ? [a.primary, a.secondary, a.origin].filter((id) => id !== null) : [] })
    const nameOf = (id) => start.elements.find((e) => e.id === id)?.name ?? String(id)
    /** One click in the view where the cylinder is, and what it picked. */
    const clickAtCylinder = async () => {
      if (typeof at.x !== 'number') return `no centre on the fit (${JSON.stringify(at)})`
      await ev(() => window.__scanruler.measure.getState().cancelAlignment())
      await openAlign()
      const under = await ev((x, y) => document.elementFromPoint(x, y)?.tagName, at.x, at.y)
      if (under !== 'CANVAS') return `the point is under ${under}`
      await page.mouse.click(at.x, at.y)
      await sleep(300)
      return (await pickedNow()).map(nameOf).join(', ') || 'nothing'
    }
    // The cylinder stands behind the extracted planes: with them shown a
    // click there takes a plane; with them hidden it reaches the cylinder.
    const inFront = await clickAtCylinder()
    record(/^Plane/.test(inFront), `with the extracted planes shown, a click where the cylinder is takes the plane in front (${inFront})`)
    await clickSel('[data-test="explorer-plane-group"] > summary .explorer-checkbox')
    const behind = await clickAtCylinder()
    record(/^Cylinder/.test(behind), `with the extracted planes hidden, the same click reaches the cylinder behind them (${behind})`)
    await shot('align-extracted-planes-hidden')
    await clickSel('[data-test=explorer-reference-planes-visible]')
    await frames()
    record(JSON.stringify(await drawn()) === '{"xy":true,"xz":true,"yz":true}', 'the reference planes can be shown from inside the tool')
    await shot('align-planes-shown')
    const through = await clickAtCylinder()
    record(/^Cylinder/.test(through), `shown, the reference planes still take no click: the cylinder is picked through them (${through})`)
    await clickSel('[data-test=explorer-reference-planes-visible]')
    await frames()
    record(Object.values(await drawn()).every((on) => !on) && await tool() === 'Align by Coordinate System', 'and hidden again without leaving the tool')
    await clickSel('[data-test="explorer-plane-group"] > summary .explorer-checkbox')

    // A row click fills the armed box; hiding what was picked keeps it picked.
    await ev(() => window.__scanruler.measure.getState().cancelAlignment())
    await openAlign()
    await clickSel(`[data-test="explorer-element-${P1}"]`)
    record(await slotOf(P1) === 'primary', `a plane picked in Objects becomes the primary feature (${await slotOf(P1)})`)
    await clickSel(`[data-test="explorer-history-element-${C1}"]`)
    record(await slotOf(C1) !== null, `a cylinder picked in History fills the next box (${await slotOf(C1)})`)
    const preview = () => ev(() => JSON.stringify(window.__scanruler.measure.getState().alignDraft))
    const picked = await preview()
    await clickSel('[data-test="explorer-plane-group"] > summary .explorer-checkbox')
    await clickSel('[data-test="explorer-cylinder-group"] > summary .explorer-checkbox')
    record(await visibleOf(P1) === false && await visibleOf(C1) === false && await preview() === picked, 'hiding the picked plane and cylinder leaves them picked: hidden is not removed')
    const applyReady = await page.$eval('[data-test="apply-alignment"]', (e) => !e.disabled).catch(() => null)
    record(applyReady === true, 'the alignment is still ready to apply with its features hidden')
    await clickSel('[data-test="explorer-plane-group"] > summary .explorer-checkbox')
    await clickSel('[data-test="explorer-cylinder-group"] > summary .explorer-checkbox')
    await exercise('Align by Coordinate System', 'Align by Coordinate System', { selects: false })

    // The same alignment on a freshly opened document, with the planes hidden
    // and with them shown: the same numbers, to the last digit.
    const applied = async (planes) => {
      await page.reload({ waitUntil: 'networkidle0' })
      await page.waitForSelector('.panel')
      await openProject(FIXTURE)
      await workspace('elements')
      await ev((planes) => window.__scanruler.view.getState().setReferencePlanes(planes), planes)
      await openAlign()
      await clickSel(`[data-test="explorer-element-${P1}"]`)
      await clickSel(`[data-test="explorer-element-${C1}"]`)
      await sleep(300)
      const ready = await page.$eval('[data-test="apply-alignment"]', (e) => !e.disabled)
      if (!ready) { console.log('apply not ready:', await ev(() => JSON.stringify(window.__scanruler.measure.getState().alignDraft)), (await core()).status); return null }
      const draft = await ev(() => { const a = window.__scanruler.measure.getState().alignDraft; return JSON.stringify([a.primary, a.secondary, a.origin, a.primaryAxis, a.secondaryAxis]) })
      await clickSel('[data-test="apply-alignment"]')
      await page.waitForFunction(() => window.__scanruler.measure.getState().appliedAlignment !== null && !window.__scanruler.measure.getState().busy, { timeout: 60000 })
      await sleep(600)
      const eyesAfter = JSON.stringify(await eyes())
      return { draft, eyesAfter, m: await ev(() => { const a = window.__scanruler.measure.getState().appliedAlignment; return [...a.r, ...a.t] }) }
    }
    const hiddenRun = await applied(false)
    const shownRun = await applied(true)
    const again = await applied(false)
    const gap = (a, b) => (a && b ? Math.max(...a.m.map((v, i) => Math.abs(v - b.m[i]))) : NaN)
    record(hiddenRun !== null && gap(hiddenRun, again) === 0, `the same alignment applied twice gives the same matrix (difference ${gap(hiddenRun, again)}; picks ${hiddenRun?.draft})`)
    record(gap(hiddenRun, shownRun) === 0, `and the same matrix, to the last digit, with the reference planes shown (difference ${gap(hiddenRun, shownRun)}; picks ${shownRun?.draft})`)
    record(shownRun?.eyesAfter === '{"xy":true,"xz":true,"yz":true}' && again?.eyesAfter === '{"xy":false,"xz":false,"yz":false}', 'applying an alignment leaves the planes as they were set')
    console.log('alignment matrix:', JSON.stringify(hiddenRun?.m))
    await ev(() => window.__scanruler.view.getState().setReferencePlanes(false))
    await closeAll()
  }

  // ---- The app's other tools ---------------------------------------------------
  if (want('extract')) {
    await workspace('elements')
    await clickSel('[data-test=ribbon-extract-primitives]')
    await page.waitForFunction(() => window.__scanruler.shell.getState().extractOpen)
    await sleep(500)
    // Triangles brushed on the scan first: the selection must still be there
    // after the panels have been worked.
    const canvas = await page.$eval('.viewport canvas', (e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height } })
    await page.mouse.move(canvas.x + canvas.w * 0.62, canvas.y + canvas.h * 0.62)
    await page.mouse.down()
    for (let i = 1; i <= 8; i++) await page.mouse.move(canvas.x + canvas.w * (0.62 + i * 0.006), canvas.y + canvas.h * (0.62 + i * 0.004), { steps: 2 })
    await page.mouse.up()
    await sleep(500)
    const brushed = await ev(() => window.__scanruler.scene().paintedVertices().length)
    record(brushed > 0, `a brush stroke in Extract Primitives selected scan points (${brushed})`)
    await exercise('Extract Primitives', 'Extract Primitives')
    record(await ev(() => window.__scanruler.scene().paintedVertices().length) === brushed, `the brushed selection is unchanged after the panels were used (${brushed} points)`)
    await shot('extract-open')
    await closeAll()
  }
  if (want('construct')) {
    await workspace('elements')
    await ev(() => window.__scanruler.measure.getState().startDraft('plane'))
    await sleep(500)
    await exercise('Construct plane', 'the plane editor')
    await closeAll()
    await ev(() => window.__scanruler.measure.getState().startSection())
    await sleep(500)
    await exercise('Cross section', 'Cross section')
    await closeAll()
  }
  if (want('editing-mark')) {
    // The object open in its editor is marked in Objects and in History.
    await workspace('elements')
    await clickSel(`[data-test="explorer-element-${P2}"]`, { count: 2 })
    await page.waitForFunction((id) => window.__scanruler.measure.getState().draft?.editId === id, { timeout: 10000 }, P2).catch(() => {})
    const marked = await page.$$eval('.object-explorer .explorer-row.is-editing', (rows) => rows.map((r) => r.getAttribute('data-test')))
    record(marked.includes(`explorer-element-row-${P2}`) && marked.includes(`explorer-history-element-row-${P2}`), `the plane being edited is marked in Objects and in History (${JSON.stringify(marked)})`)
    await shot('editing-mark')
    await closeAll()
    record((await page.$$('.object-explorer .explorer-row.is-editing')).length === 0, 'and the mark goes when its editor closes')
  }
  if (want('interactive')) {
    await workspace('elements')
    await clickSel('[data-test=align-menu]'); await clickSel('[data-test="ribbon-align-interactive-"]')
    await sleep(600)
    await exercise('Align Interactive', 'Align Interactive')
    await closeAll()
  }
  if (want('section')) {
    await workspace('elements')
    await clickSel('[data-test=ribbon-multiple-sections]').catch(() => {})
    await sleep(600)
    await exercise('Multiple sections', 'Multiple sections')
    await shot('sections-open')
    await closeAll()
  }
  if (want('editscan')) {
    await clickSel('[data-test=ribbon-edit-scan]')
    await sleep(900)
    await exercise('Edit Scan', 'Edit Scan')
    await shot('edit-scan-open')
    await workspace('elements')
  }

  // ---- A sketch, a solid and a second sketch for the CAD tools -------------------
  await workspace('reverse')
  await page.waitForFunction(() => window.__re?.store.getState().kernelStatus === 'ready', { timeout: 120000 })
  const makeSketch = async (name, a, b) => {
    await ev(async (name, a, b) => {
      const { emptySketch, addRectangle } = await import('/plugins/reverse/core/sketch.ts')
      const s = window.__re.store.getState()
      const c = window.__scanruler.measure.getState().modelCenter ?? [0, 0, 0]
      s.startSketch({ kind: 'world', axis: 'z', offset: c[2] }, { origin: [c[0], c[1], c[2]], normal: [0, 0, 1], basisU: [1, 0, 0], basisV: [0, 1, 0] })
      const sketch = emptySketch(); addRectangle(sketch, a, b)
      s.setSketch(sketch); s.setSketchName(name)
    }, name, a, b)
    await clickSel('[data-test="sketch-finish"]')
    await page.waitForFunction(() => window.__re.store.getState().sketchDraft === null)
    return ev((name) => window.__re.store.getState().features.find((f) => f.kind === 'sketch' && f.name === name)?.id ?? null, name)
  }
  SKETCH = await makeSketch('Panel profile', [0, 0], [14, 9])
  await ev((id) => { const s = window.__re.store.getState(); s.startExtrude(id); s.setExtrude?.({ to: 10 }); s.commitExtrude() }, SKETCH)
  await page.waitForFunction(() => window.__re.store.getState().bodies.length > 0 && !window.__re.store.getState().building, { timeout: 120000 })
  BODY = await ev(() => window.__re.store.getState().bodies[0].id)
  SKETCH2 = await makeSketch('Second profile', [20, 0], [30, 8])
  record(SKETCH !== null && SKETCH2 !== null && BODY !== null, `the document now has a solid and two sketches (sketches ${SKETCH}, ${SKETCH2}; body ${BODY})`)

  const cad = async (name, expected, open, options) => {
    if (!want(name)) return
    try {
      await workspace('reverse')
      await open()
      await sleep(900)
      await page.waitForFunction(() => !window.__re.store.getState().building, { timeout: 120000 }).catch(() => {})
      const named = await tool()
      if (named === null) { record(false, `${expected}: the tool opened`); return }
      await exercise(expected, named === expected ? expected : named, options)
      if (named !== expected) record(false, `${expected}: the panels name it "${named}"`)
      await shot(`cad-${name}`)
    } catch (error) { record(false, `${expected}: ${error.stack}`) }
    await closeAll()
    await page.waitForFunction(() => !window.__re.store.getState().building, { timeout: 120000 }).catch(() => {})
  }
  await cad('sketch-new', '2D Sketch', () => ev(() => {
    const s = window.__re.store.getState(), c = window.__scanruler.measure.getState().modelCenter ?? [0, 0, 0]
    s.startSketch({ kind: 'world', axis: 'x', offset: c[0] }, { origin: [c[0], c[1], c[2]], normal: [1, 0, 0], basisU: [0, 1, 0], basisV: [0, 0, 1] })
  }))
  await cad('sketch-edit', '2D Sketch', () => clickSel(`[data-test="explorer-object-feature-${SKETCH2}"]`, { count: 2 }))
  if (want('sketch-edit')) {
    await workspace('reverse')
    await clickSel(`[data-test="explorer-object-feature-${SKETCH2}"]`, { count: 2 })
    await page.waitForFunction(() => window.__re.store.getState().sketchDraft !== null)
    await sleep(300)
    const marked = await page.$$eval('.object-explorer .explorer-row.is-editing', (rows) => rows.map((r) => r.getAttribute('data-test')))
    record(marked.includes(`explorer-object-row-${SKETCH2}`) && marked.includes(`explorer-history-row-${SKETCH2}`), `the sketch being edited is marked in Objects and in History (${JSON.stringify(marked)})`)
    await clickSel(`[data-test="explorer-history-feature-${SKETCH2}"]`, { button: 'right' })
    await page.waitForSelector('[data-test=explorer-feature-menu]')
    const held = await page.$eval('[data-test=explorer-feature-rename]', (e) => e.disabled && /open in its editor/.test(e.title))
    await page.keyboard.press('Escape')
    await clickSel(`[data-test="explorer-history-feature-${SKETCH}"]`, { button: 'right' })
    await page.waitForSelector('[data-test=explorer-feature-menu]')
    const free = await page.$eval('[data-test=explorer-feature-rename]', (e) => !e.disabled)
    await page.keyboard.press('Escape')
    record(held && free, 'the sketch open in its editor cannot be renamed from the tree, and says why; another sketch can')
    await closeAll()
  }
  await cad('extrude', 'Extrude', () => ev((id) => window.__re.store.getState().startExtrude(id), SKETCH2))
  await cad('revolve', 'Revolve', () => ev((id) => window.__re.store.getState().startRevolve(id), SKETCH2))
  await cad('fit-surface', 'Surface', () => clickSel('[data-test=ribbon-fit-surface]'))
  await cad('new-freeform', 'New Freeform', () => clickSel('[data-test=ribbon-new-freeform]'))
  await cad('auto-freeform', 'Auto Freeform', () => clickSel('[data-test=ribbon-auto-freeform]'))
  await cad('3d-sketch', 'Network', () => ev(() => window.__re.store.getState().startFeature('network')))
  await cad('trim', 'Trim', () => clickSel('[data-test=ribbon-trim]'))
  for (const kind of ['fillet', 'chamfer', 'shell', 'hole', 'mirror', 'pattern', 'cutPlane', 'moveFace', 'sheet', 'loft', 'sweep', 'thicken', 'boolean', 'split', 'draft', 'offsetBody', 'moveBody']) {
    await cad(kind, kind[0].toUpperCase() + kind.slice(1), () => ev((kind) => window.__re.store.getState().startFeature(kind), kind))
  }
  // Extract waits for a measured element: a row picked in the panels fills
  // its box, as a click on the element in the view does.
  await cad('extract', 'Extract', () => ev(() => window.__re.store.getState().startFeature('extract')), { selects: false })
  if (want('extract-pick')) {
    await workspace('reverse')
    await ev(() => window.__re.store.getState().startFeature('extract'))
    await sleep(500)
    await clickSel(`[data-test="explorer-history-element-${P2}"]`)
    record(await ev(() => window.__re.store.getState().featureDraft?.element) === P2, 'a plane picked in History fills the open Extract box')
    await clickSel(`[data-test="explorer-element-${C1}"]`, { button: 'right' })
    await page.waitForSelector('[data-test=explorer-core-menu]')
    await page.keyboard.press('Escape')
    record(await ev(() => window.__re.store.getState().featureDraft?.element) === P2, 'and a right-click on another row opens its menu without changing the pick')
    await closeAll()
  }

  // ---- The parameter dialogs that used to dim the window (1.3.18) ------------------
  // Pipe, Extend Surface and Edit Scan's Mirror, Scale, Reduce Noise and Polygon
  // Reduction: opened from the ribbon as a person would, then the same panel
  // work as in every other tool, with the dialog still up afterwards.
  const dialog = async (name, expected, tab, key, test) => {
    if (!want(name) && !want('dialogs')) return
    try {
      await clickSel(`[data-test=${tab}]`)
      await sleep(500)
      const off = await page.$eval(`[data-test=${key}]`, (e) => e.disabled)
      if (off) { record(false, `${expected}: its ribbon key is available`); return }
      await clickSel(`[data-test=${key}]`)
      await page.waitForSelector(`[data-test=${test}]`, { timeout: 15000 })
      await sleep(600)
      // A dialog is either a clear full-window layer holding a .modal box, or
      // (Extend Surface, 1.3.59) a docked box that is the dialog itself.
      const docked = await page.$eval(`[data-test=${test}]`, (e) => e.classList.contains('docked'))
      const boxSel = docked ? `[data-test=${test}]` : `[data-test=${test}] .modal`
      record(await page.$eval(`[data-test=${test}]`, (e, docked) => docked ? e.getBoundingClientRect().width < innerWidth / 2 && e.getBoundingClientRect().height < innerHeight : getComputedStyle(e).backgroundColor === 'rgba(0, 0, 0, 0)', docked), `${expected}: the window is not dimmed under the dialog`)
      const reach = await page.$eval('[data-test="explorer-all-visible"]', (e) => { e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === e })
      record(reach, `${expected}: the mouse reaches the Objects panel, not the dialog's backdrop`)
      const box = await page.$eval(boxSel, (e) => e.getBoundingClientRect().left)
      const panel = await page.$eval('.object-explorer', (e) => e.getBoundingClientRect().right)
      record(box >= panel, `${expected}: the dialog stands clear of the panels (dialog at ${Math.round(box)}, panels end at ${Math.round(panel)})`)
      await exercise(expected, expected)
      record(await page.$(`[data-test=${test}]`) !== null, `${expected}: the dialog is still open after the panels were used`)
      await shot(`dialog-${name}`)
    } catch (error) { record(false, `${expected}: ${error.stack}`) }
    await ev((test) => { const d = document.querySelector(`[data-test=${test}]`); [...(d?.querySelectorAll('button') ?? [])].find((b) => /^(Cancel|Close)$/.test(b.textContent.trim()))?.click() }, test)
    await sleep(400)
    record(await page.$(`[data-test=${test}]`) === null && await tool() !== expected, `${expected}: Cancel closes it and the panels hold nothing for it any more`)
  }
  await dialog('mirror', 'Mirror', 'workspace-mesh', 'ribbon-mirror', 'mirror-dialog')
  await dialog('scale', 'Scale', 'workspace-mesh', 'ribbon-scale', 'scale-dialog')
  await dialog('reduce-noise', 'Reduce Noise', 'workspace-mesh', 'ribbon-reduce-noise', 'reduce-noise')
  await dialog('polygon-reduction', 'Polygon Reduction', 'workspace-mesh', 'ribbon-reduce-polygons', 'polygon-reduction')
  await dialog('pipe', 'Pipe', 'ribbon-tab-surfacing', 'ribbon-pipe', 'pipe-dialog')
  if (want('extend') || want('dialogs')) {
    // Extend Surface wants a sheet: one made from the second sketch.
    await workspace('reverse')
    await ev((id) => { const s = window.__re.store.getState(); s.startFeature('sheet', { sketchId: id }); s.commitFeature() }, SKETCH2)
    await page.waitForFunction(() => window.__re.store.getState().bodies.some((b) => b.surface) && !window.__re.store.getState().building, { timeout: 120000 }).catch(() => {})
    record(await ev(() => window.__re.store.getState().bodies.some((b) => b.surface)), 'a sheet was made for Extend Surface to work on')
  }
  await dialog('extend', 'Extend Surface', 'ribbon-tab-surfacing', 'ribbon-extend-surface', 'extend-dialog')
  if (ONLY === null || want('dialogs')) await clickSel('[data-test=workspace-elements]')

  // In a sketch, Delete pressed in the panel is the panel's: what is selected
  // in the drawing stays.
  if (want('sketch-delete')) {
    await workspace('reverse')
    await clickSel(`[data-test="explorer-object-feature-${SKETCH2}"]`, { count: 2 })
    await page.waitForFunction(() => window.__re.store.getState().sketchDraft !== null)
    await sleep(500)
    await ev(() => { const d = window.__re.store.getState().sketchDraft; window.__re.store.setState({ sketchDraft: { ...d, selection: [d.sketch.entities[0].id] } }) })
    const drawnBefore = await ev(() => window.__re.store.getState().sketchDraft.sketch.entities.length)
    await clickSel(`[data-test="explorer-element-${P2}"]`)
    await page.focus(`[data-test="explorer-element-${P2}"]`)
    await page.keyboard.press('Delete')
    await sleep(250)
    record(await ev(() => window.__re.store.getState().sketchDraft?.sketch.entities.length) === drawnBefore, 'Delete pressed in the Objects panel does not delete what is selected in the open sketch')
    record(await page.$('[data-test=explorer-delete-confirm]') === null, 'and deletes no object either')
    await closeAll()
  }

  // ---- In the CAD workspace the planes are the stage's own, by the same eyes ----
  if (want('planes')) {
    await workspace('reverse')
    await ev(() => { window.__scanruler.view.getState().setReferencePlanes(false); document.querySelector('[data-test=explorer-reference-planes]').open = true })
    await frames()
    record(Object.values(await drawn()).every((on) => !on), 'in the CAD workspace the app does not draw a second set of planes')
    await clickSel('[data-test=explorer-reference-plane-xy-visible]')
    await frames()
    const rows = await page.$$eval('[data-test=plane-row]', (els) => els.map((e) => !e.classList.contains('ghost')))
    record(rows.filter(Boolean).length === 1, `the CAD panel's own plane rows follow the same eyes (${JSON.stringify(rows)})`)
    await shot('cad-reference-plane-xy')
    await clickSel('[data-test=explorer-reference-plane-xy-visible]')
  }

  // ---- Saved with the project ----------------------------------------------------
  if (want('save')) {
    await workspace('elements')
    await ev(() => { const v = window.__scanruler.view.getState(); v.setReferencePlane('xy', true); v.setReferencePlane('xz', false); v.setReferencePlane('yz', true) })
    await clickSel('[data-test="explorer-plane-group"] > summary .explorer-checkbox')
    for (const f of readdirSync(out)) if (f.endsWith('.scanruler')) rmSync(resolve(out, f))
    const cdp = await page.createCDPSession()
    await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: out })
    await clickSel('[data-test="save-project"]')
    for (let n = 0; n < 240 && !readdirSync(out).some((f) => f.endsWith('.scanruler')); n++) await sleep(250)
    const saved = readdirSync(out).find((f) => f.endsWith('.scanruler'))
    record(Boolean(saved), `the project saved (${saved})`)
    if (saved) {
      await sleep(1500)
      await page.reload({ waitUntil: 'networkidle0' })
      await page.waitForSelector('.panel')
      record(JSON.stringify(await eyes()) === '{}', 'a fresh session starts with no reference plane set')
      await openProject(resolve(out, saved))
      record(JSON.stringify(await eyes()) === '{"xy":true,"xz":false,"yz":true}', `reopened, the reference planes are as saved (${JSON.stringify(await eyes())})`)
      record((await core()).elements.filter((e) => e.kind === 'plane').every((e) => !e.visible), 'and the hidden extracted planes are still hidden')
      await workspace('elements')
      await frames()
      record(JSON.stringify(await drawn()) === '{"xy":true,"xz":false,"yz":true}', 'and the view draws them so')
      await shot('reopened')
    }
  }
} catch (error) { record(false, error.stack) }

writeFileSync(resolve(out, 'results.json'), JSON.stringify(results, null, 2))
const failed = results.filter((r) => !r.ok)
console.log(`${results.length - failed.length} of ${results.length} checks passed`)
await finish(browser, consoleErrors)
