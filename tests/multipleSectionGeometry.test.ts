// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest'
import { buildMeshGraph } from '../src/core/geometry/buildGraph'
import { evalSpline } from '../src/core/flat/spline'
import type { FlatSplineFit, Vec2 } from '../src/core/flat/types'
import { boxOnSheet, sectionFrameAlong, worldCutAxis } from '../src/core/section/frame'
import { buildSectionStation, defaultMultipleSectionSettings as defaults, periodicSectionSpline, reconstructSection, sectionStackFrames, selectSectionTriangles } from '../src/core/section/multiple'
import type { SectionCut } from '../src/core/section/slice'
import type { Vec3 } from '../src/core/types'
import { boxMesh, cylinderMesh } from './helpers'

const axis = worldCutAxis('z'), frame = sectionFrameAlong(axis, 0)!
const bounds = { min: [-4, -5, -1] as Vec3, max: [4, 5, 15] as Vec3 }
function cutOf(...chains: Vec2[][]): SectionCut {
  const offsets = [0]
  for (const chain of chains) offsets.push(offsets[offsets.length - 1] + chain.length)
  return { points: Float32Array.from(chains.flatMap(chain => chain.flatMap(([x, y]) => [x, y, 0]))), offsets: Uint32Array.from(offsets) }
}

describe('Multiple sections geometry', () => {
  it('lays the presented OXY stations inside the bounds and honors direction', () => {
    expect(sectionStackFrames(axis, bounds, defaults).map(s => s.offset)).toEqual([0, 10])
    expect(sectionStackFrames(axis, bounds, { ...defaults, direction: 'negative', offset: 12 }).map(s => s.offset)).toEqual([2, 12])
    expect(sectionStackFrames(axis, bounds, { ...defaults, direction: 'positive', offset: 12 }).map(s => s.offset)).toEqual([12])
    expect(() => sectionStackFrames(axis, bounds, { ...defaults, spacing: 0.001 })).toThrow(/500/)
    expect(() => sectionStackFrames(axis, bounds, { ...defaults, offset: NaN })).toThrow(/offset/)
  })

  it('projects a displaced scan along a slanted datum normal', () => {
    const datum = { origin: [120, 0, 0] as Vec3, dir: [1, 1, 0] as Vec3 }
    const reach = boxOnSheet(sectionFrameAlong(datum, 0)!, bounds)
    const steps = sectionStackFrames(datum, bounds, { ...defaults, spacing: 3 })
    expect(steps.length).toBeGreaterThan(2)
    for (const s of steps) {
      expect(s.offset).toBeGreaterThanOrEqual(reach.min[2])
      expect(s.offset).toBeLessThanOrEqual(reach.max[2])
      expect(s.frame.normal[1]).toBeCloseTo(Math.SQRT1_2)
    }
  })

  it('takes circular guide stations at equal arc length, normal to each tangent', () => {
    const guide = [0, 0, 1, 2, 3, 4, 10, 0, 0, 0, 0, 1, Math.PI / 2]
    const frames = sectionStackFrames(axis, bounds, { ...defaults, spacing: Math.PI * 2.5 }, guide)
    expect(frames).toHaveLength(3)
    expect(frames[1].frame.origin[0]).toBeCloseTo(2 + Math.SQRT1_2 * 10)
    expect(frames[1].frame.normal[0]).toBeCloseTo(-Math.SQRT1_2)
    expect(frames[2].frame.origin[1]).toBeCloseTo(13)
  })

  it('cuts only selected faces and keeps the measured chain open when closure is requested', () => {
    const mesh = buildMeshGraph({ kind: 'soup', positions: boxMesh(20, 4) })
    const faceIds: number[] = []
    for (let t = 0; t < mesh.indices.length; t += 3) {
      if ([0, 1, 2].every(i => mesh.positions[mesh.indices[t + i] * 3] > 9)) faceIds.push(t / 3)
    }
    const indices = selectSectionTriangles(mesh.indices, [-1, ...faceIds, ...faceIds, Infinity])
    expect(indices).toHaveLength(3 * faceIds.length)
    const raw = buildSectionStation(mesh.positions, indices, frame, defaults)
    const closed = buildSectionStation(mesh.positions, indices, frame, { ...defaults, closeCurves: true })
    expect(raw.cut.offsets).toHaveLength(2)
    expect(closed.cut.points).toEqual(raw.cut.points)
    expect(closed.cut.normals).toHaveLength(closed.cut.points.length)
    expect(Array.from(closed.cut.points.slice(0, 3))).not.toEqual(Array.from(closed.cut.points.slice(-3)))
    expect(buildSectionStation(mesh.positions, new Uint32Array(), frame, defaults).cut.points).toHaveLength(0)
  })

  it('captures independent cloud samples by distance on either side and projects them onto the station', () => {
    const cloud = Float32Array.from([1, 2, -1.9, 3, 1, 0.2, 1, 4, 2.1, 2, 5, -2.2])
    const result = buildSectionStation(cloud, new Uint32Array(), frame, { ...defaults, cloudCapture: 2, closeCurves: true }, true)
    expect(Array.from(result.cut.points)).toEqual([1, 2, 0, 3, 1, 0])
    expect(Array.from(result.cut.offsets)).toEqual([0, 2])
    for (const reconstruction of ['points', 'approximate'] as const) {
      expect(buildSectionStation(cloud, new Uint32Array(), frame, { ...defaults, reconstruction }, true).curves).toEqual([])
    }
    const shifted = sectionFrameAlong(axis, 20)!
    expect(buildSectionStation(cloud, new Uint32Array(), shifted, defaults, true).cut.points).toHaveLength(0)
  })

  it('adds the seam to the saved reference only for a previewed fitted closure', () => {
    // A V-shaped open sheet crossing OXY (the repeated triangle diagonals are actual samples).
    const positions = Float32Array.from([-3, 0, -1, -3, 0, 1, 0, 2, -1, 0, 2, 1, 4, 0, -1, 4, 0, 1])
    const indices = Uint32Array.from([0, 2, 3, 0, 3, 1, 2, 4, 5, 2, 5, 3])
    const raw = buildSectionStation(positions, indices, frame, { ...defaults, closeCurves: true })
    const fitted = buildSectionStation(positions, indices, frame, { ...defaults, closeCurves: true, reconstruction: 'points' })
    const curve = fitted.curves[0] as FlatSplineFit
    expect(fitted.cut.points.length).toBe(raw.cut.points.length + 3)
    expect(Array.from(fitted.cut.points.slice(0, 3))).toEqual(Array.from(fitted.cut.points.slice(-3)))
    expect(curve.periodicPoles).toHaveLength(10)
  })

  it('fits one circle across the station contours and keeps the raw cuts', () => {
    const mesh = buildMeshGraph({ kind: 'soup', positions: cylinderMesh(10, 30, 96, 8).positions })
    const part = buildSectionStation(mesh.positions, mesh.indices, frame, { ...defaults, reconstruction: 'circle' })
    expect(part.cut.offsets).toHaveLength(2)
    expect(part.curves[0]).toMatchObject({ kind: 'circle' })
    const fit = part.curves[0]
    if (fit.kind === 'circle') expect(fit.radius).toBeCloseTo(10, 2)
    const circles = reconstructSection(cutOf([[0, 0], [1, 0], [2, 0]], [[1, 0], [0, 1], [-1, 0]]), frame, { ...defaults, reconstruction: 'circle' })
    expect(circles).toHaveLength(1)
  })

  it('keeps a periodic curve invariant under changing the marching start or direction', () => {
    const points: Vec2[] = Array.from({ length: 80 }, (_, i) => [10 * Math.cos(i * Math.PI / 40), 6 * Math.sin(i * Math.PI / 40)])
    const rotate = points.slice(13).concat(points.slice(0, 13)).reverse()
    const [a, b] = [points, rotate].map(ps => reconstructSection(cutOf([...ps, ps[0]]), frame, { ...defaults, reconstruction: 'points', pointCount: 10 })[0] as FlatSplineFit)
    expect(a.periodicPoles).toHaveLength(10)
    expect(a.periodicPoles).toEqual(b.periodicPoles)
    expect(a.points).toEqual(periodicSectionSpline(a.periodicPoles!).points)
    expect(evalSpline(a, 9, 1)).toEqual(a.points[0])
  })

  it('winds inner boundaries with the material on the left at each knot', () => {
    const points: Vec2[] = Array.from({ length: 32 }, (_, i) => [10 * Math.cos(2 * Math.PI * i / 32), 10 * Math.sin(2 * Math.PI * i / 32)])
    const cut = cutOf([...points, points[0]])
    // Normals of a hole face toward the void at the centre.
    cut.normals = Float32Array.from(cut.points, v => -v / 10)
    const fit = reconstructSection(cut, frame, { ...defaults, reconstruction: 'points' })[0] as FlatSplineFit
    const signed = fit.points.reduce((a, p, i) => {
      const q = fit.points[(i + 1) % fit.points.length]
      return a + p[0] * q[1] - p[1] * q[0]
    }, 0)
    expect(signed).toBeLessThan(0)
  })

  it('fits ten knots and twelve clamped control poles on an open contour', () => {
    const pts: Vec2[] = Array.from({ length: 65 }, (_, i) => [i * 0.2, Math.sin(i / 11)])
    const [a, b] = [pts, pts.slice().reverse()].map(chain =>
      reconstructSection(cutOf(chain), frame, { ...defaults, reconstruction: 'points', pointCount: 10 })[0] as FlatSplineFit)
    expect(a.points).toHaveLength(10)
    expect(a.sectionControls?.poles).toHaveLength(12)
    expect(a.sectionControls?.knots).toHaveLength(10)
    expect(a.sectionControls).toEqual(b.sectionControls)
    expect(evalSpline(a, 0, 0)).toEqual(a.points[0])
    expect(evalSpline(a, 8, 1)).toEqual(a.points[9])
  })

  it('traces an asymmetric mesh in face order before fitting its periodic approximation', () => {
    const positions = Float32Array.from([-1,-1,-1, 8,1,-1, 2,6,-1, -1,-1,1, 8,1,1, 2,6,1])
    const indices = Uint32Array.from([2,1,0, 3,4,5, 0,1,4, 0,4,3, 1,2,5, 1,5,4, 2,0,3, 2,3,5])
    const station = buildSectionStation(positions, indices, frame, { ...defaults, reconstruction: 'approximate' })
    const fit = station.curves[0] as FlatSplineFit
    expect(Array.from(station.cut.points.slice(0, 6))).toEqual([-1, -1, 0, 3.5, 0, 0])
    expect(fit.periodicKnots).toHaveLength(5)
    expect(fit.periodicKnots![1]).toBeCloseTo(0.311940445, 8)
    expect(fit.periodicPoles![0][0]).toBeCloseTo(1.49419992, 7)
    expect(fit.periodicPoles![0][1]).toBeCloseTo(2.26417557, 7)
    expect(evalSpline(fit, 0, 0)[0]).toBeCloseTo(-1, 7)
    expect(evalSpline(fit, 0, 0)[1]).toBeCloseTo(-1, 7)
  })

  it('recovers the seven knots measured on an open section with a sharp bend at 0.025 mm', () => {
    // The paired faces of each strip add an intersection on the diagonal.
    const vertices: Vec2[] = Array.from({ length: 130 }, (_, i) => [
      Math.fround(i / 5), Math.fround(Math.sin(i / 11) * 4 + Math.max(0, i - 64) / 4),
    ])
    const trace: Vec2[] = [vertices[0]]
    for (let i = 1; i < vertices.length; i++) {
      const a = vertices[i - 1], b = vertices[i]
      trace.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], b)
    }
    const [fit] = reconstructSection(cutOf(trace), frame, { ...defaults, reconstruction: 'approximate', tolerance: 0.025 }) as FlatSplineFit[]
    const poles = fit.sectionControls!.poles
    expect(fit.sectionControls!.knots).toHaveLength(7)
    const reference = [
      [0.004779, -0.000911], [1.461050, 2.841943], [4.225178, 6.620431],
      [8.766708, -5.016988], [12.990721, -4.046152], [17.118953, 13.742669],
      [22.470223, 7.543465], [24.735680, 10.464115], [25.921969, 13.603418],
    ]
    expect(poles).toHaveLength(reference.length)
    for (const [i, [x, y]] of poles.entries()) {
      expect(Math.hypot(x - reference[i][0], y - reference[i][1])).toBeLessThan(0.0001)
    }
  })
})
