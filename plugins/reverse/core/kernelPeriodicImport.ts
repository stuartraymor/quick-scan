// SPDX-License-Identifier: AGPL-3.0-only
import type { Shape } from './kernelTypes'
import type { OcctLike } from './occtTypes'
import { circleThrough, vec } from './kernelMath'
import { dot, len, sub } from '../../../src/core/vec'
import type { Vec3 } from '../../../src/core/types'
import { HASH_BOUND, isTrap } from './kernelOps'

const TURN = 2 * Math.PI
const ANGLE_EPS = 1e-8
const SAME_POINT = 1e-7
const near = (a: Vec3, b: Vec3) => len(sub(a, b)) <= SAME_POINT

/** A translator may divide a complete periodic cylinder into two half
 * bands and its circular rims into arcs. Preserve every other design edge. */
export function restoreImportedPeriods(o: OcctLike, shape: Shape, afterSew = false): Shape | null {
  const owned: number[] = []
  const subShapes = (s: number, kind: 'edge' | 'face') => {
    const handles = o.getSubShapes(s, kind)
    owned.push(...handles)
    return handles
  }
  const hash = (s: number) => o.hashCode(s, HASH_BOUND)
  const description = (edge: number) => {
    const type = o.curveType(edge)
    const { first, last } = o.curveParameters(edge)
    const point = (t: number) => vec(o.curvePointAtParam(edge, first + t * (last - first)))
    const a = point(0), b = point(1), mid = point(.5)
    return { edge, hash: hash(edge), type, span: Math.abs(last - first), a, b, mid }
  }
  let result: Shape | null = null
  try {
    const edges = subShapes(shape, 'edge')
    const curved = edges.filter(e => o.curveType(e) === 'circle')
    if (curved.length < 2) return null
    const arcs = curved.map(description).filter(e => Math.abs(e.span - Math.PI) <= ANGLE_EPS)
    if(!afterSew && arcs.length!==curved.length)return null
    const periods = new Set<number>()
    for (let i = 0; i < arcs.length; i++) {
      const a = arcs[i]
      for (const b of arcs.slice(i+1)) {
        if (Math.abs(a.span+b.span-TURN) > ANGLE_EPS ||
            !(near(a.a,b.a) && near(a.b,b.b) || near(a.a,b.b) && near(a.b,b.a))) continue
        const first = circleThrough(a.a,a.mid,a.b), second = circleThrough(b.a,b.mid,b.b)
        if (!first || !second || !near(first.center, second.center) || Math.abs(first.radius-second.radius) > SAME_POINT ||
            Math.abs(dot(first.axis,second.axis)) < 1 - ANGLE_EPS || near(a.mid,b.mid)) continue
        periods.add(a.hash)
        periods.add(b.hash)
      }
    }
    if (!periods.size) return null
    const faces = subShapes(shape,'face')
    const halves = new Map<string, number[]>()
    const completeBands = (f: number) => o.surfaceType(f) === 'cylinder' && Math.abs(o.uvBounds(f).uMax-o.uvBounds(f).uMin-TURN) < ANGLE_EPS
    for (const f of faces) {
      if (o.surfaceType(f) !== 'cylinder') continue
      const bounds = o.uvBounds(f)
      if (Math.abs(bounds.uMax-bounds.uMin-Math.PI) > ANGLE_EPS) continue
      const boundary = subShapes(f,'edge')
      const meridians = boundary.filter(e=>o.curveType(e)==='line').map(hash).sort((a,b)=>a-b)
      if (boundary.length !== 4 || meridians.length !== 2 ||
          boundary.filter(e=>o.curveType(e)==='circle' && periods.has(hash(e))).length !== 2) continue
      const key=meridians.join(',')
      halves.set(key,[...(halves.get(key)??[]),f])
    }
    const twins=[...halves].filter(([,f])=>f.length===2)
    if (!twins.length && !(faces.length===1 && o.surfaceType(faces[0])==='plane') && !faces.some(completeBands)) return null
    const allowed = new Set(periods)
    for (const [meridians] of twins) for (const id of meridians.split(',')) allowed.add(Number(id))
    result=o.unifySameDomain(shape) as Shape
    if (o.isNull(result) || !o.isValid(result)) return null
    const newFaces=subShapes(result,'face'), newEdges=subShapes(result,'edge')
    const fullRims=(es:number[])=>es.filter(e=>{
      if(o.curveType(e)!=='circle')return false
      const p=o.curveParameters(e)
      return Math.abs(Math.abs(p.last-p.first)-TURN)<ANGLE_EPS
    }).length
    const restored=fullRims(newEdges)-fullRims(curved)
    if (restored<=0 || faces.length-newFaces.length!==twins.length ||
        newFaces.filter(completeBands).length-faces.filter(completeBands).length!==twins.length ||
        edges.length-newEdges.length!==restored+twins.length ||
        o.subShapeCount(shape,'wire')-o.subShapeCount(result,'wire')!==twins.length) return null
    const area=o.getSurfaceArea(shape)
    if(Math.abs(o.getSurfaceArea(result)-area)>1e-10*Math.max(1,area))return null
    const retained=new Set(newEdges.map(hash))
    const changed=edges.filter(e=>!allowed.has(hash(e)) && !retained.has(hash(e)))
    if(changed.length){
      const candidates=newEdges.map(description)
      for(const e of changed.map(description)){
        if (e.type !== 'line' && e.type !== 'circle') return null
        const i=candidates.findIndex(c=>c.type===e.type && near(e.mid,c.mid) &&
          (near(e.a,c.a)&&near(e.b,c.b) || near(e.a,c.b)&&near(e.b,c.a)))
        if(i<0)return null
        candidates.splice(i,1)
      }
    }
    const accepted=result
    result=null
    return accepted
  } catch(error) {
    if(isTrap(error))throw error
    return null
  } finally {
    if(result!==null)o.release(result)
    for(const h of owned)o.release(h)
  }
}

/** Write complete translated rims as arcs. The split belongs to the STEP
 * copy so the corresponding face stays continuous in the editable model. */
export function splitImportedPeriods(o: OcctLike, source: Shape): Shape {
  let shape=o.copy(source) as Shape
  const temporary:number[]=[]
  const own=(handle:number)=>{temporary.push(handle);return handle}
  try {
    const split=(tools:number[],expectedFaces:number,expectedEdges?:number)=>{
      if(!tools.length)return
      const next=o.split(shape,tools) as Shape
      const area=o.getSurfaceArea(shape)
      const solids=o.subShapeCount(shape,'solid')
      const volume=solids?o.getVolume(shape):0
      if(!o.isNull(next)&&o.isValid(next)&&o.subShapeCount(next,'face')===expectedFaces&&
          (expectedEdges===undefined||o.subShapeCount(next,'edge')===expectedEdges)&&
          o.subShapeCount(next,'solid')===solids&&o.subShapeCount(next,'shell')===o.subShapeCount(shape,'shell')&&
          (!solids||Math.abs(o.getVolume(next)-volume)<=1e-9*Math.max(1,Math.abs(volume)))&&
          Math.abs(o.getSurfaceArea(next)-area)<=1e-10*Math.max(1,area)){
        o.release(shape);shape=next
      }else o.release(next)
    }
    const faces=o.getSubShapes(shape,'face');temporary.push(...faces)
    const generators:number[]=[]
    for(const f of faces){
      if(o.surfaceType(f)!=='cylinder'||o.subShapeCount(f,'wire')!==1||o.subShapeCount(f,'edge')!==3)continue
      const b=o.uvBounds(f),data=o.getFaceCylinderData(f)
      if(!data||Math.abs(b.uMax-b.uMin-TURN)>ANGLE_EPS)continue
      const bandArea=TURN*data.radius*(b.vMax-b.vMin)
      if(Math.abs(o.getSurfaceArea(f)-bandArea)>1e-9*bandArea)continue
      const u=(b.uMin+b.uMax)/2
      generators.push(own(o.makeLineEdge(o.pointOnSurface(f,u,b.vMin),o.pointOnSurface(f,u,b.vMax))))
    }
    split(generators,faces.length+generators.length)
    const edges=o.getSubShapes(shape,'edge');temporary.push(...edges)
    const opposite:number[]=[]
    for(const e of edges){
      if(o.curveType(e)!=='circle')continue
      const p=o.curveParameters(e)
      if(Math.abs(p.last-p.first-TURN)>ANGLE_EPS)continue
      const v=o.curvePointAtParam(e,(p.first+p.last)/2)
      opposite.push(own(o.makeVertex(v.x,v.y,v.z)))
    }
    split(opposite,o.subShapeCount(shape,'face'),edges.length+opposite.length)
    return shape
  } catch(error){
    o.release(shape)
    throw error
  } finally {
    for(const h of temporary)o.release(h)
  }
}
