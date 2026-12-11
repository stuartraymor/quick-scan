// SPDX-License-Identifier: AGPL-3.0-only
// Whether there is unsaved work, and a checkpoint of it kept in this browser
// (persistence/recoveryStorage.ts) for a page closed or crashed before Save Project.
// Only the fields a project saves are watched: picking, progress and
// pointer motion must not serialise a large measurement set. A draft with
// work in it is not in a project, but it still earns the leave-page
// warning. A checkpoint comes back packed into a project file and opened
// the way any project is.
// From 1.3.74 a session saved has no checkpoint: this page's is let go of
// once what is on screen is what was saved (the file has it all), and the
// one a restore came from once the restore went through — before, both
// were offered again on the next start, saved work and restored alike.

import { useEffect, useRef, useState } from 'react'
import { useStore } from '../state/store'
import { flatDraftHolds, useFlat } from '../state/flatStore'
import { dimHolds } from '../state/historyStore'
import { useDeviation } from '../state/deviationStore'
import { useThickness } from '../state/thicknessStore'
import { projectSections } from './projectSections'
import { elementDraftHolds } from './openWork'
import { watchUnsaved } from './project'
import { useShell } from '../state/shellStore'
import { ProjectClient } from '../core/project/projectClient'
import { RecoveryStorage, type CheckpointInfo } from './persistence/recoveryStorage'
import { ProjectSnapshotCache, type ProjectSnapshot } from './persistence/snapshot'

type Snapshot = ProjectSnapshot
export interface RecoveryStatus {
  dirty: boolean
  /** Not dirty only because the session was downloaded as it stands (1.3.95). */
  downloaded?: boolean
  status: string
  available: CheckpointInfo[]
  working: boolean
  restore: (id: string) => Promise<void>
  discard: (id: string) => Promise<void>
}

/** Unfinished work in an editor — what a leave-page warning is for. A kind
 *  merely in hand, its box empty (what Create leaves behind for the next
 *  one), is not work and does not count. */
function hasDraft() {
  const s = useStore.getState(), f = useFlat.getState()
  return !!(elementDraftHolds(s.draft) || dimHolds(s.dimDraft) || s.alignDraft || s.sectionDraft || flatDraftHolds(f.draft) || dimHolds(f.dimDraft)) ||
    projectSections().some((p) => p.hasDraft?.())
}

/** What the checkpoint pass does with this page's slot: nothing (it holds
 *  this already, or there is nothing to keep), write it, or let it go —
 *  what is on screen is what was saved, so the project file has it all. */
export function checkpointStep(o: { signature: string; saved: string | null; written: string; held: boolean; hadContent: boolean }): 'none' | 'write' | 'clear' {
  if (o.signature === o.saved) return o.held ? 'clear' : 'none'
  if (o.signature === o.written || !o.hadContent) return 'none'
  return 'write'
}

export function useRecovery(capture: () => Snapshot, blocked: () => boolean, open: (file: File) => Promise<boolean | void>) {
  const callbacks = useRef({ capture, blocked, open })
  callbacks.current = { capture, blocked, open }
  const [cache] = useState(() => new ProjectSnapshotCache(() => callbacks.current.capture()))
  const saved = useRef<string | null>(null)
  // The session as last downloaded (browser Save, 1.3.95): no prompt to save
  // it, but not saved, so its checkpoint is kept.
  const downloaded = useRef<string | null>(null)
  const hadContent = useRef(false)
  const refresh = useRef(() => {})
  const clearSlot = useRef(() => {})
  const storage = useRef<RecoveryStorage | null>(null)
  const [state, setState] = useState({ dirty: false, downloaded: false, status: '', available: [] as CheckpointInfo[], working: false })
  const update = (patch: Partial<typeof state>) => setState((s) =>
    (Object.keys(patch) as (keyof typeof state)[]).every((key) => s[key] === patch[key]) ? s : { ...s, ...patch })

  useEffect(() => {
    const db = new RecoveryStorage()
    storage.current = db
    const release = db.hold()
    let disposed = false, writing = false, pending = true
    let checkpointKey = '', slotHeld = false, timer: ReturnType<typeof setTimeout> | undefined
    cache.invalidate()
    saved.current ??= cache.inspect().signature
    const reportError = (error: unknown) => {
      if (!disposed) update({ status: `Local recovery unavailable: ${error instanceof Error ? error.message : String(error)}. Use Save Project.` })
    }
    void db.left().then((available) => { if (!disposed) update({ available }) }, reportError)

    // What was last found, for a question asked while the session is busy.
    let dirty = false
    const inspect = () => {
      if (disposed || callbacks.current.blocked()) return null
      const current = cache.inspect()
      const { signature } = current
      hadContent.current ||= current.hasContent
      const unsaved = hadContent.current && signature !== saved.current
      const handedOut = unsaved && signature === downloaded.current
      dirty = (unsaved && !handedOut) || hasDraft()
      update({ dirty, downloaded: handedOut && !dirty })
      return current
    }
    // The same flag for the session's readout (session.state's
    // project.unsaved), found as it is asked for rather than when the
    // throttled look next comes round.
    const unwatchUnsaved = watchUnsaved(() => {
      try {
        inspect()
      } catch (error) {
        reportError(error)
      }
      return dirty
    })
    const checkpoint = async () => {
      if (!pending || writing || disposed) return
      try {
        const current = inspect()
        if (!current) return
        pending = false
        // Deleting the last piece of work is a change worth saving too.
        const step = checkpointStep({ signature: current.signature, saved: saved.current, written: checkpointKey, held: slotHeld, hadContent: hadContent.current })
        if (step === 'clear') {
          writing = true
          await db.remove(db.id)
          slotHeld = false
          checkpointKey = ''
          if (!disposed) update({ status: 'Saved — no local checkpoint needed' })
          return
        }
        if (step === 'none') return
        const snapshot = cache.forWrite()
        writing = true
        update({ status: 'Saving local checkpoint…' })
        try { await db.write(snapshot.manifest, snapshot.members) }
        finally { cache.release(snapshot) }
        checkpointKey = current.signature
        slotHeld = true
        if (!disposed) update({ status: 'Local checkpoint saved' })
      } catch (error) { reportError(error) }
      finally { writing = false }
    }
    const scheduleInspect = () => {
      // Throttle rather than debounce: continuous edits still get checkpoints.
      if (timer === undefined) timer = setTimeout(() => {
        timer = undefined
        try { inspect() } catch (error) { reportError(error) }
      }, 300)
    }
    const changed = () => {
      cache.invalidate()
      pending = true
      scheduleInspect()
    }
    // A save or a restore looks again whether the slot is still wanted; one
    // that lands while a checkpoint is being written is looked at after it.
    refresh.current = () => { pending = true; scheduleInspect() }
    // Let this page's slot go at once — a save then a quit must not leave it
    // for the next start to offer. A write still landing is caught by the
    // next pass, which finds the slot held and what is on screen saved.
    clearSlot.current = () => {
      if (!slotHeld) return
      slotHeld = false
      checkpointKey = ''
      db.remove(db.id).then(() => { if (!disposed) update({ status: 'Saved — no local checkpoint needed' }) }, reportError)
    }
    // Zustand stores use immutable updates; watch only project fields. Picking,
    // progress and pointer motion must not serialize a large measurement set.
    const watch = <T extends object>(store: { subscribe: (fn: (s: T, prev: T) => void) => () => void }, keys: (keyof T)[], notify = changed) =>
      store.subscribe((s, prev) => { if (keys.some((k) => s[k] !== prev[k])) notify() })
    const unsub = [
      watch(useStore, ['projectName', 'fileName', 'busy', 'appliedAlignment', 'elements', 'dimensions', 'nextId', 'nextNumber', 'nextOfKind', 'nextDimensionId', 'nextOfDimGroup', 'settings', 'selectMode', 'showLabels', 'showBackfaces', 'scanHidden', 'elementsHidden', 'scanTint', 'scanHiddenTriangles', 'referenceRegions', 'sections', 'nextSectionNumber']),
      watch(useFlat, ['imageName', 'imageVersion', 'pxPerMm', 'calSource', 'splitAxes', 'edgeSensitivity', 'showEdges', 'snapToEdge', 'showGrid', 'elements', 'nextId', 'nameCounts', 'dimensions', 'nextDimId', 'dimCounts', 'datum', 'counts', 'nextCountId', 'notes', 'nextNoteId', 'turns', 'mirror', 'subject', 'sheets']),
      watch(useDeviation, ['source', 'nominalName', 'align', 'globalAlign', 'pairs', 'localMaxDistance', 'targetId', 'targetSide', 'targetFacingDeg', 'mapFacingDeg', 'targetScope', 'scopeVersion', 'showElement', 'range', 'rangeAuto', 'maxDistance', 'maxDistanceAuto', 'bands', 'tolerance', 'showHistogram', 'showNominal', 'showScan', 'showMap', 'split', 'mapOn', 'nominalSeeThrough', 'nominalMesh', 'nominalBackfaces', 'animScale', 'animScaleAuto', 'probes', 'nextProbeId']),
      watch(useThickness, ['status', 'method', 'maxThickness', 'maxThicknessAuto', 'coneRays', 'coneAngleDeg', 'normalDeviationDeg', 'low', 'high', 'scaleAuto', 'bands', 'limit', 'showHistogram', 'probes', 'nextProbeId']),
      watch(useShell, ['workspace']),
      // Drafts need a leave-page warning, but aren't in the project format.
      watch(useStore, ['draft', 'dimDraft', 'alignDraft', 'sectionDraft'], scheduleInspect),
      watch(useFlat, ['draft', 'dimDraft'], scheduleInspect),
      // What the sections save, and their drafts.
      ...projectSections().flatMap((p) => (p.watch ? [p.watch(changed, scheduleInspect)] : [])),
    ]
    const interval = setInterval(() => { void checkpoint() }, 2000)
    const visibility = () => { if (document.visibilityState === 'hidden') void checkpoint() }
    const beforeUnload = (event: BeforeUnloadEvent) => {
      // Inspect synchronously so a change immediately before closing is covered.
      const current = cache.inspect()
      hadContent.current ||= current.hasContent
      if (hasDraft() || (hadContent.current && current.signature !== saved.current && current.signature !== downloaded.current)) {
        event.preventDefault()
        event.returnValue = ''
      }
    }
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('beforeunload', beforeUnload)
    return () => {
      disposed = true
      unwatchUnsaved()
      clearTimeout(timer)
      clearInterval(interval)
      unsub.forEach((fn) => fn())
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('beforeunload', beforeUnload)
      refresh.current = () => {}
      clearSlot.current = () => {}
      storage.current = null
      release()
      db.close()
    }
  }, [cache])

  const markSaved = (snapshot: Snapshot) => {
    saved.current = cache.key(snapshot)
    // A confirmed write supersedes the previous browser download. Returning
    // to its contents is now an edit relative to the file on disk.
    downloaded.current = null
    // Nothing changed while it was written: the file holds what the slot does.
    if (cache.inspect().signature === saved.current) clearSlot.current()
    refresh.current()
  }
  const markDownloaded = (snapshot: Snapshot) => {
    downloaded.current = cache.key(snapshot)
    refresh.current()
  }
  const restored = () => { saved.current = null; downloaded.current = null; update({ available: [] }); refresh.current() }
  const restore = async (id: string) => {
    if (!storage.current || callbacks.current.blocked()) return
    update({ working: true })
    let worker: ProjectClient | null = null
    try {
      const { manifest, members } = await storage.current.read(id)
      worker = new ProjectClient()
      const bytes = await worker.pack(manifest, members)
      const opened = await callbacks.current.open(new File([bytes as BlobPart], 'recovered.scanruler'))
      // Back on screen, and kept by this page's own checkpoint from here:
      // the one it came from is not offered again.
      if (opened === true && storage.current) {
        await storage.current.remove(id)
        update({ available: await storage.current.left() })
      }
    } catch (error) {
      update({ status: `Recovery failed: ${error instanceof Error ? error.message : String(error)}` })
    } finally { worker?.dispose(); update({ working: false }) }
  }
  const discard = async (id: string) => {
    if (!storage.current) return
    update({ working: true })
    try {
      await storage.current.remove(id)
      update({ available: await storage.current.left() })
    } catch (error) { update({ status: `Could not discard checkpoint: ${String(error)}` }) }
    finally { update({ working: false }) }
  }
  return { ...state, restore, discard, markSaved, markDownloaded, restored }
}
