import type { FighterId } from '../src/sim/types.ts'
import type { Training } from '../src/ui/contracts.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { practiceFrom } from '../src/game/practice.ts'
import { createPartner } from '../src/game/training.ts'
import { createEvents } from '../src/events.ts'
import { FREE_RULES } from '../src/sim/moves.ts'
import { EDGE, IN } from '../src/sim/limits.ts'
import { Match } from '../src/sim/match.ts'
import { ROSTER } from '../src/fighter/roster.ts'
import { table } from './table.ts'

const { L, R, D, A, B, C } = IN

function spar(
  foe: FighterId,
  does: Training['dummy'],
  guard: Training['guard'],
  free = false,
  me: FighterId = 'sable',
) {
  const events = createEvents(),
    m = new Match(me, foe, events, { training: true, rounds: 1e9, ...(free && FREE_RULES) }),
    partner = createPartner(),
    heard: string[] = []
  partner.does = does
  partner.guard = guard
  for (const type of ['hit', 'block', 'parry', 'throw'] as const)
    events.on(type, (e) => {
      heard.push(type + e.side)
    })
  m.start()
  m.fight()
  const [p, q] = m.f
  const place = (gap: number) => {
    p.x = p.prevX = -gap / 2
    q.x = q.prevX = gap / 2
  }
  const step = (keys: number) => m.step(keys, partner.read(q, p, m))
  return { m, p, q, heard, place, step, partner }
}
const strikes = (s: ReturnType<typeof spar>, keys: number, times: number, gap = 1) => {
  for (let n = 0; n < times; n++) {
    for (let t = 0; t < 90; t++) s.step(0)
    s.place(gap)
    for (let t = 0; t < 50; t++) s.step(t < 2 ? keys : 0)
  }
}

test('the partner of every fighter blocks high and low when it should, and nothing when it should not', () => {
  for (const free of [false, true])
    for (const who of ROSTER) {
      for (const keys of [A, D | B, D | A]) {
        const always = spar(who, 'stand', 'always', free)
        strikes(always, keys, 3)
        assert.ok(always.heard.length >= 3, `${who} ${keys} ${always.heard.join()}`)
        assert.deepEqual([...new Set(always.heard)], ['block1'], `${who} ${keys}`)
      }
      const never = spar(who, 'stand', 'never', free)
      strikes(never, A, 3)
      assert.deepEqual([...new Set(never.heard)], ['hit1'], who)
    }
})

test('a crouching partner who blocks stands up against a blow from above', () => {
  const s = spar('mako', 'crouch', 'always')
  const over = Object.entries(s.p.d.moves).find(([, move]) => move.hits.some((h) => h.level === 'over'))
  assert.ok(over)
  strikes(s, C, 2)
  assert.ok(s.heard.length && s.heard.every((event) => event === 'block1'), s.heard.join())
  strikes(s, 0, 1)
  assert.equal(s.q.state, 'crouch')
})

test('a partner who blocks stays on the spot while nobody strikes', () => {
  const s = spar('mako', 'stand', 'always')
  s.place(1.2)
  const { x } = s.q
  for (let t = 0; t < 300; t++) s.step(0)
  assert.ok(Math.abs(s.q.x - x) < 0.01)
})

test('now and then is decided once for a string, after a hit begins with the second blow', () => {
  const s = spar('mako', 'stand', 'mixed')
  strikes(s, A, 30)
  const blocks = s.heard.filter((event) => event === 'block1').length,
    hits = s.heard.filter((event) => event === 'hit1').length
  assert.ok(blocks >= 8 && hits >= 8, `${blocks} blocked, ${hits} hit`)
  const late = spar('mako', 'stand', 'after')
  late.place(1)
  for (let t = 0; t < 120; t++) late.step(t % 30 < 2 ? A : 0)
  assert.equal(late.heard[0], 'hit1')
  assert.ok(late.heard.includes('block1'), late.heard.join())
})

test('the partner who grabs walks up and takes hold, for every fighter', () => {
  for (const free of [false, true])
    for (const who of ROSTER) {
      const s = spar(who, 'throw', 'never', free)
      s.place(2.4)
      for (let t = 0; t < 500 && !s.heard.includes('throw1'); t++) s.step(0)
      assert.ok(s.heard.includes('throw1') && !s.heard.includes('throw0'), `${who} ${s.heard.join()}`)
    }
})

test('a recording plays again and again, mirrored when the partner looks the other way', () => {
  const partner = createPartner(),
    m = new Match('sable', 'mako', createEvents(), { training: true, rounds: 1e9 }),
    [p, q] = m.f
  m.start()
  m.fight()
  partner.does = 'replay'
  for (const keys of [L, L | A, 0]) assert.ok(partner.record(keys, -1))
  partner.again()
  const read = (face: 1 | -1) => {
    q.face = face
    return partner.read(q, p, m)
  }
  assert.deepEqual([read(-1), read(-1), read(-1)], [L, L | A, 0])
  for (let t = 0; t < 45; t++) assert.equal(read(-1), 0)
  assert.deepEqual([read(1), read(1), read(1)], [R, R | A, 0])
  for (let t = 3; t < 600; t++) partner.record(A, 1)
  assert.equal(partner.record(A, 1), false)
  assert.equal(partner.tape.length, 600)
})

test('training: what was chosen for the partner is there again after a reload, nonsense is not', async () => {
  const kept = {},
    t = table({ kept })
  await t.enter('training')
  t.g.act('train', { name: 'guard', value: 'always' })
  t.g.act('train', { name: 'boxes', value: true })
  t.g.act('train', { name: 'dummy', value: 'replay' })
  const { training } = table({ kept }).memory.data
  assert.equal(training.guard, 'always')
  assert.equal(training.boxes, true)
  assert.equal(training.dummy, 'stand', 'a recording is gone after a reload')
  assert.deepEqual(practiceFrom({ guard: 'sometimes', dummy: 3, refill: 'no', toString: true }), practiceFrom(null))
})

test('training: Space puts both back, in the middle or in the corner that is held', async () => {
  const t = table({})
  await t.enter('training')
  t.run(1)
  const m = t.g.match,
    [p, q] = m.f
  const middle = [p.x, q.x]
  p.x = p.prevX = 2
  p.hp = 10
  p.meter = 1
  t.memory.data.training.meter = false
  t.g.act('train', { name: 'meter', value: false })
  t.tap('Space')
  t.run(0.05)
  assert.deepEqual([p.x, q.x], middle)
  assert.equal(p.hp, p.max)
  assert.equal(p.meter, 1)
  assert.equal(m.phase, 'fight')
  t.key('KeyD', true)
  t.run(0.1)
  t.tap('Space')
  t.key('KeyD')
  t.run(0.05)
  assert.ok(q.x > EDGE - 0.1 && p.x > EDGE - 1.5 && p.x < q.x, `${p.x} ${q.x}`)
  t.g.act('pause')
  t.g.act('reset')
  t.run(0.05)
  assert.equal(t.g.paused, false)
  assert.deepEqual([p.x, q.x], middle)
})

test('training: the player moves the partner for a recording, then the partner does it alone', async () => {
  const t = table({})
  await t.enter('training')
  t.run(1)
  const [p, q] = t.g.match.f
  t.g.act('pause')
  t.g.act('record')
  assert.equal(t.g.paused, false)
  assert.match(t.ui.toasted ?? '', /Recording.*Space/)
  const at = [p.x, q.x]
  t.key('KeyA', true)
  t.run(0.4)
  t.key('KeyA')
  t.run(0.1)
  assert.ok(Math.abs(p.x - at[0]) < 0.01, 'the player stands still')
  assert.ok(q.x < at[1] - 0.1, 'the partner walks')
  t.tap('Space')
  t.run(0.05)
  assert.match(t.ui.toasted ?? '', /Saved/)
  assert.equal(t.memory.data.training.dummy, 'replay')
  t.run(0.5)
  assert.ok(q.x < at[1] - 0.1, 'the partner repeats it')
  t.g.act('pause')
  t.g.act('record')
  t.run(0.2)
  t.tap('Space')
  assert.match(t.ui.toasted ?? '', /Nothing/)
  t.g.act('pause')
  t.g.act('resume')
  assert.match(t.ui.toasted ?? '', /Choose Record partner/)
  t.g.act('train', { name: 'dummy', value: 'stand' })
  t.g.act('pause')
  t.g.act('record')
  t.key('KeyA', true)
  t.run(10.1)
  t.key('KeyA')
  assert.match(t.ui.toasted ?? '', /Saved/, 'ten seconds are enough')
  t.g.act('record')
  t.key('KeyA', true)
  t.run(0.3)
  t.key('KeyA')
  t.g.match.phase = 'ending'
  t.run(0.05)
  assert.match(t.ui.toasted ?? '', /Saved/, 'a round that ends also ends the recording')
  assert.equal(t.g.flow.tape, null, 'a training is no replay')
  assert.equal(t.memory.data.training.dummy, 'replay')
})
