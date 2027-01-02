import type { ArcadeHost, GameSocket } from '../src/game/online.ts'
import type { ParentReply } from '../src/game/visits.ts'
import { isRecord } from '../src/data.ts'
import { present } from './present.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { table, type TableOptions, type Table } from './table.ts'
import { IN } from '../src/sim/limits.ts'
import { createVisit } from '../src/game/visits.ts'
import type { Played } from '../src/game/tally.ts'

interface VisitLog {
  at: string
  s: number
  steps: Record<string, number | undefined>
  n: Record<string, number | undefined>
  play: Played
}

function hostPage(arm = 'guide') {
  let t = 0
  let message: ((event: ParentReply) => void) | undefined
  const logs: VisitLog[] = [],
    origin = 'https://last-rites.openwebarcade.com'
  const parent = {
    postMessage(m: { log: VisitLog }, target?: string | WindowPostMessageOptions) {
      assert.equal(target, origin)
      logs.push(m.log)
    },
  }
  const win = {
    location: { hostname: 'play.openwebarcade.com', ancestorOrigins: [origin] },
    document: Object.assign(new EventTarget(), { hidden: false }),
    parent,
    addEventListener(k: 'message' | 'pagehide', f: (event: ParentReply) => void) {
      if (k === 'message') message = f
    },
  }
  const on = {
    message: (event: ParentReply) => present(message)(event),
    visibilitychange: () => win.document.dispatchEvent(new Event('visibilitychange')),
  }
  const visit = present(createVisit(win, () => t))
  const group = { source: parent, origin, data: { owa: 'school-1', arm } }
  on.message({ ...group, origin: 'https://example.org' })
  on.message({ ...group, source: {} })
  assert.equal(visit.guide, true)
  on.message(group)
  visit.ready()
  return {
    logs,
    visit,
    win,
    on,
    group,
    advance: (ms: number) => {
      t += ms
    },
  }
}

function gameWithSchool(options: TableOptions & { arm?: string } = {}) {
  const { visit, logs } = hostPage(options.arm)
  const t = table({ ...options, visit })
  t.ui.school = (d) => {
    t.sent.school = d
    t.ui.open = 'school'
  }
  t.ui.coach = (d) => {
    t.sent.coach = d
  }
  t.ui.opponent = (state) => {
    t.sent.opponent = state
  }
  t.ui.lobby = (d) => {
    t.ui.open = 'lobby'
    t.sent.lobby = d
  }
  return { ...t, logs, last: () => present(logs.at(-1)) }
}

async function result(t: Table, victory = false) {
  await t.enter('ladder')
  for (let round = 1; round <= 2; round++) {
    t.until(() => t.g.match.phase === 'fight' && t.g.match.round === round, 9)
    t.tap('KeyA')
    t.g.match.time = 1
    t.g.match.f[victory ? 1 : 0].hp = 100
    t.run(0.1)
  }
  t.until(() => t.g.flow.place === 'result', 9)
  await t.soon()
}

test('school starts in the tutorial, pauses, resumes and saves three real anti-airs across visits', async () => {
  const kept = {},
    t = gameWithSchool({ kept }),
    { g, run, sent } = t
  t.input.change(0, 'C', 'KeyP')
  await t.enter('school')
  assert.equal(t.ui.open, 'school')
  assert.equal(g.paused, true)
  g.act('lesson', { id: 'constructor' })
  assert.equal(t.ui.open, 'school')
  g.act('lesson', { id: 'air' })
  run(1)
  assert.match(present(sent.coach).line, /\[P\]/i)
  assert.equal(g.match.phase, 'fight')
  assert.equal(present(g.flow.lesson).speed, 0.55)
  assert.equal(t.last().n.airTry, undefined)
  g.act('pause')
  assert.equal(sent.coach, null)
  assert.equal(present(sent.school).resume, true)
  const still = g.match.p
  run(1)
  assert.equal(g.match.p, still)
  g.act('resumeDrill')
  assert.equal(present(t.sent.coach).id, 'air')
  g.act('pause')
  g.act('watchLesson')
  assert.equal(present(t.sent.coach).state, 'watch')
  t.key('KeyP', true)
  run(0.1)
  t.key('KeyP')
  run(0.1)
  assert.notEqual(present(t.sent.coach).state, 'watch')
  let jump = -1
  t.events.on('jump', () => {
    jump = g.match.p
  })
  t.events.on('round', () => {
    jump = -1
  })
  let pressed = false
  for (let i = 0; i < 1300 && g.flow.lesson; i++) {
    const hit = jump >= 0 && g.match.p - jump === 16 && !pressed
    if (jump < 0) pressed = false
    if (hit) pressed = true
    t.key('KeyS')
    t.key('KeyP', hit)
    run(1 / 60)
  }
  assert.deepEqual(present(sent.school).passed, { id: 'air', attempts: 3 })
  assert.ok(!t.said.includes('first'), 'a lesson has no first blood')
  assert.equal(t.last().n.airClear, 1)
  assert.deepEqual(gameWithSchool({ kept }).memory.data.skills, ['air'])
  assert.equal(t.last().steps.again, undefined)
  assert.deepEqual(present(sent.school).applied, [])
  t.key('KeyS', false)
  t.key('KeyP', false)
  g.act('applyLesson')
  await t.soon()
  t.until(() => g.flow.kind === 'ladder' && g.match.phase === 'fight', 10)
  assert.equal(g.match.f[0].kit, 'sable')
  t.tap('KeyA')
  assert.equal(t.last().steps.again, undefined)
  assert.equal(t.last().n.airUse, undefined)
  t.events.send('jump', { side: 1, x: 0, wall: false })
  t.events.send('hit', { x: 0, y: 1, dir: 1, kind: 'solid', by: 0, side: 1, move: 'dC', dmg: 30, combo: 1, air: true })
  assert.equal(t.last().n.airUse, 1)
  const next = gameWithSchool({ kept })
  next.g.start()
  next.g.act('school')
  assert.deepEqual(present(next.sent.school).applied, ['air'])
  assert.equal(next.last().n.airUse, undefined)
})

test('free training from school retains the saved skills and offers a return to the lessons', () => {
  const t = gameWithSchool(),
    { g, sent } = t
  t.memory.data.skills = ['air']
  g.start()
  g.act('school')
  g.act('freePractice')
  t.until(() => g.flow.kind === 'training', 4)
  g.act('pause')
  g.act('school')
  assert.deepEqual(present(sent.school).cleared, ['air'])
  g.act('title')
  assert.equal(g.flow.place, 'title')
})

test('suggestion versus menu, practice never counts as a second fight and a win keeps its rung', async () => {
  for (const arm of ['menu', 'guide']) {
    const t = gameWithSchool({ arm }),
      { g, sent } = t
    await result(t, true)
    const run = present(g.flow.run)
    assert.equal(run.streak, 1)
    assert.equal(!!present(sent.result).lesson, arm === 'guide')
    assert.equal(t.last().n.ends, 1)
    g.act('school')
    if (arm === 'menu') {
      assert.equal(t.ui.open, 'school')
      g.act('lesson', { id: 'space' })
    }
    assert.equal(g.flow.kind, 'school')
    t.tap('KeyA')
    assert.equal(t.last().steps.again, undefined)
    g.act('pause')
    g.act('continueFight')
    await t.soon()
    t.until(() => g.match.phase === 'fight', 9)
    assert.equal(g.flow.kind, 'ladder')
    assert.equal(g.flow.run, run)
    assert.equal(run.rung, 1)
    assert.equal(t.last().steps.again, undefined)
    t.tap('KeyJ')
    assert.equal(t.last().steps.again, 0)
    assert.equal(t.last().n.solos, 2)
  }
})

function withRelay() {
  const rooms: string[] = [],
    sockets: GameSocket[] = [],
    messages: Record<string, unknown>[] = []
  const host: ArcadeHost = {
    room(code) {
      rooms.push(code)
    },
    profile: () => Promise.resolve(null),
    connect: () => {
      const socket = {
        readyState: 1,
        send(s: string) {
          const data: unknown = JSON.parse(s)
          assert.ok(isRecord(data))
          messages.push(data)
        },
        close() {
          this.readyState = 3
        },
      }
      sockets.push(socket)
      return Promise.resolve({ socket, ticket: 'dev' })
    },
  }
  const t = gameWithSchool({ host })
  t.g.preparePair = () => Promise.resolve(() => true)
  const receive = (d: object) =>
    present(present(sockets.at(-1)).onmessage)(new MessageEvent('message', { data: JSON.stringify(d) }))
  const hello = async (mode: string) => {
    await t.soon()
    present(present(sockets.at(-1)).onopen)(new Event('open'))
    assert.equal(present(messages.at(-1)).mode, mode)
  }
  return { ...t, rooms, sockets, messages, receive, hello }
}

test('watching never seats the player, search can be cancelled or hidden, and stale sockets cannot win the race', async () => {
  const t = withRelay(),
    { g, receive, hello, sockets, sent } = t
  await result(t)
  await hello('watch')
  assert.equal(g.flow.connected, false)
  receive({ t: 'available', waiting: true })
  assert.equal(sent.opponent, 'ready')
  assert.equal(t.last().steps.queue, undefined)
  receive({ t: 'available', waiting: false })
  assert.equal(sent.opponent, 'idle')
  g.act('find')
  await hello('quick')
  assert.equal(sockets[0].readyState, 3)
  const stale = sockets[1]
  receive({ t: 'waiting' })
  assert.equal(sent.opponent, 'search')
  g.act('find')
  assert.equal(stale.readyState, 3)
  assert.equal(t.last().steps.cancel, 0)
  await hello('watch')
  present(stale.onmessage)(new MessageEvent('message', { data: JSON.stringify({ t: 'match', side: 0, players: [] }) }))
  assert.equal(g.flow.place, 'result')
  g.act('find')
  await hello('quick')
  t.page.hidden = true
  t.page.listeners.visibilitychange.forEach((f) => f())
  assert.equal(present(sockets.at(-1)).readyState, 3)
  t.page.hidden = false
  t.page.listeners.visibilitychange.forEach((f) => f())
  await hello('quick')
  assert.equal(sent.opponent, 'search')
  g.act('rematch')
  assert.deepEqual(
    sockets.map((s) => s.readyState),
    sockets.map((_, i) => (i === sockets.length - 1 ? 1 : 3)),
    'the next fight leaves the search alone',
  )
  assert.deepEqual(t.rooms, [])
  await t.soon()
  t.until(() => g.match.phase === 'fight', 10)
  assert.equal(g.flow.kind, 'ladder')
  g.act('title')
  assert.ok(sockets.every((s) => s.readyState === 3))
})

test('an empty hall can search, keep moving and return to the hall on cancel or hide', async () => {
  const t = withRelay(),
    { g, hello, receive, sockets } = t
  await t.enter('online')
  t.until(() => g.flow.meets, 5)
  await hello('world')
  receive({ t: 'floor', id: 'me', players: [] })
  await hello('watch')
  assert.equal(g.flow.look().action, 'find')
  assert.equal(t.last().steps.play, undefined)
  t.tap('KeyW')
  assert.equal(t.last().steps.play, 0)
  t.tap('Space')
  assert.equal(sockets[0].readyState, 1, 'who searches still stands in the hall')
  await hello('quick')
  const seek = present(sockets.at(-1))
  receive({ t: 'waiting' })
  assert.equal(g.flow.look().action, 'search')
  const before = g.flow.me.z
  t.key('KeyW')
  t.run(0.3)
  t.key('KeyW', false)
  assert.notEqual(g.flow.me.z, before)
  g.act('find')
  assert.equal(t.last().at, 'world')
  assert.equal(seek.readyState, 3)
  assert.equal(g.flow.look().action, 'find')
  await hello('watch')
  g.act('find')
  await hello('quick')
  g.flow.hide()
  assert.equal(present(sockets.at(-1)).readyState, 3)
  g.flow.wake()
  await hello('quick')
  assert.equal(g.flow.look().action, 'search')
  assert.equal(sockets[0].readyState, 1)
  g.act('title')
  assert.ok(sockets.every((s) => s.readyState === 3))
})

test('the title opens the four lessons in one action and still permits a fighter change', async () => {
  const { g, sent, soon } = gameWithSchool()
  g.start()
  g.act('school')
  assert.equal(g.flow.place, 'school')
  g.act('changeStudent')
  assert.equal(g.flow.place, 'select')
  g.act('pick', { p1: 'mako' })
  await soon()
  assert.equal(present(sent.school).who, 'mako')
  g.act('lesson', { id: 'punish' })
  assert.equal(g.match.f[0].kit, 'mako')
})

test('a stage change finishes before school pauses the title and cannot take over a later choice', async () => {
  const t = gameWithSchool(),
    { g } = t
  let arrive: (() => void) | undefined
  g.start()
  g.arenas.settled = () =>
    new Promise<void>((resolve) => {
      arrive = resolve
    })
  g.act('school')
  assert.equal(g.paused, false)
  assert.equal(g.flow.place, 'title')
  present(arrive)()
  await t.soon()
  assert.equal(g.flow.place, 'school')
  assert.equal(g.paused, true)
  g.act('title')
  g.act('school')
  g.act('play', { mode: 'ladder' })
  present(arrive)()
  await t.soon()
  assert.equal(g.flow.place, 'select')
})

for (const reason of ['failed download', 'cancel while loading', 'leave after ready']) {
  test('a public match returns to the earned solo result on ' + reason, async () => {
    const t = withRelay(),
      { g, hello, receive } = t
    await result(t, true)
    const run = present(g.flow.run),
      ending = t.sent.result
    assert.equal(run.streak, 1)
    await hello('watch')
    g.act('find')
    await hello('quick')
    let finish: (() => void) | undefined
    g.preparePair = async (ids) => {
      if (reason === 'failed download') throw new Error('Download failed')
      if (reason === 'cancel while loading')
        await new Promise<void>((resolve) => {
          finish = resolve
        })
      return () => {
        t.world.cast.forEach((actor, i) => {
          actor.id = ids[i]
        })
        return true
      }
    }
    receive({
      t: 'match',
      side: 1,
      players: [
        { name: 'One', fighter: 'mako' },
        { name: 'Two', fighter: 'sable' },
      ],
    })
    await t.soon()
    if (reason === 'cancel while loading') {
      g.act('cancelOnline')
      present(finish)()
    } else if (reason === 'leave after ready') {
      assert.equal(present(t.messages.at(-1)).t, 'ready')
      receive({ t: 'leave' })
    }
    await t.soon()
    assert.equal(t.ui.open, 'result')
    assert.equal(t.sent.result, ending)
    assert.equal(g.flow.run, run)
    assert.equal(g.flow.kind, 'ladder')
    assert.equal(run.over, false)
    assert.equal(run.rung, 1)
    assert.equal(t.last().steps.duel, undefined)
    assert.equal(t.last().steps.again, undefined)
    await hello(reason === 'leave after ready' ? 'quick' : 'watch')
    g.preparePair = (ids) =>
      Promise.resolve(() => {
        t.world.cast.forEach((actor, i) => {
          actor.id = ids[i]
        })
        return true
      })
    g.act('rematch')
    await t.soon()
    t.run(0.6)
    await t.soon()
    t.until(() => g.flow.kind === 'ladder' && g.flow.place === 'fight', 10)
    assert.equal(g.match.f[0].kit, 'sable')
    assert.equal(g.flow.run, run)
    assert.equal(run.streak, 1)
    g.act('title')
  })
}

test('only an opted-in match transfers the ladder to a public duel', async () => {
  const t = withRelay(),
    { g, receive, hello } = t
  await result(t)
  await hello('watch')
  g.act('find')
  await hello('quick')
  assert.ok(g.flow.run)
  receive({
    t: 'match',
    side: 1,
    players: [
      { name: 'One', fighter: 'sable' },
      { name: 'Two', fighter: 'mako' },
    ],
  })
  await t.soon()
  assert.equal(present(t.messages.at(-1)).t, 'ready')
  assert.ok(g.flow.run)
  receive({ t: 'start' })
  assert.equal(g.flow.run, null)
  assert.equal(g.flow.kind, 'online')
  assert.equal(t.last().steps.matched, 0)
  assert.equal(t.last().steps.duel, undefined)
  const m = g.match
  m.start()
  m.fight()
  g.flow.step(m, IN.A, 0)
  assert.equal(t.last().steps.duel, undefined)
  g.flow.step(m, 0, IN.A)
  assert.equal(t.last().steps.duel, 0)
  assert.equal(t.last().steps.again, 0)
  assert.deepEqual(t.last().play, {
    m: {},
    f: { sable: { n: 1, l: 1 }, mako: { n: 1 } },
    o: { mako: { n: 1, l: 1 }, sable: { n: 1 } },
    a: { foundry: 2 },
  })
  g.act('title')
})

test('the visit clock excludes background time, and skill use requires a clear first', () => {
  const { logs, visit, advance, win, on } = hostPage()
  visit.begin('ladder')
  visit.input('ladder')
  for (let i = 0; i < 8; i++) {
    advance(250)
    visit.tick(true)
  }
  win.document.hidden = true
  on.visibilitychange()
  advance(20000)
  win.document.hidden = false
  on.visibilitychange()
  visit.result(true)
  visit.use('air')
  assert.equal(present(logs.at(-1)).s, 2)
  assert.equal(present(logs.at(-1)).n.active, 2)
  assert.equal(present(logs.at(-1)).n.airUse, undefined)
  visit.start('air')
  for (let i = 0; i < 3; i++) visit.rep('air', true, i === 2)
  visit.use('air')
  assert.equal(present(logs.at(-1)).n.airUse, 1)
  assert.equal(present(logs.at(-1)).steps.applied, 2)
})
