// SPDX-License-Identifier: AGPL-3.0-only
import type { ElementKind } from '../core/types'
import { useShell } from '../state/shellStore'
import { useStore, type Draft } from '../state/store'

export function startConstruction(
  kind: ElementKind,
  method: string,
  options: { params?: number[]; choices?: Draft['sourceChoices']; note?: string } = {},
) {
  const store = useStore.getState()
  if (store.draft || store.busy) return
  const shell = useShell.getState()
  shell.setWorkspace('elements')
  shell.setExtractOpen(false)
  store.startDraft(kind)
  useStore.setState(s => s.draft ? { draft: { ...s.draft, constructPanel: true } } : {})
  store.setDraftMethod(method)
  if (options.params) {
    store.setDraftParams(options.params, options.note)
    useStore.setState(s => s.draft?.pickSource ? { draft: { ...s.draft, pickSource: false } } : {})
  }
  if (options.choices) {
    useStore.setState(s => s.draft ? { draft: { ...s.draft, sourceChoices: options.choices } } : {})
  }
  store.setStatus('')
}
