import test from 'node:test'
import assert from 'node:assert/strict'
import { Player } from '../src/anim/mocap/player.ts'
import { body, danced, joint } from './take-fixtures.ts'
import { present } from './present.ts'

const LOW = 0.03

function stage(steady?: number) {
  const M = new Player(
      body,
      { a: danced(20, 0.95, () => 0.4) },
      { idle: { take: 'a', loop: true, steady }, S: { take: 'a', go: true, strikes: ['LeftFoot'] } },
    ),
    toes = ['LeftToeBase', 'RightToeBase'].map((n) => joint(M, n))
  let x = 0
  const go = (dx: number, name = 'S', state = 'attack') => {
    x += dx
    M.play({ name, t: 0, key: name, blend: 0, df: 1 })
    M.tread?.follow(M, x, 1, 1, state)
    return toes.map((b) => [x + M.P[b][0], M.P[b][1], M.P[b][2]])
  }
  return { M, go, at: () => x }
}

function slide(frames: number[][][], floor: number[]): number {
  let all = 0
  for (let i = 1; i < frames.length; i++)
    for (const s of [0, 1]) {
      const [a, b] = [frames[i - 1][s], frames[i][s]]
      if (a[1] < floor[s] + LOW && b[1] < floor[s] + LOW) all += Math.hypot(b[0] - a[0], b[2] - a[2])
    }
  return all
}

test('a body thrown across the floor takes its feet off it', () => {
  const { go } = stage(0.5),
    floor = go(0).map((p) => p[1]),
    frames = [go(0)]
  for (let i = 0; i < 14; i++) frames.push(go(0.1))
  const top = Math.max(...frames.flat().map((p) => p[1]))
  assert.ok(top > Math.max(...floor) + 0.05, `lifted to ${top}`)
  for (let i = 0; i < 30; i++) frames.push(go(0))
  assert.ok(slide(frames, floor) < 0.5, `slid ${slide(frames, floor)} of 2.8 m`)
  for (const s of [0, 1]) assert.ok(Math.abs(frames[44][s][1] - floor[s]) < 0.01, 'back on the floor')
})

test('a slow drift in a travelling move leaves the feet where they stand', () => {
  const { go } = stage(0.5),
    start = go(0)
  let now = start
  for (let i = 0; i < 12; i++) now = go(0.01)
  for (const s of [0, 1]) assert.ok(Math.abs(now[s][0] - start[s][0]) < 0.01, `${now[s][0] - start[s][0]}`)
})

test('after the move the feet step home one at a time', () => {
  const { M, go, at } = stage(0.5),
    start = go(0),
    tread = present(M.tread)
  for (let i = 0; i < 12; i++) go(0.01)
  let now = start
  for (let i = 0; i < 60; i++) {
    now = go(0, 'idle', 'idle')
    assert.ok(!(tread.feet[0].up > 0.02 && tread.feet[1].up > 0.02), 'never both')
  }
  for (const s of [0, 1]) assert.ok(Math.abs(now[s][0] - start[s][0] - at()) < 0.05, `${now[s][0] - start[s][0]}`)
})

test('a fighter without the steady stance is carried as before', () => {
  const { M, go } = stage(),
    start = go(0)
  let now = start
  for (let i = 0; i < 10; i++) now = go(0.1)
  assert.equal(M.tread, null)
  for (const s of [0, 1]) {
    assert.ok(Math.abs(now[s][0] - start[s][0] - 1) < 1e-6)
    assert.ok(Math.abs(now[s][1] - start[s][1]) < 1e-6)
  }
})
