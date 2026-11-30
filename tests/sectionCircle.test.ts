import { describe, expect, it } from 'vitest'
import type { Vec2 } from '../src/core/flat/types'
import { sectionFrameAlong, worldCutAxis } from '../src/core/section/frame'
import { buildSectionStation, defaultMultipleSectionSettings, sectionCloudOrder } from '../src/core/section/multiple'
import { fitSectionCircle } from '../src/core/section/sectionCircle'

describe('section circle reconstruction', () => {
  it('reconstructs a measured triangular prism section from its three supports', () => {
    const measured: Vec2[] = [[-1, -1], [3.5, 0], [8, 1], [5, 3.5], [2, 6], [0.5, 2.5], [-1, -1]]
    const fit = fitSectionCircle(measured)!
    expect(fit.center[0]).toBeCloseTo(2.2382922159186927, 8)
    expect(fit.center[1]).toBeCloseTo(1.6151376643728945, 8)
    expect(fit.radius).toBeCloseTo(4.1623889149503235, 8)
    expect(fit.usedPoints).toBe(measured.length)
    expect(fit.sigma).toBeGreaterThan(1)
  })

  it('constructs a circle directly from three noncollinear points', () => {
    const fit = fitSectionCircle([[3, 6], [5, 4], [3, 2]])!
    expect(fit.center).toEqual([3, 4])
    expect(fit.radius).toBe(2)
    expect(fit.sigma).toBe(0)
  })

  it('rejects insufficient and collinear sections', () => {
    expect(fitSectionCircle([[0, 0], [1, 0]])).toBeNull()
    expect(fitSectionCircle([[0, 0], [1, 1], [2, 2]])).toBeNull()
    expect(fitSectionCircle([[0, 0], [1, 1], [2, 2], [3, 3]])).toBeNull()
  })

  it('visits cloud cells in spatial order to resolve equally good measured supports', () => {
    const input: number[] = []
    const zLayers = [-7, -4.9, -1.1, 0.3, 4.9, 6.9, 10.3, 15.1]
    for (const [layer, z] of zLayers.entries()) {
      const n = 32 + 2 * layer, radius = 10 + 2 * layer
      for (let j = 0; j < n; j++) {
        const angle = 2 * Math.PI * j / n
        input.push(Number((radius * Math.cos(angle)).toFixed(7)), Number((radius * Math.sin(angle)).toFixed(7)), z)
      }
    }
    const positions = Float32Array.from(input), order = sectionCloudOrder(positions)
    const frame = sectionFrameAlong(worldCutAxis('z'), 0)!
    const station = buildSectionStation(positions, new Uint32Array(), frame,
      { ...defaultMultipleSectionSettings, reconstruction: 'circle', cloudCapture: 2 }, true, order)
    expect(station.cut.points.length / 3).toBe(74)
    expect(station.cut.points[0]).toBe(positions[3 * 109])
    expect(station.cut.points[1]).toBe(positions[3 * 109 + 1])
    expect(station.curves).toHaveLength(1)
    const fit = station.curves[0]
    expect(fit.kind).toBe('circle')
    if (fit.kind !== 'circle') return
    expect(fit.center[0]).toBeCloseTo(0.2902607014777363, 8)
    expect(fit.center[1]).toBeCloseTo(-0.3912121314867498, 8)
    expect(fit.radius).toBeCloseTo(15.513759841264049, 8)
  })

  it('retains the weight of multiple cloud returns projected to the same position', () => {
    const positions = Float32Array.from([1, 3, 0, 1, 3, 0.01, -4, 0, 0, 4, 0, 0, 2, -2, 0])
    const frame = sectionFrameAlong(worldCutAxis('z'), 0)!
    const station = buildSectionStation(positions, new Uint32Array(), frame,
      { ...defaultMultipleSectionSettings, reconstruction: 'circle' }, true)
    expect(station.cut.points.length / 3).toBe(5)
    expect(station.curves[0].usedPoints).toBe(5)
  })
})
