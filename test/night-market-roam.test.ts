import type { TestContext } from 'node:test'
import type { Walker } from '../src/game/roam.ts'
import { Fighter } from '../src/sim/fighter.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { IN } from '../src/sim/limits.ts'
import { clear, createRoam, floorAt, standOn, Trace } from '../src/game/roam.ts'

function market(t: TestContext) {
  standOn('night-market')
  t.after(() => standOn('foundry'))
}

function onStreet({ x, z, y }: Walker) {
  assert.equal(y, 0)
  assert.ok(Math.abs(x) <= 4.8 && z >= -0.7 && z <= 3.6, `off the street at ${x}, ${z}`)
}

test('Night Market entry and walking stay level between the rails and clear of spectators', (t) => {
  market(t)
  for (const edge of [0, 1]) {
    const spawn = createRoam(() => edge)
    spawn.enter()
    const { x, z } = spawn.me
    onStreet(spawn.me)
    assert.deepEqual(clear(x, z, [0, 0]), [x, z])
  }
  const roam = createRoam(() => 0.5),
    { me } = roam,
    f = new Fighter('sable', 0)
  f.go('idle')
  f.prevX = f.x = 0
  roam.enter()
  function go(keys: number, steps: number) {
    for (let i = 0; i < steps; i++) {
      roam.step(keys, f)
      onStreet(me)
    }
  }
  go(IN.U, 80)
  assert.ok(me.z < -0.6)
  go(IN.R | IN.U, 160)
  assert.ok(me.x > 4.7)
  go(IN.D, 100)
  assert.ok(me.z > 3.5)
  go(IN.L, 200)
  assert.ok(me.x < -4.7)
  Object.assign(me, { yaw: Math.PI, z: 0 })
  Object.assign(f, { state: 'attack', x: 2 })
  roam.step(0, f, [{ x: -4.4, z: 0 }])
  onStreet(me)
})

test('Night Market visitors keep their original samples while the picture stays on the paving', (t) => {
  market(t)
  const a = [12, -4, 0, 0, 1],
    b = [12, 1, 0, 0, 0]
  Object.freeze(a)
  Object.freeze(b)
  const trace = new Trace(a)
  onStreet(trace.now)
  trace.hear(a, 1, 3)
  trace.hear(b, 1.2, 3.2)
  const first = trace.step(3.24, 0.1)
  onStreet(first)
  assert.ok(first.z > -0.7 && first.z < 0.3)
  assert.equal(trace.list[0].p, a)
  assert.equal(trace.list[1].p, b)
  const moved = trace.step(3.4, 0.1)
  onStreet(moved)
  assert.ok(moved.z > 1 && moved.z < 1.3)
  assert.equal(moved.dance, false)
  const near = new Trace([2, 0.1, 0, 0, 0]).now
  assert.deepEqual([near.x, near.z], [2, 0.1])
  const left = new Trace([8, 7, 0, 0, 0]).now,
    right = new Trace([13, 6, 0, 0, 0]).now
  onStreet(left)
  onStreet(right)
  assert.ok(right.x - left.x > 1)
  for (const p of [
    [4.75, 0, 0, 3.5, 0],
    [0, -0.65, Math.PI / 2, 3.5, 0],
    [0, 3.55, -Math.PI / 2, 3.5, 0],
  ]) {
    const visitor = new Trace(p)
    visitor.hear(p, 0, 2)
    onStreet(visitor.step(2.45, 0.1))
  }
  standOn('shrine')
  assert.equal(new Trace([10, 6, 0, 0, 0]).now.x, 10)
  standOn('foundry')
  assert.equal(new Trace(a).now.x, 12)
  assert.equal(floorAt(0, 6), -0.45)
})
