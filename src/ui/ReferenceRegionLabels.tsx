// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useRef, useState, type RefObject } from 'react'
import type { ReferenceRegion } from '../core/referenceRegions'
import type { SceneManager } from '../viewer/SceneManager'
import { useRegionHover } from '../state/regionSelectionStore'
import { useViewRedraw } from './useViewRedraw'

export function ReferenceRegionLabels({ scene, regions, selected }: {
  scene: RefObject<SceneManager | null>; regions: readonly ReferenceRegion[]; selected: readonly number[]
}) {
  const layer = useRef<HTMLDivElement>(null)
  const hover = useRegionHover(s => s.hover)
  const [, redraw] = useState(0)
  useViewRedraw(selected.length > 0)
  useEffect(() => {
    if (!selected.length) return
    const frame = requestAnimationFrame(() => redraw(n => n + 1))
    return () => cancelAnimationFrame(frame)
  }, [regions, selected])
  const bounds = layer.current?.getBoundingClientRect()
  const hovered = hover && !selected.includes(hover.id) ? regions.find(region => region.id === hover.id && region.visible) : undefined
  return <div className="reference-region-labels" ref={layer}>
    {bounds && hover && hovered && hover.clientX >= bounds.left && hover.clientX <= bounds.right &&
      hover.clientY >= bounds.top && hover.clientY <= bounds.bottom &&
      <div className="reference-region-label reference-region-hover" data-test="region-viewport-hover"
        data-region-kind={hovered.kind} data-left={bounds.right - hover.clientX < 220} data-below={hover.clientY - bounds.top < 35}
        style={{ left: hover.clientX - bounds.left, top: hover.clientY - bounds.top }}>
        <strong>{hovered.kind}{hovered.profile ? ` · ${hovered.profile}` : ''}</strong><span>{hovered.name}</span>
      </div>}
    {bounds && selected.map(id => {
      const region = regions.find(r => r.id === id && r.visible)
      const point = scene.current?.referenceRegionLabel(id)
      if (!region || !point || point.x < bounds.left || point.x > bounds.right || point.y < bounds.top || point.y > bounds.bottom) return null
      return <div key={id} className="reference-region-label" data-test="region-viewport-label"
        style={{ left: point.x - bounds.left, top: point.y - bounds.top }}>
        <strong>{region.name}</strong><span>{region.kind}{region.profile ? ` · ${region.profile}` : ''}</span>
      </div>
    })}
  </div>
}
