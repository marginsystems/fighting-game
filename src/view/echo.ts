import type { BufferGeometry, Texture } from 'three'
import type { MocapBody } from '../fighter/mixamo.ts'
import * as THREE from 'three'
import { clamp, dice, type Vec3 } from '../math.ts'
import { fewer, simplifierReady } from './fewer.ts'

const CELL = 0.2,
  PARK = -40

const NOISE = `
float eh(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
vec3 eh3(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float en(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(eh(i), eh(i + vec3(1, 0, 0)), f.x), mix(eh(i + vec3(0, 1, 0)), eh(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(eh(i + vec3(0, 0, 1)), eh(i + vec3(1, 0, 1)), f.x), mix(eh(i + vec3(0, 1, 1)), eh(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
`
const VERT = `
uniform highp sampler2D uPose; uniform vec4 uBreak, uFrom, uLook;
attribute vec4 skinIndex, skinWeight, cell; attribute vec2 hair;
varying vec3 vRest, vN, vAt; varying vec2 vUv; varying vec4 vCell;
${NOISE}
vec3 turn(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main() {
  ivec4 b = ivec4(skinIndex + .5); vec4 w = skinWeight;
  vec4 q0 = texelFetch(uPose, ivec2(b.x, 0), 0), q1 = texelFetch(uPose, ivec2(b.y, 0), 0), q2 = texelFetch(uPose, ivec2(b.z, 0), 0), q3 = texelFetch(uPose, ivec2(b.w, 0), 0);
  vec3 t0 = texelFetch(uPose, ivec2(b.x, 1), 0).xyz, t1 = texelFetch(uPose, ivec2(b.y, 1), 0).xyz, t2 = texelFetch(uPose, ivec2(b.z, 1), 0).xyz, t3 = texelFetch(uPose, ivec2(b.w, 1), 0).xyz;
  vec3 p = (turn(q0, position) + t0) * w.x + (turn(q1, position) + t1) * w.y + (turn(q2, position) + t2) * w.z + (turn(q3, position) + t3) * w.w;
  vec3 n = turn(q0, normal) * w.x + turn(q1, normal) * w.y + turn(q2, normal) * w.z + turn(q3, normal) * w.w;
  vRest = position; vUv = uv; vCell = vec4(cell.w, 0., hair.x, 0.);
  if (uBreak.x > 0.) {
    int own = int(hair.y + .5); vec4 qc = texelFetch(uPose, ivec2(own, 0), 0); vec3 tc = texelFetch(uPose, ivec2(own, 1), 0).xyz;
    vec3 mid = turn(qc, cell.xyz) + tc, h = eh3(cell.xyz * 37. + 3.), off = mid - uFrom.xyz; float far = length(off.xy);
    float t = max(uBreak.x - far * .1, 0.), hang = (1. - exp(-t * 8.)) / 8. + t * .015, fall = max(uBreak.w - h.x * .12, 0.);
    float close = exp(-far * 2.4);
    vec3 away = off / max(length(off), .05);
    vec3 v = (away * (.5 + 1.2 * h.y) + vec3(uBreak.y * (1. + 3.5 * h.z), .3 * (h.x - .3), (h.x - .5) * 2.)) * uBreak.z * (.08 + 1.6 * close * close);
    vec3 go = v * hang + (vec3(uBreak.y * (.8 + 1.8 * h.z), .3 + .9 * h.y, (h.x - .5) * 2.) + away * .8) * fall * (.6 + .5 * uBreak.z) + vec3(0., -2.6 * fall * fall, 0.);
    float a = (hang * 10. * (.05 + close) + fall * 7.) * (h.y - .5) * 1.8, k = 1. - smoothstep(.1, .55, fall + h.z * .2);
    vec3 ax = normalize(h - .5 + vec3(.01, .02, .03)); vec4 r = vec4(ax * sin(a), cos(a));
    float firm = smoothstep(0., .04, t + fall);
    p = mix(p, mid + turn(r, (turn(qc, position) + tc - mid) * k), firm) + go; p.y = max(p.y, .01); n = turn(r, mix(n, turn(qc, normal), firm));
    vCell.y = firm; vCell.w = h.x;
  }
  vec4 at = modelMatrix * vec4(p, 1.); vAt = at.xyz; vN = mat3(modelMatrix) * n;
  gl_Position = projectionMatrix * viewMatrix * at;
}`
const CUT = `
uniform sampler2D tMap; uniform vec4 uLook, uBreak, uFrom;
varying vec3 vRest, vN, vAt; varying vec2 vUv; varying vec4 vCell;
${NOISE}
float worn(vec4 m) {
  if (vCell.z > .5 && m.a < .45) discard;
  vec3 q = vRest * vec3(2.5, 4., 2.5);
  float n = en(q) * .65 + en(q * 2.3 + 4.) * .25 + en(q * 5.1 + 9.) * .1;
  float e = clamp((n - .5) * 1.6 + .5, 0., 1.) * .7 + .15 + (1. - vRest.y / 1.9) * .15 - uLook.y * 1.1 + .05;
  if (e < 0.) discard;
  return e;
}`
const DEEP = `${CUT}
void main() { worn(texture2D(tMap, vUv)); gl_FragColor = vec4(0.); }`
const FRAG = `${CUT}
uniform sampler2D tRelief, tGlow; uniform float uTime; uniform vec4 uTint;
void main() {
  vec4 m = texture2D(tMap, vUv); float e = worn(m);
  vec4 rel = texture2D(tRelief, vUv);
  vec3 N = normalize(vN + vec3(0., 1e-5, 0.)), V = normalize(cameraPosition - vAt);
  if (dot(N, V) < 0.) N = -N;
  vec2 s = rel.xy * 2. - 1.;
  vec3 px = dFdx(vAt), py = dFdy(vAt); vec2 ux = dFdx(vUv), uy = dFdy(vUv);
  vec3 a = cross(py, N), b = cross(N, px), T = a * ux.x + b * uy.x, B = a * ux.y + b * uy.y;
  float inv = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20));
  N = normalize(N + (T * s.x - B * s.y) * inv * 1.2);
  float l = dot(m.rgb, vec3(.3, .59, .11)), ao = mix(.5, 1., rel.a);
  float face = clamp(dot(N, V), 0., 1.), rim = pow(1. - face + 1e-4, 2.4), soft = pow(1. - face + 1e-4, 1.2);
  vec3 R = reflect(-V, N);
  float sky = smoothstep(-.1, .8, R.y), band = smoothstep(.75, .98, sin(R.y * 6. + R.x * 3.) * .5 + .5) * smoothstep(-.4, .3, R.y);
  vec3 key = normalize(vec3(.45, .75, .5)); float lit = max(dot(N, key), 0.), spec = pow(max(dot(N, normalize(key + V)), 0.), 60.);
  vec3 gold = uTint.rgb, white = mix(vec3(1., .93, .8), uTint.rgb, uTint.a * .8);
  float flow = en(vRest * vec3(6., 3., 6.) + vec3(0., -uTime * 1.6, 0.)) * .6 + en(vRest * vec3(16., 7., 16.) + vec3(0., -uTime * 2.6, 0.)) * .4;
  float vein = smoothstep(.55, .8, flow);
  float tone = clamp(sqrt(l) * 1.5, .1, 1.);
  vec3 deep = mix(vec3(.02, .014, .01), gold * .55, tone * (.25 + .75 * lit * lit)) * ao;
  vec3 body = deep + mix(vec3(.03, .025, .02), gold * .7, sky) * (.05 + .4 * soft) * ao;
  body += white * (band * .16 * ao + spec * 1.8);
  body += mix(gold, white, rim * .6) * rim * (2.4 + 1.6 * uLook.z) * (.7 + .6 * flow);
  body += gold * vein * (.18 + .5 * soft) * (.5 + tone);
  vec3 g = texture2D(tGlow, vUv).rgb; body += (g.r + g.g + g.b) * gold;
  float seam = (1. - smoothstep(0., .05, e)) * step(.001, uLook.y);
  body += mix(gold, white, .4) * seam * 2.;
  body += mix(gold, white, .4) * uLook.z * (.1 + .45 * tone) * (.4 + soft);
  float shard = vCell.y;
  vec3 glass = deep * (1. + vCell.w) + gold * .08 * vCell.w;
  glass += mix(gold, white, .3) * 2.6 * rim + white * (band * .4 + spec * 2.);
  body = mix(body, glass, shard * .6);
  body += white * shard * 2.5 * pow(max(sin(vCell.w * 40. + uTime * 7.), 0.), 16.) * (.3 + rim);
  float alpha = uLook.x * mix(uLook.w, 1., clamp(rim * 1.6 + seam + shard * .1 + uLook.z * .3 + spec, 0., 1.));
  gl_FragColor = vec4(body * alpha, alpha);
}`

void simplifierReady().catch(() => {})

function lighter(g: BufferGeometry, most: number): ArrayLike<number> {
  const index = g.index
  if (!index) return []
  if (index.count <= most * 3) return index.array
  const copy = new THREE.BufferGeometry()
  for (const n of ['position', 'normal', 'uv']) copy.setAttribute(n, g.attributes[n])
  copy.setIndex(index)
  fewer(copy, { enough: most, off: 0.012, allowed: { normal: 0.5, uv: 0.03 } })
  return copy.index?.array ?? index.array
}

function* merging(body: MocapBody, most: number): Generator<void, BufferGeometry> {
  const hair = body.parts.find((p) => p.kind === 'hair' && !p.grown),
    sources = [body.under.geometry, ...(hair ? [hair.geometry] : [])],
    lists: ArrayLike<number>[] = []
  for (const [i, g] of sources.entries()) {
    lists.push(lighter(g, i ? most / 4 : most))
    yield
  }
  const rand = dice(911),
    seeds = new Map<number, number[]>(),
    seed = (x: number, y: number, z: number) => {
      const k = (x + 64) * 16384 + (y + 64) * 128 + (z + 64)
      let s = seeds.get(k)
      if (!s) {
        s = [
          (x + 0.15 + rand() * 0.7) * CELL,
          (y + 0.15 + rand() * 0.7) * CELL,
          (z + 0.15 + rand() * 0.7) * CELL,
          rand(),
          seeds.size,
          -1,
        ]
        seeds.set(k, s)
      }
      return s
    },
    nearest = (x: number, y: number, z: number) => {
      const cx = Math.floor(x / CELL),
        cy = Math.floor(y / CELL),
        cz = Math.floor(z / CELL),
        ox = x / CELL - cx < 0.5 ? -1 : 1,
        oy = y / CELL - cy < 0.5 ? -1 : 1,
        oz = z / CELL - cz < 0.5 ? -1 : 1
      let best = seed(cx, cy, cz),
        d = Infinity
      for (let i = 0; i < 8; i++) {
        const s = seed(cx + (i & 1) * ox, cy + ((i >> 1) & 1) * oy, cz + ((i >> 2) & 1) * oz),
          q = (s[0] - x) ** 2 + ((s[1] - y) * 0.8) ** 2 + (s[2] - z) ** 2
        if (q < d) {
          d = q
          best = s
        }
      }
      return best
    }
  const total = lists.reduce((n, l) => n + l.length, 0),
    P = new Float32Array(total * 3),
    N = new Float32Array(total * 3),
    U = new Float32Array(total * 2),
    I = new Float32Array(total * 4),
    W = new Float32Array(total * 4),
    C = new Float32Array(total * 4),
    H = new Float32Array(total * 2),
    index = new Uint32Array(total)
  let made = 0,
    at = 0
  for (const [part, g] of sources.entries()) {
    const { position, normal, uv, skinIndex, skinWeight } = g.attributes,
      list = lists[part],
      seen = new Map<number, number>()
    for (let t = 0; t < list.length; t += 3) {
      if (t % 6000 === 5997) yield
      const i0 = list[t],
        i1 = list[t + 1],
        i2 = list[t + 2],
        s = nearest(
          (position.getX(i0) + position.getX(i1) + position.getX(i2)) / 3,
          (position.getY(i0) + position.getY(i1) + position.getY(i2)) / 3,
          (position.getZ(i0) + position.getZ(i1) + position.getZ(i2)) / 3,
        )
      if (s[5] < 0) s[5] = skinIndex.getX(i0)
      for (let j = 0; j < 3; j++) {
        const v = list[t + j],
          id = v * 4096 + s[4]
        let o = seen.get(id)
        if (o === undefined) {
          o = made++
          seen.set(id, o)
          for (let c = 0; c < 3; c++) {
            P[o * 3 + c] = position.getComponent(v, c)
            N[o * 3 + c] = normal.getComponent(v, c)
          }
          U[o * 2] = uv.getX(v)
          U[o * 2 + 1] = uv.getY(v)
          for (let c = 0; c < 4; c++) {
            I[o * 4 + c] = skinIndex.getComponent(v, c)
            W[o * 4 + c] = skinWeight.getComponent(v, c)
            C[o * 4 + c] = s[c]
          }
          H[o * 2] = part
          H[o * 2 + 1] = s[5]
        }
        index[at++] = o
      }
    }
  }
  const g = new THREE.BufferGeometry(),
    put = (name: string, data: Float32Array, n: number) =>
      g.setAttribute(name, new THREE.BufferAttribute(data.slice(0, made * n), n))
  put('position', P, 3)
  put('normal', N, 3)
  put('uv', U, 2)
  put('skinIndex', I, 4)
  put('skinWeight', W, 4)
  put('cell', C, 4)
  put('hair', H, 2)
  g.setIndex(new THREE.BufferAttribute(index, 1))
  return g
}

interface Shape {
  steps: Generator<void, BufferGeometry> | null
  done: BufferGeometry | null
}
const shapes = new WeakMap<MocapBody, Shape>()
let eager = false
export const eagerEchoes = (): void => {
  eager = true
}

export function shaped(body: MocapBody, budget = 4): boolean {
  let s = shapes.get(body)
  if (!s) shapes.set(body, (s = { steps: merging(body, body.quality === 'low' ? 12000 : 40000), done: null }))
  const from = performance.now()
  while (s.steps) {
    const r = s.steps.next()
    if (r.done) {
      s.done = r.value
      s.steps = null
    } else if (!eager && performance.now() - from > budget) return false
  }
  return true
}
function shapeOf(body: MocapBody): BufferGeometry {
  shaped(body, Infinity)
  const done = shapes.get(body)?.done
  if (!done) throw new Error('Missing shape of an echo')
  return done
}

export interface Leave {
  life?: number
  hold?: number
  alpha?: number
  fill?: number
  heat?: number
  dx?: number
  dz?: number
  drift?: number
  stay?: boolean
}

type EchoUniforms = {
  uPose: { value: Texture }
  uLook: { value: THREE.Vector4 }
  uBreak: { value: THREE.Vector4 }
  uFrom: { value: THREE.Vector4 }
}

export class Echo {
  readonly group = new THREE.Group()
  private readonly pose: Float32Array
  private readonly map: THREE.DataTexture
  private readonly u: EchoUniforms
  private readonly mats: THREE.ShaderMaterial[]
  on = false
  age = 0
  life = 0.4
  hold = 0
  alpha = 1
  heat = 0
  drift = 0
  stay = false
  broken = false
  loose = -1
  x = 0
  constructor(g: BufferGeometry, bones: number, shared: Record<string, THREE.IUniform>, order: number) {
    this.pose = new Float32Array(bones * 16)
    this.map = new THREE.DataTexture(this.pose, bones, 4, THREE.RGBAFormat, THREE.FloatType)
    this.map.needsUpdate = true
    this.u = {
      uPose: { value: this.map },
      uLook: { value: new THREE.Vector4(1, 0, 0, 0.6) },
      uBreak: { value: new THREE.Vector4() },
      uFrom: { value: new THREE.Vector4() },
    }
    const uniforms = { ...shared, ...this.u },
      deep = new THREE.ShaderMaterial({
        uniforms,
        vertexShader: VERT,
        fragmentShader: DEEP,
        colorWrite: false,
        transparent: true,
        side: THREE.DoubleSide,
        forceSinglePass: true,
      }),
      lit = new THREE.ShaderMaterial({
        uniforms,
        vertexShader: VERT,
        fragmentShader: FRAG,
        transparent: true,
        depthWrite: false,
        depthFunc: THREE.LessEqualDepth,
        side: THREE.DoubleSide,
        forceSinglePass: true,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
      })
    this.mats = [deep, lit]
    this.mats.forEach((m, i) => {
      const mesh = new THREE.Mesh(g, m)
      mesh.frustumCulled = false
      mesh.renderOrder = 10 + order * 2 + i
      mesh.name = 'echo'
      this.group.add(mesh)
    })
    this.group.position.y = PARK
  }
  take(body: MocapBody, o: Leave = {}, pose: Float32Array = body.pose): void {
    this.pose.set(pose)
    this.map.needsUpdate = true
    const p = body.group.position
    this.x = p.x + (o.dx ?? 0)
    this.group.position.set(this.x, p.y, p.z + (o.dz ?? 0))
    this.group.scale.x = body.group.scale.x
    this.group.rotation.y = 0
    this.group.visible = true
    this.on = true
    this.age = 0
    this.life = o.life ?? 0.4
    this.hold = o.hold ?? 0
    this.alpha = o.alpha ?? 0.8
    this.heat = o.heat ?? 0.3
    this.drift = o.drift ?? 0
    this.stay = !!o.stay
    this.broken = false
    this.loose = -1
    this.u.uLook.value.set(this.alpha, 0, this.heat, o.fill ?? 0.55)
    this.u.uBreak.value.set(0, 0, 0, 0)
  }
  wear(pose: Float32Array): void {
    this.pose.set(pose)
    this.map.needsUpdate = true
  }
  place(x: number, z: number, turn: number): void {
    this.x = x
    this.group.position.x = x
    this.group.position.z = z
    this.group.rotation.y = turn
  }
  show(k: number): void {
    this.u.uLook.value.x = this.alpha * k
  }
  shatter(x: number, y: number, dir: number, power = 1): void {
    this.broken = true
    this.loose = -1
    const c = Math.cos(this.group.rotation.y)
    this.u.uFrom.value.set((x - this.group.position.x) * c, y, 0, 0)
    this.u.uBreak.value.set(1e-3, dir * c, power, 0)
  }
  release(): void {
    if (this.broken && this.loose < 0) this.loose = 0
    if (!this.broken && this.stay) {
      this.stay = false
      this.age = this.hold
    }
  }
  step(dt: number, real: number): void {
    if (!this.on) return
    const look = this.u.uLook.value,
      b = this.u.uBreak.value
    this.heat *= Math.exp(-real * 5)
    look.z = this.heat
    if (this.broken) {
      b.x += Math.max(dt, real * 0.35)
      if (b.x > 1.6 && this.loose < 0) this.loose = 0
      if (this.loose >= 0) {
        this.loose += Math.max(dt, real * 0.6)
        b.w = this.loose
        if (this.loose > 0.7) this.hide()
      }
      return
    }
    this.age += Math.max(dt, real * 0.5)
    this.group.position.x += this.drift * dt
    this.drift *= Math.exp(-dt * 5)
    if (this.stay) {
      if (this.age > 6) this.release()
      return
    }
    const k = clamp((this.age - this.hold) / this.life)
    look.y = k * k * (3 - 2 * k) * 0.6 + k * 0.4
    look.x = this.alpha * (1 - k * 0.7)
    if (k >= 1) this.hide()
  }
  hide(): void {
    this.on = false
    this.broken = false
    this.stay = false
    this.group.visible = false
  }
  dispose(): void {
    this.group.removeFromParent()
    for (const m of this.mats) m.dispose()
    this.map.dispose()
  }
}

export class Echoes {
  readonly group = new THREE.Group()
  readonly all: Echo[]
  readonly body: MocapBody
  private readonly shape: BufferGeometry
  private readonly time = { value: 0 }
  private drawn = 0
  private next = 0
  constructor(body: MocapBody, scene: THREE.Object3D, count: number, tint?: Vec3) {
    this.body = body
    this.shape = shapeOf(body)
    const shared = {
      tMap: { value: body.painted.map },
      tRelief: { value: body.relief.texture },
      tGlow: body.u.tGlow,
      uTime: this.time,
      uTint: { value: tint ? new THREE.Vector4(...tint, 0.8) : new THREE.Vector4(1, 0.66, 0.28, 0) },
    }
    this.all = Array.from({ length: count }, (_, i) => new Echo(this.shape, body.bones.length, shared, i))
    for (const e of this.all) {
      e.take(body)
      e.on = false
      e.group.position.y = PARK
      this.group.add(e.group)
    }
    this.all[0].group.children[1].onAfterRender = () => {
      this.drawn++
    }
    this.group.name = 'echoes'
    scene.add(this.group)
  }
  leave(o: Leave = {}, pose?: Float32Array): Echo {
    let pick = this.all.find((e) => !e.on)
    if (!pick) {
      pick = this.all[this.next++ % this.all.length]
      for (const e of this.all) if (!e.stay && !e.broken && (pick.stay || pick.broken || e.age > pick.age)) pick = e
    }
    pick.take(this.body, o, pose)
    return pick
  }
  update(dt: number, real: number, hidden: boolean): void {
    this.time.value = (this.time.value + real) % 100
    this.group.visible = !hidden
    for (const e of this.all) {
      if (e.on) e.step(dt, real)
      else {
        e.group.visible = this.drawn < 2 && e === this.all[0]
        e.group.position.y = PARK
      }
    }
  }
  clear(): void {
    for (const e of this.all) {
      e.hide()
      e.group.position.y = PARK
    }
  }
  dispose(): void {
    for (const e of this.all) e.dispose()
    this.group.removeFromParent()
    this.shape.dispose()
  }
}
