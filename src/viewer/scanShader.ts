// SPDX-License-Identifier: AGPL-3.0-only
// The scan's material, amended: one onBeforeCompile that splices every layer
// the scan is drawn with into the standard shader, in the order they stack.

import type { SurfaceContact } from './surfaceContact'
import type * as THREE from 'three'
import { BACKFACE_GLSL_FRAGMENT, BACKFACE_GLSL_PREAMBLE, type BackfaceUniforms } from './backfaceTint'
import { FIELD_GLSL_FRAGMENT, FIELD_GLSL_PREAMBLE, FIELD_GLSL_VERTEX, FIELD_GLSL_VERTEX_BODY, type FieldRampUniforms } from './fieldRamp'
import { DEFLECT_GLSL_VERTEX, DEFLECT_GLSL_VERTEX_BODY, type DeflectionUniform } from './deflection'
import { PAINT_GLSL_FRAGMENT, PAINT_GLSL_PREAMBLE, PAINT_GLSL_VERTEX, PAINT_GLSL_VERTEX_BODY, type PaintUniform } from './paintTint'
import { TINT_GLSL_FRAGMENT, TINT_GLSL_PREAMBLE, TINT_GLSL_VERTEX, TINT_GLSL_VERTEX_BODY, type SurfaceOwnUniform, type SurfaceUniform } from './regionTint'
import { spliceScreenCoverage, spliceWireframe, type WireUniforms } from './surfaceModes'

/** The uniform objects the amendments read — the scene's own, held for its
 *  lifetime; their values change, the objects do not. */
export interface ScanShaderUniforms {
  contact?: SurfaceContact['uniforms']
  backface: BackfaceUniforms
  fieldOverPaint?: { value: number }
  paintColor: PaintUniform
  surfaceColor: SurfaceUniform
  surfaceOwn: SurfaceOwnUniform
  deflect: DeflectionUniform
  wire: WireUniforms
  draftAxis?: THREE.IUniform<number>
  screenCoverage?: THREE.IUniform<number>
  depthOffset: { value: number }
  /** The live map's ramp, read per fragment (see fieldRamp.ts). */
  field: FieldRampUniforms
}

/**
 * The scan material's shader amendments: the sharp border of the element
 * tints (see regionTint.ts), the hand-marking's tint (see paintTint.ts),
 * back-face flagging (see backfaceTint.ts), the mesh mode's edges (see
 * surfaceModes.ts) and the map played as motion (see deflection.ts).
 * Folded into one patch here because a material has a single
 * onBeforeCompile.
 *
 * Back faces are flagged in the shader rather than by drawing the mesh a
 * second time with the faces flipped, because the second pass would have to
 * be the same million triangles again — and because a front-face-only main
 * pass would take the inside of the part out of reach of the raycaster,
 * which is what picking, hovering and the brush all run on. The order the
 * lines run in is the order the layers stack: the region border is cut
 * first, the flag goes over it — a tinted back face is a warning, not a
 * surface — and the marking has the last word. A gesture that reaches
 * through the part marks the far side of the wall as well, and marking
 * that hid under the flag would be marking the user cannot see.
 */
export function patchScanShader(material: THREE.Material, u: ScanShaderUniforms): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uBackfaceTint = u.backface.uBackfaceTint
    shader.uniforms.uBackfaceColor = u.backface.uBackfaceColor
    shader.uniforms.uFieldOverPaint = u.fieldOverPaint ?? { value: 0 }
    shader.uniforms.uPaintColor = u.paintColor
    shader.uniforms.uSurfaceColor = u.surfaceColor
    shader.uniforms.uSurfaceOwn = u.surfaceOwn
    shader.uniforms.uDeflect = u.deflect
    shader.uniforms.uScanDraftAxis = u.draftAxis ?? { value: 0 }
    shader.uniforms.uScanDepthOffset = u.depthOffset
    Object.assign(shader.uniforms, u.field, u.contact)
    shader.vertexShader =
      '#ifdef SCAN_REFERENCE_DRAFT\nattribute vec3 draftNormal; flat varying vec4 vScanDraft;\n#endif\nuniform float uScanDepthOffset;\n' +
      TINT_GLSL_VERTEX +
      FIELD_GLSL_VERTEX +
      PAINT_GLSL_VERTEX +
      DEFLECT_GLSL_VERTEX +
      shader.vertexShader
        .replace(
          '#include <color_vertex>',
          `#include <color_vertex>
        ${TINT_GLSL_VERTEX_BODY}
        ${FIELD_GLSL_VERTEX_BODY}
        ${PAINT_GLSL_VERTEX_BODY}`,
        )
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n #ifdef SCAN_REFERENCE_DRAFT
          vec3 viewNormal = normalize(normalMatrix * draftNormal);
          float light = 0.5132 + dot(viewNormal, vec3(-0.0977, 0.2162, 0.5378));
          vScanDraft = vec4(draftNormal, clamp(light, 0.0, 1.0));
        #endif\n\t${DEFLECT_GLSL_VERTEX_BODY}`)
        .replace('#include <project_vertex>', `
          #include <project_vertex>
          if (uScanDepthOffset > 0.0 && gl_Position.w > 0.0 && gl_Position.z < gl_Position.w) {
            vec4 offsetClip = projectionMatrix * (mvPosition - vec4(0.0, 0.0, uScanDepthOffset, 0.0));
            // Keep the real scan silhouette, including at the far clip plane.
            gl_Position.z = min(gl_Position.w * 0.999999, offsetClip.z * gl_Position.w / offsetClip.w);
          }
        `)
    shader.fragmentShader =
      '#ifdef SCAN_REFERENCE_DRAFT\nflat varying vec4 vScanDraft; uniform int uScanDraftAxis;\n#endif\nuniform sampler2D contactDepth, contactLift; uniform float contactScale; uniform bool extractMarkShaded, fitMarkShaded, contactStipple;\n' +
      'uniform float uFieldOverPaint;\n' + BACKFACE_GLSL_PREAMBLE +
      PAINT_GLSL_PREAMBLE +
      TINT_GLSL_PREAMBLE +
      FIELD_GLSL_PREAMBLE +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        ${TINT_GLSL_FRAGMENT}
        ${FIELD_GLSL_FRAGMENT}
        ${BACKFACE_GLSL_FRAGMENT}
        if (uFieldOverPaint < 0.5 || vFieldW < 0.002) { ${PAINT_GLSL_FRAGMENT} }`,
      ).replace('#include <opaque_fragment>', `
        #if defined(SCAN_REFERENCE_LIGHTING) && !defined(SCAN_REFERENCE_DRAFT)
          if (gl_FrontFacing && uSurfaceOwn < 0.5 && vTint < 0.998 && vPaint < 0.998 && vFieldW < 0.002) {
            // The reference scan uses a camera-relative diffuse light and a
            // narrower white highlight. Coefficients are in display RGB.
            vec3 facetNormal = normalize(normal);
            float diffuse = 0.39025 + max(dot(facetNormal, vec3(-0.07364, 0.16705, 0.42254)), 0.0);
            float highlight = 0.1541 * pow(max(dot(facetNormal, vec3(-0.08536, 0.18154, 0.97967)), 0.0), 48.58);
            vec3 litScan = vec3(1.0, 0.97463, 0.90678) * diffuse + highlight;
            outgoingLight = sRGBTransferEOTF(vec4(litScan, 1.0)).rgb;
          }
        #endif
        // White identifies a marking before fitting. In the shaded fit, exposed
        // marked scan takes the matte blue-grey finish of the native preview.
        bool shadedMark = extractMarkShaded || fitMarkShaded;
        if (shadedMark && vPaint > 0.998 && vFieldW < 0.002) {
          vec3 facet = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
          float diffuse = max(dot(facet, normalize(vec3(-0.45, 0.4, 0.8))), 0.0);
          outgoingLight = vec3(0.130, 0.273, 0.377) * (0.34 + 0.66 * diffuse);
        }
        #ifdef SCAN_SURFACE_CROSSING
          // Scan or design surface, by which is nearer — judged against the
          // surface itself, not the facet it is drawn as, and settled for
          // the whole pixel (see surfaceContact.ts).
          ivec2 contactPixel = ivec2(gl_FragCoord.xy);
          float facetDepth = texelFetch(contactDepth, contactPixel, 0).r;
          float scanDepth = gl_FragCoord.z;
          if (facetDepth < 1.0) {
            vec2 contact = texelFetch(contactLift, contactPixel, 0).rg * contactScale;
            float clear = contact.g + 4e-7;
            bool proud = scanDepth < facetDepth - contact.r;
            // Every other pixel of the scan in front of the surface is left to
            // the surface behind it.
            if (contactStipple && proud && ((contactPixel.x + contactPixel.y) & 1) == 1) discard;
            scanDepth = proud ? min(scanDepth, facetDepth - clear) : max(scanDepth, facetDepth + clear);
          }
          gl_FragDepth = clamp(scanDepth, 0.0, 1.0);
        #endif
        if (uExtractTolerance >= 0.0 && vFieldW > 0.99) {
          // A polished scan finish otherwise turns the tolerance bands white.
          // Preserve the hue while shading the surface by its facing angle.
          outgoingLight = fieldRampColor(vLastCorner) * (0.65 + 0.35 * abs(normal.z));
        }
        #ifdef SCAN_REFERENCE_DRAFT
          // The native flat-shaded facet takes the normal of its last vertex.
          float slope = uScanDraftAxis == 1 ? vScanDraft.x : uScanDraftAxis == 2 ? vScanDraft.y : vScanDraft.z;
          vec3 draft = slope >= 0.0 ? vec3(vScanDraft.w, 0.0, 0.0) : vec3(0.0, 0.0, vScanDraft.w);
          outgoingLight = sRGBTransferEOTF(vec4(draft, 1.0)).rgb;
        #endif
        #include <opaque_fragment>`)
    if (u.screenCoverage) spliceScreenCoverage(shader, u.screenCoverage)
    spliceWireframe(shader, u.wire)
  }
}
