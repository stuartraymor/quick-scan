// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Stefan Hermann (CNC Kitchen) <stefan@cnckitchen.com>

// Imprint (Impressum) + privacy policy — German legal requirement
// (§ 5 DDG / Art. 13 DSGVO). Opened from the status strip.

import { plugins } from '../plugins/registry'
import { useStore } from '../state/store'
import { APP_VERSION } from '../version'
import { useDismiss } from './useDismiss'

export function ImprintModal() {
  const open = useStore((s) => s.imprintOpen)
  const close = useStore((s) => s.openImprint)

  // Escape closes it. Captured, so the workspace's own Escape handling — which
  // would discard the draft behind the dialog — never sees the key.
  useDismiss(open, () => close(false))

  if (!open) return null
  // The plugins' notices on the third-party software they ship.
  const notices = plugins().flatMap((p) => (p.notices ? [{ id: p.id, Notices: p.notices }] : []))
  return (
    <div className="modalback" onClick={() => close(false)}>
      <div className="modal imprint" onClick={(e) => e.stopPropagation()}>
        <div className="modalhead">
          <h2>About Quick Scan and privacy</h2>
          <button className="x" onClick={() => close(false)} aria-label="Close">
            ×
          </button>
        </div>
        <p className="dim" data-test="imprint-version">
          Quick Scan v{APP_VERSION} — based on ScanRuler by CNC Kitchen.
        </p>

        <h3>Project data on this device</h3>
        <p>
          Quick Scan processes scans and builds CAD models on your computer. It keeps preferences
          and recovery checkpoints locally. A checkpoint can include source scans and work in
          progress and can survive closing the app. Open the AI tab to restore or discard an
          available checkpoint.
        </p>
        <p>
          The Windows desktop app keeps recent file paths. Choose Clear in File → Recent Documents
          to remove that list. When Save replaces a Quick Scan project, the previous file is kept
          beside it with a <code>.bak</code> extension.
        </p>
        <h3>Optional AI connection</h3>
        <p>
          A connected AI assistant can request measurements, file names, notes and viewport images.
          A client that uses a hosted model can share that data with its provider. A configured
          ChatGPT connection can also open and save supported documents in the folder you authorize.
          You can turn off the connection in Settings → Agents.
        </p>
        <p>
          <a href="https://github.com/stuartraymor/quick-scan" target="_blank" rel="noopener noreferrer">
            Quick Scan project and release source
          </a>
        </p>

        <h3>Original ScanRuler website imprint</h3>
        <p>
          CNC Kitchen
          <br />
          Stefan Hermann
          <br />
          Bahnhofstr. 2
          <br />
          88145 Hergatz
          <br />
          Germany
        </p>
        <p>
          Email: <a href="mailto:contact@cnckitchen.com">contact@cnckitchen.com</a>
          <br />
          Phone: <a href="tel:+491752011824">+49 175 2011824</a>
          <br />
          <span className="dim">
            The phone number is for legal/business inquiries only — not for support.
          </span>
        </p>
        <p>
          EU Online Dispute Resolution platform:{' '}
          <a href="https://ec.europa.eu/consumers/odr" target="_blank" rel="noopener noreferrer">
            ec.europa.eu/consumers/odr
          </a>
        </p>

        {notices.length > 0 && (
          <>
            <h3>Third-party software</h3>
            {notices.map(({ id, Notices }) => (
              <Notices key={id} />
            ))}
          </>
        )}

        <h3>Original ScanRuler website privacy notice</h3>
        <p>
          Responsible party (Verantwortlicher gem. Art. 4 Abs. 7 DSGVO): Stefan Hermann,
          Bahnhofstr. 2, 88145 Hergatz, Germany.
        </p>
        <ul>
          <li>
            The original ScanRuler website notice identifies its host as Cloudflare (Cloudflare, Inc., 101 Townsend St, San
            Francisco, CA 94107, USA). When you visit this site, Cloudflare may process your IP
            address in server logs to deliver the site and protect it against attacks. Legal
            basis: Art. 6(1)(f) DSGVO (legitimate interest in providing the website). See{' '}
            <a
              href="https://www.cloudflare.com/privacypolicy/"
              target="_blank"
              rel="noopener noreferrer"
            >
              Cloudflare’s Privacy Policy
            </a>
            .
          </li>
          <li>This website does not use cookies, analytics, or any tracking technologies.</li>
          <li>
            This site contains links to external websites (e.g., GitHub, CNCKitchen.STORE,
            PayPal, Ko-fi). These sites have their own privacy policies, over which we have no
            control.
          </li>
          <li>
            Under the GDPR you have the right to access, rectification, erasure, restriction of
            processing, data portability, and the right to lodge a complaint with a supervisory
            authority.
          </li>
        </ul>
      </div>
    </div>
  )
}
