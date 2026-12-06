// SPDX-License-Identifier: AGPL-3.0-only
// 1.3.98: the hidden triangles, the scan's colour and how the comparison is
// looked at are the project's — written, read back, and a change to save.
import { beforeEach, describe, expect, it } from 'vitest'
import { hiddenMaskOf, packHidden, shownTriangles, unpackHidden } from '../src/core/hiddenTriangles'
import { packProject, unpackProject } from '../src/core/project/archive'
import { validateManifest } from '../src/core/project/manifest'
import { applyDeviationPart, applyScanPart, collectProject, prepareProjectState } from '../src/app/project'
import { snapshotKey } from '../src/app/persistence/snapshot'
import { useStore } from '../src/state/store'
import { useDeviation } from '../src/state/deviationStore'
import { fresh, sources } from './projectKit'

/** The session as a scan just loaded leaves it, with nothing of an earlier
 *  test's left on the scan or in the comparison's view. */
const clean = () => {
  useStore.setState({ scanTint: null, scanHiddenTriangles: null })
  useDeviation.setState(useDeviation.getInitialState())
  fresh()
}

/** A strip of `n` triangles, each its own three corners but for a shared one. */
const strip = (n: number): Uint32Array => {
  const out = new Uint32Array(n * 3)
  for (let t = 0; t < n; t++) out.set([t, t + 1, t + 2], t * 3)
  return out
}

describe('the hidden triangles as a mask', () => {
  it('finds what is hidden whatever order the drawn triangles are in', () => {
    const full = strip(40)
    const keep = [31, 2, 17, 0, 39, 8, 9, 25]
    // Drawn in another order than the file's, as the BVH leaves them.
    const shown = Uint32Array.from(keep.flatMap((t) => [t, t + 1, t + 2]))
    const mask = hiddenMaskOf(full, shown)
    expect(mask.length).toBe(40)
    for (let t = 0; t < 40; t++) expect(mask[t]).toBe(keep.includes(t) ? 0 : 1)
    expect(Array.from(shownTriangles(full, mask))).toEqual(keep.slice().sort((a, b) => a - b).flatMap((t) => [t, t + 1, t + 2]))
  })

  it('tells a triangle written twice apart from one written once', () => {
    const full = Uint32Array.from([0, 1, 2, 0, 1, 2, 3, 4, 5, 0, 1, 2])
    expect(Array.from(hiddenMaskOf(full, Uint32Array.from([0, 1, 2])))).toEqual([0, 1, 1, 1])
    expect(Array.from(hiddenMaskOf(full, Uint32Array.from([0, 1, 2, 3, 4, 5, 0, 1, 2])))).toEqual([0, 0, 0, 1])
    // The same corners another way round are another triangle.
    expect(Array.from(hiddenMaskOf(full, Uint32Array.from([1, 2, 0])))).toEqual([1, 1, 1, 1])
  })

  it('is all shown with everything drawn and all hidden with nothing', () => {
    const full = strip(9)
    expect(Array.from(hiddenMaskOf(full, full))).toEqual(new Array(9).fill(0))
    expect(Array.from(hiddenMaskOf(full, new Uint32Array(0)))).toEqual(new Array(9).fill(1))
  })

  it('packs to a bit a triangle and comes back the same', () => {
    const mask = Uint8Array.from({ length: 1003 }, (_, t) => (t % 7 === 0 || t > 990 ? 1 : 0))
    const packed = packHidden(mask)!
    expect(packed.triangles).toBe(1003)
    expect(packed.hidden).toBe(Array.from(mask).filter((v) => v).length)
    expect(packed.mask.length).toBe(Math.ceil(Math.ceil(1003 / 8) / 3) * 4)
    expect(Array.from(unpackHidden(packed, 1003)!)).toEqual(Array.from(mask))
    expect(Array.from(unpackHidden(JSON.parse(JSON.stringify(packed)), 1003)!)).toEqual(Array.from(mask))
  })

  it('packs a large mask without overrunning the call stack', () => {
    const mask = new Uint8Array(900_000)
    for (let t = 0; t < mask.length; t += 3) mask[t] = 1
    const packed = packHidden(mask)!
    expect(packed.hidden).toBe(300_000)
    const back = unpackHidden(packed, 900_000)!
    expect(back[0]).toBe(1)
    expect(back[1]).toBe(0)
    expect(back[899_997]).toBe(1)
  })

  it('is nothing to keep when nothing is hidden', () => {
    expect(packHidden(new Uint8Array(12))).toBeNull()
  })

  it('is not put on another scan, nor read when it is not a mask', () => {
    const packed = packHidden(Uint8Array.from([1, 0, 0, 1, 0, 0, 0, 0, 0, 1]))!
    expect(unpackHidden(packed, 11)).toBeNull()
    expect(unpackHidden({ ...packed, mask: '***' }, 10)).toBeNull()
    expect(unpackHidden({ ...packed, mask: 'AAAAAAAA' }, 10)).toBeNull()
    expect(unpackHidden(null, 10)).toBeNull()
    expect(unpackHidden({ triangles: 10, hidden: 10, mask: packHidden(new Uint8Array(10).fill(1))!.mask }, 10)).toBeNull()
  })
})

describe('the scan as it was left, in the project', () => {
  beforeEach(clean)

  it('writes the colour and the hidden triangles only when there are any', () => {
    const plain = collectProject(sources(), null, '1.3.98').manifest.scan!
    expect(plain).not.toHaveProperty('scanTint')
    expect(plain).not.toHaveProperty('hiddenTriangles')

    const hidden = packHidden(Uint8Array.from([0, 1, 1, 0, 0, 0, 1, 0]))!
    useStore.setState({ scanTint: [92, 200, 98], scanHiddenTriangles: hidden })
    const { manifest, members } = collectProject(sources(), null, '1.3.98')
    expect(manifest.scan!.scanTint).toEqual([92, 200, 98])
    expect(manifest.scan!.hiddenTriangles).toEqual(hidden)

    const back = validateManifest(unpackProject(packProject(manifest, members)).manifest)
    useStore.setState({ scanTint: null, scanHiddenTriangles: null })
    applyScanPart(back.scan!)
    expect(useStore.getState().scanTint).toEqual([92, 200, 98])
    expect(useStore.getState().scanHiddenTriangles).toEqual(hidden)
  })

  it('opens a project from before 1.3.98, or one with no scan part, in the stage’s own colour and whole', () => {
    const { manifest } = collectProject(sources(), null, '1.3.97')
    useStore.setState({ scanTint: [1, 2, 3], scanHiddenTriangles: packHidden(Uint8Array.from([1, 0])) })
    prepareProjectState(manifest)()
    expect(useStore.getState().scanTint).toBeNull()
    expect(useStore.getState().scanHiddenTriangles).toBeNull()

    useStore.setState({ scanTint: [1, 2, 3] })
    prepareProjectState({ ...manifest, scan: null })()
    expect(useStore.getState().scanTint).toBeNull()
  })

  it('refuses a colour or a mask that is not one', () => {
    const { manifest } = collectProject(sources(), null, '1.3.98')
    const withScan = (extra: Record<string, unknown>) => JSON.parse(JSON.stringify({ ...manifest, scan: { ...manifest.scan, ...extra } }))
    expect(() => validateManifest(withScan({ scanTint: [1, 2] }))).toThrow(/scanTint/)
    expect(() => validateManifest(withScan({ scanTint: [1, 2, 300] }))).toThrow(/scanTint/)
    expect(() => validateManifest(withScan({ hiddenTriangles: { triangles: 4, hidden: 1 } }))).toThrow(/hiddenTriangles/)
    expect(() => validateManifest(withScan({ scanTint: [0, 128, 255], hiddenTriangles: { triangles: 4, hidden: 1, mask: 'AQ==' } }))).not.toThrow()
  })

  it('counts a colour or a hide as a change to save', () => {
    const key = snapshotKey()
    // One set of files throughout: the key tells files apart by their bytes.
    const files = sources()
    const before = key(collectProject(files, null, '1.3.98'))
    expect(key(collectProject(files, null, '1.3.98'))).toBe(before)
    useStore.setState({ scanTint: [10, 20, 30] })
    const tinted = key(collectProject(files, null, '1.3.98'))
    expect(tinted).not.toBe(before)
    useStore.setState({ scanHiddenTriangles: packHidden(Uint8Array.from([1, 0, 0])) })
    expect(key(collectProject(files, null, '1.3.98'))).not.toBe(tinted)
    useStore.setState({ scanTint: null, scanHiddenTriangles: null })
    expect(key(collectProject(files, null, '1.3.98'))).toBe(before)
  })
})

describe('how the comparison is looked at, in the project', () => {
  beforeEach(clean)

  it('writes which part wears the map and how the reference is drawn, and puts them back', () => {
    useDeviation.setState({ mapOn: 'reference', nominalSeeThrough: true, nominalMesh: true, nominalBackfaces: false, animScale: 37, animScaleAuto: false, animate: true })
    const { manifest, members } = collectProject(sources(), null, '1.3.98')
    expect(manifest.deviation).toMatchObject({ mapOn: 'reference', nominalSeeThrough: true, nominalMesh: true, nominalBackfaces: false, animScale: 37 })

    const back = validateManifest(unpackProject(packProject(manifest, members)).manifest)
    useDeviation.setState(useDeviation.getInitialState())
    useDeviation.setState({ animate: true })
    applyDeviationPart(back.deviation)
    const d = useDeviation.getState()
    expect([d.mapOn, d.nominalSeeThrough, d.nominalMesh, d.nominalBackfaces, d.animScale, d.animScaleAuto]).toEqual(['reference', true, true, false, 37, false])
    // An animation is not left running in a project just opened.
    expect(d.animate).toBe(false)
  })

  it('leaves a scale that follows the measurement out, so the measurement saying it again is no change', () => {
    const key = snapshotKey()
    const files = sources()
    const { manifest } = collectProject(files, null, '1.3.98')
    expect(manifest.deviation).not.toHaveProperty('animScale')
    const before = key(collectProject(files, null, '1.3.98'))
    useDeviation.getState().suggestAnimScale(64)
    expect(useDeviation.getState().animScale).toBe(64)
    expect(key(collectProject(files, null, '1.3.98'))).toBe(before)
    // Set by hand it is the operator's, and a change.
    useDeviation.getState().setAnimScale(12)
    expect(key(collectProject(files, null, '1.3.98'))).not.toBe(before)
    useDeviation.setState({ animScaleAuto: true })

    applyDeviationPart(manifest.deviation)
    expect(useDeviation.getState().animScaleAuto).toBe(true)
  })

  it('opens a project from before 1.3.98 on the app’s own', () => {
    const { manifest } = collectProject(sources(), null, '1.3.97')
    const old = { ...manifest.deviation }
    for (const k of ['mapOn', 'nominalSeeThrough', 'nominalMesh', 'nominalBackfaces', 'animScale'] as const) delete old[k]
    useDeviation.setState({ mapOn: 'reference', nominalSeeThrough: true, nominalMesh: true, nominalBackfaces: false, animScale: 3, animScaleAuto: false })
    applyDeviationPart(old)
    const d = useDeviation.getState()
    const init = useDeviation.getInitialState()
    expect([d.mapOn, d.nominalSeeThrough, d.nominalMesh, d.nominalBackfaces, d.animScale, d.animScaleAuto]).toEqual([init.mapOn, init.nominalSeeThrough, init.nominalMesh, init.nominalBackfaces, init.animScale, true])
  })

  it('refuses a side that is neither part', () => {
    const { manifest } = collectProject(sources(), null, '1.3.98')
    expect(() => validateManifest(JSON.parse(JSON.stringify({ ...manifest, deviation: { ...manifest.deviation, mapOn: 'both' } })))).toThrow(/mapOn/)
  })
})
