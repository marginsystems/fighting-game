import { BONES } from './slice_types.ts'
import { MOVE } from './glsl.ts'
const AGAIN = MOVE.slice(MOVE.indexOf('void move('))
  .replace('void move(', 'void moveCut(')
  .replaceAll('uPose', 'uPoseCut')
  .replace('#ifndef STILL_FLESH', '#if 0')
  .replace('vFlesh = ', 'vec4 none = ')
export const SHELL = {
  vtop: `
uniform highp sampler2D uPoseCut; uniform vec4 uPlane[8]; uniform mat4 bindMatrix;
varying highp vec4 vCutA, vCutB; varying float vOwn;
${AGAIN}`,
  vertex: `
  { vec3 transformed = position, objectNormal = normal;
  #include <morphtarget_vertex>
  moveCut(transformed, objectNormal); vec4 at = vec4(transformed, -1.);
  vCutA = vec4(dot(uPlane[0], at), dot(uPlane[1], at), dot(uPlane[2], at), dot(uPlane[3], at)); vCutB = vec4(dot(uPlane[4], at), dot(uPlane[5], at), dot(uPlane[6], at), dot(uPlane[7], at));
  int own = int(bindMatrix[2].x + .5); ivec4 b = ivec4(skinIndex + .5); vOwn = 0.;
  for (int i = 0; i < 4; i++) if (((own >> int(texelFetch(uPoseCut, ivec2(b[i], 2), 0).w + .5)) & 1) == 1) vOwn += skinWeight[i]; }`,
  top: `
uniform mat4 bindMatrix; uniform vec4 uPlane[8]; uniform float uLine[8], uBleed; varying highp vec4 vCutA, vCutB; varying float vOwn; float soft = 1.;
float inside() { vec4 a = vCutA * bindMatrix[0] + (1. - abs(bindMatrix[0])) * 9., b = vCutB * bindMatrix[1] + (1. - abs(bindMatrix[1])) * 9.; a = min(a, b); return min(min(a.x, a.y), min(a.z, a.w)); }`,
  cut: (kind: string): string => `
  { float d = inside();
  #ifdef CASTER
  if (d < 0. || vOwn < .25) discard;
  #else
  ${kind === 'cloth' || kind === 'leather' ? 'd += (noise3(vRest * 520.) * .7 + noise3(vRest * 210.) * .3 - .62) * .0045;' : ''}
  soft = clamp(d / max(fwidth(d), 1e-6) + .5, 0., 1.); if (soft < .04 || vOwn < .25) discard;
  #endif
  }`,
  hurt: `
  {
    float slit = 0., red = 0., run = 0., bead = 0., n1 = noise3(vRest * 170.), n2 = noise3(vRest * 46.), n3 = noise3(vec3(vRest.x * 210. + n2 * 1.2, vRest.y * 5., vRest.z * 210.)), n4 = noise3(vec3(vRest.x * 62., 3., vRest.z * 62.)), dots = max(length(fwidth(vRest)), 1e-7);
    for (int i = 0; i < 8; i++) {
      float on = uLine[i]; if (on < .002) continue;
      float d = i < 4 ? vCutA[i] : vCutB[i - 4], px = max(fwidth(d), 1e-6), lean = clamp(px / dots, .12, 1.); d /= lean; px /= lean; float a = abs(d), w = .00030 + .0010 * n1 * on, q = max(w, px * .6);
      slit = max(slit, (1. - smoothstep(q * .6, q * 1.5, a)) * smoothstep(0., .2, on) * clamp(w * 2.6 / px, .45, 1.));
      float wide = .0011 + on * (.0022 + .0075 * n2 * n2 + uBleed * .012 * n2); red = max(red, on * exp(-a / wide) * (.85 + .5 * n1)); bead = max(bead, on * (1. - smoothstep(.45, 1., a / max((.0012 + .0034 * n1 * n2 * 1.6) * on, px * .9))));
      float up = uPlane[i].y; if (abs(up) > .2) { float t = -d / up, l = on * on * (.006 + .115 * n4 * n4 * n4 * (1. + 1.4 * uBleed)); run = max(run, step(0., t) * smoothstep(.50, .62, n3 + .26 * (1. - t / max(l, 1e-4))) * (1. - smoothstep(l * .75, l, t)) * smoothstep(.25, .6, on)); }
    }
    red = saturate(red); run = max(run, bead); float wet = saturate(max(max(red * 1.3 - .35, run), slit));
    S.col = mix(S.col, S.col * vec3(.62, .10, .075) + vec3(.012, 0., 0.), red); S.col = mix(S.col, vec3(.190, .0062, .0042) * (.75 + .5 * n1), saturate(run + red * red * .75)); S.col = mix(S.col, vec3(.040, .0014, .0010), slit);
    S.rough = mix(S.rough, .24, wet); S.film = max(S.film, wet * .55); S.ao *= 1. - slit * .45;
  }`,
}

export const INSIDE = {
  vtop: 'attribute vec4 tile; varying vec3 vCutAt; varying vec4 vTile;',
  vertex: 'transformed = position; objectNormal = normal; vFlesh = vec4(0.); vCutAt = position; vTile = tile;',
  top: `
uniform sampler2D tSection; uniform vec4 uBoneA[${BONES}], uBoneB[${BONES}]; uniform float uBoneK[${BONES}]; uniform int uBones; uniform mat4 bindMatrix, modelViewMatrix;
varying vec3 vCutAt; varying vec4 vTile;
int who; float bone, thick, thick0, rel, deep, soft = 1.; vec3 way, near1;
void nearest(vec3 at) {
  rel = 99.; bone = 99.; thick = thick0 = .01; who = 0; way = vec3(0., 1., 0.); near1 = at;
  for (int i = 0; i < uBones; i++) {
    vec3 a = uBoneA[i].xyz, d = uBoneB[i].xyz - a, v = at - a; float l = max(dot(d, d), 1e-8), t = clamp(dot(v, d) / l, 0., 1.), far = length(v - d * t), e = t * 2. - 1., r = uBoneA[i].w * (1. + .45 * e * e * e * e), f = far / max(uBoneB[i].w, 1e-3);
    if (f < rel) { rel = f; who = i; way = d / sqrt(l); near1 = a + d * t; thick0 = uBoneA[i].w; }
    if (uBoneK[i] < 16. && far - r < bone) { bone = far - r; thick = r; }
  }
}
bool mine() { return ((int(bindMatrix[2].x + .5) >> int(mod(uBoneK[who], 16.) + .5)) & 1) == 1; }
#ifndef CASTER
uniform mat4 uChest, uHead; uniform vec4 uHigh, uSkull, uSkullR; uniform float uBleed, uChar[${BONES}];
vec2 rand2(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
vec4 cells(vec2 p) {
  vec2 n = floor(p), f = p - n, id = vec2(0.); float a = 9., b = 9.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(i, j), r = g + rand2(n + g) * .8 + .1 - f; float d = dot(r, r); if (d < a) { b = a; a = d; id = n + g; } else if (d < b) b = d; }
  return vec4(sqrt(b) - sqrt(a), sqrt(a), rand2(id + 7.));
}
vec3 wave(vec3 p) { float n = noise3(p); return vec3(noise3(p + vec3(.1, 0., 0.)) - n, noise3(p + vec3(0., .1, 0.)) - n, noise3(p + vec3(0., 0., .1)) - n) * 10.; }
vec3 bumped(vec3 n, float h) { vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), a = cross(py, n), b = cross(n, px); float d = dot(px, a); vec3 g = (dFdx(h) * a + dFdy(h) * b) * (d < 0. ? -1. : 1.); float s = max(abs(d), 1e-12), l = length(g) / s; return normalize(s * n - g * min(1., .22 / max(l, 1e-6))); }
#endif`,
  cut: `
  deep = texture2D(tSection, vTile.xy).r * vTile.z; nearest(vCutAt); if (bindMatrix[2].y > .5 && !mine()) discard;
  #ifdef CASTER
  if (deep < 0.) discard;
  #else
  soft = clamp((deep + .4 * vTile.z) / max(fwidth(deep), 1e-6) + .5, 0., 1.); if (soft < .04) discard;
  #endif`,
  hurt: `
  {
    vec3 at = vCutAt; float px = max(length(fwidth(at)), 1e-6), fine = saturate(1.8 - px / .0020), broad = saturate(1.8 - px / .010), w = max(.0004, px * .6); int limb = int(mod(uBoneK[who], 16.) + .5);
    vec3 ax = abs(way.z) < .8 ? vec3(0., 0., 1.) : vec3(1., 0., 0.), e1 = normalize(cross(way, ax)), e2 = cross(way, e1); vec2 m = vec2(dot(at, e1), dot(at, e2)) + (vec2(noise3(at * 42.), noise3(at * 42. + 9.)) - .5) * .010 + (vec2(noise3(at * 190.), noise3(at * 190. + 9.)) - .5) * .0016;
    vec4 big = cells(m / .030), mid = cells(m / .0052 + big.zw * 7.); float n1 = noise3(at * 38.), n2 = noise3(at * 130.), n3 = noise3(at * 800.);
    vec3 col = vec3(.112, .0082, .0062) * mix(1., mix(.62, 1.42, mid.z), fine) * mix(.72, 1.22, big.z); col = mix(col, vec3(.215, .040, .027), (1. - smoothstep(.03, .22, mid.x)) * .50 * fine); col = mix(col, vec3(.33, .125, .085), (1. - smoothstep(.015, .070, big.x)) * .70 * broad); col *= mix(1., .74 + .52 * n3, fine);
    float h = 0., fat = .0035; vec3 v = at - near1; float spine = length(v);
    if (limb == 0) {
      vec3 c = (uChest * vec4(at, 1.)).xyz; float up = smoothstep(uHigh.x - .02, uHigh.x + .02, c.y), b = fract((c.y + c.x * .42) / .034), ribs = up * (1. - smoothstep(uHigh.y - .015, uHigh.y + .015, c.y)), clear = smoothstep(.036, .046, spine); fat = mix(.0090, .0050, up);
      float layer = fract((deep + n1 * .0016) / .0068); vec3 sheet = vec3(.120, .0090, .0066) * (.72 + .5 * noise3(vec3(m * 420., deep * 90.))); sheet = mix(sheet, vec3(.31, .110, .075), smoothstep(.40, .49, abs(layer - .5)) * .75 * broad); col = mix(col, sheet, clear * .85);
      vec2 r = max(vec2(abs(b - .5) * .034 - .0040, abs(deep - .0205) - .0010), 0.); float rib = length(r) - .0040; if (ribs > .5 && rib < bone && clear > .1) { bone = rib; thick = .0050; }
      float wall = smoothstep(.0275, .0290, deep) * clear; vec4 o = cells(m / .044 + 3.), o2 = cells(m / .019 + 5.); float dome = sqrt(max(0., 1. - o.y * o.y * 1.6)), hole = .07 + .17 * o2.z * o2.z;
      vec3 lung = mix(vec3(.205, .040, .032), vec3(.120, .020, .017), n1) * (.62 + .55 * noise3(at * 330.) + .25 * n2); lung = mix(lung, vec3(.33, .135, .100), (1. - smoothstep(hole, hole + .07, o2.y)) * broad); lung = mix(lung, vec3(.034, .0020, .0016), (1. - smoothstep(hole - .06, hole - .02, o2.y)) * broad);
      vec3 gut = mix(vec3(.235, .066, .046), vec3(.150, .022, .017), smoothstep(.10, .30, o.x)) * (.80 + .35 * n2) * mix(.82, 1.15, o.w); gut = mix(gut, vec3(.052, .0046, .0036), 1. - smoothstep(.10, .26, o.y - .12 * o.z)); gut = mix(vec3(.030, .0020, .0016), gut, smoothstep(.02, .09, o.x));
      vec2 mz = c.xz - uHigh.zw; float heart = length(vec3((mz - vec2(.040, -.016)) * vec2(1., .82), (c.y - mix(uHigh.x, uHigh.y, .52)) * .78)) - .052 - (n1 - .5) * .012, pipe = length(mz - vec2(-.030, -.020)) - .0125, part = min(heart, abs(mz.y) - .020 + .02 * n1);
      lung = mix(lung, vec3(.045, .0050, .0044), 1. - smoothstep(0., .0060, part)); lung = mix(lung, mix(vec3(.30, .125, .080), vec3(.105, .0085, .0062) * (.7 + .5 * n2), smoothstep(-.0010, -.0030, heart)), 1. - smoothstep(-.0004, .0004, heart)); lung = mix(lung, mix(vec3(.34, .165, .115), vec3(.030, .0016, .0012), 1. - smoothstep(-.0034, -.0024, pipe)), 1. - smoothstep(-.0004, .0004, pipe));
      col = mix(col, mix(gut, lung, up), wall); h = mix(h, dome * mix(.0016, .0006, up), wall); col = mix(col, vec3(.30, .095, .066), smoothstep(.0262, .0274, deep) * (1. - smoothstep(.0280, .0292, deep)) * clear * .8);
      if (uBoneK[who] >= 16.) {
        vec2 q = vec2(dot(v, vec3(uChest[0][0], uChest[1][0], uChest[2][0])), dot(v, vec3(uChest[0][2], uChest[1][2], uChest[2][2]))) / thick0; q += (vec2(noise3(at * 75.), noise3(at * 75. + 5.)) - .5) * .30; float k = length(q * vec2(1.16, .80)) - 1. + .10 * smoothstep(0., .5, q.x + 1.2) , ch = length((q - vec2(-1.46, 0.)) * vec2(1.10, .86)), a = abs(ch - .60) - .16, sy = abs(q.y);
        vec2 t = vec2(q.x + 1.70, sy); float z = clamp(dot(t, vec2(-.24, .97)), 0., 1.95), wing = length(t - vec2(-.24, .97) * z) - .30 + .09 * sin(z * 2.4), thorn = length(q - vec2(clamp(q.x, -3.2, -2.1), 0.)) - .20 - .10 * smoothstep(-2.7, -3.2, q.x), arch = min(min(a, wing), thorn);
        float vb = min(k, max(arch, .44 - ch)) * thick0; if (vb < bone) { bone = vb; thick = k < arch ? thick0 * .26 : thick0 * .42; } if (ch < .46) { col = mix(vec3(.060, .0040, .0030), vec3(.30, .165, .100), 1. - smoothstep(.24, .31, ch)); h = 0.; }
      }
    } else if (limb == 1) {
      vec3 k = ((uHead * vec4(at, 1.)).xyz - uSkull.xyz) / uSkullR.xyz; float s = (length(k) - 1.) * uSkullR.z; fat = .0024;
      if (s < .0072) { float fold = min(abs(noise3(at * 120. + n1 * 3.) - .5) * 2., abs(k.z * uSkullR.z) / .004); col = s < 0. ? mix(vec3(.036, .008, .008), vec3(.150, .062, .050), smoothstep(.02, .20, fold)) : col; h = s < 0. ? smoothstep(0., .4, fold) * .0006 : 0.; if (s >= 0.) { bone = abs(s - .0036) - .0036; thick = .0036; } else bone = 9.; }
    } else if (limb == 6 || limb == 8) fat = .0055; else if (limb == 2 || limb == 4) fat = .0038; else fat = .0026;
    if (bone < .0012) {
      float ring = 1. - smoothstep(.30, .44, -bone / max(thick, 1e-4)), on = 1. - smoothstep(-w, w, bone); vec3 b = mix(vec3(.235, .062, .036) * (.45 + 1.1 * mix(.5, noise3(at * 1300.), fine)), vec3(.46, .35, .225) * (.84 + .24 * n2), ring);
      col = mix(col, vec3(.040, .0030, .0022), (1. - smoothstep(.0002, .0012, bone)) * .8); col = mix(col, b, on); h = mix(h, ring * .0004, on);
    }
    fat *= .60 + .85 * n1; vec4 lump = cells(m / .0026 + 11.); vec3 pale = mix(vec3(.40, .225, .100) * mix(1., .86 + .22 * smoothstep(0., .5, lump.x), fine), vec3(.21, .017, .010), saturate(.16 + .85 * smoothstep(.38, .78, n2 * .6 + n1 * .4))); float skin = .0017, at1 = skin + fat;
    col = mix(col, vec3(.29, .115, .075), (1. - smoothstep(at1, at1 + .0009, deep)) * .7); col = mix(col, pale, 1. - smoothstep(at1 - w, at1 + w, deep)); col = mix(col, vec3(.31, .115, .075), 1. - smoothstep(skin - w, skin + w, deep)); col = mix(col, vec3(.060, .0030, .0022), (1. - smoothstep(0., .0010, deep)) * .8);
    h = mix(h, smoothstep(0., .6, lump.x) * .00012 * fine + .0004, 1. - smoothstep(at1 - .0006, at1 + .0006, deep));
    float pool = smoothstep(.40, .72, n1 * .62 + n2 * .38 + .10 * uBleed); col = mix(col, vec3(.068, .0020, .0014), pool * .58); col *= vec3(.80, .66, .62);
    S.N = bumped(S.N0, h * (1. - .5 * pool)); { vec3 g = mat3(modelViewMatrix) * (wave(at * 95.) * .12 * broad + wave(at * 270.) * .05 * fine); S.Nw = normalize(S.N0 - g + S.N0 * dot(g, S.N0)); } S.col = col; S.rough = mix(.62, .46, pool); { float g = 1. - saturate(dot(S.N0, S.V)); S.film = mix(.10, .42, pool) * (1. - .85 * g * g) * mix(.35, 1., fine); S.Nw = normalize(S.Nw + S.V * .5 * g * g); } S.wet = 1.; S.ao = mix(.86, 1., smoothstep(0., .0004, h)); S.cav = .55; S.thin = 0.; S.curve = 14.; S.metal = 0.; S.f0 = vec3(.022);
    float ch = uChar[who]; if (ch > 0.) { ch = smoothstep(.12, .62, ch * 1.2 - .30 + (n1 * .6 + n2 * .4) * .5 * step(ch, .999)); S.col = mix(S.col, mix(S.col * vec3(.55, .42, .38), mix(vec3(.034, .017, .011), vec3(.011, .0098, .0092), smoothstep(.35, .65, n2)) * (.6 + .8 * n3), smoothstep(.15, .75, ch)), ch); S.film *= 1. - ch; S.rough = mix(S.rough, .80, ch); S.wet *= 1. - ch; S.cav = mix(S.cav, .35, ch); }
  }`,
  end: 'c += S.col * RECIPROCAL_PI * max(0., 1.4 - max(lightD.r, max(lightD.g, lightD.b))) * vec3(1., .80, .75); { float t = max(c.r, max(c.g, c.b)); if (t > 1.2) c *= (1.2 + (t - 1.2) * .18) / t; }',
}

export const COUNT = {
  vertex: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }',
  fragment: 'void main() { gl_FragColor = vec4(gl_FrontFacing ? 1. : -1., 0., 0., 0.); }',
  quad: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
  rows: `varying vec2 vUv; uniform sampler2D tFrom; uniform vec2 uDot; void main() { vec2 best = vec2(99.);
for (int i = -22; i <= 22; i++) { vec2 c = texture2D(tFrom, vUv + vec2(uDot.x * float(i), 0.)).rg; float a = clamp(c.r, 0., 1.), y = abs(float(i)); if (a < .995) best.x = min(best.x, y + a - .5); if (a > .005) best.y = min(best.y, y - a + .5); } gl_FragColor = vec4(best, 0., 1.); }`,
  columns: `varying vec2 vUv; uniform sampler2D tFrom; uniform vec2 uDot; float both(float h, float y) { return h > 0. ? sqrt(h * h + y * y) : y + h; }
void main() { vec2 best = vec2(99.); for (int i = -22; i <= 22; i++) { vec2 h = texture2D(tFrom, vUv + vec2(0., uDot.y * float(i))).rg; float y = abs(float(i)); best = min(best, vec2(both(h.x, y), both(h.y, y))); } gl_FragColor = vec4(best.x > 0. ? best.x : -best.y, 0., 0., 1.); }`,
}
