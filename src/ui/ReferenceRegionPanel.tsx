// SPDX-License-Identifier: AGPL-3.0-only
import { brushRange, useMark } from '../state/markStore'
import { useStore } from '../state/store'
import type { useReferenceRegions } from '../app/useReferenceRegions'
import { ExtractSelection } from './ExtractPrimitives'

type SelectionActions = Pick<Parameters<typeof ExtractSelection>[0], 'onClear' | 'onHide' | 'onIsolate' | 'onShowAll'>
import { useLength } from '../app/useUnits'
import './reference-regions.css'

export function ReferenceRegionPanel({ region, selection }: { region: ReturnType<typeof useReferenceRegions>; selection: SelectionActions }) {
  const marked = useMark(s => s.count)
  const gesture = useMark(s => s.gesture)
  const diameter = useMark(s => s.diameter)
  const modelSize = useStore(s => s.modelSize)
  const scanHidden = useStore(s => s.scanHidden)
  const length = useLength()
  const range = brushRange(modelSize)
  const canPick = region.selected.length > 0 || marked > 0
  return <section className="qs-dialog docked reference-region-panel" data-test="region-panel" aria-label="Region tools">
    <fieldset disabled={region.pending}>
      {region.tool !== 'auto' && <>
        <p className="qs-step">Select regions or triangles</p>
        <button type="button" className={region.picking ? 'on' : undefined} data-test="region-pick" aria-pressed={region.picking} onClick={region.picking ? region.stopPicking : region.armPicking} disabled={!region.regions.some(r => r.visible) || scanHidden}>
          Pick regions
        </button>
        <ExtractSelection prefix="region" count={marked} {...selection} onGesture={region.stopPicking} pickingRegions={region.picking || region.linePicking} hasRegionSelection={region.selected.length > 0} />
        {gesture === 'brush' && <label className="region-setting"><span>Brush diameter</span><output>{length.fmt(diameter, 2)}</output>
          <input type="range" min={range.min} max={range.max} step={range.min * 0.1} value={diameter} onChange={e => useMark.getState().setDiameter(Number(e.target.value))} />
        </label>}
        {region.selected.length > 0 && <div className="region-selection-count">
          <span>{region.selected.length} {region.selected.length === 1 ? 'region selected' : 'regions selected'}</span>
          <button onClick={region.clear}>Clear selection</button>
        </div>}
      </>}
      {(region.tool === 'auto' || region.tool === 'split') && <div className="region-settings">
        <label className="region-setting"><span>Segmentation sensitivity</span><output>{region.options.sensitivity}</output>
          <input type="range" min="1" max="10" value={region.options.sensitivity} onChange={e => region.setOptions({ ...region.options, sensitivity: Number(e.target.value) })} />
        </label>
        <label className="region-setting"><span>Scan roughness</span><output>{region.options.roughness}</output>
          <input type="range" min="1" max="10" value={region.options.roughness} onChange={e => region.setOptions({ ...region.options, roughness: Number(e.target.value) })} />
        </label>
      </div>}
      {region.tool === 'auto' && <>
        <p className="qs-count">Find connected surfaces and classify them by shape.</p>
        <button type="button" data-test="region-run-auto" onClick={() => void region.run('auto')}>{region.regions.length ? 'Replace all regions' : 'Find regions'}</button>
      </>}
      {region.tool === 'group' && <>
        <p className="qs-count">Ctrl-click regions in the tree or mark triangles across multiple regions.</p>
        <button type="button" data-test="region-run-group" disabled={region.selected.length < 2 && marked === 0} onClick={() => void region.run('group')}>Group selected</button>
      </>}
      {region.tool === 'split' && <>
        <p className="qs-count">Detect separate surfaces, pick two points for a cut, or mark an area to split it off.</p>
        <div className="region-action-row">
          <button type="button" data-test="region-run-split-auto" disabled={!canPick} onClick={() => void region.run('split-auto')}>Split by geometry</button>
          <button type="button" data-test="region-split-line" aria-pressed={region.linePicking} disabled={scanHidden || !region.regions.some(r => r.visible)} onClick={region.toggleLine}>Split by line</button>
          <button type="button" data-test="region-run-split-selection" disabled={!marked} onClick={() => void region.run('split-selection')}>Split by selection</button>
        </div>
      </>}
      {region.tool === 'insert' && <>
        <p className="qs-count">Mark triangles to assign them to a new region.</p>
        <button type="button" data-test="region-run-insert" disabled={!marked} onClick={() => void region.run('insert')}>Insert region</button>
      </>}
    </fieldset>
    <p className="qs-count region-feedback" role="status" data-test="region-message">{region.pending ? 'Classifying surfaces…' : region.message}</p>
    <footer><button type="button" data-test="region-close" data-command-close onClick={region.close}>Close</button></footer>
  </section>
}
