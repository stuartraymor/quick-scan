// SPDX-License-Identifier: AGPL-3.0-only
import type { Vec2 } from '../../../src/core/flat/types'
import type { KernelMesh } from './kernel'
import { addEntity, emptySketch } from './sketch'

/** Develop a connected triangulated face into a plane by preserving the
 * three edge lengths of each triangle. Cycles independently predict the
 * same vertex on a developable patch. On compound curvature, distribute
 * the closure error over the triangulation before tracing its boundary. */
export function flattenSheet(mesh: KernelMesh, faceHash?: number) {
  const triangles: number[][] = []
  const edges = new Map<string, { a: number; b: number; faces: number[] }>()
  const key = (a: number, b: number) => a < b ? a + '/' + b : b + '/' + a
  const length = (a: number, b: number) => Math.hypot(...[0, 1, 2].map(k => mesh.positions[3*a+k] - mesh.positions[3*b+k]))
  for (let i = 0; i < mesh.indices.length; i += 3) {
    if (faceHash !== undefined && mesh.faceHash?.[i/3] !== faceHash) continue
    const tri = Array.from(mesh.indices.subarray(i, i+3))
    if (new Set(tri).size < 3) continue
    const id = triangles.push(tri) - 1
    for (let j = 0; j < 3; j++) {
      const a = tri[j], b = tri[(j+1)%3], k = key(a,b)
      const edge = edges.get(k)
      if (!edge) edges.set(k, { a, b, faces: [id] })
      else {
        if (edge.faces.length !== 1 || edge.a === a) throw new Error('Select an oriented face with a manifold boundary.')
        edge.faces.push(id)
      }
    }
  }
  if (!triangles.length) throw new Error('Select a triangulated CAD face.')
  const uv = new Map<number, Vec2>()
  const [first, second] = triangles[0]
  uv.set(first, [0,0]); uv.set(second, [length(first,second),0])
  const queue = [0], visited = new Set(queue)
  let maxClosure = 0
  for (let j = 0; j < queue.length; j++) {
    const tri = triangles[queue[j]]
    const side = tri.findIndex((a,i) => uv.has(a) && uv.has(tri[(i+1)%3]))
    const a = tri[side], b = tri[(side+1)%3], c = tri[(side+2)%3]
    const p = uv.get(a)!, q = uv.get(b)!
    const ab = length(a,b), ac = length(a,c), bc = length(b,c)
    const dx = q[0]-p[0], dy = q[1]-p[1], base = Math.hypot(dx,dy)
    if (base < 1e-10 || ab < 1e-10) throw new Error('A collapsed triangle cannot be flattened.')
    const u = (ac*ac + ab*ab - bc*bc)/(2*ab), v = Math.sqrt(Math.max(0, ac*ac-u*u))
    const predicted: Vec2 = [p[0]+(u*dx-v*dy)/base, p[1]+(u*dy+v*dx)/base]
    const known = uv.get(c)
    if (known) maxClosure = Math.max(maxClosure, Math.hypot(known[0]-predicted[0], known[1]-predicted[1]))
    else uv.set(c,predicted)
    for (let i = 0; i < 3; i++) {
      for (const next of edges.get(key(tri[i],tri[(i+1)%3]))!.faces) {
        if (!visited.has(next)) { visited.add(next); queue.push(next) }
      }
    }
  }
  if (visited.size !== triangles.length) throw new Error('Select one connected face to flatten.')
  const next = new Map<number, number>()
  for (const edge of edges.values()) if (edge.faces.length === 1) {
    if (next.has(edge.a)) throw new Error('The boundary branches. Select one face with a continuous outline.')
    next.set(edge.a,edge.b)
  }
  if (!next.size) throw new Error('A closed skin needs a seam before flattening.')
  let maxStrain = 0
  if (maxClosure > 0.02) {
    const springs = Array.from(edges.values(), ({a, b}) => ({
      p: uv.get(a)!, q: uv.get(b)!, rest: length(a, b),
    }))
    // Alternating the traversal avoids a persistent bias toward the last
    // boundary traversed. Work is bounded for interactive tessellations.
    const iterations = Math.min(600, Math.max(12, Math.floor(2_000_000 / springs.length)))
    for (let pass = 0; pass < iterations; pass++) {
      let largestMove = 0
      for (let j = 0; j < springs.length; j++) {
        const {p, q, rest} = springs[pass % 2 ? springs.length - j - 1 : j]
        const dx = q[0] - p[0], dy = q[1] - p[1], distance = Math.hypot(dx, dy)
        if (distance <= 1e-12 || rest <= 1e-12) throw new Error('A collapsed triangle cannot be flattened.')
        const move = (distance - rest) * 0.25
        p[0] += dx / distance * move
        p[1] += dy / distance * move
        q[0] -= dx / distance * move
        q[1] -= dy / distance * move
        largestMove = Math.max(largestMove, Math.abs(move))
      }
      if (largestMove < 1e-8) break
    }
    for (const {p, q, rest} of springs) {
      maxStrain = Math.max(maxStrain, Math.abs(Math.hypot(q[0] - p[0], q[1] - p[1]) / rest - 1))
    }
    for (const [a, b, c] of triangles) {
      const p = uv.get(a)!, q = uv.get(b)!, r = uv.get(c)!
      if ((q[0]-p[0])*(r[1]-p[1]) <= (q[1]-p[1])*(r[0]-p[0])) {
        throw new Error('Flattening overlaps or collapses a triangle. Split the face into smaller patches.')
      }
    }
    // Positive triangle areas are local. Two distant portions of the
    // outline can still cross, including across an inner loop.
    const boundary = Array.from(next, ([a,b]) => {
      const p = uv.get(a)!, q = uv.get(b)!
      return {a, b, p, q, minX: Math.min(p[0], q[0]), maxX: Math.max(p[0], q[0])}
    }).sort((e, f) => e.minX - f.minX)
    const side = (p: Vec2, q: Vec2, r: Vec2) => (q[0]-p[0])*(r[1]-p[1]) - (q[1]-p[1])*(r[0]-p[0])
    for (let i = 0; i < boundary.length; i++) {
      const e = boundary[i]
      for (let j = i+1; j < boundary.length && boundary[j].minX <= e.maxX; j++) {
        const f = boundary[j]
        if (e.b === f.a || f.b === e.a) continue
        if (Math.max(e.p[1],e.q[1]) < Math.min(f.p[1],f.q[1]) || Math.max(f.p[1],f.q[1]) < Math.min(e.p[1],e.q[1])) continue
        if (side(e.p,e.q,f.p)*side(e.p,e.q,f.q) <= 0 && side(f.p,f.q,e.p)*side(f.p,f.q,e.q) <= 0)
          throw new Error('The flattened boundary crosses itself. Split the face into smaller patches.')
      }
    }
  }
  const sketch = emptySketch()
  while (next.size) {
    const start = next.keys().next().value!
    const loop: Vec2[] = []
    let index = start
    do {
      const end = next.get(index)
      if (end === undefined) throw new Error('The flattened boundary is open.')
      loop.push(uv.get(index)!); next.delete(index); index = end
    } while (index !== start)
    // Drop collinear tessellation points along straight boundaries.
    const corners = loop.filter((b,i) => {
      const a = loop[(i+loop.length-1)%loop.length], c = loop[(i+1)%loop.length]
      return Math.abs((b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0])) > 1e-9*Math.max(1,Math.hypot(c[0]-a[0], c[1]-a[1]))
    })
    if (corners.length < 3) throw new Error('The flattened outline has no area.')
    for (let i=0;i<corners.length;i++) addEntity(sketch,{ kind:'line', a:corners[i], b:corners[(i+1)%corners.length] })
  }
  return { sketch, maxClosure, maxStrain }
}
