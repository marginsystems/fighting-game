import { NAME } from '../names.ts'
import { IN } from '../sim/limits.ts'
import { Shadow, type Guest } from './floor.ts'
import { clear, entry, near, Trace, type Walker } from './roam.ts'

export const RIVAL = 'computer'
const PACE = 1.5,
  TURN = 5,
  CLOSE = 3.4,
  REACH = 2.2,
  { A, B, C } = IN
const DRILLS = [
  [A, 4, 0, 16, A, 4, 0, 30],
  [A, 4, 0, 14, B, 4, 0, 40],
  [B, 4, 0, 44],
  [C, 4, 0, 60],
]

interface HallRival {
  readonly guest: Guest | null
  readonly close: boolean
  come(kit: string, me: Walker): void
  leave(): void
  update(real: number, me: Walker): void
}

export function createRival(opponent: (kit: string) => string, random = Math.random): HallRival {
  let guest: Guest | null = null,
    at = [0, 0, 0],
    goal = [0, 0],
    rest = 0,
    drill = 0,
    time = 0,
    gap = Infinity
  const away = (me: Walker, tries: number) => {
      let far = -1,
        best = [0, 0]
      for (let i = 0; i < tries; i++) {
        const [side, z] = entry(random),
          x = me.x > 0 ? -Math.abs(side) : Math.abs(side),
          d = Math.hypot(x - me.x, z - me.z)
        if (d > far) {
          far = d
          best = [x, z]
        }
      }
      return best
    },
    say = (speed: number) => guest?.trace.hear([at[0], at[1], at[2], speed, 0], time, time),
    turn = (yaw: number, real: number) => {
      const d = near(at[2], yaw),
        most = TURN * real
      at[2] = near(0, at[2] + Math.max(-most, Math.min(most, d)))
    }
  function train(real: number) {
    if (!guest || (drill -= real) > 0) return
    drill = 2.5 + random() * 3.5
    guest.shadow.hear({ x: -3, d: 2, k: DRILLS[Math.floor(random() * DRILLS.length)] })
  }
  function walk(real: number, me: Walker) {
    const dx = goal[0] - at[0],
      dz = goal[1] - at[1],
      far = Math.hypot(dx, dz),
      step = Math.min(far, PACE * real)
    turn(Math.atan2(-dz, dx), real)
    if (far < 0.05) return 0
    const [x, z] = clear(at[0] + (dx / far) * step, at[1] + (dz / far) * step, at, [me]),
      went = Math.hypot(x - at[0], z - at[1])
    at = [x, z, at[2]]
    return went < step * 0.3 ? 0 : PACE
  }
  return {
    get guest() {
      return guest
    },
    get close() {
      return !!guest && gap < REACH
    },
    come(kit, me) {
      if (guest?.kit === kit) return
      const [x, z] = away(me, 12)
      at = [x, z, Math.atan2(z - me.z, me.x - x)]
      goal = [x, z]
      rest = 4
      drill = 2
      gap = Infinity
      guest = {
        id: RIVAL,
        name: NAME(kit),
        kit,
        shadow: new Shadow(kit, undefined, opponent(kit)),
        trace: new Trace([x, z, at[2], 0, 0]),
        silent: 0,
        asks: 0,
        away: false,
      }
    },
    leave() {
      guest = null
      gap = Infinity
    },
    update(real, me) {
      if (!guest) return
      time += real
      let speed = 0
      const wide = Math.hypot(me.x - at[0], me.z - at[1])
      if (wide < CLOSE) {
        turn(Math.atan2(at[1] - me.z, me.x - at[0]), real)
        rest = Math.max(rest, 1.5)
      } else if ((rest -= real) > 0) train(real)
      else if (!(speed = walk(real, me))) {
        rest = 5 + random() * 6
        goal = away(me, 3)
      }
      say(speed)
      guest.shadow.step(real)
      const p = guest.trace.step(time, real)
      gap = Math.hypot(me.x - p.x, me.z - p.z)
    },
  }
}
