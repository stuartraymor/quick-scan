// SPDX-License-Identifier: AGPL-3.0-only
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { BoxGeometry, CylinderGeometry, LatheGeometry, PlaneGeometry, SphereGeometry, TorusGeometry, Vector2, type BufferGeometry } from 'three'
import { buildMeshGraph } from '../src/core/geometry/buildGraph'
import { buildTriangleGraph } from '../src/core/geometry/wand'
import { segmentPlanes } from '../src/core/fit/segment'
import { parse3MF } from '../src/core/parsers/threemf'
import { parseSTL } from '../src/core/parsers/stl'
import { weldIds } from '../src/core/geometry/weld'
import { DEFAULT_REGION_OPTIONS, RegionClassifier, type RegionKind, type RegionOptions, type RegionPatch } from '../src/core/referenceRegions'
import type { MeshGraph } from '../src/core/types'

const defaults = DEFAULT_REGION_OPTIONS
const fine = { ...defaults, sensitivity: 10 }

function meshOf(...parts: BufferGeometry[]): MeshGraph {
  const positions: number[] = []
  const indices: number[] = []
  for (const part of parts) {
    const pos = part.getAttribute('position')
    const start = positions.length / 3
    // Round trigonometric pole and seam coordinates like a CAD export.
    for (const value of pos.array) positions.push(Math.round(value * 1e6) / 1e6)
    const index = part.getIndex()
    for (let i = 0; i < (index?.count ?? pos.count); i++) indices.push(start + (index?.getX(i) ?? i))
  }
  const merged = buildMeshGraph({ kind: 'indexed', positions: Float32Array.from(positions), indices: Uint32Array.from(indices), keepWinding: true })
  expect(merged.triangleCount).toBe(indices.length / 3)
  return merged
}

function partition(patches: RegionPatch[], mesh: MeshGraph, scope?: Uint32Array) {
  const seen = new Uint8Array(mesh.triangleCount)
  let duplicates = 0
  for (const patch of patches) {
    expect(patch.faces.length).toBeGreaterThan(0)
    for (const face of patch.faces) {
      if (face >= seen.length || seen[face]) duplicates++
      seen[face] = 1
    }
  }
  expect(duplicates).toBe(0)
  expect(seen.reduce((sum, face) => sum + face, 0)).toBe(scope?.length ?? mesh.triangleCount)
  if (scope) expect(scope.every(face => seen[face] === 1)).toBe(true)
}

function allFaces(mesh: MeshGraph): Uint32Array {
  return Uint32Array.from({ length: mesh.triangleCount }, (_, face) => face)
}

function range(start: number, end: number): Uint32Array {
  return Uint32Array.from({ length: end - start }, (_, i) => start + i)
}

// Report fragmentation and accidental spill across a boundary independently.
function surface(patches: RegionPatch[], expected: Uint32Array, kind: RegionKind, coverage = 1, purity = 1, note: string = kind) {
  const truth = new Set(expected)
  let best = 0
  let size = 0
  for (const patch of patches) {
    if (patch.kind !== kind) continue
    let matches = 0
    for (const face of patch.faces) if (truth.has(face)) matches++
    if (matches > best) {
      best = matches
      size = patch.faces.length
    }
  }
  const actual = patches.slice(0, 12).map(patch => [patch.kind, patch.faces.length])
  const details = note + ' ' + JSON.stringify({ best, expected: expected.length, size, actual })
  expect(best / expected.length, details + ' coverage').toBeGreaterThanOrEqual(coverage)
  expect(best / size, details + ' purity').toBeGreaterThanOrEqual(purity)
}

function verifyGroups(geometry: BufferGeometry, kinds: RegionKind[], options = defaults) {
  const mesh = meshOf(geometry)
  const patches = new RegionClassifier(mesh).segment(options)
  partition(patches, mesh)
  expect(geometry.groups.length).toBe(kinds.length)
  for (const [i, group] of geometry.groups.entries()) {
    surface(patches, range(group.start / 3, (group.start + group.count) / 3), kinds[i])
  }
  return patches
}

function verifyProfile(points: Vector2[], kinds: RegionKind[], segments: number, options = defaults, coverage = 1, purity = 1) {
  const mesh = meshOf(new LatheGeometry(points, segments))
  const patches = new RegionClassifier(mesh).segment(options)
  partition(patches, mesh)
  for (const [i, kind] of kinds.entries()) {
    const faces = Uint32Array.from({ length: segments * 2 }, (_, at) => 2 * (Math.floor(at / 2) * kinds.length + i) + at % 2)
    surface(patches, faces, kind, coverage, purity, kind + ' surface ' + (i + 1))
  }
  return patches
}

function noisySide(geometry: BufferGeometry, amplitude: number) {
  const position = geometry.getAttribute('position')
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i)
    position.setXYZ(i, x + amplitude * Math.sin(8.17 * x + 3.67 * y + 5.21 * z),
      y + amplitude * Math.sin(4.41 * x - 7.19 * y + 6.13 * z),
      z + amplitude * Math.sin(6.11 * x + 5.37 * y - 3.47 * z))
  }
  return geometry
}

const singleSurfaces: { name: string; make: () => BufferGeometry; kind: RegionKind; options?: RegionOptions; profile?: 'Arc' | 'Curve' }[] = [
  { name: 'a two-triangle plate', make: () => new PlaneGeometry(80, 22), kind: 'Plane' },
  { name: 'a long narrow ground face', make: () => new PlaneGeometry(190, 0.9, 80, 4).rotateY(0.6), kind: 'Plane' },
  { name: 'a finely tessellated tube', make: () => new CylinderGeometry(12, 12, 40, 80, 24, true), kind: 'Cylinder', options: fine },
  { name: 'a 12-sided cylinder export at high sensitivity', make: () => new CylinderGeometry(10, 10, 25, 12, 4, true), kind: 'Cylinder', options: fine },
  { name: 'a 16-sided cylinder export at high sensitivity', make: () => new CylinderGeometry(10, 10, 25, 16, 4, true), kind: 'Cylinder', options: fine },
  { name: 'a 45-degree open cylindrical wall', make: () => new CylinderGeometry(30, 30, 28, 20, 8, true, 0, Math.PI / 4), kind: 'Cylinder', profile: 'Arc' },
  { name: 'a 15-degree shallow cylindrical wall', make: () => new CylinderGeometry(70, 70, 50, 14, 8, true, 0, Math.PI / 12), kind: 'Cylinder' },
  { name: 'a rotated tapered wall', make: () => new CylinderGeometry(6, 13, 35, 48, 9, true).rotateZ(0.8), kind: 'Cone' },
  { name: 'a coarse sphere at high sensitivity', make: () => new SphereGeometry(11, 16, 10), kind: 'Sphere', options: fine },
  { name: 'a spherical dome', make: () => new SphereGeometry(18, 64, 22, 0, Math.PI * 2, 0, Math.PI / 2), kind: 'Sphere' },
  { name: 'a complete toroidal ring', make: () => new TorusGeometry(25, 5, 28, 80), kind: 'Torus' },
  { name: 'a toroidal elbow', make: () => new TorusGeometry(18, 3, 32, 64, Math.PI * 0.65), kind: 'Torus', profile: 'Arc' },
  { name: 'an oval extrusion without circular geometry', make: () => new CylinderGeometry(15, 15, 30, 96, 10, true).scale(1, 1, 0.55), kind: 'Freeform', profile: 'Curve' },
  { name: 'a lightly noisy cylindrical scan', make: () => noisySide(new CylinderGeometry(15, 15, 44, 80, 18, true), 0.016), kind: 'Cylinder' },
]

describe('Auto Region surface completeness', () => {
  for (const { name, make, kind, options, profile } of singleSurfaces) {
    it('keeps ' + name + ' in one region', () => {
      const mesh = meshOf(make())
      const patches = new RegionClassifier(mesh).segment(options ?? defaults)
      partition(patches, mesh)
      surface(patches, allFaces(mesh), kind)
      expect(patches).toHaveLength(1)
      if (profile) expect(patches[0].profile).toBe(profile)
    })
  }

  it('keeps the six faces of a rotated block distinct and complete', () => {
    expect(verifyGroups(new BoxGeometry(60, 31, 11, 12, 8, 5).rotateY(-0.7).rotateZ(0.4), Array(6).fill('Plane'), fine)).toHaveLength(6)
  })

  it('keeps both caps and the full wall of a low-polygon cylinder', () => {
    const patches = verifyGroups(new CylinderGeometry(10, 10, 40, 12, 5), ['Cylinder', 'Plane', 'Plane'], fine)
    expect(patches).toHaveLength(3)
  })

  it('keeps a short chain of sharp planar facets distinct', () => {
    const mesh = meshOf(new CylinderGeometry(10, 10, 40, 3, 5, true, 0, Math.PI / 2))
    const patches = new RegionClassifier(mesh).segment(fine)
    partition(patches, mesh)
    expect(patches.map(patch => patch.kind)).toEqual(['Plane', 'Plane', 'Plane'])
  })

  it('keeps both caps and the frustum wall of a tapered boss', () => {
    const patches = verifyGroups(new CylinderGeometry(11, 19, 22, 48, 8), ['Cone', 'Plane', 'Plane'])
    expect(patches).toHaveLength(3)
  })

  it('recovers the outside, both rims and the entire through bore', () => {
    const points = [[13, -10], [13, 10], [7, 10], [7, -10], [13, -10]].map(([r, y]) => new Vector2(r, y))
    expect(verifyProfile(points, ['Cylinder', 'Plane', 'Cylinder', 'Plane'], 72)).toHaveLength(4)
  })

  it('keeps the complete coaxial stages and shoulder of a stepped shaft', () => {
    const points = [[16, -35], [16, 0], [8, 0], [8, 25]].map(([r, y]) => new Vector2(r, y))
    expect(verifyProfile(points, ['Cylinder', 'Plane', 'Cylinder'], 64)).toHaveLength(3)
  })

  it('identifies a narrow bore inside a thick flange at high sensitivity', () => {
    const points = [[40, -5], [40, 5], [1.2, 5], [1.2, -5], [40, -5]].map(([r, y]) => new Vector2(r, y))
    expect(verifyProfile(points, ['Cylinder', 'Plane', 'Cylinder', 'Plane'], 64, fine)).toHaveLength(4)
  })

  it('keeps a real small detached cylinder classified on a large scan', () => {
    const main = new PlaneGeometry(420, 240, 30, 20)
    const small = new CylinderGeometry(0.45, 0.45, 4, 40, 6, true).translate(0, 15, 4)
    const mesh = meshOf(main, small)
    const patches = new RegionClassifier(mesh).segment(defaults)
    partition(patches, mesh)
    surface(patches, range(main.index!.count / 3, mesh.triangleCount), 'Cylinder')
    expect(patches).toHaveLength(2)
  })

  it('separates two disconnected coplanar plates from a third parallel one', () => {
    const plates = [new PlaneGeometry(12, 10, 8, 8), new PlaneGeometry(12, 10, 8, 8).translate(20, 0, 0),
      new PlaneGeometry(12, 10, 8, 8).translate(0, 0, 0.2)]
    const mesh = meshOf(...plates)
    const patches = new RegionClassifier(mesh).segment(defaults)
    partition(patches, mesh)
    for (let i = 0; i < 3; i++) surface(patches, range(i * 128, (i + 1) * 128), 'Plane')
    expect(patches).toHaveLength(3)
  })

  it('does not cut a flat surface on an exporter seam', () => {
    const first = new PlaneGeometry(10, 12, 10, 9).translate(-5, 0, 0)
    const second = new PlaneGeometry(10, 12, 10, 9).translate(5, 0, 0)
    const mesh = meshOf(first, second)
    const patches = new RegionClassifier(mesh).segment(defaults)
    partition(patches, mesh)
    surface(patches, allFaces(mesh), 'Plane')
  })

  it('keeps shallow, wide bevels distinct at a sharp transition', () => {
    const points = [[22, -18], [22, 0], [15, 7], [15, 25]].map(([r, y]) => new Vector2(r, y))
    expect(verifyProfile(points, ['Cylinder', 'Cone', 'Cylinder'], 72, fine)).toHaveLength(3)
  })

  it('does not clip the cylindrical barrel at a tangent dome transition', () => {
    const points = [-24, -18, -12, -6, 0].map(y => new Vector2(10, y))
    for (let i = 1; i <= 12; i++) points.push(new Vector2(10 * Math.cos(i * Math.PI / 25), 10 * Math.sin(i * Math.PI / 25)))
    const kinds: RegionKind[] = [...Array(4).fill('Cylinder'), ...Array(12).fill('Sphere')]
    const segments = 64
    const mesh = meshOf(new LatheGeometry(points, segments))
    const patches = new RegionClassifier(mesh).segment(defaults)
    partition(patches, mesh)
    const barrel = allFaces(mesh).filter(face => Math.floor(face / 2) % kinds.length < 4)
    const dome = allFaces(mesh).filter(face => Math.floor(face / 2) % kinds.length >= 4)
    surface(patches, barrel, 'Cylinder', 0.98, 0.93)
    surface(patches, dome, 'Sphere', 0.95, 0.99)
  })

  it('produces the same membership when the same mesh is regenerated after using other settings', () => {
    const mesh = meshOf(noisySide(new BoxGeometry(40, 26, 16, 50, 36, 24), 0.07))
    const classifier = new RegionClassifier(mesh)
    const first = classifier.segment(defaults)
    classifier.segment({ sensitivity: 10, roughness: 8 })
    const regenerated = classifier.segment(defaults)
    expect(regenerated).toEqual(first)
    partition(regenerated, mesh)
  })

  it('regenerates a scoped surface without pulling in neighboring triangles', () => {
    const cylinder = new CylinderGeometry(10, 10, 28, 64, 10)
    const mesh = meshOf(cylinder)
    const side = cylinder.groups[0]
    const selected = range(side.start / 3, (side.start + side.count) / 3)
    const patches = new RegionClassifier(mesh).segment(fine, selected)
    partition(patches, mesh, selected)
    surface(patches, selected, 'Cylinder')
  })

  it('recovers all six full datum faces from the bundled STL', () => {
    const bytes = Uint8Array.from(readFileSync(new URL('../public/samples/datum-block.stl', import.meta.url)))
    const mesh = buildMeshGraph(parseSTL(bytes.buffer))
    const patches = new RegionClassifier(mesh).segment(defaults)
    partition(patches, mesh)
    expect(patches).toHaveLength(6)
    for (let axis = 0; axis < 3; axis++) {
      const coordinates = mesh.positions.filter((_, i) => i % 3 === axis)
      for (const boundary of [Math.min(...coordinates), Math.max(...coordinates)]) {
        const faces = allFaces(mesh).filter(face => [0, 1, 2].every(corner => mesh.positions[mesh.indices[3 * face + corner] * 3 + axis] === boundary))
        surface(patches, faces, 'Plane')
      }
    }
  })

  it('keeps the major flat faces of the real bracket in distinct, nearly complete Plane regions', () => {
    const bytes = Uint8Array.from(readFileSync(new URL('../public/samples/fridgeBracket_01-reduced.3mf', import.meta.url)))
    const mesh = buildMeshGraph(parse3MF(bytes.buffer))
    const patches = new RegionClassifier(mesh).segment(defaults)
    partition(patches, mesh)
    // Measure flat interiors with the separate vertex-based plane analysis.
    // Two reference vertices are enough to count a triangle at an edge.
    const reference = segmentPlanes(mesh, { minArea: 14, maxRms: 0.06, maxDeg: 20 })
    const flatFaces = reference.regions.flatMap((plane, index) => !plane.curved && plane.area >= 60 ? [index] : [])
    expect(flatFaces).toHaveLength(18)
    const owner = new Uint16Array(mesh.triangleCount)
    for (const [index, patch] of patches.entries()) for (const face of patch.faces) owner[face] = index
    const planes = new Set<number>()
    for (const index of flatFaces) {
      const inside = new Uint8Array(mesh.vertexCount)
      for (const vertex of reference.vertices.subarray(reference.offsets[index], reference.offsets[index + 1])) inside[vertex] = 1
      const counts = new Uint32Array(patches.length)
      for (let face = 0; face < mesh.triangleCount; face++) {
        const at = face * 3
        if (inside[mesh.indices[at]] + inside[mesh.indices[at + 1]] + inside[mesh.indices[at + 2]] >= 2) counts[owner[face]]++
      }
      const best = counts.indexOf(Math.max(...counts))
      const total = counts.reduce((a, b) => a + b, 0)
      expect(patches[best].kind, 'bracket flat face ' + index).toBe('Plane')
      expect(counts[best] / total, 'bracket flat face ' + index).toBeGreaterThanOrEqual(0.98)
      planes.add(best)
    }
    expect(planes.size).toBe(flatFaces.length)
    expect(patches.length).toBeLessThanOrEqual(36)
    // The major machined faces should be connected on the original scan.
    const { id } = weldIds(mesh.positions)
    const { next } = buildTriangleGraph(mesh.indices, mesh.positions, v => id[v])
    for (const patch of patches.filter(patch => patch.kind === 'Plane' && patch.faces.length > 5000)) {
      const unseen = new Set(patch.faces)
      const queue = [patch.faces[0]]
      unseen.delete(queue[0])
      for (let i = 0; i < queue.length; i++) for (let edge = 0; edge < 3; edge++) {
        const neighbor = next[queue[i] * 3 + edge]
        if (unseen.delete(neighbor)) queue.push(neighbor)
      }
      expect(queue.length / patch.faces.length).toBeGreaterThan(0.99)
    }
  })
})
