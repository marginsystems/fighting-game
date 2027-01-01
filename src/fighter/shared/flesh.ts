import type { Quat, Vec3 } from '../../math.ts'
import type { Human, SolvedPose } from '../../anim/bones.ts'
import type { BodyUniforms } from './uniforms.ts'
import { type BodyJoint, type BodyPart, indices } from './load.ts'
import { requiredJoint } from './joints.ts'
import * as THREE from 'three'
import { add, sub, rot, qinv, len, unit, clamp, smooth, damp, dot, Q0 } from '../../math.ts'
import { jointName } from '../pack.ts'

type Region = [name: string, bone: string, centre: Vec3, radius: Vec3, amplitude: number]
interface Muscle {
  name: string
  bone: string
  at: number[]
  c: Vec3
  r: Vec3
  amp: number
}
interface Spring {
  i: number
  k: number
  off: number[]
  x: number[]
  v: number[]
  t: Vec3
  fresh: boolean
}
interface Rest {
  P: number[][]
  D: Quat[]
}
const PAIRED: Region[] = [
  ['biceps', 'arm', [0.026, 0.56, 0.002], [0.05, 0.25, 0.055], 0.0105],
  ['triceps', 'arm', [-0.036, 0.46, 0.004], [0.05, 0.3, 0.055], 0.0075],
  ['deltoid', 'arm', [0.004, 0.12, 0.034], [0.085, 0.28, 0.06], 0.006],
  ['flexors', 'fore', [0.014, 0.26, -0.016], [0.05, 0.27, 0.05], 0.005],
  ['extensors', 'fore', [-0.012, 0.24, 0.018], [0.05, 0.27, 0.05], 0.0048],
  ['quad', 'thigh', [0.06, 0.5, 0.01], [0.08, 0.36, 0.09], 0.0085],
  ['ham', 'thigh', [-0.06, 0.55, 0], [0.075, 0.32, 0.085], 0.007],
  ['calf', 'shin', [-0.05, 0.28, 0], [0.065, 0.22, 0.07], 0.008],
]
const TRUNK: Region[] = [
  ['pec', 'chest', [0.105, 0.185, 0.105], [0.09, 0.085, 0.11], 0.0065],
  ['trap', 'chest', [-0.03, 0.315, 0.075], [0.08, 0.07, 0.09], 0.007],
  ['lat', 'chest', [-0.08, 0.08, 0.15], [0.1, 0.15, 0.08], 0.0065],
]
const MIDDLE: Region[] = [
  ['abs', 'waist', [0.12, 0.08, 0], [0.09, 0.2, 0.12], 0.003],
  ['neck', 'neck', [0.03, 0.05, 0], [0.09, 0.08, 0.09], 0.003],
]
const SOFT: Record<string, number> = {
  root: 0.85,
  waist: 1,
  spine: 0.9,
  chest: 0.6,
  collar: 0.5,
  neck: 0.45,
  head: 0.1,
  arm: 0.85,
  fore: 0.45,
  hand: 0.08,
  thigh: 1,
  shin: 0.35,
  foot: 0.03,
  toe: 0,
}

const LATE: Record<string, number> = {
  pelvis: 0.7,
  spine_01: 0.9,
  spine_02: 0.8,
  spine_03: 0.6,
  neck_01: 0.25,
  Head: 0.6,
  upperarm_top: 0.6,
  upperarm_mid: 1,
  upperarm: 0.3,
  lowerarm_top: 0.7,
  lowerarm: 0.5,
  lowerarm_end: 0.15,
  thigh_top: 0.8,
  thigh_mid: 1,
  thigh: 0.3,
  calf: 0.8,
}
const LATE_AT: Record<string, [string, number]> = {
  upperarm_top: ['lowerarm', 0.1],
  upperarm_mid: ['lowerarm', 0.46],
  upperarm: ['lowerarm', 0.9],
  lowerarm_top: ['hand', 0.1],
  lowerarm: ['hand', 0.4],
  lowerarm_end: ['hand', 0.9],
  thigh_top: ['calf', 0.1],
  thigh_mid: ['calf', 0.46],
  thigh: ['calf', 0.9],
  calf: ['foot', 0.3],
}
const FRONT: Record<string, Vec3> = {
  pelvis: [-0.05, 0, 0],
  spine_01: [0.08, 0.04, 0],
  spine_02: [0.08, 0.04, 0],
  spine_03: [0.09, 0.06, 0],
  Head: [0.05, 0.05, 0],
}

export class Flesh {
  declare s: Pick<Human, 'index'>
  declare bones: BodyJoint[]
  declare home: Rest
  declare head: number
  declare muscles: Muscle[]
  declare mass: Spring[] | null
  declare index: Record<string, number>
  declare fast: Record<string, number>
  declare work: Float32Array
  declare push?: number
  declare side: number
  declare u: BodyUniforms
  declare swell: Float32Array
  declare effort: number
  declare heat: number
  declare slot: number
  constructor(skeleton: Pick<Human, 'index'>, bones: BodyJoint[], index: ReadonlyMap<string, number>, home: Rest) {
    this.s = skeleton
    this.bones = bones
    this.home = home
    const at = (n: string) => requiredJoint(index, jointName(n)),
      far = (a: string, b: string) => len(sub(home.P[at(a)], home.P[at(b)])),
      size = home.P[at('root')][1]
    const lengths: Record<string, number> = {
      arm: far('armR', 'foreR'),
      fore: far('foreR', 'handR'),
      thigh: far('thighR', 'shinR'),
      shin: far('shinR', 'footR'),
    }
    this.muscles = []
    this.head = at('head')
    for (const [name, bone, c, r, amp] of [...PAIRED, ...TRUNK])
      for (const s of ['R', 'L']) {
        const one = PAIRED.some((m) => m[0] === name),
          L = one ? lengths[bone] : size,
          g = one ? lengths.arm / 0.29 : 1
        this.muscles.push({
          name: name + s,
          bone: one ? bone + s : bone,
          at: home.P[at(one ? bone + s : bone)],
          c: [c[0] * g, one ? -c[1] * L : c[1] * L, c[2] * g * (s === 'R' ? 1 : -1)],
          r: [r[0] * g, r[1] * L, r[2] * g],
          amp: amp * size,
        })
      }
    for (const [name, bone, c, r, amp] of MIDDLE)
      this.muscles.push({ name, bone, at: home.P[at(bone)], c: [c[0], c[1] * size, 0], r, amp: amp * size })
    this.index = Object.fromEntries(this.muscles.map((m, i) => [m.name, i]))
    this.work = new Float32Array(this.muscles.length)
    this.swell = new Float32Array(24)
    this.fast = {}
    this.effort = 0
    this.heat = 0
    this.mass = null
    this.side = 0
  }

  mark(mesh: BodyPart): void {
    for (const _ of this.marking(mesh));
  }
  *marking(mesh: BodyPart): Generator<undefined> {
    const g = mesh.geometry,
      p = g.attributes.position.array,
      nr = g.attributes.normal.array,
      si = g.attributes.skinIndex.array,
      sw = g.attributes.skinWeight.array,
      n = p.length / 3,
      ix = indices(g),
      { id, count } = mesh.twin,
      B = this.bones
    const k = new Float32Array(count),
      c = new Float32Array(count)
    const edge = (a: number, b: number) => {
      const A = a * 3,
        D = b * 3,
        x = p[D] - p[A],
        y = p[D + 1] - p[A + 1],
        z = p[D + 2] - p[A + 2],
        l = x * x + y * y + z * z
      if (l < 1e-9) return
      const q = ((nr[D] - nr[A]) * x + (nr[D + 1] - nr[A + 1]) * y + (nr[D + 2] - nr[A + 2]) * z) / l
      k[id[a]] += q
      c[id[a]]++
      k[id[b]] += q
      c[id[b]]++
    }
    for (let t = 0; t < ix.length; t += 3) {
      edge(ix[t], ix[t + 1])
      edge(ix[t + 1], ix[t + 2])
      edge(ix[t + 2], ix[t])
    }
    for (let i = 0; i < count; i++) k[i] /= c[i] || 1
    for (let round = 0; round < 2; round++) {
      const s = new Float32Array(count),
        m = new Float32Array(count)
      for (let t = 0; t < ix.length; t += 3)
        for (let e = 0; e < 3; e++) {
          const a = id[ix[t + e]],
            b = id[ix[t + ((e + 1) % 3)]]
          s[a] += k[b]
          m[a]++
          s[b] += k[a]
          m[b]++
        }
      for (let i = 0; i < count; i++) if (m[i]) k[i] = k[i] * 0.5 + (s[i] / m[i]) * 0.5
    }
    yield
    const flesh = new Float32Array(n * 4),
      mus = new Float32Array(n * 4),
      stem = B.map((x) => (x.sim || !x.ours ? '' : x.ours.replace(/[RL]$/, ''))),
      soft = B.map((x, i) => (x.sim ? 0 : (SOFT[stem[i]] ?? 0.02))),
      isHead = B.map((x, i) => (stem[i] === 'head' || x.eye ? 1 : stem[i] === 'neck' ? 0.35 : 0)),
      shin = stem.map((name) => name === 'shin'),
      sim = B.map((x) => !!x.sim),
      { P, D } = this.home,
      up = B.map((x, i) => (i < P.length ? i : x.up)),
      none: Vec3 = [0, 0, 0],
      home = up.map((i) => P[i] || none),
      turn = up.map((i) => D[i] || Q0),
      rest = up.map((i) => B[i]?.p || none),
      head = P[this.head],
      names = [...new Set(B.map((x) => x.ours))],
      called = B.map((x) => names.indexOf(x.ours)),
      muscles = this.muscles.map((m) => ({
        at: m.at,
        c: m.c,
        r: m.r,
        bone: names.indexOf(m.bone),
        wide: /pec|trap|lat|deltoid/.test(m.name),
      }))
    for (let i = 0; i < n; i++) {
      if (i % 2000 === 1999) yield
      const px = p[i * 3],
        py = p[i * 3 + 1],
        pz = p[i * 3 + 2]
      let ax = 0,
        ay = 0,
        az = 0,
        s = 0,
        h = 0,
        free = 0
      for (let j = 0; j < 4; j++) {
        const b = si[i * 4 + j],
          w = sw[i * 4 + j]
        if (!w) continue
        const o = rest[b],
          t = turn[b],
          m = home[b],
          x = px - o[0],
          y = py - o[1],
          z = pz - o[2],
          tx = 2 * (t[1] * z - t[2] * y),
          ty = 2 * (t[2] * x - t[0] * z),
          tz = 2 * (t[0] * y - t[1] * x),
          qx = m[0] + (x + t[3] * tx + t[1] * tz - t[2] * ty)
        ax += qx * w
        ay += (m[1] + (y + t[3] * ty + t[2] * tx - t[0] * tz)) * w
        az += (m[2] + (z + t[3] * tz + t[0] * ty - t[1] * tx)) * w
        s += soft[b] * w
        h += isHead[b] * w
        if (sim[b]) free += w
        if (shin[b]) s += w * 0.55 * smooth(0, 0.05, -(qx - m[0]))
      }
      if (h > 0.5)
        s = Math.max(
          s,
          0.8 *
            smooth(0.02, 0.06, Math.abs(az - head[2])) *
            smooth(0.12, 0.05, ay - head[1]) *
            smooth(-0.02, 0.04, ax - head[0]),
        )
      flesh[i * 4] = Math.min(300, k[id[i]] > 0 ? k[id[i]] : -k[id[i]] * 0.8)
      flesh[i * 4 + 1] = s * (1 - free)
      flesh[i * 4 + 2] = h
      let a = 0,
        much = 0,
        b = 0,
        less = 0
      if (free < 0.5)
        for (let x = 0; x < muscles.length; x++) {
          const m = muscles[x]
          let w = 0
          for (let j = 0; j < 4; j++) if (called[si[i * 4 + j]] === m.bone) w += sw[i * 4 + j]
          if (w < 0.05 && !m.wide) continue
          const ex = (ax - m.at[0] - m.c[0]) / m.r[0],
            ey = (ay - m.at[1] - m.c[1]) / m.r[1],
            ez = (az - m.at[2] - m.c[2]) / m.r[2]
          if (Math.abs(ex) > 1.2 || Math.abs(ey) > 1.2 || Math.abs(ez) > 1.2) continue
          const e = smooth(1.15, 0.1, Math.hypot(ex, ey, ez)) * Math.min(1, w * 1.6 + (m.wide ? 0.3 : 0))
          if (e > much) {
            b = a
            less = much
            a = x
            much = e
          } else if (e > less) {
            b = x
            less = e
          }
        }
      mus[i * 4] = a
      mus[i * 4 + 1] = much
      mus[i * 4 + 2] = b
      mus[i * 4 + 3] = less
    }
    g.setAttribute('flesh', new THREE.BufferAttribute(flesh, 4))
    g.setAttribute('muscle', new THREE.BufferAttribute(mus, 4))
  }

  tense(rig: Pick<SolvedPose, 'q'>, dt: number): void {
    const q = (n: string) => rig.q[requiredJoint(this.s.index, n)],
      down = (n: string) => rot(q(n), [0, -1, 0]),
      up = (n: string) => rot(q(n), [0, 1, 0]),
      bend = (a: Vec3, b: Vec3) => Math.acos(clamp(dot(a, b), -1, 1)),
      chest = q('chest'),
      want: Record<string, number> = {},
      h = Math.max(dt, 1e-3)
    const pace = (name: string, value: number) => {
      const old = this.fast[name] ?? value,
        v = dt > 0 ? (value - old) / h : 0
      if (dt > 0) this.fast[name] = value
      return v
    }
    for (const s of ['R', 'L']) {
      const arm = down('arm' + s),
        fore = down('fore' + s),
        hand = down('hand' + s),
        fist = clamp(bend(hand, rot(q('middle2' + s), [0, -1, 0])) / 2.2),
        elbow = bend(arm, fore),
        side = rot(qinv(chest), arm),
        lift = clamp((side[1] + 1) * 0.62),
        ve = pace('e' + s, elbow),
        va = Math.abs(pace('a' + s, lift))
      want['biceps' + s] = clamp(elbow / 2.1) * 0.85 + clamp(ve * 0.05) * 0.5
      want['triceps' + s] = clamp(1 - elbow / 0.9) * 0.35 + clamp(-ve * 0.09) * 0.9
      want['deltoid' + s] = lift * 0.9 + clamp(va * 0.1) * 0.4
      want['flexors' + s] = fist * 0.8 + clamp(Math.abs(ve) * 0.05) * 0.4
      want['extensors' + s] = fist * 0.5 + clamp(bend(fore, hand) / 0.8) * 0.6
      want['pec' + s] = clamp(side[0] * 0.7 + 0.1) * 0.8 + clamp(va * 0.1) * 0.5
      want['trap' + s] = lift * 0.8 + 0.15
      want['lat' + s] = clamp(1 - lift * 1.2) * 0.4 + clamp(va * 0.12) * 0.5
      const thigh = down('thigh' + s),
        shin = down('shin' + s),
        knee = bend(thigh, shin),
        vk = pace('k' + s, knee),
        heel = bend(shin, rot(q('foot' + s), [1, 0, 0])) - 1.57
      want['quad' + s] = clamp(knee / 1.3) * 0.7 + clamp(-vk * 0.08) * 0.8
      want['ham' + s] = clamp(knee / 2) * 0.5 + clamp(vk * 0.08) * 0.5
      want['calf' + s] = clamp(-heel * 1.6 + 0.15) * 0.9
    }
    want.abs = clamp(bend(up('root'), up('chest')) * 1.2) * 0.7 + 0.15
    want.neck = 0.15
    this.effort = damp(this.effort, this.push || 0, 9, dt)
    this.muscles.forEach((m, i) => {
      const t = clamp((want[m.name] || 0) + this.effort * 0.45),
        a = this.work[i]
      this.work[i] = dt > 0 ? damp(a, t, t > a ? 22 : 7, dt) : a
      this.swell[i] = this.work[i] * m.amp
    })
  }

  wave(at: Vec3, way: Vec3, power: number): void {
    const i = (this.slot = ((this.slot ?? -1) + 1) % 3),
      { uWaveAt, uWaveGo, uWaveDir } = this.u,
      d: Vec3 = len(way) > 1e-3 ? unit(way) : [0, 0, 0]
    uWaveAt.value[i].set(...at, 0.0042 + 0.0085 * power)
    uWaveGo.value[i].set(0, 1.35 + 0.5 * power, 0.085 + 0.035 * power, 0.085 + 0.1 * power)
    uWaveDir.value[i].set(...d, 0)
  }
  still(): void {
    this.mass = null
    if (this.u) for (const w of this.u.uWaveAt.value) w.w = 0
  }
  follow(P: Vec3[], D: Quat[], pose: Float32Array, dt: number, real: number, side: number): void {
    const n = this.bones.length,
      time = clamp(dt > 0 ? dt : real * 0.3, 0, 0.05),
      { uWaveAt, uWaveGo } = this.u
    for (let i = 0; i < 3; i++)
      if (uWaveAt.value[i].w > 0) {
        uWaveGo.value[i].x += time
        if (uWaveGo.value[i].x > 1.1) uWaveAt.value[i].w = 0
      }
    let sum = 0
    for (const w of this.work) sum += w
    this.heat = sum / this.work.length
    if (!this.mass || this.side !== side) {
      this.side = side
      const place = this.mass
      this.mass =
        place ||
        this.bones
          .map((b, i): Spring | null => {
            const m = /^(.*?)(_[rl])?(_top|_mid|_end)?$/.exec(b.name)
            if (!m) return null
            const stem = m[1] + (m[3] || ''),
              k = LATE[stem]
            if (!k) return null
            const to = LATE_AT[stem],
              src = b.helper ? b.up : i,
              next = to && this.bones.find((x) => x.name === to[0] + (m[2] || ''))
            if (to && !next) throw new Error('Missing muscle attachment for ' + b.name)
            const off = to && next ? sub(next.p, this.bones[src].p).map((x) => x * to[1]) : FRONT[stem] || [0, 0.05, 0]
            return { i, k, off, x: [0, 0, 0], v: [0, 0, 0], t: [0, 0, 0], fresh: true }
          })
          .filter((m) => m !== null)
      for (const m of this.mass) m.fresh = true
    }
    const steps = Math.max(1, Math.ceil(time * 300)),
      h = time / steps,
      stiff = 2100,
      slow = 25
    for (const m of this.mass) {
      const t = add(P[m.i], rot(D[m.i], m.off)),
        o = 8 * n + m.i * 4,
        jump = len(sub(t, m.t))
      if (m.fresh || jump > 0.45) {
        m.x = t.slice()
        m.v = [0, 0, 0]
        m.t = t
        m.fresh = false
        pose[o] = pose[o + 1] = pose[o + 2] = 0
        continue
      }
      if (time > 0)
        for (let j = 1; j <= steps; j++)
          for (let c = 0; c < 3; c++) {
            const goal = m.t[c] + ((t[c] - m.t[c]) * j) / steps
            m.v[c] += ((goal - m.x[c]) * stiff - (m.v[c] - (t[c] - m.t[c]) / time) * slow) * h
            m.x[c] += m.v[c] * h
          }
      m.t = t
      const g = sub(m.x, t),
        l = len(g),
        f = m.k / (1 + l / 0.017)
      pose[o] = g[0] * f
      pose[o + 1] = g[1] * f
      pose[o + 2] = g[2] * f
    }
  }
}
