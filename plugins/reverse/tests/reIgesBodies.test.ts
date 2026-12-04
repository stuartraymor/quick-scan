// SPDX-License-Identifier: AGPL-3.0-only
// Bodies through IGES, both ways. In: IGES files the reference application
// wrote, read as bodies and held against the STEP files it wrote of the
// same parts. Out: bodies of the kernel written as IGES, read back, and
// held against themselves.

import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { parseIges, writeIges, type IgesOut } from '../core/exchange/igesFile'
import { igesToStep } from '../core/exchange/igesToStep'
import { stepToIges } from '../core/exchange/stepToIges'
import { rectangleLoop, ReKernel, type LoopPiece, type Shape } from '../core/kernel'
import type { OcctLike } from '../core/occtTypes'

vi.setConfig({ testTimeout: 180_000 })

const kernelPromise = ReKernel.load()
const fixture = (name: string) => readFileSync(new URL(`./fixtures/exchange/${name}`, import.meta.url), 'latin1')
// The reference application's own files are kept beside the tests on the
// machine they were written on and are not part of the published source:
// some are of parts modelled on third-party example scans. Where they are
// absent, the tests that read them are skipped; the same readers are tested
// on files this program writes.
const has = (name: string) => existsSync(new URL(`./fixtures/exchange/${name}`, import.meta.url))
const REFERENCE = has('p04-extrude.iges') && has('p03-revolve.iges') && has('p05-primitives.iges')

describe('IGES files of the reference application, read as bodies', () => {
  for (const part of ['p04-extrude', 'p03-revolve', 'p05-primitives']) {
    it.skipIf(!REFERENCE)(`${part}: the faces of the IGES file are the faces of the STEP file`, async () => {
      const k = await kernelPromise
      const read = igesToStep(fixture(`${part}.iges`), part)
      const mine = k.importStep(read.step)
      const theirs = k.importStep(fixture(`${part}-ap214.stp`))
      expect(read.skipped).toEqual({})
      expect(k.faceCount(mine)).toBe(k.faceCount(theirs))
      expect(Math.abs(k.surfaceArea(mine) - k.surfaceArea(theirs)) / k.surfaceArea(theirs)).toBeLessThan(1e-6)
    })
  }
})


type V = [number, number, number]
const line = (a: V, b: V): LoopPiece => ({ kind: 'line', a, b })
const occtOf = (k: ReKernel) => (k as unknown as { occt: OcctLike }).occt

/** Bodies of every kind of face the kernel makes, by name. */
const BODIES: Record<string, (k: ReKernel) => Shape[]> = {
  // Planes, a bore all the way round (a seam), quarter rounds.
  bracket: (k) => {
    const box = k.box([0, 0, 0], [40, 30, 10])
    const disc = k.face({ outer: [{ kind: 'circle', center: [20, 15, 0], normal: [0, 0, 1], radius: 5 }], holes: [] })
    const bore = k.extrude(disc, [0, 0, 1], -1, 11)
    const holed = k.cut(box, bore)
    const upright = k.edges(holed, 0.1).filter((e) => e.kind === 'line' && Math.abs(e.mid[2] - 5) < 1e-6 && Math.hypot(e.mid[0] - 20, e.mid[1] - 15) > 6)
    expect(upright).toHaveLength(4)
    return [k.filletTracked(holed, upright.map((e) => e.hash), 3).shape]
  },
  // A cylinder, two discs and the torus of a rounded rim.
  post: (k) => {
    const face = k.face({ outer: rectangleLoop([0, 0, 0], [1, 0, 0], [0, 0, 1], 28, 60), holes: [] })
    const plain = k.revolve(face, [0, 0, 0], [0, 0, 1], 2 * Math.PI)
    const rim = k.edges(plain, 0.1).filter((e) => e.kind === 'circle' && Math.abs(e.mid[2] - 60) < 1e-6)
    return [k.filletTracked(plain, rim.map((e) => e.hash), 4).shape]
  },
  // A cone and a sphere, two bodies in one file.
  coneAndBall: (k) => {
    const tri = k.face({ outer: [line([0, 0, 0], [10, 0, 0]), line([10, 0, 0], [4, 0, 20]), line([4, 0, 20], [0, 0, 20]), line([0, 0, 20], [0, 0, 0])], holes: [] })
    const half = k.face({ outer: [{ kind: 'arc', a: [30, 0, -8], m: [38, 0, 0], b: [30, 0, 8] }, line([30, 0, 8], [30, 0, -8])], holes: [] })
    return [k.revolve(tri, [0, 0, 0], [0, 0, 1], 2 * Math.PI), k.revolve(half, [30, 0, 0], [0, 0, 1], 2 * Math.PI)]
  },
  // A third of a turn: surfaces of revolution that start and stop.
  wedge: (k) => {
    const face = k.face({ outer: [line([5, 0, 0], [12, 0, 0]), line([12, 0, 0], [9, 0, 14]), line([9, 0, 14], [5, 0, 14]), line([5, 0, 14], [5, 0, 0])], holes: [] })
    return [k.revolve(face, [0, 0, 0], [0, 0, 1], (2 * Math.PI) / 3)]
  },
  // A spline turned about an axis, all the way and part of it.
  vase: (k) => {
    const outer: LoopPiece[] = [
      line([0, 0, 0], [5, 0, 0]),
      { kind: 'spline', poles: [[5, 0, 0], [9, 0, 5], [3, 0, 10], [6, 0, 15]], knots: [0, 1], mults: [4, 4] },
      line([6, 0, 15], [0, 0, 15]),
      line([0, 0, 15], [0, 0, 0]),
    ]
    const a = k.face({ outer, holes: [] })
    const shifted = outer.map((p) => (p.kind === 'line' ? line([p.a[0], p.a[1] + 40, p.a[2]], [p.b[0], p.b[1] + 40, p.b[2]]) : p.kind === 'spline' ? { ...p, poles: p.poles.map((q) => [q[0], q[1] + 40, q[2]] as V) } : p))
    const b = k.face({ outer: shifted, holes: [] })
    return [k.revolve(a, [0, 0, 0], [0, 0, 1], 2 * Math.PI), k.revolve(b, [0, 40, 0], [0, 0, 1], 3.5)]
  },
  // A spline swept along a line.
  rail: (k) => {
    const face = k.face({
      outer: [{ kind: 'spline', poles: [[0, 0, 0], [6, 9, 0], [14, -6, 0], [20, 0, 0]], knots: [0, 1], mults: [4, 4] }, line([20, 0, 0], [20, -12, 0]), line([20, -12, 0], [0, -12, 0]), line([0, -12, 0], [0, 0, 0])],
      holes: [],
    })
    return [k.extrude(face, [0, 0, 1], 2, 14)]
  },
  // A cylinder and a cone sliced askew: ellipses, and a hyperbola.
  sliced: (k) => {
    const disc = k.face({ outer: [{ kind: 'circle', center: [0, 0, 0], normal: [0, 0, 1], radius: 8 }], holes: [] })
    const rod = k.extrude(disc, [0, 0, 1], 0, 30)
    const cutRod = k.cut(rod, k.halfSpace([0, 0, 20], [0.4, 0.1, 1]))
    const tri = k.face({ outer: [line([40, 0, 0], [52, 0, 0]), line([52, 0, 0], [40, 0, 24]), line([40, 0, 24], [40, 0, 0])], holes: [] })
    const cone = k.revolve(tri, [40, 0, 0], [0, 0, 1], 2 * Math.PI)
    const cutCone = k.cut(cone, k.halfSpace([44, 0, 0], [1, 0, 0]))
    return [cutRod, cutCone]
  },
  // A ball cut across its axis, askew, and along it (its seam left in two
  // parts): a boundary that does not say by itself which side it encloses.
  cutBalls: (k) => {
    const ball = (x: number) => k.revolve(k.face({ outer: [{ kind: 'arc', a: [x, 0, -8], m: [x + 8, 0, 0], b: [x, 0, 8] }, line([x, 0, 8], [x, 0, -8])], holes: [] }), [x, 0, 0], [0, 0, 1], 2 * Math.PI)
    return [k.cut(ball(0), k.halfSpace([0, 0, 3], [0, 0, 1])), k.cut(ball(30), k.halfSpace([30, 0, 2], [0.4, 0.1, 1])), k.cut(ball(60), k.halfSpace([63, 0, 0], [1, 0, 0]))]
  },
  // A quarter of a ball: a face between two meridians, pole to pole.
  quarterBall: (k) => [k.revolve(k.face({ outer: [{ kind: 'arc', a: [0, 0, -8], m: [8, 0, 0], b: [0, 0, 8] }, line([0, 0, 8], [0, 0, -8])], holes: [] }), [0, 0, 0], [0, 0, 1], Math.PI / 2)],
  // Every edge of a block rounded: eight corners, each an eighth of a sphere with a pole at one of its own corners.
  rounded: (k) => {
    const box = k.box([0, 0, 0], [40, 30, 20])
    return [k.filletTracked(box, k.edges(box, 0.1).map((e) => e.hash), 4).shape]
  },
  // A spline surface on its own.
  sheet: (k) => {
    const grid: { x: number; y: number; z: number }[] = []
    for (let i = 0; i < 5; i++) for (let j = 0; j < 6; j++) grid.push({ x: i * 6, y: j * 5, z: 3 * Math.sin(i * 0.9) * Math.cos(j * 0.7) })
    return [occtOf(k).bsplineSurface(grid, 5, 6) as Shape]
  },
}

describe('a large model written as IGES', () => {
  // A model of 139 faces overflowed the stack: its 190,000 lines were
  // pushed onto the file's in one call (1.3.96).
  it('is written line by line, however many lines there are', () => {
    const lines: IgesOut[] = Array.from({ length: 150_000 }, (_, i) => ({ type: 110, params: [i, 0, 0, i + 1, 0, 0] }))
    const text = writeIges(lines, { product: 'many', fileName: 'many.igs', system: 'test' })
    const file = parseIges(text)
    expect(file.entities.size).toBe(150_000)
    expect(text.split(String.fromCharCode(10)).filter((l) => l[72] === 'D').length).toBe(300_000)
  })
})

describe('bodies written as IGES and read back', () => {
  for (const [name, build] of Object.entries(BODIES)) {
    it(`${name}: every face comes back, on the same geometry`, async () => {
      const k = await kernelPromise
      const shapes = build(k)
      const step = k.exportStep(shapes)
      const written = stepToIges(step, { product: name, fileName: `${name}.igs` })
      const types = new Map<number, number>()
      for (const e of parseIges(written.iges).entities.values()) types.set(e.type, (types.get(e.type) ?? 0) + 1)
      expect(written.skipped).toEqual({})
      // A cylinder goes out as an arc swept along its axis (122), the form
      // the reference application reads back as a cylinder; a cone, a
      // sphere and a torus as surfaces of revolution (120).
      if (name === 'bracket') expect([types.get(122), types.get(120)]).toEqual([5, undefined])
      if (name === 'post') expect([types.get(122), types.get(120)]).toEqual([1, 1])
      if (name === 'coneAndBall') expect([types.get(122), types.get(120)]).toEqual([undefined, 2])
      // A sphere face that is a patch of its sphere — the ball, the ball cut
      // across its axis, a quarter of one, a rounded corner — is that patch
      // with no boundary written (144 with no outer boundary): at a pole a
      // boundary in space does not say where it arrives, and Rhino trimmed
      // such faces wrongly. The rest are trimmed.
      const whole = [...parseIges(written.iges).entities.values()].filter((e) => e.type === 144 && Number(e.params[1]) === 0).length
      if (name === 'coneAndBall') expect(whole).toBe(1)
      if (name === 'cutBalls') expect([whole, types.get(142)]).toEqual([1, 5])
      if (name === 'quarterBall') expect([whole, types.get(142)]).toEqual([1, 2])
      if (name === 'rounded') expect([whole, types.get(120), types.get(142)]).toEqual([8, 8, 18])
      const faces = shapes.reduce((n, s) => n + k.faceCount(s), 0)
      expect(written.faces).toBe(faces)
      expect(written.bodies).toBe(shapes.length)
      const read = igesToStep(written.iges, name)
      expect(read.skipped).toEqual({})
      expect(read.faces).toBe(faces)
      const back = k.importStep(read.step)
      const area = shapes.reduce((a, s) => a + k.surfaceArea(s), 0)
      expect(k.faceCount(back)).toBe(faces)
      // To a part in a hundred thousand: where an edge is an ellipse on a
      // cylinder, each kernel's own curve for it in the surface's (u, v)
      // is an approximation, and the area is measured through it.
      expect(Math.abs(k.surfaceArea(back) - area) / area).toBeLessThan(1e-5)
      // Sewn, the faces close into the solids they were. IGES says nothing
      // of which side of a face is out, so a solid may come out either way
      // round: its size is what is held.
      if (shapes.every((s) => k.isClosedSolid(s))) {
        const solids = k.sewnBodies(back, 1e-4)
        const volume = shapes.reduce((v, s) => v + k.volume(s), 0)
        const got = solids.reduce((v, s) => v + k.volume(s), 0)
        expect(solids).toHaveLength(shapes.length)
        expect(solids.every((s) => k.isClosedSolid(s) && k.volume(s) > 0)).toBe(true)
        expect(Math.abs(got - volume) / volume).toBeLessThan(1e-5)
      }
    })
  }
})

describe('what the reference application wrote, written again as IGES', () => {
  // Each of the reference's sphere primitives is two halves, each bounded by
  // one great circle through both poles: the boundary is at two angles half a
  // turn apart and does not say which half is meant; the face's side does.
  it.skipIf(!REFERENCE)('p05-primitives: both halves of a sphere stay on their own sides, and the bodies still close', async () => {
    const k = await kernelPromise
    const first = k.importStep(igesToStep(fixture('p05-primitives.iges'), 'p05').step)
    const made = stepToIges(k.exportStep([first]), { product: 'p05', fileName: 'p05.igs' })
    expect(made.skipped).toEqual({})
    const again = k.importStep(igesToStep(made.iges, 'p05').step)
    expect(k.faceCount(again)).toBe(k.faceCount(first))
    expect(Math.abs(k.surfaceArea(again) - k.surfaceArea(first)) / k.surfaceArea(first)).toBeLessThan(1e-6)
    const volume = (shape: Shape) => k.sewnBodies(shape, 1e-3).reduce((sum, body) => sum + (k.isClosedSolid(body) ? k.volume(body) : 0), 0)
    expect(volume(first)).toBeGreaterThan(40000)
    expect(Math.abs(volume(again) - volume(first)) / volume(first)).toBeLessThan(1e-6)
  })

  // The kernel's STEP does not say which boundary is the outer one, so it is
  // found: the widest by its box. A plate whose outline starts mid-side,
  // with a slot nearly as long as itself, is the case reach-from-the-first-
  // point got wrong.
  it('a slotted plate names its outline, not its slot, as the outer boundary', async () => {
    const k = await kernelPromise
    const outline: V[] = [[50, 0, 0], [100, 0, 0], [100, 10, 0], [0, 10, 0], [0, 0, 0]]
    const slot: V[] = [[10, 4, 0], [10, 6, 0], [90, 6, 0], [90, 4, 0]]
    const loop = (pts: V[]) => pts.map((p, i) => line(p, pts[(i + 1) % pts.length]))
    const plate = k.extrude(k.face({ outer: loop(outline), holes: [loop(slot)] }), [0, 0, 1], 0, 2)
    const file = parseIges(stepToIges(k.exportStep([plate]), { product: 'plate', fileName: 'plate.igs' }).iges)
    const reach = (de: number): number => {
      const e = file.entities.get(de)!
      if (e.type === 142) return reach(Number(e.params[3]))
      const xs: number[] = []
      for (let i = 0; i < Number(e.params[0]); i++) {
        const p = file.entities.get(Number(e.params[1 + i]))!.params.map(Number)
        xs.push(p[0], p[3])
      }
      return Math.max(...xs) - Math.min(...xs)
    }
    const holed = [...file.entities.values()].filter((e) => e.type === 144 && Number(e.params[2]) > 0)
    expect(holed).toHaveLength(2)
    for (const face of holed) {
      expect(reach(Number(face.params[3]))).toBeCloseTo(100, 6)
      expect(reach(Number(face.params[4]))).toBeCloseTo(80, 6)
    }
  })
})
