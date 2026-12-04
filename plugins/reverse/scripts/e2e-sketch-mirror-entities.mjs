// SPDX-License-Identifier: AGPL-3.0-only
// 1.3.86 Mirror Entities, driven with the real mouse and keyboard against
// what QUICKSURFACE 8.0.128 does (analysis/quick-scan-v1.3.86/native/NOTES.md):
// - Mirror pressed with nothing selected opens Mirror mode (QUICKSURFACE
//   refuses; Quick Scan lets the pieces and the line be picked inside).
// - Pieces are picked as in Modify: click, Ctrl+click, a window box and an
//   additive crossing box. Construction lines a box sweeps up are let go.
// - One mirror line: a click on a construction line takes it, a click on
//   another replaces it, the same one again lets it go; parallel, crossing
//   and far-off lines; the preview follows the line held.
// - Enter accepts: closed profiles far from the line (past its ends) mirror
//   exactly about the whole line, one undo step, nothing left selected,
//   Symmetric links about that line only.
// - After: dragging an original corner moves its image; the original's
//   dimension changed carries across; Ctrl+Z / Ctrl+Y; the quick path
//   (pieces + one construction line); deleting the line keeps the copies
//   joined; save and reopen; the mirrored profiles extrude.
import fs from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
import { launchApp, loadScan, sleep, shotPath } from '../../../scripts/e2e-lib.mjs'
import { openReverse } from './lib.mjs'

const out = shotPath('mirror-entities'); fs.mkdirSync(out, { recursive: true })
const mesh = []; for (const z of [-5, 5]) for (let i = 0; i < 160; i++) { const a = i * Math.PI / 80; mesh.push(`v ${10 * Math.cos(a)} ${10 * Math.sin(a)} ${z}`) }
mesh.push('v 0 0 -5', 'v 0 0 5'); for (let i = 0; i < 160; i++) { const a = i + 1, b = (i + 1) % 160 + 1; mesh.push(`f ${a} ${b} ${b + 160}`, `f ${a} ${b + 160} ${a + 160}`, `f 321 ${b} ${a}`, `f 322 ${a + 160} ${b + 160}`) }
const meshPath = out + '/cylinder.obj'; fs.writeFileSync(meshPath, mesh.join('\n'))

const { browser, page, consoleErrors } = await launchApp({ width: 1600, height: 1000 })
page.on('dialog', (d) => d.accept())
const results = []
const pass = (what) => { results.push(what); console.log('PASS', what) }
const read = () => page.evaluate(() => { const d = window.__re.store.getState().sketchDraft; return d && { sketch: d.sketch, history: d.history.length, selection: d.selection, error: d.error } })
const mirror = () => page.evaluate(() => ({ open: !!document.querySelector('[data-test=sketch-mirror-panel]'), axis: document.querySelector('[data-test=mirror-axis]')?.textContent ?? null, pieces: document.querySelector('[data-test=mirror-pieces]')?.textContent ?? null, accept: document.querySelector('[data-test=mirror-accept]')?.textContent ?? null, message: document.querySelector('[data-test=mirror-message]')?.textContent ?? null }))
const screen = (p) => page.evaluate((p) => window.__re.sheet().sheetScreenPoint(p), p)
const onCanvas = async (p) => { const s = await screen(p); const tag = await page.evaluate((s) => document.elementFromPoint(s.x, s.y)?.tagName, s); assert.equal(tag, 'CANVAS', `point ${p} is on the canvas (${tag})`); return s }
const click = async (p, mods = []) => { const s = await onCanvas(p); for (const m of mods) await page.keyboard.down(m); await page.mouse.move(s.x, s.y); await sleep(60); await page.mouse.click(s.x, s.y); for (const m of mods) await page.keyboard.up(m); await sleep(220) }
const box = async (p, q, mods = []) => { const a = await onCanvas(p), b = await onCanvas(q); for (const m of mods) await page.keyboard.down(m); await page.mouse.move(a.x, a.y); await page.mouse.down(); for (let i = 1; i <= 8; i++) { await page.mouse.move(a.x + (b.x - a.x) * i / 8, a.y + (b.y - a.y) * i / 8); await sleep(20) } await page.mouse.up(); for (const m of mods) await page.keyboard.up(m); await sleep(250) }
const drag = async (p, q) => { const a = await onCanvas(p), b = await screen(q); await page.mouse.move(a.x, a.y); await sleep(80); await page.mouse.down(); for (let i = 1; i <= 10; i++) { await page.mouse.move(a.x + (b.x - a.x) * i / 10, a.y + (b.y - a.y) * i / 10); await sleep(25) } await page.mouse.up(); await sleep(350) }
const sorted = (ids) => [...ids].sort((a, b) => a - b)
const near = (p, q, t = 1e-6) => Math.hypot(p[0] - q[0], p[1] - q[1]) < t
const ent = (d, id) => d.sketch.entities.find((e) => e.id === id)

// ---- the fixture -------------------------------------------------------------------
// Four construction lines: V1 short and far above everything (x = 0, y 60..75),
// V2 parallel to it (x = -70), H1 crossing V2 (y = -70), D1 crossing V2 at (-70, 0).
// A rectangle and a triangle (closed, joined, the rectangle's bottom level
// and dimensioned 20), an open polyline, a circle and an arc: all well
// below V1's lower end.
let nid = 1
const E = [], C = []
const line = (a, b, extra = {}) => { const id = nid++; E.push({ id, kind: 'line', a, b, ...extra }); return id }
const chain = (ids, closed) => ids.forEach((id, i) => { if (!closed && i === ids.length - 1) return; C.push({ id: nid++, kind: 'coincident', p: { entity: id, at: 'b' }, q: { entity: ids[(i + 1) % ids.length], at: 'a' } }) })
const V1 = line([0, 60], [0, 75], { construction: true }), V2 = line([-70, -40], [-70, 40], { construction: true }), H1 = line([-95, -70], [95, -70], { construction: true }), D1 = line([-100, -30], [-40, 30], { construction: true })
const rect = [line([20, -30], [40, -30]), line([40, -30], [40, -15]), line([40, -15], [20, -15]), line([20, -15], [20, -30])]; chain(rect, true)
C.push({ id: nid++, kind: 'horizontal', entity: rect[0] }, { id: nid++, kind: 'vertical', entity: rect[1] }, { id: nid++, kind: 'horizontal', entity: rect[2] }, { id: nid++, kind: 'vertical', entity: rect[3] })
const dim = nid++; C.push({ id: dim, kind: 'length', entity: rect[0], value: 20 })
const tri = [line([50, 5], [70, 5]), line([70, 5], [60, 25]), line([60, 25], [50, 5])]; chain(tri, true)
const open = [line([15, 20], [25, 30]), line([25, 30], [35, 20])]; chain(open, false)
const circle = nid++; E.push({ id: circle, kind: 'circle', c: [30, -50], r: 4 })
const arc = nid++; E.push({ id: arc, kind: 'arc', c: [60, -45], r: 6, start: 0.3, sweep: 2.2 })
const fixture = { entities: E, constraints: C, nextId: nid }
const img = (p) => [-p[0], p[1]] // about V1: x = 0

try {
  await loadScan(page, meshPath); await openReverse(page)
  await page.evaluate((sk) => { const r = window.__re.store; r.setState({ sketchDraft: null }); r.getState().startSketch({ kind: 'world', axis: 'z', offset: 0 }, { origin: [0, 0, 0], normal: [0, 0, 1], basisU: [1, 0, 0], basisV: [0, 1, 0] }); r.getState().setSketch(sk); r.setState((s) => ({ sketchDraft: { ...s.sketchDraft, history: [], future: [] } })) }, fixture)
  await sleep(600)
  await page.evaluate(() => window.__re.sheet().zoomTo?.([-110, -85, 105, 85])); await sleep(400)
  const framed = await page.evaluate(() => [[-100, 75], [95, -75], [-100, -75], [95, 75]].every((p) => { const s = window.__re.sheet().sheetScreenPoint(p); return s && document.elementFromPoint(s.x, s.y)?.tagName === 'CANVAS' }))
  assert.ok(framed, 'the whole fixture is on the canvas')
  const d0 = await read()
  assert.equal(d0.sketch.entities.length, E.length)
  await page.screenshot({ path: out + '/00-fixture.png' })

  // 1. Mirror with nothing selected: Mirror mode, no line yet.
  await page.evaluate(() => window.__re.store.setState((s) => ({ sketchDraft: { ...s.sketchDraft, selection: [] } })))
  assert.equal(await page.$eval('[data-test=sketch-mirror]', (e) => e.disabled), false, 'Mirror key enabled with nothing selected')
  await page.click('[data-test=sketch-mirror]'); await sleep(250)
  let m = await mirror()
  assert.ok(m.open, 'Mirror mode opens with nothing selected'); assert.match(m.axis, /not picked/); assert.match(m.pieces, /^0 pieces/)
  pass('Mirror opens with nothing selected')

  // 2. Pieces as in Modify: a click, a Ctrl+click, a window box, an additive crossing box.
  await click([30, -30])
  let d = await read(); assert.deepEqual(d.selection, [rect[0]], 'a click by the bottom side takes the piece (not its end point)')
  await click([40, -22], ['Control']); d = await read(); assert.deepEqual([...d.selection].sort((a, b) => a - b), [rect[0], rect[1]], 'Ctrl+click adds')
  await click([40, -22], ['Control']); d = await read(); assert.deepEqual(d.selection, [rect[0]], 'Ctrl+click again takes it back out')
  await box([16, -12], [44, -34]); d = await read(); assert.deepEqual([...d.selection].sort((a, b) => a - b), [...rect].sort((a, b) => a - b), 'a window box takes the rectangle')
  // Leftward crossing box over the triangle and the open V, with Ctrl: added.
  await box([74, 32], [12, 2], ['Control']); d = await read()
  for (const id of [...rect, ...tri, ...open]) assert.ok(d.selection.includes(id), 'crossing box added ' + id)
  // (Mirror mode only picks: Ctrl+drag is an additive box there, not Modify's corner-join brush.)
  // A crossing box over D1 and V2's crossing: construction lines are let go.
  await box([-50, -15], [-85, 12], ['Control']); d = await read()
  assert.ok(!d.selection.includes(V2) && !d.selection.includes(D1), 'a box never takes construction lines as pieces')
  await click([34, -50], ['Control']); await click([60 + 6 * Math.cos(1.4), -45 + 6 * Math.sin(1.4)], ['Control']); d = await read()
  assert.ok(d.selection.includes(circle) && d.selection.includes(arc), 'circle and arc added')
  const pieces = [...d.selection]
  assert.equal(pieces.length, 4 + 3 + 2 + 2)
  m = await mirror(); assert.match(m.pieces, /^11 pieces/); assert.match(m.axis, /not picked/)
  pass('pieces picked by click, Ctrl+click, window box and additive crossing box; construction lines kept out')

  // 3–6. One mirror line: take V2, replace it with V1, with H1 and D1 at a crossing, let it go, take V1.
  await click([-70, 25]); m = await mirror(); assert.match(m.axis, new RegExp(`Construction line ${V2}$`)); assert.match(m.accept, /Accept \(11\)/)
  assert.deepEqual(sorted((await read()).selection), sorted(pieces), 'picking the line keeps the pieces')
  await page.screenshot({ path: out + '/01-axis-V2.png' })
  await click([0, 68]); m = await mirror(); assert.match(m.axis, new RegExp(`Construction line ${V1}$`), 'a second line replaces the first')
  await click([-80, -70]); m = await mirror(); assert.match(m.axis, new RegExp(`Construction line ${H1}$`))
  await click([-90, -20]); m = await mirror(); assert.match(m.axis, new RegExp(`Construction line ${D1}$`))
  await click([-90, -20]); m = await mirror(); assert.match(m.axis, /not picked/, 'the held line clicked again is let go'); assert.equal(m.accept, 'Accept')
  assert.deepEqual(sorted((await read()).selection), sorted(pieces), 'letting the line go keeps the pieces')
  await click([0, 68]); m = await mirror(); assert.match(m.axis, new RegExp(`Construction line ${V1}$`))
  // Changing the pieces keeps the line.
  await click([30, -50], ['Control']); m = await mirror(); assert.match(m.axis, new RegExp(`Construction line ${V1}$`)); assert.match(m.accept, /Accept \(10\)/)
  await click([30, -50], ['Control']); m = await mirror(); assert.match(m.accept, /Accept \(11\)/)
  // Hover V2: its preview shows while held V1 stays.
  const v2 = await screen([-70, 30]); await page.mouse.move(v2.x, v2.y); await sleep(250)
  await page.screenshot({ path: out + '/02-hover-V2-held-V1.png' })
  await page.mouse.move(v2.x + 300, v2.y + 200); await sleep(200)
  await page.screenshot({ path: out + '/03-held-V1.png' })
  assert.equal((await read()).sketch.entities.length, E.length, 'nothing added before Accept')
  pass('one mirror line: picked, replaced (parallel, crossing, far), let go, re-picked; pieces kept')

  // 7–9. Enter: the copies, about V1 only, past its ends.
  const before = await read()
  await page.keyboard.press('Enter'); await sleep(500)
  m = await mirror(); assert.ok(!m.open, 'Enter accepts and leaves Mirror mode')
  d = await read()
  assert.equal(d.sketch.entities.length, E.length + 11)
  assert.equal(d.history, before.history + 1, 'one undo step')
  assert.deepEqual(d.selection, [], 'nothing stays selected (QUICKSURFACE)')
  const copies = d.sketch.entities.filter((e) => !before.sketch.entities.some((x) => x.id === e.id))
  for (const id of [...rect, ...tri, ...open]) {
    const o = ent(d, id)
    assert.ok(copies.some((c) => c.kind === 'line' && near(c.a, img(o.a)) && near(c.b, img(o.b))), 'mirrored line of ' + id)
  }
  const cc = copies.find((c) => c.kind === 'circle'); assert.ok(near(cc.c, img(ent(d, circle).c)) && Math.abs(cc.r - 4) < 1e-9, 'mirrored circle')
  const ca = copies.find((c) => c.kind === 'arc'); assert.ok(Math.abs(ca.r - 6) < 1e-9 && Math.abs(ca.sweep - 2.2) < 1e-9 && near(ca.c, img(ent(d, arc).c)), 'mirrored arc')
  for (const id of [V1, V2, H1, D1]) assert.deepEqual(ent(d, id), ent(before, id), 'construction line ' + id + ' untouched')
  for (const id of pieces) assert.deepEqual(ent(d, id), ent(before, id), 'original ' + id + ' untouched')
  const syms = d.sketch.constraints.filter((c) => c.kind === 'symmetric')
  assert.ok(syms.length >= 11 && syms.every((c) => c.about?.line === V1), 'Symmetric links about V1 only: ' + syms.length)
  assert.equal(d.sketch.constraints.filter((c) => c.kind === 'length').length, 1, 'the dimension is not copied')
  const regions = await page.evaluate(() => window.__re.store.getState().sketchDraft.report?.ok ?? null)
  assert.notEqual(regions, false, 'the sketch solves')
  await page.screenshot({ path: out + '/04-accepted.png' })
  pass('Enter: 11 copies about V1 (past its ends), nothing left selected, originals and other lines untouched, Symmetric about V1 only, dimension not copied')

  // 10. Live: drag the rectangle's top-right corner; its image follows.
  await page.click('[data-test=sketch-tool-select]').catch(() => {}); await sleep(150)
  await click([90, -60]) // empty: let the selection go
  await drag([40, -15], [46, -10]); d = await read()
  const r1 = ent(d, rect[1]), moved = r1.b
  assert.ok(Math.hypot(moved[0] - 40, moved[1] + 15) > 1, 'the corner moved ' + moved)
  const image = copies.find((c) => c.kind === 'line' && near(c.a, img([40, -30])) && near(c.b, img([40, -15])))
  assert.ok(near(ent(d, image.id).b, img(moved), 1e-4), `its image follows: ${ent(d, image.id).b} vs ${img(moved)}`)
  assert.ok(near(ent(d, V1).a, [0, 60], 1e-6) && near(ent(d, V1).b, [0, 75], 1e-6), 'the mirror line stays put: ' + JSON.stringify(ent(d, V1)))
  await page.screenshot({ path: out + '/05-dragged.png' })
  await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control'); await sleep(350)
  d = await read(); assert.ok(near(ent(d, rect[1]).b, [40, -15], 1e-6), 'Ctrl+Z undoes the drag')
  pass('dragging an original corner moves its mirror image, the mirror line stays put; undo')

  // The original's dimension changed: the copy follows.
  await page.evaluate((id) => window.__re.store.getState().setDimensionValue(id, 26), dim); await sleep(400)
  d = await read()
  const bottom = copies.find((c) => c.kind === 'line' && near(c.a, img([20, -30])) && near(c.b, img([40, -30])))
  const bl = ent(d, bottom.id), ob = ent(d, rect[0])
  assert.ok(Math.abs(Math.hypot(bl.b[0] - bl.a[0], bl.b[1] - bl.a[1]) - 26) < 1e-5, 'the copy is 26 long')
  assert.ok(near(bl.a, img(ob.a), 1e-5) && near(bl.b, img(ob.b), 1e-5), 'and still the image (to the solve, 1e-5 mm) ' + JSON.stringify([bl, ob, ent(d, V1)]))
  pass('the original\'s dimension changed carries to its copy')

  // 11. Undo the dimension and the mirror; redo the mirror (Ctrl+Y).
  const press = async (k) => { await page.keyboard.down('Control'); await page.keyboard.press(k); await page.keyboard.up('Control'); await sleep(350) }
  await press('z'); await press('z'); d = await read(); assert.equal(d.sketch.entities.length, E.length, 'Ctrl+Z removes the whole mirror')
  await press('y'); d = await read(); assert.equal(d.sketch.entities.length, E.length + 11, 'Ctrl+Y brings it back')
  pass('Undo removes the mirror in one step; Redo restores it')

  // Quick path: pieces + one construction line selected, Mirror key → at once.
  await page.evaluate(() => window.__re.store.getState().undoSketch()); await sleep(300)
  await click([90, -60]); await click([30, -50]); await click([-70, 20], ['Control'])
  d = await read(); assert.deepEqual([...d.selection].sort((a, b) => a - b), [V2, circle].sort((a, b) => a - b))
  await page.click('[data-test=sketch-mirror]'); await sleep(400)
  m = await mirror(); assert.ok(!m.open, 'the quick path opens no mode')
  d = await read(); const quick = d.sketch.entities.find((e) => e.kind === 'circle' && near(e.c, [-170, -50]))
  assert.ok(quick, 'circle mirrored about V2 at once'); assert.deepEqual(d.selection, [], 'nothing stays selected')
  await press('z'); d = await read(); assert.equal(d.sketch.entities.length, E.length)
  // 1.3.94: as QUICKSURFACE's Ctrl+Z (Q9), the selection the mirror was made from comes back.
  assert.deepEqual([...d.selection].sort((a, b) => a - b), [V2, circle].sort((a, b) => a - b), 'Ctrl+Z puts back the circle and the line selected for it')
  await page.screenshot({ path: out + '/05b-undo-reselects.png' })
  pass('quick path: pieces + one construction line mirror at once, one undo step, which puts back their selection')

  // 1.3.87: accepting a mirror leaves the view where it is, as QUICKSURFACE
  // does — on a sketch with reference chains too (one made on a plane in
  // CAD), whose chains were copied on every edit and the sheet laid again
  // round the grown sketch. The triangle about H1 lands past the sheet.
  const sheetNow = () => page.evaluate(() => ({ view: window.__re.sheet().sheetView(), chains: window.__re.store.getState().chainsVersion }))
  await page.evaluate(() => window.__re.store.setState((s) => ({ sketchDraft: { ...s.sketchDraft, sketch: { ...s.sketchDraft.sketch, referenceChains: [[[-60, -60], [60, -60], [60, 60]]] } } }))); await sleep(900)
  await page.evaluate((ids) => window.__re.store.setState((s) => ({ sketchDraft: { ...s.sketchDraft, selection: ids } })), [...tri, H1])
  const viewBefore = await sheetNow()
  await page.click('[data-test=sketch-mirror]'); await sleep(700)
  d = await read(); assert.ok(d.sketch.entities.some((e) => e.kind === 'line' && (near(e.a, [50, -145]) || near(e.b, [50, -145]))), 'triangle mirrored about H1')
  const viewAfter = await sheetNow()
  assert.equal(viewAfter.chains, viewBefore.chains, 'the reference chains are not laid again')
  assert.ok(near(viewAfter.view.centre, viewBefore.view.centre, 1e-9) && Math.abs(viewAfter.view.unitsPerScreenPx - viewBefore.view.unitsPerScreenPx) < 1e-12, 'the view stays: ' + JSON.stringify([viewBefore, viewAfter]))
  await press('z'); d = await read(); assert.equal(d.sketch.entities.length, E.length)
  await page.evaluate(() => window.__re.store.setState((s) => { const { referenceChains, ...sketch } = s.sketchDraft.sketch; return { sketchDraft: { ...s.sketchDraft, sketch } } })); await sleep(900)
  pass('accepting a mirror leaves the view where it is, reference chains or none')

  // 1.3.88: a spline's copy is held point by point, as QUICKSURFACE ties it
  // (read 2026-12-02): its ends and points follow the original's.
  {
    const spline = await page.evaluate(() => { const st = window.__re.store.getState(); const sk = structuredClone(st.sketchDraft.sketch); const id = sk.nextId++; sk.entities.push({ id, kind: 'spline', pts: [[-50, 40], [-40, 50], [-30, 42], [-20, 50]] }); st.setSketch(sk); return id })
    await sleep(400)
    await page.evaluate((ids) => window.__re.store.setState((s) => ({ sketchDraft: { ...s.sketchDraft, selection: ids } })), [spline, V2])
    await page.click('[data-test=sketch-mirror]'); await sleep(500)
    d = await read()
    const copy = d.sketch.entities.find((e) => e.kind === 'spline' && e.id !== spline)
    assert.ok(copy && near(copy.pts[1], [-100, 50], 1e-6), 'spline mirrored about V2: ' + JSON.stringify(copy))
    const links = d.sketch.constraints.filter((c) => c.kind === 'symmetric' && c.p.entity === spline).map((c) => c.p.at)
    assert.deepEqual(links, ['a', 'p1', 'p2', 'b'], 'held point by point')
    await drag([-40, 50], [-40, 58])
    d = await read()
    const o = ent(d, spline), c2 = ent(d, copy.id)
    assert.ok(Math.abs(o.pts[1][1] - 50) > 3, 'the original point moved: ' + JSON.stringify(o.pts[1]))
    assert.ok(near(c2.pts[1], [-140 - o.pts[1][0], o.pts[1][1]], 1e-4), 'its image follows: ' + JSON.stringify([o.pts[1], c2.pts[1]]))
    assert.ok(near(ent(d, V2).a, [-70, -40], 1e-6) && near(ent(d, V2).b, [-70, 40], 1e-6), 'V2 stays put')
    await press('z'); await press('z'); await press('z')
    d = await read(); assert.equal(d.sketch.entities.length, E.length, 'undone back to the fixture')
    pass('a spline mirrors held point by point: an original point dragged takes its image along')
  }

  // 12. Mirror the rectangle and triangle again about V1, delete V1: the copies stay closed.
  await page.evaluate((ids) => window.__re.store.setState((s) => ({ sketchDraft: { ...s.sketchDraft, selection: ids } })), [...rect, ...tri, V1])
  await page.click('[data-test=sketch-mirror]'); await sleep(400)
  d = await read(); assert.equal(d.sketch.entities.length, E.length + 7)
  await click([90, -60]); await click([0, 70]); await page.keyboard.press('Delete'); await sleep(400)
  d = await read(); assert.ok(!ent(d, V1), 'V1 deleted'); assert.equal(d.sketch.constraints.filter((c) => c.kind === 'symmetric').length, 0, 'its Symmetric links go with it')
  assert.ok(d.sketch.constraints.filter((c) => c.kind === 'coincident').length >= 7 * 2, 'the copies keep their joins')
  await press('z'); d = await read(); assert.ok(ent(d, V1), 'undo brings V1 back')
  pass('deleting the mirror line keeps the copies joined; undo restores it')

  // 13. OK the sketch, extrude every region, save, reopen.
  const extruded = await page.evaluate(async () => {
    const s = () => window.__re.store.getState()
    const id = s().commitSketch()
    s().startExtrude(id)
    const regions = s().extrudeDraft.regions.length
    if (s().extrudeDraft.regions.length === 0) s().pickAllDraftRegions()
    s().setExtrude({ extent: { kind: 'distance', from: 0, to: 5 } })
    s().commitExtrude()
    return { id, regions }
  })
  await page.waitForFunction(() => !window.__re.store.getState().building && window.__re.store.getState().bodies.length > 0, { timeout: 120_000 })
  const bodies = await page.evaluate(() => window.__re.store.getState().bodies.map((b) => ({ id: b.id, volume: b.volume ?? null })))
  assert.ok(bodies.length > 0, 'the mirrored profiles extrude')
  await page.screenshot({ path: out + '/06-extruded.png' })
  pass(`extruded: ${bodies.length} bod${bodies.length === 1 ? 'y' : 'ies'} from the sketch with its mirrored profiles`)

  await page.evaluate(() => { window.__savedBlob = null; const create = URL.createObjectURL; URL.createObjectURL = (b) => { if (b instanceof Blob && b.size > 1000) window.__savedBlob = b; return create(b) }; HTMLAnchorElement.prototype.click = function () {} })
  await page.waitForFunction(() => !document.querySelector('[data-test=save-project]')?.disabled, { timeout: 120_000 })
  await page.click('[data-test=save-project]')
  await page.waitForFunction(() => window.__savedBlob instanceof Blob, { timeout: 300_000 })
  const b64 = await page.evaluate(() => new Promise((resolve) => { const r = new FileReader(); r.onload = () => resolve(String(r.result).split(',')[1]); r.readAsDataURL(window.__savedBlob) }))
  const savedSketch = await page.evaluate((id) => window.__re.store.getState().features.find((f) => f.kind === 'sketch' && f.id === id)?.sketch, extruded.id)
  const file = join(tmpdir(), `qs-mirror-${process.pid}.scanruler`); fs.writeFileSync(file, Buffer.from(b64, 'base64'))
  await page.reload({ waitUntil: 'networkidle0' }); await page.waitForSelector('.panel')
  const input = await page.$('[data-test=project-input]'); await input.uploadFile(file)
  await page.waitForFunction((id) => window.__re?.store?.getState?.().features.some((f) => f.kind === 'sketch' && f.id === id), { timeout: 300_000 }, extruded.id)
  const reopened = await page.evaluate((id) => window.__re.store.getState().features.find((f) => f.kind === 'sketch' && f.id === id)?.sketch, extruded.id)
  assert.deepEqual(reopened.entities, savedSketch.entities, 'pieces read back exactly')
  assert.deepEqual(reopened.constraints, savedSketch.constraints, 'relations (Symmetric included) read back exactly')
  await page.waitForFunction(() => !window.__re.store.getState().building && window.__re.store.getState().bodies.length > 0, { timeout: 180_000 }).catch(() => {})
  const bodiesAfter = await page.evaluate(() => window.__re.store.getState().bodies.length)
  assert.equal(bodiesAfter, bodies.length, 'the extrude rebuilds after reopening')
  pass('saved and reopened: the mirrored sketch and its Symmetric links read back exactly; the extrude rebuilds')

  fs.writeFileSync(out + '/result.json', JSON.stringify({ passed: true, results, consoleErrors }, null, 2))
  assert.deepEqual(consoleErrors, [])
  console.log(`${results.length} of ${results.length} mirror checks passed`)
} catch (e) {
  await page.screenshot({ path: out + '/failure.png' }).catch(() => {})
  fs.writeFileSync(out + '/result.json', JSON.stringify({ passed: false, results, error: String(e?.stack ?? e), consoleErrors }, null, 2))
  throw e
} finally { await browser.close() }
