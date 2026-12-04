// SPDX-License-Identifier: AGPL-3.0-only
/** Nelder–Mead minimization for nonnegative geometric residuals. The running
 * coordinate sums keep a reflection, and any expansion or contraction that
 * follows, relative to the same simplex face. */
export function minimizeConeSimplex(
  initial: number[],
  cost: (point: number[]) => number,
  maxIterations = 1200,
  maxEvaluations = Infinity,
  relativeTolerance = 1e-10,
): number[] {
  const n = initial.length
  const points = [initial.slice()]
  const values = [cost(initial)]
  for (let j = 0; j < n; j++) {
    const magnitude = Math.abs(initial[j])
    const step = 0.0025 * (magnitude > 1e-7 ? magnitude : 1)
    const up = initial.slice(), down = initial.slice()
    up[j] += step
    down[j] -= step
    const plus = cost(up), minus = cost(down)
    points.push(plus <= minus ? up : down)
    values.push(Math.min(plus, minus))
  }
  function coordinateSums(): number[] {
    const result = Array<number>(n).fill(0)
    for (const point of points) {
      for (let j = 0; j < n; j++) result[j] += point[j]
    }
    return result
  }
  let sums = coordinateSums()
  let evaluations = 0
  function trial(worst: number, factor: number): number {
    const faceWeight = (1 - factor) / n
    const vertexWeight = faceWeight - factor
    const original = points[worst]
    const candidate = sums.map((sum, j) => sum * faceWeight - original[j] * vertexWeight)
    const value = cost(candidate)
    evaluations++
    if (value < values[worst]) {
      for (let j = 0; j < n; j++) sums[j] += candidate[j] - original[j]
      points[worst] = candidate
      values[worst] = value
    }
    return value
  }
  for (let iteration = 0; iteration < maxIterations && evaluations < maxEvaluations; iteration++) {
    let best = 0
    let worst = values[0] > values[1] ? 0 : 1
    let nextWorst = 1 - worst
    for (let i = 0; i <= n; i++) {
      if (values[i] <= values[best]) best = i
      if (values[i] > values[worst]) {
        nextWorst = worst
        worst = i
      } else if (i !== worst && values[i] > values[nextWorst]) {
        nextWorst = i
      }
    }
    const spread = values[worst] - values[best]
    if (spread <= relativeTolerance * Math.max(1e-24, (values[worst] + values[best]) * 0.5)) break
    const reflected = trial(worst, -1)
    if (reflected <= values[best]) {
      trial(worst, 2)
    } else if (reflected >= values[nextWorst]) {
      const previous = values[worst]
      if (trial(worst, 0.5) >= previous) {
        const anchor = points[best]
        for (let i = 0; i <= n; i++) {
          if (i === best) continue
          points[i] = points[i].map((v, j) => (v + anchor[j]) * 0.5)
          values[i] = cost(points[i])
          evaluations++
        }
        sums = coordinateSums()
      }
    }
  }
  return points[values.indexOf(Math.min(...values))]
}
