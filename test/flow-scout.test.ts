import test from 'node:test'
import assert from 'node:assert/strict'
import { lone } from './lone.ts'

const empty = { t: 'available', waiting: false },
  open = { t: 'available', waiting: true }

test('the open world says when somebody is looking for a fight, and one press meets them', async (t) => {
  const p = lone(t)
  await p.hall()
  await p.wait()
  assert.equal(p.open('watch').length, 1)
  p.tell('watch', empty)
  p.run(0.1)
  assert.equal(p.g.flow.look().action, 'find')
  p.tell('watch', open)
  assert.equal(p.g.flow.look().action, 'join')
  assert.equal(p.open('quick').length, 0, 'nobody is taken along without a press')
  const { x, z } = p.g.flow.others[0].trace.now
  Object.assign(p.g.flow.me, { x: x + (x > 0 ? -1 : 1), z })
  p.run(0.1)
  assert.equal(p.g.flow.look().action, 'join', 'a real opponent comes before the computer')
  p.tap('Space')
  await p.wait()
  assert.equal(p.g.flow.kind, 'world')
  assert.equal(p.open('quick').length, 1)
  assert.equal(p.open('watch').length, 0)
  p.key('Backspace')
  await p.wait()
  assert.equal(p.open('watch').length, 1, 'whoever stops searching still hears of others')
})

test('the line that listens is renewed, in the hall and on a result, and gives up slowly', async (t) => {
  const p = lone(t)
  const end = () => {
    for (const l of p.open('watch')) {
      Object.assign(l.socket, { readyState: 3 })
      l.socket.onclose?.(Object.assign(new Event('close'), { code: 1000, reason: '', wasClean: true }))
    }
  }
  await p.hall()
  await p.wait()
  p.tell('watch', open)
  p.pass(120000)
  end()
  assert.equal(p.g.flow.look().action, 'find', 'what it said last does not count any more')
  p.run(0.7)
  await p.wait()
  assert.equal(p.open('watch').length, 1)
  for (const [early, late] of [
    [4, 2],
    [9, 2],
  ]) {
    end()
    p.run(early)
    await p.wait()
    assert.equal(p.open('watch').length, 0)
    p.run(late)
    await p.wait()
    assert.equal(p.open('watch').length, 1)
  }
  p.g.act('spar')
  await p.wait()
  p.until(() => p.g.flow.kind === 'ladder' && p.g.match.phase === 'fight', 12)
  assert.equal(p.open('watch').length, 0, 'nothing listens during a fight')
  p.beat()
  await p.wait()
  p.tell('watch', open)
  p.pass(120000)
  end()
  p.run(0.7)
  await p.wait()
  assert.equal(p.open('watch').length, 1)
})
