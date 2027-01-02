import test from 'node:test'
import assert from 'node:assert/strict'
import { createRival, RIVAL } from '../src/game/hall-rival.ts'
import { createRoam, standOn } from '../src/game/roam.ts'
import { FIGHTERS } from '../src/sim/moves.ts'
import { chance } from '../src/math.ts'
import { lone } from './lone.ts'
import { present } from './present.ts'

const ARENAS = ['foundry', 'shrine', 'crossing', 'night-market']

test('alone in the hall the computer waits there, says what it is, and never starts a fight by itself', async (t) => {
  const p = lone(t)
  await p.hall()
  p.run(0.2)
  const [rival, ...more] = p.g.flow.others
  assert.equal(more.length, 0)
  assert.equal(rival.id, RIVAL)
  const d = p.g.flow.look()
  assert.equal(d.goal, 'Fight 1 of 8: Mako waits')
  assert.deepEqual(
    d.tags.map(({ name, cpu }) => [name, cpu]),
    [['Mako', true]],
  )
  assert.equal(d.head, 'Open world', 'the computer is not counted as a fighter who is here')
  p.run(60)
  assert.equal(p.g.flow.kind, 'world')
  assert.ok(!p.marks.includes('ladder'))
})

test('whoever walks over can fight it, and comes back to the next one', async (t) => {
  const p = lone(t)
  await p.hall()
  p.run(0.2)
  assert.equal(p.g.flow.look().action, 'find', 'too far away')
  const { x, z } = p.g.flow.others[0].trace.now
  Object.assign(p.g.flow.me, { x: x + (x > 0 ? -1 : 1), z })
  p.run(0.2)
  const d = p.g.flow.look()
  assert.deepEqual([d.what, d.name, d.action], ['near', 'Mako', undefined])
  await p.spar()
  assert.deepEqual(p.ladder(), [0, 0])
  assert.equal(p.g.match.f[1].kit, 'mako')
  assert.deepEqual(
    p.marks.filter((m) => m !== 'world'),
    ['ladder'],
    'nobody was searched, nobody was found',
  )
  p.beat()
  assert.equal(present(p.sent.result).hall, true)
  await p.back()
  assert.equal(p.g.flow.look().goal, 'Fight 2 of 8: Mako waits')
})

test('a search that runs goes on in the hall when the fight there is over', async (t) => {
  const p = lone(t)
  await p.hall()
  await p.search()
  await p.spar()
  const [line] = p.open('quick')
  p.beat()
  await p.back()
  assert.deepEqual(p.open('quick'), [line])
  assert.equal(p.g.flow.look().action, 'search')
  assert.ok(!p.marks.some((m) => m.startsWith('cancel')))
})

test('a body that cannot be put away does not lock the hall', async (t) => {
  const p = lone(t)
  await p.hall()
  t.mock.method(console, 'warn', () => {})
  t.mock.method(console, 'error', () => {})
  p.g.alone = () => Promise.reject(new Error('no memory'))
  await p.search()
  p.tap('Space')
  await p.wait()
  assert.equal(p.g.flow.kind, 'world')
  p.g.alone = () => Promise.resolve()
  await p.spar()
  assert.equal(p.g.flow.kind, 'ladder')
})

test('without a connection the rival still fights', async (t) => {
  const p = lone(t)
  await p.hall()
  p.run(0.5)
  p.tell('world', { t: 'error', code: 'server' })
  p.run(0.1)
  const d = p.g.flow.look()
  assert.deepEqual([d.what, d.text, d.goal], ['off', 'Reconnecting…', 'Fight 1 of 8: Mako waits'])
  const { x, z } = p.g.flow.others[0].trace.now
  Object.assign(p.g.flow.me, { x: x + (x > 0 ? -1 : 1), z })
  p.run(0.1)
  assert.deepEqual([p.g.flow.look().what, p.g.flow.look().name], ['near', 'Mako'])
  await p.spar()
  assert.equal(p.g.flow.kind, 'ladder')
})

test('a real player always comes first', async (t) => {
  const p = lone(t)
  await p.hall()
  p.run(0.2)
  assert.equal(p.g.flow.others.length, 1)
  const ben = { id: 'b', name: 'Ben', x: null, fighter: 'mako', at: [2, 1, 0, 0, 0] }
  p.tell('world', { t: 'came', player: ben })
  p.run(0.2)
  assert.deepEqual(
    p.g.flow.others.map((g) => g.name),
    ['Ben'],
  )
  assert.equal(p.g.flow.look().goal, undefined)
  p.run(8)
  assert.deepEqual(
    p.g.flow.others.map((g) => g.id),
    ['b', RIVAL],
    'somebody who stands still for long does not keep the rival away',
  )
  p.tell('world', { t: 'gone', id: 'b' })
  p.run(0.2)
  assert.equal(p.g.flow.others.length, 1)
})

test('every fighter can stand there, in every arena, and gives way to the player', () => {
  const r = chance(7)
  for (const arena of ARENAS) {
    standOn(arena)
    const { me } = createRoam(r)
    for (const kit of Object.keys(FIGHTERS)) {
      const rival = createRival(() => 'sable', r)
      rival.come(kit, me)
      const guest = present(rival.guest)
      let walked = 0
      for (let i = 0; i < 60 * 40; i++) {
        const { x, z } = guest.trace.now
        rival.update(1 / 60, me)
        const now = guest.trace.now
        walked += Math.hypot(now.x - x, now.z - z)
        assert.ok(Number.isFinite(now.x + now.z + now.yaw), arena + ' ' + kit)
        assert.ok(Math.hypot(now.x - me.x, now.z - me.z) > 0.5, arena + ' ' + kit + ' walks through the player')
      }
      assert.ok(walked < 60, arena + ' ' + kit + ' ran ' + walked)
    }
  }
  standOn('foundry')
})
