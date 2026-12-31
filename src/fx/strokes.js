// Fire that is drawn: strokes of burning gas along a bent line. A bow, its string, an arrow. One draw call for all of them, written anew in every picture, nothing is made while they burn.
import * as THREE from 'three'
import { HEAD, SHARED, HEAT, NOISE } from './glsl.js'
import { Pool, strip, layer, firm } from './pool.js'

const MOST = 14, ROOM = 4.6          // so many strokes at once; the card is that much wider than the stroke, for the flames on it
// iA: begin, half its width there   iB: the point that bends it, half the width at the end   iC: end, heat   iD: metres long, how fast the gas runs along it (metres a second), kind (0 a limb that burns evenly, 1 an arrow: hot head, torn tail), seed
const VERT = HEAD + SHARED + /* glsl */`
in vec2 at; in vec4 iA, iB, iC, iD; out vec3 vAt; flat out vec4 vHow; flat out float vHeat;
void main() {
  vHow = iD; vHeat = iC.w; vAt = vec3(0.); if (iC.w <= 0.) { gl_Position = GONE; return; }
  float u = at.x, w = mix(iA.w, iB.w, u); vec3 a = mix(iA.xyz, iB.xyz, u), b = mix(iB.xyz, iC.xyz, u), p = mix(a, b, u), d = normalize(b - a + vec3(1e-5, 0., 0.)); if (u > .999 || u < .001) p += d * w * (u > .5 ? 1. : -1.) * iD.z * 2.;
  vec3 eye = normalize(cameraPosition - p), side = normalize(cross(d, eye) + vec3(0., 1e-5, 0.)); if (side.y < 0.) side = -side; vAt = vec3(u * iD.x, at.y * ${ROOM.toFixed(1)}, u); p += side * vAt.y * w;
  vec4 mv = viewMatrix * vec4(p, 1.); gl_Position = closer(projectionMatrix * mv, mv.xyz, .12);
}`
const FRAG = HEAD + SHARED.split('\n')[1] + HEAT + NOISE + /* glsl */`
in vec3 vAt; flat in vec4 vHow; flat in float vHeat; out vec4 o;
void main() {
  float s = vAt.x, y = vAt.y, u = vAt.z, t = uClock.x, k = vHow.z, run = t * vHow.y, seed = vHow.w * 41., tail = k * (1. - u), y0 = y;
  float a = noise(vec2(s * 6.5 - run * 6.5 + seed, y * .55 - t * 2.2 + seed)), b = noise(vec2(s * 17. - run * 15. + seed * 2., y * 1.1 - t * 4.4)), c = noise(vec2(s * 44. - run * 34., y * 2.3 - t * 7. + seed));
  y -= (a - .42) * (1.1 + 1.9 * tail) + (b - .5) * (.7 + .9 * tail); y -= .55 * smoothstep(0., 1., abs(y)) * (y > 0. ? 1. : -.2);          // what is hot climbs: longer tongues above than below
  float wide = mix(1.05, mix(.55, 1.35, smoothstep(.0, .72, u)) * (1. - smoothstep(.86, 1.0, u) * .72), k), ends = smoothstep(0., mix(.05, .26, k), u + (b - .5) * .12 * k) * smoothstep(1., mix(.95, .985, k), u);
  float body = 1. - abs(y) / (wide * 2.1), h = body * .86 + (a - .5) * .62 + (b - .5) * .52 + (c - .5) * .34 - tail * (.22 + .55 * b); h = clamp(h, 0., 1.) * vHeat * ends;
  float core = exp(-y0 * y0 * mix(2.6, 5., k)) * smoothstep(0., .25, vHeat) * mix(.50 + .5 * b, smoothstep(.25, .8, u) * (.7 + .5 * c), k) * ends * vHeat, head = k * exp(-pow((u - .93) * 15., 2.)) * exp(-y0 * y0 * 1.5) * vHeat;
  vec3 light = glow(h * .95) * vec3(1.02, .95, .80) * (.7 + 2.3 * h * h) * smoothstep(.16, .46, h) + vec3(1., .66, .27) * core * 2.1 + vec3(1., .78, .42) * head * 2.6; float cover = smoothstep(.22, .62, max(h, max(core, head))) * .62;
  o = vec4(light, cover);
#ifdef FAR
  if (cover < .30) discard; o = vec4(0.);
#endif
}`

export class Strokes {
  constructor(shared) { this.n = 0; this.pool = new Pool({ count: MOST, rows: 4, base: strip(20), order: 33, name: 'fx strokes', material: layer({ vertexShader: VERT, fragmentShader: FRAG, uniforms: shared }) }); this.mesh = this.pool.mesh; this.far = firm(this.mesh); this.meshes = [this.mesh] }
  begin() { this.n = 0 }
  // from a over the bend m to b. w0, w1: half its width at both ends, metres
  add(a, m, b, w0, w1, heat, { flow = 1, kind = 0, seed = 0 } = {}) {
    if (this.n >= MOST || !(heat > .01)) return; const d = this.pool.data, i = this.n++ * 16; d[i] = a[0]; d[i + 1] = a[1]; d[i + 2] = a[2]; d[i + 3] = w0; d[i + 4] = m[0]; d[i + 5] = m[1]; d[i + 6] = m[2]; d[i + 7] = w1; d[i + 8] = b[0]; d[i + 9] = b[1]; d[i + 10] = b[2]; d[i + 11] = heat
    d[i + 12] = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); d[i + 13] = flow; d[i + 14] = kind; d[i + 15] = seed
  }
  flush() { const p = this.pool; if (!this.n && !this.mesh.visible) { this.far.visible = false; return } p.geometry.instanceCount = Math.max(1, this.n); if (!this.n) p.data.fill(0, 0, 16); p.mark(0); p.mark(Math.max(0, this.n - 1)); p.until = this.n ? Infinity : -1; p.flush(0); this.far.visible = this.mesh.visible }
  update() {}
  clear() { this.n = 0; this.pool.clear() }
  dispose() { this.pool.dispose(); this.far.material.dispose() }
}
