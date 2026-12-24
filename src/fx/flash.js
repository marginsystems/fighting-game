// Light without matter: the white-hot core of a blow, a torn fan of needles that points along it, the glint of a blade, a beam. All uneven, all gone after a few pictures. They run on true time, so they burn through a hit stop.
import { HEAD, SHARED, HEAT, NOISE } from './glsl.js'
import { Pool, quad, layer } from './pool.js'

export const CORE = 0, FAN = 1, GLINT = 2, BEAM = 3
// iA: place, start   iB: direction (for a beam: the way to its end), life   iC: size at the start, at the end, power, kind   iD: colour, seed   iE: near, turn, clock, free
const VERT = HEAD + SHARED + /* glsl */`
in vec2 at; in vec4 iA, iB, iC, iD, iE; out vec2 vAt; out vec4 vHow; out vec3 vCol;
void main() {
  float t = mix(uClock.y, uClock.x, iE.z) - iA.w, u = t / max(iB.w, 1e-4); vAt = at; vHow = vec4(0.); vCol = vec3(0.); if (t < 0. || u >= 1. || iB.w <= 0.) { gl_Position = GONE; return; }
  float s = mix(iC.x, iC.y, 1. - pow(max(1. - u, 0.), 3.)); vec3 p = iA.xyz, eye = normalize(cameraPosition - p), right = normalize(cross(vec3(0., 1., 0.), eye) + vec3(1e-5, 0., 0.)), up = cross(eye, right), w;
  if (iC.w > 2.5) { vec3 d = iB.xyz, q = normalize(cross(d, eye) + vec3(0., 1e-5, 0.)); w = p + d * (at.x * .5 + .5) + q * at.y * s; }
  else { vec2 d = normalize(vec2(dot(iB.xyz, right), dot(iB.xyz, up)) + vec2(1e-4, 0.)); float c = cos(iE.y), q = sin(iE.y); d = vec2(d.x * c - d.y * q, d.x * q + d.y * c); w = p + ((right * d.x + up * d.y) * at.x + (up * d.x - right * d.y) * at.y) * s; }
  vec4 mv = viewMatrix * vec4(w, 1.); vHow = vec4(u, iC.z, iC.w, iD.w); vCol = iD.rgb; gl_Position = closer(projectionMatrix * mv, mv.xyz, iE.x);
}`
const FRAG = HEAD + HEAT + NOISE + /* glsl */`
in vec2 vAt; in vec4 vHow; in vec3 vCol; out vec4 o;
void main() {
  vec2 p = vAt; float u = vHow.x, kind = vHow.z, seed = vHow.w * 37., r = length(p); vec2 d = p / max(r, 1e-4); vec3 c = vec3(0.);
  if (kind < .5) {                                                                     // core: torn, thrown forward, white inside, orange at the rim
    vec2 q = p - vec2(.12, 0.); float s = length(q); vec2 e = q / max(s, 1e-4); float n = noise(e * 2.1 + seed), m = noise(e * 5.7 + seed * 1.7 + u * 3.), rim = (.16 + .46 * n * n + .30 * m * m * m) * mix(.75, 1.25, smoothstep(-.6, 1., e.x)) * mix(1., .5, u), h = 1.12 * smoothstep(rim * 1.3, rim * .12, s) * (1. - u * u * .75);
    float w = noise(e * 7.3 + seed * .9), shard = rim * .55 + pow(w, 4.5) * 1.35 * mix(.30, 1., smoothstep(-.5, .9, e.x)) * mix(1., .62, u); h = max(h, smoothstep(min(shard, .96), shard * .10, s) * (1.02 - u * .35));          // thick shards of light that end in a point
    h -= smoothstep(.30, 1., u) * (.30 + 1.1 * noise(q * 6.5 + seed)) * smoothstep(-.10, .55, s + u * .30); c = glow(h) * (1. + 5. * h * h) * smoothstep(.16, .52, h) * vCol;          // it bursts from the rim inwards and never lies on a body as a red stain
  } else if (kind < 1.5) {                                                             // needles: long ones along the blow, a few across it, none like the next
    float q = length(fwidth(p)) / max(r, 1e-3), a = noise(d * 23. + seed * 2.3), b = noise(d * 53. + seed * .7), f = noise(d * 97. + seed * 1.9), n = clamp(pow(a, 6.) * .9 + pow(b, 6.) * 1.5 * smoothstep(.8, .3, q * 53.) + pow(f, 7.) * 1.8 * smoothstep(.8, .3, q * 97.), 0., 1.4),          // needles thinner than a pixel are left out
      way = smoothstep(-.35, .95, d.x), l = min((.10 + .90 * n) * mix(.20, 1., way), 1.);
    float gap = smoothstep(.18, .62, noise(vec2(a * 21. + b * 33. + seed, r * 6.5 - u * 2.5))), old = u * u, k = smoothstep(l, 0., r) * max(n - old * .95, 0.) / (1. - old * .55) * mix(.25, 1., way) * (1. - smoothstep(.50, .95, u)) * mix(1., gap, smoothstep(.12, .45, r)) / (.25 + r * 1.6) * smoothstep(u * .62 - .14, u * .62 + .10, r + .02); c = vCol * mix(vec3(1.), vec3(1., .66, .36), u) * k * k * 3.6;          // they come off the middle and fly out. They get thinner and redder and go out one after the other: paler ones would stand there like scratches on the lens
  } else if (kind < 2.5) {                                                             // the glint on steel: one long hair of light, one short
    vec2 q = abs(p); float k = exp(-q.y * 95.) * pow(max(0., 1. - q.x), 3.) + .4 * exp(-q.x * 130.) * pow(max(0., 1. - q.y * 2.4), 3.) + .9 * exp(-r * r * 160.); c = vCol * k * pow(max(1. - u, 0.), 1.4);
  } else { float e = smoothstep(0., .06, vAt.x * .5 + .5) * smoothstep(1., .94, vAt.x * .5 + .5), n = .55 + .75 * noise(vec2(vAt.x * 9. + seed, u * 30.)), y = p.y + (noise(vec2(vAt.x * 5. + seed, u * 22.)) - .5) * .35; c = vCol * (exp(-y * y * 70.) * 1.7 + exp(-y * y * 9.) * .12) * e * n * (1. - u * u); }
  o = vec4(max(c, 0.) * vHow.y, 0.);
}`

export class Flash {
  constructor(shared, rnd, count = 48) {
    this.r = rnd; this.now = 0; this.real = 0; this.end = -1; this.pool = new Pool({ count, rows: 5, base: quad(), order: 32, name: 'fx flash', material: layer({ vertexShader: VERT, fragmentShader: FRAG, uniforms: shared }) }); this.meshes = [this.pool.mesh]
  }
  add(kind, x, y, z, dx, dy, dz, life, s0, s1, power, r, g, b, near = .5, turn = 0, matter = 0, wait = 0) {
    const t = (matter ? this.now : this.real) + wait, i = this.pool.take(matter ? -1 : t + life), d = this.pool.data; if (matter && t + life > this.end) this.end = t + life          // each ends on its own clock
    d[i] = x; d[i + 1] = y; d[i + 2] = z; d[i + 3] = t; d[i + 4] = dx; d[i + 5] = dy; d[i + 6] = dz; d[i + 7] = life
    d[i + 8] = s0; d[i + 9] = s1; d[i + 10] = power; d[i + 11] = kind; d[i + 12] = r; d[i + 13] = g; d[i + 14] = b; d[i + 15] = this.r(); d[i + 16] = near; d[i + 17] = turn; d[i + 18] = matter; d[i + 19] = 0
  }
  update(now, real) { this.now = now; this.real = real }
  flush() { this.pool.flush(this.real); if (this.now <= this.end) this.pool.mesh.visible = true }
  clear() { this.pool.clear(); this.end = -1 }
  dispose() { this.pool.dispose() }
}
