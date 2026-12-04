// SPDX-License-Identifier: AGPL-3.0-only
// The scan half of the exchange corpus (1.3.96): each part's scan as the
// reference application wrote it — STL, PLY, OBJ and the points as ASC —
// read by Quick Scan's parsers, which have to agree with one another; then
// written by Quick Scan's own writers and read back. The corpus is the
// reference application's output and is not committed:
//   EXCHANGE_CORPUS=<folder> SCAN_REPORT=<file.json> [SCAN_OUT=<folder>] \
//     node node_modules/vitest/vitest.mjs run tests/scanCorpus.test.ts
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { pointsAsc } from '../src/core/exportModel'
import { buildMeshFile } from '../src/core/exportMesh'
import { parseASC } from '../src/core/parsers/asc'
import { parseOBJ } from '../src/core/parsers/obj'
import { parsePLY } from '../src/core/parsers/ply'
import { parseSTL } from '../src/core/parsers/stl'
import type { ParsedMesh } from '../src/core/types'

vi.setConfig({ testTimeout: 900_000 })

const root = process.env.EXCHANGE_CORPUS ?? ''
const parts = root && existsSync(root) ? readdirSync(root).filter((d) => statSync(join(root, d)).isDirectory()).sort() : []
const buffer = (b: Uint8Array) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer

function facts(m: ParsedMesh) {
  const n = m.kind === 'points' ? 0 : m.indices ? m.indices.length / 3 : m.positions.length / 9
  const at = (t: number, c: number) => (m.indices ? m.indices[t * 3 + c] : t * 3 + c) * 3
  const p = m.positions
  let area = 0
  const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]
  for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) { box[k] = Math.min(box[k], p[i + k]); box[k + 3] = Math.max(box[k + 3], p[i + k]) }
  const points = new Set<string>()
  for (let i = 0; i < p.length; i += 3) points.add(`${p[i]},${p[i + 1]},${p[i + 2]}`)
  for (let t = 0; t < n; t++) {
    const [a, b, c] = [at(t, 0), at(t, 1), at(t, 2)]
    const u = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]]
    const v = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]]
    area += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2
  }
  return { triangles: n, points: points.size, area: +area.toFixed(3), box: box.map((x) => +x.toFixed(4)) }
}
const boxGap = (a: number[], b: number[]) => Math.max(...a.map((v, i) => Math.abs(v - b[i])))

const report: Record<string, unknown> = {}
afterAll(() => {
  if (process.env.SCAN_REPORT && parts.length > 0) writeFileSync(process.env.SCAN_REPORT, JSON.stringify(report, null, 1))
})

describe.skipIf(parts.length === 0)('the scan corpus', () => {
  for (const part of parts) {
    const dir = join(root, part)
    const file = (name: string) => (existsSync(join(dir, name)) && statSync(join(dir, name)).size > 0 ? readFileSync(join(dir, name)) : null)
    it.skipIf(!file(`${part}-scan.stl`))(`${part}: the scan reads alike from every format, and Quick Scan’s files read back`, () => {
      const row: Record<string, unknown> = {}
      report[part] = row
      const problems: string[] = []
      const stlBytes = file(`${part}-scan.stl`)!
      const stl = parseSTL(buffer(stlBytes))
      const base = facts(stl)
      row.reference = { stl: { bytes: stlBytes.length, ...base } }
      const ref = row.reference as Record<string, unknown>
      // The vertices are counted off the PLY, which lists them: an STL has
      // only triangles, and two vertices that share a place are one there.
      const plyFile = file(`${part}-scan.ply`)
      const vertices = plyFile ? facts(parsePLY(buffer(plyFile))).points : base.points
      const like = (what: string, got: ReturnType<typeof facts>, points = true) => {
        if (got.triangles !== base.triangles) problems.push(`${what}: ${got.triangles} triangles against ${base.triangles}`)
        if (points && got.points !== vertices) problems.push(`${what}: ${got.points} points against ${vertices}`)
        if (Math.abs(got.area - base.area) > 1e-4 * base.area) problems.push(`${what}: area ${got.area} against ${base.area}`)
        if (boxGap(got.box, base.box) > 1e-3) problems.push(`${what}: box off by ${boxGap(got.box, base.box)}`)
      }
      const plyBytes = file(`${part}-scan.ply`)
      if (plyBytes) {
        const got = facts(parsePLY(buffer(plyBytes)))
        ref.ply = { bytes: plyBytes.length, ...got }
        like('reference PLY', got)
      }
      const objBytes = file(`${part}-scan.obj`)
      if (objBytes) {
        const got = facts(parseOBJ(buffer(objBytes)))
        ref.obj = { bytes: objBytes.length, ...got }
        like('reference OBJ', got)
      }
      const ascBytes = file(`${part}.asc`)
      let ascPoints: ParsedMesh | null = null
      if (ascBytes) {
        ascPoints = parseASC(buffer(ascBytes))
        const got = facts(ascPoints)
        ref.asc = { bytes: ascBytes.length, kind: ascPoints.kind, points: ascPoints.positions.length / 3, distinct: got.points, box: got.box }
        if (ascPoints.kind !== 'points') problems.push('reference ASC: not read as points')
        // The ASC is the scan's vertices (to six decimals of a millimetre),
        // and after them the points of any sketch or section in the project.
        if (got.points < vertices) problems.push(`reference ASC: ${got.points} distinct points against the scan’s ${vertices}`)
        if (boxGap(got.box, base.box) > 1e-3) problems.push(`reference ASC: box off by ${boxGap(got.box, base.box)}`)
      }

      // ---- Quick Scan's own files of the same scan ---------------------------------------
      const ours: Record<string, unknown> = {}
      row.quickScan = ours
      const ply = plyBytes ? parsePLY(buffer(plyBytes)) : null
      // The indexed mesh (as a loaded scan is held), where the PLY gives it.
      const mesh = ply && ply.indices ? { name: part, positions: ply.positions, indices: ply.indices } : { name: part, positions: stl.positions, indices: null }
      const keep = (name: string, bytes: Uint8Array | string) => {
        if (!process.env.SCAN_OUT) return
        mkdirSync(join(process.env.SCAN_OUT, part), { recursive: true })
        writeFileSync(join(process.env.SCAN_OUT, part, name), bytes)
      }
      for (const format of ['stl', 'ply', 'obj'] as const) {
        const t0 = performance.now()
        const made = buildMeshFile(format, [mesh], null, 'Quick Scan scan export')
        const ms = Math.round(performance.now() - t0)
        if (!made) { problems.push(`our ${format}: nothing written`); continue }
        keep(`${part}-qs-scan.${format}`, made.bytes)
        const back = format === 'stl' ? parseSTL(buffer(made.bytes)) : format === 'ply' ? parsePLY(buffer(made.bytes)) : parseOBJ(buffer(made.bytes))
        const got = facts(back)
        ours[format] = { bytes: made.bytes.length, writeMs: ms, ...got, referenceBytes: (format === 'stl' ? stlBytes : format === 'ply' ? plyBytes : objBytes)?.length ?? null }
        // An OBJ is text: its coordinates are rounded to what it prints.
        like(`our ${format.toUpperCase()}`, got, format === 'ply')
      }
      {
        const text = pointsAsc(mesh.positions)
        keep(`${part}-qs.asc`, text)
        const back = parseASC(buffer(new TextEncoder().encode(text)))
        const got = facts(back)
        const lines = text.trim().split('\n')
        const theirs = ascBytes ? ascBytes.toString('latin1').split(String.fromCharCode(13)).join('') : null
        const startsAlike = theirs !== null && theirs.startsWith(text)
        if (theirs !== null && !startsAlike) problems.push('our ASC: not the scan’s vertices as the reference’s file begins')
        ours.asc = { bytes: text.length, points: back.positions.length / 3, distinct: got.points, referenceBytes: ascBytes?.length ?? null, ...(theirs !== null ? { sameTextAsReference: theirs === text, referenceBeginsWithOurs: startsAlike, referencePointsAfterTheScan: theirs.slice(text.length).split(String.fromCharCode(10)).filter(Boolean).length } : {}) }
        if (!lines.every((l) => /^-?\d+\.\d{6},-?\d+\.\d{6},-?\d+\.\d{6}$/.test(l))) problems.push('our ASC: a line that is not x,y,z to six decimals')
        if (boxGap(got.box, base.box) > 1e-3) problems.push(`our ASC: box off by ${boxGap(got.box, base.box)}`)
      }
      row.problems = problems
      expect(problems).toEqual([])
    })
  }
})
