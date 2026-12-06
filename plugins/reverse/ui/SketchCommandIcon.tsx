// SPDX-License-Identifier: AGPL-3.0-only
// Independently drawn semantic sketch glyphs. No reference bitmap is shipped.
import { coincidentIconPath } from '../../../src/ui/icons'

export type SketchCommandIconName = 'extrapolate'|'line'|'polyline'|'circle3'|'circle'|'tangentArc'|'arc'|'spline'|'middle'|'rectangle'|'slot'|'hexagon'|'select'|'join'|'fillet'|'trim'|'dimension'|'mirror'|'duplicate'|'offset'|'corner'|'project'|'construction'|'fix'|'horizontal'|'vertical'|'tangent'|'collinear'|'equal'|'parallel'|'perpendicular'|'symmetric'|'coincident'|'pointOn'|'concentric'
export const sketchIconPaths: Record<SketchCommandIconName,string> = {
 extrapolate:'M2 20 11 11m2-2 2-2m2-2 4-4m-6 0h6v6', coincident:coincidentIconPath, pointOn:'M2 12h6m8 0h6M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0', concentric:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
 line:'M3 3 21 21', polyline:'M4 21V4h15v12', circle3:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0', circle:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M13 12a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
 tangentArc:'M4 21 7 7Q12-3 17 7l3 14', arc:'M3 17Q12-5 21 17', spline:'M3 3C3 20 21 3 21 21', middle:'M5 3v18M19 3v18M12 3v3m0 2v3m0 2v3m0 2v3', rectangle:'M3 3h18v18H3Z', slot:'M7 7h10a5 5 0 0 1 0 10H7A5 5 0 0 1 7 7Z', hexagon:'M12 2 20.66 7v10L12 22 3.34 17V7Z',
 select:'M5 2v17l5-5 4 7 4-2-4-7 7-1Z', join:'M4 3h8a9 9 0 0 1 0 18H4V3', fillet:'M3 21Q3 3 21 3M21 3v18', trim:'M3 3 17 20M21 3 7 20M8 19a3 3 0 1 1-6 0 3 3 0 1 1 6 0M22 19a3 3 0 1 1-6 0 3 3 0 1 1 6 0', dimension:'M3 20 20 3M2 15l7 7M15 2l7 7M7 14l3 3M11 10l3 3', mirror:'M3 4h5v16H3ZM16 4h5v16h-5ZM12 2v3m0 2v3m0 2v3m0 2v5', duplicate:'M3 3h6v6H3ZM15 3h6v6h-6ZM3 15h6v6H3ZM15 15h6v6h-6Z', offset:'M3 3h12l6 6v12H3ZM6 6h8l4 4v8H6Z', corner:'M3 3v8.5M12.5 21H21', project:'M3 21 21 3M6 18v-5M10 14V9M14 10V5', construction:'M5 3v18M19 3v18M12 2v3m0 2v3m0 2v3m0 2v5', fix:'M12 2a2 2 0 1 1 0 4 2 2 0 1 1 0-4M12 6v15M7 10h10M4 14q0 7 8 7 8 0 8-7M2 15l2-2 2 2M18 15l2-2 2 2', horizontal:'M3 12h18', vertical:'M12 3v18', tangent:'M2 20.5h20M19.5 13a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0', collinear:'M3 3 9 9M11 11l2 2M15 15l6 6', equal:'M3 8h18M3 16h18', parallel:'M3 3 19 21M8 3 24 21', perpendicular:'M12 3v18M3 21h18', symmetric:'M3 3q12 9 0 18M21 3q-12 9 0 18M12 3v3m0 2v3m0 2v3m0 2v3',
}
/** Second strokes drawn in the theme accent (the result of the command) and,
 *  faint and dashed, what it removes. Corner Trim: the sharp corner that is
 *  cut away, and the rounded join that replaces it. */
const accents: Partial<Record<SketchCommandIconName,string>> = {corner:'M3 11.5a9.5 9.5 0 0 0 9.5 9.5'}
const removed: Partial<Record<SketchCommandIconName,string>> = {corner:'M3 14.5V21h6.5'}
const nodes: Partial<Record<SketchCommandIconName,number[][]>> = {line:[[3,3],[21,21]],polyline:[[4,21],[4,4],[19,4],[19,16]],circle3:[[3,12],[17,4],[17,20]],tangentArc:[[4,21],[7,7],[17,7],[20,21]],arc:[[3,17],[12,6],[21,17]],spline:[[3,3],[9,12],[16,13],[21,21]],rectangle:[[3,3],[21,3],[21,21],[3,21]],join:[[4,3],[12,3],[21,12],[12,21],[4,21]],corner:[[3,11.5],[12.5,21]]}
export function SketchCommandIcon({name}:{name:SketchCommandIconName}) {
 return <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round"><path d={sketchIconPaths[name]} fill={name === 'coincident' ? 'currentColor' : 'none'}/>{name === 'slot' && <path d="M5 12h14" strokeWidth="1.5" strokeDasharray="0.1 2.7"/>}{removed[name]&&<path d={removed[name]} strokeDasharray="1.6 1.9" opacity="0.55"/>}{accents[name]&&<path d={accents[name]} style={{stroke:'var(--accent, #3f93d6)'}} strokeWidth="1.9"/>}{nodes[name]?.map(([cx,cy],i)=><circle key={i} cx={cx} cy={cy} r="1.55" fill="#f0f0f0"/>)}</svg>
}
