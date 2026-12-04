// SPDX-License-Identifier: AGPL-3.0-only
// File › Export Model: what the model is written as. The list is
// QUICKSURFACE's Export Model list, in its order and under its names, less
// the formats that are another vendor's own (Parasolid, QUICKSURFACE Nurbs
// and Script). What is written is the CAD model — the visible solids and
// surfaces, or for the three kinds that say so the sketches, the freeform
// cages or the points — and never the scan's mesh: that is Export Scan Data.

/** The application protocol a STEP file is written under. */
export type StepProtocol = 'AP203' | 'AP214' | 'AP242'

export type ModelExportFormat = 'step-ap242' | 'step-ap214' | 'step-ap203' | 'iges' | 'igs' | 'stl' | 'dxf' | 'obj' | 'asc'

export interface ModelExportKind {
  id: ModelExportFormat
  /** As the list names it, the extension with it. */
  label: string
  extension: string
  /** What goes into the file, for the dialog's line under the list. */
  holds: string
}

export const MODEL_EXPORT_KINDS: readonly ModelExportKind[] = [
  { id: 'step-ap242', label: 'STEP AP242 (*.stp)', extension: 'stp', holds: 'The visible solids, surfaces and fitted primitives as exact CAD geometry, each a part under its name and in its colour.' },
  { id: 'step-ap214', label: 'STEP AP214 International Standard (*.stp)', extension: 'stp', holds: 'The visible solids, surfaces and fitted primitives as exact CAD geometry, each a part under its name and in its colour.' },
  { id: 'step-ap203', label: 'STEP AP203 (*.stp)', extension: 'stp', holds: 'The visible solids, surfaces and fitted primitives as exact CAD geometry, each a part under its name.' },
  { id: 'iges', label: 'IGES File (*.iges)', extension: 'iges', holds: 'The visible solids, surfaces and fitted primitives as trimmed surfaces, a face each: IGES keeps no solid, so the reader sews them. The visible sketches’ curves and the fitted lines are written beside them.' },
  { id: 'igs', label: 'IGS File (*.igs)', extension: 'igs', holds: 'The same IGES file under the short extension.' },
  { id: 'stl', label: 'STL Binary File (*.stl)', extension: 'stl', holds: 'The visible solids, surfaces and fitted primitives as triangles, cut to the tolerance asked for next.' },
  { id: 'dxf', label: 'AutoCAD Drawing Exchange (Sketches only) (*.dxf)', extension: 'dxf', holds: 'The visible sketches’ lines, arcs, circles and splines. No solid or surface.' },
  { id: 'obj', label: 'Freeform surfaces as quads (*.obj)', extension: 'obj', holds: 'The control cages of the visible freeform surfaces, as quads.' },
  { id: 'asc', label: 'Scan or Sketch points (*.asc)', extension: 'asc', holds: 'The scan’s points, a line each as x,y,z.' },
]

export const modelExportKind = (id: ModelExportFormat): ModelExportKind => MODEL_EXPORT_KINDS.find((k) => k.id === id) ?? MODEL_EXPORT_KINDS[1]

/** The STEP protocol a format writes, or null for the others. */
export const stepProtocolOf = (format: ModelExportFormat): StepProtocol | null =>
  format === 'step-ap242' ? 'AP242' : format === 'step-ap214' ? 'AP214' : format === 'step-ap203' ? 'AP203' : null

/** The chord an STL is cut to unless another is typed: QUICKSURFACE's 0.010 mm. */
export const STL_TOLERANCE_MM = 0.01
export const STL_TOLERANCE_MIN_MM = 0.0005
export const STL_TOLERANCE_MAX_MM = 5

export interface ModelExportRequest {
  format: ModelExportFormat
  /** "Map Z to Y Axis": the model turned so its Z comes out as Y. */
  mapZToY: boolean
  /** The STL's chord, mm. */
  tolerance: number
  /** The fitted primitives that go out with the model in STEP, IGES and STL
   *  (the app's to list: app/exports buildModelPrimitives). */
  primitives?: readonly ModelExportPrimitive[]
  /** The fitted lines, each its drawn stretch: QUICKSURFACE's IGES carries
   *  the lines it extracted beside the faces (its STEP and STL do not). */
  lines?: readonly ModelExportLine[]
}

/** A fitted line written with the model's IGES: the ends of what is drawn. */
export interface ModelExportLine {
  name: string
  a: [number, number, number]
  b: [number, number, number]
}

/** Whether a format is the model's IGES, under either extension. */
export const writesCurves = (format: ModelExportFormat): boolean => format === 'iges' || format === 'igs'

/** A fitted primitive written with the CAD model, as QUICKSURFACE writes the
 *  primitives it extracted with its solids and surfaces: the element's id,
 *  name and colour, and its geometry as a STEP file of its own — a plane a
 *  bounded face; a cylinder, cone, sphere or torus a closed solid. */
export interface ModelExportPrimitive {
  id: number
  name: string
  color?: string
  step: string
}

/** The element kinds that are model, not measurement: surfaces and solids. */
export const MODEL_PRIMITIVE_KINDS: ReadonlySet<string> = new Set(['plane', 'cylinder', 'cone', 'sphere', 'torus'])

/** Whether a format writes solids and surfaces, and so the primitives. */
export const writesBodies = (format: ModelExportFormat): boolean => stepProtocolOf(format) !== null || format === 'iges' || format === 'igs' || format === 'stl'

/** A file Export Model built, before it is saved under the name typed. */
export interface ModelExportFile {
  mimeType: string
  bytes: Uint8Array
  /** What it holds, for the status line: "2 bodies as STEP AP214". */
  what: string
  /** Anything to say beside it: faces an exchange could not carry. */
  note?: string
}

/** A STEP file the kernel wrote, its header naming this program: the
 *  kernel's own header calls the model, the file, its author and the system
 *  it came from "Open CASCADE", and the reference names itself in all four.
 *  The processor that wrote the file stays named as it is. A header of any
 *  other shape is left alone. */
export function stepHeaderNamed(text: string, program = 'Quick Scan'): string {
  const end = text.indexOf('ENDSEC;')
  if (end < 0) return text
  const head = text
    .slice(0, end)
    .replace(/FILE_DESCRIPTION\s*\(\s*\(\s*'Open CASCADE Model'\s*\)/, `FILE_DESCRIPTION(('${program} Model')`)
    .replace(
      /FILE_NAME\s*\(\s*'Open CASCADE Shape Model'\s*,\s*('[^']*')\s*,\s*\(\s*'Author'\s*\)\s*,\s*\(\s*'Open CASCADE'\s*\)\s*,\s*('[^']*')\s*,\s*'[^']*'\s*,/,
      (_all, stamp: string, processor: string) => `FILE_NAME('${program} Shape Model',${stamp},('${program}'),('${program}'),${processor},'${program}',`,
    )
  return head + text.slice(end)
}

/** "Map Z to Y Axis" as a row-major 3 × 4 matrix: a quarter turn about X
 *  that carries +Z onto +Y (and +Y onto −Z), so a part modelled Z-up stands
 *  Y-up in the program that reads it. A rotation: nothing is mirrored. */
export const MAP_Z_TO_Y: readonly number[] = [1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0]

/** A packed xyz array carried by a row-major 3 × 4 matrix, as a new array. */
export function mapPoints<T extends Float32Array | Float64Array>(xyz: T, m: readonly number[]): T {
  const out = xyz.slice() as T
  for (let i = 0; i + 2 < xyz.length; i += 3) {
    const x = xyz[i]
    const y = xyz[i + 1]
    const z = xyz[i + 2]
    out[i] = m[0] * x + m[1] * y + m[2] * z + m[3]
    out[i + 1] = m[4] * x + m[5] * y + m[6] * z + m[7]
    out[i + 2] = m[8] * x + m[9] * y + m[10] * z + m[11]
  }
  return out
}

/** The file name the dialog offers: the stem with the format's extension,
 *  whatever extension the stem came with. */
export function modelExportName(stem: string, format: ModelExportFormat): string {
  const bare = stem.replace(/\.(stp|step|iges|igs|stl|dxf|obj|asc)$/i, '')
  return `${bare || 'model'}.${modelExportKind(format).extension}`
}

// A coordinate to six decimals as C prints it: a negative zero keeps its
// sign (-0.000000), which toFixed drops. QUICKSURFACE's files carry it,
// and the two apps' files of one scan are then the same bytes.
function six(v: number): string {
  return v === 0 && 1 / v < 0 ? '-0.000000' : v.toFixed(6)
}

/** Points as QUICKSURFACE's ASC: `x,y,z` a line, six decimals. */
export function pointsAsc(xyz: Float32Array | Float64Array): string {
  const out: string[] = []
  const CHUNK = 20000
  const count = Math.floor(xyz.length / 3)
  for (let from = 0; from < count; from += CHUNK) {
    let block = ''
    const to = Math.min(count, from + CHUNK)
    for (let i = from; i < to; i++) block += `${six(xyz[i * 3])},${six(xyz[i * 3 + 1])},${six(xyz[i * 3 + 2])}\n`
    out.push(block)
  }
  return out.join('')
}
