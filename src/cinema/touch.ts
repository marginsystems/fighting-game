import type { CinemaMember } from './scene.ts'
import type { MocapRig } from '../anim/mocap/rig.ts'
import type { Quat, Vec3 } from '../math.ts'

import { add, sub, mad, mix3, dot, cross, len, unit, qmul, qinv, qaxis, nlerp, rot, clamp } from '../math.ts'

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
