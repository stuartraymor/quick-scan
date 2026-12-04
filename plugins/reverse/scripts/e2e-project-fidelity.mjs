// SPDX-License-Identifier: AGPL-3.0-only
// Save, reopen and save again, the whole project compared (1.3.66 audit).
//
// For each project (a Quick Scan .scanruler or a QUICKSURFACE .qsf), opened
// through the public Open path: wait for the CAD rebuild, then record what
// the person has in front of them — the scan, every fitted element, every
// feature as saved, every body built (volume, faces, triangles, box,
// closed/surface, visibility, name, colour), the parameters, the display
// switches, the Objects and History panels' rows and eyes — and export the
// visible bodies to STEP with Quick Scan's read-back check. Save; reload the
// page; open the saved file; record and export again; compare. Then save a
// second time and compare the two project.json files.
//
//   APP_URL=http://localhost:5207/ node plugins/reverse/scripts/e2e-project-fidelity.mjs <file> [<file> …]
// Env: OUT (report path; default e2e-out/project-fidelity.json).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { unzipSync, strFromU8 } from 'fflate'
import { launchApp, check, finish, shotPath } from '../../../scripts/e2e-lib.mjs'

const files = process.argv.slice(2)
if (!files.length) { console.error('usage: e2e-project-fidelity.mjs <project> [...]'); process.exit(2) }
const OUT = process.env.OUT ?? shotPath('project-fidelity.json')
mkdirSync(dirname(OUT), { recursive: true })

const { browser, page, consoleErrors } = await launchApp({ width: 1600, height: 1000, protocolTimeout: 1_200_000 })
page.on('dialog', (d) => d.accept())
const report = []

// Saving: the app hands the file to an anchor's click through a Blob URL.
async function captureSave() {
  await page.evaluate(() => {
    window.__savedBlob = null
    if (!window.__saveHooked) {
      const create = URL.createObjectURL
      URL.createObjectURL = (b) => { if (b instanceof Blob && b.size > 0 && (!b.type || /zip|octet|scanruler/.test(b.type) || b.size > 1000)) window.__savedBlob = b; return create(b) }
      HTMLAnchorElement.prototype.click = function () {}
      window.__saveHooked = true
    }
  })
  await page.waitForFunction(() => !document.querySelector('[data-test=save-project]')?.disabled, { timeout: 120_000 })
  await page.click('[data-test=save-project]')
  await page.waitForFunction(() => window.__savedBlob instanceof Blob, { timeout: 300_000 })
  // Base64, not an array of numbers: a large project overflows the protocol's array limit.
  const b64 = await page.evaluate(() => new Promise((resolve) => { const r = new FileReader(); r.onload = () => resolve(String(r.result).split(',')[1]); r.readAsDataURL(window.__savedBlob) }))
  return new Uint8Array(Buffer.from(b64, 'base64'))
}

async function settle() {
  // The kernel up, a build landed and nothing building for two seconds.
  let last = -1
  for (let quiet = 0; quiet < 4;) {
    await page.waitForFunction(() => {
      const re = window.__re?.store?.getState?.()
      if (!re) return false
      if (re.features.length === 0 && re.rolledBack.length === 0) return true
      // Sketches alone build nothing: the CAD kernel stays unloaded.
      if ([...re.features, ...re.rolledBack].every((f) => f.kind === 'sketch') && re.kernelStatus === 'idle') return true
      return re.kernelStatus === 'ready' && !re.building && (re.bodiesVersion > 0 || !!re.buildError)
    }, { timeout: 900_000, polling: 500 })
    const v = await page.evaluate(() => window.__re.store.getState().bodiesVersion)
    quiet = v === last ? quiet + 1 : 0
    last = v
    await new Promise((r) => setTimeout(r, 500))
  }
}

async function dump() {
  return page.evaluate(async () => {
    const r12 = (_k, x) => (typeof x === 'number' ? (Number.isFinite(x) ? +x.toPrecision(11) : String(x)) : ArrayBuffer.isView(x) ? `[${x.length}]` : x)
    const clean = (v) => JSON.parse(JSON.stringify(v ?? null, r12))
    const m = window.__scanruler.measure.getState()
    const re = window.__re.store.getState()
    const shell = window.__scanruler.shell?.getState?.() ?? {}
    const rows = (sel) => [...document.querySelectorAll(sel)].map((r) => {
      const box = r.querySelector('input[type=checkbox]')
      return `${r.textContent.trim().replace(/\s+/g, ' ')}${box ? (box.checked ? ' [x]' : ' [ ]') : ''}`
    })
    let step = null
    const ids = re.bodies.filter((b) => b.visible).map((b) => b.id)
    if (ids.length && window.__re.session?.stepFile) {
      try {
        const f = await window.__re.session.stepFile(ids, true)
        // The header carries the time of writing; the data section is the model.
        const data = f.text.slice(f.text.indexOf('DATA;'))
        let h = 0
        for (let i = 0; i < data.length; i++) h = (Math.imul(h, 31) + data.charCodeAt(i)) | 0
        step = { bytes: f.text.length, dataHash: h, check: clean(f.check), mended: clean(f.mended) }
      } catch (e) { step = { error: String(e?.message ?? e) } }
    }
    return {
      scan: { file: m.fileName, vertices: m.vertexCount, triangles: m.triangleCount, alignment: clean(m.appliedAlignment), hidden: m.scanHidden ?? null },
      elements: clean(m.elements.map((e) => ({ id: e.id, kind: e.kind, name: e.name, color: e.color, visible: e.visible, locked: e.locked, status: e.status, source: e.source, fit: e.fit }))),
      dimensions: clean(m.dimensions),
      sections: clean((m.sections ?? []).map((s) => ({ ...s, cut: undefined, cutKey: undefined }))),
      features: clean([...re.features, ...re.rolledBack].map((f) => ({ ...f, sketch: f.sketch ? { entities: f.sketch.entities, constraints: f.sketch.constraints } : undefined }))),
      rolledBack: re.rolledBack.length,
      bodies: clean(re.bodies.map((b) => ({ id: b.id, name: b.name, label: b.label, color: b.color, visible: b.visible, volume: b.volume, faces: b.faces, closed: b.closed, surface: !!b.surface, box: b.box }))),
      buildError: re.buildError ?? null,
      part: clean({ hiddenBodies: re.hiddenBodies, bodyStyles: re.bodyStyles, bodyFolders: re.bodyFolders, parameters: re.parameters, scanSeeThrough: re.scanSeeThrough, bodiesSeeThrough: re.bodiesSeeThrough, overlapsShown: re.overlapsShown, scanHidden: re.scanHidden, bodiesHidden: re.bodiesHidden, elementsShown: re.elementsShown }),
      hiddenTriangles: shell.hiddenTriangles ?? null,
      objects: rows('.object-explorer .explorer-row'),
      history: rows('[data-test=feature-row], .history-row'),
      title: document.title,
      step,
    }
  })
}

function diff(a, b, path = '', out = []) {
  if (out.length > 30) return out
  if (JSON.stringify(a) === JSON.stringify(b)) return out
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) diff(a[k], b[k], `${path}.${k}`, out)
    return out
  }
  out.push(`${path}: ${JSON.stringify(a)?.slice(0, 200)} → ${JSON.stringify(b)?.slice(0, 200)}`)
  return out
}

// Opening goes through the Open command's own file input, the file on disk.
const TMP = join(tmpdir(), `qs-fidelity-${process.pid}`)
mkdirSync(TMP, { recursive: true })
async function open(bytes, name) {
  await page.reload({ waitUntil: 'networkidle0' })
  await page.waitForSelector('.panel')
  const path = join(TMP, name)
  writeFileSync(path, bytes)
  const input = await page.$('[data-test=project-input]')
  await input.uploadFile(path)
  await page.waitForFunction(() => (window.__scanruler.measure.getState().vertexCount ?? 0) > 0 || (window.__re?.store?.getState?.().features.length ?? 0) > 0, { timeout: 600_000 })
  await settle()
}

for (const file of files) {
  const name = basename(file)
  const entry = { file, ok: false }
  report.push(entry)
  try {
    const t0 = Date.now()
    await open(readFileSync(file), name)
    entry.openSeconds = (Date.now() - t0) / 1000
    const a = await dump()
    await page.screenshot({ path: shotPath(`fidelity-${name}-a.png`) })
    const saved1 = await captureSave()
    const t1 = Date.now()
    await open(saved1, name.replace(/\.(qsf|scanruler)$/i, '') + '-roundtrip.scanruler')
    entry.reopenSeconds = (Date.now() - t1) / 1000
    const b = await dump()
    await page.screenshot({ path: shotPath(`fidelity-${name}-b.png`) })
    const saved2 = await captureSave()
    const z1 = unzipSync(saved1), z2 = unzipSync(saved2)
    const j1 = JSON.parse(strFromU8(z1['project.json'])), j2 = JSON.parse(strFromU8(z2['project.json']))
    // name and title follow the file the project was saved as.
    for (const j of [j1, j2]) { delete j.name }
    const stateDiff = diff({ ...a, title: undefined }, { ...b, title: undefined })
    const fileDiff = diff(j1, j2)
    // Every other member — the scan, the archived QSF, the STEP files — the
    // same bytes after the round trip.
    const same = (x, y) => x.length === y.length && x.every((v, i) => v === y[i])
    for (const m of new Set([...Object.keys(z1), ...Object.keys(z2)])) {
      if (m === 'project.json') continue
      if (!z1[m] || !z2[m]) fileDiff.push(`member ${m}: ${z1[m] ? 'dropped' : 'added'} on the second save`)
      else if (!same(z1[m], z2[m])) fileDiff.push(`member ${m}: ${z1[m].length} → ${z2[m].length} bytes, contents differ`)
    }
    entry.members = Object.fromEntries(Object.entries(z1).map(([k, v]) => [k, v.length]))
    if (/\.qsf$/i.test(file)) {
      const src = z1['source-project.qsf']
      check(!!src && same(src, new Uint8Array(readFileSync(file))), `${name}: the saved project keeps the QUICKSURFACE file byte for byte`)
    }
    entry.counts = { elements: a.elements.length, features: a.features.length, bodies: a.bodies.length, objects: a.objects.length, history: a.history.length, kinds: [...new Set(a.features.map((f) => f.kind))] }
    entry.seen = { bodies: a.bodies.map((x) => `${x.id} ${x.name}${x.visible ? '' : ' (hidden)'}`), objects: a.objects, history: a.history }
    entry.step = { before: a.step, after: b.step }
    entry.stateDiff = stateDiff
    entry.fileDiff = fileDiff
    entry.ok = stateDiff.length === 0 && fileDiff.length === 0
    check(stateDiff.length === 0, `${name}: reopened project matches what was saved (${entry.counts.features} features, ${entry.counts.bodies} bodies, ${entry.counts.elements} elements)`)
    check(fileDiff.length === 0, `${name}: saving the reopened project writes the same project`)
    if (a.step && !a.step.error) check(a.step.check?.ok !== false, `${name}: STEP export reads back (${JSON.stringify(a.step.check).slice(0, 120)})`)
    if (stateDiff.length) console.log('  state diff:', stateDiff.slice(0, 8))
    if (fileDiff.length) console.log('  file diff:', fileDiff.slice(0, 8))
  } catch (e) {
    entry.error = String(e?.message ?? e)
    check(false, `${name}: ${entry.error.slice(0, 200)}`)
    await page.screenshot({ path: shotPath(`fidelity-${name}-error.png`) }).catch(() => {})
  }
  writeFileSync(OUT, JSON.stringify(report, null, 1))
}
await finish(browser, consoleErrors)
