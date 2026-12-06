// SPDX-License-Identifier: AGPL-3.0-only
/** Original coordinate-plane glyphs; the highlighted sheet identifies the normal. */
export function PlaneTile({ axis }: { axis: 'x' | 'y' | 'z' }) {
  const sheets = { z: '4,20 14,15 24,20 14,25', x: '4,20 16,14 16,4 4,10', y: '4,20 16,26 16,16 4,10' }
  return <svg className="plane-tile-icon" viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">
    <path d="M4 20 24 29 M4 20 24 10 M4 20V5" fill="none" stroke="#777" strokeWidth=".8" />
    <polygon points={sheets[axis]} fill="#d5d0c6" stroke="#777" strokeWidth=".7" />
    <text x="25" y="31" fontSize="6" fill="#555">X</text><text x="25" y="11" fontSize="6" fill="#555">Y</text><text x="2" y="5" fontSize="6" fill="#555">Z</text>
  </svg>
}
