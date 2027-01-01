// @ts-nocheck
import test from 'node:test'
import assert from 'node:assert/strict'
import { table } from './table.ts'
import { createEvents } from '../src/events.ts'
import { createDrill } from '../src/game/drills.ts'
import { IN } from '../src/sim/limits.ts'
import { STRINGS } from '../src/sim/frames.ts'
import { FIGHTERS } from '../src/sim/moves.ts'
import { play, rhythm } from './strings.ts'

const BASICS = ['walk', 'strike', 'special', 'skill', 'throw', 'super']
for (const who of ['sable', 'mako'])
  test(who + ' advances drills on contact, including a multi-hit ender', async () => {
    const { g, ui, audio, enter, until, memory } = table()
    audio.setMuted(true)
    memory.data.taught.push(...BASICS)
    let cue
    ui.drill = (d) => {
      cue = d
    }
    await enter('training', who)
    until(() => g.match.phase === 'fight')
    const [a, b] = g.match.f
    a.x = a.prevX = -0.425
    b.x = b.prevX = 0.425
    assert.equal(cue.of, 5)
    assert.equal(cue.index, 0, 'training starts with the easiest')
    g.act('train', { name: 'drill', value: 'ground' })
    assert.equal(cue.at, 0)
    assert.equal(cue.of, 0)
    for (const [i, key] of [IN.A, IN.B, IN.C, IN.R | IN.S].entries()) {
      g.tap(0, key)
      g.tick(1 / 60)
      assert.equal(cue.at, i)
      until(() => cue.at === i + 1, 1.5)
    }
    assert.equal(cue.note, 'Complete')
    assert.equal(cue.who, who)
    g.act('train', { name: 'drill', value: 'off' })
    assert.equal(cue, null)
  })

test('air chase waits for a jump and a dropped combo cannot resume halfway', () => {
  const events = createEvents(),
    f = { who: 'sable', kit: 'sable', face: 1 }
  let cue
  const drill = createDrill(events, (d) => {
    cue = d
  })
  drill.start(f, 'air', 'keys')
  const hit = (move, combo) => events.send('hit', { by: 0, move, combo })
  hit('dC', 1)
  assert.equal(cue.at, 1)
  events.send('jump', { side: 0 })
  assert.equal(cue.at, 2)
  hit('jA', 2)
  assert.equal(cue.at, 3)
  events.send('combo', { side: 0, hits: 0 })
  assert.equal(cue.note, 'Too slow')
  hit('jB', 1)
  assert.equal(cue.at, 0)
  f.face = -1
  drill.update(1.3, f, 'pad')
  assert.equal(cue.face, -1)
  assert.equal(cue.device, 'pad')
  assert.equal(cue.note, '')
  drill.start(f, 'sweep', 'pad')
  hit('dA', 1)
  events.send('block', { by: 0 })
  assert.equal(cue.note, 'Blocked')
  assert.equal(cue.at, 0)
})

for (const who of Object.keys(STRINGS))
  test(who + ' is led through all five combos, from the first to the last', () => {
    const events = createEvents(),
      f = { kit: who, face: 1 }
    let cue
    const drill = createDrill(events, (d) => {
      cue = d
    })
    drill.start(f, 'all', 'keys')
    STRINGS[who].forEach((ids, n) => {
      assert.deepEqual([cue.index, cue.at, cue.of, cue.note], [n, 0, 5, ''])
      const waits = rhythm(who, ids)
      assert.ok(waits, ids.join(' '))
      const seen = new Set()
      play(who, ids, waits, {
        hear(name, e) {
          if (!cue.won) {
            events.send(name, e)
            seen.add(cue.at)
          }
        },
      })
      assert.equal(cue.note, n < 4 ? 'Complete' : 'All done', `${who} ${ids.join(' ')}`)
      assert.ok(cue.won)
      assert.deepEqual(
        [...seen].sort(),
        ids
          .map((_, i) => i)
          .concat(ids.length)
          .filter((i) => i || seen.has(0)),
      )
      events.send('hit', { by: 0, move: ids[0], combo: 1 })
      assert.ok(cue.won, 'whoever goes on hammering does not lose the next one')
      drill.update(1.3, f, 'keys')
    })
    assert.equal(cue.index, 0)
  })

test('the way through the combos goes on where it was, another fighter starts at the first', () => {
  const events = createEvents(),
    sable = { kit: 'sable', face: 1 }
  let cue
  const drill = createDrill(events, (d) => {
      cue = d
    }),
    hit = (move, combo, more) => events.send('hit', { by: 0, move, combo, ...more })
  drill.start(sable, 'all', 'keys')
  hit('dA', 1)
  hit('dB', 2)
  drill.update(1.3, sable, 'keys')
  assert.equal(cue.index, 1)
  hit('A', 1)
  hit('C', 2)
  assert.equal(cue.note, 'Wrong blow')
  drill.update(1.3, sable, 'keys')
  hit('A', 1)
  hit('B', 1)
  assert.equal(cue.note, 'Too slow')
  drill.start(sable, 'off', 'keys')
  assert.equal(cue, null)
  drill.start(sable, 'all', 'keys')
  assert.equal(cue.index, 1)
  drill.start({ kit: 'mako', face: 1 }, 'all', 'keys')
  assert.equal(cue.index, 0)
})

test('a hot blow only counts when it is hot', () => {
  const [route, n] = [STRINGS.sable[3], 3],
    events = createEvents(),
    f = { kit: 'sable', face: 1 }
  let cue
  const drill = createDrill(events, (d) => {
    cue = d
  })
  assert.equal(route.at(-1), 'dS+')
  const go = () =>
    route
      .slice(0, 4)
      .forEach((id, i) => events.send('hit', { by: 0, move: FIGHTERS.sable.moves[id].clip, combo: i + 1 }))
  drill.start(f, 'all', 'keys')
  for (let i = 0; i < n; i++) {
    let c = 0
    for (const id of STRINGS.sable[i])
      id === '^' ? events.send('jump', { side: 0 }) : events.send('hit', { by: 0, move: id, combo: ++c })
    drill.update(1.3, f, 'keys')
  }
  assert.equal(cue.index, 3)
  go()
  events.send('hit', { by: 0, move: 'dS', combo: 5 })
  assert.equal(cue.note, 'Wrong blow')
  drill.update(1.3, f, 'keys')
  go()
  events.send('hit', { by: 0, move: 'dS', combo: 5, hot: true })
  assert.equal(cue.note, 'Complete')
})

test('new versus recordings opt in to the prompt window, playback uses the recorded rules', async () => {
  const { g, enter, audio } = table()
  audio.setMuted(true)
  await enter('versus')
  assert.equal(g.match.guidedFinish, true)
  const tape = g.flow.tape
  assert.equal(tape.match.guidedFinish, true)
  g.flow.watch(tape)
  assert.equal(g.match.guidedFinish, true)
  delete tape.match.guidedFinish
  g.flow.watch(tape)
  assert.equal(g.match.guidedFinish, false)
})

const lesson = async (setup = () => {}) => {
  const t = table({ roster: ['sable', 'mako'] })
  t.audio.setMuted(true)
  t.combo = null
  t.ui.drill = (d) => {
    t.combo = d
  }
  setup(t)
  await t.enter('training')
  t.until(() => t.g.match.phase === 'fight')
  t.run(1.5)
  t.press = (codes, long = 0.06) => {
    for (const c of codes) t.key(c)
    t.run(long)
    for (const c of codes) t.key(c, false)
    t.run(1.6)
  }
  t.near = () => {
    const [p, q] = t.g.match.f
    q.x = q.prevX = p.x + 0.7
    p.meter = q.meter = 0
  }
  return t
}
test('a newcomer in the training learns the basics one by one, then the combos come', async () => {
  const t = await lesson(),
    told = []
  assert.equal(t.g.match.f[0].meter, 3, 'the meter is full from the start, still the super comes last')
  for (const [say, codes, long] of [
    [/Walk/, ['KeyD'], 0.5],
    [/Strike/, ['KeyJ']],
    [/Special/, ['KeyU']],
    [/Vanish/, ['KeyA', 'KeyU']],
    [/Throw, up close/, ['KeyO']],
    [/Super: /, ['KeyI']],
  ]) {
    assert.match(t.ui.text, say)
    assert.equal(t.combo, null, 'no combo yet')
    told.push(t.ui.text)
    if (!/Walk/.test(t.ui.text)) t.near()
    if (/Super/.test(t.ui.text)) t.g.match.f[0].meter = 3
    t.press(codes, long)
    t.until(() => t.ui.text !== told.at(-1), 9)
    t.run(1.2)
  }
  assert.equal(t.ui.text, '')
  assert.equal(t.combo?.of, 5)
  assert.equal(t.combo.index, 0)
  for (const id of BASICS) assert.ok(t.memory.data.taught.includes(id), id)
  assert.ok(!t.memory.data.taught.includes('block'), 'that one waits for a real fight')
  t.g.act('pause')
  t.g.act('restart')
  await t.soon()
  t.until(() => t.g.match.phase === 'fight')
  t.run(2)
  assert.equal(t.ui.text, '')
  assert.equal(t.combo?.of, 5, 'and never again')
})
test('the cross skips one, and with the hints switched off or a combo picked the combos come at once', async () => {
  let t = await lesson()
  assert.match(t.ui.text, /Walk/)
  t.g.act('hint')
  t.run(1.5)
  assert.match(t.ui.text, /Strike/)
  assert.equal(t.combo, null)
  t.g.act('pause')
  t.g.act('train', { name: 'drill', value: 'ground' })
  t.g.act('resume')
  t.run(1.5)
  assert.equal(t.ui.text, '')
  assert.equal(t.combo?.index, 1)
  assert.equal(t.combo.of, 0)
  t = await lesson()
  t.g.act('pause')
  t.g.act('set', { name: 'hints', value: false })
  t.g.act('resume')
  t.run(1.5)
  assert.equal(t.ui.text, '')
  assert.equal(t.combo?.of, 5)
  t.g.act('pause')
  t.g.act('set', { name: 'hints', value: true })
  t.g.act('resume')
  t.run(1.5)
  assert.match(t.ui.text, /Walk/, 'switched on again they start from the first one')
  assert.equal(t.combo, null)
  t = await lesson((q) => q.memory.set('hints', false))
  assert.equal(t.ui.text, '')
  assert.equal(t.combo?.of, 5)
})
test('what was understood in a fight does not come again in the training', async () => {
  const t = await lesson((q) => q.memory.data.taught.push('walk', 'strike', 'string'))
  assert.match(t.ui.text, /Special/)
})
