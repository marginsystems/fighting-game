import type { Chance } from '../math.ts'
import type { FxUniforms } from './uniforms.ts'
import type { Group, IUniform } from 'three'
import * as THREE from 'three'
import { HEAD, SHARED, NOISE, LIT } from './glsl.ts'
import { Pool, layer } from './pool.ts'
import { Bits, shown, send, jitter } from './foresight-bits.ts'

export const GILT = `
vec3 gilt(float h) {
  h = max(h, 0.);
  vec3 c = mix(vec3(.7, .2, .03), vec3(1., .46, .08), smoothstep(.0, .45, h));
  c = mix(c, vec3(1., .68, .26), smoothstep(.45, .95, h));
  return mix(c, vec3(1., .9, .72), smoothstep(1.1, 1.8, h));
}
vec3 tame(vec3 c, float knee, float top) {
  float m = max(c.r, max(c.g, c.b));
  if (m <= knee) return c;
  float over = m - knee, room = top - knee;
  return c * ((knee + room * over / (over + room)) / m);
}`

export const SPARE = `
uniform vec4 uSpareA, uSpareB, uBody[4];
float within(vec3 v, vec3 pa, vec3 pb, float wide, out float front) {
  vec3 a = (viewMatrix * vec4(pa, 1.)).xyz, b = (viewMatrix * vec4(pb, 1.)).xyz;
  vec2 ab = b.xy - a.xy; float t = clamp(dot(v.xy - a.xy, ab) / max(dot(ab, ab), 1e-4), 0., 1.);
  vec3 c = mix(a, b, t);
  front = v.z - c.z;
  return 1. - smoothstep(wide * .65, wide * 1.25, length(v.xy - c.xy));
}
float spare(vec3 v) {
  if (uSpareA.w <= 0.) return 1.;
  float front, inside = within(v, uSpareA.xyz, uSpareB.xyz, uSpareB.w, front);
  return 1. - inside * smoothstep(-.45, -.15, front) * uSpareA.w;
}
float bodies(vec3 v, float back) {
  float k = 1.;
  for (int i = 0; i < 4; i += 2) {
    if (uBody[i].w <= 0.) continue;
    float front, inside = within(v, uBody[i].xyz, uBody[i + 1].xyz, uBody[i + 1].w, front);
    k = min(k, 1. - inside * uBody[i].w * mix(back, 1., smoothstep(-.5, -.1, front)));
  }
  return k;
}`

export interface Sparing {
  uSpareA: IUniform<THREE.Vector4>
  uSpareB: IUniform<THREE.Vector4>
  uBody: IUniform<THREE.Vector4[]>
}
export const sparing = (): Sparing => ({
  uSpareA: { value: new THREE.Vector4() },
  uSpareB: { value: new THREE.Vector4(0, 0, 0, 0.4) },
  uBody: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) },
})

const VERT =
  HEAD +
  SHARED +
  NOISE +
  SPARE +
  `
in vec4 form; in vec4 iA, iB, iC, iD; out vec3 vPos, vLoc, vEye; out vec2 vAt; flat out vec4 vHow, vFace;
vec3 build(float id, float ring, float kind, float s) {
  float a = hash(s + 1.3), b = hash(s + 2.9), c = hash(s + 4.1), d = hash(s + 6.7), e = hash(s + 9.9);
  vec2 p[6];
  vec2 inset = vec2(.78, .74), lean = vec2(0.);
  float wall = .09, top = .17, lift = 0., taper = 0., slope = 0., rough = 0.;
  if (kind < .5) {
    vec2 A = vec2(1.05, -.3 + .5 * a), B = vec2(-.2 + .5 * b, .8 + .2 * c), C = vec2(-1., .3 + .5 * d), D = vec2(-.6 + .6 * e, -.9);
    p[0] = A; p[1] = mix(A, B, .7) + vec2(.05, .06); p[2] = B; p[3] = C; p[4] = mix(C, D, .75) - vec2(.08, .04); p[5] = D;
    inset = vec2(.9, .86); wall = .1; top = .14; slope = .05 * (a - .5); lean = vec2(b - .5, c - .5) * .12;
  } else if (kind < 1.5) {
    p[0] = vec2(1.15, (a - .5) * .3); p[1] = vec2(.3 + .25 * b, .8 + .2 * c); p[2] = vec2(-.55 - .2 * d, .7 + .25 * e);
    p[3] = vec2(-.75 - .3 * a, .1 + (c - .5) * .7); p[4] = vec2(-.85 + .4 * e, -.6 - .35 * b); p[5] = vec2(.25 + .3 * d, -.8 - .2 * a);
    inset = vec2(.6, .22); wall = .08; top = .28; lean = vec2(-.12, (e - .5) * .2); lift = .03;
  } else if (kind < 2.5) {
    p[0] = vec2(1.1, -.4 + .5 * a); p[1] = vec2(.6 + .2 * b, .05 + .3 * a); p[2] = vec2(-.15 + .2 * c, .6 + .2 * d);
    p[3] = vec2(-.85, .85 + .15 * e); p[4] = vec2(-1. + .25 * d, -.45 - .35 * b); p[5] = vec2(.1 + .2 * e, -.65 - .1 * c);
    inset = vec2(.88, .82); wall = .12; top = .2; taper = .8; lean = vec2(-.15, 0.);
  } else if (kind < 3.5) {
    p[0] = vec2(1.05, .0 + .35 * b); p[1] = vec2(.3 + .3 * c, .7 + .3 * d); p[2] = vec2(-.4 - .3 * e, .6 + .35 * a);
    p[3] = vec2(-1., .2 - .4 * c); p[4] = vec2(-.4 - .25 * d, -.7 - .3 * e); p[5] = vec2(.35 + .3 * a, -.65 - .3 * c);
    inset = vec2(.5 + .2 * b, .45 + .2 * d); wall = .12; top = .36; lift = .12 * e; slope = .14 * (c - .5); rough = .08;
    lean = vec2(a - .5, e - .5) * .35;
  } else if (kind < 4.5) {
    p[0] = vec2(1.15, .1 + .3 * a); p[1] = vec2(.4 + .2 * b, .7 + .3 * c); p[2] = vec2(-.3 - .2 * d, .75 + .25 * e);
    p[3] = vec2(-1.05, .3 + .4 * b); p[4] = vec2(-.7 - .2 * c, -.5 - .3 * d); p[5] = vec2(.2 + .3 * e, -.35 - .3 * a);
    inset = vec2(.7, .3); wall = .05; top = .18; taper = .5; lift = .04; lean = vec2(-.1, .1);
  } else {
    vec2 A = vec2(1.05, -.2 + .5 * a), B = vec2(-.5 - .4 * b, .9), C = vec2(-.9 + .5 * c, -.9 + .2 * d);
    p[0] = A; p[1] = mix(A, B, .55) + vec2(.06, .1 + .12 * e); p[2] = B; p[3] = mix(B, C, .3) - vec2(.1, 0.);
    p[4] = C; p[5] = mix(C, A, .45) + vec2(.05, -.08 - .12 * b);
    inset = vec2(.9, .88); wall = .09; top = .12; taper = .3; slope = .04;
  }
  vec2 mid = (p[0] + p[1] + p[2] + p[3] + p[4] + p[5]) / 6.;
  float sgn = ring < 1.5 || (ring > 3.5 && ring < 4.5) ? 1. : -1.;
  bool inner = (ring > .5 && ring < 1.5) || ring > 2.5;
  vec2 q;
  float h;
  if (ring > 3.5) { q = mid + lean; h = top + lift; }
  else {
    vec2 o = p[int(id + .5)];
    q = inner ? mid + lean + (o - mid) * inset : o;
    h = (inner ? top : wall) + rough * (hash(s + id * 3.7 + ring * 1.9) - .5);
  }
  h = h * (1. - taper * clamp(q.x * .5 + .5, 0., 1.)) + slope * q.x * sgn;
  return vec3(q, max(h, .015) * sgn);
}
void main() {
  float s = iD.x * 97., kind = iD.w < 0. ? -iD.w - 1. : iD.w;
  vec3 q = build(position.x, position.y, kind, s);
  vec3 ax = normalize(iB.xyz + vec3(1e-5, 0., 0.)), side = normalize(cross(vec3(0., 0., 1.), ax) + vec3(0., 1e-4, 0.)), face = cross(ax, side);
  float c = cos(iB.w), n = sin(iB.w), tc = cos(iD.y), ts = sin(iD.y);
  vec3 u = side * c + face * n, w = face * c - side * n;
  vec3 a2 = ax * tc + w * ts, w2 = w * tc - ax * ts;
  vec3 mid = (viewMatrix * vec4(iA.xyz, 1.)).xyz;
  float room = smoothstep(.9, 2.0, -mid.z) * spare(mid) * bodies(mid, .2);
  float cap = min(1., max(-mid.z, .1) * .075 / max(iA.w, 1e-4));
  float far_ = smoothstep(3.5, 7., -mid.z / max(projectionMatrix[1][1] / 3.2, .5));
  float size = iA.w * cap * mix(.5, 1., room) * (1. + .25 * far_);
  vec3 k = vec3(size, size * iC.x, size * iC.y);
  vLoc = q;
  vec3 look = normalize(cameraPosition - iA.xyz);
  vEye = vec3(dot(look, a2), dot(look, u), dot(look, w2));
  vPos = iA.xyz + a2 * q.x * k.x + u * q.y * k.y + w2 * q.z * k.z;
  vPos.y = max(vPos.y, .004);
  vAt = form.xy;
  vFace = vec4(hash(s + position.z * 13.7), hash(s + form.w * 5.3 + 2.), form.z, kind);
  vHow = vec4(iC.z * (1. + .1 * far_), iC.w * room, iD.z, iD.x);
  gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.);
}`

const FRAG =
  HEAD +
  SHARED.split('\n')[1] +
  NOISE +
  LIT +
  GILT +
  `
uniform float uNow;
in vec3 vPos, vLoc, vEye; in vec2 vAt; flat in vec4 vHow, vFace; out vec4 o;
const vec3 PLAT = vec3(.96, .94, .9), GOLD = vec3(1., .6, .2);
float box(vec3 d, vec3 at, vec2 size, float soft) {
  float z = dot(d, at);
  if (z <= .05) return 0.;
  vec3 x = normalize(cross(vec3(.01, 1., .02), at)), y = cross(at, x);
  vec2 q = abs(vec2(dot(d, x), dot(d, y)) / z) - size;
  return 1. - smoothstep(-soft, soft, max(q.x, q.y));
}
vec3 hall(vec3 d, float turn) {
  float ct = cos(turn), st = sin(turn);
  d = vec3(d.x * ct - d.z * st, d.y, d.x * st + d.z * ct);
  vec3 c = mix(vec3(.01, .009, .008), vec3(.09, .088, .085), smoothstep(-.1, 1., d.y));
  c += PLAT * box(d, normalize(vec3(-.35, .9, .25)), vec2(.45, .22), .04) * 2.2;
  c += PLAT * box(d, normalize(vec3(.85, .25, .45)), vec2(.09, .7), .03) * 2.0;
  c += PLAT * box(d, normalize(vec3(-.8, .15, .55)), vec2(.12, .55), .04) * 1.3;
  c += PLAT * box(d, normalize(vec3(.2, .35, -.9)), vec2(.6, .1), .04) * 1.8;
  c += PLAT * box(d, normalize(vec3(-.5, .45, -.75)), vec2(.12, .5), .04) * 1.5;
  c += PLAT * box(d, normalize(vec3(.1, .2, 1.)), vec2(.5, .08), .04) * 1.2;
  c += GOLD * box(d, normalize(vec3(.4, -.45, -.8)), vec2(.55, .2), .1) * 1.1;
  c += GOLD * box(d, normalize(vec3(-.6, -.5, .6)), vec2(.4, .18), .1) * .8;
  return c;
}
void main() {
  float heat = vHow.x, fade = vHow.y, glass = vHow.z, seed = vHow.w, fc = vFace.x, fd = vFace.y, type = vFace.z;
  vec3 eye = normalize(cameraPosition - vPos), f = cross(dFdx(vPos), dFdy(vPos));
  vec2 fw = max(fwidth(vAt), vec2(1e-4));
  if (fade < .02) discard;
  f *= inversesqrt(max(dot(f, f), 1e-24)); if (dot(f, eye) < 0.) f = -f;
  float table = step(type, .5), bevel = step(.5, type) * step(type, 1.5), wall = step(1.5, type);
  float turn = seed * 6.283 + uNow * .5;
  vec3 bendN = vec3(vLoc.x, vLoc.y, vLoc.x * .7 - vLoc.y * .4) * (.22 + .15 * fc);
  vec3 fn = normalize(f + bendN);
  float ndv = clamp(dot(f, eye), 0., 1.), fres = .08 + .92 * pow(1. - ndv, 3.);
  vec3 R = reflect(-eye, fn);
  vec3 outer = hall(R, turn);

  vec3 lv = normalize(vEye);
  vec2 deep = vLoc.xy - lv.xy / (abs(lv.z) + .35) * .25;
  float ang = seed * 40.;
  vec2 cutA = vec2(cos(ang), sin(ang)), cutB = vec2(cos(ang + 2.1), sin(ang + 2.1));
  float pa = dot(deep, cutA) - .1, pb = dot(deep, cutB) + .15;
  vec3 inner = normalize(f * vec3(-1., 1., -1.) + vec3(cutA * sign(pa) * .6, cutB.x * sign(pb) * .5) + bendN * 1.5);
  vec3 T = reflect(refract(-eye, fn, .66), inner);
  vec3 through = hall(normalize(T + vec3(0., .2, 0.)), turn + 1.7);

  vec3 key = normalize(vec3(-.45, .8, .4)), rimL = normalize(vec3(.7, .35, -.6));
  float lam = max(dot(f, key), 0.), rim = max(dot(f, rimL), 0.);
  vec3 lamp = shine(vPos, fn, eye, 60.) * .04;
  lamp /= 1. + max(lamp.r, max(lamp.g, lamp.b)) * .8;

  float h = min(heat, 1.4), burn = h * h * 2.4;
  vec3 ember = gilt(h * .72);
  vec3 tint = mix(vec3(.9, .88, .85), vec3(1., .78, .5), smoothstep(.3, 1., fract(seed * 13.7)));
  vec3 body = mix(vec3(.012, .011, .01), vec3(.03, .027, .024), glass);
  float half_ = step(0., pa) * .6 + step(0., pb) * .4;
  body += tint * through * mix(.25, .75, glass) * (.5 + .7 * half_);
  body += tint * (.02 + .06 * half_) * (.4 + lam) * glass;
  body += gilt(.55) * (.015 + .05 * half_) * h;
  float seamIn = (1. - smoothstep(0., .025, abs(pa))) * table;
  body += PLAT * seamIn * .25 * glass;
  float refl = mix(.7, .4 + .8 * fres, glass) + bevel * .45 + wall * .15;
  vec3 c = body + outer * refl + lamp;
  c += PLAT * bevel * pow(lam, 3.) * .5 + PLAT * rim * rim * (bevel + wall) * .35;

  float some = smoothstep(.55, .72, fd + (h - .85) * .5);
  float along = smoothstep(.0, .9, fract(fd * 7.) > .5 ? vAt.x : 1. - vAt.x) * .85 + .15;
  float rimD = table > .5 ? vAt.y : min(vAt.y, 1. - vAt.y);
  float line = 1. - smoothstep(fw.y * .6, fw.y * 2. + .04, rimD);
  float facing = clamp(.35 + lam + rim * .8, 0., 1.4);
  c += PLAT * line * facing * facing * mix(.8, .5, table) * (.15 + 1.1 * fd * fd + .3 * fc);
  c += mix(ember, gilt(h), .4) * burn * some * along * (wall * (.6 + .4 * (1. - abs(vAt.y * 2. - 1.))) + bevel * .75 * (1. - vAt.y * .6));
  float bleed = exp(-vAt.y * 5.5) * table;
  c += ember * burn * some * along * bleed * .8;
  c += gilt(h) * line * some * along * burn * .6 * table;
  float vein = abs(pb + (noise(deep * 5. + seed * 50.) - .5) * .25);
  float veined = step(.5, fract(seed * 5.3)) * table;
  c += mix(ember, gilt(h), .5) * burn * veined * (exp(-vein * 45.) * 1.1 + exp(-vein * 10.) * .1) * smoothstep(1.2, .2, length(vLoc.xy));
  float tip = smoothstep(.45, 1.1, vLoc.x) * step(.55, fract(seed * 7.));
  c += ember * tip * tip * burn * .8;
  c += gilt(.65) * smoothstep(1., 1.5, heat) * (.04 + .12 * lam) * (.4 + half_);

  c = tame(max(c, 0.), 1.4, 3.2);
  float glowA = clamp(max(c.r, c.g) * 1.2, 0., 1.);
  float cover = mix(.9, .36 + .45 * fres + .2 * (bevel + wall), glass);
  cover = clamp(max(cover, glowA), 0., 1.);
  o = vec4(c * fade, cover * fade);
}`

function crystal(): THREE.BufferGeometry {
  const pos: number[] = [],
    form: number[] = []
  let facet = 0
  const put = (id: number, ring: number, u: number, v: number, type: number, edge: number) => {
    pos.push(id, ring, facet)
    form.push(u, v, type, edge)
  }
  const band = (i: number, j: number, lo: number, hi: number, type: number) => {
    facet++
    put(i, lo, 0, 0, type, i)
    put(j, lo, 1, 0, type, i)
    put(j, hi, 1, 1, type, i)
    put(i, lo, 0, 0, type, i)
    put(j, hi, 1, 1, type, i)
    put(i, hi, 0, 1, type, i)
  }
  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6
    band(i, j, 2, 0, 2)
    band(i, j, 0, 1, 1)
    band(i, j, 2, 3, 1)
  }
  for (const [ring, mid] of [
    [1, 4],
    [3, 5],
  ]) {
    facet++
    for (let i = 0; i < 6; i++) {
      put(i, ring, 0, 0, 0, i)
      put((i + 1) % 6, ring, 1, 0, 0, i)
      put(0, mid, 0.5, 1, 0, i)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('form', new THREE.Float32BufferAttribute(form, 4))
  return g
}

export const MARK = {
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha: THREE.ZeroFactor,
  blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  premultipliedAlpha: false,
} satisfies THREE.ShaderMaterialParameters

const TURN = 4 * Math.PI

export class Glass {
  declare bits: Bits
  declare pool: Pool
  declare now: IUniform<number>
  declare clock: number
  constructor(shared: FxUniforms, spare: Sparing, group: Group, r: Chance, count: number) {
    this.bits = new Bits(count, r)
    this.now = { value: 0 }
    this.clock = 0
    const uniforms = { ...shared, ...spare, uNow: this.now }
    const material = layer({ vertexShader: VERT, fragmentShader: FRAG, uniforms, depthWrite: true, ...MARK })
    material.forceSinglePass = true
    this.pool = new Pool({ count, rows: 4, base: crystal(), order: 48, name: 'fx foresight glass', material })
    group.add(this.pool.mesh)
  }
  update(dt: number, real: number): void {
    const B = this.bits
    if (!B.n && !this.pool.mesh.visible) return
    const now = (this.clock += real)
    this.now.value = now % TURN
    B.step(dt, real, true)
    const d = this.pool.data
    let n = 0
    for (let i = 0; i < B.n; i++) {
      const b = B.list[i]
      if (b.wait > 0) continue
      const v = shown(b),
        g = Math.min(1, b.age / b.grow + 0.2),
        sp = Math.hypot(b.vx, b.vy, b.vz)
      if (b.after >= 0 && sp > 1.5 && b.kind > 0) {
        const k = Math.min(1, (dt + (real - dt) * b.free) * 12)
        b.dx += (b.vx / sp - b.dx) * k
        b.dy += (b.vy / sp - b.dy) * k
        b.dz += (b.vz / sp - b.dz) * k
      }
      const o = n++ * 16,
        stretch = 1 + Math.min(b.after >= 0 ? 0.25 : 0.12, sp * b.tail * 0.5),
        ease = 1 - (1 - g) * (1 - g)
      d[o] = b.x + jitter(b, now, 0)
      d[o + 1] = b.y + jitter(b, now, 1)
      d[o + 2] = b.z
      d[o + 3] = b.size * ease * (0.55 + 0.45 * v) * stretch
      d[o + 4] = b.dx
      d[o + 5] = b.dy
      d[o + 6] = b.dz
      d[o + 7] = b.turn + jitter(b, now, 2) * 6
      d[o + 8] = b.wide / stretch
      d[o + 9] = b.thick
      d[o + 10] = b.heat * b.power
      d[o + 11] = Math.min(1, v * 1.6) * Math.min(1, ease * 1.5) * b.solid
      d[o + 12] = b.seed
      d[o + 13] = b.tilt
      d[o + 14] = b.glass
      d[o + 15] = b.form
    }
    send(this.pool, n)
  }
  clear(): void {
    this.bits.clear()
    send(this.pool, 0)
  }
  dispose(): void {
    this.pool.dispose()
  }
}
