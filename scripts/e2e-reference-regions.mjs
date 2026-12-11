// SPDX-License-Identifier: AGPL-3.0-only
import { mkdtempSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { CylinderGeometry, SphereGeometry } from 'three'
import { check, fail, finish, launchApp, loadScan, shotPath, sleep } from './e2e-lib.mjs'

function saveFixture(name, geometries) {
  const file = shotPath(`reference-regions-${name}.obj`)
  const vertices = [], faces = []
  for (const geometry of geometries) {
    const first = vertices.length + 1
    const p = geometry.attributes.position
    for (let i = 0; i < p.count; i++) vertices.push(`v ${p.getX(i)} ${p.getY(i)} ${p.getZ(i)}`)
    for (let i = 0; i < geometry.index.count; i += 3) faces.push(`f ${[0, 1, 2].map(k => first + geometry.index.getX(i + k)).join(' ')}`)
  }
  writeFileSync(file, [...vertices, ...faces].join('\n'))
  return file
}
const fixture = saveFixture('primitives', [new CylinderGeometry(9, 9, 24, 32, 4), new SphereGeometry(7, 32, 16).translate(24, 1, 0)])
const { browser, page, consoleErrors } = await launchApp({ agentDataOk: false })
page.on('dialog', dialog => dialog.type() === 'beforeunload' ? dialog.accept() : dialog.dismiss())
const selector = id => `[data-test="${id}"]`
const click = id => page.click(selector(id))
const rows = () => page.$$eval(selector('region-tree-row'), els => els.map(row => ({
  kind: row.dataset.regionKind,
  profile: row.dataset.regionProfile,
  name: row.querySelector('.explorer-item span').textContent,
  color: row.querySelector('input[type=color]').value,
  visible: row.querySelector('[data-test=region-visible]').checked,
})))
const waitForRows = count => page.waitForFunction(n => document.querySelectorAll('[data-test="region-tree-row"]').length === n, {}, count)
const pickRow = kind => page.click(`[data-region-kind="${kind}"] .explorer-item`)
const regionLayout = () => page.$eval(selector('tool-inspector'), inspector => {
  const panel = inspector.getBoundingClientRect()
  const toolbars = [...inspector.querySelectorAll('[data-test="region-panel"] [role="toolbar"]')]
  return {
    width: panel.width,
    fits: panel.right <= window.innerWidth && toolbars.length === 2 && toolbars.every(toolbar => {
      const buttons = [...toolbar.querySelectorAll('button')].map(button => button.getBoundingClientRect())
      return buttons.length > 0 && buttons.every(button => button.width >= 32 && button.top === buttons[0].top && button.right <= panel.right)
    }),
  }
})
const classified = () => page.evaluate(() => {
  const { triangleCount, referenceRegions } = window.__scanruler.measure.getState()
  const ids = referenceRegions.flatMap(r => [...r.faces])
  const overlay = window.__scanruler.scene().referenceOverlay.mesh
  return { triangleCount, assigned: ids.length, unique: new Set(ids).size, drawn: (overlay.geometry.attributes.position?.count ?? 0) / 3 }
})
const markHalfCylinder = () => page.evaluate(async () => {
  const scene = window.__scanruler.scene(), index = scene.scanIndices(true)
  const cylinder = window.__scanruler.measure.getState().referenceRegions.find(r => r.kind === 'Cylinder')
  const half = cylinder.faces.slice(0, cylinder.faces.length / 2)
  const vertices = new Set()
  for (const face of half) for (let e = 0; e < 3; e++) vertices.add(index[3 * face + e])
  scene.setPaintedVertices(Uint32Array.from(vertices), '#ffffff')
  ;(await import('/src/state/markStore.ts')).useMark.getState().setCount(vertices.size)
})

try {
  await loadScan(page, fixture)
  await (await page.$('[data-test="support-card"] button[aria-label="Close"]'))?.click()
  const tabs = await page.$$eval('[role=tablist] [role=tab]', els => els.map(el => el.textContent))
  check(tabs.slice(tabs.indexOf('Construct'), tabs.indexOf('Construct') + 3).join(',') === 'Construct,Region,Freeform', 'Region is between Construct and Freeform')
  check(tabs.includes('AI') && tabs.includes('Analysis'), 'AI and Analysis are still available')
  await click('ribbon-tab-region')
  const styles = await page.$eval(selector('tool-inspector'), el => [document.documentElement.dataset.theme, getComputedStyle(el).backgroundColor])
  check(styles.join('/') === 'dark/rgb(37, 40, 44)', 'Region shares the dark Extract primitives styling')
  check((await page.$$('.desktop-ribbon :is([data-test="ribbon-open"], [data-test="ribbon-save"])')).length === 0, 'the Region ribbon leaves out Open and Save')
  check((await page.$$(selector('region-tool-brush'))).length === 1 && (await page.$$(selector('region-tool-wand'))).length === 1, 'Region provides Brush and Magic Wand')
  const floating = await regionLayout()
  check(floating.width >= 400 && floating.fits, 'the wider floating Region inspector fits both selection toolbars')
  await page.screenshot({ path: shotPath('reference-regions-inspector.png') })
  const viewport = page.viewport()
  await page.setViewport({ ...viewport, width: 1000, height: 650 })
  await click('toggle-inspector-dock')
  const docked = await regionLayout()
  check(docked.width >= 400 && docked.fits, 'the docked Region inspector fits its selection toolbars at the minimum desktop window size')
  await click('toggle-inspector-dock')
  await page.setViewport(viewport)
  await click('ribbon-auto-region')
  await click('region-run-auto')
  await page.waitForFunction(() => {
    const message = document.querySelector('[data-test="region-message"]')?.textContent
    return message && message !== 'Classifying surfaces…'
  })
  console.log('Auto Region:', await page.$eval(selector('region-message'), el => el.textContent), (await rows()).map(r => r.kind))
  await waitForRows(4)
  check((await rows()).map(r => r.kind).sort().join() === 'Cylinder,Plane,Plane,Sphere', 'Auto Region finds the cylinder, two planar caps and sphere')
  const all = await classified()
  check(all.assigned === all.triangleCount && all.unique === all.triangleCount && all.drawn === all.triangleCount, 'the worker classifies every triangle exactly once and renders that membership')
  await page.screenshot({ path: shotPath('reference-regions-auto.png') })

  await click('ribbon-split')
  await pickRow('Cylinder')
  await click('region-split-line')
  const line = await page.evaluate(() => {
    const scene = window.__scanruler.scene()
    const surface = new Set(window.__scanruler.measure.getState().referenceRegions.find(r => r.kind === 'Cylinder').faces)
    scene.viewFrom('top')
    scene.fitToView()
    const rect = document.querySelector('.viewport canvas').getBoundingClientRect()
    const columns = []
    for (let x = rect.left + 12; x < rect.right; x += 14) {
      const hits = []
      for (let y = rect.top + 12; y < rect.bottom; y += 14) {
        if (document.elementFromPoint(x, y)?.tagName !== 'CANVAS') continue
        const hit = scene.scanHitAt(x, y)
        if (hit && surface.has(scene.referenceFaceId(hit.faceIndex))) hits.push(y)
      }
      if (hits.length >= 6) columns.push({ x, hits })
    }
    const center = columns[Math.floor(columns.length / 2)]
    if (!center) throw new Error('Could not find two points on the cylindrical wall.')
    return { x: center.x, start: center.hits[1], end: center.hits.at(-2) }
  })
  await page.mouse.click(line.x, line.start)
  await page.waitForFunction(() => document.querySelector('[data-test="region-message"]')?.textContent.includes('second point'))
  await page.mouse.click(line.x, line.end)
  await waitForRows(5)
  check((await rows()).filter(r => r.kind === 'Cylinder' && r.profile === 'Arc').length === 2, 'the two-point cut labels both partial cylinders as Arc')
  check((await classified()).unique === all.unique, 'the cut leaves every triangle assigned once')
  await page.screenshot({ path: shotPath('reference-regions-arc-split.png') })
  await click('undo')
  await waitForRows(4)
  await page.evaluate(() => window.__scanruler.scene().viewFrom('iso'))

  await click('ribbon-group')
  const sphere = await page.evaluate(() => {
    const scene = window.__scanruler.scene()
    const faces = new Set(window.__scanruler.measure.getState().referenceRegions.find(r => r.kind === 'Sphere').faces)
    const rect = document.querySelector('.viewport canvas').getBoundingClientRect()
    for (let x = rect.left + 20; x < rect.right; x += 28) for (let y = rect.top + 20; y < rect.bottom; y += 28) {
      const target = document.elementFromPoint(x, y)
      if (target?.tagName !== 'CANVAS') continue
      const hit = scene.scanHitAt(x, y)
      if (hit && faces.has(scene.referenceFaceId(hit.faceIndex))) return { x, y }
    }
    throw new Error('Could not find a visible point on the sphere.')
  })
  await page.mouse.click(sphere.x, sphere.y)
  check(await page.$eval('[data-region-kind="Sphere"] .explorer-item', el => el.getAttribute('aria-pressed') === 'true'), 'viewport region picking selects the matching tree row')
  await click('region-tool-brush')
  await page.mouse.move(sphere.x, sphere.y)
  await page.mouse.down()
  await page.mouse.move(sphere.x + 4, sphere.y + 1)
  await page.mouse.up()
  await page.waitForFunction(() => document.querySelector('[data-test="region-count"]')?.textContent.includes('points selected'))
  check(await page.$eval(selector('region-tool-brush'), el => el.getAttribute('aria-pressed') === 'true'), 'Brush marks the scan from the Region inspector')
  await page.screenshot({ path: shotPath('reference-regions-selection.png') })
  await click('region-deselect')
  await pickRow('Cylinder')
  await page.keyboard.down('Control')
  await pickRow('Plane')
  await page.keyboard.up('Control')
  await click('region-run-group')
  await waitForRows(3)
  check((await rows()).some(r => r.kind === 'Freeform'), 'Group combines unlike selections and classifies the union')
  await click('ribbon-split')
  await pickRow('Freeform')
  await click('region-run-split-auto')
  await waitForRows(4)
  check((await rows()).map(r => r.kind).sort().join() === 'Cylinder,Plane,Plane,Sphere', 'Split by geometry recovers the cylinder and plane')
  await pickRow('Cylinder')
  await click('region-tool-brush')
  await markHalfCylinder()
  await click('region-run-split-selection')
  await waitForRows(5)
  check((await rows()).filter(r => r.kind === 'Cylinder').length === 2, 'Split by selection classifies both cylindrical pieces')
  await click('ribbon-insert')
  await markHalfCylinder()
  await click('region-run-insert')
  await waitForRows(6)
  const after = await classified()
  check(after.assigned === all.assigned && after.unique === all.unique, 'Insert reassigns the marked faces without duplicating or losing any')

  const row = '[data-region-kind="Sphere"]'
  await page.click(`${row} button[aria-label^="Rename"]`)
  await page.type('[aria-label="Region name"]', 'Gauge ball')
  await page.keyboard.press('Enter')
  await page.$eval(`${row} input[type=color]`, input => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '#336699')
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await page.click(`${row} [data-test=region-visible][aria-checked=true]`)
  check((await classified()).drawn < all.drawn, 'hiding a region removes its viewport overlay')
  await page.click(`${row} [data-test=region-visible][aria-checked=false]`)
  check((await classified()).drawn === all.drawn, 'show restores the viewport overlay')
  await click('undo')
  await page.waitForSelector(`${row} [data-test=region-visible][aria-checked=false]`)
  await click('redo')
  await page.waitForSelector(`${row} [data-test=region-visible][aria-checked=true]`)
  check((await rows()).some(r => r.name === 'Gauge ball' && r.color === '#336699' && r.visible), 'rename, color, and visibility are editable in the tree, with undo and redo')

  const savedRows = await rows()
  const downloads = mkdtempSync(join(tmpdir(), 'quickscan-regions-'))
  const cdp = await browser.target().createCDPSession()
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads })
  await click('workspace-elements')
  await click('ribbon-save')
  let project
  for (let retry = 0; retry < 100 && !project; retry++) {
    project = readdirSync(downloads).find(name => name.endsWith('.scanruler'))
    if (!project) await sleep(100)
  }
  if (!project) throw new Error('Saved region project was not downloaded.')
  await page.reload({ waitUntil: 'networkidle0' })
  const input = await page.waitForSelector(selector('project-input'))
  await input.uploadFile(join(downloads, project))
  await waitForRows(savedRows.length)
  check(JSON.stringify(await rows()) === JSON.stringify(savedRows) && (await classified()).drawn === all.drawn, 'project reopen restores all region metadata and viewport membership')

  const profileFixtures = [
    ['Arc', new CylinderGeometry(10, 10, 26, 48, 6, true, 0, Math.PI * 1.4)],
    ['Curve', new CylinderGeometry(10, 10, 24, 80, 8, true).scale(0.61, 1, 1)],
    ['Freeform', new SphereGeometry(10, 100, 50).scale(1, 2, 0.62)],
  ]
  for (const [type, geometry] of profileFixtures) {
    await page.reload({ waitUntil: 'networkidle0' })
    await loadScan(page, saveFixture(type.toLowerCase(), [geometry]))
    await (await page.$('[data-test="support-card"] button[aria-label="Close"]'))?.click()
    await click('ribbon-tab-region')
    await click('ribbon-auto-region')
    await click('region-run-auto')
    await page.waitForSelector(selector('region-tree-row'))
    const label = row => row.profile ?? row.kind
    const initial = await rows()
    check(label(initial[0]) === type, `Auto Region labels the ${type} fixture as ${type}`)
    await click('ribbon-split')
    await page.click(`${selector('region-tree-row')} .explorer-item`)
    await click('region-tool-brush')
    await page.evaluate(async () => {
      const scene = window.__scanruler.scene()
      const positions = scene.scanPositions()
      const vertices = []
      for (let i = 0; i < positions.length / 3; i++) if (positions[i * 3 + 1] >= -1e-5) vertices.push(i)
      scene.setPaintedVertices(Uint32Array.from(vertices), '#ffffff')
      ;(await import('/src/state/markStore.ts')).useMark.getState().setCount(vertices.length)
    })
    await click('region-run-split-selection')
    await waitForRows(initial.length + 1)
    const split = await rows()
    check(split.slice(-2).every(row => label(row) === type), `Split classifies both new regions as ${type}`)
    const coverage = await classified()
    check(coverage.assigned === coverage.triangleCount && coverage.unique === coverage.triangleCount, `Splitting ${type} preserves every triangle`)
  }

  if (process.env.QUICKSCAN_REGION_REAL_SCAN) {
    await page.reload({ waitUntil: 'networkidle0' })
    await loadScan(page, process.env.QUICKSCAN_REGION_REAL_SCAN)
    await (await page.$('[data-test="support-card"] button[aria-label="Close"]'))?.click()
    await click('ribbon-tab-region')
    await click('ribbon-auto-region')
    await click('region-run-auto')
    await page.waitForSelector(selector('region-tree-row'), { timeout: 120_000 })
    const real = await classified()
    check(real.unique === real.triangleCount && real.drawn === real.triangleCount, 'Auto Region covers the full real scan with colored regions')
    console.log('Real scan region types:', (await rows()).reduce((n, r) => ({ ...n, [r.kind]: (n[r.kind] ?? 0) + 1 }), {}))
    await page.screenshot({ path: shotPath('reference-regions-bottle.png') })
  }
} catch (error) {
  fail(error.stack ?? String(error))
} finally {
  await finish(browser, consoleErrors)
}
