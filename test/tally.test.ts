import test from 'node:test'
import assert from 'node:assert/strict'
import { createTally, type Played } from '../src/game/tally.ts'
import { createVisit, type ParentReply } from '../src/game/visits.ts'
import { present } from './present.ts'
import { table, type TableOptions } from './table.ts'

interface Report {
  n: Record<string, number | undefined>
  play: Played
}

function counted(options: TableOptions = {}) {
  let clock = 0
  let leave: ((event: ParentReply) => void) | undefined
  const reports: Report[] = []
  const page = {
    location: { hostname: 'play.openwebarcade.com', ancestorOrigins: ['https://openwebarcade.com'] },
    document: Object.assign(new EventTarget(), { hidden: false }),
    parent: {
      postMessage(message: { log: Report }) {
        reports.push(message.log)
      },
    },
    addEventListener(name: 'message' | 'pagehide', go: (event: ParentReply) => void) {
      if (name === 'pagehide') leave = go
    },
  }
  const visit = present(createVisit(page, () => clock))
  const t = table({ ...options, visit })
  visit.ready()
  return {
    ...t,
    read: () => {
      present(leave)({ source: page.parent, origin: '', data: null })
      return present(reports.at(-1))
    },
    pass: (seconds: number) => {
      for (let i = 0; i < seconds * 50; i++) {
        clock += 20
        t.g.tick(1 / 60)
      }
    },
    fights: (kind: string) => t.until(() => t.g.flow.kind === kind && t.g.match.phase === 'fight', 20),
  }
}

type Counted = ReturnType<typeof counted>

function decide(t: Counted, winner: number) {
  for (let round = 1; round <= 2; round++) {
    t.until(() => t.g.match.phase === 'fight' && t.g.match.round === round, 20)
    t.g.match.time = 1
    t.g.match.f[1 - winner].hp = 100
    t.run(0.1)
  }
  t.until(() => t.g.flow.place === 'result', 20)
}

test('a solo fight counts from its first input, with its fighter, opponent, arena, time and result', async () => {
  const t = counted()
  await t.enter('ladder', 'mako')
  t.fights('ladder')
  assert.deepEqual(t.read().play, { m: {}, f: {}, o: {}, a: {} })
  t.tap('KeyA')
  t.pass(3)
  t.events.send('super', { side: 0, who: 'mako', kit: 'mako', x: 0 })
  t.events.send('super', { side: 1, who: 'sable', kit: 'sable', x: 0 })
  assert.deepEqual(t.read().play, {
    m: { solo: 3 },
    f: { mako: { n: 1, s: 3, c: 1 } },
    o: { sable: { n: 1 } },
    a: { foundry: 1 },
  })
  assert.equal(t.read().n.supers, 1)
  decide(t, 1)
  const { play, n } = t.read()
  assert.deepEqual(play.f, { mako: { n: 1, s: 3, l: 1, c: 1 } })
  assert.deepEqual(play.o, { sable: { n: 1, l: 1 } })
  assert.equal(n.ends, 1)
})

test('the fighter the menu offers is not a choice, and the next fight adds to the same line', async () => {
  const t = counted()
  await t.enter('ladder')
  t.fights('ladder')
  t.tap('KeyA')
  decide(t, 0)
  assert.deepEqual(t.read().play.f, { sable: { n: 1, w: 1 } })
  t.g.act('rematch')
  await t.soon()
  t.fights('ladder')
  t.tap('KeyA')
  assert.deepEqual(t.read().play.f, { sable: { n: 2, w: 1 } })
  assert.deepEqual(t.read().play.a, { foundry: 2 })
})

test('two players count both fighters and no result', async () => {
  const t = counted()
  await t.enter('versus')
  t.fights('versus')
  t.tap('KeyA')
  t.pass(2)
  decide(t, 0)
  assert.deepEqual(t.read().play, {
    m: { two: 2 },
    f: { sable: { n: 1, s: 2 }, mako: { n: 1, s: 2 } },
    o: {},
    a: { foundry: 1 },
  })
})

test('training and drills add time without a fight', async () => {
  const t = counted()
  await t.enter('training')
  t.fights('training')
  t.tap('KeyA')
  t.pass(2)
  t.events.send('super', { side: 0, who: 'sable', kit: 'sable', x: 0 })
  t.g.act('pause')
  t.g.act('school')
  t.g.act('lesson', { id: 'air' })
  await t.soon()
  t.fights('school')
  t.run(1)
  t.key('KeyS')
  t.run(0.2)
  t.pass(3)
  t.key('KeyS', false)
  const { play, n } = t.read()
  assert.deepEqual(play, { m: { train: 2, school: 3 }, f: { sable: { s: 5 } }, o: {}, a: {} })
  assert.equal(n.supers, undefined)
})

test('the demonstration of a lesson is not the play of somebody who only watches', async () => {
  const t = counted()
  await t.enter('school')
  t.g.act('lesson', { id: 'guard' })
  await t.soon()
  t.fights('school')
  t.pass(4)
  assert.deepEqual(t.read().play.m, {})
})

test('walking alone through the open world counts from the first step, without a fight', async () => {
  const t = counted({ host: { room() {}, connect: () => new Promise(() => {}) } })
  await t.enter('online', 'mako')
  t.fights('world')
  assert.equal(t.g.match.f[0].kit, 'mako')
  t.pass(2)
  assert.deepEqual(t.read().play.m, {})
  t.key('KeyW')
  t.run(0.2)
  t.pass(12)
  t.key('KeyW', false)
  const { play, n } = t.read()
  assert.deepEqual(play, { m: { world: 12 }, f: { mako: { s: 12 } }, o: {}, a: {} })
  assert.equal(n.solos, undefined)
})

test('menus and pauses are kept apart, standing still counts as nothing', async () => {
  const t = counted()
  t.g.start()
  t.pass(4)
  assert.deepEqual(t.read().play.m, { menu: 4 })
  await t.enter('ladder')
  t.fights('ladder')
  t.tap('KeyA')
  t.pass(2)
  t.g.act('pause')
  t.pass(3)
  t.g.act('resume')
  t.g.match.time = 99
  t.pass(8)
  assert.deepEqual(t.read().play.m, { menu: 7, solo: 5 })
})

test('the fight behind the menu and a replay never count', async () => {
  const t = counted()
  await t.enter('ladder')
  t.fights('ladder')
  t.tap('KeyA')
  decide(t, 0)
  const before = t.read()
  assert.equal(t.g.flow.watch(), true)
  t.events.send('finisher', { side: 0, id: 'gears', name: 'Gears' })
  t.tap('KeyA')
  t.pass(2)
  t.g.act('title')
  t.run(1)
  t.tap('KeyA')
  const after = t.read()
  assert.deepEqual(after.play.f, before.play.f)
  assert.deepEqual(after.play.a, before.play.a)
  assert.equal(after.play.m.solo, before.play.m.solo)
  assert.equal(after.n.finishers, undefined)
})

test('a mirror match gives its time to the fighter once, and a fight ends once', () => {
  const tally = createTally()
  tally.sit('versus', { mine: ['wren', 'wren'], arena: 'shrine' })
  tally.start()
  tally.spend(2500)
  assert.deepEqual(tally.report(), { m: { two: 2 }, f: { wren: { n: 1, s: 2 } }, o: {}, a: { shrine: 1 } })
  tally.sit('online', { mine: ['ranger'], foe: 'grok', arena: 'shrine' })
  tally.start()
  assert.equal(tally.fighting, true)
  tally.finish(false)
  tally.finish(true)
  assert.equal(tally.fighting, false)
  assert.deepEqual(tally.report().f.ranger, { n: 1, l: 1 })
  assert.deepEqual(tally.report().o, { grok: { n: 1, l: 1 } })
  assert.deepEqual(tally.report().a, { shrine: 2 })
})

test('moving the partner for a recording is play, what they repeat alone is not', async () => {
  const t = counted()
  await t.enter('training')
  t.fights('training')
  t.g.act('record')
  t.key('KeyA')
  t.run(0.1)
  t.pass(2)
  t.key('KeyA', false)
  assert.deepEqual(t.read().play.m, { train: 2 })
  t.tap('Space')
  t.pass(20)
  assert.ok((t.read().play.m.train ?? 0) <= 10)
})
