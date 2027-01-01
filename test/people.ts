import { IN } from '../src/sim/limits.ts'
import type { Hand } from './duel.ts'
import { chance, type Chance } from '../src/math.ts'

const { U, D, A, B, C, S, G } = IN
function finger(r: Chance, rhythm: [number, number], choose: () => number) {
  let wait = 20 + r() * 30,
    hold = 0,
    key = 0
  return () => {
    if (hold-- > 0) return key
    if (wait-- > 0) return 0
    key = choose()
    hold = 3 + r() * 4
    wait = rhythm[0] + r() * (rhythm[1] - rhythm[0])
    return key
  }
}
const pick = (r: Chance, list: number[]) => list[Math.floor(r() * list.length)]

export const PEOPLE: Record<string, Hand> = {
  one(seed) {
    const r = chance(seed),
      hit = finger(r, [6, 14], () => A)
    let near = 1.3,
      rest = 0
    return (me, foe) => {
      const gap = Math.abs(foe.x - me.x),
        fwd = foe.x > me.x ? IN.R : IN.L
      if (rest > 0) rest--
      else if (r() < 0.004) {
        rest = 20 + r() * 40
        near = 1.1 + r() * 0.7
      }
      return (rest ? 0 : gap > near ? fwd : 0) | (gap < 2.4 ? hit() : 0)
    }
  },
  wild(seed) {
    const r = chance(seed),
      hit = finger(r, [8, 24], () => pick(r, [A, A, B, B, C, S, S, G]))
    let dir = 0,
      wait = 0
    return (me, foe) => {
      const fwd = foe.x > me.x ? IN.R : IN.L,
        back = fwd === IN.R ? IN.L : IN.R
      if (wait-- <= 0) {
        const k = r()
        wait = 12 + r() * 45
        dir = k < 0.58 ? fwd : k < 0.72 ? back : k < 0.82 ? U | fwd : k < 0.9 ? D : 0
      }
      return dir | hit()
    }
  },
  jump(seed) {
    const r = chance(seed),
      hit = finger(r, [10, 22], () => pick(r, [B, C, C]))
    let wait = 20
    return (me, foe) => {
      const gap = Math.abs(foe.x - me.x),
        fwd = foe.x > me.x ? IN.R : IN.L
      if (me.y > 0) return fwd | hit()
      if (wait-- <= 0) {
        wait = 25 + r() * 60
        return U | (gap > 0.9 ? fwd : 0)
      }
      return (gap > 1.6 ? fwd : 0) | (gap < 1.8 ? hit() : 0)
    }
  },
}
