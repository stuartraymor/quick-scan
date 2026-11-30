import fs from 'node:fs'
import { launchApp, sleep } from './e2e-lib.mjs'
const { browser, page } = await launchApp({ protocolTimeout: 300000 })
page.on('dialog', (d) => d.accept())
await (await page.$('[data-test=project-input]')).uploadFile(process.argv[2])
await page.waitForFunction(() => /[1-9][\d,]* triangles/.test(document.querySelector('.file-info')?.textContent ?? ''), { timeout: 120000 })
await sleep(1500)
const f = await page.evaluate(async () => { const { useStore } = await import('/src/state/store.ts'); return useStore.getState().elements.map((e) => ({ name: e.name, fit: e.fit })) })
fs.writeFileSync(process.argv[3], JSON.stringify(f))
for (const e of f) console.log(e.name, JSON.stringify(e.fit, (k, v) => typeof v === 'number' ? +v.toFixed(4) : v))
await browser.close()
