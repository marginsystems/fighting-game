import * as THREE from 'three'

export interface DepthRenderer extends Pick<THREE.WebGLRenderer, 'autoClear' | 'getRenderTarget' | 'render'> {
  setRenderTarget(target: ReturnType<THREE.WebGLRenderer['getRenderTarget']>): void
  shadowMap: Pick<THREE.WebGLRenderer['shadowMap'], 'autoUpdate'>
  readRenderTargetPixels(
    target: THREE.WebGLRenderTarget,
    x: number,
    y: number,
    width: number,
    height: number,
    pixels: Uint8Array,
  ): void
}
const known = new WeakMap<DepthRenderer, boolean>(),
  VERT = (where: string) => `out vec2 at; void main() { at = uv; gl_Position = vec4(${where}, 1.); }`
export function compares(renderer: DepthRenderer): boolean {
  const previous = known.get(renderer)
  if (previous !== undefined) return previous
  const result = ask(renderer)
  known.set(renderer, result)
  return result
}

function ask(r: DepthRenderer) {
  const depth = new THREE.DepthTexture(2, 2, THREE.UnsignedIntType)
  depth.compareFunction = THREE.LessEqualCompare
  depth.minFilter = depth.magFilter = THREE.LinearFilter
  const far = new THREE.WebGLRenderTarget(2, 2, { depthTexture: depth }),
    out = new THREE.WebGLRenderTarget(2, 2, { depthBuffer: false }),
    px = new Uint8Array(16),
    cam = new THREE.Camera(),
    plane = new THREE.PlaneGeometry(2, 2)
  const make = (where: string, body: string) =>
    new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: { tDepth: { value: depth } },
      vertexShader: VERT(where),
      fragmentShader: `precision highp float; uniform highp sampler2DShadow tDepth; in vec2 at; layout(location = 0) out vec4 o; void main() { o = vec4(${body}); }`,
    })
  const near = make('position.x * .5 - .5, position.y, -.5', '1.'),
    read = make('position.xy, 0.', 'texture(tDepth, vec3(at, .5))'),
    mesh = new THREE.Mesh(plane, near),
    scene = new THREE.Scene()
  mesh.frustumCulled = false
  scene.add(mesh)
  const old = r.getRenderTarget(),
    auto = r.autoClear,
    sh = r.shadowMap.autoUpdate
  try {
    r.shadowMap.autoUpdate = false
    r.autoClear = true
    r.setRenderTarget(far)
    r.render(scene, cam)
    mesh.material = read
    r.setRenderTarget(out)
    r.render(scene, cam)
    r.readRenderTargetPixels(out, 0, 0, 2, 2, px)
    return px[0] < 90 && px[4] > 165
  } finally {
    r.setRenderTarget(old)
    r.autoClear = auto
    r.shadowMap.autoUpdate = sh
    for (const x of [far, depth, out, plane, near, read]) x.dispose()
  }
}
