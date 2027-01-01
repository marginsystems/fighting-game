// @ts-nocheck
import test from 'node:test'
import assert from 'node:assert/strict'
import { table } from './table.ts'
import { FINISHERS, FIGHTERS, FREE, FREE_RULES } from '../src/sim/moves.ts'
import { drawRound } from '../src/sim/ending.ts'
import { CHOOSE, IN } from '../src/sim/limits.ts'
import { frameData } from '../src/sim/frames.ts'
import { createEvents } from '../src/events.ts'
import { createHall } from '../src/game/hall.ts'
import { createRun } from '../src/game/ladder.ts'
import { createBookmark } from '../src/game/settings.ts'
import { createShots } from '../src/game/shots.ts'
import { Director } from '../src/view/camera.ts'

async function beat(t, side = 0) {
  const { g, until, tap } = t
  until(() => g.match.phase === 'fight', 9)
  let n = 0
  while (g.match.phase === 'fight' && n++ < 400) {
    t.win(side)
    if (side === 0) tap('KeyJ')
    else {
      const f = g.match.f[0]
      f.hp = 1
      t.run(0.2)
    }
  }
  assert.notEqual(g.match.phase, 'fight', 'the round ended')
}
const twice = async (t) => {
  await beat(t)
  t.until(() => t.g.match.phase === 'fight' && t.g.match.round === 2, 9)
  await beat(t)
}
const lose = (t) => {
  for (let i = 0; i < 2; i++) {
    t.until(() => t.g.match.phase === 'fight' && t.g.match.round === i + 1, 9)
    t.g.match.time = 1
    t.g.match.f[0].hp = 100
    t.run(0.1)
    assert.equal(t.g.match.phase, 'ending')
  }
  t.until(() => t.g.flow.place === 'result', 9)
}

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
  assert.deepEqual(t.said, [])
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
  assert.deepEqual(ui.offer.list, FINISHERS.mako)
  assert.equal(ui.offer.face, g.match.f[0].face)
  assert.ok(ui.offer.time > 4)
  g.act('finisher', { id: 'breaker' })
  run(0.1)
  assert.equal(g.match.finisher, 'breaker')
  assert.deepEqual(ui.typed, ['breaker', 9, true])
  until(() => ui.open === 'result', 12)
  assert.equal(ui.offer, null)
  const r = sent.result
  assert.equal(r.who, 'mako')
  assert.equal(r.streak, 1)
  assert.deepEqual(r.names, ['Mako', 'Sable'])
  assert.deepEqual(r.rounds, [2, 0])
  assert.equal(r.next, 'Next fight')
  assert.ok(r.rows[0][1] > 0)
  assert.equal(t.memory.data.best, 1)
  g.act('rematch')
  await soon()
  assert.equal(ui.open, null)
  assert.equal(g.flow.run.rung, 1)
  until(() => g.match.phase === 'fight', 8)
})
test('before the next fight both stand behind their names, whole, to the music of the fight', async () => {
  const t = table({ camera: true }),
    { g, ui, until, soon, run } = t
  await t.enter()
  await twice(t)
  until(() => ui.open === 'result', 20)
  let go = null
  ui.versus = () => {
    ui.open = null
    return new Promise((r) => {
      go = r
    })
  }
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
  assert.equal(g.flow.run.rung, 1)
  until(() => g.match.phase === 'fight', 8)
  assert.ok(g.match.f.every((f) => f.hp === f.max))
})
test('the loser is seen lying before the result comes, and one press is a rematch', async () => {
  const scores = [],
    t = table(),
    { g, ui, until, soon } = t
  globalThis.window = { OWA: { score: (...a) => scores.push(a) }, addEventListener() {} }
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
    assert.equal(t.sent.result.who, 'mako')
    assert.match(t.sent.result.line, /weaker next time/)
    assert.deepEqual(scores, [[1, { unit: 'wins', board: 'streak' }]])
    const rung = g.flow.run.rung,
      seen = t.seen.length
    g.act('rematch')
    assert.equal(ui.open, null)
    assert.equal(t.seen.length, seen, 'no screen between')
    assert.equal(g.flow.run.rung, rung)
    assert.equal(g.flow.run.streak, 0)
    until(() => g.match.phase === 'fight', 3)
  } finally {
    delete globalThis.window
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
  const scores = [],
    t = table(),
    { g, ui, until, soon, run } = t
  globalThis.window = { OWA: { score: (...a) => scores.push(a) }, addEventListener() {} }
  try {
    await t.enter()
    await twice(t)
    until(() => ui.open === 'result', 20)
    g.act('rematch')
    await soon()
    until(() => g.match.phase === 'fight', 9)
    const rung = g.flow.run.rung
    assert.equal(g.flow.run.streak, 1)
    assert.equal(scores.length, 0, 'the run goes on')
    g.act('pause')
    g.act('restart')
    assert.match(ui.toasted, /1 win$/, 'never without a word')
    assert.deepEqual(scores, [[1, { unit: 'wins', board: 'streak' }]])
    assert.equal(g.flow.run.streak, 0)
    assert.equal(g.flow.run.rung, rung)
    run(0.5)
    until(() => g.match.phase === 'fight', 9)
    g.act('pause')
    g.act('restart')
    run(0.5)
    lose(t)
    g.act('title')
    assert.equal(scores.length, 1, 'nothing won since, nothing sent')
  } finally {
    delete globalThis.window
  }
})
test('nobody jumps through the picture from the first step to the last', async () => {
  const t = table(),
    { g, until } = t
  await t.enter()
  let worst = 0,
    was = null,
    m = g.match
  const tick = g.tick.bind(g)
  g.tick = (r) => {
    tick(r)
    const now = g.match.f.map((f) => f.x)
    if (was) worst = Math.max(worst, ...now.map((x, i) => Math.abs(x - was[i])))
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
  for (const from of ['settings', 'moves', 'options']) {
    g.act(from)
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
  assert.equal(ui.offer.player, 1)
  const f = g.match.f[1],
    way = {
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
  assert.equal(t.sent.result.who, 'mako')
  assert.equal(t.sent.result.next, 'Rematch')
  g.act('rematch')
  lose(t)
  assert.match(t.sent.result.line, /0 to 2/)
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
  assert.deepEqual(ui.numbers, { who: 'sable', ...frameData('sable', 'A') })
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
test('what is set in the interface takes effect and comes back to it', async () => {
  const t = table(),
    { g, ui, audio, world, input } = t
  g.start()
  assert.equal(ui.knows.master, 0.9)
  assert.equal(ui.knows.size, 1)
  assert.deepEqual(ui.knows.keys[0].A, ['KeyJ'])
  for (const [name, value] of [
    ['effects', 0.4],
    ['camera', 0.2],
    ['rumble', false],
    ['blood', false],
  ])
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
  assert.deepEqual(ui.knows.keys[0].A, ['KeyP'])
  g.act('nobody knows this', {})
  g.act('set', { name: 'constructor', value: 1 })
  g.act('train', { name: 'toString', value: 1 })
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
  let old = g.match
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
  old = g.match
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
  let start = null
  t.ui.versus = () =>
    new Promise((r) => {
      start = r
    })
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
  const own = (rules) => ['sable', 'mako'].map((who) => ['A', 'dC', 'fS'].map((id) => frameData(who, id, rules)))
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
  const tape = JSON.parse(JSON.stringify(t.g.flow.tape))
  assert.equal(tape.free, true)
  assert.ok(!('fighters' in tape.match), 'the table itself is not on it')
  const o = table()
  o.world.mocap = true
  await o.enter()
  assert.equal(o.g.match.fighters, FIGHTERS)
  assert.ok(!o.g.match.meets)
  assert.equal(o.g.flow.tape.free, false)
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
  g.match.send('swing', { side: 1, special: true })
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
  for (let i = 0; i < 2; i++) u.g.match.send('hit', { side: 0, by: 1, dmg: 20, combo: 1, kind: 'light', move: 'A' })
  u.run(0.1)
  assert.match(u.ui.text, /^\[A\] Hold back to block/)
})
test('a lost fight says why to go again and what would have helped, whether hints are on or not', async () => {
  const beaten = async (t, left = 1) => {
    for (let i = 0; i < 2; i++) {
      t.until(() => t.g.match.phase === 'fight' && t.g.match.round === i + 1, 9)
      const [a, b] = t.g.match.f
      for (let n = 0; n < 5; n++) t.g.match.send('hit', { side: 0, by: 1, dmg: 60, combo: 1, kind: 'light', move: 'A' })
      t.g.match.time = 1
      b.hp = b.max * left
      a.hp = b.hp * 0.5
      t.run(0.1)
      assert.equal(t.g.match.phase, 'ending')
    }
    t.until(() => t.g.flow.place === 'result', 9)
    return t.sent.result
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
    r.rows.map((x) => x[0]),
    ['Damage', 'Best combo', 'Hits landed'],
  )
  g.act('rematch')
  r = await beaten(t, 0.2)
  assert.match(r.line, /^Mako had (19|20)% health left$/)
  assert.notEqual(r.tip?.id, undefined)
  g.act('rematch')
  r = await beaten(t)
  assert.equal(r.line, 'Mako starts weaker next time')
  g.act('rematch')
  r = await beaten(t)
  assert.equal(r.line, '', 'three times is all the help there is')
  const u = table()
  await u.enter()
  u.g.flow.run.rung = 30
  u.g.act('pause')
  u.g.act('restart')
  r = await beaten(u)
  assert.equal(r.line, '', 'nobody gets weaker in the endless part')
  assert.ok(r.tip)
  const w = table()
  await w.enter()
  await twice(w)
  w.until(() => w.ui.open === 'result', 20)
  assert.equal(w.sent.result.tip, undefined)
  assert.equal(w.sent.result.rows.length, 4)
})
const tab = (kept = {}, tabbed = {}) => {
  const store = {
    getItem: (k) => tabbed[k] ?? null,
    setItem: (k, v) => {
      tabbed[k] = v
    },
    removeItem: (k) => {
      delete tabbed[k]
    },
  }
  return (more = {}) => {
    const bookmark = createBookmark(store),
      t = table({
        kept,
        bookmark,
        reload: () => {
          t.reloaded = (t.reloaded || 0) + 1
        },
        ...more,
      })
    t.tabbed = tabbed
    if (bookmark.was) t.world.cast = bookmark.was.pair.map((who) => ({ who, body: { hurt() {} } }))
    return t
  }
}
test('a press for the light picture loads the page again, and the player is where they were', async () => {
  const page = tab(),
    t = page()
  await t.enter()
  await twice(t)
  t.until(() => t.g.flow.place === 'result', 20)
  assert.equal(t.reloaded, undefined, 'never without a press')
  t.g.act('rematch')
  await t.soon()
  t.until(() => t.g.match.phase === 'fight', 20)
  t.g.act('light')
  assert.equal(t.memory.settings.quality, 'auto', 'only where a fight stops')
  t.g.act('pause')
  t.g.act('light')
  t.g.act('light')
  await t.soon()
  assert.equal(t.reloaded, 1)
  assert.equal(t.memory.settings.quality, 'light')
  const u = page()
  assert.equal(u.memory.settings.quality, 'light')
  u.g.start()
  assert.deepEqual([u.g.flow.place, u.g.flow.run.streak, u.g.flow.run.rung], ['names', 1, 1])
  await u.soon()
  u.until(() => u.g.match.phase === 'fight', 20)
  assert.equal(u.g.flow.kind, 'ladder')
  assert.equal(u.seen.includes('title'), false)
  assert.deepEqual(u.tabbed, {}, 'it counts once')
  const v = page()
  v.g.start()
  assert.equal(v.g.flow.place, 'title')
})
test('after a result the next page goes on with what comes next: the next rival, or another try', async () => {
  const page = tab(),
    t = page()
  await t.enter()
  await twice(t)
  t.until(() => t.g.flow.place === 'result', 20)
  t.g.act('light')
  await t.soon()
  let u = page()
  u.g.start()
  assert.deepEqual([u.g.flow.run.streak, u.g.flow.run.rung], [1, 1])
  await u.soon()
  lose(u)
  assert.equal(u.g.flow.run.falls, 1)
  const hp = u.g.flow.run.foe.hp
  u.g.act('light')
  await u.soon()
  u = page()
  u.g.start()
  assert.deepEqual([u.g.flow.run.streak, u.g.flow.run.falls, u.g.flow.run.over], [0, 1, false])
  assert.equal(u.g.flow.run.foe.hp, hp, 'the help after a lost fight is still there')
})
test('two players and training come back as well, and a fight left through the settings ends the run', async () => {
  let page = tab(),
    t = page()
  await t.enter('versus')
  t.until(() => t.g.match.phase === 'fight', 20)
  t.g.act('pause')
  t.g.act('light')
  await t.soon()
  let u = page()
  u.g.start()
  await u.soon()
  assert.equal(u.g.flow.kind, 'versus')
  page = tab()
  t = page()
  await t.enter('training', 'mako')
  t.until(() => t.g.flow.place === 'fight', 20)
  t.g.act('pause')
  t.g.act('light')
  await t.soon()
  u = page()
  u.g.start()
  await u.soon()
  assert.equal(u.g.flow.kind, 'training')
  assert.equal(u.g.match.f[0].kit, 'mako')
  page = tab()
  t = page()
  await t.enter()
  await twice(t)
  t.until(() => t.g.flow.place === 'result', 20)
  t.g.act('rematch')
  await t.soon()
  t.until(() => t.g.match.phase === 'fight', 20)
  t.g.act('pause')
  t.g.act('renew')
  await t.soon()
  assert.equal(t.reloaded, 1)
  u = page()
  u.g.start()
  assert.deepEqual([u.g.flow.run.streak, u.g.flow.run.rung], [0, 1])
  page = tab()
  t = page()
  t.g.start()
  t.g.act('renew')
  await t.soon()
  assert.equal(t.reloaded, 1)
  u = page()
  u.g.start()
  assert.equal(u.g.flow.place, 'title')
})
test('a bookmark that is broken or cannot be kept changes nothing', () => {
  const good = { mode: 'ladder', pair: ['sable', 'mako'], sets: [0, 0], run: { rung: 1, streak: 1, falls: 0 } },
    read = (text) => createBookmark({ getItem: () => text, setItem() {}, removeItem() {} }).was
  assert.deepEqual(read(JSON.stringify(good)), good)
  for (const bad of [
    { mode: 'boss' },
    { pair: ['sable'] },
    { pair: ['sable', 'nobody'] },
    { sets: [0, -1] },
    { run: null },
    { run: { rung: 1.5, streak: 0, falls: 0 } },
  ])
    assert.equal(read(JSON.stringify({ ...good, ...bad })), null)
  for (const text of ['', '{', 'null', '0', '[]']) assert.equal(read(text), null)
  const none = createBookmark(null)
  assert.equal(none.was, null)
  assert.equal(none.works, false)
  assert.equal(none.keep(good), false)
  assert.equal(
    createBookmark({
      getItem: () => null,
      setItem() {
        throw new Error('full')
      },
      removeItem() {},
    }).works,
    false,
  )
})
test('the light picture is only offered to a slow computer that can keep the choice, and never on a phone', () => {
  const slow = (o = {}, light = false) => {
    const page = tab(),
      t = page(o)
    if (light) t.world.light = true
    t.g.start()
    for (let i = 0; i < 900; i++) t.g.tick(...(i < 20 ? [1 / 60, 1 / 60] : [0.05, 0.05]))
    return t
  }
  let t = slow()
  assert.equal(t.ui.knows.lasts, true)
  assert.equal(t.ui.knows.slow, true)
  assert.match(t.ui.toasted, /light picture/)
  t = tab()()
  t.g.start()
  for (let i = 0; i < 900; i++) t.g.tick(1 / 60, 1 / 60)
  assert.equal(t.ui.knows.lasts, true)
  assert.equal(t.ui.knows.slow, undefined)
  t = slow({ bookmark: createBookmark(null) })
  assert.equal(t.ui.knows.lasts, false)
  assert.equal(t.ui.knows.slow, undefined)
  assert.equal(slow({}, true).ui.knows.slow, undefined)
})
test("the result knows where the winner's face stands, so its column can leave it free", async () => {
  for (const [side, x, at] of [
    [0, -1, '0.30'],
    [1, 1.2, '0.74'],
    [1, 9, undefined],
    [0, null, undefined],
  ]) {
    const t = table()
    t.world.where = (s, bone) => (s === side && bone === 'head' && x !== null ? [x, 1.5, 0] : null)
    t.world.director.toScreen = (a, b) => [0.5 + a * 0.2, b * 0.4]
    await t.enter()
    if (side) lose(t)
    else {
      await twice(t)
      t.until(() => t.ui.open === 'result', 20)
    }
    assert.equal(t.sent.result.at?.toFixed(2), at)
  }
})
test('a tape plays the same fight again, to the last point', async () => {
  const t = table(),
    { g, run, tap } = t
  await t.enter()
  let n = 0
  const log = []
  t.events.on('hit', (e) => log.push([e.side, e.dmg, +e.x.toFixed(6)]))
  while (g.match.phase !== 'finisher' && !g.match.done && n++ < 900) {
    tap(['KeyJ', 'KeyK', 'KeyL', 'KeyU', 'KeyI', 'KeyO'][(n * 7) % 6])
    if (n % 5 === 0) {
      t.key('KeyD')
      run(0.25)
      t.key('KeyD', false)
    }
    if (n % 11 === 0) tap('KeyW')
  }
  run(1.5)
  const tape = JSON.parse(JSON.stringify(g.flow.tape)),
    end = g.match.f.map((f) => [f.hp, f.x, f.y, f.wins]),
    at = tape.steps,
    first = log.splice(0)
  assert.ok(first.length > 10, `${first.length} blows`)
  const o = table(),
    hits = []
  o.events.on('hit', (e) => hits.push([e.side, e.dmg, +e.x.toFixed(6)]))
  o.g.start()
  o.run(1)
  hits.length = 0
  assert.equal(o.g.flow.watch(tape), true)
  const m = o.g.match,
    one = m.step.bind(m)
  let then = null
  m.step = (a, b) => {
    one(a, b)
    if (m.tick === at) then = m.f.map((f) => [f.hp, f.x, f.y, f.wins])
  }
  for (let i = 0; i < at * 2 && m.tick < at; i++) o.g.tick((1 / 60) * (1 + (m.tick % 3) * 0.4))
  assert.ok(m.tick >= at, `the tape stops at ${m.tick} of ${at}`)
  assert.equal(o.g.match, m)
  assert.deepEqual(then, end, 'the same health, places and rounds on the last step of the tape')
  assert.deepEqual(hits.slice(0, first.length), first)
  o.run(9)
  assert.ok(
    o.g.flow.place === 'title' || (o.g.flow.kind === 'show' && o.g.match.phase === 'ending'),
    'the tape is over, the title comes',
  )
})
const film = (seconds) => {
  let left = 0,
    c = null
  return (c = {
    active: null,
    own: false,
    pace: 1,
    over: [],
    plays: [],
    stops: 0,
    skips: 0,
    has: (id) => ['cuts', 'gears', 'furnace', 'breaker'].includes(id),
    now: () => (c.active ? c : null),
    play(id, side) {
      c.plays.push([id, side])
      c.active = id
      c.own = true
      left = seconds
      return Promise.resolve()
    },
    update(dt, real) {
      if (c.own && (left -= real) <= 0) {
        c.own = false
        c.active = null
      }
    },
    skip() {
      left = 0
      c.skips++
    },
    stop() {
      c.stops++
    },
  })
}
test('a finisher scene has all the time it needs: the rules wait, then comes the result', async () => {
  for (const skip of [false, true]) {
    const cinema = film(4),
      t = table({ cinema }),
      { g, run, key, until, ui } = t
    await t.enter()
    await twice(t)
    until(() => g.match.phase === 'daze', 8)
    g.act('finisher', { id: 'gears' })
    run(0.1)
    assert.deepEqual(cinema.plays, [['gears', 0]])
    assert.equal(ui.wide, true)
    const was = g.match.tick
    run(1.5)
    assert.equal(g.match.tick, was, 'the rules wait')
    assert.equal(g.flow.place, 'fight')
    if (skip) {
      key('Escape')
      run(0.1)
      assert.equal(cinema.skips, 1)
      assert.equal(g.paused, false, 'it skips the scene instead of pausing')
    }
    const took = until(() => ui.open === 'result', 12)
    assert.ok(skip ? took < 5 : took > 2, `${took}`)
    assert.equal(g.match.winner, 0)
    assert.equal(ui.wide, false)
  }
})
test("one press asks, a second one leaves the finisher; a held button, an early press and the other player's computer do nothing", async () => {
  const cinema = film(6),
    t = table({ cinema }),
    { g, run, key, tap, until, ui } = t
  await t.enter()
  await twice(t)
  until(() => g.match.phase === 'daze', 8)
  key('KeyJ')
  g.act('finisher', { id: 'gears' })
  run(1.2)
  assert.equal(ui.toasted, undefined, 'it was held before')
  key('KeyJ', false)
  run(0.1)
  tap('KeyJ')
  assert.equal(ui.toasted, 'Once more to skip')
  assert.equal(cinema.skips, 0)
  run(2.7)
  tap('KeyJ')
  assert.equal(cinema.skips, 0, 'the question is over, it asks again')
  run(0.3)
  assert.equal(ui.toasted, 'Once more to skip')
  tap('KeyK')
  assert.equal(cinema.skips, 1)
  assert.equal(ui.toasted, '', 'the question goes with the scene')
  until(() => ui.open === 'result', 4)
  const c = film(6),
    o = table({ cinema: c })
  await o.enter()
  await twice(o)
  o.until(() => o.g.match.phase === 'daze', 8)
  o.g.act('finisher', { id: 'cuts' })
  o.run(0.1)
  o.tap('KeyJ')
  o.tap('KeyJ')
  assert.equal(c.skips, 0, 'still hammering')
  assert.equal(o.ui.toasted, undefined)
})
const stage = (seconds) => {
  const c = film(seconds),
    has = c.has
  c.has = (id) => has(id) || /^(enter|win)_(sable|mako)$/.test(id)
  return c
}
test('entrances with their own clock follow each other without a pause between them, and one press starts the fight', async () => {
  const cinema = stage(2),
    t = table({ cinema }),
    { g, run, tap, until } = t
  await t.enter()
  assert.deepEqual(cinema.plays, [['enter_sable', 0]])
  const took = until(() => g.match.phase === 'ready', 9)
  assert.deepEqual(
    cinema.plays.map(([id]) => id),
    ['enter_sable', 'enter_mako'],
  )
  assert.ok(took > 3.9 && took < 4.3, `${took.toFixed(2)} seconds for two of 2`)
  assert.equal(t.ui.wide, false)
  const c = stage(2),
    o = table({ cinema: c })
  await o.enter()
  o.run(0.5)
  o.tap('KeyJ')
  o.run(0.1)
  assert.equal(c.skips, 1)
  assert.equal(o.g.match.phase, 'ready')
  assert.equal(c.plays.length, 1, 'the other one does not come any more')
  const p = table()
  await p.enter()
  p.run(0.5)
  assert.equal(p.g.match.phase, 'off')
  p.tap('KeyJ')
  p.run(0.1)
  assert.equal(p.g.match.phase, 'ready')
  const q = table()
  await q.enter()
  assert.ok(q.until(() => q.g.match.phase === 'ready', 9) > 2.4)
  let down = null
  const old = globalThis.window
  globalThis.window = {
    addEventListener: (n, fn) => {
      if (n === 'pointerdown') down = fn
    },
  }
  try {
    const w = table()
    await w.enter()
    w.run(0.5)
    down()
    w.run(0.1)
    assert.equal(w.g.match.phase, 'ready', 'a finger on the picture')
  } finally {
    if (old) globalThis.window = old
    else delete globalThis.window
  }
})
test('everybody comes in once: the next fight begins behind the names, only a new rival is shown', async () => {
  const cinema = stage(2),
    t = table({ cinema, roster: ['sable', 'mako', 'ranger'] }),
    { g, until, soon } = t,
    came = () => cinema.plays.map(([id]) => id).filter((id) => id.startsWith('enter'))
  let melts = 0
  g.melt = () => {
    melts++
  }
  g.preparePair = (ids) =>
    Promise.resolve(() => {
      t.world.cast = ids.map((who) => ({ who, body: { hurt() {} } }))
      return true
    })
  await t.enter()
  until(() => g.match.phase === 'ready', 9)
  assert.deepEqual(came(), ['enter_sable', 'enter_mako'])
  assert.equal(melts, 0)
  await twice(t)
  until(() => t.ui.open === 'result', 20)
  assert.equal(t.sent.result.note, 'Dawn Mage', 'it says who comes')
  g.act('rematch')
  for (let i = 0; i < 4; i++) {
    await soon()
    t.run(0.1)
  }
  until(() => g.match.phase === 'off' && g.flow.place === 'fight', 3)
  assert.equal(g.match.f[1].kit, 'ranger')
  assert.equal(g.intro, true)
  assert.deepEqual(
    came(),
    ['enter_sable', 'enter_mako'],
    'she has a plain shot of her own, and Sable does not come in again',
  )
  g.act('title')
  g.act('play', { mode: 'ladder' })
  await soon()
  g.act('pick', { p1: 'sable', p2: 'mako', mode: 'ladder' })
  for (let i = 0; i < 4; i++) {
    await soon()
    t.run(0.05)
  }
  assert.equal(g.flow.kind, 'ladder')
  assert.equal(g.intro, false)
  assert.ok(until(() => g.match.phase === 'fight', 3) < 1.4, 'straight to the call of the round')
  assert.equal(t.ui.wide, false)
  assert.ok(melts > 0)
})
test('any press goes on while the names stand there, and Skip is offered exactly as long as it works', async () => {
  const names = (t) => {
      let go = null
      t.skipped = 0
      t.ui.versus = Object.assign(
        () => {
          t.ui.open = null
          return new Promise((r) => {
            go = r
          })
        },
        {
          skip: () => {
            t.skipped++
            go?.(true)
          },
        },
      )
    },
    skips = []
  for (const press of [(t) => t.tap('KeyJ'), (t) => t.g.act('skip')]) {
    const t = table()
    names(t)
    await t.enter()
    assert.equal(t.g.flow.place, 'names')
    t.run(0.1)
    press(t)
    assert.equal(t.skipped, 0, 'the press that chose does not count')
    t.run(0.4)
    press(t)
    assert.equal(t.skipped, 1)
    await t.soon()
    assert.equal(t.g.flow.place, 'fight')
    assert.equal(t.g.match.phase, 'off')
  }
  const cinema = stage(2),
    t = table({ cinema })
  t.ui.skip = (on) => {
    skips.push(on)
  }
  await t.enter()
  t.run(0.1)
  assert.deepEqual(skips, [])
  t.run(0.4)
  assert.deepEqual(skips, [true])
  t.g.act('skip')
  t.run(0.1)
  assert.equal(t.g.match.phase, 'ready')
  assert.deepEqual(skips, [true, false])
  await twice(t)
  t.until(() => cinema.plays.some(([id]) => id === 'win_sable'), 20)
  assert.equal(skips.length, 2)
  t.until(() => skips.length === 3, 1.2)
  t.g.act('skip')
  t.run(0.1)
  assert.equal(t.ui.open, 'result')
  assert.deepEqual(skips, [true, false, true, false])
  const v = table()
  v.ui.skip = () => {
    throw new Error('nothing to skip')
  }
  await v.enter('training')
  v.run(3)
  assert.equal(v.g.flow.kind, 'training')
})
test('the win pose waits for nobody who presses, and the result comes once', async () => {
  for (const press of ['', 'KeyJ', 'Escape']) {
    const cinema = stage(4),
      t = table({ cinema }),
      { run, tap, until, ui, seen } = t
    await t.enter()
    run(0.5)
    tap('KeyJ')
    await twice(t)
    until(() => cinema.plays.some(([id]) => id === 'win_sable'), 20)
    let took = 0
    run(1)
    if (press) {
      tap(press)
      run(0.05)
    }
    took = until(() => ui.open === 'result', 6)
    assert.ok(press ? took < 0.1 : took > 2 && took < 2.6, `${took}`)
    run(5)
    assert.equal(seen.filter((n) => n === 'result').length, 1)
  }
})
test('the second try against the same opponent is a little easier, and only after a fight that was really lost', async () => {
  const t = table(),
    { g, ui, soon } = t,
    share = () => {
      t.until(() => g.match.phase !== 'off', 9)
      return +(g.match.f[1].max / g.match.f[1].d.hp).toFixed(2)
    }
  await t.enter()
  const got = [share()]
  for (let i = 0; i < 4; i++) {
    lose(t)
    assert.equal(ui.open, 'result')
    g.act('rematch')
    got.push(share())
  }
  assert.deepEqual(got, [0.85, 0.77, 0.69, 0.61, 0.61])
  t.until(() => g.match.phase === 'fight', 9)
  g.act('pause')
  g.act('restart')
  assert.equal(share(), 0.61, 'leaving a fight counts nothing')
  await twice(t)
  t.until(() => ui.open === 'result', 20)
  g.act('rematch')
  await soon()
  assert.equal(g.flow.run.rung, 1)
  assert.equal(share(), 1)
  lose(t)
  g.act('rematch')
  assert.equal(share(), 0.92)
  const run = createRun({ memory: t.memory, from: 9 }),
    hp = run.foe.hp
  run.lost()
  run.again()
  assert.equal(run.foe.hp, hp, 'no help in the endless part')
})
test('the hall is seen at the moments at which it is heard, never twitches and is calm again in the next match', async () => {
  const events = createEvents(),
    did = [],
    hall = createHall({ events, crowd: (name, amount) => did.push([name, +amount.toFixed(2)]) }),
    m = {
      phase: 'fight',
      f: [
        { hp: 1000, max: 1000 },
        { hp: 1000, max: 1000 },
      ],
    },
    go = (s) => {
      for (let i = 0; i < s * 60; i++) hall.update(1 / 60, m)
    },
    took = () => did.splice(0).map(([n]) => n)
  hall.reset()
  took()
  events.send('round', { n: 1 })
  assert.deepEqual(took(), ['cheer'])
  go(4)
  assert.deepEqual(took(), [])
  events.send('hit', { kind: 'crush' })
  events.send('hit', { kind: 'crush' })
  events.send('hit', { kind: 'light' })
  go(0.5)
  events.send('hit', { kind: 'crush' })
  assert.deepEqual(took(), ['gasp'])
  go(3)
  events.send('combo', { side: 0, hits: 6 })
  events.send('combo', { side: 1, hits: 2 })
  events.send('combo', { side: 0, hits: 0 })
  assert.deepEqual(took(), ['cheer'], 'a blow of the other one in between changes nothing')
  go(4)
  events.send('combo', { side: 1, hits: 3 })
  events.send('combo', { side: 1, hits: 0 })
  assert.deepEqual(took(), [])
  m.f[0].hp = 300
  go(1)
  m.f[0].hp = 20
  go(1)
  assert.deepEqual(took(), ['chant', 'chant'], 'louder the lower it gets')
  go(20)
  assert.deepEqual(took(), [])
  events.send('super', {})
  go(4)
  assert.deepEqual(took(), ['gasp', 'chant'], 'they go on afterwards')
  events.send('ko', { match: true })
  assert.deepEqual(took(), ['cheer'])
  events.send('finisher', {})
  events.send('win', {})
  m.phase = 'ending'
  go(9)
  assert.deepEqual(took(), ['gasp', 'cheer'])
  hall.reset()
  assert.deepEqual(took(), ['idle'])
  const t = table(),
    seen = []
  t.world.stage.crowd = (name) => seen.push(name)
  await t.enter()
  await twice(t)
  t.until(() => t.g.match.phase === 'daze', 8)
  for (const n of ['idle', 'cheer']) assert.ok(seen.includes(n), n)
})
test('the blood setting reaches the scenes', () => {
  const cinema = film(1),
    t = table({ cinema })
  t.g.start()
  assert.equal(cinema.gore, 1)
  t.g.act('set', { name: 'blood', value: false })
  assert.equal(cinema.gore, 0)
  t.g.act('set', { name: 'blood', value: true })
  assert.equal(cinema.gore, 1)
})
test('a phone held upright shows both fighters behind the choice, also when it is turned', () => {
  const d = new Director(9 / 19.5),
    shots = createShots(d),
    a = { x: -0.95, y: 0, vx: 0, vy: 0 },
    b = { x: 0.95, y: 0, vx: 0, vy: 0 },
    run = (s) => {
      for (let i = 0; i < s * 60; i++) {
        shots.update(1 / 60)
        d.update(1 / 60, a, b)
      }
    },
    fits = (from, to) => {
      const l = d.toScreen(-1.3, 1),
        r = d.toScreen(1.3, 1),
        top = d.toScreen(0, 1.95),
        low = d.toScreen(0, 0)
      return l[0] > 0 && r[0] < 1 && Math.min(top[1], low[1]) > from && Math.max(top[1], low[1]) < to
    }
  d.reset(a, b)
  shots.play('select', { x: 0, face: 1 })
  for (const t of [0.1, 5, 12]) {
    run(t)
    assert.ok(
      fits(0.44, 1),
      `held upright after ${t} seconds: ${d.toScreen(-1.3, 1)} ${d.toScreen(0, 1.95)} ${d.toScreen(0, 0)}`,
    )
  }
  const far = d.now.eye[2]
  d.cam.aspect = 19.5 / 9
  run(0.1)
  assert.ok(d.now.eye[2] < far - 3, 'turned: closer again')
  assert.ok(d.toScreen(-1.3, 1)[0] > 0)
})
test('from the last blow to the choice of the finisher it takes about a second and a half, and a pause does not eat its time', async () => {
  const t = table(),
    { g, ui, run, until } = t
  await t.enter()
  await twice(t)
  const wait = until(() => g.match.phase === 'daze', 5)
  assert.ok(wait > 0.8 && wait < 2.1, `${wait.toFixed(2)} seconds`)
  run(1)
  g.act('pause')
  assert.equal(ui.offer, null)
  run(9)
  g.act('resume')
  assert.ok(ui.offer.time > 4.2 && ui.offer.time < 4.8, `${ui.offer.time}`)
  g.act('finisher', { id: 'cuts' })
  run(0.1)
  assert.equal(g.match.finisher, 'cuts')
})
test('a scene keeps the poses of both while the game is paused', async () => {
  const over = [
      { name: 'scene', t: 40 },
      { name: 'scene', t: 40 },
    ],
    t = table(),
    { g, world, enter, run, until } = t,
    got = []
  await enter()
  until(() => g.match.phase === 'fight')
  g.cinema.over = over
  world.update = (m, a, df, dt, real, o) => got.push(o)
  g.act('pause')
  assert.equal(g.paused, true)
  run(0.5)
  assert.ok(got.length)
  assert.ok(got.every((o) => o === over))
})
test('the finisher clock and keys return exactly where they were paused', async () => {
  const t = table(),
    { g, ui, run, until, tap } = t
  let left = null
  ui.finishers.remaining = (fraction) => {
    left = fraction
  }
  await t.enter('versus')
  await twice(t)
  until(() => ui.offer, 8)
  assert.equal(ui.offer.restore, false)
  assert.equal(left, 1)
  until(() => g.match.p === CHOOSE / 2)
  assert.equal(left, 0.5)
  tap('KeyS')
  run(0.05)
  tap('KeyS')
  assert.deepEqual(ui.typed, ['cuts', 2, false])
  const before = left
  g.act('pause')
  run(7)
  assert.equal(left, before)
  ui.typed = left = null
  g.act('resume')
  assert.equal(ui.offer.restore, true)
  assert.equal(left, before)
  assert.deepEqual(ui.typed, ['cuts', 2, false])
  tap('KeyU')
  assert.equal(g.match.finisher, 'cuts')
})
test('the finisher says how it is done until the player has done one', async () => {
  const t = table(),
    { g, ui, run, until, tap } = t,
    offered = async () => {
      ui.offer = null
      await twice(t)
      until(() => ui.offer, 8)
      return ui.offer.teach
    }
  await t.enter()
  assert.equal(await offered(), true)
  g.act('pause')
  run(0.5)
  g.act('resume')
  assert.equal(ui.offer.teach, true, 'also after a pause')
  tap('KeyS')
  run(0.05)
  tap('KeyS')
  run(0.05)
  tap('KeyU')
  assert.equal(g.match.finisher, 'cuts')
  until(() => g.flow.place === 'result', 40)
  g.act('title')
  await t.enter('versus')
  assert.equal(await offered(), false)
  g.act('title')
  g.act('set', { name: 'hints', value: false })
  g.act('set', { name: 'hints', value: true })
  await t.enter()
  assert.equal(await offered(), true, 'hints from the start again')
  g.act('title')
  g.act('set', { name: 'hints', value: false })
  await t.enter()
  assert.equal(await offered(), false, 'no hints wanted')
})
test('a mistake in one part is written down once and the game goes on', async () => {
  const wrong = [],
    old = console.error
  console.error = (...a) => wrong.push(a.map(String).join(' '))
  try {
    const t = table(),
      { g, run, until, world, events } = t
    await t.enter()
    until(() => g.match.phase === 'fight', 9)
    let drawn = 0
    world.render = () => {
      drawn++
    }
    const update = world.update
    world.update = () => {
      throw new Error('a body fell apart')
    }
    events.on('hit', () => {
      throw new Error('no such sound')
    })
    const at = g.match.tick
    run(2)
    assert.ok(g.match.tick >= at + 100, 'the fight goes on')
    assert.ok(drawn > 100, 'and is drawn')
    await beat(t)
    assert.equal(wrong.filter((x) => /fell apart/.test(x)).length, 1)
    assert.equal(wrong.filter((x) => /no such sound/.test(x)).length, 1)
    world.update = update
    until(() => g.match.phase === 'fight', 9)
    g.match.step = () => {
      throw new Error('lost count')
    }
    run(1)
    assert.equal(g.flow.place, 'title')
    assert.equal(t.ui.open, 'title')
    run(1)
    assert.equal(g.match.phase, 'fight')
    assert.equal(g.flow.kind, 'demo')
    g.act('play', { mode: 'versus' })
    g.act('pick', { p1: 'sable', p2: 'mako' })
    await t.soon()
    run(0.5)
    assert.equal(g.flow.kind, 'versus')
    g.match.step = () => {
      throw new Error('lost count again')
    }
    t.ui.open = ''
    run(0.2)
    assert.equal(g.flow.place, 'title')
    assert.equal(t.ui.open, 'title')
    g.match.step = () => {
      throw new Error('again')
    }
    run(1)
    assert.equal(t.ui.open, 'title')
    g.act('play', { mode: 'versus' })
    g.act('pick', { p1: 'mako', p2: 'sable' })
    await t.soon()
    until(() => g.match.phase === 'fight', 9)
    assert.equal(g.flow.kind, 'versus')
  } finally {
    console.error = old
  }
})
test('the last blow, shown once more, ends with a press of its own, not with hammering', async () => {
  const t = table(),
    { g } = t
  await t.enter()
  await beat(t)
  assert.equal(g.match.phase, 'ending')
  const C = g.cinema,
    was = C.skip
  let ended = 0
  C.own = true
  C.skip = () => {
    ended++
  }
  const go = (n, every) => {
    for (let i = 0; i < n; i++) g.flow.hurry(every && i % every < 2 ? 16 : 0, 1 / 60)
  }
  go(90, 12)
  assert.equal(ended, 0, 'whoever still hammers the buttons never sees it')
  go(40)
  g.flow.hurry(16, 1 / 60)
  assert.equal(ended, 1, 'a press does not end it')
  C.own = false
  C.skip = was
})

test('the fight display reflects training, remapped controls and the current ladder opponent', async () => {
  const t = table(),
    { g, ui, run, sent } = t
  await t.enter('training', 'mako')
  run(1)
  assert.equal(ui.last.training, true)
  assert.equal(ui.last.p1.key, 'I')
  assert.equal(ui.last.p2.key, '')
  g.act('bind', { player: 0, button: 'T', code: 'KeyU' })
  run(0.1)
  assert.equal(ui.last.p1.key, 'U')
  g.act('pause')
  g.act('title')
  await t.enter('ladder')
  assert.deepEqual(sent.versus[2].ladder, { fight: 1, total: 8 })
  run(4)
  assert.equal(ui.last.training, false)
  assert.deepEqual([ui.last.p1.role, ui.last.p2.role], ['YOU', 'CPU'])
  assert.equal(ui.last.p1.key, '')
})

test('whoever picks a fighter who is still being built is told so, until the fighter is there or the choice is given up', async () => {
  const t = table({ roster: ['sable', 'mako', 'vesper'] }),
    { g, ui, soon } = t
  let come
  const stand = (ids) => () => {
    t.world.cast.forEach((h, i) => {
      h.id = h.who = ids[i]
    })
    return true
  }
  g.preparePair = (ids) =>
    ids.includes('vesper')
      ? new Promise((go) => {
          come = () => go(stand(ids))
        })
      : Promise.resolve(stand(ids))
  g.start()
  g.act('play', { mode: 'versus' })
  await soon()
  const pick = { p1: 'vesper', p2: 'mako', mode: 'versus' }
  g.act('hover', pick)
  assert.equal(ui.toasted, undefined, 'looking around is not disturbed')
  g.act('pick', pick)
  assert.equal(ui.toasted, 'Vesper is on the way')
  g.act('back', { from: 'select' })
  assert.equal(ui.toasted, '', 'given up')
  g.act('play', { mode: 'versus' })
  await soon()
  g.act('pick', pick)
  assert.equal(ui.toasted, 'Vesper is on the way')
  come()
  await soon()
  assert.equal(ui.toasted, '', 'the fighter is there')
  assert.notEqual(g.flow.place, 'select')
})

test('Dawn Mage keeps each recorded opponent’s own moves and stats on either side', () => {
  const roster = Object.keys(FIGHTERS)
  for (const id of roster)
    for (const who of [
      ['ranger', id],
      [id, 'ranger'],
    ]) {
      const { g, world } = table({ roster })
      world.cast.forEach((h, i) => Object.assign(h, { id: who[i], mocap: who[i] !== 'ranger' }))
      world.recorded = world.cast.some((h) => h.mocap)
      world.mocap = world.cast.every((h) => h.mocap)
      g.begin({ who })
      assert.equal(g.free, id === 'ranger')
      assert.deepEqual(
        g.match.f.map((f) => f.kit),
        who,
      )
      for (const f of g.match.f) assert.ok(f.d === FIGHTERS[f.kit], f.kit)
    }
  for (const id of Object.keys(FREE)) {
    const { g, world } = table({ roster: Object.keys(FREE) })
    world.recorded = world.mocap = false
    world.cast[0].id = id
    world.cast[1].id = 'ranger'
    g.begin({ who: [id, 'ranger'] })
    assert.equal(g.free, true)
    assert.ok(g.match.f[0].d === FREE[id])
  }
})

test('a round that no last blow has decided says who gets it and why', async () => {
  const start = async (mode) => {
    const t = table()
    t.lines = []
    t.ui.toast = (text) => {
      if (text) t.lines.push(text)
    }
    await t.enter(mode)
    t.until(() => t.g.match.phase === 'fight', 20)
    return t
  }
  const left = (t, a, b, time = 2) => {
      const [p, q] = t.g.match.f
      p.hp = p.max * a
      q.hp = q.max * b
      t.g.match.time = time
      t.said.length = 0
      t.run(0.2)
    },
    next = (t, round) => t.until(() => t.g.match.round === round && t.g.match.phase === 'fight', 20)
  let t = await start('ladder')
  left(t, 0.5, 0.4)
  assert.deepEqual([t.said.at(-1), t.lines.at(-1)], ['time', 'You have more health left and win the round'])
  next(t, 2)
  left(t, 0.3, 0.4)
  assert.equal(t.lines.at(-1), 'Mako has more health left and wins the round')
  next(t, 3)
  left(t, 0.5, 0.2)
  assert.equal(t.lines.at(-1), 'You have more health left and win the fight')
  t = await start('ladder')
  left(t, 0.5, 0.5)
  assert.deepEqual([t.said.at(-1), t.lines.at(-1)], ['extra', 'Same health left. The first hit wins'])
  t.g.match.f[0].hp -= 5
  t.run(0.1)
  assert.deepEqual([t.said.at(-1), t.lines.at(-1)], ['firsthit', 'Mako wins the round'])
  next(t, 2)
  assert.equal(t.g.match.sudden, false)
  left(t, 0.5, 0.5)
  left(t, 0.5, 0.5)
  assert.deepEqual([t.said.at(-1), t.lines.at(-1)], ['time', 'Both get the round'], 'nobody hit in the ten seconds')
  t = await start('versus')
  left(t, 0.5, 0.4)
  assert.equal(
    t.lines.at(-1),
    'Sable has more health left and wins the round',
    'two people at one game are called by name',
  )
  t = await start('ladder')
  drawRound(t.g.match, { x: 0, y: 1 })
  t.run(0.5)
  assert.equal(t.said.at(-1), 'double')
  assert.equal(t.lines.length, 0, 'the fall belongs to the picture')
  t.run(1)
  assert.equal(t.lines.at(-1), 'Both get the round')
})

test('a rival who is still loading is announced under the big word until they are there, and a second press changes nothing', async () => {
  const wait = async (fails = false, early = false) => {
    const t = table({ roster: ['sable', 'mako', 'ranger'] }),
      { g } = t
    t.lines = []
    t.ui.resultLine = (text) => t.lines.push(text)
    let come = null,
      asked = 0
    g.preparePair = (ids) =>
      ids.includes('ranger')
        ? new Promise((go, no) => {
            asked++
            come = () =>
              fails
                ? no(new Error('no line'))
                : go(() => {
                    t.world.cast = ids.map((who) => ({ who, body: { hurt() {} } }))
                    return true
                  })
          })
        : Promise.resolve(() => {
            t.world.cast = ids.map((who) => ({ who, body: { hurt() {} } }))
            return true
          })
    await t.enter()
    await twice(t)
    t.until(() => t.ui.open === 'result', 20)
    t.run(1.2)
    if (early) {
      come()
      await t.soon()
    }
    g.act('rematch')
    await t.soon()
    return {
      t,
      g,
      come: async () => {
        come()
        for (let i = 0; i < 4; i++) {
          await t.soon()
          t.run(0.1)
        }
      },
      get asked() {
        return asked
      },
    }
  }
  const a = await wait()
  assert.deepEqual(a.t.lines, ['Dawn Mage is on the way'])
  a.t.run(12)
  assert.equal(a.g.flow.place, 'result')
  a.g.act('rematch')
  await a.t.soon()
  assert.equal(new Set(a.t.lines).size, 1)
  assert.equal(a.asked, 1, 'loaded once')
  await a.come()
  assert.equal(a.g.match.f[1].kit, 'ranger')
  assert.notEqual(a.g.flow.place, 'result')
  const b = await wait(true)
  await b.come()
  assert.notEqual(b.g.flow.place, 'result')
  assert.equal(b.g.match.f[1].kit, 'mako', 'who cannot be loaded does not come')
  const c = await wait(false, true)
  assert.deepEqual(c.t.lines, [], 'nobody waits, nothing to say')
})
test('a start that breaks off gives the interface back what it was doing', async () => {
  const asked = [],
    t = table()
  Object.assign(t.world, {
    ahead: { everywhere: () => () => {}, dry: async () => Promise.reject(new Error('broken')) },
  })
  t.ui.rest = async (on) => {
    asked.push(on)
  }
  await assert.rejects(t.g.warm(), /broken/)
  assert.deepEqual(asked, [true, false])
})
