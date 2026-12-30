// Bent air. These shapes are not drawn into the picture: they write a screen offset (red to the right, green up, 0.5 is none) that the last step of the picture bends itself by.
// Clear the target to 0.5, 0.5 and draw `group` alone with normal blending; then read the picture at uv + (rg - 0.5) * 0.14.
// No shape may move a dot much further than the dot beside it, or the picture folds over itself: straight sparks became noodles, and a body next to a parry grew fat. So every offset is a share of the shape's own size,
// and a shock only pushes away from its middle: whatever flies out of the blow stays straight.
import * as THREE from 'three'
import { HEAD, SHARED, NOISE } from './glsl.js'
import { Pool, grid } from './pool.js'

export const SHOCK = 0, PUNCH = 1, HAZE = 2, BREATH = 3          // HAZE stands above molten steel, BREATH is the hot air a blow or a flame leaves behind
// metres to the bodies and walls that stand there. A spark or a drop before them is thinner than the way to one of the four looks around it, so it does not count: else the bend jumps at its outline and cuts it to pieces
const DEEP = /* glsl */`
uniform highp sampler2D tDeep; uniform float uDeep;
float deep(vec2 uv, vec2 eye) {
  vec2 p = vec2(1., float(textureSize(tDeep, 0).x) / float(textureSize(tDeep, 0).y)) * .0036; float d = texture(tDeep, uv).r; for (int i = 0; i < 4; i++) d = max(d, texture(tDeep, uv + (vec2(i & 1, i >> 1) * 2. - 1.) * p).r);
  return eye.y / min(d * 2. - 1. + eye.x, -1e-6);
}`
// iA: place, start   iB: direction, life   iC: size at the start, at the end, power, kind   iD: seed, clock
const VERT = HEAD + SHARED + DEEP + /* glsl */`
in vec2 at; in vec4 iA, iB, iC, iD; out vec2 vAt, vUv; out float vFree; flat out vec4 vHow, vBig; flat out vec2 vDir, vEye;
void main() {
  float t = mix(uClock.y, uClock.x, iD.y) - iA.w, u = t / max(iB.w, 1e-4); vAt = at; vFree = 1.; vUv = vDir = vEye = vec2(0.); vHow = vBig = vec4(0.); if (t < 0. || u >= 1. || iB.w <= 0.) { gl_Position = GONE; return; }
  float s = mix(iC.x, iC.y, 1. - pow(max(1. - u, 0.), 2.4)); vec4 mv = viewMatrix * vec4(iA.xyz, 1.); float far = max(-mv.z, .1);
  vHow = vec4(u, iC.z, iC.w, iD.x); vDir = (viewMatrix * vec4(iB.xyz, 0.)).xy; vEye = vec2(projectionMatrix[2][2], projectionMatrix[3][2]);
  vBig = vec4(vec2(projectionMatrix[0][0], projectionMatrix[1][1]) * .5 * s / far / .14, s, far);          // its radius in the measure of the target, in metres, and how far away it is
  mv.xy += at * s; gl_Position = projectionMatrix * mv; vUv = gl_Position.xy / max(gl_Position.w, 1e-4) * .5 + .5;
  if (uDeep > .5 && abs(iC.w - 1.5) > 1.) { float free = deep(clamp(vUv, 0., 1.), vEye) - far; vFree = iC.w < .5 ? mix(.40, 1., smoothstep(.35, 1.3, free)) : smoothstep(-.35, -.05, free / max(s, .3)); }          // a shock bends bodies less than the hall behind them. Asked at a few points only and soft between them: among a thousand sparks a hard step tears every outline
}`
const FRAG = HEAD + SHARED.split('\n')[1] + NOISE + DEEP + /* glsl */`
in vec2 vAt, vUv; in float vFree; flat in vec4 vHow, vBig; flat in vec2 vDir, vEye; out vec4 o;
void main() {
  float r = length(vAt), u = vHow.x, a = 1., fade = (1. - u) * (1. - u); if (r > 1.) discard; vec2 d = vAt / max(r, 1e-3), go = normalize(vDir + vec2(1e-4, 0.)), f = vec2(0.);
  if (vHow.z < .5) {                                                                                         // a torn wall of pressed air that runs outwards, strongest where the blow goes
    float n = noise(d * 1.3 + vHow.w * 53.), wide = mix(.26, .17, u) * (.7 + .6 * noise(d * 1.7 + vHow.w * 31.)), k = (r - .40 - .34 * n) / wide;
    a = exp(-k * k * .7) * smoothstep(1., .84, r) * mix(.16, 1., smoothstep(-.8, .9, dot(d, go))) * fade; f = d * k * exp(-k * k * .3) * wide * .5;
  } else if (vHow.z < 1.5) { a = (1. - r * r) * (1. - r * r) * fade; f = -go * .20; }                        // pushed along the way of a blow or a limb
  else {                                                                                                     // hot air: it climbs, and what is behind it swims
    vec2 q = vAt * vBig.z * vec2(5.2, 3.4) + vHow.w * 17.; float y = uClock.x * 4.4;
    f = vec2(noise(q - vec2(0., y)) + .5 * noise(q * 2.1 - vec2(3., y * 1.5)) - .75, noise(q + vec2(31., -y * .9)) + .5 * noise(q * 2.3 - vec2(9., y * 1.4)) - .75) * .048 / max(vBig.z, .05);
    a = (1. - r * r) * smoothstep(0., .2, u) * smoothstep(1., .5, u);
  }
  f *= vBig.xy * vHow.y; f /= max(1., length(f) * 2.05);
  a *= vFree; if (uDeep > .5 && abs(vHow.z - 2.) < .5) a *= smoothstep(-.35, -.05, (min(deep(vUv, vEye), deep(vUv + f * a * .14, vEye)) - vBig.w) / max(vBig.z, .3));          // what stands in front of hot air is not bent at all
  o = vec4(.5 + f, .5, clamp(a, 0., 1.));
}`

const STEEL = 2, HELD = 2          // the first places are kept: two for the hot air that always stands above molten steel, two for the hot air that goes with a ball of fire
export class Warp {
  constructor(shared, rnd, count = 42) {
    this.r = rnd; this.now = 0; this.real = 0; this.end = -1; this.group = new THREE.Group(); this.group.name = 'fx warp'; this.u = { ...shared, tDeep: { value: null }, uDeep: { value: 0 } }
    this.pool = new Pool({ count, rows: 4, base: grid(14), order: 0, name: 'fx warp', material: new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, uniforms: this.u, transparent: true, depthWrite: false, depthTest: false }) }); this.group.add(this.pool.mesh)
    this.pool.from = this.pool.at = STEEL + HELD; this.steel = false; this.held = 0
  }
  // how far away everything stands in the picture that was drawn last: the depth of its target. Without it hot air bends what stands in front of it too
  see(target) { const t = target?.depthTexture; if (t && t !== this.u.tDeep.value) { this.u.tDeep.value = t; this.u.uDeep.value = 1 } }
  put(i, kind, x, y, z, dx, dy, dz, t, life, s0, s1, power, matter) { const d = this.pool.data; d[i] = x; d[i + 1] = y; d[i + 2] = z; d[i + 3] = t; d[i + 4] = dx; d[i + 5] = dy; d[i + 6] = dz; d[i + 7] = life; d[i + 8] = s0; d[i + 9] = s1; d[i + 10] = power; d[i + 11] = kind; d[i + 13] = matter }
  add(kind, x, y, z, dx, dy, dz, life, s0, s1, power, matter = 0) {
    const t = matter ? this.now : this.real, i = this.pool.take(matter ? -1 : t + life); if (matter && t + life > this.end) this.end = t + life
    this.put(i, kind, x, y, z, dx, dy, dz, t, life, s0, s1, power, matter); this.pool.data[i + 12] = this.r()
  }
  // hot air that goes along with something, written once per picture: place i of two. Without power it is gone
  hold(i, x, y, z, size, power) {
    const n = (STEEL + i) * this.pool.stride, d = this.pool.data; if (power > .02) { this.put(n, BREATH, x, y, z, 0, 1, 0, this.now - 5e4, 1.2e5, size, size, power, 1); d[n + 12] = .4 + i * .3; this.held |= 1 << i } else if (this.held >> i & 1) { d[n + 7] = 0; this.held &= ~(1 << i) } else return
    this.pool.mark(STEEL + i)
  }
  // places: [{ at, size, power }, ...], what glows in the hall right now
  update(now, real, places) {
    this.now = now; this.real = real; this.steel = false; if (!this.u.uDeep.value) places = null; const d = this.pool.data
    for (let i = 0; i < STEEL; i++) {
      const p = places?.[i], n = i * this.pool.stride, k = p?.power || 0
      if (k > .02) { this.put(n, HAZE, p.at.x, p.at.y + p.size * .3, p.at.z, 0, 1, 0, now - 5e4, 1.2e5, p.size, p.size, k, 1); d[n + 12] = .2 + i * .5; this.pool.mark(i); this.steel = true } else if (d[n + 7]) { d[n + 7] = 0; this.pool.mark(i) }          // the steel is cold or the hall is gone: its hot air goes with it
    }
  }
  flush() { this.pool.flush(this.real); if (this.now <= this.end || this.steel || this.held) this.pool.mesh.visible = true }
  clear() { this.pool.clear(); this.end = -1; this.held = 0 }
  dispose() { this.pool.dispose(); this.group.removeFromParent() }
}
