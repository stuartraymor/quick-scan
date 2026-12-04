// SPDX-License-Identifier: AGPL-3.0-only
// Export Model and Import CAD, through the builder: the STEP file under
// each application protocol, read back whole; Map Z to Y Axis as a turn of
// the bodies on the way out; an IGES file brought in by an Import as sewn
// bodies — the reference application's own files and our own — and the
// visible sketches as a DXF in space.

import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { MAP_Z_TO_Y } from '../../../src/core/exportModel'
import { buildStepFile } from '../../../src/core/exportStep'
import type { ConeFit, CylinderFit, PlaneFit, SphereFit, TorusFit } from '../../../src/core/types'
import { Builder } from '../core/build'
import { CadImportError, cadImportName, cadImportText } from '../core/exchange/cadFile'
import { isIgesImport } from '../core/exchange/igesToStep'
import { stepToIges } from '../core/exchange/stepToIges'
import { stepFileKey, type ExtrudeFeature, type Feature, type ResolveContext, type SketchFeature } from '../core/features'
import { ReKernel } from '../core/kernel'
import { findRegions } from '../core/regions'
import { resolveFeatures } from '../core/resolve'
import { type Sketch } from '../core/sketch'
import { sketchesToDxf, sketchPoints3d } from '../core/sketchExport'
import { rectangleSketch } from './reKit'

vi.setConfig({ testTimeout: 240_000 })

const kernelPromise = ReKernel.load()
const fixture = (name: string) => readFileSync(new URL(`./fixtures/exchange/${name}`, import.meta.url), 'latin1')
// The reference application's own files are kept beside the tests on the
// machine they were written on and are not part of the published source:
// some are of parts modelled on third-party example scans. Where they are
// absent, the tests that read them are skipped; the same readers are tested
// on files this program writes.
const has = (name: string) => existsSync(new URL(`./fixtures/exchange/${name}`, import.meta.url))
const REFERENCE = has('p04-extrude.iges') && has('p03-revolve.iges') && has('p05-primitives.iges')
const P02 = has('p02-basic-revolve.iges')
const ctx = (): ResolveContext => ({ sections: [], elements: [], modelCenter: [0, 0, 0] })

function extrudeAll(id: number, sketch: SketchFeature, from: number, to: number): ExtrudeFeature {
  return { id, kind: 'extrude', name: `Extrude ${id}`, sketchId: sketch.id, regions: findRegions(sketch.sketch).map((r) => r.key), extent: { kind: 'distance', from, to }, op: 'new', visible: true }
}

function build(builder: Builder, features: Feature[]) {
  const steps = resolveFeatures(features, ctx(), (f) => findRegions(f.sketch))
  const sketches = new Map<number, Sketch>(features.filter((f): f is SketchFeature => f.kind === 'sketch').map((f) => [f.id, f.sketch]))
  return builder.build(steps, (id) => sketches.get(id), true)
}

/** A 10 × 10 × 2 plate and a 4 × 4 × 6 post beside it. */
async function twoBodies(): Promise<Builder> {
  const builder = new Builder(await kernelPromise)
  const a = rectangleSketch(1, 10, 10)
  const b = rectangleSketch(3, 4, 4, [20, 0])
  build(builder, [a, extrudeAll(2, a, 0, 2), b, extrudeAll(4, b, 0, 6)])
  return builder
}

const LABELS = [{ name: 'Plate', color: '#1d3f7a' }, { name: 'Post', color: '#b3541e' }]

function importOf(builder: Builder, name: string, text: string) {
  const key = stepFileKey(text)
  builder.addStepFiles([[key, text]])
  return build(builder, [{ id: 7, kind: 'import', name: 'Import 1', file: { key, name, size: text.length }, visible: true }])
}

const boxOf = (positions: Float32Array) => {
  const min = [Infinity, Infinity, Infinity]
  const max = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < positions.length; i += 3) for (let k = 0; k < 3; k++) {
    min[k] = Math.min(min[k], positions[i + k])
    max[k] = Math.max(max[k], positions[i + k])
  }
  return { min, max }
}

describe('a STEP file under each application protocol', () => {
  it('says the protocol asked for and reads back as the same solids', async () => {
    const k = await kernelPromise
    await k.prepareStepProtocols()
    const builder = await twoBodies()
    const schemas: Record<string, RegExp> = { AP214: /AUTOMOTIVE_DESIGN/, AP203: /CONFIG_CONTROL_DESIGN/, AP242: /AP242_MANAGED_MODEL_BASED_3D_ENGINEERING/ }
    for (const schema of ['AP214', 'AP203', 'AP242'] as const) {
      const { text } = builder.exportStepMended([2, 4], LABELS, schema)
      expect(/FILE_SCHEMA\s*\(\s*\(\s*'([^']*)'/.exec(text)?.[1] ?? '').toMatch(schemas[schema])
      const check = builder.verifyStep([2, 4], text)
      expect(check.problems).toEqual([])
      expect(check.bodies.map((b) => [b.name, Math.round(b.volume[1]), b.closed])).toEqual([['Plate', 200, true], ['Post', 96, true]])
      const back = new Builder(k)
      const out = importOf(back, `two-${schema}.stp`, text)
      expect(out.bodies.map((b) => [b.label, Math.round(b.volume), b.closed])).toEqual([['Plate', 200, true], ['Post', 96, true]])
      back.dispose()
    }
    builder.dispose()
  })

  it('turns the model with Map Z to Y Axis, and leaves the bodies where they are', async () => {
    const k = await kernelPromise
    const builder = await twoBodies()
    const { text } = builder.exportStepMended([2, 4], LABELS, undefined, MAP_Z_TO_Y)
    const back = new Builder(k)
    const out = importOf(back, 'turned.stp', text)
    // The post stood 6 mm up in Z; it now stands 6 mm up in Y, and what was +Y is −Z.
    const post = boxOf(out.bodies[1].mesh.positions)
    expect(post.max[1] - post.min[1]).toBeCloseTo(6, 4)
    expect(post.min[1]).toBeCloseTo(0, 4)
    expect(post.max[2] - post.min[2]).toBeCloseTo(4, 4)
    expect(post.max[2]).toBeLessThanOrEqual(1e-6 + 2)
    expect(Math.round(out.bodies[1].volume)).toBe(96)
    // A turn, not a mirror: the plate keeps a positive volume as a closed solid.
    expect(out.bodies[0].closed).toBe(true)
    // The bodies in the part have not moved.
    const again = builder.exportStepMended([4], [LABELS[1]])
    const still = importOf(new Builder(k), 'still.stp', again.text)
    expect(boxOf(still.bodies[0].mesh.positions).max[2]).toBeCloseTo(6, 4)
    back.dispose()
    builder.dispose()
  })
})

describe('the fitted primitives written with the model', () => {
  const NO_STATS = { sigma: 0, usedPoints: 0, regionSize: 0 }
  const plane: PlaneFit = { kind: 'plane', center: [0, 0, 20], normal: [0, 0, 1], basisU: [1, 0, 0], basisV: [0, 1, 0], extentU: 6, extentV: 4, ...NO_STATS }
  const cylinder: CylinderFit = { kind: 'cylinder', center: [40, 0, 5], axis: [0, 0, 1], radius: 3, length: 10, coverage: 360, ...NO_STATS }
  const sphere: SphereFit = { kind: 'sphere', center: [60, 0, 0], radius: 5, ...NO_STATS }
  const cone: ConeFit = { kind: 'cone', center: [80, 0, 5], axis: [0, 0, 1], halfAngle: Math.atan(0.2) * 180 / Math.PI, radius: 3, radius1: 2, radius2: 4, length: 10, coverage: 360, ...NO_STATS }
  const torus: TorusFit = { kind: 'torus', center: [110, 0, 0], axis: [0, 0, 1], majorRadius: 8, minorRadius: 2, tubeCoverage: 360, spineCoverage: 360, ...NO_STATS }
  const extras = Object.entries({ 'Plane 1': plane, 'Cylinder 1': cylinder, 'Sphere 1': sphere, 'Cone 1': cone, 'Torus 1': torus }).map(([name, fit]) => ({
    name,
    color: '#3a7d44',
    step: buildStepFile([{ name, fit }], 'scan.stl', '2026-12-03T12:00:00', 'solids'),
  }))
  const volumes = [Math.PI * 9 * 10, (4 / 3) * Math.PI * 125, (Math.PI * 10 * (4 + 8 + 16)) / 3, 2 * Math.PI * Math.PI * 8 * 4]

  it('go out after the bodies, each a part under its name: a plane a face, the rest closed solids', async () => {
    const k = await kernelPromise
    await k.prepareStepProtocols()
    const builder = await twoBodies()
    for (const schema of ['AP214', 'AP203', 'AP242'] as const) {
      const { text } = builder.exportStepMended([2, 4], LABELS, schema, undefined, extras)
      const back = new Builder(k)
      const out = importOf(back, `with-primitives-${schema}.stp`, text)
      expect(out.bodies.map((b) => [b.label, b.closed])).toEqual([['Plate', true], ['Post', true], ['Plane 1', false], ['Cylinder 1', true], ['Sphere 1', true], ['Cone 1', true], ['Torus 1', true]])
      out.bodies.slice(3).forEach((b, i) => expect(Math.abs(b.volume - volumes[i]) / volumes[i]).toBeLessThan(2e-3))
      const face = boxOf(out.bodies[2].mesh.positions)
      expect([face.max[0] - face.min[0], face.max[1] - face.min[1], face.min[2], face.max[2]].map((v) => Math.round(v * 1e4) / 1e4)).toEqual([12, 8, 20, 20])
      back.dispose()
    }
    builder.dispose()
  })

  it('are written with nothing built in the CAD tools, and turn with Map Z to Y Axis', async () => {
    const k = await kernelPromise
    const builder = new Builder(k)
    const { text } = builder.exportStepMended([], undefined, undefined, MAP_Z_TO_Y, extras.slice(0, 2))
    const back = new Builder(k)
    const out = importOf(back, 'primitives-only.stp', text)
    expect(out.bodies.map((b) => [b.label, b.closed])).toEqual([['Plane 1', false], ['Cylinder 1', true]])
    // The plane stood at Z = 20: turned, it stands at Y = 20.
    const face = boxOf(out.bodies[0].mesh.positions)
    expect(face.min[1]).toBeCloseTo(20, 4)
    expect(face.max[1]).toBeCloseTo(20, 4)
    back.dispose()
    builder.dispose()
  })

  it('are meshed to the chord asked for, in their order, and as IGES come back the same bodies', async () => {
    const k = await kernelPromise
    const builder = await twoBodies()
    const meshes = builder.extraMeshes(extras, 0.01)
    expect(meshes.length).toBe(5)
    // The sphere's triangles stand within the chord of its surface.
    const ball = meshes[2].positions
    let worst = 0
    for (let i = 0; i < ball.length; i += 3) worst = Math.max(worst, Math.abs(Math.hypot(ball[i] - 60, ball[i + 1], ball[i + 2]) - 5))
    expect(worst).toBeLessThan(1e-3)
    expect(meshes[2].indices.length / 3).toBeGreaterThan(1000)
    const { text } = builder.exportStepMended([2, 4], LABELS, undefined, undefined, extras)
    const made = stepToIges(text, { product: 'model', fileName: 'model.igs' })
    expect(made.skipped).toEqual({})
    const back = new Builder(k)
    const out = importOf(back, 'with-primitives.igs', cadImportText('with-primitives.igs', made.iges).text)
    expect(out.bodies.filter((b) => b.closed).length).toBe(6)
    expect(out.bodies.filter((b) => !b.closed).length).toBe(1)
    const total = out.bodies.reduce((v, b) => v + (b.closed ? b.volume : 0), 0)
    const expected = 200 + 96 + volumes.reduce((a, b) => a + b, 0)
    expect(Math.abs(total - expected) / expected).toBeLessThan(2e-3)
    back.dispose()
    builder.dispose()
  })
})

describe('an IGES file brought in by Import CAD', () => {
  it('is told from a STEP file, and a file that is neither is refused by name', async () => {
    const k = await kernelPromise
    const written = k.exportStep([k.box([0, 0, 0], [40, 30, 10])])
    const iges = cadImportText('box.iges', stepToIges(written, { product: 'box', fileName: 'box.iges' }).iges)
    expect(iges.from).toBe('iges')
    expect(isIgesImport(iges.text)).toBe(true)
    const step = cadImportText('box.stp', written)
    expect(step.from).toBe('step')
    expect(isIgesImport(step.text)).toBe(false)
    expect(() => cadImportText('notes.igs', 'hello')).toThrow(CadImportError)
    expect(() => cadImportText('notes.igs', 'hello')).toThrow(/notes\.igs is not an IGES file/)
    expect(() => cadImportText('part.step', 'solid x')).toThrow(/not a STEP or IGES file/)
    expect(cadImportName('Bracket.IGES')).toBe('Bracket')
    expect(cadImportName('a.b.stp')).toBe('a.b')
  })

  for (const part of ['p04-extrude', 'p03-revolve', 'p05-primitives']) {
    it.skipIf(!REFERENCE)(`${part}: the reference application’s IGES comes in as the bodies of its STEP`, async () => {
      const k = await kernelPromise
      const viaIges = new Builder(k)
      const a = importOf(viaIges, `${part}.iges`, cadImportText(`${part}.iges`, fixture(`${part}.iges`)).text)
      const viaStep = new Builder(k)
      const b = importOf(viaStep, `${part}.stp`, fixture(`${part}-ap214.stp`))
      expect(a.results[0].status).toBe('ok')
      const solids = (o: typeof a) => o.bodies.filter((x) => x.closed)
      // Every solid of the STEP file is a closed solid again out of the
      // IGES file's loose faces, of the same volume.
      expect(solids(a).length).toBe(solids(b).length)
      const volumes = (o: typeof a) => solids(o).map((x) => x.volume).sort((p, q) => p - q)
      volumes(a).forEach((v, i) => expect(Math.abs(v - volumes(b)[i]) / volumes(b)[i]).toBeLessThan(1e-5))
      const faces = (o: typeof a) => o.bodies.reduce((n, x) => n + x.faces, 0)
      expect(faces(a)).toBe(faces(b))
      viaIges.dispose()
      viaStep.dispose()
    })
  }

  // The reference application's IGES of a revolved part (1.3.96): its
  // rounds are tori, each face a part of one; a boundary on a torus encloses
  // a face on either side of it, and three of the six came in as the rest
  // of the torus (17,600 mm² too much, the solid 0.6 % too large). The
  // file says which side by the boundary's run in the surface's own
  // (u, v), under placements that mirror and with arcs measured from 0.
  it.skipIf(!P02)('p02-basic-revolve: faces on tori take the side the file gives them', async () => {
    const k = await kernelPromise
    const b = new Builder(k)
    const out = importOf(b, 'p02-basic-revolve.iges', cadImportText('p02-basic-revolve.iges', fixture('p02-basic-revolve.iges')).text)
    expect(out.results[0].status).toBe('ok')
    expect(out.bodies.map((x) => [x.closed, x.faces])).toEqual([[true, 37]])
    // The volume and the faces' area of the part's own STEP file.
    expect(Math.abs(out.bodies[0].volume - 3495056.3766) / 3495056.3766).toBeLessThan(1e-7)
    const tori = out.bodies[0].topology.faces.filter((f) => f.fingerprint.kind === 'torus').map((f) => f.fingerprint.area)
    expect(tori.length).toBe(21)
    expect(Math.max(...tori)).toBeLessThan(900)
    const area = out.bodies[0].topology.faces.reduce((n, f) => n + f.fingerprint.area, 0)
    // (233,213.6 mm² as the display mesh measures it.)
    expect(Math.abs(area - 233213.566) / 233213.566).toBeLessThan(5e-4)
    b.dispose()
  })

  it('our own IGES of two solids comes back as two closed solids of the same volume', async () => {
    const k = await kernelPromise
    const builder = await twoBodies()
    const step = builder.exportStepMended([2, 4], LABELS).text
    const made = stepToIges(step, { product: 'two', fileName: 'two.igs' })
    expect(made.skipped).toEqual({})
    expect(made.faces).toBe(12)
    const back = new Builder(k)
    const out = importOf(back, 'two.igs', cadImportText('two.igs', made.iges).text)
    expect(out.bodies.map((b) => [Math.round(b.volume), b.closed, b.faces]).sort((p, q) => Number(p[0]) - Number(q[0]))).toEqual([[96, true, 6], [200, true, 6]])
    back.dispose()
    builder.dispose()
  })

  // A tube of four faces, open at both ends, sews into one shell that the
  // kernel will wrap as a solid though no solid closes (1.3.96: it came in
  // as a solid that was not closed, with a volume, and Export Model then
  // wrote nothing for it). It is the surface it was.
  it('a tube of faces open at its ends comes back a surface, the box beside it a solid', async () => {
    const k = await kernelPromise
    const box = k.box([0, 0, 0], [40, 30, 10])
    const corners: [number, number, number][] = [[60, 0, 0], [80, 0, 0], [80, 30, 0], [60, 30, 0]]
    const tube = k.sheet(corners.map((a, i) => ({ kind: 'line' as const, a, b: corners[(i + 1) % 4] })), [0, 0, 1], 0, 10)
    const made = stepToIges(k.exportStep([box, tube]), { product: 'tube', fileName: 'tube.igs' })
    expect(made.skipped).toEqual({})
    expect(made.faces).toBe(10)
    const back = new Builder(k)
    const out = importOf(back, 'tube.igs', cadImportText('tube.igs', made.iges).text)
    expect(out.results[0].status).toBe('ok')
    expect(out.bodies.map((b) => [b.closed, b.surface === true, b.faces, Math.round(b.volume)]).sort((p, q) => Number(q[2]) - Number(p[2]))).toEqual([[true, false, 6, 12000], [false, true, 4, 0]])
    back.dispose()
    k.release(box, tube)
  })
})

describe('the sketches as a DXF in space', () => {
  const frame = { origin: [0, 0, -0.2421] as [number, number, number], normal: [0, 0, 1] as [number, number, number], basisU: [1, 0, 0] as [number, number, number], basisV: [0, 1, 0] as [number, number, number] }
  const groups = (text: string) => {
    const lines = text.split('\n')
    const out: [number, string][] = []
    for (let i = 0; i + 1 < lines.length; i += 2) out.push([Number(lines[i]), lines[i + 1]])
    return out
  }
  const entityAt = (g: [number, string][], kind: string) => {
    const from = g.findIndex(([c, v]) => c === 0 && v === kind)
    const to = g.findIndex(([c], i) => i > from && c === 0)
    return new Map(g.slice(from + 1, to))
  }

  it('writes a line with its world coordinates, the plane’s offset in Z, as the reference does', () => {
    const dxf = sketchesToDxf([{ name: 'Sketch 1', frame, entities: [{ id: 1, kind: 'line', a: [18.77651982917, 12.9750182358], b: [18.10691657431, 16.64905339039] }] }])!
    expect(dxf.sketches).toBe(1)
    expect(dxf.entities).toBe(1)
    const g = groups(dxf.text)
    expect(g.find(([c]) => c === 1)?.[1]).toBe('AC1014')
    const line = entityAt(g, 'LINE')
    expect([10, 20, 30, 11, 21, 31].map((c) => Number(line.get(c)))).toEqual([18.77651982917, 12.9750182358, -0.2421, 18.10691657431, 16.64905339039, -0.2421])
  })

  it('writes an arc on a side plane in that plane’s object coordinates, turning the same way', () => {
    // The OYZ plane 5 mm out along X: u = +Y, v = +Z, normal +X.
    const side = { origin: [5, 0, 0] as [number, number, number], normal: [1, 0, 0] as [number, number, number], basisU: [0, 1, 0] as [number, number, number], basisV: [0, 0, 1] as [number, number, number] }
    const dxf = sketchesToDxf([{ name: 'Side', frame: side, entities: [{ id: 1, kind: 'arc', c: [10, 20], r: 4, start: 0, sweep: Math.PI / 2 }, { id: 2, kind: 'point', p: [1, 1] }, { id: 3, kind: 'line', a: [0, 0], b: [1, 0], construction: true }] }])!
    expect(dxf.entities).toBe(1)
    const arc = entityAt(groups(dxf.text), 'ARC')
    const n = [210, 220, 230].map((c) => Number(arc.get(c)))
    expect(n).toEqual([1, 0, 0])
    // Arbitrary axis for N = +X: Ax = Z × N = +Y, Ay = N × Ax = +Z.
    expect([10, 20, 30].map((c) => Number(arc.get(c)))).toEqual([10, 20, 5])
    expect(Number(arc.get(40))).toBe(4)
    expect(Number(arc.get(50))).toBeCloseTo(0, 9)
    expect(Number(arc.get(51))).toBeCloseTo(90, 9)
  })

  // Rhino refused the file while it was a header and entities alone: an
  // AC1014 drawing is read by its tables, and each entity by its handle
  // and the block record that owns it (1.3.96).
  it('is a whole R14 drawing: tables, blocks and objects, every entity with a handle and its owner', () => {
    const dxf = sketchesToDxf([{ name: 'Sketch 1', frame, entities: [{ id: 1, kind: 'line', a: [1, 2], b: [3, 4] }, { id: 2, kind: 'circle', c: [5, 5], r: 2 }, { id: 3, kind: 'spline', pts: [[0, 0], [4, 3], [8, 0], [12, 4]] }] }])!
    const g = groups(dxf.text)
    const sections = g.filter(([c], i) => c === 2 && g[i - 1]?.[0] === 0 && g[i - 1]?.[1] === 'SECTION').map(([, v]) => v)
    expect(sections).toEqual(['HEADER', 'TABLES', 'BLOCKS', 'ENTITIES', 'OBJECTS'])
    const tables = g.filter(([c], i) => c === 2 && g[i - 1]?.[0] === 0 && g[i - 1]?.[1] === 'TABLE').map(([, v]) => v)
    expect(tables).toEqual(['VPORT', 'LTYPE', 'LAYER', 'STYLE', 'VIEW', 'UCS', 'APPID', 'DIMSTYLE', 'BLOCK_RECORD'])
    expect(g[g.length - 1]).toEqual([0, 'EOF'])
    // The model space's block record, and each entity owned by it.
    const record = g.findIndex(([c, v]) => c === 2 && v === '*MODEL_SPACE')
    const space = g.slice(0, record).reverse().find(([c]) => c === 5)![1]
    const from = g.findIndex(([c, v], i) => c === 2 && v === 'ENTITIES' && g[i - 1][1] === 'SECTION')
    const to = g.findIndex(([c, v], i) => i > from && c === 0 && v === 'ENDSEC')
    const starts = g.slice(from, to).map(([c], i) => (c === 0 ? from + i : -1)).filter((i) => i >= 0)
    expect(starts.map((i) => g[i][1])).toEqual(['LINE', 'CIRCLE', 'SPLINE'])
    for (const [n, i] of starts.entries()) {
      const mine = new Map(g.slice(i + 1, starts[n + 1] ?? to))
      expect(mine.get(5)).toMatch(/^[0-9A-F]+$/)
      expect(mine.get(330)).toBe(space)
      expect(mine.get(8)).toBe('Sketch')
    }
    // Every handle once, and the seed past them all.
    const handles = g.filter(([c], i) => (c === 5 || c === 105) && g[i - 1]?.[1] !== '$HANDSEED').map(([, v]) => parseInt(v, 16))
    expect(new Set(handles).size).toBe(handles.length)
    const seed = parseInt(g[g.findIndex(([c, v]) => c === 9 && v === '$HANDSEED') + 1][1], 16)
    expect(seed).toBeGreaterThan(Math.max(...handles))
    // Millimetres, and lines of CR LF as the reference writes them.
    expect(g[g.findIndex(([c, v]) => c === 9 && v === '$INSUNITS') + 1]).toEqual([70, '4'])
  })

  it('turns with Map Z to Y Axis, and writes nothing for sketches with no curve', () => {
    const dxf = sketchesToDxf([{ name: 'Sketch 1', frame, entities: [{ id: 1, kind: 'line', a: [1, 2], b: [3, 4] }] }], MAP_Z_TO_Y)!
    const line = entityAt(groups(dxf.text), 'LINE')
    // (x, y, z) → (x, z, −y)
    expect([10, 20, 30].map((c) => Number(line.get(c)))).toEqual([1, -0.2421, -2])
    expect(sketchesToDxf([{ name: 'Empty', frame, entities: [{ id: 1, kind: 'point', p: [0, 0] }] }])).toBeNull()
    expect(sketchesToDxf([])).toBeNull()
  })

  it('gives the slice points under a sketch where they lie in the part', () => {
    const pts = sketchPoints3d([{ name: 'S', frame, entities: [{ id: 1, kind: 'point', p: [7, 8] }], referenceChains: [[[1, 2], [3, 4]]] }])
    expect(pts).toEqual([[1, 2, -0.2421], [3, 4, -0.2421], [7, 8, -0.2421]])
  })
})
