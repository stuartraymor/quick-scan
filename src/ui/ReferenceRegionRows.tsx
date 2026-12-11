// SPDX-License-Identifier: AGPL-3.0-only
import { useState } from 'react'
import type { ReferenceRegion } from '../core/referenceRegions'
import { Icon } from './icons'
import { ExplorerCheckbox, ExplorerGroup } from './ExplorerVisibility'

export interface RegionTreeActions {
  selected: readonly number[]
  pending: boolean
  pick: (id: number, multi: boolean) => void
  update: (id: number, patch: Partial<Pick<ReferenceRegion, 'name' | 'visible' | 'color'>>) => void
  onGroup: () => void
  setVisibility: (shown: boolean) => void
}

export function RegionRows({ regions, actions, locked }: { regions: ReferenceRegion[]; actions?: RegionTreeActions; locked: boolean }) {
  const [rename, setRename] = useState<number | null>(null)
  const disabled = locked || !actions || actions.pending
  if (!regions.length) return <details className="explorer-group" open data-test="explorer-reference-regions">
    <summary>Reference Regions</summary><p className="explorer-empty">Use the Region tab to create regions.</p>
  </details>
  return <ExplorerGroup label="Reference Regions" values={regions.map(region => region.visible)} disabled={disabled} onSet={shown => actions?.setVisibility(shown)} testId="explorer-reference-regions">
    {regions.map(region => {
      const selected = actions?.selected.includes(region.id) ?? false
      return <div key={region.id} className={`explorer-row${selected ? ' selected' : ''}`} data-test="region-tree-row" data-region-kind={region.kind} data-region-profile={region.profile}>
        <ExplorerCheckbox values={[region.visible]} label={`${region.name} visibility`} testId="region-visible" disabled={disabled} onSet={visible => actions?.update(region.id, { visible })} />
        <input type="color" className="explorer-region-color" value={region.color} aria-label={`Color for ${region.name}`} title={`Change color of ${region.name}`} disabled={disabled}
          onChange={e => actions?.update(region.id, { color: e.target.value })} />
        {rename === region.id ? <input autoFocus className="explorer-region-rename" aria-label="Region name" defaultValue={region.name} onFocus={e => e.currentTarget.select()}
          onBlur={e => {
            const name = e.currentTarget.value.trim()
            if (name && name !== region.name) actions?.update(region.id, { name })
            setRename(null)
          }} onKeyDown={e => {
            if (e.key === 'Enter') e.currentTarget.blur()
            else if (e.key === 'Escape') setRename(null)
            else return
            e.preventDefault()
            e.stopPropagation()
          }} /> : <button type="button" className="explorer-item" disabled={disabled} aria-pressed={selected}
          title={[region.name, region.kind, region.profile, `${region.faces.length.toLocaleString()} triangles`].filter(Boolean).join(' · ')} onDoubleClick={() => setRename(region.id)}
          onClick={e => actions?.pick(region.id, e.ctrlKey || e.metaKey || e.shiftKey)}><span>{region.name}</span><small>{region.profile ?? region.kind}</small></button>}
        <button type="button" className="explorer-eye" title={`Rename ${region.name}`} aria-label={`Rename ${region.name}`} disabled={disabled} onClick={() => setRename(region.id)}><Icon name="edit" size={13} /></button>
      </div>
    })}
    {(actions?.selected.length ?? 0) > 1 && <button type="button" className="explorer-item" disabled={disabled} onClick={actions?.onGroup}>Group selected regions</button>}
  </ExplorerGroup>
}
