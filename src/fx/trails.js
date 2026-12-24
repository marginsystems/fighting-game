// The way of a fast limb, a blade or the chain. A leg that swings sweeps a whole surface, from the knee to the toes: the dust it tears along shows as fine threads in the light of the lamps, brightest where the limb is fastest,
// each streak with its own width, its own light and its own end. Never a solid ribbon.
import * as THREE from 'three'
import { HEAD, SHARED, NOISE, LIT } from './glsl.js'
import { layer } from './pool.js'
import { smooth } from '../math.js'

const WAYS = 14, KEEP = 14, FINE = 6, ROWS = (KEEP - 1) * FINE + 1, PAUSE = 1 / 80          // PAUSE: at 120 pictures a second only every second place is kept, or the way would be half as long
// at: place   way: across 0..1, metres along, age 0..1, how strong   look: colour, hardness (0 air, 1 blade)   thread: number of the thread, how many there are + 64 x the dice of this way, how wide the strip is in metres
const IN = 'in vec3 at, thread; in vec4 way, look; out vec4 vWay, vLook; out vec3 vThread;'
const VERT = HEAD + SHARED + LIT + IN + /* glsl */`
out vec3 vLight;
void main() {
  vWay = way; vLook = look; vThread = thread; vec4 mv = viewMatrix * vec4(at, 1.); vLight = look.w > 0. ? vec3(1.) : lit(at, normalize(cameraPosition - at), 1.);
  float top = max(vLight.x, max(vLight.y, vLight.z)); vLight *= 1.4 / max(1.4, top);          // the flash of a blow colours the dust, it does not burn it white
  gl_Position = closer(projectionMatrix * mv, mv.xyz, look.w > 0. ? .06 : -.60);          // torn air lies behind the bodies, also where a foot has passed in front of them: one looks at the fighters, not at the air
}`
const FRAG = HEAD + NOISE + /* glsl */`
in vec4 vWay, vLook; in vec3 vLight, vThread; out vec4 o;
void main() {
  float T = vThread.x, dot_ = fwidth(T), s = vWay.y, age = clamp(vWay.z, 0., 1.), k = 0., cover = .12;          // dot_: how much of a thread one dot of the picture takes
  if (vLook.w > 0.) {                                                                                        // steel: a thin gleam in the middle, and a few hairs beside it
    float y = vWay.x * 2. - 1., n = noise(vec2(y * 3.1 + 40., s * 1.7)), m = noise(vec2(y * 11. + 11., s * 2.6 + 5.));
    k = pow(max(1. - y * y, 0.), mix(1.5, .5, vLook.w)) * mix(pow(n, 2.6) * 1.25 + pow(m, 4.) * 1.1, exp(-y * y * 26.) * 1.6 + pow(m, 4.), vLook.w) * smoothstep(age * .95 - .10, age * .95 + .30, n * .6 + m * .4 + .12) * pow(1. - age, 2.5); cover = .05 * (1. - vLook.w);
  } else {                                                                                                   // torn dust in the light: every thread is made of pieces, a hand to two feet long. Each piece has its own place, its own light and thin ends, so nothing runs through and nothing has an outline
    float code = floor(vThread.y + .5), many = mod(code, 64.), dice = floor(code / 64.) * 5.3, share = clamp(vThread.z / (many * .030), .3, 1.); vec2 mid = vec2(hash(dice + 3.1), hash(dice + 8.7)) * many;          // most of the light runs in two clumps, somewhere across the limb: evenly spread it looks combed. share: a narrow strip has fewer threads, not thinner gaps
    for (float i = -2.; i < 2.5; i++) {
      float c = floor(T) + i; if (c < 0. || c >= many) continue;
      float h = hash(c * 3.7 + dice + 1.3), g = hash(c * 7.1 + dice + 5.9), q = s / mix(.20, .62, g) + h * 9., j = floor(q), u = hash(j * 3.3 + c * 7.7 + dice), v = hash(j * 5.9 + c * 2.1 + dice), from = v * .35, x = clamp((q - j - from) / (.62 + u * .38 - from), 0., 1.), ends = sqrt(max(4. * x * (1. - x), 0.));
      float broad = mix(.05, .40, u * u * u) * (.3 + .7 * ends), wide = max(broad, dot_ * .7), d = (T - c - .5 - (h - .5) * 1.2 - (v - .5) * 1.4) / wide, far0 = (c + .5 - mid.x) / 1.7, far1 = (c + .5 - mid.y) / 1.2, bright = max(exp(-far0 * far0), .75 * exp(-far1 * far1)) * (.4 + .6 * v) + .22 * h * v, dies = mix(.35, 1., g);
      k += exp(-d * d) * broad / wide * ends * ends * (.05 + bright * bright * 2.6) * step(.22, u) * smoothstep(share + .08, share - .08, fract(h * 5.7 + g)) * (1. - smoothstep(dies * .3, dies, age));
    }
    float veil = smoothstep(.22, .85, noise(vec2(T * .40 + dice, s * 2.4)) * .6 + noise(vec2(T * 1.2 + dice, s * 6.5 + 4.)) * .4), y = vWay.x; k += veil * .20 * share * smoothstep(0., .30, y) * smoothstep(0., .30, 1. - y) * pow(1. - age, 1.5); cover = .25;          // thin dust between them
  }
  k *= vWay.w; if (vLook.w <= 0.) k = k / (1. + k * .9); o = vec4(vLook.rgb * vLight * k, min(k * cover, 1.));
}`
export class Trails {
  constructor(shared) {
    const n = WAYS * ROWS * 2, g = this.geometry = new THREE.BufferGeometry(), index = []; this.data = {}; for (const [k, s] of [['at', 3], ['way', 4], ['look', 4], ['thread', 3]]) g.setAttribute(k, new THREE.BufferAttribute(this.data[k] = new Float32Array(n * s), s).setUsage(THREE.DynamicDrawUsage))
    for (let w = 0; w < WAYS; w++) for (let i = 0; i < ROWS - 1; i++) { const q = (w * ROWS + i) * 2; index.push(q, q + 1, q + 2, q + 2, q + 1, q + 3) }
    this.all = Object.values(g.attributes); g.setIndex(index); this.mesh = new THREE.Mesh(g, layer({ vertexShader: VERT, fragmentShader: FRAG, uniforms: shared })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 26; this.mesh.name = 'fx trails'; this.mesh.visible = false; this.meshes = [this.mesh]
    this.list = Array.from({ length: WAYS }, () => ({ key: '', n: 0, p: new Float32Array(KEEP * 3), q: new Float32Array(KEEP * 3), t: new Float64Array(KEEP), s: new Float32Array(KEEP), e: new Float32Array(KEEP), d: new Float32Array(KEEP), wide: .06, life: .16, gone: 1, hard: 0, fine: 5, seed: 0, r: 1, g: 1, b: 1, last: -9 })); this.now = 0; this.count = 0; this.cam = new THREE.Vector3()
    this.T = new Float32Array(KEEP * 3); this.N = new Float32Array(KEEP * 3); this.R = new Float32Array(KEEP); this.C = new Float32Array(KEEP)          // of one way, at every kept place: its direction, the side to which the strip opens, how far, and how far round it has gone since its young end
  }
  // one more place on the way `key`. strong 0..1, wide: half the width in metres of a thing that is only a point, hard: 0 air, 1 blade. inner: the other end of the limb, slow: how fast that end is beside this one, fine: how many threads
  add(key, x, y, z, strong, wide, life, hard, r, g, b, inner = null, slow = 1, fine = 5) {
    let w = null, from = null; for (const q of this.list) if (q.key === key) w = q
    if (w && w.n && this.now - w.last > .12) { w.key = ''; w = null }          // it stood still for a while: the old way may fade, a new one begins
    if (w && w.n > 1) { const p = w.p, k = w.t[0] - w.t[1] < PAUSE && w.n > 2 ? 3 : 0, ax = x - p[k], ay = y - p[k + 1], az = z - p[k + 2], bx = p[k] - p[k + 3], by = p[k + 1] - p[k + 4], bz = p[k + 2] - p[k + 5]; if (ax * bx + ay * by + az * bz < .50 * Math.hypot(ax, ay, az) * Math.hypot(bx, by, bz)) { from = w; w.key = ''; w = null } }          // a sharp turn begins a new way: a sheet that folds looks like paper
    if (!w) { w = this.list[0]; for (const q of this.list) if (q !== from && q.last < w.last) w = q; w.key = key; w.n = 0; w.gone = 1; w.seed = this.count = (this.count + 23) % 97; if (from) { for (let i = 0; i < 3; i++) { w.p[i] = from.p[i]; w.q[i] = from.q[i] } w.t[0] = from.t[0]; w.s[0] = strong * .3; w.e[0] = strong * .3 * slow; w.d[0] = 0; w.n = 1 } }
    const p = w.p, q = w.q; w.wide = wide; w.life = life; w.hard = hard; w.fine = fine; w.r = r; w.g = g; w.b = b; w.last = this.now
    if (w.n && Math.hypot(p[0] - x, p[1] - y, p[2] - z) < .012) { w.t[0] = this.now; return }
    if (w.n < 2 || w.t[0] - w.t[1] >= PAUSE) { for (let i = KEEP - 1; i > 0; i--) { const a = i * 3; p[a] = p[a - 3]; p[a + 1] = p[a - 2]; p[a + 2] = p[a - 1]; q[a] = q[a - 3]; q[a + 1] = q[a - 2]; q[a + 2] = q[a - 1]; w.t[i] = w.t[i - 1]; w.s[i] = w.s[i - 1]; w.e[i] = w.e[i - 1]; w.d[i] = w.d[i - 1] } w.n = Math.min(KEEP, w.n + 1) }
    p[0] = x; p[1] = y; p[2] = z; q[0] = inner ? inner[0] : x; q[1] = inner ? inner[1] : y; q[2] = inner ? inner[2] : z; w.d[0] = w.n > 1 ? w.d[1] + Math.hypot(p[3] - x, p[4] - y, p[5] - z) : 0; w.t[0] = this.now; w.s[0] = strong; w.e[0] = strong * slow
  }
  // whoever is struck swings no more: the ways of these limbs fade at once, in true time. Otherwise they would hang there as long as the blow holds, while the leg stands on the floor again
  drop(first, last) { for (const w of this.list) if (w.n && w.key >= first && w.key <= last) { w.key = ''; w.gone = Math.min(w.gone, .8) } }
  // Asked once for every kept place and then smoothed: a strip that asks anew at every little piece jumps and looks like lightning
  shape(w) {
    const { T, N, R, C } = this, p = w.p, o = w.q, d = w.d, end = w.n - 1, c = this.cam; let most = 0, turn = 1
    for (let i = 0; i <= end; i++) for (let k = 0; k < 3; k++) {
      const a = i * 3 + k, L0 = i ? Math.max(d[i - 1] - d[i], 1e-3) : 1, L1 = i < end ? Math.max(d[i] - d[i + 1], 1e-3) : 1, u = i ? (p[a] - p[a - 3]) / L0 : 0, v = i < end ? (p[a + 3] - p[a]) / L1 : 0; T[a] = !i ? v : i === end ? u : (u * L1 + v * L0) / (L0 + L1)
    }
    if (end > 1) for (let k = 0; k < 3; k++) { const z = end * 3 + k; T[k] = 2 * T[k] - T[3 + k]; T[z] = 2 * T[z] - T[z - 3] }          // both ends go on in their bend
    for (let i = 0; i <= end; i++) {
      const a = i * 3, tx = T[a], ty = T[a + 1], tz = T[a + 2], ex = c.x - p[a], ey = c.y - p[a + 1], ez = c.z - p[a + 2]; let sx = ty * ez - tz * ey, sy = tz * ex - tx * ez, sz = tx * ey - ty * ex, l = Math.hypot(sx, sy, sz) || 1; if (i && sx * N[a - 3] + sy * N[a - 2] + sz * N[a - 1] < 0) l = -l; N[a] = sx / l; N[a + 1] = sy / l; N[a + 2] = sz / l
      const side = R[i] = (o[a] - p[a]) * N[a] + (o[a + 1] - p[a + 1]) * N[a + 1] + (o[a + 2] - p[a + 2]) * N[a + 2]; if (Math.abs(side) > most) { most = Math.abs(side); turn = Math.sign(side) }          // on which side of its way the limb lies: one answer for the whole way, where it is clearest
      const b = a - 3, g = Math.hypot(tx, ty, tz) || 1, h = i ? Math.hypot(T[b], T[b + 1], T[b + 2]) || 1 : 1; C[i] = i ? C[i - 1] + Math.hypot(tx / g - T[b] / h, ty / g - T[b + 1] / h, tz / g - T[b + 2] / h) : 0
    }
    // how far the limb reaches to the side of its way. A thrust along its own axis leaves a narrow way, a swing a broad one, and no way is broader than its own curve
    for (let i = 0; i <= end; i++) { const j = Math.max(1, Math.min(i, end - 1)), room = end > 1 && C[j + 1] - C[j - 1] > .04 ? (d[j - 1] - d[j + 1]) / (C[j + 1] - C[j - 1]) : 9; R[i] = Math.max(0, Math.min(R[i] * turn, room * .8, .7)) }
    for (let n = 0; n < 2; n++) { let was = R[0]; for (let i = 0; i <= end; i++) { const r = R[i]; R[i] = (was + 2 * r + R[Math.min(i + 1, end)]) / 4; was = r } }
    return turn
  }
  // now: two parts matter, one part true time, so that the way hangs in the air while a blow holds and is gone before it lets go
  update(now, camera, real = 0) {
    this.now = now; camera.getWorldPosition(this.cam); const c = this.cam, { T, N, R, C } = this, { at, way, look, thread } = this.data; let live = false
    for (let k = 0; k < WAYS; k++) {
      const w = this.list[k]; if (w.gone < 1) w.gone -= real / .06; const on = w.n > 1 && now - w.t[0] < w.life && w.gone > 0, p = w.p, end = w.n - 1; if (on) live = true; else if (w.key === '') w.n = 0; const turn = on ? this.shape(w) : 1
      for (let i = 0; i < ROWS; i++) {
        const v = (k * ROWS + i) * 2; if (!on) { way[v * 4 + 3] = way[v * 4 + 7] = 0; at.fill(0, v * 3, v * 3 + 6); continue }
        const u = Math.min(i / FINE, end), j = Math.min(Math.floor(u), end - 1), f = u - j, b = j * 3, e = b + 3, L = Math.max(w.d[j] - w.d[j + 1], 1e-3), f2 = f * f, f3 = f2 * f, h0 = 2 * f3 - 3 * f2 + 1, h1 = (f3 - 2 * f2 + f) * L, h2 = 3 * f2 - 2 * f3, h3 = (f3 - f2) * L, g0 = (6 * f2 - 6 * f) / L, g1 = 3 * f2 - 4 * f + 1, g3 = 3 * f2 - 2 * f
        const x = p[b] * h0 + T[b] * h1 + p[e] * h2 + T[e] * h3, y = p[b + 1] * h0 + T[b + 1] * h1 + p[e + 1] * h2 + T[e + 1] * h3, z = p[b + 2] * h0 + T[b + 2] * h1 + p[e + 2] * h2 + T[e + 2] * h3
        const tx = (p[b] - p[e]) * g0 + T[b] * g1 + T[e] * g3, ty = (p[b + 1] - p[e + 1]) * g0 + T[b + 1] * g1 + T[e + 1] * g3, tz = (p[b + 2] - p[e + 2]) * g0 + T[b + 2] * g1 + T[e + 2] * g3
        const ex = c.x - x, ey = c.y - y, ez = c.z - z; let sx = ty * ez - tz * ey, sy = tz * ex - tx * ez, sz = tx * ey - ty * ex, l = Math.hypot(sx, sy, sz) || 1; const open = l / (Math.hypot(tx, ty, tz) * Math.hypot(ex, ey, ez) || 1); if (sx * N[b] + sy * N[b + 1] + sz * N[b + 2] < 0) l = -l; sx /= l; sy /= l; sz /= l
        const age = Math.min(1, (now - (w.t[j] + (w.t[j + 1] - w.t[j]) * f)) / w.life), h = w.wide * (w.hard ? 1 - age * .35 : 1), reach = w.hard ? 0 : R[j] + (R[j + 1] - R[j]) * h2
        // back: the first hand's width behind the limb stays clear and the next half metre comes slowly, or the smear would lie on the sole of the foot and on the face it hits. Where the way runs toward the lens (open) or has gone round too far it ends: a spin would draw a ring around the body
        const m = w.d[j] + (w.d[j + 1] - w.d[j]) * f, back = Math.min(1, Math.max(0, (w.d[0] - m - .10) / .45)), ends = w.hard ? Math.min(1, u * 1.1) * Math.min(1, (end - u) / Math.min(2.5, end)) : back * back * (3 - 2 * back) * Math.min(1, (end - u) / Math.min(1.2, end * .6)) * (1 - smooth(1.4, 2.5, C[j] + (C[j + 1] - C[j]) * f)) * smooth(.15, .55, open)
        for (let i = 0; i < 2; i++) {
          const q = v + i, r = (i ? -h : reach + h) * turn; at[q * 3] = x + sx * r; at[q * 3 + 1] = y + sy * r; at[q * 3 + 2] = z + sz * r; way[q * 4] = i; way[q * 4 + 1] = m; way[q * 4 + 2] = age; way[q * 4 + 3] = (i ? w.s[j] + (w.s[j + 1] - w.s[j]) * f : w.e[j] + (w.e[j + 1] - w.e[j]) * f) * ends * w.gone
          look[q * 4] = w.r; look[q * 4 + 1] = w.g; look[q * 4 + 2] = w.b; look[q * 4 + 3] = w.hard; thread[q * 3] = i ? w.fine + 1 : -1; thread[q * 3 + 1] = w.fine + 64 * w.seed; thread[q * 3 + 2] = reach + h + h
        }
      }
    }
    if (live || this.mesh.visible) for (const a of this.all) a.needsUpdate = true
    this.mesh.visible = live
  }
  clear() { for (const w of this.list) { w.key = ''; w.n = 0; w.last = -9 } this.mesh.visible = false }
  dispose() { this.geometry.dispose(); this.mesh.material.dispose(); this.mesh.removeFromParent() }
}
