// Smoke, dust, steam and hot gas: pictures of a real fluid simulation (textures/smoke.py) that carry their light from six sides, so the lamps of the stage and every flash light them.
import * as THREE from 'three'
import { lerp, smooth } from '../math.js'
import { HEAD, SHARED } from './glsl.js'
import { Pool, grid, layer } from './pool.js'
import { picture } from './pictures.js'

// book: first and last picture, how time runs through it. A flame stays in the first, hot pictures of the blast for longer. Burst and roll start at the left of their picture and run to the right
export const BURST = { first: 0, last: 23, pace: .571 }, FLAME = { first: 0, last: 23, pace: 1.7 }, ROLL = { first: 24, last: 39, pace: .667 }, WISP = { first: 40, last: 55, pace: 1 }
const HOT = 1.6          // a blast that burns stays longer in its first pages, the ones with fire in them, so it burns as long as the blow holds everything still
// iA: place, start   iB: speed, life   iC: size at the start, at the end, turn, turn speed   iD: first picture, how fast it bursts out, pace, how solid   iE: drag, lift, near, flags (1 true time, 2 lies on the floor, 4 mirrored)   iF: tint, heat   iG: how far true time was ahead when it was born, how much longer than high
const VERT = HEAD + SHARED + /* glsl */`
in vec2 at; in vec4 iA, iB, iC, iD, iE, iF, iG; out vec4 vCell, vMix, vAt, vUse; out vec3 vR, vL, vT, vB, vF, vK, vPos, vTint, vHot;
#ifdef FAR
flat out vec2 vLens;
#endif
vec3 mid;
uniform float uFar; const float STALE = 2.3;
vec3 soft(vec3 c, float top) { return c / max(1., max(c.r, c.b) / top); }          // a strong lamp must not turn smoke into coloured fog
vec3 side(vec3 n) {
  vec3 c = mix(uGround, uSky, n.y * .5 + .5) * .7;
  for (int i = 0; i < 3; i++) { float e = dot(n, uLampDir[i]), d = max(e, 0.); d *= d; c += uLampCol[i] * mix(d * d, max(e + .55, 0.) * .42, uOpen); }          // steep, so that a lamp models the billows and does not fill them. In the open the sun goes through dust and comes out of it on every side
  for (int i = 0; i < 4; i++) { vec3 l = uFlashAt[i].xyz - mid; float q = dot(l, l), d = max(dot(n, l) / sqrt(q + 1e-4), 0.); c += soft(uFlashCol[i], 2.2) * d * d * .28 / (q + .30); }
  return c;
}
// where a picture lies in the book: the blast has 24 large ones in the upper three rows, the others are half as wide
vec2 cell(float n) { return n < 23.5 ? vec2(mod(n, 8.) / 8., .75 - floor(n / 8.) * .25) : vec2(mod(n - 24., 16.) / 16., .125 - floor((n - 24.) / 16.) * .125); }
// the first pictures of the blast are drawn closer, so that they fill their place as well: how much of the whole each one shows
float window(float n) { return .30 + .62 * pow(clamp(n / 23., 0., 1.), .68); }
void main() {
  float flags = iE.w, real = mod(flags, 2.), low = mod(floor(flags / 2.), 2.), flip = mod(floor(flags / 4.), 2.) * -2. + 1., big = step(iD.x, 23.5);          // big: 1 for the pages of the explosion and the flames, 0 for the dust that rolls (from 24) and for wisps (from 40)
  float t = mix(uClock.x, uClock.y, real) - iA.w, u = t / max(iB.w, 1e-4); vCell = vMix = vAt = vUse = vec4(0.); vHot = vec3(0.); vR = vL = vT = vB = vF = vK = vPos = vTint = vec3(0.);
  if (t < 0. || u >= 1. || iB.w <= 0.) { gl_Position = GONE; return; }
  float e = (1. - exp(-iE.x * t)) / iE.x, s = mix(iC.x, iC.y, 1. - pow(max(1. - u, 0.), iD.y)); vec3 p = iA.xyz + iB.xyz * e + vec3(0., iE.y * t * t / (1. + t), 0.);
  vec3 eye = normalize(cameraPosition - p), right = normalize(cross(vec3(0., 1., 0.), eye) + vec3(1e-5, 0., 0.)), up = cross(eye, right); if (low > .5) up = vec3(0., 1., 0.);
  float a = iC.z + iC.w * e; vec3 x = (right * cos(a) + up * sin(a)) * flip, y = up * cos(a) - right * sin(a); mid = p;
  float all = (big > .5 ? 23. : iD.x < 39.5 ? 39. : 55.) - iD.x, f = clamp(pow(max(u, 1e-5), iD.z) * all, 0., all - .001), n = floor(f), w0 = mix(1., window(iD.x + n), big), w1 = mix(1., window(iD.x + n + 1.), big);
  vec2 from = vec2(big > .5 ? .33 : iD.x < 39.5 ? .20 : .5, low > .5 ? 0. : .5), q = from + (at * .5 + .5 - from) * w1; vec3 w = p + (x * (q.x - from.x) * 2. * iG.y + y * (q.y - from.y) * mix(2., 1., low) / sqrt(iG.y)) * s;
  float under = .015 - w.y, foot = 0.; if (under > 0.) { foot = low > .5 ? 0. : clamp(under / (s * .30 + .05), 0., 1.); w.y = .015 + under * .03; w += normalize(vec3(eye.x, 0., eye.z) + 1e-4) * under * .85; }          // what would go through the floor spreads along it and thins out
  vec4 mv = viewMatrix * vec4(w, 1.); vPos = w; vTint = iF.rgb; gl_Position = closer(projectionMatrix * mv, mv.xyz, iE.z);
  vAt = vec4(q, fract(vec2(iA.w * 7.31 + iC.x * 31.7, iA.x * 5.17 + iC.y * 19.3))); vUse = vec4(w0, w1, from.x, big); vCell = vec4(cell(iD.x + n), cell(iD.x + n + 1.)); float ahead = max(uClock.y - uClock.x - iG.x, 0.) * (1. - real);          // it goes on ageing for a while when a blow holds everything still, so that the hall is seen again soon after
  vMix = vec4(f - n, foot > 0. ? -foot : w.y, iD.w * smoothstep(0., .035, u) * (1. - smoothstep(.70, 1., u)) * (1. - .45 * low * u), low + min(u + min(ahead, .14) * STALE * big, .99) * .5);
  vR = side(x) * iF.rgb; vL = side(-x) * iF.rgb; vT = side(y) * iF.rgb; vB = side(-y) * iF.rgb; vF = side(eye) * iF.rgb; vK = side(-eye) * iF.rgb * .8; float held = step(1.2, iD.z) * step(iD.z, 1.65); vHot = vec3(iF.w * (1. - smoothstep(.62, .84, u)), 1. - (1. - smoothstep(.18, .80, u)) * exp(-ahead * STALE), 1. + held * .07 * (iD.x + f)); vHot.y *= iD.z > 1.65 ? .25 : 1.;          // it goes on cooling while a blow holds everything still. A flame hardly breaks up, it is fed from below
#ifdef FAR
  if (big < .5) { gl_Position = GONE; return; } vec4 h = projectionMatrix * vec4(0., 0., -uFar, 1.); gl_Position.z = h.z / h.w * gl_Position.w; vLens = vec2(projectionMatrix[2].z, projectionMatrix[3].z);
#endif
}`
const FRAG = HEAD + /* glsl */`
vec3 soft(vec3 c, float top) { return c / max(1., max(c.r, c.b) / top); }
uniform sampler2D tSolid, tLitA, tLitB, tN; uniform float uOpen; uniform vec4 uFlashAt[4]; uniform vec3 uFlashCol[4]; in vec4 vCell, vMix, vAt, vUse; in vec3 vR, vL, vT, vB, vF, vK, vPos, vTint, vHot; out vec4 o;
#ifdef FAR
uniform float uFar; flat in vec2 vLens;
#endif
void main() { float burn = abs(vHot.x), volt = step(vHot.x, -1e-5);          // heat below zero: no fire of coal and steel but the blue-white one of a discharge
 
  float low = step(.5, vMix.w), age = (vMix.w - low) * 2., big = vUse.w; vec4 n = texture(tN, vAt.xy * .55 + vAt.zw), m = texture(tN, vAt.xy * 1.7 + vAt.wz), g = texture(tN, vAt.xy * 5.3 + vAt.zw * 3.);          // broad and fine unevenness, and the grain of the powder
  vec2 from = vec2(vUse.z, .5 - .5 * low), q = vAt.xy + (n.xy - .5) * vec2(.10, .10 - low * .03) * mix(1., .45, big) + (m.xy - .5) * mix(.035, .024, big) + (g.xy - .5) * .011 * big, size = mix(vec2(.0625, .125), vec2(.125, .25), big) * vec2(1., 1. - low * .5);
  vec2 q0 = vCell.xy + clamp(from + (q - from) / vUse.x, .012, .988) * size, q1 = vCell.zw + clamp(from + (q - from) / vUse.y, .012, .988) * size;
  vec2 a = mix(texture(tSolid, q0).rg, texture(tSolid, q1).rg, vMix.x); a *= a; a.g = min(a.g * vHot.z, 1.);          // how solid, heat. The pictures lose half of their heat on the way: what burns through a stop gets it back
  float thin = 1. - (1. - low) * smoothstep(.0, .50, -vMix.y);          // what spreads on the floor thins out, its fire too
  thin *= 1. - smoothstep(.38, .20, vPos.y) * smoothstep(2.9, 2.6, vPos.z) * smoothstep(.42, .04, abs(abs(vPos.x) - 5.3) + (n.x - .5) * .20);          // the barrier stands on a steel kerb: a card that runs through it would end there in a straight line
  thin *= 1. - low * smoothstep(5.10, 5.42, abs(vPos.x) + (n.y - .5) * .30) * smoothstep(3.1, 2.7, vPos.z);          // and what rolls over the floor does not get past it: it would lie like a veil over those who stand there
  thin *= mix(1., smoothstep(-.050, .012, q.x - from.x + (n.y - .5) * .05 + (m.y - .5) * .05), big);          // the blast flies on with the blow. What splashes back in its pictures would be a tongue that leaves the mouth of the one who strikes
  // dust stands on the floor with an uneven foot: a card would end in a straight line
  float tear = age * mix(1.05, 1.75, big) - .10 + (n.z - .5) * .9, k = vMix.z * smoothstep(tear, tear + mix(mix(.55, .48, low), .30, big), sqrt(a.r) + (m.z - .5) * .45 + (g.x - .5) * max(.34 * big, .16 * low)) * mix(1., smoothstep(-.005, .02, vMix.y) * smoothstep(.0, .05 + .12 * n.x, vAt.y - .14 * smoothstep(.40, .66, m.x * .6 + n.y * .4)) * smoothstep(.98, .52, vAt.y + (n.z - .5) * .55 + (m.x - .5) * .16), low) * thin, hot = a.g * burn * thin; if (a.r * k < .003 && hot < .003) discard;
  float raw = a.r; a.r = mix(a.r, smoothstep(.11, .56, a.r * (1. + (m.y - .5) * .9 + (g.y - .5) * .7)), big);          // powder is thick: solid billows with gaps between them, no veil that the machines behind shine through
  // it burns hottest where the blow struck and goes out from the edge, and what is left breaks into veins that shrink
  float far = length((q - from) * vec2(1., 1. - low * .5)), h = a.g * mix(1., 1.30 - .95 * smoothstep(.08, .46, far + (n.y - .5) * .18), big) + big * .13 * smoothstep(.22, .0, far + (m.y - .5) * .20) * smoothstep(.50, .10, age) * smoothstep(.35, .70, m.x) * 2. * step(.001, burn), cut = vHot.y * (.11 + .19 * n.z) - .01, late = big * smoothstep(.45, .95, age); h = max(h - cut - big * smoothstep(.58, 1.04, age) * (.10 + .85 * m.z), 0.) / max(1. - cut * 1.6, .2) * mix(1., .55 + .9 * m.z, big * .8) * thin;
  float fold = texture(tN, q * vec2(1.2, 3.7) + vAt.wz * 5.).x; fold = 1. - min(abs(fold - .5) * 3.2, 1.); h *= mix(1., .68 + .75 * fold * fold, big * smoothstep(.04, .24, age));          // a flame is thin sheets of light: they shine where they are folded, in long lines along its way. Without them a torn-off piece would be smooth like a leaf
  float top = mix(1.6, .70, smoothstep(.03, .28, age)), h4 = h / top; h4 *= h4; h /= sqrt(sqrt(1. + h4 * h4));          // only the first instant is white-hot. A rag that has flown away from the blow glows yellow, then orange: else its heart hangs in the air as a white pill
  float body = max(a.r, min(smoothstep(.05, .30, h) * burn, 1.)) * min(k, 1.); float day = uOpen * smoothstep(.12, .52, h) * min(burn, 1.); body = max(body, day * .94);          // fire hides what is behind it as well, its faint edge does not. Before a blue sky it has to: red light on top of blue is lilac
#ifdef FAR
  if (body < .02) discard; float away = uFar + mix(.6, 4.7, .5 - sin(asin(clamp(body * smoothstep(.15, .75, vMix.y), 0., 1.) * 2. - 1.) / 3.)); gl_FragDepth = .5 - .5 * vLens.x + .5 * vLens.y / away; o = vec4(0.); return;          // the last step darkens what stands far behind the bodies, along a smoothstep over metres. This is the same curve backwards: smoke that hides half of the wall takes away half of the dark. So there is no edge where the smoke itself has none. Near the floor it is as far as the floor
#endif
  vec3 la = mix(texture(tLitA, q0).rgb, texture(tLitA, q1).rgb, vMix.x), lb = mix(texture(tLitB, q0).rgb, texture(tLitB, q1).rgb, vMix.x); la *= la; lb *= lb;          // light from right, left, top | front, back, below
  vec3 c = (vR * la.r + vL * la.g + vT * la.b + vB * lb.b + vK * lb.g) * .25 + vF * lb.r * .10, in4 = vec3(0.);
  for (int i = 0; i < 4; i++) { vec3 l = (uFlashAt[i].xyz - vPos) * vec3(1., 1., .3); float n = .06 / (dot(l, l) * 1.1 + .06); in4 += soft(uFlashCol[i], .9) * pow(vec3(n), mix(uFlashCol[i].r >= uFlashCol[i].b ? vec3(1., 1.55, 2.5) : vec3(1.2, 1.05, .95), vec3(2.), max(1. - big, smoothstep(.15, .50, age)))); }          // the blow lights its smoke from inside: white-hot near it, orange, then dark red. Dust and what has burnt out take only what is close to them and stay grey: no brown fog
  float deep = clamp((la.r + la.g + la.b) / max(lb.r * 2.6, .02), 0., 1.); float full = dot(c, vec3(.3, .5, .2)) / max(dot(vTint, vec3(.333)), .01); c *= mix(mix(mix(.12, .62, uOpen), 1.30, deep * deep), .66 * mix(.90, mix(mix(.12, .75, uOpen), 2.0, smoothstep(.08, .55, full)), smoothstep(.02, .30, raw)) * (.80 + .40 * g.y), big); c += vTint * .075 * big; c += (c * 1.1 + vK * lb.g * lb.g * .55) * low;          // the side a lamp shines on is clear, the side turned away falls into the dark but never to black, light wanders inside smoke; thin edges let it through
  in4 *= (lb.r * .25 + lb.g * .75) * mix(9. * dot(vTint, vec3(.333)), .42, big); c += in4 / (1. + max(in4.r, in4.b) * 1.5);
  vec3 fire = mix(vec3(1., .26, .036), mix(vec3(1., .37, .075), vec3(1., .70, .32), smoothstep(.42, .95, h)), smoothstep(.06, .42, h)) * mix(vec3(1.), vec3(.90, .50, .26), late) * h * h * smoothstep(.09, .38, h) * burn * 3.9; if (volt > .5) fire = mix(vec3(.10, .12, 1.), mix(vec3(.10, .34, 1.), vec3(.66, .86, 1.), smoothstep(.36, .90, h)), smoothstep(.06, .42, h)) * mix(vec3(1.), vec3(.42, .30, .80), late) * h * h * smoothstep(.09, .38, h) * burn * 3.6;          // it goes out by losing area: what is left breaks into threads that get red and thin. If it only got darker, it would hang there as a brown leaf
  fire = max(fire, mix(vec3(1.05, .30, .035), vec3(.08, .24, 1.05), volt) * day * (.45 + 1.1 * h * h));          // and what hides the sky there glows orange up to its edge, or a flame would have a black outline
  o = vec4(c * body + fire, body);
}`
// the files hold grey pictures next to each other, so that packing cannot mix them; the card puts them into the channels of its textures once. uIn: how many lie side by side and on top of each other, uRow: which row
const PACK = HEAD + /* glsl */`
uniform sampler2D tSrc; uniform vec2 uIn; uniform float uRow; in vec2 vUv; out vec4 o;
float at(float i) { float x = uIn.x > 1.5 ? i : 0., y = uIn.x > 1.5 ? uRow : i; return texture(tSrc, (vec2(x, uIn.y - 1. - y) + vUv) / uIn).r; }
void main() { o = vec4(at(0.), at(1.), uIn.x > 1.5 ? at(2.) : 0., 1.); }`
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
    this.r = rnd; this.now = 0; this.real = 0; const low = quality === 'low', wide = low ? 2048 : 4096
    const target = (w, format) => { const t = new THREE.WebGLRenderTarget(w, w / 2, { depthBuffer: false, format, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, colorSpace: THREE.NoColorSpace }); t.texture.anisotropy = 2; return t }
    this.book = [target(wide, THREE.RGFormat), target(wide / 2, THREE.RGBAFormat), target(wide / 2, THREE.RGBAFormat)]
    this.pool = new Pool({ count, rows: 7, base: grid(8), order: 20, name: 'fx smoke', material: layer({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.u = { ...shared, uFar: { value: 9 }, tSolid: { value: this.book[0].texture }, tLitA: { value: this.book[1].texture }, tLitB: { value: this.book[2].texture }, tN: { value: this.grain = grain(rnd) } } }) })
    // where it is solid it also writes how far away it is, all of it in one plane behind the bodies. The lens would blur it like the far wall otherwise, and the dark creases of the machines would show through it. Where it thins out, that distance slides back to the wall as far as the wall is seen through it
    const far = this.far = new THREE.Mesh(this.pool.geometry, layer({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.u, defines: { FAR: 1 }, colorWrite: false, depthWrite: true, blending: THREE.NoBlending })); far.frustumCulled = false; far.renderOrder = 21; far.name = 'fx smoke depth'; far.visible = false; far.matrixAutoUpdate = false
    this.meshes = [this.pool.mesh, far]; this.keys = new Float32Array(count); this.order = new Uint16Array(count); this.rows = new Float32Array(this.pool.data.length); this.full = false
    // the genuine way to draw. While the game builds its shaders ahead of time everything that is drawn is left out (view/ahead.js), and on a slow line the pictures come just then: the book stayed empty, and the whole game had neither fire nor smoke
    this.draw = renderer?.renderBufferDirect; this.files = ['', '-light'].map((n, i) => picture(renderer, `${base}${low ? 'small' : 'smoke'}${n}.webp`, (t) => { this.pack(renderer, t, i); t.dispose() }))
    this.ready = Promise.all(this.files.map((f) => f.ready)).then((there) => { this.full = there.every(Boolean) })
  }
  // from: 0 how much there is, 1 how it is lit from six sides
  pack(gl, file, from) {
    const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FULL, fragmentShader: PACK, uniforms: { tSrc: { value: null }, uIn: { value: new THREE.Vector2(1, 2) }, uRow: { value: 0 } }, depthTest: false, depthWrite: false }), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), s = new THREE.Scene(), c = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), was = gl.getRenderTarget(), tone = gl.toneMapping; q.frustumCulled = false; s.add(q); gl.toneMapping = THREE.NoToneMapping
    const way = gl.renderBufferDirect; gl.renderBufferDirect = this.draw; m.uniforms.tSrc.value = file; m.uniforms.uIn.value.set(from ? 3 : 1, 2)
    try { this.book.forEach((t, i) => { if (!!i !== !!from) return; m.uniforms.uRow.value = Math.max(0, i - 1); gl.setRenderTarget(t); gl.render(s, c) }) } finally { gl.renderBufferDirect = way; gl.setRenderTarget(was); gl.toneMapping = tone } q.geometry.dispose(); m.dispose()
  }
  // kind: BURST, ROLL or WISP. solid 0..1, tint: the colour of the smoke itself, heat: how bright its hot gas burns. grow: 2 swells evenly, 20 bursts out and then hangs. from: how many pictures of its book it leaves out
  add(kind, x, y, z, vx, vy, vz, life, s0, s1, turn, spin, solid, tr, tg, tb, heat = 0, { drag = 3.2, lift = 0, near = 0, real = false, low = false, flip = false, wait = 0, grow = 2.6, from = 0, long = 1, hold = true } = {}) {
    if (!heat) { solid *= .62; life *= .8; s1 *= .85 } else { solid *= .86; life *= .58; s1 *= .92 }          // cold dust stays thin and burnt gas is gone soon: the fighters are what one looks at
    const t = (real ? this.real : this.now) + wait, i = this.pool.take(this.now + wait + life + (real ? 1 : 0)), d = this.pool.data; d[i] = x; d[i + 1] = y; d[i + 2] = z; d[i + 3] = t; d[i + 4] = vx; d[i + 5] = vy; d[i + 6] = vz; d[i + 7] = life
    d[i + 8] = s0; d[i + 9] = s1; d[i + 10] = turn; d[i + 11] = spin; d[i + 12] = Math.min(kind.first + from, kind.last - 1); d[i + 13] = grow; d[i + 14] = heat && hold && !real && kind === BURST ? HOT : kind.pace; d[i + 15] = solid
    d[i + 16] = drag; d[i + 17] = lift; d[i + 18] = near; d[i + 19] = (real ? 1 : 0) + (low ? 2 : 0) + (flip ? 4 : 0); d[i + 20] = tr; d[i + 21] = tg; d[i + 22] = tb; d[i + 23] = this.volt ? -heat : heat; d[i + 24] = this.real - this.now; d[i + 25] = long
  }
  update(now, real) { this.now = now; this.real = real }
  // far ones first. The numbers themselves are put in order, so one draw call shows everything right
  flush(now, camera) {
    const p = this.pool, d = p.data, n = p.count, s = p.stride, k = this.keys, o = this.order, e = camera.matrixWorldInverse.elements
    if (this.full && now <= p.until) {
      let live = 0, back = 0; for (let i = 0; i < n; i++) { const j = i * s, t = (d[j + 19] % 2 ? this.real : now) - d[j + 3]; if (d[j + 7] > 0 && t < d[j + 7]) { const q = (1 - Math.exp(-d[j + 16] * Math.max(t, 0))) / d[j + 16]; k[i] = e[2] * (d[j] + d[j + 4] * q) + e[6] * (d[j + 1] + d[j + 5] * q) + e[10] * (d[j + 2] + d[j + 6] * q) + e[14] + d[j + 18]; if (d[j + 12] < 23.5 && -k[i] > back) back = -k[i]; let m = live++; while (m > 0 && k[o[m - 1]] > k[i]) { o[m] = o[m - 1]; m-- } o[m] = i } }
      const to = this.rows; for (let m = 0; m < live; m++) for (let a = o[m] * s, b = m * s, end = b + s; b < end;) to[b++] = d[a++]          // number by number: a view of each cloud would be a new object in every picture
      p.buffer.array = this.rows; p.geometry.instanceCount = Math.max(live, 1); p.lo = 0; p.hi = Math.max(live, 1) - 1; if (!live) this.rows.fill(0, 0, s); p.flush(now); p.mesh.visible = live > 0; this.far.visible = back > 0; this.u.uFar.value = back + .25
    } else p.mesh.visible = this.far.visible = false
  }
  // seen from behind, right is left: the pictures thrown since `from` are turned over
  swing(q, from) { const p = this.pool, d = p.data; p.swing(q, from); if (q.back) for (let j = from; j !== p.at; j = j + 1 < p.count ? j + 1 : p.from) { const i = j * p.stride; d[i + 10] = -d[i + 10]; d[i + 11] = -d[i + 11]; d[i + 19] += d[i + 19] & 4 ? -4 : 4 } }
  clear() { this.pool.clear(); this.far.visible = false }
  dispose() { for (const f of this.files) f.dispose(); this.pool.dispose(); this.far.material.dispose(); this.grain.dispose(); for (const b of this.book) b.dispose() }
}
