// Finds rounds between two computers that are worth filming (the replays in dev/trailer.js): node tools/rounds.mjs [rounds] [level] [pattern]
// Prints the best stretches of a fight, and the best last blows. Each line: seed, first step, points, what happens. pattern: only lines that fit it, like 'SC!.*slow-counter'
// S and M: whose blow. ! counter, ^ throws into the air, ~ lands in the air, # the last one
import { Match } from '../src/sim/match.js'
import { CINEMA_RECORDED } from '../src/sim/moves.js'
import { createAI } from '../src/game/ai.js'

const [rounds = 400, level = 5] = process.argv.slice(2, 4).map(Number), only = new RegExp(process.argv[4] || '.'), WINDOW = 190, fights = [], ends = []
// the same fight as keysOf() in dev/trailer.js
function play(seed) {
  let i = 0; const seen = [], m = new Match('sable', 'mako', { send: (name, e = {}) => seen.push({ i, name, ...e }) }, { finishers: false, scenes: CINEMA_RECORDED }), P = createAI({ who: 'sable', level, seed: seed * 2 + 1 }), Q = createAI({ who: 'mako', level, seed: seed * 7 + 3 }); m.start(1); m.fight()
  for (; i < 4200 && m.phase === 'fight'; i++) { const a = P.read(m.f[0], m.f[1], m), b = Q.read(m.f[1], m.f[0], m); m.step(a, b) } return seen
}
const hits = (list) => list.filter((e) => e.name === 'hit' && e.dmg > 0), tell = (list) => list.map((e) => `${e.i}:${e.name === 'hit' ? 'SM'[e.by] + (e.move ?? '?') + (e.counter ? '!' : '') + (e.launch ? '^' : '') + (e.air ? '~' : '') + (e.last ? '#' : '') : e.name === 'slow' ? 'slow-' + e.why : e.name === 'cinema' ? 'scene-' + e.id : e.name}`).join(' ')
for (let seed = 1; seed <= rounds; seed++) {
  const seen = play(seed), loud = seen.filter((e) => ['hit', 'block', 'parry', 'wall', 'cinema', 'slow', 'throw', 'shot', 'slam', 'ko'].includes(e.name)), ko = seen.find((e) => e.name === 'ko')
  for (let from = 0; from < 3600; from += 15) {
    const w = loud.filter((e) => e.i >= from && e.i < from + WINDOW), h = hits(w); if (h.length < 7 || w.some((e) => e.name === 'cinema' || e.name === 'throw' || e.name === 'ko')) continue
    const each = [0, 1].map((s) => h.filter((e) => e.by === s).length), marks = [from, ...w.map((e) => e.i), from + WINDOW]; let gap = 0; for (let k = 1; k < marks.length; k++) gap = Math.max(gap, marks[k] - marks[k - 1])
    const kinds = new Set(h.map((e) => e.by + e.move)).size, sum = h.length + 2 * Math.min(...each, 4) + 1.5 * kinds + 5 * h.filter((e) => e.counter).length + 2 * h.filter((e) => e.launch).length + .8 * h.filter((e) => e.air).length + 3 * w.filter((e) => e.name === 'wall').length + 4 * w.filter((e) => e.name === 'parry').length - .25 * Math.max(0, gap - 24)
    fights.push({ seed, from, sum, text: tell(w.filter((e) => e.name !== 'slam')) })
  }
  if (ko && ko.by >= 0) {
    const last = hits(seen).at(-1), before = hits(seen).filter((e) => e.i > ko.i - 110); if (!last || last.y < .75) continue          // a blow on somebody who lies there is no end
    ends.push({ seed, from: ko.i, sum: before.length + 4 * (last.launch ? 1 : 0) + 3 * (last.air ? 1 : 0) + (last.kind === 'heavy' || last.kind === 'crush' ? 4 : 0) + last.dmg / 20 + 1.5 * new Set(before.map((e) => e.move)).size, text: `${last.kind} ${last.move} ${last.dmg} y ${last.y.toFixed(2)} | ${tell(loud.filter((e) => e.i > ko.i - 130 && e.name !== 'slam'))}` })
  }
}
const best = (list, n) => { const out = []; for (const e of list.filter((x) => only.test(x.text)).sort((a, b) => b.sum - a.sum)) { if (!out.some((o) => o.seed === e.seed && Math.abs(o.from - e.from) < WINDOW)) out.push(e); if (out.length >= n) break } return out }
console.log('fights'); for (const e of best(fights, 14)) console.log(e.seed, e.from, e.sum.toFixed(1), e.text)
console.log('last blows'); for (const e of best(ends, 14)) console.log(e.seed, e.from, e.sum.toFixed(1), e.text)
