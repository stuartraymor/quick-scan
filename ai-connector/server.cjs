// SPDX-License-Identifier: AGPL-3.0-only
const http = require('node:http')
const { randomUUID } = require('node:crypto')
const { pathToFileURL } = require('node:url')
const { dependencies, reads } = require('./native.cjs')
const { Server } = dependencies('@modelcontextprotocol/sdk/server/index.js')
const { StreamableHTTPServerTransport } = dependencies(
  '@modelcontextprotocol/sdk/server/streamableHttp.js',
)
const { ListToolsRequestSchema, CallToolRequestSchema } = dependencies(
  '@modelcontextprotocol/sdk/types.js',
)

const readScope = 'quickscan.read',
  modelScope = 'quickscan.model'
function httpsUrl(value) {
  const url = new URL(value)
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.hash ||
    url.search
  )
    throw Error('OAuth endpoints must be HTTPS URLs.')
  return url
}
async function oauth(config, keyResolver) {
  const { jwtVerify, createRemoteJWKSet } = await import(
    pathToFileURL(dependencies.resolve('jose')).href
  )
  const resource = httpsUrl(config.resource).href
  httpsUrl(config.issuer)
  if (!config.subject || typeof config.subject !== 'string')
    throw Error('Set the authorized OAuth subject.')
  const keys = keyResolver || createRemoteJWKSet(httpsUrl(config.jwks))
  const metadata = new URL(
    '/.well-known/oauth-protected-resource' + new URL(resource).pathname,
    resource,
  )
  return {
    resource,
    issuer: config.issuer,
    metadata,
    verify: async (token) => {
      const { payload } = await jwtVerify(token, keys, {
        issuer: config.issuer,
        audience: resource,
        subject: config.subject,
        algorithms: ['RS256', 'PS256', 'ES256'],
        requiredClaims: ['exp', 'sub', 'scope'],
      })
      return new Set(String(payload.scope).split(/\s+/))
    },
  }
}
const json = (res, status, object, headers = {}) => {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    ...headers,
  })
  res.end(JSON.stringify(object))
}
const reply = (o) => ({ content: [{ type: 'text', text: JSON.stringify(o) }] })
const connectionTool = {
  name: 'quickscan_connection',
  description:
    'Check local connector health and whether the installed Quick Scan desktop is paired.',
  inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  annotations: { readOnlyHint: true },
}
const withScopes = (tool, readOnly) => ({
  ...tool,
  _meta: {
    ...tool._meta,
    securitySchemes: [
      {
        type: 'oauth2',
        scopes: readOnly ? [readScope] : [readScope, modelScope],
      },
    ],
  },
})
const jobTool = {
  name: 'quickscan_job',
  description:
    'Read the result of a long-running Quick Scan operation using the job ID it returned.',
  inputSchema: {
    type: 'object',
    properties: { id: { type: 'string' } },
    required: ['id'],
    additionalProperties: false,
  },
  annotations: { readOnlyHint: true },
}
function gateway(native, auth) {
  let active = false,
    lastRequest = null,
    lastDiscovery = null,
    lastOperation = null,
    lastFailure = null
  const jobs = new Map()
  async function diagnostics() {
    let link
    try {
      link = await native.status()
    } catch {
      link = { connector: 'failed', desktop: 'unknown' }
    }
    return {
      ...link,
      chatgptEndpoint: auth ? 'configured' : 'awaiting OAuth configuration',
      lastAuthenticatedRequest: lastRequest,
      lastToolDiscovery: lastDiscovery,
      lastCompletedTool: lastOperation,
      lastFailure,
      operation: active ? 'running' : 'idle',
    }
  }
  async function execute(name, args, scopes) {
    if (name === 'quickscan_connection') return reply(await native.status())
    if (name === 'quickscan_job') {
      const job = jobs.get(args.id)
      if (!job || (!job.readOnly && !scopes.has(modelScope)))
        throw Error('Unknown job.')
      return job.result || reply({ state: 'running', id: args.id })
    }
    const now = Date.now()
    for (const [id, job] of jobs)
      if (job.finished && now - job.finished > 600000) jobs.delete(id)
    if (active)
      throw Error(
        'Quick Scan is running another operation. Wait for its result.',
      )
    active = true
    const id = randomUUID(),
      job = { readOnly: reads.has(name) }
    jobs.set(id, job)
    const promise = native
      .invoke(name, args)
      .then((result) => {
        if (result.isError)
          lastFailure = {
            time: new Date().toISOString(),
            stage: 'native operation',
          }
        else lastOperation = { time: new Date().toISOString(), tool: name }
        return result
      })
      .catch((e) => ({
        isError: true,
        content: [{ type: 'text', text: e.message }],
      }))
      .then((result) => {
        if (result.isError)
          lastFailure = {
            time: new Date().toISOString(),
            stage: 'native operation',
          }
        job.result = result
        job.finished = Date.now()
        active = false
        return result
      })
    let timer
    try {
      return await Promise.race([
        promise,
        new Promise((resolve) => {
          timer = setTimeout(
            () =>
              resolve(reply({ state: 'running', id, tool: 'quickscan_job' })),
            20000,
          )
        }),
      ])
    } finally {
      clearTimeout(timer)
      if (job.finished) jobs.delete(id)
    }
  }
  const mcp = http.createServer(async (req, res) => {
    try {
      const route = (req.url || '').split('?')[0]
      if (!auth)
        return json(res, 503, { error: 'OAuth configuration required.' })
      if (
        req.method === 'GET' &&
        [
          auth.metadata.pathname,
          '/.well-known/oauth-protected-resource',
        ].includes(route)
      )
        return json(res, 200, {
          resource: auth.resource,
          authorization_servers: [auth.issuer],
          scopes_supported: [readScope, modelScope],
          bearer_methods_supported: ['header'],
        })
      if (route !== '/mcp')
        return json(res, 404, { error: 'Unknown endpoint.' })
      const challenge = {
        'WWW-Authenticate':
          'Bearer resource_metadata="' +
          auth.metadata.href +
          '", scope="' +
          readScope +
          ' ' +
          modelScope +
          '"',
      }
      const bearer = /^Bearer ([^\s]+)$/i.exec(req.headers.authorization || '')
      let scopes
      if (bearer) {
        try {
          scopes = await auth.verify(bearer[1])
        } catch {
          /* rejected */
        }
      }
      if (!scopes) {
        lastFailure = {
          time: new Date().toISOString(),
          stage: 'authentication',
        }
        return json(
          res,
          401,
          { error: 'A valid access token is required.' },
          challenge,
        )
      }
      if (!scopes.has(readScope))
        return json(res, 403, { error: 'Missing ' + readScope }, challenge)
      if (req.method !== 'POST')
        return json(
          res,
          405,
          { error: 'Use POST for stateless MCP.' },
          { Allow: 'POST' },
        )
      lastRequest = new Date().toISOString()
      const packets = []
      let bytes = 0
      for await (const chunk of req) {
        bytes += chunk.length
        if (bytes > 2 * 1024 * 1024)
          return json(res, 413, { error: 'MCP request exceeds 2 MiB.' })
        packets.push(chunk)
      }
      let body
      try {
        body = JSON.parse(Buffer.concat(packets))
      } catch {
        return json(res, 400, { error: 'Invalid JSON.' })
      }
      const server = new Server(
        { name: 'quick-scan', version: '1.0.0' },
        {
          capabilities: { tools: {} },
          instructions:
            'Use guide_read and reverse_feature_schema to model through the paired Quick Scan desktop. Lengths are mm. Confirm a feature status and use reverse_body_check before exporting.',
        },
      )
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
        enableJsonResponse: true,
      })
      server.setRequestHandler(ListToolsRequestSchema, async () => {
        const defs = await native.catalog()
        lastDiscovery = new Date().toISOString()
        return {
          tools: [
            ...defs
              .filter((t) => reads.has(t.name) || scopes.has(modelScope))
              .map((t) => withScopes(t, reads.has(t.name))),
            withScopes(connectionTool, true),
            withScopes(jobTool, true),
          ],
        }
      })
      server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
        if (
          !['quickscan_job', 'quickscan_connection'].includes(params.name) &&
          !reads.has(params.name) &&
          !scopes.has(modelScope)
        )
          return {
            isError: true,
            content: [
              {
                type: 'text',
                text: 'The quickscan.model permission is required.',
              },
            ],
          }
        try {
          return await execute(params.name, params.arguments || {}, scopes)
        } catch (e) {
          return { isError: true, content: [{ type: 'text', text: e.message }] }
        }
      })
      res.once('close', () => {
        void server.close().catch(() => {})
      })
      await server.connect(transport)
      await transport.handleRequest(req, res, body)
    } catch {
      lastFailure = { time: new Date().toISOString(), stage: 'MCP transport' }
      if (!res.headersSent)
        json(res, 500, { error: 'Quick Scan MCP request failed.' })
      else res.end()
    }
  })
  return { mcp, diagnostics }
}
const listen = (server, port) =>
  new Promise((ok, fail) => {
    server.once('error', fail)
    server.listen(port, '127.0.0.1', () => ok(server.address().port))
  })
module.exports = {gateway, oauth, listen}
