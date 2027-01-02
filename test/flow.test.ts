import { present } from './present.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { table, type Table } from './table.ts'
import { FINISHERS, FIGHTERS, FREE, FREE_RULES } from '../src/sim/moves.ts'
import { IN } from '../src/sim/limits.ts'
import { frameData } from '../src/sim/frames.ts'
import { readTape } from '../src/game/replay.ts'
import { impact } from './sound.ts'
import { installWindow, twice, lose } from './flow-round.ts'

test('First shift walks into jab range for either beginner, even after repeated losses', async () => {
  for (const mocap of [true, false])
    for (const who of ['sable', 'mako']) {
      const t = table()
      t.world.mocap = mocap
      t.memory.data.fights = 9
      await t.enter('ladder', who)
      const m = t.g.match,
        [player, cpu] = m.f
      t.until(() => m.phase === 'fight', 9)
      t.until(() => {
        assert.ok(cpu.input === IN.L || cpu.input === 0)
        assert.ok(cpu.state === 'walk' || cpu.state === 'idle')
        return m.p >= 90
      }, 2)
      assert.equal(cpu.state, 'idle')
      assert.ok(cpu.x - player.x > 0.9 && cpu.x - player.x <= 1.15)
      t.tap('KeyJ')
      t.until(() => cpu.hp < cpu.max, 0.5)
      assert.equal(player.hp, player.max)
      t.until(() => cpu.input !== 0, 1.5)
      assert.ok(m.p < 210, 'a hit releases the opponent early')
    }
})

test('after 3.5 seconds First shift starts a fresh plan just like a returning player’s opponent', async () => {
  const first = table(),
    returning = table()
  returning.memory.data.rung = 1
  for (const t of [first, returning]) {
    await t.enter()
    t.until(() => t.g.match.phase === 'fight', 9)
  }
  const m = first.g.match,
    cpu = m.f[1],
    normal = returning.g.match.f[1]
  first.until(() => m.p >= 210, 4)
  assert.equal(cpu.input, 0)
  assert.deepEqual(
    cpu.trail.map(([key]) => key),
    ['fwd'],
    'one continuous approach',
  )
  normal.x = cpu.x
  let active = false
  for (let i = 0; i < 120; i++) {
    first.run(1 / 60)
    returning.run(1 / 60)
    assert.equal(cpu.input, normal.input)
    active ||= cpu.input !== 0
  }
  assert.ok(active)
})

test('from the title to the fight, through the result to the next one', async () => {
  const t = table(),
    { g, ui, seen, run, until, soon, sent } = t
  g.start()
  assert.equal(ui.open, 'title')
  assert.equal(sent.title.best, 0)
  run(3)
  assert.equal(g.match.phase, 'fight', 'a fight runs behind the title')
  assert.equal(ui.text, '')
  assert.equal(t.said.length, 0)
  g.act('play', { mode: 'ladder' })
  assert.equal(ui.open, 'select')
  assert.deepEqual([sent.select.mode, sent.select.p1, sent.select.p2], ['ladder', 'sable', 'mako'])
  run(1)
  assert.equal(g.match.phase, 'off', 'both stand still behind the choice')
  g.act('hover', { p1: 'mako', p2: 'sable', side: 0 })
  run(1)
  assert.deepEqual(
    g.match.f.map((f) => f.who),
    ['mako', 'sable'],
    'the picture shows what the names say',
  )
  g.act('pick', { p1: 'mako', p2: 'sable', mode: 'ladder' })
  await soon()
  assert.ok(seen.includes('versus'))
  assert.ok(sent.versus && typeof sent.versus[1] !== 'string')
  assert.equal(sent.versus[0], 'mako')
  assert.equal(sent.versus[1].who, 'sable')
  assert.equal(ui.open, null)
  assert.equal(g.match.f[0].who, 'mako')
  assert.equal(t.world.cast[0].who, 'mako')
  assert.equal(t.memory.data.who, 'mako')
  until(() => g.match.phase === 'ready', 5)
  until(() => g.match.phase === 'fight', 3)
  assert.ok(t.said.includes('round') && t.said.includes('fight'))
  await twice(t)
  until(() => ui.offer, 6)
  assert.deepEqual(present(ui.offer).list, FINISHERS.mako)
  assert.equal(present(ui.offer).face, g.match.f[0].face)
  assert.ok(present(present(ui.offer).time) > 4)
  g.act('finisher', { id: 'breaker' })
  run(0.1)
  assert.equal(g.match.finisher, 'breaker')
  assert.deepEqual(ui.typed, ['breaker', 9, true])
  until(() => ui.open === 'result', 12)
  assert.equal(ui.offer, null)
  const r = present(sent.result)
  assert.equal(r.who, 'mako')
  assert.equal(r.streak, 1)
  assert.deepEqual(r.names, ['Mako', 'Sable'])
  assert.deepEqual(r.rounds, [2, 0])
  assert.equal(r.next, 'Next fight')
  assert.ok(present(r.rows)[0][1] > 0)
  assert.equal(t.memory.data.best, 1)
  g.act('rematch')
  await soon()
  assert.equal(ui.open, null)
  assert.equal(present(g.flow.run).rung, 1)
  until(() => g.match.phase === 'fight', 8)
})
test('before the next fight both stand behind their names, whole, to the music of the fight', async () => {
  const t = table({ camera: true }),
    { g, ui, until, soon, run } = t
  await t.enter()
  await twice(t)
  until(() => ui.open === 'result', 20)
  let go: (on: boolean) => void = () => assert.fail('not waiting for the matchup')
  ui.versus = Object.assign(
    () => {
      ui.open = null
      return new Promise<boolean>((r) => {
        go = r
      })
    },
    { skip() {} },
  )
  t.audio.songs.length = 0
  const old = g.match
  g.act('rematch')
  assert.equal(g.match, old, 'first the camera turns away')
  run(0.7)
  const [a, b] = g.match.f
  assert.equal(g.flow.place, 'names')
  assert.equal(g.match.phase, 'off')
  for (const f of [a, b]) assert.ok(f.hp === f.max && f.state === 'idle', `${f.who} ${f.state}`)
  assert.ok(b.x - a.x > 1 && a.face === 1 && b.face === -1)
  assert.deepEqual([...new Set(t.audio.songs)], ['fight'])
  go(true)
  await soon()
  assert.equal(g.flow.kind, 'ladder')
  assert.equal(present(g.flow.run).rung, 1)
  until(() => g.match.phase === 'fight', 8)
  assert.ok(g.match.f.every((f) => f.hp === f.max))
})
test('the loser is seen lying before the result comes, and one press is a rematch', async () => {
  const scores: unknown[][] = [],
    t = table(),
    { g, ui, until, soon } = t
  const restore = installWindow({ OWA: { score: (...a: unknown[]) => scores.push(a) }, addEventListener() {} })
  try {
    await t.enter()
    await twice(t)
    until(() => ui.open === 'result', 20)
    const loser = g.match.f[1]
    assert.equal(loser.state, 'down')
    assert.ok(loser.f > 60, 'lies for a second')
    assert.equal(ui.offer, null, 'nobody chose, the names are gone')
    g.act('rematch')
    await soon()
    lose(t)
    assert.equal(ui.open, 'result')
    assert.equal(present(t.sent.result).who, 'mako')
    assert.match(present(t.sent.result).line ?? '', /weaker next time/)
    assert.deepEqual(scores, [[1, { unit: 'wins', board: 'streak' }]])
    const rung = present(g.flow.run).rung,
      seen = t.seen.length
    g.act('rematch')
    assert.equal(ui.open, null)
    assert.equal(t.seen.length, seen, 'no screen between')
    assert.equal(present(g.flow.run).rung, rung)
    assert.equal(present(g.flow.run).streak, 0)
    until(() => g.match.phase === 'fight', 3)
  } finally {
    restore()
  }
})
test('a pause after the last blow holds the result back, and the result never lies over the pause', async () => {
  const t = table(),
    { g, ui, until, run } = t
  await t.enter()
  await twice(t)
  let held = 0,
    late = 0
  until(() => {
    if (g.match.done && ui.open !== 'result' && g.match.p % 9 === 0) {
      g.act('pause')
      if (ui.open === 'pause') {
        held++
        run(3)
        assert.equal(ui.open, 'pause')
        g.act('resume')
        assert.equal(g.paused, false)
      } else late++
    }
    return ui.open === 'result'
  }, 20)
  assert.ok(held > 2 && late > 2, `${held} ${late}`)
  assert.equal(g.paused, false)
  assert.equal(g.flow.place, 'result')
})
test('giving a fight up ends the run: its wins are sent once, the same opponent waits in a new run', async () => {
  const scores: unknown[][] = [],
    t = table(),
    { g, ui, until, soon, run } = t
  const restore = installWindow({ OWA: { score: (...a: unknown[]) => scores.push(a) }, addEventListener() {} })
  try {
    await t.enter()
    await twice(t)
    until(() => ui.open === 'result', 20)
    g.act('rematch')
    await soon()
    until(() => g.match.phase === 'fight', 9)
    const rung = present(g.flow.run).rung
    assert.equal(present(g.flow.run).streak, 1)
    assert.equal(scores.length, 0, 'the run goes on')
    g.act('pause')
    g.act('restart')
    assert.match(ui.toasted ?? '', /1 win$/, 'never without a word')
    assert.deepEqual(scores, [[1, { unit: 'wins', board: 'streak' }]])
    assert.equal(present(g.flow.run).streak, 0)
    assert.equal(present(g.flow.run).rung, rung)
    run(0.5)
    until(() => g.match.phase === 'fight', 9)
    g.act('pause')
    g.act('restart')
    run(0.5)
    lose(t)
    g.act('title')
    assert.equal(scores.length, 1, 'nothing won since, nothing sent')
  } finally {
    restore()
  }
})
test('nobody jumps through the picture from the first step to the last', async () => {
  const t = table(),
    { g, until } = t
  await t.enter()
  let worst = 0,
    was: number[] = []
  const m = g.match,
    tick = g.tick.bind(g)
  g.tick = (r) => {
    tick(r)
    const now = g.match.f.map((f) => f.x)
    if (was.length) worst = Math.max(worst, ...now.map((x, i) => Math.abs(x - was[i])))
    was = now
  }
  const slow = () => {
    until(() => m.phase === 'fight', 9)
    m.time = 1
    m.f[1].hp = 100
    until(() => m.phase === 'ending')
  }
  slow()
  until(() => m.round === 2, 9)
  assert.equal(m.f[0].hp, m.f[0].max)
  slow()
  until(() => t.ui.open === 'result', 9)
  assert.ok(worst < 0.25, `${worst} metres in one picture`)
  assert.equal(g.match, m)
})
test('every screen can be left again', async () => {
  const t = table(),
    { g, ui, soon, run } = t
  g.start()
  for (const mode of ['ladder', 'versus', 'training']) {
    g.act('play', { mode })
    assert.equal(ui.open, 'select')
    g.act('back', { from: 'select' })
    assert.equal(ui.open, 'title')
    run(0.5)
    assert.equal(g.flow.kind, 'demo')
  }
  g.act('play', { mode: 'versus' })
  g.act('pick', { p1: 'mako', p2: 'sable' })
  await soon()
  assert.equal(g.input.together, false)
  run(1)
  g.act('pause')
  assert.equal(ui.open, 'pause')
  assert.equal(t.sent.pause.device, 'keys', 'it shows the key of this device')
  assert.equal(g.input.active, false)
  const tick = g.match.tick
  run(1)
  assert.equal(g.match.tick, tick, 'the fight stands still')
  for (const from of ['settings', 'moves', 'options'] as const) {
    ui.open = from
    g.act('back', { from })
    assert.equal(g.flow.place, 'pause')
  }
  g.act('resume')
  assert.equal(ui.open, null)
  assert.equal(g.input.active, true)
  run(1)
  assert.ok(g.match.tick > tick)
  const old = g.match
  g.act('pause')
  g.act('restart')
  assert.equal(ui.open, null)
  run(0.5)
  assert.notEqual(g.match, old)
  assert.equal(g.match.f[0].who, 'mako')
  g.act('pause')
  g.act('select')
  assert.equal(ui.open, 'select')
  assert.equal(t.sent.select.p1, 'mako')
  g.act('back', { from: 'select' })
  assert.equal(ui.open, 'title')
  g.act('play', { mode: 'versus' })
  g.act('pick', { p1: 'sable', p2: 'mako' })
  await soon()
  run(1)
  g.act('pause')
  g.act('title')
  assert.equal(ui.open, 'title')
  run(3)
  assert.equal(g.match.phase, 'fight')
})
test('two players: both can win, the matches are counted, the winner on the right chooses the finisher with their own keys', async () => {
  const t = table(),
    { g, ui, until, tap, run } = t
  await t.enter('versus')
  for (let r = 1; r < 3; r++) {
    until(() => g.match.phase === 'fight' && g.match.round === r, 9)
    let n = 0
    while (g.match.phase === 'fight' && n++ < 400) {
      t.win(1)
      tap('Numpad1')
    }
  }
  until(() => ui.offer, 6)
  assert.equal(present(ui.offer).player, 1)
  const f = g.match.f[1],
    way: Record<string, string> = {
      down: 'ArrowDown',
      up: 'ArrowUp',
      fwd: f.face > 0 ? 'ArrowRight' : 'ArrowLeft',
      back: f.face > 0 ? 'ArrowLeft' : 'ArrowRight',
      A: 'Numpad1',
      B: 'Numpad2',
      C: 'Numpad3',
      S: 'Numpad4',
    },
    { id, keys } = FINISHERS.mako[1]
  keys.forEach((k, i) => {
    assert.ok(way[k], k)
    tap(way[k])
    if (i < keys.length - 1) assert.deepEqual(ui.typed, [id, i + 1, false], 'the interface sees how far it is')
  })
  run(0.05)
  assert.equal(g.match.finisher, id)
  until(() => ui.open === 'result', 12)
  assert.equal(present(t.sent.result).who, 'mako')
  assert.equal(present(t.sent.result).next, 'Rematch')
  g.act('rematch')
  lose(t)
  assert.match(present(t.sent.result).line ?? '', /0 to 2/)
})
test('training: the partner, the boxes and the numbers can be changed from the pause', async () => {
  const t = table(),
    { g, ui, run, tap } = t
  t.memory.data.taught.push('walk', 'strike', 'special', 'skill', 'throw', 'super')
  await t.enter('training')
  run(1)
  const m = g.match,
    [p, q] = m.f
  assert.equal(m.phase, 'fight')
  assert.equal(m.training, true)
  assert.equal(p.meter, 3)
  assert.equal(ui.numbers, true)
  tap('KeyJ')
  run(0.6)
  assert.deepEqual(ui.numbers, { who: 'sable', foe: 'mako', ...frameData('sable', 'A') })
  q.hp = 200
  run(2)
  assert.equal(q.hp, q.max)
  g.act('pause')
  assert.equal(t.sent.pause.training, true)
  g.act('train', { name: 'dummy', value: 'crouch' })
  g.act('train', { name: 'refill', value: false })
  g.act('train', { name: 'boxes', value: true })
  g.act('resume')
  run(0.5)
  assert.equal(g.match, m, 'the same training goes on')
  assert.equal(q.state, 'crouch')
  q.hp = 200
  run(2)
  assert.equal(q.hp, 200)
  assert.equal(g.flow.values().boxes, true)
  g.act('pause')
  g.act('restart')
  run(1)
  assert.notEqual(g.match, m)
  assert.equal(g.match.f[1].state, 'crouch', 'the choice stays')
})
test('what is set in the interface takes effect and comes back to it', () => {
  const t = table(),
    { g, ui, audio, world, input } = t
  g.start()
  assert.equal(ui.knows.master, 0.9)
  assert.equal(ui.knows.size, 1)
  assert.deepEqual(present(ui.knows.keys)[0].A, ['KeyJ'])
  for (const [name, value] of [
    ['effects', 0.4],
    ['camera', 0.2],
    ['rumble', false],
    ['blood', false],
  ] as const)
    g.act('set', { name, value })
  assert.deepEqual(
    [audio.loud.hits, audio.loud.place, world.director.calm, input.rumble, world.blood],
    [0.4, 0.4, 0.2, false, false],
  )
  g.act('set', { name: 'sound', value: false })
  assert.equal(audio.muted, true)
  g.act('set', { name: 'sound', value: true })
  assert.equal(audio.muted, false)
  g.act('bind', { player: 0, button: 'A', code: 'KeyP' })
  assert.deepEqual(input.keys(0).A, ['KeyP'])
  assert.deepEqual(present(ui.knows.keys)[0].A, ['KeyP'])
  Reflect.apply(g.act, g, ['nobody knows this', {}])
  Reflect.apply(g.act, g, ['set', { name: 'constructor', value: 1 }])
  Reflect.apply(g.act, g, ['train', { name: 'toString', value: 1 }])
})
test('an interface without screens goes from fight to fight, and the pause key pauses and goes on', async () => {
  const t = table({ screens: false }),
    { g, soon, tap, run, until } = t
  g.start()
  await soon()
  assert.equal(g.flow.place, 'fight')
  until(() => g.match.phase === 'fight', 8)
  tap('Escape')
  assert.equal(g.paused, true)
  run(1)
  assert.equal(g.paused, true)
  tap('Escape')
  assert.equal(g.paused, false)
  const m = g.match
  lose(t)
  run(3)
  await soon()
  run(0.5)
  assert.notEqual(g.match, m)
  assert.equal(g.flow.place, 'fight')
})
test('the camera whips away and back, and the match changes while nobody can see it', async () => {
  const t = table({ camera: true }),
    { g, world, run, until, soon, ui } = t,
    d = world.director,
    ray = () => {
      const { eye, at } = d.now
      return Math.atan2(at[0] - eye[0], eye[2] - at[2]) * 57.3
    },
    sees = () => {
      const [a, b] = [0, 1].map((i) => d.toScreen(g.match.f[i].x, 1)[0])
      return Math.max(a, b) > -0.1 && Math.min(a, b) < 1.1
    }
  g.start()
  run(1)
  const old = g.match
  g.act('play', { mode: 'ladder' })
  assert.equal(g.match, old, 'not at once')
  let seen = true,
    before = ray(),
    most = 0
  for (let i = 0; i < 60; i++) {
    const was = sees(),
      m = g.match
    g.tick(1 / 60)
    if (g.match !== m) seen = was
    const now = ray()
    most = Math.max(most, Math.abs(now - before))
    assert.ok(d.now.eye.every(Number.isFinite))
    before = now
  }
  assert.notEqual(g.match, old)
  assert.equal(seen, false, 'both were out of the picture')
  assert.ok(most > 15)
  assert.ok(sees())
  g.act('hover', { p1: 'mako', p2: 'sable' })
  g.act('hover', { p1: 'sable', p2: 'mako' })
  g.act('hover', { p1: 'mako', p2: 'sable' })
  run(1)
  assert.deepEqual(
    g.match.f.map((f) => f.who),
    ['mako', 'sable'],
  )
  assert.ok(sees())
  g.act('hover', { p1: 'sable', p2: 'mako' })
  g.act('pick', { p1: 'sable', p2: 'mako' })
  await soon()
  until(() => g.match.phase === 'fight', 9)
  assert.equal(g.flow.kind, 'ladder')
  assert.equal(g.match.f[0].who, 'sable')
  lose(t)
  g.act('rematch')
  run(0.05)
  assert.equal(ui.open, null)
  until(() => g.match.phase === 'fight' && g.flow.kind === 'ladder', 4)
  run(0.5)
  assert.ok(Math.abs(ray()) < 6 && sees(), 'the fight camera has it again')
})
test('in the pause the camera stands still, also in the middle of an entrance or of the last picture', async () => {
  const t = table({ camera: true }),
    { g, run, until, world } = t,
    d = world.director,
    eye = () => d.now.eye.map((x) => +x.toFixed(6))
  await t.enter()
  const still = () => {
    g.act('pause')
    assert.equal(g.paused, true)
    run(0.3)
    const was = eye()
    run(1.5)
    assert.deepEqual(eye(), was)
    g.act('resume')
    run(0.3)
    return was
  }
  run(0.5)
  assert.equal(g.match.phase, 'off')
  assert.notDeepEqual(still(), eye(), 'the entrance goes on afterwards')
  await twice(t)
  until(() => g.match.done, 20)
  still()
})
test('a page that opens straight in a fight has something to show behind the names', async () => {
  const t = table()
  let start: () => void = () => assert.fail('not waiting for the matchup')
  t.ui.versus = Object.assign(
    () =>
      new Promise<boolean>((r) => {
        start = () => r(true)
      }),
    { skip() {} },
  )
  t.g.flow.go('fight')
  t.run(3)
  assert.deepEqual(
    t.g.match.f.map((f) => f.who),
    ['sable', 'mako'],
  )
  assert.equal(t.g.flow.place, 'names')
  assert.equal(t.g.match.phase, 'off', 'they wait for the names')
  start()
  await t.soon()
  t.until(() => t.g.match.phase === 'fight', 9)
})
test('leaving the page pauses a fight, the title goes on', async () => {
  const t = table(),
    { g, ui, page } = t
  g.start()
  const hide = () => {
    page.hidden = true
    for (const f of page.listeners.visibilitychange) f()
    page.hidden = false
  }
  hide()
  assert.equal(g.paused, false)
  await t.enter()
  t.run(1)
  hide()
  hide()
  assert.equal(g.paused, true)
  assert.equal(ui.open, 'pause')
})
test('the move list shows the numbers of the bodies that stand there', async () => {
  const own = (rules?: Parameters<typeof frameData>[2]) =>
    ['sable', 'mako'].map((who) => ['A', 'dC', 'fS'].map((id) => frameData(who, id, rules)))
  await table().enter()
  assert.deepEqual(own(), own(FREE_RULES))
  const o = table()
  o.world.mocap = true
  await o.enter()
  assert.deepEqual(own(), own({}))
  assert.notDeepEqual(own({}), own(FREE_RULES))
})
test('the numbers of the rules go with the bodies that stand there, a tape brings its own', async () => {
  const t = table()
  await t.enter()
  assert.equal(t.g.match.fighters, FREE)
  assert.ok(t.g.match.meets)
  t.run(1)
  const tape = readTape(JSON.stringify(t.g.flow.tape)).data
  assert.equal(tape.free, true)
  assert.ok(!('fighters' in present(tape.match)), 'the table itself is not on it')
  const o = table()
  o.world.mocap = true
  await o.enter()
  assert.equal(o.g.match.fighters, FIGHTERS)
  assert.ok(!o.g.match.meets)
  assert.equal(present(o.g.flow.tape).free, false)
  assert.ok(o.g.flow.watch(tape))
  assert.equal(o.g.match.fighters, FREE)
  assert.ok(o.g.match.meets)
})
test('the first hint on a phone shows thumbs, and hints that are switched on again start from the first one', async () => {
  const t = table({ touch: true }),
    { g, ui, run, until } = t
  await t.enter()
  until(() => g.match.phase === 'fight' && ui.text, 12)
  assert.match(ui.text, /^\[←\] \[→\] Walk/)
  g.act('hint')
  run(3)
  assert.match(ui.text, /Strike/)
  const more = table({ kept: t.kept })
  await more.enter()
  more.until(() => more.g.match.phase === 'fight' && more.ui.text, 12)
  assert.match(more.ui.text, /Strike/, 'a new start of the page goes on where it was')
  g.act('pause')
  g.act('set', { name: 'hints', value: false })
  g.act('resume')
  run(3)
  assert.equal(ui.text, '')
  g.act('pause')
  g.act('set', { name: 'hints', value: true })
  g.act('resume')
  run(3)
  assert.match(ui.text, /Walk/)
})
test('the hint for the odd skill of a fighter goes away once it was used, and a beating brings the one about blocking', async () => {
  const t = table(),
    { g, ui } = t
  t.memory.data.taught.push('walk', 'strike', 'string', 'block', 'special', 'throw')
  await t.enter('ladder', 'sable')
  t.until(() => g.match.phase === 'fight' && /Vanish/.test(ui.text || ''), 12)
  g.match.f[1].id = 'S'
  g.match.send('swing', {
    side: 1,
    special: true,
    who: 'mako',
    kit: 'mako',
    move: 'S',
    id: 'S',
    hot: false,
    x: 1,
    y: 1,
  })
  t.run(1)
  assert.match(ui.text, /Vanish/, 'the other one did something')
  t.until(() => g.match.f[0].free)
  t.key('KeyA')
  t.key('KeyU')
  t.run(0.2)
  t.key('KeyU', false)
  t.key('KeyA', false)
  t.run(1)
  assert.doesNotMatch(ui.text, /Vanish/)
  assert.ok(t.memory.data.taught.includes('skill'))
  const u = table()
  await u.enter('ladder', 'sable')
  u.until(() => u.g.match.phase === 'fight' && u.ui.text, 12)
  assert.match(u.ui.text, /Walk/)
  for (let i = 0; i < 2; i++)
    u.g.match.send('hit', impact({ side: 0, by: 1, dmg: 20, combo: 1, kind: 'light', move: 'A' }))
  u.run(0.1)
  assert.match(u.ui.text, /^\[A\] Hold back to block/)
})
test('a lost fight says why to go again and what would have helped, whether hints are on or not', async () => {
  const beaten = (t: Table, left = 1) => {
    for (let i = 0; i < 2; i++) {
      t.until(() => t.g.match.phase === 'fight' && t.g.match.round === i + 1, 9)
      const [a, b] = t.g.match.f
      for (let n = 0; n < 5; n++)
        t.g.match.send('hit', impact({ side: 0, by: 1, dmg: 60, combo: 1, kind: 'light', move: 'A' }))
      t.g.match.time = 1
      b.hp = b.max * left
      a.hp = b.hp * 0.5
      t.run(0.1)
      assert.equal(t.g.match.phase, 'ending')
    }
    t.until(() => t.g.flow.place === 'result', 9)
    return Promise.resolve(present(t.sent.result))
  }
  const t = table(),
    { g } = t
  t.memory.set('hints', false)
  await t.enter()
  let r = await beaten(t)
  assert.equal(t.ui.text, '')
  assert.deepEqual(r.tip, { id: 'open', text: '[A] Hold back to block', why: 'You blocked 0 of 10 attacks' })
  assert.equal(r.line, 'Mako starts weaker next time')
  assert.deepEqual(
    present(r.rows).map((x) => x[0]),
    ['Damage', 'Best combo', 'Hits landed'],
  )
  g.act('rematch')
  r = await beaten(t, 0.2)
  assert.match(r.line ?? '', /^Mako had (19|20)% health left$/)
  assert.notEqual(r.tip?.id, undefined)
  g.act('rematch')
  r = await beaten(t)
  assert.equal(r.line, 'Mako starts weaker next time')
  g.act('rematch')
  r = await beaten(t)
  assert.equal(r.line, '', 'three times is all the help there is')
  const u = table()
  await u.enter()
  present(u.g.flow.run).rung = 30
  u.g.act('pause')
  u.g.act('restart')
  r = await beaten(u)
  assert.equal(r.line, '', 'nobody gets weaker in the endless part')
  assert.ok(r.tip)
  const w = table()
  await w.enter()
  await twice(w)
  w.until(() => w.ui.open === 'result', 20)
  assert.equal(present(w.sent.result).tip, undefined)
  assert.equal(present(present(w.sent.result).rows).length, 4)
})
test('a start that breaks off gives the interface back what it was doing', async () => {
  const asked: boolean[] = [],
    t = table()
  Object.assign(t.world, {
    ahead: { everywhere: () => () => {}, dry: async () => Promise.reject(new Error('broken')) },
  })
  t.ui.rest = (on) => {
    asked.push(on)
    return Promise.resolve()
  }
  await assert.rejects(
    t.g.warm(() => {}),
    /broken/,
  )
  assert.deepEqual(asked, [true, false])
})
