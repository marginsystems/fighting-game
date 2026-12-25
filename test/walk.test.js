import test from 'node:test'
import assert from 'node:assert/strict'
import { choose } from '../src/anim/mocap/choose.js'

// Last frame repeats the first. Make both the duration and the distance differ.
function walker() {
  const clip = (name, n, long) => ({ name, take: { n }, way: { long } })
  const clips = { idle: clip('idle', 90, 0), walkF: clip('walkF', 29, .8), walkB: clip('walkB', 25, -.5) }
  const h = { anim: { clips }, clock: 0, cycle: 0 }
  const f = { count: 0, f: 0, pf: 0, x: 0, y: 0, prevY: 0, vx: 0, vy: 0, face: 1 }
  return (dir, distance, df = 1) => {
    if (dir !== f.walkDir) f.count++
    f.state = dir ? 'walk' : 'idle'; f.walkDir = dir
    f.prevX = f.x; f.x += dir * distance
    return choose(h, f, 1, df, f)
  }
}

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} differs from ${b}`)

test('reversing after any number of forward strides finds the same supporting foot', () => {
  for (const strides of [0, 1, 3, 7]) {
    const step = walker()
    for (let i = 0; i < strides * 20 + 5; i++) step(1, .04)
    const back = step(-1, .025)
    assert.equal(back.name, 'walkB')
    close(back.pic, (1 + 13 / 168 - .25 + .05) * 24)
    close(step(-1, .025).pic, back.pic + 1.2)
  }
})

test('reversing twice at rest preserves the pose, and idle starts a fresh stride', () => {
  const step = walker()
  const initial = step(-1, .2)
  close(initial.pic, .4 * 24)
  const forward = step(1, 0)
  assert.equal(forward.name, 'walkF')
  close(forward.pic, (1 + 13 / 168 - .4) * 28)
  close(step(-1, 0).pic, initial.pic)
  step(0, 0)
  close(step(1, .04).pic, .05 * 28)
})

test('stride phase follows distance across different frame rates', () => {
  for (const df of [.5, 1, 2]) {
    const step = walker()
    for (let i = 0; i < 30 / df; i++) step(1, .04, df)
    close(step(1, 0).pic, 14)
  }
})
