// The air of the foundry: cool white light shafts high up under the broken roof, rain in them, steam over the glowing grates, low mist, embers, and dust after a slam.
// Everything is placed by the graphics card from a clock and a number per piece, in three draw calls.
import * as THREE from 'three'
import L from './layout.json'
import B from './dust.json'
import { U, AIR } from './shade.js'
import { loadPicture } from './pictures.js'
import { HOTCOLOUR } from './molten.js'
import { noiseTexture, puffTexture, PUFFS, DICE, SIX, TINT } from './air_puff.js'

const f = (x) => Number(x).toFixed(4), vec = (a) => `vec3(${a.map(f)})`, list = (type, name, all) => `const ${type} ${name}[${all.length}] = ${type}[${all.length}](${all.join(', ')});`
// the last one falls through the tall window behind the pour: only its dust shines, the bake knows the other four
const S = [...L.shafts, { top: [3.9, 7.9, -14.2], foot: [-1.5, -.4, -11.0], wide: 1.8, end: .35 }], NS = S.length, SLAMS = 3
// the shaft beside the furnace knows nothing of its walls: it is left out while the camera looks out of the furnace
const F = L.furnace, FA = F.yaw * Math.PI / 180, HEART = [F.at[0] - F.deep / 2 * Math.sin(FA), F.at[2] - F.deep / 2 * Math.cos(FA)]
const beside = ({ top, foot }) => { const k = (top[1] - F.at[1]) / (top[1] - foot[1]); return Math.hypot(top[0] + (foot[0] - top[0]) * k - HEART[0], top[2] + (foot[2] - top[2]) * k - HEART[1]) < 4 ? 1 : 0 }

// shared by all parts: clock, gusts, slams, the shafts
const BASE = /* glsl */`
uniform float uT, uShut; uniform vec2 uRes; uniform sampler2D tNoise; uniform vec4 uGust[2], uSlam[${SLAMS}]; uniform float uFar[${SLAMS}];      // gust: x, push, age. slam: x, power, age, number. far: metres behind the fighters
${list('vec3', 'STOP', S.map((s) => vec(s.top)))} ${list('vec3', 'SFOOT', S.map((s) => vec(s.foot)))} ${list('float', 'SWIDE', S.map((s) => f(s.wide)))} ${list('float', 'CROWD', S.map((s) => f(s.end ?? (s.foot[2] > -6.5 ? 1 : .7))))}      // CROWD: how much of this shaft ends above the heads. 1: people stand behind it
const float EDGE = ${f(L.fight.z[0])}, LOW = ${f(L.low)};
float ground(float z) { return z > EDGE ? 0. : LOW; }
float clear(int i, float y) { return mix(1., smoothstep(2.1, 4.3, y), CROWD[i]); }                            // so the light ends above their heads
vec3 push(vec3 p) { vec3 o = vec3(0.); for (int i = 0; i < 2; i++) { float a = uGust[i].z, x = (p.x - uGust[i].x - uGust[i].y * a * 1.5) * .42, k = uGust[i].y * exp(-x * x) * 2.6 * a * exp(-1.5 * a); o += vec3(k, abs(k) * .32, -abs(k) * .30); } return o; }
`

// the shafts that run through the wall of the furnace are gone while the camera looks out of it, and so is what drifts and falls in them
const HIDDEN = /* glsl */`${list('float', 'BESIDE', S.map((s) => f(beside(s))))}
bool inside() { vec3 d = cameraPosition - ${vec(F.at)}; float x = d.x * ${f(Math.cos(FA))} - d.z * ${f(Math.sin(FA))}, z = d.x * ${f(Math.sin(FA))} + d.z * ${f(Math.cos(FA))}; return abs(x) < 1.75 && abs(d.y) < 1.35 && z < 0. && z > -${f(F.deep)}; }
bool hidden(int i) { return BESIDE[i] > .5 && inside(); }`

// ---- light shafts: each is five soft beams (the panes between the window bars), added up exactly along the line of sight
const SHAFT_V = /* glsl */`
${BASE} varying vec3 vP; flat varying int vI; ${HIDDEN}
void main() {
  int i = gl_InstanceID; vec3 w = normalize(SFOOT[i] - STOP[i]), a = STOP[i] - w * .8, b = SFOOT[i] + w * 1.6, c = mix(a, b, position.y), e = cameraPosition - (a + b) * .5, s = normalize(cross(w, e) + vec3(1e-5, 0., 0.)), n = cross(s, w); if (dot(n, e) < 0.) n = -n;
  vP = c + s * position.x * SWIDE[i] * .66 * (1. + .28 * position.y) + n * SWIDE[i] * .6; vI = i; gl_Position = hidden(i) ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * vec4(vP, 1.);
}`
const SHAFT_F = /* glsl */`
${AIR} ${BASE} ${TINT} uniform vec3 uSkyCol; uniform float uShaft; varying vec3 vP; flat varying int vI;
void main() {
  vec3 top = STOP[vI], w = SFOOT[vI] - top, o = cameraPosition, d = normalize(vP - o); float len = length(w), wide = SWIDE[vI]; w /= len; vec3 u = normalize(vec3(1., 0., 0.) - w * w.x), v = cross(w, u), n = cross(d, w);
  float sn = max(length(n), .05), b = dot(d, w), den = sn * sn, far = 1e3, near = 0.;
  if (d.y < 0. && o.y > 0.) { far = -o.y / d.y; if (o.z + d.z * far < EDGE) far = (LOW - o.y) / d.y; } else if (o.y < 0.) near = -o.y / max(d.y, 1e-3);          // the floor ends the beam; the second case is the mirrored view
  float sum = 0., where_ = 0., mid = 0.;
  for (int k = 0; k < 5; k++) {
    float fk = float(k), r = fract(sin(fk * 12.9 + float(vI) * 7.7) * 437.5), r2 = fract(r * 17.3); vec3 a = top + (u * ((fk - 2.) * .172 + (r2 - .5) * .10) + v * (r - .5) * .34) * wide, q = o - a; float e = dot(w, q), g = dot(d, q), tc = (b * e - g) / den, sc = (e - b * g) / den;
    float sig = wide * (.078 + .060 * r2) * (1. + .70 * clamp(sc / len, 0., 1.2)), h = dot(q, n) / sn, part = .5 * (tanh(clamp(1.25 * (far - tc) * sn / sig, -6., 6.)) - tanh(clamp(1.25 * (near - tc) * sn / sig, -6., 6.)));
    float i_ = min(1.77 * sig / sn, 2.2) * exp(-min(h * h / (sig * sig), 40.)) * part * (.45 + .85 * fract(r * 7.3)) * smoothstep(-.4, 1.6, sc) * mix(1.25, .8, clamp(sc / len, 0., 1.)); sum += i_; where_ += sc * i_; mid += tc * i_;
  }
  if (sum < .0015) discard; float sc = where_ / sum; vec3 p = o + d * (mid / sum), q = p - top; float side = dot(q, u), back = dot(q, v), drift = uT * .010 + .09 * sin(uT * .17 + float(vI));
  float dust = texture2D(tNoise, vec2(side * .20 + drift, sc * .085 - drift * 1.2)).r * 1.05 + texture2D(tNoise, vec2(side * .47 - drift * 1.6 + back * .3, sc * .17 + drift)).g * .45, line = texture2D(tNoise, vec2(side * .42 + float(vI) * .37, sc * .010)).r;
  vec3 eye = o - top; float off = length(eye - w * dot(eye, w)), inside = smoothstep(wide * .35, wide * 1.1, off);
  gl_FragColor = vec4(airAdd(cool(uSkyCol) * uCool * sum * (.42 + .74 * dust) * (.80 + .36 * line) * inside * smoothstep(.08, .38, sn) * clear(vI, p.y) * uShaft, p), 0.);
}`

// ---- clouds: steam over the grates, dust that falls from the beams after a slam (both are films out of one flip-book, tools/stage/dust.py works them out), mist that creeps along the pit
const FILMS = ['fall', 'steam'], BOOK = /* glsl */`
const float FOOT = .05;                                                         // the lowest strip, mirrored: what rolls over the floor toward the eye
const vec3 DUST = vec3(.93, .835, .72);                                        // rust, soot and moulding sand: grey brown, it swallows light
uniform sampler2D tBook; uniform vec4 uPic[2], uLit[2], uMov[2], uView[2];      // of each film: width and height of a picture, its first row, pictures in a row. uView: metres wide and high, largest movement, number of pictures
float page(vec4 o, float n, vec2 uv) { return texture2D(tBook, (vec2(mod(n, o.w), floor(n / o.w)) * o.xy + vec2(0., o.z) + clamp(vec2(uv.x, 1. - uv.y) * o.xy, vec2(1.), o.xy - 1.)) / vec2(${B.size.map(f)})).r; }`
const CLOUD_V = /* glsl */`
${AIR} ${BASE} ${DICE} ${TINT} const float FOOT = .05; attribute vec4 aKind; uniform vec3 uSkyDir, uSkyCol, uAmbUp, uAmbDown, uFlashCol[4]; uniform vec4 uFlashAt[4], uView[2];     // aKind: 0 steam 1 mist 2 dust, number, x or slam, z
attribute float aNth; varying vec2 vOwn, vPlace; varying vec4 vBits; varying vec3 vL1, vL2, vL3, vC1, vC2, vC3, vAmb; varying float vA, vAge, vY, vSoft; flat varying int vFilm; flat varying vec3 vPage;
void main() {
  uint id = uint(aKind.y); vec4 s = dice(id, 71u), q, r; float life, k = 0., age, n, ro = 0., a, flip = 1.; vec3 p; vec2 size, at = position.xy; vSoft = 0.; vFilm = -1; vPage = vec3(0.);
  if (aKind.x > .5 && aKind.x < 1.5) {                                                      // mist: drifts in slow pushes
    life = 16. + 9. * s.x; float c = uT / life + s.y; n = floor(c); k = c - n; age = k * life; q = dice(id, uint(n) + 5u); r = dice(id + 900u, uint(n) + 5u);
    p = vec3(mix(-8., 8., fract(s.z + q.x * .25)) + (q.y - .4) * (age * .16 + .5 * sin(age * .55 + q.w * 6.)), LOW + .20 + .12 * q.z, mix(-9.4, -7.2, s.w)); size = vec2(1.5 + .8 * r.x, .30 + .12 * r.y); ro = (r.z - .5) * .16; a = smoothstep(0., .25, k) * smoothstep(1., .7, k) * .17; vSoft = 1.8;
  } else {
    flip = s.x > .5 ? 1. : -1.; float big, tall = 1.;
    if (aKind.x < .5) {                                                                     // steam: runs in a loop, every card starts somewhere else and is as large as aNth says. The large ones roll slowly. Each breathes in its own time, and a body that slams down near it drives a gust out of the runner
      float gust = 0.; for (int i = 0; i < ${SLAMS}; i++) { float o = (aKind.z - uSlam[i].x) * .6; gust += uSlam[i].y * exp(-o * o) * smoothstep(.04, .30, uSlam[i].z) * exp(-1.1 * uSlam[i].z); } gust = min(gust, 1.); float slow = .20 + .13 * s.x, breath = .5 + .5 * sin(uT * slow + s.w * 40.) * sin(uT * slow * .61 + s.z * 23.);
      vFilm = 1; vSoft = step(0., aNth); vec4 v = uView[1]; big = abs(aNth) * (.86 + .28 * breath) * (1. + .15 * gust); tall = 1. + .6 * gust; n = uT * ${f(B.steam.fps)} * (.92 + .16 * s.z) * mix(.55, 1., vSoft) / sqrt(abs(aNth)) + s.w * v.w; age = floor(n); vPage = vec3(mod(age, v.w), mod(age + 1., v.w), n - age); a = min((.30 + .42 * breath) * (1. + .8 * gust), .9); p = vec3(aKind.z, ground(aKind.w) + .01, aKind.w);
    } else {                                                                                // after a slam: the first card falls above the place, the others beside it and a little later. A light blow brings down less
      vec4 m = uSlam[int(aKind.z)], v = uView[0]; uint no = uint(max(m.w, 0.)); q = dice(id, no); r = dice(id + 900u, no); vFilm = 0; flip = q.x > .5 ? 1. : -1.; big = .86 + .26 * q.y; float side = (mod(aNth, 2.) * 2. - 1.) * (r.w > .5 ? 1. : -1.) * ceil(aNth * .5);
      n = (m.z - (aNth < .5 ? .04 : .06 + .34 * q.z)) * ${f(B.fall.fps)} / sqrt(big); age = floor(n); vPage = vec3(clamp(age, 0., v.w - 1.), clamp(age + 1., 0., v.w - 1.), n - age); k = n / v.w; a = clamp(m.y * 1.45 - aNth * .42, 0., 1.) * (.72 + .28 * r.x) * step(0., n) * smoothstep(.80, .30, k);
      float z = aKind.w - uFar[int(aKind.z)]; p = vec3(m.x + side * .92 + (q.w - .5) * .6, ground(z), z);
    }
    size = uView[vFilm].xy * vec2(.5, tall) * big; if (vFilm == 1) size *= vSoft > .5 ? vec2(.80 + .55 * s.y, .85 + .40 * s.z) : vec2(2.3, .26);          // no two plumes of one shape, and below them one wide low wisp over the whole grate
  }
  p += push(p) * (aKind.x > 1.5 ? .35 : aKind.x < .5 ? .5 : 1.); p.z = min(p.z, aKind.x > 1.5 ? -1.2 : -3.6);
  // films stand upright and turn to the eye, the mist faces it. l in the frame of the card: x right, y up, z to the eye
  vec3 R = vec3(viewMatrix[0].x, viewMatrix[1].x, viewMatrix[2].x), V = vec3(viewMatrix[0].y, viewMatrix[1].y, viewMatrix[2].y); if (vFilm >= 0) { vec2 to = normalize(cameraPosition.xz - p.xz + vec2(0., 1e-4)); R = vec3(to.y, 0., -to.x) * flip; V = vec3(0., 1., 0.); at.y = max(at.y, 0.); } else { float cs = cos(ro), sn = sin(ro); vec3 o = R * cs + V * sn; V = V * cs - R * sn; R = o; }
  vec3 N = cross(R, V) * flip, P = p + R * at.x * size.x + V * at.y * size.y; if (vFilm >= 0 && position.y < 0.) P += N * (vFilm == 0 ? .50 : .14); vPlace = vec2(P.x, P.y); vY = P.y - (P.z > EDGE ? 0. : LOW); mat3 turn = transpose(mat3(R, V, N));
  vec3 l = uPourAt - P; l.y = clamp(P.y, .7, 3.2) - P.y; float d = length(l); vL1 = turn * l; vC1 = uPourCol.r * uHot * heatTint(d - .5) * .085 / (d * d + 1.6); l = uDoorAt - P; d = length(l); vL2 = turn * l; vC2 = uDoorCol.r * uHot * uDoor * heatTint(d - .2) * .050 / (d * d + 1.2);
  vL3 = turn * uSkyDir; vC3 = cool(uSkyCol) * uCool * .33; float t = haze(P); vAmb = (cool(uAmbUp) * uCool * .7 + cool(uAmbDown) * uHot * .4) * t + airLight(P, t);
  if (vFilm == 1) vC1 = vec3(1., .50, .15) * 1.10 * uHot * float(aKind.w > EDGE);            // the slag under the grate
  if (vFilm == 0) { vL3 = turn * vec3(-.52, .78, .34); vC3 = vec3(.50, .475, .44) * uCool; vC1 *= .9; } vC1 *= t; vC2 *= t; vC3 *= t;     // dust stands in the light of the lamps and the key light of the fight
  for (int i = 0; i < 4; i++) { float o = distance(uFlashAt[i].xyz, P), w = max(1. - o / max(uFlashAt[i].w, .01), 0.); vAmb += uFlashCol[i] * w * w * .07 / (o * o + .4) * t; }          // blows light up the dust around them
  vec4 at4 = viewMatrix * vec4(P, 1.); vOwn = vec2(at.x * .5 + .5, vFilm < 0 ? at.y * .5 + .5 : position.y < 0. ? -FOOT : at.y); vBits = vec4(mod(floor(s.w * 97.), ${f(PUFFS[0])}), mod(floor(s.w * 31.), ${f(PUFFS[1])}), s.z * 7., (s.x > .5 ? 1. : -1.)); vAge = k; vA = a * smoothstep(.6, 2.2, -(viewMatrix * vec4(p, 1.)).z); gl_Position = vA < .002 ? vec4(0., 0., 9., 1.) : projectionMatrix * at4;
}`
const CLOUD_F = /* glsl */`
${AIR} ${BASE} ${SIX} ${BOOK} uniform sampler2D tPuff; varying vec2 vOwn, vPlace; varying vec4 vBits; varying vec3 vL1, vL2, vL3, vC1, vC2, vC3, vAmb; varying float vA, vAge, vY, vSoft; flat varying int vFilm; flat varying vec3 vPage;
void main() {
  if (vFilm >= 0) {                                                                         // a film: two pictures laid over each other along the movement between them, torn by fine noise that drifts along
    vec4 o = uPic[vFilm], L = uLit[vFilm], M = uMov[vFilm], V = uView[vFilm]; float i = vPage.x * 2., j = vPage.y * 2., k = vPage.z; vec2 uv = vec2(vOwn.x, abs(vOwn.y)), m = (vec2(page(M, i, uv), page(M, i + 1., uv)) * 2. - 1.) * V.z, ua = uv - m * k, ub = uv + m * (1. - k);
    float thick = mix(page(o, vPage.x, ua), page(o, vPage.y, ub), k); thick *= thick; if (thick < .004) discard;
    vec2 way = m * V.xy * (vFilm == 0 ? ${f(B.fall.fps)} : ${f(B.steam.fps)}) * .45; float b = fract(uT / .45), c = fract(b + .5), w = abs(b * 2. - 1.); vec2 q = uv * V.xy * 1.3 + vBits.zz; float grain = mix(texture2D(tNoise, q - way * b).g, texture2D(tNoise, q + .37 - way * c).g, w) * .55 + mix(texture2D(tNoise, (q - way * b) * 3.1).r, texture2D(tNoise, (q + .37 - way * c) * 3.1).r, w) * .45;
    float a = clamp(thick * (vFilm == 0 ? .74 + .92 * grain : .45 + 1.1 * grain), 0., 1.) * vA * smoothstep(0., .17, min(uv.x, 1. - uv.x) * (.35 + 1.3 * grain)) * smoothstep(1., .84, uv.y) * smoothstep(-FOOT, 0., vOwn.y);
    if (vFilm == 1) a *= mix(1., mix(.20, 1., smoothstep(-.02, .24, vOwn.y + (grain - .5) * .28)), vSoft); if (a < .003) discard;          // right over the hot bars steam is still clear, it turns white a hand above them. In the film it stands on the ground like a tent
    float side = mix(page(L, i, ua), page(L, j, ub), k) * 2. - 1., up = mix(page(L, i + 1., ua), page(L, j + 1., ub), k), mid = ${f(B.base[0])} + ${f(B.base[1])} * up; vec4 lit = vec4(mid + side * .5, mid - side * .5, up, thick);
    vec3 col = vFilm == 0 ? DUST * (vC1 * (.10 + .95 * six(lit, vL1)) + vC2 * (.10 + .95 * six(lit, vL2)) + vC3 * (.03 + 1.9 * pow(six(lit, vL3), 1.7)) + vAmb) : vC1 * exp(-max(vY, 0.) * 7.) * (.45 + .55 * lit.w) + vC3 * (.2 + .7 * up) + vC2 * six(lit, vL2) + vAmb + vec3(.30, .295, .29) * uHot * (.35 + .75 * lit.x);
    gl_FragColor = vec4(mood(col) * a, a); return;
  }
  // the inside of the cloud turns against its edge and is torn by drifting noise, so that it rolls
  vec2 o = vOwn - .5; float r = length(o) * 2., w = vBits.w * (1. - smoothstep(0., 1., r)) * (.5 + 1.5 * vAge), cs = cos(w), sn = sin(w); vec4 h = texture2D(tNoise, vOwn * .46 + vBits.zz + vec2(uT * .013, vAge * .8 - uT * .021)); o = mat2(cs, sn, -sn, cs) * o + (h.rg - .5) * .20;
  vec4 m = texture2D(tPuff, (vBits.xy + clamp(o + .5, .02, .98)) / vec2(${PUFFS.map(f)}), vSoft); float torn = texture2D(tNoise, vPlace * .50 + vBits.z * 1.7 - vec2(uT * .02, uT * .24)).g * .65 + texture2D(tNoise, vPlace * 1.15 + vBits.z - vec2(0., uT * .42)).r * .35, e = .03 + vAge * .42, a = smoothstep(e, e + 1.20, m.a * (.36 + 1.40 * torn)) * vA * smoothstep(1., .80, r) * smoothstep(-.02, .42, vY); if (a < .003) discard;
  gl_FragColor = vec4(mood(vC1 * (.15 + .75 * six(m, vL1)) + vC2 * (.15 + .75 * six(m, vL2)) + vC3 * (.18 + .75 * six(m, vL3)) + vAmb) * a, a);
}`

// ---- small things: embers, dust in the shafts, rain with its splashes, rust flakes. All are short streaks from where they were to where they are, never thinner than one picture point
const SPECK_V = /* glsl */`
${AIR} ${BASE} ${DICE} ${HOTCOLOUR} ${TINT} uniform vec4 uMany; uniform vec3 uSkyCol; varying vec2 vUv; varying vec4 vCol; varying float vRing, vSalt, vCap, vThick;
${HIDDEN}
vec3 stir(vec3 p, float t, float s) { return vec3(sin(p.y * 1.7 + t * .9 + s) + .6 * sin(p.y * 3.9 - t * 1.7 + s * 2.3), .5 * sin(p.x * 2.1 + t * 1.1 + s * 1.7), cos(p.y * 1.5 - t * .8 + s * 3.1) + .6 * cos(p.x * 3.1 + t * 1.3 + s)); }
vec3 ember(vec4 a, vec4 b, vec4 s, float age, float t) {
  vec3 p; float an = a.x * 6.28318, v = .35 + 1.15 * a.z * a.z;
  if (s.w < .55) p = vec3(${f(L.pour.hit[0])} + cos(an) * .75 * a.y, ${f(L.pour.hit[1] + .1)}, ${f(L.pour.hit[2])} + sin(an) * .6 * a.y); else if (s.w < .75) p = uDoorAt + vec3((a.x - .5) * 2., (a.y - .6) * 1.5, .1); else if (s.w < .95) p = vec3((a.x - .5) * 15., -.2 + 1.8 * b.w, mix(-9.5, -4.9, a.y)); else p = vec3((a.x - .5) * 7., .1 + 1.6 * b.w, mix(1.3, 4.2, a.y));
  p.y += v * (age * (1. - .035 * age) + .5 * (1. - exp(-age * 1.5))); p.x += .14 * age; if (s.w < .75) p.z += .16 * age * b.w; return p + stir(p, t, a.w * 40.) * (.10 + .34 * b.y) * min(age * .32, 1.);
}
void axes(int j, out vec3 w, out vec3 u, out vec3 v, out float len) { w = SFOOT[j] - STOP[j]; len = length(w); w /= len; u = normalize(vec3(1., 0., 0.) - w * w.x); v = cross(w, u); }
void main() {
  uint id = uint(gl_InstanceID); float i = float(gl_InstanceID), wide = .002, show = 1., len, k, n, age; vec3 p, q, w, u, v; vec4 c = vec4(0.), s = dice(id, 1u), a, b; vRing = 0.; vSalt = fract(i * .377);
  if (i < uMany.x) {                                                                        // embers
    float life = 3.2 + 5. * s.x; k = uT / life + s.y; n = floor(k); k -= n; age = k * life; a = dice(id, uint(n) + 7u); b = dice(id + 4000u, uint(n) + 7u); p = ember(a, b, s, age, uT); q = ember(a, b, s, max(age - uShut, 0.), uT - uShut); vec3 g = push(p); p += g; q += g;
    float glow = .74 + .26 * sin(age * (9. + 13. * b.x) + a.w * 50.) * sin(age * 5.3 + a.y * 20.); wide = mix(.0026, .0074, b.z * b.z); if (s.w > .95) wide *= .40; c.rgb = hotColour(mix(1.08, .50, pow(k, .8)) * glow) * uHot * 1.3 * smoothstep(0., .06, k) * smoothstep(1., .75, k);
  } else if (i < uMany.y) {                                                                 // dust that turns in the light of the shafts
    a = dice(id, 2u); int j = int(s.x * 3.); axes(j, w, u, v, len); float way = fract(s.y + uT * (.004 + .008 * a.x)), r = SWIDE[j] * .34 * sqrt(s.z) * (1. + .5 * way), an = s.w * 6.28318;
    p = STOP[j] + w * len * mix(.28, 1., way) + (u * cos(an) + v * sin(an)) * r + stir(vec3(s.xyz * 9.), uT * .35, a.y * 30.) * .16; p += push(p); q = p; if (p.y < ground(p.z) || hidden(j)) show = 0.; float turn = sin(uT * (.8 + 2.4 * a.z) + a.w * 40.); turn *= turn; wide = mix(.0011, .0030, a.x * a.x);
    c.rgb = cool(uSkyCol) * uCool * (.35 + 3.4 * turn * turn * turn) * exp(-s.z * 1.6) * smoothstep(0., .1, way) * smoothstep(1., .9, way) * mix(.12, 1., clear(j, p.y));
  } else if (i < uMany.z) {                                                                 // thin rain. It falls straight, a little drawn by the wind, and is seen while it crosses the light of a shaft. A few tiny drops jump up where it lands
    int j = s.x < .30 ? 0 : s.x < .74 ? 1 : s.x < .9 ? 2 : 3; axes(j, w, u, v, len); float sp = 6.2 + 2.8 * s.w, broad = SWIDE[j] * .60, high = broad * 2.2, per = 2. * high / sp + .10 + .30 * s.z; k = uT / per + s.y; n = floor(k); age = (k - n) * per; a = dice(id, uint(n) + 7u);
    vec3 fall = vec3(.07, -1., .03), m = STOP[j] + w * len * mix(.22, 1.04, a.x) + vec3(a.y - .5, 0., a.z - .5) * 1.7 * broad; float g = m.z < ${f(L.walk.z + L.walk.deep / 2)} ? ${f(L.walk.y)} : ground(m.z), end = (m.y + high - g) / sp, t = min(age, end); p = m + fall * (sp * t - high); q = p - fall * sp * min(t, uShut * 1.7);
    vec3 off = p - STOP[j]; off -= w * dot(off, w); wide = .0013 + .0009 * a.w; c.rgb = cool(uSkyCol) * uCool * (1.1 + 4.2 * pow(a.w, 6.)) * exp(-dot(off, off) / (broad * broad) * 1.6) * mix(.16, 1., clear(j, p.y)); vSalt = -1.; show = hidden(j) ? 0. : step(0., end);
    if (age > end) { float m2 = (age - end) / .20; show *= step(m2, 1.) * step(-4.55, p.z) * step(p.y, .1) * step(a.z, .25); vRing = 1. + m2; vSalt = fract(i * .377); wide = .006 + .016 * sqrt(m2); p = vec3(p.x, wide * .6, p.z); q = p; c.rgb *= 1.6 * (1. - m2); }
  } else {                                                                                  // rust flakes after a slam
    if (uMany.z > uMany.y) id += uint(uMany.y) + 230u - uint(uMany.z); vSalt = fract(float(id) * .377);          // the same flakes however much it rains: they were counted when 230 drops fell, and at low quality none
    vec4 m = uSlam[int(id % ${SLAMS}u)]; uint no = uint(max(m.w, 0.)); a = dice(id, no); b = dice(id + 4000u, no); age = max(m.z - a.x * .35, 0.); float line = floor(a.z * 3.), fast = 2.2 + 3.2 * a.y; show = step(.01, m.y) * step(.001, age) * step(a.w, .25 + .75 * m.y);
    float top = 3.9 + 1.1 * b.y, way = fast * (age - .28 * (1. - exp(-age / .28))), z = (line < 1. ? -3.0 : line < 2. ? -1.4 : 1.1) - uFar[int(id % ${SLAMS}u)], low = ground(z), stay = max(way - top + low, 0.); p = vec3(m.x + (b.x - .5) * (1.8 + 2.8 * m.y) + sin(age * (3. + 5. * b.w) + a.w * 9.) * .05 * min(age, 1.), max(top - way, low + .004), z + (b.z - .5) * .3 + cos(age * (2. + 4. * b.z) + a.y * 9.) * .05 * min(age, 1.));
    q = p + vec3(0., stay > 0. ? 0. : fast * (1. - exp(-age / .28)) * uShut * .8, 0.); float turn = .35 + .65 * abs(sin((stay > 0. ? top - low : way) * (4. + 5. * b.w) + a.z * 30.)), fade = smoothstep(3.4, 2.0, age); wide = mix(.0028, .0085, b.w * b.w) * mix(.5, 1., turn); c = vec4((vec3(.40, .30, .22) * uCool + vec3(.05, .025, .01) * uHot) * turn * turn * fade, fade * .85);
  }
  vec3 A = (viewMatrix * vec4(p, 1.)).xyz, B = (viewMatrix * vec4(q, 1.)).xyz, d = A - B; float l = length(d), px = -A.z * 2. / (projectionMatrix[1][1] * uRes.y), ww = max(wide, px); d = l > 1e-4 ? d / l : vec3(0., 1., 0.);
  vec3 e = normalize(cross(d, A) + vec3(1e-6, 0., 0.)), o = mix(B - d * ww, A + d * ww, position.y) + e * position.x * ww * (vRing > 0. ? 1.6 : 1.); if (show < .5 || c.r + c.g + c.b < .002) o = vec3(0., 0., 1e3); vUv = position.xy; vCap = 1. + l / (2. * ww); vThick = clamp(wide / px - 1., 0., 1.); float seen = min(1.5 * wide / ww, 1.);
  seen *= smoothstep(.4, 1.6, -A.z); vCol = vec4(airAdd(c.rgb, p) * seen, c.a * seen); gl_Position = projectionMatrix * vec4(o, 1.);
}`
const SPECK_F = /* glsl */`
varying vec2 vUv; varying vec4 vCol; varying float vRing, vSalt, vCap, vThick;
void main() {
  float x = vUv.x, y = max(abs(vUv.y * 2. - 1.) * vCap - vCap + 1., 0.), r = sqrt(x * x + y * y), n = max(1. - r, 0.), a = mix(n, n * n * (1. + 1.6 * n), vThick);                 // round ends, a hot heart and a soft rim
  if (vSalt < 0.) a *= 4. * vUv.y * (1. - vUv.y);                                       // a raindrop fades in and out along its way: cut off hard it is a scratch on the picture
  if (vRing > .5) { float m = vRing - 1.; vec2 q = vec2(x, vUv.y) * 4., c = floor(q); float h = fract(sin(dot(c, vec2(12.9, 78.2)) + floor(vSalt * 90.)) * 437.5); q = fract(q) - .5 - (h - .5) * .5; a = smoothstep(.42, .1, length(q)) * step(.62, h) * smoothstep(1., .5, length(vec2(x, vUv.y - m * .5))); }
  gl_FragColor = vec4(vCol.rgb * a, min(vCol.a * a, 1.));
}`

// steam over one runner: metres from its middle outward, size
const VENTS = [[-.55, 1.5], [.72, 1.1], [.12, .62], [1.22, .55]]
const OVER = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }
function shape(points, index) { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3)); g.setIndex(index); return g }
// a card: x -1..1, y from low to 1. A round one with cut corners costs a quarter less
const card = (low) => shape([-1, low, 0, 1, low, 0, -1, 1, 0, 1, 1, 0], [0, 1, 2, 1, 3, 2])
const strip = () => shape([-1, -1, 0, 1, -1, 0, -1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], [0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4])          // three rows. The lowest row of a film lies on the floor in front of it

// simple: a touch device or low quality, without the wide wisp over each grate
export async function createAir({ quality = 'high', simple = quality === 'low' } = {}) {
  const [book, puffs] = await Promise.all([loadPicture('tex/dust.webp', { wrap: false, aniso: 1, single: true }), puffTexture()]), there = book.image.width > 1            // without its pictures there is neither dust nor steam
  const low = quality === 'low', group = new THREE.Group(), port = new THREE.Vector4(); group.name = 'air'
  const embers = low ? 130 : 280, motes = low ? 60 : 130, rain = low ? 0 : simple ? 500 : 1500, flakes = low ? 60 : 135, mist = low ? 3 : 5, dust = low ? 3 : 5
  const own = {
    uT: { value: 60 }, uShut: { value: .022 }, uRes: { value: new THREE.Vector2(1920, 1080) }, tNoise: { value: noiseTexture() }, tPuff: { value: puffs }, tBook: { value: book }, uPic: { value: FILMS.map((n) => new THREE.Vector4(...B[n].pic)) }, uLit: { value: FILMS.map((n) => new THREE.Vector4(...B[n].light)) }, uMov: { value: FILMS.map((n) => new THREE.Vector4(...B[n].move)) }, uView: { value: FILMS.map((n) => new THREE.Vector4(...B[n].view)) }, uMany: { value: new THREE.Vector4(embers, embers + motes, embers + motes + rain, 0) },
    uGust: { value: [0, 1].map(() => new THREE.Vector4(0, 0, 99, 0)) }, uSlam: { value: Array.from({ length: SLAMS }, () => new THREE.Vector4(0, 0, 99, 0)) }, uFar: { value: new Array(SLAMS).fill(0) },
  }, uniforms = { ...U, ...own }
  const add = (name, geometry, n, vertexShader, fragmentShader, order) => { geometry.instanceCount = n; const m = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, ...OVER })); m.name = name; m.frustumCulled = false; m.renderOrder = order; m.layers.set(3); m.onBeforeRender = (gl) => { gl.getCurrentViewport(port); own.uRes.value.set(port.z, port.w) }; group.add(m); return m }
  // clouds from far to near, so that they cover each other correctly
  const all = []; let no = 0; for (let i = 0; i < mist; i++) all.push([1, no++, 0, -9 + 3.4 * i / mist, 0])
  if (there) { for (const [x, , z] of L.steam) for (const [o, big] of z > L.fight.z[0] ? VENTS.slice(0, low ? 2 : 4).map(([o, big]) => [o * Math.sign(x), big]) : [[0, .5]]) all.push([0, no++, x + o, z, big]); for (let k = 0; k < SLAMS; k++) for (let i = 0; i < dust; i++) all.push([2, no++, k, [-2.0, -2.8, -1.5, -3.2, -2.4][i], i]); if (!simple) for (const [x, , z] of L.steam) if (z > L.fight.z[0]) all.push([0, no++, x, z + .01, -1.25]) }
  all.sort((a, b) => a[3] - b[3]); const cloud = strip(); cloud.setAttribute('aKind', new THREE.InstancedBufferAttribute(new Float32Array(all.flatMap((c) => c.slice(0, 4))), 4)); cloud.setAttribute('aNth', new THREE.InstancedBufferAttribute(new Float32Array(all.map((c) => c[4])), 1))
  Object.assign(add('air_shafts', card(0), NS, SHAFT_V, SHAFT_F, 30).material, { blendSrc: THREE.OneMinusDstColorFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }); add('air_clouds', cloud, all.length, CLOUD_V, CLOUD_F, 31); add('air_specks', card(0), embers + motes + rain + flakes, SPECK_V, SPECK_F, 33)
  const G = own.uGust.value, Q = own.uSlam.value; let g = 0, q = 0, count = 1, speed = 1
  return {
    group,
    update(dt, real = dt, { camera } = {}) {
      camera?.layers.enable(3)                                      // layer 3: soft and tiny things, the floor mirror leaves them out
      own.uT.value += dt; for (const w of G) w.z = Math.min(w.z + dt, 99); for (const w of Q) w.z = Math.min(w.z + dt, 99)
      const now = real > 0 ? Math.min(dt / real, 1) : 1; speed += (now - speed) * (1 - Math.exp(-real * 5)); own.uShut.value = .022 * (.12 + .88 * speed)
    },
    // dust and rust fall from the beams above x. power 0..1.2. z: how far back the blow was, the dust of a blow in the fight falls behind the fighters
    slam(x, power = 1, z = 0) { Q[q].set(x, Math.min(power, 1.3), 0, count++ % 4096); own.uFar.value[q] = Math.max(-2.9 - z, 0); q = (q + 1) % SLAMS },
    // a push of air at x, dir -1 or 1
    gust(x, dir = 1, power = 1) { G[g].set(x, dir * Math.min(power, 1.5) * .55, 0, 0); g = 1 - g },
    reset() { for (const w of [...G, ...Q]) w.set(0, 0, 99, 0) },
    dispose() { group.removeFromParent(); book.dispose(); for (const m of group.children) { m.geometry.dispose(); m.material.dispose() } },
  }
}
