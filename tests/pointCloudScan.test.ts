// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest'
import { parseASC } from '../src/core/parsers/asc'
import { parsePLY } from '../src/core/parsers/ply'
import { buildMeshGraph } from '../src/core/geometry/buildGraph'
import { scanRender } from '../src/core/geometry/crease'
import { isModelFile, isReferenceFile } from '../src/core/formats'

const bytes = (text: string) => new TextEncoder().encode(text).buffer as ArrayBuffer
const xyz = 'element vertex 2\nproperty float x\nproperty float y\nproperty float z\n'
const header = (format: string, extra = '') => `ply\nformat ${format} 1.0\n${xyz}${extra}end_header\n`
const coords = [-7, 2, 14.5, 9.25, -2, 5]

describe('point cloud scan input', () => {
  it('reads ASC coordinates in order and preserves a zero-face graph and render layout', () => {
    const scan = parseASC(bytes(' # sample\r\n-7\t2  14.5\r\n9.25 -2 5\n'))
    const graph = buildMeshGraph(scan)
    expect(Array.from(graph.positions)).toEqual(coords)
    expect(graph.vertexCount).toBe(2)
    expect(graph.triangleCount).toBe(0)
    expect(graph.adjList).toHaveLength(0)
    expect(graph.bboxDiag).toBeGreaterThan(18)
    const render = scanRender(graph, {mode: 'auto', angleDeg: 40})
    expect(Array.from(render.positions)).toEqual(coords)
    expect(render.indices).toHaveLength(0)
    expect(render.copyOf).toHaveLength(0)
    expect(isModelFile('Scan.ASC')).toBe(true)
    expect(isReferenceFile('Scan.ASC')).toBe(false)
  })

  it('rejects malformed ASC samples without partially loading the scan', () => {
    for (const bad of ['\n# empty', '1 2', '1 2 xyz', '1 2 Infinity', ''].map(bytes)) {
      expect(() => parseASC(bad)).toThrow()
    }
  })

  it('accepts vertex-only ASCII PLY as a scan and requires faces for reference PLY', () => {
    const file = bytes(header('ascii')+'-7 2 14.5\n9.25 -2 5\n')
    expect(Array.from(buildMeshGraph(parsePLY(file, undefined, true)).positions)).toEqual(coords)
    expect(() => parsePLY(file)).toThrow(/faces/)
    const emptyFaces = bytes(header('ascii','element face 0\nproperty list uchar int vertex_indices\n')+'-7 2 14.5\n9.25 -2 5\n')
    expect(parsePLY(emptyFaces,undefined,true).kind).toBe('points')
  })

  it.each([true, false])('reads the correct byte order in a binary point PLY, little-endian=%s', little => {
    const head = new Uint8Array(bytes(header(little ? 'binary_little_endian' : 'binary_big_endian')))
    const file = new Uint8Array(head.length + 4 * coords.length)
    file.set(head)
    const view = new DataView(file.buffer)
    coords.forEach((v,i) => view.setFloat32(head.length + 4*i, v, little))
    expect(Array.from(buildMeshGraph(parsePLY(file.buffer,undefined,true)).positions)).toEqual(coords)
  })

  it('keeps malformed meshes distinct from intentionally unmeshed samples', () => {
    const badFace = bytes(header('ascii','element face 1\nproperty list uchar int vertex_indices\n')+'1 2 3\n4 5 6\n3 0 0 1\n')
    expect(() => buildMeshGraph(parsePLY(badFace, undefined, true))).toThrow(/triangles/)
  })
})
