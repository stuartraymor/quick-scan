// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useState, type ReactNode, type RefObject } from 'react'
import type { useReferenceRegions } from '../app/useReferenceRegions'
import type { Vec3 } from '../core/types'
import { useMark } from '../state/markStore'
import { useStore } from '../state/store'
import type { SceneManager } from '../viewer/SceneManager'
import { useViewRedraw } from './useViewRedraw'

type RegionControls = ReturnType<typeof useReferenceRegions>

export function RegionCommandFooter({ region }: { region: RegionControls }) {
  return <>
    <p className="qs-count region-feedback" role="status" data-test="region-message">{region.pending ? 'Classifying surfaces…' : region.message}</p>
    <footer><button type="button" data-test="region-close" data-command-close onClick={region.close}>Close</button></footer>
  </>
}

export function ReferenceRegionSplitPanel({ region, marked, brush, brushSize }: {
  region: RegionControls; marked: number; brush: boolean; brushSize: ReactNode
}) {
  const scanHidden = useStore(s => s.scanHidden)
  const available = !scanHidden && region.regions.some(r => r.visible)
  const toggleBrush = () => {
    if (brush) region.armPicking()
    else {
      region.stopPicking()
      useMark.getState().setGesture('brush')
    }
  }
  return <section className="qs-dialog docked reference-region-panel" data-test="region-panel" data-tool="split" aria-label="Split Region">
    <fieldset disabled={region.pending}>
      <div className="region-action-row">
        <button type="button" data-test="region-split-line" aria-pressed={region.linePicking} disabled={!available} onClick={region.toggleLine}>Draw line</button>
        <button type="button" data-test="region-run-split-auto" disabled={!region.selected.length && !marked} onClick={() => void region.run('split-auto')}>Split by geometry</button>
      </div>
      <label className="checkrow">
        <input type="checkbox" data-test="region-split-limit" checked={region.limitLine} disabled={region.linePicking} onChange={e => region.setLimitLine(e.target.checked)} />
        <span>Limit line to starting region</span>
      </label>
      <p className="qs-count">Select a region to split it by geometry, or click two points across it to cut.</p>
      <div className="region-split-mark">
        <div className="region-action-row">
          <button type="button" data-test="region-split-mark" aria-pressed={brush} disabled={!available} onClick={toggleBrush}>Mark area</button>
          <button type="button" data-test="region-run-split-selection" disabled={!marked} onClick={() => void region.run('split-selection')}>Split off marked area</button>
        </div>
        {brushSize}
        {(region.selected.length > 0 || marked > 0) && <div className="region-selection-count">
          <span>{marked ? 'Area marked' : region.selected.length === 1 ? '1 region selected' : region.selected.length + ' regions selected'}</span>
          <button type="button" data-test="region-deselect" onClick={region.clear}>Clear selection</button>
        </div>}
      </div>
    </fieldset>
    <RegionCommandFooter region={region} />
  </section>
}

export function ReferenceRegionCutPreview({ start, scene }: { start: Vec3; scene: RefObject<SceneManager | null> }) {
  const [layer, setLayer] = useState<HTMLDivElement | null>(null)
  const [end, setEnd] = useState<{ x: number; y: number } | null>(null)
  useViewRedraw()
  useEffect(() => {
    const canvas = layer?.parentElement?.querySelector('.viewport canvas')
    if (!canvas) return
    const move = (e: Event) => {
      const { clientX: x, clientY: y } = e as PointerEvent
      setEnd({ x, y })
    }
    const leave = () => setEnd(null)
    canvas.addEventListener('pointermove', move)
    canvas.addEventListener('pointerleave', leave)
    return () => {
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerleave', leave)
    }
  }, [layer])
  const bounds = layer?.getBoundingClientRect()
  const first = scene.current?.screenPointOf(start)
  const dx = first && end ? end.x - first.x : 0, dy = first && end ? end.y - first.y : 0
  return <div ref={setLayer} className="reference-region-labels region-cut-preview" data-test="region-cut-preview" aria-hidden="true">
    {bounds && first && <div className="region-cut-anchor" style={{ left: first.x - bounds.left, top: first.y - bounds.top }}>
      {end && <div className="region-cut-line" data-test="region-cut-line" style={{ width: Math.hypot(dx, dy), transform: 'rotate(' + Math.atan2(dy, dx) + 'rad)' }} />}
    </div>}
  </div>
}
