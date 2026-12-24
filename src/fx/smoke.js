// Smoke, dust, steam and hot gas: pictures of a real fluid simulation (textures/smoke.py) that carry their light from six sides, so the lamps of the stage and every flash light them.
import * as THREE from 'three'
import { lerp, smooth } from '../math.js'
import { HEAD, SHARED, HEAT } from './glsl.js'
import { Pool, quad, layer } from './pool.js'

// book: first and last picture, how time runs through it. Burst and roll start at the left of their picture and run to the right
export const BURST = { first: 0, last: 31, pace: .571 }, ROLL = { first: 32, last: 47, pace: .667 }, WISP = { first: 48, last: 63, pace: 1 }
// iA: place, start   iB: speed, life   iC: size at the start, at the end, turn, turn speed   iD: first picture, how fast it bursts out, pace, how solid   iE: drag, lift, near, flags (1 true time, 2 lies on the floor, 4 mirrored)   iF: tint, heat
const VERT = HEAD + SHARED + /* glsl */`
in vec2 at; in vec4 iA, iB, iC, iD, iE, iF; out vec4 vCell; out vec4 vMix; out vec4 vAt; out vec3 vR, vL, vT, vB, vF, vK, vPos, vTint; out vec2 vHot;
vec3 mid;
vec3 side(vec3 n) {
  vec3 c = mix(uGround, uSky, n.y * .5 + .5) * .9;
  for (int i = 0; i < 3; i++) { float d = max(dot(n, uLampDir[i]), 0.); c += uLampCol[i] * d * d; }
  for (int i = 0; i < 4; i++) { vec3 l = uFlashAt[i].xyz - mid; float q = dot(l, l), d = max(dot(n, l) / sqrt(q + 1e-4), 0.); c += uFlashCol[i] * d * d * .28 / (q + .30); }
  return c;
}
vec2 cell(float n) { return vec2(mod(n, 8.), 7. - floor(n / 8.)) / 8.; }
void main() {
  float flags = iE.w, real = mod(flags, 2.), low = mod(floor(flags / 2.), 2.), flip = mod(floor(flags / 4.), 2.) * -2. + 1.;
  float t = mix(uClock.x, uClock.y, real) - iA.w, u = t / max(iB.w, 1e-4); vCell = vec4(0.); vMix = vec4(0.); vAt = vec4(0.); vHot = vec2(0.); vR = vL = vT = vB = vF = vK = vPos = vTint = vec3(0.);
  if (t < 0. || u >= 1. || iB.w <= 0.) { gl_Position = GONE; return; }
  float e = (1. - exp(-iE.x * t)) / iE.x, s = mix(iC.x, iC.y, 1. - pow(max(1. - u, 0.), iD.y)); vec3 p = iA.xyz + iB.xyz * e + vec3(0., iE.y * t * t / (1. + t), 0.);
  vec3 eye = normalize(cameraPosition - p), right = normalize(cross(vec3(0., 1., 0.), eye) + vec3(1e-5, 0., 0.)), up = cross(eye, right); if (low > .5) up = vec3(0., 1., 0.);
  float a = iC.z + iC.w * e; vec3 x = (right * cos(a) + up * sin(a)) * flip, y = up * cos(a) - right * sin(a); mid = p;
  float mx = iD.x < 31.5 ? .46 : iD.x < 47.5 ? .60 : 0.; vec3 w = p + (x * (at.x + mx) + y * (at.y + low) * mix(1., .5, low)) * s; vec4 mv = viewMatrix * vec4(w, 1.); vPos = w; vTint = iF.rgb; gl_Position = closer(projectionMatrix * mv, mv.xyz, iE.z);
  float all = (iD.x < 31.5 ? 31. : iD.x < 47.5 ? 47. : 63.) - iD.x, f = clamp(pow(max(u, 1e-5), iD.z) * all, 0., all - .001), n = floor(f); vec2 q = fract(vec2(iA.w * 7.31 + iC.x * 31.7, iA.x * 5.17 + iC.y * 19.3)); vAt = vec4(at * .5 + .5, q);
  vCell = vec4(cell(iD.x + n), cell(iD.x + n + 1.)); vMix = vec4(f - n, w.y, iD.w * smoothstep(0., .035, u) * (1. - smoothstep(.70, 1., u)), low + min(u, .99) * .5);
  vR = side(x) * iF.rgb; vL = side(-x) * iF.rgb; vT = side(y) * iF.rgb; vB = side(-y) * iF.rgb; vF = side(eye) * iF.rgb; vK = side(-eye) * iF.rgb * 1.5; vHot = vec2(iF.w, iF.w * (1. - smoothstep(.02, .30, u)));
}`
const FRAG = HEAD + HEAT + /* glsl */`
uniform sampler2D tA, tB, tN; uniform vec4 uFlashAt[4]; uniform vec3 uFlashCol[4]; in vec4 vCell; in vec4 vMix; in vec4 vAt; in vec3 vR, vL, vT, vB, vF, vK, vPos, vTint; in vec2 vHot; out vec4 o;
void main() {
  float low = step(.5, vMix.w), age = (vMix.w - low * 1.) * 2.; vec4 n = texture(tN, vAt.xy * .55 + vAt.zw), m = texture(tN, vAt.xy * 1.7 + vAt.wz);          // broad and fine unevenness
  vec2 q = clamp(vAt.xy + (n.xy - .5) * vec2(.10, .10 - low * .03) + (m.xy - .5) * .035, .012, .988); q.y *= 1. - low * .5; q /= 8.;
  vec4 a = mix(texture(tA, vCell.xy + q), texture(tA, vCell.zw + q), vMix.x), b = mix(texture(tB, vCell.xy + q), texture(tB, vCell.zw + q), vMix.x); a *= a; b *= b;
  float tear = age * 1.05 - .10 + (n.z - .5) * .9, k = vMix.z * smoothstep(tear, tear + .55, sqrt(a.a) + (m.z - .5) * .45) * mix(smoothstep(-.01, .16, vMix.y), smoothstep(-.005, .02, vMix.y) * smoothstep(.98, .52, vAt.y + (n.z - .5) * .55 + (m.x - .5) * .16), low); if (a.a * k < .003 && b.a * vHot.x < .003) discard;
  vec3 c = (vR * a.r + vL * a.g + vT * a.b + vB * b.b + vK * b.g) * .25 + vF * b.r * .10, in4 = vec3(0.);
  for (int i = 0; i < 4; i++) { vec3 l = (uFlashAt[i].xyz - vPos) * vec3(1., 1., .3); float n = .06 / (dot(l, l) * 1.1 + .06); in4 += uFlashCol[i] * pow(vec3(n), uFlashCol[i].r >= uFlashCol[i].b ? vec3(1., 1.42, 2.25) : vec3(1.2, 1.05, .95)); }          // the blow lights its smoke from inside: white-hot near it, orange, then dark red
  float deep = clamp((a.r + a.g + a.b) / max(b.r * 2.6, .02), 0., 1.); c *= mix(.12, 1.30, deep * deep); in4 *= vTint * (b.r * .25 + b.g * .75) * 9.; c += in4 / (1. + max(in4.r, in4.b) * 1.5);
  o = vec4(c * k + glow(pow(max(b.a, 1e-5), .55) * (.52 + .58 * vHot.y / max(vHot.x, 1e-3))) * pow(max(b.a, 1e-5), .8) * smoothstep(.012, .16, b.a) * vHot.x, a.a * k);
}`
// the files hold eight grey pictures; the card packs them into two textures once
const PACK = HEAD + /* glsl */`
uniform sampler2D tSrc; in vec2 vUv; out vec4 o;
void main() { vec2 q = vUv * .5; o = vec4(texture(tSrc, q + vec2(0., .5)).r, texture(tSrc, q + vec2(.5, .5)).r, texture(tSrc, q).r, texture(tSrc, q + vec2(.5, 0.)).r); }`
const FULL = 'out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }'

// soft unevenness that repeats without a seam: three numbers a place, four sizes of waves
function grain(r, n = 128) {
  const d = new Uint8Array(n * n * 4), sum = [0, 1, 2].map(() => new Float32Array(n * n))
  for (const f of sum) for (let cells = 5, k = .5; cells < 48; cells *= 2, k *= .55) {
    const g = Float32Array.from({ length: cells * cells }, r); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = x / n * cells, v = y / n * cells, i = u | 0, j = v | 0, p = smooth(0, 1, u - i), q = smooth(0, 1, v - j), a = (i + 1) % cells, b = (j + 1) % cells * cells; f[y * n + x] += k * lerp(lerp(g[j * cells + i], g[j * cells + a], p), lerp(g[b + i], g[b + a], p), q) }
  }
  sum.forEach((f, c) => { let lo = 9, hi = -9; for (const v of f) { lo = Math.min(lo, v); hi = Math.max(hi, v) } f.forEach((v, i) => { d[i * 4 + c] = (v - lo) / (hi - lo) * 255 }) })
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t
}

export class Smoke {
  constructor(shared, rnd, { renderer, quality, count = 128, base }) {
    this.r = rnd; this.now = 0; this.real = 0; const side = this.side = quality === 'low' ? 1024 : 2048
    const target = () => { const t = new THREE.WebGLRenderTarget(side, side, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, colorSpace: THREE.NoColorSpace }); t.texture.anisotropy = 2; return t }
    this.book = [target(), target()]; this.alive = true
    this.pool = new Pool({ count, rows: 6, base: quad(), order: 20, name: 'fx smoke', material: layer({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...shared, tA: { value: this.book[0].texture }, tB: { value: this.book[1].texture }, tN: { value: this.grain = grain(rnd) } } }) })
    this.meshes = [this.pool.mesh]; this.keys = new Float32Array(count); this.order = new Uint16Array(count); this.rows = new Float32Array(this.pool.data.length); this.full = false
    this.ready = Promise.all(['a', 'b'].map((n) => new THREE.TextureLoader().loadAsync(`${base}smoke-${n}.webp`))).then((t) => { if (this.alive) { this.pack(renderer, t); this.full = true } for (const x of t) x.dispose() })
  }
  pack(gl, files) {
    const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FULL, fragmentShader: PACK, uniforms: { tSrc: { value: null } }, depthTest: false, depthWrite: false }), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), s = new THREE.Scene(), c = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), was = gl.getRenderTarget(), tone = gl.toneMapping; q.frustumCulled = false; s.add(q); gl.toneMapping = THREE.NoToneMapping
    files.forEach((f, i) => { f.colorSpace = THREE.NoColorSpace; f.generateMipmaps = false; f.minFilter = THREE.LinearFilter; m.uniforms.tSrc.value = f; gl.setRenderTarget(this.book[i]); gl.render(s, c) }); gl.setRenderTarget(was); gl.toneMapping = tone; q.geometry.dispose(); m.dispose()
  }
  // kind: BURST, ROLL or WISP. solid 0..1, tint: the colour of the smoke itself, heat: how bright its hot gas burns. grow: 2 swells evenly, 20 bursts out and then hangs. from: how many pictures of its book it leaves out
  add(kind, x, y, z, vx, vy, vz, life, s0, s1, turn, spin, solid, tr, tg, tb, heat = 0, { drag = 3.2, lift = 0, near = 0, real = false, low = false, flip = false, wait = 0, grow = 2.6, from = 0 } = {}) {
    const t = (real ? this.real : this.now) + wait, i = this.pool.take(this.now + wait + life + (real ? 1 : 0)), d = this.pool.data; d[i] = x; d[i + 1] = y; d[i + 2] = z; d[i + 3] = t; d[i + 4] = vx; d[i + 5] = vy; d[i + 6] = vz; d[i + 7] = life
    d[i + 8] = s0; d[i + 9] = s1; d[i + 10] = turn; d[i + 11] = spin; d[i + 12] = Math.min(kind.first + from, kind.last - 1); d[i + 13] = grow; d[i + 14] = kind.pace; d[i + 15] = solid
    d[i + 16] = drag; d[i + 17] = lift; d[i + 18] = near; d[i + 19] = (real ? 1 : 0) + (low ? 2 : 0) + (flip ? 4 : 0); d[i + 20] = tr; d[i + 21] = tg; d[i + 22] = tb; d[i + 23] = heat
  }
  update(now, real) { this.now = now; this.real = real }
  // far ones first. The numbers themselves are put in order, so one draw call shows everything right
  flush(now, camera) {
    const p = this.pool, d = p.data, n = p.count, s = p.stride, k = this.keys, o = this.order, e = camera.matrixWorldInverse.elements
    if (this.full && now <= p.until) {
      let live = 0; for (let i = 0; i < n; i++) { const j = i * s, t = (d[j + 19] % 2 ? this.real : now) - d[j + 3]; if (d[j + 7] > 0 && t < d[j + 7]) { const q = (1 - Math.exp(-d[j + 16] * Math.max(t, 0))) / d[j + 16]; k[i] = e[2] * (d[j] + d[j + 4] * q) + e[6] * (d[j + 1] + d[j + 5] * q) + e[10] * (d[j + 2] + d[j + 6] * q) + e[14] + d[j + 18]; let m = live++; while (m > 0 && k[o[m - 1]] > k[i]) { o[m] = o[m - 1]; m-- } o[m] = i } }
      for (let m = 0; m < live; m++) this.rows.set(d.subarray(o[m] * s, o[m] * s + s), m * s)
      p.buffer.array = this.rows; p.geometry.instanceCount = Math.max(live, 1); p.lo = 0; p.hi = Math.max(live, 1) - 1; if (!live) this.rows.fill(0, 0, s); p.flush(now); p.mesh.visible = live > 0
    } else p.mesh.visible = false
  }
  clear() { this.pool.clear() }
  dispose() { this.alive = false; this.pool.dispose(); this.grain.dispose(); for (const b of this.book) b.dispose() }
}
