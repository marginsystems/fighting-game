import type { Quat, Vec3 } from '../../math.ts'
import type { Player } from './player.ts'
import { clamp, qmul, rot, smooth } from '../../math.ts'

const LONG = 12,
  LEAST = 0.05,
  FULL = 0.22,
  HIGH = 0.07

function ankle(M: Player, foot: number): Vec3 {
  const chain: number[] = []
  for (let b = foot; b >= 0; b = M.bones[b].up) chain.unshift(b)
  const at: Vec3 = [M.rawHip[0], M.rawHip[1], M.rawHip[2]]
  let turn: Quat = [0, 0, 0, 1]
  for (const b of chain) {
    if (M.bones[b].up >= 0) {
      const v = rot(turn, M.t[b])
      for (let i = 0; i < 3; i++) at[i] += v[i]
    }
    turn = qmul(turn, M.raw.subarray(b * 4, b * 4 + 4))
  }
  return at
}

export class Settle {
  private readonly high = [0, 0]
  private readonly from = [0, 0]
  private readonly now = [0, 0]
  private age = LONG
  private long = LONG
  begin(M: Player, on: boolean, blend = LONG): void {
    this.age = 0
    this.long = clamp(blend, LONG * 0.75, LONG * 1.6)
    M.feet.legs.forEach((l, s) => {
      this.from[s] = this.now[s]
      this.high[s] = 0
      if (!on) return
      const was = M.P[l.foot],
        to = ankle(M, l.foot)
      const held = M.tread?.feet[s].off ?? 0
      this.high[s] = HIGH * smooth(LEAST, FULL, Math.hypot(to[0] - was[0] + held, to[2] - was[2]))
    })
  }
  step(M: Player, df: number): void {
    if (!M.feet.ok) return
    this.age = Math.min(this.long, this.age + df)
    const u = this.age / this.long
    M.feet.legs.forEach((l, s) => {
      const up = Math.max(this.from[s] * (1 - smooth(0, 0.6, u)), this.high[s] * Math.sin(Math.PI * clamp(u)))
      this.now[s] = up
      if (up > 1e-3) M.feet.bend(l, -up)
    })
  }
  drop(): void {
    this.age = this.long
    this.high.fill(0)
    this.from.fill(0)
    this.now.fill(0)
  }
}
