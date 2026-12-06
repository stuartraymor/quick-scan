// SPDX-License-Identifier: AGPL-3.0-only
// Machine status strip: ready-lamp, what the tool is doing right now, the
// running tally of what has been measured, and the imprint. Nothing that is a
// switch — the ways of looking at the part are on the view bar in the corner
// of the stage, and what is set once and left is in Settings; a strip that
// held both was a row of small print nobody could find anything in.

import { useEffect, useState } from 'react'
import { useStore } from '../state/store'
import { useCommandActivity } from '../commands/activity'
import { useAgentLink } from '../commands/agentLink'
import { schemeById } from '../viewer/navSchemes'
import { DIMENSION_TYPES } from '../core/dimensions'

export function StatusStrip() {
  const busy = useStore((s) => s.busy)
  const errorText = useStore((s) => s.errorText)
  const statusText = useStore((s) => s.statusText)
  const elements = useStore((s) => s.elements)
  const draft = useStore((s) => s.draft)
  const openImprint = useStore((s) => s.openImprint)
  // A command an agent is running: named here, for as long as it runs.
  const agent = useCommandActivity((s) => s.running)
  const agentConnected = useAgentLink((s) => s.status === 'connected')

  const fitting = draft?.status === 'fitting' || elements.some((e) => e.status === 'fitting')
  const lamp = errorText ? 'lamp err' : busy || fitting || agent ? 'lamp busy' : 'lamp'
  const state = errorText ? 'ERROR' : agent ? 'AGENT' : busy ? 'LOADING' : fitting ? 'FITTING' : 'READY'

  const done = elements.filter((e) => e.fit)
  // Dimensions and GD&T tolerances share a list; the tally counts them apart
  // (before 1.3.72 a tolerance counted as a dimension).
  const dimensions = useStore((s) => s.dimensions)
  // Anything not a dimension type is a tolerance; a type this build does not
  // know is counted, not thrown on.
  const tolerances = dimensions.filter((d) => !DIMENSION_TYPES.some((t) => t.id === d.type)).length
  const navHint = schemeById(useStore((s) => s.navScheme)).hint
  // QUICKSURFACE-style command help: while the pointer is over a ribbon or
  // menu command, the status line reads that command's description.
  const [commandHelp, setCommandHelp] = useState<string | null>(null)
  useEffect(() => {
    const over = (e: MouseEvent) => {
      const el = (e.target as Element | null)?.closest?.('.desktop-ribbon [title], .ribbon-menu [title], .appmenu [title]')
      setCommandHelp(el?.getAttribute('title') || null)
    }
    document.addEventListener('mouseover', over)
    return () => document.removeEventListener('mouseover', over)
  }, [])

  return (
    <footer className="strip">
      <div>
        <span className={lamp} /> {state}
      </div>
      {elements.length > 0 && (
        <div>
          ELEMENTS <b>{done.length}</b>
          {done.length !== elements.length && ` of ${elements.length}`} · DIM{' '}
          <b data-test="tally-dimensions">{dimensions.length - tolerances}</b>
          {tolerances > 0 && (
            <>
              {' '}· GD&amp;T <b data-test="tally-tolerances">{tolerances}</b>
            </>
          )}
        </div>
      )}
      <div className="msg grow">
        {errorText ? (
          <span className="warn">⚠ {errorText}</span>
        ) : agent ? (
          <span data-test="agent-running">
            <b>{agent.title}</b> <code>{agent.name}</code>
            {statusText ? ` — ${statusText}` : ''}
          </span>
        ) : commandHelp ? (
          <span data-test="command-help">{commandHelp}</span>
        ) : (
          statusText
        )}
      </div>
      <div className="navhint" data-test="nav-hint" title="Mouse controls — change them in Settings">
        {navHint}
      </div>
      <button
        className="stripimprint"
        onClick={() => openImprint(true)}
        title="Impressum & Datenschutzerklärung"
      >
        § <span className="btxt">IMPRINT</span>
      </button>
      <a href="https://www.cnckitchen.com" target="_blank" rel="noreferrer" data-test="local-note">
        {agentConnected ? (
          <>
            AGENT CONNECTED<span className="ltxt"> · WHAT IT READS GOES TO ITS AI MODEL</span>
          </>
        ) : (
          <>
            LOCAL ONLY<span className="ltxt"> · FILES NEVER LEAVE YOUR BROWSER</span>
          </>
        )}
      </a>
    </footer>
  )
}
