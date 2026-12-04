// SPDX-License-Identifier: AGPL-3.0-only
// QUICKSURFACE Pro 8.0.128 saved whole-component fits on the original
// November 4 calibration meshes. All lengths are mm. Both deviation series
// are recomputed from the same vertices and each application's own surface.
import { describe, expect, it } from 'vitest'
import { acuteAngle, len, normalize, sub } from '../src/core/vec'
import { center, measure, type Primitive } from './extractReferenceMeasurements'
import { buildMeshGraph } from '../src/core/geometry/buildGraph'
import { fitPlaneOnSelection } from '../src/core/fit/fitPlaneFromSeed'
import { applyExtension, defaultExtractExtension } from '../src/core/elements/extend'

describe('Extract Primitives on recorded QUICKSURFACE selections', () => {
  it('places the four boundary corners of the 120-sided cap recorded in dense-plane.qsf', () => {
    const vertices = [0, 0, 10], triangles: number[] = []
    for (let i = 0; i < 120; i++) {
      const a = 2 * Math.PI * i / 120
      vertices.push(10 * Math.cos(a), 10 * Math.sin(a), 10)
      triangles.push(0, i+1, (i+1)%120+1)
    }
    const mesh = buildMeshGraph({ kind: 'indexed', positions: Float32Array.from(vertices), indices: Uint32Array.from(triangles) })
    const selection = Uint32Array.from({ length: mesh.vertexCount }, (_, i) => i)
    const fit = fitPlaneOnSelection(mesh, selection, { sigma: 0 })
    const drawn = applyExtension(fit, defaultExtractExtension(fit, {positions: mesh.positions, selection}))
    if (drawn.kind !== 'plane') throw Error('Missing plane')
    expect(acuteAngle(drawn.basisU, [0, -1, 0])).toBeLessThan(0.00001)
    expect(drawn.extentU).toBeCloseTo(15.5, 6)
    expect(drawn.extentV).toBeCloseTo(15.5, 6)
    expect(drawn.center).toEqual([0, 0, 10])
  })
  it.each<Primitive>(['plane', 'sphere', 'cylinder', 'cone', 'line'])('%s fits the selected calibration component', kind => {
    const { native, quick, nativeDeviation, quickDeviation } = measure(kind)
    expect(quick.kind).toBe(native.kind)
    expect(len(sub(center(native), center(quick)))).toBeLessThan(0.005)
    expect(Math.abs(quickDeviation.meanAbsolute - nativeDeviation.meanAbsolute)).toBeLessThan(0.0001)
    expect(Math.abs(quickDeviation.maxAbsolute - nativeDeviation.maxAbsolute)).toBeLessThan(0.0001)
    if (native.kind === 'plane' && quick.kind === 'plane') {
      expect(acuteAngle(quick.normal, native.normal)).toBeLessThan(0.001)
      expect(acuteAngle(quick.nativeBasisDirection, native.nativeBasisDirection)).toBeLessThan(0.001)
      native.nativeDisplaySize.forEach((halfSpan, i) => expect(Math.abs(quick.nativeDisplaySize[i] - halfSpan)).toBeLessThan(0.001))
    }
    if (native.kind === 'sphere' && quick.kind === 'sphere') expect(Math.abs(quick.radius - native.radius)).toBeLessThan(0.001)
    if (native.kind === 'cylinder' && quick.kind === 'cylinder') {
      expect(acuteAngle(native.axis, quick.axis)).toBeLessThan(0.001)
      expect(Math.abs(native.radius - quick.radius)).toBeLessThan(0.001)
      expect(Math.abs(native.length - quick.length)).toBeLessThan(0.001)
    }
    if (native.kind === 'cone' && quick.kind === 'cone') {
      expect(acuteAngle(native.axis, quick.axis)).toBeLessThan(0.001)
      expect(Math.abs(native.halfAngle - quick.halfAngle) * 180/Math.PI).toBeLessThan(0.001)
      expect(Math.abs(native.from - quick.from)).toBeLessThan(0.001)
      expect(Math.abs(native.length - quick.length)).toBeLessThan(0.001)
    }
    if (native.kind === 'line' && quick.kind === 'line') {
      const a = sub(native.end, native.start), b = sub(quick.end, quick.start)
      expect(acuteAngle(normalize(a)!, normalize(b)!)).toBeLessThan(0.002)
      expect(Math.abs(len(a) - len(b))).toBeLessThan(0.001)
      expect(Math.min(len(sub(native.start, quick.start)), len(sub(native.start, quick.end)))).toBeLessThan(0.005)
    }
  })
})
