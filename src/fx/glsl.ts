export const HEAD = 'precision highp float; precision highp int;\n'

export const SHARED = `
uniform vec2 uClock; uniform float uShut, uPix, uOpen; uniform vec3 uLampDir[3], uLampCol[3], uSky, uGround; uniform vec4 uFlashAt[4]; uniform vec3 uFlashCol[4];
const vec4 GONE = vec4(0., 0., 9., 1.);
vec3 path(vec3 p, vec3 v, float drag, float fall, float t) { float e = (1. - exp(-drag * t)) / drag; return p + v * e - vec3(0., fall * (t - e) / drag, 0.); }
vec3 speed(vec3 v, float drag, float fall, float t) { float e = exp(-drag * t); return v * e - vec3(0., fall * (1. - e) / drag, 0.); }
float slim(vec3 view) { return clamp(-view.z * .83 / projectionMatrix[1][1], .28, 1.); }
vec4 closer(vec4 clip, vec3 view, float near) { vec4 q = projectionMatrix * vec4(view * (1. - near / max(length(view), near + .1)), 1.); clip.z = q.z / q.w * clip.w; return clip; }
vec4 born(vec4 clip, vec3 at) { vec4 q = projectionMatrix * viewMatrix * vec4(at, 1.); if (q.w > .1) clip.z = max(clip.z / clip.w, q.z / q.w) * clip.w; return clip; }
`
export const HEAT = `
vec3 glow(float h) { h = max(h, 0.); return vec3(h, pow(h, 3.0), pow(h, 6.8)); }
`
export const NOISE = `
float hash(float n) { n = fract(n * .1031); n *= n + 33.33; n *= n + n; return fract(n); }
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y); }
float fbm(vec2 p) { return noise(p) * .5 + noise(p * 2.03 + 7.1) * .27 + noise(p * 4.1 + 3.7) * .15 + noise(p * 8.3 + 1.3) * .08; }
`
export const LIT = `
vec3 lit(vec3 at, vec3 n, float wrap) {
  vec3 c = mix(uGround, uSky, n.y * .5 + .5);
  for (int i = 0; i < 3; i++) c += uLampCol[i] * max((dot(n, uLampDir[i]) + wrap) / (1. + wrap), 0.);
  for (int i = 0; i < 4; i++) { vec3 l = uFlashAt[i].xyz - at; float d = dot(l, l); c += uFlashCol[i] * max((dot(n, l) / sqrt(d + 1e-4) + wrap) / (1. + wrap), 0.) / (d + .06); }
  return c;
}
vec3 shine(vec3 at, vec3 n, vec3 eye, float hard) {
  vec3 c = vec3(0.); float k = (hard + 8.) / 25.;
  for (int i = 0; i < 3; i++) c += uLampCol[i] * k * pow(max(dot(n, normalize(uLampDir[i] + eye)), 0.), hard);
  for (int i = 0; i < 4; i++) { vec3 l = uFlashAt[i].xyz - at; float d = dot(l, l); c += uFlashCol[i] * k * pow(max(dot(n, normalize(l / sqrt(d + 1e-4) + eye)), 0.), hard) / (d + .06); }
  return c;
}
`
