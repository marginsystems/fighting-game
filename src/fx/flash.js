// Light without matter: the white-hot core of a blow, a torn fan of needles that points along it, the glint of a blade, a beam. All uneven, all gone after a few pictures. They run on true time, so they burn through a hit stop.
import { HEAD, SHARED, HEAT, NOISE } from './glsl.js'
import { Pool, quad, layer } from './pool.js'

export const CORE = 0, FAN = 1, GLINT = 2, BEAM = 3
// iA: place, start   iB: direction (for a beam: the way to its end), life   iC: size at the start, at the end, power, kind   iD: colour, seed   iE: near, turn, clock, bare (a core without tongues). vCol.a: bare, for needles half the size of the card in metres
const VERT = HEAD + SHARED + /* glsl */`
in vec2 at; in vec4 iA, iB, iC, iD, iE; out vec2 vAt; flat out vec4 vHow, vCol; flat out float vSlim;
void main() {
  float t = mix(uClock.y, uClock.x, iE.z) - iA.w, u = t / max(iB.w, 1e-4); vAt = at; vHow = vec4(0.); vCol = vec4(0.); vSlim = 1.; if (t < 0. || u >= 1. || iB.w <= 0.) { gl_Position = GONE; return; }
  float s = mix(iC.x, iC.y, 1. - pow(max(1. - u, 0.), 3.)); vec3 p = iA.xyz, eye = normalize(cameraPosition - p), right = normalize(cross(vec3(0., 1., 0.), eye) + vec3(1e-5, 0., 0.)), up = cross(eye, right), w;
  if (iC.w > 2.5) { vec3 d = iB.xyz, q = normalize(cross(d, eye) + vec3(0., 1e-5, 0.)); w = p + d * (at.x * .5 + .5) + q * at.y * s; }
  else { vec2 d = normalize(vec2(dot(iB.xyz, right), dot(iB.xyz, up)) + vec2(1e-4, 0.)); float c = cos(iE.y), q = sin(iE.y); d = vec2(d.x * c - d.y * q, d.x * q + d.y * c); w = p + ((right * d.x + up * d.y) * at.x + (up * d.x - right * d.y) * at.y) * s; }
  vec4 mv = viewMatrix * vec4(w, 1.); vSlim = slim((viewMatrix * vec4(p, 1.)).xyz); vHow = vec4(u, iC.z, iC.w, iD.w); vCol = vec4(iD.rgb, iC.w > .5 && iC.w < 1.5 ? s : iE.w); gl_Position = closer(projectionMatrix * mv, mv.xyz, iE.x);
}`
const FRAG = HEAD + HEAT + NOISE + /* glsl */`
in vec2 vAt; flat in vec4 vHow, vCol; flat in float vSlim; out vec4 o;
void main() {
  vec2 p = vAt; float dot_ = length(fwidth(p)), u = vHow.x, kind = vHow.z, seed = vHow.w * 37., r = length(p); vec2 d = p / max(r, 1e-4); vec3 c = vec3(0.);
  if (kind < .5) {                                                                     // core: torn, thrown forward, white inside, orange at the rim. Short at the back, and in some directions nothing burns at all: petals all the way round would make it a sun. Its tongues bend and break off, straight ones make it a star
    vec2 q = p * vec2(.86, 1.32) - vec2(.12, 0.); float s = length(q), t = (noise(q * 2.7 + seed * 1.3) - .5) * 2.2 * smoothstep(.08, .75, s), ct = cos(t), st = sin(t); vec2 e = q / max(s, 1e-4), f = normalize(e + vec2(-e.y, e.x) * t * .16 + 1e-5); e = vec2(e.x * ct - e.y * st, e.x * st + e.y * ct); float n = noise(e * 1.6 + seed), tear = ((noise(q * 3.6 + seed * 1.7 + u * 1.5) - .5) * .50 + (noise(q * 9.3 + seed) - .5) * .22) * smoothstep(.02, .24, s) - pow(noise(f * 11. + seed * 5.) * noise(f * 31. + seed) * 1.7, 2.) * .30 * smoothstep(.06, .30, s) * smoothstep(.66, .36, s) * (1. - vCol.a), rim = (.24 + .40 * n * n) * mix(.55, 1.30, smoothstep(-.8, .9, e.x)) * mix(1., mix(.5, .12, vCol.a), u), h = 1.12 * smoothstep(rim * 1.3, rim * .12, max(s + tear, 0.)) * (1. - u * u * .75 * (1. - vCol.a));          // its edge is torn by noise in the plane: broad noise round the angle makes petals. Only fine short hairs go round it
    float w = max(noise(e * 3.9 + seed * .9), noise(e * 9.7 + seed * 2.3) * .94), some = smoothstep(.34, .60, noise(e * 1.5 + seed * 3.1)), shard = rim * .55 + pow(w, 5.) * 1.45 * mix(.10, 1.1, smoothstep(-.45, .85, e.x)) * mix(.16, 1., some) * mix(1., .62, u) * (1. - vCol.a); h = max(h, smoothstep(min(shard, .96), shard * .10, s) * (1.02 - u * .35) * (1. - .75 * smoothstep(.35, .75, noise(q * 5.2 + seed * .6 - e * u * 2.)) * smoothstep(.20, .60, s)));
    h -= smoothstep(.22, .95, u) * (.18 + 1.0 * noise(q * 6.5 + seed) + .75 * noise(f * 13. + q * 5. + seed)) * smoothstep(-.10, .55, s + u * .30) * (1. - vCol.a); c = glow(h) * (1. + 5. * h * h) * smoothstep(.16, .52, h) * vCol.rgb;          // it bursts from the rim inwards and never lies on a body as a red stain
  } else if (kind < 1.5) {                                                             // needles: single thin lines of light, long ones along the blow, a few across it, none like the next. Each has one width in metres and a point at both ends: cut out by angle they would grow into boards on their way out
    float px = max(dot_ * .7, 1e-4), k = 0.;
    for (int i = 0; i < 3; i++) {
      float g = float(i), fine = step(1.5, g), n = 29. + g * 12. + fine * 30.; vec2 q = p - (vec2(hash(seed + g * 7.7), hash(seed + g * 3.1 + 5.)) - .5) * vec2(.12, .24) / max(vCol.a, .05); float an = atan(q.y, q.x + 1e-5) / 6.28319 * n;          // three groups, each from a root of its own: lines that all meet in one point are a star
      for (int j = 0; j < 2; j++) {
        float id = mod(floor(an) + float(j) + n, n), key = id * 1.37 + seed + g * 211., a = (id + (hash(key) - .5) * .5) / n; a = (a - step(.5, a)) * 6.28319;
        float way = smoothstep(1.7, .10, abs(a)), here = step(hash(key + 17.3), mix(.04, .86, way * way)), long_ = hash(key + 41.9), len = mix(.16, 1., way) * mix(.30 + .70 * long_, .12 + .50 * long_ * long_, fine), from = len * (u * mix(.55, 1.6, hash(key + 57.1)) - .10); vec2 v = vec2(cos(a), sin(a));
        float s = dot(q, v), t = clamp((s - from) / max(len - from, 1e-3), 0., 1.), thin = hash(key + 71.1), w = mix(.0030 + .0075 * thin * thin, .0021, fine) * vSlim / max(vCol.a, .05) * smoothstep(0., .30, t) * (1. - t * t) * clamp((1. - u) * 1.7 - hash(key + 93.7) * .7, 0., 1.) * step(from, len);
        k += here * smoothstep(max(w, px) * 1.25, 0., abs(q.x * v.y - q.y * v.x)) * min(w / px, 1.) * (.55 + .75 * long_);
      }
    }
    c = vCol.rgb * mix(vec3(1.), vec3(1., .50, .17), u * u) * k * 6.5 / (.30 + r * 2.2);          // they come off the middle, each at its own pace, fly out and get thinner and redder. Paler ones would stand there like scratches on the lens
  } else if (kind < 2.5) {                                                             // the glint on steel: one long hair of light, one short
    vec2 q = abs(p); float k = exp(-q.y * 95.) * pow(max(0., 1. - q.x), 3.) + .4 * exp(-q.x * 130.) * pow(max(0., 1. - q.y * 2.4), 3.) + .9 * exp(-r * r * 160.); c = vCol.rgb * k * pow(max(1. - u, 0.), 1.4);
  } else { float e = smoothstep(0., .06, vAt.x * .5 + .5) * smoothstep(1., .94, vAt.x * .5 + .5), n = .55 + .75 * noise(vec2(vAt.x * 9. + seed, u * 30.)), y = p.y + (noise(vec2(vAt.x * 5. + seed, u * 22.)) - .5) * .35; c = vCol.rgb * (exp(-y * y * 70.) * 1.7 + exp(-y * y * 9.) * .12) * e * n * (1. - u * u); }
  o = vec4(max(c, 0.) * vHow.y, 0.);
}`

export class Flash {
  constructor(shared, rnd, count = 48) {
    this.r = rnd; this.now = 0; this.real = 0; this.end = -1; this.pool = new Pool({ count, rows: 5, base: quad(), order: 32, name: 'fx flash', material: layer({ vertexShader: VERT, fragmentShader: FRAG, uniforms: shared }) }); this.meshes = [this.pool.mesh]
  }
  add(kind, x, y, z, dx, dy, dz, life, s0, s1, power, r, g, b, near = .5, turn = 0, matter = 0, wait = 0, bare = 0) {
    const t = (matter ? this.now : this.real) + wait, i = this.pool.take(matter ? -1 : t + life), d = this.pool.data; if (matter && t + life > this.end) this.end = t + life          // each ends on its own clock
    d[i] = x; d[i + 1] = y; d[i + 2] = z; d[i + 3] = t; d[i + 4] = dx; d[i + 5] = dy; d[i + 6] = dz; d[i + 7] = life
    d[i + 8] = s0; d[i + 9] = s1; d[i + 10] = power; d[i + 11] = kind; d[i + 12] = r; d[i + 13] = g; d[i + 14] = b; d[i + 15] = this.r(); d[i + 16] = near; d[i + 17] = turn; d[i + 18] = matter; d[i + 19] = bare
  }
  update(now, real) { this.now = now; this.real = real }
  flush() { this.pool.flush(this.real); if (this.now <= this.end) this.pool.mesh.visible = true }
  clear() { this.pool.clear(); this.end = -1 }
  dispose() { this.pool.dispose() }
}
