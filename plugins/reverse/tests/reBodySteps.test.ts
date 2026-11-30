// SPDX-License-Identifier: AGPL-3.0-only
// Body steps that leave the right bodies and read the right numbers: a
// mirror kept apart from its source, a varying round on a tangent chain,
// and a sphere face's centre on a ball and in a pocket.

import { describe, expect, it, vi } from 'vitest'
import { Builder } from '../core/build'
import type { Feature, ResolveContext, SketchFeature } from '../core/features'
import { ReKernel } from '../core/kernel'
import { findRegions } from '../core/regions'
import { resolveFeatures } from '../core/resolve'
import { addEntity, emptySketch, type Sketch } from '../core/sketch'
import type { SphereFit } from '../../../src/core/types'
import { extrudeAll, rectangleSketch, XY } from './reKit'

const kernelPromise = ReKernel.load()
const NO_STATS = { sigma: 0, usedPoints: 0, regionSize: 0 }

async function build(builder: Builder, features: Feature[], elements: ResolveContext['elements'] = []) {
  const steps = resolveFeatures(features, { sections: [], elements, modelCenter: [0, 0, 0] }, (f) => findRegions(f.sketch))
  const sketches = new Map<number, Sketch>(features.filter((f): f is SketchFeature => f.kind === 'sketch').map((f) => [f.id, f.sketch]))
  return builder.build(steps, (id) => sketches.get(id))
}

/** Two long sides joined by semicircular ends: the top edges are one
 *  tangent chain. */
function slotSketch(id: number, length: number, r: number): SketchFeature {
  const sketch = emptySketch()
  addEntity(sketch, { kind: 'line', a: [0, -r], b: [length, -r] })
  addEntity(sketch, { kind: 'arc', c: [length, 0], r, start: -Math.PI / 2, sweep: Math.PI })
  addEntity(sketch, { kind: 'line', a: [length, r], b: [0, r] })
  addEntity(sketch, { kind: 'arc', c: [0, 0], r, start: Math.PI / 2, sweep: Math.PI })
  return { id, kind: 'sketch', name: `Sketch ${id}`, plane: { kind: 'world', axis: 'z', offset: 0 }, frame: XY, sketch, visible: true }
}

describe('a mirror not joined', () => {
  const BOX = 40 * 20 * 10

  it('is a body of its own beside its source, and a Combine between the two works', async () => {
    const builder = new Builder(await kernelPromise)
    const s = rectangleSketch(1, 40, 20)
    // About x = 30: the copy spans 20 to 60, over the source's last half.
    const mirror: Feature = { id: 3, kind: 'mirror', name: 'Mirror 1', body: 2, plane: { kind: 'world', axis: 'x', offset: 30 }, join: false, visible: true }
    const out = await build(builder, [s, extrudeAll(2, s, 0, 10), mirror])
    expect(out.results.map((r) => r.status)).toEqual(['ok', 'ok'])
    expect(out.results[1].bodies).toEqual([3])
    expect(out.bodies.map((b) => [b.id, b.name])).toEqual([[2, 'Extrude 2'], [3, 'Mirror 1']])
    const [source, copy] = out.bodies
    expect(source.volume).toBeCloseTo(BOX, 3)
    expect([source.box!.min[0], source.box!.max[0]]).toEqual([expect.closeTo(0, 6), expect.closeTo(40, 6)])
    expect(copy.volume).toBeCloseTo(BOX, 3)
    expect([copy.box!.min[0], copy.box!.max[0]]).toEqual([expect.closeTo(20, 6), expect.closeTo(60, 6)])

    const cut = await build(builder, [s, extrudeAll(2, s, 0, 10), mirror, { id: 4, kind: 'boolean', name: 'Combine 1', op: 'cut', body: 2, tool: 3, visible: true }])
    expect(cut.results.map((r) => r.status)).toEqual(['ok', 'ok', 'ok'])
    expect(cut.bodies).toHaveLength(1)
    expect(cut.bodies[0].id).toBe(2)
    expect(cut.bodies[0].volume).toBeCloseTo(BOX / 2, 3)
    builder.dispose()
  })
})

describe('a varying round on a tangent chain', () => {
  it('leaves the varying edge out of the plain edges’ chain', async () => {
    const builder = new Builder(await kernelPromise)
    const s = slotSketch(1, 30, 5)
    const first = await build(builder, [s, extrudeAll(2, s, 0, 10)])
    const tops = first.bodies[0].topology.edges.filter((e) => e.fingerprint.kind === 'line' && e.fingerprint.mid[2] > 9.9)
    const near = tops.find((e) => e.fingerprint.mid[1] < 0)!.fingerprint
    const far = tops.find((e) => e.fingerprint.mid[1] > 0)!.fingerprint
    // The near side picked, chained round the rim — through the far side
    // too, which is rounded at a radius of its own.
    const out = await build(builder, [s, extrudeAll(2, s, 0, 10), { id: 3, kind: 'fillet', name: 'Fillet 1', body: 2, edges: [near], variable: [{ edge: far, radius: [1, 1] }], radius: 1, chain: true, visible: true }])
    expect(out.results[1].message).toBeUndefined()
    expect(out.results.map((r) => r.status)).toEqual(['ok', 'ok'])
    // The whole rim rounded at R1, as one chain of the one radius would.
    expect(out.bodies[0].volume).toBeCloseTo((30 * 10 + Math.PI * 25) * 10 - (1 - Math.PI / 4) * (60 + 2 * Math.PI * 5), 0)
    expect(out.results[1].warning).toMatch(/1 of the edges picked at the one radius lies on the tangent chain of an edge at a varying radius/)
    const growing = await build(builder, [s, extrudeAll(2, s, 0, 10), { id: 3, kind: 'fillet', name: 'Fillet 1', body: 2, edges: [near], variable: [{ edge: far, radius: [0.8, 1.5] }], radius: 1, chain: true, visible: true }])
    // From R0.8 to R1.5 round the chain: more taken off than at R1.
    expect(growing.results.map((r) => r.status)).toEqual(['ok', 'ok'])
    expect(growing.bodies[0].closed).toBe(true)
    expect(growing.bodies[0].volume).toBeLessThan(out.bodies[0].volume - 1)
    builder.dispose()
  })
})

describe('a sphere face’s centre', () => {
  const sphereFaces = (out: Awaited<ReturnType<typeof build>>) => out.bodies.flatMap((b) => b.topology.faces.filter((f) => f.fingerprint.kind === 'sphere').map((f) => f.fingerprint))

  it('is the ball’s centre on a ball', async () => {
    const builder = new Builder(await kernelPromise)
    const ball: { id: number; fit: SphereFit } = { id: 11, fit: { kind: 'sphere', center: [5, -3, 8], radius: 6, ...NO_STATS } }
    const out = await build(builder, [{ id: 1, kind: 'extract', name: 'Body 1', element: 11, thickness: 0, op: 'new', visible: true }], [ball])
    const faces = sphereFaces(out)
    expect(faces.length).toBeGreaterThan(0)
    for (const f of faces) {
      expect(f.radius).toBeCloseTo(6, 6)
      expect(f.center!.map((v) => Math.round(v * 1e6) / 1e6)).toEqual([5, -3, 8])
    }
    // Mirrored about x = 0, its surface turned inside out by the mirror.
    const mirrored = await build(builder, [{ id: 1, kind: 'extract', name: 'Body 1', element: 11, thickness: 0, op: 'new', visible: true }, { id: 2, kind: 'mirror', name: 'Mirror 1', body: 1, plane: { kind: 'world', axis: 'x', offset: 0 }, join: false, visible: true }], [ball])
    const copy = mirrored.bodies.find((b) => b.id === 2)!
    expect(sphereFaces({ ...mirrored, bodies: [copy] }).length).toBeGreaterThan(0)
    for (const f of copy.topology.faces.filter((x) => x.fingerprint.kind === 'sphere')) expect(f.fingerprint.center!.map((v) => Math.round(v * 1e6) / 1e6)).toEqual([-5, -3, 8])
    builder.dispose()
  })

  it('is the pocket’s centre in a pocket, where the face looks in towards it', async () => {
    const builder = new Builder(await kernelPromise)
    const s = rectangleSketch(1, 40, 40)
    // A ball of R6 sunk into the top face at its middle: a concave cup.
    const ball: { id: number; fit: SphereFit } = { id: 11, fit: { kind: 'sphere', center: [20, 20, 20], radius: 6, ...NO_STATS } }
    const out = await build(builder, [s, extrudeAll(2, s, 0, 20), { id: 3, kind: 'extract', name: 'Body 3', element: 11, thickness: 0, op: 'cut', visible: true }], [ball])
    expect(out.results.map((r) => r.status)).toEqual(['ok', 'ok'])
    expect(out.bodies[0].volume).toBeCloseTo(40 * 40 * 20 - (2 / 3) * Math.PI * 6 ** 3, 2)
    const faces = sphereFaces(out)
    expect(faces.length).toBeGreaterThan(0)
    for (const f of faces) {
      expect(f.radius).toBeCloseTo(6, 6)
      expect(f.center!.map((v) => Math.round(v * 1e6) / 1e6)).toEqual([20, 20, 20])
    }
    builder.dispose()
  })
})

describe('a feature that failed', () => {
  it('keeps the body it was given, for its picks by index to be read on', async () => {
    const builder = new Builder(await kernelPromise)
    const s = rectangleSketch(1, 20, 10)
    const first = await build(builder, [s, extrudeAll(2, s, 0, 5)])
    const edge = first.bodies[0].topology.edges.find((e) => e.fingerprint.mid[2] > 4.9)!.fingerprint
    // A round far larger than the block: it fails.
    const out = await build(builder, [s, extrudeAll(2, s, 0, 5), { id: 3, kind: 'fillet', name: 'Fillet 1', body: 2, edges: [edge], radius: 40, chain: false, visible: true }])
    expect(out.results[1].status).toBe('failed')
    const stage = builder.stage(3, 2)
    expect(stage).not.toBeNull()
    expect([stage!.topology.faces.length, stage!.topology.edges.length]).toEqual([6, 12])
    expect(out.bodies[0].volume).toBeCloseTo(20 * 10 * 5, 3)
    builder.dispose()
  })
})

describe('full cylindrical bands on standalone solid Booleans', () => {
  it.each(['cut', 'join'] as const)('keeps volume and both meridians after %s', async (op) => {
    const kernel = await kernelPromise
    const base = rectangleSketch(1, 20, 10)
    const profile = { ...base, id: 3, sketch: emptySketch() }
    addEntity(profile.sketch, { kind: 'circle', c: [10, 5], r: 2 })
    const stock = extrudeAll(2, base, 0, 5)
    const tool = extrudeAll(4, profile, op === 'cut' ? -1 : 5, op === 'cut' ? 6 : 7)
    const boolean: Feature = { id: 5, kind: 'boolean', name: op, op, body: 2, tool: 4, visible: true }
    // Earlier projects can have downstream picks on the entire cylindrical face.
    for (const divided of [false, true, 'export'] as const) {
      const builder = new Builder(kernel)
      try {
        const result = await build(builder, [base, stock, profile, tool, divided ? { ...boolean, divideClosedCylinders: divided } : boolean])
        expect(result.bodies).toHaveLength(1)
        const body = result.bodies[0]
        expect(body.volume).toBeCloseTo(1000 + (op === 'cut' ? -20 : 8) * Math.PI, 6)
        const walls = body.topology.faces.filter(face => face.fingerprint.kind === 'cylinder')
        expect(walls).toHaveLength(divided === true ? 2 : 1)
        if (divided === 'export') {
          // The editable wall is continuous. Its seam is an OCCT parameter
          // boundary; the two circular rims stay selectable in the model.
          expect(body.topology.rawEdgeCount).toBe(body.topology.edges.length + 1)
          const circleRims = body.topology.edges.filter(e => e.fingerprint.kind === 'circle')
          expect(circleRims).toHaveLength(2)
          expect(circleRims.every(e => e.faces.length === 2)).toBe(true)
          const signature = body.topology.faces.map(f => f.fingerprint)
          for (let attempt = 0; attempt < 2; attempt++) {
            const [part] = kernel.readStepParts(builder.exportStep([body.id]))
            try {
              expect(kernel.faces(part.shape).filter(f => f.kind === 'cylinder')).toHaveLength(2)
              expect(kernel.volume(part.shape)).toBeCloseTo(body.volume, 6)
            } finally {
              kernel.release(part.shape)
            }
          }
          const readBack = builder.check(body.id, 0, undefined, true)?.roundTrip
          expect(readBack?.problems).toEqual([])
          expect(readBack?.body?.faces).toEqual([body.faces + 1, body.faces + 1])
          expect(body.topology.faces.map(f => f.fingerprint)).toEqual(signature)
          const rebuilt = await build(builder, [base, stock, profile, tool, { ...boolean, divideClosedCylinders: divided }])
          expect(rebuilt.bodies[0].topology.faces.map(f => f.fingerprint)).toEqual(signature)
        }
      } finally {
        builder.dispose()
      }
    }
  })
})


it('keeps the two physical ends of a semicircular side notch on the editable part and in STEP', async () => {
  const kernel = await kernelPromise
  const base = rectangleSketch(1, 20, 10)
  const profile = { ...base, id: 3, sketch: emptySketch() }
  addEntity(profile.sketch, { kind: 'circle', c: [0, 5], r: 2 })
  const stock = extrudeAll(2, base, 0, 5)
  const tool = extrudeAll(4, profile, -1, 6)
  const cut: Feature = { id: 5, kind: 'boolean', name: 'Side notch', op: 'cut', body: 2, tool: 4, divideClosedCylinders: 'export', visible: true }
  const builder = new Builder(kernel)
  try {
    const result = await build(builder, [base, stock, profile, tool, cut])
    const body = result.bodies[0]
    const wall = body.topology.faces.filter(f => f.fingerprint.kind === 'cylinder')
    expect(wall).toHaveLength(1)
    expect(wall[0].fullTurn).toBe(false)
    const ends = body.topology.edges.filter(e => e.fingerprint.kind === 'line' && e.faces.includes(wall[0].hash))
    expect(ends).toHaveLength(2)
    expect(ends.every(e => new Set(e.faces).size === 2)).toBe(true)
    expect(body.topology.rawEdgeCount).toBeUndefined()
    const [part] = kernel.readStepParts(builder.exportStep([body.id]))
    try {
      expect(kernel.faceCount(part.shape)).toBe(body.topology.faces.length)
      expect(kernel.edges(part.shape, 0.1)).toHaveLength(body.topology.edges.length)
    } finally { kernel.release(part.shape) }
  } finally { builder.dispose() }
})

it('keeps a circular rim selectable between the real shoulder intersections after Combine', async () => {
  const kernel = await kernelPromise
  const shoulder = rectangleSketch(1, 20, 8)
  const base = extrudeAll(2, shoulder, -2, 0)
  const plate = rectangleSketch(3, 20, 16)
  addEntity(plate.sketch, { kind: 'circle', c: [10, 6], r: 4 })
  const plateRegion = findRegions(plate.sketch).find(region => region.holes.length === 1)!
  const boredPlate = { ...extrudeAll(4, plate, 0, 2), regions: [plateRegion.key] }
  const join: Feature = { id: 5, kind: 'boolean', name: 'Join bored plate', op: 'join', body: 2, tool: 4, visible: true }
  const builder = new Builder(kernel)
  try {
    const features = [shoulder, base, plate, boredPlate]
    const legacy = (await build(builder, [...features, join])).bodies[0]
    const corrected = { ...join, divideClosedCylinders: 'export' } as const
    const body = (await build(builder, [...features, corrected])).bodies[0]
    expect(body.faces).toBe(legacy.faces)
    expect(body.volume).toBeCloseTo(legacy.volume, 7)
    expect(body.topology.rawEdgeCount).toBe(legacy.topology.edges.length - 1)
    const wall = body.topology.faces.find(face => face.fingerprint.kind === 'cylinder')!
    const rims = body.topology.edges.filter(edge => edge.faces.includes(wall.hash) && edge.fingerprint.kind === 'circle')
    expect(rims).toHaveLength(3)
    expect(rims.every(edge => edge.faces.length === 2)).toBe(true)
    const arcs = rims.filter(edge => edge.fingerprint.length < 2 * Math.PI * 4 - 0.001)
    expect(arcs).toHaveLength(2)
    expect(arcs[0].fingerprint.length + arcs[1].fingerprint.length).toBeCloseTo(2 * Math.PI * 4, 7)
    for (const edge of arcs) for (const point of edge.ends) {
      expect(point[1]).toBeCloseTo(8, 7)
      expect(point[2]).toBeCloseTo(0, 7)
    }
    const verify = builder.check(body.id, 0, undefined, true)?.roundTrip
    expect(verify?.problems).toEqual([])
    expect(verify?.body?.faces).toEqual([body.faces + 1, body.faces + 1])
    // The export's own check (reverse.export.step { verify: true }) holds
    // the file against what it was written from, the cylinder split: 1.3.65
    // held it against the body unsplit and said it did not come back.
    const held = builder.verifyStep([body.id], builder.exportStep([body.id]))
    expect(held.problems).toEqual([])
    expect(held.ok).toBe(true)
    expect(held.bodies[0].faces).toEqual([body.faces + 1, body.faces + 1])
    const rebuilt = (await build(builder, [...features, corrected])).bodies[0]
    expect(rebuilt.topology.edges.map(edge => edge.fingerprint)).toEqual(body.topology.edges.map(edge => edge.fingerprint))
    const fallback = new Builder(kernel)
    const align = kernel.alignBooleanRim.bind(kernel), serialize = kernel.toBrep.bind(kernel)
    let original: Parameters<typeof serialize>[0] | undefined, rejected = false
    const alignment = vi.spyOn(kernel, 'alignBooleanRim').mockImplementation((result, target, tool) => {
      const aligned = align(result, target, tool)
      if (aligned) original = result.shape
      return aligned
    })
    const capture = vi.spyOn(kernel, 'toBrep').mockImplementation(shape => {
      if (shape === original && !rejected) { rejected = true; throw new Error('BREP unavailable') }
      return serialize(shape)
    })
    try {
      const replay = await build(fallback, [...features, corrected])
      expect(rejected).toBe(true)
      expect(replay.results.at(-1)?.status).toBe('ok')
      expect(replay.bodies[0].topology.rawEdgeCount).toBe(legacy.topology.edges.length)
      expect(replay.bodies[0].volume).toBeCloseTo(legacy.volume, 7)
    } finally { capture.mockRestore(); alignment.mockRestore(); fallback.dispose() }
  } finally { builder.dispose() }
})
