// SPDX-License-Identifier: AGPL-3.0-only
// 1.3.17: the Reference Planes' own eyes — set in the Objects tree, saved
// with the project, drawn by nothing else — and the stage that draws them,
// which shows the alignment axes apart from the planes and takes no click.
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'

vi.mock('../src/viewer/overlays', () => ({
  // The label a plane or an axis wears: an object with an element, as the
  // label renderer's are, without a page to put it on.
  pinLabel: (kind: string, text: string) => {
    const label = new THREE.Object3D() as THREE.Object3D & { element: { remove(): void; style: Record<string, string> }; isCSS2DObject: boolean }
    label.name = `${kind}:${text}`
    label.element = { remove: () => {}, style: {} }
    label.isCSS2DObject = true
    return label
  },
}))

import { installViewAids, readViewAids } from '../src/app/viewAids'
import { projectSections } from '../src/app/projectSections'
import { REFERENCE_PLANES, referencePlaneShown, useNavigationView } from '../src/state/navigationViewStore'
import { DatumStage } from '../src/viewer/datumStage'

const view = () => useNavigationView.getState()

describe('reference plane eyes', () => {
  afterEach(() => { view().restoreReferencePlanes({}); view().setCoordinates(false) })

  it('follow the stage until set: shown on a blank stage, hidden over a scan', () => {
    expect(view().referencePlanes).toEqual({})
    for (const plane of REFERENCE_PLANES) {
      expect(referencePlaneShown(view().referencePlanes, plane, false)).toBe(true)
      expect(referencePlaneShown(view().referencePlanes, plane, true)).toBe(false)
    }
  })

  it('are set one at a time or all together, and stay as set whatever stage they stand on', () => {
    view().setReferencePlane('xz', true)
    expect(view().referencePlanes).toEqual({ xz: true })
    expect(referencePlaneShown(view().referencePlanes, 'xz', true)).toBe(true)
    expect(referencePlaneShown(view().referencePlanes, 'xy', true)).toBe(false)
    view().setReferencePlanes(false)
    expect(view().referencePlanes).toEqual({ xy: false, xz: false, yz: false })
    for (const plane of REFERENCE_PLANES) expect(referencePlaneShown(view().referencePlanes, plane, false)).toBe(false)
    view().setReferencePlanes(true)
    view().setReferencePlane('yz', false)
    expect(view().referencePlanes).toEqual({ xy: true, xz: true, yz: false })
  })

  it('are their own: the Coordinate System box neither sets nor follows them', () => {
    view().setReferencePlanes(true)
    view().setCoordinates(true)
    expect(view().referencePlanes).toEqual({ xy: true, xz: true, yz: true })
    view().setReferencePlanes(false)
    expect(view().coordinates).toBe(true)
    view().setCoordinates(false)
    expect(view().referencePlanes).toEqual({ xy: false, xz: false, yz: false })
  })

  it('are saved with the project and come back as saved', () => {
    const stop = installViewAids()
    try {
      const section = projectSections().find((s) => s.key === 'viewAids')!
      expect(section.collect({} as never)).toBeUndefined()
      view().setReferencePlane('xy', true)
      view().setReferencePlane('yz', false)
      const saved = JSON.parse(JSON.stringify(section.collect({} as never)))
      expect(saved).toEqual({ version: 1, referencePlanes: { xy: true, yz: false } })
      // A project saved before the planes had eyes opens as a new document.
      view().setReferencePlanes(true)
      section.prepare(undefined, {} as never)()
      expect(view().referencePlanes).toEqual({})
      // Nothing changes until the prepared part is put in place.
      const apply = section.prepare(saved, {} as never)
      expect(view().referencePlanes).toEqual({})
      apply()
      expect(view().referencePlanes).toEqual({ xy: true, yz: false })
      expect(() => installViewAids()).toThrow(/already installed/)
    } finally { stop() }
  })

  it('refuse a malformed part without touching the session', () => {
    view().setReferencePlane('xy', true)
    expect(() => readViewAids({ version: 2, referencePlanes: {} })).toThrow()
    expect(() => readViewAids({ version: 1 })).toThrow()
    expect(() => readViewAids({ version: 1, referencePlanes: { xy: 'yes' } })).toThrow()
    expect(readViewAids({ version: 1, referencePlanes: { xz: false, other: true } })).toEqual({ xz: false })
    expect(view().referencePlanes).toEqual({ xy: true })
  })
})

describe('the datum stage', () => {
  const sheet = (scene: THREE.Scene, plane: string) => scene.getObjectByName(`reference-plane-${plane}`)
  const axes = (scene: THREE.Scene) => scene.getObjectByName('datum-axes')

  it('draws nothing until an axis or a plane is asked for, and nothing with no part to size it to', () => {
    const scene = new THREE.Scene()
    const stage = new DatumStage(scene)
    stage.show(50, false, [false, false, false])
    expect(stage.active()).toBe(false)
    expect(scene.children).toHaveLength(0)
    stage.show(0, true, [true, true, true])
    expect(stage.active()).toBe(false)
  })

  it('shows the alignment axes without the planes: opening the editor turns no plane on', () => {
    const scene = new THREE.Scene()
    const stage = new DatumStage(scene)
    stage.show(50, true, [false, false, false])
    expect(stage.axesOn()).toBe(true)
    expect(axes(scene)!.visible).toBe(true)
    for (const plane of ['yz', 'xz', 'xy']) expect(sheet(scene, plane)!.visible).toBe(false)
    expect(stage.planesOn()).toEqual([false, false, false])
  })

  it('shows each plane by its own eye, with or without the axes', () => {
    const scene = new THREE.Scene()
    const stage = new DatumStage(scene)
    stage.show(50, false, [false, true, false])
    expect(axes(scene)!.visible).toBe(false)
    expect(sheet(scene, 'xz')!.visible).toBe(true)
    expect(sheet(scene, 'xy')!.visible).toBe(false)
    expect(sheet(scene, 'yz')!.visible).toBe(false)
    const group = scene.children[0]
    stage.show(50, true, [true, true, true])
    // The same stage, re-eyed: not rebuilt for a visibility change.
    expect(scene.children[0]).toBe(group)
    for (const plane of ['yz', 'xz', 'xy']) expect(sheet(scene, plane)!.visible).toBe(true)
    stage.show(50, false, [false, false, false])
    expect(scene.children).toHaveLength(0)
  })

  it('is never hit by a ray, shown or hidden: what stands behind a plane is what is clicked', () => {
    const scene = new THREE.Scene()
    const stage = new DatumStage(scene)
    stage.show(50, true, [true, true, true])
    scene.updateMatrixWorld(true)
    const ray = new THREE.Raycaster(new THREE.Vector3(10, 10, 200), new THREE.Vector3(0, 0, -1))
    expect(ray.intersectObjects(scene.children, true)).toEqual([])
    const behind = new THREE.Mesh(new THREE.BoxGeometry(8, 8, 8), new THREE.MeshBasicMaterial())
    behind.position.set(10, 10, -40)
    scene.add(behind)
    scene.updateMatrixWorld(true)
    const hits = ray.intersectObjects(scene.children, true)
    expect(hits).toHaveLength(2)
    expect(hits.every((hit) => hit.object === behind)).toBe(true)
  })

  it('stands at a pose while an alignment is previewed and at the origin otherwise', () => {
    const scene = new THREE.Scene()
    const stage = new DatumStage(scene)
    stage.show(50, true, [true, false, false])
    const pose = new THREE.Matrix4().makeTranslation(5, 6, 7).toArray()
    stage.place(pose)
    expect(scene.children[0].matrix.toArray()).toEqual(pose)
    stage.place(null)
    expect(scene.children[0].matrix.equals(new THREE.Matrix4())).toBe(true)
    stage.dispose()
    expect(scene.children).toHaveLength(0)
  })
})
