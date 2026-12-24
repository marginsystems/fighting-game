// What stays on the floor: blood, sweat, burnt spots that glow out, cracks and dents. A fixed number; the oldest give way.
import * as THREE from 'three'
import { HEAD, SHARED, HEAT, NOISE, LIT } from './glsl.js'
import { Pool, quad, layer } from './pool.js'

export const BLOT = 0, BURN = 1, CRACK = 2, WET = 3, DUST = 4
// iA: x, z, angle, start   iB: size, stretch, what, seed   iC: end, how strong, heat, height
const VERT = HEAD + SHARED + /* glsl */`
in vec2 at; in vec4 iA, iB, iC; out vec2 vAt; out vec4 vHow; out vec3 vPos; out float vAge;
void main() {
  float now = uClock.x, t = now - iA.w; vAt = at; vHow = vec4(0.); vPos = vec3(0.); vAge = t; if (t < 0. || now > iC.x || iB.x <= 0.) { gl_Position = GONE; return; }
  float c = cos(iA.z), s = sin(iA.z), g = iB.z < .5 || iB.z > 2.5 ? mix(.55, 1., 1. - exp(-t * 26.)) : 1.; vec2 q = at * iB.x * vec2(iB.y, 1.) * g; vec3 p = vec3(iA.x + q.x * c - q.y * s, .004, iA.y + q.x * s + q.y * c);
  vHow = vec4(iB.z, iB.w, iC.y * smoothstep(0., 1.5, iC.x - now), iC.z); vPos = p; vec4 mv = viewMatrix * vec4(p, 1.); gl_Position = closer(projectionMatrix * mv, mv.xyz, .03);
}`
const FRAG = HEAD + SHARED.split('\n')[1] + HEAT + NOISE + LIT + /* glsl */`
in vec2 vAt; in vec4 vHow; in vec3 vPos; in float vAge; out vec4 o;
float blot(vec2 p, float s) {                                                            // a drop that burst: round body, thrown fingers toward +x, a few loose beads
  float r = length(p); vec2 d = p / max(r, 1e-3); float f = .36 + .16 * noise(d * 2.1 + s) + .20 * pow(noise(d * 6.5 + s * 1.7), 2.) * (.6 + .8 * smoothstep(-.4, 1., d.x)), a = f - r;
  vec2 g = p * 4.5 + s, i = floor(g); float b = hash(i + 3.), k = b > .72 ? .20 * b - length(fract(g) - .5 + (vec2(hash(i), hash(i + 9.)) - .5) * .4) : -1.; return r < .92 ? max(a, k * .22) : a;
}
void main() {
  float kind = vHow.x, s = vHow.y * 61.; vec3 eye = normalize(cameraPosition - vPos); vec4 c = vec4(0.);
  if (kind < .5 || kind > 2.5 && kind < 3.5) {
    float a = blot(vAt, s), e = max(fwidth(a), .004), k = smoothstep(-e, e, a), h = clamp(a * 7., 0., 1.); vec2 w = vec2(noise(vAt * 5. + s) - .5, noise(vAt * 5. + s + 40.) - .5) * .35 + vAt * (1. - h) * .5; vec3 n = normalize(vec3(w.x, 1., w.y));
    if (kind < .5) { float ring = mix(.10, 1., smoothstep(-6.4, -4.2, vPos.z)); vec3 l = lit(vPos, n, .1) * mix(ring, 1., .4); c = vec4(mix(vec3(.080, .0032, .0026), vec3(.020, .0009, .0009), h) * l * .34 + shine(vPos, n, eye, 60.) * .040 * ring, 1.) * k * .94; }          // the lamps hang over the ring: back at the wheels blood is dark and hardly shines
    else { float dry = exp(-vAge * .35); c = vec4(shine(vPos, n, eye, 90.) * .05 * dry, .42 * dry) * k; }
  } else if (kind < 1.5) {
    float r = length(vAt), k = smoothstep(1., .1, r + (noise(vAt * 4. + s) - .5) * .5), h = vHow.w * exp(-vAge * 1.9) * smoothstep(.55, .0, r + (noise(vAt * 7. + s) - .5) * .3); c = vec4(glow(h) * (1. + 6. * h * h), .62 * k * k);
  } else if (kind < 2.5) {                                                               // plates that gave way: a dent, and a few cracks that run out unevenly from beside its middle. Never a star
    vec2 q0 = vAt + (vec2(hash(s), hash(s + 4.)) - .5) * .30; float r = length(q0), a = atan(q0.y, q0.x), k = 0.;
    for (int i = 0; i < 2; i++) { float m = i == 0 ? 5. : 9., j = float(i), q = a * m / 6.2831 + s + j * .37 + (noise(vec2(r * 5. + s, j * 9.)) - .5) * 1.3 + (noise(vec2(r * 19. + s, j * 5. + 2.)) - .5) * .35, id = mod(floor(q), m), l = hash(id * 1.7 + s + j * 3.) < .35 ? 1e-3 : (i == 0 ? .25 + .60 * hash(id * 3.1 + s) : .12 + .42 * hash(id * 2.3 + s)), w = .013 * (1. - r / l) * (.4 + noise(vec2(r * 22., id * 7.))); k = max(k, smoothstep(w, w * .3, abs(fract(q) - .5) * r * 6.2831 / m) * step(r, l)); }
    float open = smoothstep(r, r + .12, vAge * 9.), dent = smoothstep(.40, 0., r + (noise(q0 * 5. + s) - .5) * .22) * .34, h = vHow.w * exp(-vAge * 2.6) * (1. - r) * k; c = vec4(glow(h) * (1. + 3. * h * h), max(k * .86, dent)) * open;
  } else { float r = length(vAt), k = smoothstep(1., .2, r) * fbm(vAt * 3.5 + s); c = vec4(vec3(.16, .125, .09) * lit(vPos, vec3(0., 1., 0.), 0.) * .3, 1.) * k * .5; }
  if (c.a + c.r < .004) discard; o = c * vHow.z;
}`

export class Marks {
  constructor(shared, rnd, count = 480) {
    this.r = rnd; this.now = 0; this.pool = new Pool({ count, rows: 3, base: quad(), order: 2, name: 'fx marks', material: layer({ vertexShader: VERT, fragmentShader: FRAG, uniforms: shared, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }) }); this.meshes = [this.pool.mesh]
  }
  add(kind, x, z, angle, size, stretch, life, strong = 1, heat = 0, wait = 0) {
    const t = this.now + wait, i = this.pool.take(t + life), d = this.pool.data; d[i] = x; d[i + 1] = z; d[i + 2] = angle; d[i + 3] = t; d[i + 4] = size; d[i + 5] = stretch; d[i + 6] = kind; d[i + 7] = this.r(); d[i + 8] = t + life; d[i + 9] = strong; d[i + 10] = heat; d[i + 11] = 0
  }
  update(now) { this.now = now }
  flush(now) { this.pool.flush(now) }
  clear() { this.pool.clear() }
  dispose() { this.pool.dispose() }
}
