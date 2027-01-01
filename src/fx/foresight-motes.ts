import type { Chance } from '../math.ts'
import type { FxUniforms } from './uniforms.ts'
import type { Group } from 'three'
import * as THREE from 'three'
import { HEAD, SHARED, NOISE } from './glsl.ts'
import { Pool, layer } from './pool.ts'
import type { Sparing } from './foresight-glass.ts'
import { Bits, shown, send, jitter } from './foresight-bits.ts'
import { GILT, MARK, SPARE } from './foresight-glass.ts'

export const MOTE = 0,
  DROP = 1,
  GLINT = 2,
  CRACK = 3,
  SPIKE = 4,
  HAZE = 5,
  BLADE = 6

const VERT =
  HEAD +
  SHARED +
  SPARE +
  `
in vec2 at; in vec4 iA, iB, iC, iD; out vec2 vAt; flat out vec4 vHow, vMore;
void main() {
  float kind = iB.w; vec4 mv = viewMatrix * vec4(iA.xyz, 1.); float far_ = smoothstep(3.5, 7., -mv.z / max(projectionMatrix[1][1] / 3.2, .5)), w = iA.w * (kind > 4.5 ? 1. : 1. + .3 * far_);
  float px = uPix * max(-mv.z, .1), gain = spare(mv.xyz) * (1. + .15 * far_);
  if (kind < 1.5) gain *= mix(1., bodies(mv.xyz, .1), .6);
  vAt = at; vMore = iD;
  if ((kind > 1.5 && kind < 2.5) || (kind > 4.5 && kind < 5.5)) {
    if (kind < 4.5) w *= slim(mv.xyz) * .6 + .4 * clamp(-mv.z / 4., .4, 1.);
    float c = cos(iB.x), s = sin(iB.x); vec2 q = at * vec2(1., kind > 4.5 ? iB.y : .6);
    mv.xy += vec2(q.x * c - q.y * s, q.x * s + q.y * c) * w; vAt = q;
    vMore.w = px / max(w, 1e-4);
  } else {
    vec3 dv = (viewMatrix * vec4(iB.xyz, 0.)).xyz;
    float l = length(dv.xy); vec2 d = l > 1e-5 ? dv.xy / l : vec2(cos(iC.z * 40.), sin(iC.z * 40.)), n = vec2(-d.y, d.x);
    float ww = max(w, px * 1.1); gain *= mix(1., w / ww, .6);
    float u = at.x * .5 + .5;
    if (kind > 2.5) {
      float pad = kind < 3.5 ? ww * 4. : ww * 1.8;
      float arc = kind > 3.5 ? iD.y * l : 0.;
      mv.xyz += dv * u; mv.xy += n * arc * 4. * u * (1. - u);
      vec2 nn = normalize(n - d * (arc * 4. * (1. - 2. * u) / max(l, 1e-4)));
      mv.xy += nn * at.y * pad + d * at.x * (kind < 3.5 ? ww * .7 : 0.);
      vAt = vec2(u, at.y * pad / ww); vMore.w = l / ww;
    } else {
      mv.xyz -= dv * (1. - u); mv.xy += n * at.y * ww * 2. + d * at.x * ww * 2.;
      vMore.w = l / (ww * 2.);
    }
  }
  vHow = vec4(iC.x, iC.y * gain * smoothstep(.5, 1.2, -mv.z), iC.z, kind);
  gl_Position = closer(projectionMatrix * mv, mv.xyz, iC.w);
}`

const FRAG =
  HEAD +
  NOISE +
  GILT +
  `
in vec2 vAt; flat in vec4 vHow, vMore; out vec4 o;
float ray(vec2 q, float len, float th) {
  float t = clamp(1. - q.x / len, 0., 1.) * step(0., q.x), w = th * (.5 + 1.5 * t * t);
  return exp(-q.y * q.y / (w * w)) * t * sqrt(t);
}
void main() {
  float h = vHow.x, p = vHow.y, s = vHow.z * 71., kind = vHow.w, len = vMore.w; vec3 c = vec3(0.);
  if (kind < 1.5) {
    float u = vAt.x * .5 + .5, along = vAt.x * (len * .5 + 1.), half_ = len * .5;
    vec2 q = vec2(max(abs(along) - half_, 0.), vAt.y) * 2.;
    float st = clamp(len * .3, 0., 1.);
    q.y /= mix(1., mix(.3, 1., u), st);
    float r = dot(q, q), core = exp(-r * 4.), halo = max(exp(-r * 1.1) - .02, 0.) * .1;
    float tail = mix(1., u * u * 1.1 + .03, st);
    float grain = mix(1., .3 + 1.3 * noise(vec2(u * len * .4, s)), st * vMore.x);
    if (kind < .5) c = gilt(h * mix(1., .6 + .4 * u, st)) * (core * (1. + 2.7 * h * h) + halo * 1.5) * tail * grain;
    else {
      vec2 g = q - vec2(-.25, .3); float sp = exp(-dot(g, g) * 7.);
      c = (vec3(1., .93, .82) * sp * 2.6 + gilt(.7) * core * .5) * tail;
    }
  } else if (kind < 2.5) {
    vec2 q = vAt; float r = length(q), th = max(len * 1.3, .014);
    float k = ray(q, 1., th) * 1.3 + ray(vec2(-q.x, q.y), .6, th) + ray(q.yx, .5, th * .8) * .8 + ray(vec2(-q.y, q.x), .32, th * .8) * .7;
    vec2 dg = vec2(q.x + q.y, q.x - q.y) * .707;
    k += ray(dg, .3, th * .7) * .5 + ray(vec2(-dg.y, dg.x), .2, th * .7) * .4;
    float heart = exp(-r * r / max(th * th * 9., .0006));
    k += heart * 1.7 + exp(-r * 14.) * .16 * smoothstep(.6, .2, r);
    c = mix(gilt(.7), gilt(1.5), clamp(k * .7, 0., 1.)) * k * 2.2;
  } else if (kind < 3.5) {
    float u = vAt.x, x = u * len * .1;
    float cell = x * 1.3 + s, i = floor(cell), jag = (mix(hash(i), hash(i + 1.), fract(cell)) - .5) * .7;
    float y = vAt.y - jag * sin(u * 3.1416);
    float w = mix(1., vMore.y, u), seen = step(u, vMore.x);
    float core = exp(-y * y / max(w * w, .03)), glow_ = exp(-abs(y) / (w * 1.6 + .3)) * .14;
    float brk = .5 + .8 * noise(vec2(x * 1.7, s + 3.));
    float cut = smoothstep(vMore.z, vMore.z + .25, noise(vec2(x * .8, s + 9.)) + .25 * (1. - vMore.z));
    c = gilt(h + core * .1) * (core * (.8 + 1.6 * h) + glow_) * brk * seen * cut;
  } else if (kind < 4.5) {
    float u = vAt.x, from = vMore.x, t = clamp((u - from) / max(1. - from, .05), 0., 1.);
    float peak = .3 + .4 * fract(s * 3.7);
    float prof = t < peak ? pow(t / peak, 1.3) : pow(max(1. - (t - peak) / (1. - peak), 0.), 1.1);
    float y = vAt.y + (noise(vec2(u * 6., s)) - .5) * .4;
    float body = 1. - smoothstep(prof * .2, prof + .05, abs(y));
    float facet = mix(.55, 1.15, smoothstep(-.4, .2, y / max(prof, .05))) * (.7 + .5 * noise(vec2(u * 9., s + 4.)));
    float brk = smoothstep(.25, .55, noise(vec2(u * 4.5 + s, 1.)) + .5 - vMore.z);
    c = gilt(h * (.7 + .4 * t) + .15 * prof) * body * facet * (1. + 2.2 * h) * (.4 + .6 * prof) * step(from, u) * brk;
  } else if (kind > 5.5) {
    float u = vAt.x, from = vMore.x, t = clamp((u - from) / max(1. - from, .05), 0., 1.);
    float prof = t < .18 ? .35 + .65 * t / .18 : pow(max(1. - (t - .18) / .82, 0.), 1.3);
    float y = vAt.y / max(prof, .02), aa = clamp(fwidth(vAt.y) / max(prof, .05), .02, .6);
    float body = 1. - smoothstep(1. - aa, 1. + aa * .5, abs(y));
    float side = step(0., vAt.y + prof * .2), spine = exp(-abs(vAt.y + prof * .2) * 5.);
    vec3 col = mix(gilt(.55 + .3 * h * (1. - t)), gilt(.95 + .35 * h), side * .8 + spine * .3);
    c = col * body * (mix(.55, 1.5, side) + spine * .8) * (1.15 - .5 * t) * step(from, u) * step(.001, prof);
  } else {
    vec2 q = vAt; float r = length(q);
    float n = fbm(q * vec2(2.2, 3.5) + s + vMore.x), m = noise(q * vec2(1.5, 9.) + s * 2.);
    float k = max(1. - r + (n - .5) * .9, 0.) * (1. - smoothstep(.6, 1., r)); k = k * k * (.4 + m);
    c = gilt(h) * k;
  }
  c = tame(max(c, 0.) * p, 1.5, 3.4);
  o = vec4(c, kind > 4.5 && kind < 5.5 ? 0. : clamp(max(c.r, c.g) * 1.2, 0., 1.));
}`

function ribbon(): THREE.BufferGeometry {
  const at: number[] = [],
    index: number[] = [],
    parts = 6
  for (let i = 0; i <= parts; i++) {
    const x = (i / parts) * 2 - 1
    at.push(x, -1, x, 1)
    if (i < parts) index.push(i * 2, i * 2 + 2, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 1)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('at', new THREE.Float32BufferAttribute(at, 2))
  g.setIndex(index)
  return g
}

export class Motes {
  declare bits: Bits
  declare pool: Pool
  declare now: number
  constructor(shared: FxUniforms, spare: Sparing, group: Group, r: Chance, count: number) {
    this.bits = new Bits(count, r)
    this.now = 0
    const material = layer({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: { ...shared, ...spare },
      ...MARK,
      blendDst: THREE.OneFactor,
    })
    material.forceSinglePass = true
    this.pool = new Pool({ count, rows: 4, base: ribbon(), order: 53, name: 'fx foresight motes', material })
    this.pool.mesh.layers.set(3)
    group.add(this.pool.mesh)
  }
  update(dt: number, real: number): void {
    const B = this.bits
    if (!B.n && !this.pool.mesh.visible) return
    this.now += real
    B.step(dt, real, false)
    const d = this.pool.data
    let n = 0
    for (let i = 0; i < B.n; i++) {
      const b = B.list[i]
      if (b.wait > 0) continue
      if (b.y < 0) {
        b.y = 0.01
        b.vy = Math.abs(b.vy) * 0.25
      }
      const v = shown(b),
        g = Math.min(1, b.age / b.grow),
        u = b.after < 0 ? 0 : b.after / b.life,
        o = n++ * 16
      let size = b.size,
        power = b.power * v * g,
        x = b.x + jitter(b, this.now, 0),
        y = b.y + jitter(b, this.now, 1),
        z = b.z,
        ex = 0,
        ey = 0,
        ez = 0
      const tl = Math.hypot(b.vx, b.vy, b.vz) * b.tail,
        tk = b.tail * (tl > 0.34 ? 0.34 / tl : 1)
      d[o + 4] = b.vx * tk
      d[o + 5] = b.vy * tk
      d[o + 6] = b.vz * tk
      if (b.kind === MOTE || b.kind === DROP) {
        const tw = 0.5 + 0.5 * Math.sin(this.now * (4 + b.seed * 9) + b.seed * 90)
        power *= b.after < 0 ? 0.45 + 1.1 * tw * tw : 0.8 + 0.4 * tw
        ex = b.glass
        if (b.after < 0 && b.thick > 5) {
          const k = Math.max(0, 1 - b.age * 1.5) * 0.6 + 0.4
          d[o + 4] += b.dx * b.wide * k
          d[o + 5] += b.dy * b.wide * k
          d[o + 6] += b.dz * b.wide * k
        }
      } else if (b.kind === GLINT) {
        d[o + 4] = b.turn
        d[o + 5] = d[o + 6] = 0
        size *= (0.3 + 0.7 * (1 - (1 - g) * (1 - g))) * (0.45 + 0.55 * v)
        power = b.power * v * v * g
      } else if (b.kind === CRACK) {
        d[o + 4] = b.dx
        d[o + 5] = Math.max(b.dy, 0.01 - y)
        d[o + 6] = b.dz
        ex = g * 1.01
        ey = b.wide
        ez = u * 0.9
        power = b.power * v
      } else if (b.kind === SPIKE) {
        const reach = 1 - (1 - g) * (1 - g) * (1 - g)
        x += b.dx * u * 0.25
        y = Math.max(0.02, y + b.dy * u * 0.25)
        z += b.dz * u * 0.25
        d[o + 4] = b.dx * reach
        d[o + 5] = Math.max(b.dy * reach, 0.02 - y)
        d[o + 6] = b.dz * reach
        ex = u * u * 0.9
        ey = b.bend
        ez = u * 0.8
        size *= 1 - u * 0.5
        power = b.power * Math.min(1, v * 1.4) * Math.min(1, 0.3 + g)
      } else if (b.kind === BLADE) {
        const reach = 0.7 + 0.3 * (1 - (1 - g) * (1 - g))
        d[o + 4] = b.dx * reach
        d[o + 5] = Math.max(b.dy * reach, 0.02 - y)
        d[o + 6] = b.dz * reach
        ex = u * u * 0.95
        size *= 1 - u * 0.6
        power = b.power * Math.min(1, v * 1.5)
      } else {
        d[o + 4] = b.turn
        d[o + 5] = b.wide
        d[o + 6] = 0
        size *= 0.6 + 0.6 * (1 - (1 - u) * (1 - u))
        ex = b.age * 0.8
      }
      d[o] = x
      d[o + 1] = y
      d[o + 2] = z
      d[o + 3] = size
      d[o + 7] = b.kind
      d[o + 8] = b.heat
      d[o + 9] = Math.max(0, power) * b.solid
      d[o + 10] = b.seed
      d[o + 11] = b.kind === BLADE ? 0.9 : b.kind === GLINT ? 0.4 : b.kind === CRACK ? 0.2 : 0.12
      d[o + 12] = ex
      d[o + 13] = ey
      d[o + 14] = ez
      d[o + 15] = 0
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
