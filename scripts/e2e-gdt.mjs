// SPDX-License-Identifier: AGPL-3.0-only
// End-to-end test of GD&T tolerances and limits. On a stepped shaft it builds
// itself — a Ø40 shaft with a Ø20 pin on top, the pin set 0.1 mm off the
// shaft's axis, so the answers are known before the app starts — a
// cylindricity held to a limit it meets, a parallelism of pin to shaft that
// reads zero, a coaxiality that reads Ø 0.200 mm and fails the limit it is
// given, and a diameter with a nominal and a tolerance: judged in the row,
// on the pin and in the copied summary. On the block: a flatness whose tight
// limit fails red and passes once loosened, a parallelism between two faces
// read off the scanned surface, and the datum renamed under it with the pin
// following.
//
// Prereqs: dev server running (npm run dev), Chrome installed.
//   node scripts/e2e-gdt.mjs
// Env: CHROME (chrome.exe path), APP_URL, BLOCK (block scan), SHOT_DIR.
import { existsSync, mkdtempSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writeBinarySTL } from 'meshstep'
import {
  canvasRect,
  check,
  click,
  fail,
  finish,
  launchApp,
  loadScan,
  repoFile,
  rowTexts,
  extractAt,
  openExtract,
  selectByLabel,
  shotPath,
  sleep,
  startDimension,
} from './e2e-lib.mjs'
import { noisyBoxScan } from './e2e-fixtures.mjs'

const REAL_BLOCK = repoFile('block-marius.stl')

// ---- the stepped shaft ------------------------------------------------------

const SHAFT_R = 20
const PIN_R = 10
const PIN_OFFSET = 0.1

/** A shaft of `SHAFT_R` standing 40 mm on z = 0, with a pin of `PIN_R` on
 *  top of it reaching to z = 80, the pin's axis `PIN_OFFSET` off in X.
 *  Rings of vertices every 2 mm so the cylinder fits rest on a surface, and
 *  fans for the end faces. */
function steppedShaft(segments = 240) {
  const pos = []
  const idx = []
  const ring = (r, z, dx) => {
    const start = pos.length / 3
    for (let i = 0; i < segments; i++) {
      const a = (2 * Math.PI * i) / segments
      pos.push(dx + r * Math.cos(a), r * Math.sin(a), z)
    }
    return start
  }
  const tube = (r, z0, z1, dx) => {
    const rings = []
    for (let z = z0; z <= z1 + 1e-9; z += 2) rings.push(ring(r, z, dx))
    for (let k = 0; k + 1 < rings.length; k++) {
      const a = rings[k]
      const b = rings[k + 1]
      for (let i = 0; i < segments; i++) {
        const j = (i + 1) % segments
        idx.push(a + i, a + j, b + i, b + i, a + j, b + j)
      }
    }
    return [rings[0], rings[rings.length - 1]]
  }
  const cap = (ringStart, z, dx, up) => {
    pos.push(dx, 0, z)
    const c = pos.length / 3 - 1
    for (let i = 0; i < segments; i++) {
      const j = (i + 1) % segments
      if (up) idx.push(c, ringStart + i, ringStart + j)
      else idx.push(c, ringStart + j, ringStart + i)
    }
  }
  const [a0, a1] = tube(SHAFT_R, 0, 40, 0)
  cap(a0, 0, 0, false)
  cap(a1, 40, 0, true)
  const [b0, b1] = tube(PIN_R, 40, 80, PIN_OFFSET)
  cap(b0, 40, PIN_OFFSET, false)
  cap(b1, 80, PIN_OFFSET, true)
  return { positions: Float64Array.from(pos), indices: Uint32Array.from(idx) }
}

const dir = mkdtempSync(join(tmpdir(), 'scanruler-gdt-'))
const SHAFT = join(dir, 'shaft.stl')
writeFileSync(SHAFT, Buffer.from(writeBinarySTL(steppedShaft())))
// The real block scan where it is at hand (only a stub is kept since 1.3.69);
// else a box whose faces carry 0.02 mm of noise, so a flatness reads above 0.
let BLOCK = process.env.BLOCK ?? REAL_BLOCK
if (!process.env.BLOCK && !(existsSync(REAL_BLOCK) && statSync(REAL_BLOCK).size > 1000)) {
  BLOCK = join(dir, 'noisy-box.stl')
  writeFileSync(BLOCK, noisyBoxScan().bytes)
}

const { browser, page, consoleErrors } = await launchApp()

const saveEnabled = (timeout = 30_000) =>
  page
    .waitForSelector('[data-test="create-element"]:not([disabled])', { timeout })
    .then(() => true)
    .catch(() => false)
const text = (sel) =>
  page.$eval(sel, (e) => e.textContent.replace(/\s+/g, ' ').trim()).catch(() => null)
const texts = (sel) =>
  page.$$eval(sel, (els) => els.map((e) => e.textContent.replace(/\s+/g, ' ').trim()))
const count = (sel) => page.$$eval(sel, (els) => els.length)
const hasClass = (sel, cls) => page.$eval(sel, (e, c) => e.classList.contains(c), cls)
const mmOf = (t) => parseFloat((t ?? '').match(/(\d+\.\d+)/)?.[1] ?? 'NaN')

/** Replace a field's text: select everything with the keyboard (a triple
 *  click does not select a number input), type, and commit with Enter. */
const setText = async (sel, value) => {
  const el = await page.$(sel)
  if (!el) throw new Error(`no ${sel}`)
  await el.focus()
  await page.keyboard.down('Control')
  await page.keyboard.press('KeyA')
  await page.keyboard.up('Control')
  await page.keyboard.press('Backspace')
  await el.type(String(value))
  await page.keyboard.press('Enter')
  await sleep(150)
}

/** The summary goes to the clipboard, which the page cannot read back here:
 *  keep what was written on the window instead. */
const armClipboard = () =>
  page.evaluate(() => {
    window.__copied = null
    navigator.clipboard.writeText = (t) => {
      window.__copied = t
      return Promise.resolve()
    }
  })
const copySummary = async () => {
  const handle = await page.evaluateHandle(() =>
    [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Copy summary'),
  )
  await handle.click()
  await sleep(200)
  return page.evaluate(() => window.__copied)
}

/** A name as it stands in a regular expression. */
const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** The store id of the element of that name. */
const elementId = (name) => page.evaluate(async (n) => (await import('/src/state/store.ts')).useStore.getState().elements.find((e) => e.name === n)?.id, name)

/** Fit an element at one viewport spot and create it; null if nothing previews. */
async function fitAt(kind, rect, [fx, fy]) {
  // Since the ribbon redesign the side panel's fit keys are not on screen in
  // the desktop layout: an element is extracted at the spot, as in
  // QUICKSURFACE (Main › Extract primitives).
  if (!(await page.$(`[data-test="fit-${kind}"]`).then((h) => h?.isVisible()).catch(() => false))) {
    // An inspection measures the part as it is: Auto Constrain, on by
    // default as in QUICKSURFACE, held the pin (0.1 mm off) on the shaft's
    // axis and read a coaxiality of 0 (1.3.71).
    return extractAt(page, rect.x + rect.w * fx, rect.y + rect.h * fy, kind, { asFound: true })
  }
  await click(page, `[data-test="fit-${kind}"]`)
  await page.mouse.click(rect.x + rect.w * fx, rect.y + rect.h * fy)
  await sleep(350)
  if (await saveEnabled(4_000)) {
    await click(page, '[data-test="create-element"]')
    await sleep(250)
    // The kind stays in hand after Create; put it down, as a dimension or a
    // tolerance is not opened over it.
    await click(page, '[data-test="cancel-draft"]').catch(() => {})
    return true
  }
  await click(page, '[data-test="cancel-draft"]').catch(() => {})
  return false
}

/** Fit an element by clicking the first of the given spots that yields one. */
async function fitElement(kind, rect, spots) {
  for (const spot of spots) if (await fitAt(kind, rect, spot)) return spot
  return null
}

// ============================================================================
// Part 1 — the stepped shaft: known answers
// ============================================================================

await loadScan(page, SHAFT, { settle: 600 })
await armClipboard()
let rect = await canvasRect(page)

// The part is framed broadside, its long axis up the screen or across it:
// sweep both, and tell the shaft from the pin by the diameter each fit
// reports, until one of each has been created.
const named = { shaft: null, pin: null, pinSpot: null }
const spots = [
  [0.5, 0.72], [0.5, 0.28], [0.72, 0.5], [0.28, 0.5],
  [0.5, 0.8], [0.5, 0.2], [0.8, 0.5], [0.2, 0.5],
  [0.5, 0.64], [0.5, 0.36], [0.64, 0.5], [0.36, 0.5],
]
for (const spot of spots) {
  if (named.shaft && named.pin) break
  if (!(await fitAt('cylinder', rect, spot))) continue
  const rows = await rowTexts(page)
  const last = rows[rows.length - 1]
  const name = last.match(/^(Cylinder(?: \d+|\(\d+\)))/)?.[1]
  const d = mmOf(last.match(/Ø ([\d.]+)/)?.[1])
  if (Math.abs(d - 2 * SHAFT_R) < 0.5 && !named.shaft) named.shaft = name
  else if (Math.abs(d - 2 * PIN_R) < 0.5 && !named.pin) { named.pin = name; named.pinSpot = spot }
}
console.log('elements:', JSON.stringify(await rowTexts(page)), JSON.stringify(named))
if (!named.shaft || !named.pin) {
  fail('the shaft and the pin were not both fitted')
  await finish(browser, consoleErrors)
  process.exit(1)
}

// The Analysis tab's Tolerance key (Inspection group) since 1.3.71; the side
// panel's New tolerance key is not on screen in the desktop layout.
await click(page, '[data-test="workspace-deviation"]')
check(
  await page.$eval('[data-test="ribbon-tolerance"]', (b) => !b.disabled),
  'Tolerance is offered once an element exists',
)

// ---- cylindricity of the shaft, held to a limit it meets --------------------
await startDimension(page, 'tolerance')
await page.select('[data-test="tol-type"]', 'form-cylindricity')
await sleep(150)
await selectByLabel(page, '[data-test="tol-ref-0"]', named.shaft)
await sleep(250)
const cyl = mmOf(await text('[data-test="tol-preview"]'))
check(cyl < 0.005, `a tessellated cylinder is cylindrical to within a few microns (${cyl} mm)`)
check(!(await page.$('.draftbox [data-test="verdict"]')), 'no verdict before a limit is typed')
await setText('[data-test="tol-limit"]', 0.01)
await sleep(200)
check(!(await hasClass('[data-test="tol-preview"]', 'over')), 'within its limit the preview stays plain')
const cylVerdict = await text('.draftbox [data-test="verdict"]')
check(/^limit 0\.010 mm · Δ -0\.0\d\d mm$/.test(cylVerdict ?? ''), `the verdict reads the margin: "${cylVerdict}"`)
await click(page, '[data-test="add-tolerance"]')
await sleep(300)
check((await count('[data-test="tolerance-row"]')) === 1, 'the tolerance is listed in its own group')
check((await count('[data-test="dimension-row"]')) === 0, 'and not among the dimensions')
const cylRow = (await texts('[data-test="tolerance-row"]'))[0]
check(/^Cylindricity 1 · Cylindricity/.test(cylRow), `named by its characteristic: "${cylRow.slice(0, 44)}"`)
check((await count('.viewport-label.distance-label')) === 1, 'it has a pin on the part')
check((await count('.viewport-label.distance-label.over')) === 0, 'which is not red')

// ---- parallelism of the pin to the shaft: zero ------------------------------
await startDimension(page, 'tolerance')
await page.select('[data-test="tol-type"]', 'orient-parallelism')
await sleep(150)
await selectByLabel(page, '[data-test="tol-ref-0"]', named.pin)
await selectByLabel(page, '[data-test="tol-ref-1"]', named.shaft)
await sleep(250)
const par = mmOf(await text('[data-test="tol-preview"]'))
check(par < 0.003, `the pin runs parallel to the shaft (${par} mm)`)
const parNote = await text('.draftbox .dro-note')
check(/off parallel/.test(parNote ?? ''), `and the preview says by what angle: "${parNote}"`)
await click(page, '[data-test="add-tolerance"]')
await sleep(300)

// ---- coaxiality: Ø 0.200 mm, over a limit of 0.1 ------------------------------
await startDimension(page, 'tolerance')
await page.select('[data-test="tol-type"]', 'loc-coaxiality')
await sleep(150)
await selectByLabel(page, '[data-test="tol-ref-0"]', named.pin)
await selectByLabel(page, '[data-test="tol-ref-1"]', named.shaft)
await sleep(250)
const coaxText = await text('[data-test="tol-preview"]')
const coax = mmOf(coaxText)
check(/^Ø/.test(coaxText ?? ''), `coaxiality reads as a diameter (${coaxText})`)
check(Math.abs(coax - 2 * PIN_OFFSET) < 0.005, `twice the pin's offset (${coax} mm for ${2 * PIN_OFFSET})`)
await setText('[data-test="tol-limit"]', 0.1)
await sleep(200)
check(await hasClass('[data-test="tol-preview"]', 'over'), 'the preview goes red over a limit of 0.1')
const coaxFail = await text('.draftbox [data-test="fail"]')
check(/0\.100 mm over the limit/.test(coaxFail ?? ''), `the preview says by how much: "${coaxFail}"`)
await click(page, '[data-test="add-tolerance"]')
await sleep(300)
check((await count('[data-test="tolerance-row"]')) === 3, 'three tolerances are listed')
check((await count('.viewport-label.distance-label.over')) === 1, 'one pin on the part reads red')
const coaxPin = (await texts('.viewport-label.distance-label.over'))[0]
check(
  coaxPin.startsWith('Coaxiality 1') && coaxPin.includes(`${named.pin} → ${named.shaft}`) && coaxPin.includes('over the limit'),
  `the red pin names the pin and the shaft and the excess: "${coaxPin}"`,
)
check(!coaxPin.includes('Δ'), 'and does not repeat the excess as a deviation')

// ---- a diameter with a nominal and a tolerance -------------------------------
await startDimension(page)
await page.select('[data-test="dim-type"]', 'size-diameter')
await sleep(150)
await selectByLabel(page, '[data-test="dim-ref-0"]', named.shaft)
await sleep(250)
const dia = mmOf(await text('[data-test="dim-preview"]'))
check(Math.abs(dia - 2 * SHAFT_R) < 0.01, `the diameter previews (${dia} mm)`)
await setText('[data-test="dim-nominal"]', (2 * SHAFT_R + 0.05).toFixed(3))
await sleep(200)
check(!!(await page.$('[data-test="dim-plus"]')), 'a nominal brings up the tolerance fields')
await setText('[data-test="dim-plus"]', 0.01)
await sleep(200)
const diaVerdict = await text('.draftbox [data-test="verdict"]')
check(
  /nominal 40\.050 mm \+0\.010 mm \/ −0\.010 mm · Δ -0\.050 mm/.test(diaVerdict ?? ''),
  `the band is symmetric and the deviation signed: "${diaVerdict}"`,
)
check(await hasClass('[data-test="dim-preview"]', 'over'), 'the diameter is red below the band')
await click(page, '[data-test="add-dimension"]')
await sleep(300)
check((await count('[data-test="dimension-row"]')) === 1, 'the diameter is listed among the dimensions')
check((await count('.viewport-label.distance-label.over')) === 2, 'two pins read red now')

// loosen the band: the diameter passes, the coaxiality still fails
await click(page, '[data-test="edit-dimension"]')
await sleep(200)
await setText('[data-test="dim-plus"]', 0.1)
await sleep(200)
check(!(await hasClass('[data-test="dim-preview"]', 'over')), 'a wider band takes the red off the preview')
await click(page, '[data-test="add-dimension"]')
await sleep(300)
check((await count('.viewport-label.distance-label.over')) === 1, 'one pin reads red once the band is wide enough')
await page.screenshot({ path: shotPath('e2e-gdt-1-shaft.png') })

// ---- the summary -----------------------------------------------------------
const summary = await copySummary()
check(typeof summary === 'string' && summary.length > 0, 'the summary was copied')
check(
  new RegExp(`Cylindricity 1 \\(${esc(named.shaft)}\\) — Cylindricity: 0\\.00\\d mm\\n  limit 0\\.010 mm · Δ -0\\.0\\d\\d mm · PASS`).test(summary),
  'the summary judges the cylindricity as passing',
)
check(
  new RegExp(`Parallelism 1 \\(${esc(named.pin)} → ${esc(named.shaft)}\\) — Parallelism: 0\\.00\\d mm`).test(summary),
  'reports the parallelism with its datum',
)
check(
  new RegExp(`Coaxiality 1 \\(${esc(named.pin)} → ${esc(named.shaft)}\\) — Coaxiality: Ø 0\\.\\d{3} mm\\n  limit 0\\.100 mm · 0\\.\\d{3} mm over the limit · FAIL`).test(summary),
  'judges the coaxiality as failing, saying the excess once',
)
check(
  new RegExp(`Diameter 1 \\(${esc(named.shaft)}\\) — Diameter: 40\\.000 mm\\n  nominal 40\\.050 mm \\+0\\.100 mm / −0\\.100 mm · Δ -0\\.050 mm · PASS`).test(summary),
  'and the diameter as passing',
)
check(/Checked against limits: 3 — 2 pass, 1 fail$/.test(summary.trimEnd()), 'and tallies them at the end')

// ---- Auto Constrain on: the pin held on the shaft's axis, and said so ----------
// Audit roadmap 14 (1.3.74). Extract primitives' Auto Constrain, on by
// default as in QUICKSURFACE, holds a pin made 0.1 mm off the shaft onto the
// shaft's axis: its coaxiality reads 0 by construction. The fit now records
// the hold, and the tolerance read on it says so and what to do.
{
  await openExtract(page)
  const before = (await rowTexts(page)).length
  await page.mouse.click(rect.x + rect.w * named.pinSpot[0], rect.y + rect.h * named.pinSpot[1])
  await sleep(300)
  await click(page, '[data-test="extract-type-cylinder"]:not([disabled])')
  await page.waitForSelector('[data-test="extract-create"]', { visible: true })
  if (!(await page.$eval('[data-test="extract-auto-constrain"]', (e) => e.checked))) {
    await page.click('[data-test="extract-auto-constrain"]')
    await sleep(400)
  }
  await click(page, '[data-test="extract-create"]')
  await sleep(500)
  const rows = await rowTexts(page)
  const held = rows.length > before ? rows[rows.length - 1].match(/^(Cylinder(?: \d+|\(\d+\)))/)?.[1] : null
  check(!!held, `a second pin extracted with Auto Constrain on (${held})`)
  const said = await text('.msg.grow')
  check(/held/i.test(said ?? ''), `the status line names the hold: "${said}"`)
  await click(page, '[data-test="extract-close"]').catch(() => {})
  await sleep(300)
  if (held) {
    await startDimension(page, 'tolerance')
    await page.select('[data-test="tol-type"]', 'loc-coaxiality')
    await sleep(150)
    await selectByLabel(page, '[data-test="tol-ref-0"]', held)
    await selectByLabel(page, '[data-test="tol-ref-1"]', named.shaft)
    await sleep(250)
    const heldCoax = mmOf(await text('[data-test="tol-preview"]'))
    check(heldCoax < 0.005, `held on the shaft's axis, its coaxiality reads 0 (${heldCoax} mm, against ${2 * PIN_OFFSET} as found)`)
    const warn = await text('.draftbox .warnnote')
    check(/Auto Constrain held/.test(warn ?? '') && /can read 0 by construction/.test(warn ?? '') && /Untick Auto Constrain/.test(warn ?? ''), `and the box says why and what to do: "${(warn ?? '').slice(0, 90)}…"`)
    await click(page, '[data-test="cancel-tolerance"]')
    await sleep(250)
  }
}

// ============================================================================
// Part 2 — the block: flatness off a real surface, parallelism, a renamed datum
// ============================================================================

// The shaft's tolerances are unsaved work: the leave-page warning asks.
page.on('dialog', (d) => { if (d.type() === 'beforeunload') void d.accept() })
await page.reload({ waitUntil: 'networkidle0' })
await page.waitForSelector('.panel')
await loadScan(page, BLOCK, { settle: 800 })
rect = await canvasRect(page)
const p1 = await fitElement('plane', rect, [[0.5, 0.5], [0.42, 0.42], [0.58, 0.58], [0.5, 0.35]])
if (!p1) fail('no first plane could be fitted on the block')
const p2 = await fitElement('plane', rect, [[0.25, 0.7], [0.75, 0.3], [0.2, 0.3], [0.8, 0.7], [0.3, 0.5], [0.7, 0.5]])
if (!p2) fail('no second plane could be fitted on the block')

const PLANE1 = (await rowTexts(page)).map((t) => t.match(/^(Plane(?: \d+|\(\d+\)))/)?.[1]).filter(Boolean)[0]
const PLANE2 = (await rowTexts(page)).map((t) => t.match(/^(Plane(?: \d+|\(\d+\)))/)?.[1]).filter(Boolean)[1]
console.log('planes:', PLANE1, PLANE2)

// ---- flatness: a tight limit fails, a loose one passes -----------------------
await startDimension(page, 'tolerance')
await selectByLabel(page, '[data-test="tol-ref-0"]', 'Plane 1')
await sleep(250)
const flat = mmOf(await text('[data-test="tol-preview"]'))
check(flat > 0 && flat < 1, `flatness previews (${flat} mm)`)
await setText('[data-test="tol-limit"]', (flat / 2).toFixed(4))
await sleep(200)
await click(page, '[data-test="add-tolerance"]')
await sleep(300)
check((await count('.viewport-label.distance-label.over')) === 1, 'the flatness pin reads red under a tight limit')
await click(page, '[data-test="edit-tolerance"]')
await sleep(200)
await setText('[data-test="tol-limit"]', (flat * 2).toFixed(4))
await sleep(200)
await click(page, '[data-test="add-tolerance"]')
await sleep(300)
check((await count('.viewport-label.distance-label.over')) === 0, 'and loses the red once the limit is loosened')
const flatRow = (await texts('[data-test="tolerance-row"]'))[0]
check(
  /limit [\d.]+ mm · Δ -[\d.]+ mm/.test(flatRow) && !/over the limit/.test(flatRow),
  `the row reads the margin: "${flatRow.slice(0, 80)}"`,
)

// ---- parallelism off the scanned surface ------------------------------------
await startDimension(page, 'tolerance')
await page.select('[data-test="tol-type"]', 'orient-parallelism')
await sleep(150)
await selectByLabel(page, '[data-test="tol-ref-0"]', 'Plane 2')
await selectByLabel(page, '[data-test="tol-ref-1"]', 'Plane 1')
await sleep(300)
const par2 = mmOf(await text('[data-test="tol-preview"]'))
check(Number.isFinite(par2), `parallelism previews (${par2} mm)`)
check(!(await page.$('.draftbox .warnnote')), 'read off the measured surface, with no patch warning')
await click(page, '[data-test="add-tolerance"]')
await sleep(300)
let pins = await texts('.viewport-label.distance-label')
check(
  pins.some((t) => t.startsWith('Parallelism 1') && t.includes(`${PLANE2} → ${PLANE1}`)),
  `the parallelism pin names both planes: ${JSON.stringify(pins)}`,
)

// ---- rename the datum: the pin and the row follow ---------------------------
// Add leaves the next tolerance box open, and a row picked in the Objects tree
// fills its slot: put it down, then double-click the plane's row, as the
// desktop layout re-opens an element.
await click(page, '[data-test="cancel-tolerance"]')
await sleep(200)
await page.click(`button.explorer-item[data-test="explorer-element-${await elementId(PLANE1)}"]`, { count: 2 })
await sleep(300)
await setText('[data-test="draft-name"]', 'Base')
await click(page, '[data-test="create-element"]')
await sleep(500)
pins = await texts('.viewport-label.distance-label')
check(
  pins.some((t) => t.startsWith('Parallelism 1') && t.includes(`${PLANE2} → Base`)),
  `the pin follows the rename: ${JSON.stringify(pins)}`,
)
const rows = await texts('[data-test="tolerance-row"]')
check(rows.some((t) => t.includes(`${PLANE2} → Base`)), 'and so does the row')
await page.screenshot({ path: shotPath('e2e-gdt-2-block.png') })

// The status strip counts the tolerances apart from the dimensions (1.3.72).
const kinds = await page.evaluate(async () => {
  const { useStore } = await import('/src/state/store.ts')
  const { DIMENSION_TYPES } = await import('/src/core/dimensions.ts')
  const all = useStore.getState().dimensions
  const dims = all.filter((d) => DIMENSION_TYPES.some((t) => t.id === d.type)).length
  return { dims, tols: all.length - dims }
})
const tally = await page.$eval('.strip', (el) => ({
  dims: el.querySelector('[data-test="tally-dimensions"]')?.textContent,
  tols: el.querySelector('[data-test="tally-tolerances"]')?.textContent,
}))
check(kinds.tols > 0 && tally.dims === String(kinds.dims) && tally.tols === String(kinds.tols), `the strip reads DIM ${tally.dims} · GD&T ${tally.tols} (${kinds.dims} dimensions, ${kinds.tols} tolerances)`)

await finish(browser, consoleErrors)
