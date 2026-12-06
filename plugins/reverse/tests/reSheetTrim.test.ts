// SPDX-License-Identifier: AGPL-3.0-only
// A sheet trimmed before it is thickened. Combine intersect keeps a fitted
// skin inside a box: thickened, its walls round the edge are the offset's,
// square to the skin — no plane of the box — and its edges there round
// further than those of the skin thickened first and cut by the box. Split
// by an open chain's sheet, keep scan, the skin loses its overshoot past
// the scan. Two skins in an L, each split by the other and joined, thicken
// as one solid with no notch at the corner. Combine cut keeps the sheet
// outside the solid; a sheet refuses keep "between". Through all of it the
// faces stay the surface's.

import { describe, expect, it } from 'vitest'
import { NominalSurface } from '../../../src/core/deviation/surface'
import { Builder } from '../core/build'
import { islandId, type Feature, type ThickenSide } from '../core/features'
import { ReKernel, type Shape } from '../core/kernel'
import { addEntity, emptySketch } from '../core/sketch'
import { findRegions } from '../core/regions'
import { build, extrudeAll, rectangleSketch, XY } from './reKit'

const kernelPromise = ReKernel.load()

/** A scan of the points `at(i, j)` on an n × n grid, as triangles. */
function gridScan(n: number, at: (s: number, t: number) => [number, number, number], first = 0) {
  const positions: number[] = []
  const indices: number[] = []
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) positions.push(...at(i / (n - 1), j / (n - 1)))
  for (let i = 0; i + 1 < n; i++) for (let j = 0; j + 1 < n; j++) {
    const a = first + i * n + j
    indices.push(a, a + n, a + n + 1, a, a + n + 1, a + 1)
  }
  return { positions, indices, region: Array.from({ length: n * n }, (_, i) => first + i) }
}

/** The lamp flange's skin of reThicken.test.ts over ±15 mm. */
const flange = (x: number, y: number) => 3 + 0.03 * x * x + 0.01 * x * y - 0.008 * y * y

function withFlange(builder: Builder, expandPct = 5): Feature {
  const scan = gridScan(25, (s, t) => [-15 + 30 * s, -15 + 30 * t, flange(-15 + 30 * s, -15 + 30 * t)])
  const positions = Float32Array.from(scan.positions)
  builder.setScan(new NominalSurface(positions, Uint32Array.from(scan.indices)), positions)
  return { id: 1, kind: 'surface', name: 'Flange face', region: Uint32Array.from(scan.region), fit: { net: { u: 5, v: 5 }, degree: 3, expandPct, smoothness: 0.01 }, visible: true }
}

const thicken = (id: number, sheet: number, side: ThickenSide = 'in', thickness = 1.8): Feature => ({ id, kind: 'thicken', name: `Thicken ${id}`, sheet, thickness, side, op: 'new', visible: true })

/** The 20 mm box round the flange's middle, 60 mm tall. */
const box = () => {
  const s = rectangleSketch(5, 20, 20, [-10, -10])
  return [s, extrudeAll(6, s, -20, 40)]
}

/** The largest radius, to 0.05 mm, the edge rounds at alone — 0 where none. */
function roundsUpTo(k: ReKernel, shape: Shape, edge: number): number {
  const holds = (r: number) => {
    try {
      const t = k.filletTracked(shape, [edge], r)
      const ok = k.isClosedSolid(t.shape)
      k.release(t.shape)
      return ok
    } catch {
      return false
    }
  }
  let lo = 0
  let hi = 3
  if (holds(hi)) return hi
  while (hi - lo > 0.05) {
    const mid = (lo + hi) / 2
    if (holds(mid)) lo = mid
    else hi = mid
  }
  return lo
}

/** The two edges of a slab along its end at x = +10, by hash. */
function endEdges(k: ReKernel, shape: Shape): number[] {
  return k
    .edges(shape, 0.05)
    .filter((e) => e.mid[0] > 8 && Math.abs(e.mid[1]) < 5 && Math.abs(e.dir[1]) > 0.9)
    .map((e) => e.hash)
}

describe('a sheet trimmed before it is thickened', () => {
  it('Combine intersect keeps the skin inside the box: thickened, no plane of the box, and its edges round further than the slab cut', async () => {
    const k = await kernelPromise
    const builder = new Builder(k)
    const skin = withFlange(builder)
    // Trimmed, then thickened.
    const trimmed = await build(builder, [skin, ...box(), { id: 7, kind: 'boolean', name: 'Flange trimmed', op: 'intersect', body: 1, tool: 6, visible: true }, thicken(8, 1)])
    expect(trimmed.results.map((r) => `${r.id} ${r.status}${r.message ? `: ${r.message}` : ''}`)).toEqual(['1 ok', '6 ok', '7 ok', '8 ok'])
    const sheet = trimmed.bodies.find((b) => b.id === 1)!
    expect(sheet.surface).toBe(true)
    const sb = sheet.box!
    expect(sb.max[0]).toBeLessThan(10 + 1e-3)
    expect(sb.min[1]).toBeGreaterThan(-10 - 1e-3)
    // Its face is still the surface's.
    expect(sheet.topology.faces.map((f) => f.fingerprint.origin)).toEqual([1])
    const wall = trimmed.bodies.find((b) => b.id === 8)!
    expect(wall.closed).toBe(true)
    expect(builder.check(8, 0.01)?.valid).toBe(true)
    expect(builder.check(8, 0.01)?.solids).toBe(1)
    // The walls round the edge are the offset's, square to the skin: no
    // face of it is a plane, as the box's sides are.
    expect(wall.topology.faces.filter((f) => f.fingerprint.kind === 'plane')).toEqual([])
    // The skin is still the surface's.
    expect(wall.topology.faces.filter((f) => f.fingerprint.origin === 1).length).toBeGreaterThanOrEqual(1)
    const trimmedShape = k.copy(builder.body(8)!)
    // Thickened, then cut by the box.
    const cut = await build(builder, [skin, thicken(8, 1), ...box(), { id: 7, kind: 'boolean', name: 'Slab cut', op: 'intersect', body: 8, tool: 6, visible: true }])
    expect(cut.results.map((r) => r.status)).toEqual(['ok', 'ok', 'ok', 'ok'])
    const cutWall = cut.bodies.find((b) => b.id === 8)!
    expect(cutWall.topology.faces.filter((f) => f.fingerprint.kind === 'plane').length).toBeGreaterThanOrEqual(4)
    const cutShape = builder.body(8)!
    const a = endEdges(k, cutShape).map((e) => roundsUpTo(k, cutShape, e))
    const b = endEdges(k, trimmedShape).map((e) => roundsUpTo(k, trimmedShape, e))
    console.log(`end edges at x +10 round up to: slab cut ${a.join(', ')}; trimmed first ${b.join(', ')}`)
    expect(a).toHaveLength(2)
    expect(b).toHaveLength(2)
    // The cut's acute edge is the one that rounds least; trimmed first,
    // both edges stand square to the skin and round further than it.
    expect(Math.min(...b)).toBeGreaterThan(Math.min(...a) + 0.2)
    k.release(trimmedShape)
    builder.dispose()
  })

  it('Combine cut keeps the skin outside the box, as one sheet round a hole', async () => {
    const builder = new Builder(await kernelPromise)
    const skin = withFlange(builder)
    const s = rectangleSketch(5, 10, 10, [-5, -5])
    const out = await build(builder, [skin, s, extrudeAll(6, s, -20, 40), { id: 7, kind: 'boolean', name: 'Window', op: 'cut', body: 1, tool: 6, visible: true }, thicken(8, 1)])
    expect(out.results.map((r) => `${r.id} ${r.status}${r.message ? `: ${r.message}` : ''}`)).toEqual(['1 ok', '6 ok', '7 ok', '8 ok'])
    const sheet = out.bodies.find((b) => b.id === 1)!
    expect(sheet.surface).toBe(true)
    // No point of the sheet inside the window.
    const p = sheet.mesh.positions
    for (let i = 0; i < p.length; i += 3) expect(Math.abs(p[i]) < 4.99 && Math.abs(p[i + 1]) < 4.99).toBe(false)
    expect(out.bodies.find((b) => b.id === 8)!.closed).toBe(true)
    builder.dispose()
  })

  it('Split by an open chain’s sheet, keep scan: the overshoot past the scan’s edge goes, the skin stays the surface’s', async () => {
    const k = await kernelPromise
    const builder = new Builder(k)
    // Fitted 20 % past the scan's ±15 either way.
    const skin = withFlange(builder, 20)
    const chain = emptySketch()
    addEntity(chain, { kind: 'line', a: [13.5, -40], b: [13.5, 0] })
    addEntity(chain, { kind: 'line', a: [13.5, 0], b: [14.5, 40] })
    const features: Feature[] = [
      skin,
      { id: 3, kind: 'sketch', name: 'Tip line', plane: { kind: 'world', axis: 'z', offset: 0 }, frame: XY, sketch: chain, visible: true },
      { id: 4, kind: 'sheet', name: 'Tip sheet', sketchId: 3, from: -20, to: 40, visible: true },
      { id: 5, kind: 'split', name: 'Tip trim', body: 1, tools: [4], keep: 'scan', tolerance: 0.3, overlap: 0.5, visible: true },
    ]
    const before = await build(builder, [skin])
    const wide = before.bodies.find((b) => b.id === 1)!.box!
    expect(wide.max[0]).toBeGreaterThan(17)
    const out = await build(builder, [...features, thicken(8, 1)])
    expect(out.results.map((r) => `${r.id} ${r.status}${r.message ? `: ${r.message}` : ''}`)).toEqual(['1 ok', '4 ok', '5 ok', '8 ok'])
    const sheet = out.bodies.find((b) => b.id === 1)!
    expect(sheet.surface).toBe(true)
    // Cut at x 13.5 to 14.5: nothing of it past 14.6; the other side's
    // overshoot, which no tool cut, stays.
    expect(sheet.box!.max[0]).toBeLessThan(14.6)
    expect(sheet.box!.max[0]).toBeGreaterThan(13.4)
    expect(sheet.box!.min[0]).toBeLessThan(-17)
    expect(sheet.topology.faces.map((f) => f.fingerprint.origin)).toEqual([1])
    expect(out.bodies.find((b) => b.id === 8)!.closed).toBe(true)
    // Keep largest by area keeps the same piece; smallest the overshoot.
    const smallest = await build(builder, [...features.slice(0, 3), { ...(features[3] as Extract<Feature, { kind: 'split' }>), keep: 'smallest' }])
    expect(smallest.results.map((r) => r.status)).toEqual(['ok', 'ok', 'ok'])
    expect(smallest.bodies.find((b) => b.id === 1)!.box!.min[0]).toBeGreaterThan(13.4)
    builder.dispose()
  })

  it('two skins in an L, each split by the other and joined, thicken as one solid with no notch', async () => {
    const k = await kernelPromise
    const builder = new Builder(k)
    // A flange at z 0 over x 0…20, y ±12, and a wall at x 0 over z 0…20,
    // y ±10: one scan, each skin fitted to its own.
    const flat = gridScan(21, (s, t) => [20 * s, -12 + 24 * t, 0])
    const wall = gridScan(21, (s, t) => [0, -10 + 20 * t, 20 * s], flat.positions.length / 3)
    const positions = Float32Array.from([...flat.positions, ...wall.positions])
    builder.setScan(new NominalSurface(positions, Uint32Array.from([...flat.indices, ...wall.indices])), positions)
    const fit = { net: { u: 4, v: 4 }, degree: 3, expandPct: 10, smoothness: 0.01 }
    const sheets: Feature[] = [
      { id: 1, kind: 'surface', name: 'Flange face', region: Uint32Array.from(flat.region), fit, visible: true },
      { id: 2, kind: 'surface', name: 'Lip face', region: Uint32Array.from(wall.region), fit, visible: true },
    ]
    const trims: Feature[] = [
      { id: 3, kind: 'split', name: 'Lip trimmed', body: 2, tools: [1], keep: 'scan', tolerance: 0.3, overlap: 0.5, visible: true },
      { id: 4, kind: 'split', name: 'Flange trimmed', body: 1, tools: [2], keep: 'scan', tolerance: 0.3, overlap: 0.5, visible: true },
      { id: 5, kind: 'boolean', name: 'Shield', op: 'join', body: 1, tool: 2, visible: true },
    ]
    const joined = await build(builder, [...sheets, ...trims])
    expect(joined.results.map((r) => `${r.id} ${r.status}${r.message ? `: ${r.message}` : ''}`)).toEqual(['1 ok', '2 ok', '3 ok', '4 ok', '5 ok'])
    const shield = joined.bodies.find((b) => b.id === 1)!
    expect(shield.surface).toBe(true)
    expect(joined.bodies.some((b) => b.id === 2)).toBe(false)
    // Each trimmed back to the corner: nothing of either past it.
    expect(shield.box!.min[0]).toBeGreaterThan(-0.01)
    expect(shield.box!.min[2]).toBeGreaterThan(-0.01)
    // Each face still its own surface's.
    expect(shield.topology.faces.map((f) => f.fingerprint.origin).sort()).toEqual([1, 2])
    // Split across the crease, the L comes apart in two pieces of two
    // faces each, held together across the crease, which no tool cut: the
    // larger kept, by area.
    const across = emptySketch()
    addEntity(across, { kind: 'line', a: [-10, 5], b: [30, 5] })
    const halves = await build(builder, [...sheets, ...trims, { id: 13, kind: 'sketch', name: 'Across', plane: { kind: 'world', axis: 'z', offset: 0 }, frame: XY, sketch: across, visible: true }, { id: 14, kind: 'sheet', name: 'Across sheet', sketchId: 13, from: -5, to: 30, visible: true }, { id: 15, kind: 'split', name: 'Half', body: 1, tools: [14], keep: 'largest', tolerance: 0.3, overlap: 0.5, visible: true }])
    expect(halves.results.find((r) => r.id === 15)?.status, halves.results.find((r) => r.id === 15)?.message).toBe('ok')
    const half = halves.bodies.find((b) => b.id === 1)!
    expect(half.faces).toBe(2)
    expect(half.topology.faces.map((f) => f.fingerprint.origin).sort()).toEqual([1, 2])
    expect(half.box!.max[1]).toBeCloseTo(5, 3)
    expect(half.box!.min[1]).toBeLessThan(-10)
    // Trimmed by the outline to y ±8, so both end together, and thickened
    // 2 mm: in, the inside corner mitred — the two slabs less the square
    // they share; out, the outside corner rounded by the kernel where the
    // two slabs alone would leave the square empty, a notch.
    const outline = rectangleSketch(9, 40, 16, [-5, -8])
    const trimmed: Feature[] = [outline, extrudeAll(10, outline, -5, 30), { id: 11, kind: 'boolean', name: 'Shield outline', op: 'intersect', body: 1, tool: 10, visible: true }]
    const slabs = 2 * (21 * 16) * 2
    for (const [side, volume] of [['in', slabs - 2 * 2 * 16], ['out', slabs + ((Math.PI * 2 * 2) / 4) * 16]] as const) {
      const out = await build(builder, [...sheets, ...trims, ...trimmed, thicken(12, 1, side, 2)])
      expect(out.results.map((r) => `${r.id} ${r.status}${r.message ? `: ${r.message}` : ''}`)).toEqual(['1 ok', '2 ok', '3 ok', '4 ok', '5 ok', '10 ok', '11 ok', '12 ok'])
      const solid = out.bodies.find((b) => b.id === 12)!
      expect(solid.closed).toBe(true)
      expect(builder.check(12, 0.01)?.solids).toBe(1)
      expect(solid.volume, side).toBeCloseTo(volume, 0)
    }
    builder.dispose()
  })

  it('joins two curved skins trimmed to each other, though their edges there lie a micron apart', async () => {
    const k = await kernelPromise
    const builder = new Builder(k)
    // The L bent both ways: the flange's cut edge is the lip carried on
    // through its fit's points — a surface of its own, a hair off the fit
    // the lip itself is the kernel's surface through.
    const flat = gridScan(31, (s, t) => {
      const x = 20 * s, y = -12 + 24 * t
      return [x, y, 0.02 * x * x + 0.01 * y * y - 0.3 * Math.sin(x / 4)]
    })
    const wall = gridScan(31, (s, t) => {
      const z = 20 * s, y = -10 + 20 * t
      return [-0.015 * z * z + 0.2 * Math.sin(y / 5) + 0.002 * y * z, y, z]
    }, flat.positions.length / 3)
    const positions = Float32Array.from([...flat.positions, ...wall.positions])
    builder.setScan(new NominalSurface(positions, Uint32Array.from([...flat.indices, ...wall.indices])), positions)
    const fit = { net: { u: 6, v: 6 }, degree: 3, expandPct: 10, smoothness: 0.01 }
    const out = await build(builder, [
      { id: 1, kind: 'surface', name: 'Flange face', region: Uint32Array.from(flat.region), fit, visible: true },
      { id: 2, kind: 'surface', name: 'Lip face', region: Uint32Array.from(wall.region), fit, visible: true },
      { id: 3, kind: 'split', name: 'Lip trimmed', body: 2, tools: [1], keep: 'scan', tolerance: 0.3, overlap: 0.5, visible: true },
      { id: 4, kind: 'split', name: 'Flange trimmed', body: 1, tools: [2], keep: 'scan', tolerance: 0.3, overlap: 0.5, visible: true },
      { id: 5, kind: 'boolean', name: 'Shield', op: 'join', body: 1, tool: 2, visible: true },
      thicken(8, 1, 'out', 1.5),
    ])
    expect(out.results.map((r) => `${r.id} ${r.status}${r.message ? `: ${r.message}` : ''}`)).toEqual(['1 ok', '2 ok', '3 ok', '4 ok', '5 ok', '8 ok'])
    expect(out.bodies.find((b) => b.id === 8)!.closed).toBe(true)
    expect(builder.check(8, 0.01)?.solids).toBe(1)
    builder.dispose()
  })

  it('keeps a piece of several faces whole inside a solid tool: a zigzag split by a box keeps its three faces in it', async () => {
    const k = await kernelPromise
    const builder = new Builder(k)
    const zigzag = emptySketch()
    addEntity(zigzag, { kind: 'line', a: [0, 0], b: [20, 5] })
    addEntity(zigzag, { kind: 'line', a: [20, 5], b: [40, -5] })
    addEntity(zigzag, { kind: 'line', a: [40, -5], b: [60, 0] })
    const s = rectangleSketch(5, 40, 40, [10, -20])
    const out = await build(builder, [
      { id: 1, kind: 'sketch', name: 'Zigzag', plane: { kind: 'world', axis: 'z', offset: 0 }, frame: XY, sketch: zigzag, visible: true },
      { id: 2, kind: 'sheet', name: 'Zigzag sheet', sketchId: 1, from: 0, to: 10, visible: true },
      s,
      extrudeAll(6, s, -5, 15),
      { id: 7, kind: 'split', name: 'Inside', body: 2, tools: [6], keep: 'largest', tolerance: 0.3, overlap: 0.5, visible: true },
    ])
    expect(out.results.map((r) => `${r.id} ${r.status}${r.message ? `: ${r.message}` : ''}`)).toEqual(['2 ok', '6 ok', '7 ok'])
    const piece = out.bodies.find((b) => b.id === 2)!
    // Half of the first, all of the second and half of the third, 10 tall.
    const inside = (Math.hypot(10, 2.5) + Math.hypot(20, 10) + Math.hypot(10, 2.5)) * 10
    expect(piece.faces).toBe(3)
    expect(k.surfaceArea(builder.body(2)!)).toBeCloseTo(inside, 3)
    builder.dispose()
  })

  it('cuts with a plane fitted, once trimmed or joined, as the sheet it is', async () => {
    const builder = new Builder(await kernelPromise)
    const flat = gridScan(21, (s, t) => [-10 + 20 * s, -10 + 20 * t, 4])
    const positions = Float32Array.from(flat.positions)
    builder.setScan(new NominalSurface(positions, Uint32Array.from(flat.indices)), positions)
    const line = emptySketch()
    addEntity(line, { kind: 'line', a: [5, -30], b: [5, 30] })
    const features: Feature[] = [
      { id: 1, kind: 'surface', name: 'Floor', region: Uint32Array.from(flat.region), fit: { net: null, degree: 3, expandPct: 10, smoothness: 0.01 }, shape: 'plane', visible: true },
      { id: 2, kind: 'sketch', name: 'Wall line', plane: { kind: 'world', axis: 'z', offset: 0 }, frame: XY, sketch: line, visible: true },
      { id: 3, kind: 'sheet', name: 'Wall', sketchId: 2, from: -10, to: 20, visible: true },
    ]
    const b = builder as unknown as { bodyById(id: number): unknown; fittedFor(id: number, body: unknown, use: 'trim' | 'reach'): unknown }
    const asFitted = (use: 'trim' | 'reach') => b.fittedFor(1, b.bodyById(1), use) !== undefined
    await build(builder, features)
    expect([asFitted('trim'), asFitted('reach')]).toEqual([true, true])
    // Trimmed: a Trim cuts with the sheet as it is; a split it cuts still
    // carries it on as its plane, as a trimmed freeform from its fit.
    const trims: Feature[] = [
      { id: 4, kind: 'split', name: 'Floor trimmed', body: 1, tools: [3], keep: 'largest', tolerance: 0.3, overlap: 0.5, visible: true },
      { id: 5, kind: 'split', name: 'Wall trimmed', body: 3, tools: [1], keep: 'largest', tolerance: 0.3, overlap: 0.5, visible: true },
    ]
    const trimmed = await build(builder, [...features, ...trims])
    expect(trimmed.results.map((r) => `${r.id} ${r.status}${r.message ? `: ${r.message}` : ''}`)).toEqual(['1 ok', '3 ok', '4 ok', '5 ok'])
    expect([asFitted('trim'), asFitted('reach')]).toEqual([false, true])
    // Joined to the wall, it is no plane at all.
    const joined = await build(builder, [...features, ...trims, { id: 6, kind: 'boolean', name: 'Corner', op: 'join', body: 1, tool: 3, visible: true }])
    expect(joined.results.find((r) => r.id === 6)?.status, joined.results.find((r) => r.id === 6)?.message).toBe('ok')
    expect([asFitted('trim'), asFitted('reach')]).toEqual([false, false])
    builder.dispose()
  })

  it('leaves the solid tool a body: one outline prism trims two sheets', async () => {
    const builder = new Builder(await kernelPromise)
    const skin = withFlange(builder)
    const line = emptySketch()
    addEntity(line, { kind: 'line', a: [0, -30], b: [0, 30] })
    const out = await build(builder, [
      skin,
      { id: 2, kind: 'sketch', name: 'Rib line', plane: { kind: 'world', axis: 'z', offset: 0 }, frame: XY, sketch: line, visible: true },
      { id: 3, kind: 'sheet', name: 'Rib', sketchId: 2, from: -10, to: 20, visible: true },
      ...box(),
      { id: 7, kind: 'boolean', name: 'Flange trimmed', op: 'intersect', body: 1, tool: 6, visible: true },
      { id: 8, kind: 'boolean', name: 'Rib trimmed', op: 'intersect', body: 3, tool: 6, visible: true },
    ])
    expect(out.results.map((r) => `${r.id} ${r.status}${r.message ? `: ${r.message}` : ''}`)).toEqual(['1 ok', '3 ok', '6 ok', '7 ok', '8 ok'])
    expect(out.bodies.find((b) => b.id === 6)?.closed).toBe(true)
    expect(out.bodies.find((b) => b.id === 3)!.box!.max[1]).toBeLessThan(10 + 1e-3)
    builder.dispose()
  })

  it('refuses keep "between" on a sheet, a sheet joined to a solid, and two sheets that do not meet', async () => {
    const builder = new Builder(await kernelPromise)
    const skin = withFlange(builder)
    const [s, extrude] = box()
    const out = await build(builder, [skin, s, extrude, { id: 7, kind: 'split', name: 'Between', body: 1, tools: [6, 6], keep: 'between', tolerance: 0.3, overlap: 0.5, visible: true }])
    expect(out.results.find((r) => r.id === 7)?.message).toMatch(/Flange face is a sheet: keep "between" takes the wall between two skins out of a solid/)
    const joined = await build(builder, [skin, s, extrude, { id: 7, kind: 'boolean', name: 'Join', op: 'join', body: 1, tool: 6, visible: true }])
    expect(joined.results.find((r) => r.id === 7)?.message).toMatch(/Flange face is a sheet, and .+ a solid — a sheet joins sheets/)
    const far = emptySketch()
    addEntity(far, { kind: 'line', a: [40, -10], b: [40, 10] })
    const apart = await build(builder, [skin, { id: 3, kind: 'sketch', name: 'Far line', plane: { kind: 'world', axis: 'z', offset: 0 }, frame: XY, sketch: far, visible: true }, { id: 4, kind: 'sheet', name: 'Far sheet', sketchId: 3, from: 0, to: 10, visible: true }, { id: 7, kind: 'boolean', name: 'Join', op: 'join', body: 1, tool: 4, visible: true }])
    expect(apart.results.find((r) => r.id === 7)?.message).toMatch(/^Flange face and Far sheet do not meet edge to edge — sewn within 0\.05 mm they stay 2 sheets apart\. Trim each by the other first/)
    builder.dispose()
  })
})

describe('automatic trim paths on fitted patches', () => {
  it('uses the single intersection supported by the scan and detects competing paths', async () => {
    const kernel = await ReKernel.load()
    const patch = (z: (x: number) => number) => {
      const points: number[] = []
      for (let i = -3; i <= 3; i++) {
        for (let j = -3; j <= 3; j++) points.push(i, j, z(i))
      }
      return kernel.surfaceThrough(Float64Array.from(points), 7, 7)
    }
    const sheet = patch(() => 0), cutter = patch(x => 0.02 * (x * x - 2))
    try {
      const both = { onScan: () => true, multipleOpenPaths: false, offScanPath: false, recovered: [] }
      const full = kernel.completedSplineTrim(sheet, cutter, 0.001, both)
      if (full) kernel.release(...full)
      expect(both.multipleOpenPaths).toBe(true)
      const single = { onScan: (point: readonly number[]) => point[0] > 0, multipleOpenPaths: false, offScanPath: false, recovered: [] }
      const pieces = kernel.completedSplineTrim(sheet, cutter, 0.001, single)
      try {
        expect(single.multipleOpenPaths).toBe(false)
        expect(single.offScanPath).toBe(true)
        expect(both.offScanPath).toBe(false)
      } finally { if (pieces) kernel.release(...pieces) }
    } finally { kernel.release(sheet, cutter) }
  })
})

it('closes a sewn shell while retaining coplanar faces already present in the shell', async () => {
  const kernel = await ReKernel.load()
  const builder = new Builder(kernel)
  const block = kernel.box([0, 0, 0], [12, 8, 4])
  const faces = kernel.facesOf(block)
  const cap = faces.find(f => kernel.bounds(f).min[2] > 3.9)!
  const floor = faces.find(f => kernel.bounds(f).max[2] < 0.1)!
  const divider = kernel.sheet([{ kind: 'line', a: [6, -2, -1], b: [6, 10, -1] }], [0, 0, 1], 0, 6)
  const halves = kernel.splitFaces(floor, [divider])
  const walls = faces.filter(f => f !== cap && f !== floor)
  const shell = kernel.sewPatches([...walls, ...halves], 0.001, false)
  try {
    expect(halves).toHaveLength(2)
    expect(kernel.faceCount(shell)).toBe(6)
    const step = kernel.exportStep([cap, shell])
    builder.addStepFiles([['sheets', step]])
    const imported: Feature = { id: 1, kind: 'import', name: 'Sheets', file: { key: 'sheets', name: 'sheets.step', size: step.length }, visible: true }
    const sew: Feature = { id: 2, kind: 'trim', name: 'Sew surfaces', sewOnly: true, tolerance: 0.001, overlap: 0.1, tools: [{ kind: 'body', id: 1 }, { kind: 'body', id: islandId(1, 1) }], visible: true }
    const result = await build(builder, [imported, sew])
    expect(result.results[1].status).toBe('ok')
    const solid = builder.body(2)!
    expect(kernel.isClosedSolid(solid)).toBe(true)
    expect(kernel.isValid(solid)).toBe(true)
    expect(kernel.oddEdges(solid).counts.free).toBe(0)
    expect(kernel.volume(solid)).toBeCloseTo(384, 6)
    expect(kernel.faceCount(solid)).toBe(7)
  } finally {
    builder.dispose()
    kernel.release(shell, ...halves, divider, ...faces, block)
  }
})

describe('projected sketch Trim', () => {
  it.each([
    { mergeFaces: true, expectedFaces: 1, expectedFree: 4 },
    { mergeFaces: false, expectedFaces: 2, expectedFree: 6 },
  ])('keeps all material with no removal picks when Merge faces is $mergeFaces', async ({ mergeFaces, expectedFaces, expectedFree }) => {
    const k = await kernelPromise
    const builder = new Builder(k)
    const outer = rectangleSketch(1, 40, 20)
    const line = emptySketch()
    addEntity(line, { kind: 'line', a: [12, -1], b: [12, 21] })
    const sketch: Feature = { id: 3, kind: 'sketch', name: 'Measured line', plane: { kind: 'world', axis: 'z', offset: 0 }, frame: XY, sketch: line, visible: true }
    const run = await build(builder, [outer, { id: 2, kind: 'sheet', name: 'Deck', sketchId: 1, planar: true, from: 0, to: 1, visible: true }, sketch,
      { id: 4, kind: 'trim', name: 'Whole deck', tools: [{ kind: 'body', id: 2 }, { kind: 'sketch', id: 3 }], removed: [], mergeFaces, tolerance: 0.1, overlap: 0, visible: true }])
    const result = run.results.find(r => r.id === 4)
    expect(result?.status, result?.message).toBe('ok')
    expect(result?.trim).toMatchObject({ faces: 2, kept: 2, closed: false })
    const whole = builder.body(4)!
    expect(k.faceCount(whole)).toBe(expectedFaces)
    expect(k.oddEdges(whole).counts.free).toBe(expectedFree)
    expect(k.surfaceArea(whole)).toBeCloseTo(800, 6)
    builder.dispose()
  })

  it('keeps the picked side of a finite sheet using disconnected lines on a distant sketch plane', async () => {
    const k = await kernelPromise
    const builder = new Builder(k)
    const base = rectangleSketch(1, 40, 20)
    const section = emptySketch()
    for (const x of [10, 25]) addEntity(section, { kind: 'line', a: [x, -2], b: [x, 22] })
    const sketch: Feature = { id: 3, kind: 'sketch', name: 'Section lines', plane: { kind: 'world', axis: 'z', offset: 500 }, frame: { ...XY, origin: [0, 0, 500] }, sketch: section, visible: true }
    const run = await build(builder, [base, { id: 2, kind: 'sheet', name: 'Measured face', sketchId: 1, planar: true, from: 0, to: 1, visible: true }, sketch,
      { id: 4, kind: 'trim', name: 'Keep middle', tools: [{ kind: 'body', id: 2 }, { kind: 'sketch', id: 3 }], removed: [{ body: 2, at: [4, 10, 0] }, { body: 2, at: [36, 10, 0] }], tolerance: 0.1, overlap: 0, visible: true }])
    const result = run.results.find(r => r.id === 4)
    expect(result?.status, result?.message).toBe('ok')
    expect(result?.trim).toMatchObject({ faces: 3, kept: 1, closed: false })
    const kept = run.bodies.find(b => b.id === 4)
    expect(kept?.surface).toBe(true)
    expect(k.surfaceArea(builder.body(4)!)).toBeCloseTo(300, 6)
  })
  it('applies automatic overlap only inside the closed outline when the scan supports both sides', async () => {
    const k = await kernelPromise
    const builder = new Builder(k)
    const scan = gridScan(24, (u, v) => [40 * u, 20 * v, 0])
    const points = Float32Array.from(scan.positions)
    builder.setScan(new NominalSurface(points, Uint32Array.from(scan.indices)), points)
    const stock = rectangleSketch(1, 40, 20)
    const rim = rectangleSketch(3, 10, 10, [5, 5])
    const run = await build(builder, [stock, { id: 2, kind: 'sheet', name: 'Sheet', sketchId: 1, planar: true, from: 0, to: 1, visible: true }, rim,
      { id: 4, kind: 'trim', name: 'Keep outline', tools: [{ kind: 'body', id: 2 }, { kind: 'sketch', id: 3 }], tolerance: 0.1, overlap: 0.1, visible: true }])
    const result = run.results.find(r => r.id === 4)
    expect(result?.status, result?.message).toBe('ok')
    expect(result?.trim).toMatchObject({ faces: 2, kept: 1, closed: false })
    expect(k.surfaceArea(builder.body(4)!)).toBeCloseTo(100, 6)
  })
  it('keeps an annulus and its interior island through a hole in one closed sketch', async () => {
    const k = await kernelPromise
    const builder = new Builder(k)
    const scan = gridScan(30, (u, v) => [40 * u, 40 * v, 0])
    const points = Float32Array.from(scan.positions)
    builder.setScan(new NominalSurface(points, Uint32Array.from(scan.indices)), points)
    const stock = rectangleSketch(1, 40, 40)
    const rings = emptySketch()
    for (const radius of [12, 8, 3]) addEntity(rings, { kind: 'circle', c: [20, 20], r: radius })
    const regions = findRegions(rings).sort((a,b) => b.area - a.area)
    expect(regions).toHaveLength(3)
    expect(regions.map(r => r.holes.length)).toEqual([1, 1, 0])
    const outlines: Feature = { id: 3, kind: 'sketch', name: 'Concentric section', plane: { kind: 'world', axis: 'z', offset: 0 }, frame: XY, sketch: rings, visible: true }
    const result = await build(builder, [stock, { id: 2, kind: 'sheet', name: 'Sheet', sketchId: 1, planar: true, from: 0, to: 1, visible: true }, outlines,
      { id: 4, kind: 'trim', name: 'Annulus with island', tools: [{ kind: 'body', id: 2 }, { kind: 'sketch', id: 3 }], tolerance: 0.1, overlap: 0.1, visible: true }])
    const trim = result.results.find(r => r.id === 4)
    expect(trim?.status, trim?.message).toBe('ok')
    expect(trim?.trim).toMatchObject({ faces: 4, kept: 2, closed: false })
    const body = builder.body(4)!
    expect(k.faceCount(body)).toBe(2)
    expect(k.oddEdges(body).counts.free).toBe(3)
    expect(k.surfaceArea(body)).toBeCloseTo(Math.PI * (12 ** 2 - 8 ** 2 + 3 ** 2), 5)
    for (const [radius, inside] of [[0, true], [5, false], [10, true], [15, false]] as const) {
      expect(k.distanceToPoint(body, [20 + radius, 20, 0]) < 1e-5).toBe(inside)
    }
  })
})

it('imports a straight polygon boundary with its corners and keeps the raw STEP subdivisions readable', async () => {
  const kernel = await ReKernel.load()
  const builder = new Builder(kernel)
  const points: [number, number, number][] = [[0, 0, 0], [8, 0, 0], [9.98, 0, 0], [10, 0, 0], [10, 1, 0], [0, 1, 0]]
  const face = kernel.face({ outer: points.map((a, i) => ({ kind: 'line', a, b: points[(i + 1) % points.length] })), holes: [] })
  try {
    const step = kernel.exportStep([face])
    const raw = kernel.readStepParts(step)
    try { expect(kernel.oddEdges(raw[0].shape).counts.free).toBe(6) } finally { kernel.release(...raw.map(p => p.shape)) }
    builder.addStepFiles([['wall', step]])
    const legacy: Feature = { id: 1, kind: 'import', name: 'Legacy wall', file: { key: 'wall', name: 'wall.step', size: step.length }, visible: true }
    const imported: Feature = { ...legacy, id: 2, name: 'New wall', simplifyPolygonBoundaries: true }
    const result = await build(builder, [legacy, imported])
    expect(result.results.map(r => r.status)).toEqual(['ok', 'ok'])
    expect(kernel.oddEdges(builder.body(1)!).counts.free).toBe(6)
    const wall = builder.body(2)!
    expect(kernel.oddEdges(wall).counts.free).toBe(4)
    expect(kernel.faceCount(wall)).toBe(1)
    expect(kernel.surfaceArea(wall)).toBeCloseTo(10, 10)
  } finally {
    builder.dispose()
    kernel.release(face)
  }
})

describe('Sew surfaces on separate open patches', () => {
  it('keeps two open components under one history feature', async () => {
    const kernel = await kernelPromise
    const builder = new Builder(kernel)
    const patch = (z: number) => kernel.sheet([{ kind: 'line', a: [0, 0, z], b: [3, 0, z] }], [0, 1, 0], 0, 4)
    const faceOne = patch(0)
    const faceTwo = patch(5)
    const file = kernel.exportStep([faceOne, faceTwo])
    builder.addStepFiles([['patches', file]])
    const imported: Feature = { id: 1, kind: 'import', name: 'Patches', file: { key: 'patches', name: 'patches.step', size: file.length }, visible: true }
    const sew: Feature = { id: 2, kind: 'trim', name: 'Sew surfaces', sewOnly: true, tolerance: 0.05, overlap: 0.1, tools: [{ kind: 'body', id: 1 }, { kind: 'body', id: islandId(1,1) }], visible: true }
    try {
      const out = await build(builder, [imported, sew])
      expect(out.results.at(-1)?.status).toBe('ok')
      expect(out.results.at(-1)?.trim?.closed).toBe(false)
      const result = builder.body(2)!
      const pieces = kernel.trimComponents(result)
      try {
        expect(pieces).toHaveLength(2)
        expect(kernel.faceCount(result)).toBe(2)
        expect(kernel.oddEdges(result).counts.free).toBe(8)
        expect(kernel.surfaceArea(result)).toBeCloseTo(24,8)
        expect(kernel.isValid(result)).toBe(true)
      } finally { kernel.release(...pieces) }
    } finally { builder.dispose(); kernel.release(faceOne,faceTwo) }
  })
})

describe('automatic Trim with an isolated surviving fitted face', () => {
  it('removes internal split edges only when all retained pieces cover the same whole fitted face', async () => {
    const k = await kernelPromise
    const builder = new Builder(k)
    const top = gridScan(25, (u, v) => [40 * u - 20, 40 * v - 20, 0])
    const positions = [...top.positions]
    const indices = [...top.indices]
    const wallPoints: number[] = []
    // Only the four corners of the crossing wall were scanned. Its fit extends
    // across the deck but neither of its two halves meets the scan overlap.
    for (const y of [-23, 21]) for (const z of [-12, 10]) {
      const corner = gridScan(6, (u, v) => [0, y + 2 * u, z + 2 * v], positions.length / 3)
      positions.push(...corner.positions)
      indices.push(...corner.indices)
      wallPoints.push(...corner.region)
    }
    const vertices = Float32Array.from(positions)
    builder.setScan(new NominalSurface(vertices, Uint32Array.from(indices)), vertices)
    const fit = { net: { u: 5, v: 5 }, degree: 3, expandPct: 0, smoothness: 0.01 }
    const inputs: Feature[] = [
      { id: 1, kind: 'surface', name: 'Scanned deck', region: Uint32Array.from(top.region), fit, visible: true },
      { id: 2, kind: 'surface', name: 'Crossing wall', region: Uint32Array.from(wallPoints), fit, visible: true },
    ]
    const trim: Feature = { id: 3, kind: 'trim', name: 'Deck', singleOpenPath: true, tools: [{ kind: 'body', id: 1 }, { kind: 'body', id: 2 }], tolerance: 0.25, overlap: 0.6, visible: true }
    const first = await build(builder, inputs)
    expect(first.results.every(r => r.status === 'ok')).toBe(true)
    const original = builder.body(1)!
    const area = k.surfaceArea(original), edges = k.oddEdges(original).counts.free
    const result = await build(builder, [...inputs, trim]);const row = result.results.find(r => r.id === trim.id)
    expect(row?.status, row?.message).toBe('ok')
    expect(row?.trim).toMatchObject({ faces: 4, kept: 2, closed: false })
    const kept = builder.body(3)!
    expect(k.surfaceArea(kept)).toBeCloseTo(area, 5)
    expect(k.faceCount(kept)).toBe(1)
    expect(k.oddEdges(kept).counts.free).toBe(edges)
    builder.dispose()
  })
})
