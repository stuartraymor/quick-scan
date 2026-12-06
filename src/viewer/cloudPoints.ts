// SPDX-License-Identifier: AGPL-3.0-only
import * as THREE from 'three'
import { patchPaintTint, type PaintUniform } from './paintTint'

/** Scan and section samples are round screen-sized marks regardless of camera distance. */
export function cloudPointMaterial(color: THREE.ColorRepresentation, size: number, paint?: PaintUniform): THREE.PointsMaterial {
  const material = new THREE.PointsMaterial({ color, size, sizeAttenuation: false, toneMapped: false })
  if (paint) patchPaintTint(material, paint)
  const applyPaint = material.onBeforeCompile.bind(material)
  material.customProgramCacheKey = () => paint ? 'cloud-selection' : 'cloud-section'
  material.onBeforeCompile = (shader, renderer) => {
    applyPaint(shader, renderer)
    shader.fragmentShader = shader.fragmentShader.replace('#include <alphatest_fragment>', `
      if (distance(gl_PointCoord, vec2(0.5)) > 0.5) discard;
      #include <alphatest_fragment>
    `)
  }
  return material
}
