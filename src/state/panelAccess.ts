// SPDX-License-Identifier: AGPL-3.0-only
// One answer, for every row of the Objects and History panels, to "may this
// be done now?" — in place of a lock each panel and each plugin worked out
// for itself, which shut both panels whenever any tool was open.
//
// QUICKSURFACE never locks its panels for an open tool: inside one it greys
// Edit and Delete and leaves the rest (analysis/quick-scan-v1.3.17/native/
// NOTES.md). The same is held to here, by what an operation does rather than
// by which tool is open, so a tool added later is covered without a line of
// its own:
//
//   inspect    select, highlight, expand, read Properties — always.
//   display    show, hide, Hide All But This, colour, transparent, wireframe —
//              in any tool. Held only while the document itself is in flux.
//   annotate   rename, lock, copy a measured object: nothing an open tool is
//              built on moves — in any tool, once nothing is being computed.
//   structure  edit, delete, flip, roll back, start a feature from a row:
//              what an open tool stands on — refused while one is open, with
//              the tool named, and while anything is being computed.
//
// A refusal is a sentence for the operator, shown where the command is.
import { useEffect, useSyncExternalStore } from 'react'
import { create } from 'zustand'
import { useCommandActivity, watchSession, type Watchable } from '../commands/activity'
import { sessionBusy, sessionImporting } from '../commands/host'
import { useDeviation } from './deviationStore'
import { useFlat } from './flatStore'
import { useHistory } from './historyStore'
import { useInteractiveAlign } from './interactiveAlignStore'
import { useShell } from './shellStore'
import { useStore } from './store'

export type PanelOperation = 'inspect' | 'display' | 'annotate' | 'structure'

/** What a workspace adds to the answer, under its id. */
export interface PanelToolProvider {
  /** The tool it has open, as its title reads — "Extrude", "2D Sketch" — or
   *  null with none. Structure waits on it; display and renaming do not. */
  tool(): string | null
  /** What of its own has the document in flux — a history played back, say —
   *  in a few words, or null. Everything but inspecting waits on it. */
  hold?(): string | null
  /** The stores whose changes may change either answer. */
  stores?: readonly Watchable[]
}

const providers = new Map<string, PanelToolProvider>()

/** Take part in the panels' answer — see PanelToolProvider. Called from a
 *  plugin's install(); the returned function takes it out again. */
export function registerPanelTools(id: string, provider: PanelToolProvider): () => void {
  if (providers.has(id)) throw new Error(`Two panel tool providers share the id "${id}".`)
  providers.set(id, provider)
  return () => { if (providers.get(id) === provider) providers.delete(id) }
}

// A dialog that keeps its open state to itself — a parameter box put up by a
// ribbon key — names itself for as long as it is on screen (usePanelTool):
// no provider has to know of it.
const useOpenDialogs = create<{ titles: readonly string[] }>(() => ({ titles: [] }))

/** Name the tool this component is, for as long as it is mounted: the panels
 *  hold Edit and Delete for it by that name, and stay live otherwise. With
 *  `tool-backdrop` on its backdrop, this is all a new tool dialog needs. */
export function usePanelTool(title: string): void {
  useEffect(() => {
    useOpenDialogs.setState((s) => ({ titles: [...s.titles, title] }))
    return () => useOpenDialogs.setState((s) => {
      const at = s.titles.lastIndexOf(title)
      return at < 0 ? {} : { titles: s.titles.filter((_, i) => i !== at) }
    })
  }, [title])
}

const asked = <K extends 'tool' | 'hold'>(key: K): string | null => {
  for (const provider of providers.values()) {
    try {
      const answer = provider[key]?.()
      if (answer) return answer
    } catch {
      // A provider that fails says nothing.
    }
  }
  return null
}

/** The app's own open tool, by its title. */
function coreTool(): string | null {
  const s = useStore.getState(), shell = useShell.getState()
  if (shell.extractOpen) return 'Extract Primitives'
  if (s.alignDraft) return 'Align by Coordinate System'
  if (useInteractiveAlign.getState().open) return 'Align Interactive'
  if (useDeviation.getState().picking) return 'By N points'
  if (s.sectionDraft) return 'Cross section'
  if (shell.multipleSectionsOpen) return 'Multiple sections'
  if (s.dimDraft) return 'Dimension'
  if (s.draft) return `the ${s.draft.kind} editor`
  const dialog = useOpenDialogs.getState().titles.at(-1)
  if (dialog) return dialog
  if (shell.editScanOpen) return shell.prepareStep !== null ? 'Prepare Scan' : 'Edit Scan'
  const f = useFlat.getState()
  if (f.draft || f.dimDraft || f.tool.kind !== 'none') return 'the open 2D tool'
  return null
}

/** The tool open now — the app's, else a workspace's — or null. */
export function panelTool(): string | null {
  return coreTool() ?? asked('tool') ?? useOpenDialogs.getState().titles.at(-1) ?? null
}

/** The dialogs that named themselves, for a test to set up and read. */
export const panelDialogs = useOpenDialogs

/** Why the document is in flux — being read, restored or run by a command —
 *  or null. Nothing but inspecting is done meanwhile. */
export function panelHold(): string | null {
  if (sessionImporting()) return 'a file is being read'
  if (useHistory.getState().restoring) return 'a step of the history is being restored'
  const running = useCommandActivity.getState().running
  if (running) return `${running.title} is running`
  const s = useStore.getState()
  if (s.busy) return s.statusText || 'it is working'
  return asked('hold')
}

// What is being worked on, without the running detail (a step, seconds so
// far): the sentence must read the same until the work changes.
const wait = (what: string) => `Wait a moment: ${what.replace(/:[\s\S]*$/, '').replace(/[.…]+$/, '')}.`

/** Why an operation of this kind cannot be done now, as a sentence — or null
 *  when it can. */
export function panelRefusal(operation: PanelOperation): string | null {
  if (operation === 'inspect') return null
  const hold = panelHold()
  if (hold) return wait(hold)
  if (operation === 'display') return null
  const busy = sessionBusy()
  if (busy) return wait(busy)
  if (operation === 'annotate') return null
  const tool = panelTool()
  return tool ? `Finish or cancel ${tool} first.` : null
}

export const panelAllows = (operation: PanelOperation): boolean => panelRefusal(operation) === null

/** Do `job` if the operation is allowed; otherwise say why in the status
 *  line and do nothing. True when it ran. */
export function panelDo(operation: PanelOperation, job: () => void): boolean {
  const refusal = panelRefusal(operation)
  if (refusal) {
    useStore.getState().setStatus(refusal)
    return false
  }
  job()
  return true
}

export interface PanelAccess {
  /** Null when allowed, else the sentence to show. */
  display: string | null
  annotate: string | null
  structure: string | null
  /** The open tool's title, or null. */
  tool: string | null
}

const SEPARATOR = '\u0001'
const snapshot = (): string => [panelRefusal('display'), panelRefusal('annotate'), panelRefusal('structure'), panelTool()].map((v) => v ?? '').join(SEPARATOR)
const subscribe = (changed: () => void) => watchSession(changed, [
  useStore, useShell, useHistory, useCommandActivity, useDeviation, useFlat, useInteractiveAlign, useOpenDialogs,
  ...[...providers.values()].flatMap((p) => [...(p.stores ?? [])]),
])

/** The panels' answer, live: re-rendered as tools open and work starts. */
export function usePanelAccess(): PanelAccess {
  const [display, annotate, structure, tool] = useSyncExternalStore(subscribe, snapshot, snapshot).split(SEPARATOR).map((v) => v || null)
  return { display, annotate, structure, tool }
}

/** True, with the reason put in the status line, when the operation is
 *  refused now — for a click or a key that asked for it. */
export function panelRefuses(operation: PanelOperation): boolean {
  const refusal = panelRefusal(operation)
  if (refusal) useStore.getState().setStatus(refusal)
  return refusal !== null
}
