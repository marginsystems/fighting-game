// A sheet of blood or sweat that a blow tears off: it opens at its weak spots, runs together into threads and breaks into drops. The pictures (textures/liquid.py) show speeds instead of places, so every bit of them flies on its own way like a real drop, and the whole is bent like a bowl.
import * as THREE from 'three'
import { HEAD, SHARED, NOISE, LIT } from './glsl.js'
import { Pool, grid, layer, picture } from './pool.js'
import { WET } from './liquid.js'

const PAGES = 12
// iA: place, start   iB: speed of what flies along the blow, end   iC: speed of what flies across it, how fast it breaks   iD: what, first page, bend, how thick
const VERT = HEAD + SHARED + /* glsl */`
in vec2 at; in vec4 iA, iB, iC, iD; out vec2 vAt; out vec3 vCut, vPos, vX, vY, vEye; out vec4 vHow;
void main() {
  float t = uClock.x - iA.w; vAt = at * .5 + .5; vPos = vX = vY = vEye = vec3(0.); vHow = vec4(0.); vCut = vec3(0.); if (t < 0. || uClock.x > iB.w || iB.w <= 0.) { gl_Position = GONE; return; }
  float x = -.12 + 1.16 * vAt.x, y = 1.16 * (vAt.y - .5), s = length(iB.xyz) * iD.z; vec3 n = normalize(cross(iB.xyz, iC.xyz) + 1e-5), v = iB.xyz * x + iC.xyz * y + n * s * (y * y * 2.4 + x * (x - .5) * .7);
  vec3 p = path(iA.xyz, v, 2.6, 9.8, t); vX = normalize(iB.xyz + n * s * (1.4 * x - .35)); vY = normalize(iC.xyz + n * s * 4.8 * y); vPos = p; vEye = cameraPosition - p; vec4 mv = viewMatrix * vec4(p, 1.);
  float e = (1. - exp(-2.6 * t)) / 2.6, on = max(e * iC.w / .168, 1.), h = 1.3 * sqrt(1. - 1. / (on * on)); vCut = vec3(.5 * sqrt(h / (h + 6.)) + .36 * smoothstep(.35, 1., t / max(iB.w - iA.w, 1e-3)), length(iB.xyz) * e * 1.16 / 256., min(exp(-2.6 * t) * uShut * .008 / max(e, 1e-3), .30));          // from the last page on the drops keep their size while they fly apart, so they get smaller in the picture. y: metres to a dot, z: how much of its way a bit flies while the shutter is open
  float page = clamp(log(max(e, 1e-4) * iC.w / .028) / 1.792, 0., 1.) * ${(PAGES - 1).toFixed(1)}, at0 = min(floor(page), ${(PAGES - 2).toFixed(1)}); vHow = vec4(iD.y + at0, page - at0, iD.x, iD.w * smoothstep(.65, 1.55, -mv.z));
  gl_Position = closer(projectionMatrix * mv, mv.xyz, .30);
}`
const FRAG = HEAD + SHARED.split('\n')[1] + NOISE + LIT + WET + /* glsl */`
uniform sampler2D tBook; in vec2 vAt; in vec3 vCut, vPos, vX, vY, vEye; in vec4 vHow; out vec4 o;
float page(vec2 q, float n, vec2 gx, vec2 gy) { return textureGrad(tBook, (vec2(mod(n, 8.), 7. - floor(n / 8.)) + clamp(q, .004, .996)) / 8., gx, gy).r; }
float both(vec2 q, vec2 gx, vec2 gy) { float n = floor(vHow.x + .5); return mix(page(q, n, gx, gy), page(q, n + 1., gx, gy), vHow.y); }
float high(float v) { float t = max(v - .5, 0.) * 2.; t = min(t * t, .9); return 6. * t / (1. - t); }          // in dots of the picture
void main() {
  // the slopes come first: once a dot is thrown away, some cards no longer know them
  vec2 dx = dFdx(vAt), dy = dFdy(vAt), gx = dx / 8., gy = dy / 8.; float v = both(vAt, gx, gy), e = max(fwidth(v), .02), cut = .5 + vCut.x * (.55 + .9 * noise(vAt * 17. + vHow.x)), a = clamp((v - cut) / e + .5, 0., 1.); vec2 go = (vAt - vec2(.103, .5)) * vCut.z;
  if (dot(go, go) * 65536. > 1.) { for (int i = 1; i < 5; i++) a += clamp((both(vAt - go * float(i) * .2, gx, gy) - cut) / e + .5, 0., 1.); a *= .2; }          // every bit flies straight away from where it was torn off, so its picture is drawn out along that way
  if (vPos.y < .002) discard;
#ifdef FAR
  if (a * vHow.w < .5) discard; o = vec4(0.); return;
#endif
  float fog = max(page(vAt, floor(vHow.x + .5 + vHow.y), vec2(12. / 2048., 0.), vec2(0., 12. / 2048.)) * 1.2 - .10, 0.); fog *= fog * step(.5, vHow.z) * (1. - smoothstep(.0, .22, vCut.x)); if (fog > .001) fog *= (.35 + 1.1 * fbm(vAt * 11. + vHow.x)) * .26;          // the finest of it: a red breath in the shape of the splash
  if ((a + fog) * vHow.w < .01) discard;
  float d = max(1.1 / 256., (length(dx) + length(dy)) * .5), h = high(v); vec2 g = (vec2(high(both(vAt + vec2(d, 0.), gx, gy)), high(both(vAt + vec2(0., d), gx, gy))) - h) / (d * 256.);
  g += (vec2(noise(vAt * 71. + vHow.x), noise(vAt.yx * 67. + vHow.x)) - .5) * min(h, 1.);          // small waves: a smooth sheet would throw one grey patch of light
  vec3 eye = normalize(vEye), f = normalize(cross(vX, vY)); if (dot(f, eye) < 0.) f = -f; vec3 n = normalize(f - vX * g.x - vY * g.y);
  float deep = vHow.z < .5 ? 2. : 1. - exp(-(high(both(vAt, vec2(max(length(gx), 3. / 2048.), 0.), vec2(0., max(length(gy), 3. / 2048.)))) + .15) * vCut.y * 1200.);          // how much blood the light goes through, taken a little wider: a drop has no bright rim
  o = wet(vHow.z, vPos, n, eye, deep, a);
  fog = min(fog, .5) * (1. - o.a); o.rgb += vec3(.070, .0019, .0016) * lit(vPos, f, .9) * .5 * fog; o.a += fog; o *= min(vHow.w, 1.);
}`

export class Splash {
  constructor(shared, rnd, { base, count = 48 } = {}) {
    this.r = rnd; this.now = 0; this.full = false; this.alive = true; this.eye = new THREE.Vector3(0, 1.4, 6); this.book = null
    this.pool = new Pool({ count, rows: 4, base: grid(5), order: 23, name: 'fx splash', material: layer({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.u = { ...shared, tBook: { value: null } } }) }); this.meshes = [this.pool.mesh]
    this.ready = picture(`${base}liquid.webp`).then((t) => { if (!t) return; if (!this.alive) { t.dispose(); return } t.format = THREE.RedFormat; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 2; this.book = this.u.tBook.value = t; this.full = true })
  }
  // d: the way of the blow, speed of the fastest bits. wide: how far it opens, which: 0..3 a fan, 4 a jet, pace: how fast it breaks up
  add(kind, x, y, z, dx, dy, dz, speed, { wide = 1, which = -1, bend, wait = 0, life = .9, pace = 1, thick = 1 } = {}) {
    const r = this.r, e = this.eye; let ex = e.x - x, ey = e.y - y, ez = e.z - z, l = Math.hypot(ex, ey, ez) || 1; ex /= l; ey /= l; ez /= l; l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l
    const k = (dx * ex + dy * ey + dz * ez) * .7; dx -= ex * k; dy -= ey * k; dz -= ez * k          // straight into the lens one would see its edge only: it opens across the view, the loose drops keep the true way
    let sx = ey * dz - ez * dy, sy = ez * dx - ex * dz, sz = ex * dy - ey * dx; l = Math.hypot(sx, sy, sz); if (l < 1e-3) { sx = 0; sy = 1; sz = 0; l = 1 } sx /= l; sy /= l; sz /= l; const m = Math.hypot(dx, dy, dz) || 1; dx /= m; dy /= m; dz /= m
    const a = (r() - .5) * 1.3, c = Math.cos(a) * (r() < .5 ? -1 : 1), s = Math.sin(a), nx = dy * sz - dz * sy, ny = dz * sx - dx * sz, nz = dx * sy - dy * sx, w = speed * wide, t = this.now + wait          // turned a little about its way, no two lie in one plane
    const i = this.pool.take(t + life), d = this.pool.data; d[i] = x; d[i + 1] = y; d[i + 2] = z; d[i + 3] = t; d[i + 4] = dx * speed; d[i + 5] = dy * speed; d[i + 6] = dz * speed; d[i + 7] = t + life
    d[i + 8] = (sx * c + nx * s) * w; d[i + 9] = (sy * c + ny * s) * w; d[i + 10] = (sz * c + nz * s) * w; d[i + 11] = pace; d[i + 12] = kind; d[i + 13] = (which < 0 ? r() * 4 | 0 : which) * PAGES; d[i + 14] = bend ?? (r() - .5) * 1.1; d[i + 15] = thick
  }
  update(now, camera) { this.now = now; camera.getWorldPosition(this.eye) }
  flush(now) { this.pool.flush(now); if (!this.full) this.pool.mesh.visible = false }
  clear() { this.pool.clear() }
  dispose() { this.alive = false; this.pool.dispose(); this.book?.dispose() }
}
