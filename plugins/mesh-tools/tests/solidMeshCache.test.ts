// SPDX-License-Identifier: AGPL-3.0-only
// 1.3.91, from the application audit: the Mesh Tools Boolean/Trim keep each
// solid on offer meshed, so drawing it and cutting with it do not mesh it
// again. That cache only ever grew: a deleted body's or element's mesh stayed
// for the session. A solid no longer on offer is now let go when the next one
// is meshed, and one still on offer is not meshed twice.
import { afterEach, describe, expect, it } from 'vitest'
import { offerSolids, type OfferedSolid } from '../../../src/app/solids'
import { createMeshToolsSession } from '../app/meshToolsSession'

const solid = (key: string, version = 1, meshed: string[] = []): OfferedSolid => ({
  key,
  name: key,
  source: 'test',
  version,
  mesh: async () => {
    meshed.push(`${key}@${version}`)
    return { positions: new Float32Array(9), indices: new Uint32Array([0, 1, 2]) }
  },
})

const session = () =>
  createMeshToolsSession({
    clientRef: { current: null },
    sceneRef: { current: null },
    sources: { current: null },
    imports: null as never,
    swapScan: async () => {},
    remapScan: () => {},
    remeasureScan: () => {},
  } as never)

afterEach(() => offerSolids('test', []))

describe('the Mesh Tools solid cache', () => {
  it('meshes a solid once for each shape it has', async () => {
    const meshed: string[] = []
    const s = session()
    const a = solid('a', 1, meshed)
    offerSolids('test', [a])
    const first = await s.meshOfSolid(a)
    expect(await s.meshOfSolid(a)).toBe(first)
    const changed = solid('a', 2, meshed)
    offerSolids('test', [changed])
    await s.meshOfSolid(changed)
    expect(meshed).toEqual(['a@1', 'a@2'])
    expect(s.keptSolidMeshes()).toEqual(['a'])
  })

  it('lets go of a solid no longer on offer, and keeps those still offered', async () => {
    const meshed: string[] = []
    const s = session()
    const [a, b, c] = [solid('a', 1, meshed), solid('b', 1, meshed), solid('c', 1, meshed)]
    offerSolids('test', [a, b])
    await s.meshOfSolid(a)
    await s.meshOfSolid(b)
    expect(s.keptSolidMeshes().sort()).toEqual(['a', 'b'])
    // b's body is deleted; c is made.
    offerSolids('test', [a, c])
    await s.meshOfSolid(c)
    expect(s.keptSolidMeshes().sort()).toEqual(['a', 'c'])
    await s.meshOfSolid(a)
    expect(meshed).toEqual(['a@1', 'b@1', 'c@1'])
  })
})
