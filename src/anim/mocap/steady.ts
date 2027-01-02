import type { Freedom } from './types.ts'
import type { Player } from './player.ts'
import { clamp, smooth } from '../../math.ts'
import { lunge, type Tread } from './lunge.ts'

const FROM = /^(attack|dash|backdash|guard|hit|land|crouch|walk|idle|rise)$/,
  STANDS = /^(idle|crouch|attack|guard|hit|land|daze)$/

export const replants = (key: string, from: string | null | undefined): boolean =>
  (key === 'idle' || key === 'crouch') && !!from && FROM.test(from)

export const calmed = (free: Freedom | null, k: number | undefined): Freedom | null =>
  free && k ? [free[0] * k, free[1] * k, free[2] * k, free[3] * k] : free

export function brake(M: Player, k = 0.3): void {
  for (const l of M.feet.legs)
    for (const b of [l.hip, l.knee, ...l.tail]) for (let i = 0; i < 3; i++) M.vel[b * 3 + i] *= k
  M.hipVel[0] *= k
  M.hipVel[2] *= k
}

const SLACK = 0.08,
  REST = 0.03,
  MOST = 0.18,
  LONG = 11,
  HIGH = 0.055,
  JUMPS = 0.25

const still = (): Tread => ({
  off: 0,
  from: 0,
  age: LONG,
  high: 0,
  up: 0,
  side: 0,
  rush: 0,
  air: false,
  free: false,
  was: null,
})

function within(M: Player, l: Player['feet']['legs'][number], off: number): number {
  const A = M.P[l.hip],
    K = M.P[l.knee],
    F = M.P[l.foot],
    far = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]),
    reach = Math.max((far(A, K) + far(K, F)) * 0.985, far(A, F)),
    room = Math.sqrt(Math.max(0, reach * reach - (F[1] - A[1]) ** 2 - (F[2] - A[2]) ** 2))
  return clamp(F[0] - A[0] + off, -room, room) - (F[0] - A[0])
}

export class Footing {
  readonly feet = [still(), still()]
  private at: number | null = null
  private face = 0
  private pace = 0
  private fresh = false
  private wide = false
  anchored = false
  ran = false

  posed(anchored = false, ran = false): void {
    this.fresh = true
    this.anchored = anchored
    this.ran = ran
  }
  drop(): void {
    this.feet.forEach((f) => Object.assign(f, still()))
    this.at = null
    this.pace = 0
    this.wide = false
  }
  follow(M: Player, x: number, face: number, df: number, state: string | null): void {
    if (!this.fresh) return
    this.fresh = false
    if (!M.feet.ok) return
    if (state === null) return this.drop()
    const moved = this.at === null || face !== this.face ? 0 : (x - this.at) * face
    if (face !== this.face || Math.abs(moved) > JUMPS * Math.max(1, df)) this.drop()
    const dx = this.at === null ? 0 : moved
    this.at = x
    this.face = face
    if (df > 0.01) this.pace += (dx / df - this.pace) * (1 - Math.exp(-0.4 * df))
    if (state === 'attack' && M.clip.go) this.wide = true
    else if (state !== 'attack' && state !== 'idle') this.wide = false
    if (this.wide && M.how === 'floor') {
      for (const f of this.feet) f.age = LONG
      return lunge(M, this.feet, x * face, df, !!M.clip.loop && !M.clip.go)
    }
    const on = STANDS.test(state) && M.how === 'floor' && M.footing > 0.5 && M.clip.go !== true,
      legs = M.feet.legs,
      kicks = state === 'attack' ? (M.clip.strikes[0] ?? '') : '',
      kicked = /Foot|Leg/.test(kicks) ? (kicks.startsWith('Left') ? 0 : 1) : -1,
      down = legs.map((l, s) =>
        on && s !== kicked ? smooth(0.07, 0.025, M.feet.sole(l)) * clamp(M.sole[2 + s] * 1.5) : 0,
      )
    const fade = Math.exp(-0.3 * df)
    this.feet.forEach((f, s) => {
      f.was = null
      f.air = f.free = false
      f.side *= fade
      f.up *= fade
      f.rush *= fade
      if (f.age < LONG) {
        f.age = Math.min(LONG, f.age + df)
        const u = f.age / LONG,
          ahead = clamp(this.pace * 4, -0.08, 0.08)
        f.from = clamp(f.from - dx * (on ? 1 : 0), -MOST, MOST)
        f.off = f.from + ((on ? ahead : 0) - f.from) * smooth(0, 1, u)
        f.up = f.high * Math.sin(Math.PI * u) ** 2
        return
      }
      const held = kicked >= 0 ? Math.max(0, 1 - Math.abs(f.off) / MOST) : 1
      f.off = clamp(f.off - dx * down[s] * held, -MOST, MOST)
      f.off *= Math.exp(-(0.18 * (1 - down[s]) + 0.004) * df)
    })
    if (on && kicked < 0 && df > 0.01 && this.feet.every((f) => f.age >= LONG)) {
      const calm = Math.abs(this.pace) < 0.002,
        need = this.feet.map((f, s) => (down[s] > 0.8 ? Math.abs(f.off) : 0)),
        lead = this.pace > 0 ? 0 : 1,
        s = Math.abs(need[0] - need[1]) < 0.02 && !calm ? lead : need[0] >= need[1] ? 0 : 1
      if (need[s] > (calm ? REST : SLACK)) {
        const f = this.feet[s]
        f.from = f.off
        f.age = 0
        f.high = HIGH * (0.4 + 0.6 * smooth(REST, MOST, need[s]))
      }
    }
    this.feet.forEach((f, s) => {
      if (Math.abs(f.off) + f.up > 5e-4) M.feet.bend(legs[s], -f.up, within(M, legs[s], f.off), f.side)
    })
  }
}
