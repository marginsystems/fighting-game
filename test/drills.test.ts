import { present } from './present.ts'
import type { DrillProgress } from '../src/ui/contracts.ts'
import type { HitEvent } from '../src/events.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { table, type Table } from './table.ts'
import { createEvents } from '../src/events.ts'
import { createDrill } from '../src/game/drills.ts'
import { createMemory } from '../src/game/settings.ts'
import { IN } from '../src/sim/limits.ts'
import { STRINGS } from '../src/sim/frames.ts'
import { FIGHTERS } from '../src/sim/moves.ts'
import { play, rhythm } from './strings.ts'

const impact = { x: 0, y: 1, dir: 1, side: 1, kind: 'solid' } as const
const BASICS = ['walk', 'strike', 'special', 'skill', 'throw', 'super']
for (const who of ['sable', 'mako'])
  test(who + ' advances drills on contact, including a multi-hit ender', async () => {
    const { g, ui, audio, enter, until, memory } = table()
    audio.setMuted(true)
    memory.data.taught.push(...BASICS)
    let shown: DrillProgress | null = null
    const cue = () => present(shown)
    ui.drill = (d) => {
      shown = d
    }
    await enter('training', who)
    until(() => g.match.phase === 'fight')
    const [a, b] = g.match.f
    a.x = a.prevX = -0.425
    b.x = b.prevX = 0.425
    assert.equal(cue().of, 5)
    assert.equal(cue().index, 0, 'training starts with the easiest')
    g.act('train', { name: 'drill', value: '2' })
    assert.equal(cue().at, 0)
    assert.equal(cue().of, 0)
    for (const [i, key] of [IN.A, IN.B, IN.C, IN.R | IN.S].entries()) {
      g.tap(0, key)
      g.tick(1 / 60)
      assert.equal(cue().at, i)
      until(() => cue().at === i + 1, 1.5)
    }
    assert.equal(cue().note, 'Complete')
    assert.equal(cue().who, who)
    g.act('train', { name: 'drill', value: 'off' })
    assert.equal(shown, null)
  })

test('air chase waits for a jump and a dropped combo cannot resume halfway', () => {
  const events = createEvents(),
    f = { who: 'sable', kit: 'sable', face: 1 }
  let shown: DrillProgress | null = null
  const cue = () => present(shown)
  const drill = createDrill(events, (d) => {
    shown = d
  })
  drill.start(f, '3', 'keys')
  const hit = (move: string, combo: number) => events.send('hit', { ...impact, dmg: 30, by: 0, move, combo })
  hit('dC', 1)
  assert.equal(cue().at, 1)
  events.send('jump', { side: 0, x: 0, wall: false })
  assert.equal(cue().at, 2)
  hit('jA', 2)
  assert.equal(cue().at, 3)
  events.send('combo', { side: 0, hits: 0 })
  assert.equal(cue().note, 'Too slow')
  hit('jB', 1)
  assert.equal(cue().at, 0)
  f.face = -1
  drill.update(1.3, f, 'pad')
  assert.equal(cue().face, -1)
  assert.equal(cue().device, 'pad')
  assert.equal(cue().note, '')
  drill.start(f, '1', 'pad')
  hit('dA', 1)
  events.send('block', { ...impact, by: 0, move: 'dA' })
  assert.equal(cue().note, 'Blocked')
  assert.equal(cue().at, 0)
})

for (const who of Object.keys(STRINGS))
  test(who + ' is led through all five combos, from the first to the last', () => {
    const events = createEvents(),
      f = { kit: who, face: 1 }
    let shown: DrillProgress | null = null
    const cue = () => present(shown)
    const drill = createDrill(events, (d) => {
      shown = d
    })
    drill.start(f, 'all', 'keys')
    STRINGS[who].forEach((ids, n) => {
      assert.deepEqual([cue().index, cue().at, cue().of, cue().note], [n, 0, 5, ''])
      const waits = rhythm(who, ids)
      assert.ok(waits, ids.join(' '))
      const seen = new Set()
      play(who, ids, waits, {
        hear(name, e) {
          if (!cue().won) {
            events.send(name, e)
            seen.add(cue().at)
          }
        },
      })
      assert.equal(cue().note, n < 4 ? 'Complete' : 'All done', `${who} ${ids.join(' ')}`)
      assert.ok(cue().won)
      assert.deepEqual(
        [...seen].sort(),
        ids
          .map((_, i) => i)
          .concat(ids.length)
          .filter((i) => i || seen.has(0)),
      )
      events.send('hit', { ...impact, dmg: 30, by: 0, move: ids[0], combo: 1 })
      assert.ok(cue().won, 'whoever goes on hammering does not lose the next one')
      drill.update(1.3, f, 'keys')
    })
    assert.equal(cue().index, 0)
  })

test('the way through the combos goes on where it was, another fighter starts at the first', () => {
  const events = createEvents(),
    sable = { kit: 'sable', face: 1 }
  let shown: DrillProgress | null = null
  const cue = () => present(shown)
  const drill = createDrill(events, (d) => {
      shown = d
    }),
    hit = (move: string, combo: number, more: Partial<HitEvent> = {}) =>
      events.send('hit', { ...impact, dmg: 30, by: 0, move, combo, ...more })
  drill.start(sable, 'all', 'keys')
  hit('dA', 1)
  hit('dB', 2)
  drill.update(1.3, sable, 'keys')
  assert.equal(cue().index, 1)
  hit('A', 1)
  hit('C', 2)
  assert.equal(cue().note, 'Wrong blow')
  drill.update(1.3, sable, 'keys')
  hit('A', 1)
  hit('B', 1)
  assert.equal(cue().note, 'Too slow')
  drill.start(sable, 'off', 'keys')
  assert.equal(shown, null)
  drill.start(sable, 'all', 'keys')
  assert.equal(cue().index, 1)
  drill.start({ kit: 'mako', face: 1 }, 'all', 'keys')
  assert.equal(cue().index, 0)
})

test('every combo can be chosen alone, and its name is its place in the list', () => {
  for (const who of Object.keys(STRINGS)) {
    let shown: DrillProgress | null = null
    const drill = createDrill(createEvents(), (d) => {
      shown = d
    })
    for (const [i, route] of STRINGS[who].entries()) {
      drill.start({ kit: who, face: 1 }, `${i + 1}`, 'keys')
      assert.deepEqual([present<DrillProgress>(shown).index, present<DrillProgress>(shown).of], [i, 0])
      assert.equal(STRINGS[who][present<DrillProgress>(shown).index], route)
    }
    assert.equal(STRINGS[who].length, 5)
  }
})

test('a combo that was done is kept, and the way through them begins at the first that was not', () => {
  const events = createEvents(),
    done: string[] = ['sable2'],
    sable = { kit: 'sable', face: 1 }
  let shown: DrillProgress | null = null,
    saves = 0
  const show = (d: DrillProgress | null) => {
      shown = d
    },
    cue = () => present<DrillProgress>(shown),
    kept = { done, save: () => saves++ }
  const drill = createDrill(events, show, kept)
  drill.start(sable, 'all', 'keys')
  assert.equal(cue().index, 0)
  for (let n = 0; n < 2; n++) {
    drill.start(sable, '1', 'keys')
    for (const [i, move] of ['dA', 'dB'].entries())
      events.send('hit', { ...impact, dmg: 30, by: 0, move, combo: i + 1 })
  }
  assert.deepEqual(done, ['sable2', 'sable1'])
  assert.equal(saves, 1)
  createDrill(createEvents(), show, kept).start(sable, 'all', 'keys')
  assert.equal(cue().index, 2)
  const box: Record<string, string> = {},
    store = {
      getItem: (key: string) => box[key] ?? null,
      setItem: (key: string, value: string) => {
        box[key] = value
      },
    }
  const memory = createMemory(store)
  memory.data.combos.push('sable1', 'sable9', 'nobody1')
  memory.save()
  assert.deepEqual(createMemory(store).data.combos, ['sable1'])
})

test('a hot blow only counts when it is hot', () => {
  const [route, n] = [STRINGS.sable[3], 3],
    events = createEvents(),
    f = { kit: 'sable', face: 1 }
  let shown: DrillProgress | null = null
  const cue = () => present(shown)
  const drill = createDrill(events, (d) => {
    shown = d
  })
  assert.equal(route.at(-1), 'dS+')
  const go = () =>
    route
      .slice(0, 4)
      .forEach((id, i) =>
        events.send('hit', { ...impact, dmg: 30, by: 0, move: FIGHTERS.sable.moves[id].clip, combo: i + 1 }),
      )
  drill.start(f, 'all', 'keys')
  for (let i = 0; i < n; i++) {
    let c = 0
    for (const id of STRINGS.sable[i])
      if (id === '^') events.send('jump', { side: 0, x: 0, wall: false })
      else events.send('hit', { ...impact, dmg: 30, by: 0, move: id, combo: ++c })
    drill.update(1.3, f, 'keys')
  }
  assert.equal(cue().index, 3)
  go()
  events.send('hit', { ...impact, dmg: 30, by: 0, move: 'dS', combo: 5 })
  assert.equal(cue().note, 'Wrong blow')
  drill.update(1.3, f, 'keys')
  go()
  events.send('hit', { ...impact, dmg: 30, by: 0, move: 'dS', combo: 5, hot: true })
  assert.equal(cue().note, 'Complete')
})

test('new versus recordings opt in to the prompt window, playback uses the recorded rules', async () => {
  const { g, enter, audio } = table()
  audio.setMuted(true)
  await enter('versus')
  assert.equal(g.match.guidedFinish, true)
  const tape = present(g.flow.tape)
  assert.ok(tape.match)
  assert.equal(tape.match.guidedFinish, true)
  g.flow.watch(tape)
  assert.equal(g.match.guidedFinish, true)
  delete tape.match.guidedFinish
  g.flow.watch(tape)
  assert.equal(g.match.guidedFinish, false)
})

const lesson = async (setup: (t: Table) => void = () => {}) => {
  const t = table({ roster: ['sable', 'mako'] })
  t.audio.setMuted(true)
  let combo: DrillProgress | null = null
  t.ui.drill = (d) => {
    combo = d
  }
  setup(t)
  await t.enter('training')
  t.until(() => t.g.match.phase === 'fight')
  t.run(1.5)
  const press = (codes: readonly string[], long = 0.06) => {
    for (const c of codes) t.key(c)
    t.run(long)
    for (const c of codes) t.key(c, false)
    t.run(1.6)
  }
  const near = () => {
    const [p, q] = t.g.match.f
    q.x = q.prevX = p.x + 0.7
    p.meter = q.meter = 0
  }
  return Object.assign(t, { combo: () => combo, press, near })
}
test('a newcomer in the training learns the basics one by one, then the combos come', async () => {
  const t = await lesson(),
    told: string[] = []
  assert.equal(t.g.match.f[0].meter, 3, 'the meter is full from the start, still the super comes last')
  for (const [say, codes, long] of [
    [/Walk/, ['KeyD'], 0.5],
    [/Strike/, ['KeyJ']],
    [/Special/, ['KeyU']],
    [/Vanish/, ['KeyA', 'KeyU']],
    [/Throw, up close/, ['KeyO']],
    [/Super: /, ['KeyI']],
  ] as const) {
    assert.match(t.ui.text, say)
    assert.equal(t.combo(), null, 'no combo yet')
    told.push(t.ui.text)
    if (!/Walk/.test(t.ui.text)) t.near()
    if (/Super/.test(t.ui.text)) t.g.match.f[0].meter = 3
    t.press(codes, long)
    t.until(() => t.ui.text !== told.at(-1), 9)
    t.run(1.2)
  }
  assert.equal(t.ui.text, '')
  assert.equal(t.combo()?.of, 5)
  assert.equal(present(t.combo()).index, 0)
  for (const id of BASICS) assert.ok(t.memory.data.taught.includes(id), id)
  assert.ok(!t.memory.data.taught.includes('block'), 'that one waits for a real fight')
  t.g.act('pause')
  t.g.act('restart')
  await t.soon()
  t.until(() => t.g.match.phase === 'fight')
  t.run(2)
  assert.equal(t.ui.text, '')
  assert.equal(t.combo()?.of, 5, 'and never again')
})
test('the cross skips one, and with the hints switched off or a combo picked the combos come at once', async () => {
  let t = await lesson()
  assert.match(t.ui.text, /Walk/)
  t.g.act('hint')
  t.run(1.5)
  assert.match(t.ui.text, /Strike/)
  assert.equal(t.combo(), null)
  t.g.act('pause')
  t.g.act('train', { name: 'drill', value: '2' })
  t.g.act('resume')
  t.run(1.5)
  assert.equal(t.ui.text, '')
  assert.equal(t.combo()?.index, 1)
  assert.equal(present(t.combo()).of, 0)
  t = await lesson()
  t.g.act('pause')
  t.g.act('set', { name: 'hints', value: false })
  t.g.act('resume')
  t.run(1.5)
  assert.equal(t.ui.text, '')
  assert.equal(t.combo()?.of, 5)
  t.g.act('pause')
  t.g.act('set', { name: 'hints', value: true })
  t.g.act('resume')
  t.run(1.5)
  assert.match(t.ui.text, /Walk/, 'switched on again they start from the first one')
  assert.equal(t.combo(), null)
  t = await lesson((q) => q.memory.set('hints', false))
  assert.equal(t.ui.text, '')
  assert.equal(t.combo()?.of, 5)
})
test('what was understood in a fight does not come again in the training', async () => {
  const t = await lesson((q) => q.memory.data.taught.push('walk', 'strike', 'string'))
  assert.match(t.ui.text, /Special/)
})
