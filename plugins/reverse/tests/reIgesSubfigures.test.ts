// SPDX-License-Identifier: AGPL-3.0-only
// 1.4.1: IGES files that place their geometry by subfigure (a definition,
// 308, put in the model by instances, 408), solids with voids (186 with
// inner shells), and blanked entities. Before, a definition's faces came in
// once where they were defined, whatever its instances said; a void was
// left out, so a hollow block came in full; nothing said an entity had been
// hidden in the file. The files here are written by hand, entity by entity:
// no program at hand writes them.
import { mkdirSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { cadImportText } from '../core/exchange/cadFile'
import { writeIges, type IgesOut, type IgesRef } from '../core/exchange/igesFile'
import { igesToStep } from '../core/exchange/igesToStep'
import { ReKernel } from '../core/kernel'

const kernelPromise = ReKernel.load()
const META = { product: 'test', fileName: 'test.igs', system: 'test' }
type V = [number, number, number]
const int = (n: number) => ({ int: n })

class File {
  readonly list: IgesOut[] = []
  add(e: IgesOut): IgesRef {
    this.list.push(e)
    return { ref: this.list.length - 1 }
  }
  text() {
    return writeIges(this.list, META)
  }
  /** A flat patch w × h on z = 0 from the origin, degree 1 each way. */
  patch(w: number, h: number, more: Partial<IgesOut> = {}): IgesRef {
    const poles: V[] = [[0, 0, 0], [w, 0, 0], [0, h, 0], [w, h, 0]]
    return this.add({ type: 128, params: [int(1), int(1), int(1), int(1), int(0), int(0), int(1), int(0), int(0), 0, 0, 1, 1, 0, 0, 1, 1, 1, 1, 1, 1, ...poles.flat(), 0, 1, 0, 1], ...more })
  }
  /** A turn about z by `deg`, then a move by `t`. */
  matrix(deg: number, t: V = [0, 0, 0]): number {
    const c = Math.cos((deg * Math.PI) / 180)
    const s = Math.sin((deg * Math.PI) / 180)
    return this.add({ type: 124, params: [c, -s, 0, t[0], s, c, 0, t[1], 0, 0, 1, t[2]] }).ref
  }
  /** A block by topology: its shell (514), faces out of the block, or into
   *  it for a void. */
  shell(min: V, max: V, inward = false): IgesRef {
    const at = (n: number): V => [n & 1 ? max[0] : min[0], n & 2 ? max[1] : min[1], n & 4 ? max[2] : min[2]]
    const corners = Array.from({ length: 8 }, (_, n) => at(n))
    const vertices = this.add({ type: 502, form: 1, params: [int(8), ...corners.flat()], subordinate: true })
    const pairs: [number, number][] = [[1, 2], [3, 4], [5, 6], [7, 8], [1, 3], [2, 4], [5, 7], [6, 8], [1, 5], [2, 6], [3, 7], [4, 8]]
    const lines = pairs.map(([a, b]) => this.add({ type: 110, params: [...corners[a - 1], ...corners[b - 1]], subordinate: true }))
    const edges = this.add({ type: 504, form: 1, params: [int(12), ...pairs.flatMap(([a, b], i) => [lines[i], vertices, int(a), vertices, int(b)])], subordinate: true })
    // Each face's corners, anticlockwise seen from outside the block.
    const rings: { n: V; d: number; ring: number[] }[] = [
      { n: [0, 0, -1], d: -min[2], ring: [1, 3, 4, 2] },
      { n: [0, 0, 1], d: max[2], ring: [5, 6, 8, 7] },
      { n: [0, -1, 0], d: -min[1], ring: [1, 2, 6, 5] },
      { n: [0, 1, 0], d: max[1], ring: [3, 7, 8, 4] },
      { n: [-1, 0, 0], d: -min[0], ring: [1, 5, 7, 3] },
      { n: [1, 0, 0], d: max[0], ring: [2, 4, 8, 6] },
    ]
    const faces = rings.map(({ n, d, ring }) => {
      const plane = this.add({ type: 108, params: [...n, d, int(0), 0, 0, 0, 0], subordinate: true })
      const uses = ring.flatMap((a, i) => {
        const b = ring[(i + 1) % 4]
        const index = pairs.findIndex(([p, q]) => (p === a && q === b) || (p === b && q === a))
        return [int(0), edges, int(index + 1), int(pairs[index][0] === a ? 1 : 0), int(0)]
      })
      const loop = this.add({ type: 508, form: 1, params: [int(4), ...uses], subordinate: true })
      return this.add({ type: 510, form: 1, params: [plane, int(1), int(1), loop], subordinate: true })
    })
    return this.add({ type: 514, form: 1, params: [int(6), ...faces.flatMap((f) => [f, int(inward ? 0 : 1)])], subordinate: true })
  }
}

/** Every point the STEP file writes, to three decimals. */
const pointsOf = (step: string) => new Set([...step.matchAll(/CARTESIAN_POINT\('[^']*',\(([^)]*)\)\)/g)].map((m) => m[1].split(',').map((v) => (Math.round(Number(v) * 1000) / 1000 + 0).toString()).join(',')))

describe('IGES subfigures', () => {
  it('puts a definition where each instance says, and not where it was defined', () => {
    const f = new File()
    const patch = f.patch(10, 20, { subordinate: true })
    const def = f.add({ type: 308, params: [int(0), 'PLATE', int(1), patch] })
    f.add({ type: 408, params: [def, 200, 0, 0, 1] })
    f.add({ type: 408, params: [def, 100, 0, 5, 1], transform: f.matrix(90) })
    const r = igesToStep(f.text(), 'plates')
    expect(r.faces).toBe(2)
    expect(r.skipped).toEqual({})
    const pts = pointsOf(r.step)
    // Moved by (200, 0, 0).
    for (const p of ['200,0,0', '210,0,0', '200,20,0', '210,20,0']) expect(pts.has(p), p).toBe(true)
    // Moved by (100, 0, 5), then the instance's own matrix: a quarter turn about z.
    for (const p of ['0,100,5', '0,110,5', '-20,100,5', '-20,110,5']) expect(pts.has(p), p).toBe(true)
    // Not where it was defined.
    expect(pts.has('10,20,0')).toBe(false)
  })

  it('follows a definition placed inside another', () => {
    const f = new File()
    const patch = f.patch(10, 20, { subordinate: true })
    const inner = f.add({ type: 308, params: [int(0), 'PLATE', int(1), patch] })
    const a = f.add({ type: 408, params: [inner, 0, 0, 0, 1], subordinate: true })
    const b = f.add({ type: 408, params: [inner, 0, 50, 0, 1], subordinate: true })
    const outer = f.add({ type: 308, params: [int(1), 'PAIR', int(2), a, b] })
    f.add({ type: 408, params: [outer, 1000, 0, 0, 1] })
    f.add({ type: 408, params: [outer, 2000, 0, 0, 1] })
    const r = igesToStep(f.text(), 'pairs')
    expect(r.faces).toBe(4)
    const pts = pointsOf(r.step)
    for (const p of ['1010,20,0', '1010,70,0', '2010,20,0', '2010,70,0']) expect(pts.has(p), p).toBe(true)
  })

  it('keeps what stands outside any definition, and a trimmed face inside one', async () => {
    const f = new File()
    f.patch(5, 5)
    const under = f.patch(10, 20, { subordinate: true })
    const trimmed = f.add({ type: 144, params: [under, int(0), int(0), int(0)], subordinate: true })
    const def = f.add({ type: 308, params: [int(0), 'PLATE', int(1), trimmed] })
    f.add({ type: 408, params: [def, 300, 0, 0, 1] })
    const r = igesToStep(f.text(), 'mixed')
    expect(r.faces).toBe(2)
    const pts = pointsOf(r.step)
    expect([pts.has('5,5,0'), pts.has('310,20,0'), pts.has('10,20,0')]).toEqual([true, true, false])
    const k = await kernelPromise
    const shape = k.importStep(r.step)
    expect(k.sewnBodies(shape, 1e-4).reduce((n, b) => n + k.surfaceArea(b), 0)).toBeCloseTo(25 + 200, 6)
  })

  it('leaves out an instance at a scale, and says so', () => {
    const f = new File()
    const patch = f.patch(10, 20, { subordinate: true })
    const def = f.add({ type: 308, params: [int(0), 'PLATE', int(1), patch] })
    f.add({ type: 408, params: [def, 0, 0, 0, 1] })
    f.add({ type: 408, params: [def, 50, 0, 0, 2] })
    const r = igesToStep(f.text(), 'scaled')
    expect(r.faces).toBe(1)
    expect(r.skipped).toEqual({ 'a subfigure placed at a scale other than 1': 1 })
    expect(cadImportText('scaled.igs', f.text()).note).toMatch(/1 face read; 1 left out \(1 with a subfigure placed at a scale other than 1\)/)
  })
})

describe('IGES solids by topology', () => {
  it('reads a block', async () => {
    const f = new File()
    f.add({ type: 186, params: [f.shell([0, 0, 0], [10, 20, 30]), int(1), int(0)] })
    const r = igesToStep(f.text(), 'block')
    expect([r.solids, r.skipped]).toEqual([1, {}])
    const k = await kernelPromise
    const shape = k.importStep(r.step)
    expect(k.isClosedSolid(shape)).toBe(true)
    expect(k.volume(shape)).toBeCloseTo(6000, 6)
  })

  it('reads a block with a void as hollow', async () => {
    const f = new File()
    const outer = f.shell([0, 0, 0], [10, 20, 30])
    const hole = f.shell([2, 2, 2], [8, 8, 8], true)
    f.add({ type: 186, params: [outer, int(1), int(1), hole, int(1)] })
    const r = igesToStep(f.text(), 'hollow')
    expect([r.solids, r.skipped]).toEqual([1, {}])
    expect(r.step).toMatch(/BREP_WITH_VOIDS/)
    const k = await kernelPromise
    const shape = k.importStep(r.step)
    expect(k.volume(shape)).toBeCloseTo(6000 - 216, 6)
  })

  it('places a solid by its subfigure instance', async () => {
    const f = new File()
    const solid = f.add({ type: 186, params: [f.shell([0, 0, 0], [10, 20, 30]), int(1), int(0)], subordinate: true })
    const def = f.add({ type: 308, params: [int(0), 'BLOCK', int(1), solid] })
    f.add({ type: 408, params: [def, 100, 0, 0, 1] })
    f.add({ type: 408, params: [def, 200, 0, 0, 1], transform: f.matrix(90) })
    const r = igesToStep(f.text(), 'blocks')
    expect(r.solids).toBe(2)
    const pts = pointsOf(r.step)
    expect([pts.has('110,20,30'), pts.has('-20,210,30'), pts.has('10,20,30')]).toEqual([true, true, false])
    const k = await kernelPromise
    expect(k.volume(k.importStep(r.step))).toBeCloseTo(12000, 6)
    f.add({ type: 408, params: [def, 300, 0, 0, 2] })
    expect(cadImportText('blocks.igs', f.text()).note).toBe('blocks.igs: 2 solids read; 1 left out (1 with a subfigure placed at a scale other than 1).')
  })
})

describe('IGES blanked entities', () => {
  it('reads a hidden face all the same and says how many were hidden', () => {
    const f = new File()
    f.patch(5, 5)
    f.patch(7, 7, { blank: true })
    const r = igesToStep(f.text(), 'hidden')
    expect([r.faces, r.blanked]).toEqual([2, 1])
    expect(cadImportText('hidden.igs', f.text()).note).toMatch(/2 faces read; 1 was hidden in the file \(blanked\) and is shown here/)
  })

  it('says nothing when nothing was hidden', () => {
    const f = new File()
    f.patch(5, 5)
    expect(igesToStep(f.text(), 'plain').blanked).toBe(0)
    expect(cadImportText('plain.igs', f.text()).note).toBeUndefined()
  })
})

// The same files on disk for the browser check (e2e-iges-subfigures.mjs),
// which imports them through File › Import CAD: IGES_FIXTURE_DIR names where.
describe.runIf(!!process.env.IGES_FIXTURE_DIR)('the files for the browser check', () => {
  it('are written', () => {
    const dir = process.env.IGES_FIXTURE_DIR!
    mkdirSync(dir, { recursive: true })
    const blocks = new File()
    const solid = blocks.add({ type: 186, params: [blocks.shell([0, 0, 0], [10, 20, 30]), int(1), int(0)], subordinate: true })
    const def = blocks.add({ type: 308, params: [int(0), 'BLOCK', int(1), solid] })
    blocks.add({ type: 408, params: [def, 100, 0, 0, 1] })
    blocks.add({ type: 408, params: [def, 200, 0, 0, 1], transform: blocks.matrix(90) })
    blocks.add({ type: 408, params: [def, 300, 0, 0, 2] })
    writeFileSync(`${dir}/blocks.igs`, blocks.text())
    const hollow = new File()
    hollow.add({ type: 186, params: [hollow.shell([0, 0, 0], [10, 20, 30]), int(1), int(1), hollow.shell([2, 2, 2], [8, 8, 8], true), int(1)] })
    writeFileSync(`${dir}/hollow.igs`, hollow.text())
    const hidden = new File()
    hidden.patch(5, 5)
    hidden.patch(7, 7, { blank: true, transform: hidden.matrix(0, [50, 0, 0]) })
    writeFileSync(`${dir}/hidden.igs`, hidden.text())
  })
})
