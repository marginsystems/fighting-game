import type {
  BufferGeometry,
  DataTexture,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
  ShaderMaterialParameters,
  Vector3,
} from 'three'
import type { Chance, Quat, Vec3 } from '../../math.ts'
import type { BoneFile, Fit, Pause, XrayBody } from './xray_fit.ts'
import { FINGER, LIMB, NEXT, fitBones, load, required } from './xray_fit.ts'
import { BONE, FLESH, CHAPTERS, LAYERS, SHELL } from './xray_glsl.ts'
import { jointName } from '../pack.ts'
import { quiet } from './quiet.ts'
import { solid } from './materials.ts'
import { uniforms } from './uniforms.ts'
import * as THREE from 'three'
import { bodyMesh } from '../../geometry.ts'
import { add, sub, mad, rot, dot, cross, unit, len, qmul, qinv, qaxis, qz, clamp, smooth, chance } from '../../math.ts'

interface Region {
  a: number
  oa: Vec3
  b: number
  ob: Vec3
  r: number
}
type Where = [from: string, start: Vec3, to: string, end: Vec3, radius: number]
type Focus = string | Region | number[] | Vector3 | null
type Layer = Mesh<BufferGeometry, THREE.Material>
type Put = <T extends Layer>(mesh: T, order?: number) => T
type Fragments = Mesh<InstancedBufferGeometry, ShaderMaterial>

interface Piece {
  seed: Vec3
  hold: Vec3
  turn: [axis: Vec3, radians: number]
  go: Vec3
  bulk?: number
}
interface Crack {
  k: number
  pieces: Piece[]
  rough: number
  at: Vec3
  carrier: number
  mesh: Fragments
  x: number
  v: number
  to: number
  age: number
}

const AROUND: Record<string, Where> = {
  head: ['head', [0.02, 0.075, 0], 'head', [0.035, 0.115, 0], 0.185],
  neck: ['neck', [0, -0.03, 0], 'head', [0, 0.04, 0], 0.15],
  chest: ['spine', [0.01, 0.04, 0], 'chest', [0, 0.075, 0], 0.24],
  spine: ['waist', [0, 0.05, 0], 'spine', [0, 0.08, 0], 0.22],
  waist: ['root', [0, 0.1, 0], 'spine', [0, 0.02, 0], 0.22],
  root: ['root', [0, -0.02, 0], 'root', [0, 0.08, 0], 0.23],
  collar: ['collar', [0, 0, 0], 'arm', [0, 0, 0], 0.15],
  arm: ['arm', [0, 0.02, 0], 'fore', [0, -0.02, 0], 0.15],
  fore: ['fore', [0, 0.03, 0], 'hand', [0, -0.02, 0], 0.135],
  hand: ['hand', [0, 0, 0], 'middle2', [0, 0, 0], 0.12],
  thigh: ['thigh', [0, 0, 0], 'shin', [0, -0.04, 0], 0.2],
  shin: ['shin', [0, 0.04, 0], 'foot', [0, 0, 0], 0.155],
  foot: ['foot', [-0.02, -0.01, 0], 'toe', [0.02, 0.01, 0], 0.15],
  toe: ['foot', [0.05, -0.02, 0], 'toe', [0.04, 0, 0], 0.13],
}
const HITS: Record<string, [at: Vec3, diameter: number, gap: number]> = {
  head: [[0.105, 0.085, 0.038], 0.024, 0.021],
  jaw: [[0.055, -0.055, 0.042], 0.016, 0.014],
  chest: [[0.085, 0.105, 0.115], 0.03, 0.034],
  root: [[0.045, 0.085, 0.125], 0.03, 0.028],
  hand: [[0, -0.08, 0], 0.013, 0.016],
  foot: [[0.06, -0.02, 0], 0.016, 0.016],
  toe: [[0.02, 0, 0], 0.01, 0.012],
}

type XrayUniforms = Record<'uXa' | 'uXb' | 'uXk' | 'uXl' | 'uXglass' | 'uXhead', THREE.IUniform<THREE.Vector4>> &
  Record<'uXpass' | 'uXhair', THREE.IUniform<number>>

export class Xray {
  declare building?: boolean
  declare src: BoneFile
  declare skeleton: Layer
  declare put: Put
  declare readonly body: XrayBody
  ready: Promise<Xray> | null = null
  declare fitted: Fit
  amount = 0
  pulse = 0
  clock = 0
  readonly glsl = CHAPTERS
  again = 0
  gone = false
  geometry: BufferGeometry | null = null
  declare tBones: DataTexture
  declare tCrack: DataTexture
  declare uClock: THREE.IUniform<number>
  declare whole: ShaderMaterial
  declare broken: ShaderMaterial
  declare chips: ShaderMaterial
  declare headAt: THREE.IUniform<Vector3>
  declare max: number
  declare shards: InstancedBufferGeometry
  declare used: number
  trial = false
  target: Region | null = null
  late: number[] | null = null
  before: [number, Focus] | null = null
  last: Crack | null = null
  readonly cracks = new Map<number, Crack>()
  readonly pool = new Map<number, Fragments>()
  readonly waiting: [string, number, number[] | null][] = []
  readonly parts: Layer[] = []
  declare joint: number[]
  declare readonly u: XrayUniforms
  constructor(body: XrayBody) {
    this.body = body
    this.u = {
      uXa: { value: new THREE.Vector4(0, 0, 0, 0) },
      uXb: { value: new THREE.Vector4(0, 0, 0, 0) },
      uXk: { value: new THREE.Vector4(0, 0, 0, 0) },
      uXl: { value: new THREE.Vector4(0, 0, 0, 0) },
      uXpass: { value: 0 },
      uXhair: { value: 1 },
      uXglass: { value: new THREE.Vector4(...(body.under ? SHELL : LAYERS)) },
      uXhead: { value: new THREE.Vector4(0, 0, 0, 1) },
    }
  }
  preload(bite = 5, rest: Pause = null): Promise<Xray> {
    if (this.gone || this.again > performance.now()) return Promise.resolve(this)
    return (this.ready ||= load().then(
      async (src) => {
        if (!this.gone) await this.build(src, bite, rest)
        return this
      },
      (e: unknown) => {
        this.ready = null
        this.again = performance.now() + 8000
        console.warn('x-ray without a skeleton:', e instanceof Error ? e.message : e)
        return this
      },
    ))
  }

  async build(src: BoneFile, bite: number, rest: Pause = null): Promise<void> {
    const f = await fitBones(src, this.body, bite, () => this.gone, rest)
    if (this.gone || !f) return
    const { body } = this,
      g = (this.geometry = new THREE.BufferGeometry()),
      n = body.skeleton.bones.length + 1
    this.fitted = f
    this.src = src
    this.joint = body.skeleton.bones.map((b) => required(body.index, jointName(b.name)))
    g.setIndex(src.index)
    g.setAttribute('position', new THREE.BufferAttribute(f.p, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(f.n, 3))
    g.setAttribute('own', new THREE.BufferAttribute(f.own, 4))
    g.setAttribute('tint', src.tint)
    const table = (w: number, h: number) => {
      const t = new THREE.DataTexture(new Float32Array(w * h * 4), w, h, THREE.RGBAFormat, THREE.FloatType)
      t.needsUpdate = true
      return t
    }
    this.tBones = table(n, 2)
    this.tCrack = table(25, src.nodes.length)
    this.uClock = { value: 0 }
    const u = {
        ...this.u,
        tBones: { value: this.tBones },
        tCrack: { value: this.tCrack },
        uSkull: { value: required(src.by, 'head') },
        uClock: this.uClock,
      },
      make = (more: { uPieces: THREE.IUniform<number> }, o: ShaderMaterialParameters) =>
        new THREE.ShaderMaterial({
          uniforms: { ...u, ...more },
          vertexShader: BONE.vertex,
          fragmentShader: BONE.fragment,
          ...o,
        })
    this.whole = make({ uPieces: { value: 0 } }, {})
    this.broken = make({ uPieces: { value: 1 } }, { side: THREE.DoubleSide })
    this.chips = make({ uPieces: { value: 0 } }, { defines: { SPLINTER: '' } })
    const put: Put = (m, order = 0) => {
      if (!(m instanceof THREE.SkinnedMesh) && !m.userData.quiet) {
        m.userData.quiet = true
        quiet(m)
      }
      m.frustumCulled = false
      m.castShadow = m.receiveShadow = false
      m.renderOrder = order
      m.visible = false
      m.userData.piece = true
      body.group.add(m)
      return m
    }
    this.headAt = { value: new THREE.Vector3() }
    const middle = new THREE.Vector3(...add(body.bones[required(body.index, 'Head')].p, [0.01, 0.09, 0]))
    this.skeleton = put(new THREE.Mesh(g, this.whole))
    this.parts.push(this.skeleton)
    this.splinters(put)
    const of = (m: Mesh) => {
        const part = body.parts.find((p) => p.geometry === m.geometry)
        if (!part) throw new Error('x-ray: missing part for ' + m.name)
        return part
      },
      owner = body.meshes.find((m) => of(m).kind === 'skin') || body.meshes[0]
    for (const m of body.meshes) {
      const part = of(m),
        base = m.material,
        like = <T extends Mesh>(o: T) => {
          o.morphTargetInfluences = m.morphTargetInfluences
          o.morphTargetDictionary = m.morphTargetDictionary
          return o
        }
      const inner = body.under
        ? m === owner
          ? body.under
          : null
        : part.kind !== 'hair' && part.kind !== 'eyes' && part.kind !== 'teeth'
          ? part
          : null
      if (inner) {
        fibres(inner, body)
        const own: unknown = base.userData.u
        if (!uniforms(own)) throw new Error('x-ray: missing body uniforms')
        const flesh = (uDeep: number, uWall: number, o: ShaderMaterialParameters) =>
          new THREE.ShaderMaterial({
            uniforms: {
              ...own,
              uDeep: { value: uDeep },
              uWall: { value: uWall },
              uSkullAt: { value: middle },
              uHeadAt: this.headAt,
            },
            vertexShader: FLESH.vertex,
            fragmentShader: FLESH.fragment,
            ...o,
          })
        this.parts.push(put(like(new THREE.Mesh(inner.geometry, flesh(0.25, 1, { side: THREE.BackSide })))))
        if (body.under || part.kind === 'skin')
          this.parts.push(
            put(
              like(
                new THREE.Mesh(
                  inner.geometry,
                  flesh(1, 0, { transparent: true, premultipliedAlpha: true, depthWrite: false }),
                ),
              ),
              -4,
            ),
          )
      }
      for (const pass of [2, 1]) {
        if (part.kind === 'hair' && pass === 2 && !body.under) continue
        const c = solid(
          new THREE.MeshPhysicalMaterial({ side: base.side, transparent: true, depthWrite: pass === 2 }),
          true,
        )
        c.name = base.name + (pass === 2 ? ' lid' : ' film')
        c.defines = { ...base.defines }
        c.forceSinglePass = true
        c.onBeforeCompile = (s, r) => {
          base.onBeforeCompile(s, r)
          s.uniforms.uXpass = { value: pass }
        }
        c.customProgramCacheKey = () => base.customProgramCacheKey.call(c)
        const o = like(bodyMesh(m.geometry, c))
        o.bindMode = THREE.DetachedBindMode
        o.bind(body.plainBones, new THREE.Matrix4())
        put(o, pass === 2 ? -3 : part.kind === 'hair' ? -1 : -2)
        o.receiveShadow = true
        this.parts.push(o)
        o.onBeforeRender = (...x) => {
          if (x[4] !== c) return m.onBeforeRender(...x)
          if (c.envMap !== base.envMap) {
            c.envMap = base.envMap
            c.envMapIntensity = base.envMapIntensity
            c.needsUpdate = true
          }
        }
      }
    }
    this.put = put
    for (const w of this.waiting.splice(0)) this.crack(...w)
    this.set(this.amount, this.late || this.target)
    this.follow()
  }

  request(): void {
    this.preload().catch((e: unknown) => console.warn('Could not fit skeleton', e))
  }
  set(amount = 0, bone: Focus = null): void {
    this.amount = clamp(+amount || 0)
    if (this.amount > 0) {
      this.late = null
      if (Array.isArray(bone) || bone instanceof THREE.Vector3) {
        const point = Array.isArray(bone) ? bone : bone.toArray()
        this.target = this.tie(point)
        if (!this.target) this.late = point
      } else this.target = typeof bone === 'string' ? (bone ? this.around(bone) : null) : bone
      if (!this.geometry) this.request()
    }
    const on = this.amount > 0 && !!this.geometry && !this.building
    this.u.uXk.value.set(on ? 1 : 0, this.amount, this.u.uXk.value.z, smooth(0, 0.22, this.amount))
    if (this.geometry) {
      for (const m of this.parts) m.visible = on
      for (const c of this.cracks.values()) c.mesh.visible = on
      if (on) this.follow()
    }
  }
  around(name: string): Region {
    const side = /[RL]$/.test(name) && !AROUND[name] ? name.slice(-1) : '',
      stem = side ? name.slice(0, -1) : name,
      f = /^(thumb|index|middle|ring|pinky)/.exec(stem),
      a: Where = f ? ['hand', [0, -0.05, 0], `${f[1]}3`, [0, 0, 0], 0.085] : AROUND[stem === 'jaw' ? 'head' : stem],
      has = this.body.skeleton.index
    if (!a) {
      const i = has.get(name)
      if (i !== undefined) return { a: i, oa: [0, 0, 0], b: i, ob: [0, 0, 0], r: 0.15 }
      throw new Error(`x-ray: no bone ${name}`)
    }
    const full = (x: string) => required(has, has.has(x) ? x : x + side)
    return { a: full(a[0]), oa: a[1], b: full(a[2]), ob: a[3], r: a[4] }
  }
  tie(at: number[]): Region | null {
    const { body } = this,
      g = body.group.position,
      p = [(at[0] - g.x) * body.facing, at[1] - g.y, at[2] - g.z],
      rig = body.rig
    if (!rig) return null
    let best = 0,
      far = 99
    body.skeleton.bones.forEach((_, i) => {
      const d = len(sub(rig.p[i], p))
      if (d < far) {
        far = d
        best = i
      }
    })
    const o = rot(qinv(rig.q[best]), sub(p, rig.p[best]))
    return { a: best, oa: o, b: best, ob: o, r: 0.17 }
  }

  follow(): void {
    const { body, fitted: f, u } = this,
      rig = body.rig
    if (!f || !rig) return
    if (this.late) {
      this.target = this.tie(this.late)
      this.late = null
    }
    const T = this.tBones.image.data,
      n = f.rest.length,
      many = body.bones.length,
      write = (i: number, q: Quat, t: Vec3, off = 0) => {
        T.set(q, i * 4)
        T.set(t, (n + 1 + i) * 4)
        T[(n + 1 + i) * 4 + 3] = off
      },
      head = required(body.skeleton.index, 'head')
    for (let i = 0; i < n; i++)
      write(i, rig.q[i], sub(rig.p[i], rot(rig.q[i], f.rest[i])), body.pose[(many + this.joint[i]) * 4 + 3])
    const q = qmul(rig.q[head], qz(-0.33 * clamp(body.act?.x.jaw || 0))),
      hinge = add(rig.p[head], rot(rig.q[head], sub(f.hinge, f.rest[head])))
    write(f.jaw, q, sub(hinge, rot(q, f.hinge)), body.pose[(many + this.joint[head]) * 4 + 3])
    this.tBones.needsUpdate = true
    const g = body.group.position,
      world = (p: Vec3): Vec3 => [p[0] * body.facing + g.x, p[1] + g.y, p[2] + g.z],
      t = this.target,
      size = f.tall,
      on = (i: number, o: number[]) => world(add(rig.p[i], rot(rig.q[i], o)))
    this.headAt.value.set(...on(head, [0.03, 0.1, 0]))
    u.uXhead.value.set(...on(head, [0.012, 0.098, 0]), size)
    const a = t ? on(t.a, t.oa) : world(rig.p[required(body.skeleton.index, 'chest')]),
      b = t ? on(t.b, t.ob) : a
    u.uXa.value.set(...a, t ? t.r * size * (0.45 + 0.55 * this.amount) : 9)
    u.uXb.value.set(...b, t ? 0 : 1)
    u.uXhair.value = t && t.a === head && t.b === head ? 1 / (0.1 + 1.9 * smooth(0.3, 0.7, this.amount)) : 1
    const last = this.last?.mesh.visible ? this.last : null,
      c = last ? this.placeOf(last) : [0, 1, 2].map((i) => (a[i] + b[i]) / 2)
    u.uXl.value.set(c[0], c[1], c[2], smooth(0, 0.3, this.amount) * (0.56 + 0.42 * this.pulse))
  }
  joinOf(carrier: number): number {
    return carrier === this.fitted.jaw ? required(this.body.skeleton.index, 'head') : carrier
  }
  placeOf(c: Crack): Vec3 {
    const { body, fitted: f } = this,
      rig = body.rig
    if (!rig) throw new Error('x-ray: missing pose')
    const g = body.group.position,
      d = this.joinOf(c.carrier),
      p = add(rig.p[d], rot(rig.q[d], sub(c.at, f.rest[d])))
    return [p[0] * body.facing + g.x, p[1] + g.y, p[2] + g.z]
  }

  crack(name: string, amount = 1, where: number[] | Vector3 | null = null): void {
    const at = where instanceof THREE.Vector3 ? where.toArray() : where
    if (!this.geometry) {
      this.waiting.push([name, amount, at])
      this.request()
      return
    }
    const { src, body, fitted: f } = this
    const k = src.by.get(name) ?? (name === 'spine' ? src.by.get('waist') : undefined)
    if (k === undefined) throw new Error(`x-ray: no bone ${name}`)
    const old = this.cracks.get(k)
    if (old) {
      old.to = clamp(amount)
      if (amount > old.x + 0.2) this.pulse = Math.max(this.pulse, 0.5)
      return
    }
    const s = src.nodes[k],
      own = f.own,
      P = f.p,
      N = f.n,
      luck = chance(k * 131 + body.who.charCodeAt(0) * 7 + 17),
      pt = (i: number): Vec3 => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]],
      carrier = own[s.from * 4],
      pieces: Piece[] = [],
      rest = f.rest,
      size = f.tall
    const hit =
      at && body.rig
        ? (() => {
            const g = body.group.position,
              d = this.joinOf(carrier),
              p = [(at[0] - g.x) * body.facing, at[1] - g.y, at[2] - g.z]
            return add(rest[d], rot(qinv(body.rig.q[d]), sub(p, body.rig.p[d])))
          })()
        : null
    const lo = [9, 9, 9],
      hi = [-9, -9, -9]
    for (let i = s.from; i < s.to; i++)
      for (let c = 0; c < 3; c++) {
        const x = P[i * 3 + c]
        lo[c] = Math.min(lo[c], x)
        hi[c] = Math.max(hi[c], x)
      }
    const side = name.endsWith('L') ? -1 : 1,
      plate = HITS[name] || HITS[name.replace(/[RL]$/, '')]
    let centre: Vec3, rough: number
    if (!plate) {
      const collar = name.startsWith('collar'),
        top: Vec3 = collar
          ? [hi[0], hi[1] - 0.012, 0.02 * side]
          : LIMB.test(name) || FINGER.test(name)
            ? rest[required(body.skeleton.index, name)]
            : [(lo[0] + hi[0]) / 2, hi[1], 0],
        m = LIMB.exec(name),
        end: Vec3 = collar
          ? add(
              rest[required(body.skeleton.index, name)],
              body.skeleton.bones[required(body.skeleton.index, 'arm' + name.slice(-1))].at,
            )
          : m
            ? rest[required(body.skeleton.index, NEXT[m[1]] + m[2])]
            : [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]
      const ax = unit(sub(end, top)),
        L = len(sub(end, top))
      let t = luck.range(0.42, 0.56)
      if (hit) t = clamp(dot(sub(hit, top), ax) / L, 0.22, 0.78)
      const near = mad(top, ax, L * t)
      const along = (i: number, o: number[]) =>
        (P[i * 3] - o[0]) * ax[0] + (P[i * 3 + 1] - o[1]) * ax[1] + (P[i * 3 + 2] - o[2]) * ax[2]
      let mid: Vec3 = [0, 0, 0],
        c = 0,
        r = 0
      for (let i = s.from; i < s.to; i++)
        if (Math.abs(along(i, near)) < L * 0.09) {
          mid[0] += P[i * 3]
          mid[1] += P[i * 3 + 1]
          mid[2] += P[i * 3 + 2]
          c++
        }
      mid = c ? [mid[0] / c, mid[1] / c, mid[2] / c] : near
      mid = mad(mid, ax, -dot(sub(mid, near), ax))
      let m2 = 0
      for (let i = s.from; i < s.to; i++) {
        const d = along(i, mid)
        if (Math.abs(d) < L * 0.09) {
          r += Math.hypot(
            P[i * 3] - mid[0] - ax[0] * d,
            P[i * 3 + 1] - mid[1] - ax[1] * d,
            P[i * 3 + 2] - mid[2] - ax[2] * d,
          )
          m2++
        }
      }
      r = clamp(m2 ? r / m2 : 0.01, 0.003, 0.03)
      if (name.startsWith('fore') || name.startsWith('shin')) r = Math.min(r, 0.013)
      let w = unit(cross(ax, [0, 0, 1]))
      if (dot(w, [1, 0, 0]) < 0) w = [-w[0], -w[1], -w[2]]
      w = unit(add(w, [0, 0, luck.range(0.35, 0.9)]))
      const swing = unit(cross(ax, w)),
        a = luck.range(0.1, 0.13) * Math.min(1, 0.2 / L + 0.45),
        gap = r * 1.7
      centre = mid
      rough = Math.min(0.016, r * 1.15)
      pieces.push(
        { seed: mad(mad(mid, ax, -gap), w, -r * 0.5), hold: top, turn: [swing, a * 0.4], go: [0, 0, 0] },
        { seed: mad(mad(mid, ax, gap), w, r * 0.35), hold: end, turn: [swing, a], go: mad([0, 0, 0], ax, -r * 0.25) },
        {
          seed: mad(mid, w, r * 1.25),
          hold: mad(mid, w, r),
          turn: [unit([luck() - 0.5, luck() - 0.5, luck() - 0.5]), luck.range(0.35, 0.7)],
          go: mad(mad([0, 0, 0], w, r * luck.range(0.9, 1.5)), ax, r * luck.range(-0.6, 0.6)),
        },
      )
    } else {
      const [[x, y, z], big, apart] = plate,
        goal =
          hit ||
          (() => {
            let best = s.from,
              far = 99
            for (let i = s.from; i < s.to; i++) {
              const d = away(src.p, i, x, y, z * side)
              if (d < far) {
                far = d
                best = i
              }
            }
            return pt(best)
          })()
      const reach: [distance: number, i: number][] = [],
        k2 = size * (name.startsWith('hand') ? 0.95 : 1)
      for (let i = s.from; i < s.to; i++) {
        const d = away(P, i, ...goal)
        if (d < apart * 2.3 * k2) reach.push([d, i])
      }
      reach.sort((a, b) => a[0] - b[0])
      const take: { p: Vec3; n: Vec3 }[] = []
      for (let g = 0; g < 400 && take.length < 5 && reach.length; g++) {
        const i = reach[take.length ? Math.floor(luck() * reach.length) : 0][1],
          p = pt(i)
        if (take.every((q) => len(sub(q.p, p)) > apart * k2 * (g < 250 ? 1 : 0.6)))
          take.push({ p, n: unit([N[i * 3], N[i * 3 + 1], N[i * 3 + 2]]) })
      }
      centre = goal
      rough = big * 0.55
      pieces.push({ seed: [0, 0, 0], bulk: big * k2, hold: goal, turn: [[0, 1, 0], 0], go: [0, 0, 0] })
      for (const q of take) {
        const deep = big * luck.range(0.14, 0.42) * (luck() < 0.22 ? -1.1 : 1)
        pieces.push({
          seed: q.p,
          hold: q.p,
          turn: [unit([luck() - 0.5, luck() - 0.5, luck() - 0.5]), luck.range(0.12, 0.42) * (luck() < 0.5 ? -1 : 1)],
          go: add(
            q.n.map((x) => -x * deep),
            [luck.range(-0.1, 0.1) * big, luck.range(-0.22, 0.06) * big, luck.range(-0.1, 0.1) * big],
          ),
        })
      }
    }
    let mesh = this.pool.get(k)
    if (!mesh) {
      const g = new THREE.InstancedBufferGeometry()
      g.setIndex(src.index)
      for (const a in this.geometry.attributes) g.setAttribute(a, this.geometry.attributes[a])
      g.setDrawRange(s.first, s.count)
      this.pool.set(k, (mesh = new THREE.Mesh(g, this.broken)))
    }
    mesh.geometry.instanceCount = pieces.length
    this.put(mesh)
    mesh.visible = this.amount > 0
    const c = {
      k,
      pieces,
      rough,
      at: centre,
      carrier,
      mesh,
      x: 0,
      v: 0,
      to: clamp(amount),
      age: 0,
    }
    this.cracks.set(k, c)
    this.last = c
    this.pulse = 1
    this.chip(c, luck, plate ? 14 : 24)
    this.write(c)
  }
  write(c: Crack): void {
    const T = this.tCrack.image.data,
      row = c.k * 25,
      put = (i: number, a: number, b: number, d: number, e: number) => {
        const o = (row + i) * 4
        T[o] = a
        T[o + 1] = b
        T[o + 2] = d
        T[o + 3] = e
      }
    put(0, c.pieces.length, 0.07 + 0.93 * Math.exp(-c.age * 1.7), clamp(c.x), c.rough)
    c.pieces.forEach((p, i) => {
      const q = qaxis(...p.turn[0], p.turn[1] * c.x)
      put(1 + i, ...p.seed, p.bulk || 0)
      put(7 + i, ...p.hold, 0)
      put(13 + i, p.go[0] * c.x, p.go[1] * c.x, p.go[2] * c.x, 0)
      put(19 + i, ...q)
    })
    this.tCrack.needsUpdate = true
  }

  splinters(put: Put): void {
    const n = (this.max = 160),
      s = [
        [0, 1, 0],
        [0.5, 0.15, 0.1],
        [-0.12, 0.3, 0.5],
        [-0.45, -0.05, -0.25],
        [0.2, -0.35, -0.4],
        [0.1, -1, 0.05],
      ],
      tri = [
        [0, 2, 1],
        [0, 3, 2],
        [0, 4, 3],
        [0, 1, 4],
        [5, 1, 2],
        [5, 2, 3],
        [5, 3, 4],
        [5, 4, 1],
      ],
      p: number[] = [],
      nr: number[] = []
    for (const t of tri) {
      const [a, b, c] = t.map((i) => s[i])
      let m = unit(cross(sub(b, a), sub(c, a)))
      const mid = add(add(a, b), c)
      const turnIt = dot(m, mid) < 0
      if (turnIt) m = [-m[0], -m[1], -m[2]]
      for (const v of turnIt ? [a, c, b] : [a, b, c]) {
        p.push(...v)
        nr.push(...m)
      }
    }
    const g = (this.shards = new THREE.InstancedBufferGeometry())
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nr, 3))
    for (const a of ['aAt', 'aGo', 'aSpin', 'aSize'])
      g.setAttribute(a, new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4))
    g.instanceCount = 0
    this.used = 0
    this.parts.push(put(new THREE.Mesh(g, this.chips)))
  }
  chip(c: Crack, luck: Chance, n: number): void {
    const A = this.shards.attributes,
      scale = clamp(c.rough / 0.014, 0.35, 1.1)
    for (let i = 0; i < n; i++) {
      const k = this.used++ % this.max,
        way = unit([luck() - 0.4, luck() - 0.5, luck() - 0.35]),
        p = mad(c.at, way, c.rough * luck.range(0.2, 1.1)),
        fast = luck.range(0.06, 0.42) * scale,
        long = (luck() < 0.2 ? luck.range(0.007, 0.014) : luck.range(0.002, 0.007)) * scale
      A.aAt.array.set([...p, c.carrier], k * 4)
      A.aGo.array.set([...way.map((x) => x * fast), 0], k * 4)
      A.aSpin.array.set([luck() - 0.5, luck() - 0.5, luck() - 0.5, luck.range(-14, 14)], k * 4)
      A.aSize.array.set([long, long * luck.range(0.18, 0.44), long * luck.range(0.12, 0.3), this.clock], k * 4)
    }
    for (const a in A) if (A[a] instanceof THREE.InstancedBufferAttribute) A[a].needsUpdate = true
    this.shards.instanceCount = Math.min(this.used, this.max)
  }

  update(dt: number): void {
    if (!this.geometry) return
    if (this.cracks.size) {
      this.clock += dt
      this.uClock.value = this.clock
      this.pulse *= Math.exp(-dt * 3.2)
      let hot = 0
      for (const c of this.cracks.values()) {
        const was = c.x,
          step = Math.min(dt, 0.1),
          n = Math.ceil(step / 0.004) || 0
        for (let i = 0; i < n; i++) {
          c.v += (((c.to - c.x) * 1500 - c.v * 48) * step) / n
          c.x += (c.v * step) / n
        }
        c.age += dt
        hot = Math.max(hot, Math.exp(-c.age * 1.5))
        if (c.age < 4 || Math.abs(was - c.x) > 1e-5) this.write(c)
      }
      this.u.uXk.value.z = hot
    }
    if (this.amount > 0) this.follow()
  }
  warm(on: boolean): void {
    if (!this.geometry) return
    if (on) {
      this.before = [this.amount, this.late || this.target]
      this.set(0.6)
      if (!this.cracks.size) {
        this.trial = true
        this.crack('armR', 0.3)
      }
    } else {
      if (this.trial) {
        this.heal()
        this.trial = false
      }
      if (this.before) this.set(...this.before)
      this.before = null
    }
  }
  heal(): void {
    for (const c of this.cracks.values()) c.mesh.removeFromParent()
    this.cracks.clear()
    this.last = null
    this.pulse = 0
    this.clock = 0
    this.used = 0
    this.u.uXk.value.z = 0
    if (this.shards) {
      this.shards.instanceCount = 0
      this.tCrack.image.data.fill(0)
      this.tCrack.needsUpdate = true
    }
  }
  reset(keep = false): void {
    if (!keep) {
      this.waiting.length = 0
      this.heal()
    }
    this.set(0)
  }
  dispose(): void {
    this.gone = true
    if (!this.geometry) return
    this.heal()
    for (const m of this.pool.values()) {
      m.geometry.setIndex(null)
      for (const k of Object.keys(m.geometry.attributes)) m.geometry.deleteAttribute(k)
      m.geometry.dispose()
    }
    this.pool.clear()
    for (const m of this.parts) {
      m.removeFromParent()
      m.material.dispose()
    }
    this.broken.dispose()
    this.geometry.setIndex(null)
    this.geometry.deleteAttribute('tint')
    this.geometry.dispose()
    this.shards.dispose()
    this.tBones.dispose()
    this.tCrack.dispose()
    this.geometry = null
  }
}

function away(P: Float32Array, i: number, x: number, y: number, z: number) {
  return Math.hypot(P[i * 3] - x, P[i * 3 + 1] - y, P[i * 3 + 2] - z)
}

function fibres(part: { geometry: BufferGeometry }, body: XrayBody) {
  const g = part.geometry
  if (g.attributes.fibre) return
  const B = body.bones,
    P = g.attributes.position,
    si = g.attributes.skinIndex,
    sw = g.attributes.skinWeight,
    out = new Float32Array(P.count * 4),
    kid = B.map((b, i) => {
      const at = b.helper ? b.up : i
      return B.findIndex(
        (c, k) => c.up === at && !c.eye && !c.sim && !c.helper && !/clavicle|thigh|leaf/.test(c.name) && k !== at,
      )
    })
  const axis = B.map((b, i) => {
      const k = kid[i]
      if (/foot|ball/.test(b.name)) return [0, 1, 0]
      const v = k < 0 ? (b.up >= 0 ? unit(sub(b.p, B[b.up].p)) : [0, 1, 0]) : unit(sub(B[k].p, b.p))
      return v[1] < -0.5 ? v.map((x) => -x) : v
    }),
    long = B.map((b, i) => (kid[i] < 0 ? 0.1 : len(sub(B[kid[i]].p, b.p))))
  const wide = B.map((b) =>
      /thigh|calf|foot|ball/.test(b.name)
        ? 0.065
        : /upperarm|lowerarm|hand/.test(b.name)
          ? 0.05
          : /_0\d/.test(b.name) && !/spine|neck/.test(b.name)
            ? 0.025
            : 0.105,
    ),
    seat = B.map((b, i) => mad(b.p, axis[i], -dot(b.p, axis[i])).map((x) => x * 0.5))
  for (let i = 0; i < P.count; i++) {
    const a = [0, 0, 0],
      p = [P.getX(i), P.getY(i), P.getZ(i)]
    let deep = 0
    for (let k = 0; k < 4; k++) {
      const w = sw.getComponent(i, k)
      if (!w) continue
      const j = si.getComponent(i, k),
        u = axis[j],
        v = sub(p, B[j].p),
        t = dot(v, u),
        across = mad(v, u, -t),
        l = Math.max(len(across), 1e-4),
        along = dot(p, u) * 0.035,
        end = kid[j] < 0 ? 1 : Math.sign(dot(sub(B[kid[j]].p, B[j].p), u)) || 1
      for (let c = 0; c < 3; c++) a[c] += (seat[j][c] + (across[c] / l) * wide[j] + u[c] * along) * w
      deep += w * len(mad(v, u, -clamp(t * end, 0, long[j]) * end))
    }
    out.set(a, i * 4)
    out[i * 4 + 3] = clamp(deep * 0.16, 0.0012, 0.012)
  }
  g.setAttribute('fibre', new THREE.BufferAttribute(out, 4))
}
