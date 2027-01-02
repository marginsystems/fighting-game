import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { lone } from './lone.ts'

const CODE = 'ABCD2345',
  pair = {
    t: 'match',
    side: 1,
    players: [
      { name: 'Ann', fighter: 'mako' },
      { name: 'You', fighter: 'sable' },
    ],
  }

async function room(t: TestContext) {
  const p = lone(t)
  await p.hall()
  p.g.act('pause')
  p.g.act('friend')
  p.g.act('connect', { mode: 'create' })
  await p.wait()
  p.tell('create', { t: 'waiting', code: CODE })
  assert.equal(p.sent.lobby?.code, CODE)
  p.g.act('spar')
  await p.wait()
  p.until(() => p.g.flow.kind === 'ladder' && p.g.match.phase === 'fight', 12)
  return p
}

test('a private room stays open while its owner fights the computer', async (t) => {
  const p = await room(t)
  const [line] = p.open('create')
  assert.ok(line)
  assert.equal(p.sign?.what, 'room')
  p.g.flow.hide()
  p.g.flow.wake()
  await p.wait()
  assert.deepEqual(p.open('create'), [line], 'a page in the background keeps the room, or the link would be dead')
  assert.equal(p.open('quick').length, 0)
  p.beat()
  p.g.act('world')
  await p.wait()
  assert.deepEqual(p.open('create'), [line], 'the room is open in the open world as well')
  assert.deepEqual(
    p.marks.filter((m) => /queue|paired|cancel/.test(m)),
    [],
    'a friend is not the public queue',
  )
})

test('the friend who comes is announced, and the duel begins', async (t) => {
  const p = await room(t)
  p.tell('create', pair)
  await p.wait()
  assert.deepEqual([p.sign?.what, p.sign?.name], ['found', 'Ann'])
  p.pass(3100)
  await p.wait()
  p.until(() => p.g.flow.place === 'lobby', 5)
  assert.equal(p.sent.lobby?.status, 'Opponent found')
  assert.equal(p.open('create').length, 1)
  assert.equal(p.sign, null)
  assert.deepEqual(
    p.marks.filter((m) => /queue|paired|cancel/.test(m)),
    [],
  )
})

test('a room that runs out or is closed leaves the fight alone', async (t) => {
  const p = await room(t)
  p.tell('create', { t: 'error', code: 'timeout' })
  await p.wait()
  assert.equal(p.sign, null)
  assert.equal(p.g.flow.kind, 'ladder')
  assert.equal(p.g.flow.place, 'fight')
  assert.equal(p.open('create').length, 0, 'a new room would have another code')
})

test('closing the room ends the wait, not the fight', async (t) => {
  const q = await room(t)
  q.g.act('find')
  assert.equal(q.sign, null)
  assert.equal(q.open('create').length, 0)
  assert.equal(q.open('quick').length, 0)
  assert.equal(q.g.flow.place, 'fight')
})
