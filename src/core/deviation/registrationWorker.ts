// SPDX-License-Identifier: AGPL-3.0-only
import { fineRegistration, type FineRegistrationInput } from './registration'

self.onmessage = ({ data }: MessageEvent<FineRegistrationInput>) => {
  try {
    self.postMessage({ result: fineRegistration(data) })
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : String(error) })
  }
}
