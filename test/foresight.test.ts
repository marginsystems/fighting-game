import test from 'node:test'
import assert from 'node:assert/strict'
import { createEvents } from '../src/events.ts'
import { Match } from '../src/sim/match.ts'
import { beginMove, runAttack } from '../src/sim/attack.ts'
import { STRINGS } from '../src/sim/frames.ts'
import { rhythm } from './strings.ts'
import { duel } from './duel.ts'

function ring(foe = 'mako', gap = 1.1) {
  const events = createEvents(),
    reads: string[] = [],
    m = new Match('grok', foe, events, { finishers: false })
  events.on('parry', (e) => {
    if (e.read) reads.push(e.read)
  })
  m.start(1)
  m.fight()
  const [g, o] = m.f
  const place = () => {
    g.go('idle', { y: 0, vx: 0, vy: 0, face: 1 })
    o.go('idle', { y: 0, vx: 0, vy: 0, face: -1, dealt: 0, worn: 0 })
    g.dealt = g.worn = 0
    o.launched = 0
    g.x = g.prevX = -gap / 2
    o.x = o.prevX = gap / 2
  }
  place()
  const run = (n: number) => {
    const seen = new Set<string>()
    for (let i = 0; i < n; i++) {
      m.step(0, 0)
      if (g.id) seen.add(g.id)
    }
    return seen
  }
  const meet = (id: string, wait = 0) => {
    beginMove(m, g, 'bS')
    run(wait)
    beginMove(m, o, id)
    return run(70)
  }
  return { m, g, o, reads, place, run, meet }
}

test('Grok answers high, middle and low blows each in its own way', () => {
  for (const [id, dodge, answer] of [
    ['A', 'rDuck', 'rHigh'],
    ['fS', 'rSlip', 'rMid'],
    ['dA', 'rHop', 'rLow'],
  ]) {
    const { g, o, meet } = ring()
    const seen = meet(id, id === 'A' ? 2 : 0)
    assert.ok(seen.has(dodge) && seen.has(answer), `${id}: ${[...seen].join()}`)
    assert.equal(g.hp, g.max)
    assert.ok(o.hp < o.max, `${answer} lands`)
  }
})

test('a blow he has caught before is caught later and answered harder', () => {
  const { g, o, meet, place, reads } = ring()
  meet('A', 2)
  const first = o.max - o.hp
  assert.deepEqual(g.learned, ['A'])
  place()
  o.hp = o.max
  const seen = meet('A', 28)
  assert.deepEqual(reads, ['new', 'known'])
  assert.ok(seen.has('rHigh!'))
  assert.ok(o.max - o.hp > first)
})

test('a stance nobody strikes leaves him open, and a throw goes through it', () => {
  const late = ring()
  late.meet('A', 30)
  assert.ok(late.g.hp < late.g.max)
  const held = ring('mako', 0.9)
  beginMove(held.m, held.g, 'bS')
  beginMove(held.m, held.o, 'G')
  for (let i = 0; i < 20 && !held.m.cinema; i++) {
    assert.equal(held.g.id, 'bS')
    held.run(1)
  }
  assert.deepEqual(held.reads, [])
  assert.equal(held.g.state, 'held')
  assert.equal(held.m.cinema?.id, 'throwMako')
  assert.equal(held.m.cinema?.by, 1)
  held.run(300)
  assert.ok(held.g.hp < held.g.max)
})

test('what flies at him flies back', () => {
  const { m, g, o, run, reads } = ring('sable', 3)
  beginMove(m, o, 'S')
  run(14)
  beginMove(m, g, 'bS')
  run(80)
  assert.deepEqual(reads, ['new'])
  assert.equal(g.hp, g.max)
  assert.ok(o.hp < o.max)
})

test('his super is a row of six blows', () => {
  const { m, g, o, run } = ring()
  g.meter = 3
  beginMove(m, g, 'T')
  const seen = run(200)
  assert.ok(seen.has('T6'), [...seen].join())
  assert.ok(o.max - o.hp > 220, String(o.max - o.hp))
})

test('every combo of his connects', () => {
  for (const ids of STRINGS.grok) assert.ok(rhythm('grok', ids), ids.join(' '))
})

test('the computer reads blows with him', () => {
  let caught = 0
  for (let i = 0; i < 4; i++)
    duel(
      { who: 'grok', level: 4, seed: i + 1 },
      { who: 'mako', level: 4, seed: i + 9 },
      {
        watch: (m) => {
          if (m.f[0].id === 'rDuck' || m.f[0].id === 'rSlip' || m.f[0].id === 'rHop') caught++
        },
      },
    )
  assert.ok(caught > 0)
})

test('his super carries on through a foe in the air and keeps the last blow for the end', () => {
  for (const foe of ['mako', 'sable', 'bram', 'vesper'])
    for (const wait of [0, 6, 12]) {
      const { m, g, o, run } = ring(foe, 0.9)
      g.meter = 3
      beginMove(m, g, 'dC')
      for (let i = 0; i < 30 && !g.landed; i++) m.step(0, 0)
      assert.equal(o.state, 'float')
      run(wait + 12)
      beginMove(m, g, 'T')
      o.hp = 60
      const seen = run(260)
      assert.ok(seen.has('T6'), `${foe} ${wait}: ${[...seen].join()}`)
      assert.equal(o.hp, 0, `${foe} ${wait}`)
    }
})

test('a super goes through his stance', () => {
  for (const foe of ['grok', 'ranger']) {
    const { m, g, o, run, reads } = ring(foe, 1.2)
    o.meter = 3
    beginMove(m, o, 'T')
    for (let i = 0; i < 80 && o.f < 8; i++) m.step(0, 0)
    beginMove(m, g, 'bS')
    run(60)
    assert.deepEqual(reads, [], foe)
    assert.ok(g.hp < g.max, foe)
  }
})

test('the drive of his super waits for a foe overhead and goes on when the foe is far behind', () => {
  const speed = (ahead: number, y: number) => {
    const { m, g, o } = ring()
    g.meter = 3
    beginMove(m, g, 'T')
    g.f = g.seen = 8
    o.x = g.x + ahead
    o.y = y
    runAttack(m, g, o, true)
    return g.vx
  }
  assert.ok(speed(2, 0) > 0)
  assert.equal(speed(0.8, 1.5), 0)
  assert.equal(speed(-0.2, 1.5), 0)
  assert.ok(speed(-1, 0) > 0)
})
