// SPDX-License-Identifier: AGPL-3.0-only
/** Materials disposed one frame late.
 *
 *  three.js destroys a shader program when the last material using it is
 *  disposed. A mark rebuilt with a fresh material of the same kind — the
 *  selection stroke on every zoom step, a fitted preview each time it refits —
 *  so destroyed its program just before the replacement asked for the same
 *  one, and the shader was compiled and linked again, several milliseconds a
 *  time (1.3.76). Retired here instead, the old material keeps the program
 *  alive through the next frame, in which the replacement finds it in three's
 *  cache; `flush` after that frame's render disposes the old ones. */
export interface Disposable {
  dispose(): void
}

export class MaterialRetirement {
  private held: Disposable[] = []

  /** Dispose `material` after the next render, not now. */
  retire(material: Disposable): void {
    this.held.push(material)
  }

  /** How many wait for the next render. */
  get pending(): number {
    return this.held.length
  }

  /** After a render: the replacements hold their programs now. */
  flush(): void {
    if (this.held.length === 0) return
    const held = this.held
    this.held = []
    for (const m of held) m.dispose()
  }
}
