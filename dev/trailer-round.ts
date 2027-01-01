import { Match } from '../src/sim/match.ts'
import { createAI } from '../src/game/ai.ts'
import { CINEMA_RECORDED } from '../src/sim/moves.ts'
import type { Events } from '../src/events.ts'

export function keysOf(seed: number, levels: [number, number], events?: Events): [number, number][] {
  const m = new Match('sable', 'mako', events ?? { send() {} }, { finishers: false, scenes: CINEMA_RECORDED }),
    P = createAI({ level: levels[0], seed: seed * 2 + 1 }),
    Q = createAI({ level: levels[1], seed: seed * 7 + 3 }),
    keys: [number, number][] = []
  m.start(1)
  m.fight()
  for (let i = 0; i < 4200 && m.phase === 'fight'; i++) {
    events?.at(i)
    const a = P.read(m.f[0], m.f[1], m),
      b = Q.read(m.f[1], m.f[0], m)
    keys.push([a, b])
    m.step(a, b)
  }
  return keys
}
