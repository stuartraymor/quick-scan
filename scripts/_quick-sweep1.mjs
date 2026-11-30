// Scratch (not shipped): the align sweep's Quick Scan side, driven in the real panel.
import fs from 'node:fs'
import { launchApp, sleep } from './e2e-lib.mjs'
const D = 'C:/Users/stuar/Code/QUICKSCAN/analysis/quick-scan-v0.0.209/align-sweep/'
const only = process.argv.slice(2)
const cases = JSON.parse(fs.readFileSync(D + 'cases.json', 'utf8')).filter((c) => !only.length || only.includes(c.id))
const { browser, page, consoleErrors } = await launchApp({ width: 1600, height: 1100, protocolTimeout: 300000 })
page.on('dialog', (d) => d.accept())
const out = fs.existsSync(D + 'quick-0210.json') ? JSON.parse(fs.readFileSync(D + 'quick-0210.json', 'utf8')) : {}
const groups = { p: 'align-primary-tiles', s: 'align-secondary-tiles', t: 'align-tertiary-tiles' }
const flips = { p: 'align-primary-flip', s: 'align-secondary-flip', t: 'align-origin-flip' }
const sel = { p: 'align-primary', s: 'align-secondary', t: 'align-origin' }
const state = () => page.evaluate((groups, flips) => Object.fromEntries([
  ...Object.entries(groups).map(([k, g]) => [k + 'tiles', [...document.querySelectorAll(`[data-test=${g}] button`)].map((b) => [b.textContent, !b.disabled, b.getAttribute('aria-pressed') === 'true'])]),
  ...Object.entries(flips).map(([k, f]) => { const b = document.querySelector(`[data-test=${f}]`); return [k + 'flip', b ? [!b.disabled, b.getAttribute('aria-pressed') === 'true'] : null] }),
]), groups, flips)
try {
  for (const c of cases) {
    await page.reload({ waitUntil: 'networkidle0' })
    await (await page.$('[data-test=project-input]')).uploadFile(D + 'src-' + c.part + '.qsf')
    await page.waitForFunction(() => /[1-9][\d,]* triangles/.test(document.querySelector('.file-info')?.textContent ?? ''), { timeout: 120000 })
    await sleep(1500)
    await page.click('[data-test=align-menu] summary')
    await page.click('[data-test=align-menu] button')
    await page.waitForSelector('[data-test=align-primary]', { visible: true })
    const ids = await page.evaluate(async () => { const { useStore } = await import('/src/state/store.ts'); const { alignmentReferences } = await import('/src/state/alignModel.ts'); return Object.fromEntries(alignmentReferences(useStore.getState().elements).map((e) => [e.name, e.id])) })
    let tileDone = false, missing = null
    if (c.pfirst) {
      // The primary and its tile first, then the secondary.
      await page.select(`[data-test=${sel.p}]`, String(ids[c.p])); await sleep(300)
      if (c.ptile !== undefined) { const bs = await page.$$(`[data-test=${groups.p}] button`); await bs[c.ptile].click(); await sleep(200) }
      await page.select(`[data-test=${sel.s}]`, String(ids[c.s])); await sleep(300)
      tileDone = true
    } else for (const k of ['p', 's', 't']) if (c[k]) { const got = await page.select(`[data-test=${sel[k]}]`, String(ids[c[k]])); if (!got.length || got[0] !== String(ids[c[k]])) missing = (missing ?? '') + c[k] + ' for ' + k + ' '; await sleep(300) }
    if (missing) { out[c.id] = { case: c, error: 'not offered: ' + missing }; fs.writeFileSync(D + 'quick-0210.json', JSON.stringify(out, null, 1)); console.log(c.id, 'not offered', missing); continue }
    const before = await state()
    for (const k of ['p', 's', 't']) {
      if (c[k + 'tile'] !== undefined && !(tileDone && k === 'p')) { const bs = await page.$$(`[data-test=${groups[k]}] button`); await bs[c[k + 'tile']].click(); await sleep(200) }
      if (c[k + 'flip']) { await page.click(`[data-test=${flips[k]}]`); await sleep(200) }
    }
    const after = await state()
    const p = await page.evaluate(async () => {
      const { useStore, alignmentPreview, alignCenterOf } = await import('/src/state/store.ts')
      const st = useStore.getState(), p = alignmentPreview(st.alignDraft, st.elements, st.modelSize, alignCenterOf(st))
      return { error: p.error, r: p.preview ? [...p.preview.rigid.r] : null, t: p.preview ? [...p.preview.rigid.t] : null, draft: { pa: st.alignDraft.primaryAxis, sa: st.alignDraft.secondaryAxis, ta: st.alignDraft.tertiaryAxis ?? null, tf: !!st.alignDraft.tertiaryFlip } }
    })
    out[c.id] = { case: c, before, after, ...p }
    fs.writeFileSync(D + 'quick-0210.json', JSON.stringify(out, null, 1))
    console.log(c.id, p.error ?? '', p.r && p.r.map((v) => +v.toFixed(4)), p.t && p.t.map((v) => +v.toFixed(3)))
  }
  console.log('console errors', consoleErrors.length)
} catch (e) { console.log("ERR", String(e).slice(0, 300), JSON.stringify(consoleErrors).slice(0, 1500)); await page.screenshot({ path: D + "fail.png" }) } finally { await browser.close() }
