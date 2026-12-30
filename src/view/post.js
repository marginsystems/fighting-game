// From the raw picture to the finished one: creases, lens, motion, glow, film tone, grade, clean edges,
// and the big gestures of a fight (impact frames, a push toward the blow, the cut through the whole picture).
import * as THREE from 'three'
import { Optics } from './optics.js'
import { Motion } from './motion.js'

const QUAD = 'out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }'
// tap: none of these pictures has smaller copies of itself, so the level is said and not looked for. A plain look asks the neighbouring pixels, and Direct3D then runs a loop to its end on every pixel, however early it could stop
const HEAD = 'precision highp float; in vec2 vUv; out vec4 o;\n#define tap(t, uv) textureLod(t, uv, 0.)\n'
const DIST = 'uniform highp sampler2D tDepth; uniform vec2 uNear; float dist(vec2 uv) { return uNear.x * uNear.y / mix(uNear.y, uNear.x, tap(tDepth, uv).x); }\n'

// ---- dark creases where surfaces meet, measured in metres
const CREASE = /* glsl */`${HEAD}${DIST}uniform vec2 uTexel, uLens; uniform float uHalf;
vec3 at(vec2 uv) { vec2 s = vec2(textureSize(tDepth, 0)); uv = (floor(uv * s) + .5) / s; float d = dist(uv); return vec3((uv * 2. - 1.) * uLens * d, -d); }      // exact pixels, or flat floors shade themselves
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
const SMOOTH = /* glsl */`${HEAD}uniform sampler2D tSrc; uniform vec2 uStep;
void main() { vec2 c = tap(tSrc, vUv).rg; float s = c.r, w = 1.; for (int i = 1; i < 5; i++) for (float k = -1.; k < 2.; k += 2.) { vec2 q = tap(tSrc, vUv + uStep * float(i) * k).rg; float g = exp(-float(i * i) * .09) * max(0., 1. - abs(q.g - c.g) * 14. / (1. + c.g * .3)); s += q.r * g; w += g; } o = vec4(s / w, c.g, 0., 1.); }`

// ---- lens: what is not in focus melts into soft discs. uKeep: that many metres before and behind the focus stay as sharp as they are drawn, so that a whole head or body is crisp and only the hall melts
const COC = /* glsl */`uniform float uFocus, uOpen, uKeep;
float coc(float d) { float x = d - uFocus; return clamp(sign(x) * max(abs(x) - uKeep, 0.) / d * uOpen, -26., 26.); }
`
const SOFT = /* glsl */`${HEAD}${DIST}${COC}uniform sampler2D tSrc; uniform vec2 uTexel;
float ring(vec2 uv, out float d) { d = dist(uv); return coc(d); }
void main() {
  float d0, c0 = ring(vUv, d0), a0 = abs(c0); vec3 sum = min(tap(tSrc, vUv).rgb, vec3(8.)); float w = 1., near = 0., ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2832, R = max(a0, min(uOpen, 26.) * .8);
  for (int i = 0; i < 40; i++) {
    float r = sqrt((float(i) + .5) / 40.) * R, a = float(i) * 2.39996323 + ign, d; vec2 q = vUv + vec2(cos(a), sin(a)) * r * uTexel; float c = ring(q, d), k = d > d0 ? min(abs(c), a0) : abs(c), g = smoothstep(r - 1.5, r + .5, k); if (c < -1. && d < d0 - .2) near += g;
    sum += min(tap(tSrc, q).rgb, vec3(8.)) * g; w += g;
  }
  o = vec4(sum / w, max(smoothstep(.6, 2.6, a0), clamp(near / 14., 0., 1.)));
}`
// a small lamp out of focus is a ring of dots after that: neighbours fill the gaps between them, and nothing sharp is mixed in
const FILL = /* glsl */`${HEAD}${DIST}${COC}uniform sampler2D tSrc; uniform vec2 uTexel;
void main() {
  vec4 m = tap(tSrc, vUv); float most = min(uOpen, 26.), r = max(abs(coc(dist(vUv))), m.a * most * .5) * .26, w = max(m.a, .02); vec3 sum = m.rgb * w;
  for (int i = 0; i < 12; i++) { float a = float(i) * 2.39996323, k = sqrt((float(i) + .5) / 12.) * r; vec4 q = tap(tSrc, vUv + vec2(cos(a), sin(a)) * k * uTexel); sum += q.rgb * q.a; w += q.a; }
  o = vec4(sum / w, m.a);
}`
const JOIN = /* glsl */`${HEAD}${DIST}${COC}uniform sampler2D tSrc, tCrease, tSoft; uniform vec2 uTexel; uniform float uDark; uniform vec3 uBehind;
void main() {
  vec3 c = tap(tSrc, vUv).rgb, soft = vec3(0.), rest = soft; float d = dist(vUv), s = 0., w = 0., a = 0., deep = d; vec2 h = uTexel * 2.;
  if (uOpen > .3) {
    // single hairs are thinner than a dot of the depth picture: whatever touches something sharp in front of it stays sharp too
    vec4 b = tap(tSoft, vUv); a = b.a; soft = b.rgb; float n[4], lo = d, hi = d; for (int i = 0; i < 4; i++) { n[i] = dist(vUv + (vec2(i & 1, i >> 1) * 2. - 1.) * .75 * uTexel); lo = min(lo, n[i]); hi = max(hi, n[i]); if (n[i] < d - .12) a = min(a, smoothstep(.6, 2.6, abs(coc(n[i])))); }
    // At the outline of something sharp a dot holds a part of the body and a part of the hall. The body keeps its part, the rest comes from the melted hall: with the sharp hall in it, a line of dark or bright dots runs around everybody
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
  for (int i = 0; i < 4; i++) { vec2 q = tap(tCrease, vUv + (vec2(i & 1, i >> 1) - .5) * h).rg; float g = 1e-3 + max(0., 1. - abs(q.g - d) * 10. / (1. + d * .3)); s += q.r * g; w += g; }
  float k = mix(1., s / w, uDark); float l = max(c.r, max(c.g, c.b)); k = mix(k, 1., smoothstep(1.2, 5., l)); c *= pow(vec3(k), vec3(.92, 1.04, 1.08));      // light that bounces inside a crease is warm
  // what stands well behind the fighters steps back a little, so that they are read at once. What glows there keeps its light
  float back = smoothstep(uBehind.x + 1.4, uBehind.x + 5.5, d) * (1. - smoothstep(.7, 2.5, l)); c = mix(vec3(dot(c, vec3(.2126, .7152, .0722))), c, 1. - uBehind.z * back) * (1. - uBehind.y * back);
  c = mix(c + rest, soft, a);
  o = vec4(min(c, vec3(60.)), smoothstep(uBehind.x + .7, uBehind.x + 1.7, deep));          // how far a dot belongs to the hall: a streak goes through the hall and leaves the fighters sharp
}`

// ---- glow
const DOWN = /* glsl */`${HEAD}uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uFirst;
vec3 s(float x, float y) { vec3 c = min(tap(tSrc, vUv + vec2(x, y) * uTexel).rgb, vec3(24.)); if (uFirst > .5) { float m = max(c.r, max(c.g, c.b)), k = clamp(m - 1.1, 0., .9); c *= max(k * k / 1.8, m - 1.55) / max(m, 1e-4); c /= 1. + max(c.r, max(c.g, c.b)) * .25; } return c; }
void main() { vec3 a = s(-2., 2.) + s(2., 2.) + s(-2., -2.) + s(2., -2.), b = s(0., 2.) + s(-2., 0.) + s(2., 0.) + s(0., -2.), d = s(-1., 1.) + s(1., 1.) + s(-1., -1.) + s(1., -1.); o = vec4(a * .03125 + b * .0625 + s(0., 0.) * .125 + d * .125, 1.); }`
const UP = /* glsl */`${HEAD}uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uK;
vec3 s(float x, float y) { return tap(tSrc, vUv + vec2(x, y) * uTexel).rgb; }
void main() { vec3 c = s(-1., 1.) + s(1., 1.) + s(-1., -1.) + s(1., -1.) + 2. * (s(0., 1.) + s(-1., 0.) + s(1., 0.) + s(0., -1.)) + 4. * s(0., 0.); o = vec4(c / 16. * uK, 1.); }`

// ---- everything together
const LAST = /* glsl */`${HEAD}
uniform sampler2D tScene, tGlow, tMove, tAround, tWarp; uniform vec2 uRes, uAt, uPan; uniform vec3 uTint, uFlashCol, uLow, uHigh; uniform vec4 uToe;
uniform float uGlow, uZoom, uFringe, uVig, uSat, uCon, uFlash, uFade, uInk, uLines, uTime, uWhite, uExp, uShutter, uWarpOn, uGrain;
uniform vec4 uCut;                      // angle, how far the halves slide, width of the gap, light of the edge
uniform vec4 uBlow; uniform vec2 uBlowAt;                     // the jolt of a blow on top of what a scene asks for: streak, split colours, scratches, flash, and where it landed
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
// the film curve: a firm dark end, a straight middle, a soft shoulder (the form of Uchimura's curve for Gran Turismo). uToe: end of the dark part, length of the straight part, how firm the dark is
vec3 curve(vec3 x) {
  float m = uToe.x, s0 = m + (1. - m) * uToe.y, k = 1. / (1. - s0); vec3 dark = 1. - smoothstep(0., m, x), top = step(vec3(s0), x);
  return m * pow(x / m, vec3(uToe.z)) * dark + x * max(1. - dark - top, 0.) + (1. - (1. - s0) * exp(-k * (x - s0))) * top;
}
// each colour through the curve alone bleaches and turns red to orange; the brightest alone keeps the colour but looks like plastic. Half of both, and what is far too bright goes white
vec3 film(vec3 c) {
  c = max(c, vec3(1e-5)); float hi = max(c.r, max(c.g, c.b)), t = curve(vec3(hi)).x; vec3 each = curve(c), whole = c * (t / hi); whole = mix(whole, vec3(t), smoothstep(1.2, 9., hi) * .85); return clamp(mix(each, whole, uToe.w), 0., 1.);
}
float cone(float r, float v) { return clamp(1. - r / max(v, .01), 0., 1.); }
float cyl(float r, float v) { return 1. - smoothstep(.95 * v, 1.05 * v + .01, r); }
// how many dots something smears while the shutter is open. What is slower than a strike stays sharp: the hall while the camera follows, a body that walks
float smear(vec2 v) { float l = length(v * uShutter * uRes) / uRes.y; return min(l * smoothstep(.006, .020, l), .042) * uRes.y; }
vec3 blur(vec2 uv) {                     // fast limbs smear along their way, still things stay sharp (after McGuire 2012)
  if (uShutter <= 0.) return tap(tScene, uv).rgb;
  float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5; vec2 to = tap(tAround, uv + vec2(j, -j) * 14. / uRes).xy; float px = smear(to); if (px < 1.) return tap(tScene, uv).rgb;
  vec2 way = normalize(to * uRes) * px / uRes; vec3 me = tap(tMove, uv).xyz; float mine = smear(me.xy), w = 1. / max(mine, 1.); vec3 c = tap(tScene, uv).rgb * w;
  int half_ = int(clamp(px / 5., 4., 14.)); float n = float(half_ * 2 + 1); j *= .9 * smoothstep(1.6, 4., px / n);          // enough looks that they need no noise between them
  for (int i = 0; i < 29; i++) {
    if (i > half_ * 2) break; if (i == half_) continue; float t = (float(i) + j + .5) / n * 2. - 1.; vec2 q = uv + way * t * .5; vec3 s = tap(tMove, q).xyz; float far = abs(t) * px * .5, v = smear(s.xy) * .5, m = mine * .5, front = clamp(1. - (s.z - me.z) * 6., 0., 1.), back = clamp(1. - (me.z - s.z) * 6., 0., 1.);
    float g = front * cone(far, v) + back * cone(far, m) + cyl(far, v) * cyl(far, m) * 2.; g /= n; c += tap(tScene, q).rgb * g; w += g;
  }
  return c / w;
}
vec3 scene(vec2 uv) {
  vec3 c;
  float zoom = uZoom + uBlow.x, fringe = uFringe + uBlow.y; vec2 to = uBlow.x > uZoom ? uBlowAt : uAt;
  if (zoom > .001 || dot(uPan, uPan) > 1e-7) {                                         // a short streak toward the blow or along the pan
    c = vec3(0.); vec3 w = vec3(0.); float j = hash(gl_FragCoord.xy + uTime), split = min(fringe * 3., .7);
    for (int i = 0; i < 12; i++) { float t = (float(i) + j) / 12.; vec2 q = mix(uv, to, t * zoom * .22 * smoothstep(.04, .5, distance(uv, to))) + uPan * (t - .5); vec4 s = tap(tScene, q); vec3 k = (1. - t * .55) * mix(.03, 1., s.a) * mix(vec3(1.), vec3(1.5 - t, 1., .5 + t), split); c += s.rgb * k; w += k; }
    return mix(blur(uv), c / w, tap(tScene, uv).a);                                                                      // red runs a little ahead in the streak, blue behind, as in a lens
  }
  c = blur(uv);
  if (fringe > .0005) { vec2 d = (uv - .5) * fringe * .014; c.r = blur(uv + d).r; c.b = blur(uv - d).b; }
  return c;
}
void main() {
  vec2 uv = vUv; float asp = uRes.x / uRes.y, edge = 0., gap = 0.;
  if (uWarpOn > .5) { vec2 q = tap(tWarp, uv).rg - .5; uv += q * step(vec2(.006), abs(q)) * .14; }       // hot air and the hardest blows bend the picture
  if (uCut.y > 0. || uCut.w > 0.) {                                                     // the picture itself is cut in two
    vec2 n = vec2(-sin(uCut.x), cos(uCut.x)), t = vec2(cos(uCut.x), sin(uCut.x)), p = (uv - uAt) * vec2(asp, 1.); float s = dot(p, n), side = s > 0. ? 1. : -1.;
    float jag = (abs(fract(dot(p, t) * 7.3) - .5) + abs(fract(dot(p, t) * 17.9 + .3) - .5) * .5) * uCut.z * .35;
    gap = 1. - smoothstep(0., 1.6 / uRes.y, abs(s) - uCut.z + jag); edge = exp(-max(abs(s) - uCut.z, 0.) * 90.) * uCut.w;
    p -= t * side * uCut.y + n * side * uCut.z; uv = p / vec2(asp, 1.) + uAt;
  }
  vec3 c = scene(clamp(uv, .0005, .9995)) * uTint;
  vec3 gl = tap(tGlow, uv).rgb * uGlow; c += gl / (1. + 2.4 * max(max(gl.r, max(gl.g, gl.b)) - .15, 0.));          // soft glow stays as it is, but forty bright sparks side by side never lay a veil over what is behind them
  float v = length((vUv - .5) * vec2(asp * .72, 1.)); c *= 1. - uVig * smoothstep(.38, 1.08, v);
  float lines = uLines + uBlow.z;
  if (lines > .001) {                                                                   // fine scratches of light at the border of the picture, all running to the blow. They never reach the fighters
    vec2 p = (vUv - (uBlow.z > uLines ? uBlowAt : uAt)) * vec2(asp, 1.); float a = atan(p.y, p.x) * 52., r = length(p), f = floor(uTime * 30.), id = floor(a);
    float thin = .5 * (.08 + .30 * hash(vec2(id, f + 3.))), l = (1. - smoothstep(thin * .2, thin, abs(fract(a) - .5))) * step(.72, hash(vec2(id, f))) * smoothstep(.55 + .5 * hash(vec2(id, f + 7.)), 1.4, r);
    c += (c * 1.2 + vec3(.16, .13, .09)) * l * min(lines, 1.);
  }
  c = film(c * uExp); float g = dot(c, vec3(.2126, .7152, .0722)); c = max(mix(vec3(g), c, uSat * .98), 0.); c = .36 * pow(c / .36, vec3(1. + (uCon - 1.05) * 3.2)); c *= mix(uLow, uHigh, smoothstep(.02, .5, g));
  c = mix(c, uFlashCol, min(uFlash + uBlow.w, 1.)); c = clamp(c, 0., 1.); c = mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(.0031308, c));
  if (uInk > .001) {                                                                    // one or two frames in pure black and white
    float k = dot(c, vec3(.3, .6, .1)); k = smoothstep(.40, .47, k + (hash(floor(gl_FragCoord.xy / 2.)) - .5) * .05); c = mix(c, vec3(uWhite > .5 ? 1. - k : k) * .95 + .02, uInk);
  }
  c = mix(c, vec3(.02), gap); c += vec3(1., .90, .74) * edge;
  c += (hash(gl_FragCoord.xy + fract(uTime) * 91.) - .5) * uGrain;
  o = vec4(clamp(c, 0., 1.) * (1. - uFade), 1.);
}`
// ---- a slow machine draws a smaller picture than the screen has dots: it is enlarged with a curve that keeps edges steep, a little of what a soft curve would lose is added again, and nothing leaves the range of its neighbours, so no edge gets a halo
const LARGE = /* glsl */`${HEAD}uniform sampler2D tSrc; uniform float uSharp; const float A = -.75;
vec4 steep(float f) { float g = 1. - f; return vec4(A * f * g * g, ((A + 2.) * f - (A + 3.)) * f * f + 1., ((A + 2.) * g - (A + 3.)) * g * g + 1., A * g * f * f); }
vec4 soft(float f) { float g = 1. - f; return vec4(g * g * g, 4. - 6. * f * f + 3. * f * f * f, 4. - 6. * g * g + 3. * g * g * g, f * f * f) / 6.; }
void main() {
  ivec2 top = textureSize(tSrc, 0) - 1; vec2 p = vUv * vec2(top + 1) - .5, i = floor(p), f = p - i; vec4 x = steep(f.x), y = steep(f.y), u = soft(f.x), v = soft(f.y); vec3 s = vec3(0.), m = s, lo = vec3(9.), hi = s;
  for (int n = 0; n < 4; n++) for (int k = 0; k < 4; k++) { vec3 c = texelFetch(tSrc, clamp(ivec2(i) + ivec2(k - 1, n - 1), ivec2(0), top), 0).rgb; s += c * x[k] * y[n]; m += c * u[k] * v[n]; if ((k == 1 || k == 2) && (n == 1 || n == 2)) { lo = min(lo, c); hi = max(hi, c); } }
  o = vec4(clamp(s + (s - m) * uSharp, lo, hi), 1.);
}`
// ---- stairs that are left at very bright edges, then a touch of sharpness
const EDGE = /* glsl */`${HEAD}uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uSharp, uStep; vec3 t(vec2 p) { return tap(tSrc, vUv + p * uTexel).rgb; } float l(vec3 c) { return dot(c, vec3(.299, .587, .114)); }
void main() {
  vec3 m = t(vec2(0.)), a = t(vec2(0., -1.)), b = t(vec2(0., 1.)), c = t(vec2(-1., 0.)), d = t(vec2(1., 0.)); float lm = l(m), la = l(a), lb = l(b), lc = l(c), ld = l(d), lo = min(lm, min(min(la, lb), min(lc, ld))), hi = max(lm, max(max(la, lb), max(lc, ld))), range = hi - lo; vec3 col = m;
  if (range > max(uStep, hi * uStep * 2.)) {          // four looks per dot have smoothed the quiet edges already, this is for the glaring ones
    float nw = l(t(vec2(-1., -1.))), ne = l(t(vec2(1., -1.))), sw = l(t(vec2(-1., 1.))), se = l(t(vec2(1., 1.))); vec2 dir = vec2(-((nw + ne) - (sw + se)), (nw + sw) - (ne + se)); float red = max((nw + ne + sw + se) * .03125, 1. / 128.), k = 1. / (min(abs(dir.x), abs(dir.y)) + red); dir = clamp(dir * k, -6., 6.);
    vec3 A = .5 * (t(dir * (1. / 3. - .5)) + t(dir * (2. / 3. - .5))), B = A * .5 + .25 * (t(dir * -.5) + t(dir * .5)); float lB = l(B); col = lB < lo || lB > hi ? A : B;
  }
  // sharper within the range of the neighbours: an edge gets steeper and never a halo
  if (uSharp > 0.) { vec3 s = (a + b + c + d) * .25; float k = sqrt(clamp(min(lo, 1. - hi) / max(hi, .01), 0., 1.)); col = clamp(col + (col - s) * uSharp * mix(.5, 1., k), min(m, min(min(a, b), min(c, d))), max(m, max(max(a, b), max(c, d)))); }
  o = vec4(col, 1.);
}`

export class Post {
  constructor(renderer, { quality = 'high' } = {}) {
    const high = this.high = quality !== 'low'; this.r = renderer; this.optics = new Optics(renderer, { samples: high ? 4 : 2, light: !high }); this.motion = high ? new Motion(renderer) : null
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.scene = new THREE.Scene(); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene.add(this.quad)
    const v2 = (x = 0, y = 0) => ({ value: new THREE.Vector2(x, y) }), n = (x) => ({ value: x }), tex = () => ({ value: null }), near = v2(), depth = { value: this.optics.main.depthTexture }
    const mat = (f, u, o = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: QUAD, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false, ...o })
    this.near = near.value; this.crease = mat(CREASE, { tDepth: depth, uNear: near, uTexel: v2(), uLens: v2(), uHalf: n(1) }); this.smooth = mat(SMOOTH, { tSrc: tex(), uStep: v2() })
    this.lens = { focus: 7, open: 0 }; this.dark = .8        // focus: metres, open: radius of a far point in pixels at 1080p
    const keep = n(.30)
    this.soft = mat(SOFT, { tDepth: depth, uNear: near, tSrc: tex(), uTexel: v2(), uFocus: n(7), uOpen: n(0), uKeep: keep }); this.fill = mat(FILL, this.soft.uniforms); this.join = mat(JOIN, { tDepth: depth, uNear: near, tSrc: tex(), tCrease: tex(), tSoft: tex(), uTexel: v2(), uOpen: n(0), uFocus: n(7), uKeep: keep, uDark: n(.9), uBehind: { value: this.behind = new THREE.Vector3(7, .26, .14) } })      // metres to the fighters, how much darker and how much greyer the hall behind them is
    this.down = mat(DOWN, { tSrc: tex(), uTexel: v2(), uFirst: n(0) }); this.up = mat(UP, { tSrc: tex(), uTexel: v2(), uK: n(1) }, { blending: THREE.AdditiveBlending, transparent: true })
    const u = this.u = {
      tScene: tex(), tGlow: tex(), tMove: tex(), tAround: tex(), tWarp: tex(), uRes: v2(1, 1), uAt: v2(.5, .5), uPan: v2(), uTint: { value: new THREE.Vector3(1, 1, 1) }, uFlashCol: { value: new THREE.Vector3(1, .95, .86) }, uLow: { value: new THREE.Vector3(.95, 1, 1.055) }, uHigh: { value: new THREE.Vector3(1.025, 1, .96) }, uToe: { value: new THREE.Vector4(.20, .36, 1.38, .5) },
      uGlow: n(.55), uZoom: n(0), uFringe: n(0), uVig: n(.34), uSat: n(1.1), uCon: n(1.05), uFlash: n(0), uFade: n(0), uInk: n(0), uWhite: n(0), uLines: n(0), uTime: n(0), uExp: n(1.05), uShutter: n(0), uWarpOn: n(0), uGrain: n(.012), uCut: { value: new THREE.Vector4(0, 0, 0, 0) }, uBlow: { value: new THREE.Vector4(0, 0, 0, 0) }, uBlowAt: v2(.5, .5),
    }
    this.last = mat(LAST, u); this.edge = mat(EDGE, { tSrc: tex(), uTexel: v2(), uSharp: n(high ? .55 : .3), uStep: n(.12) }); this.large = mat(LARGE, { tSrc: tex(), uSharp: n(.8) }); this.levels = []; this.warp = new THREE.Scene(); this.grey = new THREE.Color(.5, .5, 0); this.keep = new THREE.Color(); this.shutter = high ? .55 : 0
    const o = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false }, t = (x = {}) => new THREE.WebGLRenderTarget(4, 4, { ...o, ...x })
    this.a = t(); this.b = t(); this.half = t(); this.mid = t(); this.bend = t({ type: THREE.UnsignedByteType }); this.ldr = t({ type: THREE.UnsignedByteType }); this.out = t({ type: THREE.UnsignedByteType }); for (let i = 0; i < 6; i++) this.levels.push(t())
  }
  get main() { return this.optics.main }
  get reflection() { return this.optics.mirror }
  // w, h: dots that are drawn, W, H: dots of the canvas
  size(w, h, W = w, H = h) {
    this.grow = W !== w || H !== h; if (this.grow) this.out.setSize(w, h); if (this.w === w && this.h === h && this.slow === this.grow) return
    this.w = w; this.h = h; this.slow = this.grow; const c = (x, k) => Math.max(2, Math.ceil(x / k)); this.optics.size(w, h, this.slow); this.motion?.size(w, h); for (const t of [this.a, this.b, this.half]) t.setSize(c(w, 2), c(h, 2)); this.bend.setSize(c(w, 3), c(h, 3)); this.mid.setSize(w, h); this.ldr.setSize(w, h)
    this.levels.forEach((l, i) => l.setSize(c(w, 2 << i), c(h, 2 << i))); this.u.uRes.value.set(w, h); this.edge.uniforms.uTexel.value.set(1 / w, 1 / h); this.motion?.cut()
  }
  draw(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam) }
  // The whole picture. ground: mesh with the mirror picture. warp: group that bends the picture. real: seconds since the last picture
  render(scene, cam, { ground = null, warp = null, real = 1 / 60, target = null } = {}) { cam.updateMatrixWorld(); this.optics.draw(scene, cam, ground); this.finish(cam, warp, real, target) }
  finish(cam, warp, real, target) {
    const r = this.r, L = this.levels, auto = r.autoClear, shadow = r.shadowMap.autoUpdate, w = this.w, h = this.h, set = (m, k, v) => { m.uniforms[k].value = v }, full = (m, t) => this.draw(m, t); r.autoClear = false; r.shadowMap.autoUpdate = false
    this.near.set(cam.near, cam.far); const e = cam.projectionMatrix.elements, open = this.high ? this.lens.open * h / 1080 : 0
    if (this.high) {
      this.crease.uniforms.uTexel.value.set(1 / this.a.width, 1 / this.a.height); this.crease.uniforms.uLens.value.set(1 / e[0], 1 / e[5]); set(this.crease, 'uHalf', this.a.height / 2); full(this.crease, this.a)
      set(this.smooth, 'tSrc', this.a.texture); this.smooth.uniforms.uStep.value.set(1 / this.a.width, 0); full(this.smooth, this.b); set(this.smooth, 'tSrc', this.b.texture); this.smooth.uniforms.uStep.value.set(0, 1 / this.a.height); full(this.smooth, this.a)
      if (open > .3) { set(this.soft, 'tSrc', this.main.texture); this.soft.uniforms.uTexel.value.set(1 / w, 1 / h); set(this.soft, 'uFocus', this.lens.focus); set(this.soft, 'uOpen', open); full(this.soft, this.half); set(this.fill, 'tSrc', this.half.texture); full(this.fill, this.b) }
    }
    set(this.join, 'tSrc', this.main.texture); set(this.join, 'tCrease', this.a.texture); set(this.join, 'tSoft', this.b.texture); set(this.join, 'uOpen', open); set(this.join, 'uFocus', this.lens.focus); set(this.join, 'uDark', this.high ? this.dark : 0); this.join.uniforms.uTexel.value.set(1 / w, 1 / h); full(this.join, this.mid)
    if (this.motion) { this.motion.draw(cam, this.main.depthTexture, full); this.u.tMove.value = this.motion.map.texture; this.u.tAround.value = this.motion.tiles[1].texture; this.u.uShutter.value = this.shutter / 60 / Math.max(real, 1 / 240) }      // the shutter stays open equally long at every frame rate
    this.u.uWarpOn.value = 0; if (warp?.visible && warp.children.some((c) => c.visible)) { r.getClearColor(this.keep); const k = r.getClearAlpha(), up = warp.parent; this.warp.children = [warp]; r.setClearColor(this.grey, 1); r.setRenderTarget(this.bend); r.clear(); r.render(this.warp, cam); this.warp.children = []; warp.parent = up; r.setClearColor(this.keep, k); this.u.tWarp.value = this.bend.texture; this.u.uWarpOn.value = 1 }
    let src = this.mid.texture, a = w, b = h; L.forEach((l, i) => { set(this.down, 'tSrc', src); this.down.uniforms.uTexel.value.set(1 / a, 1 / b); set(this.down, 'uFirst', i ? 0 : 1); full(this.down, l); src = l.texture; a = l.width; b = l.height })
    for (let i = L.length - 1; i > 0; i--) { set(this.up, 'tSrc', L[i].texture); this.up.uniforms.uTexel.value.set(1 / L[i].width, 1 / L[i].height); set(this.up, 'uK', i > 3 ? .85 : .95); full(this.up, L[i - 1]) }
    this.u.tScene.value = this.mid.texture; this.u.tGlow.value = L[0].texture; full(this.last, this.ldr); set(this.edge, 'tSrc', this.ldr.texture); const grow = this.grow && !target; full(this.edge, grow ? this.out : target); if (grow) { set(this.large, 'tSrc', this.out.texture); full(this.large, null) } r.autoClear = auto; r.shadowMap.autoUpdate = shadow
  }
  dispose() { this.optics.dispose(); this.motion?.dispose(); for (const l of [...this.levels, this.a, this.b, this.half, this.mid, this.bend, this.ldr, this.out]) l.dispose(); for (const m of [this.crease, this.smooth, this.soft, this.fill, this.join, this.down, this.up, this.last, this.edge, this.large]) m.dispose(); this.quad.geometry.dispose() }
}
