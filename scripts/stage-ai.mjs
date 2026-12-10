// SPDX-License-Identifier: AGPL-3.0-only
// Build the same offline desktop connector for the installer and source release.
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import path from 'node:path'

export async function stageAI(root, evidence) {
  const { version } = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'))
  const catalog = JSON.parse(await readFile(path.join(root, 'mcp', 'src', 'commands.json'), 'utf8'))
  if (catalog.app !== version) throw new Error('The bundled MCP command catalog must match Quick Scan ' + version + '. Regenerate it with the mcpCommands test.')
  const out = path.resolve(evidence, 'quick-scan-ai')
  const mcp = path.join(out, 'mcp')
  await mkdir(mcp, {recursive:true})
  for (const name of ['src','bin','LICENSE','package.json','package-lock.json'])
    await cp(path.join(root,'mcp',name),path.join(mcp,name),{recursive:true})
  execFileSync('cmd.exe',['/d','/c','npm ci --omit=dev --ignore-scripts --no-audit --no-fund'],{cwd:mcp,windowsHide:true,stdio:'inherit'})
  await cp(path.join(root,'ai-connector'),path.join(out,'ai-connector'),{recursive:true})
  const archive = path.resolve(evidence,'tunnel-client-v0.0.22-windows-amd64.zip')
  const data = process.env.QUICKSCAN_TUNNEL_ARCHIVE ? await readFile(process.env.QUICKSCAN_TUNNEL_ARCHIVE) : await (async()=>{
    const reply=await fetch('https://github.com/openai/tunnel-client/releases/download/v0.0.22/tunnel-client-v0.0.22-windows-amd64.zip')
    if(!reply.ok) throw Error('Tunnel client download failed: '+reply.status)
    return Buffer.from(await reply.arrayBuffer())
  })()
  if(createHash('sha256').update(data).digest('hex')!=='20dc25781971fdb99e6fe60fcdd154f1f1b49f4159438f5f63bb0e5e685727b1')throw Error('Tunnel client archive checksum mismatch.')
  await writeFile(archive,data)
  await mkdir(path.join(out,'tunnel'),{recursive:true})
  execFileSync('tar.exe',['-xf',archive,'-C',path.join(out,'tunnel')],{windowsHide:true})
  const binaryHash='5c976096e04e5c2c1f091938926234cc9fbebfe9787ddd149351b3b0ecc707b5'
  const hash = bytes => createHash('sha256').update(bytes).digest('hex')
  let node=await readFile(process.execPath)
  if(hash(node)!==binaryHash){
    const reply=await fetch('https://nodejs.org/dist/v24.20.0/win-x64/node.exe')
    if(!reply.ok)throw Error('Node runtime download failed')
    node=Buffer.from(await reply.arrayBuffer())
  }
  if(hash(node)!==binaryHash)throw Error('Node runtime checksum mismatch')
  await writeFile(path.join(out,'node.exe'),node)
  await cp(path.join(root,'ai-connector/NODE-LICENSE.txt'),path.join(out,'NODE-LICENSE.txt'))
  return out
}
