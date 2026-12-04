// SPDX-License-Identifier: AGPL-3.0-only
// A triangle mesh as a PLY or an OBJ — the two forms QUICKSURFACE's Export
// Scan Data offers beside the STL. Both keep the mesh indexed (a vertex is
// written once, however many triangles share it), where an STL repeats it
// for every corner: the file reads back with the vertex count it was
// written with.
//
//   * PLY, binary little-endian: xyz per vertex as float32 — and red green
//     blue where the mesh has colours — then a list of three int32 per
//     face. The header carries the comment by which this tool knows the
//     winding is settled (parsers/ply PLY_KEEP_WINDING).
//   * OBJ, text: `v x y z` and `f a b c`, one-based, nine significant
//     digits — what a float32 needs to read back as itself.
//
// Coordinates are millimetres, as everything here is held.

import { rigidApplyToPoints, type Rigid } from './deviation/rigid'
import type { MeshPart } from './export3mf'
import { PLY_KEEP_WINDING } from './parsers/ply'

const ascii = (text: string) => text.replace(/[\r\n]+/g, ' ').replace(/[^\x20-\x7e]/g, '?').trim()

function posed(positions: Float32Array, transform: Rigid | null): Float32Array {
  if (!transform) return positions
  const xyz = new Float32Array(positions)
  rigidApplyToPoints(transform, xyz)
  return xyz
}

const cornerCount = (part: MeshPart) => (part.indices ? part.indices.length : part.positions.length / 3)

/** A binary PLY of one mesh. `colors` are three bytes a vertex. */
export function buildMeshPly(part: MeshPart, transform: Rigid | null, comment: string): ArrayBuffer {
  const xyz = posed(part.positions, transform)
  const vertices = Math.floor(xyz.length / 3)
  const triangles = Math.floor(cornerCount(part) / 3)
  const colors = part.colors && part.colors.length >= vertices * 3 ? part.colors : null
  const header =
    [
      'ply',
      'format binary_little_endian 1.0',
      `comment ${ascii(comment)}`,
      `comment ${PLY_KEEP_WINDING}`,
      `element vertex ${vertices}`,
      'property float x',
      'property float y',
      'property float z',
      ...(colors ? ['property uchar red', 'property uchar green', 'property uchar blue'] : []),
      `element face ${triangles}`,
      'property list uchar int vertex_indices',
      'end_header',
    ].join('\n') + '\n'
  const vertexBytes = 12 + (colors ? 3 : 0)
  const buffer = new ArrayBuffer(header.length + vertices * vertexBytes + triangles * 13)
  const bytes = new Uint8Array(buffer)
  const view = new DataView(buffer)
  for (let i = 0; i < header.length; i++) bytes[i] = header.charCodeAt(i)
  let at = header.length
  for (let v = 0; v < vertices; v++) {
    view.setFloat32(at, xyz[v * 3], true)
    view.setFloat32(at + 4, xyz[v * 3 + 1], true)
    view.setFloat32(at + 8, xyz[v * 3 + 2], true)
    at += 12
    if (colors) {
      bytes[at] = colors[v * 3]
      bytes[at + 1] = colors[v * 3 + 1]
      bytes[at + 2] = colors[v * 3 + 2]
      at += 3
    }
  }
  const index = part.indices
  for (let t = 0; t < triangles; t++) {
    bytes[at] = 3
    view.setInt32(at + 1, index ? index[t * 3] : t * 3, true)
    view.setInt32(at + 5, index ? index[t * 3 + 1] : t * 3 + 1, true)
    view.setInt32(at + 9, index ? index[t * 3 + 2] : t * 3 + 2, true)
    at += 13
  }
  return buffer
}

/** A float32 as the shortest text that reads back as the same float32. */
const real = (x: number) => String(+x.toPrecision(9))

/** An OBJ of the parts, each a group under its name where there are
 *  several. */
export function buildMeshObj(parts: readonly MeshPart[], transform: Rigid | null, comment: string): string {
  const out: string[] = [`# ${ascii(comment)}\n`, '# Units: millimetres\n']
  let base = 1
  const CHUNK = 20000
  for (const part of parts) {
    const xyz = posed(part.positions, transform)
    const vertices = Math.floor(xyz.length / 3)
    const triangles = Math.floor(cornerCount(part) / 3)
    if (parts.length > 1) out.push(`g ${ascii(part.name).replace(/\s+/g, '_') || 'part'}\n`)
    for (let from = 0; from < vertices; from += CHUNK) {
      let block = ''
      const to = Math.min(vertices, from + CHUNK)
      for (let v = from; v < to; v++) block += `v ${real(xyz[v * 3])} ${real(xyz[v * 3 + 1])} ${real(xyz[v * 3 + 2])}\n`
      out.push(block)
    }
    const index = part.indices
    for (let from = 0; from < triangles; from += CHUNK) {
      let block = ''
      const to = Math.min(triangles, from + CHUNK)
      for (let t = from; t < to; t++) {
        const a = (index ? index[t * 3] : t * 3) + base
        const b = (index ? index[t * 3 + 1] : t * 3 + 1) + base
        const c = (index ? index[t * 3 + 2] : t * 3 + 2) + base
        block += `f ${a} ${b} ${c}\n`
      }
      out.push(block)
    }
    base += vertices
  }
  return out.join('')
}
