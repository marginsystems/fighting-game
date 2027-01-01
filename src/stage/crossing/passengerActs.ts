import { Vector3 } from 'three'
import { clamp, lerp, smooth } from '../../math.ts'
import { FACES } from './passengerRig.ts'
import type { Face } from './passengerRig.ts'
import type { Act, Reaction } from './seating.ts'

export function hash(n: number, seed: number): number {
  let h = Math.imul((n | 0) ^ Math.imul(seed | 0, 0x9e3779b1), 0x85ebca6b)
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

export function drift(t: number, seed: number): number {
  const i = Math.floor(t),
    f = t - i,
    e = f * f * (3 - 2 * f)
  return lerp(hash(i, seed), hash(i + 1, seed), e) * 2 - 1
}

export function steps(t: number, seed: number, move: number): number {
  const i = Math.floor(t),
    f = smooth(0, move, t - i)
  return lerp(hash(i - 1, seed), hash(i, seed), f) * 2 - 1
}

export function pulse(t: number, rise: number, hold: number, fall: number): number {
  return t <= 0 ? 0 : smooth(0, rise, t) * (1 - smooth(rise + hold, rise + hold + fall, t))
}

export interface Hand {
  at: Vector3
  point: Vector3
  palm: Vector3
  pole: Vector3
  elbow: Vector3
  prop: number
  hold: number
  tie: number
  curl: number[]
  spread: number
  thumb: number
}

export interface Body {
  lean: number
  twist: number
  tilt: number
  shrug: number
  nod: number
  cock: number
  shake: number
  follow: number
  gaze: Vector3
  hands: [Hand, Hand]
  face: number[]
}

export interface Stage {
  t: number
  beat: number
  seed: number
  held: boolean
  near: number
  out: number
  table: number
  rise: number
  front: number
  wide: number
  other: Vector3
  outside: Vector3
  fight: Vector3
  onTable: (along: number, deep: number, up: number, out: Vector3) => Vector3
}

const hand = (): Hand => ({
  at: new Vector3(),
  point: new Vector3(0, 0, 1),
  palm: new Vector3(0, -1, 0),
  pole: new Vector3(0, -1, 0),
  elbow: new Vector3(),
  prop: 0,
  hold: 0,
  tie: 0,
  curl: [0.3, 0.35, 0.4, 0.45],
  spread: 0.04,
  thumb: 0.3,
})

export function body(): Body {
  return {
    lean: 0,
    twist: 0,
    tilt: 0,
    shrug: 0,
    nod: 0,
    cock: 0,
    shake: 0,
    follow: 0.75,
    gaze: new Vector3(0, 0.7, 2),
    hands: [hand(), hand()],
    face: FACES.map(() => 0),
  }
}

const FACE = Object.fromEntries(FACES.map((f, i) => [f, i])) as Record<Face, number>
export function express(b: Body, f: Face, w: number): void {
  b.face[FACE[f]] = Math.max(b.face[FACE[f]], w)
}
export const shown = (b: Body, f: Face): number => b.face[FACE[f]]

function clear(b: Body): void {
  b.lean = b.twist = b.tilt = b.shrug = b.nod = b.cock = b.shake = 0
  b.follow = 0.75
  b.face.fill(0)
}

type V = readonly [number, number, number]
const sideOf = (i: number) => (i ? -1 : 1)
const put = (o: Vector3, s: number, [x, y, z]: V) => o.set(x * s, y, z)

const CASCADE = [0, 0.6, 1.8, 2.6]
function curls(h: Hand, c: number, cascade = 0.07, spread = 0.05, thumb = 0.35) {
  for (let i = 0; i < 4; i++) h.curl[i] = c + cascade * CASCADE[i] * (1 - c * 0.7)
  h.spread = spread
  h.thumb = thumb
}

function free(h: Hand, s: number, at: V, point: V, palm: V, pole: V, hold = 1) {
  put(h.at, s, at)
  put(h.point, s, point).normalize()
  put(h.palm, s, palm).normalize()
  put(h.pole, s, pole).normalize()
  h.elbow.copy(h.at).addScaledVector(h.pole, 0.25)
  h.prop = 0
  h.hold = hold
  h.tie = 0
}

function propped(h: Hand, s: number, elbow: V, at: V, point: V, palm: V, hold = 0) {
  put(h.elbow, s, elbow)
  put(h.at, s, at)
  put(h.point, s, point).normalize()
  put(h.palm, s, palm).normalize()
  h.pole.set(0.5 * s, -1, 0).normalize()
  h.prop = 1
  h.hold = hold
  h.tie = 0
}

function lap(st: Stage, b: Body, i: number, along = 0.24) {
  const h = b.hands[i],
    s = sideOf(i)
  free(h, s, [0.13, 0.125, along], [-0.35, -0.12, 1], [-0.25, -1, 0], [0.45, -0.3, -1], 0)
  curls(h, 0.22, 0.06, 0.02, 0.3)
  h.curl[0] += 0.04 * drift(st.t * 0.7, st.seed + i)
}

function rest(st: Stage, b: Body, i: number, inward = 0.12, lift = 0) {
  const h = b.hands[i],
    s = sideOf(i)
  propped(h, s, [0, 0, 0], [0, 0, 0], [0, 0, 1], [0, -1, 0])
  st.onTable(0.02, 0.05, 0.045, h.elbow)
  st.onTable(0.27, 0.06 - inward * 0.3, 0.05 + lift, h.at)
  h.point
    .subVectors(h.at, h.elbow)
    .setY(0.012 + lift * 0.8)
    .normalize()
  h.palm.set(-h.point.z * s * 0.15, -1, h.point.x * s * 0.15).normalize()
  curls(h, 0.1 + 0.03 * drift(st.t * 0.5, st.seed + 9 + i), 0.04, 0.015, 0.15)
}

function clasp(st: Stage, b: Body, i: number) {
  const h = b.hands[i],
    s = sideOf(i)
  free(h, s, [0, 0, 0], [0, 0, 1], [0, -1, 0], [0.8, -0.6, -0.3], 0)
  st.onTable(0.3, -0.16, 0.05, h.at)
  st.onTable(0.42, 0.0, 0.05, h.point).sub(h.at).normalize()
  curls(h, 0.14, 0.05, 0.015, 0.15)
}

function underChin(st: Stage, b: Body, i: number) {
  const h = b.hands[i],
    s = sideOf(i)
  propped(h, s, [0, 0, 0], [0.02, -0.075, 0.035], [-0.15, 1, -0.3], [-0.35, 0.35, -1], 2)
  st.onTable(0.16, 0.03, 0.045, h.elbow)
  curls(h, 0.6, 0.05, 0.01, 0.45)
  h.curl[0] = 0.5
}

function gesture(st: Stage, b: Body, i: number, energy: number, up = 0.5) {
  const h = b.hands[i],
    s = sideOf(i)
  const k = st.seed + 31 * i
  const t = st.t * 1.35
  const gx = steps(t, k, 0.55) * 0.05 * energy,
    gy = steps(t, k + 1, 0.5) * 0.045 * energy,
    gz = steps(t, k + 2, 0.55) * 0.05 * energy
  const beat = Math.sin(st.t * 7.3 + k) * 0.01 * energy * (0.5 + 0.5 * drift(st.t * 0.8, k + 3))
  const open = clamp(up + 0.3 * steps(t * 0.7, k + 4, 0.6))
  const at: V = [0.15 + gx, st.rise - 0.2 + gy + beat + 0.05 * energy, st.front + 0.14 + gz]
  const point: V = [-0.05 + gx * 2.5, 0.3 + 0.3 * energy + beat * 6, 1]
  const palm: V = [-1 + open * 0.5, -0.5 + open * 1.3, 0.15]
  free(h, s, at, point, palm, [0.45, -1, -0.3])
  curls(h, 0.34 - 0.12 * energy, 0.07, 0.015 + 0.02 * energy, 0.3)
}

function folded(st: Stage, b: Body) {
  const y = st.rise - 0.22 + 0.004 * drift(st.t * 0.4, st.seed)
  for (const i of [0, 1]) {
    const h = b.hands[i],
      s = sideOf(i)
    const outer = i !== st.near
    free(h, s, [-0.1, y, st.front + 0.08], [-1, 0.15, -0.3], [0, 0, -1], [0.3, -1, 0.3])
    h.tie = outer ? 2 : 1
    if (outer) curls(h, 0.36, 0.05, 0.01, 0.5)
    else curls(h, 0.45, 0.04, 0.01, 0.5)
  }
}

function speech(st: Stage, b: Body, on: number, rate = 1) {
  const t = st.t * 5.2 * rate
  const i = Math.floor(t),
    f = t - i
  const syl = Math.sin(Math.PI * f) ** 1.5 * (0.35 + 0.65 * hash(i, st.seed + 77))
  const phrase = smooth(-0.55, -0.2, drift(st.t * 0.9, st.seed + 78))
  const kind = hash(i, st.seed + 79)
  express(b, 'jaw', on * phrase * syl * (kind < 0.7 ? 0.4 : 0.18))
  express(b, 'round', on * phrase * syl * (kind > 0.65 ? 0.45 : 0))
  express(b, 'alarm', on * 0.22 * smooth(0.3, 0.8, drift(st.t * 0.6, st.seed + 80)))
  b.nod += on * phrase * 0.035 * drift(st.t * 2.2, st.seed + 81)
}

function floor(st: Stage, mine: boolean) {
  const c = (st.beat / 7) % 1
  const first = smooth(0, 0.08, c) * (1 - smooth(0.52, 0.6, c))
  return mine ? first : 1 - first
}

function glance(st: Stage, b: Body, rate: number, share: number) {
  const t = st.t * rate + hash(3, st.seed) * 10
  const i = Math.floor(t)
  const first = Math.floor(3.2 * rate + hash(3, st.seed) * 10)
  const away = (n: number) => (hash(n, st.seed + 5) < share && !(st.held && n <= first + 1) ? 1 : 0)
  const w = lerp(away(i - 1), away(i), smooth(0, 0.12, t - i))
  b.gaze.lerp(st.outside, w)
  return w
}

function nods(st: Stage, b: Body, amount: number) {
  const t = st.t / 3.1 + hash(8, st.seed) * 5
  const i = Math.floor(t),
    f = (t - i) * 3.1
  if (hash(i, st.seed + 12) < 0.6)
    b.nod += amount * pulse(f, 0.3, 0.7, 0.4) * (0.5 + 0.5 * Math.sin(f * 11 - 1.5)) * 0.09
}

function listen(st: Stage, b: Body) {
  b.gaze.copy(st.other)
  glance(st, b, 0.28, 0.18)
  nods(st, b, 1)
  b.cock += 0.06 * drift(st.t * 0.25, st.seed + 2)
}

export function perform(act: Act, st: Stage, b: Body, lead: boolean): void {
  const n = st.near,
    f = 1 - n,
    sn = sideOf(n),
    sf = sideOf(f)
  const slow = drift(st.t * 0.18, st.seed + 1)
  clear(b)
  b.lean = 0.1 + 0.025 * slow
  b.tilt = 0.02 * drift(st.t * 0.13, st.seed + 3)
  b.gaze.copy(st.other)
  switch (act) {
    case 'talk': {
      const on = floor(st, lead)
      b.lean = 0.17 + 0.05 * on + 0.02 * slow
      b.twist = 0.05 * slow
      rest(st, b, n, 0.1)
      gesture(st, b, f, 0.25 + 0.75 * on, 0.7)
      glance(st, b, 0.33, 0.2)
      b.follow = 0.5
      b.twist = 0.12 * sn
      speech(st, b, on)
      nods(st, b, 1 - on)
      express(b, 'smile', 0.3 + 0.25 * drift(st.t * 0.3, st.seed + 4))
      b.cock = 0.05 * sn * slow
      break
    }
    case 'fold': {
      folded(st, b)
      b.lean = -0.04 + 0.02 * slow
      b.tilt = -0.03 * sn
      listen(st, b)
      b.follow = 0.6
      b.nod += 0.03
      express(b, 'smile', 0.18 + 0.2 * drift(st.t * 0.25, st.seed + 4))
      express(b, 'wince', 0.08)
      speech(st, b, 0.7 * floor(st, lead) * smooth(0.1, 0.4, drift(st.t * 0.4, st.seed + 6)))
      break
    }
    case 'chin': {
      b.lean = 0.3 + 0.015 * slow
      b.twist = 0.05 * sn
      b.tilt -= 0.06 * sn
      underChin(st, b, n)
      lap(st, b, f, 0.27)
      listen(st, b)
      b.follow = 0.55
      b.cock = 0.1 * -sn
      express(b, 'smile', 0.35 + 0.2 * slow)
      break
    }
    case 'insist': {
      const on = 0.4 + 0.6 * floor(st, lead)
      const jab = Math.max(0, Math.sin(st.t * 5.5)) * smooth(-0.2, 0.4, drift(st.t * 0.7, st.seed + 7)) * on
      b.lean = 0.24 + 0.05 * on
      b.twist = 0.08 * sf
      rest(st, b, n, 0.14)
      const h = b.hands[f]
      free(
        h,
        sf,
        [0.14, st.rise - 0.06 - 0.04 * jab, st.front + 0.18 + 0.05 * jab],
        [-0.1, 0.25 - 0.4 * jab, 1],
        [-1, -0.3, 0],
        [0.6, -1, -0.2],
      )
      curls(h, 0.85, 0.03, 0.02, 0.7)
      h.curl[0] = 0.08
      speech(st, b, on, 1.2)
      b.nod += 0.05 * jab
      b.shake = 0.05 * drift(st.t * 1.5, st.seed + 8) * on
      express(b, 'wince', 0.28 * on)
      express(b, 'alarm', 0.15)
      break
    }
    case 'calm': {
      const on = 0.35 + 0.65 * floor(st, lead)
      const press = Math.sin(st.t * 3.4) * 0.025 * on
      b.lean = 0.08 + 0.03 * on
      for (const i of [0, 1]) {
        const h = b.hands[i],
          s = sideOf(i)
        free(
          h,
          s,
          [0.17, st.rise - 0.2 + press + 0.05 * on, st.front + 0.15],
          [-0.15, 0.25 + 0.6 * on, 1 - 0.3 * on],
          [-0.3, -1 + 0.7 * on, 0.2 + 0.8 * on],
          [0.5, -1, -0.4],
        )
        curls(h, 0.16, 0.05, 0.05, 0.15)
      }
      speech(st, b, floor(st, lead), 0.85)
      b.shake = 0.07 * Math.sin(st.t * 4) * smooth(0.2, 0.6, drift(st.t * 0.5, st.seed + 9))
      express(b, 'alarm', 0.12)
      express(b, 'smile', 0.2)
      break
    }
    case 'laugh': {
      const c = (st.beat / 7) % 1
      const burst = pulse((c - (lead ? 0.55 : 0.5)) * 7, 0.35, 1.3, 1.2)
      const ha = Math.sin(st.t * 26) * burst
      b.lean = 0.14 - 0.16 * burst + 0.012 * ha
      b.shrug = 0.5 * burst + 0.25 * ha
      rest(st, b, n, 0.1, 0.02 * burst)
      const h = b.hands[f]
      free(
        h,
        sf,
        [lerp(0.13, 0.05, burst), lerp(0.16, st.rise - 0.3, burst), lerp(0.25, st.front + 0.06, burst)],
        [-1, -0.1, 0.4],
        [0, lerp(-1, -0.2, burst), lerp(-0.2, -1, burst)],
        [0.6, -1, -0.4],
      )
      curls(h, 0.2, 0.05)
      b.nod += -0.14 * burst + 0.02 * ha
      express(b, 'smile', 0.45 + 0.55 * burst)
      express(b, 'jaw', burst * (0.45 + 0.15 * ha))
      express(b, 'wince', 0.3 * burst)
      nods(st, b, 1 - burst)
      break
    }
    case 'confide': {
      const on = floor(st, lead)
      b.lean = 0.3 + 0.04 * on
      b.twist = 0.1 * sn
      rest(st, b, n, 0.16)
      gesture(st, b, f, 0.15 + 0.3 * on, 0.8)
      b.hands[f].at.y += 0.05
      b.hands[f].at.x += 0.03 * sf
      glance(st, b, 0.25, 0.3)
      speech(st, b, 0.6 * on, 0.9)
      b.cock = 0.08 * sf
      express(b, 'smile', 0.4 + 0.15 * slow)
      break
    }
    case 'heed': {
      b.lean = 0.26 + 0.02 * slow
      rest(st, b, n, 0.18)
      clasp(st, b, f)
      listen(st, b)
      b.cock = 0.09 * sn
      express(b, 'smile', 0.5 + 0.2 * slow)
      speech(st, b, 0.5 * floor(st, lead), 0.9)
      break
    }
    case 'gaze': {
      b.lean = 0.28 + 0.015 * slow
      b.twist = 0.12 * sn
      b.tilt -= 0.06 * sn
      underChin(st, b, n)
      lap(st, b, f, 0.27)
      b.gaze.copy(st.outside)
      b.follow = 0.6
      b.cock = -0.1 * sn
      express(b, 'smile', 0.12 + 0.1 * slow)
      break
    }
    case 'watch': {
      b.lean = 0.27 + 0.02 * slow
      b.twist = 0.12 * sn
      rest(st, b, n, 0.2)
      lap(st, b, f, 0.26)
      b.gaze.copy(st.outside)
      express(b, 'wince', 0.1)
      break
    }
    case 'muse': {
      b.lean = 0.2 + 0.03 * slow
      rest(st, b, n, 0.08)
      const rub = 0.008 * Math.sin(st.t * 3) * smooth(0, 0.5, drift(st.t * 0.3, st.seed))
      clasp(st, b, f)
      b.hands[f].at.y += 0.03 + rub
      b.hands[f].curl[0] += rub * 12
      b.gaze.set(
        0.3 * st.out + 0.4 * steps(st.t * 0.2, st.seed, 0.1),
        0.35 + 0.3 * steps(st.t * 0.2, st.seed + 1, 0.1),
        1.5,
      )
      b.nod = 0.08
      express(b, 'wince', 0.12)
      break
    }
    case 'doze': {
      const c = (st.t / 9 + hash(1, st.seed)) % 1
      const sink = smooth(0, 0.85, c) * (1 - smooth(0.86, 0.93, c))
      folded(st, b)
      b.lean = -0.1
      b.tilt = 0.05 * sn
      b.gaze.set(0, 0.5, 2)
      b.nod = 0.12 + 0.3 * sink
      b.cock = -0.16 * sn
      b.follow = 0.3
      express(b, 'blink', 0.75 + 0.25 * smooth(0, 0.3, sink))
      express(b, 'jaw', 0.12 * sink)
      break
    }
  }
}

export function blendHand(h: Hand, o: Hand, w: number): void {
  h.at.lerp(o.at, w)
  h.elbow.lerp(o.elbow, w)
  h.point.lerp(o.point, w).normalize()
  h.palm.lerp(o.palm, w)
  if (h.palm.lengthSq() < 1e-3) h.palm.set(0, -1, 0.01)
  h.palm.normalize()
  h.pole.lerp(o.pole, w)
  if (h.pole.lengthSq() < 1e-3) h.pole.set(0, -1, 0.01)
  h.pole.normalize()
  h.prop = lerp(h.prop, o.prop, w)
  h.hold = o.hold
  h.tie = o.tie
  for (let i = 0; i < 4; i++) h.curl[i] = lerp(h.curl[i], o.curl[i], w)
  h.spread = lerp(h.spread, o.spread, w)
  h.thumb = lerp(h.thumb, o.thumb, w)
}

export function copyBody(to: Body, from: Body): void {
  to.lean = from.lean
  to.twist = from.twist
  to.tilt = from.tilt
  to.shrug = from.shrug
  to.nod = from.nod
  to.cock = from.cock
  to.shake = from.shake
  to.follow = from.follow
  to.gaze.copy(from.gaze)
  for (let i = 0; i < 7; i++) to.face[i] = from.face[i]
  for (let i = 0; i < 2; i++) blendHand(to.hands[i], from.hands[i], 1)
}

export function react(kind: Reaction, st: Stage, b: Body, age: number): void {
  const n = st.near,
    f = 1 - n,
    sn = sideOf(n),
    sf = sideOf(f)
  const settle = smooth(0.2, 1.2, age)
  b.face.fill(0)
  b.gaze.copy(st.fight)
  b.follow = 0.8
  b.twist = 0.34 * sn
  b.cock = 0
  b.shake = 0
  b.nod = 0
  b.shrug = 1 - 0.6 * settle
  express(b, 'alarm', 0.7 - 0.35 * settle)
  switch (kind) {
    case 'recoil': {
      b.lean = -0.16 + 0.14 * settle
      b.tilt = 0.06 * sn
      b.nod = -0.1 * (1 - settle)
      express(b, 'wince', 0.7 * (1 - smooth(0.15, 0.6, age)))
      express(b, 'jaw', 0.3 * (1 - settle))
      for (const i of [0, 1]) {
        const h = b.hands[i]
        if (h.tie > 0) h.at.y += 0.025 * (1 - settle)
        else if (h.hold > 1) h.at.y -= 0.04
        else if (h.prop > 0.5) {
          h.at.y += 0.05 * (1 - settle)
          h.at.z -= 0.04
          curls(h, 0.15, 0.05, 0.06, 0.2)
        } else {
          h.at.y += 0.05
          h.at.z -= 0.03
          curls(h, 0.55, 0.05, 0.03, 0.5)
        }
      }
      break
    }
    case 'guard': {
      b.lean = -0.1 + 0.12 * settle
      b.tilt = 0.07 * sn
      b.twist = 0.05 * sn
      const h = b.hands[n]
      free(h, sn, [0.15, st.rise - 0.02 - 0.1 * settle, 0.28], [-0.25, 1, 0.2], [0.3, 0, 1], [0.6, -1, 0])
      curls(h, 0.2, 0.05, 0.05, 0.25)
      const o = b.hands[f]
      free(o, sf, [0.12, st.rise - 0.22, st.front + 0.12], [-0.6, 0.3, 0.6], [-0.3, -0.5, -1], [0.5, -1, -0.3])
      curls(o, 0.5, 0.06, 0.03, 0.5)
      express(b, 'wince', 0.85 * (1 - smooth(0.2, 0.7, age)))
      express(b, 'jaw', 0.35)
      b.shake = -0.25 * sn * (1 - settle)
      break
    }
    case 'gasp': {
      b.lean = 0.02 + 0.12 * settle
      b.tilt = 0.03 * sn
      const h = b.hands[f]
      free(h, sf, [0.08, st.rise - 0.15, st.front + 0.03], [-0.85, 0.55, -0.05], [0.1, 0.1, -1], [0.5, -1, -0.1])
      curls(h, 0.2, 0.04, 0.0, 0.35)
      const o = b.hands[n]
      if (o.prop > 0.5 && o.hold < 2) {
        o.at.z -= 0.03
        curls(o, 0.2, 0.04, 0.03, 0.2)
      } else {
        free(o, sn, [0.14, st.rise - 0.25, st.front + 0.14], [-0.3, 0.1, 1], [-0.4, -1, 0], [0.5, -1, -0.3])
        curls(o, 0.4, 0.06)
      }
      express(b, 'jaw', 0.5 - 0.28 * settle)
      express(b, 'round', 0.4)
      express(b, 'alarm', 0.75 - 0.25 * settle)
      break
    }
    case 'peer': {
      b.lean = 0.3
      b.twist = 0.38 * sn
      b.tilt = -0.08 * sn
      b.shrug = 0.6 * (1 - settle)
      rest(st, b, n, 0.12)
      curls(b.hands[n], 0.1, 0.04, 0.05, 0.15)
      clasp(st, b, f)
      express(b, 'jaw', 0.3)
      express(b, 'wince', 0.2 * settle)
      break
    }
  }
}
