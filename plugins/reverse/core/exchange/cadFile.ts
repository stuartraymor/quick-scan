// SPDX-License-Identifier: AGPL-3.0-only
// A CAD file picked for Import CAD as the STEP text an Import feature
// holds: a STEP file as it is, an IGES file's surfaces written over as STEP
// (igesToStep) — the project stores that text, so an import made of an IGES
// file opens again with no file beside it.
import { looksLikeIges } from './igesFile'
import { IgesImportError, igesToStep } from './igesToStep'

export { CAD_IMPORT_ACCEPT } from '../../../../src/core/formats'

const STEP_HEAD = /^\s*ISO-10303-21\s*;/

export const isIgesName = (name: string): boolean => /\.(iges|igs)$/i.test(name)

/** A CAD file's name without its extension: what its import is called. */
export const cadImportName = (name: string): string => name.replace(/\.(step|stp|iges|igs)$/i, '')

/** A file that cannot be imported, with the reason to show. */
export class CadImportError extends Error {}

export interface CadImportText {
  /** The STEP text the Import feature holds. */
  text: string
  /** Which kind of file it was read from. */
  from: 'step' | 'iges'
  /** What to tell the user beside the import, where there is something:
   *  entities of an IGES file left out. */
  note?: string
}

/** A picked CAD file's text. An IGES file is fixed columns of single-byte
 *  characters: read as UTF-8, a name in another code page would shift a
 *  line's columns, so its bytes are taken one a character. */
export async function cadFileText(file: { name: string; text(): Promise<string>; arrayBuffer(): Promise<ArrayBuffer> }): Promise<string> {
  if (!/\.(igs|iges)$/i.test(file.name)) return file.text()
  return new TextDecoder('latin1').decode(await file.arrayBuffer())
}

/** The file's text as STEP, or a CadImportError saying why not. */
export function cadImportText(name: string, text: string): CadImportText {
  if (STEP_HEAD.test(text.slice(0, 256))) return { text, from: 'step' }
  if (looksLikeIges(text)) {
    try {
      const r = igesToStep(text, cadImportName(name))
      const left = Object.entries(r.skipped)
      const parts: string[] = []
      // Solids given whole (by topology) are not counted among the faces.
      const read = [...(r.solids > 0 ? [`${r.solids} solid${r.solids === 1 ? '' : 's'}`] : []), ...(r.faces > 0 || r.solids === 0 ? [`${r.faces} face${r.faces === 1 ? '' : 's'}`] : [])]
      if (left.length > 0) parts.push(`${left.reduce((n, [, k]) => n + k, 0)} left out (${left.map(([why, k]) => `${k} with ${why}`).join('; ')})`)
      if (r.blanked > 0) parts.push(r.blanked === 1 ? '1 was hidden in the file (blanked) and is shown here' : `${r.blanked} were hidden in the file (blanked) and are shown here`)
      if (r.looseCurves > 0) parts.push(`${r.looseCurves} loose curve${r.looseCurves === 1 ? '' : 's'} not imported`)
      return { text: r.step, from: 'iges', ...(parts.length > 0 ? { note: `${name}: ${read.join(' and ')} read; ${parts.join(', ')}.` } : {}) }
    } catch (e) {
      if (e instanceof IgesImportError) throw new CadImportError(`${name} could not be imported — ${e.message}`)
      throw new CadImportError(`${name} could not be read as an IGES file — ${e instanceof Error ? e.message : String(e)}`)
    }
  }
  throw new CadImportError(
    isIgesName(name)
      ? `${name} is not an IGES file — it does not have the format's 80-column sections.`
      : `${name} is not a STEP or IGES file — it does not begin as a STEP file (ISO-10303-21) and has no IGES sections.`,
  )
}
