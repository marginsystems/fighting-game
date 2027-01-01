import test from 'node:test'
import assert from 'node:assert/strict'
import { choose } from '../src/anim/mocap/choose.ts'
import { choose as chooseFree } from '../src/anim/choose.ts'

import type { TakeState } from '../src/anim/mocap/choose.ts'
import { present } from './present.ts'
import { Player } from '../src/anim/mocap/player.ts'
import { bones, fixture, take } from './take-fixtures.ts'

function gait(): TakeState {
  const anim = new Player(
    bones,
    { idle: take(90), walkF: take(29), walkB: take(25) },
    { idle: { take: 'idle' }, walkF: { take: 'walkF' }, walkB: { take: 'walkB' } },
  )
  anim.clips.walkF.way.long = 0.8
  anim.clips.walkB.way.long = -0.5
  return { anim, clock: 0, cycle: 0 }
}
function walker() {
  const h = gait(),
    f = fixture({ x: 0, face: 1, count: 0 })
  return (dir: number, distance: number, df = 1) => {
    if (dir !== f.walkDir) f.count++
    f.state = dir ? 'walk' : 'idle'
    f.walkDir = dir
    f.prevX = f.x
    f.x += dir * distance
    return choose(h, f, 1, df, f)
  }
}

const close = (a: number | undefined, b: number) =>
  assert.ok(a !== undefined && Math.abs(a - b) < 1e-8, `${a} differs from ${b}`)

test('reversing after any number of forward strides finds the same supporting foot', () => {
  for (const strides of [0, 1, 3, 7]) {
    const step = walker()
    for (let i = 0; i < strides * 20 + 5; i++) step(1, 0.04)
    const back = step(-1, 0.025)
    assert.equal(back.name, 'walkB')
    close(back.pic, (1 + 13 / 168 - 0.25 + 0.05) * 24)
    close(step(-1, 0.025).pic, present(back.pic) + 1.2)
  }
})

test('reversing twice at rest preserves the pose, and idle starts a fresh stride', () => {
  const step = walker()
  const initial = step(-1, 0.2)
  close(initial.pic, 0.4 * 24)
  const forward = step(1, 0)
  assert.equal(forward.name, 'walkF')
  close(forward.pic, (1 + 13 / 168 - 0.4) * 28)
  close(step(-1, 0).pic, present(initial.pic))
  step(0, 0)
  close(step(1, 0.04).pic, 0.05 * 28)
})

test('stride phase follows distance across different frame rates', () => {
  for (const df of [0.5, 1, 2]) {
    const step = walker()
    for (let i = 0; i < 30 / df; i++) step(1, 0.04 * df, df)
    close(step(1, 0).pic, 14)
  }
})

test('both casts follow the displayed distance through acceleration and braking', () => {
  const x = [0, 0.005, 0.018, 0.04, 0.08, 0.12, 0.14, 0.15, 0.15]
  for (const frames of [[2], [1], [0.5], [0.3, 1.8, 0.6, 2.1]]) {
    const h = gait()
    const free = { clock: 0, cycle: 0, anim: { clips: {} } }
    const f = fixture({ state: 'idle', walkDir: 1, face: 1, count: 1, x: 0, prevX: 0 })
    f.d = { ...f.d, walk: 2.4 }
    choose(h, f, 1, 1, f)
    chooseFree(free, f, 1, 1)
    f.state = 'walk'
    for (let t = 0, i = 0; t < 8; i++) {
      const df = Math.min(8 - t, frames[i % frames.length])
      t += df
      const tick = Math.ceil(t),
        a = t - tick + 1
      f.prevX = x[tick - 1]
      f.x = x[tick]
      const shown = f.prevX + a * (f.x - f.prevX)
      close(choose(h, f, a, df, f).pic, (shown / 0.8) * 28)
      close(chooseFree(free, f, a, df).t, shown / 0.04)
    }
    f.x = f.prevX = 3
    close(choose(h, f, 1, 0, f).pic, (0.15 / 0.8) * 28)
    h.seen = false
    f.x += 0.01
    close(choose(h, f, 1, 1, f).pic, (0.01 / 0.8) * 28)
  }
})
