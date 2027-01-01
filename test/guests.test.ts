// @ts-nocheck
import test from 'node:test'
import assert from 'node:assert/strict'
import { createGuests } from '../src/view/guests.ts'
import { Shadow } from '../src/game/floor.ts'
import { IN } from '../src/sim/limits.ts'
import { Trace } from '../src/game/roam.ts'
import { BONES } from '../src/anim/roam/strides.ts'
import { jointOf } from '../src/anim/mocap/joints.ts'

let now = 0
const wait = (ms) => new Promise((go) => setTimeout(go, ms))
function hall({ slow = null } = {}) {
  const bodies = [],
    load = async (kit) => {
      const h = {
        id: kit,
        mocap: true,
        gone: false,
        at: null,
        choose: () => ({ name: 'idle' }),
        anim: {
          cut() {},
          flip() {},
          play() {},
          lane: 0,
          tall: 1,
          bones: BONES.map((b, i) => ({ name: jointOf(b), up: i ? 0 : -1, p: [0, i ? 0.5 : 1, 0] })),
          P: BONES.map(() => [0, 1, 0]),
          D: BONES.map(() => [0, 0, 0, 1]),
        },
      }
      h.body = {
        group: {
          position: {
            set(x) {
              h.at = x
            },
          },
          rotation: {},
          userData: {},
          updateMatrixWorld() {},
          traverse() {},
        },
        reset() {},
        shape() {},
        put() {},
        setPose() {},
        update() {},
        where: () => [0, 1.6, 0],
        dispose() {
          h.gone = true
        },
      }
      bodies.push(h)
      if (slow) await slow
      return h
    }
  const scene = { add() {}, remove() {} },
    guests = createGuests({ gl: { initTexture() {} }, scene, load, dress: async () => {}, most: 3 })
  return {
    bodies,
    guests,
    tick: (list, n = 1) => {
      for (let i = 0; i < n; i++) {
        for (const p of list) {
          p.shadow.step(1 / 60)
          p.trace.step((now += 1 / 60 / list.length), 1 / 60)
        }
        guests.update(list, 1 / 60, 1 / 60)
      }
    },
  }
}
const guest = (id, kit = 'wren', x = -1.25) => ({ id, kit, shadow: new Shadow(kit), trace: new Trace([x, 1, 0, 0, 0]) })

test('who comes back after a lost connection moves again, in the same body', async () => {
  const { bodies, guests, tick } = hall(),
    before = guest('a')
  tick([before])
  await wait(20)
  tick([before], 90)
  const from = bodies[0].at,
    again = guest('a')
  tick([again])
  for (let i = 0; i < 12; i++) {
    again.trace.hear([i * 0.3, 1, 0, 3, 0], i / 10, now)
    tick([again], 6)
  }
  assert.ok(Math.abs(bodies[0].at - from) > 0.5, 'the body goes where the new connection says')
  assert.equal(bodies.length, 1)
})

test('who comes back during the leap lands again and stays', async () => {
  const { bodies, guests, tick } = hall(),
    before = guest('a')
  tick([before])
  await wait(20)
  tick([before], 90)
  tick([], 6)
  assert.ok(guests.live.get('a').leaves)
  const again = guest('a')
  tick([again])
  assert.ok(again.shadow.f.y > 0, 'it comes down from where it was')
  tick([again], 90)
  assert.equal(again.shadow.f.y, 0)
  assert.ok(guests.shown('a'))
  assert.equal(guests.live.get('a').leaves, false)
  assert.equal(bodies[0].gone, false)
})

test('who comes back with another fighter gets another body', async () => {
  const { bodies, guests, tick } = hall(),
    before = guest('a')
  tick([before])
  await wait(20)
  tick([before], 30)
  const again = guest('a', 'bram')
  tick([again])
  await wait(20)
  tick([again])
  assert.deepEqual(
    bodies.map((h) => h.id),
    ['wren', 'bram'],
  )
  assert.equal(guests.live.get('a').kit, 'bram')
})

test('a body that arrives after the world was put away gives its memory back', async () => {
  let go
  const { bodies, guests, tick } = hall({
    slow: new Promise((ok) => {
      go = ok
    }),
  })
  tick([guest('a')])
  guests.drop()
  go()
  await wait(20)
  assert.deepEqual(
    bodies.map((h) => h.gone),
    [true],
  )
})

test('a computer that is too slow keeps one body, the others go on as names', async () => {
  const { guests, tick } = hall(),
    list = [guest('a'), guest('b', 'bram'), guest('c', 'mako')]
  tick(list)
  for (let i = 0; i < 6; i++) {
    await wait(20)
    tick(list)
  }
  tick(list, 90)
  assert.deepEqual(
    list.map((p) => guests.shown(p.id)),
    [true, true, true],
  )
  guests.most = 1
  tick(list, 3)
  assert.ok(guests.shown('b'), 'nobody vanishes in one picture')
  tick(list, 90)
  assert.deepEqual(
    list.map((p) => guests.shown(p.id)),
    [true, false, false],
  )
  assert.equal(list[1].shadow.f.y, 0, 'they go on')
  list[1].shadow.hear({ x: -3, d: 2, k: [0, 6] })
  assert.ok(list[1].shadow.line.length, 'and is still heard')
  guests.most = 3
  tick(list)
  for (let i = 0; i < 6; i++) {
    await wait(20)
    tick(list)
  }
  assert.deepEqual(
    list.map((p) => guests.shown(p.id)),
    [true, true, true],
  )
})
