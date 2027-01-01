import type { BufferGeometry } from 'three'
import type { Quat, Vec3 } from '../math.ts'
import type { Span } from '../sim/types.ts'
import type { RecordedMember } from '../fighter/cast.ts'
import type { Player } from '../anim/mocap/player.ts'
import type { TakePlan } from './takes.ts'
import type { Stance } from './touch.ts'
import { recorded } from './scene.ts'
import { Touch, Poser, sketch, across, spin, full, soften, elbow } from './touch.ts'
import { add, sub, mad, mix3, dot, cross, len, unit, clamp, lerp, smooth, smoother } from '../math.ts'
import { rot, qmul, qinv, qbasis, nlerp, qy, RAD, Q0 } from '../math.ts'

export const BEAT = { up: 36, grab: 50, top: 84, pour: 100, back: 196, knock: 250, roar: 276, burst: 322 }

const UP: Vec3 = [0, 1, 0],
  LOW = -0.42,
  STEP = 0.015,
  ROWS = 54,
  SIDES = ['Left', 'Right']

interface Palm {
  frame: Quat
  long: number
  thick: number
  wide: number
}
interface Build {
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

const flat = (v: number[]): Vec3 => unit([v[0], 0, v[2]])
const scale = (v: number[], k: number): Vec3 => [v[0] * k, v[1] * k, v[2] * k]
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
const rowAt = (y: number) => clamp(Math.floor((y - LOW) / STEP), 0, ROWS - 1)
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

class Body extends Poser {
  declare m: Build
  constructor(t: Touch) {
    super(t)
    this.m = buildOf(recorded(t.h))
  }
  spot(i: number, rest: number[]): Vec3 {
    return this.on(i, add(this.m.neck, rest))
  }
}
const draft = (h: RecordedMember, plan: TakePlan, t: number) => new Body(sketch(h, plan, t).t)

const hold = (h: Palm, dir: number[], palm: number[]): Quat => qmul(basis(dir, palm), qinv(h.frame))
const inHand = (h: Palm, q: Quat, v: number[]): Vec3 => rot(qmul(q, h.frame), v)
const pad = (h: Palm, q: Quat, along = 0.75): Vec3 => inHand(h, q, [h.long * along, h.thick, 0])

interface Zone {
  from: number
  to: number
  wide: number
  o: Vec3
  inv: Quat
}
function zones(b: Body): Zone[] {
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
function room(m: Build, z: Zone[], p: Vec3): number {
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

interface Frame {
  f: Vec3
  s: Vec3
}
const frameOf = (f: Vec3): Frame => ({ f, s: [-f[2], 0, f[0]] })
const dirIn = (w: Frame, f: number, u: number, s: number): Vec3 => [w.f[0] * f + w.s[0] * s, u, w.f[2] * f + w.s[2] * s]
const heading = (f: Vec3) => Math.atan2(f[2], f[0]) / RAD
const into = (w: Frame, v: Vec3): Vec3 => rot(qy(-heading(w.f) * RAD), v)
const faceTo = (f: Vec3, pitch = 0, roll = 0): Quat => {
  const x = unit(mad(f, UP, Math.tan(pitch))),
    y = across(UP, x)
  return qmul(spin(x, roll), qbasis(x, y, cross(x, y)))
}

const moved = (x: Stance, d: Vec3): Stance => ({ ...x, at: add(x.at, d), toe: add(x.toe, d) })
export function heave(t: number): number {
  const u = clamp((t - BEAT.grab - 2) / (BEAT.top - BEAT.grab - 2)),
    v = 1 - (1 - u) ** 1.5,
    rise = lerp(smoother(u), v * v * (3 - 2 * v), 0.6),
    after = clamp((t - BEAT.top + 6) / 18)
  return rise - 0.08 * (0.5 - 0.5 * Math.cos(after * Math.PI))
}

interface Knock {
  draw: number
  hit: number
  back: number
}
export function knockAt(t: number): Knock {
  const d = t - BEAT.knock,
    go = clamp((d + 6) / 6),
    out = clamp((d - 1) / 15)
  return {
    draw: smooth(-32, -11, d) * (1 - smooth(-7, 0, d)),
    hit: d < 0 ? go * go : (1 - out) ** 2.2,
    back: d < 0 ? 0 : Math.exp(-d / 8) * Math.sin((d / 20) * Math.PI * 2),
  }
}
export function rock(t: number): number {
  const d = t - BEAT.knock - 1,
    e = t - (BEAT.burst - 30),
    hit = d > 0 ? 0.02 * Math.exp(-d / 9) * (0.6 + 0.4 * Math.cos(d * 0.5)) * smooth(0, 3, d) * smooth(40, 25, d) : 0,
    hum = e > 0 && t < BEAT.burst ? 0.004 * smooth(0, 30, e) * Math.sin(e * 2.3) : 0
  return hit + hum
}

interface Grip {
  at: Vec3
  q: Quat
}
interface Hold {
  w: Frame
  from: Vec3
  to: Vec3
  a: Stance[]
  pole: Vec3
}
interface Staging {
  a: TakePlan
  b: TakePlan
  fix(A: Touch, B: Touch, t: number): void
  mid: Vec3
  pivot: Vec3
}

const CHOKE: Span[] = [
    [BEAT.up, 33],
    [BEAT.grab, 42],
    [BEAT.grab + 10, 55],
    [BEAT.top, 76],
    [BEAT.pour, 84],
  ],
  CARRY: Span[] = [
    [BEAT.pour, 84],
    [150, 98],
    [BEAT.back, 106],
  ],
  HELD: Span[] = [
    [BEAT.up, 214],
    [BEAT.grab, 219],
    [BEAT.grab + 14, 228],
    [BEAT.pour, 262],
  ],
  STILL = 282,
  BURN: Span[] = [
    [BEAT.pour, 262],
    [124, 274],
    [160, STILL],
    [BEAT.back, STILL],
  ],
  JAB: Span[] = [
    [BEAT.back, 0],
    [BEAT.back + 20, 3],
    [BEAT.knock - 11, 9],
    [BEAT.knock - 6, 11],
    [BEAT.knock, 16.8],
    [BEAT.knock + 2, 17.3],
    [BEAT.knock + 14, 23],
    [BEAT.roar, 29],
  ]
const one = (t: number, take: string, keys: Span[], at: number[]): TakePlan => [[t, { take, keys, at, melt: 0 }]]
const still = (t: number, f: number): Span[] => [
  [t, f],
  [t + 400, f],
]

interface Mood {
  k: number
  lean: number
  chin: number
  sway: number
  twist: number
}
const CHAIN: [string, number][] = [
  ['root', 0.5],
  ['waist', 0.7],
  ['spine', 0.85],
  ['chest', 1],
]
function trunk(b: Body, w: Frame, o: Mood) {
  if (o.k <= 0) return
  const face = scale(w.f, -1),
    neck = b.j('neck'),
    head = b.j('head')
  for (const [n, f] of CHAIN) {
    const i = b.j(n)
    b.set(i, nlerp(b.q[i], qmul(qy(o.twist * f), faceTo(face, o.lean * f, o.sway)), 0.85 * o.k))
  }
  b.set(neck, nlerp(b.q[neck], faceTo(face, o.lean + o.chin * 0.4, o.sway * 0.5), o.k))
  b.set(head, nlerp(b.q[head], qmul(qy(o.twist * 1.5), faceTo(face, o.lean + o.chin, o.sway)), 0.92 * o.k))
}

const alive = (t: number) => 1 - smooth(116, 158, t)
function mood(t: number): Mood {
  const live = alive(t) * smooth(BEAT.grab, BEAT.grab + 20, t),
    ph = t * 0.21,
    swing = t < BEAT.pour ? -0.06 * Math.sin(clamp((t - BEAT.grab - 6) / 40) * Math.PI) : 0
  return {
    k: smooth(BEAT.grab - 8, BEAT.grab + 4, t),
    lean: 0.08 + swing + 0.02 * Math.sin(ph * 0.7) * live,
    chin: 0.3,
    sway: 0.05 * Math.sin(ph * 0.53 + 1) * live + 0.03,
    twist: 0.1 * Math.sin(ph * 0.61) * live,
  }
}

interface Push {
  rise: number
  shrug: number
  tuck: number
}
function brace(a: Body, w: Frame, t: number, o: Push) {
  const first = t < BEAT.pour,
    load = first ? smooth(BEAT.grab - 3, BEAT.grab + 8, t) * (1 - smooth(BEAT.grab + 9, BEAT.top - 4, t)) : 0,
    up = first ? heave(t) : 1,
    dip = 0.03 * load + (0.012 - o.rise) * up + (first ? 0 : 0.005 * Math.sin((t - BEAT.pour) * 0.12)),
    lean = (first ? -0.08 * smooth(BEAT.up, BEAT.grab, t) * (1 - smooth(BEAT.grab + 6, BEAT.top, t)) : 0) + 0.05 * up,
    shrug = o.shrug * up
  a.t.shift(dirIn(w, -0.015 * load, -dip, 0))
  a.turn(a.j('waist'), spin(w.s, lean * 0.5))
  a.turn(a.j('spine'), spin(w.s, lean * 0.5))
  const c = a.j('collarR'),
    s = a.j('armR')
  if (shrug > 0) a.aim(c, s, add(unit(sub(a.p[s], a.p[c])), dirIn(w, 0.3 * shrug, shrug, 0)))
}

function dangle(b: Body, w: Frame, t: number, tuck: number, free = 1, st: Stance[] | null = null, heel = 0) {
  const live = alive(t),
    face = scale(w.f, -1)
  for (const s of [0, 1]) {
    const l = b.legs[s],
      L = full(l),
      out = s ? -1 : 1,
      kick = Math.sin(t * 0.22 + s * Math.PI) * live,
      hip = b.p[l.a],
      pull = (0.5 - 0.5 * kick) * live,
      fwd = 0.1 + 0.08 * kick + (s ? 0.04 : 0) + tuck * 0.6,
      drop = 0.89 - 0.1 * pull - (s ? 0.05 : 0) - tuck / L,
      hang = add(hip, dirIn(w, fwd * L, -drop * L, out * (0.04 + 0.07 * pull) * L)),
      pole = dirIn(w, -1, 0.1, out * (0.35 + 0.3 * pull)),
      point = qmul(spin(cross(UP, face), 0.75 + 0.15 * kick), faceTo(unit(mad(face, w.s, out * 0.2)))),
      toe = b.an.feet.legs[s].toe
    if (!st) {
      b.reach(l, hang, pole, point, 0, 0.06)
      b.set(toe, point)
      continue
    }
    const x = st[s],
      f0 = flat(sub(x.toe, x.at)),
      r = spin(cross(UP, f0), heel),
      ground = add(x.toe, rot(r, sub(x.at, x.toe))),
      d = sub(ground, hip),
      held = mad(hip, unit(d), soften(len(d), L * 0.995, 0.02)),
      k = Math.max(free, smooth(0, 0.25, len(d) - L * 0.97)),
      h = smooth(0.15, 1, k),
      pl = mix3(unit(x.knee), pole, h),
      to = mix3(held, hang, h)
    to[1] = lerp(held[1], Math.max(hang[1], held[1]), k) + Math.sin(k * Math.PI) * 0.05
    b.reach(l, to, pl, nlerp(qmul(r, x.q), point, h), 0, 0.06 * h)
    b.set(toe, nlerp(x.tq, point, h))
    const low = b.sole(s)
    if (low < 0) b.reach(l, add(b.p[l.c], [0, -low, 0]), pl)
  }
}

function palmRoom(m: Build, z: Zone[], h: Palm, at: Vec3, q: Quat, a: Build, away: Vec3): number {
  const c = qmul(q, h.frame)
  let least = Math.min(room(m, z, at) - a.fore[2], room(m, z, mad(at, away, 0.1)) - a.fore[1]) + 0.015
  for (const u of [0.5, 0.75, 1])
    for (const v of [-0.5, 0, 0.5])
      least = Math.min(least, room(m, z, add(at, rot(c, [h.long * u, 0, h.wide * v]))) - h.thick)
  return least
}

function fit(b: Body, w: Frame, a: Build): Grip {
  const h = a.palms[1],
    away = unit(dirIn(w, -0.8, -1, 0.2)),
    z = zones(b),
    m = b.m,
    neck = b.j('neck'),
    k = rowAt(m.throat[1]),
    depth = Math.min(0.16, m.front[k] - m.rear[k]),
    bulk = clamp((h.wide - 0.04) / 0.025) * clamp((0.15 - depth) / 0.04 + 0.5),
    core = b.spot(neck, [m.throat[0] - depth / 2, m.throat[1] - 0.015 * bulk, 0]),
    round = 0.4 + 0.2 * bulk,
    n = unit(dirIn(w, -Math.cos(round), 0, Math.sin(round))),
    spot = mad(core, n, depth / 2),
    tangent = unit(cross(scale(n, -1), UP))
  let best = Infinity,
    out: Grip = { at: spot, q: Q0 }
  for (const rise of [0.2, 0.4, 0.6])
    for (const tilt of [0.1, 0.3, 0.5, 0.7, 0.9]) {
      const along = add(scale(tangent, Math.cos(rise)), scale(UP, Math.sin(rise))),
        q = hold(h, unit(mad(along, n, -tilt)), mad(scale(n, -1), along, -tilt)),
        base = sub(spot, pad(h, q, 0.8 + 0.1 * bulk))
      let lo = -0.04,
        hi = 0.14
      for (let i = 0; i < 10; i++) {
        const x = (lo + hi) / 2
        if (palmRoom(m, z, h, mad(base, n, x), q, a, away) < -0.01) lo = x
        else hi = x
      }
      const cost = hi + 0.02 * Math.abs(rise - 0.4) + 0.02 * tilt
      if (cost < best) {
        best = cost
        out = { at: mad(base, n, hi), q }
      }
    }
  const inv = qinv(b.q[neck])
  return { at: rot(inv, sub(out.at, b.p[neck])), q: qmul(inv, out.q) }
}
const FITTED = new WeakMap<Build, WeakMap<Build, Grip>>()
function fitted(b: Body, w: Frame, a: Build): Grip {
  const known = FITTED.get(a) ?? new WeakMap<Build, Grip>(),
    g = known.get(b.m) ?? fit(b, w, a)
  FITTED.set(a, known.set(b.m, g))
  return g
}
const gripOn = (b: Body, g: Grip): Grip => {
  const n = b.j('neck')
  return { at: add(b.p[n], rot(b.q[n], g.at)), q: qmul(b.q[n], g.q) }
}
function foreRoom(b: Body, z: Zone[], a: Build, e: Vec3, w: Vec3): number {
  let least = 1
  for (let i = 0; i <= 6; i++) {
    const u = i / 6
    least = Math.min(least, room(b.m, z, mix3(e, w, u)) - a.fore[u < 0.4 ? 0 : u < 0.75 ? 1 : 2])
  }
  return least
}

function flung(b: Body, w: Frame, s: number): Grip {
  const l = b.arms[s],
    h = b.m.palms[s],
    out = s ? -1 : 1,
    L = full(l)
  return s
    ? {
        at: add(b.p[l.a], dirIn(w, -0.45 * L, -0.3 * L, out * 0.4 * L)),
        q: hold(h, dirIn(w, -0.6, 0.7, out * 0.3), dirIn(w, -0.6, -0.5, -out * 0.4)),
      }
    : {
        at: add(b.p[l.a], dirIn(w, -0.35 * L, -0.6 * L, out * 0.45 * L)),
        q: hold(h, dirIn(w, -0.6, -0.6, out * 0.4), dirIn(w, -0.6, 0.6, -out * 0.4)),
      }
}
const wing = (w: Frame, s: number): Vec3 => dirIn(w, 0.1, -0.8, s ? -1 : 1)

function clutch(b: Body, a: Body, w: Frame, k: number, loose: number) {
  const arm = a.arms[1],
    e = a.p[arm.b],
    c = a.p[arm.c],
    u = unit(sub(c, e)),
    side = across(w.s, u),
    over = unit(cross(side, u))
  for (const s of [0, 1]) {
    const l = b.arms[s],
      h = b.m.palms[s],
      out = s ? -1 : 1,
      along = s ? 0.52 : 0.8,
      r = lerp(a.m.fore[1], a.m.fore[2], smooth(0.6, 1, along)) + 0.004,
      n = unit(mad(scale(side, out), over, s ? -0.45 : -0.2)),
      q = hold(h, unit(mad(across(over, n), u, 0.3)), scale(n, -1)),
      to = sub(mad(mix3(e, c, along), n, r), pad(h, q)),
      end = flung(b, w, s),
      arc = scale(dirIn(w, -0.04, -0.08, out * 0.16), Math.sin(loose * Math.PI))
    b.blend(l.a, k, () => {
      b.reach(l, add(mix3(to, end.at, loose), arc), wing(w, s), nlerp(q, end.q, loose), 0.5, 0.05)
      b.curl(s, lerp(0.55, 0.4, loose))
    })
  }
}

const TURN = 30,
  OPEN = 10,
  ASIDE = -0.14,
  POLES = [-1.2, -0.8, -0.4, 0, 0.4, 0.8, 1.2, 1.6]

function spread(sh: Vec3, w: Frame, off: Vec3, y: number, side: number, want: number): Vec3 {
  const dy = y + off[1] - sh[1],
    ds = side + dot(off, w.s) - dot(sh, w.s),
    d = Math.sqrt(Math.max(0.06, want * want - dy * dy - ds * ds)) - dot(off, w.f)
  return mad(mad([0, y, 0], w.f, dot(sh, w.f) + d), w.s, side)
}

function swingOf(a: Body, to: Vec3, pole: Vec3): number {
  const l = a.arms[1],
    sh = a.p[l.a],
    u = unit(sub(to, sh)),
    own = across(sub(a.p[l.b], mix3(sh, a.p[l.c], 0.5)), u),
    want = across(pole, u)
  return Math.atan2(dot(cross(own, want), u), dot(own, want))
}

type Ball = [at: Vec3, r: number]
function bulk(b: Body): Ball[] {
  const g = b.m.girth,
    list: Ball[] = [
      [b.p[b.j('chest')], g],
      [b.p[b.j('spine')], g],
      [b.p[b.j('root')], g * 0.9],
    ]
  for (const l of b.legs)
    list.push(
      [mix3(b.p[l.a], b.p[l.b], 0.5), 0.1],
      [b.p[l.b], 0.08],
      [mix3(b.p[l.b], b.p[l.c], 0.5), 0.07],
      [b.p[l.c], 0.08],
    )
  return list
}
function gapOf(a: Body, b: Body, w: Frame): number {
  let least = 1
  const theirs = bulk(b)
  for (const [p, r] of bulk(a))
    for (const [q, o] of theirs) {
      const d = sub(q, p),
        R = r + o,
        s = d[1] * d[1] + dot(d, w.s) ** 2
      if (s < R * R) least = Math.min(least, dot(d, w.f) - Math.sqrt(R * R - s))
    }
  return least
}

export function staging(A: RecordedMember, B: RecordedMember, stream: Vec3, mark: number): Staging {
  const ma = buildOf(A),
    mb = buildOf(B),
    rig = new Body(new Touch(A, 0, 1, 1)),
    arm = rig.arms[1],
    long = full(arm),
    hand = ma.palms[1],
    neckB = B.anim.rig.ix.get('neck') ?? 0,
    throat = (b: Body) => b.spot(neckB, mb.throat),
    w0 = frameOf([1, 0, 0]),
    w1 = frameOf([0, 0, -1])

  const hung = (w: Frame, t: number, pic: number) => {
    const b = draft(B, one(0, 'v_strangle', still(0, pic), [0, 0, heading(w.f) + 180]), 0)
    trunk(b, w, mood(t))
    return b
  }
  const probe = hung(w0, 180, STILL),
    grip = fitted(probe, w0, ma),
    off0 = sub(gripOn(probe, grip).at, throat(probe)),
    crown = into(w1, sub(probe.spot(probe.j('head'), [mb.brow[0] - 0.09, mb.crown, 0]), throat(probe)))
  dangle(probe, w0, 180, 0)
  const hang = throat(probe)[1] - Math.min(probe.sole(0), probe.sole(1))

  const push: Push = { rise: 0, shrug: 0.3, tuck: 0 }
  const posed = (plan: TakePlan, w: Frame, t: number, st: Stance[]) => {
    const a = draft(A, plan, t)
    brace(a, w, t, push)
    a.stand(st)
    return a
  }
  const aPlan = one(BEAT.up, 'a_choke', CHOKE, [0, 0, OPEN]),
    bPlan = (at: number[]) => one(BEAT.up, 'v_strangle', HELD, at),
    feetA = draft(A, aPlan, BEAT.up).stance(),
    highest = (a: Body) => a.p[arm.a][1] + long * 0.68 - off0[1],
    short = hang + 0.4 - highest(posed(aPlan, w0, BEAT.top, feetA))
  if (short > 0) {
    push.rise = Math.min(0.07, short * 0.5)
    push.shrug = 0.3 + Math.min(0.35, short * 2)
    push.tuck = clamp(short * 0.6, 0, 0.12)
  }

  const place = (a: Body, w: Frame, t: number, pic: number, y: number, want: number): Vec3 => {
    const b = hung(w, t, pic),
      sh = a.p[arm.a],
      off = sub(gripOn(b, grip).at, throat(b)),
      top = Math.min(y, highest(a)),
      p = spread(sh, w, off, top, dot(sh, w.s) + ASIDE, want * long)
    b.t.shift(sub(p, throat(b)))
    let need = 0
    for (const dt of [0, 7, 14, 21]) {
      dangle(b, w, t + dt, push.tuck)
      need = Math.max(need, 0.04 - gapOf(a, b, w))
    }
    const q = mad(p, w.f, need),
      d = sub(add(q, off), sh),
      most = long * 0.95
    return len(d) > most ? sub(mad(sh, unit(d), most), off) : q
  }

  const g0 = posed(aPlan, w0, BEAT.grab, feetA),
    g1 = posed(aPlan, w0, BEAT.top, feetA),
    st0 = draft(B, bPlan([0, 0, 180]), BEAT.grab),
    raw0 = draft(B, bPlan([0, 0, 180]), BEAT.up),
    feet0 = raw0.stance(),
    r0 = throat(raw0)
  trunk(st0, w0, mood(BEAT.grab))
  st0.lower(feet0, 0.97)
  const t0 = throat(st0),
    to = place(g1, w0, BEAT.top - 10, 250, Math.max(t0[1] + 0.42, hang + 0.44), 0.9),
    off = sub(gripOn(st0, grip).at, t0)
  let from = spread(g0.p[arm.a], w0, off, t0[1], to[2], long * 0.86)
  for (const t of [BEAT.grab + 4, BEAT.grab + 8]) {
    const g = posed(aPlan, w0, t, feetA),
      d = sub(add(from, off), g.p[arm.a])
    if (len(d) > long * 0.93) from = [from[0] - (len(d) - long * 0.93) * 1.2, from[1], from[2]]
  }
  const shiftB: Vec3 = [from[0] - t0[0], 0, from[2] - t0[2]],
    feetB = feet0.map((x) => moved(x, shiftB)),
    start: Vec3 = [r0[0] + shiftB[0], r0[1] - 0.01, r0[2] + shiftB[2]]
  const lift: Hold = { w: w0, from, to, a: feetA, pole: UP }

  const cPlan = (at: number[]) => one(BEAT.pour, 'a_choke', CARRY, at),
    c00 = cPlan([0, 0, heading(w1.f) + TURN]),
    c0 = posed(c00, w1, 130, draft(A, c00, BEAT.pour).stance()),
    rel = place(c0, w1, 104, 270, Math.min(Math.max(to[1], hang + 0.45), 1.9), 0.92),
    goal: Vec3 = [stream[0] - crown[0], rel[1], stream[2] - crown[2]],
    cAt = [goal[0] - rel[0], goal[2] - rel[2], heading(w1.f) + TURN],
    carry: Hold = { w: w1, from: goal, to: goal, a: draft(A, cPlan(cAt), BEAT.pour).stance(), pole: UP }

  const path = (hd: Hold, t: number): Vec3 => {
    const first = t < BEAT.pour,
      up = first ? heave(t) : 1,
      jolt = first ? 0.012 * Math.sin(clamp((t - BEAT.grab) / 16) * Math.PI) ** 2 : 0,
      live = alive(t) * (first ? smooth(BEAT.grab + 6, BEAT.top, t) : 1),
      at = first && t < BEAT.grab + 4 ? mix3(start, hd.from, smooth(BEAT.grab - 8, BEAT.grab + 4, t)) : hd.from
    return add(
      mix3(at, hd.to, up),
      dirIn(
        hd.w,
        jolt + 0.06 * Math.sin(clamp(up) * Math.PI) + 0.008 * Math.sin(t * 0.17) * live,
        0.006 * Math.sin(t * 0.23) * live,
        0,
      ),
    )
  }
  const seat = (a: Body, b: Body, hd: Hold, t: number): Grip => {
    trunk(b, hd.w, mood(t))
    b.t.shift(sub(path(hd, t), throat(b)))
    const g = gripOn(b, grip),
      far = sub(g.at, a.p[arm.a]),
      over =
        (len(far) - soften(len(far), long * 0.985, 0.03)) * (t < BEAT.pour ? smooth(BEAT.grab, BEAT.grab + 14, t) : 1)
    if (over <= 0) return g
    b.t.shift(scale(unit(far), -over))
    return gripOn(b, grip)
  }

  const choose = (hd: Hold, plan: TakePlan, times: [number, number][]) => {
    const cases = times.map(([t, pic]) => {
      const a = posed(plan, hd.w, t, hd.a),
        b = draft(B, one(0, 'v_strangle', still(0, pic), [0, 0, heading(hd.w.f) + 180]), 0),
        g = seat(a, b, hd, t)
      return { a, b, g, z: zones(b) }
    })
    const last = cases[cases.length - 1],
      u = unit(sub(last.g.at, last.a.p[arm.a])),
      down = across(dirIn(hd.w, -1, -1, 0), u),
      out = cross(u, down),
      right = dot(out, hd.w.s) < 0 ? scale(out, -1) : out
    let best = -Infinity
    for (const r of POLES) {
      const pole = add(scale(down, Math.cos(r)), scale(right, Math.sin(r)))
      let score = -Math.abs(r - 0.5) * 0.15,
        worst = 1
      for (const { a, b, g, z } of cases) {
        const [e, c] = elbow(a.p[arm.a], g.at, arm, pole)
        worst = Math.min(worst, foreRoom(b, z, ma, e, c))
        score += 0.1 * dot(unit(sub(c, e)), inHand(hand, g.q, [1, 0, 0]))
      }
      score += Math.min(0.02, worst) * 40
      if (hd === lift) {
        const turn = Math.abs(swingOf(g0, add(from, off), pole))
        score -= 0.15 * turn + 3 * smooth(1.8, 2.6, turn)
      }
      if (score > best) {
        best = score
        hd.pole = pole
      }
    }
  }
  choose(lift, aPlan, [
    [BEAT.grab + 4, 222],
    [BEAT.grab + 16, 232],
    [BEAT.grab + 24, 240],
    [BEAT.top, 250],
  ])
  choose(carry, cPlan(cAt), [
    [110, 268],
    [170, STILL],
  ])

  function carryOn(a: Body, b: Body, hd: Hold, t: number) {
    const w = hd.w,
      first = t < BEAT.pour
    brace(a, w, t, push)
    a.stand(hd.a)
    const g = seat(a, b, hd, t)
    if (first)
      dangle(
        b,
        w,
        t,
        push.tuck,
        smooth(BEAT.grab + 6, BEAT.grab + 32, t),
        feetB,
        0.6 * smooth(BEAT.grab, BEAT.grab + 14, t),
      )
    else dangle(b, w, t, push.tuck + 0.06)
    const k = first ? smooth(BEAT.up, BEAT.grab, t) : 1
    a.glide(arm, g.at, hd.pole, g.q, k, dirIn(w, -0.08, -0.04, 0))
    a.curl(1, lerp(0.2, 0.6, smooth(BEAT.grab - 4, BEAT.grab + 5, t)), k)
    clutch(b, a, w, first ? smooth(BEAT.grab - 2, BEAT.grab + 16, t) : 1, smooth(122, 152, t))
    a.t.look(b.p[b.j('head')], 0.7, 45)
  }

  const sPlan = one(BEAT.back, 'v_strangle', still(BEAT.back, STILL), [0, 0, 180]),
    cast = draft(B, sPlan, BEAT.back),
    castMood: Mood = { k: 1, lean: -0.06, chin: 0.1, sway: 0.05, twist: -0.1 }
  trunk(cast, w0, castMood)
  const castFeet: Stance[] = [0, 1].map((s) => {
      const l = cast.legs[s],
        hip = cast.p[l.a],
        out = s ? -1 : 1,
        face = unit(dirIn(w0, -1, 0, out * 0.3)),
        q = faceTo(face),
        leg = B.anim.feet.legs[s],
        rest = B.anim.bones[leg.foot].p,
        at: Vec3 = [hip[0] + (s ? 0.2 : -0.14) * full(l), rest[1], hip[2] + out * 0.08 * full(l)]
      return { at, q, tq: q, toe: add(at, rot(q, sub(B.anim.bones[leg.toe].p, rest))), knee: face }
    }),
    high = cast.spot(cast.j('head'), mb.brow)[1],
    crouch = clamp((high - (A.anim.tall + 0.62)) * 0.6, 0.02, 0.14)
  cast.t.shift([0, 0.3, 0])
  cast.lower(castFeet, 0.97)
  const rootY = cast.p[0][1] - crouch
  function statue(b: Body, move: Vec3) {
    trunk(b, w0, castMood)
    b.t.shift([move[0], rootY - b.p[0][1], move[2]])
    b.stand(castFeet.map((x) => moved(x, move)))
    for (const s of [0, 1]) {
      const e = flung(b, w0, s)
      b.reach(b.arms[s], e.at, wing(w0, s), e.q, 0.5)
      b.curl(s, 0.4)
    }
  }
  const cast2 = draft(B, sPlan, BEAT.back)
  statue(cast2, [0, 0, 0])
  const spot0 = cast2.spot(cast2.j('head'), mb.brow),
    move: Vec3 = [mark - spot0[0], 0, -spot0[2]],
    spot = add(spot0, move),
    base = add(mix3(castFeet[0].at, castFeet[1].at, 0.5), move)

  const fist = ma.palms[0],
    left = rig.arms[0],
    jPlan = (at: number[]) => one(BEAT.back, 'jab', JAB, at)
  const wind = (a: Body, t: number) => {
    const n = knockAt(t),
      breathe = 0.005 * Math.sin((t - BEAT.back) * 0.16)
    a.t.shift([-0.05 * n.draw + 0.02 * n.hit - 0.025 * n.back, 0.08 - 0.03 * n.draw + breathe, 0])
    a.turn(a.j('waist'), spin([0, 0, 1], 0.28 + 0.1 * n.draw - 0.04 * n.hit + 0.05 * n.back))
    a.turn(a.j('spine'), qy(0.18 * n.draw))
  }
  const j00 = jPlan([0, 0, 0]),
    j0 = draft(A, j00, BEAT.knock)
  wind(j0, BEAT.knock)
  j0.stand(draft(A, j00, BEAT.back).stance())
  const inv = qinv(qmul(j0.q[left.c], fist.frame))
  let knuckle = fist.long
  for (const i of j0.t.kids[left.c].filter((i) => A.anim.bones[i].name.startsWith('LeftHand')))
    knuckle = Math.max(knuckle, rot(inv, sub(j0.p[i], j0.p[left.c]))[0])
  const sh0 = j0.p[left.a],
    line = unit([1, clamp((spot[1] - sh0[1]) / 0.55, -0.5, 0.7), 0]),
    fq = hold(fist, line, [0, -1, 0.4]),
    tip = inHand(fist, fq, [knuckle + 0.018, fist.thick * 0.3, 0]),
    wrist = sub(spot, tip),
    dy = wrist[1] - sh0[1],
    dx = Math.sqrt(Math.max(0.05, (full(left) * 0.95) ** 2 - dy * dy)),
    jAt = [wrist[0] - dx - sh0[0], wrist[2] - sh0[2] - 0.02, 0],
    jFeet = draft(A, jPlan(jAt), BEAT.back).stance(),
    rest = mad(add(wrist, [0, -0.12, -0.06]), line, -0.62 * full(left))

  function knock(a: Body, t: number) {
    const n = knockAt(t),
      d = t - BEAT.knock
    wind(a, t)
    a.stand(jFeet)
    const k = smooth(-48, -24, d) * (1 - smooth(15, 26, d))
    if (k > 0) {
      const now = a.p[left.c],
        guard = add(mix3(now, rest, 0.6), [-0.08 * n.draw - 0.04 * n.back, 0.03 * n.draw, -0.03 * n.draw]),
        own = unit(sub(a.p[left.b], mix3(a.p[left.a], now, 0.5)))
      a.glide(
        left,
        mix3(guard, wrist, n.hit),
        mix3(own, [0, -1, -0.7], 0.6),
        nlerp(a.q[left.c], fq, Math.max(n.hit, 0.5)),
        k,
      )
    }
    a.t.look(spot, 0.85, 60)
  }

  return {
    a: [...aPlan, ...cPlan(cAt), ...jPlan(jAt)],
    b: [...bPlan([shiftB[0], shiftB[2], 180]), ...one(BEAT.pour, 'v_strangle', BURN, [goal[0], goal[2], 90]), ...sPlan],
    mid: [(to[0] + g1.p[0][0]) / 2 + 0.05, to[1], to[2] * 0.6],
    pivot: [base[0], 0, base[2]],
    fix(ta, tb, t) {
      if (t < BEAT.up) return
      const a = new Body(ta),
        b = new Body(tb)
      if (t < BEAT.pour) carryOn(a, b, lift, t)
      else if (t < BEAT.back) carryOn(a, b, carry, t)
      else {
        statue(b, move)
        if (t < BEAT.roar) knock(a, t)
      }
    },
  }
}
