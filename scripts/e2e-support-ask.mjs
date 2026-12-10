// SPDX-License-Identifier: AGPL-3.0-only
// Quick Scan saves and exports without interrupting the next command.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ballPairScan } from './e2e-fixtures.mjs'
import { awaitDownload, check, click, downloadsTo, fail, finish, launchApp, loadScan } from './e2e-lib.mjs'

const { browser, page, consoleErrors } = await launchApp()
try {
  const dir = mkdtempSync(join(tmpdir(), 'quickscan-save-export-'))
  await downloadsTo(page, dir)
  await loadScan(page, ballPairScan())
  await click(page, '[data-test="save-project"]')
  check(Boolean(await awaitDownload(dir, '.scanruler')), 'Save delivers the project')
  await click(page, '[data-app-menu-button]')
  await click(page, '[data-test="menu-export-cloud"]')
  check(Boolean(await awaitDownload(dir, '.ply')), 'the next command delivers the point cloud')
  check(await page.$('[data-test="support-ask"]') === null, 'save and export leave the viewport available')
} catch (error) { fail(error.stack ?? String(error)) }
finally { await finish(browser, consoleErrors) }
