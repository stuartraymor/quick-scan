// SPDX-License-Identifier: AGPL-3.0-only
// The triangles of the scan put away with Hide Selected / Isolate, as a
// project keeps them: one bit a triangle, in the order the scan's file gives
// its triangles. The drawn index is no use for that — the picking BVH
// reorders it each time it is built — so what is hidden is found by matching
// the triangles still drawn against the file's own list.

/** The hidden triangles as the project file holds them. */
export interface HiddenTrianglesJson {
  /** How many triangles the scan has: a mask made on another scan is not put on. */
  triangles: number
  /** How many of them are hidden. */
  hidden: number
  /** One bit a triangle, set where it is hidden, low bit first, as base64. */
  mask: string
}

const hashOf = (a: number, b: number, c: number): number => {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b)
  h = Math.imul((h ^ (h >>> 15)) + b, 0xc2b2ae35)
  h = Math.imul((h ^ (h >>> 13)) + c, 0x27d4eb2f)
  return (h ^ (h >>> 16)) >>> 0
}

function triangleSlots(triangles: ArrayLike<number>): Uint32Array {
  const count = Math.floor(triangles.length / 3)
  let size = 16
  while (size < count * 2) size *= 2
  const slots = new Uint32Array(size)
  for (let t = 0; t < count; t++) {
    let at = hashOf(triangles[t * 3], triangles[t * 3 + 1], triangles[t * 3 + 2]) & (size - 1)
    while (slots[at] !== 0) at = (at + 1) & (size - 1)
    slots[at] = t + 1
  }
  return slots
}

/** Find an ordered corner triple in source order. For coincident duplicates,
 * the first matching triangle is the same one a sequential lookup finds. */
export function triangleLookup(triangles: ArrayLike<number>): (a: number, b: number, c: number) => number | null {
  const slots = triangleSlots(triangles)
  const mask = slots.length - 1
  return (a, b, c) => {
    let at = hashOf(a, b, c) & mask
    for (let s = slots[at]; s !== 0; at = (at + 1) & mask, s = slots[at]) {
      const k = 3 * (s - 1)
      if (triangles[k] === a && triangles[k + 1] === b && triangles[k + 2] === c) return s - 1
    }
    return null
  }
}

/** Which of `full`'s triangles `shown` leaves out: a byte a triangle, 1 where
 *  it is hidden. Both are corner triples, and a triangle is the same one
 *  when its three corners are, in their order — the BVH moves whole
 *  triangles and leaves each as it is written. A triangle written twice is
 *  two triangles: one shown hides one of them. */
export function hiddenMaskOf(full: ArrayLike<number>, shown: ArrayLike<number>): Uint8Array {
  const total = Math.floor(full.length / 3)
  const count = Math.floor(shown.length / 3)
  const mask = new Uint8Array(total)
  if (count >= total) return mask
  if (count === 0) return mask.fill(1)
  // An open-addressed table of the shown triangles, each slot a triangle's
  // number plus one; a triangle found is taken out of the table's reckoning
  // by its `used` flag, so a second copy in `full` looks further.
  const slots = triangleSlots(shown)
  const size = slots.length
  const used = new Uint8Array(count)
  for (let t = 0; t < total; t++) {
    const a = full[t * 3]
    const b = full[t * 3 + 1]
    const c = full[t * 3 + 2]
    let at = hashOf(a, b, c) & (size - 1)
    let found = false
    for (let s = slots[at]; s !== 0; at = (at + 1) & (size - 1), s = slots[at]) {
      const k = s - 1
      if (used[k] === 0 && shown[k * 3] === a && shown[k * 3 + 1] === b && shown[k * 3 + 2] === c) {
        used[k] = 1
        found = true
        break
      }
    }
    if (!found) mask[t] = 1
  }
  return mask
}

/** The corners of the triangles a mask leaves shown, in `full`'s order. */
export function shownTriangles(full: ArrayLike<number>, mask: Uint8Array): Uint32Array {
  let kept = 0
  for (let t = 0; t < mask.length; t++) if (mask[t] === 0) kept++
  const out = new Uint32Array(kept * 3)
  let o = 0
  for (let t = 0; t < mask.length; t++) {
    if (mask[t] !== 0) continue
    out[o++] = full[t * 3]
    out[o++] = full[t * 3 + 1]
    out[o++] = full[t * 3 + 2]
  }
  return out
}

/** A mask as the file holds it, or null when it hides nothing. */
export function packHidden(mask: Uint8Array): HiddenTrianglesJson | null {
  const bytes = new Uint8Array(Math.ceil(mask.length / 8))
  let hidden = 0
  for (let t = 0; t < mask.length; t++) {
    if (mask[t] === 0) continue
    hidden++
    bytes[t >> 3] |= 1 << (t & 7)
  }
  if (hidden === 0) return null
  let text = ''
  const CHUNK = 0x6000
  for (let i = 0; i < bytes.length; i += CHUNK) text += String.fromCharCode(...bytes.subarray(i, i + CHUNK))
  return { triangles: mask.length, hidden, mask: btoa(text) }
}

/** The mask a file holds, for a scan of `triangles` triangles — or null
 *  when it was made on another scan, hides nothing or everything, or is not
 *  a mask at all: the scan then opens whole. */
export function unpackHidden(json: unknown, triangles: number): Uint8Array | null {
  const j = json as Partial<HiddenTrianglesJson> | null
  if (!j || typeof j !== 'object' || j.triangles !== triangles || typeof j.mask !== 'string') return null
  let text: string
  try {
    text = atob(j.mask)
  } catch {
    return null
  }
  if (text.length !== Math.ceil(triangles / 8)) return null
  const mask = new Uint8Array(triangles)
  let hidden = 0
  for (let t = 0; t < triangles; t++) {
    if ((text.charCodeAt(t >> 3) >> (t & 7)) & 1) {
      mask[t] = 1
      hidden++
    }
  }
  return hidden === 0 || hidden === triangles ? null : mask
}
