// Shadows ask the browser to compare a distance with a depth picture. Some browsers cannot: Safari in Apple's iPhone simulator answers "in the shade" for every place, and both fighters stood in the dark.
// Asked once for each renderer, with a picture whose left half is near and whose right half is far. Where the answer is wrong, the shaders compare by themselves (BLIND)
import * as THREE from 'three'

const known = new WeakMap(), VERT = (where) => `out vec2 at; void main() { at = uv; gl_Position = vec4(${where}, 1.); }`
export function compares(renderer) { if (!known.has(renderer)) known.set(renderer, ask(renderer)); return known.get(renderer) }

function ask(r) {
  const depth = new THREE.DepthTexture(2, 2, THREE.UnsignedIntType); depth.compareFunction = THREE.LessEqualCompare; depth.minFilter = depth.magFilter = THREE.LinearFilter
  const far = new THREE.WebGLRenderTarget(2, 2, { depthTexture: depth }), out = new THREE.WebGLRenderTarget(2, 2, { depthBuffer: false }), px = new Uint8Array(16), cam = new THREE.Camera(), plane = new THREE.PlaneGeometry(2, 2)
  const make = (where, body) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { tDepth: { value: depth } }, vertexShader: VERT(where), fragmentShader: `precision highp float; uniform highp sampler2DShadow tDepth; in vec2 at; layout(location = 0) out vec4 o; void main() { o = vec4(${body}); }` })
  const near = make('position.x * .5 - .5, position.y, -.5', '1.'), read = make('position.xy, 0.', 'texture(tDepth, vec3(at, .5))'), mesh = new THREE.Mesh(plane, near), scene = new THREE.Scene(); mesh.frustumCulled = false; scene.add(mesh)
  const old = r.getRenderTarget(), auto = r.autoClear, sh = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.autoClear = true
  r.setRenderTarget(far); r.render(scene, cam); mesh.material = read; r.setRenderTarget(out); r.render(scene, cam); r.readRenderTargetPixels(out, 0, 0, 2, 2, px)
  r.setRenderTarget(old); r.autoClear = auto; r.shadowMap.autoUpdate = sh; for (const x of [far, depth, out, plane, near, read]) x.dispose()
  return px[0] < 90 && px[4] > 165
}
