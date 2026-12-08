// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useState } from 'react'
import type { AgentSetupBridge, AgentSetupResult } from '../commands/agentSetup'

type Status = Awaited<ReturnType<NonNullable<AgentSetupBridge['status']>>>
type Props = {
  native:AgentSetupBridge; connected:boolean; enabled:boolean; hint:string
  working:boolean; setup:()=>Promise<void>; off:()=>void; result:AgentSetupResult|null; error:string|null
}
export function DesktopAIConnection({native,connected,enabled,hint,working,setup,off,result,error}:Props) {
  const [status,setStatus]=useState<Status|null>(null)
  const [id,setId]=useState(''), [key,setKey]=useState('')
  const [busy,setBusy]=useState(false), [message,setMessage]=useState('')
  const [issuer,setIssuer]=useState(''),[resource,setResource]=useState(''),[subject,setSubject]=useState('')
  const [edit,setEdit]=useState(false)
  useEffect(()=>{
    if(!native.status)return
    let active=true, timer:ReturnType<typeof setTimeout>
    const read=async()=>{
      try{const next=await native.status!();if(active)setStatus(next)}
      catch{if(active)setStatus(null)}
      finally{if(active)timer=setTimeout(read,2000)}
    }
    void read()
    return ()=>{active=false;clearTimeout(timer)}
  },[native])
  const run=async(operation:()=>Promise<unknown>)=>{
    setBusy(true);setMessage('')
    try{await operation()}
    catch(e){setMessage(e instanceof Error?e.message:'Connection setup failed. Try again.')}
    finally{setBusy(false)}
  }
  const enroll=(manual:boolean)=>run(async()=>{
    if(await native.configureCloud?.(id.trim(),key.trim(),manual?{issuer:issuer.trim(),resource:resource.trim(),subject:subject.trim()}:undefined)){setKey('');setId('');setEdit(false)}
  })
  return <>
    <b>Connect Quick Scan</b>
    <p>The connector starts on this computer and reconnects when you reopen Quick Scan.</p>
    <div className="toolrow">
      <button data-test="ai-setup" className="primary" disabled={working} onClick={()=>void setup()}>{working?'Connecting…':connected?'Refresh client setup':'Connect AI'}</button>
      {enabled&&<button onClick={off}>Disconnect</button>}
      <span role="status" data-test="ai-status">{enabled?(connected?'Desktop connected':hint):'Connection off'}{connected&&status?.tools?' · '+status.tools+' native tools':''}</span>
    </div>
    {error&&<p role="alert" data-test="ai-setup-error">{error}</p>}
    {result&&<div data-test="ai-setup-results" aria-live="polite">{result.apps.map(app=><p key={app.app} data-test={'ai-setup-'+app.app.toLowerCase().replaceAll(' ','-')}><b>{app.app}</b> {['added','updated'].includes(app.status)?'✓ ':''}· {app.detail}</p>)}</div>}
    {status?.error&&<p role="alert">{status.error}</p>}
    {native.configureCloud&&<details data-test="ai-cloud">
      <summary>ChatGPT workspace · {status?.lastRequest?'Authenticated request received':status?.tunnel==='ready'?'Tunnel ready':status?.configured?status.tunnel:'Set up'}</summary>
      <p>Register Quick Scan once in your ChatGPT workspace. Quick Scan starts the private tunnel for you on subsequent launches.</p>
      <div className="toolrow">
        <button onClick={()=>void run(()=>native.openAccount!('tunnels'))}>Open tunnel settings</button>
        <button onClick={()=>void run(()=>native.openAccount!('plugins'))}>Open ChatGPT plugins</button>
      </div>
      {(!status?.configured||edit)?<>
        <p>Use the tunnel ID, restricted runtime key and OAuth settings supplied by your workspace administrator. Windows encrypts the saved credentials for your account.</p>
        <label>Tunnel ID <input aria-label="Tunnel ID" value={id} placeholder="tunnel_…" onChange={e=>setId(e.target.value)}/></label>
        <label>Runtime key <input type="password" aria-label="Runtime key" autoComplete="off" value={key} onChange={e=>setKey(e.target.value)}/></label>
        <div><label>OAuth issuer <input value={issuer} placeholder="https://…" onChange={e=>setIssuer(e.target.value)}/></label></div>
        <div><label>Resource URL <input value={resource} placeholder="https://…" onChange={e=>setResource(e.target.value)}/></label></div>
        <div><label>Authorized user subject <input value={subject} onChange={e=>setSubject(e.target.value)}/></label></div>
        <div className="toolrow"><button disabled={!connected||busy||![id,key,issuer,resource,subject].every(v=>v.trim())} onClick={()=>void enroll(true)}>Choose project folder and connect</button>
        <button disabled={!connected||busy||!id.trim()||!key.trim()} onClick={()=>void enroll(false)}>Import OAuth profile instead</button></div>
        <small>In ChatGPT Plugins, add a custom MCP server, select this tunnel and choose OAuth.</small>
      </>:<>
        <p role="status">Tunnel {status.tunnel}. {status.lastRequest?'Last authenticated request '+new Date(status.lastRequest).toLocaleString()+'.':'Waiting for an authenticated workspace request.'} {status.lastTool&&'Last completed tool: '+status.lastTool}</p>
        <div className="toolrow">
          <button disabled={!connected||busy} onClick={()=>void run(()=>native.retryCloud!())}>Reconnect tunnel</button>
          <button disabled={busy} onClick={()=>setEdit(true)}>Change workspace</button>
          <button disabled={busy} onClick={()=>void run(()=>native.forgetCloud!())}>Forget workspace</button>
        </div>
      </>}
      {message&&<p role="alert">{message}</p>}
    </details>}
  </>
}
