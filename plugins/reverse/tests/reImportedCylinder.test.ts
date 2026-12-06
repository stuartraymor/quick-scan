// SPDX-License-Identifier: AGPL-3.0-only
import { expect, it } from 'vitest'
import { Builder } from '../core/build'
import { ReKernel } from '../core/kernel'
import type { BuildStep } from '../core/buildSteps'

it('keeps legacy STEP cylinder picks and restores a complete band on new imports of the same file', async () => {
  const k=await ReKernel.load(),b=new Builder(k)
  const cap=k.face({outer:[{kind:'circle',center:[2,4,0],normal:[0,0,1],radius:3}],holes:[]})
  const cylinder=k.extrude(cap,[0,0,1],0,7)
  const split=k.booleanStepShape(cylinder)
  try {
    expect(k.faceCount(split)).toBe(4)
    const text=k.exportStep([split]);b.addStepFiles([['cylinder',text]])
    const oldImport:BuildStep={kind:'import',id:1,name:'Original',file:'cylinder'}
    const newImport:BuildStep={...oldImport,id:2,name:'Restored',restorePeriodicBands:true}
    const result=await b.build([oldImport,newImport],()=>undefined)
    const [original,restored]=result.bodies
    expect(original.faces).toBe(4)
    expect(restored.faces).toBe(3)
    expect(restored.topology.edges).toHaveLength(2)
    expect(restored.topology.rawEdgeCount).toBe(3)
    expect(restored.volume).toBeCloseTo(63*Math.PI,8)
    for(const body of result.bodies){
      const [part]=k.readStepParts(b.exportStep([body.id]))
      try { expect(k.faceCount(part.shape)).toBe(4);expect(k.isClosedSolid(part.shape)).toBe(true) }
      finally { k.release(part.shape) }
    }
  } finally { b.dispose();k.release(split,cylinder,cap) }
})


it('preserves two intentional, unequal arcs around a planar circular boundary', async () => {
  const kernel = await ReKernel.load()
  const radius = 2
  const d = radius / Math.sqrt(2)
  const quartered = kernel.face({ outer: [
    { kind: 'arc', a: [radius, 0, 0], m: [d, d, 0], b: [0, radius, 0] },
    { kind: 'arc', a: [0, radius, 0], m: [-d, -d, 0], b: [radius, 0, 0] },
  ], holes: [] })
  try {
    expect(kernel.restoreImportedPeriods(quartered)).toBeNull()
  } finally {
    kernel.release(quartered)
  }
})
