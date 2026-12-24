// The fight camera: a whole match between two computers, and in every picture both fighters are in it.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { Director, HEAD } from '../src/view/camera.js'
import { Match, DT } from '../src/sim/match.js'
import { createAI } from '../src/game/ai.js'

const v = new THREE.Vector3(), on = (d, x, y) => { v.set(x, y, 0).project(d.cam); return [v.x, v.y] }

test('the fighters fill 60 to 70 percent of the picture height', () => {
  const d = new Director(16 / 9), a = { x: -1.25, y: 0 }, b = { x: 1.25, y: 0 }; d.reset(a, b); for (let i = 0; i < 120; i++) d.update(1 / 60, a, b)
  const mako = (on(d, 1.25, 1.96)[1] - on(d, 1.25, 0)[1]) / 2; assert.ok(mako >= .60 && mako <= .70, 'Mako fills ' + mako.toFixed(3))
  assert.ok(Math.abs(d.cam.fov - 32) < .01); assert.ok(d.now.eye[1] > d.now.at[1], 'looks down a little')
})

for (const aspect of [16 / 9, 2.16, .5]) for (const seed of [[3, 8], [5, 11], [21, 34]]) test(`nobody leaves the picture in a match at ${aspect.toFixed(2)}, computers ${seed}`, () => {
  const m = new Match('sable', 'mako', { send() {} }), d = new Director(aspect), brains = seed.map((n) => createAI(n)); m.start(1); m.fight(); d.reset(m.f[0], m.f[1]); let worst = 0, last = null, jump = 0, since = 0
  for (let i = 0; i < 60 * 50; i++) {
    m.step(brains[0].read(m.f[0], m.f[1]), brains[1].read(m.f[1], m.f[0])); if (m.phase !== 'fight') { m.start(1); m.fight(); d.reset(m.f[0], m.f[1]); last = null } since = m.cinema ? 0 : since + 1; d.update(DT, m.f[0], m.f[1])
    for (const f of m.f) for (const h of [0, HEAD]) { const [x, y] = on(d, f.x, f.y + h); worst = Math.max(worst, Math.abs(x), Math.abs(y)) }
    if (since < 30) { last = null; continue }                 // a super or throw ends with both somewhere else: the scene's own camera carries that over, only the picture edge counts here
    if (last) jump = Math.max(jump, Math.hypot(d.now.eye[0] - last[0], d.now.eye[1] - last[1], d.now.eye[2] - last[2]) / d.d.x); last = d.now.eye.slice()
  }
  assert.ok(worst < 1, 'a fighter reached ' + worst.toFixed(3)); assert.ok(jump < .035, 'the camera jumped ' + (jump * 100).toFixed(1) + ' percent of its distance in one picture')
})

test('the camera stands still when nobody moves', () => {
  const d = new Director(16 / 9), a = { x: -.4, y: 0 }, b = { x: .9, y: 0 }; d.reset(a, b); for (let i = 0; i < 200; i++) d.update(1 / 60, a, b)
  const p = d.cam.position.clone(); for (let i = 0; i < 60; i++) d.update(1 / 60, a, b); assert.ok(p.distanceTo(d.cam.position) < 1e-4)
})

test('a blow pushes along its way and everything settles again', () => {
  const d = new Director(16 / 9), a = { x: -.5, y: 0 }, b = { x: .6, y: 0 }; d.reset(a, b); for (let i = 0; i < 60; i++) d.update(1 / 60, a, b)
  const p = d.cam.position.clone(); d.blow(1, 1.2); d.lean({ x: .5, y: 1.3, power: 1, time: .2, dir: 1 }); let far = 0; for (let i = 0; i < 150; i++) { d.update(1 / 60, a, b); far = Math.max(far, p.distanceTo(d.cam.position)) }
  assert.ok(far > .1 && far < 1.4, 'moved ' + far.toFixed(2)); assert.ok(p.distanceTo(d.cam.position) < .02, 'came back')
})

test('a heavy counter swings the picture around the blow once, keeps both in it, and gives the fight its camera back', () => {
  const D = new Director(16 / 9), a = { x: -.6, y: 0 }, b = { x: .6, y: 0 }; D.reset(a, b); for (let i = 0; i < 60; i++) D.update(1 / 60, a, b); const eye = D.cam.position.clone(), old = eye.clone(); let far = 0, step = 0
  assert.equal(D.swing({ x: .2, y: 1.4, dir: 1 }), true); assert.equal(D.swing({ x: .2, y: 1.4, dir: 1 }), false, 'not twice in a row')
  for (let i = 0; i < 90; i++) { D.update(1 / 60, a, b); far = Math.max(far, D.cam.position.distanceTo(eye)); step = Math.max(step, D.cam.position.distanceTo(old)); old.copy(D.cam.position); for (const f of [a, b]) { const [x] = D.toScreen(f.x, 1, 0); assert.ok(x > .06 && x < .94, `out of the picture at ${i}: ${x.toFixed(2)}`) } }
  assert.ok(far > 1.4, `it hardly moved: ${far.toFixed(2)} m`); assert.ok(step < .22, `it jumps ${step.toFixed(2)} m between two pictures`); assert.ok(D.cam.position.distanceTo(eye) < .03, 'it came back')
  const j = new Director(16 / 9), up = { x: -.5, y: .9 }; j.reset(a, b); for (let i = 0; i < 90; i++) j.update(1 / 60, up, b); j.swing({ x: .1, y: 1.6, dir: 1 }); for (let i = 0; i < 60; i++) { j.update(1 / 60, up, b); const [, y] = j.toScreen(up.x, up.y + HEAD, 0); assert.ok(y < 1, `the head of the jumper is cut off at ${i}: ${y.toFixed(2)}`) }
  const k = new Director(16 / 9); k.reset(a, b); for (let i = 0; i < 30; i++) k.update(1 / 60, a, b); k.swing({ x: .2, y: 1.4, dir: 1 }); let was = null, most = 0; for (let i = 0; i < 120; i++) { if (i === 34) k.knock({ body: () => [.6, .8], dir: -1 }); k.update(1 / 60, a, b); if (was) most = Math.max(most, k.cam.position.distanceTo(was)); was = k.cam.position.clone() } assert.ok(most < .24, `a knock-out in the middle of it makes the picture jump by ${most.toFixed(2)} m`)
  const calm = new Director(16 / 9); calm.reset(a, b); calm.calm = .3; assert.equal(calm.swing({ x: 0, y: 1, dir: 1 }), false, 'a calm camera stays calm')
})
