import type { BufferGeometry } from 'three'
import type { Quat, Vec3 } from '../math.ts'
import type { RecordedMember } from '../fighter/cast.ts'
import type { Player } from '../anim/mocap/player.ts'
import type { TakePlan } from './takes.ts'
import type { Touch } from './touch.ts'
import { recorded } from './scene.ts'
import { Poser, sketch, across, spin } from './touch.ts'
import { add, sub, mad, dot, cross, len, unit, clamp, smooth } from '../math.ts'
import { rot, qmul, qinv, qbasis, qy, RAD, Q0 } from '../math.ts'

export const UP: Vec3 = [0, 1, 0]
const LOW = -0.42,
  STEP = 0.015,
  ROWS = 54,
  SIDES = ['Left', 'Right']

export interface Palm {
  frame: Quat
  long: number
  thick: number
  wide: number
}
export interface Build {
  neck: Vec3
  front: number[]
  rear: number[]
  half: number[]
  throat: Vec3
  brow: Vec3
  girth: number
  fore: [number, number, number]
  palms: Palm[]
  crown: number
}

export const flat = (v: number[]): Vec3 => unit([v[0], 0, v[2]])
export const scale = (v: number[], k: number): Vec3 => [v[0] * k, v[1] * k, v[2] * k]
const basis = (x: number[], y: number[]): Quat => {
  const a = unit(x),
    b = across(y, a)
  return qbasis(a, b, cross(a, b))
}
const rank = (list: number[], k: number, none: number) => {
  if (list.length < 4) return none
  list.sort((a, b) => a - b)
  return list[Math.floor((list.length - 1) * k)]
}
export const rowAt = (y: number): number => clamp(Math.floor((y - LOW) / STEP), 0, ROWS - 1)
const rowY = (k: number) => LOW + (k + 0.5) * STEP

function throatOf(front: number[], neck: number): number {
  let best = Infinity,
    at = rowAt(0)
  for (let k = rowAt(-0.04); k <= rowAt(neck); k++) {
    const c = (front[k - 1] + front[k] * 2 + front[k + 1]) / 4 + 0.35 * Math.abs(rowY(k) - neck * 0.2)
    if (c < best) {
      best = c
      at = k
    }
  }
  return rowY(at)
}

function surfaces(h: RecordedMember): BufferGeometry[] {
  const body: Partial<RecordedMember['body']> = h.body
  if (body.under?.geometry) return [body.under.geometry]
  return (body.actor?.parts || []).map((p) => p.geometry)
}

type Visit = (x: number, y: number, z: number) => void
function each(list: BufferGeometry[], near: (x: number, y: number, z: number) => boolean, f: Visit) {
  for (const g of list) {
    const P = g.attributes.position
    if (!P) continue
    const V = P.array,
      I = g.index?.array,
      n = I ? I.length : P.count,
      stride = n > 60000 ? 6 : 3
    for (let i = 0; i + 2 < n; i += stride) {
      const a = (I ? I[i] : i) * 3,
        x = V[a],
        y = V[a + 1],
        z = V[a + 2]
      if (!near(x, y, z)) continue
      const b = (I ? I[i + 1] : i + 1) * 3,
        c = (I ? I[i + 2] : i + 2) * 3,
        ux = V[b] - x,
        uy = V[b + 1] - y,
        uz = V[b + 2] - z,
        vx = V[c] - x,
        vy = V[c + 1] - y,
        vz = V[c + 2] - z,
        e = Math.sqrt(Math.max(ux * ux + uy * uy + uz * uz, vx * vx + vy * vy + vz * vz)),
        m = clamp(Math.ceil(e / 0.012), 1, 6)
      for (let u = 0; u < m; u++)
        for (let v = 0; v < m - u; v++) {
          const s = (u + 0.33) / m,
            t = (v + 0.33) / m
          f(x + ux * s + vx * t, y + uy * s + vy * t, z + uz * s + vz * t)
        }
    }
  }
}

const KNOWN = new WeakMap<Player, Build>()

export function buildOf(h: RecordedMember): Build {
  const known = KNOWN.get(h.anim)
  if (known) return known
  const an = h.anim,
    ix = (n: string) => an.index.get(n) ?? 0,
    at = (n: string): Vec3 => an.bones[ix(n)].p,
    neck = at('Neck'),
    head = sub(at('Head'), neck),
    crown = an.index.has('HeadTop_End') ? at('HeadTop_End')[1] - neck[1] : head[1] + 0.2,
    big = (h.balls?.list[0]?.[3] ?? 0.095) / 0.095,
    skin = surfaces(h),
    front = new Array<number>(ROWS).fill(-1),
    rear = new Array<number>(ROWS).fill(1),
    half = new Array<number>(ROWS).fill(0),
    shoulder = Math.abs(at('RightArm')[2])
  each(
    skin,
    (x, y, z) => y > neck[1] + LOW - 0.06 && Math.abs(z - neck[2]) < 0.34 && Math.abs(x - neck[0]) < 0.4,
    (px, py, pz) => {
      const k = Math.floor((py - neck[1] - LOW) / STEP),
        x = px - neck[0],
        z = Math.abs(pz - neck[2])
      if (k < 0 || k >= ROWS || Math.abs(x) > 0.32) return
      if (z < 0.035) {
        front[k] = Math.max(front[k], x)
        rear[k] = Math.min(rear[k], x)
      }
      half[k] = Math.max(half[k], Math.min(z, shoulder * 1.05))
    },
  )
  const guess = (y: number) => (y < -0.05 ? 0.15 : y < head[1] * 0.6 ? 0.08 : 0.14) * big
  let last = -1
  for (let k = 0; k < ROWS; k++) {
    const y = rowY(k)
    if (front[k] < 0.02 || rear[k] > front[k] - 0.03) {
      front[k] = last >= 0 && y < crown - 0.04 ? front[last] : guess(y)
      rear[k] = last >= 0 ? Math.min(rear[last], -0.03) : -0.08 * big
    } else last = k
    if (y > head[1]) rear[k] = Math.min(rear[k], front[k] - 0.14 * big * (1 - smooth(crown - 0.08, crown + 0.02, y)))
    half[k] = clamp(half[k] || 0.08 * big, 0.04, y > head[1] ? 0.11 * big : shoulder)
  }
  const ty = throatOf(front, head[1]),
    by = head[1] + (crown - head[1]) * 0.3
  let girth = 0
  for (let k = rowAt(-0.3); k <= rowAt(-0.1); k++) girth = Math.max(girth, front[k])
  const F = at('RightForeArm'),
    W = at('RightHand'),
    fu = unit(sub(W, F)),
    fl = len(sub(W, F)),
    K = at('RightHandMiddle1'),
    hu = unit(sub(K, W)),
    hl = len(sub(K, W)),
    hn = across([0, -1, 0], hu),
    hs = cross(hu, hn),
    rings: number[][] = [[], [], []],
    pads: number[] = []
  each(
    skin,
    (x, y, z) => Math.abs(x - W[0]) < fl + 0.1 && Math.abs(y - W[1]) < fl + 0.1 && Math.abs(z - W[2]) < fl + 0.1,
    (x, y, z) => {
      const ax = x - F[0],
        ay = y - F[1],
        az = z - F[2],
        s = (ax * fu[0] + ay * fu[1] + az * fu[2]) / fl
      if (s > 0.1 && s < 1) {
        const r = Math.sqrt(Math.max(0, ax * ax + ay * ay + az * az - (s * fl) ** 2))
        if (r < 0.12) rings[s < 0.4 ? 0 : s < 0.75 ? 1 : 2].push(r)
      } else if (s >= 1) {
        const w: Vec3 = [x - W[0], y - W[1], z - W[2]],
          t = dot(w, hu) / hl,
          o = dot(w, hs),
          d = dot(w, hn)
        if (t > 0.5 && t < 0.95 && o > -0.03 && o < 0.012 && Math.abs(d) < 0.07) pads.push(d)
      }
    },
  )
  const fore: [number, number, number] = [
      clamp(rank(rings[0], 0.6, 0.044 * big), 0.03, 0.085),
      clamp(rank(rings[1], 0.6, 0.04 * big), 0.028, 0.08),
      clamp(rank(rings[2], 0.6, 0.036 * big), 0.024, 0.065),
    ],
    thick = clamp(rank(pads, 0.9, 0.024 * big), 0.016, 0.04)
  const palm = (s: string): Palm => {
    const d = sub(at(s + 'HandMiddle1'), at(s + 'Hand')),
      back = qinv(an.rig.down[ix(s + 'Hand')] ?? Q0),
      i1 = an.index.get(s + 'HandIndex1'),
      i4 = an.index.get(s + 'HandPinky1'),
      wide = i1 !== undefined && i4 !== undefined ? len(sub(an.bones[i1].p, an.bones[i4].p)) * 0.6 : 0.04
    return { frame: basis(rot(back, d), rot(back, [0, -1, 0])), long: len(d), thick, wide: clamp(wide, 0.03, 0.07) }
  }
  const made: Build = {
    neck,
    front,
    rear,
    half,
    throat: [front[rowAt(ty)], ty, 0],
    brow: [Math.max(front[rowAt(by)], front[rowAt(by - 0.02)], front[rowAt(by + 0.02)]), by, 0],
    girth,
    fore,
    palms: SIDES.map(palm),
    crown,
  }
  KNOWN.set(an, made)
  return made
}

export class Body extends Poser {
  declare m: Build
  constructor(t: Touch) {
    super(t)
    this.m = buildOf(recorded(t.h))
  }
  spot(i: number, rest: number[]): Vec3 {
    return this.on(i, add(this.m.neck, rest))
  }
}
export const draft = (h: RecordedMember, plan: TakePlan, t: number): Body => new Body(sketch(h, plan, t).t)

export const hold = (h: Palm, dir: number[], palm: number[]): Quat => qmul(basis(dir, palm), qinv(h.frame))
export const inHand = (h: Palm, q: Quat, v: number[]): Vec3 => rot(qmul(q, h.frame), v)
export const pad = (h: Palm, q: Quat, along = 0.75): Vec3 => inHand(h, q, [h.long * along, h.thick, 0])

export interface Zone {
  from: number
  to: number
  wide: number
  o: Vec3
  inv: Quat
}
export function zones(b: Body): Zone[] {
  const cut = b.m.throat[1] + 0.03,
    list: [string, number, number, number][] = [
      ['spine', LOW, -0.24, 0.3],
      ['chest', -0.24, -0.06, 0.3],
      ['neck', -0.06, cut, 0.1],
      ['head', cut, b.m.crown, 0.12],
    ]
  return list.map(([n, from, to, wide]) => {
    const i = b.j(n),
      inv = qinv(b.q[i])
    return { from, to, wide, inv, o: sub(sub(b.an.bones[i].p, b.m.neck), rot(inv, b.p[i])) }
  })
}
export function room(m: Build, z: Zone[], p: Vec3): number {
  let best = 1
  for (const { from, to, wide, o, inv } of z) {
    const r = add(o, rot(inv, p))
    if (r[1] < from - 0.1 || r[1] > to + 0.1) continue
    const k1 = rowAt(Math.min(to, r[1] + 0.09))
    for (let k = rowAt(Math.max(from, r[1] - 0.09)); k <= k1; k++) {
      const y = rowY(k)
      if (y < from || y >= to) continue
      const cx = (m.front[k] + m.rear[k]) / 2,
        rx = Math.max(0.02, (m.front[k] - m.rear[k]) / 2),
        rz = Math.min(m.half[k], wide),
        dx = r[0] - cx,
        e = Math.hypot(dx / rx, r[2] / rz),
        l = Math.hypot(dx, r[2]),
        side = e < 1e-4 ? -Math.min(rx, rz) : l - l / e,
        dy = Math.max(0, Math.abs(r[1] - y) - STEP / 2)
      best = Math.min(best, dy > 0 ? Math.hypot(Math.max(0, side), dy) : side)
    }
  }
  return best
}

export interface Frame {
  f: Vec3
  s: Vec3
}
export const frameOf = (f: Vec3): Frame => ({ f, s: [-f[2], 0, f[0]] })
export const dirIn = (w: Frame, f: number, u: number, s: number): Vec3 => [
  w.f[0] * f + w.s[0] * s,
  u,
  w.f[2] * f + w.s[2] * s,
]
export const heading = (f: Vec3): number => Math.atan2(f[2], f[0]) / RAD
export const into = (w: Frame, v: Vec3): Vec3 => rot(qy(-heading(w.f) * RAD), v)
export const faceTo = (f: Vec3, pitch = 0, roll = 0): Quat => {
  const x = unit(mad(f, UP, Math.tan(pitch))),
    y = across(UP, x)
  return qmul(spin(x, roll), qbasis(x, y, cross(x, y)))
}
