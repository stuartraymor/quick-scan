// SPDX-License-Identifier: AGPL-3.0-only
// End-to-end check of the mouse navigation: drives the real app in headless
// Chrome and exercises orbit, pan and zoom through actual pointer input, in
// two schemes with different button assignments, then confirms that picking
// still works afterwards (a drag must not be mistaken for a click, and a click
// must not be mistaken for a drag).
//
// Prereqs: dev server running (npm run dev), Chrome installed.
//   node scripts/e2e-nav.mjs
// Env: CHROME (chrome.exe path), APP_URL, STL (scan path), SHOT_DIR.
import {
  barEndPoints,
  canvasRect,
  check,
  drag as libDrag,
  finish,
  launchApp,
  panelClick,
  loadScan,
  previewReady,
  repoFile,
  shotPath,
  sleep,
  stageCrop,
  withSettings,
} from './e2e-lib.mjs'

const STL = process.env.STL ?? repoFile('ballbar.stl')

const { browser, page, consoleErrors } = await launchApp()
await loadScan(page, STL)

const rect = await canvasRect(page)
const mid = [rect.x + rect.w / 2, rect.y + rect.h / 2]

// The scene uses a gradient background and a separate HTML overlay. Measure the
// rendered camera directly so changing a hover highlight cannot mimic navigation.
const CROP = stageCrop(rect)
async function sample() {
  return page.evaluate(() => {
    const scene = window.__scanruler.scene()
    const { camera } = scene.viewLink()
    camera.updateMatrixWorld()
    const rect = document.querySelector('.viewport canvas').getBoundingClientRect()
    const center = scene.movedScanBox().getCenter(camera.position.clone()).project(camera)
    return {
      at: [rect.x + (1 + center.x) * rect.width / 2, rect.y + (1 - center.y) * rect.height / 2],
      rotation: camera.quaternion.toArray(),
      position: camera.position.toArray(),
      scale: camera.projectionMatrix.elements[5],
    }
  })
}

const sameOrientation = (a, b) => Math.abs(a.rotation.reduce((dot, q, i) => dot + q * b.rotation[i], 0)) > 0.999999
const samePosition = (a, b) => Math.hypot(...a.position.map((x, i) => x - b.position[i])) < 0.001
const sameProjection = (a, b) => sameOrientation(a, b) && Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]) < 1 && Math.abs(a.scale / b.scale - 1) < 0.001
const ballTargets = async () => [...await barEndPoints(page, false), ...await barEndPoints(page, true)]

const scrollAt = async (at, deltaY, ticks) => {
  for (let i = 0; i < ticks; i++) {
    await page.mouse.move(...at)
    await page.mouse.wheel({ deltaY })
    await sleep(60)
  }
  await sleep(350)
}

// The scheme is picked in the settings dialog, which is closed again before
// the drags below so the canvas under it is free.
const setScheme = async (id) => {
  const hint = await withSettings(page, async () => {
    await page.select('#navscheme', id)
    await sleep(120)
    return page.$eval('.navhint', (el) => el.textContent)
  })
  console.log(`scheme ${id}: ${hint}`)
}

const drag = (from, to, button) => libDrag(page, from, to, { button })

// ---- zoom, from the freshly framed view ----
// Zoom is checked first and anchored on the part's own centroid: the zoom is
// cursor-centric, so pointing it at the empty middle of a ball bar would push
// the part off screen instead of magnifying it in place. The measure is how
// much of the frame the part covers, which survives the pan and orbit that
// follow only if they come afterwards.
await setScheme('cnckitchen')

const framed = await sample()
check((await ballTargets()).length > 0, 'the scan is visible to start')
await scrollAt(framed.at, 120, 3)
const zoomedIn = await sample()
check(zoomedIn.scale > framed.scale * 1.15, 'scroll down magnifies the scan')
await scrollAt(framed.at, -120, 3)
const zoomedBack = await sample()
check(Math.abs(zoomedBack.scale / framed.scale - 1) < 0.01, 'scroll up restores the original scale')

await setScheme('solidworks')
await scrollAt(framed.at, 120, 3)
const swIn = await sample()
check(Math.abs(swIn.scale / zoomedIn.scale - 1) < 0.01, 'SolidWorks scroll down reaches the same magnification')
await scrollAt(framed.at, -120, 3)
const swOut = await sample()
check(Math.abs(swOut.scale / framed.scale - 1) < 0.01, 'SolidWorks scroll up restores the original scale')

// ---- drag gestures ----
await setScheme('cnckitchen')

let before = await sample()
await drag(mid, [mid[0] + 220, mid[1] + 90], 'left')
let after = await sample()
check(!sameOrientation(before, after), 'left-drag orbits')

// A right-drag is navigation, so the browser context menu must stay shut: watch
// for a contextmenu event reaching the document with its default still intact.
await page.evaluate(() => {
  window.__ctxUnprevented = false
  document.addEventListener('contextmenu', (e) => {
    if (!e.defaultPrevented) window.__ctxUnprevented = true
  })
})

before = after
await drag(mid, [mid[0] - 140, mid[1] - 60], 'right')
after = await sample()
check(sameOrientation(before, after) && !samePosition(before, after), 'right-drag pans')

check(
  !(await page.evaluate(() => window.__ctxUnprevented)),
  'right-drag opens no context menu',
)

// SolidWorks binds nothing to a plain left drag: the view must hold still.
await setScheme('solidworks')
before = await sample()
await drag(mid, [mid[0] + 200, mid[1] + 80], 'left')
after = await sample()
check(sameOrientation(before, after) && samePosition(before, after), 'solidworks left-drag holds the camera still')

// Onshape puts orbit on the right button, where the default scheme pans.
await setScheme('onshape')
before = await sample()
await drag(mid, [mid[0] + 200, mid[1] + 80], 'right')
after = await sample()
check(!sameOrientation(before, after), 'onshape right-drag orbits')

// ---- middle-button and chorded schemes ----
// Orbit and pan both just "change the picture", so pixels alone can't tell them
// apart. The pivot marker can: it is drawn only while an orbit is in progress,
// and it is the one bright red thing on the stage. Sample mid-gesture, with the
// buttons still down.
const redPixels = async () => {
  const png = await page.screenshot({ clip: CROP, encoding: 'base64' })
  return page.evaluate(
    (b64) =>
      new Promise((resolve) => {
        const img = new Image()
        img.onload = () => {
          const c = document.createElement('canvas')
          c.width = 200
          c.height = 140
          const ctx = c.getContext('2d')
          ctx.drawImage(img, 0, 0, 200, 140)
          const d = ctx.getImageData(0, 0, 200, 140).data
          let n = 0
          for (let i = 0; i < d.length; i += 4) {
            if (d[i] > 150 && d[i + 1] < 110 && d[i + 2] < 110) n++
          }
          resolve(n)
        }
        img.src = 'data:image/png;base64,' + b64
      }),
    png,
  )
}

const glide = async (from, delta, steps = 6) => {
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(from[0] + (delta[0] * i) / steps, from[1] + (delta[1] * i) / steps)
    await sleep(20)
  }
  await sleep(150)
}

/** Run a gesture and report whether the orbit pivot showed up during it. */
const orbitsUnder = async ({ buttons, modifiers = [], chord = null }) => {
  const from = (await sample()).at
  await page.mouse.move(...from)
  for (const m of modifiers) await page.keyboard.down(m)
  for (const b of buttons) await page.mouse.down({ button: b })
  await glide(from, [120, 50])
  // A chorded scheme adds its second button only once the first is dragging.
  if (chord) {
    await page.mouse.down({ button: chord })
    await glide([from[0] + 120, from[1] + 50], [120, 50])
  }
  const red = await redPixels()
  if (chord) await page.mouse.up({ button: chord })
  for (const b of [...buttons].reverse()) await page.mouse.up({ button: b })
  for (const m of [...modifiers].reverse()) await page.keyboard.up(m)
  await sleep(200)
  return { orbited: red > 0, red, afterRed: await redPixels() }
}

await setScheme('blender')
let g = await orbitsUnder({ buttons: ['middle'] })
check(g.orbited, `blender middle-drag orbits (${g.red} pivot px)`)
check(g.afterRed === 0, `the pivot marker clears on release (${g.afterRed} px left)`)

g = await orbitsUnder({ buttons: ['middle'], modifiers: ['Shift'] })
check(!g.orbited, `blender Shift+middle pans, not orbits (${g.red} pivot px)`)

await setScheme('freecad')
g = await orbitsUnder({ buttons: ['middle'] })
check(!g.orbited, `freecad middle-drag pans, not orbits (${g.red} pivot px)`)

// The chord: middle already held and panning, then left goes down and the rest
// of the same drag has to become an orbit.
g = await orbitsUnder({ buttons: ['middle'], chord: 'left' })
check(g.orbited, `freecad middle+left chord orbits (${g.red} pivot px)`)

// ---- the number keys turn to the standard views ----
// Each key is a fixed orientation about whatever the screen centre is on, so
// the same key twice has to land on the same frame and a different key on a
// different one — a check on the pose rather than on the picture, which the
// orbits above have left arbitrary. Top then front then top is not a round
// trip in position (each turn pivots on the surface under the centre, which
// differs per view), so the repeat is checked back to back. Ctrl+1 is the
// browser's own tab switch and must leave the camera alone.
await page.keyboard.press('a')
await sleep(300)
await page.keyboard.press('1')
await sleep(250)
await page.keyboard.press('a')
await sleep(300)
const top = await sample()
check((await ballTargets()).length > 0, 'the scan is visible from the top')
await page.keyboard.press('1')
await sleep(250)
const topAgain = await sample()
check(sameProjection(topAgain, top), 'pressing 1 again holds the top view')
await page.keyboard.down('Control')
await page.keyboard.press('3')
await page.keyboard.up('Control')
await sleep(250)
const ctrl = await sample()
check(sameProjection(ctrl, top), 'Ctrl+3 leaves the top view in place')
await page.keyboard.press('3')
await sleep(250)
const front = await sample()
check(!sameOrientation(front, top), 'the 3 key turns from top to front')
check((await ballTargets()).length > 0, 'the scan is visible from the front')

// ---- the top-right gizmo and its view menu ----
const zTip = await page.evaluate(() => {
  const g = window.__scanruler.scene().gizmo
  const p = g.camera.position.clone().set(0, 0, 1.1).project(g.camera)
  const r = document.querySelector('.viewport canvas').getBoundingClientRect()
  return [r.x + g.drawn.x + (p.x + 1) * g.drawn.size / 2, r.y + g.drawn.y + (1 - p.y) * g.drawn.size / 2]
})
const canvasCursor = () => page.evaluate(() => document.querySelector('.viewport canvas').style.cursor)
await page.mouse.move(...zTip)
await sleep(150)
check((await canvasCursor()) === 'pointer', 'hovering the Z arrow shows a pointer')
await page.mouse.click(...zTip)
await sleep(250)
const zOnce = await sample()
check(!sameOrientation(zOnce, front), 'clicking the Z arrow turns the view')
await page.waitForSelector('.navigation-menu')
// Resolve the visible label rather than the geometry of the animated cube.
for (const button of await page.$$('.navigation-menu button')) {
  if (await button.evaluate(el => el.textContent.trim() === 'Bottom')) { await button.click(); break }
}
await sleep(250)
const zTwice = await sample()
check(!sameOrientation(zTwice, zOnce), 'the corner Bottom action turns the part over')
await page.mouse.move(...mid)
await page.keyboard.press('2')
await sleep(250)
const bottom = await sample()
check(sameOrientation(bottom, zTwice), 'the corner and the 2 key agree on Bottom')
check((await canvasCursor()) === '', 'the pointer goes back to normal off the gizmo')

// ---- picking still works after all that ----
// A drag must not read as a click, and a click must not read as a drag: sweep
// the frame for a point that starts a sphere draft and previews a fit.
await setScheme('cnckitchen')

// Aim at pixels the part actually occupies: the orbits and pans above left it
// wherever they left it, and this check is about the click, not about aim.
await page.keyboard.press('a')
await sleep(300)
await panelClick(page, '[data-test="fit-sphere"]')
const targets = await ballTargets()
check(targets.length > 0, 'the scan is on screen to pick')
let picked = false
for (const [x, y] of targets) {
  if (picked) break
  if (!(await page.$('[data-test="draft-status"]'))) await panelClick(page, '[data-test="fit-sphere"]')
  await page.mouse.click(x, y)
  await sleep(250)
  picked = await previewReady(page, { tries: 60 })
  if (!picked) await page.click('[data-test="cancel-draft"]').catch(() => {})
}
check(picked, 'a click still picks after navigating')

// ---- framing a place keeps the whole part drawn ----
// view.set and view.render frame a corner or a fillet through fitBox. That is
// a zoom, not a new scene: the clip planes still have to take in the whole
// part, or the view turned or zoomed back out shows it cut to a slab round the
// place. Read off the camera through the development hook: every corner of
// the scan's box has to lie between the near and far planes.
const depthSpan = () =>
  page.evaluate(() => {
    const scene = window.__scanruler.scene()
    const cam = scene.viewport.camera
    const dir = cam.getWorldDirection(cam.position.clone())
    const box = scene.movedScanBox()
    let lo = Infinity
    let hi = -Infinity
    for (let i = 0; i < 8; i++) {
      const c = [i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z]
      const d = (c[0] - cam.position.x) * dir.x + (c[1] - cam.position.y) * dir.y + (c[2] - cam.position.z) * dir.z
      lo = Math.min(lo, d)
      hi = Math.max(hi, d)
    }
    return { near: cam.near, far: cam.far, lo, hi }
  })
const spanned = (s) => s.near <= s.lo && s.hi <= s.far
const spanText = (s) => `near ${s.near.toFixed(1)}, far ${s.far.toFixed(1)}; the part from ${s.lo.toFixed(1)} to ${s.hi.toFixed(1)}`

// A place at one end of the part, a twentieth of it across.
await page.evaluate(() => {
  const scene = window.__scanruler.scene()
  const box = scene.movedScanBox()
  const size = box.min.distanceTo(box.max) / 20
  const at = box.min.clone().lerp(box.max, 0.1)
  scene.fitBox(at.clone().subScalar(size / 2).toArray(), at.clone().addScalar(size / 2).toArray())
})
await sleep(250)
const atPlace = await depthSpan()
check(spanned(atPlace), `a framed place keeps the whole part between the clip planes (${spanText(atPlace)})`)
await page.keyboard.press('3')
await sleep(250)
const turned = await depthSpan()
check(spanned(turned), `and so does the view turned from there (${spanText(turned)})`)

await page.screenshot({ path: shotPath('e2e-nav.png') })

await finish(browser, consoleErrors)
