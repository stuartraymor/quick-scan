// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { MaterialRetirement } from '../src/viewer/retireMaterials'

const fake = () => {
  const m = { disposed: 0, dispose() { m.disposed++ } }
  return m
}

describe('MaterialRetirement (1.3.76)', () => {
  it('disposes a retired material only at the next flush, once', () => {
    const r = new MaterialRetirement()
    const a = fake(), b = fake()
    r.retire(a)
    r.retire(b)
    expect(a.disposed + b.disposed).toBe(0)
    expect(r.pending).toBe(2)
    r.flush()
    expect([a.disposed, b.disposed]).toEqual([1, 1])
    expect(r.pending).toBe(0)
    r.flush()
    expect([a.disposed, b.disposed]).toEqual([1, 1])
  })

  it('keeps what is retired during a flush for the flush after', () => {
    const r = new MaterialRetirement()
    const late = fake()
    const early = { dispose() { r.retire(late) } }
    r.retire(early)
    r.flush()
    expect(late.disposed).toBe(0)
    r.flush()
    expect(late.disposed).toBe(1)
  })

  // Geometry may go at once; a material's dispose releases its shader program.
  const directDisposals = (src: string) =>
    src.split('\n').filter((l) => /\b\w*(mat|Mat|material|shell)\)?\.dispose\(\)/.test(l) && !/geometry|Geometry|geo\.|Shape\./.test(l))

  it.each(['overlays', 'extendGrips'])('is what %s use: no material there is disposed on the spot', (name) => {
    const src = readFileSync(new URL(`../src/viewer/${name}.ts`, import.meta.url), 'utf8')
    expect(directDisposals(src)).toEqual([])
    expect(src).toContain('afterRender(): void')
  })

  it('is flushed after every render of the view', () => {
    const scene = readFileSync(new URL('../src/viewer/SceneManager.ts', import.meta.url), 'utf8')
    expect(scene).toMatch(/onAfterRender:[\s\S]{0,80}this\.overlays\.afterRender\(\)[\s\S]{0,40}this\.grips\.afterRender\(\)/)
  })
})
