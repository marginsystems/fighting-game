// The flames of the stage: burning gas in the furnace, small flames on the moulds that were just filled. All of them are cards of one flip-book (tools/stage/fire.py works it out), drawn in one call.
// Two pictures of the book are laid over each other after the movement between them, so slow motion stays smooth.
import * as THREE from 'three'
import L from './layout.json'
import D from './furnace.json'
import B from './fire.json'
import { U, AIR } from './shade.js'
import { HOTCOLOUR } from './molten.js'
import { loadPicture } from './pictures.js'
import { flames } from './flames.js'

const f1 = (x) => x.toFixed(4), N = f1(B.frames)

const VERT = /* glsl */`
attribute vec4 aFoot, aForm, aWhen;            // aFoot: place, which fire. aForm: size calm, size roaring, start in the book, drawn out upward. aWhen: rides on the door, wants it open, wants it shut, mirrored (-1, 1)
uniform float uT, uRoar, uOpen; uniform vec4 uPic[2], uMove[2]; uniform vec3 uView[2];
varying vec2 vUv; varying vec3 vP; flat varying vec4 vCell, vShift; flat varying vec3 vPic; varying float vMix, vGain;
void main() {
  int k = int(aFoot.w + .5); vec4 pic = uPic[k], mov = uMove[k]; vec3 view = uView[k];
  float size = mix(aForm.x, aForm.y, uRoar) * mix(1., smoothstep(.05, .34, uOpen), aWhen.y) * mix(1., 1. - smoothstep(0., .14, uOpen), aWhen.z);
  vec3 foot = aFoot.xyz; foot.y += aWhen.x * uOpen * ${f1(L.furnace.door[1])}; vec2 to = cameraPosition.xz - foot.xz; to /= max(length(to), .01);          // cards stand upright and turn to the eye
  vec3 p = foot + vec3(to.y, 0., -to.x) * position.x * view.x * size + vec3(0., (position.y * view.y - ${f1(B.low)}) * size * aForm.w, 0.);
  float n = uT * ${f1(B.fps)} / sqrt(max(max(aForm.x, aForm.y), .12)) + aForm.z * ${N}, i = floor(n), a = mod(i, ${N}), b = mod(i + 1., ${N});             // a big fire moves slower than a small one
  vMix = n - i; vPic = vec3(pic.xy, view.z); vCell = vec4(mod(a, pic.w) * pic.x, pic.z + floor(a / pic.w) * pic.y, mod(b, pic.w) * pic.x, pic.z + floor(b / pic.w) * pic.y); vShift = vec4(mod(a, mov.w) * mov.x * 2., mov.z + floor(a / mov.w) * mov.y, mov.xy);
  vUv = vec2(position.x * aWhen.w + .5, position.y); vP = p; vGain = smoothstep(.02, .12, size); gl_Position = size < .02 ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * vec4(p, 1.);
}`
const FRAG = /* glsl */`
${AIR}${HOTCOLOUR}
uniform sampler2D tFire; uniform vec2 uBook; varying vec2 vUv; varying vec3 vP; flat varying vec4 vCell, vShift; flat varying vec3 vPic; varying float vMix, vGain;
float at(vec2 cell, vec2 q, vec2 size) { return texture2D(tFire, (cell + clamp(vec2(q.x, 1. - q.y) * size, vec2(1.), size - 1.)) / uBook).r; }
void main() {
  vec2 m = (vec2(at(vShift.xy, vUv, vShift.zw), at(vShift.xy + vec2(vShift.z, 0.), vUv, vShift.zw)) * 2. - 1.) * vPic.z;
  float g = mix(at(vCell.xy, vUv - m * vMix, vPic.xy), at(vCell.zw, vUv + m * (1. - vMix), vPic.xy), vMix);
  g *= smoothstep(0., .06, vUv.x) * smoothstep(1., .94, vUv.x) * smoothstep(1., .82, vUv.y) * smoothstep(0., .05, vUv.y) * vGain * smoothstep(.3, .9, distance(vP, cameraPosition)); if (g < .03) discard;
  gl_FragColor = vec4(airAdd(hotColour(.12 + .92 * g) * smoothstep(.03, .30, g) * uHot * lens(vP), vP), .72 * g * g);          // it shines, and hides a little of what is behind it
}`

export async function createFire() {
  const book = await loadPicture('tex/fire.webp', { wrap: false, aniso: 1, single: true }), group = new THREE.Group(), all = flames(L), g = new THREE.InstancedBufferGeometry(), card = new THREE.PlaneGeometry(1, 1).translate(0, .5, 0); group.name = 'fire'
  const put = (n, of) => g.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(all.flatMap(of)), 4)), of = (how) => ['wide', 'tongue'].map((n) => how(B[n])); g.index = card.index; g.setAttribute('position', card.attributes.position); g.instanceCount = all.length
  put('aFoot', (q) => [...q.at, q.kind]); put('aForm', (q) => [q.calm, q.roar, q.pace, q.tall]); put('aWhen', (q, i) => [q.door, q.open, q.shut, i % 2 ? -1 : 1])
  const own = {
    tFire: { value: book }, uT: { value: 0 }, uRoar: { value: 0 }, uOpen: { value: D.motion.fight }, uBook: { value: new THREE.Vector2(...B.size) },
    uPic: { value: of((o) => new THREE.Vector4(...o.pic, o.at, o.cols)) }, uMove: { value: of((o) => new THREE.Vector4(...o.movePic, o.moveAt, o.moveCols)) }, uView: { value: of((o) => new THREE.Vector3(...o.view, o.move)) },
  }
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...U, ...own }, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }))
  m.name = 'flames'; m.frustumCulled = false; m.renderOrder = 4; m.visible = book.image.width > 1; group.add(m)          // without its picture the furnace only glows
  return {
    group,
    // roar: 0 as in the fight .. 1, open: how far the furnace door is open
    update(dt, { roar = 0, open = D.motion.fight } = {}) { own.uT.value += dt; own.uRoar.value = roar; own.uOpen.value = open },
    reset() { own.uT.value = 0 },
    dispose() { group.removeFromParent(); g.dispose(); m.material.dispose(); book.dispose() },
  }
}
