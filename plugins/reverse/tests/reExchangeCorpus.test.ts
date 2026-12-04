// SPDX-License-Identifier: AGPL-3.0-only
// The exchange corpus (1.3.96): a folder of parts as the reference
// application wrote them — each part under three STEP protocols, as IGES and
// as a model STL — read by Import CAD's own path and written again by Export
// Model's. For every part: each of the reference's files comes in as the
// same bodies; Quick Scan's own STEP (three protocols) and IGES of those
// bodies come back as the same bodies; its STL holds their volume, closed.
// The numbers are written as a report, the compatibility matrix's evidence.
//
// The corpus is not committed (it is the reference application's output):
//   EXCHANGE_CORPUS=<folder of part folders> EXCHANGE_REPORT=<file.json> \
//     node node_modules/vitest/vitest.mjs run plugins/reverse/tests/reExchangeCorpus.test.ts
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { buildMeshFile } from '../../../src/core/exportMesh'
import { parseSTL } from '../../../src/core/parsers/stl'
import { Builder } from '../core/build'
import { cadImportText } from '../core/exchange/cadFile'
import { stepToIges } from '../core/exchange/stepToIges'
import { stepFileKey, type Feature, type ResolveContext } from '../core/features'
import { ReKernel } from '../core/kernel'
import { resolveFeatures } from '../core/resolve'

vi.setConfig({ testTimeout: 900_000 })

const root = process.env.EXCHANGE_CORPUS ?? ''
const parts = root && existsSync(root) ? readdirSync(root).filter((d) => statSync(join(root, d)).isDirectory()).sort() : []
const kernelPromise = ReKernel.load()
const ctx = (): ResolveContext => ({ sections: [], elements: [], modelCenter: [0, 0, 0] })

interface Summary {
  bodies: number
  solids: number
  sheets: number
  faces: number
  volume: number
  area: number
  box: number[]
  ms: number
  status: string
}

/** Area, enclosed volume, box and open edges of a triangle mesh. */
function meshFacts(positions: ArrayLike<number>, indices?: ArrayLike<number>) {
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
      // A directed edge and its mate cancel on a closed, oriented surface.
      const key = i < j ? i * 4294967296 + j : j * 4294967296 + i
      edges.set(key, (edges.get(key) ?? 0) + (i < j ? 1 : -1))
    }
  }
  let open = 0
  for (const k of edges.values()) if (k !== 0) open++
  return { triangles: n, area, volume, box, openEdges: open }
}

function importOf(builder: Builder, name: string, text: string): Summary & { ids: number[]; names: string[] } {
  const t0 = performance.now()
  const key = stepFileKey(text)
  builder.addStepFiles([[key, text]])
  const features: Feature[] = [{ id: 7, kind: 'import', name: 'Import 1', file: { key, name, size: text.length }, visible: true }]
  const out = builder.build(resolveFeatures(features, ctx(), () => []), () => undefined, true)
  const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]
  let area = 0
  for (const b of out.bodies) {
    const f = meshFacts(b.mesh.positions, b.mesh.indices)
    area += f.area
    for (let k = 0; k < 3; k++) { box[k] = Math.min(box[k], f.box[k]); box[k + 3] = Math.max(box[k + 3], f.box[k + 3]) }
  }
  return {
    bodies: out.bodies.length,
    solids: out.bodies.filter((b) => b.closed).length,
    sheets: out.bodies.filter((b) => !b.closed).length,
    faces: out.bodies.reduce((n, b) => n + b.faces, 0),
    volume: out.bodies.filter((b) => b.closed).reduce((n, b) => n + b.volume, 0),
    area,
    box,
    ms: Math.round(performance.now() - t0),
    status: out.results[0]?.status ?? 'none',
    ids: out.bodies.map((b) => b.id),
    names: out.bodies.map((b) => b.name),
  }
}

const brief = (s: Summary) => ({ bodies: s.bodies, solids: s.solids, sheets: s.sheets, faces: s.faces, volume: +s.volume.toFixed(4), area: +s.area.toFixed(3), box: s.box.map((v) => +v.toFixed(4)), ms: s.ms, status: s.status })
const rel = (a: number, b: number) => (Math.abs(b) < 1e-9 ? Math.abs(a - b) : Math.abs(a - b) / Math.abs(b))
const boxGap = (a: number[], b: number[]) => Math.max(...a.map((v, i) => Math.abs(v - b[i])))

const report: Record<string, unknown> = {}
/** EXCHANGE_OUT=<folder>: Quick Scan's own files of each part are kept
 *  there, to be opened in the reference application and elsewhere. */
const keep = (part: string, name: string, bytes: string | Uint8Array) => {
  const out = process.env.EXCHANGE_OUT
  if (!out) return
  mkdirSync(join(out, part), { recursive: true })
  writeFileSync(join(out, part, name), bytes)
}
afterAll(() => {
  if (process.env.EXCHANGE_REPORT && parts.length > 0) writeFileSync(process.env.EXCHANGE_REPORT, JSON.stringify(report, null, 1))
})

describe.skipIf(parts.length === 0)('the exchange corpus', () => {
  for (const part of parts) {
    it(`${part}: the reference’s files come in alike, and ours come back alike`, async () => {
      const k = await kernelPromise
      const dir = join(root, part)
      const read = (name: string) => (existsSync(join(dir, name)) && statSync(join(dir, name)).size > 0 ? readFileSync(join(dir, name), 'latin1') : null)
      const row: Record<string, unknown> = {}
      report[part] = row
      const problems: string[] = []
      const notes: string[] = []
      const same = (what: string, got: Summary, want: Summary, volumeTol = 1e-5, boxTol = 1e-3, iges = false) => {
        if (got.status !== 'ok') problems.push(`${what}: the import failed`)
        // An IGES file of trimmed surfaces does not say which of its bodies
        // are solids: faces that close are sewn into one. A surface body
        // that happens to close (p01 has one, 1 mm³) comes in as a solid, and
        // one whose faces do not all meet as more bodies than it was.
        if (iges && (got.solids !== want.solids || got.bodies !== want.bodies)) {
          if (got.solids < want.solids || got.bodies < want.bodies || got.bodies > want.bodies + 2) problems.push(`${what}: ${got.bodies} bodies, ${got.solids} solids against ${want.bodies}, ${want.solids}`)
          else notes.push(`${what}: ${got.bodies} bodies (${got.solids} solids) where the STEP file has ${want.bodies} (${want.solids}) — closed surface bodies sew into solids`)
        } else {
          if (got.solids !== want.solids) problems.push(`${what}: ${got.solids} solids against ${want.solids}`)
          if (got.bodies !== want.bodies) problems.push(`${what}: ${got.bodies} bodies against ${want.bodies}`)
        }
        if (got.faces !== want.faces) problems.push(`${what}: ${got.faces} faces against ${want.faces}`)
        if (rel(got.volume, want.volume) > volumeTol) problems.push(`${what}: volume ${got.volume} against ${want.volume}`)
        if (rel(got.area, want.area) > 2e-3) problems.push(`${what}: area ${got.area} against ${want.area}`)
        if (boxGap(got.box, want.box) > boxTol) problems.push(`${what}: box off by ${boxGap(got.box, want.box)}`)
      }

      // ---- the reference's files, in --------------------------------------------------
      const ref214 = read(`${part}-ap214.stp`)
      if (!ref214) { row.skipped = 'no CAD model in this part'; return }
      // What came back from the reference application is its own writing of
      // the part: it joins faces that share a surface (so the count of faces
      // is a note, not a fault), and a freeform body's volume is each
      // kernel's estimate. Reading IGES, it leaves out every cone and torus
      // — its own files' too (measured 3 Dec 2026, v8.0.128) — so a part
      // that has them is held only to having come back at all.
      const conesAndTori = (ref214.match(/=\s*(CONICAL_SURFACE|TOROIDAL_SURFACE)\s*\(/g) ?? []).length
      const through = (what: string, got: Summary, iges: boolean) => {
        const want = base
        if (got.status !== 'ok') { problems.push(`${what}: the import failed`); return }
        if (iges && conesAndTori > 0) {
          notes.push(`${what}: ${got.bodies} bodies (${got.solids} solids), ${got.faces} faces against ${want.bodies} (${want.solids}), ${want.faces} — the reference’s IGES import leaves out cones and tori (${conesAndTori} here)`)
          if (got.faces === 0) problems.push(`${what}: nothing came back`)
          return
        }
        if (got.solids !== want.solids) problems.push(`${what}: ${got.solids} solids against ${want.solids}`)
        if (got.bodies !== want.bodies) problems.push(`${what}: ${got.bodies} bodies against ${want.bodies}`)
        if (got.faces !== want.faces) notes.push(`${what}: ${got.faces} faces against ${want.faces} (the reference joins faces of one surface)`)
        if (rel(got.volume, want.volume) > 3e-3) problems.push(`${what}: volume ${got.volume} against ${want.volume}`)
        if (rel(got.area, want.area) > 2e-3) problems.push(`${what}: area ${got.area} against ${want.area}`)
        if (boxGap(got.box, want.box) > 0.03) problems.push(`${what}: box off by ${boxGap(got.box, want.box)}`)
      }
      const main = new Builder(k)
      const base = importOf(main, `${part}-ap214.stp`, ref214)
      row.reference = { 'step-ap214': brief(base) }
      const refIn = row.reference as Record<string, unknown>
      expect(base.status).toBe('ok')
      for (const [label, file] of [['step-ap203', `${part}-ap203.stp`], ['step-ap242', `${part}-ap242.stp`], ['iges', `${part}.iges`], ['igs', `${part}.igs`]] as const) {
        const text = read(file)
        if (!text) { refIn[label] = 'not written by the reference'; continue }
        const b = new Builder(k)
        try {
          const got = importOf(b, file, cadImportText(file, text).text)
          refIn[label] = brief(got)
          // An IGES file's boundaries are the writer's own approximations of
          // the edges (15 µm off in one of the reference's), and a freeform
          // body's volume is the kernel's estimate.
          if (label === 'iges' || label === 'igs') same(`reference ${label}`, got, base, 1.5e-3, 0.03, true)
          else same(`reference ${label}`, got, base)
        } catch (e) {
          refIn[label] = `failed: ${e instanceof Error ? e.message : String(e)}`
          problems.push(`reference ${label}: ${e instanceof Error ? e.message : String(e)}`)
        }
        b.dispose()
      }
      const refStl = existsSync(join(dir, `${part}-model.stl`)) ? readFileSync(join(dir, `${part}-model.stl`)) : null
      let refMesh: ReturnType<typeof meshFacts> | null = null
      if (refStl && refStl.length > 84) {
        const parsed = parseSTL(refStl.buffer.slice(refStl.byteOffset, refStl.byteOffset + refStl.length) as ArrayBuffer)
        refMesh = meshFacts(parsed.positions, parsed.indices)
        refIn.stl = { bytes: refStl.length, triangles: refMesh.triangles, volume: +refMesh.volume.toFixed(4), area: +refMesh.area.toFixed(3), box: refMesh.box.map((v) => +v.toFixed(4)), openEdges: refMesh.openEdges }
      }

      // ---- ours, out and in again ------------------------------------------------------
      const ours: Record<string, unknown> = {}
      row.quickScan = ours
      const labels = base.names.map((name) => ({ name }))
      const steps: Record<string, string> = {}
      for (const schema of ['AP214', 'AP203', 'AP242'] as const) {
        if (schema !== 'AP214') await k.prepareStepProtocols()
        const t0 = performance.now()
        const text = main.exportStepMended(base.ids, labels, schema === 'AP214' ? undefined : schema).text
        const ms = Math.round(performance.now() - t0)
        steps[schema] = text
        keep(part, `${part}-qs-${schema.toLowerCase()}.stp`, text)
        const b = new Builder(k)
        const got = importOf(b, `ours-${schema}.stp`, text)
        ours[`step-${schema.toLowerCase()}`] = { bytes: text.length, writeMs: ms, ...brief(got) }
        same(`our STEP ${schema}`, got, base)
        b.dispose()
      }
      {
        const t0 = performance.now()
        const made = stepToIges(steps.AP214, { product: part, fileName: `${part}.igs` })
        const ms = Math.round(performance.now() - t0)
        keep(part, `${part}-qs.igs`, made.iges)
        const b = new Builder(k)
        const got = importOf(b, `ours.igs`, cadImportText('ours.igs', made.iges).text)
        ours.iges = { bytes: made.iges.length, writeMs: ms, trimmedSurfaces: made.faces, skipped: made.skipped, referenceBytes: read(`${part}.igs`)?.length ?? null, ...brief(got) }
        if (Object.keys(made.skipped).length > 0) problems.push(`our IGES leaves out ${JSON.stringify(made.skipped)}`)
        same('our IGES', got, base, 1.5e-3, 1e-3, true)
        b.dispose()
      }
      {
        const t0 = performance.now()
        const meshes = base.ids.map((id) => main.meshById(id, 0.01)?.mesh).filter((m) => m !== undefined)
        const file = buildMeshFile('stl', meshes.map((m, i) => ({ name: base.names[i] ?? `Body ${i + 1}`, positions: m.positions, indices: m.indices })), null, 'Quick Scan - CAD model')
        const ms = Math.round(performance.now() - t0)
        if (!file) problems.push('our STL: nothing written')
        else {
          keep(part, `${part}-qs-model.stl`, file.bytes)
          const parsed = parseSTL(file.bytes.buffer.slice(file.bytes.byteOffset, file.bytes.byteOffset + file.bytes.length) as ArrayBuffer)
          const f = meshFacts(parsed.positions, parsed.indices)
          ours.stl = { bytes: file.bytes.length, writeMs: ms, triangles: f.triangles, volume: +f.volume.toFixed(4), area: +f.area.toFixed(3), box: f.box.map((v) => +v.toFixed(4)), openEdges: f.openEdges }
          if (file.bytes.length !== 84 + f.triangles * 50) problems.push('our STL: not a well-formed binary STL')
          if (rel(f.area, base.area) > 5e-3) problems.push(`our STL: area ${f.area} against the bodies’ ${base.area}`)
          if (boxGap(f.box, base.box) > 0.02) problems.push(`our STL: box off by ${boxGap(f.box, base.box)}`)
          // A part of solids alone is a closed mesh holding their volume.
          if (base.sheets === 0) {
            if (f.openEdges !== 0) problems.push(`our STL: ${f.openEdges} open edges on a part of solids`)
            // Facets cut inside a rounded surface by up to the tolerance.
            if (Math.abs(f.volume - base.volume) > 1.5 * 0.01 * base.area + 1e-6 * base.volume) problems.push(`our STL: volume ${f.volume} against ${base.volume}`)
          }
          if (refMesh) {
            if (rel(f.area, refMesh.area) > 1e-2) problems.push(`our STL: area ${f.area} against the reference STL’s ${refMesh.area}`)
            if (boxGap(f.box, refMesh.box) > 0.05) problems.push(`our STL: box off the reference STL’s by ${boxGap(f.box, refMesh.box)}`)
          }
        }
      }
      // ---- ours, through the reference application and back ---------------------------
      // EXCHANGE_BACK=<folder>: each of Quick Scan's files was imported
      // there (Import CAD, on an empty document) and written out again as
      // STEP AP214, <part>-qs-<format>-back-ap214.stp.
      const backDir = process.env.EXCHANGE_BACK
      if (backDir) {
        const back: Record<string, unknown> = {}
        row.throughReference = back
        for (const format of ['ap214', 'ap203', 'ap242', 'igs']) {
          const file = join(backDir, `${part}-qs-${format}-back-ap214.stp`)
          if (!existsSync(file) || statSync(file).size === 0) continue
          const b = new Builder(k)
          const got = importOf(b, `${part}-back.stp`, readFileSync(file, 'latin1'))
          back[format] = { bytes: statSync(file).size, ...brief(got) }
          through(format === 'igs' ? 'our IGES through the reference' : `our STEP ${format} through the reference`, got, format === 'igs')
          b.dispose()
        }
      }
      main.dispose()
      row.problems = problems
      row.notes = notes
      expect(problems).toEqual([])
    })
  }
})
