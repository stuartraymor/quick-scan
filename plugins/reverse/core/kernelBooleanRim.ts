// SPDX-License-Identifier: AGPL-3.0-only
import type { ReKernel, Shape } from './kernel'
import type { Vec3 } from '../../../src/core/types'
import { cross, dot, len, normalize, sub } from '../../../src/core/vec'
import type { OcctLike } from './occtTypes'
import { HASH_BOUND } from './kernelOps'

type Phase = { center: Vec3; axis: Vec3; radius: number; matrix: number[]; reduction: number }

/** A parameter seam can split one physical circular edge where both incident
 * faces continue. Choose an existing real junction on the same rim. */
function phaseFor(kernel: ReKernel, o: OcctLike, result: Shape): Phase | null {
  const owned = o.getSubShapes(result, 'face')
  try {
    const bands = owned.filter(
      (f) =>
        o.surfaceType(f) === 'cylinder' && o.subShapeCount(f, 'wire') === 1 && o.subShapeCount(f, 'edge') > 3,
    )
    if (bands.length !== 1) return null
    const face = bands[0],
      uv = o.uvBounds(face),
      data = o.getFaceCylinderData(face)
    if (!data || Math.abs(uv.uMax - uv.uMin - 2 * Math.PI) > 1e-8) return null
    const area = 2 * Math.PI * data.radius * (uv.vMax - uv.vMin)
    if (Math.abs(o.getSurfaceArea(face) - area) > 1e-8 * area) return null
    const id = o.hashCode(face, HASH_BOUND),
      boundary = kernel.edges(result, 0.05).filter((e) => e.faceHashes.includes(id))
    const lines = boundary.filter((e) => e.kind === 'line'),
      arcs = boundary.filter((e) => e.kind === 'circle')
    if (
      lines.length !== 1 ||
      boundary.length !== arcs.length + 1 ||
      lines[0].faceHashes.some((h) => h !== id)
    )
      return null
    const seam = lines[0],
      tolerance = Math.max(1e-7, data.radius * 1e-9)
    const owners = (e: typeof seam) => [...new Set(e.faceHashes)].sort((a, b) => a - b).join(',')
    const at = (p: Vec3) => arcs.filter((e) => e.ends.some((end) => len(sub(end, p)) < tolerance))
    const cutRims = seam.ends.filter((p) => {
      const pieces = at(p)
      return pieces.length === 2 && owners(pieces[0]) === owners(pieces[1])
    })
    if (!cutRims.length) return null
    const start = cutRims[0],
      center = at(start)[0].center
    if (!center) return null
    const axis = normalize(sub(seam.ends[1], seam.ends[0]))
    if (!axis) return null
    const junctions = arcs
      .flatMap((e) => e.ends)
      .filter((p) => {
        if (Math.abs(dot(sub(p, start), axis)) > tolerance) return false
        const pieces = at(p)
        return pieces.length === 2 && owners(pieces[0]) !== owners(pieces[1])
      })
      .sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2])
    if (!junctions.length) return null
    const u = normalize(sub(start, center)), v = normalize(sub(junctions[0], center))
    if (!u || !v) return null
    const co = dot(u, v),
      si = dot(cross(u, v), axis),
      matrix: number[] = []
    // Row-major Rodrigues rotation around the actual bore centre, at the
    // angle between the old meridian and the existing shoulder junction.
    for (let row = 0; row < 3; row++) {
      const vals: number[] = []
      for (let col = 0; col < 3; col++) {
        const skew = row === col ? 0 : ((col + 1) % 3 === row ? 1 : -1) * axis[3 - row - col]
        vals.push((row === col ? co : 0) + (1 - co) * axis[row] * axis[col] + si * skew)
      }
      matrix.push(...vals, center[row] - vals.reduce((sum, x, j) => sum + x * center[j], 0))
    }
    return { center, axis, radius: data.radius, matrix, reduction: cutRims.length }
  } finally {
    for (const face of owned) o.release(face)
  }
}

/** Rotate only a complete cylindrical band and the closed circular wires
 * bounding it in its neighbouring planar faces. The supporting geometry of
 * the operand is unchanged. Its other face boundaries stay intact. */
function rotateOperand(kernel: ReKernel, o: OcctLike, operand: Shape, p: Phase): Shape | null {
  const owned: number[] = []
  const own = (s: number) => {
    owned.push(s)
    return s
  }
  const list = (s: number, kind: 'face' | 'wire' | 'edge') => {
    const a = o.getSubShapes(s, kind)
    owned.push(...a)
    return a
  }
  const id = (s: number) => o.hashCode(s, HASH_BOUND)
  try {
    const faces = list(operand, 'face'),
      bands = faces.filter((f) => {
        if (
          o.surfaceType(f) !== 'cylinder' ||
          o.subShapeCount(f, 'edge') !== 3 ||
          o.subShapeCount(f, 'wire') !== 1
        )
          return false
        const range = o.uvBounds(f),
          r = o.getFaceCylinderData(f)
        if (
          !r ||
          Math.abs(r.radius - p.radius) > 1e-7 ||
          Math.abs(range.uMax - range.uMin - 2 * Math.PI) > 1e-8
        )
          return false
        const rings = list(f, 'edge').filter((e) => o.curveType(e) === 'circle')
        return (
          rings.length === 2 &&
          rings.every((e) => {
            const span = o.curveParameters(e)
            if (Math.abs(span.last - span.first - 2 * Math.PI) > 1e-8) return false
            const a = o.curvePointAtParam(e, span.first),
              b = o.curvePointAtParam(e, (span.first + span.last) / 2)
            const to = sub([(a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2], p.center)
            return len(cross(to, p.axis)) <= 1e-7
          })
        )
      })
    if (bands.length !== 1) return null
    const band = bands[0],
      rims = new Set(
        list(band, 'edge')
          .filter((e) => o.curveType(e) === 'circle')
          .map(id),
      )
    if (rims.size !== 2) return null
    const rebuilt: number[] = []
    let changed = 0
    for (const face of faces) {
      if (face === band) {
        rebuilt.push(own(o.transform(face, p.matrix)))
        continue
      }
      if (!list(face, 'edge').some((e) => rims.has(id(e)))) {
        rebuilt.push(face)
        continue
      }
      if (o.surfaceType(face) !== 'plane') return null
      const outer = id(own(o.outerWire(face))),
        holes: number[] = []
      let outside = 0
      for (const wire of list(face, 'wire')) {
        const edges = list(wire, 'edge'),
          touches = edges.some((e) => rims.has(id(e)))
        if (touches && edges.length !== 1) return null
        const use = touches ? own(o.transform(wire, p.matrix)) : wire
        if (id(wire) === outer) outside = use
        else holes.push(use)
      }
      if (!outside) return null
      const base = own(o.makeFaceOnSurface(face, outside)),
        finished = holes.length ? own(o.addHolesInFace(base, holes)) : base
      const area = o.getSurfaceArea(face)
      if (
        !o.isValid(finished) ||
        o.subShapeCount(finished, 'edge') !== o.subShapeCount(face, 'edge') ||
        Math.abs(o.getSurfaceArea(finished) - area) > 1e-9 * Math.max(1, area)
      )
        return null
      rebuilt.push(
        o.shapeOrientation(finished) === o.shapeOrientation(face) ? finished : own(o.reverseShape(finished)),
      )
      changed++
    }
    if (changed !== 2) return null
    const shape = own(o.sewAndSolidify(rebuilt, 1e-7)) as Shape
    if (!sameSolid(kernel, o, operand, shape, 0)) return null
    owned.pop()
    return shape
  } finally {
    for (const handle of owned.reverse()) o.release(handle)
  }
}

function sameSolid(kernel: ReKernel, o: OcctLike, a: Shape, b: Shape, edgeReduction: number): boolean {
  if (
    o.isNull(b) ||
    o.getShapeType(b) !== 'solid' ||
    !kernel.isClosedSolid(b) ||
    !kernel.isValid(b) ||
    o.subShapeCount(b, 'shell') !== o.subShapeCount(a, 'shell') ||
    kernel.faceCount(b) !== kernel.faceCount(a) ||
    o.subShapeCount(b, 'edge') !== o.subShapeCount(a, 'edge') - edgeReduction
  )
    return false
  const volume = kernel.volume(a),
    area = kernel.surfaceArea(a)
  return (
    Math.abs(kernel.volume(b) - volume) <= 1e-9 * Math.max(1, Math.abs(volume)) &&
    Math.abs(kernel.surfaceArea(b) - area) <= 1e-9 * Math.max(1, area)
  )
}

export function alignBooleanRim(
  kernel: ReKernel,
  o: OcctLike,
  result: Shape,
  stock: Shape,
  tool: Shape,
): Shape | null {
  const phase = phaseFor(kernel, o, result)
  if (!phase) return null
  for (const [i, src] of [stock, tool].entries()) {
    const aligned = rotateOperand(kernel, o, src, phase)
    if (aligned === null) continue
    let tentative: Shape | null = null
    try {
      tentative = kernel.fuseTracked(i === 0 ? aligned : stock, i === 1 ? aligned : tool).shape
      if (sameSolid(kernel, o, result, tentative, phase.reduction)) {
        const accepted = tentative
        tentative = null
        return accepted
      }
    } finally {
      if (tentative !== null) kernel.release(tentative)
      kernel.release(aligned)
    }
  }
  return null
}
