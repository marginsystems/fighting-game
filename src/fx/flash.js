// Light without matter: the white-hot core of a blow, a torn fan of needles that points along it, the glint of a blade, a beam. All uneven, all gone after a few pictures. They run on true time, so they burn through a hit stop.
// And one thing that stays: a ball of fire that is gathered, flies and tears apart (fire.js). It keeps the first places of the pool, is written anew in every picture and runs on the clock of the fight.
import { HEAD, SHARED, HEAT, NOISE } from './glsl.js'
import { Pool, quad, layer, firm } from './pool.js'

export const CORE = 0, FAN = 1, GLINT = 2, BEAM = 3, FIRE = 4
// iA: place, start   iB: direction (for a beam: the way to its end), life   iC: size at the start, at the end, power, kind   iD: colour, seed   iE: near, turn, clock, bare (a core without tongues). vCol.a: bare, for needles half the size of the card in metres
// fire is measured in its own radius: iA: place, moment it was lit   iB: the way it flies   iC: radius in metres, how much soot is in it, power, kind   iD: how far it is torn apart, how much the speed pulls it out, heat, seed. All of them 0 to 1
const VERT = HEAD + SHARED + /* glsl */`
in vec2 at; in vec4 iA, iB, iC, iD, iE; out vec2 vAt; flat out vec4 vHow, vCol; flat out float vSlim;
void main() {
  float t = mix(uClock.y, uClock.x, iE.z) - iA.w, u = t / max(iB.w, 1e-4); vAt = at; vHow = vec4(0.); vCol = vec4(0.); vSlim = 1.; if (t < 0. || u >= 1. || iB.w <= 0.) { gl_Position = GONE; return; }
  float s = mix(iC.x, iC.y, 1. - pow(max(1. - u, 0.), 3.)); vec3 p = iA.xyz, eye = normalize(cameraPosition - p), right = normalize(cross(vec3(0., 1., 0.), eye) + vec3(1e-5, 0., 0.)), up = cross(eye, right), w;
  if (iC.w > 3.5) {          // the heart lies near the front end of its card, the rest is room for what the speed tears back. Seen from behind or from the front the tail is short
    vec2 d = vec2(dot(iB.xyz, right), dot(iB.xyz, up)); float l = min(length(d), 1.), run = iD.y * l; d = l > 1e-3 ? d / length(d) : vec2(1., 0.); vec2 n = vec2(-d.y, d.x) * (d.x < 0. ? -1. : 1.); vAt = vec2(mix(-2.3 - run * 3.9, 2.0, at.x * .5 + .5), at.y * 2.3); w = p + ((right * d.x + up * d.y) * vAt.x + (right * n.x + up * n.y) * vAt.y) * iC.x;
    vec4 q = viewMatrix * vec4(w, 1.); vHow = vec4(t, iC.z, iC.w, iD.w); vCol = vec4(iD.x, run, iD.z, iC.y); gl_Position = closer(projectionMatrix * q, q.xyz, iE.x); return;
  }
#ifdef FAR
  gl_Position = GONE; return;
#endif
  if (iC.w > 2.5) { vec3 d = iB.xyz, q = normalize(cross(d, eye) + vec3(0., 1e-5, 0.)); w = p + d * (at.x * .5 + .5) + q * at.y * s; }
  else { vec2 d = normalize(vec2(dot(iB.xyz, right), dot(iB.xyz, up)) + vec2(1e-4, 0.)); float c = cos(iE.y), q = sin(iE.y); d = vec2(d.x * c - d.y * q, d.x * q + d.y * c); w = p + ((right * d.x + up * d.y) * at.x + (up * d.x - right * d.y) * at.y) * s; }
  vec4 mv = viewMatrix * vec4(w, 1.); vSlim = slim((viewMatrix * vec4(p, 1.)).xyz); vHow = vec4(u, iC.z, iC.w, iD.w); vCol = vec4(iD.rgb, iC.w > .5 && iC.w < 1.5 ? s : iE.w); gl_Position = closer(projectionMatrix * mv, mv.xyz, iE.x);
}`
const FRAG = HEAD + HEAT + NOISE + /* glsl */`
in vec2 vAt; flat in vec4 vHow, vCol; flat in float vSlim; out vec4 o;
// Fire in a wind. p: metres in radii of the ball, x forward, y up. Everything in it is carried back by the wind, folds over and breaks off: no line of it stays where it is, so there is no ball to see, only gas that burns brightest where it is thickest.
// The light is the heat, the cover is the gas itself: in the middle nothing shines through, and round the flames lies soot, or fire before molten steel would be a hole in the picture
vec4 blaze(vec2 p, float t, float seed, float tear, float run, float heat, float dirt) {
  float back = max(-p.x, 0.), k = back / (1.35 + run * 3.7), wind = mix(1.7, 9.5, run), thin = mix(.95, .46, run); vec2 at = p, s = vec2(seed * 3.7, seed * 1.9);
  float x = p.x * thin + t * wind * thin;          // the gas goes back through the ball. thin: the speed pulls its folds out into tongues
  float sway = noise(vec2(x * .62, t * 1.6) + s) - .5, curl = noise(vec2(x * 1.7, p.y * 1.5 - t * 1.9) + s.yx) - .5;
  p.y += sway * (.22 + 1.15 * k) + curl * (.34 + .62 * k); p.x += (noise(vec2(p.y * 1.9 + t * 2.3, x * .9) + s) - .5) * .62;
  p.y -= back * back * .018 * (1. - run * .5);          // what is hot climbs
  float a = noise(vec2(x * 1.15, p.y * 2.5) + s + curl * 1.1), b = noise(vec2(x * 2.6 + t * 1.1, p.y * 5.2) + s.yx + sway * 2.), wide = mix(1.06, .30, smoothstep(-.05, 1., k));
#ifndef LOW
#define CALM .34
  float c = noise(vec2(x * 6.1, p.y * 10.5 + t * 2.) + s + a * 1.6);
#else
#define CALM .42
  float c = b;
#endif
  float out_ = p.x > 0. ? length(vec2(p.x * 1.16, p.y / 1.06)) : abs(p.y) / wide, body = 1. - out_ * out_ * .92;
  float heart = smoothstep(.95, .25, out_ + k), rough = ((a - .5) * (.95 + 1.35 * k) + (b - .5) * (.55 + .70 * k) + (c - .5) * (.34 + .75 * k)) * (1. - CALM * heart), fold = 1. - min(abs(a * .62 + b * .38 - .5) * 3.4, 1.);
  float gone = tear * (.55 + 1.55 * a + .55 * b), snap = smoothstep(.12, .75, k) * smoothstep(.40, .76, noise(vec2(x * 1.9 + p.y * 1.7, p.y * 2.3 - x * .5) + s.yx * 1.7)), h = body * 1.06 + .20 * heart + rough - k * (.92 + .85 * k) - snap * .80 - gone; h *= mix(.80 + .30 * fold * fold, .75 + .31 * smoothstep(.10, .85, fold + (c - .5) * .5), smoothstep(.9, .2, out_ + k));          // heart: there it stays thick, or it would open into two ribbons. snap: the tail breaks into pieces that go on burning alone, or it would be a ribbon
  float cloud = body * .95 + (a - .5) * 1.5 + (b - .5) * .8 + .56 - k * .74 - gone * .85, edge = smoothstep(2.28, 1.75, abs(at.y)) * smoothstep(1.98, 1.55, at.x) * smoothstep(-2.25 - run * 3.85, -1.75 - run * 3.2, at.x);
  h = clamp(h, 0., 1.05) * heat; vec3 light = glow(h * .97) * vec3(1.02, .95, .80) * (.82 + 2.8 * h * h) * smoothstep(.20, .50, h);
  // the smoke thins out before the end of the tail: over a light floor a thin dark end is a black ribbon
  float hot = smoothstep(.20, .62, h), soot = smoothstep(.05, .60, cloud) * (1. - tear * tear) * .84 * dirt * smoothstep(0., .45, heat) * (1. - .94 * smoothstep(.40, .86, k)), cover = max(hot * mix(.70, .94, dirt), soot) * edge;
  return vec4(light * edge + vec3(.022, .011, .007) * cover, cover);
}
void main() {
  vec2 p = vAt; if (vHow.z > 3.5) {
    vec4 q = blaze(p, vHow.x, vHow.w * 37., vCol.r, vCol.g, vCol.b, vCol.a); o = vec4(q.rgb * vHow.y, q.a);
#ifdef FAR
    if (q.a < .5) discard; o = vec4(0.);
#endif
    return;
  }
  float dot_ = length(fwidth(p)), u = vHow.x, kind = vHow.z, seed = vHow.w * 37., r = length(p); vec2 d = p / max(r, 1e-4); vec3 c = vec3(0.);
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

export const KEPT = 14          // so many fires can burn at once: two that are gathered, two or three that fly, and what has burst
export class Flash {
  constructor(shared, rnd, { count = 48, low = false } = {}) {
    this.r = rnd; this.now = 0; this.real = 0; this.end = -1; this.lit = 0; this.pool = new Pool({ count: count + KEPT, rows: 5, base: quad(), order: 32, name: 'fx flash', material: layer({ vertexShader: VERT, fragmentShader: FRAG, uniforms: shared, defines: low ? { LOW: 1 } : {} }) }); this.meshes = [this.pool.mesh]
    this.pool.from = this.pool.at = KEPT; this.far = firm(this.pool.mesh); this.far.renderOrder = 69          // how far away a fire is, so that the lens does not melt it into the hall behind it. It is drawn only while one burns
  }
  // a fire that stays: place i of the first ones, written once per picture for as long as it burns. at: a list with its place, way: where it flies to. lit: the moment it was lit, on the clock of the fight. dirt: how much soot is round it
  burn(i, at, way, radius, tear, run, heat, power, seed, near, lit, dirt = 1) {
    const d = this.pool.data, k = i * this.pool.stride; d[k] = at[0]; d[k + 1] = at[1]; d[k + 2] = at[2]; d[k + 3] = lit; d[k + 4] = way[0]; d[k + 5] = way[1]; d[k + 6] = way[2]; d[k + 7] = 1e6
    d[k + 8] = radius; d[k + 9] = dirt; d[k + 10] = power; d[k + 11] = FIRE; d[k + 12] = tear; d[k + 13] = run; d[k + 14] = heat; d[k + 15] = seed; d[k + 16] = near; d[k + 17] = 0; d[k + 18] = 1; d[k + 19] = 0; this.pool.mark(i); this.lit |= 1 << i
  }
  // the fire at place i is out
  cool(i) { if (!(this.lit >> i & 1)) return; this.pool.data[i * this.pool.stride + 7] = 0; this.pool.mark(i); this.lit &= ~(1 << i) }
  add(kind, x, y, z, dx, dy, dz, life, s0, s1, power, r, g, b, near = .5, turn = 0, matter = 0, wait = 0, bare = 0) {
    const t = (matter ? this.now : this.real) + wait, i = this.pool.take(matter ? -1 : t + life), d = this.pool.data; if (matter && t + life > this.end) this.end = t + life          // each ends on its own clock
    d[i] = x; d[i + 1] = y; d[i + 2] = z; d[i + 3] = t; d[i + 4] = dx; d[i + 5] = dy; d[i + 6] = dz; d[i + 7] = life
    d[i + 8] = s0; d[i + 9] = s1; d[i + 10] = power; d[i + 11] = kind; d[i + 12] = r; d[i + 13] = g; d[i + 14] = b; d[i + 15] = this.r(); d[i + 16] = near; d[i + 17] = turn; d[i + 18] = matter; d[i + 19] = bare
  }
  update(now, real) { this.now = now; this.real = real }
  flush() { this.pool.flush(this.real); if (this.now <= this.end || this.lit) this.pool.mesh.visible = true; this.far.visible = this.lit > 0 }
  clear() { this.pool.clear(); this.end = -1; this.lit = 0; this.far.visible = false }
  dispose() { this.pool.dispose(); this.far.material.dispose() }
}
