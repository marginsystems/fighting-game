import type { Vec3 } from '../math.ts'
import type { Touch } from './touch.ts'
import { add, clamp, len, lerp, smooth, sub, RAD } from '../math.ts'

export const STOP = 30,
  OPEN = 40,
  LIFT = 62,
  HANG = 112,
  COMBO = 128,
  WIND = 248,
  FIST = 270,
  BREAK = 282,
  SHUT = 326,
  BOOM = 348,
  AWAY = 372,
  END = 412

export const X = 2.25
const HIGH = 0.5,
  LOW = 0.1,
  SIZE = 0.46
const WELL: Vec3 = [X + 1.35, 2.3, -1.6]

interface Beat {
  clip: string
  hit: number
  at: number
  lead: number
  from: number
  up: number
  power: number
  hold: number
  take: string
  keys: [number, number, number]
  push: number
}

const beat = (
  clip: string,
  hit: number,
  at: number,
  from: number,
  up: number,
  power: number,
  take: string,
  keys: [number, number, number],
  push = 0.22,
): Beat => ({
  clip,
  hit,
  at,
  lead: Math.min(hit, 12),
  from,
  up,
  power,
  hold: 0.05 + power * 0.04,
  take,
  keys,
  push,
})

export const BEATS: Beat[] = [
  beat('AA', 9, COMBO + 12, 8, 0.1, 0.8, 'hit_head_s3', [1.5, 6, 2], 0.14),
  beat('T4', 10.5, COMBO + 29, -10, 0.2, 0.9, 'hit_body_s', [3, 6.5, 3], 0.16),
  beat('B', 10, COMBO + 46, 10, 0.15, 1.0, 'hit_head_l3', [3.5, 7.5, 3.5], 0.2),
  beat('rLow', 8, COMBO + 72, 186, 0.1, 1.05, 'hit_upper', [2.5, 7, 3], 0.2),
  beat('C', 15.5, COMBO + 89, 174, 0.5, 1.1, 'hit_upper', [2.5, 8, 3], 0.18),
  { ...beat('T6', 15, COMBO + 108, 184, 0.2, 1.3, 'hit_upper_big', [3.5, 11, 20], 0.26), hold: 0.16 },
]

export const heading = (from: number): [number, number] => [Math.cos(from * RAD), Math.sin(from * RAD)]

const kick = (since: number) => (since <= 0 ? 0 : (1 - Math.exp(-since / 3.2)) * Math.exp(-since / 12))
const jolt = (t: number) =>
  BEATS.reduce((sum, b) => sum + (t > b.at ? smooth(0, 7, t - b.at) * Math.exp(-(t - b.at) / 14) * b.push : 0), 0)

export function wellAt(t: number): Vec3 {
  const near = smooth(WIND, BREAK + 20, t)
  return [lerp(WELL[0], X + 0.4, near), lerp(WELL[1], 1.95, near), lerp(WELL[2], -1.2, near)]
}

export function wellSize(t: number): number {
  const born = clamp((t - OPEN) / 40),
    grow = 1 - (1 - born) ** 3 + Math.sin(born * Math.PI) * 0.12,
    fed = 0.85 + 0.15 * smooth(COMBO, WIND, t) + 0.1 * smooth(FIST, BREAK + 16, t),
    shut = clamp((t - (SHUT - 16)) / 16)
  return SIZE * grow * fed * (1 - shut * shut)
}

export function hangAt(t: number, stand: number): Vec3 {
  const lift = smooth(LIFT, HANG + 6, t),
    drift = smooth(HANG, HANG + 30, t)
  let x = X + 0.1 * lift,
    y =
      stand +
      lerp(HIGH * lift, LOW + clamp((1 - stand) * 0.6, -0.05, 0.05), smooth(HANG + 2, COMBO + 8, t)) +
      0.25 * smooth(BEATS[5].at, FIST, t) +
      Math.sin(t * 0.07) * 0.015 * drift,
    z = 0
  for (const b of BEATS) {
    const k = kick(t - b.at) * b.push,
      [dx, dz] = heading(b.from)
    x += dx * k
    z += dz * k * 0.6
    y += b.up * k * 0.8
  }
  const drawn = clamp((t - FIST) / (BREAK + 10 - FIST)) ** 2,
    w = wellAt(t)
  return [lerp(x, w[0], drawn * 0.5), lerp(y, w[1] - 0.2, drawn * 0.5), lerp(z, w[2], drawn * 0.5)]
}

export function sway(t: number): [number, number] {
  let lean = 0.12 * smooth(LIFT, HANG, t) * (1 - 0.6 * smooth(COMBO - 10, COMBO + 6, t)),
    side = 0
  for (const b of BEATS) {
    const k = kick(t - b.at) * b.push * 0.8,
      [dx, dz] = heading(b.from)
    lean += dx * k
    side += dz * k
  }
  return [lean + 0.5 * clamp((t - FIST) / 20) ** 2, side]
}

export function reel(B: Touch, t: number): void {
  for (const b of BEATS) {
    const k = kick(t - b.at)
    if (k < 0.01) continue
    const [dx, dz] = heading(b.from),
      axis = [dz, 0, -dx],
      w = k * b.push * (b.take === 'hit_body_s' ? -1.3 : 1.5)
    B.bend('waist', axis, w * 0.6)
    B.bend('chest', axis, w * 0.6)
    B.bend('neck', axis, w * (w < 0 ? 0.3 : 0.9))
  }
}

export function struggle(B: Touch, t: number, k: number): void {
  if (k <= 0.001) return
  const w = t * 0.16
  for (const [s, o, out] of [
    ['L', 0, 1],
    ['R', 2.6, -1],
  ] as const) {
    const hip = B.at('thigh' + s),
      a = Math.sin(w + o),
      b = Math.cos(w * 0.8 + o)
    B.foot(s, add(hip, [-0.16 - 0.16 * a, -0.74 + 0.1 * b, 0.07 * out]), {
      k: k * 0.85,
      off: [0, 0, 0],
      pole: [-1, 0, 0.15 * out],
      dir: [-0.6, -0.8, 0],
    })
  }
}

const leg = (B: Touch, s: string) =>
  len(sub(B.at('thigh' + s), B.at('shin' + s))) + len(sub(B.at('shin' + s), B.at('foot' + s)))

export function dangle(B: Touch, t: number, k: number): void {
  if (k <= 0.001) return
  const [fx, fz] = heading(facing(t) + 180),
    trail = -0.14 - 0.25 * jolt(t)
  for (const [s, o, fwd, up] of [
    ['L', 0, -0.08, 0.05],
    ['R', 1.7, 0.04, 0],
  ] as const) {
    const hip = B.at('thigh' + s),
      root = B.at('root'),
      ox = hip[0] - root[0],
      oz = hip[2] - root[2],
      a = trail + fwd + 0.05 * Math.sin(t * 0.1 + o)
    B.foot(
      s,
      add(hip, [fx * a + ox * 0.3, clamp(-leg(B, s) * 0.96, 0.2 - hip[1], 0.27 - hip[1]) + up, fz * a + oz * 0.3]),
      {
        k,
        off: [0, 0, 0],
        pole: [fx, 0, fz],
        dir: [fx * 0.7, -0.7, fz * 0.7],
      },
    )
  }
}

export function spread(B: Touch, t: number, k: number): void {
  if (k <= 0.001) return
  const [fx, fz] = heading(facing(t) + 180 - 22 * Math.cos(facing(t) * RAD)),
    j = jolt(t)
  for (const [s, o, side] of [
    ['L', 0, -1],
    ['R', 2.1, 1],
  ] as const) {
    const sh = B.at('arm' + s),
      ox = -fz * side,
      oz = fx * side,
      a = -0.14 + 0.3 * j,
      y = -0.4 + 0.6 * j + 0.04 * Math.sin(t * 0.13 + o),
      w = 0.3 + 0.15 * j - 0.12 * Math.abs(Math.sin(facing(t) * RAD))
    B.two('arm' + s, 'fore' + s, 'hand' + s, B.own(add(sh, [fx * a + ox * w, y, fz * a + oz * w])), k, [
      ox - fx * 0.6,
      -0.3,
      oz - fz * 0.6,
    ])
  }
}

export function facing(t: number): number {
  let h = 0
  for (let i = 1; i < BEATS.length; i++) {
    const was = BEATS[i - 1],
      b = BEATS[i],
      turn = ((((b.from - h) % 360) + 540) % 360) - 180
    h += turn * smooth(was.at + 1, b.at - 3, t)
  }
  return h
}

export function turned(t: number): number {
  const h = facing(t)
  return h - 36 - 22 * Math.cos(h * RAD)
}
