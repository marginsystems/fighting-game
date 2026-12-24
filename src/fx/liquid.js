// Sweat, water and blood. Two shapes: strands, born at one place with two speeds, one for the head and one for the tail, so they stretch, curl, thin out and tear into beads as real drops do;
// and sheets, thin skins of liquid that fly out along the blow and tear open into ligaments. Both shine in the lamps of the stage.
import { HEAD, SHARED, NOISE, LIT } from './glsl.js'
import { Pool, strip, quad, layer } from './pool.js'

export const SWEAT = 0, BLOOD = 1
const FALL = 9.8, DRAG = 2.6
// how water and blood look once their thickness and their slope are known
const WET = /* glsl */`
vec4 wet(float kind, vec3 at, vec3 n, vec3 eye, float thick, float a) {
  vec3 sh = shine(at, n, eye, 70.), thru = vec3(0.); for (int i = 0; i < 3; i++) thru += uLampCol[i] * pow(max(dot(-eye, uLampDir[i]) * .5 + .5, 0.), 3.);
  float edge = 1. - max(dot(n, eye), 0.); edge *= edge;
  if (kind < .5) { float rim = thick > 1.5 ? 0. : 1. - thick; vec3 c = sh * mix(.34, .20, step(thick, 1.5)) + thru * (thick > 1.5 ? .14 + .85 * edge : .02 + .26 * rim * rim * rim * smoothstep(.1, .8, n.y * .5 + .5 + n.x * .3)) + mix(uGround, uSky, n.y * .5 + .5) * .05; return vec4(c * a, a * .10); }     // clear water: almost only light. A sheet shows at its rims and folds
  vec3 skin = mix(vec3(.165, .0055, .0045), vec3(.034, .0010, .0010), thick), c = skin * (lit(at, n, .45) * .50 + thru * .60 * (1. - thick * .8)) + sh * mix(.03, .10, thick); float k = a * mix(.42, .97, thick); return vec4(c * k, k);
}
`
// iA: place, start   iB: speed of the head, end   iC: speed of the tail, half width   iD: what, seed, tear, curl
const VERT = HEAD + SHARED + NOISE + /* glsl */`
in vec2 at; in vec4 iA, iB, iC, iD; out vec3 vAt, vPos, vSide, vEye, vDir; out vec4 vHow; out float vStar;
vec3 lane(float x) { vec3 d = iB.xyz - iC.xyz; float l = length(d), s = iD.y * 57.; vec3 e = vec3(noise(vec2(x * 1.9 + s, 1.5)), noise(vec2(x * 1.9 + s, 11.5)), noise(vec2(x * 1.9 + s, 23.5))) - .5; return mix(iC.xyz, iB.xyz, x) + e * l * iD.w; }
void main() {
  float now = uClock.x, t = now - iA.w; vAt = vPos = vSide = vEye = vDir = vec3(0.); vHow = vec4(0.); vStar = 0.; if (t < 0. || now > iB.w || iC.w <= 0.) { gl_Position = GONE; return; }
  float s = max(t - uShut * .0045 * (1. - at.x), 0.), s1 = max(t - uShut * .0045 * (1. - at.x) + .0004, 0.); vec3 p = path(iA.xyz, lane(at.x), 2.6, 9.8, s), b = path(iA.xyz, lane(min(at.x + .06, 1.)), 2.6, 9.8, s1), a = path(iA.xyz, lane(max(at.x - .06, 0.)), 2.6, 9.8, max(s - .0004, 0.)), d = b - a;
  float l = length(iB.xyz - iC.xyz) * (1. - exp(-2.6 * t)) / 2.6 + 1e-5, w0 = iC.w, w = w0 * pow(5. * w0 / (5. * w0 + l), .27), n = noise(vec2(at.x * (2.5 + l * 11.) + iD.y * 40., iD.y * 9.)), x = at.x * 2. - 1.; w *= mix(1., .16 + 1.6 * n * n, clamp(l / w0 * .07, 0., 1.)) * sqrt(max(1. - x * x * x * x, 0.));
  vec4 mv = viewMatrix * vec4(p, 1.); float m = length(d); vec3 dir = m > 1e-6 ? d / m : normalize(iB.xyz + 1e-4), eye = normalize(cameraPosition - p), side = normalize(cross(dir, eye) + 1e-5); float px = uPix * -mv.z, ww = max(w, px * .75);
  p += side * at.y * ww + dir * x * ww * step(.9, abs(x)); mv = viewMatrix * vec4(p, 1.);
  vAt = vec3(at.x, at.y, l / w0); vPos = p; vSide = side; vEye = eye; vDir = dir; vHow = vec4(iD.x, iD.y, clamp(w / ww, 0., 1.), clamp((t - .03) * iD.z, 0., 1.)); gl_Position = closer(projectionMatrix * mv, mv.xyz, .30);
  float turn = noise(vec2(t * 16. + iD.y * 91., iD.y * 57.)); turn *= turn; vStar = step(iD.x, .5) * turn * turn * sqrt(vHow.z);          // a drop wobbles, now and then it throws the lamp behind it straight into the lens
}`
const FRAG = HEAD + SHARED.split('\n')[1] + NOISE + LIT + WET + /* glsl */`
in vec3 vAt, vPos, vSide, vEye, vDir; in vec4 vHow; in float vStar; out vec4 o;
void main() {
  float r = abs(vAt.y), torn = noise(vec2(vAt.x * (4. + vAt.z * .22) + vHow.y * 77., vHow.y * 13.)), e = max(fwidth(vAt.y), .02), a = 1. - smoothstep(1. - e * 1.5, 1., r); a *= mix(1., smoothstep(vHow.w - .05, vHow.w + .10, torn), step(.001, vHow.w)); if (a * vHow.z < .01 || vPos.y < .002) discard;
  float x = vAt.x * 2. - 1., bend = (noise(vec2(vAt.x * (6. + vAt.z * .3), vHow.y * 31. + vAt.y)) - .5) * 1.2; vec3 eye = normalize(vEye), n = normalize(vSide * vAt.y + eye * sqrt(max(1. - r * r, .02)) + vDir * (x * x * x * .8 + bend));
  o = wet(vHow.x, vPos, n, eye, vHow.x < .5 ? 2. : (1. - r * r) * clamp(1.4 - vAt.z * .012, .35, 1.), a) * vHow.z;
  if (vStar > 0.) { vec3 c = uSky; for (int i = 0; i < 3; i++) c += uLampCol[i] * pow(max(dot(-eye, uLampDir[i]) * .5 + .5, 0.), 2.); for (int i = 0; i < 4; i++) { vec3 l = uFlashAt[i].xyz - vPos; c += uFlashCol[i] * .5 / (dot(l, l) + .25); } o.rgb += c * vStar * a * (1. - r * r) * 3.8; }
}`
// iA: place, start   iB: speed, life   iC: size at the start, at the end, slimness, turn   iD: what, seed, near, free
const SKIN_V = HEAD + SHARED + NOISE + /* glsl */`
in vec2 at; in vec4 iA, iB, iC, iD; out vec2 vAt; out vec3 vPos, vX, vY, vEye; out vec4 vHow;
void main() {
  float t = uClock.x - iA.w, u = t / max(iB.w, 1e-4); vAt = at; vPos = vX = vY = vEye = vec3(0.); vHow = vec4(0.); if (t < 0. || u >= 1. || iB.w <= 0.) { gl_Position = GONE; return; }
  float s = mix(iC.x, iC.y, 1. - pow(max(1. - u, 0.), 7.)); vec3 v = speed(iB.xyz, 3.4, 9.8, t), p = path(iA.xyz, iB.xyz, 3.4, 9.8, t), eye = normalize(cameraPosition - p), d = normalize(v + iB.xyz * .8 + vec3(1e-4, 0., 0.)), y = normalize(cross(eye, d) + vec3(0., 1e-5, 0.)), x = normalize(d - eye * dot(d, eye) * .7);
  float c = cos(iC.w), q = sin(iC.w); vec3 xx = x * c + y * q, yy = y * c - x * q; p += (xx * (at.x + .55) + yy * at.y * iC.z) * s; vPos = p; vX = xx; vY = yy; vEye = eye; vHow = vec4(u, iD.x, iD.y, s); vec4 mv = viewMatrix * vec4(p, 1.); gl_Position = closer(projectionMatrix * mv, mv.xyz, iD.z);
}`
const SKIN_F = HEAD + SHARED.split('\n')[1] + NOISE + LIT + WET + /* glsl */`
in vec2 vAt; in vec3 vPos, vX, vY, vEye; in vec4 vHow; out vec4 o;
// thickness of the skin: a torn fan, folded along its way, with holes that open while it flies
float skin(vec2 p) {
  float u = vHow.x, s = vHow.z * 83., f = p.x * .5 + .5, wide = mix(.10, .78, pow(clamp(f, 0., 1.), .7)); vec2 q = vec2(p.x * 1.5 - u * .8, p.y * 2.6 / (.35 + f)) + s; q += (vec2(noise(q * 1.3 + 3.), noise(q * 1.3 + 17.)) - .5) * 1.1;
  float fold = noise(vec2(p.x * 2.2 + s, p.y * 7. / (.3 + f) + s)), body = fbm(q * 1.7), edge = 1. - smoothstep(wide * .45, wide, abs(p.y) + (noise(vec2(p.x * 5. + s, s)) - .5) * .30), tip = smoothstep(1., .35, f + (noise(vec2(p.y * 7. + s, 4.)) - .5) * .7) * smoothstep(.0, .12, f);
  return (body * .75 + fold * .55) * edge * tip - mix(.24, .66, pow(clamp(u, 0., 1.), .75));
}
void main() {
  float a = skin(vAt), e = max(fwidth(a), .004), k = smoothstep(-e, max(e, .05), a); if (k < .01 || vPos.y < .002) discard; vec2 h = vec2(.012, 0.); float b = sqrt(max(a, 0.) + .004), bx = sqrt(max(skin(vAt + h.xy), 0.) + .004) - b, by = sqrt(max(skin(vAt + h.yx), 0.) + .004) - b;
  vec3 eye = normalize(vEye), n = normalize(eye - (vX * bx + vY * by) * 15.); o = wet(vHow.y, vPos, n, eye, clamp(a * 4.2 + .25, 0., 1.), k) * smoothstep(1., .82, vHow.x);
}`

export class Liquid {
  constructor(shared, rnd, { count = 1100, sheets = 40 } = {}) {
    this.r = rnd; this.now = 0; this.pool = new Pool({ count, rows: 4, base: strip(9), order: 24, name: 'fx liquid', material: layer({ vertexShader: VERT, fragmentShader: FRAG, uniforms: shared }) })
    this.skins = new Pool({ count: sheets, rows: 4, base: quad(), order: 23, name: 'fx sheets', material: layer({ vertexShader: SKIN_V, fragmentShader: SKIN_F, uniforms: shared }) }); this.meshes = [this.skins.mesh, this.pool.mesh]
    // where drops of blood land, so that the floor keeps them. One entry per place in the pool
    this.when = new Float64Array(count).fill(Infinity); this.last = -1; this.onland = null
  }
  // head and tail speed, half width, seconds. tear: how fast it breaks into beads, curl: how much it bends
  add(kind, x, y, z, hx, hy, hz, tx, ty, tz, width, life, tear = 3, wait = 0, mark = false, curl = .5) {
    const t = this.now + wait, r = this.r; let end = t + life; const j = this.pool.at, fall = this.land(y, hy)
    this.when[j] = Infinity; if (fall < life) { end = t + this.land(y, Math.min(hy, ty)) + .05; if (mark) { this.when[j] = t + fall; if (t + fall > this.last) this.last = t + fall } }
    const i = this.pool.take(end), d = this.pool.data; d[i] = x; d[i + 1] = y; d[i + 2] = z; d[i + 3] = t; d[i + 4] = hx; d[i + 5] = hy; d[i + 6] = hz; d[i + 7] = end; d[i + 8] = tx; d[i + 9] = ty; d[i + 10] = tz; d[i + 11] = width; d[i + 12] = kind; d[i + 13] = r(); d[i + 14] = tear; d[i + 15] = curl
  }
  // a thin skin of liquid. slim: how narrow against its length
  sheet(kind, x, y, z, vx, vy, vz, life, s0, s1, slim, turn, near = .2, wait = 0) {
    const t = this.now + wait, i = this.skins.take(t + life), d = this.skins.data; d[i] = x; d[i + 1] = y; d[i + 2] = z; d[i + 3] = t; d[i + 4] = vx; d[i + 5] = vy; d[i + 6] = vz; d[i + 7] = life; d[i + 8] = s0; d[i + 9] = s1; d[i + 10] = slim; d[i + 11] = turn; d[i + 12] = kind; d[i + 13] = this.r(); d[i + 14] = near; d[i + 15] = 0
  }
  height(y, vy, t) { const e = (1 - Math.exp(-DRAG * t)) / DRAG; return y + vy * e - FALL * (t - e) / DRAG }
  land(y, vy) { let a = 0, b = .02; while (this.height(y, vy, b) > .003 && b < 4) { a = b; b += .06 } for (let k = 0; k < 12; k++) { const m = (a + b) / 2; if (this.height(y, vy, m) > .003) a = m; else b = m } return b }
  update(now) {
    this.now = now; if (this.last < 0 || !this.onland) return; const d = this.pool.data          // last: when the last one that is still in the air lands, -1 when nothing is
    for (let k = 0; k < this.pool.count; k++) {
      if (this.when[k] > now) continue
      const i = k * 16, t = this.when[k] - d[i + 3], f = Math.exp(-DRAG * t), e = (1 - f) / DRAG; this.when[k] = Infinity
      this.onland(d[i] + d[i + 4] * e, d[i + 2] + d[i + 6] * e, d[i + 4] * f, d[i + 5] * f - FALL * e, d[i + 6] * f, d[i + 11], d[i + 12])
    }
    if (now >= this.last) this.last = -1
  }
  flush(now) { this.pool.flush(now); this.skins.flush(now) }
  clear() { this.pool.clear(); this.skins.clear(); this.when.fill(Infinity); this.last = -1 }
  dispose() { this.pool.dispose(); this.skins.dispose() }
}
