// The way of a fast limb, a blade or the chain: smeared air and caught light along the true path, torn into streaks, never a solid ribbon.
import * as THREE from 'three'
import { HEAD, SHARED, NOISE } from './glsl.js'
import { layer } from './pool.js'

const WAYS = 10, KEEP = 12, FINE = 4, ROWS = (KEEP - 1) * FINE + 1
const VERT = HEAD + SHARED + /* glsl */`
in vec3 at; in vec4 way, look; out vec4 vWay; out vec4 vLook; void main() { vWay = way; vLook = look; vec4 mv = viewMatrix * vec4(at, 1.); gl_Position = closer(projectionMatrix * mv, mv.xyz, .06); }`
// way: across -1..1, metres along, age 0..1, how strong   look: colour, hardness
const FRAG = HEAD + NOISE + /* glsl */`
in vec4 vWay; in vec4 vLook; out vec4 o;
void main() {
  float y = vWay.x, a = vWay.z, n = noise(vec2(y * 3.1 + 40., vWay.y * 1.7)), m = noise(vec2(y * 11. + 11., vWay.y * 2.6 + 5.)), edge = pow(max(1. - y * y, 0.), mix(1.5, .5, vLook.w));
  float lines = mix(pow(n, 2.6) * 1.25 + pow(m, 4.) * 1.1, exp(-y * y * 26.) * 1.6 + pow(m, 4.), vLook.w), tear = smoothstep(a * .95 - .10, a * .95 + .30, n * .6 + m * .4 + .12);
  float k = edge * lines * tear * pow(max(1. - a, 0.), 2.5) * vWay.w; o = vec4(vLook.rgb * k, k * .05 * (1. - vLook.w));
}`

export class Trails {
  constructor(shared) {
    const n = WAYS * ROWS * 2, g = this.geometry = new THREE.BufferGeometry(), index = []
    this.at = new Float32Array(n * 3); this.way = new Float32Array(n * 4); this.look = new Float32Array(n * 4)
    for (const [k, a, s] of [['at', this.at, 3], ['way', this.way, 4], ['look', this.look, 4]]) g.setAttribute(k, new THREE.BufferAttribute(a, s).setUsage(THREE.DynamicDrawUsage))
    for (let w = 0; w < WAYS; w++) for (let i = 0; i < ROWS - 1; i++) { const q = (w * ROWS + i) * 2; index.push(q, q + 1, q + 2, q + 2, q + 1, q + 3) }
    g.setIndex(index); this.mesh = new THREE.Mesh(g, layer({ vertexShader: VERT, fragmentShader: FRAG, uniforms: shared })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 26; this.mesh.name = 'fx trails'; this.mesh.visible = false; this.meshes = [this.mesh]
    this.list = Array.from({ length: WAYS }, () => ({ key: '', n: 0, p: new Float32Array(KEEP * 3), t: new Float32Array(KEEP), s: new Float32Array(KEEP), d: new Float32Array(KEEP), wide: .06, life: .16, hard: 0, r: 1, g: 1, b: 1, fed: false, last: -9 })); this.now = 0; this.cam = new THREE.Vector3()
  }
  // one more point on the way `key`. strong 0..1, wide: half the width in metres, hard: 0 air, 1 blade
  add(key, x, y, z, strong, wide, life, hard, r, g, b) {
    let w = null; for (const q of this.list) if (q.key === key) w = q
    if (!w) { w = this.list[0]; for (const q of this.list) if (q.last < w.last) w = q; w.key = key; w.n = 0 }
    if (this.now - w.last > .12) w.n = 0
    const p = w.p; if (w.n && Math.hypot(p[0] - x, p[1] - y, p[2] - z) < .012) { w.last = this.now; w.t[0] = this.now; return }
    if (w.n > 1) { const ax = x - p[0], ay = y - p[1], az = z - p[2], bx = p[0] - p[3], by = p[1] - p[4], bz = p[2] - p[5]; if (ax * bx + ay * by + az * bz < .30 * Math.hypot(ax, ay, az) * Math.hypot(bx, by, bz)) w.n = 1 }          // a sharp turn begins a new way: a sheet that folds looks like paper
    for (let i = KEEP - 1; i > 0; i--) { p[i * 3] = p[i * 3 - 3]; p[i * 3 + 1] = p[i * 3 - 2]; p[i * 3 + 2] = p[i * 3 - 1]; w.t[i] = w.t[i - 1]; w.s[i] = w.s[i - 1]; w.d[i] = w.d[i - 1] }
    w.d[0] = w.n ? w.d[1] + Math.hypot(p[3] - x, p[4] - y, p[5] - z) : 0; p[0] = x; p[1] = y; p[2] = z; w.t[0] = this.now; w.s[0] = strong; w.n = Math.min(KEEP, w.n + 1); w.wide = wide; w.life = life; w.hard = hard; w.r = r; w.g = g; w.b = b; w.last = this.now
  }
  update(now, camera) {
    this.now = now; camera.getWorldPosition(this.cam); const c = this.cam; let live = false
    for (let k = 0; k < WAYS; k++) {
      const w = this.list[k], on = w.n > 1 && now - w.t[0] < w.life; if (on) live = true
      for (let i = 0; i < ROWS; i++) {
        const q = (k * ROWS + i) * 2; if (!on) { this.way[q * 4 + 3] = this.way[q * 4 + 7] = 0; this.at.fill(0, q * 3, q * 3 + 6); continue }
        const u = Math.min(i / FINE, w.n - 1), j = Math.min(Math.floor(u), w.n - 2), f = u - j, a = Math.max(j - 1, 0) * 3, b = j * 3, e = b + 3, d = Math.min(j + 2, w.n - 1) * 3, p = w.p, f2 = f * f, f3 = f2 * f, c0 = -.5 * f3 + f2 - .5 * f, c1 = 1.5 * f3 - 2.5 * f2 + 1, c2 = -1.5 * f3 + 2 * f2 + .5 * f, c3 = .5 * f3 - .5 * f2
        const g0 = -1.5 * f2 + 2 * f - .5, g1 = 4.5 * f2 - 5 * f, g2 = -4.5 * f2 + 4 * f + .5, g3 = 1.5 * f2 - f
        const x = p[a] * c0 + p[b] * c1 + p[e] * c2 + p[d] * c3, y = p[a + 1] * c0 + p[b + 1] * c1 + p[e + 1] * c2 + p[d + 1] * c3, z = p[a + 2] * c0 + p[b + 2] * c1 + p[e + 2] * c2 + p[d + 2] * c3
        const tx = p[a] * g0 + p[b] * g1 + p[e] * g2 + p[d] * g3, ty = p[a + 1] * g0 + p[b + 1] * g1 + p[e + 1] * g2 + p[d + 1] * g3, tz = p[a + 2] * g0 + p[b + 2] * g1 + p[e + 2] * g2 + p[d + 2] * g3
        const ex = c.x - x, ey = c.y - y, ez = c.z - z; let sx = ty * ez - tz * ey, sy = tz * ex - tx * ez, sz = tx * ey - ty * ex; const l = Math.hypot(sx, sy, sz) || 1, age = Math.min(1, (now - (w.t[j] + (w.t[j + 1] - w.t[j]) * f)) / w.life), h = w.wide * (1 - age * .35) / l; sx *= h; sy *= h; sz *= h
        const s = (w.s[j] + (w.s[j + 1] - w.s[j]) * f) * Math.min(1, u * 1.1) * Math.min(1, (w.n - 1 - u) / Math.min(2.5, w.n - 1)), m = w.d[j] + (w.d[j + 1] - w.d[j]) * f
        for (let v = 0; v < 2; v++) { const g = v ? 1 : -1, o = q + v; this.at[o * 3] = x + sx * g; this.at[o * 3 + 1] = y + sy * g; this.at[o * 3 + 2] = z + sz * g; this.way[o * 4] = g; this.way[o * 4 + 1] = m; this.way[o * 4 + 2] = age; this.way[o * 4 + 3] = s; this.look[o * 4] = w.r; this.look[o * 4 + 1] = w.g; this.look[o * 4 + 2] = w.b; this.look[o * 4 + 3] = w.hard }
      }
    }
    if (live || this.mesh.visible) for (const a of [this.geometry.attributes.at, this.geometry.attributes.way, this.geometry.attributes.look]) a.needsUpdate = true
    this.mesh.visible = live
  }
  clear() { for (const w of this.list) { w.key = ''; w.n = 0; w.last = -9 } this.mesh.visible = false }
  dispose() { this.geometry.dispose(); this.mesh.material.dispose(); this.mesh.removeFromParent() }
}
