// SPDX-License-Identifier: AGPL-3.0-only
// Work open in an editor when the project is saved. A project file holds what
// is finished — an element made, a section put down — and a box left open
// with a plane or a section in it went unsaved without a word (the user's
// report, 1.3.70: planes "don't show up after I save"). Save now names what
// is open and offers to finish it as its OK key does first. A plugin's
// sketch, extrude or revolve is saved as it stands and never asked about
// (see the Reverse section's collect); what a plugin cannot save as it
// stands it lists through ProjectSection.openWork.

import { elementKindInfo } from '../core/elements/kinds'
import { draftHolds, sectionDraftReady, useStore, type Draft } from '../state/store'
import { evalConstructDraft, freshDraft } from '../state/elementModel'
import { dimensionRefsOf } from '../state/sectionModel'
import { flatDraftHolds, useFlat } from '../state/flatStore'
import { dimHolds } from '../state/historyStore'
import { projectSections, type OpenWork } from './projectSections'

/** How the app's own boxes are finished — their OK keys' handlers. */
export interface CoreFinishers {
  confirmDraft(): number | null
  confirmSection(): void
}

/** Whether an element's box holds work: picks, a marking, a reference or
 *  an edit (draftHolds) — or numbers typed in, which draftHolds leaves out
 *  (a plane typed in at an offset): the box differs from the one Create
 *  leaves in hand for the next element, made the way commitDraft makes it. */
export function elementDraftHolds(d: Draft | null): boolean {
  if (!d) return false
  if (draftHolds(d)) return true
  const s = useStore.getState()
  const fresh = evalConstructDraft({ ...freshDraft(d.kind, d.method, d.settings), constructPanel: d.constructPanel, sourceChoices: d.sourceChoices }, dimensionRefsOf(s.elements, s.sections), s.modelSize)
  return d.params.length !== fresh.params.length || d.params.some((v, i) => Math.abs(v - fresh.params[i]) > 1e-12)
}

/** Everything open that a save would leave out, the app's boxes first. */
export function openWorkOf(finish?: CoreFinishers): OpenWork[] {
  const s = useStore.getState()
  const f = useFlat.getState()
  const open: OpenWork[] = []
  if (s.draft && elementDraftHolds(s.draft)) {
    const noun = elementKindInfo(s.draft.kind).noun
    open.push({ name: s.draft.editId !== undefined ? `the edit of ${s.elements.find((e) => e.id === s.draft!.editId)?.name ?? `a ${noun}`}` : `the new ${noun}`, ...(finish ? { finish: () => finish.confirmDraft() !== null } : {}) })
  }
  if (s.sectionDraft) {
    open.push({
      name: s.sectionDraft.editId !== undefined ? 'the section being edited' : 'the new section',
      ...(finish && sectionDraftReady(s.sectionDraft) ? { finish: () => { finish.confirmSection(); return useStore.getState().sectionDraft === null } } : {}),
    })
  }
  if (dimHolds(s.dimDraft)) open.push({ name: 'the dimension being placed' })
  if (s.alignDraft) open.push({ name: 'the alignment in progress' })
  if (flatDraftHolds(f.draft)) open.push({ name: 'the 2D element being drawn' })
  if (dimHolds(f.dimDraft)) open.push({ name: 'the 2D dimension being placed' })
  for (const section of projectSections()) open.push(...(section.openWork?.() ?? []))
  return open
}

/** The question Save asks with work open. */
export function openWorkQuestion(open: readonly OpenWork[]): string {
  const finishing = open.filter((w) => w.finish)
  const lines = open.map((w) => `•  ${w.name}${w.finish ? '' : ' (finish or cancel it yourself — it cannot be finished from here)'}`)
  return [
    `Not finished yet, so not in the project file:`,
    ...lines,
    '',
    finishing.length > 0
      ? `OK finishes ${finishing.length === 1 ? 'it as its OK key does' : 'them as their OK keys do'} and saves${finishing.length < open.length ? ' the rest without what cannot be finished' : ''}. Cancel goes back without saving.`
      : 'OK saves without it. Cancel goes back without saving.',
  ].join('\n')
}
