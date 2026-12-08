// Quick Scan local release builder. Run using the installed Node runtime.
import { readFile, writeFile, cp, mkdir, access } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const workspace = fileURLToPath(new URL('..', import.meta.url))
const config = JSON.parse(await readFile(path.join(workspace, 'quick-scan.project.json'), 'utf8'))
const root = config.sourceRoot
const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'))
const lock = JSON.parse(await readFile(path.join(root, 'package-lock.json'), 'utf8'))
const version = pkg.version
if (!/^\d+\.\d+\.\d+$/.test(version) || lock.version !== version || lock.packages[''].version !== version) throw Error('Package and lockfile versions must agree on a semantic release version.')
const output = path.join(config.releaseRoot, version)
const executable = path.join(output, 'Quick Scan-win32-x64', 'Quick Scan.exe')
try { await access(executable); throw Error(`Release ${version} already exists. Bump the version for the next update; published local builds are immutable.`) } catch (error) { if (error.code !== 'ENOENT') throw error }
const evidence = path.join(config.analysisRoot, `quick-scan-v${version}`)
const stage = path.join(evidence, 'stage')
await mkdir(stage, { recursive: true })
const steps = []
function run(label, command, args, timeout = 240000) {
  console.log(label)
  const result = spawnSync(command, args, { cwd: root, encoding: 'utf8', windowsHide: true, timeout })
  steps.push({ label, exitCode: result.status })
  return writeFile(path.join(evidence, `${label}.log`), `${result.stdout || ''}\n${result.stderr || ''}`).then(() => {
    if (result.error || result.status !== 0) throw result.error || Error(`${label} failed (${result.status}); see ${evidence}`)
  })
}
await run('typescript', process.execPath, ['node_modules/typescript/bin/tsc', '--noEmit'])
await run('production-build', process.execPath, ['node_modules/vite/bin/vite.js', 'build'])
await run('plugin-boundary', process.execPath, ['scripts/check-plugin-boundary.mjs'])
await run('display-units', process.execPath, ['scripts/check-units.mjs'])
await cp(path.join(root, 'dist'), path.join(stage, 'dist'), { recursive: true })
await cp(path.join(root, 'desktop.cjs'), path.join(stage, 'desktop.cjs'))
await cp(path.join(root, 'desktop-startup.cjs'), path.join(stage, 'desktop-startup.cjs'))
await cp(path.join(root, 'updater.cjs'), path.join(stage, 'updater.cjs'))
await cp(path.join(root, 'example-library.cjs'), path.join(stage, 'example-library.cjs'))
await mkdir(path.join(stage, 'src/app'), { recursive: true })
await cp(path.join(root, 'src/app/referenceExamples.json'), path.join(stage, 'src/app/referenceExamples.json'))
await cp(path.join(root, 'preload.cjs'), path.join(stage, 'preload.cjs'))
await cp(path.join(root, 'recents.cjs'), path.join(stage, 'recents.cjs'))
// Startup splash (1.2.2+); older sources have none.
try { await access(path.join(root, 'splash.cjs')); await cp(path.join(root, 'splash.cjs'), path.join(stage, 'splash.cjs')) } catch (error) { if (error.code !== 'ENOENT') throw error }
await cp(path.join(root, 'agent-setup.cjs'), path.join(stage, 'agent-setup.cjs'))
await cp(path.join(root, 'LICENSE'), path.join(stage, 'LICENSE'))
await cp(path.join(root, 'ATTRIBUTION.md'), path.join(stage, 'ATTRIBUTION.md'))
await writeFile(path.join(stage, 'ATTRIBUTION.txt'), `Quick Scan v${version}: local derivative of ScanRuler by Stefan Hermann (CNC Kitchen).\nhttps://github.com/CNCKitchen/ScanRuler\nAGPL-3.0-only; see LICENSE.\n`)
await writeFile(path.join(stage, 'package.json'), JSON.stringify({ name: 'quick-scan', productName: 'Quick Scan', version, main: 'desktop.cjs', license: 'AGPL-3.0-only', author: 'Local derivative; original ScanRuler by CNC Kitchen' }))
const { packager } = await import(pathToFileURL(path.join(root, 'node_modules/@electron/packager/dist/index.js')).href)
const electronVersion = JSON.parse(await readFile(path.join(root, 'node_modules/electron/package.json'), 'utf8')).version
const { stageAI } = await import(pathToFileURL(path.join(root,'scripts/stage-ai.mjs')).href)
const aiResource = await stageAI(root, evidence)
await packager({ dir: stage, out: output, name: 'Quick Scan', executableName: 'Quick Scan', platform: 'win32', arch: 'x64', electronVersion, asar: true, overwrite: false, icon: path.join(root, 'public/favicon.ico'), win32metadata: { CompanyName: 'Local desktop build', ProductName: 'Quick Scan', FileDescription: `Quick Scan v${version}` } })
await cp(aiResource,path.join(path.dirname(executable),'AI',version),{recursive:true})
await run('desktop-smoke', executable, ['--desktop-smoke'], 90000)
const smokePath = path.join(process.env.APPDATA, `QuickScan-v${version}-verification`, 'desktop-smoke.json')
const smoke = JSON.parse(await readFile(smokePath, 'utf8'))
if (smoke.title !== `Quick Scan v${version}` || smoke.errors?.length || !smoke.reopened?.kernel?.includes('ready')) throw Error('Packaged smoke branding, console, or CAD assertion failed.')
await cp(smokePath, path.join(evidence, 'desktop-smoke.json'))
const sha256 = async file => createHash('sha256').update(await readFile(file)).digest('hex')
const manifest = { product: 'Quick Scan', version, createdAt: new Date().toISOString(), sourceRoot: root, executable, electronVersion, steps, smoke, sha256: { executable: await sha256(executable), asar: await sha256(path.join(path.dirname(executable), 'resources/app.asar')) } }
await writeFile(path.join(output, 'release-manifest.json'), JSON.stringify(manifest, null, 2))
await writeFile(path.join(evidence, 'release-manifest.json'), JSON.stringify(manifest, null, 2))
console.log(JSON.stringify({ version, executable, evidence, status: 'verified' }, null, 2))
