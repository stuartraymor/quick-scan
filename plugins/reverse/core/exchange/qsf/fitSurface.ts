// SPDX-License-Identifier: AGPL-3.0-only
// A QUICKSURFACE 8 Fit Surface (record type 25), read from the two saved
// projects that hold one (surface-behavior-2026-11-09/native-preserved.qsf
// and audit-2026-11-08/native-start-audit.qsf, "Fit Surface(1)"):
//
// - the object header — its word at 32 shown (1) or hidden (0); the word at
//   36 is a setting not read (01 09 01 00 in both);
// - the name (its length at 116: this header is 4 bytes shorter than a
//   plane's) and the GUID again, 12 zero bytes;
// - the points it was fitted to: a 64-bit count, then xyz floats — points
//   on the scan's triangles, not its vertices;
// - the control net's U and V counts, two fitting settings (40 and 1 in
//   most; 0 and 0, 3 or 5 in some), two zero words, then a grid of points
//   the fit kept — none (0 × 0), or one more than the net each way (6 × 6
//   on a 5 × 5 net: 35 of 1,744 native Fit Surfaces in 1.3.66's survey) —
//   its xyz floats, a zero word and 1. With a grid the surface is cubic with
//   as many poles as the grid (the grid points are not those poles: up to
//   17 mm apart on 05-aerosol_knob); without one it has as many as the net;
// - the fitted face as OCCT BREP text ("CASCADE Topology V3"): one
//   untrimmed face on one non-rational B-spline surface.
//
// The surface is what comes across, exactly: its degrees, knots and poles.
// The pole counts before the BREP must be the surface's. Anything else is
// refused, not guessed at.
import type { PolynomialSurface } from '../../surfaceStep'
import { validate as validateControlSurface } from '../../surfaceStep'

export interface QsfFitSurface {
  guid: string
  name: string
  visible: boolean
  /** The points it was fitted to, xyz. */
  points: Float32Array
  net: { u: number; v: number }
  surface: PolynomialSurface
  /** The objects built on it (their GUIDs), in the project's own records. */
  links: string[]
  /** The two fitting settings saved with it, as read — not applied: the
   *  surface is what the fit made. */
  settings: [number, number]
  /** The grid saved with it, xyz, (net.u + 1) × (net.v + 1) points, or
   *  none. Kept as read, not applied: the surface is what the fit made. */
  grid?: Float32Array
}

const MAX_POINTS = 5_000_000
const hex = (a: Uint8Array) => Array.from(a, n => n.toString(16).padStart(2, '0')).join('')
// The four edges of the unit parameter square, as the BREP's 2D curves: the
// face is the whole surface, untrimmed.
const UNTRIMMED = ['1 0 0 0 1', '1 0 0 1 0', '1 1 0 0 1', '1 0 1 1 0']

export function decodeQsfFitSurface(record: Uint8Array): QsfFitSurface {
  const fail = (why: string): never => { throw new Error(`Unsupported QSF fit surface: ${why}`) }
  if (record.length < 240 || record.length > 256 * 1024 * 1024) fail('record size')
  const v = new DataView(record.buffer, record.byteOffset, record.byteLength)
  if (v.getUint32(0, true) !== 0x1a2b3c19 || v.getUint32(8, true) !== 0 || v.getUint32(28, true) !== 0x007b694a) fail('header')
  const shown = v.getUint32(32, true)
  if (shown > 1 || record.subarray(40, 116).some(x => x !== 0)) fail('header')
  // Its object header is 4 bytes shorter than a plane's: the name's length
  // at 116, the name from 120.
  const chars = v.getUint32(116, true), b = 120 + chars * 2
  if (chars === 0 || chars > 1024 || b + 32 > record.length) fail('name')
  const guid = hex(record.subarray(12, 28))
  // The GUID again, 8 zero bytes and the objects built on it (Trim, Sew …):
  // a count and their GUIDs, as a sketch lists its extrusions (812 of 1,744
  // native Fit Surfaces in 1.3.66's survey were used so). The surface itself
  // is the same either way; what was built on it is a record of its own.
  if (hex(record.subarray(b, b + 16)) !== guid || record.subarray(b + 16, b + 24).some(x => x !== 0)) fail('GUID copy')
  const linkCount = v.getUint32(b + 24, true)
  if (linkCount > 4096 || b + 28 + 16 * linkCount + 8 > record.length) fail('links')
  const links = Array.from({ length: linkCount }, (_, i) => hex(record.subarray(b + 28 + 16 * i, b + 44 + 16 * i)))
  if (links.some(l => /^0+$/.test(l) || l === guid)) fail('links')
  const c0 = b + 28 + 16 * linkCount
  const count = v.getBigUint64(c0, true)
  if (count === 0n || count > BigInt(MAX_POINTS)) fail('point count')
  const n = Number(count), at = c0 + 8, end = at + 12 * n
  if (end + 32 > record.length) fail('truncated')
  const points = new Float32Array(3 * n)
  for (let i = 0; i < 3 * n; i++) {
    const x = v.getFloat32(at + 4 * i, true)
    if (!Number.isFinite(x)) fail('nonfinite point')
    points[i] = x
  }
  const netU = v.getUint32(end, true), netV = v.getUint32(end + 4, true)
  const settings: [number, number] = [v.getUint32(end + 8, true), v.getUint32(end + 12, true)]
  if (settings[0] > 1000 || settings[1] > 16 || record.subarray(end + 16, end + 24).some(x => x !== 0)) fail('settings')
  const gridU = v.getUint32(end + 24, true), gridV = v.getUint32(end + 28, true)
  if (!((gridU === 0 && gridV === 0) || (gridU === netU + 1 && gridV === netV + 1))) fail('settings')
  const g0 = end + 32, gEnd = g0 + 12 * gridU * gridV
  if (gEnd + 8 > record.length || v.getUint32(gEnd, true) !== 0 || v.getUint32(gEnd + 4, true) !== 1) fail('settings')
  let grid: Float32Array | undefined
  if (gridU > 0) {
    grid = new Float32Array(3 * gridU * gridV)
    for (let i = 0; i < grid.length; i++) {
      const x = v.getFloat32(g0 + 4 * i, true)
      if (!Number.isFinite(x)) fail('nonfinite grid point')
      grid[i] = x
    }
  }
  const text = new TextDecoder('latin1').decode(record.subarray(gEnd + 8))
  if (!text.startsWith('\nCASCADE Topology V3, (c) Open Cascade\n')) fail('BREP header')
  const curves2d = text.match(/\nCurve2ds (\d+)\n([^]*?)\nCurves /)
  if (!curves2d || curves2d[1] !== '4' || curves2d[2].split('\n').map(l => l.trim()).join('|') !== UNTRIMMED.join('|')) fail('trimmed face')
  if ((text.match(/\nFa\n/g) ?? []).length !== 1) fail('face count')
  const s = text.match(/\nSurfaces 1\n([^]*?)\nTriangulations /)
  if (!s) fail('surface count')
  const tok = s![1].trim().split(/\s+/).map(Number)
  if (!tok.every(Number.isFinite)) fail('surface numbers')
  const [kind, ur, vr, up, vp, ud, vd, nu, nv, nuk, nvk] = tok
  if (kind !== 9 || ur || vr || up || vp) fail('surface kind')
  if (![ud, vd, nu, nv, nuk, nvk].every(x => Number.isInteger(x) && x > 0 && x < 1000)) fail('surface size')
  if (tok.length !== 11 + 3 * nu * nv + 2 * (nuk + nvk)) fail('surface layout')
  const poleU = grid ? gridU : netU, poleV = grid ? gridV : netV
  if (nu !== poleU || nv !== poleV) fail('net counts disagree with the surface')
  const poles: number[][] = []
  for (let i = 0; i < nu * nv; i++) poles.push(tok.slice(11 + 3 * i, 14 + 3 * i))
  let p = 11 + 3 * nu * nv
  const axis = (degree: number, count: number, knots: number) => {
    const k: number[] = [], m: number[] = []
    for (let i = 0; i < knots; i++) { k.push(tok[p++]); m.push(tok[p++]) }
    return { degree, count, knots: k, mults: m }
  }
  const u = axis(ud, nu, nuk), w = axis(vd, nv, nvk)
  if (u.knots[0] !== 0 || u.knots.at(-1) !== 1 || w.knots[0] !== 0 || w.knots.at(-1) !== 1) fail('parameter range')
  const surface: PolynomialSurface = { u, v: w, poles }
  try { validateControlSurface(surface) } catch { fail('surface definition') }
  return { guid, name: new TextDecoder('utf-16le', { fatal: true }).decode(record.subarray(120, b)), visible: shown === 1, points, net: { u: netU, v: netV }, surface, links, settings, ...(grid ? { grid } : {}) }
}
