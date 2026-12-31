// A ring of cloth around the hips: it is late, swings past, stays near its place and out of the body, and comes to rest.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Sim } from '../src/fighter/shared/sim.js'
import { LOOKS } from '../src/fighter/actor/looks.js'

const COLS = 12, ROWS = [.95, .87, .79, .71], FEEL = LOOKS.sable.swing.skirt, UP = [0, 0, 0, 1]
function hips() {
  const bones = [{ name: 'pelvis', up: -1, p: [0, .95, 0] }]
  ROWS.forEach((y, row) => { for (let col = 0; col < COLS; col++) { const a = col / COLS * Math.PI * 2, r = .14 + row * .02; bones.push({ name: `sim_skirt_${row}_${col}`, up: 0, p: [Math.cos(a) * r, y, Math.sin(a) * r], sim: { piece: 'skirt', row, col, ring: true, on: [[0, 1]] } }) } })
  return new Sim(bones, null, [], { skirt: FEEL })
}
// each point against its own place: how far, and how far toward the middle of its row
function off(sim, at) { const p = sim.pieces[0]; let far = 0, inward = 0, x = 0; for (let k = 0; k < p.n; k++) { const h = p.home[k], d = [0, 1, 2].map((c) => p.x[k * 3 + c] - h[c] - at[c]), r = Math.hypot(h[0], h[2]); far = Math.max(far, Math.hypot(...d)); inward = Math.max(inward, -(d[0] * h[0] + d[2] * h[2]) / r); if (p.row[k] === ROWS.length - 1) x += d[0] / COLS } return { far, inward, x } }
const step = (sim, at, dt = 1 / 60) => sim.update([[at[0], .95 + at[1], at[2]]], [UP], dt, 1 / 60)

test('the skirt is late when the body starts, swings past when it stops, and comes to rest', () => {
  const sim = hips(), at = [0, 0, 0]; step(sim, at); let late = 0, past = 0
  for (let i = 0; i < 20; i++) { at[0] += .06; step(sim, at); late = Math.min(late, off(sim, at).x) }
  for (let i = 0; i < 30; i++) { step(sim, at); past = Math.max(past, off(sim, at).x) }
  assert.ok(late < -.02, `late by ${late}`); assert.ok(past > .002, `past by ${past}`)
  for (let i = 0; i < 120; i++) step(sim, at); const p = sim.pieces[0], rest = p.x.slice(); for (let i = 0; i < 30; i++) step(sim, at)
  assert.ok(p.x.every((v, i) => Math.abs(v - rest[i]) < .008), 'only a breath of air moves it at rest'); assert.ok(off(sim, at).far < .02)
})
test('the skirt never leaves its place far and never sinks into the body', () => {
  const sim = hips(), at = [0, 0, 0]; step(sim, at)
  for (let i = 0; i < 200; i++) { at[0] = Math.sin(i / 6) * .8; at[1] = Math.abs(Math.sin(i / 14)) * 1.4; step(sim, at); const o = off(sim, at); assert.ok(o.far <= FEEL.most + 1e-6, `step ${i}: ${o.far}`); assert.ok(o.inward <= FEEL.back + 1e-6, `step ${i}: ${o.inward} inward`) }
})
test('the skirt holds still in a hit stop', () => {
  const sim = hips(), at = [0, 0, 0]; step(sim, at); for (let i = 0; i < 10; i++) { at[0] += .06; step(sim, at) }
  const was = sim.pieces[0].x.slice(); for (let i = 0; i < 10; i++) step(sim, at, 0); assert.deepEqual([...sim.pieces[0].x], [...was])
})
