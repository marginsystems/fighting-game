// Two computers fight a whole match, as fast as the machine can. For the tests and for tuning.
//   node test/duel.js 3 200   wins at level 3: both fighters, both seats
import { Match } from '../src/sim/match.js'
import { FREE_RULES } from '../src/sim/moves.js'
import { createAI } from '../src/game/ai.js'

// a, b: { who, level, style, seed } or { who, play: (me, foe, match) => keys }. watch(match) after every step
export function duel(a, b, { watch, most = 60 * 500, rules = {} } = {}) {
  const m = new Match(a.who, b.who, { send() {} }, { finishers: false, ...rules }), brain = (x) => (x.play ? { read: x.play } : createAI(x)), [p, q] = [brain(a), brain(b)]; m.start(1); m.fight()
  for (let i = 0; i < most; i++) {
    m.step(p.read(m.f[0], m.f[1], m), q.read(m.f[1], m.f[0], m)); watch?.(m)
    if (m.phase === 'ending' && m.p > 40) { if (m.match) break; m.start(m.round + 1); m.fight() }
  }
  return m
}
// share of n matches that this level wins against the one below it
export function wins({ who, level, n }) { let w = 0; for (let i = 0; i < n; i++) if (duel({ who, level, seed: i * 2 + 1 }, { who: who === 'sable' ? 'mako' : 'sable', level: level - 1, seed: i * 7 + 3 }).winner === 0) w++; return w / n }
// share of n matches that Mako wins, half of them on each side. free: with the numbers of the free bodies
export function share(level, n, { style = 'even', from = 0, free = false } = {}) {
  let wins = 0; const rules = free ? FREE_RULES : {}
  for (let i = 0; i < n; i++) { const s = from + i, left = i % 2 ? 'mako' : 'sable', m = duel({ who: left, level, style, seed: s * 2 + 1 }, { who: left === 'mako' ? 'sable' : 'mako', level, style, seed: s * 7 + 3 }, { rules }); if (m.winner >= 0 && m.f[m.winner].who === 'mako') wins++ }
  return wins / n
}
if (globalThis.process?.argv[1]?.endsWith('duel.js')) { const [level = 3, n = 200, style] = process.argv.slice(2); console.log(`level ${level}: Mako wins ${(share(+level, +n, { style }) * 100).toFixed(1)}%`) }
