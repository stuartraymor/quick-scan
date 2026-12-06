// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict'
import { launchApp } from './e2e-lib.mjs'

const { browser, page } = await launchApp()
try {
  await page.evaluateOnNewDocument(() => {
    const listeners = new Set()
    window.testUpdateProgress = () => { for (const listener of listeners) listener(1) }
    window.quickScanUpdater = {
      check: async () => ({ status: 'available', version: '1.4.11' }),
      download: async () => ({ status: 'ready' }),
      install: async () => ({ status: 'cancelled' }),
      onProgress(listener) {
        listeners.add(listener)
        return () => listeners.delete(listener)
      },
    }
  })
  await page.reload()
  const button = async (text) => {
    const node = await page.waitForFunction(label =>
      [...document.querySelectorAll('button,[role=tab]')].find(el =>
        el.offsetWidth && el.offsetHeight && el.innerText.trim() === label), {}, text)
    return node.asElement()
  }
  await (await button('Help')).click()
  await (await button('Check for update')).click()
  await (await button('Update to v1.4.11')).click()
  await button('Restart to update')
  await page.evaluate(async () => {
    window.testUpdateProgress()
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  })
  assert.equal(await page.evaluate(() => [...document.querySelectorAll('button')].some(el =>
    el.offsetWidth && el.innerText.trim() === 'Restart to update' && !el.disabled)), true)
  await (await button('Restart to update')).click()
  await button('Restart to update')
  console.log('PASS: late download progress and cancelling installation preserve the ready button')
} finally {
  await browser.close()
}
