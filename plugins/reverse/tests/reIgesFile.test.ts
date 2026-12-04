// SPDX-License-Identifier: AGPL-3.0-only
// The IGES file itself: what its global section may say and how it is read
// back (1.3.96). A name with a letter outside ASCII, a name longer than a
// line and a file that says nothing of its units each made a file another
// program read wrongly, or one this program read at the wrong size.

import { describe, expect, it } from 'vitest'
import { cadFileText } from '../core/exchange/cadFile'
import { igesUnitMm, parseIges, writeIges, type IgesOut } from '../core/exchange/igesFile'

const NL = String.fromCharCode(10)
const ONE: IgesOut[] = [{ type: 110, params: [0, 0, 0, 10, 0, 0] }]
const linesOf = (text: string) => text.split(/\r?\n/).filter((l) => l.length > 0)
const globalOf = (text: string) => linesOf(text).filter((l) => l[72] === 'G').map((l) => l.slice(0, 72)).join('')

/** The file with its global section put in place of the one it had. */
function withGlobal(text: string, global: string): string {
  const lines = linesOf(text)
  const g: string[] = []
  for (let i = 0; i < global.length; i += 72) g.push(global.slice(i, i + 72).padEnd(72) + 'G' + String(g.length + 1).padStart(7))
  return [...lines.filter((l) => l[72] === 'S'), ...g, ...lines.filter((l) => 'DPT'.includes(l[72]))].join(NL) + NL
}

describe('an IGES file’s global section', () => {
  it('keeps every line to 80 columns of plain ASCII, whatever the part is called', () => {
    const text = writeIges(ONE, { product: 'Pièce n° 3 — façade «été»', fileName: 'Pièce.igs', system: 'Quick Scan', author: 'Zoë' })
    const lines = linesOf(text)
    expect(lines.every((l) => l.length === 80)).toBe(true)
    // eslint-disable-next-line no-control-regex
    expect(lines.every((l) => /^[\x20-\x7e]*$/.test(l))).toBe(true)
    const file = parseIges(text)
    expect(file.global.productId).toBe('Piece n_ 3 _ facade _ete_')
    expect(file.global.fileName).toBe('Piece.igs')
    expect(file.global.author).toBe('Zoe')
    expect(file.entities.size).toBe(1)
  })

  it('writes no author as an empty field, not as a string of no characters', () => {
    const global = globalOf(writeIges(ONE, { product: 'p', fileName: 'p.igs', system: 's' }))
    expect(global).not.toMatch(/(^|,)0H/)
    const file = parseIges(writeIges(ONE, { product: 'p', fileName: 'p.igs', system: 's' }))
    expect(file.global.author).toBe('')
    expect(file.global.organization).toBe('')
    expect(file.global.unitFlag).toBe(2)
  })

  it('reads back names of every length: a string’s count is never cut by a line’s end', () => {
    for (let n = 1; n <= 160; n++) {
      const product = 'P' + 'x'.repeat(n - 1)
      const fileName = 'f' + 'y'.repeat((n * 7) % 90) + '.igs'
      const text = writeIges(ONE, { product, fileName, system: 'Quick Scan 1.3.96', author: 'a'.repeat(n % 5) })
      const lines = linesOf(text)
      expect(lines.every((l) => l.length === 80)).toBe(true)
      const g = lines.filter((l) => l[72] === 'G').map((l) => l.slice(0, 72))
      // No line ends inside "17H": a reader that takes a line at a time
      // would lose the count.
      for (const l of g) expect(/(^|,)\d+$/.test(l.trimEnd()) && /^H/.test(g[g.indexOf(l) + 1] ?? '')).toBe(false)
      const file = parseIges(text)
      expect(file.global.productId).toBe(product)
      expect(file.global.fileName).toBe(fileName)
      expect(file.global.system).toBe('Quick Scan 1.3.96')
      expect(file.global.unitFlag).toBe(2)
      expect(file.global.unitName).toBe('MM')
    }
  })

  it('takes a file that says nothing of its units as inches, the standard’s default', () => {
    const text = writeIges(ONE, { product: 'p', fileName: 'p.igs', system: 's' })
    const global = globalOf(text)
    expect(global).toContain(',2,2HMM,')
    const blank = parseIges(withGlobal(text, global.replace(',2,2HMM,', ',,,'))).global
    expect(blank.unitFlag).toBe(1)
    expect(igesUnitMm(blank)).toBe(25.4)
    // A unit named with no flag is the unit named.
    const named = parseIges(withGlobal(text, global.replace(',2,2HMM,', ',,2HCM,'))).global
    expect(named.unitFlag).toBe(3)
    expect(igesUnitMm(named)).toBe(10)
    const millimetres = parseIges(text).global
    expect(igesUnitMm(millimetres)).toBe(1)
  })
})

describe('a CAD file’s text', () => {
  const bytes = (codes: number[]) => new Uint8Array(codes).buffer as ArrayBuffer
  it('is read byte for column from an IGES file, so a letter outside ASCII moves nothing', async () => {
    // "é" as one Latin-1 byte: read as UTF-8 it is not a character at all.
    const file = { name: 'Part.IGS', text: async () => 'caf�', arrayBuffer: async () => bytes([0x63, 0x61, 0x66, 0xe9]) }
    const text = await cadFileText(file)
    expect(text).toHaveLength(4)
    expect(text.charCodeAt(3)).toBe(0xe9)
    expect(await cadFileText({ ...file, name: 'part.iges' })).toHaveLength(4)
  })
  it('is read as the text it is from a STEP file', async () => {
    const file = { name: 'part.stp', text: async () => 'ISO-10303-21;', arrayBuffer: async () => bytes([0]) }
    expect(await cadFileText(file)).toBe('ISO-10303-21;')
  })
})
