// SPDX-License-Identifier: AGPL-3.0-only
// What Quick Scan reads of a list of files, one row each (1.3.96 exchange
// study): a STEP or IGES file by Import CAD's own path — bodies, solids,
// faces, volume, area, box — and a mesh, point or sketch file by the
// parsers the app opens it with. The list is given, not committed:
//   EXCHANGE_FILES=<list.json: [{ "name", "path" }]> EXCHANGE_PROBE_REPORT=<file.json> \
//     node node_modules/vitest/vitest.mjs run plugins/reverse/tests/reExchangeProbe.test.ts
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { parseASC } from '../../../src/core/parsers/asc'
import { parseOBJ } from '../../../src/core/parsers/obj'
import { parsePLY } from '../../../src/core/parsers/ply'
import { parseSTL } from '../../../src/core/parsers/stl'
import { Builder } from '../core/build'
import { cadImportText } from '../core/exchange/cadFile'
import { stepFileKey, type Feature, type ResolveContext } from '../core/features'
import { ReKernel } from '../core/kernel'
import { resolveFeatures } from '../core/resolve'

vi.setConfig({ testTimeout: 1_800_000 })

const listPath = process.env.EXCHANGE_FILES ?? ''
const jobs: { name: string; path: string }[] = listPath && existsSync(listPath) ? JSON.parse(readFileSync(listPath, 'utf8')) : []
const ctx = (): ResolveContext => ({ sections: [], elements: [], modelCenter: [0, 0, 0] })
const buffer = (b: Buffer): ArrayBuffer => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer
const round = (v: number, d = 4) => +v.toFixed(d)

/** Area, signed volume, box and unmatched edges of a triangle mesh. */
function meshFacts(positions: ArrayLike<number>, indices?: ArrayLike<number> | null) {
  const n = indices ? indices.length / 3 : positions.length / 9
  const at = (t: number, c: number) => (indices ? indices[t * 3 + c] : t * 3 + c) * 3
  let area = 0
  let volume = 0
  const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]
  const ids = new Map<string, number>()
  const edges = new Map<number, number>()
  const idOf = (i: number) => {
    const key = `${positions[i]},${positions[i + 1]},${positions[i + 2]}`
    let id = ids.get(key)
    if (id === undefined) ids.set(key, (id = ids.size))
    return id
  }
  for (let t = 0; t < n; t++) {
    const [a, b, c] = [at(t, 0), at(t, 1), at(t, 2)]
    const p = [a, b, c].map((i) => [positions[i], positions[i + 1], positions[i + 2]])
    for (const q of p) for (let k = 0; k < 3; k++) { box[k] = Math.min(box[k], q[k]); box[k + 3] = Math.max(box[k + 3], q[k]) }
    const u = [p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]]
    const v = [p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]]
    const x = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    area += Math.hypot(x[0], x[1], x[2]) / 2
    volume += (p[0][0] * x[0] + p[0][1] * x[1] + p[0][2] * x[2]) / 6
    const w = [idOf(a), idOf(b), idOf(c)]
    for (let k = 0; k < 3; k++) {
      const [i, j] = [w[k], w[(k + 1) % 3]]
      if (i === j) continue
      const key = i < j ? i * 4294967296 + j : j * 4294967296 + i
      edges.set(key, (edges.get(key) ?? 0) + (i < j ? 1 : -1))
    }
  }
  let open = 0
  for (const k of edges.values()) if (k !== 0) open++
  return { triangles: n, distinctPoints: ids.size, area: round(area, 3), volume: round(volume), box: box.map((v) => round(v)), openEdges: open }
}

describe.skipIf(jobs.length === 0)('what Quick Scan reads of each file', () => {
  it('reads them all', async () => {
    const k = await ReKernel.load()
    const rows: Record<string, unknown>[] = []
    for (const job of jobs) {
      const row: Record<string, unknown> = { name: job.name, path: job.path }
      rows.push(row)
      try {
        const bytes = readFileSync(job.path)
        row.bytes = statSync(job.path).size
        const ext = job.path.slice(job.path.lastIndexOf('.') + 1).toLowerCase()
        const t0 = performance.now()
        if (['stp', 'step', 'igs', 'iges'].includes(ext)) {
          const text = cadImportText(job.path.replace(/^.*[\\/]/, ''), bytes.toString('latin1')).text
          const builder = new Builder(k)
          const key = stepFileKey(text)
          builder.addStepFiles([[key, text]])
          const features: Feature[] = [{ id: 7, kind: 'import', name: 'Import 1', file: { key, name: job.name, size: text.length }, visible: true }]
          const out = builder.build(resolveFeatures(features, ctx(), () => []), () => undefined, true)
          const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]
          let area = 0
          for (const b of out.bodies) {
            const f = meshFacts(b.mesh.positions, b.mesh.indices)
            area += f.area
            for (let i = 0; i < 3; i++) { box[i] = Math.min(box[i], f.box[i]); box[i + 3] = Math.max(box[i + 3], f.box[i + 3]) }
          }
          Object.assign(row, {
            kind: 'cad',
            status: out.results[0]?.status ?? 'none',
            bodies: out.bodies.length,
            solids: out.bodies.filter((b) => b.closed).length,
            sheets: out.bodies.filter((b) => !b.closed).length,
            faces: out.bodies.reduce((n, b) => n + b.faces, 0),
            volume: round(out.bodies.filter((b) => b.closed).reduce((n, b) => n + b.volume, 0)),
            area: round(area, 3),
            box: box.map((v) => round(v)),
            names: out.bodies.map((b) => b.label ?? b.name),
          })
          builder.dispose()
        } else if (ext === 'stl' || ext === 'ply' || ext === 'obj') {
          const mesh = ext === 'stl' ? parseSTL(buffer(bytes)) : ext === 'ply' ? parsePLY(buffer(bytes)) : parseOBJ(buffer(bytes))
          Object.assign(row, { kind: mesh.kind === 'points' ? 'points' : 'mesh', ...meshFacts(mesh.positions, mesh.kind === 'indexed' ? mesh.indices : null) })
        } else if (ext === 'asc' || ext === 'xyz') {
          const cloud = parseASC(buffer(bytes))
          const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]
          for (let i = 0; i < cloud.positions.length; i += 3) for (let c = 0; c < 3; c++) { box[c] = Math.min(box[c], cloud.positions[i + c]); box[c + 3] = Math.max(box[c + 3], cloud.positions[i + c]) }
          Object.assign(row, { kind: 'points', points: cloud.positions.length / 3, box: box.map((v) => round(v)) })
        } else if (ext === 'dxf') {
          const lines = bytes.toString('latin1').split(/\r?\n/)
          const counts: Record<string, number> = {}
          let inEntities = false
          for (let i = 0; i + 1 < lines.length; i += 2) {
            const code = lines[i].trim()
            const value = lines[i + 1].trim()
            if (code === '2' && value === 'ENTITIES') inEntities = true
            else if (code === '0' && value === 'ENDSEC') inEntities = false
            else if (inEntities && code === '0') counts[value] = (counts[value] ?? 0) + 1
          }
          Object.assign(row, { kind: 'dxf', version: /AC10\d\d/.exec(bytes.toString('latin1'))?.[0] ?? null, entities: counts })
        } else row.kind = 'unread'
        row.ms = Math.round(performance.now() - t0)
      } catch (e) {
        row.error = e instanceof Error ? e.message : String(e)
      }
    }
    if (process.env.EXCHANGE_PROBE_REPORT) writeFileSync(process.env.EXCHANGE_PROBE_REPORT, JSON.stringify(rows, null, 1))
    expect(rows.length).toBe(jobs.length)
  })
})
