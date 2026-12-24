// Molten steel: the stream from the ladle with its torn strands, splash, sparks and smoke, and a material for pools, runners and the furnace inside.
import * as THREE from 'three'
import L from './layout.json'
import D from './hammer.json'
import { U, AIR, LIT } from './shade.js'
import { noiseTexture, puffTexture, PUFFS, DICE, SIX, TINT } from './air_puff.js'

const P = L.pour, M = L.moulds, V0 = 1.05, G = 9.81, RAD = Math.PI / 180
// the spout of the ladle as tools/stage/ladle.py builds it: it looks a little toward the camera (FACE) and slopes down to the lip (DIP). The steel runs in it for BACK metres, bends over the lip and falls H metres
const FACE = (L.ladle.face ?? 27) * RAD, DIP = (L.ladle.tilt + 6) * RAD - Math.atan2(.33, .63), BACK = .52, RISE = .022, H = P.lip[1] + RISE - P.hit[1] + .02
// the hot bar under the hammer: its middle, and the way along it (tools/stage/hammer.py)
const BAR = [L.hammer.at[0], L.hammer.at[1] + D.die + D.billet / 2, L.hammer.at[2]], LIE = (L.hammer.yaw + D.bar.turn) * RAD
const f = (x) => Number(x).toFixed(4), v3 = (a) => new THREE.Vector3(...a)

// colour of glowing steel, linear, far brighter than white when hot. 0 cold, .25 dark red, .5 orange, .75 yellow, 1 yellow-white, 1.2 white
export function hotColour(t, out = new THREE.Vector3()) { t = Math.max(t, 0); const r = 4.6 * t ** 2.4; return out.set(r, Math.min(2.2 * t ** 3.6 + 1.35 * t ** 9, r * .96), Math.min(.3 * t ** 5 + 1.75 * t ** 10, r * .90)) }
export const HOTCOLOUR = /* glsl */`
// a camera that comes close to white-hot steel closes its lens a little, so that the surface stays readable
float lens(vec3 p) { return mix(.60, 1., smoothstep(1., 12., distance(p, cameraPosition))); }
const float SHINE = .41;                  // the stream and the splash: white in the core, but without a big glow around them
vec3 hotColour(float t) { t = max(t, 0.); float r = 4.6 * pow(t, 2.4), h = pow(t, 9.); return vec3(r, min(2.2 * pow(t, 3.6) + 1.35 * h, r * .96), min(.3 * pow(t, 5.) + 1.75 * h * t, r * .90)); }
`

// where the steel is: d = metres along the stream from the lip (less than 0: still in the spout), born = the moment this bit of steel passed the lip
const PATH = /* glsl */`
uniform float uT, uShut; uniform vec2 uRes; uniform sampler2D tNoise;
const float G = ${f(G)}, V0 = ${f(V0)}, H = ${f(H)}, BACK = ${f(BACK)}; const vec3 LIP = vec3(${P.lip.map(f)}), HIT = vec3(${P.hit.map(f)}), FLOW = vec3(${[Math.cos(FACE), 0, Math.sin(FACE)].map(f)}), ACROSS = vec3(${[-Math.sin(FACE), 0, Math.cos(FACE)].map(f)});
vec3 unit(vec3 v) { return v / max(length(v), 1e-6); }
float fallTime(float d) { return d < 0. ? d / V0 : (sqrt(V0 * V0 + 2. * G * d) - V0) / G; }
float fallWay(float t) { return t < 0. ? V0 * t : V0 * t + .5 * G * t * t; }
float round_(float x) { return x > .6 ? x : .045 * log(1. + exp(max(x / .045, -40.))); }
vec3 path(float d, float born) {
  float k = smoothstep(.15, 2.7, d), a = round_(-d), b = round_(d);
  vec2 sway = vec2(sin(born * 3.7) + .7 * sin(born * 8.9 + 1.), sin(born * 3.1 + 2.) + .7 * sin(born * 7.7)) * .017 * k;
  return LIP + FLOW * (-${f(Math.cos(DIP))} * a) + vec3(sway.x, ${f(RISE)} + ${f(Math.sin(DIP))} * a - b, sway.y);
}
float girth(float d) { return mix(.116, .076, smoothstep(.1, 1.6, d)); }
float burst(float t) { float a = .5 + .5 * sin(t * 2.3 + 2. * sin(t * .83)), b = .5 + .5 * sin(t * 6.1 + 1.7 * sin(t * 2.7)); return .46 + .54 * a * (.35 + .65 * b); }
float pixel(float depth) { return depth * 2. / (projectionMatrix[1][1] * uRes.y); }          // size of one picture point, in metres, at this distance
`
// the same bursts in plain numbers, so that light and sparks belong together
const burst = (t) => { const a = .5 + .5 * Math.sin(t * 2.3 + 2 * Math.sin(t * .83)), b = .5 + .5 * Math.sin(t * 6.1 + 1.7 * Math.sin(t * 2.7)); return .46 + .54 * a * (.35 + .65 * b) }

// the stream is one thick body and two ropes that leave it below the lip, wind around it, swell, thin out and tear off in pieces
const BODY_V = /* glsl */`
${PATH} varying vec3 vP, vN; varying vec2 vQ; varying float vRope, vAxis;
vec3 skin(float u, float d) {
  float born = uT - fallTime(d), k = smoothstep(.0, 1.5, d), an = u * 6.28318, i = float(gl_InstanceID); vec3 c = path(d, born), t = unit(path(d + .012, born) - c), b = unit(cross(t, ACROSS));
  float n = textureLod(tNoise, vec2(u + i * .31, born * 1.05 + i * .43), 0.).r - .5, m = textureLod(tNoise, vec2(u * 2. + .3 + i * .17, born * 2.3), 0.).g - .5, w = textureLod(tNoise, vec2(.17 + i * .29, born * 1.15), 0.).r - .5;
  if (i < .5) {
    float wide = mix(mix(.150, .127, smoothstep(-.45, .05, d)), girth(d) * mix(1., .86, k), smoothstep(-.02, .45, d)), deep = mix(mix(.066, .090, smoothstep(-.12, .03, d)), girth(d) * mix(1., .76, k), smoothstep(-.02, .16, d));
    float s = 1.02 + n * mix(.10, .80, k) + m * mix(.06, .45, k * k) + w * .9 * k; s *= sqrt(smoothstep(-BACK - .002, -BACK + .10, d)); return c + (b * sin(an) * deep + ACROSS * cos(an) * wide) * max(s, .28 * step(-BACK + .02, d));
  }
  float go = smoothstep(.35, 2.1, d), turn = i * 2.7 + born * 1.3 + 4.2 * (textureLod(tNoise, vec2(.61, born * .55 + i * .37), 0.).g - .5), off = go * (.050 + .085 * textureLod(tNoise, vec2(i * .23, born * 1.15), 0.).r);
  float q = (i < 1.5 ? .054 : .042) * max(1.1 + 1.3 * w + n * .8 + m * .5, .3) * smoothstep(.10, .60, d); return c + ACROSS * (cos(turn) * off + cos(an) * q) + b * (sin(turn) * off + sin(an) * q);
}
void main() {
  float d = -BACK + pow(position.y, 1.15) * (H + BACK), u = position.x; vP = skin(u, d); vQ = vec2(u, d); vRope = float(gl_InstanceID); vAxis = -(viewMatrix * vec4(path(d, uT - fallTime(d)), 1.)).z;
  vN = unit(cross(skin(u, d + .02) - skin(u, max(d - .02, -BACK)), skin(u + .012, d) - skin(u - .012, d))); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}`
const BODY_F = /* glsl */`
${AIR} ${HOTCOLOUR} uniform float uT, uShut; uniform sampler2D tNoise; varying vec3 vP, vN; varying vec2 vQ; varying float vRope, vAxis;
// the skin of the stream falls with the steel. The faster it falls, the longer every fold would be drawn, like hair: so finer folds take over, octave by octave, and they keep their shape.
// The shutter of the camera is open for uShut seconds: so far the pattern runs down in one picture, that is how long it blurs. In slow motion it is sharp
float born, octave, fade; vec4 skin(float u, float du, float k) {
  k *= exp2(octave); vec2 x = vec2(dFdx(u) * du, dFdx(born) * k), y = vec2(dFdy(u) * du, dFdy(born) * k), p = vec2(u * du, born * k), two = vec2(1., 2.); y.y = (y.y < 0. ? -1. : 1.) * (abs(y.y) + uShut * k);
  return mix(textureGrad(tNoise, p + octave * .37, x, y), textureGrad(tNoise, p * two + (octave + 1.) * .37, x * two, y * two), fade);
}
void main() {
  vec3 v = normalize(cameraPosition - vP), n = vN / max(length(vN), 1e-4); float d = vQ.y, i = floor(vRope + .5), u = vQ.x + i * .31, k = smoothstep(.1, 2.2, d), o = d < 0. ? 0. : .5 * log2(1. + ${f(2 * G / V0 / V0)} * d); octave = floor(o); fade = smoothstep(.2, .8, o - octave);
  born = uT - (d < 0. ? d / ${f(V0)} : (sqrt(${f(V0 * V0)} + ${f(2 * G)} * max(d, 0.)) - ${f(V0)}) / ${f(G)}) + i * .43;
  vec4 a = skin(u, 2., .62), b = skin(u + .07, 3., 1.15), c = skin(u + .23, 3., .50);
  float nv = clamp(abs(dot(n, v)) + (a.r - .5) * .30 + (b.g - .5) * .16, 0., 1.);
  float fold = smoothstep(.15, .65, a.r) * .6 + smoothstep(.2, .75, b.g) * .4, scum = smoothstep(.50, .74, c.r * .60 + b.r * .40), rim = pow(1. - nv, 2.), free = i < .5 ? 1. : smoothstep(.8, 2.2, d);          // free: a rope that still lies on the body has no rim of its own
  float t = 1.15 - .36 * rim * free - .24 * scum * (1. - .4 * nv) - .15 * (1. - fold) + .07 * smoothstep(.55, .95, a.a) - .03 * smoothstep(.35, .0, d) - .06 * min(i, 1.) * free;
  float soft = mix(.90, mix(.10, .62, k * clamp(uShut / .028, 0., 1.)), free), alpha = smoothstep(.0, soft, nv + (b.r - .5) * .22 * k); if (alpha < .02) discard;       // what flies fast has a soft edge
  t = max(t - .16 * k * (1. - alpha) * free, .74);
  // body and ropes write one smooth depth, that of the middle of the stream: the picture chain darkens every step in it as a crease. The ropes lie a hair in front
  gl_FragDepth = clamp(1. - (1. - gl_FragCoord.z) / (gl_FragCoord.w * max(vAxis * (1. - .0007 * i), .05)), 0., 1.);
  gl_FragColor = vec4(air(hotColour(t) * uHot * SHINE * lens(vP), vP) * alpha, alpha);
}`

// strands that leave the stream, get longer as they fall and break into beads
const STRAND_V = /* glsl */`
${PATH} ${DICE} ${AIR} varying vec2 vUv; varying vec3 vP; varying float vHeat, vThin, vSeed;
vec3 strand(float t, vec4 a, vec4 b, float off) {
  float d = fallWay(t), born = uT - t, out_ = max(t - off, 0.), an = a.y * 6.28318 + out_ * (b.w - .5) * 5.; vec3 c = path(d, born);
  float r = girth(d) * mix(.75, 1.02, b.x) + (.05 + .75 * b.x * b.x * b.x) * out_ + (textureLod(tNoise, vec2(a.w, born * 1.7), 0.).r - .5) * .16 * out_;
  return c + vec3(cos(an), 0., sin(an)) * r;
}
void main() {
  uint id = uint(gl_InstanceID); vec4 s = dice(id, 1u); float len = mix(.012, .052, s.x * s.x), all = fallTime(H) + len, per = all * (1.02 + .25 * s.y), c = uT / per + s.z, n = floor(c), age = (c - n) * per;
  vec4 a = dice(id, uint(n) + 17u), b = dice(id + 5000u, uint(n) + 17u); float off = mix(.32, .60, a.z), y = position.y, t = clamp(age - len * (1. - y), .02, fallTime(H)), out_ = max(t - off, 0.);
  vec3 p = strand(t, a, b, off), q = strand(t + .006, a, b, off), e = unit(cross(q - p, cameraPosition - p));
  float wave = textureLod(tNoise, vec2(y * (.45 + .8 * a.x) + a.w, s.w), 0.).r, bead = mix(1., .35 + 1.15 * smoothstep(.25, .80, wave), smoothstep(.04, .28, out_)), w = mix(.0036, .0125, b.y * b.y) * bead * sqrt(smoothstep(0., .22, y) * smoothstep(1., .90, y)) * smoothstep(off - .03, off + .05, t) * step(age, all);
  float px = pixel(-(viewMatrix * vec4(p, 1.)).z), ww = max(w, px * step(.0004, w)); vThin = w / max(ww, 1e-5); p += e * position.x * ww;
  vUv = vec2(position.x, y); vP = p; vHeat = mix(1.02, .70, clamp(out_ * 2.6, 0., 1.)) + (b.z - .5) * .16; vSeed = a.x; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`
const STRAND_F = /* glsl */`
${AIR} ${HOTCOLOUR} varying vec2 vUv; varying vec3 vP; varying float vHeat, vThin, vSeed;
void main() { float x = max(1. - vUv.x * vUv.x, 0.); gl_FragColor = vec4(airAdd(hotColour(vHeat - .20 * (1. - x)) * uHot * lens(vP), vP) * SHINE * smoothstep(0., .45, x) * min(vThin * 1.3, 1.), 0.); }`

// sparks and drops: every one flies on its own arc, jumps on the mould or the floor and cools from white to dark red
const SPARK_V = /* glsl */`
${PATH} ${DICE} ${AIR} ${HOTCOLOUR} uniform float uSparks, uDrops; uniform vec3 uBlow; varying vec2 vUv; varying vec3 vCol; varying float vRound, vCap, vThick;
const float TOP = ${f(M.y + .03)}, DECK = .085, LOW = ${f(L.low + .02)}; const vec3 BAR = vec3(${BAR.map(f)}), ALONG = vec3(${[Math.cos(LIE), 0, -Math.sin(LIE)].map(f)}), BESIDE = vec3(${[Math.sin(LIE), 0, Math.cos(LIE)].map(f)});
// what a spark falls on: a mould, the deck of one of the two cars (tools/stage/ladle.py), or the floor of the pit
bool mould(vec3 p) { float x = 9.; ${M.x.map((x) => `x = min(x, abs(p.x - ${f(x)}));`).join(' ')} return x < ${f(M.size[0] / 2 + .05)} && abs(p.z - ${f(M.z)}) < ${f(M.size[1] / 2 + .05)}; }
bool car(vec3 p) { float z = p.z - ${f(M.z)}; return p.x > -.62 ? p.x < 3.91 && abs(z) < .75 : p.x > -3.61 && p.x < -.70 && z < .435 && z > -.97; }
void fly(vec3 p, vec3 v, float k, float t, out vec3 q, out vec3 w) { float e = exp(-k * t); vec3 a = v + vec3(0., G / k, 0.); q = p + a * (1. - e) / k - vec3(0., G * t / k, 0.); w = a * e - vec3(0., G / k, 0.); }
float land(vec3 p, vec3 v, float k, float y) {
  if (p.y <= y) return 0.; float t = (v.y + sqrt(max(v.y * v.y + 2. * G * (p.y - y), 0.))) / G;
  for (int i = 0; i < 3; i++) { float e = exp(-k * t), a = v.y + G / k; t = max(t - (p.y + a * (1. - e) / k - G * t / k - y) / min(a * e - G / k, -.3), 0.); } return t;
}
// place after t seconds: the first flight, for a good half one uneven jump from what it hits, then the end. late: 0 in the first flight, 0..1 in the jump, 1 dead
vec3 arc(vec3 p, vec3 v, float k, float t, vec4 r, out vec3 w, out float late) {
  vec3 q; late = 0.; float h = land(p, v, k, TOP); fly(p, v, k, h, q, w); bool top = p.y > TOP - .01 && mould(q);
  if (!top) { h = land(p, v, k, DECK); fly(p, v, k, h, q, w); if (p.y < DECK || !car(q)) { h = land(p, v, k, LOW); fly(p, v, k, h, q, w); } }
  if (t <= h) { fly(p, v, k, t, q, w); return q; }
  if (r.w < .42 || (top && max(abs(q.x - HIT.x), abs(q.z - HIT.z)) < .40)) { late = 1.; return q; }          // it bursts where it lands, or falls into the pool
  v = vec3(w.x * (.30 + .5 * r.y) + (r.z - .5) * 1.3, clamp(abs(w.y) * (.16 + .42 * r.x), .40, 2.7), w.z * (.30 + .5 * r.z) + (r.x - .5) * 1.3);
  float whole = 1.9 * v.y / G; t = min(t - h, whole); late = t / whole; p = q + vec3(0., .004, 0.); fly(p, v, k, t, q, w); return q;
}
void main() {
  uint id = uint(gl_InstanceID); float fi = float(gl_InstanceID), y = position.y; vec3 p, w; float late, l2, heat, wide, age, life, open, show = 1., dim = 1.; vRound = 0.;       // y: 0 the end of the trail, 1 its head. open: how long the trail is, in seconds
  if (fi < uSparks) {
    uint fam = id / 6u, piece = id - fam * 6u; bool split = dice(fam, 3u).w < .42; uint key = split ? fam + 90000u : id;
    vec4 s = dice(key, 1u); life = mix(.35, 1.75, s.x * s.x); float per = life + .06 + .2 * s.y, c = uT / per + s.z, n = floor(c); age = (c - n) * per;
    vec4 a = dice(key, uint(n) + 21u), b = dice(key + 300000u, uint(n) + 21u), r = dice(key + 600000u, uint(n) + 21u), m = dice(id + 700000u, uint(n) + 21u); show = step(a.w, burst(uT - age) * 1.1) * step(age, life);
    float el = mix(.22, 1.50, pow(a.y, .8)), sp = mix(1.1, 8.0, pow(a.z, 2.1)), k = mix(.30, 1.6, b.x * b.x), an = a.x * 6.28318;
    vec3 p0 = HIT + vec3(cos(an) * .13 * b.y, .05, sin(an) * .13 * b.y), v0 = vec3(cos(an) * cos(el), sin(el), sin(an) * cos(el)) * sp;
    if (b.w < .07) { float t0 = .5 * b.z; p0 = path(fallWay(t0), uT - age) + vec3(cos(an), 0., sin(an)) * .09; v0 = vec3(cos(an) * (.5 + 1.6 * a.z), -(V0 + G * t0) * .75 + 1.2 * a.y, sin(an) * (.5 + 1.6 * a.z)); }
    float cut = split ? life * (.35 + .3 * b.z) : 9.; open = min(uShut * mix(.8, 5.2, m.x * m.x), uShut * 11. / (sp + .6));                 // slow ones leave a longer trail, so that one sees its bow
    if (split && piece > 0u) {                                                              // it bursts: two to five thin pieces, one after the other, every one with its own way, speed, length and brightness. Alike they would look like an arrow
      vec3 pc, wc; pc = arc(p0, v0, k, cut, r, wc, l2); vec4 q = dice(id, uint(n) + 55u), z = dice(id, uint(n) + 77u); vec3 v1 = wc * (.35 + .4 * z.x) + unit(q.xyz - .5 + vec3(0., .12, 0.)) * mix(.5, 5.2, z.y * z.y);
      float own = mix(.05, .30, q.w * q.w), t = age - cut - .05 * z.z; show *= step(l2, .99) * step(0., t) * step(t, own) * step(z.w, .72); open = uShut * mix(.5, 2.4, m.x); p = arc(pc, v1, 3.5, max(t - open * (1. - y), 0.), m, w, late); heat = mix(1.04, .40, clamp(t / own, 0., 1.)); wide = .0006; dim = mix(.18, 1., m.z * m.z);
    } else { show *= step(age, cut + open); p = arc(p0, v0, k, clamp(age - open * (1. - y), 0., cut), r, w, late); heat = mix(1.20, .27, pow(clamp(age / life, 0., 1.), .85)); wide = mix(.0009, .0040, m.y * m.y * m.y * m.y); }
    heat *= .93 + .14 * dice(id, uint(age * 60.) + uint(n) * 100u).x;
  } else if (fi >= uSparks + uDrops) {                                                      // scale that the hammer knocks off the hot bar: a flat fan of burning flakes to both sides, the air soon stops them. uBlow: seconds since the blow, its strength, its number
    uint no = uint(uBlow.z) + 21u; vec4 a = dice(id, no), b = dice(id + 300000u, no), r = dice(id + 600000u, no); life = mix(.22, 1.30, b.w * b.w); age = uBlow.x - .06 * r.x * r.x; show = step(0., age) * step(age, life) * step(a.w, uBlow.y);
    float s = a.x * 2. - 1., side = b.x < .75 ? 1. : -1., sp = mix(.8, 8.5, pow(a.z, 1.4)); vec3 p0 = BAR + ALONG * s * ${f(D.bar.half)} + BESIDE * side * .10 + vec3(0., b.y < .6 ? .11 : -.11, 0.), v0 = unit(BESIDE * side + ALONG * (s * .9 + .8 * (b.z - .5)) + vec3(0., mix(-.10, .55, a.y * a.y), 0.)) * sp;
    open = uShut * mix(.7, 1.9, r.z); p = arc(p0, v0, mix(.7, 3.2, b.z * b.z), max(age - open * (1. - y), 0.), r, w, late); heat = mix(1.14, .40, max(age, 0.) / life); wide = mix(.0014, .0052, r.y * r.y * r.y * r.y);
  } else {                                                                                  // heavy drops: thrown up by the splash, or shed by the stream
    bool shed = fi - uSparks < uDrops * .5; vec4 s = dice(id, 1u); life = shed ? .7 : mix(.25, .75, s.x); float per = life * (1.05 + .5 * s.y), c = uT / per + s.z, n = floor(c); age = (c - n) * per; vec4 a = dice(id, uint(n) + 21u), b = dice(id + 300000u, uint(n) + 21u), r = dice(id + 600000u, uint(n) + 21u); float an = a.x * 6.28318;
    vec3 p0, v0; if (shed) { float t0 = .08 + .42 * a.y; p0 = path(fallWay(t0), uT - age) + vec3(cos(an), 0., sin(an)) * girth(fallWay(t0)) * .9; float o = .10 + .75 * a.z * a.z * a.z; v0 = vec3(cos(an) * o, -(V0 + G * t0) * (.9 + .1 * b.x), sin(an) * o); }
    else { float el = mix(.75, 1.45, a.y), sp = mix(1.0, 3.1, a.z * a.z); p0 = HIT + vec3(cos(an), .15, sin(an)) * (.10 + .07 * b.x); v0 = vec3(cos(an) * cos(el), sin(el), sin(an) * cos(el)) * sp; }
    open = uShut * .7; show = step(age, life) * (shed ? 1. : step(b.w, burst(uT - age) + .2)); p = arc(p0, v0, .12, max(age - open * (1. - y), 0.), r, w, late); heat = mix(1.08, .72, age / life); wide = mix(.0032, .0105, b.y * b.y * b.y); vRound = 1.;
  }
  // p already lies on the flown path, at the tail for y = 0 and at the head for y = 1: that is the length of the trail. Along it only half a width is added at both ends
  heat *= 1. - .22 * late; vec3 A = (viewMatrix * vec4(p, 1.)).xyz, d = mat3(viewMatrix) * w; float l = length(d); d = l > 1e-4 ? d / l : vec3(0., 1., 0.); l *= open;
  float px = pixel(-A.z), ww = max(wide * 1.25, px); vThick = clamp(wide * 1.25 / px - 1., 0., 1.); vec3 e = normalize(cross(d, A) + vec3(1e-6, 0., 0.)), q = A + d * ww * (y * 2. - 1.) + e * position.x * ww;
  if (show < .5) q = vec3(0., 0., 1e3); vUv = vec2(position.x, y); vCap = 1. + l / (2. * ww); vRound *= ww * 2. / (l + 2. * ww);
  vCol = airAdd(hotColour(heat) * dim * uHot * sqrt(lens(p)) * (.34 + .66 * min(wide * 1.5 / px, 1.)) * mix(1.35, 1., vRound) * smoothstep(1., .72, late) * smoothstep(.25, 1.2, -A.z), p); gl_Position = projectionMatrix * vec4(q, 1.);
}`
const SPARK_F = /* glsl */`
varying vec2 vUv; varying vec3 vCol; varying float vRound, vCap, vThick;
void main() { float y = max(abs(vUv.y * 2. - 1.) * vCap - vCap + 1., 0.), r = sqrt(vUv.x * vUv.x + y * y), a = mix(max(1. - r, 0.), smoothstep(1., .35, r), vThick) * mix(smoothstep(-.1, .55, vUv.y), 1., vRound); gl_FragColor = vec4(vCol * a, a * .3); }`

// the boiling place where the stream lands: a crown of thrown steel and waves that run outward
const SPLASH_V = /* glsl */`
${PATH} varying vec3 vP, vN; varying vec2 vQ; varying float vUp;
float rise(float u, float r) {
  float c1 = textureLod(tNoise, vec2(u * 2., uT * .55), 0.).r, c2 = textureLod(tNoise, vec2(u * 5. + .4, uT * 1.1), 0.).a, c3 = textureLod(tNoise, vec2(u * 3., r * 1.6 - uT * 1.25), 0.).g, rc = .125 + .07 * c1, w = (r - rc) / (.034 + .03 * c1), b = burst(uT);
  return (.018 + .105 * c1 * c1 * (.25 + 1.5 * c2) * (.55 + .6 * b)) * exp(-w * w) + (c3 - .42) * .095 * exp(-r * 4.5) + .012 * sin(r * 46. - uT * 25. + c1 * 7.) * exp(-r * 6.);
}
vec3 at(float u, float r) { float h = rise(u, r), lean = .75 * h; return HIT + vec3(cos(u * 6.28318) * (r + lean), .012 + h, sin(u * 6.28318) * (r + lean)); }
void main() {
  float u = position.x, r = .02 + .47 * pow(position.y, 1.25); vP = at(u, r); vQ = vec2(u, r); vUp = rise(u, r);
  vN = unit(cross(at(u, r + .012) - vP, at(u + .008, r) - vP)); if (vN.y < 0.) vN = -vN; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}`
const SPLASH_F = /* glsl */`
${AIR} ${HOTCOLOUR} uniform float uT; uniform sampler2D tNoise; varying vec3 vP, vN; varying vec2 vQ; varying float vUp;
void main() {
  vec3 v = normalize(cameraPosition - vP), n = vN / max(length(vN), 1e-4); float r = vQ.y; vec4 a = texture2D(tNoise, vec2(vQ.x * 3., r * 1.9 - uT * 1.15)), b = texture2D(tNoise, vP.xz * 1.7 + vec2(uT * .11, -uT * .07));
  float up = smoothstep(.015, .09, vUp), skin = smoothstep(.46, .74, a.r * .6 + b.g * .5) * smoothstep(.10, .30, r), t = 1.13 - .30 * smoothstep(.06, .46, r) - .30 * skin + .10 * smoothstep(.5, 1., a.a) - .30 * up * (1. - a.g) - .18 * (1. - smoothstep(.2, .7, a.g));
  float alpha = smoothstep(.47, .30, r + (b.r - .5) * .20) * (1. - up * smoothstep(.45, .75, a.r * .5 + b.r * .5 + up * .12)); if (alpha < .02) discard; gl_FragColor = vec4(air(hotColour(t) * uHot * SHINE * 1.15 * lens(vP), vP) * alpha, alpha);
}`

// smoke that rolls up around the stream: grey, warm only where it stands right at the steel
const SMOKE_V = /* glsl */`
${PATH} ${DICE} ${AIR} ${TINT} uniform vec3 uSkyCol; varying vec2 vUv, vOwn; varying vec3 vL, vWarm, vCold; varying float vA, vAge;
void main() {
  uint id = uint(gl_InstanceID); vec4 s = dice(id, 9u); float life = 3.0 + 2.4 * s.x, c = uT / life + s.y, n = floor(c), k = c - n, age = k * life; vec4 a = dice(id, uint(n) + 3u), b = dice(id + 700u, uint(n) + 3u); float an = a.x * 6.28318;
  vec3 p = HIT + vec3(cos(an), 0., sin(an)) * (.16 + .34 * a.y) + vec3(.09 * age, .10 + .35 * (1. - exp(-age * 2.)) + (.92 - .055 * age) * age * (.7 + .5 * a.z), -.03 * age); p.xz += vec2(sin(uT * .9 + a.w * 20. + p.y * 1.4), cos(uT * .7 + a.w * 9. + p.y)) * .12 * k;
  vec2 size = vec2(mix(.16, .80, pow(k, .7)) * (b.w > .5 ? 1. : -1.), mix(.30, 1.25, pow(k, .8))) * (.75 + .5 * b.x); float ro = (a.w - .5) * mix(.3, 1.5, k) + (b.y - .5) * age * .2, cs = cos(ro), sn = sin(ro); vec3 A = (viewMatrix * vec4(p, 1.)).xyz; vec2 q = position.xy * size; A.xy += mat2(cs, sn, -sn, cs) * q;
  vec3 near = vec3(path(1., uT).x, clamp(p.y, HIT.y, LIP.y), HIT.z), l = (viewMatrix * vec4(near - p, 0.)).xyz; float dist = length(l) + .10; l /= dist; vL = vec3(mat2(cs, -sn, sn, cs) * l.xy, l.z);
  float t = haze(p), glow = 1. / (dist * dist * 2.2 + .16 + dist * .8); vWarm = heatTint(dist - .15) * .034 * uPourCol.r * uHot * glow * t; vCold = cool(uSkyCol) * uCool * .16 * t + airLight(p, t) * .6;
  float pick = floor(b.z * ${f(PUFFS[0] * PUFFS[1])}); vOwn = position.xy * .5 + .5; vUv = (vec2(mod(pick, ${f(PUFFS[0])}), floor(pick / ${f(PUFFS[0])})) + vOwn) / vec2(${PUFFS.map(f)}); vAge = k; vA = smoothstep(0., .12, k) * smoothstep(1., .45, k) * (.55 + .45 * burst(uT - age)); gl_Position = projectionMatrix * vec4(A, 1.);
}`
const SMOKE_F = /* glsl */`
${AIR} ${SIX} uniform sampler2D tPuff, tNoise; uniform float uT; varying vec2 vUv, vOwn; varying vec3 vL, vWarm, vCold; varying float vA, vAge;
void main() {
  vec2 w = (texture2D(tNoise, vOwn * .55 + vec2(vAge * .35, -vAge * .5) + vA).rg - .5) * .16; vec4 m = texture2D(tPuff, vUv + w * smoothstep(1., .55, length(vOwn - .5) * 2.) * vec2(${f(1 / PUFFS[0])}, ${f(1 / PUFFS[1])}), 1.6); float torn = texture2D(tNoise, vOwn * 1.2 - vec2(.3 * vA, vAge * .9)).g;
  float e = .02 + vAge * .30, a = smoothstep(e, e + 1.25, m.a * (.30 + 1.45 * torn)) * vA * .34; if (a < .003) discard; gl_FragColor = vec4(mood(vWarm * (.30 + .60 * six(m, vL)) + vCold * (.5 + .5 * m.b)) * a, a);
}`

// slag that swims on steel: plates with relief, glowing cracks, liquid between them. Set heat (0..1.2) before you call steel()
const SLAG = /* glsl */`uniform sampler2D tNoise; uniform float uCrust, uScale; float heat, thin = 0.;          // thin 0..1: how far the skin gets thin toward its edge and lets the glow through, instead of ending in a line
// runs that hang down a side: the pattern is drawn out by the fall
const vec2 LONG = vec2(1.25, .55);
vec4 pick(vec2 p, float k, vec2 dx, vec2 dy) { return textureGrad(tNoise, p, dx * k, dy * k); }
// how high the skin stands: it swells slowly toward the middle of a plate
float swell(vec2 q, float cold, float steep, vec2 dx, vec2 dy) {
  vec4 a = pick(q * .17, .17, dx, dy), b = pick(q * .52 + .31, .52, dx, dy), c = pick(q * 1.9 + vec2(uTime * .013, 0.), 1.9, dx, dy);
  float isle = mix(a.r * .56 + b.g * .26 + c.r * .18, a.r * .16 + b.g * .32 + c.r * .52, steep) - .80 + cold, plate = min(a.b * 1.3, b.b * 1.35 + .30 * (1. - smoothstep(0., .35, isle)));
  return smoothstep(-.02, .20, isle) * smoothstep(-.02, .38, plate) * (.62 + .30 * smoothstep(.0, .6, plate) + .22 * c.g);
}
// heat (x), height of the skin (y) and its slope along the picture (z, w) at a place of one flat side
vec4 steel(vec2 p, vec2 run, vec2 dx, vec2 dy, float steep) {
  float t = uTime; p = (p - run * t) * uScale * 1.65; dx *= uScale * 1.65; dy *= uScale * 1.65; vec2 w = pick(p * .09 + vec2(t * .0050, -t * .0036), .09, dx, dy).rg - .5, w2 = pick(p * .37 - vec2(t * .009, t * .006), .37, dx, dy).gr - .5, q = p + w * .95 + w2 * .10;
  vec4 a = pick(q * .17, .17, dx, dy), b = pick(q * .52 + .31, .52, dx, dy), c = pick(q * 1.9 + vec2(t * .013, 0.), 1.9, dx, dy), e = pick(q * 6.1, 6.1, dx, dy);
  float cold = clamp(1.05 - heat, 0., 1.) * .85 + uCrust * .42 - .24 + .09 * steep * smoothstep(1.02, .80, heat), isle = mix(a.r * .56 + b.g * .26 + c.r * .12 + e.r * .06, a.r * .16 + b.g * .32 + c.r * .36 + e.r * .16, steep);       // cold: how much of it is skin, a thin run on a side has more
  float soft = min((length(dx) + length(dy)) * 1.6, .25), cover = smoothstep(.80 - cold - soft - .05 * thin, .845 - cold + soft + .15 * thin, isle), plate = min(a.b * 1.3, b.b * 1.35 + .30 * (1. - smoothstep(0., .35, isle - .80 + cold))), seam = smoothstep(.03 - soft * .6 - .06 * thin, .15 + soft + .16 * thin, plate + (c.r - .5) * .10), dark = cover * seam;
  float broad = a.g * .6 + b.r * .4, film = smoothstep(.40, .66, b.r * .55 + c.g * .45) * (1.25 - heat), liquid = heat * (.93 + mix(.60, .24, smoothstep(.75, 1., heat)) * (broad - .5) - .20 * film + .10 * smoothstep(.35, .0, abs(broad - .5) * 5.) * (c.a - .3) + .05 * smoothstep(.55, .72, isle + cold - .08));                      // smooth, a little brighter where it wells up
  float shell = heat * mix(mix(.62, .80, thin), mix(mix(.24, .46, smoothstep(.45, 1., heat)), .56, thin), smoothstep(.0, mix(.20, .34, thin), isle - .80 + cold) * smoothstep(.02, .5, plate)) * (.84 + .32 * c.r), lip = cover * (1. - seam) * .05; vec3 h = vec3(0.);
  if (isle - .80 + cold > -.08) { float far = max(1., .006 / max(length(dx), 1e-6)), h0 = swell(q, cold, steep, dx, dy); h = vec3(h0, (swell(q + dx * far, cold, steep, dx, dy) - h0) / far, (swell(q + dy * far, cold, steep, dx, dy) - h0) / far); }
  return vec4(mix(liquid, shell, dark) + lip * heat, h);
}
// the light on the relief: normal n bent by the slope of the skin
vec3 bent(vec3 n, vec3 dx, vec3 dy, vec4 s) {
  vec3 r1 = cross(dy, n), r2 = cross(n, dx); float det = dot(dx, r1); vec3 g = (s.z * r1 + s.w * r2) * sign(det) * .030 / uScale; g *= min(1., abs(det) / max(length(g), 1e-12)); vec3 nn = abs(det) * n - g; return dot(nn, nn) > 1e-26 ? normalize(nn) : n;
}`

/* The steel in the ladle as one sees it through the mouth. A camera near the floor looks in at a flat angle: it sees the far wall and hardly any of the level steel.
   So this is a bowl inside the bricks: the bath leans a little toward the hall and runs to the lip, at the wall a skin of slag climbs up and ends in the bricks below the rim.
   Place and lean of the vessel are the numbers of tools/stage/ladle.py: x to the lip, y out of the mouth, z along the pins */
const TILT = (L.ladle.tilt + 6) * RAD, MOUTH = L.ladle.height, WALL = L.ladle.radius - .27, turned = (x, y, z) => { const a = x * Math.cos(TILT) + y * Math.sin(TILT); return [a * Math.cos(FACE) - z * Math.sin(FACE), y * Math.cos(TILT) - x * Math.sin(TILT), a * Math.sin(FACE) + z * Math.cos(FACE)] }
const end = turned(L.ladle.radius + .30, MOUTH + .06, 0), FOOT = [P.lip[0] - Math.cos(FACE) * .135 - end[0], P.lip[1] - .02 - end[1], P.lip[2] - Math.sin(FACE) * .135 - end[2]]
const VESSEL = `const vec3 FOOT = vec3(${FOOT.map(f)}), OX = vec3(${turned(1, 0, 0).map(f)}), OY = vec3(${turned(0, 1, 0).map(f)}), OZ = vec3(${turned(0, 0, 1).map(f)});`
const BATH_V = /* glsl */`
uniform float uT; varying vec3 vP, vN; varying vec2 vQ; varying float vUp; ${VESSEL} const float EDGE = ${f(WALL - .10)}, TOP = ${f(MOUTH + .05)};
float level(vec2 q) { return ${f(MOUTH - .215)} + (q.x - EDGE) * .20 - q.y * .16 * smoothstep(.0, .6, EDGE - q.x) + .010 * sin(q.x * 5. + uT * .9) * sin(q.y * 4.3 - uT * .7); }
void main() {
  float a = position.x * 6.2831853, r = EDGE * min(position.y / .60, 1.), k = max(position.y - .60, 0.) / .40; vec2 d = vec2(cos(a), sin(a)), q = d * r; float y = level(q), high = max(TOP - y, 0.), lip = smoothstep(.23, .13, abs(d.y)) * step(0., d.x);
  // the wall: a round foot, then up, and over the heads of the bricks. At the lip the steel runs on into the spout instead
  float c = min(k / .74, 1.), over = max(k - .74, 0.) / .26, up = high * c * c * (1.6 - .6 * c) - .09 * over * over * over, out_ = .31 * over - .022 * c; vec3 wall = vec3(d.x * (r + out_), y + up, d.y * (r + out_)), run = vec3(d.x * r + k * .32, y + k * .32 * .52, d.y * r);
  vec3 o = mix(wall, run, lip), n = normalize(mix(vec3(-.20, 1., .16), vec3(-d.x, .12, -d.y), smoothstep(.05, .55, k) * (1. - lip)));
  vP = FOOT + OX * o.x + OY * o.y + OZ * o.z; vN = OX * n.x + OY * n.y + OZ * n.z; vUp = up * (1. - lip); vQ = d * (r + mix(up + out_, k * .32, lip)); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}`
const BATH_F = /* glsl */`
${AIR} ${LIT} ${HOTCOLOUR} ${SLAG} varying vec3 vP, vN; varying vec2 vQ; varying float vUp;
void main() {
  vec3 n = vN / max(length(vN), 1e-4), v = normalize(cameraPosition - vP); if (dot(n, v) < 0.) n = -n; float back = clamp((${f(WALL - .10)} - vQ.x) / ${f(2 * WALL)}, 0., 1.), t = uTime, wet = 1. - smoothstep(.0, .035, vUp);
  // the river to the lip is white, it wanders, comes from the far side and gets wide and dull toward the back
  vec2 way = texture2D(tNoise, vec2(vQ.x * .21 + t * .006, vQ.y * .16 - t * .004)).rg - .5; float wide = mix(.15, .46, smoothstep(.0, .75, back)), off = (vQ.y + .42 * smoothstep(.04, .55, back) + way.x * .8 * smoothstep(.04, .4, back)) / wide, hot = exp(-off * off);
  // rafts of slag drift with the steel, break up and melt before the lip. The skin on the wall stays where it is and is cold near the rim
  vec2 run = vec2(.060, .012), ease = run * .6 * sin(t * .7), at = vQ - run * t - ease; float raft = texture2D(tNoise, at * vec2(.34, .47) + way * .10 + .13).g * .62 + texture2D(tNoise, at * vec2(.9, 1.3) + .57).r * .38; raft = smoothstep(.47, .68, raft + .13 * (1. - hot) - .30 * smoothstep(.36, .04, back));
  float bath = mix(.86, 1.17, hot) - .10 * smoothstep(.35, .95, back + way.y * .6) - .42 * raft, foot = vUp + way.y * .10 + (texture2D(tNoise, vQ * .62 + .3).g - .43) * .20, wall = mix(.92, .36, smoothstep(-.03, .26, foot)) - .06 * back - .16 * smoothstep(1.00, 1.16, length(vQ) - max(vUp, 0.)); heat = mix(wall, bath, wet);
  // a hand above the melt the slag on the wall ends, there one sees the glowing bricks. The melt itself and the first 4 cm of the wall stay closed. The lamps and the pour hang outside: what lights the wall is the bath below it
  float edge = smoothstep(.19, .13, min(foot, vUp * 3.));
  // between both the moving skin fades into the still one. One speed that changes from place to place would tear the pattern apart with time
  vec4 s = vec4(0.); vec2 dx = dFdx(vQ), dy = dFdy(vQ); thin = 1.; if (wet > 0.) s += wet * steel(vQ - ease, run, dx, dy, 0.); thin = .35; if (wet < 1.) s += (1. - wet) * steel(vQ, vec2(0.), dx, dy, 0.); s.zw *= .5;
  vec3 c = hotColour(s.x) * uHot * SHINE * lens(vP) + (lit(vP, bent(n, dFdx(vP), dFdy(vP), s), v, vec3(.056, .053, .050), .78, .10, 1.) * mix(.14, 1., wet) + mix(vec3(.105, .034, .009) * exp(-max(vUp, 0.) * 2.4), vec3(.030, .013, .005), wet) * s.y * uHot) * min(s.y * 1.6, 1.); if (edge < .02) discard; gl_FragColor = vec4(air(c, vP) * edge, edge);
}`

const OVER = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }
// a strip with n steps along y (0..1), x from -1 to 1
function strip(n) { const g = new THREE.InstancedBufferGeometry(), p = [], ix = []; for (let i = 0; i <= n; i++) { p.push(-1, i / n, 0, 1, i / n, 0); if (i < n) { const o = i * 2; ix.push(o, o + 1, o + 2, o + 1, o + 3, o + 2) } } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); return g }
// a grid a x b over 0..1
function grid(a, b) { const g = new THREE.BufferGeometry(), p = [], ix = []; for (let j = 0; j <= b; j++) for (let i = 0; i <= a; i++) { p.push(i / a, j / b, 0); if (i < a && j < b) { const o = j * (a + 1) + i; ix.push(o, o + 1, o + a + 1, o + 1, o + a + 2, o + a + 1) } } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); return g }

export function createPour({ quality = 'high' } = {}) {
  const low = quality === 'low', group = new THREE.Group(), port = new THREE.Vector4(), N = low ? { sparks: 1080, drops: 90, scale: 110, strands: 30, smoke: 7 } : { sparks: 2250, drops: 200, scale: 300, strands: 64, smoke: 15 }; group.name = 'pour'
  const own = { uT: { value: 40 }, uShut: { value: .028 }, uRes: { value: new THREE.Vector2(1920, 1080) }, tNoise: { value: noiseTexture() }, tPuff: { value: null }, uSparks: { value: N.sparks }, uDrops: { value: N.drops }, uBlow: { value: new THREE.Vector3(99, 0, 0) }, uCrust: { value: .60 }, uScale: { value: 1.1 } }, uniforms = { ...U, ...own }; puffTexture().then((t) => { own.tPuff.value = t })
  const add = (name, geometry, vertexShader, fragmentShader, order, more) => { const m = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, side: THREE.DoubleSide, ...OVER, ...more })); m.name = name; m.frustumCulled = false; m.renderOrder = order; m.onBeforeRender = (gl) => { gl.getCurrentViewport(port); own.uRes.value.set(port.z, port.w) }; group.add(m); return m }
  const many = (g, n) => { g.instanceCount = n; return g }
  add('pour_bath', grid(low ? 32 : 48, low ? 14 : 22), BATH_V, BATH_F, 0, { depthWrite: true })
  add('pour_smoke', many(new THREE.InstancedBufferGeometry().copy(new THREE.CircleGeometry(1.06, 8)), N.smoke), SMOKE_V, SMOKE_F, 19).layers.set(3)
  add('pour_splash', grid(54, 20), SPLASH_V, SPLASH_F, 20, { depthWrite: true })
  add('pour_steel', many(new THREE.InstancedBufferGeometry().copy(grid(low ? 14 : 18, low ? 56 : 72)), 3), BODY_V, BODY_F, 21, { depthWrite: true, side: THREE.FrontSide })
  add('pour_strands', many(strip(16), N.strands), STRAND_V, STRAND_F, 22)
  add('pour_sparks', many(strip(2), N.sparks + N.drops + N.scale), SPARK_V, SPARK_F, 25)
  let speed = 1; const blow = own.uBlow.value
  const out = {
    group, flicker: 1,
    // the hammer comes down on the hot bar
    strike(power = 1) { blow.set(0, power, (blow.z + 1) % 4096) },
    update(dt, real = dt) {
      own.uT.value += dt; blow.x = Math.min(blow.x + dt, 99); const t = own.uT.value, now = real > 0 ? Math.min(dt / real, 1) : 1; speed += (now - speed) * (1 - Math.exp(-real * 5)); own.uShut.value = .028 * (.15 + .85 * speed)
      const slow = Math.sin(t * 1.9) * .5 + Math.sin(t * 3.3 + 1.2) * .3, fast = Math.sin(t * 11.3 + Math.sin(t * 3.1) * 2) * .5 + Math.sin(t * 17.9 + 2) * .3 + Math.sin(t * 29.3) * .2
      out.flicker = Math.min(1.15, Math.max(.85, 1 + (burst(t) - .63) * .20 + slow * .035 + fast * .028))
    },
    dispose() { group.removeFromParent(); for (const m of group.children) { m.geometry.dispose(); m.material.dispose() } },
  }
  return out
}

/* Liquid steel for any surface: pools, runners, mould tops, the inside of the furnace. It needs no UVs, the pattern hangs in the world.
   heat 0..1.2, flow: metres a second as [x, y, z] (runners) or 0 (a pool that only turns over slowly), crust 0..1: how much dark skin. Change it later with material.heat
   vertexHeat: the mesh carries its own heat in color.b (0..1 stands for 0..1.2), heat then turns all of it up and down. Where color.a is 1 it is a solid piece without slag */
export function moltenMaterial({ heat = 1, flow = 0, crust = .5, scale = 1, vertexHeat = false } = {}) {
  const uHeat = { value: heat }, m = new THREE.ShaderMaterial({
    uniforms: { ...U, tNoise: { value: noiseTexture() }, uHeat, uFlow: { value: Array.isArray(flow) ? v3(flow) : new THREE.Vector3(flow, 0, 0) }, uCrust: { value: crust }, uScale: { value: scale } }, defines: vertexHeat ? { VERTEX_HEAT: 1 } : {}, side: THREE.DoubleSide,
    vertexShader: /* glsl */`varying vec3 vP, vN;
      #ifdef VERTEX_HEAT
      attribute vec4 color; varying float vHeat, vSolid, vSoot;
      #endif
      void main() { vec4 p = vec4(position, 1.); vec3 n = normal;
      #ifdef VERTEX_HEAT
      vHeat = color.b * 1.2; vSolid = color.a; vSoot = color.r;
      #endif
      #ifdef USE_INSTANCING
      p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
      #endif
      p = modelMatrix * p; vP = p.xyz; vN = mat3(modelMatrix) * n; gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: /* glsl */`
${AIR} ${LIT} ${HOTCOLOUR} uniform float uHeat; uniform vec3 uFlow; varying vec3 vP, vN;
#ifdef VERTEX_HEAT
varying float vHeat, vSolid, vSoot; uniform vec3 uFireAt, uBlockCol; ${VESSEL}
#endif
${SLAG}
#ifdef VERTEX_HEAT
vec4 sides(vec3 p, float k, vec3 w, vec3 dx, vec3 dy) { p *= k; return pick(p.xz, k, dx.xz, dy.xz) * w.y + pick(p.zy + .37, k, dx.zy, dy.zy) * w.x + pick(p.xy + .71, k, dx.xy, dy.xy) * w.z; }
// frozen slag is rock that swelled up: round lumps that press against each other. p: place, counted in lumps. xyz: the way uphill, w: height 0..1, gap: how far it is to the crease between two lumps
vec3 toss(vec3 q) { q = fract(q * vec3(.1031, .1030, .0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yxx) * q.zyx); }
vec4 lumps(vec3 p, out float gap) {
  vec3 i = floor(p), f = p - i, near = vec3(0.); float a = 9., b = 9.;
  for (int k = 0; k < 27; k++) { vec3 o = vec3(k % 3, k / 3 % 3, k / 9) - 1., r = o + .5 + .8 * (toss(i + o) - .5) - f; float d = dot(r, r); if (d < a) { b = a; a = d; near = r; } else b = min(b, d); }
  gap = sqrt(b) - sqrt(a); return vec4(2. * near, 1. - a);
}
#endif
void main() {
  heat = uHeat;
  #ifdef VERTEX_HEAT
  float fire = clamp(vHeat, 0., 1.2);                                  // at the edge of a thin triangle the value runs on past its corners
  vec3 own = (vP - FOOT) * mat3(OX, OY, OZ); heat *= fire * (1. - .50 * smoothstep(.96, 1.10, own.x) * smoothstep(1.95, 1.75, own.x) * smoothstep(1.0, .7, abs(own.z)) * smoothstep(1.9, 2.2, own.y));      // crust on the iron lip is cold and dark
  #endif
  vec3 dx = dFdx(vP), dy = dFdy(vP), n = vN / max(length(vN), 1e-4), v = normalize(cameraPosition - vP); if (dot(n, v) < 0.) n = -n; vec3 w = abs(n) + 1e-4; w *= w * w * w; w /= w.x + w.y + w.z; vec4 s = vec4(0.);
  #ifdef VERTEX_HEAT
  if (vSolid > .5) {                                                   // color.a: a solid piece out of the furnace. It glows right through, less at its edges, its ends and on the cold die. Scale grows on it, thickest where it is coldest: there plate lies beside plate with glowing cracks between them, in the hot middle a few thin flakes glow themselves. Every blow of the hammer breaks some off (uBlockCol: 1.5 right after it, about 1 at rest)
    const float SIZE = 16.; float px = max(length(dx), length(dy)), gap, bare = smoothstep(1.12, 1.45, uBlockCol.r); vec4 a = sides(vP, 1.7, w, dx, dy), b = sides(vP + (a.rgb - .5) * .05, 6.3, w, dx, dy), c = sides(vP, 23., w, dx, dy);
    vec3 q = vP + (b.rga - .5) * .034 + (c.rga - .5) * .008; vec4 one = lumps(q * SIZE, gap); vec3 mid = q + one.xyz * .5 / SIZE, tilt = toss(floor(mid * 160.)) - .5; vec4 m = sides(mid, 1.9, w, dx, dy), k = sides(mid + .31, 5.3, w, dx, dy);
    float edge = clamp(vSoot, 0., 1.), cold = smoothstep(.95, .55, fire), much = m.g * .70 + k.r * .34 + .08 * tilt.x + .40 * cold + .10 * edge - .15 * bare - .08, wide = max(.10, px * SIZE * 1.3), plate = smoothstep(.525, .57, much) * smoothstep(0., wide, gap - .06 * c.r), film = smoothstep(.42, .72, b.r * .55 + c.g * .45);
    float t = fire * uHeat * (1. - .13 * edge * edge * edge * edge + .10 * (b.g - .5) - .09 * film + .05 * bare), rim = smoothstep(wide + .26, .0, gap) + .25 * (c.r - .5), low = t * mix(mix(.50, .78, rim), mix(.34, .60, rim), smoothstep(.98, .72, fire + .10 * (m.r - .5)));
    gl_FragColor = vec4(air(hotColour(mix(t, low, plate)) * uHot * lens(vP) + lit(vP, normalize(bent(n, dx, dy, c) + tilt * .5 - one.xyz * .22), v, vec3(.082, .076, .071) * (.7 + .6 * c.r), .62, .15, 1.) * plate, vP), 1.); return;
  }
  #endif
  float stone = 0.; vec3 cr = vec3(0.);
  #ifdef VERTEX_HEAT
  stone = smoothstep(.95, .80, heat);
  if (stone > 0.) {
    vec4 a = sides(vP, .9, w, dx, dy), c = sides(vP, 2.3, w, dx, dy), d = sides(vP, 7.1, w, dx, dy); vec3 q = vP + (a.rga - .5) * .08 + (c.rga - .5) * .025; float g1, g2, g3 = 1., px = max(length(dx), length(dy));
    vec4 l1 = lumps(q * 5.2, g1), l2 = lumps(q * 14. + 7., g2), l3 = vec4(0.); float near = smoothstep(.0060, .0028, px); if (near > 0.) l3 = lumps(q * 41. + 3., g3) * near;
    vec3 up = l1.xyz * .80 + l2.xyz * .62 + l3.xyz * .45; vec3 nn = normalize(n - (up - n * dot(up, n))); if (dot(nn, v) < .02) nn = normalize(nn + v * (.02 - dot(nn, v)));
    float grain = d.r * .6 + c.g * .4, deep = mix(.25, 1., smoothstep(.0, .32, g1)) * mix(.62, 1., smoothstep(.0, .26, g2)) * (1. - .45 * clamp(vSoot, 0., 1.)), dust = smoothstep(.0, .9, nn.y) * smoothstep(.1, .4, g1);
    // the glow lies in the creases: wide and bright where the slag is hot, a dull red thread where it is nearly cold, none in the cold lumps. Inside the furnace nothing is cold: there the lumps glow all through, a little less on their tops
    float open = smoothstep(.10, .80, heat), torn = .35 + 1.3 * c.r, vein = 1. - smoothstep(.0, mix(.07, .50, open) * torn, g1 + (grain - .5) * .20), small = (1. - smoothstep(.0, mix(.03, .34, open) * torn, g2 + (grain - .5) * .20)) * smoothstep(.25, .75, heat), live = mix(smoothstep(.42, .66, a.g), 1., smoothstep(.22, .55, heat));
    float oven = smoothstep(2.35, 1.70, distance(vP, uFireAt)), t = heat * mix(max(max(vein * (.80 + .60 * a.g), small * (.46 + .56 * a.r)) * mix(.45, 1., live), .22 + .22 * open), .80 + (.36 * (1. - l1.w) + .17 * (1. - l2.w)) * (.3 + 1.3 * c.r) + .12 * (grain - .5), oven);
    vec3 alb = mix(vec3(.066, .061, .057), vec3(.112, .104, .096), grain); alb = mix(alb, vec3(.105, .068, .045), .5 * smoothstep(.60, .85, a.r)); alb = mix(alb, vec3(.185, .173, .158), .60 * dust * (.55 + .45 * grain));
    cr = hotColour(t) * uHot * .85 * lens(vP) + lit(vP, nn, v, alb, .92, .0, deep) * mix(.55, 1., deep);
  }
  if (stone >= 1.) { gl_FragColor = vec4(air(cr, vP), 1.); return; }
  #endif
  if (w.y > .04) { vec4 h = steel(vP.xz, uFlow.xz, dx.xz, dy.xz, 0.); s += h * w.y; }
  if (w.x > .04) { vec4 h = steel(vP.zy * LONG + 3.7, uFlow.zy * LONG, dx.zy * LONG, dy.zy * LONG, 1.); s += h * w.x; }
  if (w.z > .04) { vec4 h = steel(vP.xy * LONG + 7.9, uFlow.xy * LONG, dx.xy * LONG, dy.xy * LONG, 1.); s += h * w.z; }
  float nv = clamp(dot(n, v), 0., 1.), rim = (1. - nv) * mix(1. - nv, .25, w.y); vec3 c = hotColour(s.x * (1. - mix(.52, .10, w.y) * rim)) * uHot * .85 * lens(vP) + lit(vP, bent(n, dx, dy, s), v, vec3(.056, .053, .050), .78, .10, 1.) * min(s.y * 1.6, 1.);
  gl_FragColor = vec4(air(mix(c, cr, stone), vP), 1.);
}` })
  Object.defineProperty(m, 'heat', { get: () => uHeat.value, set: (x) => { uHeat.value = x } })
  return m
}
