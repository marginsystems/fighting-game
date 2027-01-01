// @ts-nocheck
import test from 'node:test'
import assert from 'node:assert/strict'
import { createFloor, createRecorder, Shadow } from '../src/game/floor.ts'
import { Match } from '../src/sim/match.ts'
import { IN } from '../src/sim/limits.ts'
import { clear, createReport, createRoam, floorAt, near, spot, standOn, Trace, RUN } from '../src/game/roam.ts'
import { table } from './table.ts'

function server() {
  const all = []
  const tell = (p, d) => p.open && p.socket.onmessage({ data: JSON.stringify(d) }),
    here = (but) => all.filter((q) => q !== but && q.open && q.on)
  const card = (p) => ({ id: p.id, name: p.name, x: null, fighter: p.hello.fighter, at: p.at })
  function hear(p, d) {
    p.sent.push(d)
    const other = all.find((q) => q.id === d.to && q.on)
    if (d.t === 'hello') {
      p.hello = d
      if (d.mode !== 'world') return tell(p, { t: 'waiting', code: 'XYA8K3DP' })
      p.on = true
      p.at = d.at
      tell(p, { t: 'floor', id: p.id, players: here(p).map(card) })
      for (const q of here(p)) tell(q, { t: 'came', player: card(p) })
    } else if (d.t === 'at') {
      p.at = d.p
      for (const q of here(p)) tell(q, { ...d, id: p.id })
    } else if (d.t === 'do') for (const q of here(p)) tell(q, { ...d, id: p.id })
    else if (d.t === 'ask' && other.hello.rules !== p.hello.rules) tell(p, { t: 'no', id: d.to, version: true })
    else if (d.t === 'ask') {
      p.asks = other
      tell(other, { t: 'ask', id: p.id, ms: 20000 })
    } else if (d.t === 'no') tell(other, { t: 'no', id: p.id })
    else if (d.t === 'unask') tell(p.asks, { t: 'unask', id: p.id })
    else if (d.t === 'yes' && other?.asks === p) {
      const pair = [other, p],
        players = pair.map((q) => ({ name: q.name, x: null, fighter: q.hello.fighter }))
      for (const q of pair) leave(q)
      pair.forEach((q, side) => {
        q.rival = pair[1 - side]
        tell(q, { t: 'match', side, players })
      })
    } else if (d.t === 'ready') {
      p.ready = true
      if (p.rival.ready) for (const q of [p, p.rival]) tell(q, { t: 'start' })
    }
  }
  function leave(p) {
    if (!p.on) return
    p.on = false
    for (const q of here(p)) tell(q, { t: 'gone', id: p.id })
  }
  function join(name) {
    const lines = [],
      host = {
        room() {},
        connect: async () => {
          const p = { id: name + lines.length, name, sent: [], open: true, on: false }
          p.socket = {
            readyState: 1,
            send: (s) => p.open && hear(p, JSON.parse(s)),
            close() {
              this.readyState = 3
              p.open = false
              leave(p)
              if (p.rival?.open) {
                tell(p.rival, { t: 'leave' })
              }
            },
          }
          all.push(p)
          lines.push(p)
          setImmediate(() => p.open && p.socket.onopen?.())
          return { socket: p.socket, ticket: 't' }
        },
      }
    const t = table({ host }),
      wait = async () => {
        for (let i = 0; i < 6; i++) await t.soon()
      }
    t.g.preparePair = async (ids) => () => {
      if (t.g.pair[0] !== ids[0]) t.world.cast.reverse()
      return true
    }
    t.ui.lobby = (d) => {
      t.ui.open = 'lobby'
      t.sent.lobby = d
    }
    t.ui.floor = (d) => {
      t.ui.signs = d
    }
    return {
      ...t,
      lines,
      wait,
      get line() {
        return lines.at(-1)
      },
      get signs() {
        return t.ui.signs
      },
      break: () => {
        const p = lines.at(-1)
        p.open = false
        leave(p)
        p.socket.onclose()
      },
      async into(p1 = 'sable') {
        await t.enter('online', p1)
        await wait()
        t.run(0.1)
      },
    }
  }
  return { join, tell }
}

test('what somebody does looks the same in the other browsers, also over an uneven line', () => {
  const quiet = { send() {} },
    mine = new Match('sable', 'mako', quiet, { training: true, rounds: 1e9, finishers: false })
  mine.start(1)
  mine.full = true
  mine.fight()
  const shadow = new Shadow('sable', [mine.f[0].x, mine.f[1].x], 'mako'),
    post = [],
    record = createRecorder((d) => post.push(JSON.parse(JSON.stringify(d))))
  record.reset()
  const plan = [
      [40, IN.R],
      [30, 0],
      [3, IN.A],
      [12, 0],
      [3, IN.B],
      [40, 0],
      [30, IN.L],
      [2, IN.U | IN.R],
      [70, 0],
      [3, IN.C],
      [90, 0],
      [3, IN.S],
      [120, 0],
    ],
    keys = plan.flatMap(([n, k]) => Array(n).fill(k))
  const did = [[], []],
    note = (list, f) => {
      if (f.def && list.at(-1) !== f.id + f.count) list.push(f.id + f.count)
    }
  let most = 0,
    n = 0,
    bytes = 0
  for (let i = 0; i < keys.length + 200; i++) {
    mine.f[1].invincible = 9
    record.step(keys[i] || 0, mine)
    mine.step(keys[i] || 0, 0)
    note(did[0], mine.f[0])
    if (i % 17 === 0)
      for (const d of post.splice(0)) {
        shadow.hear(d)
        n++
        bytes += JSON.stringify(d).length
      }
    shadow.step(1 / 60)
    note(did[1], shadow.f)
    most = Math.max(most, Math.abs(shadow.f.x - shadow.f.prevX))
  }
  assert.ok(did[0].length >= 4, did[0].join())
  assert.deepEqual(did[1], did[0])
  assert.ok(Math.abs(shadow.f.x - mine.f[0].x) < 0.02, `${shadow.f.x} ${mine.f[0].x}`)
  assert.ok(most < 0.3, `a jump of ${most} m in one step`)
  assert.ok(n < 130 && bytes < 9000, `${n} messages, ${bytes} letters in eleven seconds`)
})

test('who comes jumps down from the walkway, who goes jumps up again', () => {
  const s = new Shadow('mako')
  s.drop()
  assert.ok(s.f.y > 3.5)
  let t = 0,
    last = s.f.y
  while (s.falls && t < 3) {
    s.step(1 / 60)
    t += 1 / 60
    assert.ok(Math.abs(s.f.y - last) < 0.3)
    last = s.f.y
  }
  assert.ok(t < 1.2, `lands after ${t} s`)
  assert.equal(s.f.y, 0)
  s.step(0.5)
  s.leap()
  t = 0
  while (!s.gone && t < 3) {
    s.step(1 / 60)
    t += 1 / 60
  }
  assert.ok(t < 1, `gone after ${t} s`)
  assert.ok(s.f.y > 3.4)
})

test('everybody walks into one world, Space challenges, Space answers, and the fight begins', async (t) => {
  let dice = 0.5
  t.mock.method(Math, 'random', () => dice)
  const s = server(),
    ann = s.join('Ann'),
    bob = s.join('Bob'),
    cid = s.join('Cid')
  dice = 0.99
  await ann.into('sable')
  assert.equal(ann.line.hello.mode, 'world')
  assert.equal(ann.signs.what, 'alone')
  assert.equal(ann.g.flow.place, 'fight')
  assert.equal(ann.g.flow.kind, 'world')
  assert.equal(ann.ui.bars, false)
  assert.ok(!ann.seen.includes('select'))
  assert.equal(ann.g.pair[0], 'sable')
  dice = 0.5
  await bob.into('mako')
  dice = 0.01
  await cid.into('sable')
  for (const p of [ann, bob, cid]) p.run(0.2)
  assert.deepEqual(
    ann.g.flow.others.map((g) => g.name),
    ['Bob', 'Cid'],
  )
  assert.equal(ann.signs.what, 'near')
  assert.equal(ann.signs.tags.length, 2)
  const him = ann.g.flow.others[0],
    from = him.trace.now.x,
    was = bob.g.flow.me.x
  Object.assign(bob.g.flow.me, { x: 0, z: 1 })
  bob.key('KeyD')
  for (let i = 0; i < 60; i++) {
    bob.run(1 / 60)
    ann.run(1 / 60)
  }
  bob.key('KeyD', false)
  assert.ok(bob.g.flow.me.x > 2.2, `Bob walked to ${bob.g.flow.me.x} from ${was}`)
  for (let i = 0; i < 40; i++) {
    bob.run(1 / 60)
    ann.run(1 / 60)
  }
  bob.g.tap(0, IN.A)
  bob.run(0.3)
  assert.ok(him.shadow.line.length, `Ann hears what Bob does, he was at ${from}`)
  ann.g.act('meet', { id: ann.g.flow.others[1].id })
  ann.run(0.05)
  cid.run(0.05)
  assert.equal(ann.signs.what, 'wait')
  assert.equal(cid.signs.what, 'asked')
  assert.equal(cid.signs.name, 'Ann')
  cid.key('Backspace')
  ann.run(0.05)
  assert.match(ann.signs.head, /not now/)
  assert.equal(ann.signs.what, 'near')
  ann.g.act('meet', { id: him.id })
  bob.run(0.05)
  assert.equal(bob.signs.what, 'asked')
  ann.key('Backspace')
  bob.run(0.05)
  assert.equal(bob.signs.what, 'near')
  ann.g.act('meet', { id: him.id })
  ann.run(0.05)
  bob.run(0.05)
  assert.equal(ann.signs.name, 'Bob')
  bob.key('Space')
  await ann.wait()
  await bob.wait()
  cid.run(0.1)
  assert.deepEqual(cid.g.flow.others, [], 'both have left the hall')
  assert.equal(cid.g.flow.place, 'fight')
  assert.equal(ann.g.flow.kind, 'online')
  assert.equal(bob.g.flow.kind, 'online')
  assert.deepEqual([ann.g.flow.side, bob.g.flow.side], [0, 1])
  assert.equal(ann.g.match.training, false)
  for (const p of [ann, bob]) {
    p.run(0.1)
    assert.equal(p.signs, null)
    assert.deepEqual(p.g.flow.others, [])
  }
  ann.g.act('pause')
  ann.g.act('world')
  await ann.wait()
  await bob.wait()
  for (const p of [ann, bob, cid]) p.run(0.1)
  assert.match(bob.signs.text, /left/)
  assert.equal(bob.signs.what, 'off')
  assert.equal(bob.g.flow.kind, 'world')
  assert.equal(bob.g.pair[0], 'mako')
  assert.equal(ann.g.pair[0], 'sable')
  assert.equal(cid.g.flow.others.length, 2)
  assert.equal(bob.g.flow.others.length, 2)
  bob.run(3.2)
  assert.equal(bob.signs.what, 'near', 'then the line offers a fight again')
})

test('without a connection one goes on walking, and finds the others again by itself', async () => {
  const s = server(),
    ann = s.join('Ann'),
    bob = s.join('Bob')
  await ann.into()
  await bob.into('mako')
  ann.run(0.1)
  assert.equal(ann.g.flow.others.length, 1)
  const m = ann.g.match
  ann.break()
  ann.run(0.1)
  assert.equal(ann.g.match, m)
  assert.equal(ann.g.flow.place, 'fight')
  assert.equal(ann.signs.what, 'off')
  assert.equal(ann.signs.text, 'Reconnecting…')
  assert.deepEqual(ann.g.flow.others, [])
  Object.assign(ann.g.flow.me, { x: 1, z: 2.5 })
  Object.assign(bob.g.flow.me, { x: -3, z: 0 })
  bob.run(0.3)
  const was = ann.g.flow.me.x
  ann.key(was > 0 ? 'KeyA' : 'KeyD')
  ann.run(0.4)
  ann.key(was > 0 ? 'KeyA' : 'KeyD', false)
  assert.ok(Math.abs(ann.g.flow.me.x - was) > 0.5)
  ann.run(1)
  await ann.wait()
  ann.run(0.1)
  assert.equal(ann.lines.length, 2)
  assert.equal(ann.g.match, m)
  assert.equal(ann.g.flow.others.length, 1)
  assert.deepEqual(ann.line.hello.at, spot(ann.g.flow.me), 'and stands where they stood')
  ann.g.act('pause')
  ann.g.act('title')
  await ann.wait()
  bob.run(0.1)
  assert.equal(ann.g.flow.connected, false)
  assert.deepEqual(bob.g.flow.others, [])
  ann.run(5)
  await ann.wait()
  assert.equal(ann.lines.length, 2)
})

test('a page that is looked at again does not wait for its next try', async () => {
  const s = server(),
    ann = s.join('Ann')
  await ann.into()
  ann.break()
  for (const f of ann.page.listeners.visibilitychange) f()
  await ann.wait()
  assert.equal(ann.lines.length, 2)
  ann.run(0.1)
  assert.equal(ann.signs.what, 'alone')
})

test('a challenge in the pause is told and can be answered afterwards, and one that runs out is over on both sides', async () => {
  const s = server(),
    ann = s.join('Ann'),
    bob = s.join('Bob')
  await ann.into()
  await bob.into('mako')
  ann.run(0.1)
  bob.run(0.1)
  bob.g.act('pause')
  ann.key('Space')
  assert.match(bob.ui.toasted, /Ann wants to fight/)
  assert.equal(bob.signs?.what, 'near')
  bob.run(0.1)
  assert.equal(bob.signs, null)
  bob.g.act('resume')
  bob.run(0.1)
  assert.equal(bob.signs.what, 'asked')
  bob.run(21)
  assert.equal(bob.signs.what, 'near')
  s.tell(ann.line, { t: 'no', id: bob.line.id, late: true })
  ann.run(0.1)
  assert.match(ann.signs.head, /did not answer/)
})

test('somebody with an older version is seen, and a challenge says what is wrong', async () => {
  const s = server(),
    ann = s.join('Ann'),
    bob = s.join('Bob')
  await ann.into()
  await bob.into('mako')
  bob.line.hello.rules = 'older'
  ann.run(0.1)
  assert.equal(ann.signs.what, 'near')
  ann.key('Space')
  ann.run(0.05)
  assert.match(ann.signs.head, /another version. Reload/)
  assert.equal(ann.signs.what, 'near')
})

test('the nearest one is challenged, and who sends nothing any more is not', () => {
  const said = [],
    floor = createFloor({ net: { say() {}, ask: (id) => said.push(id) }, ring() {}, partner: () => 'mako' }),
    at = (id, x) => ({ id, name: id, fighter: 'sable', at: [x, 1, 0, 0, 0] }),
    me = { x: 0, z: 1, yaw: 0, speed: 0 }
  floor.enter({ players: [at('near', 0.5), at('far', 4)] })
  floor.update(0.1, me)
  assert.equal(floor.near.id, 'near')
  assert.equal(floor.look().head, '3 fighters here')
  for (let i = 0; i < 80; i++) {
    floor.at({ id: 'far', p: [4, 1, 0, 0, 0], s: i / 10 })
    floor.update(0.1, me)
  }
  assert.equal(floor.near.id, 'far')
  floor.meet()
  assert.deepEqual(said, ['far'])
})

const still = () => ({ state: 'idle', x: -3, prevX: -3 }),
  go = (roam, keys, n, f = still(), people) => {
    for (let i = 0; i < n; i++) roam.step(keys, f, people)
  }
test('one walks the way one presses, turns into it, and stands still again', () => {
  const roam = createRoam(() => 0.5),
    { me } = roam
  roam.enter()
  Object.assign(me, { x: 0, z: 0, yaw: 0 })
  go(roam, IN.R, 60)
  assert.ok(Math.abs(me.speed - RUN) < 0.1, String(me.speed))
  assert.ok(Math.abs(me.yaw) < 0.05)
  const x = me.x
  go(roam, IN.D, 40)
  assert.ok(me.z > 1.4)
  assert.ok(Math.abs(near(me.yaw, -Math.PI / 2)) < 0.1, String(me.yaw))
  assert.ok(me.x < x + 0.8)
  go(roam, 0, 40)
  assert.equal(me.speed, 0)
  go(roam, IN.R | IN.U, 60)
  assert.ok(me.speed < RUN + 0.05, 'not faster across')
})
test('nobody gets through a wall, a barrel, or out of the hall, whatever is pressed', () => {
  let seed = 7
  const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    roam = createRoam(chance),
    { me } = roam
  roam.enter()
  let far = 0
  for (let n = 0; n < 900; n++) {
    const keys = [IN.R, IN.L, IN.U, IN.D, IN.R | IN.D, IN.L | IN.D, IN.L | IN.U, IN.R | IN.U][Math.floor(chance() * 8)]
    for (let i = 0; i < 40; i++) {
      const { x, z } = me
      roam.step(keys, still())
      assert.ok(Math.hypot(me.x - x, me.z - z) < 0.75, 'no jump')
      assert.ok(Math.abs(me.x) <= 13 && me.z >= -5.1 && me.z <= 8.1)
      assert.ok(!(Math.abs(me.x) > 5 && Math.abs(me.x) < 9 && me.z < 2.9), `among the crowd at ${me.x} ${me.z}`)
      assert.ok(me.y <= 0 && me.y >= -0.45)
      far = Math.max(far, Math.abs(me.x))
    }
  }
  assert.ok(far > 11, `got as far as ${far}`)
})
test('the Shrine is level, and nobody walks through its posts', (t) => {
  t.after(() => standOn('foundry'))
  standOn('shrine')
  let seed = 11
  const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    roam = createRoam(chance),
    { me } = roam
  roam.enter()
  let far = 0
  for (let n = 0; n < 900; n++) {
    const keys = [IN.R, IN.L, IN.U, IN.D, IN.R | IN.D, IN.L | IN.D, IN.L | IN.U, IN.R | IN.U][Math.floor(chance() * 8)]
    for (let i = 0; i < 40; i++) {
      const { x, z } = me
      roam.step(keys, still())
      assert.ok(Math.hypot(me.x - x, me.z - z) < 0.75, 'no jump')
      assert.equal(me.y, 0)
      assert.ok(Math.abs(me.x) <= 11.7 && me.z >= -0.95 && me.z <= 8.1)
      assert.ok(!(Math.abs(me.x) > 4.8 && Math.abs(me.x) < 5.7 && me.z < 1.7), `in a post at ${me.x} ${me.z}`)
      far = Math.max(far, Math.abs(me.x))
    }
  }
  assert.ok(far > 11, `got as far as ${far}`)
  standOn('somewhere new')
  assert.equal(floorAt(0, 8), -0.45)
})
test('two do not stand inside each other, and somebody new appears where there is room', () => {
  const roam = createRoam(),
    { me } = roam
  for (let i = 0; i < 200; i++) {
    const r = createRoam()
    r.enter()
    assert.deepEqual(clear(r.me.x, r.me.z, [0, 0]), [r.me.x, r.me.z])
    assert.equal(floorAt(r.me.x, r.me.z), 0)
  }
  roam.enter()
  Object.assign(me, { x: 0, z: 1 })
  go(roam, IN.R, 90, still(), [{ x: 1.5, z: 1.02 }])
  assert.ok(Math.hypot(me.x - 1.5, me.z - 1.02) > 0.4)
})
test('a blow goes the way one looks, and walking waits for its end', () => {
  const roam = createRoam(() => 0.5),
    { me } = roam,
    f = still()
  roam.enter()
  Object.assign(me, { x: 0, z: 0, yaw: -Math.PI / 2 })
  assert.equal(roam.step(IN.A | IN.R, f), IN.A, 'the match hears the blow and not the way')
  f.state = 'attack'
  for (let i = 0; i < 20; i++) {
    f.x += 0.02
    roam.step(IN.R, f)
  }
  assert.ok(me.z > 0.3 && Math.abs(me.x) < 0.05, `${me.x} ${me.z}`)
  f.state = 'idle'
  roam.step(0, f)
  assert.equal(f.x, -3, 'the lane starts over')
  assert.equal(me.dance, false)
  roam.step(IN.S, f)
  assert.equal(me.dance, true)
  go(roam, IN.L, 3, f)
  assert.equal(me.dance, false)
})
test('the others are seen where they are, smoothly, over an uneven line', () => {
  const roam = createRoam(() => 0.5),
    { me } = roam,
    post = [],
    report = createReport((d) => post.push(d))
  roam.enter()
  Object.assign(me, { x: -4, z: 0, yaw: 0 })
  const trace = new Trace(spot(me))
  let most = 0,
    off = 0,
    n = 0,
    seed = 3
  const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    line = []
  for (let i = 0; i < 60 * 8; i++) {
    const t = i / 60
    roam.step(i < 90 ? IN.R : i < 200 ? IN.D : i < 330 ? IN.L : 0, still())
    report.step(1 / 60, me, t + 1000)
    for (const d of post.splice(0)) {
      n++
      line.push([Math.max(line.at(-1)?.[0] || 0, t + 0.06 + chance() * 0.09), d])
    }
    while (line.length && line[0][0] <= t) {
      const [, d] = line.shift()
      trace.hear(d.p, d.s, t)
    }
    const { x, z } = trace.now
    trace.step(t, 1 / 60)
    most = Math.max(most, Math.hypot(trace.now.x - x, trace.now.z - z))
    off = Math.max(off, Math.hypot(trace.now.x - me.x, trace.now.z - me.z))
  }
  assert.ok(most < 0.12, `a jump of ${most} m`)
  assert.ok(off < 1.35, `${off} m behind`)
  assert.ok(Math.hypot(trace.now.x - me.x, trace.now.z - me.z) < 0.03)
  assert.equal(trace.now.speed, 0)
  assert.ok(n < 75, `${n} messages in eight seconds`)
})

test('a message with an endless run fills no memory', () => {
  const s = new Shadow('wren')
  s.hear({ x: 0, d: 1, k: [0, 1e9, 1, 1e9] })
  assert.ok(s.line.length <= 301, String(s.line.length))
  for (let i = 0; i < 40; i++) s.hear({ x: 0, d: 1, k: [0, 1e9] })
  assert.ok(s.line.length <= 301, String(s.line.length))
})

test('who only stands there still gives a sign of life every two seconds', () => {
  const sent = [],
    r = createReport((d) => sent.push(d)),
    me = { x: 1, z: 2, yaw: 0, speed: 0 }
  for (let i = 0; i < 60 * 7; i++) r.step(1 / 60, me, i / 60)
  assert.equal(sent.length, 4)
  assert.deepEqual(sent[0].p, [1, 2, 0, 0, 0])
})

test('a running jump is seen once on both screens, and walking up still moves into the hall', async (t) => {
  t.mock.method(Math, 'random', () => 0.5)
  const s = server(),
    a = s.join('A'),
    b = s.join('B')
  await a.into()
  await b.into('mako')
  const me = a.g.match.f[0],
    seen = b.g.flow.others[0].shadow.f
  const tick = () => {
    a.run(1 / 60)
    b.run(1 / 60)
  }
  const m = a.g.flow.me,
    z = m.z
  a.key('KeyW')
  for (let i = 0; i < 20; i++) tick()
  assert.ok(m.z < z - 0.3)
  assert.equal(me.y, 0)
  const start = m.z
  a.key('KeyI')
  const heights = [0, 0],
    jumps = [0, 0],
    up = [false, false]
  for (let i = 0; i < 145; i++) {
    tick()
    for (const [j, f] of [me, seen].entries()) {
      if (f.y > 0 && !up[j]) jumps[j]++
      up[j] = f.y > 0
      heights[j] = Math.max(heights[j], f.y)
    }
    if (i === 17) {
      assert.ok(m.z < start - 0.9, 'running takeoff keeps its momentum')
      a.key('KeyW', false)
    }
  }
  assert.deepEqual(jumps, [1, 1])
  assert.ok(heights[0] > 0.65)
  assert.equal(heights[1], heights[0])
  assert.deepEqual(up, [false, false])
  a.key('KeyI', false)
  tick()
  a.g.act('touch', { held: IN.T })
  a.g.act('touch', { held: 0 })
  for (let i = 0; i < 14; i++) tick()
  assert.ok(me.y > 0)
  assert.equal(a.signs.what, 'near')
})
