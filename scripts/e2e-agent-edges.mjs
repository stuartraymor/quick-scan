// SPDX-License-Identifier: AGPL-3.0-only
// 1.3.93, from the application audit: flat.detect_edges answered with
// whatever the 2D sheet's edge count was when the stage's edge counter next
// moved, not with what its own detection found. Put a section on the sheet
// while the detection runs — a person choosing it in Measure — and the
// command came back with the section's chain count; a section whose cut was
// not taken yet left it waiting. It now answers with the image's chains from
// the detection it ran (or the newer one that replaced it).
//
// An agent pairs, opens a block scan and cuts a section of it, then opens a
// large generated image (slow enough to detect that the sheet can be switched
// mid-run) and detects its edges, switching the sheet to the section while
// that runs.
//   node scripts/e2e-agent-edges.mjs     Env: APP_URL, CHROME, OUT_DIR.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { check, finish, launchAgent, launchApp, OUT_DIR, repoFile, sleep } from './e2e-lib.mjs'
import { encodeGrayPng } from './e2e-flat-fixture.mjs'

if (!existsSync(repoFile('mcp/node_modules/@modelcontextprotocol/sdk/package.json'))) {
  console.error('FATAL: the MCP server has no dependencies yet — run npm --prefix mcp ci.')
  process.exit(1)
}
const { startAgent } = await import('../mcp/tests/client.js')
mkdirSync(OUT_DIR, { recursive: true })

// A block, 20 × 20 × 10 mm.
const v = [[-10, -10, -5], [10, -10, -5], [10, 10, -5], [-10, 10, -5], [-10, -10, 5], [10, -10, 5], [10, 10, 5], [-10, 10, 5]]
const f = [[1, 3, 2], [1, 4, 3], [5, 6, 7], [5, 7, 8], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 4, 8], [3, 8, 7], [4, 1, 5], [4, 5, 8]]
const BLOCK = join(OUT_DIR, 'block.obj')
writeFileSync(BLOCK, [...v.map((p) => `v ${p.join(' ')}`), ...f.map((t) => `f ${t.join(' ')}`)].join('\n'))

// A big sheet of dark discs, faint and strong, on white: its edge count
// depends on the sensitivity, and the detection takes a while.
const W = 4000
const H = 3000
const gray = new Uint8Array(W * H).fill(230)
let seed = 7
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
for (let k = 0; k < 400; k++) {
  const cx = rnd() * W
  const cy = rnd() * H
  const r = 15 + rnd() * 60
  const ink = rnd() < 0.5 ? 40 : 200 // half of them faint
  for (let y = Math.max(0, Math.floor(cy - r)); y < Math.min(H, cy + r); y++) {
    for (let x = Math.max(0, Math.floor(cx - r)); x < Math.min(W, cx + r); x++) {
      if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) gray[y * W + x] = ink
    }
  }
}
const IMAGE = join(OUT_DIR, 'discs.png')
writeFileSync(IMAGE, encodeGrayPng(gray, W, H, 23.622))

const { agent } = await launchAgent(startAgent)
const { call } = agent
const status = await call('scanruler_status')
const link = /(\S+#agent=\d+:[\w-]+)/.exec(status.json?.howToConnect ?? '')?.[1]
const { browser, page, consoleErrors } = await launchApp({ url: link })
const waited = await call('scanruler_wait', { for: 'page', timeoutSeconds: 60 })
check(waited.json?.connected === true, 'the page connected')

const opened = await call('scan_open', { path: BLOCK, units: 'mm' })
check(!opened.error, `scan_open${opened.error ? ` — ${opened.text}` : ''}`)
const section = await call('section_cut', { across: 'XY' })
const sectionChains = section.json?.section?.chains
check(!section.error && sectionChains > 0, `section_cut: ${sectionChains} chains${section.error ? ` — ${section.text}` : ''}`)

const img = await call('flat_open_image', { path: IMAGE })
check(!img.error, `flat_open_image${img.error ? ` — ${img.text}` : ''}`)
/** The sheet's edge status, as the stage shows it. */
const settled = () => page.waitForFunction(() => !/finding|detecting|…/i.test(document.querySelector('[data-test=flat-edge-status]')?.textContent ?? ''), { timeout: 60_000 }).catch(() => {})
await settled(); await sleep(500)

// What the image has at each sensitivity, asked with nothing else going on.
const quiet = async (s) => {
  const t0 = Date.now()
  const r = await call('flat_detect_edges', { sensitivity: s })
  return { chains: r.json?.chains, ms: Date.now() - t0, error: r.error ? r.text : undefined }
}
const low = await quiet(0.1)
const high = await quiet(0.9)
check(low.chains > 0 && high.chains > 0 && low.chains !== sectionChains && high.chains !== sectionChains, `undisturbed: ${low.chains} chains at 0.1 (${low.ms} ms), ${high.chains} at 0.9 (${high.ms} ms); the section has ${sectionChains}`)

// One command, one detection in the worker — at a new sensitivity (the
// slider's effect sees it too) and at the same one.
await page.evaluate(() => {
  window.__edgePosts = 0
  const post = Worker.prototype.postMessage
  Worker.prototype.postMessage = function (msg, ...rest) {
    if (msg && msg.gray && msg.options) window.__edgePosts++
    return post.call(this, msg, ...rest)
  }
})
const mid = await quiet(0.5)
await sleep(500)
const postsNew = await page.evaluate(() => window.__edgePosts)
await quiet(0.5)
await sleep(500)
const postsSame = await page.evaluate(() => window.__edgePosts) - postsNew
check(postsNew === 1 && postsSame === 1, `one detection per command: ${postsNew} at a new sensitivity (${mid.chains} chains at 0.5), ${postsSame} at the same`)

// The same detection, with the sheet switched to the section part way in.
const sectionKey = await page.$eval('[data-test=flat-source]', (s) => [...s.options].find((o) => o.value.startsWith('section:'))?.value)
const pending = Promise.race([
  call('flat_detect_edges', { sensitivity: 0.1 }),
  sleep(60_000).then(() => ({ timedOut: true })),
])
await sleep(Math.min(150, Math.max(20, low.ms / 4)))
await page.select('[data-test=flat-source]', sectionKey)
const switched = await pending
check(!switched.timedOut, 'the command answered (did not wait for ever)')
check(switched.error || switched.json?.chains === low.chains,
  `with the sheet switched to the section mid-run it answers the image's ${low.chains} chains, not the section's ${sectionChains}: ${switched.error ? switched.text : switched.json?.chains}`)
check(await page.$eval('[data-test=flat-source]', (s) => s.value) === sectionKey, 'the section stays on the sheet')

// Back to the image: its detection kept, and the stage says so.
await page.select('[data-test=flat-source]', 'image'); await sleep(300)
const again = await quiet(0.1)
check(again.chains === low.chains, `the image again: ${again.chains} chains at 0.1`)

// The panel's slider still detects again by itself, once.
const postsBefore = await page.evaluate(() => window.__edgePosts)
const shown = () => page.$eval('[data-test=flat-edge-status]', (e) => e.textContent)
await page.$eval('[data-test=flat-edge-sensitivity]', (el) => {
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
  set.call(el, '0.9')
  el.dispatchEvent(new Event('input', { bubbles: true }))
})
await page.waitForFunction((n) => document.querySelector('[data-test=flat-edge-status]')?.textContent.includes(n), { timeout: 30_000 }, high.chains.toLocaleString('en-US')).catch(() => {})
await sleep(500)
const slid = await page.evaluate(() => window.__edgePosts) - postsBefore
const said = await shown()
check(slid === 1 && said.includes(high.chains.toLocaleString('en-US')), `the slider at 0.9: ${slid} detection, "${said.trim()}"`)

await finish(browser, consoleErrors)
await agent.close()
