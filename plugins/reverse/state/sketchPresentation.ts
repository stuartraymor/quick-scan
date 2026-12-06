// SPDX-License-Identifier: AGPL-3.0-only
import { create } from 'zustand'
import type { Vec2 } from '../../../src/core/flat/types'
export type ExtraSketchTool = 'extrapolate'|'slot'|'middle'|'trim'|'tangentArc'|null
export type SketchEditPanel = 'offset'|'duplicate'|null
export const useSketchPresentation = create<{
 manipulator:boolean; setManipulator:(on:boolean)=>void
 tool:ExtraSketchTool; edit:SketchEditPanel; lineChain:boolean
 duplicateDelta:Vec2; offsetDistance:number; offsetTwoSided:boolean; setOffsetTwoSided:(on:boolean)=>void
 /** The panel's relations and dimensions narrowed to those of the pieces
  *  selected (1.2.26: the brief's "show constraints of selected only", and
  *  a circle's right-click View relations). */
 relationsOfSelection:boolean
 setRelationsOfSelection:(on:boolean)=>void
 setTool:(tool:ExtraSketchTool)=>void; setEdit:(edit:SketchEditPanel)=>void; setLineChain:(on:boolean)=>void
 setDuplicateDelta:(delta:Vec2)=>void; setOffsetDistance:(distance:number)=>void
}>((set)=>({
 manipulator:false,setManipulator:manipulator=>set({manipulator}),
 tool:null,edit:null,lineChain:false,duplicateDelta:[10,0],offsetDistance:1,offsetTwoSided:false,setOffsetTwoSided:offsetTwoSided=>set({offsetTwoSided}),relationsOfSelection:false,
 setRelationsOfSelection:relationsOfSelection=>set({relationsOfSelection}),
 setTool:tool=>set({tool,edit:null}),setEdit:edit=>set({edit}),setLineChain:lineChain=>set({lineChain}),
 setDuplicateDelta:duplicateDelta=>set({duplicateDelta}),setOffsetDistance:offsetDistance=>set({offsetDistance}),
}))
