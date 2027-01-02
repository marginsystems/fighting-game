import { AIR } from './shade.ts'

export const FAR_VERT = `
${AIR}
attribute vec4 color; varying vec3 vP, vWay; varying vec2 vUv; varying vec4 vC, vAir;
#if defined(MAPPED)
attribute vec2 uv1; varying vec2 vL;
#elif defined(DOTS)
attribute vec4 cool, hot; varying vec3 vCool, vHot;
#else
attribute float ao; varying float vA;
#endif
void main() {
  vec4 w = modelMatrix * vec4(position, 1.); w.y = max(w.y, .001); vP = w.xyz; vWay = mat3(modelMatrix) * normal; vUv = uv; vC = color; float t = haze(vP); vAir = vec4(airLight(vP, t), t);
#if defined(MAPPED)
  vL = vec2(uv1.x, 1. - uv1.y);
#elif defined(DOTS)
  vCool = cool.rgb * cool.rgb * sqrt(cool.rgb); vHot = hot.rgb * hot.rgb * sqrt(hot.rgb);
#else
  vA = ao;
#endif
  gl_Position = projectionMatrix * viewMatrix * w;
}`

export const farFragment = (reflect: string): string => `
${AIR}${reflect}
varying vec3 vP, vWay; varying vec2 vUv; varying vec4 vC, vAir; uniform int uSort;
uniform sampler2D tC, tM; uniform float uTile, uMetal, uGrey; uniform vec3 uTint; uniform vec2 uRough;
#if defined(MAPPED)
uniform sampler2D tCool, tHot; uniform vec2 uRange; varying vec2 vL;
#elif defined(DOTS)
uniform vec2 uRange; varying vec3 vCool, vHot;
#else
varying float vA; uniform vec3 uCube[12];
vec3 cube(vec3 n) { vec3 s = n * n; int x = n.x < 0. ? 1 : 0, y = n.y < 0. ? 3 : 2, z = n.z < 0. ? 5 : 4; return nightCool(uCube[x] * s.x + uCube[y] * s.y + uCube[z] * s.z) + nightHot(uCube[x + 6] * s.x + uCube[y + 6] * s.y + uCube[z + 6] * s.z); }
#endif
void main() {
  vec3 n = normalize(vWay), v = normalize(cameraPosition - vP), alb = uTint, m = vec3(1., .6, 0.); vec2 uv = vUv / uTile; vec4 tone = clamp(vC, 0., 1.); float cover = 1.;
#ifdef CUT
  if (uSort != 1) m = texture2D(tM, uv).rgb;
#endif
  if (uSort != 1) {
#ifndef CUT
    m = textureLod(tM, uv, 20.).rgb;
#endif
    vec3 pic = textureLod(tC, uv, 20.).rgb; float pale = dot(pic, vec3(.2126, .7152, .0722)); alb = mix(vec3(pale), pic, uGrey) * uTint;
    if (uSort == 2) alb = mix(mix(vec3(pale), pic, .88) * 1.2, alb * .65, smoothstep(.045, .125, pale));
  }
#ifdef CUT
  cover = m.r; if (cover < .02) discard;
#endif
  float grime = smoothstep(.70 - tone.r * .9, 1.45 - tone.r * .9, .86), rough = clamp(mix(mix(uRough.x, uRough.y, m.g), .92, grime * .7), .05, 1.), metal = m.b * uMetal * (1. - grime * .8) * (1. - tone.a), black = smoothstep(.06, .40, tone.b);
  alb *= .80 + .40 * tone.g; alb = mix(alb, vec3(.046, .043, .040), grime * .66); alb = mix(alb, vec3(.014, .013, .012), tone.a * .5) * (1. - .82 * black); rough = mix(rough, .85, black * .7);
#if defined(MAPPED)
  vec3 c = texture2D(tCool, vL).rgb, h = texture2D(tHot, vL).rgb; c = c * c * sqrt(c) * uRange.x; h = h * h * sqrt(h) * uRange.y; h.r = mix(h.r, max(h.r, 2.66 * h.g - 2.09 * h.b), smoothstep(.78, .95, h.r / uRange.y)); vec3 arrive = nightCool(c) + nightHot(h); float seen = 9., most = 1.6;
#elif defined(DOTS)
  vec3 arrive = nightCool(clamp(vCool, 0., 1.) * uRange.x) + nightHot(clamp(vHot, 0., 1.) * uRange.y); float seen = 9., most = 1.6;
#else
  vec3 arrive = cube(n) * clamp(vA, 0., 1.); float seen = 7., most = 1.4;
#endif
  arrive *= m.r; vec3 r = reflect(-v, n), f0 = mix(vec3(.04), alb, metal); float nv = clamp(dot(n, v), .02, 1.), hot = clamp(vC.b, 0., 1.) * .92;
  vec3 col = alb * (1. - metal * .6) * arrive + fres(f0, rough, nv) * around(vP, r, rough) * mix(uCool, uHot, .5) * clamp(dot(arrive, vec3(.33)) * seen, .05, most) * m.r + alb * metal * arrive * .35;
  col += vec3(4.6 * pow(hot, 2.4), 2.2 * pow(hot, 3.6) + 1.35 * pow(hot, 9.), .3 * pow(hot, 5.) + 1.75 * pow(hot, 10.)) * uHot;
  gl_FragColor = vec4(mood(min(col, vec3(16.)) * vAir.a + vAir.rgb), cover);
}`
