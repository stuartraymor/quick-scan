// SPDX-License-Identifier: AGPL-3.0-only
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { defaultExtractExtension, applyExtension } from '../src/core/elements/extend'
import { buildMeshGraph } from '../src/core/geometry/buildGraph'
import { parseSTL } from '../src/core/parsers/stl'
import { fitPlaneOnSelection } from '../src/core/fit/fitPlaneFromSeed'
import { fitSphereOnSelection } from '../src/core/fit/fitSphereFromSeed'
import { fitCylinderOnSelection } from '../src/core/fit/fitCylinderFromSeed'
import { fitConeOnSelection } from '../src/core/fit/fitConeFromSeed'
import { fitLineOnSelection } from '../src/core/fit/fitLineOnSelection'
import { addScaled, dot, len, mid, normalize, sub } from '../src/core/vec'
import type { FitData, Vec3 } from '../src/core/types'

const fitters = { plane: fitPlaneOnSelection, cylinder: fitCylinderOnSelection, line: fitLineOnSelection,
  cone: fitConeOnSelection, sphere: fitSphereOnSelection }
export type Primitive = keyof typeof fitters
type Shape =
  | { kind: 'plane'; origin: Vec3; normal: Vec3; nativeBasisDirection: Vec3; nativeDisplaySize: number[] }
  | { kind: 'sphere'; center: Vec3; radius: number }
  | { kind: 'cylinder'; start: Vec3; axis: Vec3; radius: number; length: number }
  | { kind: 'cone'; apex: Vec3; axis: Vec3; halfAngle: number; from: number; length: number }
  | { kind: 'line'; start: Vec3; end: Vec3 }

function geometry(f: FitData): Shape {
  switch (f.kind) {
    case 'plane': return { kind: f.kind, origin: f.center, normal: f.normal, nativeBasisDirection: f.basisU, nativeDisplaySize: [f.extentU, f.extentV] }
    case 'sphere': return { kind: f.kind, center: f.center, radius: f.radius }
    case 'cylinder': return { kind: f.kind, start: addScaled(f.center, f.axis, -f.length / 2), axis: f.axis, radius: f.radius, length: f.length }
    case 'cone': {
      const halfAngle = f.halfAngle * Math.PI / 180
      const distance = f.radius / Math.tan(halfAngle)
      return { kind: f.kind, apex: addScaled(f.center, f.axis, -distance), axis: f.axis, halfAngle, from: distance - f.length / 2, length: f.length }
    }
    case 'line': return { kind: f.kind, start: addScaled(f.center, f.dir, -f.length / 2), end: addScaled(f.center, f.dir, f.length / 2) }
    default: throw new Error('Unexpected Extract Primitives result: ' + f.kind)
  }
}

function deviations(shape: Shape, positions: Float32Array) {
  let sum = 0, squares = 0, max = 0
  const lineDir = shape.kind === 'line' ? normalize(sub(shape.end, shape.start))! : undefined
  for (let j = 0; j < positions.length; j += 3) {
    const p: Vec3 = [positions[j], positions[j+1], positions[j+2]]
    let d: number
    if (shape.kind === 'plane') d = dot(sub(p, shape.origin), shape.normal)
    else if (shape.kind === 'sphere') d = len(sub(p, shape.center)) - shape.radius
    else {
      const delta = sub(p, shape.kind === 'cone' ? shape.apex : shape.start)
      const axis = shape.kind === 'line' ? lineDir! : shape.axis
      const t = dot(delta, axis)
      const radial = len(addScaled(delta, axis, -t))
      d = shape.kind === 'line' ? radial : shape.kind === 'cylinder' ? radial - shape.radius :
        radial * Math.cos(shape.halfAngle) - t * Math.sin(shape.halfAngle)
    }
    sum += Math.abs(d)
    squares += d*d
    max = Math.max(max, Math.abs(d))
  }
  const count = positions.length / 3
  return { meanAbsolute: sum / count, maxAbsolute: max, rms: Math.sqrt(squares / count) }
}

export function measure(kind: Primitive, dir = new URL('./data/extract-primitives/', import.meta.url)) {
  const metadata = JSON.parse(readFileSync(new URL('reference.json', dir), 'utf8'))[kind]
  const bytes = gunzipSync(readFileSync(new URL(kind + '.stl.gz', dir)))
  if (createHash('sha256').update(bytes).digest('hex') !== metadata.sha256) throw Error('Fixture hash mismatch: ' + kind)
  const mesh = buildMeshGraph(parseSTL(Uint8Array.from(bytes).buffer))
  const selection = Uint32Array.from({ length: mesh.vertexCount }, (_, i) => i)
  const fit = fitters[kind](mesh, selection, { method: 'gaussian', sigma: 0, extractPrimitive: true })
  const drawn = applyExtension(fit, defaultExtractExtension(fit, { positions: mesh.positions, selection }))
  const quick = geometry(drawn)
  const native = metadata.native as Shape
  return { points: selection.length, native, quick, nativeDeviation: deviations(native, mesh.positions),
    quickDeviation: deviations(quick, mesh.positions) }
}

export function center(s: Shape): Vec3 {
  switch (s.kind) {
    case 'plane': return s.origin
    case 'sphere': return s.center
    case 'cylinder': return addScaled(s.start, s.axis, s.length / 2)
    case 'line': return mid(s.start, s.end)
    case 'cone': return s.apex
  }
}
