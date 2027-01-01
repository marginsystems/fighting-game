import test from 'node:test'
import assert from 'node:assert/strict'
import { createFight } from '../src/audio/fight.ts'
import { IN } from '../src/sim/limits.ts'
import { Match } from '../src/sim/match.ts'

import type { AudioEvents, Handlers } from '../src/audio/contracts.ts'
import type { EventName } from '../src/events.ts'
import { createEvents } from '../src/events.ts'
import { desk } from './sound.ts'

function recorder() {
  const M = desk()
  return { sounds: M.sounds, on: createFight(M).on }
}

type Contact = { name: 'hit' | 'block' | 'parry'; counter?: boolean; dead?: boolean }

function rush(answer: string, hot = false) {
  const { sounds, on } = recorder(),
    contacts: Contact[] = [],
    blows: number[] = []
  let tick = 0
  const events = createEvents()
  const handlers: Handlers = on
  function dispatch<K extends EventName>(name: K, e: AudioEvents[K]) {
    handlers[name]?.(e, tick / 60)
  }
  events.on('*', (...[e, name]) => {
    dispatch(name, e)
    if ((name === 'hit' || name === 'block' || name === 'parry') && e.by === 0) contacts.push({ name, ...e })
  })
  const m = new Match('mako', 'sable', events)
  m.start()
  m.fight()
  const [a, b] = m.f
  a.x = -0.45
  b.x = 0.45
  if (hot) a.meter = 1
  if (answer === 'ko') b.hp = 1
  for (; tick < 110 && m.phase === 'fight'; tick++) {
    if (!m.stop && !a.stall && (a.def?.hits[blows.length]?.from ?? Infinity) <= a.f) blows.push(tick)
    const guard = answer === 'block' || (answer === 'parry' && tick === 18)
    const counter = answer === 'counter' && tick === 16
    m.step(tick ? 0 : hot ? IN.T : IN.S, guard ? IN.R : counter ? IN.A : 0)
  }
  const knocks = sounds.filter((h) => h.own && h.stop == null).map((h) => (h.at + 0.006) * 60)
  assert.equal(knocks.length, blows.length)
  knocks.forEach((tick, i) =>
    assert.ok(Math.abs(tick - blows[i]) < 0.001, `knock ${i + 1} at ${tick}, expected ${blows[i]}`),
  )
  return { contacts, blows, sounds }
}

for (const answer of ['hit', 'block', 'counter', 'parry'])
  test(`Rivet Gun follows the real swing frames after a ${answer}`, () => {
    const { contacts, blows } = rush(answer)
    assert.equal(blows.length, 4)
    assert.equal(contacts[0].name, answer === 'counter' ? 'hit' : answer)
    if (answer === 'counter') assert.ok(contacts[0].counter)
  })

test('the faster metered wind-up stays in sync through repeated blocks', () => {
  const { contacts, blows } = rush('block', true)
  assert.ok(blows[0] < 18)
  assert.equal(contacts.filter((c) => c.name === 'block').length, 4)
})

test('an early knockout cancels all remaining swings', () => {
  const { contacts, blows, sounds } = rush('ko')
  assert.ok(contacts[0].dead)
  assert.equal(blows.length, 1)
  assert.ok(!sounds.some((s) => s.at > blows[0] / 60 && (s.own || s.name.startsWith('whoosh_')) && s.stop == null))
})

test('Blackout reschedules only the remaining slash when contact is late', () => {
  const { on, sounds } = recorder()
  on.swing({ side: 0, who: 'sable', kit: 'sable', move: 'fS', id: 'fS', x: 0, y: 0, hot: false, special: true }, 0)
  on.swingPause({ side: 0, frame: 19, next: 2, wait: 4 }, 3)
  const tail = sounds.filter((h) => h.at >= 3)
  assert.deepEqual(
    tail.map((h) => h.name),
    ['whoosh_heavy', 'blade_air'],
  )
  assert.equal(tail[0].at, 3 + 4 / 60)
  assert.equal(tail[1].at, tail[0].at + 0.02)
})
