// SPDX-License-Identifier: AGPL-3.0-only
import type { PrincipalFrame } from '../../../src/core/deviation/prealign'
import type { Vec3 } from '../../../src/core/types'
import { choleskySolve, cross, dot, normalizeOrZ } from '../../../src/core/fit/linalg'
import { convexHull } from '../../../src/core/geometry/planarBounds'

/** Keep an actual marked vertex nearest the physical centre of each occupied
 * cell. Refine the world-axis grid until it resolves at least 10,000 vertices.
 * This keeps dense triangulation from overweighting one part of the sheet. */
export function refinedSamples(points: Float32Array | Float64Array): Float32Array | Float64Array {
  const target = 10_000
  if (points.length <= 3 * target) return points
  const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < points.length; i += 3) for (let axis = 0; axis < 3; axis++) {
    low[axis] = Math.min(low[axis], points[i + axis])
    high[axis] = Math.max(high[axis], points[i + axis])
  }
  for (let divisions = 32; divisions <= 16_384; divisions *= 2) {
    const width = high.map((v, axis) => (v - low[axis]) / divisions)
    const cells = new Map<number, { offset: number; distance: number }>()
    for (let i = 0; i < points.length; i += 3) {
      let key = 0, distance = 0
      for (let axis = 0; axis < 3; axis++) {
        const relative = points[i + axis] - low[axis]
        const cell = width[axis] ? Math.min(divisions - 1, Math.floor(relative / width[axis])) : 0
        key = key * divisions + cell
        distance += (relative - (cell + 0.5) * width[axis]) ** 2
      }
      const previous = cells.get(key)
      if (!previous || distance < previous.distance) cells.set(key, { offset: i, distance })
    }
    if (cells.size < target) continue
    if (cells.size === points.length / 3) return points
    const samples = new Float64Array(3 * cells.size)
    let cursor = 0
    for (const { offset } of cells.values()) {
      samples[cursor++] = points[offset]
      samples[cursor++] = points[offset + 1]
      samples[cursor++] = points[offset + 2]
    }
    return samples
  }
  return points
}

/**
 * Compare the orthogonal least-squares plane with the plane obtained from
 * x · w = 1. The latter can reduce mean absolute distance on an asymmetric
 * patch. Solve in the covariance eigenbasis to avoid subtracting large world
 * coordinates in the normal equations.
 */
export function refinedSelectionFrame(xyz: Float32Array | Float64Array, frame: PrincipalFrame): PrincipalFrame {
  const { centroid, axes, spread } = frame
  const smallest = spread[2]
  if (!(smallest > Number.EPSILON * spread[0])) return frame

  // A scaled C⁻¹ centroid. The positive common scale cancels on normalization.
  const weighted: Vec3 = [0, 0, 0]
  for (let i = 0; i < 3; i++) {
    const coefficient = dot(axes[i], centroid) * (smallest / spread[i]) ** 2
    for (let k = 0; k < 3; k++) weighted[k] += coefficient * axes[i][k]
  }
  const size = Math.hypot(...weighted)
  if (!(size > 0)) return frame
  const normal: Vec3 = [weighted[0] / size, weighted[1] / size, weighted[2] / size]
  const lift = smallest * smallest / size
  let orthogonalError = 0
  let algebraicError = 0
  for (let i = 0; i < xyz.length; i += 3) {
    const x = xyz[i] - centroid[0], y = xyz[i + 1] - centroid[1], z = xyz[i + 2] - centroid[2]
    orthogonalError += Math.abs(x * axes[2][0] + y * axes[2][1] + z * axes[2][2])
    algebraicError += Math.abs(x * normal[0] + y * normal[1] + z * normal[2] - lift)
  }
  if (!(algebraicError < orthogonalError)) return frame
  const origin: Vec3 = [centroid[0] + lift * normal[0], centroid[1] + lift * normal[1], centroid[2] + lift * normal[2]]
  if (dot(normal, axes[2]) < 0) for (let k = 0; k < 3; k++) normal[k] = -normal[k]
  const along = cross(axes[1], normal)
  if (Math.hypot(...along) < 1e-10) return frame
  const u = normalizeOrZ(along)
  return { centroid: origin, axes: [u, cross(normal, u), normal], spread }
}

/** Selection bounds in the principal plane, sampled at three-degree intervals. */
export function refinedBoxAngle(points: Float64Array): number {
  const hull = convexHull(points)
  let best = Infinity, angle = 0
  for (let d = 0; d < 90; d += 3) {
    const t = d * Math.PI / 180, c = Math.cos(t), s = Math.sin(t)
    let lo = Infinity, hi = -Infinity, bottom = Infinity, top = -Infinity
    for (let i = 0; i < hull.length; i += 2) {
      const u = c*hull[i] + s*hull[i+1], v = -s*hull[i] + c*hull[i+1]
      lo = Math.min(lo,u); hi = Math.max(hi,u)
      bottom = Math.min(bottom,v); top = Math.max(top,v)
    }
    const area = (hi-lo)*(top-bottom)
    if (area < best) { best = area; angle = t }
  }
  return angle
}

const choose = [[1],[1,1],[1,2,1],[1,3,3,1],[1,4,6,4,1]]
function derivatives(t: number, order: number): number[] {
  const n = 4-order
  const lower = choose[n].map((c,i) => c * t**i * (1-t)**(n-i))
  const factor = [1,4,12,24][order]
  return choose[4].map((_,i) => choose[order].reduce((sum,c,j) =>
    sum + factor * (-1)**(order-j) * c * (lower[i-j] ?? 0), 0))
}

/** Integrate each product of quartic Bernstein derivatives on the unit interval.
 * Its degree is 8 - a - b. The symmetric rules below were calibrated on
 * measured low-curvature reference patches. Near a fold, the caller can
 * retry the fit using the full-precision integral. */
function quarticFairness(): Float64Array {
  const rules: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
    [[-0.5773500003533092, 0.9999999985065433], [0.5773500003533092, 0.9999999985065433]],
    [[-0.7745901070942137, 0.5555509136678594], [0, 0.888878172029419], [0.7745901070942137, 0.5555509136678594]],
    [[-0.8611300000609349, 0.3478499997189397], [-0.33998000022769553, 0.6521400003988942], [0.33998000022769553, 0.6521400003988942], [0.8611300000609349, 0.3478499997189397]],
    [[-0.9061709986983202, 0.23691925510337036], [-0.5384659119213884, 0.47861980360435996], [0, 0.568901883657316], [0.5384659119213884, 0.47861980360435996], [0.9061709986983202, 0.23691925510337036]]
  ]
  const gram = Array.from({ length: 4 }, (_, a) => Array.from({ length: 4 }, (_, b) => {
    const rule = rules[Math.floor((10 - a - b) / 2) - 2]
    const result = new Float64Array(25)
    for (const [node, weight] of rule) {
      const left = derivatives((node + 1) / 2, a)
      const right = derivatives((node + 1) / 2, b)
      for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) {
        result[5 * i + j] += (weight / 2) * left[i] * right[j]
      }
    }
    return result
  }))
  const matrix = new Float64Array(625)
  for (let i = 0; i < 25; i++) for (let j = 0; j <= i; j++) {
    const u = 5 * Math.floor(i / 5) + Math.floor(j / 5)
    const v = 5 * (i % 5) + j % 5
    const product = (au: number, bu: number, av: number, bv: number) => gram[au][bu][u] * gram[av][bv][v]
    const hessian = product(2, 2, 0, 0) + 2 * product(1, 1, 1, 1) + product(0, 0, 2, 2)
    const gradientU = product(3, 3, 0, 0) + product(3, 1, 0, 2) + product(1, 3, 2, 0) + product(1, 1, 2, 2)
    const gradientV = product(0, 0, 3, 3) + product(0, 2, 3, 1) + product(2, 0, 1, 3) + product(2, 2, 1, 1)
    matrix[25 * i + j] = 0.054 * hessian + 0.0054 * (gradientU + gradientV)
  }
  return matrix
}
/** Integrate the squared Hessian and squared gradient of the Laplacian over
 * the unit square. Five-point Gauss quadrature is exact for these polynomials. */
function exactQuarticFairness(): Float64Array {
  const nodes = [0,-0.5384693101056831,0.5384693101056831,-0.906179845938664,0.906179845938664]
  const weights = [0.5688888888888889,0.4786286704993665,0.4786286704993665,0.2369268850561891,0.2369268850561891]
  const basis = nodes.map(x => [0,1,2,3].map(d => derivatives((x+1)/2,d)))
  const matrix = new Float64Array(625)
  for (let i=0;i<5;i++) for (let j=0;j<5;j++) {
    const u=basis[i], v=basis[j]
    const terms = Array.from({length:25},(_,k) => {
      const a=Math.floor(k/5), b=k%5
      return [u[2][a]*v[0][b],u[1][a]*v[1][b],u[0][a]*v[2][b],
        u[3][a]*v[0][b]+u[1][a]*v[2][b],u[2][a]*v[1][b]+u[0][a]*v[3][b]]
    })
    for (let a=0;a<25;a++) for (let b=0;b<=a;b++) {
      const x=terms[a],y=terms[b]
      matrix[25*a+b] += weights[i]*weights[j]/4 * (
        0.054*(x[0]*y[0]+2*x[1]*y[1]+x[2]*y[2])+0.0054*(x[3]*y[3]+x[4]*y[4]))
    }
  }
  return matrix
}
const exactFairness = exactQuarticFairness()
const fairness = quarticFairness()
type Range = [number,number]
export type QuarticPoles = [Float64Array,Float64Array,Float64Array]
/** Bounded least squares for the 25 height poles. Fix the first bound met
 * on the way to the free solution and release a bound with an inward
 * descent direction. The other two coordinates retain their full freedom. */
function boundedHeights(matrix: Float64Array, rhs: Float64Array, start: Float64Array, [low, high]: Range) {
  const size = rhs.length
  const at = start.map(value => Math.max(low, Math.min(high, value)))
  const active = new Int8Array(size)
  const entry = (a: number, b: number) => matrix[Math.max(a, b) * size + Math.min(a, b)]
  for (let iteration = 0; iteration < 4 * size; iteration++) {
    const free = Array.from({length: size}, (_, i) => i).filter(i => !active[i])
    const reduced = new Float64Array(free.length ** 2)
    const load = Float64Array.from(free, (i, row) => {
      for (let col = 0; col <= row; col++) reduced[row * free.length + col] = entry(i, free[col])
      let value = rhs[i]
      for (let j = 0; j < size; j++) if (active[j]) value -= entry(i, j) * at[j]
      return value
    })
    const target = choleskySolve(free.length, reduced, load)
    if (!target) return null
    let fraction = 1, hit = -1, side = 0
    for (const [j, i] of free.entries()) {
      const delta = target[j] - at[i]
      const sign = target[j] < low ? -1 : target[j] > high ? 1 : 0
      if (!sign) continue
      const t = ((sign < 0 ? low : high) - at[i]) / delta
      if (t < fraction) { fraction = t; hit = i; side = sign }
    }
    for (const [j, i] of free.entries()) at[i] += fraction * (target[j] - at[i])
    if (hit >= 0) { active[hit] = side; at[hit] = side < 0 ? low : high; continue }
    let release = -1, worst = 0
    for (let i = 0; i < size; i++) {
      if (!active[i]) continue
      let gradient = -rhs[i]
      for (let j = 0; j < size; j++) gradient += entry(i, j) * at[j]
      const violation = active[i] * gradient
      if (violation > worst && violation > 1e-10 * Math.max(1, Math.abs(rhs[i]))) {
        worst = violation; release = i
      }
    }
    if (release < 0) return at
    active[release] = 0
  }
  return null
}
function values(t:number, b:Float64Array, d:Float64Array):void {
  const s=1-t, a=s*s*s, c=3*s*s*t, e=3*s*t*t, f=t*t*t
  b[0]=s*a; b[1]=4*t*a; b[2]=6*s*s*t*t; b[3]=4*s*f; b[4]=t*f
  d[0]=-4*a; d[1]=4*(a-c); d[2]=4*(c-e); d[3]=4*(e-f); d[4]=4*f
}
function secondDerivatives(t: number, out: Float64Array): void {
  const a = (1 - t) ** 2, b = 2 * t * (1 - t), c = t * t
  out[0] = 12 * a
  out[1] = 12 * (b - 2 * a)
  out[2] = 12 * (a - 2 * b + c)
  out[3] = 12 * (b - 2 * c)
  out[4] = 12 * c
}
const bounded = (t:number) => Math.max(0,Math.min(1,t))
class QuarticEvaluation {
  u = new Float64Array(5); v = new Float64Array(5)
  du = new Float64Array(5); dv = new Float64Array(5)
  row = new Float64Array(25)
  position = new Float64Array(3); tangentU = new Float64Array(3); tangentV = new Float64Array(3)
  basis(u:number,v:number):void {
    values(u,this.u,this.du); values(v,this.v,this.dv)
    for (let a=0;a<5;a++) for (let b=0;b<5;b++) this.row[a*5+b]=this.u[a]*this.v[b]
  }
  private secondU = new Float64Array(5)
  private secondV = new Float64Array(5)

  /** One curvature-corrected step on each isoparametric curve. Both curves
   * start at the same UV before the next control-net solve. */
  refitParameters(poles: QuarticPoles, x: number, y: number, z: number, u: number, v: number): [number, number] {
    this.basis(u, v)
    secondDerivatives(u, this.secondU)
    secondDerivatives(v, this.secondV)
    let gradientU = 0, gradientV = 0, curvatureU = 0, curvatureV = 0
    for (let axis = 0; axis < 3; axis++) {
      let position = 0, tangentU = 0, tangentV = 0, secondU = 0, secondV = 0
      for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) {
        const pole = poles[axis][i * 5 + j]
        position += this.row[i * 5 + j] * pole
        tangentU += this.du[i] * this.v[j] * pole
        tangentV += this.u[i] * this.dv[j] * pole
        secondU += this.secondU[i] * this.v[j] * pole
        secondV += this.u[i] * this.secondV[j] * pole
      }
      const residual = (axis === 0 ? x : axis === 1 ? y : z) - position
      gradientU += residual * tangentU
      gradientV += residual * tangentV
      curvatureU += tangentU * tangentU - residual * secondU
      curvatureV += tangentV * tangentV - residual * secondV
    }
    // Past a turning point of an isoparametric curve the stationary-point
    // equation can have a negative derivative. Its sign sets the direction.
    const nextU = Math.abs(curvatureU) > 1e-12 ? u + gradientU / curvatureU : u
    const nextV = Math.abs(curvatureV) > 1e-12 ? v + gradientV / curvatureV : v
    // A projection updates one surface point. Clamping a coordinate pins a
    // marked vertex to an unrelated rim position during subsequent solves.
    return nextU >= 0 && nextU <= 1 && nextV >= 0 && nextV <= 1 ? [nextU, nextV] : [u, v]
  }

  /** The first solve leaves the two in-plane coordinates affine. Its height
   * derivatives give the surface normal at each marked point directly. */
  needsRefinement(heights: Float64Array, u: Float64Array, v: Float64Array, width: number, height: number): boolean {
    for (let k = 0; k < u.length; k++) {
      values(u[k], this.u, this.du)
      values(v[k], this.v, this.dv)
      let riseU = 0, riseV = 0
      for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) {
        const z = heights[5 * i + j]
        riseU += this.du[i] * this.v[j] * z
        riseV += this.u[i] * this.dv[j] * z
      }
      if (1 / Math.hypot(1, riseU / width, riseV / height) < 0.99) return true
    }
    return false
  }

  project(poles:QuarticPoles,x:number,y:number,z:number,u:number,v:number):[number,number,number] {
    u=bounded(u); v=bounded(v)
    for (let step=0;;step++) {
      this.basis(u,v)
      const p=this.position, tu=this.tangentU, tv=this.tangentV
      p.fill(0); tu.fill(0); tv.fill(0)
      for (let i=0;i<25;i++) {
        const a=Math.floor(i/5), b=i%5, gu=this.du[a]*this.v[b], gv=this.u[a]*this.dv[b]
        for (let k=0;k<3;k++) {
          const c=poles[k][i]
          p[k]+=this.row[i]*c; tu[k]+=gu*c; tv[k]+=gv*c
        }
      }
      const rx=x-p[0], ry=y-p[1], rz=z-p[2]
      const dot=(a:Float64Array,b:Float64Array)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
      const A=dot(tu,tu), B=dot(tu,tv), C=dot(tv,tv), den=A*C-B*B
      const g=rx*tu[0]+ry*tu[1]+rz*tu[2], h=rx*tv[0]+ry*tv[1]+rz*tv[2]
      const limit=(d:number)=>Math.max(-0.125,Math.min(0.125,d))
      const un=den>1e-14*A*C?bounded(u+limit((C*g-B*h)/den)):u
      const vn=den>1e-14*A*C?bounded(v+limit((A*h-B*g)/den)):v
      if (step===6 || Math.abs(un-u)+Math.abs(vn-v)<1e-10) {
        const side=rx*(tu[1]*tv[2]-tu[2]*tv[1])+ry*(tu[2]*tv[0]-tu[0]*tv[2])+rz*(tu[0]*tv[1]-tu[1]*tv[0])
        return [u,v,(side<0?-1:1)*Math.hypot(rx,ry,rz)]
      }
      u=un; v=vn
    }
  }
}
export function quarticProjector(poles:QuarticPoles, ur:Range,vr:Range) {
  const ev=new QuarticEvaluation(), w=ur[1]-ur[0], h=vr[1]-vr[0]
  return (x:number,y:number,z:number):[number,number,number] => {
    const [u,v,dist]=ev.project(poles,x,y,z,(x-ur[0])/w,(y-vr[0])/h)
    return [ur[0]+u*w,vr[0]+v*h,dist]
  }
}

/** Alternate regularized control point fitting with closest-point UV updates.
 * The initial affine patch lies in the selection's principal plane. */
export function fitQuartic(x:Float64Array,y:Float64Array,z:Float64Array,ur:Range,vr:Range,
  boundedMargin?: { prior: QuarticPoles; heights: Range }, exactIntegration = false):QuarticPoles {
  const w=ur[1]-ur[0], h=vr[1]-vr[0], n=x.length
  const u=Float64Array.from(x,p=>(p-ur[0])/w), v=Float64Array.from(y,p=>(p-vr[0])/h)
  const base:QuarticPoles=[Float64Array.from({length:25},(_,i)=>ur[0]+w*Math.floor(i/5)/4),
    Float64Array.from({length:25},(_,i)=>vr[0]+h*(i%5)/4),new Float64Array(25)]
  const ev=new QuarticEvaluation()
  let steps = 2
  let boundedWeight = 1
  let poles = base
  // Preserve the calibrated fairness of adequately sampled patches. With
  // fewer than eight points per pole, ease the penalty so sparse data can
  // still carry the measured curvature into the fit.
  const sampleWeight = Math.min(1, n / (8 * base[2].length)) ** 3
  for (let step = 0; step < steps; step++) {
    const bounds = step > 0 ? boundedMargin : undefined
    const weight = bounds ? boundedWeight : 2 ** (1 - step)
    const normal = Float64Array.from(exactIntegration ? exactFairness : fairness, a => a * weight * sampleWeight)
    const rhs=[new Float64Array(25),new Float64Array(25),new Float64Array(25)]
    for (let i=0;i<n;i++) {
      if (step) [u[i],v[i]]=ev.refitParameters(poles,x[i],y[i],z[i],u[i],v[i])
      ev.basis(u[i],v[i])
      const row=ev.row, rx=x[i]-(ur[0]+w*u[i]), ry=y[i]-(vr[0]+h*v[i])
      for (let a=0;a<25;a++) {
        const t=row[a], offset=25*a
        rhs[0][a]+=t*rx; rhs[1][a]+=t*ry; rhs[2][a]+=t*z[i]
        for (let b=0;b<=a;b++) normal[offset+b]+=t*row[b]
      }
    }
    const heights=bounds && boundedHeights(normal,rhs[2],poles[2],bounds.heights)
    if (bounds && !heights) return bounds.prior
    poles=rhs.map((r,k)=>{
      const solved=(k===2 && heights) || choleskySolve(25,normal,r)
      if (!solved) throw Error('The selected points do not constrain the Refined surface.')
      return solved.map((a,i)=>a+base[k][i])
    }) as QuarticPoles
    if (step === 0) {
      const refinementSteps = ev.needsRefinement(poles[2], u, v, w, h) ? 13 : 2
      steps = refinementSteps
      if (boundedMargin) {
        // Resume from the unconstrained net for the two constrained solves.
        poles = boundedMargin.prior
        boundedWeight = 2 ** (2 - refinementSteps)
        steps = 3
      }
    }
  }
  return poles
}
