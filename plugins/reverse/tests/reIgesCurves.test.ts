// SPDX-License-Identifier: AGPL-3.0-only
// The curves the model's IGES carries beside its faces (1.3.96): the
// visible sketches' lines, arcs and splines where they lie in the part,
// and the fitted lines. The reference application writes them into its
// IGES (and into no other format), as members of the file's one group.

import { describe, expect, it, vi } from 'vitest'
import { MAP_Z_TO_Y } from '../../../src/core/exportModel'
import { parseIges, type IgesEntity } from '../core/exchange/igesFile'
import { igesToStep } from '../core/exchange/igesToStep'
import { stepToIges, type IgesLooseCurve } from '../core/exchange/stepToIges'
import { ReKernel } from '../core/kernel'
import { sketchCurves3d } from '../core/sketchExport'

vi.setConfig({ testTimeout: 180_000 })

type V = [number, number, number]
const META = { product: 'part', fileName: 'part.igs' }
// The OYZ plane 5 mm out along X: u = +Y, v = +Z, normal +X.
const side = { origin: [5, 0, 0] as V, normal: [1, 0, 0] as V, basisU: [0, 1, 0] as V, basisV: [0, 0, 1] as V }
const nums = (e: IgesEntity) => e.params.map(Number)
const ofType = (text: string, type: number) => [...parseIges(text).entities.values()].filter((e) => e.type === type)
/** A point of an arc's own plane, through the arc's transformation. */
function placed(text: string, arc: IgesEntity, x: number, y: number): V {
  const m = nums(parseIges(text).entities.get(arc.transform)!)
  const z = Number(arc.params[0])
  return [m[0] * x + m[1] * y + m[2] * z + m[3], m[4] * x + m[5] * y + m[6] * z + m[7], m[8] * x + m[9] * y + m[10] * z + m[11]]
}
const near = (a: readonly number[], b: readonly number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 9))

describe('a sketch’s curves where they lie in the part', () => {
  it('places lines, circles and arcs on the sketch’s plane, and leaves out points and construction', () => {
    const curves = sketchCurves3d([
      {
        name: 'Side',
        frame: side,
        entities: [
          { id: 1, kind: 'line', a: [1, 2], b: [3, 4] },
          { id: 2, kind: 'circle', c: [10, 20], r: 4 },
          { id: 3, kind: 'arc', c: [0, 0], r: 2, start: Math.PI / 2, sweep: -Math.PI / 2 },
          { id: 4, kind: 'point', p: [1, 1] },
          { id: 5, kind: 'line', a: [0, 0], b: [1, 0], construction: true },
        ],
      },
    ])
    expect(curves.map((c) => c.kind)).toEqual(['line', 'arc', 'arc'])
    expect(curves[0]).toEqual({ kind: 'line', a: [5, 1, 2], b: [5, 3, 4] })
    const circle = curves[1] as Extract<IgesLooseCurve, { kind: 'arc' }>
    expect(circle.center).toEqual([5, 10, 20])
    expect([circle.x, circle.y, circle.radius, circle.to - circle.from]).toEqual([[0, 1, 0], [0, 0, 1], 4, 2 * Math.PI])
    // An arc drawn clockwise is the same arc run the other way.
    const arc = curves[2] as Extract<IgesLooseCurve, { kind: 'arc' }>
    expect(arc.from).toBeCloseTo(0, 12)
    expect(arc.to).toBeCloseTo(Math.PI / 2, 12)
  })

  it('writes a spline as the cubic it is, through its ends, and turns with Map Z to Y Axis', () => {
    const sketch = [{ name: 'Side', frame: side, entities: [{ id: 1, kind: 'spline' as const, pts: [[0, 0], [10, 5], [20, 0], [30, 8]] as [number, number][] }, { id: 2, kind: 'line' as const, a: [1, 2] as [number, number], b: [3, 4] as [number, number] }] }]
    const [spline, line] = sketchCurves3d(sketch)
    if (spline.kind !== 'spline' || line.kind !== 'line') throw new Error('kinds')
    expect(spline.degree).toBe(3)
    expect(spline.knots).toHaveLength(spline.poles.length + 4)
    near(spline.poles[0], [5, 0, 0])
    near(spline.poles[spline.poles.length - 1], [5, 30, 8])
    // (x, y, z) → (x, z, −y)
    const turned = sketchCurves3d(sketch, MAP_Z_TO_Y)
    if (turned[1].kind !== 'line' || turned[0].kind !== 'spline') throw new Error('kinds')
    near(turned[1].a, [5, 2, -1])
    near(turned[0].poles[turned[0].poles.length - 1], [5, 8, -30])
  })
})

describe('curves in the model’s IGES', () => {
  const curves: IgesLooseCurve[] = [
    { kind: 'line', a: [5, 1, 2], b: [5, 3, 4] },
    { kind: 'arc', center: [5, 10, 20], x: [0, 1, 0], y: [0, 0, 1], radius: 4, from: 0, to: Math.PI / 2 },
    { kind: 'spline', degree: 3, knots: [0, 0, 0, 0, 1, 1, 1, 1], poles: [[0, 0, 0], [1, 2, 0], [3, 2, 0], [4, 0, 0]] },
  ]

  it('are a file of their own where no body is built: each curve whole, all in one group', () => {
    const made = stepToIges('', { ...META, curves })
    expect([made.faces, made.bodies, made.curves]).toEqual([0, 0, 3])
    const file = parseIges(made.iges)
    const [line] = ofType(made.iges, 110)
    expect(nums(line)).toEqual([5, 1, 2, 5, 3, 4])
    const [arc] = ofType(made.iges, 100)
    const p = nums(arc)
    near(placed(made.iges, arc, p[1], p[2]), [5, 10, 20])
    near(placed(made.iges, arc, p[3], p[4]), [5, 14, 20])
    near(placed(made.iges, arc, p[5], p[6]), [5, 10, 24])
    const [spline] = ofType(made.iges, 126)
    expect(nums(spline).slice(0, 2)).toEqual([3, 3])
    // Members of the one group, as the reference lists a sketch's line:
    // none subordinate to a face, each named by the group.
    const [group] = ofType(made.iges, 402)
    expect(group.form).toBe(7)
    expect(nums(group)).toEqual([3, line.de, arc.de, spline.de])
    for (const e of [line, arc, spline]) expect(e.status).toBe('00020000')
    expect(file.entities.size).toBe(5) // three curves, the arc's matrix, the group
  })

  it('stand alone, in no group, where the file holds one curve only', () => {
    const made = stepToIges('', { ...META, curves: curves.slice(0, 1) })
    expect(ofType(made.iges, 402)).toHaveLength(0)
    expect(ofType(made.iges, 110)[0].status).toBe('00000000')
    expect(stepToIges('', META).curves).toBe(0)
  })

  it('follow the bodies in the same group, and the bodies read back as they were', async () => {
    const k = await ReKernel.load()
    const box = k.box([0, 0, 0], [40, 30, 10])
    const step = k.exportStep([box])
    const plain = stepToIges(step, META)
    const made = stepToIges(step, { ...META, curves })
    expect([made.faces, made.bodies, made.curves]).toEqual([plain.faces, 1, 3])
    const groups = ofType(made.iges, 402)
    const top = groups[groups.length - 1]
    const members = nums(top).slice(1)
    expect(members).toHaveLength(4)
    const file = parseIges(made.iges)
    expect(members.slice(1).map((de) => file.entities.get(de)!.type)).toEqual([110, 100, 126])
    // The faces' own edges stay subordinate to their faces.
    expect(ofType(made.iges, 110).filter((e) => e.status === '00020000')).toHaveLength(1)
    // Read back, the curves change nothing of the body.
    const back = k.importStep(igesToStep(made.iges, 'part').step)
    expect(k.faceCount(back)).toBe(6)
    expect(k.surfaceArea(back)).toBeCloseTo(k.surfaceArea(box), 6)
  })
})
