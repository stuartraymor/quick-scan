// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest'
import { ConstructionError, evaluateConstruction, pathStation } from '../src/core/elements/construct'
import { rigidApply, rigidFromAxisAngle, rigidRotate } from '../src/core/deviation/rigid'
import { transformSource } from '../src/state/elementModel'
import type { LineFit, PlaneFit, PointFit, SphereFit, CylinderFit, Vec3 } from '../src/core/types'

const stats = { sigma: 0, usedPoints: 0, regionSize: 0 }
const point = (center: Vec3): PointFit => ({ kind: 'point', center, ...stats })
const sphere = (center: Vec3, radius = 5): SphereFit => ({
  kind: 'sphere',
  center,
  radius,
  sigma: 0.001,
  usedPoints: 500,
  regionSize: 600,
})
const cylinder = (center: Vec3, axis: Vec3, length = 30): CylinderFit => ({
  kind: 'cylinder',
  center,
  axis,
  radius: 4,
  length,
  coverage: 360,
  sigma: 0.001,
  usedPoints: 500,
  regionSize: 600,
})
const planeZ = (center: Vec3, normal: Vec3, basisU: Vec3, basisV: Vec3): PlaneFit => ({
  kind: 'plane',
  center,
  normal,
  basisU,
  basisV,
  extentU: 10,
  extentV: 10,
  sigma: 0.001,
  usedPoints: 500,
  regionSize: 600,
})

const SIZE = 100

describe('Construct ribbon recipes', () => {
  it('constructs a solid cylinder from its base and a cone from its apex and offset', () => {
    expect(evaluateConstruction('cylinder-typed', [], [1, 2, 3, 0, 0, 2, 8, 10, 1], SIZE))
      .toMatchObject({ center: [1, 2, 8], axis: [0, 0, 1], radius: 4, length: 10, solid: true })
    const cone = evaluateConstruction('cone-typed', [], [1, 2, 3, 0, 0, 1, 45, 2, 4, 0], SIZE)
    expect(cone).toMatchObject({ center: [1, 2, 7], length: 4, halfAngle: 45, solid: false })
    expect(cone.kind === 'cone' && cone.radius2).toBeCloseTo(6)
    expect(() => evaluateConstruction('cone-typed', [], [0, 0, 0, 0, 0, 1, 90, 0, 5, 0], SIZE)).toThrow(ConstructionError)
  })

  it('keeps a constructed sphere concentric and solves a unique three-plane intersection', () => {
    expect(evaluateConstruction('sphere-coincident', [sphere([2, 4, 6])], [8], SIZE))
      .toMatchObject({ center: [2, 4, 6], radius: 4 })
    const a = planeZ([1, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1])
    const b = planeZ([0, 2, 0], [0, 1, 0], [0, 0, 1], [1, 0, 0])
    const c = planeZ([0, 0, 3], [0, 0, 1], [1, 0, 0], [0, 1, 0])
    expect(evaluateConstruction('point-three-planes', [a, b, c], [], SIZE).center).toEqual([1, 2, 3])
    expect(() => evaluateConstruction('point-three-planes', [a, a, c], [], SIZE)).toThrow(ConstructionError)
  })

  it('takes absolute and relative stations on the same circular carrier', () => {
    const arc = [1, 0, 0, 0, 2, 0, 0, 0, 0, 1, Math.PI / 2]
    const relative = pathStation([50, 1, ...arc])
    const absolute = pathStation([Math.PI / 2, 0, ...arc])
    expect(relative).toEqual(absolute)
    expect(relative.point[0]).toBeCloseTo(Math.SQRT2)
    expect(relative.point[1]).toBeCloseTo(Math.SQRT2)
    expect(relative.tangent[0]).toBeCloseTo(-Math.SQRT1_2)
    expect(() => pathStation([101, 1, ...arc])).toThrow(ConstructionError)
  })

  it('places a plane at the arc-length station with the cubic spline tangent', () => {
    const cubic = [2, 0, 0, 5, 0, 8, 5, 8, 8, 5, 8, 0, 5]
    const start = pathStation([0, 1, ...cubic])
    expect(start.point).toEqual([0, 0, 5])
    expect(start.tangent).toEqual([0, 1, 0])
    const half = pathStation([50, 1, ...cubic])
    expect(half.length).toBeCloseTo(16, 8)
    expect(half.point[0]).toBeCloseTo(4, 8)
    expect(half.point[1]).toBeCloseTo(6, 8)
    expect(half.tangent[0]).toBeCloseTo(1, 8)
    expect(half.tangent[1]).toBeCloseTo(0, 8)
    const end = evaluateConstruction('plane-path', [], [half.length, 0, ...cubic], SIZE)
    expect(end).toMatchObject({ center: [8, 0, 5], normal: [0, -1, 0] })
    expect(() => pathStation([50, 1, ...cubic.slice(0, -1)])).toThrow(ConstructionError)
  })

  it('keeps saved polyline carriers editable', () => {
    expect(pathStation([50, 1, 0, 0, 0, 0, 2, 0, 0, 2, 6, 0]))
      .toEqual({ point: [2, 2, 0], tangent: [0, 1, 0], length: 8 })
  })

  it('uses rational spline weights, trims, reverse direction and rigid transforms', () => {
    const curve = [2, 3, 0.2, 0.8, 2,0,3, 2,2,3, 0,2,3, 1,Math.SQRT1_2,1, 0,0,0,1,1,1]
    const params = [50, 1, 3, ...curve]
    const station = pathStation(params)
    expect(station.point[0]).toBeCloseTo(Math.SQRT2, 8)
    expect(station.point[1]).toBeCloseTo(Math.SQRT2, 8)
    expect(station.point[2]).toBeCloseTo(3, 8)
    const start = pathStation([0, 1, 3, ...curve])
    expect(station.length).toBeCloseTo(Math.PI - 4 * Math.atan2(start.point[1], start.point[0]), 8)
    const reversed = [...params]
    ;[reversed[5], reversed[6]] = [reversed[6], reversed[5]]
    expect(pathStation(reversed).tangent[0]).toBeCloseTo(-station.tangent[0], 8)
    const pose = rigidFromAxisAngle([1, 0, 0], 0.7)
    pose.t.set([7, -3, 8])
    const source = transformSource({ type: 'constructed', method: 'plane-path', refs: [], params }, pose)
    if (source.type !== 'constructed') throw new Error('Missing path recipe')
    const moved = pathStation(source.params), expected = new Float64Array(3)
    rigidApply(pose, ...station.point, expected)
    moved.point.forEach((v, i) => expect(v).toBeCloseTo(expected[i], 8))
    rigidRotate(pose, ...station.tangent, expected)
    moved.tangent.forEach((v, i) => expect(v).toBeCloseTo(expected[i], 8))
    expect(moved.length).toBeCloseTo(station.length, 8)
  })

  it('places a plane on a trimmed elliptical edge with the true ellipse tangent', () => {
    const carrier = [4, 0,0,0, 5,0,0, 0,2,0, -Math.PI / 4, Math.PI / 2]
    const station = pathStation([50, 1, ...carrier])
    expect(station.point[0]).toBeCloseTo(5, 8)
    expect(station.point[1]).toBeCloseTo(0, 8)
    expect(station.tangent[1]).toBeCloseTo(1, 8)
    expect(pathStation([station.length / 2, 0, ...carrier])).toEqual(station)
  })

  it('rotates a sketch plane about its line and keeps the line in the plane', () => {
    const fit = evaluateConstruction('plane-sketch-line', [], [90, 2, 3, 0, 5, 3, 0, 0, 0, 1], SIZE)
    expect(fit).toMatchObject({ center: [3.5, 3, 0], basisU: [1, 0, 0] })
    expect(fit.kind === 'plane' && fit.normal[1]).toBeCloseTo(-1)
  })
})

describe('point constructions', () => {
  it('builds a point from coordinates', () => {
    const p = evaluateConstruction('point-coords', [], [1, 2, 3], SIZE) as PointFit
    expect(p.kind).toBe('point')
    expect(p.center).toEqual([1, 2, 3])
  })

  it('builds the midpoint of two sphere centers', () => {
    const p = evaluateConstruction(
      'point-midpoint',
      [sphere([0, 0, 0]), sphere([10, 4, -2])],
      [],
      SIZE,
    ) as PointFit
    expect(p.center).toEqual([5, 2, -1])
  })

  it('pierces a plane with a line', () => {
    // A line along Z through (2, 3, ·) crosses the z = 7 plane at (2, 3, 7).
    const line: LineFit = { kind: 'line', center: [2, 3, 0], dir: [0, 0, 1], length: 10, ...stats }
    const plane = planeZ([0, 0, 7], [0, 0, 1], [1, 0, 0], [0, 1, 0])
    const p = evaluateConstruction('point-line-plane', [line, plane], [], SIZE) as PointFit
    expect(p.center[0]).toBeCloseTo(2, 9)
    expect(p.center[1]).toBeCloseTo(3, 9)
    expect(p.center[2]).toBeCloseTo(7, 9)
  })

  it('pierces a tilted plane with a cylinder axis, beyond the measured extents', () => {
    // Axis along X from (0, 0, 0); plane through (0, 0, 0) tilted 45° about Y,
    // i.e. normal (1, 0, 1)/√2 — met at the origin.
    const axis = cylinder([0, 0, 0], [1, 0, 0], 10)
    const s = Math.SQRT1_2
    const plane = planeZ([20, 0, -20], [s, 0, s], [0, 1, 0], [-s, 0, s])
    const p = evaluateConstruction('point-line-plane', [axis, plane], [], SIZE) as PointFit
    expect(p.center[0]).toBeCloseTo(0, 9)
    expect(p.center[1]).toBeCloseTo(0, 9)
    expect(p.center[2]).toBeCloseTo(0, 9)
  })

  it('rejects a line parallel to the plane', () => {
    const line: LineFit = { kind: 'line', center: [0, 0, 4], dir: [1, 0, 0], length: 10, ...stats }
    const plane = planeZ([0, 0, 0], [0, 0, 1], [1, 0, 0], [0, 1, 0])
    expect(() => evaluateConstruction('point-line-plane', [line, plane], [], SIZE)).toThrow(
      ConstructionError,
    )
  })
})

describe('line constructions', () => {
  it('builds a line through two points', () => {
    const l = evaluateConstruction(
      'line-two-points',
      [point([0, 0, 0]), point([0, 0, 8])],
      [],
      SIZE,
    ) as LineFit
    expect(l.dir[2]).toBeCloseTo(1, 9)
    expect(l.length).toBeCloseTo(8, 9)
    expect(l.center).toEqual([0, 0, 4])
  })

  it('rejects coincident points', () => {
    expect(() =>
      evaluateConstruction('line-two-points', [point([1, 1, 1]), point([1, 1, 1])], [], SIZE),
    ).toThrow(ConstructionError)
  })

  it('extracts a cylinder axis', () => {
    const l = evaluateConstruction(
      'line-axis',
      [cylinder([1, 2, 3], [0, 1, 0], 30)],
      [],
      SIZE,
    ) as LineFit
    expect(l.center).toEqual([1, 2, 3])
    expect(l.dir).toEqual([0, 1, 0])
    expect(l.length).toBeCloseTo(30, 9)
  })

  it('intersects two perpendicular planes along the expected direction', () => {
    // z = 2 floor and x = 3 wall meet in a line along Y through (3, ·, 2).
    const floor = planeZ([0, 0, 2], [0, 0, 1], [1, 0, 0], [0, 1, 0])
    const wall = planeZ([3, 0, 10], [1, 0, 0], [0, 1, 0], [0, 0, 1])
    const l = evaluateConstruction('line-plane-plane', [floor, wall], [], SIZE) as LineFit
    expect(Math.abs(l.dir[1])).toBeCloseTo(1, 9)
    expect(l.center[0]).toBeCloseTo(3, 9)
    expect(l.center[2]).toBeCloseTo(2, 9)
  })

  it('rejects parallel planes', () => {
    const a = planeZ([0, 0, 0], [0, 0, 1], [1, 0, 0], [0, 1, 0])
    const b = planeZ([0, 0, 5], [0, 0, 1], [1, 0, 0], [0, 1, 0])
    expect(() => evaluateConstruction('line-plane-plane', [a, b], [], SIZE)).toThrow(
      ConstructionError,
    )
  })
})

describe('plane constructions', () => {
  it('spans a plane through three points', () => {
    const p = evaluateConstruction(
      'plane-three-points',
      [point([0, 0, 5]), point([10, 0, 5]), point([0, 10, 5])],
      [],
      SIZE,
    ) as PlaneFit
    expect(Math.abs(p.normal[2])).toBeCloseTo(1, 9)
    expect(p.center[2]).toBeCloseTo(5, 9)
  })

  it('rejects collinear points', () => {
    expect(() =>
      evaluateConstruction(
        'plane-three-points',
        [point([0, 0, 0]), point([1, 0, 0]), point([2, 0, 0])],
        [],
        SIZE,
      ),
    ).toThrow(ConstructionError)
  })

  it('offsets a plane along its normal', () => {
    const src = planeZ([0, 0, 2], [0, 0, 1], [1, 0, 0], [0, 1, 0])
    const p = evaluateConstruction('plane-offset', [src], [3.5], SIZE) as PlaneFit
    expect(p.center[2]).toBeCloseTo(5.5, 9)
    expect(p.normal).toEqual(src.normal)
    expect(p.usedPoints).toBe(0)
  })

  it('builds the midplane of two opposing faces', () => {
    const top = planeZ([0, 0, 10], [0, 0, 1], [1, 0, 0], [0, 1, 0])
    const bottom = planeZ([0, 0, 0], [0, 0, -1], [1, 0, 0], [0, -1, 0])
    const p = evaluateConstruction('plane-midplane', [top, bottom], [], SIZE) as PlaneFit
    expect(p.center[2]).toBeCloseTo(5, 9)
    expect(Math.abs(p.normal[2])).toBeCloseTo(1, 9)
  })

  it('refuses a midplane between perpendicular planes', () => {
    const upright = planeZ([0, 0, 10], [0, 0, 1], [1, 0, 0], [0, 1, 0])
    const side = planeZ([5, 0, 5], [1, 0, 0], [0, 1, 0], [0, 0, 1])
    expect(() => evaluateConstruction('plane-midplane', [upright, side], [], SIZE)).toThrow(
      'perpendicular',
    )
  })

  it('builds a plane from coordinates with a normalized normal', () => {
    const p = evaluateConstruction('plane-coords', [], [0, 0, 2, 1, 2, 3], SIZE) as PlaneFit
    expect(p.normal).toEqual([0, 0, 1])
    expect(p.center).toEqual([1, 2, 3])
    expect(p.extentU).toBeGreaterThan(0)
  })
})

describe('found-from-the-scan constructions', () => {
  it('rebuilds a centroid point from its carried coordinates', () => {
    const r = evaluateConstruction('point-centroid', [], [12.5, -3, 7.25], SIZE)
    expect(r.kind).toBe('point')
    expect(r.center).toEqual([12.5, -3, 7.25])
    expect(() => evaluateConstruction('point-centroid', [], [NaN, NaN, NaN], SIZE)).toThrow(
      /not been measured/,
    )
  })

  it('rebuilds a symmetry plane with the mirror residual as its sigma', () => {
    const r = evaluateConstruction('plane-symmetry', [], [0, 0, 2, 1, 2, 3, 0.0123, 3900, 4000], SIZE)
    expect(r.kind).toBe('plane')
    if (r.kind !== 'plane') return
    expect(r.normal).toEqual([0, 0, 1])
    expect(r.center).toEqual([1, 2, 3])
    expect(r.sigma).toBeCloseTo(0.0123, 9)
    expect(r.usedPoints).toBe(3900)
    expect(r.regionSize).toBe(4000)
    expect(r.extentU).toBeCloseTo(SIZE * 0.3, 9)
    expect(() => evaluateConstruction('plane-symmetry', [], [NaN, NaN, NaN, NaN, NaN, NaN, NaN, NaN, NaN], SIZE)).toThrow(
      /Find the symmetry plane/,
    )
  })
})

describe('circle constructions', () => {
  const floor = () => planeZ([0, 0, 0], [0, 0, 1], [1, 0, 0], [0, 1, 0])

  it('intersects a perpendicular cylinder with a plane', () => {
    const cyl = cylinder([2, 3, 10], [0, 0, 1], 20)
    const c = evaluateConstruction('circle-plane-cylinder', [floor(), cyl], [], SIZE)
    if (c.kind !== 'circle') throw new Error('not a circle')
    expect(c.center[0]).toBeCloseTo(2, 9)
    expect(c.center[1]).toBeCloseTo(3, 9)
    expect(c.center[2]).toBeCloseTo(0, 9)
    expect(c.radius).toBeCloseTo(4, 9)
    expect(Math.abs(c.normal[2])).toBeCloseTo(1, 9)
  })

  it('accepts a slightly leaning cylinder and keeps its radius', () => {
    // 2° lean — well inside any fitted pair of real datums.
    const a = Math.sin((2 * Math.PI) / 180)
    const axis: Vec3 = [a, 0, Math.sqrt(1 - a * a)]
    const cyl = cylinder([0, 0, 10], axis, 20)
    const c = evaluateConstruction('circle-plane-cylinder', [floor(), cyl], [], SIZE)
    if (c.kind !== 'circle') throw new Error('not a circle')
    expect(c.radius).toBeCloseTo(4, 9)
  })

  it('refuses a cylinder leaning past the ellipse threshold', () => {
    const s = Math.SQRT1_2
    const cyl = cylinder([0, 0, 10], [s, 0, s], 20)
    expect(() => evaluateConstruction('circle-plane-cylinder', [floor(), cyl], [], SIZE)).toThrow(
      'ellipse',
    )
  })

  it('refuses a cylinder parallel to the plane', () => {
    const cyl = cylinder([0, 0, 10], [1, 0, 0], 20)
    expect(() => evaluateConstruction('circle-plane-cylinder', [floor(), cyl], [], SIZE)).toThrow(
      ConstructionError,
    )
  })

  it('intersects a sphere with a plane', () => {
    // Sphere r = 5 centred 3 above the plane: circle of radius 4 under it.
    const c = evaluateConstruction('circle-plane-sphere', [floor(), sphere([1, 2, 3])], [], SIZE)
    if (c.kind !== 'circle') throw new Error('not a circle')
    expect(c.center[0]).toBeCloseTo(1, 9)
    expect(c.center[1]).toBeCloseTo(2, 9)
    expect(c.center[2]).toBeCloseTo(0, 9)
    expect(c.radius).toBeCloseTo(4, 9)
  })

  it('refuses a plane that misses the sphere', () => {
    expect(() =>
      evaluateConstruction('circle-plane-sphere', [floor(), sphere([0, 0, 9])], [], SIZE),
    ).toThrow('misses')
  })

  it('builds a circle from coordinates', () => {
    const c = evaluateConstruction('circle-coords', [], [12, 0, 0, 2, 5, 6, 7], SIZE)
    if (c.kind !== 'circle') throw new Error('not a circle')
    expect(c.radius).toBeCloseTo(6, 9)
    expect(c.normal).toEqual([0, 0, 1])
    expect(c.center).toEqual([5, 6, 7])
  })

  it('refuses a zero or negative diameter', () => {
    expect(() => evaluateConstruction('circle-coords', [], [0, 0, 0, 1, 0, 0, 0], SIZE)).toThrow(
      ConstructionError,
    )
  })

  it('uses circle centers as points in other constructions', () => {
    const a = evaluateConstruction('circle-coords', [], [10, 0, 0, 1, 0, 0, 0], SIZE)
    const b = evaluateConstruction('circle-coords', [], [10, 0, 0, 1, 8, 0, 0], SIZE)
    const l = evaluateConstruction('line-two-points', [a, b], [], SIZE) as LineFit
    expect(l.length).toBeCloseTo(8, 9)
    expect(Math.abs(l.dir[0])).toBeCloseTo(1, 9)
  })
})
