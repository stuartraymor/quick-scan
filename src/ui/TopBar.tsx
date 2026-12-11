// SPDX-License-Identifier: AGPL-3.0-only
// Instrument chassis header: identity on the left, the workspace selector next
// to it, the project's name and the loaded part alongside. Models are opened from the
// workspace itself, not from here — a single "open" in a bar shared by two
// workspaces cannot say which model it means. What the bar does open is a
// project, which says for itself what it holds; a plain scan or image dropped
// on the same button goes where it would have gone from its workspace.

import { NATIVE_TIPS } from './nativeTips'
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { useStore } from '../state/store'
import { useFlat } from '../state/flatStore'
import { usePrefs } from '../state/prefsStore'
import { useAgentConnectionHint } from '../commands/agentSetup'
import { useDeviation } from '../state/deviationStore'
import { useShell, type Workspace } from '../state/shellStore'
import { plugins } from '../plugins/registry'
import { UndoRedo } from './UndoRedo'
import { useAgentLink } from '../commands/agentLink'
import { Icon, type IconName } from './icons'
import { CAD_IMPORT_ACCEPT, IMAGE_ACCEPT, SCAN_ACCEPT, isIgesFile, isImageFile, isModelFile, isTextureFile } from '../core/formats'
import { bundleFiles } from '../app/scanFiles'
import { PROJECT_EXTENSION, projectStem } from '../core/project/manifest'
import { useDocument } from '../state/documentStore'
import { isProjectFile } from '../app/useProject'
import { foreignProjectAccept } from '../app/projectReaders'
import { APP_VERSION } from '../version'
import { AppMenu, filesBridge, OPEN_FILE_EVENT, readDesktopFile, type DesktopFile } from './AppMenu'
import { SaveWarning } from './SaveWarning'
import type { MeshFormat } from '../core/exportMesh'
import type { StepStyle } from '../core/exportStep'
import type { CloudFormat } from '../core/exportPointCloud'
import type { RecoveryStatus } from '../app/useRecovery'

const GITHUB_URL = 'https://github.com/CNCKitchen/scanruler'

/** What the GitHub key links to: the whole app, or — with plugins in use,
 *  which are not published there — the app without them. */
const sourceTitle = () =>
  plugins().length > 0 ? 'Source code of the open-source core (AGPL-3.0-only) on GitHub' : 'Source code (AGPL-3.0-only) on GitHub'

const CORE_TABS: { id: Workspace; icon: IconName; label: string; title: string }[] = [
  { id: 'elements', icon: 'wsMeasure', label: '3D Measure', title: 'Fit spheres, cylinders and planes, and measure between them' },
  { id: 'deviation', icon: 'compare', label: 'Surface Deviation', title: 'Best-fit the scan to a nominal part and map the difference' },
  { id: 'thickness', icon: 'wsThickness', label: 'Wall Thickness', title: 'Map the wall thickness of the part itself — no reference needed' },
  { id: 'flat', icon: 'wsFlat', label: '2D Measure', title: 'Measure a flatbed scan the way a measuring microscope would' },
]

/** The app's tabs, then those of the plugins in use, in their order. */
const workspaceTabs = () => [
  ...CORE_TABS,
  ...plugins()
    .flatMap((p) => (p.workspace ? [p.workspace] : []))
    .sort((a, b) => a.order - b.order),
]

/** The page's own title, while no project is named. */
const APP_TITLE = `Quick Scan v${APP_VERSION}`

/** The project's name, typed in place — what Save Project saves it under,
 *  every export is named on and the browser tab reads. Unnamed, those go by
 *  the project file it was opened from or saved to, else the scan's name,
 *  or the image's. Enter or leaving the field takes what was typed; Escape
 *  puts it back. */
function ProjectName() {
  const name = useStore((s) => s.projectName)
  const fileName = useStore((s) => s.fileName)
  const imageName = useFlat((s) => s.imageName)
  /** The text while it is being typed, or null. */
  const [typed, setTyped] = useState<string | null>(null)
  const dropped = useRef(false)
  // A project opened from a file, or saved to one, goes by that file until
  // it is given a name of its own, as a document does in QUICKSURFACE's title
  // bar. Before 1.3.72 it read "Untitled project" while Save wrote to the file.
  const documentFile = useDocument((s) => s.name)
  const fileStem = documentFile ? documentFile.replace(/\.[^.]+$/, '') : null
  const known = name ?? fileStem
  useEffect(() => {
    document.title = known ? `${known} — Quick Scan v${APP_VERSION}` : APP_TITLE
  }, [known])
  const shown = typed ?? name ?? ''
  const fallback = projectStem(null, fileName, imageName)
  const placeholder = fileStem ?? 'Untitled project'
  return (
    <input
      className="projectname"
      data-test="project-name"
      aria-label="Project name"
      spellCheck={false}
      value={shown}
      placeholder={placeholder}
      size={Math.max(14, Math.min(32, (shown || placeholder).length + 1))}
      title={`The project's name — what Save Project saves it under and every export is named on.${name ? '' : documentFile ? ` Its file: ${documentFile}. Unnamed, they go by the file: “${fileStem}”.` : ` Unnamed, they go by ${fallback === 'project' ? 'the scan or the image it holds' : `“${fallback}”`}.`}`}
      onFocus={() => setTyped(name ?? '')}
      onChange={(e) => setTyped(e.target.value)}
      onBlur={() => {
        if (!dropped.current && typed !== null) useStore.getState().setProjectName(typed)
        dropped.current = false
        setTyped(null)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        else if (e.key === 'Escape') {
          // The field takes the key: the name goes back, and nothing else
          // the key would close is closed.
          e.preventDefault()
          dropped.current = true
          e.currentTarget.blur()
        }
      }}
    />
  )
}

/** How many of its folds the bar takes — see the top bar in styles.css —
 *  when everything spelled out does not fit its row. */
const FOLDS = 5

/** Folds the bar just as far as its row needs, and marks the ends with keys
 *  scrolled out of sight ('start', 'end' or both) for the fade that says
 *  there is more that way. Measured rather than set by window width, since
 *  what the bar holds varies: the plugins' tabs, a part chip, the agent chip.
 *  It measures with nothing squeezed (see .top.measuring), so the words go
 *  before the part's name is cut to an ellipsis. Written to
 *  the bar directly, so a fit costs no render; it runs after every render of
 *  the bar — a chip coming or going changes the row and not the bar — and
 *  whenever the bar's own width changes. */
function useFit(ref: RefObject<HTMLElement | null>) {
  const fit = useRef(() => {})
  fit.current = () => {
    const el = ref.current
    if (!el) return
    el.classList.add('measuring')
    for (let fold = 0; ; fold++) {
      el.dataset.fold = Array.from({ length: fold }, (_, i) => i + 1).join(' ')
      if (fold === FOLDS || el.scrollWidth <= el.clientWidth) break
    }
    el.classList.remove('measuring')
    markEnds(el)
  }
  useLayoutEffect(() => fit.current())
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const onScroll = () => markEnds(el)
    el.addEventListener('scroll', onScroll, { passive: true })
    // The web fonts arriving widen every word.
    document.fonts?.ready.then(() => fit.current())
    if (typeof ResizeObserver === 'undefined') return () => el.removeEventListener('scroll', onScroll)
    const observer = new ResizeObserver(() => fit.current())
    observer.observe(el)
    return () => {
      observer.disconnect()
      el.removeEventListener('scroll', onScroll)
    }
  }, [ref])
}

function markEnds(el: HTMLElement) {
  const over = el.scrollWidth - el.clientWidth
  const ends = [el.scrollLeft > 1 && 'start', el.scrollLeft < over - 1 && 'end'].filter(Boolean).join(' ')
  if (ends) el.dataset.hidden = ends
  else delete el.dataset.hidden
}

export function TopBar({
  onNewProject,
  onSaveProject,
  onSaveProjectAs,
  onOpenProject,
  onOpenScan,
  onOpenImage,
  onExportModel,
  onExportMesh,
  onExportElements,
  onExportCloud,
  onImportCadFile,
  savable,
  recovery,
}: {
  onNewProject: () => void
  onSaveProject: () => void
  onSaveProjectAs: () => void
  onOpenProject: (file: File) => void
  onOpenScan: (file: File) => void
  onOpenImage: (file: File) => void
  onExportModel: () => void
  onExportMesh: (format: MeshFormat) => void
  /** The fitted elements as STEP, in the form given. */
  onExportElements: (style: StepStyle) => void
  /** The scan as a point cloud, in the format given. */
  onExportCloud: (format: CloudFormat) => void
  /** A STEP or IGES file picked with Import CAD — imported as CAD bodies, not as a scan. */
  onImportCadFile?: (file: File) => void
  savable: boolean
  recovery: RecoveryStatus
}) {
  const fileName = useStore((s) => s.fileName)
  const triangleCount = useStore((s) => s.triangleCount)
  const vertexCount = useStore((s) => s.vertexCount)
  const busy = useStore((s) => s.busy)
  const ribbonTab = useShell((s) => s.ribbonTab)
  const setRibbonTab = useShell((s) => s.setRibbonTab)
  const picking = useDeviation((s) => s.picking)
  const openSettings = usePrefs((s) => s.openSettings)
  const agentLink = usePrefs((s) => s.agentLink)
  const agent = useAgentLink()
  const agentHint = useAgentConnectionHint()
  const openRef = useRef<HTMLInputElement>(null)
  const scanRef = useRef<HTMLInputElement>(null)
  const cadRef = useRef<HTMLInputElement>(null)
  const appMenuOpen = useShell((s) => s.appMenuOpen)
  const setAppMenuOpen = useShell((s) => s.setAppMenuOpen)
  const barRef = useRef<HTMLElement>(null)
  useFit(barRef)

  // A recent file opened from the start card comes through here, as the
  // app menu's do.
  useEffect(() => {
    const open = (e: Event) => {
      const opened = (e as CustomEvent<DesktopFile | File>).detail
      if (opened instanceof File) return onLoadRef.current(opened, true)
      return onLoadRef.current(opened.file, true, opened.asCad)
    }
    window.addEventListener(OPEN_FILE_EVENT, open)
    const files = filesBridge()
    let opening = Promise.resolve()
    const unsubscribe = files?.onAssociatedProject?.(path => {
      opening = opening.then(async () => {
        const opened = await readDesktopFile(files, path)
        await onLoadRef.current(opened.file, true, opened.asCad)
      }).catch(error => useStore.getState().setError(error instanceof Error ? error.message : String(error)))
    })
    return () => { unsubscribe?.(); window.removeEventListener(OPEN_FILE_EVENT, open) }
  }, [])
  const onLoad = (file: File | undefined, fromRecent = false, asCad = false) => {
    // Allow re-picking the same file.
    for (const ref of [openRef, scanRef, cadRef]) if (ref.current) ref.current.value = ''
    if (file) {
      // The desktop app keeps the list of recent documents; a file opened from
      // that list is already on it.
      if (!fromRecent) void filesBridge()?.remember(file, asCad)
      if (asCad && onImportCadFile) return onImportCadFile(file)
      if (isProjectFile(file.name)) return onOpenProject(file)
      else if (isImageFile(file.name)) {
        onOpenImage(file)
      } else if (isModelFile(file.name)) onOpenScan(file)
      else if (isIgesFile(file.name) && onImportCadFile) onImportCadFile(file)
      else
        useStore
          .getState()
          .setError(
            isTextureFile(file.name)
              ? `${file.name} is part of a textured scan — open it together with its OBJ (select the OBJ, the .mtl and the image at once).`
              : `Unsupported file type — use a .${PROJECT_EXTENSION} project, STL, PLY, OBJ, 3MF, STEP, IGES, ASC, XYZ, PNG or JPEG.`,
          )
    }
  }
  const onLoadRef = useRef(onLoad)
  onLoadRef.current = onLoad

  return (
    <>
    <SaveWarning dirty={recovery.dirty} />
    <header className="top" ref={barRef}>
      <button className={appMenuOpen ? 'brandbtn on' : 'brandbtn'} data-test="app-menu-button" data-app-menu-button aria-haspopup="dialog" aria-expanded={appMenuOpen} title="Quick Scan menu — new, open, import, save, export and recent documents" onClick={() => setAppMenuOpen(!appMenuOpen)}>
        <img className="brandmark" src="/quick-scan-mark.svg" alt="" />
        <span aria-hidden className="brandcaret">▾</span>
      </button>
      {/* The version rides in the caption, and in the tooltip for the narrow
          layouts that drop the caption: a bug report needs the number, and
          the imprint carries it too. */}
      <div className="brand" title={`Quick Scan v${APP_VERSION}`}>
        <b>Quick Scan <small className="quick-scan-version">v{APP_VERSION}</small></b>
        <span>
          Reverse engineering ·{' '}
          <i className="ver" data-test="app-version">
            v{APP_VERSION}
          </i>
        </span>
      </div>
      {/* Both workspaces share the loaded scan, the scene and the camera, so
          switching is free and neither side loses what it had. */}
      <ProjectName />
      {fileName && (
        <div className="partchip file-info" title={fileName}>
          <b>{fileName}</b>
          <span>
            {triangleCount ? `${triangleCount.toLocaleString('en-US')} triangles · ${vertexCount.toLocaleString('en-US')} vertices` : `${vertexCount.toLocaleString('en-US')} points`}
          </span>
        </div>
      )}
      <div className="grow" />
      {/* While the agent connection is on, where it stands — and the way to
          its settings. */}
      {agentLink && (
        <button
          className={`agentchip ${agent.status}`}
          data-test="agent-chip"
          title={`${agentHint} Settings → Agents.`}
          onClick={() => openSettings(true)}
        >
          <span className="agentlamp" />
          <span className="btxt">
            Agent: {agent.status === 'connected' ? 'connected' : agent.status === 'refused' ? 'check pairing' : agentHint.includes("isn't running") ? 'restart AI app' : 'listening'}
          </span>
        </button>
      )}
      <span className="project-save-status" data-test="project-save-status"
        title={`${recovery.status || 'Checkpoints are stored only in this browser.'} Checkpoints and project files include an open sketch, extrude or revolve as it stands; Save asks to finish any other box left open. Save writes a portable project file.`}>
        {recovery.dirty ? 'Unsaved changes' : recovery.downloaded ? 'Downloaded, not confirmed saved' : 'No unsaved changes'}
        {recovery.status && <small role="status">{recovery.status}</small>}
      </span>
      <UndoRedo />
      <input
        ref={openRef}
        type="file"
        accept={`.${PROJECT_EXTENSION},${foreignProjectAccept()},${SCAN_ACCEPT},.iges,.igs,${IMAGE_ACCEPT}`}
        multiple
        hidden
        data-test="project-input"
        onChange={(e) => onLoad(bundleFiles(Array.from(e.target.files ?? [])) ?? undefined)}
      />
      <input ref={scanRef} type="file" accept={SCAN_ACCEPT} multiple hidden data-test="import-scan-input" onChange={(e) => onLoad(bundleFiles(Array.from(e.target.files ?? [])) ?? undefined)} />
      <input ref={cadRef} type="file" accept={CAD_IMPORT_ACCEPT} hidden data-test="import-cad-input" onChange={(e) => onLoad(e.target.files?.[0], false, true)} />
      <button
        className="ghost withicon"
        data-test="new-project"
        onClick={onNewProject}
        disabled={busy}
        title="Start a new project: the scan, the reference and the image closed, every measurement and every workspace's work let go, the name taken off — after asking, when there are changes not saved"
      >
        <Icon name="newProject" size={16} />
        <span className="btxt">New<span className="ptxt"> Project</span></span>
      </button>
      <button
        className="ghost withicon"
        data-test="save-project"
        onClick={onSaveProject}
        disabled={busy || !savable}
        title={NATIVE_TIPS.Save}
      >
        <Icon name="save" size={16} />
        <span className="btxt">Save<span className="ptxt"> Project</span></span>
      </button>
      <button
        className="ghost withicon"
        data-test="save-project-as"
        onClick={onSaveProjectAs}
        disabled={busy || !savable}
        title={NATIVE_TIPS['Save As ...']}
      >
        <Icon name="saveAs" size={16} />
        <span className="btxt">Save as</span>
      </button>
      <button
        className="ghost withicon"
        data-test="load-project"
        onClick={() => openRef.current?.click()}
        disabled={busy}
        title={`Open a .${PROJECT_EXTENSION} project — or a plain scan or image to start fresh`}
      >
        <Icon name="load" size={16} />
        <span className="btxt">Load<span className="ptxt"> Project</span></span>
      </button>
      {/* What is set once and left — the chassis, the colour mode, the mouse
          controls, the line weights, the hints. Beside the project keys
          because it is about the instrument rather than about any workspace. */}
      <button
        className="ghost withicon"
        data-test="open-settings"
        onClick={() => openSettings(true)}
        title="Interface theme, colour mode, mouse controls, line widths and guided hints"
      >
        <Icon name="settings" size={16} />
        <span className="btxt"> Settings</span>
      </button>
      <a
        className="iconbtn"
        href={GITHUB_URL}
        target="_blank"
        rel="noopener noreferrer"
        title={sourceTitle()}
        aria-label={sourceTitle()}
      >
        <svg width="18" height="18" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
        </svg>
      </a>
    </header>
    <AppMenu
      savable={savable}
      onNew={onNewProject}
      onSave={onSaveProject}
      onSaveAs={onSaveProjectAs}
      onOpen={() => openRef.current?.click()}
      onImportScan={() => scanRef.current?.click()}
      onImportCad={() => cadRef.current?.click()}
      onExportModel={onExportModel}
      onExportMesh={onExportMesh}
      onExportElements={onExportElements}
      onExportCloud={onExportCloud}
      onOpenFile={({ file, asCad }) => onLoad(file, true, asCad)}
    />
          <div className="modeswitch desktop-workspaces" role="tablist" aria-label="Workspaces">
        {[
          { tab: 'main', label: 'Main', workspace: 'elements' },
          { tab: 'view', label: 'Edit / View', workspace: undefined },
          { tab: 'scan', label: 'Scan Data', workspace: 'mesh' },
          { tab: 'construct', label: 'Construct', workspace: 'elements' },
          { tab: 'region', label: 'Region', workspace: 'elements' },
          { tab: 'freeform', label: 'Freeform', workspace: 'reverse' },
          { tab: 'surfacing', label: 'Surfacing', workspace: 'reverse' },
          { tab: 'cad', label: 'CAD', workspace: 'reverse' },
          { tab: 'analysis', label: 'Analysis', workspace: 'deviation' },
          { tab: 'ai', label: 'AI', workspace: undefined },
          { tab: 'settings', label: 'Settings', workspace: undefined },
          { tab: 'help', label: 'Help', workspace: undefined },
          // Wall Thickness and 2D Measure live in the Analysis tab (Inspection group).
        ].filter(w => !['mesh','reverse'].includes(w.workspace ?? '') || workspaceTabs().some(t => t.id === w.workspace)).map(w => (
          <button key={w.tab} role="tab" aria-selected={ribbonTab === w.tab}
            className={ribbonTab === w.tab ? 'on' : undefined}
            data-test={['main','scan','cad','analysis','thickness','flat'].includes(w.tab) ? `workspace-${w.workspace}` : `ribbon-tab-${w.tab}`}
            disabled={picking}
            onClick={() => setRibbonTab(w.tab, w.workspace)}><span>{w.label}</span></button>
        ))}
      </div>

    </>
  )
}
