// @ts-nocheck
import test from 'node:test'
import assert from 'node:assert/strict'
import { choose } from '../src/anim/mocap/choose.ts'
import { choose as chooseFree } from '../src/anim/choose.ts'

function walker() {
  const clip = (name, n, long) => ({ name, take: { n }, way: { long } })
  const clips = { idle: clip('idle', 90, 0), walkF: clip('walkF', 29, 0.8), walkB: clip('walkB', 25, -0.5) }
  const h = { anim: { clips }, clock: 0, cycle: 0 }
  const f = { count: 0, f: 0, pf: 0, x: 0, y: 0, prevY: 0, vx: 0, vy: 0, face: 1 }
  return (dir, distance, df = 1) => {
    if (dir !== f.walkDir) f.count++
    f.state = dir ? 'walk' : 'idle'
    f.walkDir = dir
    f.prevX = f.x
    f.x += dir * distance
    return choose(h, f, 1, df, f)
  }
}

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} differs from ${b}`)

test('reversing after any number of forward strides finds the same supporting foot', () => {
  for (const strides of [0, 1, 3, 7]) {
    const step = walker()
    for (let i = 0; i < strides * 20 + 5; i++) step(1, 0.04)
    const back = step(-1, 0.025)
    assert.equal(back.name, 'walkB')
    close(back.pic, (1 + 13 / 168 - 0.25 + 0.05) * 24)
    close(step(-1, 0.025).pic, back.pic + 1.2)
  }
})

test('reversing twice at rest preserves the pose, and idle starts a fresh stride', () => {
  const step = walker()
  const initial = step(-1, 0.2)
  close(initial.pic, 0.4 * 24)
  const forward = step(1, 0)
  assert.equal(forward.name, 'walkF')
  close(forward.pic, (1 + 13 / 168 - 0.4) * 28)
  close(step(-1, 0).pic, initial.pic)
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
    const h = {
      clock: 0,
      cycle: 0,
      anim: { clips: { idle: {}, walkF: { name: 'walkF', take: { n: 29 }, way: { long: 0.8 } } } },
    }
    const free = { clock: 0, cycle: 0 }
    const f = {
      state: 'idle',
      d: { walk: 2.4 },
      walkDir: 1,
      face: 1,
      count: 1,
      prevX: 0,
      x: 0,
      y: 0,
      prevY: 0,
      f: 0,
      pf: 0,
    }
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
