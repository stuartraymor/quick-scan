// SPDX-License-Identifier: AGPL-3.0-only
import { splinePathSpans } from '../elements/pathCurves'
import { solveLinear } from '../fit/linalg'
import { approximateSectionControls } from './sectionApproximate'
import { fitSectionCircle } from './sectionCircle'
import { arcLength } from '../flat/spline'
import type { FlatFit, FlatSplineFit, Vec2 } from '../flat/types'
import type { SectionFrame } from './frame'
import type { MultipleSectionSettings } from './multiple'
import { projectCut, type SectionCut } from './slice'

const distance = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1])
const lerp = (a: Vec2, b: Vec2, t: number): Vec2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
const advance = (a: Vec2, dir: Vec2, h: number): Vec2 => [a[0] + dir[0] * h, a[1] + dir[1] * h]
/** Input includes the duplicate endpoint of closed chains. */
function chainDistances(points: Vec2[]): number[] {
  const lengths = [0]
  for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1] + distance(points[i], points[i - 1]))
  return lengths
}

function equallySpaced(points: Vec2[], lengths: number[], count: number, closed: boolean): Vec2[] {
  let segment = 1
  const end = lengths.length - 1
  return Array.from({ length: count }, (_, i) => {
    const s = lengths[end] * i / (closed ? count : count - 1)
    while (segment < end && lengths[segment] < s) segment++
    return lerp(points[segment - 1], points[segment], (s - lengths[segment - 1]) / (lengths[segment] - lengths[segment - 1]))
  })
}

type Cubic = [Vec2, Vec2, Vec2, Vec2]

export function periodicSectionSpline(control: readonly Vec2[], knots?: readonly number[]): FlatSplineFit {
  if (control.length < 3) throw new Error('A closed spline needs three control points.')
  if (knots) {
    const n = control.length
    const period = knots[n] - knots[0]
    const expanded = [
      ...knots.slice(n - 3, n).map(k => k - period), ...knots, ...knots.slice(1, 4).map(k => k + period),
    ]
    const fit = sectionSplineSpans([...control, ...control.slice(0, 3)], knots, expanded, true)
    fit.periodicPoles = Array.from(control)
    fit.periodicKnots = Array.from(knots)
    return fit
  }
  const points: Vec2[] = [], tangents: Vec2[] = [], poles: Cubic[] = []
  for (let i = 0; i < control.length; i++) {
    const a = control[i], b = control[(i + 1) % control.length], c = control[(i + 2) % control.length]
    points.push([(a[0] + 4 * b[0] + c[0]) / 6, (a[1] + 4 * b[1] + c[1]) / 6])
    tangents.push([(c[0] - a[0]) / 2, (c[1] - a[1]) / 2])
  }
  for (let i = 0; i < points.length; i++) {
    const next = (i + 1) % points.length
    poles.push([points[i], advance(points[i], tangents[i], 1 / 3), advance(points[next], tangents[next], -1 / 3), points[next]])
  }
  const fit: FlatSplineFit = {
    kind: 'spline', periodicPoles: Array.from(control), closed: true, points, tangents, fixed: points.map(() => false),
    length: 0, sigma: 0, usedPoints: control.length, beziers: { poles, spans: points.map(() => 1) },
  }
  fit.length = arcLength(fit)
  return fit
}

/** Both winding and starting vertex vary with mesh triangle ordering. Use the
 * leftmost knot on the sheet and CCW travel for a reproducible closed fit. */
function canonicalLoop(loop: Vec2[], clockwise: boolean): Vec2[] {
  const n = loop.length - 1
  let start = 0, area = 0
  for (let i = 0; i < n; i++) {
    const p = loop[i], q = loop[i + 1]
    area += p[0] * q[1] - p[1] * q[0]
    if (p[0] < loop[start][0] || (p[0] === loop[start][0] && p[1] < loop[start][1])) start = i
  }
  return Array.from({ length: n + 1 }, (_, i) => loop[(n + start + ((area < 0) !== clockwise ? -i : i)) % n])
}

function clampedBasis(t: number, span: number, knots: number[]): number[] {
  const w = [1, 0, 0, 0]
  for (let degree = 1; degree <= 3; degree++) {
    let saved = 0
    for (let j = 0; j < degree; j++) {
      const a = t - knots[span + 1 - degree + j], b = knots[span + j + 1] - t
      const v = w[j] / (a + b)
      w[j] = saved + b * v
      saved = a * v
    }
    w[degree] = saved
  }
  return w
}

function sectionSplineSpans(control: Vec2[], knots: readonly number[], expanded: number[], closed: boolean): FlatSplineFit {
  const data = [3, control.length, knots[0], knots[knots.length - 1], ...control.flatMap(p => [...p, 0]), ...control.map(() => 1), ...expanded]
  const spans = splinePathSpans(data)
  const xy = (p: number[]): Vec2 => [p[0], p[1]]
  const poles: Cubic[] = spans.map(span => {
    const a = xy(span.point(0)), b = xy(span.point(1))
    return [a, advance(a, xy(span.derivative(0)), 1 / 3), advance(b, xy(span.derivative(1)), -1 / 3), b]
  })
  const points = poles.map(p => p[0])
  if (!closed) points.push(poles[poles.length - 1][3])
  const tangents = spans.map(s => xy(s.derivative(0)))
  if (!closed) tangents.push(xy(spans[spans.length - 1].derivative(1)))
  const fit: FlatSplineFit = {
    kind: 'spline', closed, points, tangents, fixed: points.map(() => false), sigma: 0, length: 0, usedPoints: 0,
    ...(!closed && { sectionControls: { poles: control, knots: Array.from(knots) } }), beziers: { poles, spans: knots.slice(1).map((v, i) => v - knots[i]) },
  }
  fit.length = arcLength(fit)
  return fit
}

/** Centripetal parameters; each data point constrains four poles. Closed
 * curves include the repeated seam. Open cubics have two additional poles,
 * so the requested point count is also their number of distinct knots. */
function fitCountedSection(input: Vec2[], knotCount: number, closed: boolean, joined: boolean, clockwise: boolean): FlatSplineFit {
  let data: Vec2[]
  if (closed && !joined) {
    data = canonicalLoop(input, clockwise)
  } else {
    data = joined ? input.slice(0, -1) : input
    const first = data[0], last = data[data.length - 1]
    if (first[0] > last[0] || (first[0] === last[0] && first[1] > last[1])) data = data.slice().reverse()
    if (joined) data = [...data, data[0]]
  }
  const count = closed ? knotCount : knotCount + 2
  const knots = Array.from({ length: knotCount }, (_, i) => i / (knotCount - 1))
  const expanded = [0, 0, 0, ...knots, 1, 1, 1]
  const samples = () => {
    const uniform = equallySpaced(data, chainDistances(data), count * 2, closed)
    if (closed) uniform.push(uniform[0])
    return uniform
  }
  if (data.length <= count) data = samples()
  for (let attempt = 0; attempt < 2; attempt++) {
    const run = [0]
    for (let i = 1; i < data.length; i++) run.push(run[i - 1] + Math.sqrt(distance(data[i - 1], data[i])))
    const gram = new Float64Array(count * count), x = new Float64Array(count), y = new Float64Array(count)
    const total = run[run.length - 1]
    for (let i = 0; i < data.length; i++) {
      const t = run[i] / total
      const at = closed ? t * count : t * (knotCount - 1)
      const span = closed ? Math.floor(at) : Math.min(knotCount - 2, Math.floor(at))
      const u = at - span, v = 1 - u
      const w = closed ? [v ** 3 / 6, (3 * u ** 3 - 6 * u * u + 4) / 6, (3 * v ** 3 - 6 * v * v + 4) / 6, u ** 3 / 6]
        : clampedBasis(t, span + 3, expanded)
      for (let a = 0; a < 4; a++) {
        const j = (span + a) % count
        for (let b = 0; b < 4; b++) gram[j * count + (span + b) % count] += w[a] * w[b]
        x[j] += w[a] * data[i][0]
        y[j] += w[a] * data[i][1]
      }
    }
    const px = solveLinear(count, gram.slice(), x), py = solveLinear(count, gram, y)
    if (px && py) {
      const control = Array.from(px, (a, j): Vec2 => [a, py[j]])
      const fit = closed ? periodicSectionSpline(control) : sectionSplineSpans(control, knots, expanded, false)
      fit.usedPoints = input.length - Number(closed)
      return fit
    }
    // A sparse, irregular scan can leave whole knot spans unconstrained.
    if (attempt === 0) data = samples()
  }
  throw new Error('Cannot fit this number of points to the section contour.')
}

function clockwiseContour(cut: SectionCut, frame: SectionFrame, chain: number): boolean {
  // Viewed down the plane normal, the material is on the left of a
  // reconstructed rim. A hole therefore runs in the opposite sense from
  // its enclosing boundary. Section normals point away from the material.
  if (!cut.normals) return false
  let twiceArea = 0, outward = 0
  const [nx, ny, nz] = frame.normal
  for (let i = cut.offsets[chain]; i + 1 < cut.offsets[chain + 1]; i++) {
    const j = i * 3, p = cut.points, side = cut.normals
    const x = p[j] - frame.origin[0], y = p[j + 1] - frame.origin[1], z = p[j + 2] - frame.origin[2]
    const dx = p[j + 3] - p[j], dy = p[j + 4] - p[j + 1], dz = p[j + 5] - p[j + 2]
    twiceArea += nx * (y * dz - z * dy) + ny * (z * dx - x * dz) + nz * (x * dy - y * dx)
    outward += (dy * nz - dz * ny) * (side[j] + side[j + 3]) +
      (dz * nx - dx * nz) * (side[j + 1] + side[j + 4]) + (dx * ny - dy * nx) * (side[j + 2] + side[j + 5])
  }
  return outward !== 0 && (outward < 0) !== (twiceArea < 0)
}

export function reconstructSection(cut: SectionCut, frame: SectionFrame, settings: MultipleSectionSettings, raw: SectionCut = cut): FlatFit[] {
  if (settings.reconstruction === 'none') return []
  if (settings.reconstruction === 'approximate' && !(Number.isFinite(settings.tolerance) && settings.tolerance > 0)) {
    throw new Error('Enter a positive approximation tolerance.')
  }
  if (settings.reconstruction === 'points' && (!Number.isInteger(settings.pointCount) || settings.pointCount < 3 || settings.pointCount > 500)) {
    throw new Error('Enter a whole number of fit points between 3 and 500.')
  }
  const flat = projectCut(cut, frame), curves: FlatFit[] = [], circlePoints: Vec2[] = []
  for (let c = 0; c < flat.offsets.length - 1; c++) {
    const pts: Vec2[] = []
    for (let i = flat.offsets[c]; i < flat.offsets[c + 1]; i++) {
      const p: Vec2 = [flat.points[2 * i], flat.points[2 * i + 1]]
      if (!pts.length || distance(pts[pts.length - 1], p) > 1e-9) pts.push(p)
    }
    if (pts.length < 2) continue
    const closed = pts.length >= 4 && distance(pts[0], pts[pts.length - 1]) < 1e-9
    if (settings.reconstruction === 'circle') {
      const ordered = closed ? canonicalLoop(pts, false) : pts
      for (const point of ordered) circlePoints.push(point)
    } else if (settings.reconstruction === 'points') {
      const joined = cut.offsets[c + 1] - cut.offsets[c] !== raw.offsets[c + 1] - raw.offsets[c]
      curves.push(fitCountedSection(pts, settings.pointCount, closed, joined, closed && !joined && clockwiseContour(raw, frame, c)))
    } else {
      const controls = approximateSectionControls(pts, closed, settings.tolerance)
      if (!controls) continue
      const { poles, knots } = controls
      const first = knots[0], last = knots[knots.length - 1]
      const fit = controls.closed ? periodicSectionSpline(poles, knots)
        : sectionSplineSpans(poles, knots, [first, first, first, ...knots, last, last, last], false)
      fit.usedPoints = pts.length - Number(closed)
      curves.push(fit)
    }
  }
  // Circle reconstructs the whole station, including disconnected scan rims.
  if (circlePoints.length) {
    const circle = fitSectionCircle(circlePoints)
    if (circle) curves.push(circle)
  }
  return curves
}

