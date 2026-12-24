// Bent air. These shapes are not drawn into the picture: they write a screen offset (red to the right, green up, 0.5 is none) that the last step of the picture bends itself by.
// Clear the target to 0.5, 0.5 and draw `group` alone with normal blending; then read the picture at uv + (rg - 0.5) * 0.14.
import * as THREE from 'three'
import { HEAD, SHARED, NOISE } from './glsl.js'
import { Pool, quad } from './pool.js'

export const SHOCK = 0, PUNCH = 1, SHIMMER = 2, SMEAR = 3
// iA: place, start   iB: direction, life   iC: size at the start, at the end, power, kind   iD: seed, clock
const VERT = HEAD + SHARED + /* glsl */`
in vec2 at; in vec4 iA, iB, iC, iD; out vec2 vAt; out vec4 vHow; out vec2 vDir;
void main() {
  float t = mix(uClock.y, uClock.x, iD.y) - iA.w, u = t / max(iB.w, 1e-4); vAt = at; vHow = vec4(0.); vDir = vec2(1., 0.); if (t < 0. || u >= 1. || iB.w <= 0.) { gl_Position = GONE; return; }
  float s = mix(iC.x, iC.y, 1. - pow(max(1. - u, 0.), 2.4)); vec4 mv = viewMatrix * vec4(iA.xyz, 1.); mv.xy += at * s; vHow = vec4(u, iC.z, iC.w, iD.x); vDir = (viewMatrix * vec4(iB.xyz, 0.)).xy; gl_Position = projectionMatrix * mv;
}`
const FRAG = HEAD + SHARED.split('\n')[1] + NOISE + /* glsl */`
in vec2 vAt; in vec4 vHow; in vec2 vDir; out vec4 o;
void main() {
  float r = length(vAt), u = vHow.x, a = 0.; vec2 d = vAt / max(r, 1e-3), f = vec2(0.); if (r > 1.) discard;
  if (vHow.z < .5) { float n = noise(d * 1.3 + vHow.w * 53.), R = .46 + .36 * n, w = mix(.42, .26, u) * (.7 + .6 * noise(d * 1.7 + vHow.w * 31.)), k = (r - R) / w, way = smoothstep(-.8, .9, dot(d, normalize(vDir + vec2(1e-4, 0.)))); a = exp(-k * k) * smoothstep(1., .86, r) * mix(.12, 1., way) * (.35 + n); f = -d * k * exp(-k * k * .6) * 1.6; }       // a torn wall of pressed air, strongest where the blow goes
  else if (vHow.z < 1.5) { a = pow(max(1. - r, 0.), 1.2) * (.6 + .8 * noise(vAt * 1.2 + vHow.w * 40.)); f = -normalize(vDir + 1e-4) * .9 + d * .5; }                                                    // pushed along the blow
  else if (vHow.z < 2.5) { float y = uClock.x * 1.7; f = vec2(noise(vAt * 7. + vec2(vHow.w * 9., -y * 3.)) - .5, noise(vAt * 7. + vec2(31., -y * 3.4)) - .5) * 1.4; a = pow(max(1. - r, 0.), 1.1) * smoothstep(0., .15, u); }   // hot air
  else { a = exp(-vAt.y * vAt.y * 9.) * (1. - r); f = normalize(vDir + 1e-4); }
  a *= vHow.y * (1. - u) * (vHow.z > 1.5 && vHow.z < 2.5 ? 1. : 1. - u); o = vec4(.5 + clamp(f, -1., 1.) * .5, .5, clamp(a, 0., 1.));
}`

export class Warp {
  constructor(shared, rnd, count = 32) {
    this.r = rnd; this.now = 0; this.real = 0; this.end = -1; this.group = new THREE.Group(); this.group.name = 'fx warp'
    this.pool = new Pool({ count, rows: 4, base: quad(), order: 0, name: 'fx warp', material: new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, uniforms: shared, transparent: true, depthWrite: false, depthTest: false }) }); this.group.add(this.pool.mesh)
  }
  add(kind, x, y, z, dx, dy, dz, life, s0, s1, power, matter = 0) {
    const t = matter ? this.now : this.real, i = this.pool.take(matter ? -1 : t + life), d = this.pool.data; if (matter && t + life > this.end) this.end = t + life
    d[i] = x; d[i + 1] = y; d[i + 2] = z; d[i + 3] = t; d[i + 4] = dx; d[i + 5] = dy; d[i + 6] = dz; d[i + 7] = life; d[i + 8] = s0; d[i + 9] = s1; d[i + 10] = power; d[i + 11] = kind; d[i + 12] = this.r(); d[i + 13] = matter
  }
  update(now, real) { this.now = now; this.real = real }
  flush() { this.pool.flush(this.real); if (this.now <= this.end) this.pool.mesh.visible = true }
  clear() { this.pool.clear(); this.end = -1 }
  dispose() { this.pool.dispose(); this.group.removeFromParent() }
}
