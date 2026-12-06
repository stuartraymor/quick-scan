// SPDX-License-Identifier: AGPL-3.0-only
/** Background Chrome schedules asynchronous canvas encoders at idle, which
 * can delay a requested picture by a second even after drawing is complete. */
export async function canvasPng(canvas: HTMLCanvasElement | OffscreenCanvas): Promise<Blob> {
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
    let snapshot: HTMLCanvasElement
    if ('toDataURL' in canvas) snapshot = canvas
    else {
      snapshot = document.createElement('canvas')
      snapshot.width = canvas.width
      snapshot.height = canvas.height
      const context = snapshot.getContext('2d')
      if (!context) throw new Error('Cannot copy this canvas for PNG encoding.')
      context.drawImage(canvas, 0, 0)
    }
    const uri = snapshot.toDataURL('image/png')
    const prefix = 'data:image/png;base64,'
    if (!uri.startsWith(prefix)) throw new Error('Cannot encode this canvas as PNG.')
    const binary = atob(uri.slice(prefix.length))
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < bytes.length; i++) bytes[i] = binary.charCodeAt(i)
    return new Blob([bytes], { type: 'image/png' })
  }
  if ('convertToBlob' in canvas) return canvas.convertToBlob({ type: 'image/png' })
  return new Promise((resolve, reject) => canvas.toBlob(
    blob => blob ? resolve(blob) : reject(new Error('Cannot encode this canvas as PNG.')), 'image/png'))
}
