// SPDX-License-Identifier: AGPL-3.0-only
// A STEP part's name, as the body list shows it (1.3.66 audit): names a
// person gave come across; the tags a writer puts where nobody named the
// part do not, so the body goes by Solid n as any unnamed body does.
import { describe, expect, it } from 'vitest'
import { partName } from '../core/kernelMath'

describe('STEP part names', () => {
  it('keeps a given name', () => {
    expect(partName(' Bracket ')).toBe('Bracket')
    expect(partName('Open CASCADE housing')).toBe('Open CASCADE housing')
  })
  it('drops the placeholders writers leave', () => {
    for (const n of ['', '  ', '12', 'NAUO3', '=>[0:1:1:2]', 'Open CASCADE STEP translator 8.0 1', 'Open CASCADE STEP translator 7.7 12', 'Open CASCADE STEP translator 7.8']) expect(partName(n), n).toBeUndefined()
  })
})
