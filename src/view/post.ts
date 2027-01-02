import type { Group } from 'three'
import type {
  Color,
  Mesh,
  OrthographicCamera,
  PerspectiveCamera,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  WebGLRenderer,
} from 'three'
import * as THREE from 'three'
import { Optics } from './optics.ts'
import { Motion } from './motion.ts'
import { FRACTURE, FRACTURE_BEND, FRACTURE_TONE, FRACTURE_BARS } from './fracture.ts'

const QUAD = 'out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }'
const HEAD = 'precision highp float; in vec2 vUv; out vec4 o;\n#define tap(t, uv) textureLod(t, uv, 0.)\n'
const DIST =
  'uniform highp sampler2D tDepth; uniform vec2 uNear; float dist(vec2 uv) { return uNear.x * uNear.y / mix(uNear.y, uNear.x, tap(tDepth, uv).x); }\n'

const CREASE = `${HEAD}${DIST}uniform vec2 uTexel, uLens; uniform float uHalf;
vec3 at(vec2 uv) { vec2 s = vec2(textureSize(tDepth, 0)); uv = (floor(uv * s) + .5) / s; float d = dist(uv); return vec3((uv * 2. - 1.) * uLens * d, -d); }
void main() {
  vec3 p = at(vUv); float d = -p.z; if (d > 26.) { o = vec4(1., d, 0., 1.); return; }
  vec2 t = uTexel; vec3 r = at(vUv + vec2(t.x, 0.)) - p, l = p - at(vUv - vec2(t.x, 0.)), u = at(vUv + vec2(0., t.y)) - p, b = p - at(vUv - vec2(0., t.y)), n = cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(b.z) ? u : b); n /= max(length(n), 1e-9);
  float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), sum = 0.; const float R = .42, R2 = R * R; float px = min(R / (d * uLens.y) * uHalf, 90.);
  for (int i = 0; i < 16; i++) {
    float f = (float(i) + ign) / 16., a = (float(i) + ign * 3.) * 2.39996323; vec3 v = at(vUv + vec2(cos(a), sin(a)) * px * f * f * uTexel + 0.) - p; float vv = dot(v, v), g = max(R2 - vv, 0.) / R2;
    sum += g * g * max(dot(v, n) - max(.0011 * d, .005), 0.) / (vv + .0016) * (.35 + 1.3 * f);
  }
  o = vec4(1. / (1. + sum * .19), d, 0., 1.);
}`
const SMOOTH = `${HEAD}uniform sampler2D tSrc; uniform vec2 uStep;
void main() { vec2 c = tap(tSrc, vUv).rg; float s = c.r, w = 1.; for (int i = 1; i < 5; i++) for (float k = -1.; k < 2.; k += 2.) { vec2 q = tap(tSrc, vUv + uStep * float(i) * k).rg; float g = exp(-float(i * i) * .09) * max(0., 1. - abs(q.g - c.g) * 14. / (1. + c.g * .3)); s += q.r * g; w += g; } o = vec4(s / w, c.g, 0., 1.); }`

const COC = `uniform float uFocus, uOpen, uKeep;
float coc(float d) { float x = d - uFocus; return clamp(sign(x) * max(abs(x) - uKeep, 0.) / d * uOpen, -26., 26.); }
`
const SOFT = `${HEAD}${DIST}${COC}uniform sampler2D tSrc; uniform vec2 uTexel;
float ring(vec2 uv, out float d) { d = dist(uv); return coc(d); }
void main() {
  float d0, c0 = ring(vUv, d0), a0 = abs(c0); vec3 sum = min(tap(tSrc, vUv).rgb, vec3(8.)); float w = 1., near = 0., ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2832, R = max(a0, min(uOpen, 26.) * .8);
  for (int i = 0; i < 40; i++) {
    float r = sqrt((float(i) + .5) / 40.) * R, a = float(i) * 2.39996323 + ign, d; vec2 q = vUv + vec2(cos(a), sin(a)) * r * uTexel; float c = ring(q, d), k = d > d0 ? min(abs(c), a0) : abs(c), g = smoothstep(r - 1.5, r + .5, k); if (c < -1. && d < d0 - .2) near += g;
    sum += min(tap(tSrc, q).rgb, vec3(8.)) * g; w += g;
  }
  o = vec4(sum / w, max(smoothstep(.6, 2.6, a0), clamp(near / 14., 0., 1.)));
}`
const FILL = `${HEAD}${DIST}${COC}uniform sampler2D tSrc; uniform vec2 uTexel;
void main() {
  vec4 m = tap(tSrc, vUv); float most = min(uOpen, 26.), r = max(abs(coc(dist(vUv))), m.a * most * .5) * .26, w = max(m.a, .02); vec3 sum = m.rgb * w;
  for (int i = 0; i < 12; i++) { float a = float(i) * 2.39996323, k = sqrt((float(i) + .5) / 12.) * r; vec4 q = tap(tSrc, vUv + vec2(cos(a), sin(a)) * k * uTexel); sum += q.rgb * q.a; w += q.a; }
  o = vec4(sum / w, m.a);
}`
const BEHIND = `uniform vec3 uBehind;
vec3 behind(vec3 c, float d) { float l = max(c.r, max(c.g, c.b)), back = smoothstep(uBehind.x + 1.4, uBehind.x + 5.5, d) * (1. - smoothstep(.7, 2.5, l)); return mix(vec3(dot(c, vec3(.2126, .7152, .0722))), c, 1. - uBehind.z * back) * (1. - uBehind.y * back); }
`
const JOIN = `${HEAD}${DIST}${COC}${BEHIND}uniform sampler2D tSrc, tCrease, tSoft; uniform vec2 uTexel; uniform float uDark;
void main() {
  vec3 c = tap(tSrc, vUv).rgb, soft = vec3(0.), rest = soft; float d = dist(vUv), s = 0., w = 0., a = 0., deep = d; vec2 h = uTexel * 2.;
  if (uOpen > .3) {
    vec4 b = tap(tSoft, vUv); a = b.a; soft = b.rgb; float n[4], lo = d, hi = d; for (int i = 0; i < 4; i++) { n[i] = dist(vUv + (vec2(i & 1, i >> 1) * 2. - 1.) * .75 * uTexel); lo = min(lo, n[i]); hi = max(hi, n[i]); if (n[i] < d - .12) a = min(a, smoothstep(.6, 2.6, abs(coc(n[i])))); }
    float crisp = hi > lo + .12 ? (1. - smoothstep(.6, 2.6, abs(coc(lo)))) * smoothstep(.6, 2.6, abs(coc(hi))) : 0.; vec2 to = vec2(0.);
    if (crisp > 0.) for (int i = 0; i < 4; i++) to += (vec2(i & 1, i >> 1) * 2. - 1.) * (n[i] < lo + .12 ? 1. : -1.);
    if (dot(to, to) > .5) {
      to = normalize(to) * 2. * uTexel;
      if (dist(vUv + to) < lo + .12 && dist(vUv - to) > lo + .12) {
        vec3 body = tap(tSrc, vUv + to).rgb, hall = tap(tSrc, vUv - to).rgb, x = body - hall; float own = clamp((dot(c - hall, x) + 5e-6) / (dot(x, x) + 1e-5), 0., 1.);
        c = mix(c, max(own * (body + c - mix(hall, body, own)), 0.), crisp); rest = tap(tSoft, vUv - to).rgb * (1. - own) * crisp; d = mix(d, lo, crisp); deep = mix(deep, mix(hi, lo, own), crisp);
      }
    }
  }
  float l = max(c.r, max(c.g, c.b));
  for (int i = 0; i < 4; i++) { vec2 q = tap(tCrease, vUv + (vec2(i & 1, i >> 1) - .5) * h).rg; float g = 1e-3 + max(0., 1. - abs(q.g - d) * 10. / (1. + d * .3)); s += q.r * g; w += g; }
  float k = mix(1., s / w, uDark); k = mix(k, 1., smoothstep(1.2, 5., l)); c *= pow(vec3(k), vec3(.92, 1.04, 1.08));
  c = behind(c, d);
  c = mix(c + rest, soft, a);
  o = vec4(min(c, vec3(60.)), smoothstep(uBehind.x + .7, uBehind.x + 1.7, deep));
}`

const DOWN = `${HEAD}uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uFirst;
vec3 s(float x, float y) { vec3 c = min(tap(tSrc, vUv + vec2(x, y) * uTexel).rgb, vec3(24.)); if (uFirst > .5) { float m = max(c.r, max(c.g, c.b)), k = clamp(m - 1.1, 0., .9); c *= max(k * k / 1.8, m - 1.55) / max(m, 1e-4); c /= 1. + max(c.r, max(c.g, c.b)) * .25; } return c; }
void main() { vec3 a = s(-2., 2.) + s(2., 2.) + s(-2., -2.) + s(2., -2.), b = s(0., 2.) + s(-2., 0.) + s(2., 0.) + s(0., -2.), d = s(-1., 1.) + s(1., 1.) + s(-1., -1.) + s(1., -1.); o = vec4(a * .03125 + b * .0625 + s(0., 0.) * .125 + d * .125, 1.); }`
const UP = `${HEAD}uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uK;
vec3 s(float x, float y) { return tap(tSrc, vUv + vec2(x, y) * uTexel).rgb; }
void main() { vec3 c = s(-1., 1.) + s(1., 1.) + s(-1., -1.) + s(1., -1.) + 2. * (s(0., 1.) + s(-1., 0.) + s(1., 0.) + s(0., -1.)) + 4. * s(0., 0.); o = vec4(c / 16. * uK, 1.); }`

const LAST = `${HEAD}
uniform sampler2D tScene, tGlow, tMove, tAround, tWarp; uniform vec2 uRes, uAt, uPan; uniform vec3 uTint, uFlashCol, uLow, uHigh; uniform vec4 uToe;
uniform float uGlow, uZoom, uFringe, uVig, uSat, uCon, uFlash, uFade, uInk, uLines, uTime, uWhite, uExp, uShutter, uWarpOn, uGrain;
uniform vec4 uCut;
uniform vec4 uBlow; uniform vec2 uBlowAt;
#ifdef LIGHT
${DIST}${BEHIND}vec4 seen(vec2 uv) { float d = dist(uv); return vec4(min(behind(tap(tScene, uv).rgb, d), vec3(60.)), smoothstep(uBehind.x + .7, uBehind.x + 1.7, d)); }
#else
#define seen(uv) tap(tScene, uv)
#endif
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 curve(vec3 x) {
  float m = uToe.x, s0 = m + (1. - m) * uToe.y, k = 1. / (1. - s0); vec3 dark = 1. - smoothstep(0., m, x), top = step(vec3(s0), x);
  return m * pow(x / m, vec3(uToe.z)) * dark + x * max(1. - dark - top, 0.) + (1. - (1. - s0) * exp(-k * (x - s0))) * top;
}
vec3 film(vec3 c) {
  c = max(c, vec3(1e-5)); float hi = max(c.r, max(c.g, c.b)), t = curve(vec3(hi)).x; vec3 each = curve(c), whole = c * (t / hi); whole = mix(whole, vec3(t), smoothstep(1.2, 9., hi) * .85); return clamp(mix(each, whole, uToe.w), 0., 1.);
}
#ifdef LIGHT
vec3 blur(vec2 uv) { return seen(uv).rgb; }
#else
float cone(float r, float v) { return clamp(1. - r / max(v, .01), 0., 1.); }
float cyl(float r, float v) { return 1. - smoothstep(.95 * v, 1.05 * v + .01, r); }
float smear(vec2 v) { float l = length(v * uShutter * uRes) / uRes.y; return min(l * smoothstep(.006, .020, l), .042) * uRes.y; }
vec3 blur(vec2 uv) {
  if (uShutter <= 0.) return seen(uv).rgb;
  float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5; vec2 to = tap(tAround, uv + vec2(j, -j) * 14. / uRes).xy; float px = smear(to); if (px < 1.) return seen(uv).rgb;
  vec2 way = normalize(to * uRes) * px / uRes; vec3 me = tap(tMove, uv).xyz; float mine = smear(me.xy), w = 1. / max(mine, 1.); vec3 c = seen(uv).rgb * w;
  int half_ = int(clamp(px / 5., 4., 14.)); float n = float(half_ * 2 + 1); j *= .9 * smoothstep(1.6, 4., px / n);
  for (int i = 0; i < 29; i++) {
    if (i > half_ * 2) break; if (i == half_) continue; float t = (float(i) + j + .5) / n * 2. - 1.; vec2 q = uv + way * t * .5; vec3 s = tap(tMove, q).xyz; float far = abs(t) * px * .5, v = smear(s.xy) * .5, m = mine * .5, front = clamp(1. - (s.z - me.z) * 6., 0., 1.), back = clamp(1. - (me.z - s.z) * 6., 0., 1.);
    float g = front * cone(far, v) + back * cone(far, m) + cyl(far, v) * cyl(far, m) * 2.; g /= n; c += seen(q).rgb * g; w += g;
  }
  return c / w;
}
#endif
#ifndef QUIET
vec3 scene(vec2 uv) {
  vec3 c;
  float zoom = uZoom + uBlow.x, fringe = uFringe + uBlow.y; vec2 to = uBlow.x > uZoom ? uBlowAt : uAt;
  if (zoom > .001 || dot(uPan, uPan) > 1e-7) {
    c = vec3(0.); vec3 w = vec3(0.); float j = hash(gl_FragCoord.xy + uTime), split = min(fringe * 3., .7);
    for (int i = 0; i < 12; i++) { float t = (float(i) + j) / 12.; vec2 q = mix(uv, to, t * zoom * .22 * smoothstep(.04, .5, distance(uv, to))) + uPan * (t - .5); vec4 s = seen(q); vec3 k = (1. - t * .55) * mix(.03, 1., s.a) * mix(vec3(1.), vec3(1.5 - t, 1., .5 + t), split); c += s.rgb * k; w += k; }
    return mix(blur(uv), c / w, seen(uv).a);
  }
  c = blur(uv);
  if (fringe > .0005) { vec2 d = (uv - .5) * fringe * .014; c.r = blur(uv + d).r; c.b = blur(uv - d).b; }
  return c;
}
${FRACTURE}
#endif
void main() {
  vec2 uv = vUv; float asp = uRes.x / uRes.y;
#ifdef QUIET
  vec3 c = blur(uv) * uTint;
#else
  float edge = 0., gap = 0.;
  if (uWarpOn > .5) { vec2 q = tap(tWarp, uv).rg - .5; uv += q * step(vec2(.006), abs(q)) * .14; }
  if (uCut.y > 0. || uCut.w > 0.) {
    vec2 n = vec2(-sin(uCut.x), cos(uCut.x)), t = vec2(cos(uCut.x), sin(uCut.x)), p = (uv - uAt) * vec2(asp, 1.); float s = dot(p, n), side = s > 0. ? 1. : -1.;
    float jag = (abs(fract(dot(p, t) * 7.3) - .5) + abs(fract(dot(p, t) * 17.9 + .3) - .5) * .5) * uCut.z * .35;
    gap = 1. - smoothstep(0., 1.6 / uRes.y, abs(s) - uCut.z + jag); edge = exp(-max(abs(s) - uCut.z, 0.) * 90.) * uCut.w;
    p -= t * side * uCut.y + n * side * uCut.z; uv = p / vec2(asp, 1.) + uAt;
  }
${FRACTURE_BEND}
  vec3 c = scene(clamp(uv, .0005, .9995)) * uTint;
${FRACTURE_TONE}
#endif
  vec3 gl = tap(tGlow, uv).rgb * uGlow; c += gl / (1. + 2.4 * max(max(gl.r, max(gl.g, gl.b)) - .15, 0.));
  float v = length((vUv - .5) * vec2(asp * .72, 1.)); c *= 1. - uVig * smoothstep(.38, 1.08, v);
#ifndef QUIET
  float lines = uLines + uBlow.z;
  if (lines > .001) {
    vec2 p = (vUv - (uBlow.z > uLines ? uBlowAt : uAt)) * vec2(asp, 1.); float a = atan(p.y, p.x) * 52., r = length(p), f = floor(uTime * 30.), id = floor(a);
    float thin = .5 * (.08 + .30 * hash(vec2(id, f + 3.))), l = (1. - smoothstep(thin * .2, thin, abs(fract(a) - .5))) * step(.72, hash(vec2(id, f))) * smoothstep(.55 + .5 * hash(vec2(id, f + 7.)), 1.4, r);
    c += (c * 1.2 + vec3(.16, .13, .09)) * l * min(lines, 1.);
  }
#endif
  c = film(c * uExp); float g = dot(c, vec3(.2126, .7152, .0722)); c = max(mix(vec3(g), c, uSat * .98), 0.); c = .36 * pow(c / .36, vec3(1. + (uCon - 1.05) * 3.2)); c *= mix(uLow, uHigh, smoothstep(.02, .5, g));
  c = mix(c, uFlashCol, min(uFlash + uBlow.w, 1.)); c = clamp(c, 0., 1.); c = mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(.0031308, c));
#ifndef QUIET
  if (uInk > .001) {
    float k = dot(c, vec3(.3, .6, .1)); k = smoothstep(.40, .47, k + (hash(floor(gl_FragCoord.xy / 2.)) - .5) * .05); c = mix(c, vec3(uWhite > .5 ? 1. - k : k) * .95 + .02, uInk);
  }
  c = mix(c, vec3(.02), gap); c += vec3(1., .90, .74) * edge;
#endif
  c += (hash(gl_FragCoord.xy + fract(uTime) * 91.) - .5) * uGrain;
#ifndef QUIET
${FRACTURE_BARS}
#endif
  o = vec4(clamp(c, 0., 1.) * (1. - uFade), 1.);
}`
const LARGE = `${HEAD}uniform sampler2D tSrc; uniform float uSharp; const float A = -.75;
vec4 steep(float f) { float g = 1. - f; return vec4(A * f * g * g, ((A + 2.) * f - (A + 3.)) * f * f + 1., ((A + 2.) * g - (A + 3.)) * g * g + 1., A * g * f * f); }
vec4 soft(float f) { float g = 1. - f; return vec4(g * g * g, 4. - 6. * f * f + 3. * f * f * f, 4. - 6. * g * g + 3. * g * g * g, f * f * f) / 6.; }
void main() {
  ivec2 top = textureSize(tSrc, 0) - 1; vec2 p = vUv * vec2(top + 1) - .5, i = floor(p), f = p - i; vec4 x = steep(f.x), y = steep(f.y), u = soft(f.x), v = soft(f.y); vec3 s = vec3(0.), m = s, lo = vec3(9.), hi = s;
  for (int n = 0; n < 4; n++) for (int k = 0; k < 4; k++) { vec3 c = texelFetch(tSrc, clamp(ivec2(i) + ivec2(k - 1, n - 1), ivec2(0), top), 0).rgb; s += c * x[k] * y[n]; m += c * u[k] * v[n]; if ((k == 1 || k == 2) && (n == 1 || n == 2)) { lo = min(lo, c); hi = max(hi, c); } }
  o = vec4(clamp(s + (s - m) * uSharp, lo, hi), 1.);
}`
const LARGE_LIGHT = `${HEAD}uniform sampler2D tSrc; uniform float uSharp; const float A = -.75;
vec4 steep(float f) { float g = 1. - f; return vec4(A * f * g * g, ((A + 2.) * f - (A + 3.)) * f * f + 1., ((A + 2.) * g - (A + 3.)) * g * g + 1., A * g * f * f); }
vec4 soft(float f) { float g = 1. - f; return vec4(g * g * g, 4. - 6. * f * f + 3. * f * f * f, 4. - 6. * g * g + 3. * g * g * g, f * f * f) / 6.; }
void main() {
  vec2 size = vec2(textureSize(tSrc, 0)), p = vUv * size - .5, i = floor(p), f = p - i, t = 1. / size, q = (i + .5) * t; vec4 x = mix(soft(f.x), steep(f.x), 1. + uSharp), y = mix(soft(f.y), steep(f.y), 1. + uSharp);
  vec3 a = tap(tSrc, q).rgb, b = tap(tSrc, q + vec2(t.x, 0.)).rgb, c = tap(tSrc, q + vec2(0., t.y)).rgb, d = tap(tSrc, q + t).rgb; vec2 mid = vec2(x.y + x.z, y.y + y.z), at = q + vec2(x.z, y.z) / mid * t;
  vec3 s = (a * x.y + b * x.z) * y.y + (c * x.y + d * x.z) * y.z; s += (tap(tSrc, vec2(q.x - t.x, at.y)).rgb * x.x + tap(tSrc, vec2(q.x + 2. * t.x, at.y)).rgb * x.w) * mid.y + (tap(tSrc, vec2(at.x, q.y - t.y)).rgb * y.x + tap(tSrc, vec2(at.x, q.y + 2. * t.y)).rgb * y.w) * mid.x;
  s /= mid.x * mid.y + (x.x + x.w) * mid.y + (y.x + y.w) * mid.x; o = vec4(clamp(s, min(min(a, b), min(c, d)), max(max(a, b), max(c, d))), 1.);
}`
const EDGE = `${HEAD}uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uSharp, uStep; vec3 t(vec2 p) { return tap(tSrc, vUv + p * uTexel).rgb; } float l(vec3 c) { return dot(c, vec3(.299, .587, .114)); }
void main() {
  vec3 m = t(vec2(0.)), a = t(vec2(0., -1.)), b = t(vec2(0., 1.)), c = t(vec2(-1., 0.)), d = t(vec2(1., 0.)); float lm = l(m), la = l(a), lb = l(b), lc = l(c), ld = l(d), lo = min(lm, min(min(la, lb), min(lc, ld))), hi = max(lm, max(max(la, lb), max(lc, ld))), range = hi - lo; vec3 col = m;
  if (range > max(uStep, hi * uStep * 2.)) {
    float nw = l(t(vec2(-1., -1.))), ne = l(t(vec2(1., -1.))), sw = l(t(vec2(-1., 1.))), se = l(t(vec2(1., 1.))); vec2 dir = vec2(-((nw + ne) - (sw + se)), (nw + sw) - (ne + se)); float red = max((nw + ne + sw + se) * .03125, 1. / 128.), k = 1. / (min(abs(dir.x), abs(dir.y)) + red); dir = clamp(dir * k, -6., 6.);
    vec3 A = .5 * (t(dir * (1. / 3. - .5)) + t(dir * (2. / 3. - .5))), B = A * .5 + .25 * (t(dir * -.5) + t(dir * .5)); float lB = l(B); col = lB < lo || lB > hi ? A : B;
  }
  if (uSharp > 0.) { vec3 s = (a + b + c + d) * .25; float k = sqrt(clamp(min(lo, 1. - hi) / max(hi, .01), 0., 1.)); col = clamp(col + (col - s) * uSharp * mix(.5, 1., k), min(m, min(min(a, b), min(c, d))), max(m, max(max(a, b), max(c, d)))); }
  o = vec4(col, 1.);
}`

export interface RenderOptions {
  ground?: { visible: boolean } | null
  warp?: Group | null
  real?: number
  target?: WebGLRenderTarget | null
  steady?: boolean
}

const v2 = (x = 0, y = 0) => ({ value: new THREE.Vector2(x, y) })
const n = (x: number) => ({ value: x })
const tex = (): { value: THREE.Texture | null } => ({ value: null })
function controls() {
  return {
    tScene: tex(),
    tGlow: tex(),
    tMove: tex(),
    tAround: tex(),
    tWarp: tex(),
    uRes: v2(1, 1),
    uAt: v2(0.5, 0.5),
    uPan: v2(),
    uTint: { value: new THREE.Vector3(1, 1, 1) },
    uFlashCol: { value: new THREE.Vector3(1, 0.95, 0.86) },
    uLow: { value: new THREE.Vector3(0.95, 1, 1.055) },
    uHigh: { value: new THREE.Vector3(1.025, 1, 0.96) },
    uToe: { value: new THREE.Vector4(0.2, 0.36, 1.38, 0.5) },
    uGlow: n(0.55),
    uZoom: n(0),
    uFringe: n(0),
    uVig: n(0.34),
    uSat: n(1.1),
    uCon: n(1.05),
    uFlash: n(0),
    uFade: n(0),
    uInk: n(0),
    uWhite: n(0),
    uLines: n(0),
    uTime: n(0),
    uExp: n(1.05),
    uShutter: n(0),
    uWarpOn: n(0),
    uGrain: n(0.012),
    uCut: { value: new THREE.Vector4(0, 0, 0, 0) },
    uBlow: { value: new THREE.Vector4(0, 0, 0, 0) },
    uBlowAt: v2(0.5, 0.5),
    uStill: { value: new THREE.Vector4() },
    uSplit: { value: new THREE.Vector4() },
    uSplitAt: v2(0.5, 0.5),
    uBars: n(0),
  }
}

export type Gestures = Record<'uBlow' | 'uCut' | 'uStill' | 'uSplit', { value: THREE.Vector4 }> &
  Record<'uZoom' | 'uFringe' | 'uLines' | 'uWarpOn' | 'uInk' | 'uBars', { value: number }> & {
    uPan: { value: Vector2 }
  }

export function quiet(u: Gestures): boolean {
  const { x, y, z } = u.uBlow.value
  const cut = u.uCut.value
  const still = u.uStill.value
  return (
    u.uZoom.value + x <= 0.001 &&
    u.uFringe.value + y <= 0.0005 &&
    u.uLines.value + z <= 0.001 &&
    u.uPan.value.lengthSq() <= 1e-7 &&
    !u.uWarpOn.value &&
    cut.y <= 0 &&
    cut.w <= 0 &&
    Math.max(still.x, still.z, u.uSplit.value.x, u.uInk.value, u.uBars.value) <= 0.001
  )
}

type VectorShader<K extends string = 'uTexel'> = ShaderMaterial & { uniforms: Record<K, { value: Vector2 }> }
function mat<U extends Record<string, { value: unknown }>>(
  f: string,
  uniforms: U,
  options: THREE.ShaderMaterialParameters = {},
) {
  return Object.assign(
    new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: QUAD,
      fragmentShader: f,
      uniforms,
      depthTest: false,
      depthWrite: false,
      ...options,
    }),
    { uniforms },
  )
}

export class Post {
  readonly u = controls()
  readonly levels: WebGLRenderTarget[] = []
  declare r: WebGLRenderer
  w = 0
  h = 0
  slow = false
  declare high: boolean
  declare optics: Optics
  declare motion: Motion | null
  declare cam: OrthographicCamera
  declare scene: Scene
  declare quad: Mesh
  declare near: Vector2
  declare crease: VectorShader<'uTexel' | 'uLens'>
  declare smooth: VectorShader<'uStep'>
  declare lens: { focus: number; open: number }
  declare dark: number
  declare soft: VectorShader
  declare fill: ShaderMaterial
  declare join: VectorShader
  declare behind: Vector3
  declare down: VectorShader
  declare up: VectorShader
  declare last: ShaderMaterial
  declare calm: ShaderMaterial | null
  met = false
  declare edge: VectorShader
  declare large: ShaderMaterial
  declare warp: Scene
  declare grey: Color
  declare keep: Color
  declare shutter: number
  declare a: WebGLRenderTarget
  declare b: WebGLRenderTarget
  declare half: WebGLRenderTarget
  declare mid: WebGLRenderTarget
  declare bend: WebGLRenderTarget
  declare ldr: WebGLRenderTarget
  declare out: WebGLRenderTarget
  grow = false
  constructor(renderer: WebGLRenderer, { quality = 'high' }: { quality?: string } = {}) {
    const high = (this.high = quality !== 'low')
    this.r = renderer
    this.optics = new Optics(renderer, { samples: high ? 4 : 0, light: !high })
    this.motion = high ? new Motion(renderer) : null
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
    this.scene = new THREE.Scene()
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2))
    this.quad.frustumCulled = false
    this.scene.add(this.quad)
    const near = v2(),
      depth = { value: this.optics.main.depthTexture }
    this.near = near.value
    this.crease = mat(CREASE, { tDepth: depth, uNear: near, uTexel: v2(), uLens: v2(), uHalf: n(1) })
    this.smooth = mat(SMOOTH, { tSrc: tex(), uStep: v2() })
    this.lens = { focus: 7, open: 0 }
    this.dark = 0.8
    const keep = n(0.3)
    this.soft = mat(SOFT, {
      tDepth: depth,
      uNear: near,
      tSrc: tex(),
      uTexel: v2(),
      uFocus: n(7),
      uOpen: n(0),
      uKeep: keep,
    })
    this.fill = mat(FILL, this.soft.uniforms)
    this.behind = new THREE.Vector3(7, 0.26, 0.14)
    const behind = { value: this.behind }
    this.join = mat(JOIN, {
      tDepth: depth,
      uNear: near,
      tSrc: tex(),
      tCrease: tex(),
      tSoft: tex(),
      uTexel: v2(),
      uOpen: n(0),
      uFocus: n(7),
      uKeep: keep,
      uDark: n(0.9),
      uBehind: behind,
    })
    this.down = mat(DOWN, { tSrc: tex(), uTexel: v2(), uFirst: n(0) })
    this.up = mat(UP, { tSrc: tex(), uTexel: v2(), uK: n(1) }, { blending: THREE.AdditiveBlending, transparent: true })
    const deep = { ...this.u, tDepth: depth, uNear: near, uBehind: behind }
    this.last = high ? mat(LAST, this.u) : mat(LAST, deep, { defines: { LIGHT: 1 } })
    this.calm = high ? null : mat(LAST, deep, { defines: { LIGHT: 1, QUIET: 1 } })
    this.edge = mat(EDGE, { tSrc: tex(), uTexel: v2(), uSharp: n(high ? 0.55 : 0.3), uStep: n(0.12) })
    this.large = mat(high ? LARGE : LARGE_LIGHT, { tSrc: tex(), uSharp: n(0.8) })
    this.warp = new THREE.Scene()
    this.grey = new THREE.Color(0.5, 0.5, 0)
    this.keep = new THREE.Color()
    this.shutter = high ? 0.55 : 0
    const o: THREE.RenderTargetOptions = {
        type: THREE.HalfFloatType,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        generateMipmaps: false,
        depthBuffer: false,
      },
      t = (x: THREE.RenderTargetOptions = {}) => new THREE.WebGLRenderTarget(4, 4, { ...o, ...x })
    this.a = t()
    this.b = t()
    this.half = t()
    this.mid = t()
    this.bend = t({ type: THREE.UnsignedByteType })
    this.ldr = t({ type: THREE.UnsignedByteType })
    this.out = t({ type: THREE.UnsignedByteType })
    for (let i = 0; i < 6; i++) this.levels.push(t())
  }
  get main(): WebGLRenderTarget {
    return this.optics.main
  }
  get reflection(): WebGLRenderTarget {
    return this.optics.mirror
  }
  hall(group: Group): void {
    this.optics.patches?.take(group)
  }
  size(w: number, h: number, W = w, H = h): void {
    this.grow = W !== w || H !== h
    if (this.grow) this.out.setSize(w, h)
    if (this.w === w && this.h === h && this.slow === this.grow) return
    this.w = w
    this.h = h
    this.slow = this.grow
    const c = (x: number, k: number) => Math.max(2, Math.ceil(x / k))
    this.optics.size(w, h, this.slow)
    this.motion?.size(w, h)
    for (const t of [this.a, this.b, this.half]) t.setSize(c(w, 2), c(h, 2))
    this.bend.setSize(c(w, 3), c(h, 3))
    if (this.high) this.mid.setSize(w, h)
    this.ldr.setSize(w, h)
    this.levels.forEach((l, i: number) => l.setSize(c(w, 2 << i), c(h, 2 << i)))
    this.u.uRes.value.set(w, h)
    this.edge.uniforms.uTexel.value.set(1 / w, 1 / h)
    this.motion?.cut()
  }
  draw(mat: ShaderMaterial, target: WebGLRenderTarget | null): void {
    this.quad.material = mat
    this.r.setRenderTarget(target)
    this.r.render(this.scene, this.cam)
  }
  render(
    scene: Scene,
    cam: PerspectiveCamera,
    { ground = null, warp = null, real = 1 / 60, target = null, steady = false }: RenderOptions = {},
  ): void {
    cam.updateMatrixWorld()
    this.optics.draw(scene, cam, ground, steady)
    this.finish(cam, warp, real, target)
  }
  finish(cam: PerspectiveCamera, warp: Group | null, real: number, target: WebGLRenderTarget | null): void {
    const r = this.r,
      L = this.levels,
      auto = r.autoClear,
      shadow = r.shadowMap.autoUpdate,
      w = this.w,
      h = this.h,
      set = (m: ShaderMaterial, k: string, v: number | THREE.Texture) => {
        m.uniforms[k].value = v
      },
      full = (m: ShaderMaterial, t: WebGLRenderTarget | null) => this.draw(m, t)
    r.autoClear = false
    r.shadowMap.autoUpdate = false
    try {
      this.near.set(cam.near, cam.far)
      const e = cam.projectionMatrix.elements,
        open = this.high ? (this.lens.open * h) / 1080 : 0
      if (this.high) {
        this.crease.uniforms.uTexel.value.set(1 / this.a.width, 1 / this.a.height)
        this.crease.uniforms.uLens.value.set(1 / e[0], 1 / e[5])
        set(this.crease, 'uHalf', this.a.height / 2)
        full(this.crease, this.a)
        set(this.smooth, 'tSrc', this.a.texture)
        this.smooth.uniforms.uStep.value.set(1 / this.a.width, 0)
        full(this.smooth, this.b)
        set(this.smooth, 'tSrc', this.b.texture)
        this.smooth.uniforms.uStep.value.set(0, 1 / this.a.height)
        full(this.smooth, this.a)
        if (open > 0.3) {
          set(this.soft, 'tSrc', this.main.texture)
          this.soft.uniforms.uTexel.value.set(1 / w, 1 / h)
          set(this.soft, 'uFocus', this.lens.focus)
          set(this.soft, 'uOpen', open)
          full(this.soft, this.half)
          set(this.fill, 'tSrc', this.half.texture)
          full(this.fill, this.b)
        }
      }
      const whole = this.high ? this.mid.texture : this.main.texture
      if (this.high) {
        set(this.join, 'tSrc', this.main.texture)
        set(this.join, 'tCrease', this.a.texture)
        set(this.join, 'tSoft', this.b.texture)
        set(this.join, 'uOpen', open)
        set(this.join, 'uFocus', this.lens.focus)
        set(this.join, 'uDark', this.dark)
        this.join.uniforms.uTexel.value.set(1 / w, 1 / h)
        full(this.join, this.mid)
      }
      if (this.motion) {
        this.motion.draw(cam, this.main.depthTexture, full)
        this.u.tMove.value = this.motion.map.texture
        this.u.tAround.value = this.motion.tiles[1].texture
        this.u.uShutter.value = this.shutter / 60 / Math.max(real, 1 / 240)
      }
      this.u.uWarpOn.value = 0
      if (warp?.visible && warp.children.some((c) => c.visible)) {
        r.getClearColor(this.keep)
        const k = r.getClearAlpha(),
          up = warp.parent
        this.warp.children = [warp]
        try {
          r.setClearColor(this.grey, 1)
          r.setRenderTarget(this.bend)
          r.clear()
          r.render(this.warp, cam)
        } finally {
          this.warp.children = []
          warp.parent = up
          r.setClearColor(this.keep, k)
        }
        this.u.tWarp.value = this.bend.texture
        this.u.uWarpOn.value = 1
      }
      let src = whole,
        a = w,
        b = h
      L.forEach((l: WebGLRenderTarget, i) => {
        set(this.down, 'tSrc', src)
        this.down.uniforms.uTexel.value.set(1 / a, 1 / b)
        set(this.down, 'uFirst', i ? 0 : 1)
        full(this.down, l)
        src = l.texture
        a = l.width
        b = l.height
      })
      for (let i = L.length - 1; i > 0; i--) {
        set(this.up, 'tSrc', L[i].texture)
        this.up.uniforms.uTexel.value.set(1 / L[i].width, 1 / L[i].height)
        set(this.up, 'uK', i > 3 ? 0.85 : 0.95)
        full(this.up, L[i - 1])
      }
      this.u.tScene.value = whole
      this.u.tGlow.value = L[0].texture
      if (this.calm && !this.met) full(this.last, this.ldr)
      this.met = true
      full(this.calm && quiet(this.u) ? this.calm : this.last, this.ldr)
      set(this.edge, 'tSrc', this.ldr.texture)
      const grow = this.grow && !target
      full(this.edge, grow ? this.out : target)
      if (grow) {
        set(this.large, 'tSrc', this.out.texture)
        full(this.large, null)
      }
    } finally {
      r.autoClear = auto
      r.shadowMap.autoUpdate = shadow
    }
  }
  dispose(): void {
    this.optics.dispose()
    this.motion?.dispose()
    for (const l of [...this.levels, this.a, this.b, this.half, this.mid, this.bend, this.ldr, this.out]) l.dispose()
    this.calm?.dispose()
    for (const m of [
      this.crease,
      this.smooth,
      this.soft,
      this.fill,
      this.join,
      this.down,
      this.up,
      this.last,
      this.edge,
      this.large,
    ])
      m.dispose()
    this.quad.geometry.dispose()
  }
}
