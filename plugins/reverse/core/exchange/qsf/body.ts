// SPDX-License-Identifier: AGPL-3.0-only
import type { QsfRecord } from './container'

export interface QsfBodyFile {
  name: string
  record: number
  cache: number
  bodyCount: 1 | 2
  parts: Uint8Array[]
}

const decoder = new TextDecoder()
const guid = (bytes: Uint8Array) => Array.from(bytes.subarray(12, 28), b => b.toString(16).padStart(2, '0')).join('')

// These QSFs store each line of the Parasolid header with a uint64 length.
// After END_OF_HEADER the binary transmit stream continues to the record end.
function transmitParts(bytes: Uint8Array): Pick<QsfBodyFile, 'bodyCount' | 'parts'> | undefined {
  if (bytes.length < 132) return
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const bodyCount = view.getUint32(120, true)
  // A two-body QSF record still carries one transmit file. Keep the entire
  // stream together so both members retain their coordinates.
  if (view.getUint32(0, true) !== 0x1a2b3c30 || (bodyCount !== 1 && bodyCount !== 2)) return
  const parts: Uint8Array[] = [], lines: string[] = []
  let cursor = 124
  while (lines.length < 128 && cursor + 8 <= bytes.length) {
    const length = view.getUint32(cursor, true)
    if (view.getUint32(cursor + 4, true) !== 0 || length < 1 || length > 1024 || length > bytes.length - cursor - 8) return
    const line = bytes.subarray(cursor + 8, cursor + 8 + length)
    const label = decoder.decode(line)
    if (!label.endsWith('\n')) return
    lines.push(label)
    parts.push(line)
    cursor += 8 + length
    if (!label.startsWith('**END_OF_HEADER')) continue
    if (cursor + 9 >= bytes.length || bytes[cursor] !== 0x42 || view.getUint32(bytes.length - 4, true) !== 0x00010001) return
    const bannerLength = view.getUint32(cursor + 1, true)
    if (bannerLength < 15 || bannerLength > bytes.length - cursor - 9) return
    if (!lines[0].startsWith('**ABCDEFGHIJKLMNOPQRSTUVWXYZ') || !lines[1]?.startsWith('**PARASOLID ') ||
        !lines.includes('FORMAT=binary;\n') || !lines.includes('GUISE=transmit;\n') ||
        !decoder.decode(bytes.subarray(cursor + 5, cursor + 20)).startsWith(': TRANSMIT FILE')) return
    parts.push(bytes.subarray(cursor))
    return { bodyCount, parts }
  }
}

export function embeddedQsfBodies(records: QsfRecord[]): QsfBodyFile[] {
  const owners = new Map<string, number[]>(), caches = new Map<string, number[]>()
  records.forEach((r, i) => {
    if (r.bytes.length < 28) return
    const map = r.type === 48 ? caches : owners
    const id = guid(r.bytes), entries = map.get(id)
    if (entries) entries.push(i)
    else map.set(id, [i])
  })
  const files: QsfBodyFile[] = []
  records.forEach(({ type, bytes }, record) => {
    if (type !== 24 || bytes.length < 152) return
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    const chars = v.getUint32(120, true), end = 124 + chars * 2, id = guid(bytes)
    const linked = caches.get(id)
    if (v.getUint32(0, true) !== 0x1a2b3c18 || chars > 4096 || end + 16 > bytes.length ||
        /^0+$/.test(id) || owners.get(id)?.length !== 1 || linked?.length !== 1 ||
        !bytes.subarray(12, 28).every((byte, i) => byte === bytes[end + i])) return
    const transmit = transmitParts(records[linked[0]].bytes)
    if (!transmit) return
    const name = new TextDecoder('utf-16le').decode(bytes.subarray(124, end))
    files.push({ name: name || 'CAD body', record, cache: linked[0], ...transmit })
  })
  return files
}
