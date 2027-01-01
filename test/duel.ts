import type { Fighter } from '../src/sim/fighter.ts'
import type { MatchOptions } from '../src/sim/types.ts'
import { Match } from '../src/sim/match.ts'
import { FREE_RULES } from '../src/sim/moves.ts'
import { createAI } from '../src/game/ai.ts'

export interface Contestant {
  who: string
  seed?: number
  level?: number
  style?: string
  alert?: boolean
  play?: (me: Fighter, foe: Fighter, match: Match) => number
}
export type Hand = (seed: number) => NonNullable<Contestant['play']>
export interface Cell {
  hand: string
  who: string
  rung: number
  n: number
  from?: number
  mirror?: boolean
  free?: boolean
  alert?: boolean
  foe?: string
}
interface DuelOptions {
  watch?: (match: Match) => void
  most?: number
  rules?: MatchOptions
}
export function duel(a: Contestant, b: Contestant, { watch, most = 60 * 500, rules = {} }: DuelOptions = {}): Match {
  const m = new Match(a.who, b.who, { send() {} }, { finishers: false, ...rules }),
    brain = (x: Contestant) => (x.play ? { read: x.play } : createAI(x)),
    [p, q] = [brain(a), brain(b)]
  m.start(1)
  m.fight()
  for (let i = 0; i < most; i++) {
    m.step(p.read(m.f[0], m.f[1], m), q.read(m.f[1], m.f[0], m))
    watch?.(m)
    if (m.phase === 'ending' && m.p > 40) {
      if (m.match) break
      m.start(m.round + 1)
      m.fight()
    }
  }
  return m
}
export function wins({ who, level, n }: { who: string; level: number; n: number }): number {
  let w = 0
  for (let i = 0; i < n; i++)
    if (
      duel(
        { who, level, seed: i * 2 + 1 },
        { who: who === 'sable' ? 'mako' : 'sable', level: level - 1, seed: i * 7 + 3 },
      ).winner === 0
    )
      w++
  return w / n
}
export function share(
  level: number,
  n: number,
  { style = 'even', from = 0, free = false }: { style?: string; from?: number; free?: boolean } = {},
): number {
  let wins = 0
  const rules = free ? FREE_RULES : {}
  for (let i = 0; i < n; i++) {
    const s = from + i,
      left = i % 2 ? 'mako' : 'sable',
      m = duel(
        { who: left, level, style, seed: s * 2 + 1 },
        { who: left === 'mako' ? 'sable' : 'mako', level, style, seed: s * 7 + 3 },
        { rules },
      )
    if (m.winner >= 0 && m.f[m.winner].who === 'mako') wins++
  }
  return wins / n
}
if (globalThis.process?.argv[1]?.endsWith('duel.ts')) {
  const [level = 3, n = 200, style] = process.argv.slice(2)
  console.log(`level ${level}: Mako wins ${(share(+level, +n, { style }) * 100).toFixed(1)}%`)
}
