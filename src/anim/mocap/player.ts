import type { Quat, Vec3 } from '../../math.ts'
import type { Span } from '../../sim/types.ts'
import type { BoneTransform } from '../bones.ts'
import type { Knock } from '../animator.ts'
import type {
  Cue,
  Freedom,
  Placement,
  PlayTake,
  RecordedClip,
  SavedPose,
  Score,
  Take,
  TakePlayerTrack,
  Takes,
} from './types.ts'
import { add, sub, clamp, lerp, qmul, qinv, nlerp, rot, smooth, RAD } from '../../math.ts'
import { PUNCH, gripOf } from './grip.ts'
import { exp, log, mulTo, sample } from './sample.ts'
import { curve, wayOf } from './way.ts'
import { Settle } from './settle.ts'
import { Footing, brake } from './steady.ts'
import { MocapRig } from './rig.ts'
import { Feet } from './feet.ts'
import { legs, mirrored, narrow, stiff } from './takes.ts'
import { low } from './low.ts'
import { shapeArms } from './arms.ts'
import { later } from './later.ts'

const HALF = [0, 1, 0, 0]
const TRAIL: [parent: string, child: string, weight: number][] = [
  ['LeftArm', 'LeftForeArm', 0.62],
  ['RightArm', 'RightForeArm', 0.44],
  ['LeftForeArm', 'LeftHand', 0.34],
  ['RightForeArm', 'RightHand', 0.5],
  ['LeftUpLeg', 'LeftLeg', 0.2],
  ['RightUpLeg', 'RightLeg', 0.3],
  ['LeftLeg', 'LeftFoot', 0.36],
  ['RightLeg', 'RightFoot', 0.22],
  ['Neck', 'Head', 0.16],
]
type Spring = [bones: string[], stiffness: number, damping: number]
const SPRINGS: Record<string, Spring> = {
  root: [[], 0.3, 0.5],
  turn: [['Hips'], 0.29, 0.36],
  waist: [['Spine'], 0.34, 0.32],
  chest: [['Spine1', 'Spine2'], 0.4, 0.28],
  neck: [['Neck'], 0.46, 0.28],
  head: [['Head'], 0.52, 0.26],
  lead: [['LeftForeArm'], 0.48, 0.52],
  rear: [['RightForeArm'], 0.48, 0.52],
}

const LOOSE: [joints: RegExp, group: number, melt: number, delay: number, body?: number][] = [
  [/^(Left|Right)Hand/, 2, 1.75, 2.3],
  [/ForeArm$/, 2, 1.6, 1.7],
  [/^(Left|Right)Arm$/, 2, 1.4, 1.1, 1.5],
  [/Shoulder$/, 2, 1.25, 0],
  [/^Head$/, 1, 1.55, 1.5],
  [/^Neck$/, 1, 1.4, 0.9, 0.8],
  [/^Spine[12]$/, 0, 1.2, 0.45],
  [/^Spine$/, 0, 1.12, 0.3],
]
const CALM = 0.6
const HEFT = {
  stop: 0.62,
  start: 0.24,
  s: 0.165,
  z: 0.46,
  most: 9,
  on: { Spine: 0.36, Spine1: 0.3, Spine2: 0.24, Neck: -0.22, Head: -0.3 },
}
const DRAG = 0.46,
  SETTLE = 0.56,
  FAR = 0.24

interface Tempo {
  group: number
  melt: number
  late: number
  body: number
}

interface Stoop {
  to: number
  now: number
  rate: number
  bone: number
  sink: number
  tilt: number
}

type Recoil = Knock & { lead?: number[]; rear?: number[] }
type Point = [bone: number, radius: number]

export class Player {
  declare score: Score
  declare bones: BoneTransform[]
  declare n: number
  declare takes: Takes
  declare clips: Record<string, RecordedClip>
  declare P: Vec3[]
  declare R: Quat[]
  declare D: Quat[]
  declare t: Vec3[]
  declare home: Quat[]
  declare rest: Quat[]
  declare tall: number
  declare pair: number[]
  declare key: string | null
  declare lane: number
  declare push: Record<string, Vec3>
  declare fast: Record<string, Vec3>
  declare extra: Map<number, [key: string, weight: number]>
  declare tempo: (Tempo | null)[]
  declare late: number[]
  declare top: number
  declare sole: number[]
  declare tracks: Record<string, TakePlayerTrack>
  declare fingers: number[][]
  declare turned?: Takes
  declare shaped?: Map<string, Take>
  declare grip?: Map<number, Quat>
  declare clip: RecordedClip
  declare pic: number
  declare tilt: number
  declare off0: number
  declare falls: { from: number; to: number; u: number } | null
  declare soles?: Point[]
  declare lying?: Map<RecordedClip, number>
  declare eyes: (number | undefined)[]
  declare index: Map<string, number>
  declare q: Float32Array
  declare raw: Float32Array
  declare next: Float32Array
  declare off: Float32Array
  declare vel: Float32Array
  declare spin: Float32Array
  declare hip: Vec3
  declare rawHip: Vec3
  declare nextHip: Vec3
  declare hipOff: Vec3
  declare hipVel: Vec3
  declare hipSpin: Vec3
  declare age: number
  declare blend: number
  declare look: number
  declare low: Stoop
  declare trail: Map<number, [bone: number, weight: number]>
  declare wind: number[]
  declare lean: number
  declare heft: { a: number; v: number; was: number | null }
  declare carry: Map<number, number>
  declare loose: number[]
  declare own: number[]
  declare drag: Float32Array
  declare dragV: Float32Array
  declare was: Quat
  declare sway: Vec3
  declare step: number
  declare feet: Feet
  declare settle: Settle | null
  declare tread: Footing | null
  declare soleOff: number[]
  declare footing: number
  declare fist: number[]
  declare told?: Set<string>
  declare view: MocapRig
  declare how: NonNullable<PlayTake['how']>
  declare y: number
  declare old: Float32Array
  declare lifted: number
  constructor(bones: BoneTransform[], takes: Takes, score: Score) {
    const n = (this.n = bones.length)
    this.bones = bones
    this.takes = takes
    this.index = new Map(bones.map((b, i) => [b.name, i]))
    const clips: [string, () => RecordedClip][] = []
    this.t = bones.map((b) => (b.up < 0 ? [0, 0, 0] : rot(qinv(bones[b.up].q), sub(b.p, bones[b.up].p))))
    this.home = bones.map((b) => qinv(b.q))
    this.rest = bones.map((b) => b.q)
    this.tall = bones[0].p[1]
    this.pair = bones.map((b, i) => {
      const m = b.name.startsWith('Left')
        ? 'Right' + b.name.slice(4)
        : b.name.startsWith('Right')
          ? 'Left' + b.name.slice(5)
          : b.name
      return this.index.get(m) ?? i
    })
    this.q = new Float32Array(n * 4)
    this.raw = new Float32Array(n * 4)
    this.next = new Float32Array(n * 4)
    this.off = new Float32Array(n * 3)
    this.vel = new Float32Array(n * 3)
    this.spin = new Float32Array(n * 3)
    this.hip = [0, 1, 0]
    this.rawHip = [0, 0, 0]
    this.nextHip = [0, 0, 0]
    this.hipOff = [0, 0, 0]
    this.hipVel = [0, 0, 0]
    this.hipSpin = [0, 0, 0]
    this.P = bones.map((b) => [...b.p])
    this.R = bones.map((b) => [...b.q])
    this.D = bones.map(() => [0, 0, 0, 1])
    this.key = null
    this.age = 1
    this.blend = 1
    this.look = 0
    this.low = { to: 0, now: 0, rate: 0.11, bone: -1, sink: 0, tilt: 0 }
    this.lane = 0
    this.push = {}
    this.fast = {}
    for (const k in SPRINGS) {
      this.push[k] = [0, 0, 0]
      this.fast[k] = [0, 0, 0]
    }
    this.extra = new Map()
    for (const [k, [list]] of Object.entries(SPRINGS))
      for (const b of list) {
        const i = this.index.get(b)
        if (i !== undefined) this.extra.set(i, [k, 1 / list.length])
      }
    this.trail = new Map()
    for (const [from, to, k] of TRAIL) {
      const a = this.index.get(from),
        b = this.index.get(to)
      if (a !== undefined && b !== undefined) this.trail.set(a, [b, k])
    }
    this.wind = [0, 0]
    this.lean = 0
    this.heft = { a: 0, v: 0, was: null }
    this.carry = new Map()
    for (const [name, k] of Object.entries(HEFT.on)) {
      const b = this.index.get(name)
      if (b !== undefined) this.carry.set(b, k)
    }
    this.tempo = bones.map((b) => {
      const x = LOOSE.find(([r]) => r.test(b.name))
      return x
        ? {
            group: x[1] === 2 && b.name.startsWith('Right') ? 3 : x[1],
            melt: x[2],
            late: /Hand./.test(b.name) ? 0 : x[3],
            body: x[4] || 0,
          }
        : null
    })
    this.late = bones.map((_, i) => i).filter((i) => this.tempo[i]?.late)
    this.loose = [0, 0, 0, 0]
    this.own = [0, 0, 0, 0]
    this.drag = new Float32Array(n * 3)
    this.dragV = new Float32Array(n * 3)
    this.top = this.index.get('Spine2') ?? -1
    this.was = [0, 0, 0, 1]
    this.sway = [0, 0, 0]
    this.step = 0
    this.feet = new Feet(this)
    this.settle = null
    this.sole = [0, 0, 0, 0]
    this.soleOff = [0, 0, 0, 0]
    this.footing = 0
    this.score = score
    this.tracks = {}
    this.eyes = [this.index.get('Head'), this.index.get('Neck')]
    this.fingers = ['Left', 'Right'].map((s) =>
      bones
        .map((b, i) => (new RegExp(`^${s}Hand(Thumb|Index|Middle|Ring|Pinky)[123]$`).test(b.name) ? i : -1))
        .filter((i: number) => i >= 0),
    )
    this.fist = [0, 0]
    for (const [name, d] of Object.entries(score)) {
      if (Array.isArray(d))
        d.forEach((cue, i) => {
          const id = `${name}:${i}`
          clips.push([id, () => this.prepare(id, cue, this.take(cue.take))])
        })
      else clips.push([name, () => this.prepare(name, d, this.take(d.take))])
    }
    this.clips = later(clips)
    this.tread = this.clips.idle?.steady ? new Footing() : null
  }
  *ripen(): Generator<undefined, void, unknown> {
    for (const all of [this.takes, this.clips]) for (const name in all) if (all[name]) yield
  }
  take(name: string): Take {
    if (name.endsWith('~')) return ((this.turned ||= {})[name] ||= mirrored(this, this.take(name.slice(0, -1))))
    const t = this.takes[name]
    if (t) {
      const cache = (this.shaped ??= new Map<string, Take>())
      const known = cache.get(name)
      if (known) return known
      const shaped = shapeArms(this, t)
      cache.set(name, shaped)
      return shaped
    }
    const told = (this.told ||= new Set())
    if (!told.has(name)) {
      told.add(name)
      console.warn('this pack has no take', name)
    }
    const [idle] = [this.score.idle].flat(),
      stance = (idle && this.takes[idle.take]) || Object.values(this.takes)[0]
    if (!stance) throw new Error('a pack without a single take')
    return stance
  }
  prepare(name: string, d: Cue, take: Take): RecordedClip {
    if (d.narrow) take = narrow(take, d.narrow)
    if (d.low) take = low(this, take, d.low)
    if (d.stiff) take = stiff(this, take, d.stiff)
    const keys: Span[] = d.keys || [
      [0, 0],
      [(take.n - 1) * 2, take.n - 1],
    ]
    if (d.legs) {
      const map = curve(keys),
        pic = curve(d.legs.keys),
        on = curve(d.legs.on || [[0, 1]]),
        step = (i: number) => {
          let a = 0,
            b = keys[keys.length - 1][0]
          for (let k = 0; k < 16; k++) {
            const m = (a + b) / 2
            if (map(m) < i) a = m
            else b = m
          }
          return a
        }
      take = legs(
        this,
        take,
        this.take(d.legs.take),
        (i: number) => pic(step(i)),
        (i: number) => on(step(i)),
      )
    }
    const timing = {
      name,
      strikes: [],
      ...d,
      take,
      map: curve(keys),
      end: keys[keys.length - 1][0],
      rise: d.rise && curve(d.rise),
      turn: d.turn && curve(d.turn),
      tip: d.tip && curve(d.tip),
    }
    const c: RecordedClip = { ...timing, way: wayOf(take, timing) }
    if (d.strikes && keys.length > 3 && !d.how && d.go !== true) {
      const [t0, p0] = keys[keys.length - 2],
        [t1, p1] = keys[keys.length - 1],
        to = Math.min(p1, p0 + CALM * (t1 - t0))
      if (to < p1 - 0.5) {
        c.calm = curve([...keys.slice(0, -1), [t1, to]])
        c.rest = p1 - to
      }
    }
    return c
  }

  get rig(): MocapRig {
    return (this.view ||= new MocapRig(this))
  }
  get closed(): Map<number, Quat> {
    return (this.grip ??= gripOf(this))
  }
  cut(): void {
    this.key = null
    this.tread?.drop()
    this.heft.a = this.heft.v = 0
    this.heft.was = null
    this.lean = 0
    this.wind.fill(0)
    this.fist.fill(0)
    this.low.to = this.low.now = 0
    this.off.fill(0)
    this.vel.fill(0)
    this.hipOff.fill(0)
    this.hipVel.fill(0)
    this.spin.fill(0)
    this.hipSpin.fill(0)
    this.drag.fill(0)
    this.dragV.fill(0)
    this.loose.fill(0)
    this.look = 0
    for (const k in SPRINGS) {
      this.push[k].fill(0)
      this.fast[k].fill(0)
    }
  }
  kick(parts: Recoil): void {
    for (const [k, list] of Object.entries(parts)) {
      const s = SPRINGS[k]
      if (s)
        list.forEach((a: number, i) => {
          if (a) this.fast[k][i] += a * s[1] * Math.exp(s[2] * 1.3)
        })
    }
  }
  brace(power: number, parry: boolean): void {
    this.kick(
      parry
        ? { lead: [14, 8, 18], rear: [-4, -4, -5] }
        : { lead: [0, -9 * power, 3 * power], rear: [0, -7 * power, -3 * power] },
    )
  }
  slow(b: number, tuck: boolean): number {
    if (tuck) {
      const name = this.bones[b].name
      if (name === 'LeftUpLeg') return 4
      if (name === 'LeftLeg' || name === 'LeftFoot') return 2
    }
    const t = this.tempo[b]
    return t ? 1 + (t.melt - 1) * this.own[t.group] : 1
  }
  trails(free: Freedom | null, df: number): void {
    const { loose, late, tempo, spin, drag, dragV } = this
    for (let g = 0; g < 4; g++) {
      const to = free ? free[g] : 0
      loose[g] += (to - loose[g]) * (1 - Math.exp(-(to < loose[g] ? 0.9 : 0.22) * df))
    }
    for (const b of late) {
      const timing = tempo[b]
      if (!timing) continue
      const { group, late: steps, body } = timing,
        j = b * 3
      let x = -steps * loose[group] * spin[j],
        y = -steps * loose[group] * spin[j + 1],
        z = -steps * loose[group] * spin[j + 2]
      if (body && this.top >= 0) {
        const v = rot(qinv(this.R[this.bones[b].up]), this.sway),
          k = -body * loose[group]
        x += v[0] * k
        y += v[1] * k
        z += v[2] * k
      }
      const m = Math.hypot(x, y, z),
        k = m > 1e-5 ? (FAR * Math.tanh(m / FAR)) / m : 1,
        to = [x * k, y * k, z * k]
      for (let left = df; left > 1e-4; left -= 0.5) {
        const h = Math.min(0.5, left)
        for (let i = 0; i < 3; i++) {
          dragV[j + i] += (DRAG * DRAG * (to[i] - drag[j + i]) - 2 * SETTLE * DRAG * dragV[j + i]) * h
          drag[j + i] += dragV[j + i] * h
        }
      }
    }
  }
  weigh(speed: number | null, free: Freedom | null, df: number): void {
    const h = this.heft
    if (!free || speed === null) {
      h.was = null
      speed = null
    }
    const dv = speed === null || h.was === null ? 0 : speed - h.was
    h.was = speed
    if (dv && free && speed !== null) {
      const on = free[0],
        same = Math.abs(speed) < Math.abs(speed - dv)
      h.v -= dv * (same ? HEFT.stop : HEFT.start) * on
    }
    for (let left = df; left > 1e-4; left -= 0.5) {
      const u = Math.min(0.5, left)
      h.v += (-HEFT.s * HEFT.s * h.a - 2 * HEFT.z * HEFT.s * h.v) * u
      h.a += h.v * u
    }
  }
  swing(df: number): void {
    for (let left = df; left > 1e-4; left -= 0.5) {
      const h = Math.min(0.5, left)
      for (const k in SPRINGS) {
        const [, s, z] = SPRINGS[k],
          a = this.push[k],
          v = this.fast[k]
        for (let i = 0; i < 3; i++) {
          v[i] += (-s * s * a[i] - 2 * z * s * v[i]) * h
          a[i] += v[i] * h
        }
      }
    }
  }

  sample(take: Take, f: number, q: Float32Array, hip: number[], loop: boolean): void {
    sample(this.n, take, f, q, hip, loop)
  }
  picture(c: RecordedClip, t: number): number {
    return c.loop
      ? t * (c.rate ?? 0.5)
      : c.swing
        ? lerp(c.swing[0], c.swing[1], 0.5 - 0.5 * Math.cos((t * 6.2832) / c.swing[2]))
        : (c.calm || c.map)(clamp(t, 0, c.end))
  }
  read(c: RecordedClip, f: number, q: Float32Array, hip: number[]): void {
    this.sample(c.take, f, q, hip, !!c.loop)
    const w = c.way.at(f)
    hip[0] -= w[0]
    hip[2] -= w[1]
    if (c.turn) this.stand(q, hip, [0, 0, c.turn(f), 0, 0])
  }

  stoop(deep: number, strikes: string[] | null = null, n = 9): void {
    const s = this.low
    s.to = deep
    s.rate = deep ? 3.2 / Math.max(3, n) : 0.11
    if (strikes)
      s.bone =
        this.index.get(
          strikes.includes('RightFoot') || strikes.includes('RightLeg')
            ? 'RightUpLeg'
            : strikes.includes('LeftFoot') || strikes.includes('LeftLeg')
              ? 'LeftUpLeg'
              : 'Spine',
        ) ?? -1
  }

  stand(q: Float32Array, hip: number[], [x, z, h, ox, oz]: Placement): void {
    const c = Math.cos(h * RAD),
      s = Math.sin(h * RAD),
      a = hip[0] - ox,
      b = hip[2] - oz
    hip[0] = x + a * c - b * s
    hip[2] = z + a * s + b * c
    if (!h) return
    const o: Quat = [0, 0, 0, 1]
    mulTo([0, Math.sin((-h * RAD) / 2), 0, Math.cos((h * RAD) / 2)], q, o)
    q[0] = o[0]
    q[1] = o[1]
    q[2] = o[2]
    q[3] = o[3]
  }

  play({
    name,
    t,
    pic,
    key,
    blend = 5,
    df = 1,
    contact = false,
    atStrike = false,
    tuck = false,
    y = 0,
    how = 'floor',
    look = 0,
    wind = null,
    free = null,
    fell = 0,
    steps = false,
  }: PlayTake): this {
    const g = this.tracks[name]?.at(t),
      c = g ? g.clip : this.clips[name] || this.clips.idle,
      n = this.n,
      { q, raw, next, off, vel, spin } = this,
      f = g ? g.pic : (pic ?? this.picture(c, t)),
      f2 = g ? g.pic2 : pic === undefined ? this.picture(c, t + 0.5) : pic + 0.25
    if (g) {
      if (key + g.key !== this.key && this.key?.startsWith(key)) blend = g.melt
      key += g.key
      how = g.how
      y = g.y
    }
    this.clip = c
    this.pic = f
    this.tilt = c.tip ? c.tip(clamp(t, 0, c.end)) : c.tilt || 0
    if (key !== this.key) this.lean -= 360 * Math.round(this.lean / 360)
    this.read(c, f, raw, this.rawHip)
    if (g) this.stand(raw, this.rawHip, g.go)
    else this.rawHip[2] += this.lane
    if (how === 'air')
      this.rawHip[1] = this.tall * 0.985 + y + (c.lift || 0) + (c.rise ? c.rise(clamp(t, 0, c.end)) : 0)
    this.how = how
    this.y = y
    {
      const falls = !g && c.fall && how === 'low'
      if (falls && key !== this.key) this.off0 = this.key === null ? this.tall : this.P[0][1] - y
      this.falls = falls ? { from: this.off0, to: this.lies(c), u: fell } : null
    }
    const sole = this.feet.ok ? this.feet.read(c, f, [0, 0, 0, 0]) : [0, 0, 0, 0],
      firm = how === 'air' || y > 0.02 ? 0 : 1
    if (this.tread && !g && this.key?.startsWith('scene')) steps = true
    if (steps) this.settle ??= new Settle()
    if (key !== this.key) {
      const melt = this.key !== null && blend > 0
      this.settle?.begin(this, steps && melt && firm > 0, blend)
      for (let i = 0; i < 4; i++) this.soleOff[i] = melt ? this.sole[i] - sole[i] : 0
      if (!melt) this.footing = firm
    }
    if (key !== this.key) {
      if (this.key !== null && blend > 0) {
        this.read(c, f2, next, this.nextHip)
        if (g) this.stand(next, this.nextHip, g.go)
        else this.nextHip[2] += this.lane
        if (how === 'air') this.nextHip[1] = this.rawHip[1]
        for (let i = 0; i < 4; i++) this.own[i] = free && !g ? Math.min(1, free[i] * 2) : 0
        for (let b = 0; b < n; b++) {
          const k = b * 4,
            j = b * 3
          log(q, raw, k, off, j)
          log(next, raw, k, vel, j)
          let m = 0
          for (let i = 0; i < 3; i++) {
            vel[j + i] = spin[j + i] - vel[j + i] * 2
            m += vel[j + i] * vel[j + i]
          }
          m = Math.sqrt(m) * blend * this.slow(b, tuck) * 0.148
          if (m > 0.5) for (let i = 0; i < 3; i++) vel[j + i] *= 0.5 / m
        }
        for (let i = 0; i < 3; i++) {
          this.hipOff[i] = this.hip[i] - this.rawHip[i]
          this.hipVel[i] = clamp(this.hipSpin[i] - (this.nextHip[i] - this.rawHip[i]) * 2, -0.05, 0.05)
        }
        if (this.tread && steps && !g && (this.tread.ran || this.key.startsWith('scene'))) brake(this)
        this.age = contact ? df : 0
        this.blend = blend
      } else {
        off.fill(0)
        vel.fill(0)
        this.hipOff.fill(0)
        this.hipVel.fill(0)
        this.age = 1
        this.blend = 1
        this.feet.drop()
      }
      this.key = key
    } else this.age += df
    if (atStrike) this.age = Math.max(this.age, this.blend)
    const u = Math.min(1, this.age / this.blend),
      h0 = (2 * u - 3) * u * u + 1,
      h1 = ((u - 2) * u + 1) * u * this.blend,
      old = (this.old ||= new Float32Array(n * 4))
    old.set(q)
    for (let b = 0; b < n; b++) {
      const k = b * 4,
        j = b * 3,
        z = this.slow(b, tuck)
      let a0 = h0,
        a1 = h1
      if (z !== 1) {
        const w = Math.min(1, this.age / (this.blend * z))
        a0 = (2 * w - 3) * w * w + 1
        a1 = ((w - 2) * w + 1) * w * this.blend * z
      }
      exp(off[j] * a0 + vel[j] * a1, off[j + 1] * a0 + vel[j + 1] * a1, off[j + 2] * a0 + vel[j + 2] * a1, raw, q, k)
    }
    const was = this.hip.slice()
    for (let i = 0; i < 3; i++) this.hip[i] = this.rawHip[i] + this.hipOff[i] * h0 + this.hipVel[i] * h1
    if (df > 0.01) {
      for (let b = 0; b < n; b++) {
        log(q, old, b * 4, spin, b * 3)
        for (let i = 0; i < 3; i++) spin[b * 3 + i] /= df
      }
      for (let i = 0; i < 3; i++) this.hipSpin[i] = (this.hip[i] - was[i]) / df
      this.trails(g ? null : free, df)
      this.weigh(wind && y < 0.02 ? wind[0] : null, g ? null : free, df)
      this.step = df
    }
    for (let i = 0; i < 4; i++) this.sole[i] = sole[i] + this.soleOff[i] * h0
    this.footing += (firm - this.footing) * (1 - Math.exp(-(firm ? 0.5 : 0.3) * df))
    this.look += (look - this.look) * (1 - Math.exp(-0.16 * df))
    this.lean += (this.tilt - this.lean) * (1 - Math.exp(-(c.roll ?? 0.4) * df))
    {
      const [vx, vy] = c.drag && wind ? wind : [0, 0],
        v = Math.hypot(vx, vy),
        k = v > 0.01 && c.drag ? (-c.drag * Math.min(1, v / 5)) / v : 0,
        m = 1 - Math.exp(-0.16 * df)
      this.wind[0] += (vx * k - this.wind[0]) * m
      this.wind[1] += (vy * k - this.wind[1]) * m
    }
    {
      const hands = c.fist ?? (PUNCH[g ? g.take : ''] || '')
      for (let i = 0; i < 2; i++)
        this.fist[i] +=
          ((hands.includes('LR'[i]) || (c.fist === undefined && c.strikes.includes(i ? 'RightHand' : 'LeftHand'))
            ? 1
            : 0) -
            this.fist[i]) *
          (1 - Math.exp(-0.55 * df))
    }
    this.swing(df)
    {
      const s = this.low
      s.now += (s.to - s.now) * (1 - Math.exp(-s.rate * df))
      s.sink = Math.min(s.now * 0.6, 0.24)
      s.tilt = Math.asin(clamp((s.now - s.sink) / 0.75, 0, 0.45))
    }
    this.solve()
    if (g || !firm) this.settle?.drop()
    else this.settle?.step(this, df)
    if (g?.planted) this.feet.hold(this.sole, this.footing, df)
    else this.feet.drop()
    this.tread?.posed(!!g?.planted, !g && c.go === true && !c.strikes.length)
    return this
  }

  show([a, b, w]: [SavedPose, SavedPose, number]): void {
    const { P, D, n } = this
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) P[i][k] = a.P[i * 3 + k] + (b.P[i * 3 + k] - a.P[i * 3 + k]) * w
      const j = i * 4,
        s = a.D[j] * b.D[j] + a.D[j + 1] * b.D[j + 1] + a.D[j + 2] * b.D[j + 2] + a.D[j + 3] * b.D[j + 3] < 0 ? -w : w
      let l = 0
      for (let k = 0; k < 4; k++) {
        D[i][k] = a.D[j + k] * (1 - w) + b.D[j + k] * s
        l += D[i][k] ** 2
      }
      l = 1 / Math.sqrt(l)
      for (let k = 0; k < 4; k++) D[i][k] *= l
    }
  }

  solve(): void {
    const { n, q, P, R, D, bones, t, home, extra, push, wind, fist } = this,
      w = push.root,
      blows = Math.abs(wind[0]) + Math.abs(wind[1]) > 0.01,
      shut = fist[0] > 0.01 || fist[1] > 0.01 ? this.closed : null
    for (let b = 0; b < n; b++) {
      const up = bones[b].up,
        k = b * 4,
        o = R[b]
      let l: Quat = [q[k], q[k + 1], q[k + 2], q[k + 3]]
      if (this.tempo[b]?.late) {
        const j = b * 3
        exp(this.drag[j], this.drag[j + 1], this.drag[j + 2], l, l, 0)
      }
      const g = shut?.get(b)
      if (g) l = nlerp(l, g, fist[bones[b].name[0] === 'R' ? 1 : 0])
      if (up < 0) {
        P[b][0] = this.hip[0] + w[0]
        P[b][1] = this.hip[1] + w[1]
        P[b][2] = this.hip[2]
        if (this.lean) {
          const h = (-this.lean * RAD) / 2
          mulTo([0, 0, Math.sin(h), Math.cos(h)], l, o)
        } else {
          o[0] = l[0]
          o[1] = l[1]
          o[2] = l[2]
          o[3] = l[3]
        }
      } else {
        mulTo(R[up], l, o)
        const v = rot(R[up], t[b])
        P[b][0] = P[up][0] + v[0]
        P[b][1] = P[up][1] + v[1]
        P[b][2] = P[up][2] + v[2]
      }
      if (b === this.low.bone && this.low.tilt > 1e-4) {
        const h = -this.low.tilt / 2
        mulTo([0, 0, Math.sin(h), Math.cos(h)], o, o)
      }
      const l2 = blows && this.trail.get(b)
      if (l2) {
        const d = rot(o, t[l2[0]]),
          h = (l2[1] * (d[0] * wind[1] - d[1] * wind[0])) / (Math.hypot(...d) || 1) / 2
        mulTo([0, 0, Math.sin(h), Math.cos(h)], o, o)
      }
      const e = extra.get(b)
      if (e) {
        const a = push[e[0]],
          s = e[1] * RAD,
          eye = b === this.eyes[0] ? 0.5 : b === this.eyes[1] ? 0.3 : 0,
          x = a[2] * s,
          y = a[0] * s,
          z = -a[1] * s + this.look * eye * RAD,
          m = Math.hypot(x, y, z)
        if (m > 1e-5) {
          const h = Math.sin(m / 2) / m
          mulTo([x * h, y * h, z * h, Math.cos(m / 2)], o, o)
        }
      }
      const c = this.carry.get(b)
      if (c && Math.abs(this.heft.a) > 0.01) {
        const h = (-HEFT.most * Math.tanh(this.heft.a / HEFT.most) * c * RAD) / 2
        mulTo([0, 0, Math.sin(h), Math.cos(h)], o, o)
      }
      mulTo(o, home[b], D[b])
    }
    if (this.step && this.top >= 0) {
      const now = R[this.top],
        d = [0, 0, 0]
      log(now, this.was, 0, d, 0)
      const fast = Math.hypot(...d) / this.step
      for (let i = 0; i < 3; i++) this.sway[i] = fast < 0.6 ? d[i] / this.step : 0
      for (let i = 0; i < 4; i++) this.was[i] = now[i]
      this.step = 0
    }
    let low = Infinity
    for (const [b, r] of (this.soles ||= this.points())) low = Math.min(low, P[b][1] - r)
    if (this.feet.ok) {
      const give = this.how === 'low' ? 0 : 0.06 * this.footing * smooth(0.3, 0.44, P[0][1] / this.tall)
      for (const l of this.feet.legs) low = Math.min(low, this.feet.sole(l) + give)
    }
    const lift = this.falls
      ? Math.max(
          lerp(
            this.y + lerp(this.falls.from, this.falls.to, this.falls.u) - P[0][1],
            this.y - low,
            smooth(0.55, 1, this.falls.u),
          ),
          -low,
        )
      : this.how === 'low'
        ? this.y - low
        : this.how === 'air'
          ? 0
          : Math.max(0, -0.012 - low)
    if (lift) {
      for (let b = 0; b < n; b++) P[b][1] += lift
    }
    this.lifted = lift
    this.feet.plant(this.sole, this.footing)
  }
  lies(c: RecordedClip): number {
    const known = (this.lying ||= new Map<RecordedClip, number>()).get(c)
    if (known !== undefined) return known
    const { n, bones, rest, t } = this,
      q = new Float32Array(n * 4),
      P: Vec3[] = [],
      R: Quat[] = [],
      turn = (-(c.tip ? c.tip(c.end) : c.tilt || 0) * RAD) / 2
    this.read(c, this.picture(c, c.end), q, [0, 0, 0])
    for (let b = 0; b < n; b++) {
      const up = bones[b].up,
        k = b * 4,
        l = [q[k], q[k + 1], q[k + 2], q[k + 3]]
      if (up < 0) {
        P[b] = [0, 0, 0]
        R[b] = qmul([0, 0, Math.sin(turn), Math.cos(turn)], l)
      } else {
        R[b] = qmul(R[up], l)
        P[b] = add(P[up], rot(R[up], t[b]))
      }
    }
    let low = 0
    for (const [b, r] of (this.soles ||= this.points())) low = Math.min(low, P[b][1] - r)
    if (this.feet.ok)
      for (const l of this.feet.legs)
        for (const [b, o] of l.soles) low = Math.min(low, P[b][1] + rot(qmul(R[b], qinv(rest[b])), o)[1])
    this.lying.set(c, -low)
    return -low
  }
  points(): Point[] {
    const r = {
        Hips: 0.13,
        Spine2: 0.13,
        Head: 0.06,
        HeadTop_End: 0.03,
        ...(this.feet.ok ? {} : { Toe_End: 0.02, ToeBase: 0.025, Foot: 0.09 }),
        Hand: 0.03,
        HandMiddle3: 0.02,
        ForeArm: 0.045,
        Leg: 0.055,
        Arm: 0.07,
      },
      out: Point[] = []
    for (const [n, x] of Object.entries(r))
      for (const s of ['', 'Left', 'Right']) {
        const i = this.index.get(s + n)
        if (i !== undefined) out.push([i, x])
      }
    return out
  }

  flip(): void {
    const { n, bones, rest } = this,
      D: Quat[] = [],
      W: Quat[] = []
    turned(this, [], D)
    for (let b = 0; b < n; b++) W[b] = qmul(D[b], rest[b])
    for (let b = 0; b < n; b++) {
      const up = bones[b].up,
        l = up < 0 ? W[b] : qmul(qinv(W[up]), W[b])
      this.q.set(l, b * 4)
    }
    this.hip[0] *= -1
    this.sole = [1, 0, 3, 2].map((i) => this.sole[i])
    this.spin.fill(0)
    this.hipSpin.fill(0)
    this.drag.fill(0)
    this.dragV.fill(0)
    this.heft.a = this.heft.v = 0
    this.heft.was = null
    for (const k in SPRINGS) {
      this.push[k].fill(0)
      this.fast[k].fill(0)
    }
    this.key = 'flip'
  }
}

export function turned(
  { n, P: from, D: turns, pair }: Pick<Player, 'n' | 'P' | 'D' | 'pair'>,
  P: Vec3[],
  D: Quat[],
): void {
  for (let b = 0; b < n; b++) {
    const p = from[pair[b]],
      d = turns[pair[b]]
    P[b] = [-p[0], p[1], p[2]]
    D[b] = qmul([d[0], -d[1], -d[2], d[3]], HALF)
  }
}
