// SPDX-License-Identifier: AGPL-3.0-only
// 1.4.0: Delete faces on a surface body takes the faces off and leaves the
// rest: a patch out of a sheet. On a solid the faces round the gap run on to
// close it; a surface has nothing to close. Before, the build refused every
// Delete faces on a sheet ("This operation requires a solid").
import { describe, expect, it } from 'vitest'
import { Builder, type FaceInfo } from '../core/build'
import { stepFileKey, type Feature } from '../core/features'
import { ReKernel } from '../core/kernel'
import { build } from './reKit'

const kernelPromise = ReKernel.load()

/** A tube of four flat faces, 20 × 30 × 10, open at both ends, brought in
 *  as an imported surface body (feature 7, body 7). */
async function tube(builder: Builder, k: ReKernel): Promise<Feature[]> {
  const corners: [number, number, number][] = [[0, 0, 0], [20, 0, 0], [20, 30, 0], [0, 30, 0]]
  const sheet = k.sheet(corners.map((a, i) => ({ kind: 'line' as const, a, b: corners[(i + 1) % 4] })), [0, 0, 1], 0, 10)
  const text = k.exportStep([sheet])
  k.release(sheet)
  const key = stepFileKey(text)
  builder.addStepFiles([[key, text]])
  return [{ id: 7, kind: 'import', name: 'Import 1', file: { key, name: 'tube.stp', size: text.length }, visible: true }]
}

const deleting = (body: number, faces: readonly FaceInfo[]): Feature => ({ id: 9, kind: 'deleteFace', name: 'Delete face 1', body, faces: faces.map((f) => f.fingerprint), visible: true })
const area = (faces: readonly FaceInfo[]) => faces.reduce((n, f) => n + f.fingerprint.area, 0)

describe('Delete faces on a surface body', () => {
  it('takes one wall off a tube and leaves the other three, one surface still', async () => {
    const k = await kernelPromise
    const builder = new Builder(k)
    const base = await tube(builder, k)
    const whole = (await build(builder, base)).bodies[0]
    expect([whole.surface === true, whole.faces]).toEqual([true, 4])
    expect(area(whole.topology.faces)).toBeCloseTo(2 * (20 + 30) * 10, 6)
    // The wall at y = 0: 20 × 10.
    const wall = whole.topology.faces.find((f) => Math.abs(f.fingerprint.centroid[1]) < 1e-6)!
    const out = await build(builder, [...base, deleting(whole.id, [wall])])
    expect(out.results.at(-1)?.status, out.results.at(-1)?.message).toBe('ok')
    expect(out.bodies).toHaveLength(1)
    const left = out.bodies[0]
    expect([left.surface === true, left.closed, left.faces]).toEqual([true, false, 3])
    expect(area(left.topology.faces)).toBeCloseTo(2 * (20 + 30) * 10 - 20 * 10, 6)
    expect(left.topology.faces.some((f) => Math.abs(f.fingerprint.centroid[1]) < 1e-6)).toBe(false)
    builder.dispose()
  })

  it('takes two opposite walls off and says the surface is left in two pieces', async () => {
    const k = await kernelPromise
    const builder = new Builder(k)
    const base = await tube(builder, k)
    const whole = (await build(builder, base)).bodies[0]
    const ends = whole.topology.faces.filter((f) => Math.abs(f.fingerprint.centroid[1]) < 1e-6 || Math.abs(f.fingerprint.centroid[1] - 30) < 1e-6)
    expect(ends).toHaveLength(2)
    const out = await build(builder, [...base, deleting(whole.id, ends)])
    const step = out.results.at(-1)!
    expect(step.status, step.message).toBe('ok')
    expect(JSON.stringify(step)).toMatch(/2 pieces apart/)
    expect(out.bodies.reduce((n, b) => n + b.faces, 0)).toBe(2)
    expect(out.bodies.reduce((n, b) => n + area(b.topology.faces), 0)).toBeCloseTo(2 * 30 * 10, 6)
    builder.dispose()
  })

  it('refuses to take every face, and names the way out', async () => {
    const k = await kernelPromise
    const builder = new Builder(k)
    const base = await tube(builder, k)
    const whole = (await build(builder, base)).bodies[0]
    const out = await build(builder, [...base, deleting(whole.id, whole.topology.faces)])
    const step = out.results.at(-1)!
    expect(step.status).toBe('failed')
    expect(step.message).toMatch(/all the faces Import 1 has: delete the body itself/)
    // The body is as it was.
    expect(out.bodies[0].faces).toBe(4)
    builder.dispose()
  })

  it('still heals a solid over: a tube is not a block', async () => {
    const k = await kernelPromise
    const builder = new Builder(k)
    const box = k.box([0, 0, 0], [10, 10, 10])
    const text = k.exportStep([box])
    k.release(box)
    const key = stepFileKey(text)
    builder.addStepFiles([[key, text]])
    const base: Feature[] = [{ id: 7, kind: 'import', name: 'Import 1', file: { key, name: 'box.stp', size: text.length }, visible: true }]
    const solid = (await build(builder, base)).bodies[0]
    expect([solid.surface === true, solid.closed]).toEqual([false, true])
    // One face of a block cannot be run over by its neighbours: refused as before.
    const out = await build(builder, [...base, deleting(solid.id, [solid.topology.faces[0]])])
    expect(out.results.at(-1)?.status).toBe('failed')
    expect(out.results.at(-1)?.message).toMatch(/could not be taken off|cannot be run on/)
    builder.dispose()
  })
})
