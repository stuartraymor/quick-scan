// SPDX-License-Identifier: AGPL-3.0-only
import type { Vec3 } from '../types'

interface Cell {
  lo: Vec3
  hi: Vec3
  ids: ArrayLike<number>
  terminal?: boolean
}

function middle(lo: Vec3, hi: Vec3): Vec3 {
  return [Math.fround((lo[0] + hi[0]) / 2), Math.fround((lo[1] + hi[1]) / 2), Math.fround((lo[2] + hi[2]) / 2)]
}

/** One measured vertex nearest each occupied cell center, at the first
 *  complete octree level containing at least 20,000 occupied cells. */
export function extractFitSample(positions: Float32Array, selection: Uint32Array): Uint32Array {
  const target = 20_000
  if (selection.length <= target) return selection
  const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity]
  for (const id of selection) {
    for (let j = 0; j < 3; j++) {
      const value = positions[id * 3 + j]
      lo[j] = Math.min(lo[j], value)
      hi[j] = Math.max(hi[j], value)
    }
  }
  let cells: Cell[] = [{ lo, hi, ids: selection }]
  while (cells.length < target) {
    const next: Cell[] = []
    let canRefine = false
    for (const cell of cells) {
      if (cell.terminal) { next.push(cell); continue }
      const mid = middle(cell.lo, cell.hi)
      const buckets: number[][] = []
      for (let i = 0; i < cell.ids.length; i++) {
        const id = cell.ids[i], j = id * 3
        const code = Number(positions[j] >= mid[0]) + 2 * Number(positions[j + 1] >= mid[1]) + 4 * Number(positions[j + 2] >= mid[2])
        ;(buckets[code] ??= []).push(id)
      }
      for (let code = 0; code < 8; code++) {
        const ids = buckets[code]
        if (!ids) continue
        const low: Vec3 = [...cell.lo], high: Vec3 = [...cell.hi]
        for (let j = 0; j < 3; j++) {
          if (code & (1 << j)) low[j] = mid[j]
          else high[j] = mid[j]
        }
        const terminal = ids.length === 1 || low.every((v, j) => v === cell.lo[j] && high[j] === cell.hi[j])
        if (!terminal) canRefine = true
        next.push({ lo: low, hi: high, ids, terminal })
      }
    }
    cells = next
    if (!canRefine) break
  }
  return Uint32Array.from(cells, cell => {
    const mid = middle(cell.lo, cell.hi)
    let best = cell.ids[0], nearest = Infinity
    for (let i = 0; i < cell.ids.length; i++) {
      const id = cell.ids[i], j = id * 3
      const distance = (positions[j] - mid[0]) ** 2 + (positions[j + 1] - mid[1]) ** 2 + (positions[j + 2] - mid[2]) ** 2
      if (distance < nearest) { nearest = distance; best = id }
    }
    return best
  })
}
