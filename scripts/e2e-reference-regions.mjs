// SPDX-License-Identifier: AGPL-3.0-only
import { mkdtempSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { CylinderGeometry, SphereGeometry } from 'three'
import { check, fail, finish, launchApp, loadScan, repoFile, shotPath, sleep } from './e2e-lib.mjs'

function saveFixture(name, geometries) {
  const file = shotPath(`reference-regions-${name}.obj`)
  const vertices = [], faces = [], weld = new Map()
  for (const geometry of geometries) {
    const p = geometry.attributes.position
    const indices = Array.from({ length: p.count }, (_, i) => {
      const coordinates = [p.getX(i), p.getY(i), p.getZ(i)]
      const key = coordinates.map(value => Math.round(value * 1e6)).join(',')
      if (!weld.has(key)) {
        vertices.push(`v ${coordinates.join(' ')}`)
        weld.set(key, vertices.length)
      }
      return weld.get(key)
    })
    for (let i = 0; i < geometry.index.count; i += 3) faces.push(`f ${[0, 1, 2].map(k => indices[geometry.index.getX(i + k)]).join(' ')}`)
  }
  writeFileSync(file, [...vertices, ...faces].join('\n'))
  return file
}
const fixture = saveFixture('primitives', [new CylinderGeometry(9, 9, 24, 48, 4), new SphereGeometry(7, 32, 16).translate(24, 1, 0)])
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
const regionMenu = kind => page.click(`[data-region-kind="${kind}"] .explorer-item`, { button: 'right' })
const widthOfInspector = () => page.$eval(selector('tool-inspector'), node => node.getBoundingClientRect().width)
const resizeRegion = async (side, dx) => {
  const point = await page.$eval(selector(`inspector-resize-${side}`), node => {
    const r = node.getBoundingClientRect()
    return { x: r.x + r.width / 2, y: r.y + 75 }
  })
  await page.mouse.move(point.x, point.y)
  await page.mouse.down()
  await page.mouse.move(point.x + dx, point.y, { steps: 8 })
  await page.mouse.up()
}
const regionLayout = () => page.$eval(selector('tool-inspector'), inspector => {
  const panel = inspector.getBoundingClientRect()
  const toolbars = [...inspector.querySelectorAll('[data-test="region-panel"] [role="toolbar"]')]
  return {
    width: panel.width,
    fits: panel.right <= window.innerWidth && toolbars.length === 2 && toolbars.every(toolbar => {
      const buttons = [...toolbar.querySelectorAll('button')].map(button => button.getBoundingClientRect())
      return buttons.length > 0 && buttons.every((button, i) => button.width >= 26 && button.top === buttons[0].top && button.right <= panel.right && (!i || button.left > buttons[i - 1].right))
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

const pointAt = (kind, profile) => page.evaluate((kind, profile) => {
  const scene = window.__scanruler.scene()
  const region = window.__scanruler.measure.getState().referenceRegions.find(r => r.kind === kind && (!profile || r.profile === profile))
  const faces = new Set(region.faces)
  const rect = document.querySelector('.viewport canvas').getBoundingClientRect()
  for (let x = rect.left + 20; x < rect.right; x += 28) for (let y = rect.top + 20; y < rect.bottom; y += 28) {
    if (document.elementFromPoint(x, y)?.tagName !== 'CANVAS') continue
    const hit = scene.scanHitAt(x, y)
    if (hit && faces.has(scene.referenceFaceId(hit.faceIndex))) return { x, y, faces: faces.size }
  }
  throw new Error('Could not find a visible point on ' + kind)
}, kind, profile)
const hoverAt = async (kind, profile) => {
  const point = await pointAt(kind, profile)
  await page.mouse.move(point.x, point.y)
  await page.waitForSelector(selector('region-viewport-hover') + '[data-region-kind="' + kind + '"]')
  return point
}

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
  check(floating.width < 320 && floating.fits, 'the compact floating Region inspector fits both spaced selection toolbars')
  await page.screenshot({ path: shotPath('reference-regions-inspector.png') })
  const viewport = page.viewport()
  await page.setViewport({ ...viewport, width: 1000, height: 650 })
  await click('toggle-inspector-dock')
  const docked = await regionLayout()
  check(docked.width < 320 && docked.fits, 'the docked Region inspector fits its selection toolbars at the minimum desktop window size')
  await click('toggle-inspector-dock')
  await page.setViewport(viewport)
  await click('dock-inspector-left')
  await resizeRegion('right', -170)
  const narrow = await widthOfInspector()
  check(narrow >= 220 && narrow < 350 && await page.$eval(selector('inspector-command-slot'), el => el.scrollWidth > el.clientWidth), 'narrowing a left-docked Region panel exposes horizontal scrolling')
  await click('ribbon-tab-construct')
  await click('ribbon-extract-primitives')
  check(await page.$eval(selector('tool-inspector'), el => el.dataset.dock) === 'floating', 'Extract primitives has its own default dock position')
  check(Math.abs(await widthOfInspector() - floating.width) < 2, 'Region and Extract primitives have the same default width')
  await click('toggle-inspector-dock')
  await click('hide-tool-inspector')
  await click('ribbon-tab-region')
  check(await page.$eval(selector('tool-inspector'), el => el.dataset.dock) === 'left' && Math.abs(await widthOfInspector() - narrow) < 2, 'the Region panel reopens at its saved width and dock side')
  await click('dock-inspector-left')
  await resizeRegion('right', floating.width - narrow)
  await click('ribbon-insert')
  await click('region-tool-wand')
  const manuallyBuilt = []
  for (const [view, point, type] of [['rear', [0, 12, 0], 'Plane'], ['top', [0, 0, 9], 'Cylinder']]) {
    const pixel = await page.evaluate(([view, point]) => {
      const scene = window.__scanruler.scene()
      scene.viewFrom(view)
      return scene.screenPointOf(point)
    }, [view, point])
    await page.mouse.click(pixel.x, pixel.y)
    await page.waitForFunction(() => !document.querySelector('[data-test="region-run-insert"]').disabled)
    await click('region-run-insert')
    await waitForRows(manuallyBuilt.length + 1)
    const faces = await page.evaluate(type => Array.from(window.__scanruler.measure.getState().referenceRegions.find(r => r.kind === type)?.faces ?? []), type)
    check(faces.length > 20, 'manual ' + type + ' classification: ' + faces.length + ' triangles (' + (await rows()).map(r => r.kind).join(', ') + ')')
    manuallyBuilt.push([type, faces])
  }
  await page.evaluate(() => window.__scanruler.scene().viewFrom('iso'))
  await click('ribbon-auto-region')
  await click('region-run-auto')
  await page.waitForFunction(() => {
    const message = document.querySelector('[data-test="region-message"]')?.textContent
    return message && message !== 'Classifying surfaces…'
  })
  console.log('Auto Region:', await page.$eval(selector('region-message'), el => el.textContent), (await rows()).map(r => r.kind))
  await waitForRows(4)
  check((await rows()).map(r => r.kind).sort().join() === 'Cylinder,Plane,Plane,Sphere', 'Auto Region finds the cylinder, two planar caps and sphere')
  check(await page.evaluate(patches => {
    const { referenceRegions } = window.__scanruler.measure.getState()
    return patches.every(([kind, faces]) => referenceRegions.some(region => region.kind === kind && region.faces.length === faces.length && faces.every((face, i) => region.faces[i] === face)))
  }, manuallyBuilt), 'Auto Region regenerates the same plane and cylinder triangles selected by hand')
  const all = await classified()
  check(all.assigned === all.triangleCount && all.unique === all.triangleCount && all.drawn === all.triangleCount, 'the worker classifies every triangle exactly once and renders that membership')
  await page.screenshot({ path: shotPath('reference-regions-auto.png') })
  const hovered = await hoverAt('Sphere')
  check(await page.evaluate(faces => {
    const layer = window.__scanruler.scene().referenceOverlay.hover
    return layer.visible && layer.geometry.drawRange.count === faces * 3 && window.__scanruler.scene().referenceOverlay.hoverBorder.visible
  }, hovered.faces), 'hover illuminates the sphere’s exact triangles')
  check(!await page.$('[data-test="region-tree-row"] .explorer-item[aria-pressed="true"]'), 'hover leaves the tree selection untouched')
  await hoverAt('Cylinder')
  check(await page.evaluate(() => {
    const { referenceRegions } = window.__scanruler.measure.getState()
    const wall = referenceRegions.find(region => region.kind === 'Cylinder')
    const border = window.__scanruler.scene().referenceOverlay.hoverBorder
    const edges = border.geometry.getAttribute('instanceStart').count
    return border.visible && edges > 96 && edges < 120 &&
      '#' + border.material.color.getHexString() === wall.color
  }), 'hover traces the entire visible cylinder wall in its region color without drawing its interior triangle edges')
  await page.screenshot({ path: shotPath('reference-regions-hover-border.png') })
  await page.mouse.move(5, 5)
  await page.waitForSelector(selector('region-viewport-hover'), { hidden: true })
  check(await page.evaluate(() => {
    const overlay = window.__scanruler.scene().referenceOverlay
    return !overlay.hover.visible && !overlay.hoverBorder.visible
  }), 'leaving the viewport clears the hover fill and border')

  await click('ribbon-split')
  check(await page.$eval(selector('region-panel'), panel => panel.dataset.tool === 'split' && !panel.querySelector('[role=toolbar], [data-test=region-sensitivity], [data-test=region-roughness]')), 'Split opens a dedicated panel without Auto Region sliders or general selection tools')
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
  await page.mouse.move(line.x, line.end)
  await page.waitForSelector(selector('region-cut-line'))
  await page.screenshot({ path: shotPath('reference-regions-cut-preview.png') })
  await page.mouse.click(line.x, line.end)
  await page.waitForSelector(selector('region-cut-preview'), { hidden: true })
  await waitForRows(5)
  check((await rows()).filter(r => r.kind === 'Cylinder' && r.profile === 'Arc').length === 2, 'the two-point cut labels both partial cylinders as Arc')
  check((await classified()).unique === all.unique, 'the cut leaves every triangle assigned once')
  await page.screenshot({ path: shotPath('reference-regions-arc-split.png') })
  await hoverAt('Cylinder', 'Arc')
  check((await page.$eval(selector('region-viewport-hover'), label => label.textContent)).includes('Arc'), 'viewport hover includes the split region’s Arc classification')
  await click('undo')
  await waitForRows(4)
  await click('region-split-limit')
  const cross = await page.evaluate(() => {
    const scene = window.__scanruler.scene()
    return [[-5, 0, 7], [5, 0, 7]].map(point => scene.screenPointOf(point))
  })
  const sphereBefore = await page.evaluate(() => window.__scanruler.measure.getState().referenceRegions.find(r => r.kind === 'Sphere').id)
  await click('region-split-line')
  await page.mouse.click(cross[0].x, cross[0].y)
  await page.waitForSelector(selector('region-cut-preview'))
  await page.keyboard.press('Escape')
  await page.waitForSelector(selector('region-cut-preview'), { hidden: true })
  await click('region-split-line')
  await page.mouse.click(cross[0].x, cross[0].y)
  await page.mouse.click(cross[1].x, cross[1].y)
  await waitForRows(5)
  check(await page.evaluate(id => window.__scanruler.measure.getState().referenceRegions.some(r => r.id === id && r.kind === 'Sphere'), sphereBefore), 'the drawn line leaves a region beyond its endpoints untouched')
  await click('undo')
  await waitForRows(4)
  await page.evaluate(() => window.__scanruler.scene().viewFrom('iso'))

  await click('ribbon-group')
  const sphere = await pointAt('Sphere')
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
  await click('region-split-mark')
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
  await regionMenu('Sphere')
  await page.waitForSelector(selector('region-viewport-label'))
  check((await page.$eval(selector('region-viewport-label'), label => label.textContent)).includes('Sphere'), 'selecting a tree region labels its type on the part')
  await click('region-menu-rename')
  await page.type('[aria-label="Region name"]', 'Gauge ball')
  await page.keyboard.press('Enter')
  await regionMenu('Sphere')
  await click('region-menu-color')
  await page.$eval(selector('explorer-color-input'), input => {
    input.value = '#336699'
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
  await regionMenu('Sphere')
  await click('region-menu-triangles')
  check(await page.evaluate(() => {
    const mesh = window.__scanruler.scene()
    const sphere = window.__scanruler.measure.getState().referenceRegions.find(r => r.kind === 'Sphere')
    const picked = mesh.markedReferenceFaces()
    return picked.length === sphere.faces.length && picked.every((face, index) => face === sphere.faces[index])
  }), 'Select triangles restores exactly the faces stored in the region')
  await click('region-deselect')
  await regionMenu('Sphere')
  await click('region-menu-delete')
  await waitForRows(5)
  check(!(await rows()).some(r => r.kind === 'Sphere') && (await classified()).triangleCount === all.triangleCount, 'Delete removes the region without removing scan triangles')
  await click('undo')
  await waitForRows(6)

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
    await click('region-split-mark')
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

  await page.reload({ waitUntil: 'networkidle0' })
  await loadScan(page, saveFixture('coarse-cylinder', [new CylinderGeometry(10, 10, 40, 12, 5)]))
  await (await page.$('[data-test="support-card"] button[aria-label="Close"]'))?.click()
  await click('ribbon-tab-region')
  await click('ribbon-auto-region')
  await click('region-run-auto')
  await waitForRows(3)
  await page.focus(selector('region-sensitivity'))
  await page.keyboard.press('End')
  await click('region-run-auto')
  await page.waitForFunction(() => /3 regions found/.test(document.querySelector('[data-test="region-message"]').textContent))
  check(await page.evaluate(() => {
    const { referenceRegions } = window.__scanruler.measure.getState()
    const walls = referenceRegions.filter(region => region.kind === 'Cylinder')
    return walls.length === 1 && walls[0].faces.length === 120 && referenceRegions.filter(region => region.kind === 'Plane').length === 2
  }), 'regeneration at maximum sensitivity keeps the entire coarse cylinder wall and both caps')

  await page.reload({ waitUntil: 'networkidle0' })
  await loadScan(page, repoFile('public/samples/fridgeBracket_01-reduced.3mf'))
  await (await page.$('[data-test="support-card"] button[aria-label="Close"]'))?.click()
  await click('ribbon-tab-region')
  await click('ribbon-auto-region')
  const bracketRuns = []
  for (const [sensitivity, roughness] of [[1, 3], [5, 3], [10, 3], [5, 8]]) {
    for (const [slider, value] of [['region-sensitivity', sensitivity], ['region-roughness', roughness]]) {
      await page.focus(selector(slider))
      await page.keyboard.press('Home')
      for (let i = 1; i < value; i++) await page.keyboard.press('ArrowRight')
    }
    await click('region-run-auto')
    await page.waitForFunction(() => !document.querySelector('[data-test="region-run-auto"]').disabled && /regions? found/.test(document.querySelector('[data-test="region-message"]').textContent))
    const coverage = await classified()
    const kinds = (await rows()).map(r => r.kind)
    check(coverage.assigned === coverage.unique && coverage.assigned === coverage.triangleCount, 'regenerating the bracket at ' + sensitivity + '/' + roughness + ' classifies every triangle once')
    check(kinds.length < 70 && kinds.filter(kind => kind === 'Plane').length >= 4, 'the bracket retains planar regions without hundreds of fragments at ' + sensitivity + '/' + roughness)
    bracketRuns.push(kinds.length)
    if (sensitivity === 5 && roughness === 3) {
      await hoverAt('Plane')
      check(await page.evaluate(() => window.__scanruler.scene().referenceOverlay.hoverBorder.visible), 'the bracket shows the full colored border of the hovered plane')
      await page.screenshot({ path: shotPath('reference-regions-bracket-hover.png') })
    }
  }
  await page.screenshot({ path: shotPath('reference-regions-bracket.png') })
  check(bracketRuns[0] < bracketRuns[2], 'higher sensitivity preserves finer features on the bracket')
  console.log('Bracket regions at low, default, high, and rough settings:', bracketRuns)

  if (process.env.QUICKSCAN_REGION_REAL_SCAN) {
    await page.reload({ waitUntil: 'networkidle0' })
    await loadScan(page, process.env.QUICKSCAN_REGION_REAL_SCAN)
    await (await page.$('[data-test="support-card"] button[aria-label="Close"]'))?.click()
    await click('ribbon-tab-region')
    await click('ribbon-insert')
    await page.evaluate(() => {
      const scene = window.__scanruler.scene()
      scene.viewFrom('top')
      scene.fitToView()
    })
    await sleep(350)
    const bounds = await page.evaluate(() => {
      const scene = window.__scanruler.scene()
      const points = []
      const area = document.querySelector('.viewport canvas').getBoundingClientRect()
      for (let x = area.left + 20; x < area.right - 10; x += 6) for (let y = area.top + 20; y < area.bottom - 10; y += 6) {
        if (document.elementFromPoint(x, y)?.tagName === 'CANVAS' && scene.scanHitAt(x, y)) points.push([x, y])
      }
      if (!points.length) throw Error('Could not find the bottle in the viewport')
      const xs = points.map(p => p[0]), ys = points.map(p => p[1])
      return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) }
    })
    const point = ([x,y]) => ({ x: bounds.left + x * (bounds.right - bounds.left), y: bounds.top + y * (bounds.bottom - bounds.top) })
    for (const [i, from, to] of [[1, [0.12,0.14], [0.40,0.33]], [2, [0.56,0.65], [0.78,0.82]]]) {
      await click('region-tool-window')
      const a = point(from), b = point(to)
      await page.mouse.move(a.x, a.y)
      await page.mouse.down()
      await page.mouse.move(b.x, b.y, { steps: 10 })
      await page.mouse.up()
      await page.waitForSelector(`${selector('region-run-insert')}:enabled`)
      await click('region-run-insert')
      await waitForRows(i)
    }
    const manualRows = await page.$$(`${selector('region-tree-row')} .explorer-item`)
    await manualRows[1].click()
    await page.waitForSelector(selector('region-viewport-label'))
    console.log('Manually inserted Bottle.stl regions:', (await rows()).map(r => [r.kind, r.profile].filter(Boolean).join(' / ')))
    await page.screenshot({ path: shotPath('reference-regions-bottle-manual.png') })
    await click('ribbon-auto-region')
    await click('region-run-auto')
    await page.waitForFunction(() => /\bregions? found\./.test(document.querySelector('[data-test="region-message"]')?.textContent ?? ''), { timeout: 120_000 })
    const real = await classified()
    check(real.unique === real.triangleCount && real.drawn === real.triangleCount, 'Auto Region covers the full real scan with colored regions')
    const actual = await rows()
    check(actual.some(r => r.kind === 'Cylinder') && actual.some(r => r.kind === 'Plane'), 'the Bottle scan keeps its cylindrical and planar features at default sensitivity')
    console.log('Real scan region types:', actual.reduce((n, r) => ({ ...n, [r.kind]: (n[r.kind] ?? 0) + 1 }), {}))
    await page.screenshot({ path: shotPath('reference-regions-bottle.png') })
  }
} catch (error) {
  fail(error.stack ?? String(error))
} finally {
  await finish(browser, consoleErrors)
}
