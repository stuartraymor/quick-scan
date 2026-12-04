// SPDX-License-Identifier: AGPL-3.0-only
// The scan against a surface modelled on it, checked against geometry.
//
// Each part is an analytic surface (cylinder, cone, sphere, barrel, plane,
// trough, bumpy sheet), turned and moved at random. Its scan is that surface
// with a smooth, known deviation; its body is the same surface cut into
// coarse facets with the surface's own normals, the way the kernel meshes a
// face. From several directions and at several zooms the frame is read back,
// and at every scan vertex that faces the camera the pixel must be the scan
// where the vertex stands proud of the surface and the body where it lies
// under it. Which of the two shows is a fact of the geometry, so it may not
// change with the view, the zoom or how coarsely the body is drawn.
//
//   node scripts/e2e-surface-crossing.mjs [parts=300] [seed=1]
//   MODE=facets … reads the same frames with the correction off (the control).
//   ONLY=<n> … one part; SHOTS=<k> … a picture of every k-th part.
import { writeFileSync } from 'node:fs'
import path from 'node:path'
import { check, finish, launchApp, OUT_DIR, sleep } from './e2e-lib.mjs'

const PARTS = Number(process.argv[2] ?? 300), SEED = Number(process.argv[3] ?? 1)
const MODE = process.env.MODE ?? 'true-surface'
const ONLY = process.env.ONLY ? Number(process.env.ONLY) : null
const SHOTS = Number(process.env.SHOTS ?? 25)
const ZOOMS = [0.55, 1, 2.2, 5]

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a) => { const l = Math.hypot(...a); return [a[0] / l, a[1] / l, a[2] / l] }

/** A surface by kind: point and outward normal at (u, v) in [0, 1]². */
function surfaceOf(kind, size, r) {
  const TAU = Math.PI * 2
  if (kind === 'cylinder') {
    const R = size * (0.25 + 0.5 * r()), H = size * (0.5 + r())
    return { closed: true, f: (u, v) => { const a = u * TAU; return { p: [R * Math.cos(a), R * Math.sin(a), (v - 0.5) * H], n: [Math.cos(a), Math.sin(a), 0] } } }
  }
  if (kind === 'cone') {
    const R0 = size * (0.3 + 0.4 * r()), R1 = R0 * (0.3 + 0.5 * r()), H = size * (0.6 + 0.8 * r()), s = Math.hypot(H, R0 - R1)
    return { closed: true, f: (u, v) => { const a = u * TAU, R = R0 + (R1 - R0) * v; return { p: [R * Math.cos(a), R * Math.sin(a), (v - 0.5) * H], n: [Math.cos(a) * H / s, Math.sin(a) * H / s, (R0 - R1) / s] } } }
  }
  if (kind === 'sphere') {
    const R = size * (0.3 + 0.4 * r())
    return { closed: true, f: (u, v) => { const a = u * TAU, b = (v - 0.5) * 2.4; const n = [Math.cos(b) * Math.cos(a), Math.cos(b) * Math.sin(a), Math.sin(b)]; return { p: n.map((x) => x * R), n } } }
  }
  if (kind === 'barrel') {
    const R = size * (0.3 + 0.3 * r()), A = R * (0.1 + 0.25 * r()), H = size * (0.6 + 0.6 * r())
    return { closed: true, f: (u, v) => { const a = u * TAU, t = (v - 0.5) * Math.PI * 0.9, rad = R + A * Math.cos(t), drdz = -A * Math.sin(t) * (Math.PI * 0.9 / H), l = Math.hypot(1, drdz); return { p: [rad * Math.cos(a), rad * Math.sin(a), (v - 0.5) * H], n: [Math.cos(a) / l, Math.sin(a) / l, -drdz / l] } } }
  }
  if (kind === 'plane') {
    const W = size * (0.6 + r()), H = size * (0.6 + r())
    return { closed: false, f: (u, v) => ({ p: [(u - 0.5) * W, (v - 0.5) * H, 0], n: [0, 0, 1] }) }
  }
  if (kind === 'trough') {
    // The inside of a pipe, laid open: the normal points to the axis.
    const R = size * (0.4 + 0.5 * r()), H = size * (0.6 + r()), span = 1.0 + 0.9 * r()
    return { closed: false, f: (u, v) => { const a = (u - 0.5) * span; return { p: [R * Math.sin(a), (v - 0.5) * H, -R * Math.cos(a) + R], n: [-Math.sin(a), 0, Math.cos(a)] } } }
  }
  // A bumpy sheet, z = f(x, y).
  const W = size * (0.8 + 0.6 * r()), A = W * (0.03 + 0.07 * r()), kx = (1 + 2 * r()) * Math.PI / W, ky = (1 + 2 * r()) * Math.PI / W, B = (r() - 0.5) * 0.6 / W
  return { closed: false, f: (u, v) => { const x = (u - 0.5) * W, y = (v - 0.5) * W; const z = A * Math.sin(kx * x) * Math.cos(ky * y) + B * (x * x + y * y), zx = A * kx * Math.cos(kx * x) * Math.cos(ky * y) + 2 * B * x, zy = -A * ky * Math.sin(kx * x) * Math.sin(ky * y) + 2 * B * y; return { p: [x, y, z], n: unit([-zx, -zy, 1]) } } }
}

const KINDS = ['cylinder', 'cone', 'sphere', 'barrel', 'plane', 'trough', 'sheet']

function makePart(index) {
  const r = rng(SEED * 7919 + index * 104729)
  const kind = KINDS[index % KINDS.length]
  const size = 4 * Math.pow(150, r())
  const surface = surfaceOf(kind, size, r)
  // A random rigid placement, well off the origin as often as on it.
  const q = unit([r() - 0.5, r() - 0.5, r() - 0.5]), angle = r() * Math.PI * 2, c = Math.cos(angle), s = Math.sin(angle), t = 1 - c
  const m = [[t * q[0] * q[0] + c, t * q[0] * q[1] - s * q[2], t * q[0] * q[2] + s * q[1]], [t * q[0] * q[1] + s * q[2], t * q[1] * q[1] + c, t * q[1] * q[2] - s * q[0]], [t * q[0] * q[2] - s * q[1], t * q[1] * q[2] + s * q[0], t * q[2] * q[2] + c]]
  const far = r() < 0.5 ? size * 6 : 0, shift = [(r() - 0.5) * far, (r() - 0.5) * far, (r() - 0.5) * far]
  const rot = (v) => [m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2], m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2], m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2]]
  const place = (v) => { const w = rot(v); return [w[0] + shift[0], w[1] + shift[1], w[2] + shift[2]] }
  // The deviation: a few slow waves and a bias, of a scanner's order.
  const amp = size * (0.0004 + 0.004 * r() * r()), waves = Array.from({ length: 5 }, () => ({ a: (0.3 + r()) / 3, fu: Math.round(1 + 5 * r()), fv: 1 + 5 * r(), pu: r() * 7, pv: r() * 7 })), bias = (r() - 0.5) * 0.8
  const dev = (u, v) => { let d = bias; for (const w of waves) d += w.a * Math.sin(w.fu * u * Math.PI * 2 + w.pu) * Math.sin(w.fv * v * Math.PI * 2 + w.pv); return d * amp }
  // The scan: a fine grid, each vertex off the surface along its normal.
  const su = 150, sv = 110, scan = { positions: [], normals: [], dev: [], faces: [] }
  for (let j = 0; j <= sv; j++) for (let i = 0; i <= su; i++) {
    const u = i / su, v = j / sv, { p, n } = surface.f(u, v), d = dev(u, v)
    scan.positions.push(place([p[0] + n[0] * d, p[1] + n[1] * d, p[2] + n[2] * d])); scan.normals.push(rot(n)); scan.dev.push(d)
  }
  for (let j = 0; j < sv; j++) for (let i = 0; i < su; i++) { const a = j * (su + 1) + i, b = a + 1, c2 = a + su + 1, d2 = c2 + 1; scan.faces.push([a, b, d2], [a, d2, c2]) }
  // The body: the surface itself in facets, their sagitta from a quarter of
  // the deviation to six times it — a kernel mesh's chord against a scan's noise.
  const sagittaAt = (nu, nv) => { let worst = 0; for (let k = 0; k < 60; k++) { const u = (Math.floor(k * 0.618 * nu) % nu + 0.5) / nu, v = (Math.floor(k * 0.382 * nv) % nv + 0.5) / nv, a = surface.f(u - 0.5 / nu, v - 0.5 / nv).p, b = surface.f(u + 0.5 / nu, v + 0.5 / nv).p, mid = surface.f(u, v).p; worst = Math.max(worst, Math.hypot((a[0] + b[0]) / 2 - mid[0], (a[1] + b[1]) / 2 - mid[1], (a[2] + b[2]) / 2 - mid[2])) } return worst }
  const target = amp * (0.25 + 6 * r() * r())
  let bu = 6, bv = 3
  while (sagittaAt(bu, bv) > target && bu < 360) { bu = Math.ceil(bu * 1.15); bv = Math.max(3, Math.round(bu * (0.35 + 0.3 * r()))) }
  const body = { positions: [], normals: [], indices: [] }
  for (let j = 0; j <= bv; j++) for (let i = 0; i <= bu; i++) { const { p, n } = surface.f(i / bu, j / bv); body.positions.push(...place(p)); body.normals.push(...rot(n)) }
  for (let j = 0; j < bv; j++) for (let i = 0; i < bu; i++) { const a = j * (bu + 1) + i, b = a + 1, c2 = a + bu + 1, d2 = c2 + 1; body.indices.push(a, b, d2, a, d2, c2) }
  // What the scan's own facets hide of its deviation, between its vertices.
  let scanSag = 0
  for (let k = 0; k < 40; k++) { const u = (Math.floor(r() * su) + 0.5) / su, v = (Math.floor(r() * sv) + 0.5) / sv, a = surface.f(u - 0.5 / su, v).p, b = surface.f(u + 0.5 / su, v).p, mid = surface.f(u, v).p; scanSag = Math.max(scanSag, Math.hypot((a[0] + b[0]) / 2 - mid[0], (a[1] + b[1]) / 2 - mid[1], (a[2] + b[2]) / 2 - mid[2])) }
  const bodySag = sagittaAt(bu, bv)
  // A closed shape from anywhere; an open sheet from either side, within 33°
  // of square on, where no part of it stands in front of another.
  const views = Array.from({ length: 6 }, (_, k) => {
    if (surface.closed) return unit([r() - 0.5, r() - 0.5, r() - 0.5])
    const tilt = Math.tan(33 * Math.PI / 180) * Math.sqrt(r()), turn = r() * Math.PI * 2, side = k % 2 ? -1 : 1
    return rot(unit([tilt * Math.cos(turn), tilt * Math.sin(turn), side]))
  })
  return { index, kind, size, amp, scanSag, bodySag, closed: surface.closed, scan, body, views, facets: [bu, bv] }
}

const objOf = (scan) => scan.positions.map((p) => `v ${p[0]} ${p[1]} ${p[2]}`).join('\n') + '\n' + scan.faces.map((f) => `f ${f[0] + 1} ${f[1] + 1} ${f[2] + 1}`).join('\n') + '\n'

const { browser, page, consoleErrors } = await launchApp({ width: 1500, height: 950, protocolTimeout: 900_000 })
page.on('dialog', (d) => d.accept().catch(() => {}))
const results = []
let wrong = 0, judged = 0
try {
  await page.click('[data-test=workspace-reverse]')
  await page.waitForFunction(() => window.__re?.reScene?.(), { timeout: 60_000 })
  const list = ONLY !== null ? [ONLY] : Array.from({ length: PARTS }, (_, i) => i)
  for (const index of list) {
    const part = makePart(index)
    const file = path.join(OUT_DIR, `crossing-part.obj`)
    writeFileSync(file, objOf(part.scan))
    const before = await page.evaluate(() => window.__scanruler.scene().mesh?.geometry.uuid ?? null)
    await (await page.$('[data-test=import-scan-input]')).uploadFile(file)
    await page.waitForFunction((was) => {
      const open = [...document.querySelectorAll('[role=dialog] button')].find((b) => /^(Open|Replace|Continue|OK)$/.test(b.textContent.trim()))
      if (open) open.click()
      const mesh = window.__scanruler.scene().mesh
      return mesh && mesh.geometry.uuid !== was && mesh.geometry.getAttribute('position').count > 0
    }, { timeout: 120_000 }, before)
    await sleep(350)
    const outcome = await page.evaluate(async ({ part, zooms, mode }) => {
      const sc = window.__scanruler.scene(), rs = window.__re.reScene(), THREE_V = sc.camera.position.constructor
      rs.setBodies([{ id: 9000 + part.index, mesh: { positions: new Float32Array(part.body.positions), normals: new Float32Array(part.body.normals), indices: new Uint32Array(part.body.indices) }, visible: true, color: '#1f6fff' }])
      rs.setBodiesSolid(true)
      sc.setScanGhost(false)
      sc.surfaceContact.supported = mode === 'facets' ? false : null
      const renderer = sc.viewport.renderer, gl = renderer.getContext(), canvas = renderer.domElement
      const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, pixels = new Uint8Array(W * H * 4)
      const views = [], misses = []
      sc.frameAll()
      const frameZoom = sc.camera.zoom
      const pos = part.scan.positions, nor = part.scan.normals, dev = part.scan.dev
      const margin = Math.max(0.2 * part.amp, 3 * part.scanSag)
      for (let vi = 0; vi < part.views.length; vi++) for (const zoom of zooms) {
        const d = part.views[vi], dir = new THREE_V(d[0], d[1], d[2])
        const up = Math.abs(d[2]) < 0.9 ? new THREE_V(0, 0, 1) : new THREE_V(0, 1, 0)
        sc.viewport.lookFrom(dir, up)
        sc.camera.zoom = frameZoom * zoom; sc.camera.updateProjectionMatrix()
        sc.invalidate(); sc.pumpFrame(); sc.invalidate(); sc.pumpFrame()
        gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
        sc.camera.updateMatrixWorld(true)
        const view = sc.camera.matrixWorldInverse.elements, proj = sc.camera.projectionMatrix.elements, world = sc.mesh.matrixWorld.elements
        // Towards the camera, in the part's frame (the scan sits unturned).
        const cam = new THREE_V().subVectors(sc.camera.position, sc.controls.target).normalize()
        let right = 0, wrongHere = 0, unclear = 0, near = 0, proud = 0, shown = 0
        for (let i = 0; i < dev.length; i++) {
          // Not on the rim of the scan, where a pixel is only partly scan.
          const gi = i % (part.su + 1), gj = Math.floor(i / (part.su + 1))
          if (gj < 2 || gj > part.sv - 2 || (!part.closed && (gi < 2 || gi > part.su - 2))) continue
          const n = nor[i], facing = n[0] * cam.x + n[1] * cam.y + n[2] * cam.z
          if (part.closed ? facing < 0.35 : Math.abs(facing) < 0.35) continue
          const p = pos[i]
          const wx = world[0] * p[0] + world[4] * p[1] + world[8] * p[2] + world[12], wy = world[1] * p[0] + world[5] * p[1] + world[9] * p[2] + world[13], wz = world[2] * p[0] + world[6] * p[1] + world[10] * p[2] + world[14]
          const vx = view[0] * wx + view[4] * wy + view[8] * wz + view[12], vy = view[1] * wx + view[5] * wy + view[9] * wz + view[13]
          const x = Math.floor((proj[0] * vx + proj[12] + 1) / 2 * W), y = Math.floor((proj[5] * vy + proj[13] + 1) / 2 * H)
          // Clear of the frame's rim and of the view cube in its corner.
          if (x < 8 || y < 8 || x >= W - 8 || y >= H - 8 || (x > W * 0.86 && y > H * 0.74)) continue
          if (Math.abs(dev[i]) < margin) { near++; continue }
          const o = 4 * (y * W + x), r = pixels[o], g = pixels[o + 1], b = pixels[o + 2]
          // The body is a saturated blue; the scan grey, or the warm tint of its far side.
          const body = b > 1.3 * r + 8 && b > g + 10, scan = r > 0.86 * b - 4
          if (body === scan) { unclear++; continue }
          const expectScan = dev[i] * facing > 0
          if (expectScan) proud++
          if (scan) shown++
          if (scan === expectScan) right++; else { wrongHere++; if (misses.length < 12) misses.push({ view: vi, zoom, dev: dev[i] / part.amp, facing, rgb: [r, g, b], x, y }) }
        }
        views.push({ view: vi, zoom, right, wrong: wrongHere, unclear, near, proud, shown })
      }
      return { views, misses, margin, crossing: 'SCAN_SURFACE_CROSSING' in (sc.mesh.material.defines ?? {}), bodies: rs.bodyMeshes.size }
    }, { part: { index: part.index, amp: part.amp, scanSag: part.scanSag, closed: part.closed, su: 150, sv: 110, views: part.views, scan: { positions: part.scan.positions, normals: part.scan.normals, dev: part.scan.dev }, body: part.body }, zooms: ZOOMS, mode: MODE })
    const total = outcome.views.reduce((a, v) => ({ right: a.right + v.right, wrong: a.wrong + v.wrong, unclear: a.unclear + v.unclear }), { right: 0, wrong: 0, unclear: 0 })
    const worst = outcome.views.filter((v) => v.right + v.wrong >= 50).reduce((w, v) => Math.max(w, v.wrong / (v.right + v.wrong)), 0)
    // The same split of scan and body from every direction and at every zoom.
    const shares = outcome.views.filter((v) => v.right + v.wrong >= 300).map((v) => (v.shown - v.proud) / (v.right + v.wrong))
    const drift = shares.length ? Math.max(...shares.map(Math.abs)) : 0
    wrong += total.wrong; judged += total.right + total.wrong
    results.push({ index, kind: part.kind, size: part.size, amp: part.amp, bodySagitta: part.bodySag, sagittaOverDeviation: part.bodySag / part.amp, facets: part.facets, judged: total.right + total.wrong, wrong: total.wrong, unclear: total.unclear, worstView: worst, shareDrift: drift, crossing: outcome.crossing, views: outcome.views })
    const rate = total.wrong / Math.max(1, total.right + total.wrong)
    console.log(`part ${index} ${part.kind} size ${part.size.toFixed(1)} sagitta/deviation ${(part.bodySag / part.amp).toFixed(2)}: ${total.right + total.wrong} points, ${(100 * rate).toFixed(3)}% wrong, worst view ${(100 * worst).toFixed(2)}%, unclear ${total.unclear}`)
    if (ONLY !== null) console.log(JSON.stringify(outcome.misses), outcome.crossing, outcome.bodies, outcome.margin / part.amp)
    if (SHOTS && index % SHOTS === 0) await page.screenshot({ path: path.join(OUT_DIR, `crossing-${MODE}-part-${index}.png`) })
  }
  // Where the facets are several times coarser than the deviation, what is
  // left of their sagitta after the correction can turn a point just clear
  // of the surface: allowed up to 2% of a part, 5% of one view.
  const bad = results.filter((p) => p.judged && (p.wrong / p.judged > 0.02 || p.worstView > 0.05))
  const summary = { mode: MODE, seed: SEED, parts: results.length, views: results.length * 6 * ZOOMS.length, zooms: ZOOMS, judged, wrong, wrongPct: 100 * wrong / Math.max(1, judged), partsOver2Pct: bad.map((p) => p.index), partsOver1Pct: results.filter((p) => p.judged && p.wrong / p.judged > 0.01).map((p) => p.index), maxShareDrift: Math.max(0, ...results.map((p) => p.shareDrift)), results }
  writeFileSync(path.join(OUT_DIR, `crossing-${MODE}.json`), JSON.stringify(summary, null, 1))
  console.log(`${MODE}: ${results.length} parts, ${summary.views} views, ${judged} points judged, ${wrong} wrong (${summary.wrongPct.toFixed(4)}%), parts over 2%: ${bad.length}`)
  if (MODE !== 'facets') {
    check(results.every((p) => p.crossing), 'the scan is judged against the recorded surfaces in every part')
    check(judged > results.length * 2000, `enough points were judged (${judged})`)
    check(wrong / Math.max(1, judged) < 0.0005, `scan and body show as the geometry says (${summary.wrongPct.toFixed(4)}% of points differ)`)
    check(bad.length === 0, `no part differs in more than 2% of its points, or 5% from any one view (${bad.map((p) => p.index).join(', ') || 'none'})`)
  }
} finally { await finish(browser, consoleErrors) }
