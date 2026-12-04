// SPDX-License-Identifier: AGPL-3.0-only
// File › Import CAD and File › Export Model, clicked as a user would
// (1.3.96). An IGES file the reference application wrote is imported
// through the menu's own file input and built into bodies; the model is
// then written through the Export Model window in every type it lists, and
// each file that lands on disk is read: the type asked for is the type
// written, only the CAD model is in it, and a type the model holds nothing
// for answers "Nothing has been exported" and writes no file. The IGES and
// the STEP written are imported again and give back the same solids.
//
//   APP_URL=http://localhost:5173 node plugins/reverse/scripts/e2e-export-model.mjs
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { writeBinarySTL } from 'meshstep'
import { awaitDownload, check, click, downloadsTo, finish, launchApp, loadScan, shotPath, sleep } from '../../../scripts/e2e-lib.mjs'
import { openReverse } from './lib.mjs'

// The part imported first: an IGES file the reference application wrote,
// where it is kept beside the tests (it is not part of the published
// source), and otherwise the stand-in this program wrote itself, a box and a
// sheet. OWN_FILES=1 takes the stand-in either way.
const reference = fileURLToPath(new URL('../tests/fixtures/exchange/p04-extrude.iges', import.meta.url))
const own = process.env.OWN_FILES === '1' || !existsSync(reference)
const stem = own ? 'own-part' : 'p04-extrude'
const fixture = (name) => fileURLToPath(new URL(`../tests/fixtures/${own ? 'exchange-own' : 'exchange'}/${name}`, import.meta.url))
const dir = mkdtempSync(join(tmpdir(), 'qs-export-model-'))
const out = join(dir, 'out')
mkdirSync(out)
// KEEP=<folder> keeps a copy of every file written, to open elsewhere.
const keep = process.env.KEEP
if (keep) mkdirSync(keep, { recursive: true })
const empty = () => { for (const f of readdirSync(out)) rmSync(join(out, f)) }

const { browser, page, consoleErrors } = await launchApp({ width: 1600, height: 1000, protocolTimeout: 600_000 })
await downloadsTo(page, out)
// Opening a scan beside unsaved work asks first; the answer here is yes.
const prompts = []
page.on("dialog", (d) => { prompts.push(d.message()); void d.accept() })
await openReverse(page)

const state = () => page.evaluate(() => {
  const s = window.__re.store.getState()
  return { building: s.building, bodies: s.bodies.map((b) => ({ id: b.id, name: b.name, closed: b.closed, surface: !!b.surface, volume: b.volume, faces: b.faces, box: b.box })), features: s.features.map((f) => ({ id: f.id, kind: f.kind, name: f.name })) }
})
const status = () => page.$eval('.strip', (e) => e.textContent ?? '').catch(() => '')
const waitBodies = (n) => page.waitForFunction((n) => !window.__re.store.getState().building && window.__re.store.getState().bodies.length === n, { timeout: 120_000 }, n)

/** File › Import CAD with a file, the Import box confirmed. */
async function importCad(path, expectBodies) {
  await (await page.$('[data-test=import-cad-input]')).uploadFile(path)
  await page.waitForSelector('[data-test=import-editor]', { timeout: 30_000 })
  await page.waitForFunction(() => window.__re.store.getState().preview.status === 'ok', { timeout: 120_000 })
  await click(page, '[data-test=import-create]')
  await waitBodies(expectBodies)
}

/** The Export Model window up and at its first step. It opens on the step
 *  the last export left it at (“working”) and resets in its first effect,
 *  where it also takes the file name in hand: a key pressed in between is
 *  the working step’s, which ignores Escape and Cancel. No person is that
 *  quick; a script on a fast machine is (the first CI run of this check). */
async function exportWindowReady(timeout = 10_000) {
  await page.waitForSelector('[data-test="export-model-dialog"]', { timeout })
  await page.waitForFunction(() => document.activeElement?.id === 'export-model-name', { timeout })
}

/** File › Export Model opened from the app menu. */
async function openExport() {
  await click(page, '[data-app-menu-button]')
  await click(page, '[data-test="menu-export-model"]:not([disabled])')
  await exportWindowReady()
}

/** Pick a type and Save; an STL's tolerance accepted as offered. What
 *  landed on disk, or the notice shown in its place. */
async function exportAs(format, { mapZToY = false, tolerance } = {}) {
  empty()
  await openExport()
  await page.select('[data-test="export-model-type"]', format)
  const name = await page.$eval('[data-test="export-model-name"]', (i) => i.value)
  const boxed = await page.$eval('[data-test="export-model-map"]', (i) => i.checked)
  if (boxed !== mapZToY) await click(page, '[data-test="export-model-map"]')
  await click(page, '[data-test="export-model-save"]:not([disabled])')
  let asked = null
  if (format === 'stl') {
    await page.waitForSelector('[data-test="export-model-tolerance"]', { timeout: 10_000 })
    asked = await page.$eval('[data-test="export-model-tolerance-input"]', (i) => i.value)
    if (tolerance !== undefined) {
      // The box opens with its value selected: typing replaces it.
      await page.keyboard.type(String(tolerance))
    }
    await click(page, '[data-test="export-model-tolerance-ok"]:not([disabled])')
  }
  // Either the window closes with a file written, or a notice stands.
  for (let i = 0; i < 600; i++) {
    await sleep(100)
    const notice = await page.$('[data-test="export-model-notice"]')
    if (notice) {
      const message = await page.$eval('[data-test="export-model-message"]', (e) => e.textContent)
      await click(page, '[data-test="export-model-ok"]')
      await sleep(150)
      return { name, asked, message, file: null, files: readdirSync(out) }
    }
    if (!(await page.$('[data-test="export-model-dialog"]')) && !(await page.$('[data-test="export-model-tolerance"]'))) break
  }
  const ext = name.slice(name.lastIndexOf('.'))
  const file = await awaitDownload(out, ext)
  if (keep && file) copyFileSync(join(out, file), join(keep, `${format}${mapZToY ? '-zy' : ''}-${file}`))
  return { name, asked, message: null, file, bytes: file ? readFileSync(join(out, file)) : null, text: file ? readFileSync(join(out, file), 'latin1') : '', status: await status() }
}

// ---- Import CAD: an IGES file (the reference application's, or the stand-in) ----------
check((await page.$eval('[data-test=import-cad-input]', (i) => i.accept)) === '.step,.stp,.iges,.igs', 'Import CAD’s picker offers STEP and IGES')
await importCad(fixture(`${stem}.iges`), 2)
let st = await state()
const first = st.bodies.find((b) => b.closed)
const sheet = st.bodies.find((b) => !b.closed)
// The faces as the STEP file of the same part counts them.
const faceCount = (readFileSync(fixture(`${stem}-ap214.stp`), 'latin1').match(/ADVANCED_FACE\s*\(/g) ?? []).length
check(st.bodies.every((b) => b.name.startsWith(stem + ' ') && /^[0-9]$/.test(b.name.slice(stem.length + 1))), `the bodies are named after the file, without its extension (${st.bodies.map((b) => b.name).join(', ')})`)
check(st.features.some((f) => f.kind === 'import' && f.name === stem), 'the Import feature is named after the IGES file')
check(first !== undefined && !first.surface && first.volume > 0 && sheet !== undefined && sheet.surface, `the IGES file’s two groups of loose faces come in as the part’s two bodies: a closed solid (${first?.faces} faces, ${first?.volume.toFixed(1)} mm³) and a surface (${sheet?.faces} face)`)
await page.screenshot({ path: shotPath('export-model-imported-iges.png') })

// ---- the window ------------------------------------------------------------------------
await openExport()
const labels = await page.$$eval('[data-test="export-model-type"] option', (os) => os.map((o) => o.textContent))
check(JSON.stringify(labels) === JSON.stringify(['STEP AP242 (*.stp)', 'STEP AP214 International Standard (*.stp)', 'STEP AP203 (*.stp)', 'IGES File (*.iges)', 'IGS File (*.igs)', 'STL Binary File (*.stl)', 'AutoCAD Drawing Exchange (Sketches only) (*.dxf)', 'Freeform surfaces as quads (*.obj)', 'Scan or Sketch points (*.asc)']), 'the type list is the reference’s, in its order')
check((await page.$eval('[data-test="export-model-type"]', (s) => s.value)) === 'step-ap214', 'STEP AP214 is offered first')
check(/\.stp$/.test(await page.$eval('[data-test="export-model-name"]', (i) => i.value)), 'the file name carries the type’s extension')
await page.select('[data-test="export-model-type"]', 'iges')
check(/\.iges$/.test(await page.$eval('[data-test="export-model-name"]', (i) => i.value)), 'picking IGES changes the name’s extension to .iges')
check(/never|not written here/.test(await page.$eval('[data-test="export-model-holds"]', (e) => e.textContent)), 'the window says the scan’s mesh is not written')
check((await page.$('[data-test="export-model-map"]')) !== null, 'Map Z to Y Axis is offered')
await page.screenshot({ path: shotPath('export-model-dialog.png') })
await page.select('[data-test="export-model-type"]', 'step-ap214')
await click(page, '[data-test="export-model-cancel"]')
check((await page.$('[data-test="export-model-dialog"]')) === null && readdirSync(out).length === 0, 'Cancel closes the window and writes nothing')

// ---- STEP under each protocol ----------------------------------------------------------
const schemaOf = (text) => /FILE_SCHEMA\s*\(\s*\(\s*'([^']*)'/.exec(text)?.[1] ?? ''
const steps = {}
for (const [format, want] of [['step-ap214', /AUTOMOTIVE_DESIGN/], ['step-ap203', /CONFIG_CONTROL_DESIGN/], ['step-ap242', /AP242_MANAGED_MODEL_BASED_3D_ENGINEERING/]]) {
  const r = await exportAs(format)
  steps[format] = r
  check(r.file !== null && /^ISO-10303-21;/.test(r.text), `${format}: a STEP file is written (${r.file})`)
  check(want.test(schemaOf(r.text)), `${format}: its header says ${schemaOf(r.text)}`)
  check((r.text.match(/MANIFOLD_SOLID_BREP\s*\(/g) ?? []).length === 1 && (r.text.match(/ADVANCED_FACE\s*\(/g) ?? []).length === faceCount, `${format}: it holds the one solid and the surface as exact faces (${(r.text.match(/ADVANCED_FACE\s*\(/g) ?? []).length} faces)`)
  check(/exported to/.test(r.status) && /STEP/.test(r.status), `${format}: the status line says what was written (${r.status.slice(0, 90)})`)
}

// ---- IGES, under both extensions -------------------------------------------------------
const iges = await exportAs('iges')
check(iges.file !== null && iges.file.endsWith('.iges'), `IGES File: an .iges file is written (${iges.file})`)
const igesLines = iges.text.split(/\r?\n/).filter((l) => l.length > 0)
check(igesLines.length > 20 && igesLines.every((l) => l.length === 80), `it is 80-column IGES (${igesLines.length} lines)`)
const directory = igesLines.filter((l) => l[72] === 'D')
const typesIn = (lines) => lines.filter((_, i) => i % 2 === 0).map((l) => Number(l.slice(0, 8)))
const kinds = typesIn(directory)
check(kinds.filter((t) => t === 144).length === faceCount, `it holds a trimmed surface for each of the ${faceCount} faces (${kinds.filter((t) => t === 144).length})`)
check(kinds.filter((t) => t === 402).length === 2, 'each body’s faces are a group (402), as the reference groups them')
const igs = await exportAs('igs')
check(igs.file !== null && igs.file.endsWith('.igs'), `IGS File: an .igs file is written (${igs.file})`)
check(JSON.stringify(typesIn(igs.text.split(/\r?\n/).filter((l) => l[72] === 'D'))) === JSON.stringify(kinds), 'the .igs holds the same entities as the .iges')
writeFileSync(join(dir, 'ours.igs'), igs.bytes)
writeFileSync(join(dir, 'ours-ap203.stp'), steps['step-ap203'].bytes)

// ---- STL: the tolerance asked, the model's triangles and no scan ----------------------
const stl = await exportAs('stl')
check(stl.asked === '0.01', `STL mesh creation asks the tolerance, 0.01 mm offered (${stl.asked})`)
const tri = stl.bytes ? stl.bytes.readUInt32LE(80) : 0
check(stl.file !== null && stl.bytes.length === 84 + tri * 50 && tri > 0, `a binary STL is written (${tri} triangles)`)
const coarse = await exportAs('stl', { tolerance: 0.5 })
const triCoarse = coarse.bytes ? coarse.bytes.readUInt32LE(80) : 0
check(triCoarse > 0 && triCoarse <= tri, `a coarser tolerance writes no more triangles (${triCoarse} at 0.5 against ${tri} at 0.01)`)

// ---- nothing of the kind ---------------------------------------------------------------
for (const format of ['dxf', 'obj', 'asc']) {
  const r = await exportAs(format)
  check(r.message === 'Nothing has been exported' && r.files.length === 0, `${format}: with no sketch, freeform or scan the answer is “Nothing has been exported”, and no file is written`)
}

// ---- Map Z to Y Axis -------------------------------------------------------------------
const turned = await exportAs('step-ap214', { mapZToY: true })
check(turned.file !== null && /Z mapped to the Y axis/.test(turned.status), 'Map Z to Y Axis is said in the status line')
writeFileSync(join(dir, 'turned.stp'), turned.bytes)
await openExport()
check(await page.$eval('[data-test="export-model-map"]', (i) => i.checked), 'the window remembers Map Z to Y Axis')
await click(page, '[data-test="export-model-map"]')
await click(page, '[data-test="export-model-cancel"]')

// ---- the files written, imported again -------------------------------------------------
await importCad(join(dir, 'ours.igs'), 4)
st = await state()
const again = st.bodies.slice(2).find((b) => b.closed) ?? { closed: false, volume: 0, faces: 0 }
check(st.bodies.slice(2).filter((b) => !b.closed && b.surface).length === 1, 'our IGES gives the surface back as a surface of its own')
check(again.closed && Math.abs(again.volume - first.volume) / first.volume < 1e-5 && again.faces === first.faces, `our IGES imports as the same closed solid (${again.volume.toFixed(3)} against ${first.volume.toFixed(3)} mm³, ${again.faces} faces)`)
await importCad(join(dir, 'ours-ap203.stp'), 6)
st = await state()
const from203 = st.bodies.slice(4).find((b) => b.closed)
check(from203 !== undefined && Math.abs(from203.volume - first.volume) / first.volume < 1e-6, 'our STEP AP203 imports as the same closed solid and surface')
await importCad(join(dir, 'turned.stp'), 8)
st = await state()
const turnedBody = st.bodies.slice(6).find((b) => b.closed) ?? first
const size = (b) => b.box.max.map((v, i) => v - b.box.min[i])
const a = size(first)
const t = size(turnedBody)
check(Math.abs(t[0] - a[0]) < 1e-4 && Math.abs(t[1] - a[2]) < 1e-4 && Math.abs(t[2] - a[1]) < 1e-4, `the file written with Map Z to Y Axis has the part’s Z extent along Y (${t.map((v) => v.toFixed(2))} against ${a.map((v) => v.toFixed(2))})`)
check(turnedBody !== first && Math.abs(turnedBody.volume - first.volume) / first.volume < 1e-6 && turnedBody.closed, 'turned, not mirrored: the same closed solid')

// ---- a scan beside the model: only the points are the scan's --------------------------
const stlAlone = await exportAs('stl', { tolerance: 0.5 })
const grid = []
const idx = []
const N = 20
for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) grid.push(i, j, Math.sin(i / 3) + Math.cos(j / 4))
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * (N + 1) + i; idx.push(k, k + 1, k + N + 2, k, k + N + 2, k + N + 1) }
const scanPath = join(dir, 'patch.stl')
writeFileSync(scanPath, Buffer.from(writeBinarySTL({ positions: new Float32Array(grid), indices: new Uint32Array(idx) })))
await loadScan(page, scanPath)
await sleep(500)
const withScan = await exportAs('step-ap214')
check((withScan.text.match(/MANIFOLD_SOLID_BREP\s*\(/g) ?? []).length === 4 && (withScan.text.match(/ADVANCED_FACE\s*\(/g) ?? []).length === 4 * faceCount && !/TRIANGULATED|TESSELLATED/.test(withScan.text), 'with a scan open, the STEP file still holds the four solids and four surfaces, and no mesh')
const stlWithScan = await exportAs('stl', { tolerance: 0.5 })
check(stlAlone.bytes !== null && stlWithScan.bytes.equals(stlAlone.bytes), `the model STL is byte for byte the one written before the scan was opened: the bodies’ ${stlWithScan.bytes.readUInt32LE(80)} triangles and none of the scan’s 800`)
const asc = await exportAs('asc')
const ascLines = asc.text.trim().split(/\r?\n/)
check(asc.file !== null && ascLines.length === (N + 1) * (N + 1) && ascLines.every((l) => /^-?\d+\.\d{6},-?\d+\.\d{6},-?\d+\.\d{6}$/.test(l)), `Scan or Sketch points writes the scan’s ${(N + 1) * (N + 1)} vertices as x,y,z (${ascLines.length} lines)`)

// ---- Export Scan Data: the mesh, as PLY and OBJ too ------------------------------------
const scanAs = async (format, ext) => {
  empty()
  await click(page, '[data-app-menu-button]')
  await click(page, '[data-test="menu-export-scan"]:not([disabled])')
  await click(page, `[data-test="menu-export-scan-${format}"]`)
  const name = await awaitDownload(out, ext)
  return name ? { name, bytes: readFileSync(join(out, name)), size: statSync(join(out, name)).size } : null
}
const ply = await scanAs('ply', '.ply')
const plyHead = ply ? ply.bytes.subarray(0, 400).toString('latin1') : ''
check(ply !== null && /^ply\nformat binary_little_endian 1\.0\n/.test(plyHead) && new RegExp(`element vertex ${(N + 1) * (N + 1)}\\n`).test(plyHead) && /element face 800\n/.test(plyHead), 'Export Scan Data › PLY writes the mesh indexed: 441 vertices, 800 faces')
const obj = await scanAs('obj', '.obj')
const objText = obj ? obj.bytes.toString('latin1') : ''
check(obj !== null && (objText.match(/^v /gm) ?? []).length === (N + 1) * (N + 1) && (objText.match(/^f /gm) ?? []).length === 800, 'Export Scan Data › OBJ writes 441 vertices and 800 faces')
const scanStl = await scanAs('stl', '.stl')
check(scanStl !== null && scanStl.bytes.readUInt32LE(80) === 800, 'Export Scan Data › STL still writes the 800 triangles')

// ---- the ribbon's Export opens the same window -----------------------------------------
await click(page, '[data-test="ribbon-export"]:not([disabled])').catch(() => {})
const fromRibbon = await exportWindowReady(5_000).then(() => true).catch(() => false)
check(fromRibbon, 'the ribbon’s Export Model › Export opens the Export Model window')
if (fromRibbon) {
  await page.keyboard.press('Escape')
  const shut = await page.waitForFunction(() => document.querySelector('[data-test="export-model-dialog"]') === null, { timeout: 3_000 }).then(() => true).catch(() => false)
  if (!shut) console.log('  still open:', await page.evaluate(() => [document.activeElement?.outerHTML.slice(0, 140), document.querySelector('[data-test="export-model-dialog"]')?.textContent.slice(0, 200)]))
  check(shut, 'Escape closes it')
}
// Enter on a button is that button: with Cancel in focus it cancels, it does
// not save (it saved until 1.3.96, the window taking the key first).
{
  const before = readdirSync(out).length
  await openExport()
  await page.focus('[data-test="export-model-cancel"]')
  await page.keyboard.press('Enter')
  const shut = await page.waitForFunction(() => document.querySelector('[data-test="export-model-dialog"]') === null && document.querySelector('[data-test="export-model-tolerance"]') === null, { timeout: 3_000 }).then(() => true).catch(() => false)
  await new Promise((r) => setTimeout(r, 600))
  check(shut && readdirSync(out).length === before, 'Enter on Cancel closes the window and writes nothing')
}
// The window opens on its first step whatever its last export left it at
// (1.3.98): Escape pressed the moment it is up, with no wait for it to
// settle, closes it. Until then the first frame after a good export was
// still the "working" step, deaf to Escape and Cancel (1.3.97's first CI run).
{
  let shut = 0
  let live = 0
  const ROUNDS = 4
  for (let i = 0; i < ROUNDS; i++) {
    const wrote = await exportAs('step-ap214')
    if (!wrote.file) break
    await click(page, '[data-app-menu-button]')
    await click(page, '[data-test="menu-export-model"]:not([disabled])')
    await page.waitForSelector('[data-test="export-model-dialog"]', { timeout: 10_000 })
    if (await page.$eval('[data-test="export-model-cancel"]', (b) => !b.disabled).catch(() => false)) live++
    await page.keyboard.press('Escape')
    const gone = await page.waitForFunction(() => document.querySelector('[data-test="export-model-dialog"]') === null, { timeout: 2_000 }).then(() => true).catch(() => false)
    if (gone) shut++
    else await click(page, '[data-test="export-model-cancel"]:not([disabled])').catch(() => {})
  }
  check(shut === ROUNDS && live === ROUNDS, `after an export the window opens on its first step: Escape at once closes it (${shut} of ${ROUNDS}, Cancel live ${live})`)
}
// ---- fitted primitives go out with the model, as the reference's do ---------------------
// A cylinder and a plane as Extract Primitives leaves them: elements, not bodies.
await page.evaluate(() => {
  const none = { sigma: 0, usedPoints: 0, regionSize: 0 }
  const made = (id, kind, name, fit) => ({ id, kind, name, color: '#3a7d44', status: 'done', visible: true, source: { type: 'constructed', method: `${kind}-coords`, refs: [], params: [] }, fit: { kind, ...fit, ...none } })
  window.__scanruler.measure.setState((s) => ({
    elements: [
      ...s.elements,
      made(901, 'cylinder', 'Fitted cylinder', { center: [200, 0, 5], axis: [0, 0, 1], radius: 3, length: 10, coverage: 360 }),
      made(902, 'plane', 'Fitted plane', { center: [200, 40, 0], normal: [0, 0, 1], basisU: [1, 0, 0], basisV: [0, 1, 0], extentU: 6, extentV: 4 }),
      made(903, 'line', 'Fitted line', { center: [200, 80, 5], dir: [1, 0, 0], length: 24 }),
    ],
  }))
})
const solidsOf = (text) => (text.match(/MANIFOLD_SOLID_BREP\s*\(/g) ?? []).length
const facesOf = (text) => (text.match(/ADVANCED_FACE\s*\(/g) ?? []).length
const withPrimitives = await exportAs('step-ap214')
check(solidsOf(withPrimitives.text) === 5 && facesOf(withPrimitives.text) === 4 * faceCount + 4 && /PRODUCT\s*\(\s*'Fitted cylinder'/.test(withPrimitives.text) && /PRODUCT\s*\(\s*'Fitted plane'/.test(withPrimitives.text), `a fitted cylinder and a fitted plane are written with the model: a fifth solid and a face, each a part under its name (${solidsOf(withPrimitives.text)} solids, ${facesOf(withPrimitives.text)} faces)`)
check(/2 fitted primitives/.test(withPrimitives.status), `the status line counts them (${withPrimitives.status.replace(/\s+/g, ' ').slice(0, 120)})`)
const igesWith = await exportAs('igs')
check(igesWith.file !== null && (igesWith.text.match(/^ {5}144/gm) ?? []).length >= 4 * faceCount + 4, 'the IGES file holds their faces too')
// A fitted line goes out with the model's IGES, and with no other format:
// the reference lists the lines it extracted beside the faces of its IGES.
{
  const lines = igesWith.text.split(/\r?\n/)
  const directory = lines.filter((l) => l[72] === 'D')
  // A curve of its own is a member of the file's group: status 00020000.
  const loose = []
  for (let i = 0; i + 1 < directory.length; i += 2) if (Number(directory[i].slice(0, 8)) === 110 && directory[i].slice(64, 72) === '00020000') loose.push(Number(directory[i].slice(8, 16)))
  const params = lines.filter((l) => l[72] === 'P')
  const text = loose.length === 1 ? params[loose[0] - 1].slice(0, 64).replace(/\s+/g, '') : ''
  const at = text.replace(/;$/, '').split(',').slice(1).map(Number)
  check(loose.length === 1 && JSON.stringify(at) === JSON.stringify([188, 80, 5, 212, 80, 5]), `the fitted line is in the IGES file, end to end, a member of its group (${text})`)
  check(/1 fitted line/.test(igesWith.status), `and the status line counts it (${igesWith.status.replace(/\s+/g, ' ').slice(0, 140)})`)
  check(!/Fitted line/.test(withPrimitives.text) && solidsOf(withPrimitives.text) === 5, 'the STEP file holds no line: its bodies and primitives only')
}
const stlWith = await exportAs('stl', { tolerance: 0.5 })
check(stlWith.bytes !== null && stlWith.bytes.readUInt32LE(80) > stlAlone.bytes.readUInt32LE(80), `and the STL their triangles (${stlWith.bytes?.readUInt32LE(80)} against ${stlAlone.bytes.readUInt32LE(80)})`)
// What is hidden is not written: one element's eye, then the elements' switch.
await page.evaluate(() => window.__scanruler.measure.setState((s) => ({ elements: s.elements.map((e) => (e.id === 902 ? { ...e, visible: false } : e)) })))
const planeHidden = await exportAs('step-ap214')
check(solidsOf(planeHidden.text) === 5 && !/Fitted plane/.test(planeHidden.text) && /Fitted cylinder/.test(planeHidden.text), 'a hidden primitive is left out, as a hidden body is')
await page.evaluate(() => window.__scanruler.measure.getState().setElementsHidden(true))
const allHidden = await exportAs('step-ap214')
check(solidsOf(allHidden.text) === 4 && !/Fitted cylinder/.test(allHidden.text), 'with the elements hidden, the file is the bodies alone')
await page.evaluate(() => { window.__scanruler.measure.getState().setElementsHidden(false); window.__scanruler.measure.setState((s) => ({ elements: s.elements.filter((e) => e.id < 900) })) })

// ---- a body that is neither a closed solid nor a surface is left out, and said so (1.3.97) ----
{
  const whole = await exportAs('step-ap214')
  const was = await page.evaluate(() => {
    const first = window.__re.store.getState().bodies.find((b) => b.closed)
    window.__re.store.setState((s) => ({ bodies: s.bodies.map((b) => (b.id === first.id ? { ...b, closed: false, surface: false } : b)) }))
    return first.id
  })
  const less = await exportAs('step-ap214')
  check(solidsOf(less.text) === solidsOf(whole.text) - 1 && /1 body that is not closed left out/.test(less.status), `a body left open is not written, and the status line says so (${less.status.replace(/\s+/g, ' ').slice(0, 200)})`)
  await page.evaluate((id) => window.__re.store.setState((s) => ({ bodies: s.bodies.map((b) => (b.id === id ? { ...b, closed: true } : b)) })), was)
  const again = await exportAs('step-ap214')
  check(solidsOf(again.text) === solidsOf(whole.text) && !/left out/.test(again.status), 'closed again, it is written and nothing is said')
  // The header names this program, as the reference names itself in its own.
  check(/FILE_DESCRIPTION\(\('Quick Scan Model'\)/.test(again.text) && /FILE_NAME\('Quick Scan Shape Model',[^;]*'Quick Scan',\s*'Unknown'\)/.test(again.text) && /Open CASCADE STEP processor/.test(again.text), 'the STEP header names Quick Scan, and the processor that wrote it')
}

// ---- saved, closed and opened again: the imports and what they export are the same ------
// The IGES file's text is kept inside the project (as STEP), so the bodies
// are built again from the project alone, and the model written from the
// reopened project is the model written before it was saved.
{
  const before = await state()
  const stepBefore = await exportAs('step-ap214')
  empty()
  await page.waitForFunction(() => !document.querySelector('[data-test=save-project]')?.disabled, { timeout: 20_000 })
  await click(page, '[data-test=save-project]')
  const saved = await awaitDownload(out, '.scanruler')
  check(saved !== null, `Save writes the project (${saved})`)
  if (saved) {
    const projectFile = join(dir, 'reopen.scanruler')
    copyFileSync(join(out, saved), projectFile)
    if (keep) copyFileSync(projectFile, join(keep, 'export-model.scanruler'))
    await page.reload({ waitUntil: 'networkidle0' })
    await downloadsTo(page, out)
    await (await page.$('[data-test=project-input]')).uploadFile(projectFile)
    const built = await page.waitForFunction((n) => { const r = window.__re?.store.getState(); return !!r && !r.building && r.kernelStatus === 'ready' && r.bodies.length === n }, { timeout: 180_000, polling: 300 }, before.bodies.length).then(() => true).catch(() => false)
    const after = built ? await state() : { bodies: [], features: [] }
    const brief = (st) => JSON.stringify(st.bodies.map((b) => [b.name, b.closed, b.surface, b.faces, +b.volume.toFixed(6)]))
    check(built && brief(after) === brief(before), `the reopened project builds the same ${before.bodies.length} bodies: names, solid or surface, faces and volumes`)
    check(JSON.stringify(after.features) === JSON.stringify(before.features), `and holds the same features (${before.features.map((f) => f.kind).join(', ')})`)
    const stepAfter = built ? await exportAs('step-ap214') : { text: '' }
    const shape = (text) => text.replace(/FILE_NAME\s*\([^;]*;/, '').replace(/\s+/g, ' ')
    check(solidsOf(stepAfter.text) === solidsOf(stepBefore.text) && facesOf(stepAfter.text) === facesOf(stepBefore.text) && shape(stepAfter.text).length === shape(stepBefore.text).length, `the STEP file written from the reopened project is the one written before saving (${solidsOf(stepAfter.text)} solids, ${facesOf(stepAfter.text)} faces, ${stepAfter.text.length} bytes against ${stepBefore.text.length})`)
  }
}

await page.screenshot({ path: shotPath('export-model-end.png') })

await finish(browser, consoleErrors)
