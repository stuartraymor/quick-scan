// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useRef, type ReactNode } from 'react'

/** Checkboxes reflect actual leaf visibility, including explicit view masks. */
export function ExplorerCheckbox({ values, label, disabled, onSet, testId, title }: { values: readonly boolean[]; label: string; disabled?: boolean; onSet: (shown: boolean) => void; testId?: string;
  /** Why the box is shut, when it is: shown as its tip. */
  title?: string }) {
  const ref = useRef<HTMLInputElement>(null)
  const checked = values.length > 0 && values.every(Boolean)
  const mixed = values.some(Boolean) && !checked
  useEffect(() => { if (ref.current) ref.current.indeterminate = mixed }, [mixed])
  return <input ref={ref} type="checkbox" className="explorer-checkbox" data-test={testId} checked={checked} aria-label={label} title={title} aria-checked={mixed ? 'mixed' : checked} disabled={disabled || values.length === 0} onClick={event => event.stopPropagation()} onChange={event => onSet(event.currentTarget.checked)} />
}

export function ExplorerGroup({ label, values, disabled, onSet, children, testId, onContextMenu, title }: { label: string; values: readonly boolean[]; disabled?: boolean; onSet: (shown: boolean) => void; children: ReactNode; testId?: string; onContextMenu?: (event: React.MouseEvent) => void; title?: string }) {
  if (values.length === 0) return null
  return <details className="explorer-group" open data-test={testId}>
    <summary onContextMenu={onContextMenu ? event => { event.preventDefault(); onContextMenu(event) } : undefined}><ExplorerCheckbox values={values} label={`${label} visibility`} disabled={disabled} onSet={onSet} title={title} /><span>{label}({values.length})</span></summary>
    <div className="explorer-children">{children}</div>
  </details>
}
