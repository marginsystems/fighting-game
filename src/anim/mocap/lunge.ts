import type { Player } from './player.ts'
import { clamp, smooth } from '../../math.ts'

type Leg = Player['feet']['legs'][number]
export interface Tread {
  off: number
  from: number
  age: number
  high: number
  up: number
  side: number
  rush: number
  air: boolean
  free: boolean
  was: [x: number, z: number] | null
}

const QUICK = 0.035,
  SLOW = 0.03,
  LIMIT = 0.2,
  HOME = 0.035,
  CLOSE = 0.05,
  HIGH = 0.085,
  LEAP = 0.3,
  SPRING = 0.6,
  DROP = 0.9,
  DOWN = 0.012,
  CATCH = 0.3,
  FREE = 0.22

function reach(M: Player, l: Leg, f: Tread): number {
  const A = M.P[l.hip],
    K = M.P[l.knee],
    F = M.P[l.foot],
    far = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]),
    most = Math.max((far(A, K) + far(K, F)) * 0.985, far(A, F)),
    flat = most * most - (F[1] + f.up - A[1]) ** 2,
    x = F[0] - A[0],
    z = F[2] - A[2],
    a = f.off ** 2 + f.side ** 2,
    b = x * f.off + z * f.side,
    c = x * x + z * z - flat
  if (a < 1e-8) return 1
  return clamp((-b + Math.sqrt(Math.max(0, b * b - a * c))) / a)
}

function rise(f: Tread, want: number, df: number): void {
  const k = want < f.up ? DROP : SPRING
  for (let left = df; left > 1e-4; left -= 0.5) {
    const h = Math.min(0.5, left)
    f.rush += ((want - f.up) * k * k - 2 * k * f.rush) * h
    f.up = Math.max(0, f.up + f.rush * h)
  }
}

function tread(f: Tread, now: [number, number], high: number, df: number, mayStep: boolean): void {
  const ground = smooth(0.06, 0.025, high)
  let dx = f.was ? now[0] - f.was[0] : 0,
    dz = f.was ? now[1] - f.was[1] : 0
  if (Math.hypot(dx, dz) > LEAP * Math.max(1, df)) dx = dz = 0
  f.was = now
  const fast = df > 0.01 ? Math.hypot(dx, dz) / df : 0,
    gone = Math.hypot(f.off, f.side),
    loose = f.free ? 1 : f.air ? smooth(0, 0.02, f.up) : 0,
    hold = ground * (1 - loose),
    keep = Math.exp(-(f.air ? CATCH * Math.max(loose, 1 - ground) : FREE * (1 - ground)) * df)
  f.off = (f.off - dx * hold) * keep
  f.side = (f.side - dz * hold) * keep
  if (!f.air && ground > 0.5 && df > 0.01) f.air = fast > QUICK || gone > LIMIT || (mayStep && gone > HOME)
  const far = f.air && (fast > SLOW || gone > CLOSE),
    wide = smooth(0.02, 0.09, Math.max(fast, gone / 3))
  rise(f, far ? Math.max(0, HIGH * (0.35 + 0.65 * wide) - Math.max(0, high)) : 0, df)
  if (ground < 0.5) f.air = true
  f.free = f.air && (f.free || ground < 0.5 || f.up > 0.02)
  if (f.air && !far && ground > 0.5 && f.up < DOWN) f.air = f.free = false
}

export function lunge(M: Player, feet: Tread[], x: number, df: number, home: boolean): void {
  M.feet.legs.forEach((l, s) => {
    const f = feet[s],
      toe = M.P[l.toe],
      high = M.feet.sole(l)
    tread(f, [x + toe[0], toe[2]], high, df, home && !feet[1 - s].air)
    const k = reach(M, l, f),
      up = f.up + Math.max(0, -0.01 - high)
    f.off *= k
    f.side *= k
    if (Math.hypot(f.off, f.side) + up > 5e-4) M.feet.bend(l, -up, f.off, f.side)
  })
}
