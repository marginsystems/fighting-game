import type { Chapter } from '../shared/glsl.ts'

type Family = Record<'vtop' | 'vertex' | 'top' | 'cut' | 'hurt' | 'end', (kind: string) => string>

const guard = (text: string) => `#ifndef CASTER\n${text}\n#endif\n`

const ORB = `const vec3 gOrb = vec3(0.0200, 1.7271, 0.0000), gOrbR = vec3(0.1040, 0.1082, 0.1040);
mat3 gFace(vec3 eye) {
  vec3 vr = normalize(eye - gOrb + vec3(1e-5, 0., 0.));
  float az = atan(vr.z, vr.x + 1e-6), el = asin(clamp(vr.y, -1., 1.));
  float ca = az - 0.1400 * sin(az - 1.2217), ce = clamp(el, -1.1, 1.1) * .85;
  vec3 fc = vec3(cos(ca) * cos(ce), sin(ce), sin(ca) * cos(ce)), rt = normalize(cross(vec3(0., 1., 0.), fc));
  return mat3(rt, cross(fc, rt), fc);
}`

const VTOP = `\n#ifndef CASTER
varying vec3 vGEye;
#endif
${ORB}
const ivec4 gArmAt[8] = ivec4[8](ivec4(-367, 14926, -2008, 8), ivec4(-450, 14946, -4575, 9), ivec4(-364, 14932, -7274, 10), ivec4(-340, 14840, -8520, 20), ivec4(-367, 14926, 2008, 32), ivec4(-450, 14946, 4575, 33), ivec4(-364, 14932, 7274, 34), ivec4(-340, 14840, 8520, 44)); const float gArmR[4] = float[4](.115, .060, .055, .050);`
const VERT = `{ int gi = int(skinIndex.x + .5); vec4 gq = texelFetch(uPose, ivec2(gi, 0), 0); vec3 gt = texelFetch(uPose, ivec2(gi, 1), 0).xyz;
  bool gr = uv.y < .0625 && uv.x > .125;
  #ifndef CASTER
  vGEye = turn(vec4(-gq.xyz, gq.w), (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz - gt);
  #endif
  if (gr) {
    #ifdef CASTER
    transformed = turn(gq, position) + gt;
    #else
    mat3 gm = gFace(vGEye) * transpose(mat3(vec3(0.93969, 0.00000, -0.34202), vec3(0., 1., 0.), vec3(0.34202, 0.00000, 0.93969)));
    transformed = turn(gq, gOrb + gm * (position - gOrb)) + gt; objectNormal = turn(gq, gm * normal);
    #endif
    vec3 go = turn(gq, gOrb) + gt, gv = transformed - go; float gd = 1.;
    for (int s = 0; s < 2; s++) {
      vec3 ga = vec3(0.);
      for (int i = 0; i < 4; i++) {
        int k = s * 4 + i; vec3 gb = turn(texelFetch(uPose, ivec2(gArmAt[k].w, 0), 0), vec3(gArmAt[k].xyz) * 1e-4) + texelFetch(uPose, ivec2(gArmAt[k].w, 1), 0).xyz;
        if (i > 0) { vec3 d = gb - ga, w = transformed - ga; float h = clamp(dot(w, d) / max(dot(d, d), 1e-6), 0., 1.); gd = min(gd, length(w - d * h) - mix(gArmR[i - 1], gArmR[i], h)); }
        ga = gb;
      }
    }
    transformed = go + gv * mix(1., 0.0936 / max(length(gv), 1e-4), 1. - smoothstep(0., .05, gd));
  } }`
const HIDE = `\n#if defined(CASTER) && !defined(FLOOR)
if (uv.y < .0625 && uv.x > .125) transformed = vec3(0., -50., 0.);
#endif
`

const TOP = `varying vec3 vGEye; vec4 gGrok = vec4(0.); vec2 gCoat = vec2(0.); vec3 gVoid = vec3(0.); float gKind = 0.; ${ORB}
const vec3 gCore = vec3(0.1220, 1.4050, 0.0000), gCoreN = vec3(0.9950, 0.0995, 0.0000); const float gCoreR = 0.0560;
const vec2 gSlash = vec2(0.7660, 0.6428);
vec3 gHeat(float k) { return mix(vec3(1., .42, .08), mix(vec3(1., .66, .26), vec3(1., .88, .66), saturate((k - 2.) / 5.)), saturate(k / 2.5)); }
float gLine(float d, float w, float px) { float ww = max(w, px * .9); return (1. - smoothstep(ww - px * .7, ww + px * .7, abs(d))) * saturate(w / ww + .15) * step(1e-5, w); }`

const SURFACE = `{
  vec4 gk = texture2D(tMask, vMap);
  float coat = saturate((gk.a - .8) / .2), strip = step(vMap.y, .0625);
  float orb = strip * step(vMap.x, .0625), core = strip * step(.0625, vMap.x) * step(vMap.x, .125), ring = strip * step(.125, vMap.x);
  float seam = saturate(gk.r / .45) * step(gk.r, .49), hot = saturate((gk.r - .5) * 2.) * step(.49, gk.r);
  seam = max(seam, step(.47, gk.r));
  float lit = gk.g * step(gk.b / max(gk.g, .05) * 1.25 - .12, uOwn2.w) * step(.05, uOwn2.w);
  gKind = orb + 2. * core + 3. * ring;
  if (orb > .5) {
    mat3 B = gFace(vGEye); vec3 q = vRest - gOrb, e = vGEye - gOrb, ray = q - e;
    vec3 hit = e + ray * (dot(e, B[2]) / max(-dot(ray, B[2]), 1e-4));
    vec2 l = vec2(dot(hit, B[0]), dot(hit, B[1]));
    float R = gOrbR.x, rr = length(l) / R;
    vec2 m = vec2(dot(l, gSlash), dot(l, vec2(-gSlash.y, gSlash.x)));
    float a = m.x / R, d = m.y, px = max(fwidth(d), 2e-5);
    float lens = pow(saturate(1. - abs(a - .08) * .95), 1.2);
    float w = (0.0056 + .0012 * uOwn2.y + .0012 * uOwn2.z) * (.55 + 1.25 * lens) * (1. + .18 * a);
    float cut_ = gLine(d, w, px), inner = gLine(d, w * .45, px);
    float glow = exp(-max(abs(d) - w, 0.) / .0025) * .4 + exp(-max(abs(d) - w, 0.) / .01) * .05;
    float an = atan(m.y, m.x + 1e-6), side2 = .5 + .5 * cos(an * 2. - .9);
    float pr = max(fwidth(rr), .004);
    float photon = gLine(rr - .965, .009, pr) * (.08 + 1.1 * side2 * side2);
    float limb = smoothstep(.8, 1.03, rr); limb *= limb * limb;
    vec2 deep = l / R + vec2(dot(e / length(e), B[0]), dot(e / length(e), B[1])) * .5;
    float sw = atan(deep.y, deep.x + 1e-6) + 5. * rr - uTime * .5;
    float streak = noise3(vec3(cos(sw) * 2.2, sin(sw) * 2.2, rr * 9.)) * noise3(vec3(cos(sw) * 5., sin(sw) * 5., rr * 22. + 3.));
    float swirl = smoothstep(.18, .5, streak) * smoothstep(.45, .95, rr) * (.3 + .7 * side2);
    float boost = 1. + .45 * uOwn2.y + 1. * uOwn2.z;
    gVoid = vec3(cut_ * 2.6000 * (.75 + .5 * lens) + inner * 1.6, glow * 1.4 + (photon * 1.5 + limb * (.03 + .16 * side2) + swirl * .22 * 0.6000) * 0.8000, boost);
    hot = seam = lit = 0.;
    S.col = vec3(0.); S.metal = 0.; S.rough = .08; S.N = S.N0; S.cav = 1.; S.ao = 1.;
  }
  if (core > .5) {
    vec3 q = vRest - gCore, cx = normalize(cross(vec3(0., 1., 0.), gCoreN)), cy = cross(gCoreN, cx);
    vec2 l = vec2(dot(q, cx), dot(q, cy)) / gCoreR; float rr = length(l), pr = max(fwidth(rr), .01);
    vec2 m = vec2(dot(l, gSlash), dot(l, vec2(-gSlash.y, gSlash.x)));
    float an = atan(m.y, m.x + 1e-6), side2 = .5 + .5 * cos(an - 2.2);
    float disc = 1. - smoothstep(.50 - pr, .50 + pr, rr);
    float photon = gLine(rr - .53, .035, pr) * (.45 + .8 * side2);
    float sw = an + 4.5 * rr - uTime * 1.2;
    float streak = noise3(vec3(cos(sw) * 1.8, sin(sw) * 1.8, rr * 7.)) * .65 + noise3(vec3(cos(sw) * 4., sin(sw) * 4., rr * 15.)) * .35;
    float acc = (1. - disc) * smoothstep(1.02, .55, rr) * smoothstep(.25, .75, streak) * (.35 + .9 * side2);
    float w = .075 * pow(saturate(1. - m.x * m.x), .8) * (1. + .3 * uOwn2.y);
    float cut_ = gLine(m.y, w, pr), glow = exp(-max(abs(m.y) - w, 0.) / .08) * saturate(1. - m.x * m.x) * .4;
    float boost = 1. + .9 * uOwn2.y + 1.6 * uOwn2.z;
    gVoid = vec3((cut_ * 3.2 + photon * 2.2) * 1.0000, (acc * 1.8 + glow * 1.5) * 1.0000, boost);
    hot = seam = lit = 0.;
    S.col = vec3(0.); S.metal = 0.; S.rough = .2; S.N = S.N0; S.cav = .3; S.ao = 1.;
  }
  gGrok = vec4(seam, hot, lit, 0.); gCoat = vec2(coat, max(orb, core));
  float on = max(max(hot, lit), seam * (.3 + .7 * uOwn2.y));
  S.col *= 1. - .6 * on;
  S.rough = max(mix(S.rough, orm.g, coat), .12);
  S.f0 = mix(S.f0, vec3(.06), coat * (1. - S.metal));
  S.film = coat * 0.7000; S.Nw = normalize(mix(S.N, S.N0, .6));
  S.ao = max(S.ao, .12);
  if (ring > .5) { S.ao = max(S.ao, .85); if (gk.g > .5 && lit < .5) { S.col = vec3(.42, .30, .14); S.metal = 1.; S.f0 = S.col; S.rough = .3; } }
  if (gCoat.y > .5) { S.rough = .1; S.f0 = vec3(.04); S.film = 0.; }
}`
const LIGHT = `{
  float hot = uOwn2.y, flare = uOwn2.z, coat = gCoat.x;
  vec3 R = inverseTransformDirection(reflect(-S.V, S.Nw), viewMatrix);
  float fr = pow(1. - nv, 4.), soft = mix(.35, .05, coat);
  float band_ = smoothstep(.15 - soft, .55 + soft, R.y) * .8 + (1. - smoothstep(0., .12 + soft, abs(R.y - .08))) * .5;
  float side_ = smoothstep(.55 - soft, .9, abs(R.x * .8 + R.z * .6)) * smoothstep(-.3, .3, R.y) * .6;
  float lvl = .35 + .65 * saturate(luminance(amb) * 2. + .3);
  vec3 env = mix(vec3(.02, .018, .016), vec3(.95, .93, .9), saturate(band_ + side_)) * lvl;
  if (gCoat.y > .5) {
    float sp = luminance(lightS);
    vec3 keep = mix(vec3(sp), lightS, .5) * smoothstep(.04, .5, sp); keep = keep / (1. + sp * 1.5);
    vec3 rv = reflect(-S.V, S.N0);
    vec2 wq = (rv.xy - vec2(-.42, .58)) * vec2(1.8, 4.5); float win = 1. - smoothstep(.3, 1., length(wq));
    float sheen = smoothstep(.3, 1., rv.y) * .03 + win * .07;
    c = gKind < 1.5 ? (keep * .6 + vec3(.92, .94, 1.) * sheen * lvl) * 0.4500 + vec3(.9, .92, 1.) * pow(1. - nv, 5.) * .10 * lvl : vec3(0.);
    float far_ = mix(.42, 1.15, smoothstep(1.8, 5., near)) / (1. + mix(.9, .2, smoothstep(1.8, 5., near)) * (gVoid.z - 1.));
    float k1 = gVoid.x * gVoid.z, k2 = gVoid.y * gVoid.z;
    c += (gHeat(k1 * 1.1 + 1.) * k1 + gHeat(k2 * 1.2) * k2) * far_ * uOwn2.x;
  } else {
  vec3 refl = mix(vec3(.04 + .04 * coat + .6 * fr), S.col * (.6 + .4 * fr), S.metal);
  float strip2 = (1. - smoothstep(.02, .06 + soft, abs(R.x * .6 - R.z * .8 - .3))) * smoothstep(-.1, .2, R.y) * coat;
  env += vec3(.9, .9, .92) * strip2 * .7 * lvl;
  c += env * refl * mix(.35, 1., max(coat, S.metal * (1. - S.rough))) * S.ao * 0.8000;
  float rim = pow(1. - saturate(dot(S.N0, S.V)), 3.);
  c += vec3(1., .93, .85) * rim * 0.3000 * (.25 + .75 * S.ao) * (.4 + .6 * saturate(wn.y * .5 + .6));
  { float m = max(c.r, max(c.g, c.b)); if (m > 1.2) c *= (1.2 + 1.2 * (1. - exp(-(m - 1.2) / 1.2))) / m; }
  float run = .85 + .15 * sin(uTime * 4. - vRest.y * 30. + abs(vRest.z) * 25.);
  float k = gGrok.x * (0.4000 * (.4 + .6 * gGrok.x) + 3.4 * hot * hot + 4. * flare) * run + gGrok.y * (2.2000 + 2.2 * hot + 4.5 * flare) + gGrok.z * (3.5 + 3. * flare);
  if (gKind > 2.5) k *= 1.7 * mix(.55, 1.15, smoothstep(1.8, 5., near)) / (1. + .5 * hot);
  c += gHeat(k * 1.1 + .8 * gGrok.y) * k * uOwn2.x;
  }
}`

export const grokChapter = (family: Family): Chapter => ({
  ...family,
  vtop: (kind) => family.vtop(kind) + (kind === 'metal' ? VTOP : ''),
  vertex: (kind) => family.vertex(kind) + (kind === 'metal' ? VERT + HIDE : ''),
  top: (kind) => family.top(kind) + (kind === 'metal' ? guard(TOP) : ''),
  cut: (kind) => (kind === 'metal' ? '' : family.cut(kind)),
  hurt: (kind) => family.hurt(kind) + (kind === 'metal' ? SURFACE : ''),
  end: (kind) => {
    const base = family.end(kind).replace(/if \(uOwn2\.x > 0\.\) c \+= texture2D\(tGlow, vMap\)[^;]*;/, '{}')
    return kind === 'metal' ? base + LIGHT : base
  },
})
export const GROK_AFTER: Chapter = {}
export const ORBIT = { at: [0.02, 1.7271, 0], shrunk: 0.6088 }
