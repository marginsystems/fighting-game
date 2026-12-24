// Rain for the cut scenes. It has its own clock, so it can slow down until every drop hangs in the air as a small lens.
import * as THREE from 'three'
import { HEAD, SHARED, NOISE } from './glsl.js'
import { strip, layer } from './pool.js'

const VERT = HEAD + SHARED + NOISE + /* glsl */`
uniform vec4 uRain; uniform vec3 uMid; in vec2 at; in float n; out vec2 vAt; out vec4 vHow; out vec3 vEye; out vec2 vBig;
void main() {
  float a = hash(n + .5), b = hash(n + 211.3), c = hash(n + 733.7), v = mix(7., 9.5, c), H = 5.2; vAt = vec2(at.x * 2. - 1., at.y); if (n > uRain.y) { gl_Position = GONE; vHow = vec4(0.); vEye = vec3(0.); vBig = vec2(0.); return; }
  float y = mod(a * H * 7. - uRain.x * v, H); vec3 p = uMid + vec3((b - .5) * 11., y, (hash(n + 97.1) - .5) * 7.); vec4 mv = viewMatrix * vec4(p, 1.); float px = uPix * -mv.z, r = mix(.0022, .0046, c * c) * mix(1., 2.3, uRain.z), w = max(r, px * .62), l = max(w, v * .013 * (1. - uRain.z));
  vBig = vec2(smoothstep(2.2, 6., r / px), mix(1., mix(.16, 1.5, pow(hash(n + 31.7), 4.)), uRain.z));          // how large it is in the picture, and how well it catches the light: most hang there unseen, a few sparkle
  vHow = vec4(min(r / w, 1.) * mix(.55, 1., uRain.z) * smoothstep(.4, 1.2, -mv.z), w / l, uRain.z, c); vEye = normalize(cameraPosition - p); mv.xy += vec2(at.y * w * mix(1., .74 + .5 * a, uRain.z), (at.x * 2. - 1.) * l) * mix(1., .9 + .2 * b, uRain.z); gl_Position = projectionMatrix * mv;
}`
const FRAG = HEAD + SHARED.split('\n')[1] + /* glsl */`
in vec2 vAt; in vec4 vHow; in vec3 vEye; in vec2 vBig; out vec4 o; uniform vec4 uRain; uniform vec3 uTint;
void main() {
  float r = length(vec2(vAt.y, mix(vAt.x * vAt.x * vAt.x, vAt.x, vHow.z))), dot_ = fwidth(r); if (r > 1.) discard;
#ifdef FAR
  if (vHow.x * uRain.w * vHow.z < .10 || r > 1. - min(dot_, .6)) discard; o = vec4(0.); return;
#endif
  vec3 thru = vec3(0.); for (int i = 0; i < 3; i++) thru += uLampCol[i] * pow(max(dot(-vEye, uLampDir[i]) * .5 + .5, 0.), 2.5);
  float rim = pow(r, 5.), spot = exp(-dot(vAt - vec2(.45, .3), vAt - vec2(.45, .3)) * mix(22., 60., vHow.w)), low = smoothstep(.2, 1., -vAt.x) * (1. - r); vec3 drop = mix(thru * (1. - r * r) * .50, thru * (rim * .30 + spot * 3.2 + low * .55) + uSky * .5 * rim, vBig.x) * vBig.y, line = thru * .20 * (1. - r) + uSky * .05; vec3 c = mix(line, drop, vHow.z) * uTint; float red = 1. - uTint.y; o = vec4(c * mix(1., .40, red), mix(.10 * vHow.z, .55 * (1. - r * r), red)) * vHow.x * uRain.w;          // blood is no glass: it hides what is behind it
}`

export class Rain {
  constructor(shared, count = 1400) {
    const b = strip(1), g = this.geometry = new THREE.InstancedBufferGeometry(); g.setIndex(b.index); g.setAttribute('at', b.attributes.at); g.setAttribute('n', new THREE.InstancedBufferAttribute(new Float32Array(count).map((_, i) => i), 1)); g.instanceCount = count; this.count = count
    this.u = { uRain: { value: new THREE.Vector4(0, 0, 0, 0) }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uMid: { value: new THREE.Vector3(0, 0, .6) } }; this.mesh = new THREE.Mesh(g, layer({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...shared, ...this.u } })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 34; this.mesh.visible = false; this.mesh.name = 'fx rain'; this.meshes = [this.mesh]; this.freeze = 0; this.to = 0; this.amount = 0; this.want = 0
  }
  // freeze: 0 falls, 1 hangs in the air. amount 0..1, red: how much blood is in it
  set(freeze, amount, red) { this.to = freeze; this.want = amount; this.u.uTint.value.set(1, 1 - red * .93, 1 - red * .95) }
  update(dt, real, camera) { this.freeze += (this.to - this.freeze) * (1 - Math.exp(-real * 7)); this.amount += (this.want - this.amount) * (1 - Math.exp(-real * 4)); const r = this.u.uRain.value; r.x += real * (1 - this.freeze) * (this.to > .01 ? 1 : Math.min(1, dt / Math.max(real, 1e-6) + .02)); r.y = this.count; r.z = this.freeze; r.w = this.amount; this.u.uMid.value.x = camera.position.x * .6; this.mesh.visible = this.amount > .01 }
  clear() { this.to = this.freeze = this.want = this.amount = 0; this.mesh.visible = false }
  dispose() { this.geometry.dispose(); this.mesh.material.dispose(); this.mesh.removeFromParent() }
}
