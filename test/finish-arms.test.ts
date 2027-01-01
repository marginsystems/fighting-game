import type { BoneTransform } from '../src/anim/bones.ts'
import type { Take } from '../src/anim/mocap/types.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { Player } from '../src/anim/mocap/player.ts'
import { shapeArms } from '../src/anim/mocap/arms.ts'
import { canCircle, passes } from '../src/cinema/circle.ts'
import { dot, qmul, qz, rot, unit, RAD } from '../src/math.ts'

const names = [
  'Hips',
  'LeftShoulder',
  'LeftArm',
  'LeftForeArm',
  'LeftHand',
  'LeftHandMiddle1',
  'RightShoulder',
  'RightArm',
  'RightForeArm',
  'RightHand',
  'RightHandMiddle1',
  'RightFoot',
]
const bones: BoneTransform[] = names.map((name, i) => ({
  name,
  up: [1, 6, 11].includes(i) ? 0 : i - 1,
  p: [0, 1 + i * 0.1, 0],
  q: [0, 0, 0, 1],
}))
function motion(name: string): Take {
  const n = 80,
    p = new Float32Array(n * 3),
    q = new Float32Array(n * bones.length * 4)
  for (let i = 0; i < n; i++) {
    p[i * 3] = i / 100
    for (const [j, joint] of names.entries()) {
      const turn = name === 'idle_box' ? (j === 3 ? 95 : 0) : joint.endsWith('Hand') ? 75 : i / 5
      q.set(qz(turn * RAD), (i * names.length + j) * 4)
    }
  }
  return { name, n, q, p }
}
const at = (take: Take, t: number, b: number) =>
  take.q.slice((t * bones.length + b) * 4, (t * bones.length + b + 1) * 4)
test('the free arm tucks in during a turn without changing the strike or the travel', () => {
  for (const [name, contact] of [
    ['sweep_360b', 32],
    ['spin_back', 51],
    ['round_kick', 28],
    ['win_box', 30],
  ] as const) {
    const raw = motion(name),
      original = raw.q.slice()
    const p = new Player(bones, { [name]: raw, idle_box: motion('idle_box') }, {})
    const fixed = p.take(name)
    assert.equal(p.take(name), fixed)
    assert.notEqual(fixed, raw)
    assert.deepEqual(raw.q, original)
    assert.equal(fixed.p, raw.p)
    assert.deepEqual(at(fixed, 0, 3), at(raw, 0, 3))
    assert.notDeepEqual(at(fixed, contact, 3), at(raw, contact, 3))
    for (let i = 0; i < raw.n; i++) {
      for (const b of [0, 5, 6, 7, 8, 10, 11]) assert.deepEqual(at(fixed, i, b), at(raw, i, b))
      for (const b of [4, 9]) {
        const q = at(fixed, i, b)
        assert.ok(dot(unit(rot(q, p.t[b + 1])), unit(p.t[b])) > Math.cos(24 * RAD))
        assert.ok(Math.abs(1 - Math.hypot(...q)) < 1e-5)
      }
    }
  }
})
test('the salute keeps one fist over the chest and the free elbow below its shoulder', () => {
  const frame = bones.map((b) => ({ ...b }))
  const points: BoneTransform['p'][] = [
    [0, 1, 0],
    [0, 1, -0.1],
    [0, 1, -0.2],
    [0, 1, -0.45],
    [0, 1, -0.69],
    [0, 1, -0.76],
  ]
  points.forEach((p, i) => {
    frame[i].p = p
  })
  frame[7].p = [0, 1, 0.2]
  frame[11] = { ...frame[11], name: 'Neck', p: [0, 1.2, 0] }
  const raw = motion('win_box'),
    p = new Player(frame, { win_box: raw, idle_box: motion('idle_box') }, {})
  raw.q.set(qz(62 * RAD), 60 * bones.length * 4)
  const t = p.take('win_box')
  for (const i of [15, 30, 60]) {
    const upper = qmul(at(t, i, 1), at(t, i, 2))
    const arm = rot(upper, p.t[3]),
      forearm = rot(qmul(upper, at(t, i, 3)), p.t[4])
    assert.ok(arm[1] < -0.2)
    assert.ok(forearm[1] > 0.11 && forearm[2] > 0.07)
    assert.ok(arm[0] + forearm[0] > 0.1)
    assert.deepEqual(at(t, i, 8), at(raw, i, 8))
    assert.deepEqual(at(t, i, 0), at(raw, i, 0))
    const raised = rot(at(t, i, 0), forearm)
    assert.ok(dot(raised, rot(at(t, i, 0), unit([0.59, 0.66, 0.47]))) > 0.23)
  }
})
test('other takes and incomplete packs stay intact', () => {
  const t = motion('win_box'),
    punch = motion('jab')
  const player = new Player(bones, {}, {})
  assert.equal(shapeArms(player, t), t)
  assert.equal(shapeArms(player, punch), punch)
  assert.equal(shapeArms(new Player(bones.slice(0, 2), { idle_box: motion('idle_box') }, {}), t), t)
})
test('the finisher stays in the ring and travels almost a full turn, including through holds', () => {
  const foundry = { director: { calm: 1, cam: { aspect: 16 / 9 } }, stage: {} }
  assert.ok(canCircle(foundry, false))
  assert.ok(!canCircle(foundry, true))
  for (const place of ['shrine', 'night-market'] as const)
    assert.ok(!canCircle({ ...foundry, stage: { place } }, false))
  foundry.director.cam.aspect = 0.6
  assert.ok(!canCircle(foundry, false))
  foundry.director.cam.aspect = 2
  foundry.director.calm = 0
  assert.ok(!canCircle(foundry, false))
  let turn = 0,
    last = 0
  for (let i = 0; i <= 162; i++) {
    const {
      eye: [x, y, z],
      at,
    } = passes(1.2, i / 60, true)
    assert.ok(y > 0.5 && Math.abs(x - 1.2) + 0.75 < 4.9 && Math.abs(z) < 4)
    assert.equal(at[0], 1.2)
    const angle = Math.atan2(x - at[0], z) / RAD
    if (i) {
      const d = (angle - last + 360) % 360
      assert.ok(d > 0 && d < 2.4)
      turn += d
    }
    last = angle
  }
  assert.ok(Math.abs(turn - 324) < 0.01)
  assert.ok(passes(1.2, 1.3, false).eye[2] > 2)
})
export type Motion = ReturnType<typeof motion>
