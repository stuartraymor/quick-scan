// SPDX-License-Identifier: AGPL-3.0-only
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { expect, it } from 'vitest'
import { autoConstrainFit, constrainedDirection, constrainFit, constraintOptions, type ConstraintRef } from '../src/core/elements/constrain'
import { buildMeshGraph } from '../src/core/geometry/buildGraph'
import { buildTriangleGraph, wandGrowBoth } from '../src/core/geometry/wand'
import { parseOBJ } from '../src/core/parsers/obj'
import { parseSTL } from '../src/core/parsers/stl'
import { fitPlaneOnSelection } from '../src/core/fit/fitPlaneFromSeed'
import { fitCylinderOnSelection } from '../src/core/fit/fitCylinderFromSeed'
import { fitConeOnSelection } from '../src/core/fit/fitConeFromSeed'
import { fitLineOnSelection } from '../src/core/fit/fitLineOnSelection'
import { fitSphereOnSelection } from '../src/core/fit/fitSphereFromSeed'
import capture from './data/extract-primitives/held-native.json'

function fixture(file: string) {
  const bytes = gunzipSync(readFileSync(new URL('./data/extract-primitives/' + file + '.gz', import.meta.url)))
  const data = Uint8Array.from(bytes).buffer
  const mesh = buildMeshGraph(file.endsWith('.obj') ? parseOBJ(data) : parseSTL(data))
  return { mesh, points: Uint32Array.from(new Set(mesh.indices)).sort() }
}

const settings = { method: 'gaussian', sigma: 0, extractPrimitive: true } as const

it('extracts a plane from a marked facet and rejects a collinear patch', () => {
  const mesh = {
    positions: Float32Array.of(0, 0, 5, 2, 0, 5, 0, 3, 5, 4, 0, 5),
    normals: Float32Array.from([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]),
  }
  const facet = Uint32Array.of(0, 1, 2)
  const plane = fitPlaneOnSelection(mesh, facet, settings)
  expect(plane.normal[2]).toBeCloseTo(1, 12)
  expect(plane.center[2]).toBeCloseTo(5, 12)
  expect(plane.sigma).toBe(0)
  expect(() => fitPlaneOnSelection(mesh, Uint32Array.of(0, 1, 3), settings)).toThrow(/line/)
  expect(() => fitPlaneOnSelection(mesh, facet, { sigma: 0 })).toThrow(/20/)
})
it('boxes an extracted plane along its measured edges', () => {
  const mesh = {
    positions: Float32Array.of(0, 0, 2, 4, 4, 2, 3, 5, 2, -1, 1, 2),
    normals: Float32Array.of(0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1),
  }
  const fit = fitPlaneOnSelection(mesh, Uint32Array.of(0, 1, 2, 3), settings)
  expect(Math.hypot(fit.center[0] - 1.5, fit.center[1] - 2.5, fit.center[2] - 2)).toBeLessThan(1e-12)
  const spans = [fit.extentU, fit.extentV].sort((a, b) => a - b)
  expect(spans[0]).toBeCloseTo(Math.SQRT1_2, 12)
  expect(spans[1]).toBeCloseTo(2 * Math.SQRT2, 12)
})

const fitters = { cone: fitConeOnSelection, cylinder: fitCylinderOnSelection }

it.each([[0.3,false],[1.8,false],[1.8121,false],[1.8122,true],[2,true],[85,true]] as const)(
  'native manual perpendicular creation at %s degrees', (angle, created) => {
    const { mesh, points } = fixture('plane.stl')
    const free = fitPlaneOnSelection(mesh, points, settings)
    const rad = angle * Math.PI / 180
    free.normal = [Math.sin(rad),0,Math.cos(rad)]
    expect(constrainedDirection(free,'perpendicular-oxy') !== null).toBe(created)
  })

it.each(['cylinder', 'cone'] as const)('%s holds the measured Z axis and recomputes size and radial RMS', kind => {
  const { mesh, points } = fixture('held-' + kind + '.obj')
  const free = fitters[kind](mesh, points, settings)
  expect(points.length).toBe(2520)
  for (const coincident of [false, true]) {
    const fit = constrainFit(free, mesh.positions, points, 'perpendicular-oxy', [], coincident)
    if (!fit || (fit.kind !== 'cone' && fit.kind !== 'cylinder')) throw Error('Missing held axis')
    expect(fit.axis).toEqual([0, 0, 1])
    const record = coincident ? 3 : 2
    if (fit.kind === 'cone') {
      const native = capture.fits.cone[record]
      const apexZ = fit.center[2] - fit.radius / Math.tan(fit.halfAngle * Math.PI / 180)
      expect(Math.abs(apexZ - native.apex[2])).toBeLessThan(0.07)
      expect(Math.abs(fit.halfAngle - native.halfAngle * 180 / Math.PI)).toBeLessThan(0.018)
      expect(Math.hypot(fit.center[0] - native.apex[0], fit.center[1] - native.apex[1])).toBeLessThan(0.003)
      expect(Math.abs(fit.sigma - native.fitRms)).toBeLessThan(0.0002)
    } else {
      const native = capture.fits.cylinder[record]
      expect(Math.hypot(fit.center[0] - native.start[0], fit.center[1] - native.start[1])).toBeLessThan(0.00001)
      expect(Math.abs(fit.radius - native.radius)).toBeLessThan(0.00001)
      expect(Math.abs(fit.sigma - native.fitRms)).toBeLessThan(0.00001)
    }
  }
})

it.each(['cylinder-near','cylinder-far','cone-near','cone-far'] as const)('%s follows the recorded tilt and coincidence choices in order', scenario => {
  const kind = scenario.startsWith('cone') ? 'cone' : 'cylinder'
  const { mesh, points } = fixture('held-' + kind + '.obj')
  if (scenario.endsWith('far')) for (let i = 0; i < mesh.positions.length; i += 3) mesh.positions[i] += 3
  const free = fitters[kind](mesh, points, settings)
  const history: ConstraintRef[] = []
  for (const row of capture.thresholds[scenario]) {
    const result = row.mode === 'free' ? {fit: free, choice: undefined, notes: []} :
      autoConstrainFit(free, mesh.positions, points, history, { tiltDeg: row.tilt, coincidenceMm: row.gap })
    expect(result.choice?.label ?? 'Not constrained').toBe(row.choice)
    expect(result.notes.some(s => s.startsWith('on the '))).toBe(row.coincident)
    const id = history.length + 1
    history.push({id, name: (kind === 'cone' ? 'Cone' : 'Cylinder') + '(' + id + ')', fit: result.fit})
  }
})

it.each(['line','line-near'] as const)('%s retains the committed native endpoints with an X-axis reference', name => {
  const { mesh, points } = fixture(name === 'line' ? 'line.stl' : 'held-line-near.stl')
  const free = fitLineOnSelection(mesh, points, settings)
  for (const coincident of [false, true]) {
    const fit = constrainFit(free, mesh.positions, points, 'perpendicular-oyz', [], coincident)
    if (fit?.kind !== 'line') throw Error('Missing line')
    const native = capture.fits[name][coincident ? 3 : 2]
    for (const end of [native.start, native.end]) {
      const distances = [-1,1].map(s => Math.hypot(...fit.center.map((v,i) => v + s*fit.dir[i]*fit.length/2 - end[i])))
      expect(Math.min(...distances)).toBeLessThan(0.007)
    }
  }
})

it('re-measures the sphere about Origin and the previously fitted sphere', () => {
  const { mesh, points } = fixture('sphere.stl')
  const free = fitSphereOnSelection(mesh, points, settings)
  const refs = [{id: 1, name: 'Sphere(1)', fit: free}]
  for (const [id, index] of [['origin',2],['center-el1',3]] as const) {
    const held = constrainFit(free, mesh.positions, points, id, refs)
    if (held?.kind !== 'sphere') throw Error('Missing sphere')
    const native = capture.fits.sphere[index]
    expect(Math.hypot(...held.center.map((v,i) => v-native.center[i]))).toBeLessThan(0.0005)
    expect(Math.abs(held.radius-native.radius)).toBeLessThan(id === 'origin' ? 0.0011 : 0.0005)
    expect(Math.abs(held.sigma-native.fitRms)).toBeLessThan(0.001)
  }
})

it('measures the bumpy patch as a free plane and held to OXY', () => {
  const { mesh } = fixture('wand-bumpy.obj')
  const graph = buildTriangleGraph(mesh.indices, mesh.positions)
  const { vertices } = wandGrowBoth(graph,208,5)
  const free = fitPlaneOnSelection(mesh,vertices,settings)
  const held = constrainFit(free,mesh.positions,vertices,'parallel-oxy')
  expect(vertices.length).toBe(370)
  for (const [i, fit] of [free,held].entries()) {
    if (fit?.kind !== 'plane') throw Error('Missing plane')
    const native = capture.fits.bumpy[i]
    expect(Math.abs(fit.sigma-native.fitRms)).toBeLessThan(1e-6)
    expect(Math.hypot(...fit.normal.map((v,j) => v-native.normal[j]))).toBeLessThan(1e-5)
  }
})

it('refits both transverse coordinates under a rigid rotation of the cylinder constraint', () => {
  const { mesh, points } = fixture('held-cone.obj')
  const free = fitCylinderOnSelection(mesh, points, settings)
  const plane = fitPlaneOnSelection(mesh, points, settings)
  const refs = [{id: 1, name: 'Plane(1)', fit: plane}]
  const held = constrainFit(free, mesh.positions, points, 'perpendicular-el1', refs)
  if (held?.kind !== 'cylinder') throw Error('Missing held cylinder')
  // Rotate the same frustum so the equivalent hold becomes vertical.
  const rotated = new Float32Array(mesh.positions)
  for (let j = 0; j < rotated.length; j += 3) {
    rotated[j + 1] = -mesh.positions[j + 2]
    rotated[j + 2] = mesh.positions[j + 1]
  }
  const upright = constrainFit(free, rotated, points, 'perpendicular-oxy')
  if (upright?.kind !== 'cylinder') throw Error('Missing rotated cylinder')
  expect(Math.hypot(...upright.center.map((v, i) => v - [0.404642029,-0.870321485,0.199999809][i]))).toBeLessThan(0.0002)
  const turnedCenter = [held.center[0], -held.center[2], held.center[1]]
  expect(Math.hypot(...upright.center.map((v, i) => v - turnedCenter[i]))).toBeLessThan(1e-5)
  expect(held.radius).toBeCloseTo(upright.radius, 6)
  expect(held.sigma).toBeCloseTo(upright.sigma, 6)
  expect(upright.radius).toBeCloseTo(7.712033741, 4)
  expect(upright.sigma).toBeCloseTo(2.686890452, 5)
})

it('retains the height of a horizontal reference cylinder fitted to a partial upper arc', () => {
  // QUICKSURFACE free and held fits on the 120° upper arc both kept Z=2.
  const positions = new Float32Array(15 * 61 * 3)
  const faces: number[] = []
  for (let j = 0; j < 15; j++) {
    for (let i = 0; i < 61; i++) {
      const id = j * 61 + i
      const angle = (30 + i * 2) * Math.PI / 180
      positions.set([j - 7, 3 + 10 * Math.cos(angle), 2 + 10 * Math.sin(angle)], id * 3)
      if (j && i) faces.push(id-62, id-1, id, id-62, id, id-61)
    }
  }
  const mesh = buildMeshGraph({kind: 'indexed', positions, indices: Uint32Array.from(faces)})
  const points = Uint32Array.from(new Set(mesh.indices)).sort()
  const free = fitCylinderOnSelection(mesh, points, settings)
  const held = constrainFit(free, positions, points, 'perpendicular-oyz')
  if (held?.kind !== 'cylinder') throw Error('Missing horizontal cylinder')
  expect(held.center[2]).toBeCloseTo(1.9999996, 5)
  expect(held.radius).toBeCloseTo(10.0000003, 5)
  expect(held.sigma).toBeLessThan(0.00001)
})

it('lists the five measured menus in mixed primitive creation order', () => {
  const { mesh, points } = fixture('held-cone.obj')
  const cone = fitConeOnSelection(mesh, points, settings)
  const cylinder = fitCylinderOnSelection(mesh, points, settings)
  const line = fitLineOnSelection(mesh, points, settings)
  const plane = fitPlaneOnSelection(mesh, points, settings)
  const sphere = fitSphereOnSelection(mesh, points, settings)
  const refs = [cone,cone,cone,cone,plane,line,cylinder,sphere].map((fit,i) => ({
    id:i+1, fit, name:['Cone(1)','Cone(2)','Cone(3)','Cone(4)','Plane(1)','Ref. Line(1)','Cylinder(1)','Sphere(1)'][i]
  }))
  for (const [kind,labels] of Object.entries(capture.choices))
    expect(constraintOptions(refs,kind).map(o => o.label)).toEqual(labels)
})
