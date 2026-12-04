// SPDX-License-Identifier: AGPL-3.0-only
// A mesh out of the tool in the format asked for: a binary STL (exportStl),
// which every program reads but which says nothing of its units, or a 3MF
// (export3mf), which says millimetres and keeps a part's colours and its
// parts apart. Because an STL cannot say its unit, it comes two ways: in
// millimetres, as everything here is held, or in inches — the same mesh
// with every vertex divided by 25.4 — for a program that reads an STL as
// inches. A PLY or an OBJ (exportPlyObj) keeps the mesh indexed, and the
// PLY its colours: the two forms QUICKSURFACE's Export Scan Data writes
// beside the STL.

import { build3mf, weldExact, type MeshPart } from './export3mf'
import { buildMeshObj, buildMeshPly } from './exportPlyObj'
import { buildBinaryStl } from './exportStl'
import { rigidApplyToPoints, type Rigid } from './deviation/rigid'
import { MM_PER_INCH } from './units'

/** What a mesh is written as. 'stl-in' is an STL in inches; the others
 *  are in millimetres. */
export type MeshFormat = 'stl' | 'stl-in' | '3mf' | 'ply' | 'obj'

/** The formats the agent's commands take: the two in millimetres, which is
 *  what every command answers in. */
export const MESH_FORMATS: readonly MeshFormat[] = ['stl', '3mf']

/** Every format the export button offers. */
export const MESH_EXPORT_FORMATS: readonly MeshFormat[] = ['stl', 'stl-in', 'ply', 'obj', '3mf']

export const MESH_FORMAT_LABEL: Record<MeshFormat, string> = { stl: 'STL', 'stl-in': 'STL in inches', '3mf': '3MF', ply: 'PLY', obj: 'OBJ' }

export interface MeshFile {
  bytes: Uint8Array
  mimeType: string
  /** The file name's ending, without the dot. */
  extension: 'stl' | '3mf' | 'ply' | 'obj'
  triangles: number
}

/** A part with each vertex once. The arrays a scan is drawn from carry a
 *  second copy of a vertex on each sharp edge (so the two sides shade
 *  apart), and a mesh read from an STL repeats a vertex for every corner:
 *  written as they are, an indexed file would hold the mesh cut open along
 *  those edges. Colours follow the vertex kept. */
function once(part: MeshPart): MeshPart {
  const welded = weldExact(part.positions, part.indices ?? null)
  if (welded.vertices.length === part.positions.length && part.indices && welded.triangles.length === part.indices.length) return part
  let colors: Uint8Array | null = null
  if (part.colors && part.colors.length >= part.positions.length) {
    colors = new Uint8Array(welded.first.length * 3)
    for (let v = 0; v < welded.first.length; v++) {
      colors[v * 3] = part.colors[welded.first[v] * 3]
      colors[v * 3 + 1] = part.colors[welded.first[v] * 3 + 1]
      colors[v * 3 + 2] = part.colors[welded.first[v] * 3 + 2]
    }
  }
  return { ...part, positions: welded.vertices, indices: welded.triangles, colors }
}

/** The parts in one file. An STL has no parts: theirs are written one after
 *  another, as one mesh, and their colours are dropped. `transform` is
 *  applied on the way out; `title` is the STL's header, the 3MF's title.
 *  Null with no triangle to write. */
export function buildMeshFile(format: MeshFormat, parts: readonly MeshPart[], transform: Rigid | null, title: string): MeshFile | null {
  if (format === '3mf') {
    const built = build3mf(parts, transform, title)
    return built && { bytes: built.bytes, mimeType: 'model/3mf', extension: '3mf', triangles: built.triangles }
  }
  const one = parts.length === 1 ? parts[0] : mergeParts(parts)
  const triangles = Math.floor((one.indices ? one.indices.length : one.positions.length / 3) / 3)
  if (triangles === 0) return null
  if (format === 'ply') return { bytes: new Uint8Array(buildMeshPly(once(one), transform, title)), mimeType: 'application/octet-stream', extension: 'ply', triangles }
  if (format === 'obj') return { bytes: new TextEncoder().encode(buildMeshObj(parts.map(once), transform, title)), mimeType: 'model/obj', extension: 'obj', triangles }
  // In inches the pose is applied first, in the millimetres it is given in,
  // and the result divided down: scaled first, the move would be 25.4 times
  // too long.
  let positions = one.positions
  let pose = transform
  if (format === 'stl-in') {
    positions = new Float32Array(one.positions)
    if (transform) rigidApplyToPoints(transform, positions)
    for (let i = 0; i < positions.length; i++) positions[i] /= MM_PER_INCH
    pose = null
  }
  return {
    bytes: new Uint8Array(buildBinaryStl(positions, one.indices, pose, title)),
    mimeType: 'model/stl',
    extension: 'stl',
    triangles,
  }
}

/** Several parts as one indexed mesh. */
function mergeParts(parts: readonly MeshPart[]): MeshPart {
  const vertexCount = parts.reduce((n, p) => n + p.positions.length / 3, 0)
  const cornerCount = parts.reduce((n, p) => n + (p.indices ? p.indices.length : p.positions.length / 3), 0)
  const positions = new Float32Array(vertexCount * 3)
  const indices = new Uint32Array(cornerCount)
  let v = 0
  let c = 0
  for (const p of parts) {
    positions.set(p.positions, v * 3)
    const corners = p.indices ? p.indices.length : p.positions.length / 3
    for (let i = 0; i < corners; i++) indices[c + i] = v + (p.indices ? p.indices[i] : i)
    v += p.positions.length / 3
    c += corners
  }
  return { name: 'merged', positions, indices }
}
