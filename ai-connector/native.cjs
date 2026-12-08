// Quick Scan's installed renderer owns all geometry and project serialization.
const fs = require('node:fs/promises')

const path = require('node:path')
const os = require('node:os')
const { pathToFileURL } = require('node:url')

const { createRequire } = require('node:module')
const mcpDir = path.resolve(__dirname, '../mcp')
const dependencies = createRequire(path.join(mcpDir, 'package.json'))
const { Client } = dependencies('@modelcontextprotocol/sdk/client/index.js')
const { StdioClientTransport } = dependencies(
  '@modelcontextprotocol/sdk/client/stdio.js',
)

const reads = new Set(
  `guide_read session_state reverse_feature_schema reverse_feature_list reverse_body_check
reverse_body_describe reverse_body_clearance reverse_parameter_list reverse_plane_describe reverse_sketch_analyse
reverse_section_outline scan_qa scan_nearest scan_query report_get`.split(
    /\s+/,
  ),
)
const writes = new Set(
  `session_reset project_rename project_load project_save scan_open reverse_export_step
reverse_build reverse_feature_add reverse_feature_update reverse_feature_suppress reverse_sketch_edit
reverse_sketch_pattern reverse_sketch_mirror reverse_parameter_add reverse_parameter_set element_construct
element_fit dimension_add dimension_set_limit section_cut workspace_set`.split(
    /\s+/,
  ),
)
const extensions = {
  project_load: ['.scanruler'],
  project_save: ['.scanruler'],
  reverse_export_step: ['.step', '.stp'],
  scan_open: ['.stl', '.ply', '.obj', '.3mf', '.step', '.stp', '.asc'],
}
const outputs = new Set(['project_save', 'reverse_export_step'])
const replaces = new Set(['project_load', 'scan_open', 'session_reset'])
const protectedKeys = new Set([
  '$file',
  '__proto__',
  'prototype',
  'constructor',
  'saveTo',
  'path',
  'file',
  'discard',
  'wait',
  'timings',
])
function checkFields(value) {
  if (!value || typeof value !== 'object') return
  for (const key of Object.keys(value)) {
    if (protectedKeys.has(key)) throw Error('Unsupported argument: ' + key)
    checkFields(value[key])
  }
}
function documentName(name, types) {
  if (
    typeof name !== 'string' ||
    !/^[a-z0-9][a-z0-9 ._-]{0,118}[a-z0-9]$/i.test(name) ||
    /^(con|prn|aux|nul|com[0-9]|lpt[0-9])\s*(\.|$)/i.test(name) ||
    !types.includes(path.extname(name).toLowerCase())
  )
    throw Error('Use a plain document filename with an approved extension.')
  return name
}
function readJson(reply) {
  if (reply.isError)
    throw Error(reply.content?.[0]?.text || 'Quick Scan refused the operation.')
  return JSON.parse(reply.content[0].text)
}
async function startNative(root, port = 7317, desktopToken) {
  const folder = await fs.realpath(root)
  if (!(await fs.stat(folder)).isDirectory())
    throw Error('The authorized project folder must be a directory.')
  const client = new Client({ name: 'quick-scan-connector', version: '1.0.0' })
  // Pair with the desktop token while keeping remote document history and
  // cached tool metadata separate from the operator's local AI clients.
  const { loadConfig } = await import(pathToFileURL(path.join(mcpDir,'src/config.js')).href)
  const token = desktopToken || process.env.SCANRULER_MCP_TOKEN || loadConfig().token
  const privateConfig = await fs.mkdtemp(path.join(os.tmpdir(),'quickscan-mcp-state-'))
  const transport = new StdioClientTransport({
    command: require('node:fs').existsSync(path.join(mcpDir,'../node.exe')) ? path.join(mcpDir,'../node.exe') : process.execPath,
    cwd: folder,
    args: [
      path.join(mcpDir, 'bin', 'scanruler-mcp.js'),
      '--port',
      String(port),
      '--allow-origin',
      'scanruler://app',
      '--tools',
      'full',
      '--no-update',
      '--out',
      folder,
    ],
    env: { ...Object.fromEntries(
      [
        'SystemRoot',
        'WINDIR',
        'USERPROFILE',
        'HOME',
        'PATH',
        'APPDATA',
        'LOCALAPPDATA',
        'TEMP',
        'TMP',

      ]
        .filter((k) => process.env[k])
        .map((k) => [k, process.env[k]]),
    ),
    ...(process.versions.electron ? { ELECTRON_RUN_AS_NODE: "1" } : {}), SCANRULER_MCP_TOKEN:token, SCANRULER_MCP_CONFIG_DIR:privateConfig },
    stderr: 'pipe',
  })
  // Consume diagnostic output locally. Pairing links can contain credentials.
  transport.stderr?.resume()
  const close = async () => {
    try { await client.close() } finally { await fs.rm(privateConfig,{recursive:true,force:true}) }
  }
  try { await client.connect(transport) } catch(error) { await close(); throw error }
  const call = (name, args = {}) =>
    client.callTool({ name, arguments: args }, undefined, { timeout: 100000 })
  async function status() {
    const s = readJson(await call('scanruler_status'))
    const paired =
      s.connected &&
      s.page?.origin === 'scanruler://app' &&
      s.page?.plugins?.includes('reverse')
    return {
      connector: s.server?.error ? 'failed' : 'running',
      role: s.server?.role,
      desktop: paired ? 'connected' : 'disconnected',
      version: paired ? s.page.version : null,
      nativeTools: paired ? s.page.commands : 0,
    }
  }
  async function catalog() {
    // tools/list is live. Refresh after pairing so newly advertised tools are visible.
    const { tools } = await client.listTools()
    return tools
      .filter((t) => reads.has(t.name) || writes.has(t.name))
      .map((t) => {
        const inputSchema = structuredClone(t.inputSchema)
        const props = inputSchema.properties
        for (const key of protectedKeys) delete props[key]
        inputSchema.required = (inputSchema.required || []).filter(
          (key) => !protectedKeys.has(key),
        )
        if (extensions[t.name]) {
          props.filename = {
            type: 'string',
            description:
              'Filename in the operator-authorized folder. Saving and exporting require a new filename.',
          }
          inputSchema.required.push('filename')
        }
        inputSchema.additionalProperties = false
        const descriptions = {
          project_load:
            'Open a native Quick Scan project from the authorized folder. Save pending edits first.',
          project_save:
            'Save the editable native project under a new filename and confirm the bytes with Quick Scan.',
          reverse_export_step:
            'Export native bodies as STEP under a new filename. Quick Scan reads the STEP back and reports validation results.',
          scan_open:
            'Open a scan in the authorized folder. Save pending edits first.',
          session_reset: 'Start a new empty project. Save pending edits first.',
        }
        return {
          ...t,
          inputSchema,
          description: descriptions[t.name] || t.description,
          annotations: {
            ...t.annotations,
            readOnlyHint: reads.has(t.name),
            openWorldHint: false,
          },
        }
      })
  }
  async function finish(name, args) {
    const first = await call(name, args)
    if (first.isError) return first
    let value
    try {
      value = JSON.parse(first.content[0].text)
    } catch {
      return first
    }
    if (!value.queued) return first
    for (;;) {
      const reply = await call('scanruler_wait', {
        for: 'job',
        job: value.job,
        timeoutSeconds: 30,
      })
      const job = readJson(reply)
      if (job.state === 'running') continue
      if (job.state === 'failed')
        throw Error(job.error?.message || 'Native job failed.')
      // The native server wraps completed job results in its status envelope.
      if (job.result === undefined) return reply
      return { content: [{ type: 'text', text: JSON.stringify(job.result) }] }
    }
  }
  async function invoke(name, input) {
    if (!reads.has(name) && !writes.has(name))
      throw Error('Operation is unavailable.')
    if ((await status()).desktop !== 'connected')
      throw Error(
        'Open Quick Scan and pair the desktop window in Settings → Agents.',
      )
    const args = { ...input }
    const filename = args.filename
    delete args.filename
    checkFields(args)
    const def = (await catalog()).find((t) => t.name === name)
    if (
      !def ||
      Object.keys(input).some(
        (k) => !Object.hasOwn(def.inputSchema.properties, k),
      )
    )
      throw Error('Unknown tool or argument.')
    if (replaces.has(name)) {
      const session = readJson(await call('session_state'))
      if (
        !session.project ||
        (session.project.unsaved &&
          Object.keys(session.project.holds || {}).length)
      )
        throw Error('Save the current project before replacing it.')
      args.discard = session.project.unsaved === false
    }
    if (!extensions[name]) return finish(name, args)
    const dest = path.join(folder, documentName(filename, extensions[name]))
    if (!outputs.has(name)) {
      const st = await fs.lstat(dest)
      if (
        !st.isFile() ||
        st.isSymbolicLink() ||
        st.nlink !== 1 ||
        (await fs.realpath(dest)).toLowerCase() !== dest.toLowerCase()
      )
        throw Error('Choose a regular file in the authorized folder.')
      return finish(name, { ...args, path: dest })
    }
    // Reserve both names before invoking the native atomic writer. Other clients and
    // pre-existing documents keep their names, including Quick Scan's backup suffix.
    const reserved = []
    try {
      for (const file of name === 'project_save'
        ? [dest + '.bak', dest]
        : [dest]) {
        const handle = await fs.open(file, 'wx')
        reserved.push(file)
        await handle.close()
      }
      if (name === 'reverse_export_step') args.verify = true
      const value = readJson(await finish(name, { ...args, path: dest }))
      value.file.path = filename
      delete value.file.backup
      if (value.verify?.ok === false)
        throw Error(
          'STEP was written but validation failed: ' +
            JSON.stringify(value.verify),
        )
      if (name === 'project_save')
        value.status = value.saved
          ? 'Saved and verified.'
          : 'Written. The current revision is unconfirmed.'
      return { content: [{ type: 'text', text: JSON.stringify(value) }] }
    } catch (e) {
      if (e.code === 'EEXIST')
        throw Error(
          'That filename or its backup exists. Choose a new revision name.',
        )
      throw e
    } finally {
      for (const file of reserved) {
        if ((await fs.lstat(file).catch(() => null))?.size === 0)
          await fs.unlink(file)
      }
    }
  }
  async function invokeSafely(name, input) {
    // The local connector sometimes includes a pairing link in a disconnect
    // message. Its desktop credential must never travel to a remote client.
    try {
      const result=await invoke(name,input)
      for(const block of result.content || []) {
        if(block.type==='text' && block.text.includes(token)) block.text=block.text.replaceAll(token,'[local pairing credential]')
      }
      return result
    } catch(error) {
      throw Error(String(error.message||error).replaceAll(token,'[local pairing credential]'))
    }
  }
  return { status, catalog, invoke:invokeSafely, close }
}
module.exports = {
  startNative,
  dependencies,
  reads,
  writes,
  documentName,
  checkFields,
}
