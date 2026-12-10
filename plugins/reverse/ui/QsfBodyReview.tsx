// SPDX-License-Identifier: AGPL-3.0-only
import { createRoot } from 'react-dom/client'
import { saveFile } from '../../../src/app/exports'
import { fileSafe } from '../../../src/core/project/manifest'
import type { QsfBodyReview } from '../app/qsfProject'
import './qsfBodyReview.css'

export const reviewQsfBodies: QsfBodyReview = (files, omissions, canOpen, unavailable) => new Promise(resolve => {
  const dialog = document.createElement('dialog')
  dialog.className = 'qsf-body-review'
  dialog.setAttribute('aria-label', 'Import QSF project')
  dialog.dataset.test = 'qsf-body-review'
  document.body.appendChild(dialog)
  const root = createRoot(dialog)
  dialog.addEventListener('close', () => {
    const accepted = dialog.returnValue === 'open'
    root.unmount()
    dialog.remove()
    resolve(accepted)
  }, { once: true })
  root.render(<>
    <h2>Import QSF project</h2>
    <p>{canOpen ? 'Quick Scan can open the scan. The following items will be omitted from the model.' : 'This project has no readable scan. The following items cannot be opened directly.'}</p>
    <ul>{omissions.map((text, i) => <li key={i}>{text}</li>)}</ul>
    {unavailable > 0 && <p>{unavailable === 1 ? 'One imported CAD item has' : `${unavailable} imported CAD items have`} no recoverable embedded geometry.</p>}
    {files.length > 0 && <p>Save the embedded geometry as Parasolid (.x_b). To bring it into Quick Scan, convert it to STEP in a compatible CAD application, then choose Import CAD.</p>}
    {files.map(file => <div className="qsf-body-file" key={file.record}><span>{file.name}{file.bodyCount > 1 && ` · ${file.bodyCount} bodies`}</span>
      <button onClick={() => {
        const stem = fileSafe(file.name.split(/[\\/]/).pop()?.replace(/\.[^.]+$/, '') || 'body').slice(0, 100)
        saveFile(`body-${file.record + 1}-${stem || 'CAD'}.x_b`, new Blob(file.parts.map(part => Uint8Array.from(part)), { type: 'application/octet-stream' }))
      }} aria-label={`Save Parasolid for ${file.name}`}>Save .x_b</button></div>)}
    <footer>
      <button autoFocus onClick={() => dialog.close()}>{canOpen ? 'Cancel' : 'Close'}</button>
      {canOpen && <button onClick={() => dialog.close('open')}>Open supported items</button>}
    </footer>
  </>)
  dialog.showModal()
})
