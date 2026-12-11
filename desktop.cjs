const { app, BrowserWindow, protocol, net, dialog, ipcMain, shell } = require('electron');
const { spawn } = require('node:child_process');
const updater = require('./updater.cjs');
const { createStartupGuard, createUnloadPrompt, createInstallOnQuit, seedProfile, displayUnitsFile } = require('./desktop-startup.cjs');
const recents = require('./recents.cjs');
const { openSplash, createReveal } = require('./splash.cjs');
const agentSetup = require('./agent-setup.cjs');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
app.setName('Quick Scan');
if (!process.argv.includes('--desktop-smoke')) seedProfile({ appData: app.getPath('appData'), version: app.getVersion(), fs, path });
app.setPath('userData', path.join(app.getPath('appData'), `QuickScan-v${app.getVersion()}${process.argv.includes('--desktop-smoke') ? '-verification' : ''}`));
protocol.registerSchemesAsPrivileged([{ scheme: 'scanruler', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true, codeCache: true } }]);
const smoke = process.argv.includes('--desktop-smoke');
if (smoke) app.commandLine.appendSwitch('remote-debugging-port', '9237');
let win, reveal = null, splash = null;
if (!app.requestSingleInstanceLock()) app.quit();
else {
  // Explorer passes the project as an argument on both first and subsequent launches.
  let pendingProject = projectArgument(process.argv.slice(1), process.cwd());
  let rendererReady = false;
  function projectArgument(args, cwd) {
    const file = args.find(arg => !arg.startsWith('-') && path.extname(arg).toLowerCase() === '.scanruler');
    return file ? path.resolve(cwd, file) : null;
  }
  function deliverProject() {
    if (!pendingProject || !rendererReady || !win || win.isDestroyed()) return;
    recents.remember(recentFile(), pendingProject);
    win.webContents.send('files:associatedProject', pendingProject);
    pendingProject = null;
  }
  app.on('second-instance', (_event, args, cwd) => {
    pendingProject = projectArgument(args.slice(1), cwd) ?? pendingProject;
    deliverProject();
    if (reveal && !reveal.done) { splash?.window()?.focus(); return; }
    if (win) { if (win.isMinimized()) win.restore(); win.focus(); }
  });
  app.whenReady().then(async () => {
    const root = path.join(__dirname, 'dist');
    // Branded loading screen while the main window starts hidden (not in the verification run).
    if (!smoke) splash = openSplash({ BrowserWindow, version: app.getVersion(), icon: path.join(root, 'favicon.ico') });
    const libraryFile = path.join(app.getPath('appData'), 'QuickScan-shared', 'example-library.json');
    let library = '';
    try { const p = JSON.parse(fs.readFileSync(libraryFile, 'utf8')); if (typeof p === 'string' && path.isAbsolute(p)) library = p; } catch { /* first launch */ }
    const {indexFolder,resolveKey}=require('./example-library.cjs');
    const catalog=require('./src/app/referenceExamples.json');
    const ours=e=>e.senderFrame?.url?.startsWith('scanruler://app/');
    const displayUnits = displayUnitsFile(app.getPath('userData'), fs, path);
    ipcMain.on('prefs:readDisplayUnits', event => {
      event.returnValue = ours(event) ? displayUnits.read() : null;
    });
    ipcMain.on('prefs:writeDisplayUnits', (event, units) => {
      event.returnValue = ours(event) && displayUnits.write(units);
    });
    let index=null, refresh=null;
    const scan=async()=>{
      const dir=library;
      if(!dir) return null;
      const next=await indexFolder(dir,catalog);
      if(library===dir) index=next;
      return next;
    };
    const inspect=async()=>{
      try {
        if(!refresh)refresh=scan().finally(()=>{refresh=null});
        await refresh;
        return {folder:library,entries:index?.entries??[],slots:index?.slots??{},truncated:!!index?.truncated};
      } catch {index=null;return {folder:library,entries:[],slots:{},unavailable:true}}
    };
    const save=async dir=>{
      await fs.promises.mkdir(path.dirname(libraryFile),{recursive:true});
      await fs.promises.writeFile(libraryFile,JSON.stringify(dir));library=dir;index=null;
    };
    ipcMain.handle('files:exampleLibrary',event=>ours(event)?inspect():null);
    ipcMain.handle('files:clearExamples',async event=>{if(ours(event))await save('')});
    ipcMain.handle('files:chooseExamples', async event => {
      if (!ours(event)) return false;
      const pick = await dialog.showOpenDialog(win, { title: 'Choose local example folder', defaultPath:library||undefined, properties: ['openDirectory'] });
      if (pick.canceled || !pick.filePaths[0]) return false;
      const dir=pick.filePaths[0], next=await indexFolder(dir,catalog);
      await save(dir); index=next; return true;
    });
    const exampleDirs = () => [ process.env.QS_EXAMPLES_DIR, path.join(app.getPath('appData'), 'QuickScan', 'reference-examples'), path.join(root, 'reference-examples')].filter(Boolean);
    ipcMain.handle('files:examples', event => {
      if (!event.senderFrame?.url?.startsWith('scanruler://app/')) return [];
      return [...Object.entries(index?.slots??{}).filter(([,v])=>v.verify).map(([id])=>catalog.find(c=>c.id===id).file), ...exampleDirs().flatMap(dir => {
        try { return fs.readdirSync(dir, {withFileTypes: true}).filter(entry => entry.isFile() && /\.stl$/i.test(entry.name)).map(entry => entry.name); }
        catch { return []; }
      })];
    });
    protocol.handle('scanruler', async request => {
      const url = new URL(request.url);
      if(url.host==='app' && url.pathname.startsWith('/mapped-examples/')){
        const key=url.pathname.slice('/mapped-examples/'.length);
        try {const f=await resolveKey(index,key);if(f)return net.fetch(pathToFileURL(f).href)}catch{}
        return new Response('Example not found',{status:404});
      }
      // Help > Examples: the reference example meshes are third-party files
      // and are not shipped. They are read from a local folder on this PC.
      if (url.host === 'app' && url.pathname.startsWith('/reference-examples/')) {
        const name = path.basename(decodeURIComponent(url.pathname));
        if (!/^(?:lego|basic_part|aerosol_knob|bearinghousing|machine_part|tool|steel|impeller|yholder|qsm)\.stl$/.test(name)) return new Response('Not found', {status: 404});
        const ref=catalog.find(c=>c.file===name), slot=index?.slots[ref?.id];
        const mapped=slot?.verify ? await resolveKey(index,slot.key).catch(()=>null) : null;
        const found = mapped || exampleDirs().map(d => path.join(d, name)).find(f => fs.existsSync(f));
        return found ? net.fetch(pathToFileURL(found).href) : new Response('Not found', { status: 404 });
      }
      const file = path.resolve(root, '.' + decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname));
      if (url.host !== 'app' || !file.startsWith(root + path.sep)) return new Response('Forbidden', { status: 403 });
      return net.fetch(pathToFileURL(file).href);
    });
    win = new BrowserWindow({ width: 1500, height: 960, minWidth: 1000, minHeight: 650, title: `Quick Scan v${app.getVersion()}`, show: false, backgroundColor: '#1b1d20', autoHideMenuBar: true, webPreferences: { preload: path.join(__dirname, 'preload.cjs'), nodeIntegration: false, contextIsolation: true, sandbox: true, backgroundThrottling: !smoke } });
    win.setMenu(null);
    reveal = smoke ? null : createReveal({
      show: () => { if (win && !win.isDestroyed()) { win.show(); win.focus(); } },
      closeSplash: () => splash?.close(),
      shownAt: () => splash?.shownAt() ?? null,
    });
    // Only fixed lifecycle codes are persisted: no project paths, text or errors.
    const startupLog = path.join(app.getPath('userData'), 'startup.jsonl');
    const reportStartup = record => {
      try {
        fs.mkdirSync(path.dirname(startupLog), { recursive: true });
        if (fs.existsSync(startupLog) && fs.statSync(startupLog).size > 256 * 1024) fs.renameSync(startupLog, startupLog + '.previous');
        fs.appendFileSync(startupLog, JSON.stringify({ time: new Date().toISOString(), version: app.getVersion(), ...record }) + '\n');
      } catch { /* Diagnostics must never prevent startup. */ }
    };
    const startup = createStartupGuard({
      reload: () => win.webContents.reloadIgnoringCache(),
      report: reportStartup,
      failed: () => {
        reveal?.now();
        if (win.isDestroyed()) return;
        void dialog.showMessageBox(win, { type: 'error', title: 'Quick Scan could not start',
          message: 'Quick Scan could not finish opening.',
          detail: 'Close Quick Scan and open it again. Your saved files have not been changed.', buttons: ['Close Quick Scan']
        }).then(() => { if (startup.state !== 'ready') app.quit(); });
      },
    });
    const fromMainWindow = event => event.sender === win.webContents && event.senderFrame === win.webContents.mainFrame && event.senderFrame.url.startsWith('scanruler://app/');
    win.webContents.on('render-process-gone', () => { rendererReady = false; });
    ipcMain.on('startup:ready', event => {
      if (!fromMainWindow(event)) return;
      startup.ready();
      reveal?.ready();
      rendererReady = true;
      deliverProject();
    });
    ipcMain.on('startup:error', event => { if (fromMainWindow(event)) startup.fail('boot-error'); });
    win.webContents.on('render-process-gone', () => startup.fail('renderer-gone'));
    win.webContents.on('preload-error', () => startup.fail('preload-failed'));
    win.webContents.on('did-fail-load', (_event, code, _description, _url, mainFrame) => { if (mainFrame && code !== -3) startup.fail('load-failed'); });
    win.on('closed', () => { startup.close(); splash?.close(); });
    win.webContents.on('will-prevent-unload', createUnloadPrompt({ automated: smoke, ask: options => win.isDestroyed() ? 0 : dialog.showMessageBoxSync(win, options), onKeep: () => installOnQuit.kept() }));
    wireUpdater();
    wireFiles();
    wireAgentSetup();
    win.webContents.on('will-navigate', (event, url) => { if (!url.startsWith('scanruler://app/')) event.preventDefault(); });
    // Help links open in the user's browser — only these hosts, never in the app.
    win.webContents.setWindowOpenHandler(({ url }) => {
      if (/^https:\/\/(github\.com|www\.cnckitchen\.com)\//.test(url)) void shell.openExternal(url);
      return { action: 'deny' };
    });
    win.webContents.session.on('will-download', (event, item) => {
      if (smoke) item.setSavePath(path.join(app.getPath('userData'), 'desktop-smoke.scanruler'));
      else {
        // The file's own type is the one the dialog offers, with All files
        // beside it: an export keeps the extension it was built under.
        const ext = path.extname(item.getFilename()).slice(1).toLowerCase();
        item.setSaveDialogOptions({ title: 'Save Quick Scan file', defaultPath: path.join(app.getPath('downloads'), item.getFilename()), ...(/^[a-z0-9]{1,10}$/.test(ext) ? { filters: [{ name: `${ext.toUpperCase()} file`, extensions: [ext] }, { name: 'All files', extensions: ['*'] }] } : {}) });
        item.once('done', (e, state) => { if (state === 'completed') { recents.remember(recentFile(), item.getSavePath()); win?.webContents.send('files:changed'); } });
      }
    });
    await win.loadURL('scanruler://app/').catch(() => startup.fail('load-failed'));
    if (smoke) {
      const oldSave = path.join(app.getPath('userData'), 'desktop-smoke.scanruler');
      if (fs.existsSync(oldSave)) fs.unlinkSync(oldSave);
      if (fs.existsSync(`${oldSave}.bak`)) fs.unlinkSync(`${oldSave}.bak`);
      const errors = [];
      win.webContents.on('console-message', (event, details) => { if (details.level === 'error') errors.push(details.message); });
      try {
        const result = await win.webContents.executeJavaScript(`(async () => {
          const wait = async fn => { for(let i=0;i<160;i++){ if(fn()) return; await new Promise(r=>setTimeout(r,250)); } throw Error('Timed out'); };
          await wait(()=>document.querySelector('[data-test="save-project"]'));
          await new Promise(r=>setTimeout(r,1500));
          const d = new DataTransfer(); d.items.add(new File(['v 0 0 0\\nv 10 0 0\\nv 0 10 0\\nf 1 2 3\\n'], 'desktop-test.obj'));
          window.dispatchEvent(new DragEvent('drop', {dataTransfer:d,bubbles:true,cancelable:true}));
          await wait(()=>document.querySelector('.file-info')?.textContent.includes('1 triangles'));
          const button = id => document.querySelector('[data-test="'+id+'"]');
          button('ribbon-tab-region').click();
          await wait(()=>button('ribbon-auto-region') && !button('ribbon-auto-region').disabled);
          button('ribbon-auto-region').click();
          await wait(()=>button('region-run-auto') && !button('region-run-auto').disabled);
          button('region-run-auto').click();
          await wait(()=>button('region-tree-row'));
          const row = button('region-tree-row');
          row.querySelector('.explorer-item').click();
          await wait(()=>button('region-viewport-label')?.textContent.includes(row.dataset.regionKind));
          const marker = button('region-viewport-label').getBoundingClientRect();
          const item = row.querySelector('.explorer-item');
          item.dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey: true }));
          await wait(()=>!button('region-viewport-label'));
          const canvas = document.querySelector('.viewport canvas');
          canvas.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', clientX: marker.left + marker.width / 2, clientY: marker.bottom + 7 }));
          await wait(()=>button('region-viewport-hover')?.dataset.regionKind === row.dataset.regionKind);
          const regionHover = button('region-viewport-hover').dataset.regionKind;
          canvas.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }));
          await wait(()=>!button('region-viewport-hover'));
          item.click();
          await wait(()=>button('region-viewport-label'));
          row.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, button: 2, clientX: 160, clientY: 370 }));
          const regionMenu = ['rename', 'color', 'triangles', 'delete'];
          await wait(()=>regionMenu.every(action=>button('region-menu-'+action)));
          window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
          await wait(()=>!button('region-menu'));
          button('ribbon-split').click();
          await wait(()=>button('region-panel')?.dataset.tool === 'split' && button('region-split-line') && button('region-run-split-auto'));
          const splitPanel = !button('region-sensitivity') && !button('region-tool-wand');
          if (!splitPanel) throw Error('The Split panel showed unrelated Auto Region or selection controls');
          button('ribbon-auto-region').click();
          await wait(()=>button('region-sensitivity') && button('region-roughness'));
          if (button('tool-inspector').dataset.dock !== 'left') button('dock-inspector-left').click();
          await wait(()=>button('tool-inspector').dataset.dock === 'left');
          const regionUI = { splitPanel, hover: regionHover, label: button('region-viewport-label').textContent, menu: regionMenu, dock: button('tool-inspector').dataset.dock };
          await wait(()=>!document.querySelector('[data-test="save-project"]').disabled);
          document.querySelector('[data-test="save-project"]').click();
          const setup = ${Boolean(process.env.QUICKSCAN_AGENT_TEST_HOME)} ? await window.quickScanAgent.setup() : null;
          return {title:document.title, mesh:document.querySelector('.file-info').textContent, region:row.dataset.regionKind, regionUI, theme:document.documentElement.dataset.theme, bridges:[typeof window.quickScanFiles, typeof window.quickScanUpdater, typeof window.quickScanAgent], recent:Array.isArray(await window.quickScanFiles.recent()), ...(setup ? {agentSetup:setup.apps} : {})};
        })()`);
        const saved = path.join(app.getPath('userData'), 'desktop-smoke.scanruler');
        for (let i=0; i<80 && !fs.existsSync(saved); i++) await new Promise(r=>setTimeout(r,250));
        if (!fs.existsSync(saved) || fs.statSync(saved).size === 0) throw Error('Project was not saved');
        result.saved = saved;
        const bytes = Array.from(fs.readFileSync(saved));
        // 1.3.95: a Save over the file keeps the one before as .bak, and the
        // status says the new one was read back.
        const status = () => win.webContents.executeJavaScript(`document.querySelector('.strip')?.textContent ?? ''`);
        for (let i=0; i<80 && !/Project saved/.test(await status()); i++) await new Promise(r=>setTimeout(r,250));
        result.firstSaveStatus = await status();
        await win.webContents.executeJavaScript(`document.querySelector('[data-test="save-project"]').click()`);
        for (let i=0; i<80 && !/kept as/.test(await status()); i++) await new Promise(r=>setTimeout(r,250));
        result.secondSaveStatus = await status();
        result.backupKeepsFirst = fs.existsSync(`${saved}.bak`) && Buffer.compare(fs.readFileSync(`${saved}.bak`), Buffer.from(bytes)) === 0;
        await win.reload();
        await new Promise(resolve => win.webContents.once('did-finish-load', resolve));
        result.reopened = await win.webContents.executeJavaScript(`(async () => {
          const wait = async fn => { for(let i=0;i<720;i++){ if(fn()) return; await new Promise(r=>setTimeout(r,250)); } throw Error('Timed out reopening project or loading CAD kernel'); };
          await wait(()=>document.querySelector('[data-test="save-project"]'));
          await new Promise(r=>setTimeout(r,1500));
          const d = new DataTransfer(); d.items.add(new File([new Uint8Array(${JSON.stringify(bytes)})], 'desktop-smoke.scanruler'));
          window.dispatchEvent(new DragEvent('drop',{dataTransfer:d,bubbles:true,cancelable:true}));
          await wait(()=>document.querySelector('.file-info')?.textContent.includes('desktop-test.obj'));
          await wait(()=>document.querySelector('[data-test="region-tree-row"]'));
          const region = document.querySelector('[data-test="region-tree-row"]').dataset.regionKind;
          document.querySelector('[data-test="ribbon-tab-region"]').click();
          await wait(()=>document.querySelector('[data-test="region-panel"]'));
          const regionDock = document.querySelector('[data-test="tool-inspector"]').dataset.dock;
          document.querySelector('[data-test="workspace-reverse"]').click();
          await wait(()=>/ready/.test(document.querySelector('[data-test="kernel-status"]')?.textContent??''));
          return {mesh:document.querySelector('.file-info').textContent, region, regionDock, kernel:document.querySelector('[data-test="kernel-status"]').textContent};
        })()`);
        if (!result.region || result.region !== result.reopened.region || result.theme !== 'dark') throw Error('Reference region or theme did not survive packaged desktop verification');
        if (result.regionUI.dock !== result.reopened.regionDock) throw Error('Reference Regions docking did not survive reload');
        result.errors = errors.slice();
        if (process.env.QUICKSCAN_AGENT_TEST_HOME) {
          result.ai = await win.webContents.executeJavaScript(`(async()=>{
            const pause=()=>new Promise(r=>setTimeout(r,200));
            const wait=async fn=>{for(let i=0;i<125;i++){const value=await fn();if(value)return value;await pause()}throw Error('Desktop connector verification timed out')};
            const button=id=>document.querySelector('[data-test="'+id+'"]');
            button('ribbon-tab-ai').click(); await wait(()=>button('ribbon-rebuild-with-ai')); button('ribbon-rebuild-with-ai').click();
            await wait(()=>button('ai-setup'));button('ai-setup').click();
            await wait(()=>button('ai-setup-results'));
            if(button('agent-data-accept'))button('agent-data-accept').click();
            const state=await wait(async()=>{const s=await window.quickScanAgent.status();return s.desktop==='connected'&&s.tools>100&&s});
            if(!button('ai-cloud'))throw Error('ChatGPT workspace controls are missing');
            return {local:state.local,desktop:state.desktop,tools:state.tools,workspace:state.tunnel};
          })()`);
        }
        if (process.env.QUICKSCAN_TEST_REGION_BRACKET === '1') {
          win.reload();
          await new Promise(resolve => win.webContents.once('did-finish-load', resolve));
          result.bracket = await win.webContents.executeJavaScript(`(async () => {
            const button = id => document.querySelector('[data-test="'+id+'"]');
            const wait = async fn => {
              for (let i=0; i<120; i++) {
                if (fn()) return;
                await new Promise(resolve => setTimeout(resolve, 200));
              }
              throw Error('Timed out waiting for bracket regeneration');
            };
            await wait(() => button('workspace-elements') && button('save-project'));
            button('workspace-elements').click();
            const name = 'fridgeBracket_01-reduced.3mf';
            const response = await fetch('/samples/' + name);
            if (!response.ok) throw Error('The bundled bracket scan is missing');
            const transfer = new DataTransfer();
            transfer.items.add(new File([await response.arrayBuffer()], name));
            window.dispatchEvent(new DragEvent('drop', { dataTransfer: transfer, bubbles: true, cancelable: true }));
            await wait(() => document.querySelector('.file-info')?.textContent.includes('288,582 triangles'));
            button('ribbon-tab-region').click();
            await wait(() => button('ribbon-auto-region') && !button('ribbon-auto-region').disabled);
            button('ribbon-auto-region').click();
            await wait(() => button('region-run-auto') && !button('region-run-auto').disabled);
            const run = async () => {
              const action = button('region-run-auto');
              action.click();
              await new Promise(requestAnimationFrame);
              await wait(() => !action.disabled && /regions? found/.test(button('region-message')?.textContent));
              return Array.from(document.querySelectorAll('[data-test="region-tree-row"]'), row => {
                const title = row.querySelector('.explorer-item').title.split(' · ').at(-1);
                return { kind: row.dataset.regionKind, triangles: Number(title.replace(/[^0-9]/g, '')) };
              });
            };
            const found = await run();
            const regenerated = await run();
            const triangles = regenerated.reduce((sum, row) => sum + row.triangles, 0);
            const planes = regenerated.filter(row => row.kind === 'Plane' && row.triangles > 5000).length;
            if (triangles !== 288582 || regenerated.length > 36 || planes < 4 || JSON.stringify(found) !== JSON.stringify(regenerated)) {
              throw Error('Auto Region did not reproduce the bracket regions');
            }
            const plane = document.querySelector('[data-test="region-tree-row"][data-region-kind="Plane"] .explorer-item');
            plane.click();
            await wait(() => button('region-viewport-label')?.textContent.includes('Plane'));
            const label = button('region-viewport-label').getBoundingClientRect();
            plane.dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey: true }));
            await wait(() => !button('region-viewport-label'));
            document.querySelector('.viewport canvas').dispatchEvent(new PointerEvent('pointermove', {
              bubbles: true, pointerType: 'mouse', clientX: label.left + label.width / 2, clientY: label.bottom + 7,
            }));
            await wait(() => button('region-viewport-hover')?.dataset.regionKind === 'Plane');
            return { regions: regenerated.length, triangles, largePlanes: planes, hoverPlane: true };
          })()`);
          result.errors = errors.slice();
        }
        // Render verification frames without activating a user-facing window.
        await win.webContents.executeJavaScript('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
        const image = await win.webContents.capturePage(undefined, { stayHidden: true });
        fs.writeFileSync(path.join(app.getPath('userData'), 'desktop-smoke.png'), image.toPNG());
        fs.writeFileSync(path.join(app.getPath('userData'), 'desktop-smoke.json'), JSON.stringify(result,null,2));
        app.exit(0);
      } catch(error) {
        fs.writeFileSync(path.join(app.getPath('userData'), 'desktop-smoke-error.txt'), error.stack + '\n' + JSON.stringify(errors));
        fs.writeFileSync(path.join(app.getPath('userData'), 'desktop-smoke-dom.txt'), await win.webContents.executeJavaScript('document.body.innerText'));
        app.exit(1);
      }
    }
  }).catch(error => { dialog.showErrorBox('Quick Scan could not start', error.stack); app.exit(1); });
  app.on('window-all-closed', () => app.quit());
}

// In-app updates from the latest GitHub release (updater.cjs verifies SHA-256).
function wireUpdater() {
  let found = null, installer = null;
  const ours = event => event.senderFrame?.url?.startsWith('scanruler://app/');
  ipcMain.handle('updater:check', async event => {
    if (!ours(event)) return { status: 'error', detail: 'Refused.' };
    try {
      const result = await updater.checkForUpdate({ fetch: net.fetch.bind(net), current: app.getVersion() });
      found = result.status === 'available' ? result.release : null; installer = null;
      const { release, ...safe } = result; return safe;
    } catch (error) { return { status: 'error', detail: `Could not check for updates: ${error.message}` }; }
  });
  ipcMain.handle('updater:download', async event => {
    if (!ours(event) || !found) return { status: 'error', detail: 'Check for updates first.' };
    try {
      installer = await updater.downloadUpdate({ fetch: net.fetch.bind(net), release: found, dir: path.join(app.getPath('temp'), 'QuickScanUpdate'), onProgress: p => win?.webContents.send('updater:progress', p) });
      return { status: 'ready' };
    } catch (error) { installer = null; return { status: 'error', detail: error.message }; }
  });
  ipcMain.handle('updater:install', async event => {
    if (!ours(event) || !installer) return { status: 'error', detail: 'Nothing downloaded.' };
    return installOnQuit.request(installer);
  });
  app.on('will-quit', () => { installOnQuit.quitting(); });
}
// The installer starts only once Quick Scan is really quitting (see desktop-startup.cjs).
const installOnQuit = createInstallOnQuit({
  quit: () => app.quit(),
  spawn: file => spawn(file, ['/SILENT', '/SUPPRESSMSGBOXES', '/NORESTART', '/RELAUNCH'], { detached: true, stdio: 'ignore' }).unref(),
});

// Recent documents: remembered in one file shared by all versions.
const recentFile = () => path.join(app.getPath('appData'), 'QuickScan-shared', 'recent-documents.json');
function wireFiles() {
  const ours = event => event.senderFrame?.url?.startsWith('scanruler://app/');
  const targets = new Map();
  const targetToken = file => {
    for (const [token, existing] of targets) if (existing === file) return token;
    const token = require('node:crypto').randomUUID();
    if (targets.size >= 32) targets.delete(targets.keys().next().value);
    targets.set(token, file);
    return token;
  };
  let saving = false;
  ipcMain.handle('files:saveProject', async (event, { name, bytes, saveAs, token, openedPath }) => {
    if (!ours(event) || saving) throw Error('Project save unavailable.');
    saving = true;
    try {
      // openedPath comes only from Electron's OS-backed File bridge. Synthetic
      // browser Files have no path. Recent files carry a main-issued token.
      let file = targets.get(token);
      if (!file && openedPath && path.isAbsolute(openedPath) && path.extname(openedPath).toLowerCase() === '.scanruler') file = openedPath;
      if (smoke) file = path.join(app.getPath('userData'), 'desktop-smoke.scanruler');
      else if (saveAs || !file) {
        const selected = await dialog.showSaveDialog(win, {
          title: 'Save Quick Scan project', defaultPath: file || path.join(app.getPath('documents'), path.basename(name)),
          filters: [{ name: 'Quick Scan project', extensions: ['scanruler'] }],
        });
        if (selected.canceled || !selected.filePath) return { canceled: true };
        file = path.extname(selected.filePath) ? selected.filePath : `${selected.filePath}.scanruler`;
      }
      const { backup } = await recents.writeProject(file, bytes);
      recents.remember(recentFile(), file);
      win.webContents.send('files:changed');
      return { canceled: false, name: path.basename(file), token: targetToken(file), backup: backup ? path.basename(backup) : null };
    } finally { saving = false; }
  });
  ipcMain.handle('files:recent', event => (ours(event) ? recents.describe(recentFile()) : []));
  ipcMain.handle('files:remember', (event, p, asCad) => {
    if (!ours(event)) return [];
    recents.remember(recentFile(), p, Date.now(), asCad);
    win.webContents.send('files:changed');
    return recents.describe(recentFile());
  });
  ipcMain.handle('files:clear', event => {
    if (ours(event)) {
      recents.clear(recentFile());
      win.webContents.send('files:changed');
    }
    return [];
  });
  ipcMain.handle('files:open', async (event, p) => {
    if (!ours(event)) throw new Error('Refused.');
    const { name, data, asCad } = await recents.read(recentFile(), p);
    recents.remember(recentFile(), p, Date.now(), asCad);
    win.webContents.send('files:changed');
    return { name, asCad, data: new Uint8Array(data.buffer, data.byteOffset, data.byteLength), token: path.extname(p).toLowerCase() === '.scanruler' ? targetToken(p) : undefined };
  });
}

function wireAgentSetup() {
  const ours = event => event.sender === win?.webContents && event.senderFrame === win.webContents.mainFrame && event.senderFrame.url.startsWith('scanruler://app/');
  const base = app.isPackaged ? path.join(path.dirname(process.execPath), 'AI', app.getVersion()) : __dirname;
  const script = path.join(base,'mcp/bin/scanruler-mcp.js');
  const command=app.isPackaged ? path.join(base,'node.exe') : process.execPath;
  const options = () => {
    if (!smoke) return { command,script, home: app.getPath('home'), appData: app.getPath('appData'), documents: app.getPath('documents') };
    const home = process.env.QUICKSCAN_AGENT_TEST_HOME || path.join(app.getPath('userData'), 'agent-fixture');
    return { command,script, home, appData: path.join(home, 'roaming'), documents: path.join(home, 'Documents'), env: { APPDATA: path.join(home, 'roaming'), SCANRULER_MCP_PORT:'17319' } };
  };
  const runtime = require(path.join(base,'ai-connector/runtime.cjs')).createRuntime({
    sharedDir:path.join(options().appData,'QuickScan-shared'), pair:()=>agentSetup.pairing(options()),
    safeStorage:require('electron').safeStorage,tunnelExe:path.join(base,'tunnel/tunnel-client.exe')
  });
  app.once('before-quit',()=>{void runtime.close()});
  const guarded=(name,handler)=>ipcMain.handle('agent:'+name,(event,...args)=>{
    if(!ours(event))throw Error('Refused.');
    return handler(...args);
  });
  guarded('status',()=>runtime.status());
  guarded('retryCloud',()=>runtime.retry());
  guarded('forgetCloud',()=>runtime.forget());
  guarded('openAccount',where=>{
    const links={tunnels:'https://platform.openai.com/settings/organization/tunnels',plugins:'https://chatgpt.com/#settings/Connectors',help:'https://developers.openai.com/api/docs/guides/secure-mcp-tunnels'};
    if(!Object.hasOwn(links,where))throw Error('Unknown destination.');
    return shell.openExternal(links[where]);
  });
  guarded('configureCloud',async (id,key,input)=>{
    let profile;
    if (input) {
      if (!['issuer','resource','subject'].every(k=>typeof input[k]==='string'&&input[k].length>0&&input[k].length<2048)) throw Error('Enter the issuer, resource and operator subject.');
      const issuer=new URL(input.issuer);
      if(issuer.protocol!=='https:'||issuer.username||issuer.password||issuer.search||issuer.hash)throw Error('Use an HTTPS issuer URL.');
      const response=await fetch(input.issuer.replace(/\/$/,'')+'/.well-known/openid-configuration',{redirect:'error',signal:AbortSignal.timeout(10000)});
      if(!response.ok)throw Error('Could not discover the issuer. Import the OAuth profile provided by your administrator.');
      const metadata=await response.json();
      if(metadata.issuer!==input.issuer||typeof metadata.jwks_uri!=='string')throw Error('The issuer metadata does not match. Check the issuer URL or import an OAuth profile.');
      profile={issuer:input.issuer,resource:input.resource,subject:input.subject,jwks:metadata.jwks_uri};
    } else {
      const selected=await dialog.showOpenDialog(win,{title:'Choose the OAuth profile from your workspace administrator',properties:['openFile'],filters:[{name:'OAuth JSON profile',extensions:['json']}]});
      if(selected.canceled)return false;
      const profileFile=selected.filePaths[0];
      if(fs.statSync(profileFile).size>16384)throw Error('The OAuth profile must be a small JSON file.');
      profile=JSON.parse(fs.readFileSync(profileFile,'utf8').replace(/^\uFEFF/,''));
    }
    const folder=await dialog.showOpenDialog(win,{title:'Allow ChatGPT to open and save Quick Scan documents in this folder',properties:['openDirectory','createDirectory']});
    if(folder.canceled)return false;
    await runtime.saveProfile({id,key,folder:folder.filePaths[0],oauth:profile});
    return true;
  });
  ipcMain.handle('agent:setup', event => {
    if (!ours(event)) throw Error('Refused.');
    return agentSetup.setup(options());
  });
  ipcMain.handle('agent:remembered', event => {
    if (!ours(event)) throw Error('Refused.');
    return agentSetup.remembered(options());
  });
  ipcMain.handle('agent:remember', (event, state) => {
    if (!ours(event)) throw Error('Refused.');
    const saved=agentSetup.remember(state, options());
    return runtime.setEnabled(state.enabled && state.consent).then(()=>saved);
  });
}
