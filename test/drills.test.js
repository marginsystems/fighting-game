import test from 'node:test'
import assert from 'node:assert/strict'
import { table } from './table.js'
import { createEvents } from '../src/events.js'
import { createDrill } from '../src/game/drills.js'
import { IN } from '../src/sim/match.js'

for (const who of ['sable', 'mako']) test(who + ' advances drills on contact, including a multi-hit ender', async () => {
  const { g, ui, audio, enter, until } = table()
  audio.setMuted(true)
  let cue
  ui.drill = (d) => { cue = d }
  await enter('training', who)
  until(() => g.match.phase === 'fight')
  const [a, b] = g.match.f
  a.x = a.prevX = -.425; b.x = b.prevX = .425
  assert.equal(cue.at, 0)
  for (const [i, key] of [IN.A, IN.B, IN.C, IN.R | IN.S].entries()) {
    g.tap(0, key); g.tick(1 / 60)
    assert.equal(cue.at, i)
    until(() => cue.at === i + 1, 1.5)
  }
  assert.equal(cue.note, 'Complete')
  assert.equal(cue.who, who)
  g.act('train', { name: 'drill', value: 'off' })
  assert.equal(cue, null)
})

test('air chase waits for a jump and a dropped combo cannot resume halfway', () => {
  const events = createEvents(), f = { who: 'sable', kit: 'sable', face: 1 }
  let cue
  const drill = createDrill(events, (d) => { cue = d })
  drill.start(f, 'air', 'keys')
  const hit = (move, combo) => events.send('hit', { by: 0, move, combo })
  hit('dC', 1); assert.equal(cue.at, 1)
  events.send('jump', { side: 0 }); assert.equal(cue.at, 2)
  hit('jA', 2); assert.equal(cue.at, 3)
  events.send('combo', { side: 0, hits: 0 }); assert.equal(cue.note, 'Dropped')
  hit('jB', 1); assert.equal(cue.at, 0)
  f.face = -1; drill.update(1.3, f, 'pad')
  assert.equal(cue.face, -1); assert.equal(cue.device, 'pad'); assert.equal(cue.note, '')
  drill.start(f, 'sweep', 'pad')
  hit('dA', 1); events.send('block', { by: 0 })
  assert.equal(cue.note, 'Blocked'); assert.equal(cue.at, 0)
})

test('new versus recordings opt in to the prompt window, playback uses the recorded rules', async () => {
  const { g, enter, audio } = table()
  audio.setMuted(true)
  await enter('versus')
  assert.equal(g.match.guidedFinish, true)
  const tape = g.flow.tape
  assert.equal(tape.match.guidedFinish, true)
  g.flow.watch(tape); assert.equal(g.match.guidedFinish, true)
  delete tape.match.guidedFinish
  g.flow.watch(tape); assert.equal(g.match.guidedFinish, false)
})
