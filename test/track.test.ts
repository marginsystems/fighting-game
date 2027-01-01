// @ts-nocheck
import test from 'node:test'
import assert from 'node:assert/strict'
import { Track, walk } from '../src/cinema/track.ts'
import { Touch } from '../src/cinema/touch.ts'
import { Rig, N, IX } from '../src/anim/rig.ts'
import { Animator } from '../src/anim/animator.ts'
import * as SABLE from '../src/anim/sable.ts'
import * as SK from '../src/fighter/sable/skeleton.ts'

const art = Object.values(SK).find((x) => x?.bones && x?.index),
  body = () => ({ anim: new Animator(art, SABLE) })

test('a key is reached on its frame, also between two pictures of 30 a second', () => {
  const h = body(),
    t = new Track(h.anim.poses, [
      [0, { root: [0, 0, 0] }],
      [10, { root: [0.4, -0.2, 0] }, 'whip'],
      [20, { root: [0, 0, 0] }, 'out'],
    ]),
    o = new Float32Array(N)
  t.at(10, o)
  assert.ok(Math.abs(o[IX.x] - 0.4) < 1e-5 && Math.abs(o[IX.y] + 0.2) < 1e-5)
  for (let f = 0; f <= 22; f += 0.37) {
    t.at(f, o)
    assert.ok(o.every(Number.isFinite))
  }
})

test('a planted foot is lifted and set down, it does not slide', () => {
  const h = body(),
    t = new Track(h.anim.poses, [
      [0, { pL: [0.2, -0.1, 0, 0, 0, 0], pR: [-0.2, 0.1, 60, 0, 0, 0] }],
      [12, { root: [0.5, 0, 0], pL: [0.7, -0.1, 0, 0, 0, 0], pR: [0.3, 0.1, 60, 0, 0, 0] }, 'io'],
    ]),
    o = new Float32Array(N)
  for (let f = 0.5; f < 12; f += 0.5) {
    t.at(f, o)
    const x = o[IX.fxL],
      y = o[IX.fyL],
      going = x > 0.21 && x < 0.69
    if (going) assert.ok(y > 0.001, `left foot slides at ${f}`)
    assert.ok(!(o[IX.fyL] > 0.002 && o[IX.fyR] > 0.002), `both feet in the air at ${f}`)
  }
})

test('steps along a path keep the standing foot where it is', () => {
  const h = body(),
    keys = walk({ from: 0, to: 60, steps: 4, path: (k) => [k * 2.4, 0] }),
    t = new Track(h.anim.poses, keys),
    o = new Float32Array(N)
  let last = null,
    worst = 0
  for (let f = 0; f <= 60; f += 0.5) {
    t.at(f, o)
    const now = ['R', 'L'].map((s) => ({ x: o[IX['fx' + s]], z: o[IX['fz' + s]], y: o[IX['fy' + s]] }))
    if (last)
      now.forEach((p, i) => {
        if (p.y < 0.001 && last[i].y < 0.001) worst = Math.max(worst, Math.hypot(p.x - last[i].x, p.z - last[i].z))
      })
    last = now
  }
  assert.ok(worst < 0.012, `foot slides ${worst.toFixed(3)} m in half a frame`)
})

test('a hand reaches the place it is told to hold, and stops at the length of the arm', () => {
  const h = body(),
    raw = h.anim.poses.stance.slice()
  h.anim.play({ name: 'idle', t: 0, df: 1, dt: 1 / 60, x: 0, y: 0, key: 'a', blend: 0 })
  void raw
  const A = new Touch(h, 0, 1, 1),
    s = A.at('armR'),
    near = [s[0] + 0.3, s[1] - 0.1, s[2] + 0.1],
    far = [s[0] + 2, s[1], s[2]]
  A.hand('R', near)
  const p = A.at('handR'),
    size = Math.hypot(p[0] - near[0], p[1] - near[1], p[2] - near[2])
  assert.ok(size < 0.13, `palm ${size.toFixed(2)} m away`)
  A.hand('R', far)
  assert.ok(A.miss > 1.2, 'says how far it is short')
  assert.ok(A.rig.p.every((q) => q.every(Number.isFinite)))
})

test('a foot that leaves the floor or comes back to it starts from where it is', () => {
  for (const [one, two] of [
    ['idle', 'jumpN'],
    ['jumpN', 'land'],
    ['idle', 'jumpB'],
    ['jumpF', 'land'],
  ]) {
    const h = body(),
      at = (s) => h.anim.rig.at('foot' + s).slice(),
      play = (name, key, t, df) => h.anim.play({ name, key, t, df, dt: df / 60, x: 0, y: 0, blend: 5 })
    play(one, 'one', 40, 1)
    for (let i = 0; i < 30; i++) play(one, 'one', 40, 1)
    const was = ['L', 'R'].map(at)
    play(two, 'two', 0, 0.01)
    ;['L', 'R'].forEach((s, i) => {
      const p = at(s),
        far = Math.hypot(...p.map((x, k) => x - was[i][k]))
      assert.ok(far < 0.06, `${one} ${two} ${s}: ${(far * 100).toFixed(1)} cm at once`)
    })
  }
})
void Rig
