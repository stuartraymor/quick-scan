// SPDX-License-Identifier: AGPL-3.0-only
import { beforeEach, describe, expect, it } from 'vitest'
import { inspectQsfProject, readQsfProject, qsfSourceSection, QSF_SOURCE_MEMBER } from '../app/qsfProject'
import { packProject, unpackProject } from '../../../src/core/project/archive'
import { blankManifest } from '../../../src/app/project'
import { scanLoaded } from '../../../src/app/scanEvents'
import { useReverse } from '../state/reStore'
import { useStore } from '../../../src/state/store'
import { readFileSync } from 'node:fs'
import { readQsfContainer } from '../core/exchange/qsf/container'
import { embeddedQsfBodies } from '../core/exchange/qsf/body'
import { decodeQsfSketch } from '../core/exchange/qsf/sketch'
import { ReKernel } from '../core/kernel'
import { Builder } from '../core/build'
import { resolveFeatures } from '../core/resolve'
import { findRegions } from '../core/regions'
import { solveSketch } from '../core/solver'
import { snapshotKey } from '../../../src/app/persistence/snapshot'
import type { Feature, SketchFeature } from '../core/features'
import type { ReversePart } from '../app/projectSection'

function mesh() {
  const name = 'Mesh', end = 124 + name.length * 2, at = end + 28
  const b = new Uint8Array(at + 4 + 36 + 4 + 12), v = new DataView(b.buffer)
  v.setUint32(0, 0x1a2b3c04, true); v.setUint32(28, 0x006b7376, true); v.setUint32(32, 0x08000101, true)
  const guid = Uint8Array.from({ length: 16 }, (_, i) => i + 1); b.set(guid, 12); b.set(guid, end)
  v.setUint32(120, name.length, true); for (let i = 0; i < name.length; i++) v.setUint16(124 + i * 2, name.charCodeAt(i), true)
  v.setUint32(at, 3, true); [0, 0, 0, 10, 0, 0, 0, 10, 0].forEach((x, i) => v.setFloat32(at + 4 + i * 4, x, true))
  v.setUint32(at + 40, 1, true); [0, 1, 2].forEach((x, i) => v.setUint32(at + 44 + i * 4, x, true))
  return b
}
function file(records: { type: number; bytes: Uint8Array }[] = [{ type: 4, bytes: mesh() }]) {
  const start = 148 + 24 * records.length, out = new Uint8Array(start + records.reduce((a, r) => a + r.bytes.length, 0)), v = new DataView(out.buffer)
  ;[0x37dc4ef7, 1, 4, 0x00800008, 1].forEach((x, i) => v.setUint32(i * 4, x, true)); v.setUint32(144, records.length, true)
  let offset = start
  records.forEach((r, i) => { v.setUint32(148 + i * 8, r.type, true); v.setUint32(152 + i * 8, offset, true); const wide = 148 + records.length * 8 + i * 16; v.setBigUint64(wide, BigInt(r.type), true); v.setBigUint64(wide + 8, BigInt(offset), true); out.set(r.bytes, offset); offset += r.bytes.length })
  return out
}
const sources = { scan: null, reference: null, image: null }
describe('atomic supported QSF project conversion', () => {
  beforeEach(() => { scanLoaded(null) })
  it.each([false, true])('stages a complete supported project with user filename and independent source bytes (Buffer=%s)', async buffer => {
    const b = buffer ? Buffer.from(file()) : file(), before = Uint8Array.from(b), core = useStore.getState(), reverse = useReverse.getState()
    const out = await readQsfProject(b, 'C:\\work\\My project.QSF')
    expect(out.manifest.name).toBe('My project'); expect(out.manifest.workspace).toBe('reverse')
    expect(out.manifest.scan?.fileName).toBe('Mesh.obj')
    expect(new TextDecoder().decode(out.members.get('scan.obj'))).toContain('f 1 2 3')
    expect(out.manifest.reverse).toMatchObject({ features: [], nextFeatureId: 1 })
    expect(useStore.getState()).toBe(core); expect(useReverse.getState()).toBe(reverse)
    b.fill(0); expect(out.members.get(QSF_SOURCE_MEMBER)).toEqual(before)
  })
  it('rejects the whole document when an unsupported feature follows a valid scan', async () => {
    const b = file([{ type: 4, bytes: mesh() }, { type: 7, bytes: new Uint8Array(4) }])
    const before = useReverse.getState()
    const report = inspectQsfProject(b, 'unsupported.qsf')
    expect(report.supported).toBe(false); expect(report.records.find(r => r.type === 7)?.supported).toBe(false)
    await expect(readQsfProject(b, 'unsupported.qsf')).rejects.toThrow('current project was not changed')
    expect(useReverse.getState()).toBe(before)
  })

  it('recovers only a uniquely associated binary CAD payload and keeps its bytes in order', async () => {
    const body = new Uint8Array(160), bodyView = new DataView(body.buffer)
    bodyView.setUint32(0, 0x1a2b3c18, true)
    body[12] = body[126] = 7
    bodyView.setUint32(120, 1, true)
    bodyView.setUint16(124, 65, true)
    const lines = ['**ABCDEFGHIJKLMNOPQRSTUVWXYZ', '**PARASOLID ', 'FORMAT=binary;', 'GUISE=transmit;', '**END_OF_HEADER']
      .map(line => new TextEncoder().encode(line + '\n'))
    const banner = new TextEncoder().encode(': TRANSMIT FILE sample')
    const tail = Uint8Array.from([0x42, banner.length, 0, 0, 0, ...banner, 9, 1, 0, 1, 0])
    const cache = new Uint8Array(124 + lines.reduce((sum, line) => sum + 8 + line.length, 0) + tail.length)
    const cv = new DataView(cache.buffer)
    cv.setUint32(0, 0x1a2b3c30, true)
    cv.setUint32(120, 1, true)
    cache[12] = 7
    let pos = 124
    for (const line of lines) { cv.setUint32(pos, line.length, true); cache.set(line, pos + 8); pos += 8 + line.length }
    cache.set(tail, pos)
    const records = [{ type: 48, bytes: cache }, { type: 24, bytes: body }]
    const recover = (items: typeof records) => embeddedQsfBodies(readQsfContainer(file(items)).records)
    const [result] = recover(records)
    expect(result.name).toBe('A')
    expect(result.bodyCount).toBe(1)
    expect(Array.from(new Uint8Array(await new Blob(result.parts.map(p => Uint8Array.from(p))).arrayBuffer())))
      .toEqual([...lines.flatMap(line => [...line]), ...tail])
    expect(recover([...records, records[0]])).toEqual([])
    cv.setUint32(120, 2, true)
    const [pair] = recover(records)
    expect(pair.bodyCount).toBe(2)
    expect(pair.parts).toEqual(result.parts)
    const uncached = body.slice()
    uncached[12] = uncached[126] = 8
    const partial = file([{ type: 4, bytes: mesh() }, ...records, { type: 24, bytes: uncached }])
    await expect(readQsfProject(partial, 'partial.qsf', () => true, async (files, lost, canOpen, unavailable) => {
      expect(files.map(f => f.bodyCount)).toEqual([2])
      expect(lost).toEqual(['3 imported CAD bodies'])
      expect(canOpen).toBe(true)
      expect(unavailable).toBe(1)
      return false
    })).rejects.toThrow('current project was not changed')
    cv.setUint32(120, 3, true)
    expect(recover(records)).toEqual([])
    cv.setUint32(120, 1, true)
    expect(recover([...records, records[1]])).toEqual([])
    const prior = useReverse.getState()
    const missingCache = file([{ type: 4, bytes: mesh() }, records[1]])
    await expect(readQsfProject(missingCache, 'missing-cache.qsf', () => true, async (files, lost, canOpen, unavailable) => {
      expect(files).toHaveLength(0)
      expect(lost).toContain('1 imported CAD body')
      expect(canOpen).toBe(true)
      expect(unavailable).toBe(1)
      return false
    })).rejects.toThrow('current project was not changed')
    expect(useReverse.getState()).toBe(prior)
    let reviewed = false
    await expect(readQsfProject(file(records), 'only.qsf', () => true, async (files, lost, canOpen) => {
      reviewed = true
      expect(files).toHaveLength(1); expect(lost).toEqual(['1 imported CAD body']); expect(canOpen).toBe(false)
      return true
    })).rejects.toThrow('no scan mesh')
    expect(reviewed).toBe(true)
    expect(useReverse.getState()).toBe(prior)
    const mixed = file([{ type: 4, bytes: mesh() }, ...records])
    await expect(readQsfProject(mixed, 'mixed.qsf', () => true, async () => false)).rejects.toThrow('current project was not changed')
    expect(useReverse.getState()).toBe(prior)
    expect(recover([{type:48, bytes:cache.subarray(0, -1)}, records[1]])).toEqual([])
    cache[12] = 8
    expect(recover(records)).toEqual([])
    cache[12] = 7
    cv.setUint32(128, 1, true)
    expect(recover(records)).toEqual([])
  })
  it('rejects changed mesh state and multiple meshes', async () => {
    const m = mesh(); m[40] = 1
    await expect(readQsfProject(file([{ type: 4, bytes: m }]), 'pose.qsf')).rejects.toThrow()
    await expect(readQsfProject(file([{ type: 4, bytes: mesh() }, { type: 4, bytes: mesh() }]), 'two.qsf')).rejects.toThrow()
  })
  it('says first that a project saved without a scan, or with one it cannot read, has nothing to open through', async () => {
    // 148 of the 2,669 native projects surveyed in 1.3.66 are CAD bodies alone.
    await expect(readQsfProject(file([{ type: 24, bytes: new Uint8Array(64) }]), 'cad-only.qsf', () => true))
      .rejects.toThrow(/^cad-only\.qsf holds no scan mesh — QuickSurface saved it with CAD bodies only.*cannot be opened without losing editable data.*current project was not changed/s)
    const m = mesh(); m[40] = 1
    await expect(readQsfProject(file([{ type: 4, bytes: m }]), 'pose.qsf', () => true)).rejects.toThrow(/^The scan in pose\.qsf is saved in a form Quick Scan cannot read yet\./)
  })
  it('bounds unsupported-record error text', async () => {
    const b = file([{ type: 4, bytes: mesh() }, ...Array.from({ length: 100 }, () => ({ type: 99, bytes: new Uint8Array(4) }))])
    try { await readQsfProject(b, 'many.qsf'); throw Error('Expected rejection') }
    catch (e) { expect((e as Error).message.length).toBeLessThan(2200); expect((e as Error).message).toContain('92 more unsupported records') }
  })
  it('retains original source through save-as/reopen without treating it as editable features', async () => {
    const original = file(), project = await readQsfProject(original, 'native.qsf')
    const restore = qsfSourceSection.prepare(project.manifest.qsfSource, project)
    let added: { name: string; bytes: Uint8Array }[] = []
    expect(qsfSourceSection.collect({ sources, scanSaved: true, addMember: (name, bytes) => added.push({ name, bytes }) })).toBeUndefined()
    restore()
    const source = qsfSourceSection.collect({ sources, scanSaved: true, addMember: (name, bytes) => added.push({ name, bytes }) })
    expect(source).toMatchObject({ fileName: 'native.qsf' }); expect(added[0].bytes).toEqual(original)
    const saved = { ...project.manifest, name: 'New name', qsfSource: source }
    const roundtrip = unpackProject(packProject(saved, [{ name: 'scan.obj', bytes: project.members.get('scan.obj')! }, ...added]))
    expect(roundtrip.manifest.name).toBe('New name'); expect(roundtrip.members.get(QSF_SOURCE_MEMBER)).toEqual(original)
    scanLoaded(null); added = []
    expect(qsfSourceSection.collect({ sources, scanSaved: true, addMember: (name, bytes) => added.push({ name, bytes }) })).toBeUndefined()
    qsfSourceSection.prepare(roundtrip.manifest.qsfSource, roundtrip)()
    expect(qsfSourceSection.collect({ sources, scanSaved: false, addMember() {} })).toBeUndefined()
    expect(qsfSourceSection.collect({ sources, scanSaved: true, addMember() {} })).toEqual(source)
  })
  it('keeps snapshot identity stable after saving retained source bytes', async () => {
    const project = await readQsfProject(file(), 'source.qsf')
    qsfSourceSection.prepare(project.manifest.qsfSource, project)()
    const capture = () => {
      const members: { name: string; bytes: Uint8Array }[] = []
      const value = qsfSourceSection.collect({ sources, scanSaved: true, addMember: (name, bytes) => members.push({ name, bytes }) })
      return { manifest: { ...project.manifest, qsfSource: value }, members }
    }
    const first = capture(), second = capture(), key = snapshotKey()
    expect(key(first)).toBe(key(second))
    expect(first.members[0].bytes).not.toBe(project.members.get(QSF_SOURCE_MEMBER))
  })
  it('fails missing provenance during preparation without clearing live provenance', async () => {
    const project = await readQsfProject(file(), 'source.qsf'); qsfSourceSection.prepare(project.manifest.qsfSource, project)()
    expect(() => qsfSourceSection.prepare(project.manifest.qsfSource, { manifest: blankManifest('test'), members: new Map() })).toThrow('missing')
    expect(qsfSourceSection.collect({ sources, scanSaved: true, addMember() {} })).toMatchObject({ fileName: 'source.qsf' })
  })
})

const nativeRoot = new URL('./fixtures/qsf/', import.meta.url)
describe('independent native cylinder project evidence', () => {
  it('reopens a fixed native center and driving diameter, retaining a closed, fully defined circle', async () => {
    const bytes = readFileSync(new URL('fixed-center-diameter.sketch', nativeRoot))
    const native = decodeQsfSketch(bytes)
    expect(native.constraints.map(c => c.semantic).sort()).toEqual(['fixedCenter', 'radius'])
    let question = ''
    const result = await readQsfProject(file([{ type: 4, bytes: mesh() }, { type: 16, bytes }]), 'circle.qsf', message => { question = message; return true })
    expect(question).toContain('the extrusion built on it')
    expect(question).not.toContain('sketch relation')
    const feature = (result.manifest.reverse as ReversePart).features[0] as SketchFeature
    expect(feature.sketch.entities).toEqual([expect.objectContaining({ kind: 'circle' }), expect.objectContaining({ kind: 'point', fixed: true })])
    expect(feature.sketch.constraints.map(c => c.kind).sort()).toEqual(['coincident', 'diameter'])
    expect(solveSketch(feature.sketch)).toMatchObject({ ok: true, redundant: 0, underConstrained: [], unmet: [] })
  })
  it.each([false, true])('preserves measured sketch visibility (%s)', async visible => {
    const bytes = readFileSync(new URL('cylinder-solid.qsf', nativeRoot))
    const r = readQsfContainer(bytes).records.find(r => r.type === 16)!
    new DataView(r.bytes.buffer, r.bytes.byteOffset).setUint32(32, visible ? 1 : 0, true)
    const result = await readQsfProject(bytes, 'visibility.qsf')
    expect((result.manifest.reverse as ReversePart).features[0].visible).toBe(visible)
  })
  it('leaves out a relation the drawing does not satisfy, and asks before opening without it', async () => {
    const bytes = readFileSync(new URL('cylinder-solid.qsf', nativeRoot))
    const r = readQsfContainer(bytes).records.find(r => r.type === 16)!, raw = decodeQsfSketch(r.bytes).constraints[0].raw
    const offset = r.bytes.findIndex((_, i) => i + raw.length <= r.bytes.length && raw.every((b, j) => b === r.bytes[i + j]))
    expect(offset).toBeGreaterThan(0)
    const view = new DataView(r.bytes.buffer, r.bytes.byteOffset)
    view.setUint32(offset + 16, 2, true); view.setInt32(offset + 52, 0, true); view.setInt32(offset + 56, 1, true)
    expect(decodeQsfSketch(r.bytes).constraints[0].semantic).toBe('coincident')
    // A "coincidence" of a circle's ends: no reading of it holds on the
    // drawing, so it is not brought across — the circle is, as drawn.
    expect(inspectQsfProject(bytes, 'unsupported-coincidence.qsf').dropped).toEqual(['Sketch(1): a coincident relation'])
    const before = useReverse.getState()
    await expect(readQsfProject(bytes, 'unsupported-coincidence.qsf')).rejects.toThrow('cannot be opened')
    let asked = ''
    await expect(readQsfProject(bytes, 'unsupported-coincidence.qsf', () => false)).rejects.toThrow('The current project was not changed')
    expect(useReverse.getState()).toBe(before)
    const { manifest } = await readQsfProject(bytes, 'unsupported-coincidence.qsf', (q) => { asked = q; return true })
    expect(asked).toContain('Sketch(1): a coincident relation')
    const sketch = (manifest.reverse as { features: { kind: string; sketch?: { constraints: unknown[]; entities: { kind: string; r?: number }[] } }[] }).features.find(f => f.kind === 'sketch')!
    expect(sketch.sketch!.constraints).toEqual([])
    expect(sketch.sketch!.entities[0]).toMatchObject({ kind: 'circle', r: 10 })
  })
  it('projects world references into the measured empty X2 frame', async () => {
    const original = readQsfContainer(readFileSync(new URL('cylinder-solid.qsf', nativeRoot)))
    const source = original.records.find(r => r.type === 16)!.bytes
    const end = 124 + new DataView(source.buffer, source.byteOffset).getUint32(120, true) * 2
    const a = [...source.subarray(0, end + 24)], raw = (bytes: Uint8Array) => { a.push(...bytes) }
    const u = (n: number) => { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, n, true); raw(b) }
    const number = (n: number, single = false) => { const b = new Uint8Array(single ? 4 : 8), v = new DataView(b.buffer); if (single) v.setFloat32(0, n, true); else v.setFloat64(0, n, true); raw(b) }
    const zero = (n: number) => raw(new Uint8Array(n))
    const rotation = [0, 0, 1, 2, 1, 0, 0, 0, 0, 1, 0, 0]
    u(0); u(0); u(1); u(11); raw(Uint8Array.from('72fab92cb9c8e54d88de526080553831'.match(/../g)!.map(x => parseInt(x, 16))))
    u(1); u(2); rotation.forEach(x => number(x)); [2, 3, -5, 2, 7, 11].forEach(x => number(x, true))
    rotation.forEach(x => number(x)); zero(76); u(1); u(0); u(0); u(0); u(0); u(1); zero(1); u(1); u(0); u(1); u(0)
    const sketch = Uint8Array.from(a)
    const imported = await readQsfProject(file([{ type: 4, bytes: original.records[0].bytes }, { type: 16, bytes: sketch }]), 'empty-X2.qsf')
    const feature = (imported.manifest.reverse as ReversePart).features[0] as SketchFeature
    expect(feature.frame).toEqual({ origin: [2, 0, 0], normal: [1, 0, 0], basisU: [0, 1, 0], basisV: [0, 0, 1] })
    expect(feature.sketch.referenceChains).toEqual([[[3, -5], [7, 11]]])
    expect(feature.plane).toEqual({ kind: 'fitted', frame: feature.frame })
  })
  it('preserves interleaved native feature order and assigns independent IDs', async () => {
    const source = readQsfContainer(readFileSync(new URL('cylinder-solid.qsf', nativeRoot)))
    const repeated = source.records.filter(r => [16, 17, 62, 48].includes(r.type)).map(r => ({ type: r.type, bytes: Uint8Array.from(r.bytes) }))
    for (const original of source.records.filter(r => [16, 17].includes(r.type))) {
      const old = original.bytes.subarray(12, 28), replacement = old.map(x => x ^ 0x55)
      for (const r of repeated) for (let i = 0; i <= r.bytes.length - 16; i++) if (old.every((x, j) => r.bytes[i + j] === x)) { r.bytes.set(replacement, i); i += 15 }
    }
    const imported = await readQsfProject(file([...source.records, ...repeated]), 'interleaved.qsf')
    const part = imported.manifest.reverse as ReversePart
    expect(part.features.map(f => f.kind)).toEqual(['sketch', 'extrude', 'sketch', 'extrude'])
    expect(part.features.map(f => f.id)).toEqual([1, 3, 2, 4])
    expect(part.nextFeatureId).toBe(5)
  })
  it.each([8, 16, 17])('rejects changed type%i metadata without replacing the session', async type => {
    const bytes = readFileSync(new URL('cylinder-solid.qsf', nativeRoot))
    const record = readQsfContainer(bytes).records.find(r => r.type === type)!
    record.bytes[40] = 1
    const state = useReverse.getState()
    await expect(readQsfProject(bytes, 'changed-flags.qsf')).rejects.toThrow('pose/display')
    expect(useReverse.getState()).toBe(state)
  })
  it('preserves driving diameter, datum, feature dependencies and editable regeneration after save/reopen', async () => {
    const kernel = await ReKernel.load()
    const imported = await readQsfProject(readFileSync(new URL('cylinder-solid.qsf', nativeRoot)), 'cylinder-solid.qsf')
    const roundtrip = unpackProject(packProject(imported.manifest, [...imported.members].map(([name, bytes]) => ({ name, bytes }))))
    const features = (roundtrip.manifest.reverse as ReversePart).features as Feature[]
    expect(features.map(f => f.kind)).toEqual(['sketch', 'extrude'])
    expect((roundtrip.manifest.reverse as ReversePart).nextFeatureId).toBe(3)
    expect(roundtrip.manifest.scan?.nextId).toBe(2)
    expect(roundtrip.manifest.scan?.elements[0].source).toMatchObject({ type: 'constructed', method: 'plane-coords', params: [0, 0, 1, 0, 0, 5] })
    const sketch = features[0] as SketchFeature
    expect(sketch.sketch.constraints).toMatchObject([{ kind: 'diameter', value: 20, entity: 1 }])
    const builder = new Builder(kernel)
    const build = () => {
      const steps = resolveFeatures(features, { sections: [], elements: [], modelCenter: [0, 0, 0] }, f => findRegions(f.sketch))
      const result = builder.build(steps, id => id === sketch.id ? sketch.sketch : undefined, true)
      expect(result.results.every(r => r.status === 'ok')).toBe(true)
      return kernel.volume(builder.body(features[1].id)!)
    }
    expect(build()).toBeCloseTo(Math.PI * 100 * 12, 5)
    const constraint = sketch.sketch.constraints[0]
    if (constraint.kind !== 'diameter') throw Error('Expected imported driving diameter')
    constraint.value = 18
    expect(solveSketch(sketch.sketch).ok).toBe(true)
    expect(build()).toBeCloseTo(Math.PI * 81 * 12, 5)
    const native18 = await readQsfProject(readFileSync(new URL('cylinder-regenerated18.qsf', nativeRoot)), 'cylinder-regenerated18.qsf')
    const nativeSketch = ((native18.manifest.reverse as ReversePart).features[0] as SketchFeature).sketch
    const editedCircle = sketch.sketch.entities[0]
    expect(editedCircle.kind).toBe('circle')
    if (editedCircle.kind === 'circle') expect(editedCircle.r).toBeCloseTo(9, 8)
    expect(nativeSketch.entities[0]).toMatchObject({ kind: 'circle', r: 9 })
    expect(nativeSketch.constraints[0]).toMatchObject({ kind: 'diameter', value: 18 })
    builder.dispose()
  }, 120_000)
})

describe('owned native three-sketch project', () => {
  it.each([true, false])('preserves section frames, native visibility (%s), coincidence and save/reopen data', async visible => {
    const bytes = readFileSync(new URL('preserved-three-sketches.qsf', nativeRoot))
    const first = readQsfContainer(bytes).records.find(r => r.type === 16)!
    new DataView(first.bytes.buffer, first.bytes.byteOffset).setUint32(32, visible ? 1 : 0, true)
    expect(inspectQsfProject(bytes, 'native-visible.qsf').supported).toBe(true)
    const imported = await readQsfProject(bytes, 'native-visible.qsf')
    const roundtrip = unpackProject(packProject(imported.manifest, [...imported.members].map(([name, bytes]) => ({ name, bytes }))))
    const features = (roundtrip.manifest.reverse as ReversePart).features as SketchFeature[]
    expect(features.map(f => [f.kind, f.name])).toEqual([['sketch', 'Sketch(1)'], ['sketch', 'Sketch(2)'], ['sketch', 'Sketch(3)']])
    expect(features.map(f => f.visible)).toEqual([visible, true, true])
    expect(features.map(f => f.sketch.entities.length)).toEqual([0, 0, 2])
    expect(features[0].sketch.referenceChains?.flat()).toHaveLength(321)
    expect(features[1].frame).toEqual({ origin: [2, 0, 0], normal: [1, 0, 0], basisU: [0, 1, 0], basisV: [0, 0, 1] })
    const refs = features[1].sketch.referenceChains!.flat()
    expect(refs).toHaveLength(145)
    const nativeSecond = readQsfContainer(bytes).records.filter(r => r.type === 16)[1]
    const nativeWorld = decodeQsfSketch(nativeSecond.bytes).references.flatMap(r => r.points)
    refs.forEach((p, i) => { expect(nativeWorld[3 * i]).toBe(2); expect(p).toEqual([nativeWorld[3 * i + 1], nativeWorld[3 * i + 2]]) })
    const sketch = features[2].sketch
    expect(sketch.constraints).toEqual([{ id: 3, kind: 'coincident', p: { entity: 1, at: 'a' }, q: { entity: 2, at: 'a' } }])
    const target: [number, number] = [19.165285992257076, 7.290308986975477]
    expect(solveSketch(sketch, { pull: [{ anchor: { entity: 1, at: 'a' }, to: target }] }).ok).toBe(true)
    const [a, b] = sketch.entities
    if (a.kind !== 'line' || b.kind !== 'line') throw Error('Expected imported lines')
    expect(Math.hypot(a.a[0] - b.a[0], a.a[1] - b.a[1])).toBeLessThan(1e-9)
    expect(Math.hypot(a.a[0] - target[0], a.a[1] - target[1])).toBeLessThan(2e-5)
    expect(roundtrip.members.get(QSF_SOURCE_MEMBER)).toEqual(Uint8Array.from(bytes))
  })
  it('brings a coincidence across on what it binds — the ends that meet — not on its other bytes', async () => {
    const bytes = readFileSync(new URL('preserved-three-sketches.qsf', nativeRoot))
    const third = readQsfContainer(bytes).records.filter(r => r.type === 16)[2]
    const raw = decodeQsfSketch(third.bytes).constraints[0].raw
    const offset = third.bytes.findIndex((_, i) => i + raw.length <= third.bytes.length && raw.every((b, j) => b === third.bytes[i + j]))
    expect(offset).toBeGreaterThan(0)
    third.bytes[offset + 62] ^= 1
    const before = useReverse.getState()
    // Bytes outside the pieces and their ends it binds do not decide it:
    // the two lines' first ends meet, and that is what is held.
    expect(inspectQsfProject(bytes, 'changed-coincidence.qsf').supported).toBe(true)
    const { manifest } = await readQsfProject(bytes, 'changed-coincidence.qsf')
    const third3 = (manifest.reverse as { features: { sketch?: { constraints: { kind: string }[] } }[] }).features[2]
    expect(third3.sketch!.constraints.map(c => c.kind)).toEqual(['coincident'])
    expect(useReverse.getState()).toBe(before)
  })
})
