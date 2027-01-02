import type { CinemaMember } from './scene.ts'
import type { MocapRig } from '../anim/mocap/rig.ts'
import type { Quat, Vec3 } from '../math.ts'
import type { RecordedMember } from '../fighter/cast.ts'
import type { Player } from '../anim/mocap/player.ts'
import type { TakePlan } from './takes.ts'

import { add, sub, mad, mix3, dot, cross, len, unit, qmul, qinv, qaxis, nlerp, rot, clamp } from '../math.ts'
import { qbetween, smooth, Q0 } from '../math.ts'
import { recorded } from './scene.ts'
import { TakeTrack } from './takes.ts'
import { PUNCH } from '../anim/mocap/grip.ts'

type Target = [joint: string, offset: number[] | undefined, to: number[]]
interface Contact {
  k?: number
  off?: number[]
  pole?: number[]
  dir?: number[]
}
interface Grip extends Contact {
  palm?: number[]
  lean?: number
}

function qarc(a: number[], b: number[]): Quat {
  const u = unit(a),
    v = unit(b),
    d = clamp(dot(u, v), -1, 1)
  if (d > 0.99999) return [0, 0, 0, 1]
  if (d < -0.9999) {
    const s = Math.abs(u[1]) < 0.9 ? cross(u, [0, 1, 0]) : cross(u, [1, 0, 0])
    return qaxis(...unit(s), Math.PI)
  }
  return qaxis(...unit(cross(u, v)), Math.acos(d))
}

export class Touch {
  declare h: CinemaMember
  declare rig: Pick<MocapRig, 'ix' | 'stand' | 'bones' | 'p' | 'q'> & Partial<Pick<MocapRig, 'open' | 'close'>>
  declare kids: number[][]
  declare ix: Map<string, number>
  declare m: number
  declare o: number
  declare miss: number
  constructor(h: CinemaMember, x: number, face: number, m: number) {
    this.h = h
    this.rig = h.anim.rig
    this.ix = this.rig.ix
    this.m = m
    this.o = face * x
    const b = this.rig.bones
    this.kids = b.map((_, i) => {
      const out = [i]
      for (let j = i + 1; j < b.length; j++) if (out.includes(b[j].up)) out.push(j)
      return out
    })
    for (let i = 0; i < b.length; i++)
      for (let j = 0; j < i; j++) if (this.kids[i].includes(b[j].up) && !this.kids[i].includes(j)) this.kids[i].push(j)
  }
  index(name: string): number {
    const i = this.ix.get(name)
    if (i === undefined) throw new Error('No joint for ' + name)
    return i
  }
  own(p: number[]): Vec3 {
    return [this.m * (p[0] + this.o), p[1], p[2]]
  }
  out(p: number[]): Vec3 {
    return [this.m * p[0] - this.o, p[1], p[2]]
  }
  way(d: number[]): Vec3 {
    return [this.m * d[0], d[1], d[2]]
  }
  at(bone: string, off?: number[]): Vec3 {
    const i = this.index(bone)
    return this.out(off ? add(this.rig.p[i], rot(this.rig.q[i], off)) : this.rig.p[i])
  }
  axis(bone: string, v: number[]): Vec3 {
    return this.way(rot(this.rig.q[this.index(bone)], v))
  }

  carry(i: number, p: Vec3, q: Quat): void {
    const r = this.rig,
      p0 = r.p[i],
      d = qmul(q, qinv(r.q[i]))
    for (const k of this.kids[i]) {
      r.p[k] = add(p, rot(d, sub(r.p[k], p0)))
      r.q[k] = qmul(d, r.q[k])
    }
  }
  shift(d: number[]): void {
    const w = this.way(d),
      r = this.rig
    for (let i = 0; i < r.p.length; i++) r.p[i] = add(r.p[i], w)
  }
  swing(axis: number[], a: number, pivot: number[]): void {
    const q = qaxis(...unit(this.way(axis)), a * this.m),
      c = this.own(pivot),
      r = this.rig
    for (let i = 0; i < r.p.length; i++) {
      r.p[i] = add(c, rot(q, sub(r.p[i], c)))
      r.q[i] = qmul(q, r.q[i])
    }
  }
  hang(bone: string, to: number[], off = [0, 0, 0], k = 1): this {
    const d = sub(to, this.at(bone, off))
    this.shift([d[0] * k, d[1] * k, d[2] * k])
    return this
  }
  span(one: Target, two: Target, k = 1, free = false): this {
    if (k <= 0) return this
    this.hang(one[0], one[2], one[1], k)
    const p = this.at(one[0], one[1]),
      a = sub(this.at(two[0], two[1]), p),
      b = sub(two[2], p)
    if (free) {
      const q = qarc(a, b),
        s = Math.min(1, Math.hypot(q[0], q[1], q[2])),
        w = 2 * Math.atan2(s, q[3])
      if (s > 1e-5) this.swing([q[0] / s, q[1] / s, q[2] / s], w * k, p)
    } else {
      let w = Math.atan2(b[1], b[0]) - Math.atan2(a[1], a[0])
      w = Math.atan2(Math.sin(w), Math.cos(w))
      this.swing([0, 0, 1], w * k, p)
    }
    return this
  }
  bend(bone: string, axis: number[], a: number): void {
    const i = this.index(bone)
    this.carry(i, this.rig.p[i], qmul(qaxis(...unit(this.way(axis)), a * this.m), this.rig.q[i]))
  }

  two(a: string, b: string, c: string, to: Vec3, k: number, pole?: number[]): number {
    const r = this.rig,
      A = this.index(a),
      B = this.index(b),
      C = this.index(c),
      s = r.p[A],
      now = r.p[C],
      l1 = len(sub(r.p[B], s)),
      l2 = len(sub(now, r.p[B])),
      goal = mix3(now, to, k)
    const d = sub(goal, s),
      l = len(d)
    const far = (l1 + l2) * 0.9985,
      lo = Math.abs(l1 - l2) + 0.02
    const L = clamp(l, lo, far),
      u = unit(d)
    let p = pole ? this.way(pole) : sub(r.p[B], mix3(s, now, 0.5))
    p = mad(p, u, -dot(p, u))
    if (len(p) < 1e-4) p = cross(u, [0, 0, 1])
    p = unit(p)
    const ca = clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1),
      sa = Math.sqrt(1 - ca * ca),
      el = add(
        s,
        add([u[0] * l1 * ca, u[1] * l1 * ca, u[2] * l1 * ca], [p[0] * l1 * sa, p[1] * l1 * sa, p[2] * l1 * sa]),
      ),
      wr = mad(s, u, L)
    const keep = r.q[C]
    this.carry(A, s, qmul(qarc(sub(r.p[B], s), sub(el, s)), r.q[A]))
    this.carry(B, el, qmul(qarc(sub(r.p[C], r.p[B]), sub(wr, el)), r.q[B]))
    this.carry(C, wr, keep)
    return l - far
  }
  hand(s: string, to: number[], { k = 1, off, pole, dir, palm, lean = 0 }: Grip = {}): this {
    if (k <= 0) return this
    const C = this.index('hand' + s),
      size = len(this.rig.bones[this.index('middle1' + s)].at)
    if (dir || palm) {
      const q = this.grip(s, dir, palm)
      if (this.rig.q[C]) this.carry(C, this.rig.p[C], nlerp(this.rig.q[C], q, k))
    }
    const q = this.rig.q[C],
      o = rot(q, off || [0.0, -size * 0.82, (s === 'R' ? -1 : 1) * 0.024]),
      wrist = sub(this.own(to), o)
    if (lean) {
      this.lean(s, wrist, k, lean)
      this.carry(C, this.rig.p[C], q)
    }
    this.miss = this.two('arm' + s, 'fore' + s, 'hand' + s, wrist, k, pole)
    return this
  }
  lean(s: string, goal: Vec3, k: number, most: number): void {
    const r = this.rig,
      W = this.index('waist'),
      A = this.index('arm' + s),
      long = (len(r.bones[this.index('fore' + s)].at) + len(r.bones[this.index('hand' + s)].at)) * 0.985
    let left = most / 57.3
    for (let i = 0; i < 4 && left > 0; i++) {
      const c = r.p[W],
        sh = r.p[A],
        d = sub(goal, sh),
        over = len(d) - long
      if (over <= 0) break
      const q = qarc(sub(sh, c), sub(mad(sh, unit(d), over * 1.1), c)),
        n = Math.min(1, Math.hypot(q[0], q[1], q[2])),
        w = Math.min(left, 2 * Math.atan2(n, q[3]))
      if (n < 1e-5) break
      left -= w
      this.carry(W, c, qmul(qaxis(q[0] / n, q[1] / n, q[2] / n, w * k), r.q[W]))
    }
  }
  grip(s: string, dir?: number[], palm?: number[]): Quat {
    const C = this.index('hand' + s),
      q = this.rig.q[C],
      d = unit(dir ? this.way(dir) : rot(q, [0, -1, 0]))
    let n = palm ? this.way(palm) : rot(q, [0, 0, s === 'R' ? -1 : 1])
    n = mad(n, d, -dot(n, d))
    if (len(n) < 1e-3) return q
    n = unit(n)
    const now = qarc(rot(q, [0, -1, 0]), d),
      q1 = qmul(now, q),
      n1 = rot(q1, [0, 0, s === 'R' ? -1 : 1]),
      a = Math.atan2(dot(cross(n1, n), d), dot(n1, n))
    return qmul(qaxis(...d, a), q1)
  }
  foot(s: string, to: number[], { k = 1, off = [0.05, -0.075, 0], pole, dir }: Contact = {}): this {
    if (k <= 0) return this
    const C = this.index('foot' + s)
    if (dir)
      this.carry(
        C,
        this.rig.p[C],
        nlerp(this.rig.q[C], qmul(qarc(rot(this.rig.q[C], [1, 0, 0]), this.way(dir)), this.rig.q[C]), k),
      )
    this.miss = this.two('thigh' + s, 'shin' + s, 'foot' + s, sub(this.own(to), rot(this.rig.q[C], off)), k, pole)
    return this
  }
  look(to: number[], k = 1, most = 60): this {
    const i = this.index('head'),
      q = this.rig.q[i],
      a = rot(q, [1, 0, 0]),
      b = unit(sub(this.own(to), add(this.rig.p[i], rot(q, [0.05, 0.08, 0])))),
      full = Math.acos(clamp(dot(unit(a), b), -1, 1)),
      w = full > 1e-4 ? Math.min(1, (most * Math.PI) / 180 / full) * k : 0
    if (w > 0) this.carry(i, this.rig.p[i], nlerp(q, qmul(qarc(a, b), q), w))
    return this
  }
}

interface Limb {
  a: number
  b: number
  c: number
  l1: number
  l2: number
}
export interface Stance {
  at: Vec3
  q: Quat
  toe: Vec3
  tq: Quat
  knee: Vec3
}
export const across = (v: number[], n: number[]): Vec3 => unit(mad(v, n, -dot(v, n)))
export const spin = (axis: number[], a: number): Quat => qaxis(...unit(axis), a)
export const full = (l: Limb): number => l.l1 + l.l2

export function soften(d: number, most: number, give = 0.04): number {
  const from = most * (1 - give),
    span = most - from
  return d <= from ? d : from + span * (1 - Math.exp((from - d) / span))
}

export function elbow(s: Vec3, to: Vec3, l: Limb, pole: number[], give = 0): [Vec3, Vec3] {
  const d = sub(to, s),
    most = full(l) * 0.995,
    far = clamp(give ? soften(len(d), most, give) : len(d), Math.abs(l.l1 - l.l2) + 0.05, most),
    u = unit(d),
    x = (l.l1 * l.l1 + far * far - l.l2 * l.l2) / (2 * far),
    y = Math.sqrt(Math.max(0, l.l1 * l.l1 - x * x))
  return [mad(mad(s, u, x), across(pole, u), y), mad(s, u, far)]
}

function limbOf(t: Touch, a: string, b: string, c: string): Limb {
  const [i, j, k] = [t.index(a), t.index(b), t.index(c)]
  return { a: i, b: j, c: k, l1: len(t.rig.bones[j].at), l2: len(t.rig.bones[k].at) }
}

export function sketch(h: RecordedMember, plan: TakePlan, time: number): Poser {
  const an = h.anim,
    g = new TakeTrack(an, plan).at(time),
    raw = new Float32Array(an.n * 4),
    hip: Vec3 = [0, 0, 0],
    R: Quat[] = [],
    p: Vec3[] = [],
    q: Quat[] = [],
    shut = PUNCH[g.take] ? an.closed : null
  an.read(g.clip, g.pic, raw, hip)
  an.stand(raw, hip, g.go)
  for (let b = 0; b < an.n; b++) {
    const up = an.bones[b].up,
      o = b * 4,
      l: Quat = shut?.get(b) ?? [raw[o], raw[o + 1], raw[o + 2], raw[o + 3]],
      down = an.rig.down[b]
    R[b] = up < 0 ? l : qmul(R[up], l)
    p[b] = up < 0 ? [hip[0], hip[1], hip[2]] : add(p[up], rot(R[up], an.t[b]))
    const d = qmul(R[b], an.home[b])
    q[b] = down ? qmul(d, down) : d
  }
  const t = new Touch(h, 0, 1, 1)
  t.rig = { ix: an.rig.ix, stand: an.rig.stand, bones: an.rig.bones, p, q }
  const b = new Poser(t)
  t.shift([0, -Math.min(b.sole(0), b.sole(1)), 0])
  return b
}

export class Poser {
  declare t: Touch
  declare an: Player
  declare p: Vec3[]
  declare q: Quat[]
  declare arms: Limb[]
  declare legs: Limb[]
  constructor(t: Touch) {
    this.t = t
    this.an = recorded(t.h).anim
    this.p = t.rig.p
    this.q = t.rig.q
    this.arms = ['L', 'R'].map((s) => limbOf(t, 'arm' + s, 'fore' + s, 'hand' + s))
    this.legs = ['L', 'R'].map((s) => limbOf(t, 'thigh' + s, 'shin' + s, 'foot' + s))
  }
  j(n: string): number {
    return this.t.index(n)
  }
  set(i: number, q: Quat): void {
    this.t.carry(i, this.p[i], q)
  }
  turn(i: number, q: Quat): void {
    this.t.carry(i, this.p[i], qmul(q, this.q[i]))
  }
  aim(i: number, c: number, to: number[]): void {
    this.turn(i, qbetween(unit(sub(this.p[c], this.p[i])), unit(to)))
  }
  on(i: number, rest: number[]): Vec3 {
    return add(this.p[i], rot(this.q[i], sub(rest, this.an.bones[i].p)))
  }
  reach(l: Limb, to: Vec3, pole: number[], end?: Quat, twist = 0, give = 0): void {
    const [e, w] = elbow(this.p[l.a], to, l, pole, give),
      keep = end ?? this.q[l.c]
    this.aim(l.a, l.b, sub(e, this.p[l.a]))
    this.aim(l.b, l.c, sub(w, this.p[l.b]))
    if (twist) {
      const u = unit(sub(w, e)),
        d = qmul(keep, qinv(this.q[l.c])),
        a = 2 * Math.atan2(dot(d, u), d[3]),
        c = Math.atan2(Math.sin(a), Math.cos(a))
      this.turn(l.b, spin(u, c * twist * (1 - smooth(2.2, 3.1, Math.abs(c)))))
    }
    this.set(l.c, keep)
  }
  glide(l: Limb, to: Vec3, pole: Vec3, q: Quat, k: number, arc: Vec3 = [0, 0, 0], way = 0): void {
    if (k <= 0) return
    if (k >= 1) return this.reach(l, to, pole, q, 0.5)
    const now = this.p[l.c],
      goal = mad(mix3(now, to, k), arc, Math.sin(k * Math.PI)),
      u = unit(sub(goal, this.p[l.a])),
      own = across(mad(sub(this.p[l.b], mix3(this.p[l.a], now, 0.5)), unit(pole), 0.03), u),
      want = across(pole, u),
      a = Math.atan2(dot(cross(own, want), u), dot(own, want)),
      turn = a + Math.PI * 2 * Math.round((way - a) / (Math.PI * 2))
    this.reach(l, goal, rot(spin(u, turn * k), own), nlerp(this.q[l.c], q, k), 0.5 * k)
  }
  blend(top: number, k: number, pose: () => void): void {
    if (k <= 0) return
    if (k >= 1) return pose()
    const { p, q, an } = this,
      list = [...this.t.kids[top]].sort((a, b) => a - b),
      local = () => list.map((i) => qmul(qinv(q[an.bones[i].up]), q[i])),
      was = local()
    pose()
    const now = local()
    list.forEach((i, n) => {
      const up = an.bones[i].up,
        v = this.t.rig.bones[i].at,
        down = an.rig.down[up]
      q[i] = qmul(q[up], nlerp(was[n], now[n], k))
      p[i] = add(p[up], rot(q[up], down ? rot(qinv(down), v) : v))
    })
  }
  curl(s: number, k: number, w = 1): void {
    if (w <= 0) return
    const { an, q } = this,
      shut = an.closed,
      real = (i: number): Quat => qmul(qmul(q[i], an.rig.up[i] ?? Q0), an.rest[i])
    for (const i of an.fingers[s]) {
      const g = shut.get(i),
        up = an.bones[i].up,
        down = an.rig.down[i]
      if (!g || !down) continue
      const R = real(up),
        open = qmul(qinv(an.rest[up]), an.rest[i]),
        now = qmul(qinv(R), real(i))
      this.set(i, qmul(qmul(qmul(R, nlerp(now, nlerp(open, g, k), w)), an.home[i]), down))
    }
  }
  sole(s: number): number {
    let low = Infinity
    for (const [i, o] of this.an.feet.legs[s].soles) low = Math.min(low, this.p[i][1] + rot(this.q[i], o)[1])
    return low
  }
  stance(): Stance[] {
    const { p, q } = this
    return this.an.feet.legs.map((l, s) => {
      const y = this.sole(s)
      return {
        at: add(p[l.foot], [0, -y, 0]),
        q: q[l.foot],
        toe: add(p[l.toe], [0, -y, 0]),
        tq: q[l.toe],
        knee: mad(sub(p[l.knee], mix3(p[l.hip], p[l.foot], 0.5)), rot(q[l.knee], [1, 0, 0]), 0.08),
      }
    })
  }
  lower(st: Stance[], most = 0.985): void {
    let drop = 0
    st.forEach((x, s) => {
      const l = this.legs[s],
        d = sub(this.p[l.a], x.at),
        r = full(l) * most
      drop = Math.max(drop, d[1] - Math.sqrt(Math.max(0, r * r - d[0] * d[0] - d[2] * d[2])))
    })
    if (drop > 0) this.t.shift([0, -drop, 0])
  }
  stand(st: Stance[]): void {
    this.lower(st)
    st.forEach((x, s) => {
      this.reach(this.legs[s], x.at, x.knee, x.q)
      this.set(this.an.feet.legs[s].toe, x.tq)
    })
  }
}
