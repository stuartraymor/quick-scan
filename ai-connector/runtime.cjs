// SPDX-License-Identifier: AGPL-3.0-only
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { randomUUID } = require('node:crypto')
const { spawn } = require('node:child_process')
const { startNative } = require('./native.cjs')
const { gateway, oauth, listen } = require('./server.cjs')

function createRuntime({ sharedDir, pair, safeStorage, tunnelExe }) {
  const settings = path.join(sharedDir, 'chatgpt-connection.bin')
  let local, remote, child, http, diagnostics, healthFile, queue = Promise.resolve()
  let localError = '', cloudError = '', desired = false, closing = false
  const serialize = task => { const next = queue.then(task); queue = next.catch(()=>{}); return next }
  function readProfile() {
    if (!fs.existsSync(settings)) return null
    return JSON.parse(safeStorage.decryptString(fs.readFileSync(settings)))
  }
  async function stopCloud() {
    const proc = child
    child = null
    if (proc) proc.kill()
    if (http) { http.close(); http.closeAllConnections(); http=null }
    diagnostics=null
    if (healthFile) { fs.rmSync(healthFile,{force:true}); healthFile=null }
    if (remote) { const previous=remote; remote=null; await previous.close() }
  }
  async function connectCloud() {
    await stopCloud()
    cloudError=''
    const profile=readProfile()
    if (!profile || !desired || closing) return
    const auth=await oauth(profile.oauth)
    const current=pair()
    remote=await startNative(profile.folder,current.port,current.token)
    const service=gateway(remote,auth)
    http=service.mcp
    diagnostics=service.diagnostics
    const port=await listen(http,0)
    if (!desired || closing) { await stopCloud(); return }
    healthFile=path.join(os.tmpdir(),'quick-scan-health-'+randomUUID())
    const args=['run','--control-plane.tunnel-id',profile.id,'--control-plane.api-key','env:CONTROL_PLANE_API_KEY',
      '--mcp.server-url','http://127.0.0.1:'+port+'/mcp','--mcp.oauth-trusted-origin',new URL(profile.oauth.issuer).origin,
      '--mcp.oauth-trusted-origin',new URL(profile.oauth.resource).origin,'--health.listen-addr','127.0.0.1:0','--health.url-file',healthFile]
    const proc=spawn(tunnelExe,args,{stdio:'ignore',windowsHide:true,env:{SystemRoot:process.env.SystemRoot,USERPROFILE:process.env.USERPROFILE,
      LOCALAPPDATA:process.env.LOCALAPPDATA,APPDATA:process.env.APPDATA,TEMP:os.tmpdir(),TMP:os.tmpdir(),CONTROL_PLANE_API_KEY:profile.key}})
    child=proc
    const failed=()=>{ if(child===proc){cloudError='The tunnel stopped. Check the tunnel ID and runtime key, then reconnect.';void serialize(stopCloud)} }
    proc.once('error',failed);proc.once('exit',failed)
  }
  async function startCloudSafely(){
    try {await connectCloud()} catch(e){cloudError=e.message;await stopCloud()}
  }
  function setEnabled(enabled) {
    desired=enabled
    return serialize(async()=>{
      if(!desired||closing){await stopCloud();if(local){const previous=local;local=null;await previous.close()}return}
      if(local)return
      try {
        const current=pair()
        fs.mkdirSync(sharedDir,{recursive:true})
        local=await startNative(sharedDir,current.port,current.token)
        localError=''
      } catch(e){localError=e.message;return}
      await startCloudSafely()
    })
  }
  async function saveProfile({id,key,folder,oauth:profile}) {
    if(!desired||closing)throw Error('Connect Quick Scan first.')
    if(!/^tunnel_[A-Za-z0-9_-]{1,128}$/.test(id)||typeof key!=='string'||!key.trim()||key.length>4096)throw Error('Enter a valid tunnel ID and runtime key.')
    if(!safeStorage.isEncryptionAvailable())throw Error('Windows credential encryption is unavailable.')
    const approved=fs.realpathSync(folder)
    await oauth(profile)
    // Only store the four public OAuth settings and the protected runtime key.
    const fields=Object.fromEntries(['issuer','jwks','resource','subject'].map(k=>[k,profile[k]]))
    await serialize(async()=>{
      if(!desired||closing)throw Error('Connect Quick Scan first.')
      fs.mkdirSync(sharedDir,{recursive:true})
      const tmp=settings+'.'+randomUUID()+'.tmp'
      try{fs.writeFileSync(tmp,safeStorage.encryptString(JSON.stringify({id,key:key.trim(),folder:approved,oauth:fields})),{flag:'wx'});fs.renameSync(tmp,settings)}
      finally{fs.rmSync(tmp,{force:true})}
      await startCloudSafely()
    })
  }
  async function status() {
    const configured=fs.existsSync(settings)
    let info
    try{info=await local?.status()}catch{localError='The local connector stopped. Disconnect and connect again.'}
    let ready=false
    if(child&&healthFile&&fs.existsSync(healthFile)){
      try{const url=new URL(fs.readFileSync(healthFile,'utf8').trim())
        if(url.protocol==='http:'&&url.hostname==='127.0.0.1')ready=(await fetch(new URL('/readyz',url),{signal:AbortSignal.timeout(1000),redirect:'error'})).ok
      }catch{/* A starting tunnel has no readiness response yet. */}
    }
    const activity=diagnostics ? await diagnostics().catch(()=>null) : null
    return {local:info?.connector||(localError?'failed':desired?'starting':'off'),desktop:info?.desktop||'disconnected',
      tools:info?.nativeTools||0,configured,tunnel:cloudError?'failed':ready?'ready':child?'connecting':configured?'off':'setup',
      lastRequest:activity?.lastAuthenticatedRequest||null,lastTool:activity?.lastCompletedTool?.tool||null,error:localError||cloudError}
  }
  return {setEnabled,status,saveProfile,retry:()=>serialize(startCloudSafely),
    forget:()=>serialize(async()=>{await stopCloud();fs.rmSync(settings,{force:true});cloudError=''}),
    close:()=>{closing=true;desired=false;if(child)child.kill();return setEnabled(false)}}
}
module.exports={createRuntime}
