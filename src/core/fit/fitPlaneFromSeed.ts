// SPDX-License-Identifier: AGPL-3.0-only
import { boxAngle } from '../geometry/planarBounds'
import { vertexAreas } from './vertexArea'
// A plane from a click or from a painted selection, ready to be an element.
// A bare plane has no side and no size, so both are added: the normal is
// turned by a vote of the surface normals to point out of the part, and the
// element is drawn as the smallest-area rectangle round the region in the
// plane — the principal axes would box a square patch in diagonally, well
// past its edges.

import type { FitSettings, MeshGraph, Plane, PlaneFit, Vec3 } from '../types'
import { FitError } from './errors'
import { addScaled, cross, dot, normalize } from '../vec'
import { orthoBasis } from './linalg'
import { fitPlaneClipped, ransacPlane } from './plane'
import { growPlaneRegion, seededFit } from './regionGrow'
import { guidePatch, type FitGuide } from './guide'
import type { AxialWindow } from '../types'
import { MIN_SELECTED, requireSelection } from './selection'

/** The single-plane alignment uses the projected patch bounds in a
 *  reproducible plane frame. Keep the actual plane and its display extents
 *  independent of this choice of origin and heading. */
export function planeDatum(
  positions: Float32Array, region: ArrayLike<number>, normal: Vec3, onPlane: Vec3,
  up: Vec3 = [0, 1, 0], right: Vec3 = [1, 0, 0],
): PlaneFit['datum'] {
  const u = normalize(cross(up, normal)) ?? normalize(addScaled(right, normal, -dot(right, normal)))
  if (!u || region.length === 0) return undefined
  const frontU = normalize(addScaled(right, normal, -dot(right, normal))) ?? u
  // The origin is the centre of the patch's bounding rectangle, boxed in the
  // frame of the coordinate axis least along the normal (up first on a tie),
  // as QUICKSURFACE 8.0.128 places a plane's point. For most planes that is
  // up, the frame u already gives; test-models/bearinghousing Plane(3), its
  // normal 2.4° off Y, is boxed along X: its point lands within 5e-6 mm.
  const axes: Vec3[] = [up, right, cross(right, up)]
  let along = axes[0]
  for (const a of axes) if (Math.abs(dot(a, normal)) < Math.abs(dot(along, normal)) - 1e-12) along = a
  const fu = along === up ? u : normalize(addScaled(along, normal, -dot(along, normal))) ?? u
  const fv = cross(normal, fu)
  let uMin = Infinity, uMax = -Infinity, vMin = Infinity, vMax = -Infinity
  for (let i = 0; i < region.length; i++) {
    const j = 3 * region[i]
    const dx = positions[j] - onPlane[0], dy = positions[j + 1] - onPlane[1], dz = positions[j + 2] - onPlane[2]
    const x = dx * fu[0] + dy * fu[1] + dz * fu[2]
    const y = dx * fv[0] + dy * fv[1] + dz * fv[2]
    uMin = Math.min(uMin, x); uMax = Math.max(uMax, x)
    vMin = Math.min(vMin, y); vMax = Math.max(vMax, y)
  }
  if (!Number.isFinite(uMin + uMax + vMin + vMax)) return undefined
  return { u, frontU, origin: addScaled(addScaled(onPlane, fu, (uMin + uMax) / 2), fv, (vMin + vMax) / 2) }
}

/** The tightest rectangle around the measured patch, in the plane itself, so
 *  the element is drawn as the piece of surface it was fitted to. The obvious
 *  choice — the patch's principal axes — is arbitrary for a square patch and
 *  then boxes it in diagonally, sticking well out past its real edges; the
 *  smallest-area frame is stable whatever the shape. */
export function patchExtents(
  positions: Float32Array,
  region: ArrayLike<number>,
  p: Plane,
  frame: 'minimum-area' | 'marking' = 'minimum-area',
): { center: Vec3; basisU: Vec3; basisV: Vec3; extentU: number; extentV: number; datum: PlaneFit['datum'] } | null {
  const n = region.length
  let mx = 0, my = 0, mz = 0
  for (let i = 0; i < n; i++) {
    const j = region[i] * 3
    mx += positions[j]
    my += positions[j + 1]
    mz += positions[j + 2]
  }
  mx /= n
  my /= n
  mz /= n

  if (n < 3) return null
  let [u0, v0] = orthoBasis([p.nx, p.ny, p.nz])
  if (frame === 'marking') {
    // A measured direction in the plane breaks equal-area ties without
    // introducing a world-axis preference when the part turns.
    const normal: Vec3 = [p.nx, p.ny, p.nz]
    let longest = 0
    for (let i = 0; i < n; i++) {
      const j = region[i] * 3
      const x = positions[j] - mx, y = positions[j + 1] - my, z = positions[j + 2] - mz
      const h = x * p.nx + y * p.ny + z * p.nz
      const u: Vec3 = [x - h * p.nx, y - h * p.ny, z - h * p.nz]
      const length = dot(u, u)
      if (length <= longest * (1 + 1e-5)) continue
      longest = length
      u0 = normalize(u) ?? u0
    }
    v0 = cross(normal, u0)
  }
  let basisU = u0, basisV = v0
  {
    const uv = new Float64Array(n * 2)
    for (let i = 0; i < n; i++) {
      const j = region[i] * 3
      const x = positions[j] - mx, y = positions[j + 1] - my, z = positions[j + 2] - mz
      uv[2 * i] = x * u0[0] + y * u0[1] + z * u0[2]
      uv[2 * i + 1] = x * v0[0] + y * v0[1] + z * v0[2]
    }
    const angle = boxAngle(uv)
    const ca = Math.cos(angle), sn = Math.sin(angle)
    basisU = [u0[0] * ca + v0[0] * sn, u0[1] * ca + v0[1] * sn, u0[2] * ca + v0[2] * sn]
    basisV = [v0[0] * ca - u0[0] * sn, v0[1] * ca - u0[1] * sn, v0[2] * ca - u0[2] * sn]
  }

  let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity
  for (let i = 0; i < n; i++) {
    const j = region[i] * 3
    const x = positions[j] - mx
    const y = positions[j + 1] - my
    const z = positions[j + 2] - mz
    const pu = x * basisU[0] + y * basisU[1] + z * basisU[2]
    const pv = x * basisV[0] + y * basisV[1] + z * basisV[2]
    if (pu < minU) minU = pu
    if (pu > maxU) maxU = pu
    if (pv < minV) minV = pv
    if (pv > maxV) maxV = pv
  }
  if (!Number.isFinite(minU) || !Number.isFinite(minV)) return null

  const cu = (minU + maxU) / 2
  const cv = (minV + maxV) / 2
  const cx = mx + cu * basisU[0] + cv * basisV[0]
  const cy = my + cu * basisU[1] + cv * basisV[1]
  const cz = mz + cu * basisU[2] + cv * basisV[2]
  // Pull the middle of the patch onto the fitted plane itself.
  const off = p.nx * cx + p.ny * cy + p.nz * cz - p.d
  const center: Vec3 = [cx - off * p.nx, cy - off * p.ny, cz - off * p.nz]
  return {
    center,
    datum: planeDatum(positions, region, [p.nx,p.ny,p.nz], center),
    basisU,
    basisV,
    extentU: (maxU - minU) / 2,
    extentV: (maxV - minV) / 2,
  }
}

/** Orient the plane normal the way the surface faces, so the reported normal
 *  points out of the part rather than into it. */
function orientToSurface(p: Plane, normals: Float32Array, region: Uint32Array): Plane {
  let vote = 0
  for (let i = 0; i < region.length; i++) {
    const j = region[i] * 3
    vote += p.nx * normals[j] + p.ny * normals[j + 1] + p.nz * normals[j + 2]
  }
  if (vote >= 0) return p
  return { nx: -p.nx, ny: -p.ny, nz: -p.nz, d: -p.d }
}

/** The residual extremes as they read against the reported normal. Turning
 *  the plane to face the surface turns every residual with it, so the point
 *  furthest below the fit becomes the one furthest above. */
function orientedExtremes(
  fin: { plane: Plane; min: number; max: number },
  plane: Plane,
): { residualMin: number; residualMax: number } {
  const same = fin.plane.nx * plane.nx + fin.plane.ny * plane.ny + fin.plane.nz * plane.nz > 0
  return same
    ? { residualMin: fin.min, residualMax: fin.max }
    : { residualMin: -fin.max, residualMax: -fin.min }
}

/** Full auto-fit pipeline from a single user click:
 *  1. BFS a local patch around the seed,
 *  2. robust RANSAC/LMedS plane estimate on the patch,
 *  3. model-guided region growing across the whole flat surface,
 *  4. final Gaussian best-fit with the user's "used points" sigma preset.
 *  Retried with a larger patch when the local neighborhood is too small to
 *  separate the surface from its neighbours. */
export function fitPlaneFromSeed(
  g: MeshGraph,
  seeds: number[],
  settings: FitSettings,
  _window?: AxialWindow,
  guide?: FitGuide,
): PlaneFit & { region: Uint32Array; used?: Uint32Array } {
  // A plane takes a box alone of the guide: it has no side, size or axis.
  const within = guide?.within ? { within: guide.within } : undefined
  const fit = seededFit(g, seeds, {
    estimate: (patch, seed) => ransacPlane(g.positions, within ? guidePatch(g, patch, within) : patch, { seed }),
    grow: (cand) => growPlaneRegion(g, within ? cand.inliers : seeds, cand.plane, cand.sigma, cand.inliers.length, within),
    finish: (grown): (PlaneFit & { region: Uint32Array; used?: Uint32Array }) | null => {
      // Weighted by area: the grown region takes in some of a densely meshed
      // rim, which counted by vertex pulled basic_part's face 3.8 µm off.
      const fin = fitPlaneClipped(g.positions, grown.region, settings.sigma, vertexAreas(g.positions, g.indices))
      if (!fin) return null
      const plane = orientToSurface(fin.plane, g.normals, grown.region)
      const ext = patchExtents(g.positions, grown.region, plane)
      if (!ext) return null
      // A "plane" rougher than a tenth of its own size is a curved or broken
      // surface, not a flat one.
      if (!(fin.sigma < 0.1 * Math.max(ext.extentU, ext.extentV))) return null

      return {
        kind: 'plane',
        center: ext.center,
        datum: ext.datum,
        normal: [plane.nx, plane.ny, plane.nz],
        basisU: ext.basisU,
        basisV: ext.basisV,
        extentU: ext.extentU,
        extentV: ext.extentV,
        sigma: fin.sigma,
        usedPoints: fin.used.length,
        regionSize: grown.region.length,
        formError: fin.span,
        ...orientedExtremes(fin, plane),
        region: grown.region,
        used: fin.used,
      }
    },
  })
  if (fit) return fit
  throw new FitError(
    "Couldn't fit a plane at this point — try clicking in the middle of a flat surface, away from edges.",
  )
}

/** Best-fit plane on a hand-painted selection: steps 4 and 5 of the pipeline
 *  above, on exactly the marked points. The roughness check the seeded path
 *  applies is left out on purpose — there it guards against a region that grew
 *  onto the wrong surface, and here the surface is the user's own choice.
 *
 *  Every marked vertex counts once, as in QUICKSURFACE's Extract primitives:
 *  on basic_part, the 1° Magic Wand face fitted this way lands within
 *  0.0001° and 0.01 µm of QUICKSURFACE's plane, and weighted by area 0.34 µm
 *  off it (analysis/fit-accuracy-2026-11-04). The marked area is the user's,
 *  so nothing here needs outvoting; the seeded path weights by area because
 *  the region it grows reaches into a densely meshed rim. */
export function fitPlaneOnSelection(
  g: Pick<MeshGraph, 'positions' | 'normals'>,
  selection: Uint32Array,
  settings: Pick<FitSettings, 'sigma'> & Partial<FitSettings>,
): PlaneFit & { region: Uint32Array; used?: Uint32Array } {
  // Extract Primitives can use a single marked facet. TLS checks that the
  // selected positions span an area before assigning a normal.
  requireSelection(selection, 'surface', settings.extractPrimitive ? 3 : MIN_SELECTED)
  const fin = fitPlaneClipped(g.positions, selection, settings.sigma)
  if (!fin) {
    throw new FitError(
      "Couldn't fit a plane to the marked surface — the points lie along a line rather than spanning an area.",
    )
  }
  const plane = orientToSurface(fin.plane, g.normals, selection)
  const ext = patchExtents(g.positions, selection, plane, settings.extractPrimitive ? 'marking' : 'minimum-area')
  if (!ext) {
    throw new FitError("Couldn't measure the extent of the marked surface — try marking a wider patch.")
  }
  return {
    kind: 'plane',
    center: ext.center,
    datum: ext.datum,
    normal: [plane.nx, plane.ny, plane.nz],
    basisU: ext.basisU,
    basisV: ext.basisV,
    extentU: ext.extentU,
    extentV: ext.extentV,
    sigma: fin.sigma,
    usedPoints: fin.used.length,
    regionSize: selection.length,
    formError: fin.span,
    ...orientedExtremes(fin, plane),
    region: selection,
    used: fin.used,
  }
}
