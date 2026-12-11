// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest'
import { BoxGeometry, CylinderGeometry, LatheGeometry, SphereGeometry, TorusGeometry, Vector2, type BufferGeometry } from 'three'
import { buildMeshGraph } from '../src/core/geometry/buildGraph'
import { appendRegions, DEFAULT_REGION_OPTIONS, RegionClassifier } from '../src/core/referenceRegions'
import { packRegions, unpackRegions } from '../src/core/project/referenceRegions'

const options = DEFAULT_REGION_OPTIONS

function fromGeometry(geometry: BufferGeometry) {
  return buildMeshGraph({ kind: 'soup', positions: Float32Array.from(geometry.toNonIndexed().attributes.position.array) })
}

function fixture() {
  const cylinder = new CylinderGeometry(9, 9, 24, 32, 4).toNonIndexed()
  const sphere = new SphereGeometry(7, 32, 16).translate(24, 1, 0).toNonIndexed()
  const positions = Float32Array.from([...cylinder.attributes.position.array, ...sphere.attributes.position.array])
  return buildMeshGraph({ kind: 'soup', positions })
}

describe('Reference Regions', () => {
  it('assigns every triangle once and recognizes caps, cylindrical walls and a sphere', () => {
    const graph = fixture()
    const patches = new RegionClassifier(graph).segment(options)
    expect(patches.map(r => r.kind).sort()).toEqual(['Cylinder', 'Plane', 'Plane', 'Sphere'])
    expect(patches.flatMap(r => Array.from(r.faces)).sort((a, b) => a - b)).toEqual(Array.from({ length: graph.triangleCount }, (_, i) => i))
  })

  it('keeps six noisy planar sides as planes across the sensitivity range', () => {
    const geometry = new BoxGeometry(40, 26, 16, 50, 36, 24)
    const positions = Float32Array.from(geometry.attributes.position.array)
    for (let i = 0; i < positions.length; i += 3) {
      const x = positions[i], y = positions[i + 1], z = positions[i + 2]
      const wave = Math.sin(8.17 * x + 3.67 * y + 5.21 * z)
      positions[i] += 0.07 * wave
      positions[i + 1] += 0.07 * Math.sin(4.41 * x - 7.19 * y + 6.13 * z)
      positions[i + 2] += 0.07 * Math.sin(6.11 * x + 5.37 * y - 3.47 * z)
    }
    const graph = buildMeshGraph({ kind: 'indexed', positions, indices: Uint32Array.from(geometry.index!.array) })
    const classifier = new RegionClassifier(graph)
    for (const sensitivity of [1, 5, 10]) {
      const patches = classifier.segment({ sensitivity, roughness: 4 })
      expect(patches.map(p => p.kind), 'sensitivity ' + sensitivity).toEqual(Array(6).fill('Plane'))
      for (const side of geometry.groups) {
        const first = side.start / 3, end = first + side.count / 3
        const matching = patches.map(p => p.faces.filter(face => face >= first && face < end).length)
        expect(Math.max(...matching)).toBeGreaterThan((end - first) * 0.99)
      }
    }
  })

  it('automatically splits a grouped patch and classifies the pieces inside its scope', () => {
    const graph = fixture()
    const classifier = new RegionClassifier(graph)
    const candidates = classifier.segment(options)
    const byKind = candidates.filter(r => r.kind === 'Cylinder' || r.kind === 'Plane').slice(0, 2)
    const joined = Uint32Array.from(byKind.flatMap(r => Array.from(r.faces))).sort()
    expect(classifier.classify(joined, options).kind).toBe('Freeform')
    const parts = classifier.segment(options, joined)
    expect(parts.map(r => r.kind).sort()).toEqual(['Cylinder', 'Plane'])
    expect(Uint32Array.from(parts.flatMap(r => Array.from(r.faces))).sort()).toEqual(joined)
  })

  it('recognizes a cylinder and sphere joined without a crease', () => {
    const radius = 10
    const profile = [-24, -18, -12, -6, 0].map(y => new Vector2(radius, y))
    for (let i = 1; i <= 12; i++) {
      const angle = i * Math.PI / 24
      profile.push(new Vector2(radius * Math.cos(angle), radius * Math.sin(angle)))
    }
    const geometry = new LatheGeometry(profile, 40).toNonIndexed()
    const graph = buildMeshGraph({ kind: 'soup', positions: Float32Array.from(geometry.attributes.position.array) })
    const patches = new RegionClassifier(graph).segment(options)
    expect(patches.filter(p => p.faces.length > 100).map(p => p.kind).sort()).toEqual(['Cylinder', 'Sphere'])
    expect(patches.reduce((sum, p) => sum + p.faces.length, 0)).toBe(graph.triangleCount)
  })

  it('keeps a smooth non-analytic surface from breaking into small nominal planes', () => {
    const geometry = new SphereGeometry(10, 100, 50).scale(1, 2, 0.62).toNonIndexed()
    const graph = buildMeshGraph({ kind: 'soup', positions: Float32Array.from(geometry.attributes.position.array) })
    const classifier = new RegionClassifier(graph)
    const patches = classifier.segment(options)
    expect(patches[0].kind).toBe('Freeform')
    expect(patches[0].faces.length).toBeGreaterThan(graph.triangleCount * 0.8)
    const pieces = classifier.splitByLine(patches[0].faces, { point: [0, 0, 0], normal: [0, 1, 0] }, options)
    expect(pieces).toHaveLength(2)
    expect(pieces.every(piece => piece.kind === 'Freeform' && piece.profile === undefined)).toBe(true)
    expect(pieces.reduce((sum, piece) => sum + piece.faces.length, 0)).toBe(patches[0].faces.length)
  })

  it('keeps a manually classified subset in its original face numbering', () => {
    const classifier = new RegionClassifier(fixture())
    const cylinder = classifier.segment(options).find(r => r.kind === 'Cylinder')!
    const faces = cylinder.faces.slice(0, cylinder.faces.length / 2)
    expect(classifier.classify(faces, options)).toMatchObject({ kind: 'Cylinder', faces })
  })

  it('gives open circular walls an arc profile and recomputes that profile on each side of a line split', () => {
    const sector = fromGeometry(new CylinderGeometry(10, 10, 26, 48, 6, true, 0, Math.PI * 1.4))
    expect(new RegionClassifier(sector).segment(options)).toMatchObject([{ kind: 'Cylinder', profile: 'Arc' }])
    const graph = fromGeometry(new CylinderGeometry(10, 10, 26, 48, 6, true))
    const classifier = new RegionClassifier(graph)
    const [whole] = classifier.segment(options)
    expect(whole.kind).toBe('Cylinder')
    expect(whole.profile).toBeUndefined()
    const pieces = classifier.splitByLine(whole.faces, { point: [0, 0, 0], normal: [1, 0, 0] }, options)
    expect(pieces).toMatchObject([{ kind: 'Cylinder', profile: 'Arc' }, { kind: 'Cylinder', profile: 'Arc' }])
    expect(Uint32Array.from(pieces.flatMap(piece => [...piece.faces])).sort()).toEqual(whole.faces)
    expect(classifier.splitByLine(whole.faces, { point: [30, 0, 0], normal: [1, 0, 0] }, options)).toEqual([])
  })

  it('recognizes a noncircular extrusion as a curve and preserves the profile in projects', () => {
    const graph = fromGeometry(new CylinderGeometry(10, 10, 24, 80, 8, true).scale(0.61, 1, 1))
    const classifier = new RegionClassifier(graph)
    const patches = classifier.segment(options)
    expect(patches).toMatchObject([{ kind: 'Freeform', profile: 'Curve' }])
    const pieces = classifier.splitByLine(patches[0].faces, { point: [0, 0, 0], normal: [0, 1, 0] }, options)
    expect(pieces).toMatchObject([{ kind: 'Freeform', profile: 'Curve' }, { kind: 'Freeform', profile: 'Curve' }])
    const regions = appendRegions([], pieces)
    const { part, member } = packRegions(regions, graph.triangleCount)
    expect(unpackRegions(part, new Map([[member.name, member.bytes]]))).toEqual(regions)
  })

  it('recognizes a cone and a toroidal round as distinct surface types', () => {
    const cone = fromGeometry(new CylinderGeometry(7, 10, 20, 48, 8, true))
    expect(new RegionClassifier(cone).segment(options)).toMatchObject([{ kind: 'Cone' }])
    const torus = fromGeometry(new TorusGeometry(12, 3, 24, 64, Math.PI))
    expect(new RegionClassifier(torus).segment(options)).toMatchObject([{ kind: 'Torus', profile: 'Arc' }])
    const fullTorus = fromGeometry(new TorusGeometry(12, 3, 24, 64))
    const [ring] = new RegionClassifier(fullTorus).segment(options)
    expect(ring.kind).toBe('Torus')
    expect(ring.profile).toBeUndefined()
  })

  it('recognizes a revolved nonlinear profile', () => {
    const profile = Array.from({ length: 41 }, (_, i) => {
      const y = i - 20
      return new Vector2(15 + 0.012 * y ** 2 + 0.00035 * y ** 3, y)
    })
    const graph = fromGeometry(new LatheGeometry(profile, 80))
    const classifier = new RegionClassifier(graph)
    const faces = Uint32Array.from({ length: graph.triangleCount }, (_, i) => i)
    expect(classifier.classify(faces, options)).toMatchObject({ kind: 'Revolution', profile: 'Curve' })
  })

  it('round-trips region names, colors, visibility and exact membership, including old projects', () => {
    const graph = fixture()
    const regions = appendRegions([], new RegionClassifier(graph).segment(options))
    regions[0] = { ...regions[0], name: 'Inspection surface', color: '#1274c9', visible: false }
    const { part, member } = packRegions(regions, graph.triangleCount)
    const members = new Map([[member.name, member.bytes]])
    expect(unpackRegions(part, members)).toEqual(regions)
    expect(unpackRegions(undefined, members)).toEqual([])
    new DataView(member.bytes.buffer).setUint32(4, regions[0].faces[0], true)
    expect(() => unpackRegions(part, members)).toThrow('Malformed project: Reference Regions')
  })
})
