import { createEvents, type HitEvent, type EventMap } from '../src/events.ts'
import type { Rules } from '../src/sim/types.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { Match } from '../src/sim/match.ts'
import { IN } from '../src/sim/limits.ts'
import { CINEMA, CINEMA_RECORDED, FREE_RULES } from '../src/sim/moves.ts'

function sequence(who: string, rules: Rules, first: number) {
  const hits: HitEvent[] = [],
    counts: EventMap['combo'][] = [],
    events = createEvents()
  events.on('hit', (e) => hits.push(e))
  events.on('combo', (e) => counts.push(e))
  const m = new Match(who, who === 'sable' ? 'mako' : 'sable', events, rules)
  m.start()
  m.fight()
  const [p, q] = m.f
  p.meter = 3
  p.x = p.prevX = -0.4
  q.x = q.prevX = 0.4
  m.step(first, 0)
  let cancel = first === IN.A
  for (let i = 0; i < 480; i++) {
    const superNow = cancel && hits.length > 0
    m.step(superNow ? IN.T : 0, 0)
    if (superNow) cancel = false
  }
  let damage = 0
  const expected = hits.map((h, i) => {
    assert.equal(h.combo, i + 1, 'the result counts each strike once')
    damage += h.dmg
    return { side: 0, hits: i + 1, dmg: damage }
  })
  assert.equal(q.max - q.hp, damage)
  assert.deepEqual(counts, [...expected.slice(1), { side: 0, hits: 0 }], 'the HUD starts at two and clears on recovery')
  assert.equal(p.comboDamage, 0)
  return hits
}

for (const [cast, rules] of [
  ['arcade', { scenes: CINEMA_RECORDED }],
  ['free', { ...FREE_RULES, scenes: CINEMA }],
] as const) {
  for (const who of ['sable', 'mako']) {
    test(`${cast} ${who} throws count the impacts without an extra hit for the grab`, () => {
      const scene = who === 'sable' ? 'throwSable' : 'throwMako'
      for (const key of who === 'sable' ? [IN.G] : [IN.G, IN.R | IN.G]) {
        const hits = sequence(who, rules, key)
        assert.equal(hits.length, rules.scenes[scene].hits.length)
        assert.ok(hits.every((h) => h.scene === scene))
      }
    })
    test(`${cast} ${who} supers keep the count both alone and after a light`, () => {
      const scene = who === 'sable' ? 'lastlight' : 'steelmill'
      for (const key of [IN.T, IN.A]) {
        const hits = sequence(who, rules, key),
          lead = key === IN.A ? 1 : 0
        assert.ok(hits[lead].opener)
        assert.equal(hits.length, lead + 1 + rules.scenes[scene].hits.length)
      }
    })
  }
}
