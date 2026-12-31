// What stays on the floor: blood, sweat, burnt spots that glow out, cracks and dents. A fixed number; the oldest give way.
import * as THREE from 'three'
import { HEAD, SHARED, HEAT, NOISE, LIT } from './glsl.js'
import { Pool, quad, layer } from './pool.js'

export const BLOT = 0, BURN = 1, CRACK = 2, WET = 3, DUST = 4, SPLAT = 5, SCRAPE = 6, SPLIT = 7
// iA: x, z, angle, start   iB: size, stretch, what, seed   iC: end, how strong, heat, height
const VERT = HEAD + SHARED + /* glsl */`
in vec2 at; in vec4 iA, iB, iC; out vec2 vAt; out vec3 vPos; flat out vec4 vHow, vWay; flat out float vAge;          // flat: a seed that is interpolated differs in its last digit from line to line, and every random number made from it flickers
void main() {
  float now = uClock.x, t = now - iA.w; vAt = at; vHow = vec4(0.); vPos = vec3(0.); vAge = t; vWay = vec4(1., 0., 1., 1.); if (t < 0. || now > iC.x || iB.x <= 0.) { gl_Position = GONE; return; }
  float c = cos(iA.z), s = sin(iA.z), g = iB.z < .5 || iB.z > 2.5 ? mix(.55, 1., 1. - exp(-t * 26.)) : 1.; vec2 q = at * iB.x * vec2(iB.y, 1.) * g; vec3 p = vec3(iA.x + q.x * c - q.y * s, .004, iA.y + q.x * s + q.y * c);
  vHow = vec4(iB.z, iB.w, iC.y * smoothstep(0., 1.5, iC.x - now), iC.z); vWay = vec4(c, s, iB.y, iB.x); vPos = p; vec4 mv = viewMatrix * vec4(p, 1.); gl_Position = closer(projectionMatrix * mv, mv.xyz, .03);
}`
const FRAG = HEAD + SHARED.split('\n')[1] + HEAT + NOISE + LIT + /* glsl */`
uniform sampler2D tBook; in vec2 vAt; in vec3 vPos; flat in vec4 vHow, vWay; flat in float vAge; out vec4 o;
// a drop that burst on the floor, 0 at its edge. len: 1 straight from above, a round body with thrown points, 2 and more for one that came in flat, whose blood ran on into a thin tail with a bead before it
float blot(vec2 p, float s, float len) {
  float u = clamp((len - 1.) * .9, 0., 1.); p.y += (noise(vec2(p.x * 2.3 + s, s * .7)) - .5) * .20 * smoothstep(-.5, .9, p.x);
  vec2 q = p + vec2(.34 * u, 0.); float r = length(q); vec2 d = q / max(r, 1e-3); float a = .34 + .17 * noise(d * 1.3 + s) + .055 * noise(d * 7.1 + s * 1.7) + (.42 - .30 * u) * pow(noise(d * 3.7 + s * 2.3), 9.) - r;
  float x = p.x + .05, end = .55 + .35 * hash(s + 1.), w = .20 * u * pow(clamp(1. - x / end, 0., 1.), 1.5) * (.7 + .6 * noise(vec2(x * 7. + s, s))) + .010 * step(x, end), t = x < 0. ? -1. : w - abs(p.y), h = max(.12 - abs(a - t), 0.) / .12; a = max(a, t) + h * h * .03;
  a = max(a, .035 + .05 * hash(s + 5.) - length((p - vec2(end + .09, (hash(s + 7.) - .5) * .10)) * vec2(.7 * len, 1.)) - .2 * step(u, .15));
  vec2 g = p * vec2(len, 1.) * 4.2 + s, i = floor(g); float b = hash(i + 3.), k = b > .84 ? .17 * b - length(fract(g) - .5 + (vec2(hash(i), hash(i + 9.)) - .5) * .5) : -1.; return max(a, max(abs(p.x), abs(p.y)) < .80 ? k * .24 : -1.);
}
// blood on the floor. deep: how thick it lies, g: its slope. While it is wet the lamps stand in it as small points, then it goes dull and darker. The lamps hang over the ring: back at the wheels it is dark and hardly shines
vec4 stain(vec2 g, vec3 eye, float deep, float a) {
  float wet = exp(-vAge * .035), ring = mix(.10, 1., smoothstep(-6.4, -4.2, vPos.z)); vec3 n = normalize(vec3(-g.x * vWay.x + g.y * vWay.y, 1., -g.x * vWay.y - g.y * vWay.x)), sh = shine(vPos, n, eye, 420.); sh = mix(vec3(sh.r + sh.g + sh.b) / 3., sh, .45); sh /= 1. + .08 * (sh.r + sh.g + sh.b); float f = 1. - max(dot(n, eye), 0.); f *= f; f *= f * f;
  return vec4(mix(vec3(.088, .0015, .0013), vec3(.030, .0007, .0007), deep) * mix(1., .5, uOpen) * mix(.62, 1., wet) * mix(ring, 1., .4) * lit(vPos, n, .1) * .42 + (sh * .030 + uSky * f * .10) * ring * wet * smoothstep(.05, .5, deep), 1.) * a * mix(.72, .97, deep);
}
float book(vec2 q, float n) { return textureGrad(tBook, (vec2(mod(n, 8.), 7. - floor(n / 8.)) + clamp(q, .004, .996)) / 8., dFdx(q) / 8., dFdy(q) / 8.).r; }
void main() {
  float kind = vHow.x, s = vHow.y * 61.; vec3 eye = normalize(cameraPosition - vPos); vec4 c = vec4(0.);
  if (kind < .5 || kind > 2.5 && kind < 3.5) {
    float a = blot(vAt, s, vWay.z), e = max(fwidth(a), .004), k = smoothstep(-e, e, a), h = clamp(a * 6., 0., 1.); vec2 g = (vec2(noise(vAt * 4. + s), noise(vAt * 4. + s + 40.)) - .5) * .9 + vAt * (1. - h) * .8;
    if (kind < .5) c = stain(g, eye, .25 + .75 * h, k); else { float dry = exp(-vAge * .35); c = vec4(shine(vPos, normalize(vec3(g.x, 1., g.y)), eye, 90.) * .05 * dry, .42 * dry) * k; }
  } else if (kind > 6.5) {                                                               // planks that were struck: they split along their grain, each split with a beginning and an end of its own, and next to it the wood is torn open and pale
    vec2 full = vec2(vWay.z, 1.) * vWay.w, p = vAt * full; float reach = smoothstep(1., .20, length(vAt) + (noise(vAt * 2.7 + s) - .5) * .55); if (reach < .01) discard;
    float y = p.y + (noise(vec2(p.x * 3.3 + s, p.y * 9. + s)) - .5) * .022 + (noise(vec2(p.x * 19. + s, p.y * 31. + s)) - .5) * .007, row = floor(y / .040 + s), h = hash(row + s), away = abs((fract(y / .040 + s) - .5 - (h - .5) * .5) * .040), e = max(fwidth(p.y), 1e-4);
    float len = full.x * (.18 + .60 * hash(row + s + 9.)), along = clamp(1. - abs(p.x - (hash(row + s + 5.) - .5) * full.x * .9) / len, 0., 1.), w = .0075 * sqrt(along) * reach * step(.42, hash(row + s + 13.)) * smoothstep(0., .10, vAge) * (.5 + noise(vec2(p.x * 13. + s, row))), gap = smoothstep(w + e, max(w - e, 0.), away) * min(1., w * 2.4 / e) * step(.0004, w);
    float grain = mix(noise(vec2(p.x * 7. + s, p.y * 210. + s)), .5, smoothstep(.002, .008, e)), torn = max(smoothstep(w + .003 + .017 * noise(vec2(p.x * 11. + s, row + 3.)), w, away) * step(.0004, w), smoothstep(.62, .74, noise(vec2(p.x * 4.5 + s, p.y * 26. + s)) * mix(.75, 1.15, reach)) * reach);
    c = vec4(vec3(.40, .285, .195) * lit(vPos, normalize(vec3((grain - .5) * .5 * -vWay.y, 1., (grain - .5) * .5 * vWay.x)), .1) * .22 * (.45 + .9 * grain), .80) * torn * (1. - gap) + vec4(vec3(.020, .012, .008) * uSky, .93) * gap;
  } else if (kind > 5.5) {                                                               // where a sole was driven over the plates: scratches side by side, each with a beginning and an end of its own, down to the bare metal, and between them the dirt it pushed along. It starts sharp where the foot was fastest and thins out where it stood
    float x = vAt.x * .5 + .5, y = vAt.y + (noise(vec2(vAt.x * 1.7 + s, s)) - .5) * .30, len = vWay.z * vWay.w * 2., px = fwidth(vAt.y), v = mix(noise(vec2(x * len * 11. + s, y * 9. + s * 1.3)), .5, smoothstep(.10, .45, px)), w = mix(noise(vec2(x * len * 5. + s + 30., y * 3.1 + s)), .5, smoothstep(.3, 1.2, px)), all = smoothstep(.0, .06, x) * (1. - smoothstep(.45, 1., x + (w - .5) * .5)) * smoothstep(1., .55, abs(y));
    float bare = smoothstep(.50, .70, v) * all, dirt = smoothstep(.45, .75, w) * all * (1. - bare); vec3 n = normalize(vec3((v - .5) * .12 * -vWay.y, 1., (v - .5) * .12 * vWay.x));
    vec3 sh = shine(vPos, n, eye, 60.); sh /= 1. + .5 * (sh.r + sh.g + sh.b); c = vec4(mix(vec3(.12, .115, .11) * lit(vPos, n, .1) * .22 + sh * .003, vec3(.50, .35, .21) * lit(vPos, n, .1) * .26, vHow.w), .40 + .25 * vHow.w) * bare * .7 + vec4(vec3(.018, .016, .014) * lit(vPos, vec3(0., 1., 0.), .1), .55) * dirt;
  } else if (kind > 4.5) {                                                               // what a torn sheet leaves: the same picture, late in its life, with gaps where the floor did not take it
    float n = floor(vHow.y * 3.999) * 12. + 6. + floor(hash(s) * 4.); vec2 q = vAt * .5 + .5, w = q + (vec2(noise(q * 5. + s), noise(q * 5. + s + 31.)) - .5) * .09; float v = book(w, n), e = max(fwidth(v), .03), cut = .46 + .34 * smoothstep(.45, .75, noise(q * 7. + s + 9.)) + .30 * smoothstep(.75, 1., length(vAt)) + .45 * smoothstep(.12, .0, q.x - .08 - .16 * noise(q * 9. + s)), k = smoothstep(cut - e, cut + e, v), d = max(1.2 / 256., max(fwidth(q.x), fwidth(q.y)));
    c = stain((vec2(book(w + vec2(d, 0.), n), book(w + vec2(0., d), n)) - v) / (d * 40.) + (vec2(noise(q * 23. + s), noise(q * 23. + s + 40.)) - .5) * .4, eye, .22 + .78 * smoothstep(.0, .30, v - cut), k);
  } else if (kind < 1.5) {
    float r = length(vAt), k = smoothstep(1., .1, r + (noise(vAt * 4. + s) - .5) * .5), h = vHow.w * exp(-vAge * 1.9) * smoothstep(.55, .0, r + (noise(vAt * 7. + s) - .5) * .3); c = vec4(glow(h) * (1. + 6. * h * h), .62 * k * k);
  } else if (kind < 2.5) {                                                               // a crust that gave way. Never a star and never a drawing of black lines, which looks like barbed wire at the flat angle of a fight: its pieces are small in the middle and larger further out, the gaps are thin and not all of them open. What one sees are the pieces: each has tilted a little and takes the light another way, and some are gone
    vec2 full = vec2(vWay.z, 1.) * vWay.w, dx = dFdx(vAt) * full, dy = dFdy(vAt) * full; float r = length(vAt), reach = smoothstep(1., .10, r + (noise(vAt * 2.7 + s) - .5) * .50), d = 9., near = 9., far = 9.; if (reach < .01) discard;
    vec2 p = vAt * full, go = -eye.xz / max(length(eye.xz), 1e-3); go = vec2(go.x * vWay.x + go.y * vWay.y, go.y * vWay.x - go.x * vWay.y); p += (vec2(noise(p * 4. + s), noise(p * 4. + s + 60.)) - .5) * .11; p += (vec2(noise(p * 31. + s), noise(p * 31. + s + 40.)) - .5) * .020 + (vec2(noise(p * 97. + s), noise(p * 97. + s + 40.)) - .5) * .009 * reach; vec2 off = (vec2(hash(s), hash(s + 4.)) - .5) * .22 * vWay.w; float wide = .085 + .17 * length(p - off);
    vec2 q = (p - off) / wide + s, i = floor(q), f = fract(q), to = vec2(0.), at = to, side = to, wall = to; for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 g = vec2(x, y), v = g + vec2(hash(i + g), hash(i + g + 17.)) * .84 + .08 - f; float l = dot(v, v); if (l < near) { near = l; to = v; at = g; } }
    vec2 me = i + at; float pair = 0.; for (int y = -2; y < 3; y++) for (int x = -2; x < 3; x++) { if (abs(x) + abs(y) > 3) continue; vec2 g = at + vec2(x, y), v = g + vec2(hash(i + g), hash(i + g + 17.)) * .84 + .08 - f, w = v - to; float l = dot(w, w); if (l > 1e-5) { w /= sqrt(l); l = max(dot(.5 * (to + v), w), 0.); float a = dot(w, go); if (a > .02 && l / a < far) { far = l / a; wall = w; } if (l < d) { d = l; side = w; pair = hash(me + i + g + s); } } }          // how far it is to the next border, which one that is, and which one the eye meets when it looks on into the hole
    float open = smoothstep(r, r + .12, vAge * 9.), some = smoothstep(.0, .22, reach * 1.12 - pair * .86), w = (.0008 + .0042 * reach * reach) * (.5 + 1. * noise(p * 14. + s)) * some; d *= wide; far *= wide; float e = max(abs(dot(side, dx)) + abs(dot(side, dy)), 1e-4), k = smoothstep(w + e, max(w - e, 0.), d) * min(1., w * 2.2 / e + .10) * smoothstep(.0002, .0010, w);
    float mid = length((p + to * wide) / full), loose = smoothstep(.70, .22, mid + (hash(me + s + 11.) - .5) * .50) * smoothstep(mid, mid + .12, vAge * 9.), thick = .007 + .010 * hash(me + s + 71.), steep = eye.y / max(length(eye.xz), .05), gone = step(hash(me + s + 41.), .34 * loose), deep = far * steep;
    vec2 lean = (vec2(hash(me + s + 21.), hash(me + s + 33.)) - .5) * .62 * loose; vec3 n = normalize(vec3(lean.x * vWay.x - lean.y * vWay.y, 1., lean.x * vWay.y + lean.y * vWay.x)), plain = lit(vPos, vec3(0., 1., 0.), .1), mine = lit(vPos, n, .1), face = normalize(vec3(-wall.x * vWay.x + wall.y * vWay.y, .25, -wall.x * vWay.y - wall.y * vWay.x)); float even = dot(plain, vec3(.33)), ratio = dot(mine, vec3(.33)) / max(even, 1e-4), rim = smoothstep(.0, e * 1.5 + 1e-4, d), h = vHow.w * exp(-vAge * 3.6) * k * reach;
    // a piece that is still there: darker or lighter than the floor by what its lean does with the lamps, with a broken edge that shines
    vec4 there = vec4(vec3(.30, .29, .275) * plain * .24 * clamp(ratio - 1., 0., 1.2) + shine(vPos, n, eye, 46.) * .012 * loose, clamp(1. - ratio, 0., .62)) * rim; there += vec4(vec3(.32, .31, .29) * lit(vPos, normalize(vec3(side.x * vWay.x - side.y * vWay.y, .8, side.x * vWay.y + side.y * vWay.x)), .1) * .13 * smoothstep(.35, .75, noise(p * 9. + s + 3.)), .22) * smoothstep(w + .004 + e, w, d) * (1. - k) * some;
    // a hole: the far edge of the crust, freshly broken and pale, and under it the dark plate
    float seen = smoothstep(thick + e * steep, max(thick - e * steep, 0.), deep); vec4 hole = vec4(mix(vec3(.052, .042, .036) * plain * (.12 + .30 * noise(p * 60. + s)) * smoothstep(.0, .030, d), vec3(.34, .32, .29) * lit(vPos, face, .1) * .30 * (1. - .65 * clamp(deep / thick, 0., 1.)) * (.7 + .6 * noise(p * 70. + s + 8.)), seen), .94) * rim;
    c = mix(there, hole, gone) * (1. - k) + vec4(0., 0., 0., k * .90) * open + vec4(vec3(1., .40, .09) * h * h * 5., 0.) * open;
  } else { float r = length(vAt), k = smoothstep(1., .2, r) * fbm(vAt * 3.5 + s); c = vec4(vec3(.16, .125, .09) * lit(vPos, vec3(0., 1., 0.), 0.) * .3, 1.) * k * .5; }
  if (c.a + c.r < .004) discard; o = c * vHow.z;
}`

export class Marks {
  // book: the pictures of torn sheets, see splash.js
  constructor(shared, rnd, book, count = 480) {
    this.r = rnd; this.now = 0; this.pool = new Pool({ count, rows: 3, base: quad(), order: 2, name: 'fx marks', material: layer({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...shared, tBook: book }, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }) }); this.meshes = [this.pool.mesh]
  }
  add(kind, x, z, angle, size, stretch, life, strong = 1, heat = 0, wait = 0) {
    const t = this.now + wait, i = this.pool.take(t + life), d = this.pool.data; d[i] = x; d[i + 1] = z; d[i + 2] = angle; d[i + 3] = t; d[i + 4] = size; d[i + 5] = stretch; d[i + 6] = kind; d[i + 7] = this.r(); d[i + 8] = t + life; d[i + 9] = strong; d[i + 10] = heat; d[i + 11] = 0
  }
  update(now) { this.now = now }
  flush(now) { this.pool.flush(now) }
  clear() { this.pool.clear() }
  dispose() { this.pool.dispose() }
}
