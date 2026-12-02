// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'

// 1.3.76: the CAD marks keep their materials, so their shader programs
// outlive a rebuild (see src/viewer/retireMaterials for the core's side and
// scripts/e2e-cad-shader-reuse.mjs for the count in the browser).
describe('CAD marks keep their compiled shaders (1.3.76)', () => {
  it('the lit faces, edges, corners and bodies share one material per look', () => {
    const picks = readFileSync(new URL('../viewer/bodyPicks.ts', import.meta.url), 'utf8')
    const rebuild = picks.slice(picks.indexOf('private rebuildBodyLights'), picks.indexOf('  dispose(): void'))
    expect(rebuild).not.toMatch(/l\.mat\.dispose\(\)/)
    for (const look of ["'body-fill'", "'body-edges'", '`vertex:', '`face:', '`edge:']) expect(rebuild).toContain(`this.litMaterial(${look}`)
  })

  it("the body preview's material is kept while no preview is shown", () => {
    const scene = readFileSync(new URL('../viewer/reScene.ts', import.meta.url), 'utf8')
    expect(scene).toMatch(/this\.spareGhostMaterial = kept\.material/)
    expect(scene).toMatch(/spare \?\? new THREE\.MeshStandardMaterial/)
  })
})
