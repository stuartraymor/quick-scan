import * as THREE from 'three'

// The scan and a surface modelled on it are two opaque skins a hair apart.
// Which one shows at a pixel is the depth test and nothing else: the scan
// where it stands proud of the surface, the surface where the scan dips
// under it, with a crisp boundary where they cross.
//
// A design surface is drawn in flat facets, though, and on a curved face a
// facet sits a chord's sagitta off the surface it stands for — as much as
// the scan's own noise. Tested against the facets, the crossing follows the
// tessellation in stripes. So a second camera layer records, per pixel, the
// depth of the facet drawn there and how far the true surface is from it,
// and the scan decides against the true surface which side it is on. It then
// takes a depth clear of the facet on that side, so the depth test agrees at
// every sample of the pixel: under multisampling a tilted facet's depth
// differs sample to sample by more than the gap being judged, and a scan
// left at its own depth would win some samples and lose others — a blur
// where there should be an edge. The surface, its edges and everything
// drawn on its faces keep the depths they have.
const contactLayer = 30

/** The largest facet turn still read as curvature. Past it the normals of a
 *  triangle differ because an edge was smoothed over, not because the face
 *  bends, and the facet is taken as it is. Measured as 1 − |N|, the
 *  shortfall of the interpolated normal: 0.03 is a facet turning 28°. */
const CREASE_START = 0.03
const CREASE_END = 0.08

const liftVertex = /* glsl */ `
  #include <clipping_planes_pars_vertex>
  uniform vec3 liftOrigin;
  varying vec3 vLiftNormal;
  varying vec3 vLiftPosition;
  varying float vLiftPlane;
  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    // In the camera's frame, about a point amid the part: the sums below are
    // differences of large numbers otherwise. The normal matrix keeps the
    // normals true on a primitive drawn as a stretched unit shape.
    vLiftNormal = normalize(normalMatrix * normal);
    vLiftPosition = mvPosition.xyz - liftOrigin;
    // The tangent plane at the vertex, as its offset along the normal.
    vLiftPlane = dot(vLiftNormal, vLiftPosition);
    gl_Position = projectionMatrix * mvPosition;
    #include <clipping_planes_vertex>
  }
`

// A point p of a triangle whose corners v_i carry the surface's normals n_i
// lies under the surface by half the blend of its heights under the three
// tangent planes: 0.5 Σ b_i n_i·(v_i − p). On an arc that is the sagitta to
// second order. The sum is two interpolated values, Σ b_i n_i·v_i and
// (Σ b_i n_i)·p, so it needs nothing of the triangle but its varyings.
const liftFragment = /* glsl */ `
  #include <clipping_planes_pars_fragment>
  uniform float liftUnit;
  uniform float depthSpan;
  varying vec3 vLiftNormal;
  varying vec3 vLiftPosition;
  varying float vLiftPlane;
  void main() {
    #include <clipping_planes_fragment>
    float lift = 0.5 * (vLiftPlane - dot(vLiftNormal, vLiftPosition));
    float bend = length(vLiftNormal);
    lift *= 1.0 - smoothstep(${CREASE_START.toFixed(3)}, ${CREASE_END.toFixed(3)}, 1.0 - bend);
    // Along the line of sight the surface is nearer by the lift over the
    // cosine of its tilt. Near the silhouette the facets' outline is the
    // limit of what is drawn, so the tilt is held off edge-on.
    float facing = vLiftNormal.z / max(bend, 1e-6);
    float towards = lift / (facing < 0.0 ? min(facing, -0.2) : max(facing, 0.2));
    // How far the facet's depth strays from its value at the pixel's centre
    // within the pixel: the samples lie inside half a pixel of it.
    float stray = 0.5 * (abs(dFdx(gl_FragCoord.z)) + abs(dFdy(gl_FragCoord.z))) * depthSpan;
    gl_FragColor = vec4(towards / liftUnit, stray / liftUnit, 0.0, 1.0);
  }
`

export class SurfaceContact {
  private target?: THREE.WebGLRenderTarget
  private size = new THREE.Vector2()
  private supported: boolean | null = null
  private readonly liftMaterial = new THREE.ShaderMaterial({
    vertexShader: liftVertex,
    fragmentShader: liftFragment,
    uniforms: { liftUnit: { value: 1 }, depthSpan: { value: 1 }, liftOrigin: { value: new THREE.Vector3() } },
    side: THREE.DoubleSide,
    clipping: true,
    blending: THREE.NoBlending,
  })
  readonly uniforms = {
    /** Per pixel, the window depth of the nearest design surface's facet; 1
     *  where there is none. */
    contactDepth: { value: null as THREE.DepthTexture | null },
    /** Per pixel, how far that surface lies in front of its facet (red) and
     *  how far the facet's depth strays within the pixel (green). */
    contactLift: { value: null as THREE.Texture | null },
    /** One unit of contactLift as window depth; zero while nothing is recorded. */
    contactScale: { value: 0 },
    fitMarkShaded: { value: false },
    /** The scan in front of a surface is drawn through a checkerboard: the
     *  see-through mesh of QUICKSURFACE's Auto Freeform preview. */
    contactStipple: { value: false },
    extractMarkShaded: { value: false },
  }

  /** Whether the scan is to be judged against the recorded surfaces this frame. */
  get active(): boolean { return this.uniforms.contactScale.value > 0 }

  capture(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.OrthographicCamera, radius: number, visible: boolean): void {
    this.uniforms.fitMarkShaded.value = false
    this.uniforms.contactStipple.value = false
    this.uniforms.contactScale.value = 0
    if (!visible || radius <= 0) return
    this.supported ??= renderer.capabilities.isWebGL2 !== false &&
      (renderer.extensions.has('EXT_color_buffer_half_float') || renderer.extensions.has('EXT_color_buffer_float'))
    const surfaces: THREE.Mesh<THREE.BufferGeometry, THREE.Material>[] = []
    scene.traverseVisible(object => {
      if (!object.layers.test(camera.layers)) return
      if (!(object instanceof THREE.Mesh) || !object.userData.scanContact) return
      const m = object.material
      if (!Array.isArray(m) && m.visible && m.colorWrite && m.depthTest && m.opacity > 0 && !m.userData.freeformAnalysis) surfaces.push(object)
    })
    if (!surfaces.length) return
    this.uniforms.fitMarkShaded.value = surfaces.some(surface => surface.userData.fitSurface)
    // Without a float target the scan is tested against the facets as drawn.
    if (!this.supported) return
    renderer.getDrawingBufferSize(this.size)
    if (!this.target) {
      this.target = new THREE.WebGLRenderTarget(this.size.x, this.size.y, {
        type: THREE.HalfFloatType,
        format: THREE.RGBAFormat,
        colorSpace: THREE.NoColorSpace,
        minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
        depthTexture: new THREE.DepthTexture(this.size.x, this.size.y, THREE.UnsignedIntType),
        generateMipmaps: false,
      })
    }
    const target = this.target
    target.setSize(this.size.x, this.size.y)
    // Lifts are a small fraction of the part; stored against a thousandth of
    // its radius they sit in the middle of a half float's range.
    const unit = radius * 1e-3
    this.liftMaterial.uniforms.liftUnit.value = unit
    this.liftMaterial.uniforms.depthSpan.value = camera.far - camera.near
    this.liftMaterial.uniforms.liftOrigin.value.set(0, 0, -(camera.near + camera.far) / 2)
    this.liftMaterial.clippingPlanes = surfaces.find(surface => surface.material.clippingPlanes?.length)?.material.clippingPlanes ?? null
    const mask = camera.layers.mask
    const previous = renderer.getRenderTarget()
    const override = scene.overrideMaterial
    const background = scene.background
    const clear = renderer.getClearColor(new THREE.Color())
    const alpha = renderer.getClearAlpha()
    try {
      for (const surface of surfaces) surface.layers.enable(contactLayer)
      camera.layers.set(contactLayer)
      scene.overrideMaterial = this.liftMaterial
      scene.background = null
      renderer.setClearColor(0x000000, 0)
      renderer.setRenderTarget(target)
      renderer.clear()
      renderer.render(scene, camera)
    } finally {
      renderer.setRenderTarget(previous)
      renderer.setClearColor(clear, alpha)
      scene.background = background
      scene.overrideMaterial = override
      camera.layers.mask = mask
      for (const surface of surfaces) surface.layers.disable(contactLayer)
    }
    this.uniforms.contactDepth.value = target.depthTexture
    this.uniforms.contactLift.value = target.texture
    this.uniforms.contactStipple.value = surfaces.some(surface => surface.userData.scanStipple)
    // Orthographic depth is linear in the distance along the line of sight.
    this.uniforms.contactScale.value = unit / (camera.far - camera.near)
  }

  dispose(): void {
    this.target?.dispose()
    this.liftMaterial.dispose()
  }
}
