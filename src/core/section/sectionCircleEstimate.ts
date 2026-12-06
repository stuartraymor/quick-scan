// SPDX-License-Identifier: AGPL-3.0-only
import { fitCircle2d } from '../fit/circle2d'
import type { Vec2 } from '../flat/types'

type Parameters = [number, number, number]

/** Algebraic start followed by a three-parameter Nelder-Mead radial fit. */
export function estimateSectionCircle(points: readonly Vec2[]): { center: Vec2; radius: number } | null {
  const seed = fitCircle2d(points.map(p => p[0]), points.map(p => p[1]), undefined, 'algebraic')
  if (!seed) return null
  const start: Parameters = [seed.cu, seed.cv, seed.r]
  const loss = ([cx, cy, radius]: Parameters) => {
    let sum = 0
    for (const p of points) {
      const dx = p[0] - cx, dy = p[1] - cy
      const residual = Math.sqrt(dx * dx + dy * dy) - Math.abs(radius)
      sum += residual * residual
    }
    return sum
  }
  const simplex = [{ p: start, loss: loss(start) }]
  for (let axis = 0; axis < 3; axis++) {
    const step = 0.0025 * (Math.abs(start[axis]) < 2 ** -23 ? 1 : start[axis])
    const positive: Parameters = [...start], negative: Parameters = [...start]
    positive[axis] += step
    negative[axis] -= step
    const up = loss(positive), down = loss(negative)
    simplex.push(up <= down ? { p: positive, loss: up } : { p: negative, loss: down })
  }
  let evaluations = 0
  while (evaluations <= 500) {
    simplex.sort((a, b) => a.loss - b.loss)
    const [best, , secondWorst, worst] = simplex
    if (2 * (worst.loss - best.loss) <= 1e-6 * (worst.loss + best.loss)) break
    const mean: Parameters = [0, 0, 0]
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) mean[j] += simplex[i].p[j] / 3
    const sample = (fraction: number) => {
      const p: Parameters = [...mean]
      for (let j = 0; j < 3; j++) p[j] += fraction * (worst.p[j] - mean[j])
      evaluations++
      return { p, loss: loss(p) }
    }
    const reflected = sample(-1)
    if (reflected.loss <= best.loss) {
      const expanded = sample(-2)
      simplex[3] = expanded.loss < reflected.loss ? expanded : reflected
    } else if (reflected.loss < secondWorst.loss) {
      simplex[3] = reflected
    } else {
      const outside = reflected.loss < worst.loss
      const contracted = sample(outside ? -0.5 : 0.5)
      if (contracted.loss < (outside ? reflected.loss : worst.loss)) simplex[3] = contracted
      else {
        if (outside) simplex[3] = reflected
        for (let i = 1; i < simplex.length; i++) {
          const p: Parameters = [...simplex[i].p]
          for (let j = 0; j < 3; j++) p[j] = (p[j] + best.p[j]) / 2
          simplex[i] = { p, loss: loss(p) }
          evaluations++
        }
      }
    }
  }
  const best = simplex.reduce((a, b) => a.loss < b.loss ? a : b).p
  return { center: [best[0], best[1]], radius: Math.abs(best[2]) }
}
