import type { MatchOptions } from '../src/sim/types.ts'
import { createHash } from 'node:crypto'
import { Match } from '../src/sim/match.ts'
import { IN } from '../src/sim/limits.ts'
import { chance } from '../src/math.ts'

const KEYS = [
  0,
  0,
  IN.L,
  IN.R,
  IN.R,
  IN.L,
  IN.D,
  IN.U,
  IN.U | IN.R,
  IN.U | IN.L,
  IN.A,
  IN.B,
  IN.C,
  IN.S,
  IN.T,
  IN.G,
  IN.D | IN.A,
  IN.D | IN.B,
  IN.D | IN.C,
  IN.D | IN.S,
  IN.D | IN.T,
  IN.R | IN.S,
  IN.L | IN.S,
  IN.R | IN.T,
  IN.L | IN.T,
  IN.R | IN.G,
  IN.L | IN.G,
  IN.D | IN.L,
  IN.D | IN.R,
]
export function trace(
  a: string,
  b: string,
  { fights = 12, steps = 2600, rules = {} }: { fights?: number; steps?: number; rules?: MatchOptions } = {},
): string {
  const sum = createHash('sha256')
  for (let s = 1; s <= fights; s++) {
    const r = chance(s * 977 + 5),
      m = new Match(
        a,
        b,
        {
          send(name, e) {
            if (name === 'hit' || name === 'block' || name === 'parry' || name === 'burst')
              sum.update(
                `${name} ${'move' in e ? e.move : undefined} ${'dmg' in e ? e.dmg : undefined} ${'combo' in e ? e.combo : undefined};`,
              )
          },
        },
        { finishers: false, ...rules },
      )
    let ka = 0,
      kb = 0
    m.start(1)
    m.fight()
    for (const f of m.f) f.meter = 1
    for (let i = 0; i < steps; i++) {
      if (i % 5 === 0) ka = KEYS[Math.floor(r() * KEYS.length)]
      if (i % 7 === 0) kb = KEYS[Math.floor(r() * KEYS.length)]
      m.step(ka, kb)
      for (const f of m.f)
        sum.update(
          `${f.state} ${f.id} ${f.hp} ${Math.round(f.x * 1e6)} ${Math.round(f.y * 1e6)} ${Math.round(f.meter * 1e4)};`,
        )
      sum.update(m.shots.map((x) => Math.round(x.x * 1e6)).join())
      if (m.phase === 'ending' && m.p > 60) {
        if (m.match) break
        m.start(m.round + 1)
        m.fight()
      }
    }
  }
  return sum.digest('hex').slice(0, 16)
}
