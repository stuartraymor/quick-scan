// SPDX-License-Identifier: AGPL-3.0-only
// File › Export Model's window, as QUICKSURFACE's Export Model goes: a file
// name, the type to save as — its list, in its order — and Map Z to Y Axis.
// An STL then asks its tolerance ("STL mesh creation"), 0.010 mm unless
// another is typed. What is written is the CAD model, never the scan; a
// type the model holds nothing for answers "Nothing has been exported",
// and writes no file. The desktop app asks where to save once the file is
// built.

import { useEffect, useRef, useState } from 'react'
import { MODEL_EXPORT_KINDS, type ModelExportFormat, type ModelExportRequest, modelExportKind, modelExportName, STL_TOLERANCE_MAX_MM, STL_TOLERANCE_MIN_MM, STL_TOLERANCE_MM } from '../core/exportModel'
import { lengthInputText } from '../core/units'
import { useLength } from '../app/useUnits'
import { useShell } from '../state/shellStore'

const FORMAT_KEY = 'quickscan.exportModel.format'
const MAP_KEY = 'quickscan.exportModel.mapZToY'

function remembered(): { format: ModelExportFormat; mapZToY: boolean } {
  let format: ModelExportFormat = 'step-ap214'
  let mapZToY = false
  try {
    const f = localStorage.getItem(FORMAT_KEY)
    if (MODEL_EXPORT_KINDS.some((k) => k.id === f)) format = f as ModelExportFormat
    mapZToY = localStorage.getItem(MAP_KEY) === '1'
  } catch {
    // Storage refused: the defaults stand.
  }
  return { format, mapZToY }
}

function remember(format: ModelExportFormat, mapZToY: boolean): void {
  try {
    localStorage.setItem(FORMAT_KEY, format)
    localStorage.setItem(MAP_KEY, mapZToY ? '1' : '0')
  } catch {
    // Not kept: the next export starts from the defaults.
  }
}

export interface ModelExportOutcome {
  /** The file's name as saved, or null where nothing was written. */
  name: string | null
}

export function ExportModelDialog({
  stem,
  onExport,
}: {
  /** What the file is called before its extension: the project's name. */
  stem: () => string
  /** Write the model; the name is the one typed. Resolves with what was
   *  written, or rejects with the reason. */
  onExport: (request: ModelExportRequest, name: string) => Promise<ModelExportOutcome>
}) {
  const open = useShell((s) => s.exportModelOpen)
  const setOpen = useShell((s) => s.setExportModelOpen)
  const length = useLength()
  const [format, setFormat] = useState<ModelExportFormat>('step-ap214')
  const [mapZToY, setMapZToY] = useState(false)
  const [name, setName] = useState('')
  const [step, setStep] = useState<'file' | 'tolerance' | 'working' | 'nothing' | 'failed'>('file')
  const [tolerance, setTolerance] = useState('')
  const [problem, setProblem] = useState('')
  const nameRef = useRef<HTMLInputElement>(null)
  const toleranceRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    // Closed, it goes back to its first step: an export that ended well
    // closes the window from "working", and opened again its first frame
    // would otherwise still be that step, deaf to Escape and Cancel.
    if (!open) {
      setStep('file')
      return
    }
    const last = remembered()
    setFormat(last.format)
    setMapZToY(last.mapZToY)
    setName(modelExportName(stem(), last.format))
    setTolerance(lengthInputText(STL_TOLERANCE_MM, length.units))
    setStep('file')
    setProblem('')
    // Each opening starts from the project as it stands then.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  useEffect(() => {
    if (!open) return
    if (step === 'file') nameRef.current?.select()
    if (step === 'tolerance') toleranceRef.current?.select()
  }, [open, step])

  const close = () => setOpen(false)
  const toleranceMm = length.fromDisplay(Number(tolerance))
  const toleranceOk = Number.isFinite(toleranceMm) && toleranceMm >= STL_TOLERANCE_MIN_MM && toleranceMm <= STL_TOLERANCE_MAX_MM
  const nameOk = name.trim() !== '' && !/[\\/:*?"<>|]/.test(name.trim())

  const write = () => {
    const kind = modelExportKind(format)
    // The extension follows the type, as a Save dialog's does.
    const typed = name.trim()
    const fileName = new RegExp(`\\.${kind.extension}$`, 'i').test(typed) ? typed : modelExportName(typed, format)
    remember(format, mapZToY)
    setStep('working')
    onExport({ format, mapZToY, tolerance: format === 'stl' && toleranceOk ? toleranceMm : STL_TOLERANCE_MM }, fileName)
      .then((out) => {
        if (out.name === null) setStep('nothing')
        else close()
      })
      .catch((e: unknown) => {
        setProblem(e instanceof Error ? e.message : String(e))
        setStep('failed')
      })
  }
  const next = () => {
    if (step === 'file') {
      if (!nameOk) return
      if (format === 'stl') setStep('tolerance')
      else write()
    } else if (step === 'tolerance') {
      if (toleranceOk) write()
    } else if (step === 'nothing' || step === 'failed') close()
  }
  const back = () => {
    if (step === 'working') return
    if (step === 'tolerance') setStep('file')
    else close()
  }

  // Escape goes back a step or closes, Enter goes on (on a button it is
  // that button: Enter on Cancel cancels). Captured, like the
  // other windows' keys, so the workspace behind never sees them.
  const nextRef = useRef(next)
  nextRef.current = next
  const backRef = useRef(back)
  backRef.current = back
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        backRef.current()
      } else if (e.key === 'Enter' && !(e.target instanceof HTMLSelectElement) && !(e.target instanceof HTMLButtonElement)) {
        e.stopPropagation()
        e.preventDefault()
        nextRef.current()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [open])

  if (!open) return null
  const kind = modelExportKind(format)

  if (step === 'nothing' || step === 'failed')
    return (
      <div className="modalback">
        <div className="modal exportmodel notice" data-test="export-model-notice" role="alertdialog" aria-labelledby="export-model-title">
          <div className="modalhead">
            <h2 id="export-model-title">Quick Scan</h2>
          </div>
          <p data-test="export-model-message">{step === 'nothing' ? 'Nothing has been exported' : `Export failed — ${problem}`}</p>
          {step === 'nothing' && <p className="dim">{kind.label} takes {kind.id === 'dxf' ? 'visible sketches' : kind.id === 'obj' ? 'visible freeform surfaces' : kind.id === 'asc' ? 'a scan or a visible sketch' : 'visible solids or surfaces'}, and the model shows none.</p>}
          <div className="modalfoot">
            <button className="primary" data-test="export-model-ok" autoFocus onClick={close}>
              OK
            </button>
          </div>
        </div>
      </div>
    )

  if (step === 'tolerance')
    return (
      <div className="modalback">
        <div className="modal exportmodel notice" data-test="export-model-tolerance" role="dialog" aria-labelledby="export-model-title">
          <div className="modalhead">
            <h2 id="export-model-title">STL mesh creation</h2>
          </div>
          <div className="setting">
            <label htmlFor="export-model-tolerance-input">Tolerance:</label>
            <span className="exportmodel-tolerance">
              <input
                id="export-model-tolerance-input"
                ref={toleranceRef}
                type="text"
                inputMode="decimal"
                data-test="export-model-tolerance-input"
                value={tolerance}
                aria-invalid={!toleranceOk}
                onChange={(e) => setTolerance(e.target.value)}
              />
              {length.word()}
            </span>
            {!toleranceOk && <small role="alert">Between {length.fmt(STL_TOLERANCE_MIN_MM, 4)} and {length.fmt(STL_TOLERANCE_MAX_MM, 1)}.</small>}
          </div>
          <div className="modalfoot">
            <button className="primary" data-test="export-model-tolerance-ok" disabled={!toleranceOk} onClick={next}>
              OK
            </button>
            <button data-test="export-model-tolerance-cancel" onClick={back}>
              Cancel
            </button>
          </div>
        </div>
      </div>
    )

  const working = step === 'working'
  return (
    <div className="modalback" onClick={working ? undefined : close}>
      <div className="modal exportmodel" data-test="export-model-dialog" role="dialog" aria-labelledby="export-model-title" onClick={(e) => e.stopPropagation()}>
        <div className="modalhead">
          <h2 id="export-model-title">Export Model</h2>
          <button className="x" data-test="export-model-close" disabled={working} onClick={close} aria-label="Cancel">
            ×
          </button>
        </div>
        <div className="setting">
          <label htmlFor="export-model-name">File name:</label>
          <input
            id="export-model-name"
            ref={nameRef}
            type="text"
            data-test="export-model-name"
            value={name}
            disabled={working}
            aria-invalid={!nameOk}
            spellCheck={false}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div className="setting">
          <label htmlFor="export-model-type">Save as type:</label>
          <select
            id="export-model-type"
            data-test="export-model-type"
            value={format}
            disabled={working}
            onChange={(e) => {
              const to = e.target.value as ModelExportFormat
              setFormat(to)
              setName((n) => modelExportName(n.trim() || stem(), to))
            }}
          >
            {MODEL_EXPORT_KINDS.map((k) => (
              <option key={k.id} value={k.id}>
                {k.label}
              </option>
            ))}
          </select>
          <small data-test="export-model-holds">{kind.holds} The scan’s mesh is not written here: that is Export Scan Data.</small>
        </div>
        <label className="checkrow settings-check">
          <input type="checkbox" data-test="export-model-map" checked={mapZToY} disabled={working} onChange={(e) => setMapZToY(e.target.checked)} />
          Map Z to Y Axis
        </label>
        <div className="modalfoot">
          {working && <span className="dim" role="status" data-test="export-model-working">Exporting {kind.id.startsWith('step') ? 'STEP' : kind.extension.toUpperCase()} model …</span>}
          <button className="primary" data-test="export-model-save" disabled={working || !nameOk} onClick={next}>
            Save
          </button>
          <button data-test="export-model-cancel" disabled={working} onClick={close}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}
