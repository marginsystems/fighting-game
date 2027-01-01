import { MOVE, NOISE } from './glsl.ts'

const REGION = `
uniform vec4 uXa, uXb, uXk, uXl; uniform float uXpass;
float xrayAt(vec3 w, vec3 r) {
  float n = noise3(r * 15.) * .62 + noise3(r * 43. + 3.1) * .28 + noise3(r * 120. + 7.7) * .10 - .5;
  if (uXb.w > .5) return (uXk.y * 1.9 - .95 - n * 1.6) * 3.;
  vec3 ab = uXb.xyz - uXa.xyz, v = w - uXa.xyz; float d = length(v - ab * clamp(dot(v, ab) / max(dot(ab, ab), 1e-6), 0., 1.));
  return (uXa.w - d) / .05 + n * 1.7;
}`
const INSIDE = `
vec3 inside(vec3 N, vec3 V, vec3 P, float ao, float wrap, out float gloss) {
  vec3 a = normalize(vec3(-.55, .70, .46)), b = normalize(vec3(.80, -.10, .50)), c = normalize(vec3(.45, .45, -.77)), l = (viewMatrix * vec4(uXl.xyz, 1.)).xyz - P; float far = length(l); l /= max(far, 1e-3);
  float da = clamp((dot(N, a) + wrap) / (1. + wrap), 0., 1.), db = clamp((dot(N, b) + .3) / 1.3, 0., 1.), dc = clamp((dot(N, c) + .1) / 1.1, 0., 1.), dl = clamp((dot(N, l) + .4) / 1.4, 0., 1.), near = uXl.w / (1. + far * far * 60.);
  gloss = pow(clamp(dot(N, normalize(a + V)), 0., 1.) + 1e-4, 52.) + pow(clamp(dot(N, normalize(c + V + 1e-4)), 0., 1.) + 1e-4, 22.) * .55;
  return vec3(1.10, 1.03, .94) * da * da * 1.22 + vec3(.74, .76, .78) * db * .13 + vec3(1.05, .60, .32) * dc * .60 + vec3(1.25, .58, .26) * dl * near * (.35 + .65 * ao) + vec3(.115, .085, .070) * ao;
}
vec3 bump(vec3 N, vec3 P, float h, float k) {
  vec3 dx = dFdx(P), dy = dFdy(P), r1 = cross(dy, N), r2 = cross(N, dx); float det = dot(dx, r1); vec3 b = abs(det) * N - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
  return dot(b, b) > 1e-24 ? normalize(mix(N, normalize(b), k)) : N;
}`

export const BONE = {
  vertex: `
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D tBones, tCrack; uniform float uPieces; attribute vec4 own, tint;
#ifdef SPLINTER
attribute vec4 aAt, aGo, aSpin, aSize; uniform float uClock;
#endif
varying vec3 vAt, vN, vP, vW; varying vec4 vTint; flat varying int vNode, vPiece;
vec3 turn(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main() {
  vec3 p = position, n = normal; vPiece = 0; vNode = 0; vTint = vec4(1., .2, 0., 1.); bool gone = false; vec4 carry = vec4(0.);
  #ifdef SPLINTER
  float t = max(0., uClock - aSize.w), run = (1. - exp(-t * 5.)) / 5.; vec4 q = vec4(normalize(aSpin.xyz + 1e-4) * sin(aSpin.w * run * 2.5 + aSpin.x * 3.), cos(aSpin.w * run * 2.5 + aSpin.x * 3.)); gone = aSize.x < 1e-5 || uClock < aSize.w;
  p = turn(q, position * vec3(aSize.y, aSize.x, aSize.z)); n = normalize(turn(q, normal / vec3(aSize.y, aSize.x, aSize.z))); vAt = position * .02 + aAt.xyz; p += aAt.xyz + aGo.xyz * run + vec3(0., -.03 * t * t / (1. + t * 2.), 0.); carry = vec4(aAt.w, aAt.w, 0., 0.);
  #else
  carry = own; carry.z /= 255.; vNode = int(own.w + .5); vAt = p; vTint = tint; int many = int(texelFetch(tCrack, ivec2(0, vNode), 0).x + .5);
  if (uPieces < .5) gone = many > 0;
  else {
    vPiece = gl_InstanceID; gone = vPiece >= many;
    vec3 hold = texelFetch(tCrack, ivec2(7 + vPiece, vNode), 0).xyz, go = texelFetch(tCrack, ivec2(13 + vPiece, vNode), 0).xyz; vec4 q = texelFetch(tCrack, ivec2(19 + vPiece, vNode), 0); p = turn(q, p - hold) + hold + go; n = turn(q, n);
  }
  #endif
  ivec2 b = ivec2(carry.xy + .5); vec4 q0 = texelFetch(tBones, ivec2(b.x, 0), 0), q1 = texelFetch(tBones, ivec2(b.y, 0), 0), t0 = texelFetch(tBones, ivec2(b.x, 1), 0), t1 = texelFetch(tBones, ivec2(b.y, 1), 0); gone = gone || t0.w > .5;
  p = mix(turn(q0, p) + t0.xyz, turn(q1, p) + t1.xyz, carry.z); n = mix(turn(q0, n), turn(q1, n), carry.z);
  vec4 w = modelMatrix * vec4(p, 1.), v = viewMatrix * w; vW = w.xyz; vP = v.xyz; vN = normalMatrix * n; gl_Position = gone ? vec4(2., 2., 2., 1.) : projectionMatrix * v;
}`,
  fragment: `
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D tCrack; uniform float uPieces; uniform int uSkull; varying vec3 vAt, vN, vP, vW; varying vec4 vTint; flat varying int vNode, vPiece;
${NOISE}${REGION}${INSIDE}
void main() {
  float px = length(fwidth(vAt)), e = 1., heat = 0., open = 1.; vec3 V = normalize(-vP), N = normalize(vN + 1e-5); bool inner = false;
  #ifdef SPLINTER
  heat = uXk.z;
  #else
  if (xrayAt(vW, vAt) < -.6) discard;
  if (uPieces > .5) {
    vec4 k = texelFetch(tCrack, ivec2(0, vNode), 0); int many = int(k.x + .5), mine = -1; float first = 9., second = 9.; heat = k.y; open = k.z;
    vec3 q = vAt + (vec3(noise3(vAt * 95.), noise3(vAt * 95. + 5.3), noise3(vAt * 95. + 9.7)) - .5) * k.w + (vec3(noise3(vAt * 310.), noise3(vAt * 310. + 5.3), noise3(vAt * 310. + 9.7)) - .5) * k.w * .42;
    for (int i = 0; i < 6; i++) { if (i >= many) break; vec4 s = texelFetch(tCrack, ivec2(1 + i, vNode), 0); float d = s.w > 0. ? s.w : distance(q, s.xyz); if (d < first) { second = first; first = d; mine = i; } else second = min(second, d); }
    e = (second - first) * .5; if (mine != vPiece || e < .0005 * open) discard;
  }
  inner = !gl_FrontFacing; if (inner) N = -N;
  #endif
  float nv = clamp(dot(N, V), 0., 1.), ao = pow(clamp(vTint.r, 0., 1.) + 1e-4, 1.35), holes = vTint.g, tooth = smoothstep(.4, .8, vTint.b), soft = (1. - smoothstep(.6, .9, vTint.a)) * (1. - tooth);
  float fine = 1. - smoothstep(.0007, .0022, px), pore = noise3(vAt * 520.) * .55 + noise3(vAt * 1150.) * .45, pit = smoothstep(.50, .30, pore) * holes * fine * (1. - tooth), grain = noise3(vAt * (vNode == uSkull ? vec3(260.) : vec3(700., 60., 700.))) - .5;
  N = bump(N, vP, (pore * holes * .0009 + grain * .00022) * fine * (1. - tooth) * (1. - soft), .85);
  float old = noise3(vAt * 21.) * .6 + noise3(vAt * 63.) * .4, wet = noise3(vAt * 30. + 11.) * .55 + noise3(vAt * 88. + 4.) * .30 + noise3(vAt * 240.) * .15; vec3 col = mix(vec3(.72, .605, .455), vec3(.50, .350, .205), smoothstep(.40, .78, old) * .7 + holes * .20); col *= 1. + grain * .20 * fine;
  float blood = clamp((1. - ao) * .95 + pit * .55 + smoothstep(.54 - holes * .10, .80, wet) * (.62 - .34 * ao), 0., .94) * (1. - tooth * .8); col = mix(col, vec3(.70, .64, .54), soft * .65); col = mix(col, vec3(.235, .034, .018), blood * mix(1., .55, soft)); col = mix(col, vec3(.80, .75, .64), tooth);
  if (inner) { col = mix(vec3(.20, .030, .016), vec3(.40, .13, .07), pore); ao = .45; }
  float wall = 1. - smoothstep(.0012, .0042, e); if (uPieces > .5) col = mix(col, inner ? vec3(.74, .58, .40) : vec3(.80, .66, .48), wall * .85);
  float shine, deep = clamp((-vP.z + (viewMatrix * vec4(uXl.xyz, 1.)).z) / .15 * .5 * (uXb.w > .5 ? .45 : 1.) + .30, 0., 1.); vec3 light = inside(N, V, vP, ao, .22, shine), c = col * light * mix(.30, 1., ao) + vec3(1., .92, .80) * shine * (mix(.09, .30, max(tooth, soft)) + blood * .16) * ao;
  float rim = pow(1. - nv + 1e-4, 2.6), near = uXl.w * exp(-distance(vW, uXl.xyz) * 5.); c = mix(c, col * vec3(1.25, .62, .30) * (.45 + .9 * near), rim * .55 * (1. - wall)); c *= mix(vec3(1.), vec3(.27, .085, .050), smoothstep(.12, .85, deep) * .94);
  float some = smoothstep(.42, .72, noise3(vAt * 120. + 2.) * .65 + noise3(vAt * 420.) * .35), ember = (exp(-e * e / 3.2e-6) * .85 + .15 * exp(-e / .004)) * (.04 + 1.05 * some * some); if (uPieces > .5) { c *= mix(vec3(1.), vec3(.50, .16, .10), (1. - smoothstep(.0004, .0026, e)) * (1. - some * .6) * .85); c += vec3(1.75, .52, .11) * ember * heat; }
  #ifdef SPLINTER
  c = c * 1.05 + vec3(1.1, .34, .08) * heat * smoothstep(.55, .85, noise3(vAt * 900.)) * .7;
  #endif
  gl_FragColor = vec4(max(c, 0.), 1.);
}`,
}

export const FLESH = {
  vertex: `
#include <common>
#include <morphtarget_pars_vertex>
varying vec3 vRest, vN, vP, vW; varying vec4 vFibre; varying float vBag; attribute vec4 fibre; uniform float uDeep; uniform vec3 uSkullAt;
${MOVE}
void main() { vec3 objectNormal = normal, transformed = position;
#include <morphtarget_vertex>
  transformed -= normal * fibre.w * uDeep; move(transformed, objectNormal); vRest = position; vFibre = fibre; vBag = dot(normal, normalize(position - uSkullAt + 1e-5)); vec4 w = modelMatrix * vec4(transformed, 1.), v = viewMatrix * w; vW = w.xyz; vP = v.xyz; vN = normalMatrix * objectNormal; gl_Position = projectionMatrix * v; }`,
  fragment: `
varying vec3 vRest, vN, vP, vW; varying vec4 vFibre, vFlesh; varying float vBag; uniform float uWall; uniform vec3 uHeadAt;
${NOISE}${REGION}${INSIDE}
void main() {
  float head = smoothstep(.4, .8, vFlesh.z); if (vFlesh.w > .5 || (head > .5 && (vBag < .3 || (uWall > .5 && vP.z > (viewMatrix * vec4(uHeadAt, 1.)).z)))) discard;
  float at = uWall > .5 ? 1. : xrayAt(vW, vRest); if (at <= 0.) discard;
  vec3 V = normalize(-vP), N = normalize(vN + 1e-5); if (uWall > .5) N = -N;
  vec3 q = vFibre.xyz; float px = length(fwidth(vRest)), fine = 1. - smoothstep(.0005, .0022, px), bundle = noise3(q * 58. + noise3(vRest * 6.) * .45), broad = 1. - smoothstep(.0016, .0050, px), strand = mix(.5, noise3(q * 150. + 3.), broad), thread = mix(.5, noise3(q * 620. + 8.), fine), line = 1. - smoothstep(.0, .10, abs(bundle - .5)), sinew = smoothstep(.60, .84, noise3(q * 24. + 7.) * .7 + noise3(vRest * 11.) * .3);
  N = bump(N, vP, (abs(bundle - .5) * .026 + strand * .0024 + thread * .00045) * (uWall > .5 ? .5 : 1.) * broad, .8); float nv = clamp(dot(N, V), 0., 1.), side = 1. - clamp(abs(dot(normalize(vN + 1e-5), V)), 0., 1.), shine;
  float wide = noise3(vRest * 17. + 2.) * .6 + noise3(vRest * 51.) * .4; vec3 col = mix(vec3(.105, .012, .010), vec3(.365, .062, .040), clamp(strand * .55 + thread * .45 + (wide - .5) * .7, 0., 1.)); col = mix(col, vec3(.47, .265, .190), clamp(sinew * .55 * (.45 + thread * .8) + smoothstep(.55, .80, wide) * .16, 0., 1.)); col *= mix(1., .24, line);
  vec3 c = col * inside(N, V, vP, .7, .20, shine) + vec3(1., .82, .70) * shine * (.07 + .34 * thread);
  if (uWall > .5) { gl_FragColor = vec4(max(c * vec3(.46, .34, .32), 0.), 1.); return; }
  float a = mix(.13, .90, pow(side + 1e-4, 1.15)) * mix(.45, 1.35, strand) * mix(.75, 1.25, thread) * mix(1., .55, line) + sinew * .12 + shine * .10; a = clamp(a, 0., .94) * smoothstep(0., .7, at) * uXk.w * mix(1., .42, head); gl_FragColor = vec4(max(c, 0.) * a, a);
}`,
}

const FILM: Record<string, [number, number]> = {
  skin: [0.045, 0.4],
  cloth: [0.03, 0.26],
  leather: [0.04, 0.3],
  metal: [0.1, 0.46],
  eyes: [0.42, 0.62],
  teeth: [0.3, 0.5],
}
export const LAYERS = [0, 0.1, 0.45, 0],
  SHELL = [0.34, 0.7, 0.08, 0.96]
export const CHAPTERS = {
  top: (kind: string): string =>
    `#ifndef CASTER\n${REGION}${kind === 'hair' ? '\nuniform float uXhair; uniform vec4 uXglass, uXhead;' : ''}\n#endif`,
  cut: (kind: string): string => `
  #ifndef CASTER
  float xv = -1.; if (uXk.x > .5) { xv = xrayAt(${kind === 'hair' ? 'uXa.xyz + (vWorldAt - uXa.xyz) * uXhair' : 'vWorldAt'}, vRest); if (uXpass < .5 ? xv > .02 : xv <= 0.) discard; if (uXpass > 1.5) { gl_FragColor = vec4(0.); return; } }
  #endif`,
  end: (kind: string): string => `
  #ifndef CASTER
  if (uXk.x > .5) {
    vec3 n = normalize(vNormal + 1e-5), v = normalize(vViewPosition); float side = 1. - clamp(abs(dot(n, v)), 0., 1.), blow = uXl.w * exp(-distance(vWorldAt, uXl.xyz) * 4.2), torn = noise3(vRest * 85.) * .6 + noise3(vRest * 230.) * .4;
    vec3 leak = vec3(.95, .27, .07) * blow * exp(min(xv, 0.) * 1.3);
    if (uXpass > .5) {
      float open = smoothstep(0., .95, xv + (torn - .5) * .30 * smoothstep(0., .25, xv)) * uXk.w, thin = ${kind === 'hair' ? 'max(mix(uXglass.x, uXglass.y, side * side), uXglass.w * smoothstep(.085, .115, length(cross(-vViewPosition - (viewMatrix * vec4(uXhead.xyz, 1.)).xyz, v)) / uXhead.w))' : `mix(${FILM[kind].map((x) => x.toFixed(3)).join(', ')}, side * side)`}, a = mix(1., thin, open)${kind === 'hair' ? ' * a' : ''}, ash = open * (1. - open) * 4.;
      vec3 dry = max(c - lightS, 0.) * (1. + leak * (1. - open)) * mix(1., .60, ash * torn), wet = lightS * mix(1. + leak * (1. - open), vec3(.40), open), warm = vec3(1.0, .40, .13) * (pow(side + 1e-4, 3.) * (.10 + .52 * blow) * open + ash * (.03 + .16 * blow) * torn)${kind === 'skin' ? '' : kind === 'hair' ? ' * uXglass.z' : ' * .45'};
      gl_FragColor = vec4(dry * a + wet * max(a, .55 * open)${kind === 'hair' ? ' * a' : ''} + warm, a); return;
    }
    c += c * leak;
  }
  #endif`,
}
