import { present } from './present.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { table, type Table } from './table.ts'
import type { Cinema } from '../src/cinema/index.ts'
import type { SceneOverrides } from '../src/cinema/overrides.ts'
import { CHOOSE } from '../src/sim/limits.ts'
import { createEvents } from '../src/events.ts'
import { createHall } from '../src/game/hall.ts'
import { createShots } from '../src/game/shots.ts'
import { Director } from '../src/view/camera.ts'
import { silentWorld } from '../dev/audio/silent.ts'
import { installWindow, twice, offer } from './flow-round.ts'
import { impact, knockout } from './sound.ts'

interface Film extends Cinema {
  plays: [string, number][]
  stops: number
  skips: number
}
const film = (seconds: number) => {
  let left = 0
  const c: Film = {
    gore: 1,
    active: null,
    own: false,
    pace: 1,
    over: [],
    plays: [],
    stops: 0,
    skips: 0,
    has: (id) => ['cuts', 'gears', 'furnace', 'breaker'].includes(id),
    now: () => {
      assert.equal(c.active, null)
      return null
    },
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
  }
  return c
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
const stage = (seconds: number) => {
  const c = film(seconds),
    has = c.has
  c.has = (id) => has(id) || /^(enter|win)_(sable|mako)$/.test(id)
  return c
}
test('entrances with their own clock follow each other without a pause between them, and one press starts the fight', async () => {
  const cinema = stage(2),
    t = table({ cinema }),
    { g, until } = t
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
  let down: () => void = () => assert.fail('pointer listener missing')
  const restore = installWindow({
    addEventListener(name: string, fn: () => void) {
      if (name === 'pointerdown') down = fn
    },
  })
  try {
    const w = table()
    await w.enter()
    w.run(0.5)
    down()
    w.run(0.1)
    assert.equal(w.g.match.phase, 'ready', 'a finger on the picture')
  } finally {
    restore()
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
      t.world.cast = silentWorld(ids).cast
      return true
    })
  await t.enter()
  until(() => g.match.phase === 'ready', 9)
  assert.deepEqual(came(), ['enter_sable', 'enter_mako'])
  assert.equal(melts, 0)
  await twice(t)
  until(() => t.ui.open === 'result', 20)
  assert.equal(present(t.sent.result).note, 'Dawn Mage', 'it says who comes')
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
  const names = (t: Table & { skipped: number }) => {
      let go: ((on: boolean) => void) | null = null
      t.skipped = 0
      t.ui.versus = Object.assign(
        () => {
          t.ui.open = null
          return new Promise<boolean>((r) => {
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
    skips: boolean[] = []
  for (const press of [(t: Table) => t.tap('KeyJ'), (t: Table) => t.g.act('skip')]) {
    const t = Object.assign(table(), { skipped: 0 })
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
    run(1)
    if (press) {
      tap(press)
      run(0.05)
    }
    const took = until(() => ui.open === 'result', 6)
    assert.ok(press ? took < 0.1 : took > 2 && took < 2.6, `${took}`)
    run(5)
    assert.equal(seen.filter((n) => n === 'result').length, 1)
  }
})

test('the hall is seen at the moments at which it is heard, never twitches and is calm again in the next match', async () => {
  const events = createEvents(),
    did: [string, number][] = [],
    hall = createHall({ events, crowd: (name, amount) => did.push([name, +amount.toFixed(2)]) }),
    m = {
      phase: 'fight',
      f: [
        { hp: 1000, max: 1000 },
        { hp: 1000, max: 1000 },
      ],
    },
    go = (s: number) => {
      for (let i = 0; i < s * 60; i++) hall.update(1 / 60, m)
    },
    took = () => did.splice(0).map(([n]) => n)
  hall.reset()
  took()
  events.send('round', { n: 1, final: false })
  assert.deepEqual(took(), ['cheer'])
  go(4)
  assert.deepEqual(took(), [])
  events.send('hit', impact({ kind: 'crush' }))
  events.send('hit', impact({ kind: 'crush' }))
  events.send('hit', impact({ kind: 'light' }))
  go(0.5)
  events.send('hit', impact({ kind: 'crush' }))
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
  events.send('super', { side: 0, x: 1, who: 'sable', kit: 'sable' })
  go(4)
  assert.deepEqual(took(), ['gasp', 'chant'], 'they go on afterwards')
  events.send('ko', knockout(1, true))
  assert.deepEqual(took(), ['cheer'])
  events.send('finisher', { side: 0, id: 'cuts', name: 'cuts' })
  events.send('win', { side: 0, perfect: false })
  m.phase = 'ending'
  go(9)
  assert.deepEqual(took(), ['gasp', 'cheer'])
  hall.reset()
  assert.deepEqual(took(), ['idle'])
  const t = table(),
    seen: string[] = []
  Object.assign(t.world.stage, {
    crowd(name: string) {
      seen.push(name)
    },
  })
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
    run = (s: number) => {
      for (let i = 0; i < s * 60; i++) {
        shots.update(1 / 60)
        d.update(1 / 60, a, b)
      }
    },
    fits = (from: number, to: number) => {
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
      `held upright after ${t} seconds: ${d.toScreen(-1.3, 1).join(',')} ${d.toScreen(0, 1.95).join(',')} ${d.toScreen(0, 0).join(',')}`,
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
  const time = present(offer(ui).time)
  assert.ok(time > 4.2 && time < 4.8, `${time}`)
  g.act('finisher', { id: 'cuts' })
  run(0.1)
  assert.equal(g.match.finisher, 'cuts')
})
test('a scene keeps the poses of both while the game is paused', async () => {
  const over: SceneOverrides = [
      { name: 'scene', key: 'scene', t: 40 },
      { name: 'scene', key: 'scene', t: 40 },
    ],
    t = table(),
    { g, world, enter, run, until } = t,
    got: (SceneOverrides | undefined)[] = []
  await enter()
  until(() => g.match.phase === 'fight')
  g.cinema.over = over
  world.update = (_m, _a, _df, _dt, _real, o) => {
    got.push(o)
    return world.director.now
  }
  g.act('pause')
  assert.equal(g.paused, true)
  run(0.5)
  assert.ok(got.length)
  assert.ok(got.every((o) => o === over))
})
test('the finisher clock and keys return exactly where they were paused', async () => {
  const t = table(),
    { g, ui, run, until, tap } = t
  let left: number | null = null
  ui.finishers.remaining = (fraction) => {
    left = fraction
  }
  await t.enter('versus')
  await twice(t)
  until(() => ui.offer, 8)
  assert.equal(offer(ui).restore, false)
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
  assert.equal(offer(ui).restore, true)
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
      return offer(ui).teach
    }
  await t.enter()
  assert.equal(await offered(), true)
  g.act('pause')
  run(0.5)
  g.act('resume')
  assert.equal(offer(ui).teach, true, 'also after a pause')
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
