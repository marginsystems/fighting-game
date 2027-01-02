import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import type { Vec3 } from '../src/math.ts'
import type { Take } from '../src/anim/mocap/types.ts'
import type { BoneTransform } from '../src/anim/bones.ts'
import type { RecordedMember } from '../src/fighter/cast.ts'
import { Player } from '../src/anim/mocap/player.ts'
import { Touch, soften } from '../src/cinema/touch.ts'
import { TakeTrack } from '../src/cinema/takes.ts'
import { staging } from '../src/cinema/furnace_grip.ts'
import { BEAT, heave, knockAt, rock } from '../src/cinema/furnace_beat.ts'
import { buildOf } from '../src/cinema/furnace_body.ts'
import { add, len, sub, qy } from '../src/math.ts'
import { recordedActor } from './recorded-actor.ts'

function skeleton(k: number): BoneTransform[] {
  const list: [string, string, Vec3][] = [
    ['Hips', '', [0, 1, 0]],
    ['Spine', 'Hips', [0, 1.1, 0]],
    ['Spine1', 'Spine', [0, 1.22, 0]],
    ['Spine2', 'Spine1', [0, 1.34, 0]],
    ['Neck', 'Spine2', [0, 1.5, 0]],
    ['Head', 'Neck', [0.02, 1.59, 0]],
    ['HeadTop_End', 'Head', [0.04, 1.79, 0]],
  ]
  for (const [s, z] of [
    ['Left', -1],
    ['Right', 1],
  ] as const)
    list.push(
      [s + 'Shoulder', 'Spine2', [0, 1.46, z * 0.06]],
      [s + 'Arm', s + 'Shoulder', [0, 1.45, z * 0.19]],
      [s + 'ForeArm', s + 'Arm', [0, 1.45, z * 0.46]],
      [s + 'Hand', s + 'ForeArm', [0, 1.45, z * 0.72]],
      [s + 'HandMiddle1', s + 'Hand', [0, 1.45, z * 0.82]],
      [s + 'UpLeg', 'Hips', [0, 0.95, z * 0.1]],
      [s + 'Leg', s + 'UpLeg', [0.04, 0.52, z * 0.1]],
      [s + 'Foot', s + 'Leg', [0, 0.1, z * 0.1]],
      [s + 'ToeBase', s + 'Foot', [0.13, 0.03, z * 0.1]],
    )
  return list.map(([name, up, p]) => ({
    name,
    up: list.findIndex((b) => b[0] === up),
    p: [p[0] * k, p[1] * k, p[2] * k],
    q: [0, 0, 0, 1],
  }))
}

function skin(k: number, deep: number): THREE.BufferGeometry {
  const parts: [Vec3, Vec3][] = [
    [
      [0.02, 1.25, 0],
      [deep, 0.24, 0.17],
    ],
    [
      [0.01, 1.52, 0],
      [0.06, 0.1, 0.06],
    ],
    [
      [0.05, 1.68, 0],
      [0.1, 0.11, 0.08],
    ],
  ]
  const at: number[] = [],
    index: number[] = []
  for (const [c, r] of parts) {
    const g = new THREE.SphereGeometry(1, 24, 16),
      P = g.attributes.position,
      o = at.length / 3
    for (let i = 0; i < P.count; i++)
      at.push((c[0] + P.getX(i) * r[0]) * k, (c[1] + P.getY(i) * r[1]) * k, (c[2] + P.getZ(i) * r[2]) * k)
    for (const i of g.index?.array ?? []) index.push(o + i)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  g.setIndex(index)
  return g
}

function fighter(who: string, k: number, deep?: number): RecordedMember {
  const bones = skeleton(k),
    n = 300,
    q = new Float32Array(n * bones.length * 4),
    p = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    p[i * 3 + 1] = 0.97 * k
    for (let b = 0; b < bones.length; b++) q[(i * bones.length + b) * 4 + 3] = 1
    q.set(qy(0.05 * Math.sin(i * 0.2)), i * bones.length * 4 + 4)
  }
  const take: Take = { name: 'still', n, q, p },
    takes = Object.fromEntries(['a_choke', 'v_strangle', 'jab'].map((name) => [name, { ...take, name }])),
    h = recordedActor(who, new Player(bones, takes, {}))
  if (deep) Object.assign(h.body, { under: { geometry: skin(k, deep) } })
  return h
}

function play(A: RecordedMember, B: RecordedMember) {
  const G = staging(A, B, [0.7, 0, -10], 1),
    a = new Touch(A, 0, 1, 1),
    b = new Touch(B, 0, 1, 1)
  A.anim.tracks.scene = new TakeTrack(A.anim, G.a)
  B.anim.tracks.scene = new TakeTrack(B.anim, G.b)
  const go = (t: number) => {
    for (const x of [a, b]) {
      const h = x === a ? A : B
      h.anim.play({ name: 'scene', t, key: 'test', blend: 0, df: 1 })
      x.rig.open?.()
    }
    G.fix(a, b, t)
    a.rig.close?.()
    b.rig.close?.()
  }
  return { G, a, b, go }
}
const low = (h: RecordedMember) => h.anim.feet.legs.map((l) => h.anim.feet.sole(l))
const throat = (b: Touch, h: RecordedMember): Vec3 => b.at('neck', buildOf(h).throat)

test('the lift starts at the grab without a jump, peaks at the top and settles a little', () => {
  assert.equal(heave(BEAT.grab), 0)
  let most = 0,
    step = 0
  for (let t = BEAT.grab; t < BEAT.pour; t++) {
    most = Math.max(most, heave(t))
    step = Math.max(step, Math.abs(heave(t + 1) - heave(t)))
  }
  assert.ok(most > 0.95 && most <= 1)
  assert.ok(heave(BEAT.pour) < most && heave(BEAT.pour) > 0.85)
  assert.ok(step < 0.08, `largest step ${step}`)
})

test('the knock draws back, lands exactly on its frame and comes to rest', () => {
  assert.ok(knockAt(BEAT.knock - 10).draw > 0.95)
  assert.equal(knockAt(BEAT.knock - 8).hit, 0)
  assert.equal(knockAt(BEAT.knock).hit, 1)
  const early = knockAt(BEAT.knock - 4).hit - knockAt(BEAT.knock - 5).hit,
    late = knockAt(BEAT.knock).hit - knockAt(BEAT.knock - 1).hit
  assert.ok(late > early * 2, 'the fist speeds up into the blow')
  assert.equal(knockAt(BEAT.roar).hit, 0)
  assert.ok(Math.abs(knockAt(BEAT.roar).back) < 0.05)
  assert.equal(rock(BEAT.knock), 0)
  assert.ok(rock(BEAT.knock + 5) > 0)
  assert.equal(rock(BEAT.burst), 0)
})

test('a limb eases into full stretch and never passes it', () => {
  assert.equal(soften(0.5, 1), 0.5)
  assert.ok(soften(1, 1) < 1 && soften(1, 1) > 0.96)
  assert.ok(soften(5, 1) <= 1)
})

test('throat, chest and face are read from the body itself', () => {
  const thin = buildOf(fighter('sable', 1, 0.11)),
    broad = buildOf(fighter('mako', 1, 0.18)),
    bare = buildOf(fighter('mako', 1))
  assert.ok(Math.abs(thin.throat[0] - 0.07) < 0.02, `throat at ${thin.throat[0]}`)
  assert.ok(Math.abs(thin.throat[1]) < 0.08)
  assert.ok(broad.girth > thin.girth + 0.05)
  assert.ok(Math.abs(thin.brow[0] - 0.15) < 0.02, `face at ${thin.brow[0]}`)
  assert.ok(bare.throat[0] > 0.04 && bare.girth > 0.1, 'a body without a surface still has a size')
})

for (const [ka, kb, deep] of [
  [1, 1, 0.13],
  [1.05, 0.9, 0.12],
  [0.97, 1.04, 0.17],
])
  test(`a lifter of ${ka} holds one of ${kb} by the throat, off the floor and clear of the chest`, () => {
    const A = fighter('mako', ka, 0.14),
      B = fighter('sable', kb, deep),
      { a, b, go } = play(A, B)
    go(BEAT.up)
    const feet = [a.at('footL'), a.at('footR')],
      stood = b.at('footL')
    go(BEAT.grab)
    assert.ok(len(sub(b.at('footL'), stood)) < 0.01, 'feet wait on the floor')
    let was = b.at('root')
    for (let t = BEAT.grab + 1; t < BEAT.pour; t++) {
      go(t)
      const now = b.at('root')
      assert.ok(len(sub(now, was)) < 0.04, `no jump at ${t}`)
      was = now
      assert.ok(len(sub(a.at('footL'), feet[0])) < 1e-3 && len(sub(a.at('footR'), feet[1])) < 1e-3)
      assert.ok(Math.min(...low(B)) > -0.005)
    }
    for (const t of [BEAT.top, 120, 180]) {
      go(t)
      const neck = throat(b, B),
        hand = a.at('middle1L'),
        wrist = a.at('handL'),
        chest = b.at('chest')
      assert.ok(len(sub(hand, neck)) < 0.12, `hand ${len(sub(hand, neck))} from the throat at ${t}`)
      assert.ok(Math.min(...low(B)) > 0.12, `feet ${Math.min(...low(B))} up at ${t}`)
      const ahead = t < BEAT.pour ? chest[0] - wrist[0] : wrist[2] - chest[2]
      assert.ok(ahead > deep * kb * 0.5, `wrist ${ahead} before the chest at ${t}`)
      assert.ok(len(sub(a.at('root'), b.at('root'))) > 0.35)
      if (t < 122)
        for (const s of 'LR') {
          const d = sub(wrist, a.at('foreL')),
            v = sub(b.at('middle1' + s), a.at('foreL')),
            u = Math.min(1, Math.max(0, (v[0] * d[0] + v[1] * d[1] + v[2] * d[2]) / len(d) ** 2)),
            off = len(sub(v, [d[0] * u, d[1] * u, d[2] * u]))
          assert.ok(off > 0.03 && off < 0.14, `hand ${s} is ${off} from the forearm`)
        }
    }
    go(150)
    assert.ok(Math.hypot(b.at('head')[0] - 0.7, b.at('head')[2] + 10) < 0.25, 'held under the stream')
  })

test('the casting stands on both soles and the knuckles meet its face', () => {
  const A = fighter('mako', 1, 0.14),
    B = fighter('sable', 0.95, 0.13),
    { a, b, go } = play(A, B),
    m = buildOf(B),
    head = B.anim.bones[b.index('head')].p
  go(BEAT.back + 5)
  for (const y of low(B)) assert.ok(Math.abs(y) < 0.005, `sole at ${y}`)
  const face = b.at('head', sub(add(m.neck, m.brow), head))
  go(BEAT.knock - 10)
  const drawn = len(sub(a.at('middle1L'), face))
  go(BEAT.knock)
  const met = len(sub(a.at('middle1L'), face))
  assert.ok(met < 0.05, `knuckles ${met} from the face`)
  assert.ok(a.at('middle1L')[0] < face[0], 'outside the face')
  assert.ok(drawn > 0.25)
  go(BEAT.roar - 1)
  assert.ok(len(sub(a.at('middle1L'), face)) > 0.2)
})
