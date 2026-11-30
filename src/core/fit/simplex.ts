// SPDX-License-Identifier: AGPL-3.0-only
/** Nelderâ€“Mead search for a nonnegative geometric residual. Each coordinate
 *  starts on its lower-cost side. The evaluation budget covers complete search
 *  steps after initialization. */
export function minimizeSimplex(
  initial: number[],
  cost: (point: number[]) => number,
  maxIterations = 1200,
  maxEvaluations = Infinity,
): number[] {
  const dimensions = initial.length
  let evaluations = 0
  const evaluate = (point: number[]) => {
    evaluations++
    return { point, cost: cost(point) }
  }
  const vertices = [evaluate(initial.slice())]
  for (let i = 0; i < dimensions; i++) {
    const increment = 0.0025 * (Math.abs(initial[i]) > 1e-7 ? Math.abs(initial[i]) : 1)
    const above = initial.slice(), below = initial.slice()
    above[i] += increment
    below[i] -= increment
    const plus = evaluate(above), minus = evaluate(below)
    vertices.push(plus.cost < minus.cost ? plus : minus)
  }
  evaluations = 0
  for (let iteration = 0; iteration < maxIterations && evaluations < maxEvaluations; iteration++) {
    vertices.sort((a, b) => a.cost - b.cost)
    const best = vertices[0], worst = vertices[dimensions]
    const spread = worst.cost - best.cost
    if (spread <= 1e-10 * Math.max(1e-24, (worst.cost + best.cost) * 0.5)) break
    const middle = Array<number>(dimensions).fill(0)
    for (let i = 0; i < dimensions; i++) {
      for (let j = 0; j < dimensions; j++) middle[j] += vertices[i].point[j]
    }
    for (let j = 0; j < dimensions; j++) middle[j] /= dimensions
    const trial = (amount: number) => evaluate(middle.map((value, j) =>
      (1 + amount) * value - amount * worst.point[j]))
    const reflected = trial(1)
    if (reflected.cost < best.cost) {
      const expanded = trial(2)
      vertices[dimensions] = expanded.cost < reflected.cost ? expanded : reflected
    } else if (reflected.cost < vertices[dimensions - 1].cost) {
      vertices[dimensions] = reflected
    } else {
      const outside = reflected.cost < worst.cost
      const contracted = trial(outside ? 0.5 : -0.5)
      if (outside ? contracted.cost <= reflected.cost : contracted.cost < worst.cost) {
        vertices[dimensions] = contracted
      } else {
        for (let i = 1; i <= dimensions; i++) {
          vertices[i] = evaluate(vertices[i].point.map((value, j) =>
            best.point[j] + (value - best.point[j]) * 0.5))
        }
      }
    }
  }
  return vertices.reduce((a, b) => a.cost <= b.cost ? a : b).point
}
