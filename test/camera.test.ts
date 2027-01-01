import { createFx } from '../src/fx/index.ts'
import type { At } from '../src/events.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { Director, HEAD } from '../src/view/camera.ts'
import { Match } from '../src/sim/match.ts'
import { DT } from '../src/sim/limits.ts'
import { away } from '../src/sim/fighter.ts'
import { Skills } from '../src/view/skills.ts'
import { createAI } from '../src/game/ai.ts'

const v = new THREE.Vector3(),
  on = (d: Director, x: number, y: number) => {
    v.set(x, y, 0).project(d.cam)
    return [v.x, v.y]
  }

test('upright fights leave the lower part of the screen for the stick and buttons', () => {
  for (const aspect of [320 / 568, 390 / 780, 390 / 844])
    for (const span of [1.1, 2.5, 4.8]) {
      const d = new Director(aspect),
        a = { x: -span / 2, y: 0 },
        b = { x: span / 2, y: 0 }
      d.reset(a, b)
      for (let i = 0; i < 60; i++) d.update(1 / 60, a, b)
      for (const f of [a, b]) {
        const feet = 1 - d.toScreen(f.x, 0)[1],
          head = 1 - d.toScreen(f.x, HEAD)[1]
        assert.ok(feet < 0.71, 'feet above the thumb controls')
        assert.ok(head > 0.22, 'head below the clock and pause button')
      }
    }
})

test('the fighters fill 60 to 70 percent of the picture height', () => {
  const d = new Director(16 / 9),
    a = { x: -1.25, y: 0 },
    b = { x: 1.25, y: 0 }
  d.reset(a, b)
  for (let i = 0; i < 120; i++) d.update(1 / 60, a, b)
  const mako = (on(d, 1.25, 1.96)[1] - on(d, 1.25, 0)[1]) / 2
  assert.ok(mako >= 0.6 && mako <= 0.7, 'Mako fills ' + mako.toFixed(3))
  assert.ok(Math.abs(d.cam.fov - 32) < 0.01)
  assert.ok(d.now.eye[1] > d.now.at[1], 'looks down a little')
})

for (const aspect of [16 / 9, 2.16, 0.5])
  for (const seed of [
    [3, 8],
    [5, 11],
    [21, 34],
  ])
    test(`nobody leaves the picture in a match at ${aspect.toFixed(2)}, computers ${seed.join(',')}`, (t) => {
      const m = new Match('sable', 'mako', { send() {} }),
        d = new Director(aspect),
        fx = createFx({ base: '' }),
        skills = new Skills({ cast: [], scene: new THREE.Scene(), quality: 'high', fx }),
        brains = seed.map((n) => createAI(n))
      t.after(() => {
        skills.dispose()
        fx.dispose()
      })
      m.start(1)
      m.fight()
      d.reset(m.f[0], m.f[1])
      let worst = 0,
        last = null,
        jump = 0,
        since = 0
      for (let i = 0; i < 60 * 50; i++) {
        m.step(brains[0].read(m.f[0], m.f[1]), brains[1].read(m.f[1], m.f[0]))
        if (m.phase !== 'fight') {
          m.start(1)
          m.fight()
          d.reset(m.f[0], m.f[1])
          skills.clear()
          last = null
        }
        since = m.cinema ? 0 : since + 1
        d.update(DT, ...skills.eyes(m, 1, m.f))
        for (const f of m.f)
          if (!away(f))
            for (const h of [0, HEAD]) {
              const [x, y] = on(d, f.x, f.y + h)
              worst = Math.max(worst, Math.abs(x), Math.abs(y))
            }
        if (since < 30) {
          last = null
          continue
        }
        if (last)
          jump = Math.max(
            jump,
            Math.hypot(d.now.eye[0] - last[0], d.now.eye[1] - last[1], d.now.eye[2] - last[2]) / d.d.x,
          )
        last = d.now.eye.slice()
      }
      assert.ok(worst < 1, 'a fighter reached ' + worst.toFixed(3))
      assert.ok(
        jump < 0.035,
        'the camera jumped ' + (jump * 100).toFixed(1) + ' percent of its distance in one picture',
      )
    })

test('beside the logo of the title the fight takes the rest of the picture, and comes back to the middle', () => {
  for (const aspect of [16 / 9, 4 / 3, 0.5]) {
    const d = new Director(aspect),
      a = { x: -1, y: 0 },
      b = { x: 0.9, y: 0 },
      run = (n: number) => {
        for (let i = 0; i < n; i++) d.update(1 / 60, a, b)
        return [on(d, a.x, 1)[0], on(d, b.x, 1)[0]]
      }
    d.reset(a, b)
    const [l0, r0] = run(120)
    d.aside = 1
    const [l, r] = run(400)
    if (aspect < 1)
      assert.ok(Math.abs(l - l0) < 0.001 && Math.abs(r - r0) < 0.001, 'an upright picture has the logo above the fight')
    else assert.ok(l > -0.28 && r < 1, `they stand at ${l.toFixed(2)} and ${r.toFixed(2)}`)
    d.aside = 0
    const [l1, r1] = run(500)
    assert.ok(Math.abs(l1 - l0) < 0.01 && Math.abs(r1 - r0) < 0.01, 'back in the middle')
  }
})

test('another match behind the title stands beside the logo from its first picture', () => {
  const d = new Director(16 / 9),
    a = { x: -1, y: 0 },
    b = { x: 1, y: 0 },
    left = () => on(d, a.x, 1)[0]
  d.reset(a, b)
  d.update(1 / 60, a, b)
  const middle = left()
  d.aside = 1
  d.reset(a, b)
  d.update(1 / 60, a, b)
  const first = left()
  for (let i = 0; i < 400; i++) d.update(1 / 60, a, b)
  assert.ok(first > middle + 0.2, `it starts at ${first.toFixed(2)}, in the middle it is ${middle.toFixed(2)}`)
  assert.ok(Math.abs(left() - first) < 0.03, `and slides on to ${left().toFixed(2)}`)
})

test('the camera stands still when nobody moves', () => {
  const d = new Director(16 / 9),
    a = { x: -0.4, y: 0 },
    b = { x: 0.9, y: 0 }
  d.reset(a, b)
  for (let i = 0; i < 200; i++) d.update(1 / 60, a, b)
  const p = d.cam.position.clone()
  for (let i = 0; i < 60; i++) d.update(1 / 60, a, b)
  assert.ok(p.distanceTo(d.cam.position) < 1e-4)
})

test('a blow pushes along its way and everything settles again', () => {
  const d = new Director(16 / 9),
    a = { x: -0.5, y: 0 },
    b = { x: 0.6, y: 0 }
  d.reset(a, b)
  for (let i = 0; i < 60; i++) d.update(1 / 60, a, b)
  const p = d.cam.position.clone()
  d.blow(1, 1.2)
  d.lean({ x: 0.5, y: 1.3, power: 1, time: 0.2, dir: 1 })
  let far = 0
  for (let i = 0; i < 150; i++) {
    d.update(1 / 60, a, b)
    far = Math.max(far, p.distanceTo(d.cam.position))
  }
  assert.ok(far > 0.1 && far < 1.4, 'moved ' + far.toFixed(2))
  assert.ok(p.distanceTo(d.cam.position) < 0.02, 'came back')
})

test('a heavy counter swings the picture around the blow once, keeps both in it, and gives the fight its camera back', () => {
  const D = new Director(16 / 9),
    a = { x: -0.6, y: 0 },
    b = { x: 0.6, y: 0 }
  D.reset(a, b)
  for (let i = 0; i < 60; i++) D.update(1 / 60, a, b)
  const eye = D.cam.position.clone(),
    old = eye.clone()
  let far = 0,
    step = 0
  assert.equal(D.swing({ x: 0.2, y: 1.4, dir: 1 }), true)
  assert.equal(D.swing({ x: 0.2, y: 1.4, dir: 1 }), false, 'not twice in a row')
  for (let i = 0; i < 90; i++) {
    D.update(1 / 60, a, b)
    far = Math.max(far, D.cam.position.distanceTo(eye))
    step = Math.max(step, D.cam.position.distanceTo(old))
    old.copy(D.cam.position)
    for (const f of [a, b]) {
      const [x] = D.toScreen(f.x, 1, 0)
      assert.ok(x > 0.06 && x < 0.94, `out of the picture at ${i}: ${x.toFixed(2)}`)
    }
  }
  assert.ok(far > 1.4, `it hardly moved: ${far.toFixed(2)} m`)
  assert.ok(step < 0.22, `it jumps ${step.toFixed(2)} m between two pictures`)
  assert.ok(D.cam.position.distanceTo(eye) < 0.03, 'it came back')
  const j = new Director(16 / 9),
    up = { x: -0.5, y: 0.9 }
  j.reset(a, b)
  for (let i = 0; i < 90; i++) j.update(1 / 60, up, b)
  j.swing({ x: 0.1, y: 1.6, dir: 1 })
  for (let i = 0; i < 60; i++) {
    j.update(1 / 60, up, b)
    const [, y] = j.toScreen(up.x, up.y + HEAD, 0)
    assert.ok(y < 1, `the head of the jumper is cut off at ${i}: ${y.toFixed(2)}`)
  }
  const k = new Director(16 / 9)
  k.reset(a, b)
  for (let i = 0; i < 30; i++) k.update(1 / 60, a, b)
  k.swing({ x: 0.2, y: 1.4, dir: 1 })
  let was = null,
    most = 0
  for (let i = 0; i < 120; i++) {
    if (i === 34) k.knock({ body: () => [0.6, 0.8], dir: -1 })
    k.update(1 / 60, a, b)
    if (was) most = Math.max(most, k.cam.position.distanceTo(was))
    was = k.cam.position.clone()
  }
  assert.ok(most < 0.24, `a knock-out in the middle of it makes the picture jump by ${most.toFixed(2)} m`)
  const calm = new Director(16 / 9)
  calm.reset(a, b)
  calm.calm = 0.3
  assert.equal(calm.swing({ x: 0, y: 1, dir: 1 }), false, 'a calm camera stays calm')
})

for (const aspect of [16 / 9, 2.16, 0.5])
  test(`around a counter and a knock-out both stay in the picture from head to foot at ${aspect.toFixed(2)}`, () => {
    let worst = 0
    const look = (d: Director, a: At, b: At, tall: number) => {
      for (const [f, h] of [
        [a, HEAD],
        [b, tall],
      ] as const)
        for (const y of [0, h]) worst = Math.max(worst, ...on(d, f.x, f.y + y).map(Math.abs))
    }
    for (const far of [0.7, 1.5, 2.6, 3.8])
      for (const dir of [1, -1])
        for (const x0 of [-2.2, 0, 2.2]) {
          const a = { x: x0 - dir * 0.4, y: 0 },
            b = { x: x0 + dir * 0.4, y: 0 },
            d = new Director(aspect)
          d.reset(a, b)
          d.t = 9
          assert.ok(d.swing({ x: x0, y: 1.3, dir }))
          for (let i = 0; i < 80; i++) {
            const u = Math.min(1, i / 40)
            b.x = x0 + dir * (0.4 + far * u)
            b.y = 1.1 * 4 * u * (1 - u)
            d.update(1 / 60, a, b)
            look(d, a, b, HEAD)
          }
          b.x = x0 + dir * 0.4
          b.y = 0
          d.reset(a, b)
          d.knock({ body: () => [b.x, b.y + (b.y > 0 || b.x === x0 + dir * 0.4 ? 0.95 : 0.18)], dir })
          for (let i = 0; i < 160; i++) {
            const u = Math.min(1, i / 60)
            b.x = x0 + dir * (0.4 + far * u)
            b.y = 0.8 * 4 * u * (1 - u)
            d.update(1 / 60, a, b)
            look(d, a, b, u < 1 ? 1.5 : 0.5)
          }
        }
    assert.ok(worst < 1, 'somebody reached ' + worst.toFixed(3))
  })
