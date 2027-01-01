import type { Vec3 } from '../src/math.ts'
import { present } from './present.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { Weight, Jolt, effort, mark, strikes } from '../ranger/blow.ts'
import { FALLS, REACTIONS, fallOf } from '../ranger/reactions.ts'
import { Balls, Apart, gap, press } from '../src/anim/mocap/apart.ts'
import { Aim } from '../src/anim/mocap/aim.ts'
import { Match } from '../src/sim/match.ts'
import { IN } from '../src/sim/limits.ts'
import { FIGHTERS } from '../src/sim/moves.ts'
import { CLIPS } from '../src/anim/sable.ts'

const kit = FIGHTERS.ranger.moves,
  punches = Object.entries(kit).filter(([, d]) => d.hand && d.hits.length)
const JOINTS: Record<string, Vec3> = {
  Hips: [0, 0.95, 0],
  Spine1: [0, 1.16, 0],
  Neck: [0, 1.42, 0],
  Head: [0.02, 1.52, 0],
  HeadTop_End: [0.02, 1.7, 0],
}
for (const [s, z] of [
  ['Left', -1],
  ['Right', 1],
] as const)
  Object.assign(JOINTS, {
    [s + 'Shoulder']: [0, 1.38, 0.05 * z],
    [s + 'Arm']: [0, 1.38, 0.16 * z],
    [s + 'ForeArm']: [0.1, 1.16, 0.18 * z],
    [s + 'Hand']: [0.3, 1.36, 0.08 * z],
    [s + 'HandMiddle2']: [0.38, 1.4, 0.07 * z],
    [s + 'UpLeg']: [0, 0.92, 0.09 * z],
    [s + 'Leg']: [0.06, 0.5, 0.1 * z],
    [s + 'Foot']: [0, 0.09, 0.11 * z],
    [s + 'ToeBase']: [0.13, 0.03, 0.11 * z],
  })
const person = (change: Record<string, Vec3> = {}) => {
  const names = Object.keys(JOINTS)
  return new Balls({
    index: new Map(names.map((n, i) => [n, i])),
    P: names.map<Vec3>((n) => [...(change[n] || JOINTS[n])]),
  })
}

test('every punch is fully behind the fist at contact and gone before she is free', () => {
  assert.ok(punches.length >= 7)
  for (const [id, d] of punches) {
    const at = d.hits[0].from
    assert.ok(effort(d, 0).push === 0 && effort(d, 0).wind === 0, id)
    assert.ok(effort(d, at).push > 0.999 && effort(d, at).after === 0, `${id} has ${effort(d, at).push} behind it`)
    assert.ok(Math.max(...Array.from({ length: at }, (_, t) => effort(d, t).wind)) > 0.8, `${id} does not wind up`)
    assert.ok(effort(d, d.total).push < 0.01 && effort(d, d.total).after < 0.01, `${id} does not come back`)
    for (let t = 0; t < d.total; t++)
      assert.ok(Math.abs(effort(d, t + 1).push - effort(d, t).push) < 0.5, `${id} jumps at ${t}`)
  }
})

test('the body leans into a jab at contact, presses on in the freeze and rests afterwards', () => {
  const w = new Weight(),
    f = { state: 'attack', def: kit.A, count: 5 } as const,
    at = kit.A.hits[0].from
  for (let t = 0; t <= at; t++) w.step(f, t, 1, 0)
  const hit = { ...w.now }
  assert.ok(hit.yaw < -14 && hit.lean > 5 && hit.x > 0.05 && hit.L > 0.9)
  for (let i = 0; i < 6; i++) w.step(f, at, 0, 1 / 60)
  assert.ok(w.now.yaw < hit.yaw && w.now.lean > hit.lean)
  for (let t = at + 1; t <= kit.A.total; t++) w.step(f, t, 1, 0)
  for (let i = 0; i < 12; i++) w.step({ state: 'idle', count: 6 }, 0, 1, 0)
  for (const k of ['yaw', 'lean', 'x', 'y', 'L'] as const) assert.ok(Math.abs(w.now[k]) < 1e-3, k)
})

test('one punch runs into the next without throwing a hand', () => {
  for (const [one, two] of [
    ['A', 'B'],
    ['B', 'C'],
    ['AA', 'dC'],
    ['dA', 'B'],
  ]) {
    const w = new Weight()
    let last = { ...w.now }
    const go = (f: Parameters<Weight['step']>[0], to: number) => {
      for (let t = 0; t <= to; t++) {
        w.step(f, t, 1, 0)
        for (const k of ['ownL', 'ownR'] as const)
          assert.ok(Math.abs(w.now[k] - last[k]) < 0.45 && w.now[k] >= 0 && w.now[k] <= 1, `${one} ${two} ${k} at ${t}`)
        for (const k of ['sweepL', 'sweepR'] as const)
          assert.ok(Math.abs(w.now[k] - last[k]) < 14, `${one} ${two} ${k} at ${t}`)
        last = { ...w.now }
      }
    }
    go({ state: 'attack', def: kit[one], count: 1 }, kit[one].hits[0].from + 9)
    go({ state: 'attack', def: kit[two], count: 2 }, kit[two].hits[0].from)
    const side = w.now.ownL > w.now.ownR ? 'L' : 'R'
    assert.ok(w.now[`own${side}`] > 0.99 && w.now[side] > -1e-6, `${two} does not lead its own fist`)
  }
})

test('a fist ends on the head, a blocked one on the arms, a body blow on the belly', () => {
  for (const dir of [1, -1]) {
    const foe = person().put(0.8 * dir, -dir),
      f = (id: string) => ({ state: 'attack', def: kit[id], face: dir })
    const head = present(mark(foe, dir, f('A'), 1.5, 0, false)),
      far = Math.hypot(head[0] - foe.xyz[0], head[1] - foe.xyz[1], head[2] - foe.xyz[2])
    assert.ok(far < foe.xyz[3] + 0.005 && far > foe.xyz[3] - 0.03, `${far} from the middle of the head`)
    assert.ok((foe.xyz[0] - head[0]) * dir > 0, 'on the side she strikes from')
    const arms = present(mark(foe, dir, f('A'), 1.4, -0.07, true))
    assert.ok((head[0] - arms[0]) * dir > 0.15, 'the guard is in front of the face')
    const belly = mark(foe, dir, f('dA'), 1.1, 0, false)
    assert.ok(belly && Math.abs(belly[1] - 1.1) < 0.02 && (foe.xyz[0] - belly[0]) * dir > 0.05)
    const chin = present(mark(foe, dir, f('dC'), 1.45, 0, false))
    assert.ok(chin[1] < foe.xyz[1])
  }
  assert.deepEqual(strikes({ state: 'attack', def: kit.B }), ['RightHand', 'RightForeArm'])
  assert.deepEqual(strikes({ state: 'attack', def: kit.S }), ['LeftFoot', 'LeftLeg'])
  assert.deepEqual(strikes({ state: 'idle' }), [])
})

test('a blow throws her at once, a second one adds without end to nothing, and she comes to rest', () => {
  for (const how of ['high', 'up', 'mid', 'low', 'down', 'block']) {
    const one = new Jolt(),
      many = new Jolt()
    let far = 0,
      farther = 0
    one.hit(how, 1)
    for (let i = 0; i < 6; i++) one.step(1 / 60)
    assert.ok(Math.max(...Object.values(one.at).map(Math.abs)) > 0.02, how)
    one.clear()
    one.hit(how, 1)
    for (let i = 0; i < 90; i++) {
      one.step(1 / 60)
      far = Math.max(far, Math.abs(one.at.lean))
    }
    for (let n = 0; n < 12; n++) {
      many.hit(how, 1)
      for (let i = 0; i < 9; i++) {
        many.step(1 / 60)
        farther = Math.max(farther, Math.abs(many.at.lean))
      }
    }
    assert.ok(farther < far * 2.2 + 0.01, `${how}: ${farther} after twelve blows, ${far} after one`)
    for (let i = 0; i < 240; i++) many.step(1 / 60)
    assert.equal(many.alive, false)
  }
  const thrown = new Jolt(),
    belly = new Jolt()
  thrown.hit(undefined, 1)
  belly.hit('mid', 1)
  assert.deepEqual(thrown.v, belly.v, 'a throw says no height')
  const back = new Jolt()
  back.hit('high', 1, -1)
  for (let i = 0; i < 6; i++) back.step(1 / 60)
  assert.ok(back.at.lean > 0, 'struck from behind she goes forward')
})

test('she sinks on the way down and arrives where lying begins', () => {
  const lie = CLIPS.down.keys[0][1]
  assert.ok('root' in lie && 'tip' in lie)
  for (const [name, { keys }] of Object.entries(FALLS)) {
    const roots = keys.map(([, d]) => present(d.root)[1]),
      tips = keys.map(([, d]) => present(d.tip))
    for (let i = 1; i < keys.length; i++) assert.ok(roots[i] < roots[i - 1] && tips[i] < tips[i - 1], name)
    assert.ok(
      Math.abs(present(roots.at(-1)) - lie.root[1]) < 0.05 && Math.abs(present(tips.at(-1)) - lie.tip) < 8,
      name,
    )
    assert.equal(present(keys.at(-1))[0], 100)
  }
  assert.deepEqual(
    [{ kick: true, spun: true }, { spun: true }, { vy0: 3.8 }, { vy0: 6.75 }].map((f) =>
      fallOf({ kick: f.kick ?? false, spun: f.spun ?? false, vy0: f.vy0 ?? 0 }),
    ),
    ['floatDown', 'floatSpin', 'floatTrip', 'float'],
  )
  for (const name of ['hitHigh2', 'hitMid2'] as const)
    assert.deepEqual(
      present(REACTIONS[name].keys.at(-1))[1],
      present(REACTIONS.hitHigh.keys.at(-1))[1],
      'every reaction ends in her guard',
    )
})

test('a blow from too close makes its room before the contact', () => {
  for (const side of [0, 1]) {
    const m = new Match(side ? 'mako' : 'ranger', side ? 'ranger' : 'mako', { send() {} }, {})
    m.start()
    m.fight()
    const cast = [0, 1].map((i) => ({
      face: i ? -1 : 1,
      anim: { clips: {} },
      balls: person(),
      strikes: () => ['LeftHand', 'LeftForeArm'],
      ghost: () =>
        person({ LeftForeArm: [0.34, 1.44, -0.04], LeftHand: [0.56, 1.5, -0.01], LeftHandMiddle2: [0.62, 1.51, 0] }),
    }))
    const aim = new Aim(cast),
      apart = new Apart(),
      f = m.f[side],
      o = m.f[1 - side],
      at = kit.A.hits[0].from
    f.x = f.prevX = side ? 0.25 : -0.25
    o.x = o.prevX = -f.x
    let before = 0,
      most = 0
    for (let t = 0; t < 30 && !f.landed; t++) {
      m.step(side || t ? 0 : IN.A, !side || t ? 0 : IN.A)
      if (f.landed) break
      apart.solve(
        m.f.map((q) => q.x),
        m.f.map((q) => q.face),
        cast.map((h) => h.balls),
        [0.5, 0.5],
        1,
        9,
      )
      aim.update(m, apart, 1)
      const now = Math.abs(
        o.x + apart.off[1 - side] + apart.reach[1 - side] - f.x - apart.off[side] - apart.reach[side],
      )
      most = Math.max(most, Math.abs(apart.off[0]) + Math.abs(apart.off[1]) - before)
      before = Math.abs(apart.off[0]) + Math.abs(apart.off[1])
      void now
    }
    assert.ok(f.landed, 'the jab lands')
    assert.ok(f.f >= at)
    const place = [0, 1].map((i) => m.f[i].x + apart.off[i] + apart.reach[i]),
      g = cast[side].ghost().put(place[side], f.face),
      b = cast[1 - side].balls.put(place[1 - side], o.face)
    const left = gap(g, b, f.face, ['LeftHand', 'LeftForeArm']).gap
    assert.ok(left > -0.05, `${(left * 100).toFixed(1)} cm deep at contact`)
    assert.ok(most < 0.1, `${most} in one step`)
    assert.ok(press(g, b, f.face) < 0.08)
  }
})
