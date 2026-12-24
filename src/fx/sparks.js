// Sparks and slag: lines of light along their true path. They fly, are slowed by air, fall and cool from white to orange to dark.
// The first SLAG places of the pool are heavy drops of slag. They bounce, throw smaller sparks where they land, and light the floor below them.
import * as THREE from 'three'
import { HEAD, SHARED, HEAT, NOISE } from './glsl.js'
import { Pool, strip, quad, layer } from './pool.js'

export const SLAG = 96
const FALL = 9.8
// iA: place, start   iB: speed, end   iC: half width, drag, fall, tail in seconds   iD: heat, seed, colour (0 hot, 1 blue steel), born
const VERT = HEAD + SHARED + NOISE + /* glsl */`
in vec2 at; in vec4 iA, iB, iC, iD; out vec2 vAt; out vec4 vHot;
void main() {
  float now = uClock.x, t = now - iA.w; vAt = at; vHot = vec4(0.); if (t < 0. || now > iB.w || iC.x <= 0.) { gl_Position = GONE; return; }
  float s = t - iC.w * uShut * (1. - at.x); if (iA.w <= iD.w + 1e-4) s = max(s, 0.);                 // no tail before it was born, but one across a bounce
  vec3 p = path(iA.xyz, iB.xyz, iC.y, iC.z, s), d = speed(iB.xyz, iC.y, iC.z, s); if (p.y < 0.) { p.y = -p.y; d.y = -d.y; }
  vec4 mv = viewMatrix * vec4(p, 1.); vec3 dv = normalize((viewMatrix * vec4(d, 0.)).xyz + vec3(1e-5, 0., 0.)), eye = normalize(mv.xyz), side = normalize(cross(dv, eye) + vec3(0., 1e-5, 0.));
  float u = clamp((now - iD.w) / max(iB.w - iD.w, 1e-3), 0., 1.), w = iC.x * mix(.72, 1., at.x), px = uPix * -mv.z, ww = max(w, px * .8);
  mv.xyz += side * at.y * ww + dv * (at.x * 2. - 1.) * ww;
  float flick = .65 + .7 * noise(vec2(iD.y * 91., now * 34. + iD.y * 17.));
  vHot = vec4(iD.x * (1. - pow(u, 1.25) * .82), min(w / ww, 1.) * flick * smoothstep(1., .86, u), iD.z, 0.);
  gl_Position = closer(projectionMatrix * mv, mv.xyz, .28);
}`
const FRAG = HEAD + HEAT + /* glsl */`
in vec2 vAt; in vec4 vHot; out vec4 o;
void main() {
  float a = exp(-vAt.y * vAt.y * 3.4) - .034, l = smoothstep(0., .30, vAt.x) * smoothstep(1., .90, vAt.x) * mix(.42, 1., vAt.x), h = vHot.x * (.80 + .20 * vAt.x);
  vec3 hot = glow(h) * (.9 + 8. * h * h * h * h * h), cold = mix(vec3(.10, .26, .8), vec3(.85, .95, 1.), clamp(h * 1.1 - .2, 0., 1.)) * (1. + 6.5 * h * h) * step(.02, h);
  o = vec4(max(mix(hot, cold, vHot.z), 0.) * max(a, 0.) * l * vHot.y, 0.);
}`
// the pool of light under a drop of slag: it lights the floor that is already in the picture, so scratches and wet places show in it
const FLOOR_V = HEAD + SHARED + HEAT + /* glsl */`
in vec2 at; in vec4 iA, iB, iC, iD; out vec3 vAt; out vec3 vCol;
void main() {
  float now = uClock.x, t = now - iA.w; vAt = vec3(0.); vCol = vec3(0.); if (t < 0. || now > iB.w || iC.x <= 0.) { gl_Position = GONE; return; }
  vec3 p = path(iA.xyz, iB.xyz, iC.y, iC.z, t); float h = max(p.y, 0.) + .06, u = clamp((now - iD.w) / max(iB.w - iD.w, 1e-3), 0., 1.), heat = iD.x * (1. - pow(u, 1.25) * .82), r = min(.12 + h * 1.5, .8);
  vCol = glow(heat) * heat * heat * iC.x * 9. / (h * h * 9. + .016) * smoothstep(1., .8, u) * (1. - iD.z); if (vCol.x < .02) { gl_Position = GONE; return; }
  vAt = vec3(at * r, h); gl_Position = projectionMatrix * viewMatrix * vec4(p.x + at.x * r, .006, p.z + at.y * r, 1.);
}`
const FLOOR_F = HEAD + /* glsl */`
in vec3 vAt; in vec3 vCol; out vec4 o;
void main() { float q = dot(vAt.xy, vAt.xy) / (vAt.z * vAt.z), r = min(.12 + vAt.z * 1.5, .8), e = pow(1. + q, -1.5) * smoothstep(1., .55, length(vAt.xy) / r); o = vec4(vCol * e, 0.); }`

export class Sparks {
  constructor(shared, rnd, { count = 1800 } = {}) {
    this.r = rnd; this.now = 0
    this.pool = new Pool({ count, rows: 4, base: strip(4), order: 30, name: 'fx sparks', material: layer({ vertexShader: VERT, fragmentShader: FRAG, uniforms: shared }) }); this.pool.from = this.pool.at = SLAG
    // same numbers, second shape
    const g = this.under = new THREE.InstancedBufferGeometry(), b = quad(); g.setIndex(b.index); g.setAttribute('at', b.attributes.at); 'ABCD'.split('').forEach((c, r) => g.setAttribute('i' + c, new THREE.InterleavedBufferAttribute(this.pool.buffer, 4, r * 4))); g.instanceCount = SLAG
    this.floor = new THREE.Mesh(g, layer({ vertexShader: FLOOR_V, fragmentShader: FLOOR_F, uniforms: shared, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }))
    this.floor.frustumCulled = false; this.floor.renderOrder = 4; this.floor.name = 'fx slag light'; this.floor.visible = false
    this.slag = 0; this.next = new Float64Array(SLAG).fill(Infinity); this.left = new Uint8Array(SLAG); this.slagEnd = -1; this.meshes = [this.floor, this.pool.mesh]; this.onland = null
  }
  put(i, x, y, z, t, vx, vy, vz, end, width, drag, fall, tail, heat, cold, born) {
    const d = this.pool.data; d[i] = x; d[i + 1] = y; d[i + 2] = z; d[i + 3] = t; d[i + 4] = vx; d[i + 5] = vy; d[i + 6] = vz; d[i + 7] = end; d[i + 8] = width; d[i + 9] = drag; d[i + 10] = fall; d[i + 11] = tail; d[i + 12] = heat; d[i + 13] = this.r(); d[i + 14] = cold; d[i + 15] = born
  }
  // one spark. wait: seconds until it starts
  add(x, y, z, vx, vy, vz, life, width, drag, tail, heat, cold = 0, wait = 0, fall = FALL) {
    const t = this.now + wait, i = this.pool.take(t + life); this.put(i, x, y, z, t, vx, vy, vz, t + life, width, drag, fall, tail, heat, cold, t)
  }
  // a spark of steel ends in a small star. n: how many arms
  fork(x, y, z, vx, vy, vz, life, drag, n, heat, cold) {
    const e = (1 - Math.exp(-drag * life)) / drag, k = Math.exp(-drag * life), px = x + vx * e, py = y + vy * e - FALL * (life - e) / drag, pz = z + vz * e, r = this.r; if (py < .02) return
    for (let i = 0; i < n; i++) { const s = 1.4 + r() * 2.6, a = r() * 6.283, b = r() * 2 - 1, c = Math.sqrt(1 - b * b); this.add(px, py, pz, vx * k * .55 + Math.cos(a) * c * s, vy * k * .55 + Math.sin(a) * c * s, vz * k * .55 + b * s, .05 + r() * .10, .0028, 6, .03, heat, cold, life * .93) }
  }
  drop(x, y, z, vx, vy, vz, life, width, heat = 1.05, wait = 0, bounces = 3) {
    const k = this.slag; this.slag = (k + 1) % SLAG; const t = this.now + wait; this.pool.mark(k); if (t + life > this.pool.until) this.pool.until = t + life; if (t + life > this.slagEnd) this.slagEnd = t + life
    this.put(k * 16, x, Math.max(y, .02), z, t, vx, vy, vz, t + life, width, .55, FALL, .034, heat, 0, t); this.left[k] = bounces; this.next[k] = t + this.land(k * 16)
  }
  height(i, t) { const d = this.pool.data, k = d[i + 9], e = (1 - Math.exp(-k * t)) / k; return d[i + 1] + d[i + 5] * e - d[i + 10] * (t - e) / k }
  // seconds until it touches the floor
  land(i) { let a = 0, b = .02; while (this.height(i, b) > .008 && b < 4) { a = b; b += .05 } for (let k = 0; k < 14; k++) { const m = (a + b) / 2; if (this.height(i, m) > .008) a = m; else b = m } return b }
  update(now) {
    this.now = now; const d = this.pool.data, r = this.r
    if (this.slagEnd >= 0) for (let k = 0; k < SLAG; k++) while (this.next[k] <= now) {          // also after a long picture, in which a drop may have bounced twice
      const i = k * 16, t0 = this.next[k], t = t0 - d[i + 3], q = d[i + 9], f = Math.exp(-q * t), e = (1 - f) / q; if (t0 > d[i + 7]) { this.next[k] = Infinity; continue }
      const x = d[i] + d[i + 4] * e, z = d[i + 2] + d[i + 6] * e, vx = d[i + 4] * f, vy = d[i + 5] * f - d[i + 10] * e, vz = d[i + 6] * f, hit = Math.min(1, -vy / 4), heat = d[i + 12] * (1 - Math.min(1, (t0 - d[i + 15]) / (d[i + 7] - d[i + 15])) ** 1.25 * .82)
      if (heat > .42 && hit > .15) { const n = Math.round(3 + 7 * hit); for (let j = 0; j < n; j++) { const a = r() * 6.283, s = .8 + r() * 2.4 * hit; this.add(x, .015, z, vx * .35 + Math.cos(a) * s, .5 + r() * 2.6 * hit, vz * .35 + Math.sin(a) * s, .10 + r() * .26, .0026, 2.4, .028, heat * .96, 0, 0) } }
      this.onland?.(x, z, heat, hit, d[i + 8]); this.pool.mark(k)
      if (--this.left[k] > 0 && vy < -.5) { const b = .34 + r() * .22; this.put(i, x, .012, z, t0, vx * (.5 + r() * .3) + (r() - .5) * 1.1, -vy * b, vz * (.5 + r() * .3) + (r() - .5) * 1.1, d[i + 7], d[i + 8], .55, FALL, .034, d[i + 12], 0, d[i + 15]); this.next[k] = t0 + this.land(i) }
      else { this.put(i, x, .010, z, t0, vx * .25, 0, vz * .25, d[i + 7], d[i + 8] * .9, 5, 0, .01, d[i + 12], 0, d[i + 15]); this.next[k] = Infinity }          // comes to rest and glows out
    }
    if (now > this.slagEnd) this.slagEnd = -1
  }
  flush(now) { this.pool.flush(now); this.floor.visible = now <= this.slagEnd }
  clear() { this.pool.clear(); this.next.fill(Infinity); this.slagEnd = -1; this.floor.visible = false }
  dispose() { this.pool.dispose(); this.under.dispose(); this.floor.material.dispose() }
}
