// The first evening with the game: somebody who has never played wins the first fight, hammering one button is not enough later on, and every combo of the move list works.
import test from 'node:test'
import assert from 'node:assert/strict'
import { duel } from './duel.js'
import { room } from './strings.js'
import { PEOPLE } from './people.js'
import { rung } from '../src/game/ladder.js'
import { STRINGS } from '../src/sim/frames.js'
import { FREE_RULES } from '../src/sim/moves.js'

const other = (who) => (who === 'sable' ? 'mako' : 'sable')
// one match of a newcomer against a computer opponent. first: seconds until they land something
function evening(kind, who, foe, seed) {
  let first = Infinity; const m = duel({ who, play: PEOPLE[kind](seed) }, { who: other(who), level: foe.level, style: foe.style, seed: seed * 7 + 3 }, { rules: { hp: [1, foe.hp ?? 1] }, watch: (m) => { if (first === Infinity && m.f[1].hp < m.f[1].max) first = m.tick / 60 } })
  return { won: m.winner === 0, first }
}
const share = (list, fn) => list.filter(fn).length / list.length

test('a newcomer lands a blow within five seconds and wins the first fight', () => {
  const foe = rung(0); assert.equal(foe.level, 1); const all = []
  for (const kind of Object.keys(PEOPLE)) { const mine = []; for (const who of ['sable', 'mako']) for (let seed = 1; seed <= 10; seed++) mine.push(evening(kind, who, foe, seed)); const won = share(mine, (x) => x.won); assert.ok(won > .5, `${kind} wins ${won}`); all.push(...mine) }
  const soon = share(all, (x) => x.first < 5); assert.ok(soon >= .9, `only ${soon} hit something within five seconds`)
})
test('the ladder has steps, no wall: the fourth opponent is harder than the second, but a newcomer beats them now and then at the first try', () => {
  const wins = (n) => share(Object.keys(PEOPLE).flatMap((kind) => ['sable', 'mako'].flatMap((who) => Array.from({ length: 20 }, (_, i) => evening(kind, who, rung(n), i + 1)))), (x) => x.won), [two, four] = [wins(1), wins(3)]
  assert.ok(four >= .25, `only ${Math.round(four * 100)}% beat the fourth`); assert.ok(two > four + .15, `${Math.round(two * 100)}% beat the second, ${Math.round(four * 100)}% the fourth`)
})
test('one button carries you through the first opponents, not to the top', () => {
  const wins = (level, n = 40) => ['sable', 'mako'].map((who) => share(Array.from({ length: n }, (_, i) => evening('one', who, { level }, i + 1)), (x) => x.won)), low = wins(1), mid = wins(3), high = wins(5), say = JSON.stringify([low, mid, high])
  assert.ok(low.every((x) => x >= .65), say); assert.ok(mid.every((x) => x <= .65), say); assert.ok(high.every((x) => x <= .25), say)
})
for (const [name, rules] of [['recorded', {}], ['free', FREE_RULES]]) test(`every combo of the move list works, with time for every press (${name})`, () => {
  for (const who of ['sable', 'mako']) {
    assert.equal(STRINGS[who].length, 5); let least = 0
    STRINGS[who].forEach((ids, n) => { const r = room(who, ids, { rules }), text = `${who} ${ids.join(' ')}`; assert.ok(r, `${text} does not connect`); const tight = Math.min(...r.room); assert.ok(tight >= (n < 2 ? 9 : 5), `${text} leaves only ${tight} steps`); assert.ok(r.damage > 60, text); least = Math.max(least, r.damage) }); assert.ok(least > 250, `${who}: the best does ${least}`)
  }
})
