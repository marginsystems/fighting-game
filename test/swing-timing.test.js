import test from 'node:test'
import assert from 'node:assert/strict'
import { createFight } from '../src/audio/fight.js'
import { IN, Match } from '../src/sim/match.js'

// Record scheduled sounds without creating an audio device.
function recorder() {
  const sounds = []
  const { on } = createFight({
    r: () => .5, duck() {},
    play(name, options) { const h = { name, ...options }; sounds.push(h); return h },
    stop(h, at) { h.stopped = at },
  })
  return { sounds, on }
}

// Each steel knock in Rivet Gun should precede its own active frame by 6 ms,
// even if the attack misses.
function rush(answer, hot = false) {
  const { sounds, on } = recorder(), contacts = [], blows = []
  let tick = 0
  const m = new Match('mako', 'sable', { send(name, e) {
    on[name]?.(e, tick / 60)
    if (e.by === 0 && ['hit', 'block', 'parry'].includes(name)) contacts.push({ name, ...e })
  } })
  m.start(); m.fight()
  const [a, b] = m.f
  a.x = -.45; b.x = .45
  if (hot) a.meter = 1
  if (answer === 'ko') b.hp = 1
  for (; tick < 110 && m.phase === 'fight'; tick++) {
    if (!m.stop && !a.stall && a.def?.hits[blows.length]?.from <= a.f) blows.push(tick)
    const guard = answer === 'block' || (answer === 'parry' && tick === 18)
    const counter = answer === 'counter' && tick === 16
    m.step(tick ? 0 : hot ? IN.T : IN.S, guard ? IN.R : counter ? IN.A : 0)
  }
  const knocks = sounds.filter((h) => h.own && h.stopped == null).map((h) => (h.at + .006) * 60)
  assert.equal(knocks.length, blows.length)
  knocks.forEach((tick, i) => assert.ok(Math.abs(tick - blows[i]) < .001, `knock ${i + 1} at ${tick}, expected ${blows[i]}`))
  return { contacts, blows, sounds }
}

for (const answer of ['hit', 'block', 'counter', 'parry']) test(`Rivet Gun follows the real swing frames after a ${answer}`, () => {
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
  assert.ok(!sounds.some((s) => s.at > blows[0] / 60 && (s.own || s.name.startsWith('whoosh_')) && s.stopped == null))
})

test('Blackout reschedules only the remaining slash when contact is late', () => {
  const { on, sounds } = recorder()
  on.swing({ side: 0, who: 'sable', move: 'fS', special: true }, 0)
  // The second slash landed at frame 19. The third starts its rush after
  // four frozen steps, regardless of how much wall time has passed.
  on.swingPause({ side: 0, frame: 19, next: 2, wait: 4 }, 3)
  const tail = sounds.filter((h) => h.at >= 3)
  assert.deepEqual(tail.map((h) => h.name), ['whoosh_heavy', 'blade_air'])
  assert.equal(tail[0].at, 3 + 4 / 60)
  assert.equal(tail[1].at, tail[0].at + .02)
})
