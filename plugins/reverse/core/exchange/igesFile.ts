// SPDX-License-Identifier: AGPL-3.0-only
// An IGES file as its parts: the global section's settings, and each entity
// with its directory fields and its parameters. Reading takes the fixed
// 80-column form every system writes (IGES 5.3, section 2.2); writing lays
// the same form out. What the entities mean is for igesToStep and
// stepToIges; this file only knows the page.

/** A parameter: a number, a string (Hollerith on the page), or nothing. */
export type IgesParam = number | string | null

export interface IgesEntity {
  /** The entity's directory sequence number: what other entities point at. */
  de: number
  type: number
  form: number
  /** Directory pointer of a transformation matrix (124), 0 for none. */
  transform: number
  level: number
  /** 0 none, 1-8 the standard colours; negative: pointer to a colour entity. */
  color: number
  /** The status number as eight digits: blank, subordinate, use, hierarchy. */
  status: string
  label: string
  params: IgesParam[]
}

export interface IgesGlobal {
  productId: string
  fileName: string
  system: string
  /** 1 inch, 2 mm, 4 foot, 5 mile, 6 metre, 7 km, 8 mil, 9 micron, 10 cm, 11 microinch; 3 names it. */
  unitFlag: number
  unitName: string
  scale: number
  author: string
  organization: string
}

export interface IgesFile {
  global: IgesGlobal
  entities: Map<number, IgesEntity>
}

/** Whether the bytes look like an IGES file: its fixed columns give it away. */
export function looksLikeIges(text: string): boolean {
  const first = text.slice(0, 4000).split(/\r?\n/).filter((l) => l.length >= 73)
  return first.length > 0 && /[SG]/.test(first[0][72]) && /^\s*\d+\s*$/.test(first[0].slice(73, 80))
}

/** Millimetres to one of the file's units. */
export function igesUnitMm(g: Pick<IgesGlobal, 'unitFlag' | 'unitName'>): number {
  const byFlag: Record<number, number> = { 1: 25.4, 2: 1, 4: 304.8, 5: 1609344, 6: 1000, 7: 1e6, 8: 0.0254, 9: 0.001, 10: 10, 11: 2.54e-5 }
  if (byFlag[g.unitFlag] !== undefined) return byFlag[g.unitFlag]
  const name = g.unitName.trim().toUpperCase()
  const byName: Record<string, number> = { IN: 25.4, INCH: 25.4, MM: 1, FT: 304.8, MI: 1609344, M: 1000, KM: 1e6, MIL: 0.0254, UM: 0.001, CM: 10, UIN: 2.54e-5 }
  return byName[name] ?? 1
}

/** Split free-format parameter text: Hollerith strings whole, numbers as numbers. */
function splitParams(data: string, paramDelim: string, recordDelim: string): IgesParam[] {
  const out: IgesParam[] = []
  let i = 0
  const n = data.length
  for (;;) {
    while (i < n && data[i] === ' ') i++
    if (i >= n) break
    // A string: count, H, then that many characters, whatever they are.
    const h = /^(\d+)H/.exec(data.slice(i, i + 12))
    if (h) {
      const len = Number(h[1])
      const start = i + h[0].length
      out.push(data.slice(start, start + len))
      i = start + len
      while (i < n && data[i] === ' ') i++
      if (data[i] === recordDelim) break
      if (data[i] === paramDelim) i++
      continue
    }
    let j = i
    while (j < n && data[j] !== paramDelim && data[j] !== recordDelim) j++
    const token = data.slice(i, j).trim()
    if (token === '') out.push(null)
    else {
      const v = Number(token.replace(/[dD]/, 'E'))
      out.push(Number.isFinite(v) ? v : token)
    }
    if (j >= n || data[j] === recordDelim) break
    i = j + 1
  }
  return out
}

/** Read an IGES file's text. Throws on a file that is not in the fixed form. */
export function parseIges(text: string): IgesFile {
  const lines = text.split(/\r?\n/)
  const G: string[] = []
  const D: string[] = []
  const P = new Map<number, string>()
  for (const raw of lines) {
    if (raw.length < 73) continue
    const line = raw.length < 80 ? raw.padEnd(80) : raw
    const sec = line[72]
    if (sec === 'G') G.push(line.slice(0, 72))
    else if (sec === 'D') D.push(line)
    else if (sec === 'P') P.set(Number(line.slice(73, 80)), line.slice(0, 64))
    else if (sec === 'B' || sec === 'C') throw new Error('This IGES file is in the binary or compressed form, which is not read. Save it as ASCII IGES.')
  }
  if (D.length === 0 || P.size === 0) throw new Error('This is not an IGES file: it has no directory or parameter section.')
  // The delimiters are the first two global parameters, themselves written
  // with the defaults when left out.
  const gtext = G.join('')
  let paramDelim = ','
  let recordDelim = ';'
  let rest = gtext
  const d1 = /^1H(.)/.exec(rest)
  if (d1) {
    paramDelim = d1[1]
    rest = rest.slice(3)
  }
  if (rest[0] === paramDelim) rest = rest.slice(1)
  const d2 = /^1H(.)/.exec(rest)
  if (d2) {
    recordDelim = d2[1]
    rest = rest.slice(3)
  }
  if (rest[0] === paramDelim) rest = rest.slice(1)
  const g = splitParams(rest, paramDelim, recordDelim)
  const gs = (i: number) => (typeof g[i - 3] === 'string' ? (g[i - 3] as string) : '')
  const gn = (i: number, fallback: number) => (typeof g[i - 3] === 'number' ? (g[i - 3] as number) : fallback)
  const global: IgesGlobal = {
    productId: gs(3),
    fileName: gs(4),
    system: gs(5),
    scale: gn(13, 1),
    // Left blank, the units are inches (the standard's default) unless the
    // file names one.
    unitFlag: gn(14, gs(15).trim() ? 3 : 1),
    unitName: gs(15),
    author: gs(21),
    organization: gs(22),
  }
  const entities = new Map<number, IgesEntity>()
  const int = (s: string) => {
    const v = parseInt(s, 10)
    return Number.isFinite(v) ? v : 0
  }
  for (let i = 0; i + 1 < D.length; i += 2) {
    const a = D[i]
    const b = D[i + 1]
    const de = int(a.slice(73, 80))
    const type = int(a.slice(0, 8))
    const pd = int(a.slice(8, 16))
    const count = Math.max(1, int(b.slice(24, 32)))
    let data = ''
    for (let k = 0; k < count; k++) data += P.get(pd + k) ?? ''
    const params = splitParams(data, paramDelim, recordDelim)
    // The first parameter repeats the entity type.
    if (params[0] === type) params.shift()
    entities.set(de, {
      de,
      type,
      form: int(b.slice(32, 40)),
      transform: int(a.slice(48, 56)),
      level: int(a.slice(32, 40)),
      color: int(b.slice(16, 24)),
      status: a.slice(64, 72).replace(/ /g, '0').padStart(8, '0'),
      label: b.slice(56, 64).trim(),
      params,
    })
  }
  return { global, entities }
}

// ---- writing ----------------------------------------------------------------

/** A pointer to another entity being written, by its place in the list. */
export interface IgesRef {
  ref: number
}

export interface IgesOut {
  type: number
  form?: number
  params: (number | string | IgesRef | { int: number })[]
  /** Index of a 124 entity in the list. */
  transform?: number
  /** Subordinate entities (a curve of a boundary, a surface under a trim) are '01' in digits 3-4. */
  subordinate?: boolean
  /** A member of a group: logically dependent, '02' in digits 3-4. */
  member?: boolean
  /** Hidden in the program that wrote it: '01' in digits 1-2. */
  blank?: boolean
  /** The entity use flag, digits 5-6: 5 for a curve in a surface's parameter space. */
  use?: number
  label?: string
  color?: number
  level?: number
}

/** A real as IGES wants it: a decimal point always, fifteen digits. */
export function igesReal(x: number): string {
  if (!Number.isFinite(x)) return '0.'
  if (x === 0) return '0.'
  let s = x.toPrecision(15)
  if (/e/i.test(s)) {
    let [m, e] = s.split(/e/i)
    if (m.includes('.')) m = m.replace(/0+$/, '')
    if (!m.includes('.')) m += '.'
    return `${m}E${Number(e)}`
  }
  if (s.includes('.')) s = s.replace(/0+$/, '')
  else s += '.'
  return s
}

/** A string as IGES holds one: its length, H, its characters. The count is
 *  of bytes and the file's columns are bytes, so the text is kept to plain
 *  ASCII (an accented letter loses its accent, anything else becomes `_`);
 *  an empty string is an empty field, the standard's way of saying none. */
const hollerith = (s: string) => {
  const plain = s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7e]/g, '_')
  return plain.length === 0 ? '' : `${plain.length}H${plain}`
}

/**
 * The entities as an IGES file in millimetres. Pointers between them are
 * given by index and written as directory sequence numbers.
 */
export function writeIges(entities: readonly IgesOut[], meta: { product: string; fileName: string; system: string; author?: string; date?: Date; maxCoordinate?: number }): string {
  const deOf = (index: number) => index * 2 + 1
  const pLines: string[] = []
  const firstP: number[] = []
  const countP: number[] = []
  entities.forEach((e, index) => {
    const tokens = [String(e.type)]
    for (const p of e.params) {
      if (typeof p === 'number') tokens.push(igesReal(p))
      else if (typeof p === 'string') tokens.push(hollerith(p))
      else if ('ref' in p) tokens.push(String(deOf(p.ref)))
      else tokens.push(String(Math.round(p.int)))
    }
    const start = pLines.length + 1
    let line = ''
    const flush = () => {
      pLines.push(line.padEnd(64) + ' ' + String(deOf(index)).padStart(7) + 'P' + String(pLines.length + 1).padStart(7))
      line = ''
    }
    tokens.forEach((t, i) => {
      const piece = t + (i === tokens.length - 1 ? ';' : ',')
      if (line.length + piece.length > 64) flush()
      line += piece
    })
    if (line) flush()
    firstP.push(start)
    countP.push(pLines.length + 1 - start)
  })
  const f8 = (v: number | string) => String(v).padStart(8)
  const dLines: string[] = []
  entities.forEach((e, index) => {
    const status = `${e.blank ? '01' : '00'}${e.subordinate ? '01' : e.member ? '02' : '00'}${String(e.use ?? 0).padStart(2, '0')}00`
    const xf = e.transform !== undefined ? deOf(e.transform) : 0
    const a = f8(e.type) + f8(firstP[index]) + f8(0) + f8(0) + f8(e.level ?? 0) + f8(0) + f8(xf) + f8(0) + status
    const b = f8(e.type) + f8(0) + f8(e.color ?? 0) + f8(countP[index]) + f8(e.form ?? 0) + f8('') + f8('') + (e.label ?? '').slice(0, 8).padStart(8) + f8(0)
    dLines.push(a + 'D' + String(dLines.length + 1).padStart(7))
    dLines.push(b + 'D' + String(dLines.length + 1).padStart(7))
  })
  const date = meta.date ?? new Date()
  const pad = (n: number, w = 2) => String(n).padStart(w, '0')
  const stamp = `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}.${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}`
  const g = [
    '1H,',
    '1H;',
    hollerith(meta.product),
    hollerith(meta.fileName),
    hollerith(meta.system),
    hollerith(meta.system),
    '32',
    '38',
    '6',
    '308',
    '15',
    hollerith(meta.product),
    '1.',
    '2',
    '2HMM',
    '1',
    '0.01',
    hollerith(stamp),
    '1E-6',
    igesReal(meta.maxCoordinate ?? 0),
    hollerith(meta.author ?? ''),
    hollerith(''),
    '11',
    '0',
    hollerith(stamp),
  ]
  const gLines: string[] = []
  let line = ''
  g.forEach((t, i) => {
    let piece = t + (i === g.length - 1 ? ';' : ',')
    // A piece that does not fit starts a new line; one longer than a whole
    // line (a long name) is cut at the line's end, where Hollerith text
    // carries on at the next line's first column.
    if (line.length > 0 && line.length + piece.length > 72 && piece.length <= 72) {
      gLines.push(line.padEnd(72))
      line = ''
    }
    while (line.length + piece.length > 72) {
      // Never cut inside a string's own count ("17H"): a line with no room
      // for the count and a character after it is ended first.
      const count = /^\d+H/.exec(piece)?.[0].length ?? 0
      if (line.length > 0 && 72 - line.length <= count) {
        gLines.push(line.padEnd(72))
        line = ''
        continue
      }
      const room = 72 - line.length
      line += piece.slice(0, room)
      piece = piece.slice(room)
      gLines.push(line)
      line = ''
    }
    line += piece
  })
  if (line) gLines.push(line.padEnd(72))
  const out: string[] = []
  out.push('Quick Scan IGES export'.padEnd(72) + 'S' + String(1).padStart(7))
  gLines.forEach((l, i) => out.push(l + 'G' + String(i + 1).padStart(7)))
  // One at a time: a spread of a large model's lines overflows the stack.
  for (const l of dLines) out.push(l)
  for (const l of pLines) out.push(l)
  out.push(`S${pad(1, 7)}G${pad(gLines.length, 7)}D${pad(dLines.length, 7)}P${pad(pLines.length, 7)}`.padEnd(72) + 'T' + String(1).padStart(7))
  return out.join('\n') + '\n'
}
