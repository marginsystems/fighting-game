import { present } from './present.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { table, type Table } from './table.ts'
import { type StorageMap, type TableOptions } from './table.ts'
import { FIGHTERS, FREE } from '../src/sim/moves.ts'
import { drawRound } from '../src/sim/ending.ts'
import { createRun } from '../src/game/ladder.ts'
import { readTape } from '../src/game/replay.ts'
import { createBookmark, type ReturnPlace } from '../src/game/settings.ts'
import { silentWorld } from '../dev/audio/silent.ts'
import { beat, twice, lose } from './flow-round.ts'

interface Reloaded {
  tabbed: StorageMap
  reloaded?: number
}
const tab = (kept: StorageMap = {}, tabbed: StorageMap = {}) => {
  const store = {
    getItem: (k: string) => tabbed[k] ?? null,
    setItem: (k: string, v: string) => {
      tabbed[k] = v
    },
    removeItem: (k: string) => {
      delete tabbed[k]
    },
  }
  return (more: TableOptions = {}) => {
    const bookmark = createBookmark(store),
      t: Table & Reloaded = Object.assign(
        table({
          kept,
          bookmark,
          reload: () => {
            t.reloaded = (t.reloaded || 0) + 1
          },
          ...more,
        }),
        { tabbed },
      )
    if (bookmark.was) t.world.cast = silentWorld(bookmark.was.pair).cast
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
  assert.deepEqual([u.g.flow.place, present(u.g.flow.run).streak, present(u.g.flow.run).rung], ['names', 1, 1])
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
  assert.deepEqual([present(u.g.flow.run).streak, present(u.g.flow.run).rung], [1, 1])
  await u.soon()
  lose(u)
  assert.equal(present(u.g.flow.run).falls, 1)
  const hp = present(u.g.flow.run).foe.hp
  u.g.act('light')
  await u.soon()
  u = page()
  u.g.start()
  assert.deepEqual(
    [present(u.g.flow.run).streak, present(u.g.flow.run).falls, present(u.g.flow.run).over],
    [0, 1, false],
  )
  assert.equal(present(u.g.flow.run).foe.hp, hp, 'the help after a lost fight is still there')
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
  assert.deepEqual([present(u.g.flow.run).streak, present(u.g.flow.run).rung], [0, 1])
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
  const good: ReturnPlace = {
      mode: 'ladder',
      pair: ['sable', 'mako'],
      sets: [0, 0],
      run: { rung: 1, streak: 1, falls: 0 },
    },
    read = (text: string) => createBookmark({ getItem: () => text, setItem() {}, removeItem() {} }).was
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
  const slow = (o: TableOptions = {}, light = false) => {
    const page = tab(),
      t = page(o)
    if (light) t.world.light = true
    t.g.start()
    for (let i = 0; i < 900; i++) {
      const dt = i < 20 ? 1 / 60 : 0.05
      t.g.tick(dt, dt)
    }
    return t
  }
  let t = slow()
  assert.equal(t.ui.knows.lasts, true)
  assert.equal(t.ui.knows.slow, true)
  assert.match(t.ui.toasted ?? '', /light picture/)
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
  ] as const) {
    const t = table()
    t.world.where = (s, bone) => (s === side && bone === 'head' && x !== null ? [x, 1.5, 0] : undefined)
    t.world.director.toScreen = (a, b) => [0.5 + a * 0.2, b * 0.4]
    await t.enter()
    if (side) lose(t)
    else {
      await twice(t)
      t.until(() => t.ui.open === 'result', 20)
    }
    assert.equal(present(t.sent.result).at?.toFixed(2), at)
  }
})
test('a tape plays the same fight again, to the last point', async () => {
  const t = table(),
    { g, run, tap } = t
  await t.enter()
  let n = 0
  const log: number[][] = []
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
  const tape = readTape(JSON.stringify(g.flow.tape)).data,
    end = g.match.f.map((f) => [f.hp, f.x, f.y, f.wins]),
    at = tape.steps,
    first = log.splice(0)
  assert.ok(first.length > 10, `${first.length} blows`)
  const o = table(),
    hits: number[][] = []
  o.events.on('hit', (e) => hits.push([e.side, e.dmg, +e.x.toFixed(6)]))
  o.g.start()
  o.run(1)
  hits.length = 0
  assert.equal(o.g.flow.watch(tape), true)
  const m = o.g.match,
    one = m.step.bind(m)
  let then: number[][] | null = null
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
  assert.equal(present(g.flow.run).rung, 1)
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

test('a mistake in one part is written down once and the game goes on', async () => {
  const wrong: string[] = [],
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
  const go = (n: number, every = 0) => {
    for (let i = 0; i < n; i++) g.flow.hurry(every && i % every < 2 ? 16 : 0, 1 / 60)
  }
  go(90, 12)
  assert.equal(ended, 0, 'whoever still hammers the buttons never sees it')
  go(40)
  g.flow.hurry(16, 1 / 60)
  assert.equal(ended, 1, 'a fresh press ends the replay')
  C.own = false
  C.skip = was
})

test('the fight display reflects training, remapped controls and the current ladder opponent', async () => {
  const t = table(),
    { g, ui, run, sent } = t
  await t.enter('training', 'mako')
  run(1)
  assert.ok(ui.last)
  assert.equal(ui.last.training, true)
  assert.equal(ui.last.p1.key, 'I')
  assert.equal(ui.last.p2.key, '')
  g.act('bind', { player: 0, button: 'T', code: 'KeyU' })
  run(0.1)
  assert.equal(ui.last.p1.key, 'U')
  g.act('pause')
  g.act('title')
  await t.enter('ladder')
  assert.deepEqual(present(sent.versus)[2]?.ladder, { fight: 1, total: 8 })
  run(4)
  assert.equal(ui.last.training, false)
  assert.deepEqual([ui.last.p1.role, ui.last.p2.role], ['YOU', 'CPU'])
  assert.equal(ui.last.p1.key, '')
})

test('whoever picks a fighter who is still being built is told so, until the fighter is there or the choice is given up', async () => {
  const t = table({ roster: ['sable', 'mako', 'vesper'] }),
    { g, ui, soon } = t
  let come: () => void = () => assert.fail('no fighter load pending')
  const stand = (ids: string[]) => () => {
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
  const start = async (mode: string) => {
    const lines: string[] = [],
      t = Object.assign(table(), { lines })
    t.ui.toast = (text) => {
      if (text) t.lines.push(text)
      return Promise.resolve()
    }
    await t.enter(mode)
    t.until(() => t.g.match.phase === 'fight', 20)
    return t
  }
  const left = (t: Table, a: number, b: number, time = 2) => {
      const [p, q] = t.g.match.f
      p.hp = p.max * a
      q.hp = q.max * b
      t.g.match.time = time
      t.said.length = 0
      t.run(0.2)
    },
    next = (t: Table, round: number) => t.until(() => t.g.match.round === round && t.g.match.phase === 'fight', 20)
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
    const lines: string[] = [],
      t = Object.assign(table({ roster: ['sable', 'mako', 'ranger'] }), { lines }),
      { g } = t
    t.ui.resultLine = (text) => t.lines.push(text)
    let come: () => void = () => assert.fail('no rival load pending'),
      asked = 0
    g.preparePair = (ids) =>
      ids.includes('ranger')
        ? new Promise((go, no) => {
            asked++
            come = () =>
              fails
                ? no(new Error('no line'))
                : go(() => {
                    t.world.cast = silentWorld(ids).cast
                    return true
                  })
          })
        : Promise.resolve(() => {
            t.world.cast = silentWorld(ids).cast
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
