// SPDX-License-Identifier: AGPL-3.0-only
import type { ParsedMesh } from '../types'

/** One XYZ sample per non-empty line, in the order recorded by the scanner. */
export function parseASC(buffer: ArrayBuffer): ParsedMesh {
  const text = new TextDecoder().decode(buffer)
  let positions = new Float32Array(3 * 4096)
  let length = 0
  let lineNumber = 0
  for (let start = 0; start < text.length;) {
    const newline = text.indexOf('\n', start)
    const line = text.slice(start, newline < 0 ? text.length : newline).trim()
    start = newline < 0 ? text.length : newline + 1
    lineNumber++
    if (!line || line.startsWith('#') || line.startsWith('//')) continue
    const values = line.split(/\s+/)
    const coords = values.slice(0, 3).map(Number)
    if (coords.length !== 3 || !coords.every(Number.isFinite)) {
      throw new Error(`Invalid XYZ coordinates on line ${lineNumber}.`)
    }
    if (length === positions.length) {
      const grown = new Float32Array(positions.length * 2)
      grown.set(positions)
      positions = grown
    }
    positions.set(coords, length)
    length += 3
  }
  if (!length) throw new Error('The point cloud has no XYZ samples.')
  return { kind: 'points', positions: positions.slice(0, length) }
}
