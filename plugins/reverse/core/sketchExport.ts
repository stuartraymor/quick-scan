// SPDX-License-Identifier: AGPL-3.0-only
import type { SketchEntity } from './sketch'
import type { Vec2 } from '../../../src/core/flat/types'
import type { SectionFrame } from '../../../src/core/section/frame'
import { sketchToIges } from './igesExport'
import type { IgesLooseCurve } from './exchange/stepToIges'
import { splineCurve, splineEnd, splineStretch, splineStretchBeziers, type Bezier } from './sketchSpline'

export type SketchExportFormat = 'iges' | 'dxf-r14' | 'dxf-r12'
export const SKETCH_EXPORT_FORMATS: Record<SketchExportFormat, string> = {
  iges: 'Export in IGES', 'dxf-r14': 'Export in DXF R14 (with spline support)', 'dxf-r12': 'Export in DXF R12 (old, 2D only)',
}
// Native Edit Sketch exports use the sketch's XY frame, including on offset OYZ planes.
export function exportSketch(entities: readonly SketchEntity[], format: SketchExportFormat, name: string): { text: string; extension: string; mime: string } {
  if (format === 'iges') return { text: sketchToIges(entities, { origin: [0,0,0], basisU: [1,0,0], basisV: [0,1,0], normal: [0,0,1] }, name), extension: 'igs', mime: 'model/iges' }
  return { text: sketchToDxf(entities, format === 'dxf-r14'), extension: 'dxf', mime: 'application/dxf' }
}
const number = (n: number) => { if (!Number.isFinite(n)) throw new Error('Cannot export non-finite sketch coordinates.'); return String(Number(n.toPrecision(15))) }
const group = (code: number, value: string | number) => `${code}
${typeof value === 'number' ? number(value) : value}
`
const point = (p: readonly number[], code = 10) => group(code,p[0])+group(code+10,p[1])+group(code+20,0)
const degrees = (r: number) => ((r*180/Math.PI)%360+360)%360
const middle = (a: Vec2,b: Vec2): Vec2 => [(a[0]+b[0])/2,(a[1]+b[1])/2]
/** R12 has no SPLINE: subdivide the exact cubic until its control hull is within .01mm of the chord. */
export function flattenExportBezier(b: Bezier, tolerance = .01, depth = 0): Vec2[] {
  const [a,p,q,z]=b, dx=z[0]-a[0],dy=z[1]-a[1],length=Math.hypot(dx,dy)
  const distance=(p:Vec2)=>{
    const t=length ? Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(length*length))) : 0
    return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy)
  }
  if(Math.max(distance(p),distance(q))<=tolerance) return [a,z]
  if(depth>=20) throw new Error('The curve is too complex for the R12 export tolerance.')
  const ap=middle(a,p),pq=middle(p,q),qz=middle(q,z),l=middle(ap,pq),r=middle(pq,qz),c=middle(l,r)
  return [...flattenExportBezier([a,ap,l,c],tolerance,depth+1).slice(0,-1),...flattenExportBezier([c,r,qz,z],tolerance,depth+1)]
}
/** The model space's own handle: every R14 entity names it as its owner. */
const DXF_MODEL_SPACE = '51'
/**
 * A whole DXF R14 round the entities given: the tables, the two blocks and
 * the object dictionary that release's readers look for before they take a
 * drawing. Until 1.3.96 the file was a header, one layer and the entities,
 * which AutoCAD-family readers took and Rhino refused outright; this is the
 * document QUICKSURFACE's own DXF has. Handles below 100 (hex) are the
 * document's, the entities' start there; `nextHandle` is the first one free.
 */
function dxfR14(entities: string, nextHandle: number, comment?: string): string {
  const table = (name: string, handle: string, count: number, records: string) => group(0, 'TABLE') + group(2, name) + group(5, handle) + group(330, '0') + group(100, 'AcDbSymbolTable') + group(70, count) + records + group(0, 'ENDTAB')
  const record = (kind: string, handle: string, owner: string, sub: string, name: string) => group(0, kind) + group(kind === 'DIMSTYLE' ? 105 : 5, handle) + group(330, owner) + group(100, 'AcDbSymbolTableRecord') + group(100, sub) + group(2, name)
  const linetype = (handle: string, name: string, text: string) => record('LTYPE', handle, '22', 'AcDbLinetypeTableRecord', name) + group(70, 0) + group(3, text) + group(72, 65) + group(73, 0) + group(40, 0)
  const layer = (handle: string, name: string) => record('LAYER', handle, '30', 'AcDbLayerTableRecord', name) + group(70, 0) + group(62, 7) + group(6, 'CONTINUOUS')
  const block = (begin: string, end: string, owner: string, name: string, paper: boolean) =>
    group(0, 'BLOCK') + group(5, begin) + group(330, owner) + group(100, 'AcDbEntity') + (paper ? group(67, 1) : '') + group(8, '0') + group(100, 'AcDbBlockBegin') + group(2, name) + group(70, 0) + group(10, 0) + group(20, 0) + group(30, 0) + group(3, name) + group(1, '')
    + group(0, 'ENDBLK') + group(5, end) + group(330, owner) + group(100, 'AcDbEntity') + (paper ? group(67, 1) : '') + group(8, '0') + group(100, 'AcDbBlockEnd')
  let out = comment ? group(999, comment) : ''
  out += group(0, 'SECTION') + group(2, 'HEADER') + group(9, '$ACADVER') + group(1, 'AC1014') + group(9, '$INSUNITS') + group(70, 4) + group(9, '$MEASUREMENT') + group(70, 1) + group(9, '$HANDSEED') + group(5, Math.max(nextHandle, 0x100).toString(16).toUpperCase()) + group(0, 'ENDSEC')
  out += group(0, 'SECTION') + group(2, 'TABLES')
  out += table('VPORT', '20', 1, record('VPORT', '21', '20', 'AcDbViewportTableRecord', '*ACTIVE') + group(70, 0))
  out += table('LTYPE', '22', 3, linetype('23', 'BYBLOCK', '') + linetype('24', 'BYLAYER', '') + linetype('25', 'CONTINUOUS', 'Solid line'))
  out += table('LAYER', '30', 2, layer('31', '0') + layer('32', 'Sketch'))
  out += table('STYLE', '40', 1, record('STYLE', '41', '40', 'AcDbTextStyleTableRecord', 'STANDARD') + group(70, 0) + group(40, 0) + group(41, 1) + group(50, 0) + group(71, 0) + group(42, 2.5) + group(3, 'txt') + group(4, ''))
  out += table('VIEW', '43', 0, '') + table('UCS', '44', 0, '')
  out += table('APPID', '45', 1, record('APPID', '46', '45', 'AcDbRegAppTableRecord', 'ACAD') + group(70, 0))
  out += table('DIMSTYLE', '47', 1, record('DIMSTYLE', '48', '47', 'AcDbDimStyleTableRecord', 'STANDARD') + group(70, 0))
  out += table('BLOCK_RECORD', '50', 2, record('BLOCK_RECORD', DXF_MODEL_SPACE, '50', 'AcDbBlockTableRecord', '*MODEL_SPACE') + record('BLOCK_RECORD', '52', '50', 'AcDbBlockTableRecord', '*PAPER_SPACE'))
  out += group(0, 'ENDSEC')
  out += group(0, 'SECTION') + group(2, 'BLOCKS') + block('53', '54', DXF_MODEL_SPACE, '*MODEL_SPACE', false) + block('55', '56', '52', '*PAPER_SPACE', true) + group(0, 'ENDSEC')
  out += group(0, 'SECTION') + group(2, 'ENTITIES') + entities + group(0, 'ENDSEC')
  out += group(0, 'SECTION') + group(2, 'OBJECTS') + group(0, 'DICTIONARY') + group(5, '60') + group(330, '0') + group(100, 'AcDbDictionary') + group(3, 'ACAD_GROUP') + group(350, '61') + group(0, 'DICTIONARY') + group(5, '61') + group(330, '60') + group(100, 'AcDbDictionary') + group(0, 'ENDSEC')
  return out + group(0, 'EOF')
}
export function sketchToDxf(entities: readonly SketchEntity[], r14: boolean): string {
  let handle=256
  const entity=(kind:string,sub:string)=>group(0,kind)+group(5,(handle++).toString(16).toUpperCase())+(r14?group(330,DXF_MODEL_SPACE)+group(100,'AcDbEntity'):'')+group(8,'Sketch')+(r14?group(100,sub):'')
  let out=group(0,'SECTION')+group(2,'HEADER')+group(9,'$ACADVER')+group(1,r14?'AC1014':'AC1009')+group(9,'$MEASUREMENT')+group(70,1)+group(0,'ENDSEC')
  out+=group(0,'SECTION')+group(2,'TABLES')+group(0,'TABLE')+group(2,'LAYER')+(r14?group(5,'2')+group(100,'AcDbSymbolTable'):'')+group(70,1)
  out+=group(0,'LAYER')+(r14?group(5,'10')+group(100,'AcDbSymbolTableRecord')+group(100,'AcDbLayerTableRecord'):'')+group(2,'Sketch')+group(70,0)+group(62,7)+group(6,'CONTINUOUS')+group(0,'ENDTAB')+group(0,'ENDSEC')
  out+=group(0,'SECTION')+group(2,'ENTITIES')
  const head=out
  for(const e of entities){
    if(e.construction||e.kind==='point')continue
    if(e.kind==='line') out+=entity('LINE','AcDbLine')+point(e.a)+point(e.b,11)
    else if(e.kind==='circle'||e.kind==='arc'){
      out+=entity(e.kind==='circle'?'CIRCLE':'ARC','AcDbCircle')+point(e.c)+group(40,e.r)
      if(e.kind==='arc'){
        const start=e.sweep>=0?e.start:e.start+e.sweep
        out+=(r14?group(100,'AcDbArc'):'')+group(50,degrees(start))+group(51,degrees(start+Math.abs(e.sweep)))
      }
    }else{
      const curve=splineCurve(e),end=splineEnd(curve)
      if(r14){
        const b=splineStretch(curve,0,end);if(!b)continue
        const knots=b.knots.flatMap((k,i)=>Array<number>(b.mults[i]).fill(k))
        out+=entity('SPLINE','AcDbSpline')+group(210,0)+group(220,0)+group(230,1)+group(70,8+(e.closed?1:0))+group(71,3)+group(72,knots.length)+group(73,b.poles.length)+group(74,0)
        for(const k of knots)out+=group(40,k)
        for(const p of b.poles)out+=point(p)
      }else{
        const pieces=splineStretchBeziers(curve,0,end).pieces
        const points=pieces.flatMap((p,i)=>flattenExportBezier(p).slice(i?1:0))
        if(!points.length)continue
        out+=entity('POLYLINE','')+group(66,1)+point([0,0])+group(70,e.closed?1:0)
        for(const p of points)out+=entity('VERTEX','')+point(p)+group(70,0)
        out+=entity('SEQEND','')
      }
    }
  }
  if(r14) return dxfR14(out.slice(head.length),handle)
  return out+group(0,'ENDSEC')+group(0,'EOF')
}

/** A sketch as it lies in the part: its pieces, in its plane. */
export interface SketchInSpace {
  name: string
  frame: SectionFrame
  entities: readonly SketchEntity[]
  /** The slice points under the sketch, in its own (u, v). */
  referenceChains?: readonly (readonly Vec2[])[]
}

type P3 = [number, number, number]
const cross3 = (a: P3, b: P3): P3 => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]]
const dot3 = (a: P3, b: P3) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const unit3 = (a: P3): P3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0]/l, a[1]/l, a[2]/l] }
const point3 = (p: readonly number[], code = 10) => group(code, p[0]) + group(code + 10, p[1]) + group(code + 20, p[2])

/** A sketch's frame carried by a row-major 3 × 4 matrix (a rigid move). */
function movedFrame(f: SectionFrame, m: readonly number[] | undefined): { o: P3; u: P3; v: P3 } {
  if (!m) return { o: [...f.origin] as P3, u: [...f.basisU] as P3, v: [...f.basisV] as P3 }
  const turn = (d: readonly number[]): P3 => [m[0]*d[0]+m[1]*d[1]+m[2]*d[2], m[4]*d[0]+m[5]*d[1]+m[6]*d[2], m[8]*d[0]+m[9]*d[1]+m[10]*d[2]]
  const o = turn(f.origin)
  return { o: [o[0]+m[3], o[1]+m[7], o[2]+m[11]], u: turn(f.basisU), v: turn(f.basisV) }
}

/**
 * Export Model's "AutoCAD Drawing Exchange (Sketches only)": every sketch
 * given, each where it lies in the part — QUICKSURFACE writes a sketch's
 * lines with their world coordinates, the plane's offset in Z and all, as a
 * DXF R14. A line is two points; a circle or an arc is given in its plane's
 * own object coordinates, found from the plane's normal by the DXF
 * arbitrary-axis rule, with that normal as its extrusion; a spline keeps
 * its poles and knots, in space. Construction pieces and points are left
 * out, as the sketch's own export leaves them. Null with no curve to write.
 */
export function sketchesToDxf(sketches: readonly SketchInSpace[], matrix?: readonly number[]): { text: string; sketches: number; entities: number } | null {
  let handle = 256
  const entity = (kind: string, sub: string) => group(0, kind) + group(5, (handle++).toString(16).toUpperCase()) + group(330, DXF_MODEL_SPACE) + group(100, 'AcDbEntity') + group(8, 'Sketch') + group(100, sub)
  let body = ''
  let written = 0
  let holding = 0
  for (const sk of sketches) {
    const { o, u, v } = movedFrame(sk.frame, matrix)
    const n = unit3(cross3(u, v))
    const at = (p: readonly number[]): P3 => [o[0] + u[0]*p[0] + v[0]*p[1], o[1] + u[1]*p[0] + v[1]*p[1], o[2] + u[2]*p[0] + v[2]*p[1]]
    // The plane's object coordinate system (arbitrary-axis algorithm).
    const ax = unit3(Math.abs(n[0]) < 1/64 && Math.abs(n[1]) < 1/64 ? cross3([0, 1, 0], n) : cross3([0, 0, 1], n))
    const ay = cross3(n, ax)
    const inOcs = (p: P3): P3 => [dot3(p, ax), dot3(p, ay), dot3(p, n)]
    // The angle the sketch's own u makes in that system: arcs turn the same way in both.
    const turn = Math.atan2(dot3(u, ay), dot3(u, ax))
    const extrusion = group(210, n[0]) + group(220, n[1]) + group(230, n[2])
    const before = written
    for (const e of sk.entities) {
      if (e.construction || e.kind === 'point') continue
      if (e.kind === 'line') body += entity('LINE', 'AcDbLine') + point3(at(e.a)) + point3(at(e.b), 11)
      else if (e.kind === 'circle' || e.kind === 'arc') {
        body += entity(e.kind === 'circle' ? 'CIRCLE' : 'ARC', 'AcDbCircle') + point3(inOcs(at(e.c))) + group(40, e.r) + extrusion
        if (e.kind === 'arc') {
          const start = (e.sweep >= 0 ? e.start : e.start + e.sweep) + turn
          body += group(100, 'AcDbArc') + group(50, degrees(start)) + group(51, degrees(start + Math.abs(e.sweep)))
        }
      } else {
        const curve = splineCurve(e), end = splineEnd(curve)
        const b = splineStretch(curve, 0, end)
        if (!b) continue
        const knots = b.knots.flatMap((k, i) => Array<number>(b.mults[i]).fill(k))
        body += entity('SPLINE', 'AcDbSpline') + extrusion + group(70, 8 + (e.closed ? 1 : 0)) + group(71, 3) + group(72, knots.length) + group(73, b.poles.length) + group(74, 0)
        for (const k of knots) body += group(40, k)
        for (const p of b.poles) body += point3(at(p))
      }
      written++
    }
    if (written > before) holding++
  }
  if (written === 0) return null
  const out = dxfR14(body, handle, 'Quick Scan')
  return { text: out, sketches: holding, entities: written }
}

/**
 * The sketches' curves where they lie in the part, for the model's IGES:
 * QUICKSURFACE writes the visible sketches' lines, arcs and splines beside
 * the faces. Construction pieces and points are left out, as the DXF
 * leaves them.
 */
export function sketchCurves3d(sketches: readonly SketchInSpace[], matrix?: readonly number[]): IgesLooseCurve[] {
  const out: IgesLooseCurve[] = []
  for (const sk of sketches) {
    const { o, u, v } = movedFrame(sk.frame, matrix)
    const at = (p: readonly number[]): P3 => [o[0] + u[0]*p[0] + v[0]*p[1], o[1] + u[1]*p[0] + v[1]*p[1], o[2] + u[2]*p[0] + v[2]*p[1]]
    for (const e of sk.entities) {
      if (e.construction || e.kind === 'point') continue
      if (e.kind === 'line') out.push({ kind: 'line', a: at(e.a), b: at(e.b) })
      else if (e.kind === 'circle') out.push({ kind: 'arc', center: at(e.c), x: unit3(u), y: unit3(v), radius: e.r, from: 0, to: 2 * Math.PI })
      else if (e.kind === 'arc') {
        const from = e.sweep >= 0 ? e.start : e.start + e.sweep
        out.push({ kind: 'arc', center: at(e.c), x: unit3(u), y: unit3(v), radius: e.r, from, to: from + Math.abs(e.sweep) })
      } else {
        const curve = splineCurve(e)
        const b = splineStretch(curve, 0, splineEnd(curve))
        if (!b) continue
        out.push({ kind: 'spline', degree: 3, knots: b.knots.flatMap((k, i) => Array<number>(b.mults[i]).fill(k)), poles: b.poles.map((p) => at(p)) })
      }
    }
  }
  return out
}

/** The points of the sketches given, where they lie in the part: the slice
 *  points each was drawn over and its point pieces. */
export function sketchPoints3d(sketches: readonly SketchInSpace[]): P3[] {
  const out: P3[] = []
  for (const sk of sketches) {
    const { o, u, v } = movedFrame(sk.frame, undefined)
    const at = (p: readonly number[]): P3 => [o[0] + u[0]*p[0] + v[0]*p[1], o[1] + u[1]*p[0] + v[1]*p[1], o[2] + u[2]*p[0] + v[2]*p[1]]
    for (const chain of sk.referenceChains ?? []) for (const p of chain) out.push(at(p))
    for (const e of sk.entities) if (e.kind === 'point' && !e.construction) out.push(at(e.p))
  }
  return out
}
