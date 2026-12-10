// SPDX-License-Identifier: AGPL-3.0-only
// The warning before the agent connection first comes on, in Settings or by a
// pairing link: from then on the person's data does not stay on this computer.
// Up while prefsStore's agentDataAsking is; nothing connects until "Connect the
// agent" is pressed, and Cancel, Escape or a click beside it leave it off. The
// answer "yes" is remembered in this browser.

import { usePrefs } from '../state/prefsStore'
import { useDismiss } from './useDismiss'

export function AgentDataWarning() {
  const asking = usePrefs((s) => s.agentDataAsking)
  const answer = usePrefs((s) => s.answerAgentData)
  useDismiss(asking, () => answer(false))

  if (!asking) return null
  return (
    <div className="modalback" onClick={() => answer(false)}>
      <div
        className="modal agentdata"
        data-ai-theme=""
        data-test="agent-data-warning"
        role="dialog"
        aria-modal="true"
        aria-labelledby="agent-data-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modalhead">
          <h2 id="agent-data-title">Share project data with an AI assistant?</h2>
          <button className="x" onClick={() => answer(false)} aria-label="Cancel">
            ×
          </button>
        </div>
        <p>
          A connected assistant can request measurements, reports, viewport images, file names
          and notes. It can also read files you open through its tools. <b>If the client uses a
          hosted model, the data it shares with that model goes to the provider.</b>
        </p>
        <p>
          Quick Scan connects through a helper on this computer. With the optional ChatGPT tunnel
          configured, the connected workspace can use the tools and document folder you authorize.
        </p>
        <p className="dim">
          Quick Scan remembers your choice on this device. You can turn off the connection in
          Settings → Agents.
        </p>
        <div className="modalfoot">
          <button data-test="agent-data-decline" onClick={() => answer(false)}>
            Cancel
          </button>
          <button className="primary" data-test="agent-data-accept" onClick={() => answer(true)}>
            Connect the agent
          </button>
        </div>
      </div>
    </div>
  )
}
