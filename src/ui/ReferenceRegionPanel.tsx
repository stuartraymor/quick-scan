// SPDX-License-Identifier: AGPL-3.0-only
import { brushRange, useMark } from '../state/markStore'
import { useStore } from '../state/store'
import type { useReferenceRegions } from '../app/useReferenceRegions'
import { ExtractSelection } from './ExtractPrimitives'
import { ReferenceRegionSplitPanel, RegionCommandFooter } from './ReferenceRegionSplit'

type RegionControls = ReturnType<typeof useReferenceRegions>
type SelectionActions = Pick<Parameters<typeof ExtractSelection>[0], 'onClear' | 'onHide' | 'onIsolate' | 'onShowAll'>
import { useLength } from '../app/useUnits'
import './reference-regions.css'

export function ReferenceRegionPanel({ region, selection }: { region: RegionControls; selection: SelectionActions }) {
  const marked = useMark(s => s.count)
  const gesture = useMark(s => s.gesture)
  const diameter = useMark(s => s.diameter)
  const modelSize = useStore(s => s.modelSize)
  const scanHidden = useStore(s => s.scanHidden)
  const length = useLength()
  const range = brushRange(modelSize)
  if (region.tool === 'split') return <ReferenceRegionSplitPanel region={region} marked={marked} brush={gesture === 'brush'}
    brushSize={gesture === 'brush' && <BrushSize label={length.fmt(diameter, 2)} range={range} diameter={diameter} />} />
  return <section className="qs-dialog docked reference-region-panel" data-tool={region.tool} data-test="region-panel" aria-label="Region tools">
    <fieldset disabled={region.pending}>
      {region.tool !== 'auto' && <>
        <p className="qs-step">Select regions or triangles</p>
        <button type="button" className={region.picking ? 'on' : undefined} data-test="region-pick" aria-pressed={region.picking} onClick={region.picking ? region.stopPicking : region.armPicking} disabled={!region.regions.some(r => r.visible) || scanHidden}>
          Pick regions
        </button>
        <ExtractSelection prefix="region" count={marked} {...selection} onGesture={region.stopPicking} pickingRegions={region.picking || region.linePicking} hasRegionSelection={region.selected.length > 0} />
        {gesture === 'brush' && <BrushSize label={length.fmt(diameter, 2)} range={range} diameter={diameter} />}
        {region.selected.length > 0 && <div className="region-selection-count">
          <span>{region.selected.length} {region.selected.length === 1 ? 'region selected' : 'regions selected'}</span>
          <button onClick={region.clear}>Clear selection</button>
        </div>}
      </>}
      {region.tool === 'auto' && <div className="region-settings">
        <label className="region-setting"><span>Segmentation sensitivity</span><output>{region.options.sensitivity}</output>
          <input type="range" min="1" max="10" data-test="region-sensitivity" value={region.options.sensitivity} onChange={e => region.setOptions({ ...region.options, sensitivity: Number(e.target.value) })} />
        </label>
        <label className="region-setting"><span>Scan roughness</span><output>{region.options.roughness}</output>
          <input type="range" min="1" max="10" data-test="region-roughness" value={region.options.roughness} onChange={e => region.setOptions({ ...region.options, roughness: Number(e.target.value) })} />
        </label>
      </div>}
      {region.tool === 'auto' && <>
        <p className="qs-count">Lower sensitivity keeps larger regions. Increase roughness for noisy scans.</p>
        <button type="button" data-test="region-run-auto" onClick={() => void region.run('auto')}>{region.regions.length ? 'Regenerate regions' : 'Find regions'}</button>
      </>}
      {region.tool === 'group' && <>
        <p className="qs-count">Ctrl-click regions in the tree or mark triangles across multiple regions.</p>
        <button type="button" data-test="region-run-group" disabled={region.selected.length < 2 && marked === 0} onClick={() => void region.run('group')}>Group selected</button>
      </>}
      {region.tool === 'insert' && <>
        <p className="qs-count">Mark triangles to assign them to a new region.</p>
        <button type="button" data-test="region-run-insert" disabled={!marked} onClick={() => void region.run('insert')}>Insert region</button>
      </>}
    </fieldset>
    <RegionCommandFooter region={region} />
  </section>
}

function BrushSize({ label, range, diameter }: { label: string; range: { min: number; max: number }; diameter: number }) {
  return <label className="region-setting"><span>Brush diameter</span><output>{label}</output>
    <input type="range" min={range.min} max={range.max} step={range.min * 0.1} value={diameter} onChange={e => useMark.getState().setDiameter(Number(e.target.value))} />
  </label>
}
