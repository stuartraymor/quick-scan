// SPDX-License-Identifier: AGPL-3.0-only
import type { TriangleGraph } from './wand'

/** Visit each edge once so a boundary vertex gets the same weighting as an
 * interior vertex. The graph joins coincident render corners at sharp edges. */
function forEachEdge(graph: TriangleGraph, visit: (a: number, b: number) => void): void {
  for (let face = 0; face < graph.count; face++) {
    for (let edge = 0; edge < 3; edge++) {
      const i = 3 * face + edge
      const neighbor = graph.next[i]
      if (neighbor >= 0 && neighbor < face) continue
      const a = graph.corners[i], b = graph.corners[3 * face + (edge + 1) % 3]
      if (a !== b) visit(a, b)
    }
  }
}

/** Mean of the neighbors' largest normal turns, in degrees. Corner-angle
 * weighting keeps one wide triangle from counting the same as a narrow sliver. */
export function segmentCurvature(graph: TriangleGraph, index: ArrayLike<number>, position: ArrayLike<number>): Float32Array {
  const normals = new Float64Array(3 * graph.vertexSpan)
  for (let face = 0; face < graph.count; face++) {
    const start = 3 * face
    for (let k = 0; k < 3; k++) {
      const a = 3 * index[start + k], b = 3 * index[start + (k + 1) % 3], c = 3 * index[start + (k + 2) % 3]
      const x = position[b] - position[a], y = position[b + 1] - position[a + 1], z = position[b + 2] - position[a + 2]
      const u = position[c] - position[a], v = position[c + 1] - position[a + 1], w = position[c + 2] - position[a + 2]
      const angle = Math.atan2(Math.hypot(y * w - z * v, z * u - x * w, x * v - y * u), x * u + y * v + z * w)
      const vertex = 3 * graph.corners[start + k]
      for (let axis = 0; axis < 3; axis++) normals[vertex + axis] += angle * graph.normals[start + axis]
    }
  }
  for (let i = 0; i < normals.length; i += 3) {
    const length = Math.hypot(normals[i], normals[i + 1], normals[i + 2])
    if (length) for (let k = 0; k < 3; k++) normals[i + k] /= length
  }
  const peak = new Float32Array(graph.vertexSpan)
  const count = new Uint32Array(graph.vertexSpan)
  forEachEdge(graph, (a, b) => {
    const i = 3 * a, j = 3 * b
    const dot = normals[i] * normals[j] + normals[i + 1] * normals[j + 1] + normals[i + 2] * normals[j + 2]
    const turn = Math.min(10, Math.acos(Math.max(-1, Math.min(1, dot))) * 180 / Math.PI)
    peak[a] = Math.max(peak[a], turn)
    peak[b] = Math.max(peak[b], turn)
    count[a]++
    count[b]++
  })
  const score = new Float32Array(graph.vertexSpan)
  forEachEdge(graph, (a, b) => { score[a] += peak[b]; score[b] += peak[a] })
  for (let v = 0; v < score.length; v++) if (count[v]) score[v] /= count[v]
  return score
}

/** Include triangles incident to a qualifying vertex and split that face
 * mask at disconnected edges. A single shared corner does not join patches. */
export function segmentLabels(graph: TriangleGraph, score: Float32Array, sensitivity: number): Int32Array {
  const labels = new Int32Array(graph.count)
  if (!score.some(value => value > 0.0001)) return labels
  const threshold = Math.max(0, Math.min(100, sensitivity)) / 10
  for (let face = 0; face < graph.count; face++) {
    const i = 3 * face
    if (Math.min(score[graph.corners[i]], score[graph.corners[i + 1]], score[graph.corners[i + 2]]) < threshold) labels[face] = -1
  }
  const queue = new Int32Array(graph.count)
  let label = 0
  for (let seed = 0; seed < labels.length; seed++) {
    if (labels[seed] !== -1) continue
    labels[seed] = ++label
    let end = 1
    queue[0] = seed
    for (let i = 0; i < end; i++) {
      for (let k = 0; k < 3; k++) {
        const neighbor = graph.next[3 * queue[i] + k]
        if (neighbor >= 0 && labels[neighbor] === -1) {
          labels[neighbor] = label
          queue[end++] = neighbor
        }
      }
    }
  }
  return labels
}
