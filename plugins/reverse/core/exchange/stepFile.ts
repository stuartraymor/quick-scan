// SPDX-License-Identifier: AGPL-3.0-only
// A STEP file (ISO 10303-21) as its entities: read lazily by id for the
// exchange to IGES, and written a line at a time for the exchange from it.
// Only the page is known here: what a face or a curve means is for
// stepToIges and igesToStep.

export interface StepRef {
  ref: number
}
export type StepArg = number | string | boolean | null | StepRef | StepArg[] | { typed: string; value: StepArg }

export interface StepEntity {
  id: number
  /** The type's name; 'COMPLEX' for an entity of several parts. */
  type: string
  args: StepArg[]
  /** A complex entity's parts, each a type of its own (a rational spline). */
  parts?: { type: string; args: StepArg[] }[]
}

export const isRef = (a: StepArg | undefined): a is StepRef => typeof a === 'object' && a !== null && !Array.isArray(a) && 'ref' in a

/** One entity's text as its type and arguments. Enumerations come as their
 *  name ('.T.' and '.F.' as booleans), unset values as null. */
function parseEntityText(id: number, s: string): StepEntity {
  let i = 0
  const skip = () => {
    while (s[i] === ' ') i++
  }
  const value = (): StepArg => {
    skip()
    const c = s[i]
    if (c === '(') {
      i++
      const list: StepArg[] = []
      skip()
      if (s[i] === ')') {
        i++
        return list
      }
      for (;;) {
        list.push(value())
        skip()
        const d = s[i++]
        if (d === ')' || d === undefined) return list
      }
    }
    if (c === "'") {
      let end = i + 1
      while (end < s.length && !(s[end] === "'" && s[end + 1] !== "'")) end += s[end] === "'" ? 2 : 1
      const v = s.slice(i + 1, end).replace(/''/g, "'")
      i = end + 1
      return v
    }
    if (c === '#') {
      const m = /^#(\d+)/.exec(s.slice(i, i + 16))!
      i += m[0].length
      return { ref: Number(m[1]) }
    }
    if (c === '.' && /[A-Z_]/.test(s[i + 1] ?? '')) {
      const end = s.indexOf('.', i + 1)
      const v = s.slice(i + 1, end)
      i = end + 1
      return v === 'T' ? true : v === 'F' ? false : v
    }
    if (c === '*' || c === '$') {
      i++
      return null
    }
    if (/[A-Z]/.test(c ?? '')) {
      const m = /^[A-Z_0-9]+/.exec(s.slice(i, i + 80))!
      i += m[0].length
      skip()
      return { typed: m[0], value: value() }
    }
    const m = /^[-+0-9.Ee]+/.exec(s.slice(i, i + 40))
    if (!m) throw new Error(`STEP entity #${id} is unreadable near "${s.slice(i, i + 24)}".`)
    i += m[0].length
    return Number(m[0])
  }
  const head = /^([A-Z_0-9]+)\s*\(/.exec(s)
  if (head) {
    i = head[0].length - 1
    return { id, type: head[1], args: value() as StepArg[] }
  }
  const parts: { type: string; args: StepArg[] }[] = []
  i = s.indexOf('(') + 1
  skip()
  while (i < s.length && s[i] !== ')') {
    const v = value() as { typed: string; value: StepArg }
    parts.push({ type: v.typed, args: (v.value as StepArg[]) ?? [] })
    skip()
  }
  return { id, type: 'COMPLEX', args: [], parts }
}

export interface StepFile {
  ids: number[]
  get(r: StepArg | number | undefined): StepEntity
  /** Every entity of a type, in file order. */
  ofType(type: string): StepEntity[]
  /** The type names by id without parsing the arguments. */
  typeOf(id: number): string
  /** Millimetres to one of the file's length units. */
  unitMm: number
  header: string
}

/** A STEP file's entities by id, each parsed when first asked for. */
export function parseStep(step: string): StepFile {
  const dataAt = step.indexOf('DATA;')
  const header = dataAt >= 0 ? step.slice(0, dataAt) : ''
  const body = dataAt >= 0 ? step.slice(dataAt) : step
  const text = new Map<number, string>()
  const types = new Map<number, string>()
  // Entities end at a semicolon outside a string; strings in the files this
  // reads (names, descriptions) hold none, and a name that did would only
  // cut that one entity short.
  const re = /#(\d+)\s*=\s*([\s\S]*?);[ \t]*(?:\r?\n|$)/g
  for (let m = re.exec(body); m; m = re.exec(body)) {
    const id = Number(m[1])
    const t = m[2].replace(/\s+/g, ' ').trim()
    text.set(id, t)
    const head = /^([A-Z_0-9]+)\s*\(/.exec(t)
    types.set(id, head ? head[1] : 'COMPLEX')
  }
  const parsed = new Map<number, StepEntity>()
  const get = (r: StepArg | number | undefined): StepEntity => {
    const id = typeof r === 'number' ? r : isRef(r) ? r.ref : -1
    let e = parsed.get(id)
    if (!e) {
      const t = text.get(id)
      if (t === undefined) throw new Error(`STEP entity #${id} is missing.`)
      e = parseEntityText(id, t)
      parsed.set(id, e)
    }
    return e
  }
  const ofType = (type: string) => {
    const out: StepEntity[] = []
    for (const [id, t] of types) if (t === type) out.push(get(id))
    return out
  }
  // The length unit: a CONVERSION_BASED_UNIT named INCH, or an SI unit with
  // a prefix. Files with none are taken as millimetres.
  let unitMm = 1
  const all = [...text.values()].filter((t) => /LENGTH_UNIT/.test(t))
  const conv = all.find((t) => /CONVERSION_BASED_UNIT/.test(t))
  if (conv) {
    const name = /CONVERSION_BASED_UNIT\s*\(\s*'([^']*)'/.exec(conv)?.[1].toUpperCase() ?? ''
    if (/INCH/.test(name)) unitMm = 25.4
    else if (/FOOT|FEET/.test(name)) unitMm = 304.8
  } else {
    const si = all.find((t) => /SI_UNIT/.test(t))
    if (si) {
      const prefix = /SI_UNIT\s*\(\s*\.([A-Z]+)\.\s*,\s*\.METRE\./.exec(si)?.[1]
      if (/SI_UNIT\s*\(\s*\$\s*,\s*\.METRE\./.test(si)) unitMm = 1000
      else if (prefix === 'CENTI') unitMm = 10
      else if (prefix === 'MICRO') unitMm = 0.001
      else if (prefix === 'MILLI') unitMm = 1
      else if (prefix === 'KILO') unitMm = 1e6
    }
  }
  return { ids: [...text.keys()], get, ofType, typeOf: (id) => types.get(id) ?? '', unitMm, header }
}

/** A real as STEP wants it: a decimal point always. */
export function stepReal(x: number): string {
  if (!Number.isFinite(x) || x === 0) return '0.'
  let s = x.toPrecision(16)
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

/** Entities written one after another, each given the next id. */
export class StepWriter {
  private lines: string[] = []
  private next = 1

  add(text: string): number {
    const id = this.next++
    this.lines.push(`#${id}=${text};`)
    return id
  }

  get count(): number {
    return this.lines.length
  }

  /** The whole file under an AP214 header, lengths in millimetres. */
  file(description: string, name: string, date: Date = new Date()): string {
    const stamp = date.toISOString().slice(0, 19)
    const q = (s: string) => s.replace(/'/g, "''").replace(/[^\x20-\x7e]/g, '?')
    return [
      'ISO-10303-21;',
      'HEADER;',
      `FILE_DESCRIPTION(('${q(description)}'),'2;1');`,
      `FILE_NAME('${q(name)}','${stamp}',('Quick Scan'),('Quick Scan'),'Quick Scan','Quick Scan','');`,
      "FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));",
      'ENDSEC;',
      'DATA;',
      ...this.lines,
      'ENDSEC;',
      'END-ISO-10303-21;',
      '',
    ].join('\n')
  }
}
