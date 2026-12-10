// SPDX-License-Identifier: AGPL-3.0-only
import { expect, it } from 'vitest'
import { ReKernel } from '../core/kernel'

it('measures a sharply curved parabolic sheet against its analytic area', async () => {
  const k = await ReKernel.load()
  await k.prepareAreaMeasurement()
  const height = 12, width = 10
  // Sweep the quadratic Bezier from x=-1 to 1 with z=height*x*x across a constant width.
  const sheet = k.surfaceFromControlNet({
    u: { degree: 2, count: 3, knots: [0, 1], mults: [3, 3] },
    v: { degree: 1, count: 2, knots: [0, 1], mults: [2, 2] },
    poles: [-1, 0, 1].flatMap(x => [0, width].map(y => [x, y, x === 0 ? -height : height])),
  })
  try {
    const slope = 2 * height
    const area = width * (Math.hypot(1, slope) + Math.asinh(slope) / slope)
    const measured = k.inspectionArea(sheet)
    expect(measured.areaWarning).toBeUndefined()
    expect(measured.area).toBeCloseTo(area, 4)
    expect(k.faceCount(sheet)).toBe(1)
  } finally { k.release(sheet) }
}, 30_000)
