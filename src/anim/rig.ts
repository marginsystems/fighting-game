import type { Human, SolvedPose } from './bones.ts'
import { FINGERS } from './bones.ts'
import type { Pose } from './pose.ts'
import type { Quat, Vec3 } from '../math.ts'
import {
  RAD,
  clamp,
  smooth,
  add,
  sub,
  mad,
  mix3,
  cross,
  dot,
  len,
  unit,
  qmul,
  qx,
  qy,
  qz,
  qaxis,
  qlimb,
  qbetween,
  nlerp,
  rot,
  Q0,
} from '../math.ts'
import { SHAPES } from './hands.ts'

const NAMES = Object.keys(SHAPES),
  SHAPE = Object.values(SHAPES),
  ALSO: Record<string, keyof typeof SHAPES> = { blade: 'flat', snap: 'half', cup: 'grip' }
export const HANDS = Object.fromEntries<number[]>(
  [...NAMES, ...Object.keys(ALSO)].map((n) => [n, NAMES.map((m) => (m === (ALSO[n] || n) ? 1 : 0))]),
)
const JOINTS = FINGERS.flatMap((f) => [1, 2, 3].map((i) => f + i))
function shapeOf(k: number, w: number[]): Quat {
  let x = 0,
    y = 0,
    z = 0,
    r = 0
  for (let i = 0; i < w.length; i++) {
    const u = w[i]
    if (u <= 0) continue
    const q = SHAPE[i][k]
    x += q[0] * u
    y += q[1] * u
    z += q[2] * u
    r += q[3] * u
  }
  const l = Math.hypot(x, y, z, r)
  return l > 1e-6 ? [x / l, y / l, z / l, r / l] : Q0
}

export const SIDES = ['R', 'L'] as const
type Side = (typeof SIDES)[number]

const ARM = ['ar', 'ap', 'ay', 'as', 'tw', 'hf', 'hd'],
  LEG = ['fx', 'fy', 'fz', 'fp', 'ft', 'ks', 'tb', 'km', 'kr', 'kp', 'ky']
const CH = [
  'x',
  'y',
  'z',
  'yaw',
  'pitch',
  'roll',
  'wy',
  'wp',
  'wr',
  'cy',
  'cp',
  'cr',
  'ny',
  'np',
  'nr',
  'hy',
  'hp',
  'hr',
  'shake',
  'spin',
  'tip',
  ...SIDES.flatMap((s) => [...ARM.map((c) => c + s), ...NAMES.map((_, i) => `f${i}${s}`), ...LEG.map((c) => c + s)]),
]
export const N = CH.length
export const IX = Object.fromEntries<number>(CH.map((c, i) => [c, i]))

export function write(v: Float32Array, d: Pose): Float32Array {
  const s = (c: string, x: number | undefined) => {
    if (x !== undefined && x !== null) v[IX[c]] = x
  }
  if (d.root) {
    s('x', d.root[0])
    s('y', d.root[1])
    s('z', d.root[2])
  }
  if (d.turn) {
    s('yaw', d.turn[0])
    s('pitch', d.turn[1])
    s('roll', d.turn[2])
  }
  if (d.waist) {
    s('wy', d.waist[0])
    s('wp', d.waist[1])
    s('wr', d.waist[2])
  }
  if (d.chest) {
    s('cy', d.chest[0])
    s('cp', d.chest[1])
    s('cr', d.chest[2])
  }
  if (d.neck) {
    s('ny', d.neck[0])
    s('np', d.neck[1])
    s('nr', d.neck[2])
  }
  if (d.head) {
    s('hy', d.head[0])
    s('hp', d.head[1])
    s('hr', d.head[2])
  }
  s('spin', d.spin)
  s('tip', d.tip)
  for (const S of SIDES) {
    const a = d[`a${S}`]
    if (a) ['ar', 'ap', 'ay', 'as'].forEach((c, i) => s(c + S, a[i]))
    const h = d[`h${S}`]
    if (h) {
      const [name, tw, hf, hd] = typeof h === 'string' ? [h] : h
      if (name) {
        const f = HANDS[name]
        if (!f) throw new Error('no hand ' + name)
        f.forEach((x, i) => {
          v[IX[`f${i}${S}`]] = x
        })
      }
      s('tw' + S, tw)
      s('hf' + S, hf)
      s('hd' + S, hd)
    }
    const p = d[`p${S}`]
    if (p) {
      ;['fx', 'fz', 'ft', 'fy', 'fp', 'ks'].forEach((c, i) => s(c + S, p[i] ?? (i > 2 ? 0 : undefined)))
      v[IX['km' + S]] = 0
    }
    const k = d[`k${S}`]
    if (k) {
      ;['kr', 'kp', 'ky', 'fp', 'ks']
        .slice(0, d.stand ? 3 : 5)
        .forEach((c, i) => s(c + S, k[i] ?? (i > 2 ? 0 : undefined)))
      v[IX['km' + S]] = d.stand ? 0 : 1
    }
    s('tb' + S, d[`t${S}`])
  }
  return v
}

const dir = (up: number, side: number): Vec3 => [
  Math.cos(up * RAD) * Math.cos(side * RAD),
  Math.sin(up * RAD),
  Math.cos(up * RAD) * Math.sin(side * RAD),
]
const perp = (v: Vec3, d: Vec3) => unit(mad(v, d, -dot(v, d)))

interface LimbLengths {
  arm: number
  fore: number
  thigh: number
  shin: number
}

interface FootTarget {
  km: number
  fq: Quat
  ankle: Vec3
  hipAt: Vec3
}

type LegPose = [reach: number, up: number, side: number, x: number, y: number, z: number]

export class Rig implements SolvedPose {
  declare bones: Human['bones']
  declare ix: Human['index']
  declare len: LimbLengths
  declare toe: Vec3
  declare stand: number
  declare sole: number
  declare p: Vec3[]
  declare q: Quat[]
  declare w: number[]
  constructor(art: Human) {
    this.bones = art.bones
    this.ix = art.index
    const at = (n: string) => art.bones[this.index(n)].at
    this.len = { arm: -at('foreR')[1], fore: -at('handR')[1], thigh: -at('shinR')[1], shin: -at('footR')[1] }
    this.toe = at('toeR')
    this.stand = at('root')[1]
    this.sole = art.ankle
    this.p = art.bones.map(() => [0, 0, 0])
    this.q = art.bones.map(() => Q0)
    this.w = NAMES.map(() => 0)
  }
  index(name: string): number {
    const i = this.ix.get(name)
    if (i === undefined) throw new Error('Unknown rig joint ' + name)
    return i
  }
  set(name: string, q: Quat, p: Vec3): number {
    const i = this.index(name)
    this.q[i] = q
    this.p[i] = p
    return i
  }
  child(name: string, local: Quat = Q0): number {
    const i = this.index(name),
      b = this.bones[i],
      u = b.up
    this.p[i] = add(this.p[u], rot(this.q[u], b.at))
    this.q[i] = local === Q0 ? this.q[u] : qmul(this.q[u], local)
    return i
  }

  solve(v: Float32Array, x0 = 0, y0 = 0): this {
    const g = (c: string) => v[IX[c]]
    const lean = qmul(qz(-g('pitch') * RAD), qx(g('roll') * RAD))
    const hips = qmul(qmul(qz(-g('tip') * RAD), qy(-g('spin') * RAD)), qmul(lean, qy(-g('yaw') * RAD)))
    const root: Vec3 = [x0 + g('x'), y0 + this.stand + g('y'), g('z')]
    const foot = (s: Side): FootTarget => {
      const km = smooth(0, 1, g('km' + s)),
        sgn = s === 'R' ? 1 : -1
      const hipAt = this.bones[this.index('thigh' + s)].at
      const fq = qmul(qy(-g('ft' + s) * RAD), qz(-g('fp' + s) * RAD))
      const toe = [this.toe[0], this.toe[1], this.toe[2] * sgn],
        ball = [x0 + g('fx' + s), y0 + g('fy' + s) + this.sole + this.toe[1], g('fz' + s)]
      const ankle = sub(ball, rot(fq, toe))
      return { km, fq, ankle, hipAt }
    }
    const feet = { R: foot('R'), L: foot('L') }
    const reach = (this.len.thigh + this.len.shin) * 0.992
    for (let k = 0; k < 6; k++) {
      let down = 0
      for (const s of SIDES) {
        const f = feet[s]
        if (f.km > 0.4) continue
        const hip = add(root, rot(hips, f.hipAt)),
          d = sub(hip, f.ankle),
          h2 = reach * reach - d[0] * d[0] - d[2] * d[2]
        const want = h2 > 0 ? Math.sqrt(h2) : 0.05
        if (d[1] > want) down = Math.max(down, d[1] - want)
      }
      if (down < 1e-4) break
      root[1] -= down
    }
    this.set('root', hips, root)
    const bend = (name: string, y: number, p: number, r: number) => {
      const u = this.q[this.bones[this.index(name)].up],
        world = qmul(qz(-p * RAD), qx(r * RAD))
      const i = this.child(name)
      this.q[i] = qmul(qmul(world, u), qy(-y * RAD))
      return i
    }
    bend('waist', g('wy'), g('wp'), g('wr'))
    for (const [n, k] of [
      ['spine', 0.55],
      ['chest', 0.45],
    ] as const)
      bend(n, g('cy') * k, g('cp') * k, g('cr') * k)
    bend('neck', g('ny'), g('np'), g('nr'))
    const nk = this.child('head'),
      face = qmul(qmul(qz(-g('hp') * RAD), qx(g('hr') * RAD)), qy(-g('hy') * RAD)),
      up = qmul(qz(-g('tip') * RAD), qy(-g('spin') * RAD))
    this.q[nk] = nlerp(this.q[nk], qmul(up, face), 0.86)

    const frame = up
    for (const s of SIDES) {
      const sgn = s === 'R' ? 1 : -1
      const c = this.child('collar' + s),
        i = this.index('arm' + s),
        chestQ = this.q[c],
        out = rot(chestQ, this.bones[i].at),
        tall = rot(chestQ, [0, 1, 0])
      const r = clamp(g('ar' + s), 0.06, 1.09),
        long = Math.max(1, r),
        d = rot(frame, dir(g('ap' + s), g('ay' + s)))
      this.p[i] = mad(
        mad(add(this.p[c], out), d, 0.03 * this.stand * smooth(0.72, 1, r)),
        tall,
        0.046 * this.stand * smooth(-0.15, 1, dot(d, tall)),
      )
      this.q[c] = qmul(qbetween(unit(out), unit(sub(this.p[i], this.p[c]))), chestQ)
      const A = this.len.arm * long,
        B = this.len.fore * long,
        L = (r / long) * (A + B) * 0.9985
      let pole = rot(frame, [-0.42, -1, 0])
      pole = perp(pole, d)
      pole = rot(qaxis(d[0], d[1], d[2], -g('as' + s) * RAD * sgn), pole)
      const ca = clamp((A * A + L * L - B * B) / (2 * A * L), -1, 1),
        sa = Math.sqrt(1 - ca * ca)
      const el = add(
          this.p[i],
          add([d[0] * A * ca, d[1] * A * ca, d[2] * A * ca], [pole[0] * A * sa, pole[1] * A * sa, pole[2] * A * sa]),
        ),
        wr = mad(this.p[i], d, L)
      const hinge = cross(pole, d),
        tw = g('tw' + s) * RAD * sgn
      this.q[i] = qlimb(sub(el, this.p[i]), hinge)
      const fq = qlimb(sub(wr, el), hinge)
      this.set('fore' + s, qmul(fq, qy(-tw * 0.5)), el)
      this.set('hand' + s, qmul(qmul(fq, qy(-tw)), qmul(qx(g('hf' + s) * RAD * sgn), qz(g('hd' + s) * RAD))), wr)
      for (let k = 0; k < this.w.length; k++) this.w[k] = g(`f${k}${s}`)
      JOINTS.forEach((n, k) => {
        const q = shapeOf(k, this.w)
        this.child(n + s, sgn > 0 ? q : [-q[0], -q[1], q[2], q[3]])
      })
      const f = feet[s],
        t = this.child('thigh' + s),
        hip = this.p[t],
        { thigh: T, shin: H } = this.len
      let ankle = f.ankle,
        pl = rot(f.fq, [1, 0, 0])
      pl = [pl[0], 0, pl[2]]
      const kd = rot(frame, dir(g('kp' + s), g('ky' + s)))
      if (f.km > 0) {
        ankle = mix3(ankle, mad(hip, kd, clamp(g('kr' + s), 0.2, 1) * (T + H) * 0.9985), f.km)
        pl = mix3(pl, rot(frame, [0.5, 1, 0]), f.km)
      }
      let e = sub(ankle, hip),
        l = len(e)
      const far = (T + H) * 0.9985
      if (l > far) {
        e = mad([0, 0, 0], e, far / l)
        l = far
      }
      l = Math.max(l, Math.abs(T - H) + 0.12)
      const u = unit(e)
      let po = perp(pl, u)
      po = rot(qaxis(u[0], u[1], u[2], -g('ks' + s) * RAD * sgn), po)
      const ck = clamp((T * T + l * l - H * H) / (2 * T * l), -1, 1),
        sk = Math.sqrt(1 - ck * ck)
      const kn = add(
          hip,
          add([u[0] * T * ck, u[1] * T * ck, u[2] * T * ck], [po[0] * T * sk, po[1] * T * sk, po[2] * T * sk]),
        ),
        an = mad(hip, u, l)
      const hz = cross(u, po)
      this.q[t] = qlimb(sub(kn, hip), hz)
      const sq = qlimb(sub(an, kn), hz)
      this.set('shin' + s, sq, kn)
      const kickFoot = qmul(sq, qz(-g('fp' + s) * RAD))
      this.set('foot' + s, f.km > 0 ? nlerp(f.fq, kickFoot, f.km) : f.fq, an)
      const lift = f.km > 0.5 ? 0 : clamp(g('fp' + s), 0, 70)
      this.child('toe' + s, qz((lift + g('tb' + s)) * RAD))
    }
    return this
  }
  leg(s: Side, v: Float32Array): LegPose {
    const g = (c: string) => v[IX[c + s]],
      hip = this.p[this.index('thigh' + s)],
      ankle = this.p[this.index('foot' + s)],
      frame = qmul(qz(-v[IX.tip] * RAD), qy(-v[IX.spin] * RAD)),
      d = rot([-frame[0], -frame[1], -frame[2], frame[3]], sub(ankle, hip)),
      l = len(d)
    let up = Math.asin(clamp(d[1] / l, -1, 1)) / RAD,
      side = Math.atan2(d[2], d[0]) / RAD
    if (Math.abs(side) > 90) {
      up = (up < 0 ? -180 : 180) - up
      side -= Math.sign(side) * 180
    }
    const ball = add(
      ankle,
      rot(qmul(qy(-g('ft') * RAD), qz(-g('fp') * RAD)), [this.toe[0], this.toe[1], this.toe[2] * (s === 'R' ? 1 : -1)]),
    )
    return [
      l / ((this.len.thigh + this.len.shin) * 0.9985),
      up,
      side,
      ball[0],
      ball[1] - this.sole - this.toe[1],
      ball[2],
    ]
  }
  at(name: string, off: Vec3 = [0, 0, 0]): Vec3 {
    const i = this.index(name)
    return add(this.p[i], rot(this.q[i], off))
  }
}
