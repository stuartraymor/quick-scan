// SPDX-License-Identifier: AGPL-3.0-only
// Export Model's list and its small writers, and the mesh forms Export Scan
// Data gained with it: each file written is read back by this tool's own
// reader and held against what went in.
import { describe, expect, it } from 'vitest'
import type { Rigid } from '../src/core/deviation/rigid'
import { buildMeshFile, MESH_EXPORT_FORMATS } from '../src/core/exportMesh'
import { MAP_Z_TO_Y, mapPoints, MODEL_EXPORT_KINDS, modelExportKind, modelExportName, pointsAsc, stepHeaderNamed, stepProtocolOf } from '../src/core/exportModel'
import { buildPointCloudXyz } from '../src/core/exportPointCloud'
import { isCloudTextFile, isIgesFile, isModelFile, SCAN_ACCEPT, CAD_IMPORT_ACCEPT } from '../src/core/formats'
import { parseASC } from '../src/core/parsers/asc'
import { parseOBJ } from '../src/core/parsers/obj'
import { parsePLY } from '../src/core/parsers/ply'
import { parseSTL } from '../src/core/parsers/stl'

const bytesOf = (text: string) => new TextEncoder().encode(text).buffer as ArrayBuffer
const buffer = (bytes: Uint8Array) => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer

/** A unit tetrahedron pushed well off the origin, so float text matters. */
const TETRA = {
  name: 'tetra',
  positions: new Float32Array([100.125, 200.25, -300.5, 101.125, 200.25, -300.5, 100.125, 201.25, -300.5, 100.125, 200.25, -299.5]),
  indices: new Uint32Array([0, 2, 1, 0, 1, 3, 1, 2, 3, 0, 3, 2]),
  colors: new Uint8Array([255, 0, 0, 0, 255, 0, 0, 0, 255, 10, 20, 30]),
}

describe('Export Model’s list', () => {
  it('is the reference’s list in its order, less the formats that are another vendor’s own', () => {
    expect(MODEL_EXPORT_KINDS.map((k) => k.label)).toEqual([
      'STEP AP242 (*.stp)',
      'STEP AP214 International Standard (*.stp)',
      'STEP AP203 (*.stp)',
      'IGES File (*.iges)',
      'IGS File (*.igs)',
      'STL Binary File (*.stl)',
      'AutoCAD Drawing Exchange (Sketches only) (*.dxf)',
      'Freeform surfaces as quads (*.obj)',
      'Scan or Sketch points (*.asc)',
    ])
    for (const k of MODEL_EXPORT_KINDS) expect(k.label.endsWith(`(*.${k.extension})`)).toBe(true)
    expect(stepProtocolOf('step-ap203')).toBe('AP203')
    expect(stepProtocolOf('step-ap214')).toBe('AP214')
    expect(stepProtocolOf('step-ap242')).toBe('AP242')
    expect(stepProtocolOf('iges')).toBeNull()
    expect(modelExportKind('igs').extension).toBe('igs')
  })

  it('names the file after the stem with the type’s extension, whatever it came with', () => {
    expect(modelExportName('bracket', 'step-ap214')).toBe('bracket.stp')
    expect(modelExportName('bracket.stp', 'iges')).toBe('bracket.iges')
    expect(modelExportName('bracket.IGES', 'igs')).toBe('bracket.igs')
    expect(modelExportName('rev.2', 'stl')).toBe('rev.2.stl')
    expect(modelExportName('', 'dxf')).toBe('model.dxf')
  })

  it('maps Z to Y by a quarter turn: +Z onto +Y, +Y onto −Z, nothing mirrored', () => {
    const m = MAP_Z_TO_Y
    expect(Array.from(mapPoints(new Float64Array([1, 2, 3]), m))).toEqual([1, 3, -2])
    expect(Array.from(mapPoints(new Float32Array([0, 0, 1, 0, 1, 0]), m))).toEqual([0, 1, 0, 0, 0, -1])
    const det = m[0] * (m[5] * m[10] - m[6] * m[9]) - m[1] * (m[4] * m[10] - m[6] * m[8]) + m[2] * (m[4] * m[9] - m[5] * m[8])
    expect(det).toBe(1)
  })

  it('keeps a negative zero signed, as the reference prints it', () => {
    const lf = String.fromCharCode(10)
    expect(pointsAsc(new Float32Array([-0, -10, -9]))).toBe('-0.000000,-10.000000,-9.000000' + lf)
    expect(pointsAsc(new Float32Array([0, -1e-9, 1e-9]))).toBe('0.000000,-0.000000,0.000000' + lf)
  })

  it('writes points as x,y,z with six decimals, and reads them back', () => {
    const text = pointsAsc(new Float32Array([-18.985744, 7.93959, 3.927848, 1, 2, 3]))
    expect(text).toBe('-18.985744,7.939590,3.927848\n1.000000,2.000000,3.000000\n')
    const back = parseASC(bytesOf(text))
    expect(back.kind).toBe('points')
    expect(Array.from(back.positions)).toEqual(Array.from(new Float32Array([-18.985744, 7.93959, 3.927848, 1, 2, 3])))
  })
})

describe('a STEP file’s header', () => {
  // The header as the kernel writes it, broken over lines as it breaks it.
  const HEAD = [
    'ISO-10303-21;',
    'HEADER;',
    "FILE_DESCRIPTION(('Open CASCADE Model'),'2;1');",
    "FILE_NAME('Open CASCADE Shape Model','2026-12-03T17:40:27',('Author'),(",
    "    'Open CASCADE'),'Open CASCADE STEP processor 8.0','Open CASCADE 8.0'",
    "  ,'Unknown');",
    "FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));",
    'ENDSEC;',
    'DATA;',
    "#1 = PRODUCT('Open CASCADE Model','Open CASCADE Shape Model','',(#2));",
    'ENDSEC;',
    'END-ISO-10303-21;',
  ].join('\n')

  it('names Quick Scan as the model, the file, its author and the system, and keeps the processor and the date', () => {
    const named = stepHeaderNamed(HEAD)
    expect(named).toContain("FILE_DESCRIPTION(('Quick Scan Model'),'2;1');")
    expect(named).toContain("FILE_NAME('Quick Scan Shape Model','2026-12-03T17:40:27',('Quick Scan'),('Quick Scan'),'Open CASCADE STEP processor 8.0','Quick Scan','Unknown');")
    expect(named).toContain("FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));")
  })

  it('touches nothing after the header, and leaves a header of another shape alone', () => {
    const named = stepHeaderNamed(HEAD)
    expect(named.slice(named.indexOf('ENDSEC;'))).toBe(HEAD.slice(HEAD.indexOf('ENDSEC;')))
    const other = HEAD.replace("('Author')", "('Someone')")
    expect(stepHeaderNamed(other)).toContain("FILE_NAME('Open CASCADE Shape Model'")
    expect(stepHeaderNamed('not a STEP file')).toBe('not a STEP file')
  })
})

describe('a point cloud as text', () => {
  it('is read with blanks, commas or semicolons between the coordinates, and what follows them left', () => {
    const text = '# header\n1 2 3\n4,5,6\n7; 8; 9\n10, 11, 12, 0.1, 0.2, 0.3\n\n// note\n13\t14\t15 255 0 0\n'
    expect(Array.from(parseASC(bytesOf(text)).positions)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15])
    expect(() => parseASC(bytesOf('1,2\n'))).toThrow(/line 1/)
    expect(() => parseASC(bytesOf('a,b,c\n'))).toThrow(/line 1/)
  })

  it('reads a decimal comma as one where blanks or semicolons set the numbers apart', () => {
    const text = '1,5 2,5 3,5\n-4,25;5,5;6,75\n7,5e1\t8,0\t-9,125 0,1 0,2 0,3\n'
    expect(Array.from(parseASC(bytesOf(text)).positions)).toEqual([1.5, 2.5, 3.5, -4.25, 5.5, 6.75, 75, 8, -9.125])
    // Commas alone between whole numbers are still separators, and a line
    // with one decimal comma among plain numbers is not guessed at.
    expect(Array.from(parseASC(bytesOf('1,5,3\n')).positions)).toEqual([1, 5, 3])
    expect(Array.from(parseASC(bytesOf('1 2 3,5\n')).positions)).toEqual([1, 2, 3])
  })

  it('reads back this tool’s own XYZ export, normals and all', () => {
    const xyz = new Float32Array([1.5, 2.5, 3.5, -4, 5, -6])
    const text = buildPointCloudXyz(xyz, new Float32Array([0, 0, 1, 1, 0, 0]), null)
    expect(Array.from(parseASC(bytesOf(text)).positions)).toEqual(Array.from(xyz))
  })

  it('is offered under both extensions, and IGES only to Import CAD', () => {
    expect(isCloudTextFile('part.asc')).toBe(true)
    expect(isCloudTextFile('part.XYZ')).toBe(true)
    expect(isModelFile('part.xyz')).toBe(true)
    expect(SCAN_ACCEPT.split(',')).toEqual(expect.arrayContaining(['.asc', '.xyz', '.stl', '.ply', '.obj', '.3mf', '.step', '.stp']))
    expect(SCAN_ACCEPT).not.toMatch(/\.igs|\.iges/)
    expect(CAD_IMPORT_ACCEPT).toBe('.step,.stp,.iges,.igs')
    expect(isIgesFile('a.IGS')).toBe(true)
    expect(isIgesFile('a.iges')).toBe(true)
    expect(isIgesFile('a.step')).toBe(false)
    expect(isModelFile('a.igs')).toBe(false)
  })
})

describe('a mesh as PLY and OBJ', () => {
  it('offers STL, PLY, OBJ and 3MF', () => {
    expect([...MESH_EXPORT_FORMATS]).toEqual(['stl', 'stl-in', 'ply', 'obj', '3mf'])
  })

  it('writes a binary PLY that reads back vertex for vertex, colours and winding kept', () => {
    const file = buildMeshFile('ply', [TETRA], null, 'Quick Scan scan export - tetra')!
    expect(file.extension).toBe('ply')
    expect(file.triangles).toBe(4)
    const head = new TextDecoder().decode(file.bytes.subarray(0, 300))
    expect(head).toMatch(/^ply\nformat binary_little_endian 1\.0\ncomment Quick Scan scan export - tetra\n/)
    expect(head).toMatch(/element vertex 4\n/)
    expect(head).toMatch(/element face 4\n/)
    const back = parsePLY(buffer(file.bytes))
    expect(back.kind).toBe('indexed')
    expect(back.keepWinding).toBe(true)
    expect(Array.from(back.positions)).toEqual(Array.from(TETRA.positions))
    expect(Array.from(back.indices!)).toEqual(Array.from(TETRA.indices))
    expect(Array.from(back.colors!)).toEqual(Array.from(TETRA.colors))
  })

  it('writes an OBJ that reads back vertex for vertex', () => {
    const file = buildMeshFile('obj', [TETRA], null, 'Quick Scan scan export - tetra')!
    expect(file.extension).toBe('obj')
    const text = new TextDecoder().decode(file.bytes)
    expect(text.split('\n').filter((l) => l.startsWith('v '))).toHaveLength(4)
    expect(text.split('\n').filter((l) => l.startsWith('f '))).toEqual(['f 1 3 2', 'f 1 2 4', 'f 2 3 4', 'f 1 4 3'])
    const back = parseOBJ(buffer(file.bytes))
    expect(Array.from(back.positions)).toEqual(Array.from(TETRA.positions))
    expect(Array.from(back.indices!)).toEqual(Array.from(TETRA.indices))
  })

  it('applies the pose on the way out, as the STL does', () => {
    const pose: Rigid = { r: new Float64Array([1, 0, 0, 0, 1, 0, 0, 0, 1]), t: new Float64Array([10, 0, 0]) }
    const stl = parseSTL(buffer(buildMeshFile('stl', [TETRA], pose, 't')!.bytes))
    const ply = parsePLY(buffer(buildMeshFile('ply', [TETRA], pose, 't')!.bytes))
    const obj = parseOBJ(buffer(buildMeshFile('obj', [TETRA], pose, 't')!.bytes))
    const minX = (p: Float32Array) => Math.min(...Array.from(p).filter((_, i) => i % 3 === 0))
    expect(minX(stl.positions)).toBeCloseTo(110.125, 4)
    expect(minX(ply.positions)).toBeCloseTo(110.125, 4)
    expect(minX(obj.positions)).toBeCloseTo(110.125, 4)
    // The caller's vertices are left as they were.
    expect(TETRA.positions[0]).toBe(100.125)
  })

  it('writes several parts into one OBJ, each a group, the indices counted on', () => {
    const second = { name: 'second part', positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), indices: new Uint32Array([0, 1, 2]) }
    const text = new TextDecoder().decode(buildMeshFile('obj', [TETRA, second], null, 't')!.bytes)
    expect(text).toMatch(/\ng tetra\n/)
    expect(text).toMatch(/\ng second_part\n/)
    expect(text.trim().split('\n').pop()).toBe('f 5 6 7')
  })

  // A scan read from an STL, or drawn with its sharp edges split, holds a
  // vertex once for every corner: an indexed file written from those arrays
  // was the mesh cut apart along every edge (1.3.96).
  it('writes each vertex once, however often the arrays drawn from repeat it', () => {
    const corners: number[] = []
    const shades: number[] = []
    for (let t = 0; t < TETRA.indices.length; t++) {
      const v = TETRA.indices[t]
      corners.push(TETRA.positions[v * 3], TETRA.positions[v * 3 + 1], TETRA.positions[v * 3 + 2])
      shades.push(TETRA.colors[v * 3], TETRA.colors[v * 3 + 1], TETRA.colors[v * 3 + 2])
    }
    const soup = { name: 'soup', positions: new Float32Array(corners), indices: null, colors: new Uint8Array(shades) }
    const ply = parsePLY(buffer(buildMeshFile('ply', [soup], null, 't')!.bytes))
    expect(ply.positions.length / 3).toBe(4)
    expect(ply.indices!.length).toBe(12)
    const obj = parseOBJ(buffer(buildMeshFile('obj', [soup], null, 't')!.bytes))
    expect(obj.positions.length / 3).toBe(4)
    expect(obj.indices!.length).toBe(12)
    // The same triangles, and each vertex still its own colour.
    const corner = (m: { positions: Float32Array; indices?: Uint32Array | null }, i: number) => Array.from(m.positions.slice(m.indices![i] * 3, m.indices![i] * 3 + 3))
    for (let i = 0; i < 12; i++) {
      expect(corner(ply, i)).toEqual(corners.slice(i * 3, i * 3 + 3))
      expect(corner(obj, i)).toEqual(corners.slice(i * 3, i * 3 + 3))
      expect(Array.from(ply.colors!.slice(ply.indices![i] * 3, ply.indices![i] * 3 + 3))).toEqual(shades.slice(i * 3, i * 3 + 3))
    }
    // An STL has no vertices to share: it is written as it was.
    expect(parseSTL(buffer(buildMeshFile('stl', [soup], null, 't')!.bytes)).positions.length / 9).toBe(4)
  })
})
