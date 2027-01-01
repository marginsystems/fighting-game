import { present } from './present.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Sim } from '../src/fighter/shared/sim.ts'
import { LOOKS } from '../src/fighter/actor/looks.ts'

const COLS = 12,
  ROWS = [0.95, 0.87, 0.79, 0.71],
  FEEL = present(LOOKS.sable.swing).skirt,
  UP = [0, 0, 0, 1]
function hips() {
  const bones: Sim['bones'] = [{ name: 'pelvis', up: -1, p: [0, 0.95, 0] }]
  ROWS.forEach((y, row) => {
    for (let col = 0; col < COLS; col++) {
      const a = (col / COLS) * Math.PI * 2,
        r = 0.14 + row * 0.02
      bones.push({
        name: `sim_skirt_${row}_${col}`,
        up: 0,
        p: [Math.cos(a) * r, y, Math.sin(a) * r],
        sim: { piece: 'skirt', row, col, ring: true, on: [[0, 1]] },
      })
    }
  })
  return new Sim(bones, null, [], { skirt: FEEL })
}
function off(sim: Sim, at: number[]) {
  const p = sim.pieces[0]
  let far = 0,
    inward = 0,
    x = 0
  for (let k = 0; k < p.n; k++) {
    const h = p.home[k],
      d = [0, 1, 2].map((c) => p.x[k * 3 + c] - h[c] - at[c]),
      r = Math.hypot(h[0], h[2])
    far = Math.max(far, Math.hypot(...d))
    inward = Math.max(inward, -(d[0] * h[0] + d[2] * h[2]) / r)
    if (p.row[k] === ROWS.length - 1) x += d[0] / COLS
  }
  return { far, inward, x }
}
const step = (sim: Sim, at: number[], dt = 1 / 60) => sim.update([[at[0], 0.95 + at[1], at[2]]], [UP], dt, 1 / 60)

test('the skirt is late when the body starts, swings past when it stops, and comes to rest', () => {
  const sim = hips(),
    at = [0, 0, 0]
  step(sim, at)
  let late = 0,
    past = 0
  for (let i = 0; i < 20; i++) {
    at[0] += 0.06
    step(sim, at)
    late = Math.min(late, off(sim, at).x)
  }
  for (let i = 0; i < 30; i++) {
    step(sim, at)
    past = Math.max(past, off(sim, at).x)
  }
  assert.ok(late < -0.02, `late by ${late}`)
  assert.ok(past > 0.002, `past by ${past}`)
  for (let i = 0; i < 120; i++) step(sim, at)
  const p = sim.pieces[0],
    rest = p.x.slice()
  for (let i = 0; i < 30; i++) step(sim, at)
  assert.ok(
    p.x.every((v, i) => Math.abs(v - rest[i]) < 0.008),
    'only a breath of air moves it at rest',
  )
  assert.ok(off(sim, at).far < 0.02)
})
test('the skirt never leaves its place far and never sinks into the body', () => {
  const sim = hips(),
    at = [0, 0, 0]
  step(sim, at)
  for (let i = 0; i < 200; i++) {
    at[0] = Math.sin(i / 6) * 0.8
    at[1] = Math.abs(Math.sin(i / 14)) * 1.4
    step(sim, at)
    const o = off(sim, at)
    assert.ok(o.far <= present(FEEL.most) + 1e-6, `step ${i}: ${o.far}`)
    assert.ok(o.inward <= present(FEEL.back) + 1e-6, `step ${i}: ${o.inward} inward`)
  }
})
test('the skirt holds still in a hit stop', () => {
  const sim = hips(),
    at = [0, 0, 0]
  step(sim, at)
  for (let i = 0; i < 10; i++) {
    at[0] += 0.06
    step(sim, at)
  }
  const was = sim.pieces[0].x.slice()
  for (let i = 0; i < 10; i++) step(sim, at, 0)
  assert.deepEqual([...sim.pieces[0].x], [...was])
})

test('a strap on one side stays on its bone when the fighter turns round', () => {
  const bones: Sim['bones'] = [{ name: 'pelvis', up: -1, p: [0.3, 0.95, 0.2] }]
  for (let row = 0; row < 3; row++)
    bones.push({
      name: `sim_strap_${row}_0`,
      up: 0,
      p: [0.3, 0.9 - row * 0.05, 0.2],
      sim: { piece: 'strap', row, col: 0, on: [[0, 1]] },
    })
  for (const way of [-1, 1]) {
    const sim = new Sim(bones, null, []),
      before = [[0.3, 0.95, 0.2]],
      after = [[-0.24, 0.95, -0.2]]
    sim.update(before, [UP], 1 / 60, 1 / 60)
    const [piece] = sim.pieces,
      old = piece.x.slice()
    sim.turn(after, [UP], before, way)
    for (let k = 0; k < piece.n; k++) {
      const bone = [before[0][0] * way, before[0][1], before[0][2]],
        was = [old[k * 3] * way, old[k * 3 + 1], old[k * 3 + 2]]
      for (let c = 0; c < 3; c++)
        assert.ok(Math.abs(piece.x[k * 3 + c] - after[0][c] - (was[c] - bone[c])) < 1e-9, `way ${way}, point ${k}`)
    }
  }
})
