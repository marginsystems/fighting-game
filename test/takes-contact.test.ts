import test from 'node:test'
import assert from 'node:assert/strict'
import type { Hit, Move } from '../src/sim/types.ts'
import type { Fighter } from '../src/sim/fighter.ts'
import { Match } from '../src/sim/match.ts'
import { FIGHTERS } from '../src/sim/moves.ts'
import { createEvents } from '../src/events.ts'
import { Player } from '../src/anim/mocap/player.ts'
import { Aim } from '../src/anim/mocap/aim.ts'
import { Apart, Balls, BACK, LANE, nearest, split, reached } from '../src/anim/mocap/apart.ts'
import { bones, body, take, danced, fixture, lastItem } from './take-fixtures.ts'

type Sphere = [joint: string, x: number, y: number, radius: number, z?: number]
class Doll extends Balls {
  high = 0
  declare readonly positions: Sphere[]
  constructor(at: Sphere[]) {
    super({ index: new Map(), P: [] })
    this.positions = at
    this.list = at.map(([n]) => [0, 0, 0, 0.05, n])
    this.core = at.filter(([n]) => /Head|Spine|Hips/.test(n)).length
    this.xyz = new Float32Array(at.length * 4)
  }
  override put(x: number, face: number): this {
    this.positions.forEach(([, a, b, r, z = 0], k) => this.xyz.set([x + face * a, b + this.high, z, r], k * 4))
    return this
  }
}
const doll = (at: Sphere[]) => new Doll(at)

interface Strike {
  hits?: Pick<Hit, 'from' | 'to'>[]
  rise?: Move['rise']
  dive?: Move['dive']
  air?: boolean
  quakeAt?: number
}
interface DuelOptions {
  x?: [number, number]
  strikes: string[]
  each?: string[][]
  def?: Strike
  one?: Partial<Fighter>
  two?: Partial<Fighter>
}
function attacker(def: Strike, pose: Partial<Fighter>) {
  const { hits = [{ from: 6, to: 8 }], ...properties } = def
  const C: Move = {
    id: 'C',
    clip: 'C',
    hot: false,
    total: 30,
    shots: [],
    ...properties,
    hits: hits.map((h): Hit => ({
      level: 'mid',
      kind: 'solid',
      dmg: 0,
      stop: 0,
      stun: 0,
      guard: 0,
      push: 0,
      box: [0, 0, 2, 3],
      ...h,
    })),
  }
  const d = FIGHTERS.sable
  return fixture({ who: 'sable', d: { ...d, moves: { ...d.moves, C } }, state: 'attack', move: 'C', id: 'C', ...pose })
}

test('a blow that rises or dives is aimed along the way the body will really fly', () => {
  const aim = new Aim([]),
    f = (def: Strike, y = 0) => attacker(def, { f: 1, seen: 0, x: 0, y, face: 1 }),
    hits = [{ from: 9, to: 12 }]
  const rise = aim.path(f({ hits, rise: [4, 7, 1.5] }))
  assert.ok(Math.max(...rise.map((p) => p[1])) > 0.25, 'it never leaves the floor')
  assert.ok(lastItem(rise)[0] > 0.05, 'it does not go forward')
  const dive = aim.path(f({ hits, air: true, dive: [4, 6, -6] }, 1.5))
  assert.ok(
    lastItem(dive)[1] < 1.2 && lastItem(dive)[0] > 0.2,
    `the dive hangs in the air at ${lastItem(dive).join(',')}`,
  )
})

const deepest = (a: Balls, b: Balls) => {
  let most = 0
  for (let i = 0; i < a.xyz.length; i += 4)
    for (let j = 0; j < b.xyz.length; j += 4)
      most = Math.max(
        most,
        a.xyz[i + 3] + b.xyz[j + 3] - Math.hypot(...[0, 1, 2].map((k) => a.xyz[i + k] - b.xyz[j + k])),
      )
  return most
}

function duel(a: Balls, b: Balls, { x = [0, 0.6], strikes, each, def = {}, one = {}, two = {} }: DuelOptions) {
  const anim = () =>
    new Player(
      bones,
      { t: take(40) },
      {
        idle: { take: 't', loop: true },
        C: { take: 't', strikes, each },
      },
    )
  const aim = new Aim([
    { clip: 'C', face: 1, balls: a, anim: anim() },
    { clip: 'idle', face: -1, balls: b, anim: anim() },
  ])
  const m = new Match('sable', 'sable', createEvents())
  m.f[0] = attacker(def, { x: x[0], face: 1, f: 5, seen: 5, ...one })
  m.f[1] = fixture({ x: x[1], face: -1, f: 5, seen: 5, state: 'idle', ...two })
  aim.ghost = () => a
  return { aim, apart: new Apart(), m }
}

const leg: Sphere[] = [
  ['Hips', 0, 1, 0.15],
  ['RightLeg', 0.6, 1.3, 0.06],
  ['RightLeg', 0.72, 1.32, 0.06],
  ['RightLeg', 0.85, 1.35, 0.06],
  ['RightLeg', 0.97, 1.37, 0.06],
  ['RightFoot', 1.1, 1.4, 0.06],
]

test('from close by the spark sits where the limb ends up, not where it passes through', () => {
  const { aim, apart, m } = duel(
    doll(leg),
    doll([
      ['Hips', 0, 1, 0.16],
      ['Spine2', 0, 1.35, 0.16],
      ['LeftHand', 0.3, 1.4, 0.05],
    ]),
    { strikes: ['RightFoot', 'RightLeg'] },
  )
  aim.update(m, apart, 1)
  assert.ok(aim.at[0])
  const [x, y] = aim.at[0],
    end = 1.1 - 0.35 * 1.0
  assert.ok(Math.abs(y - 1.4) < 0.02 || Math.abs(y - 1.3) < 0.02, `the spark hangs at ${y.toFixed(2)} m`)
  assert.ok(x > end - 0.25, `the spark sits at ${x.toFixed(2)} m, the foot ends up near ${end.toFixed(2)} m`)
  assert.deepEqual(
    [
      split([0.35, 0.65], [-5, -4.9], 1, 4.9),
      split([0.35, 0.65], [4.7, 5], 1, 4.9),
      split([0.35, 0.65], [5, 4.7], -1, 4.9),
      split([0.35, 0.65], [0, 1], 1, 4.9),
    ],
    [
      [0, 1],
      [1, 0],
      [0, 1],
      [0.35, 0.65],
    ],
    'somebody is pushed through a wall',
  )
})

test('limbs that pass each other leave both bodies alone, and a leg in a belly is out again after a few pictures without a jump', () => {
  const run = (a: Balls, b: Balls, x: number[], n: number) => {
    const apart = new Apart()
    let most = 0
    for (let i = 0; i < n; i++) {
      const was = [...apart.off]
      apart.solve(x, [1, -1], [a, b], [0.5, 0.5], 1, 9)
      most = Math.max(most, ...apart.off.map((v, k) => Math.abs(v - was[k])))
    }
    a.put(x[0] + apart.off[0], 1)
    b.put(x[1] + apart.off[1], -1)
    return { off: apart.off, most, left: deepest(a, b) }
  }
  const hand = run(
    doll([
      ['Hips', 0, 1, 0.13],
      ['LeftHand', 0.6, 1, 0.04],
    ]),
    doll([
      ['Hips', 0, 1, 0.13],
      ['LeftFoot', 0.5, 1, 0.05],
    ]),
    [0, 1],
    20,
  )
  assert.deepEqual(hand.off, [0, 0], 'a hand is past a foot, they do not touch, and still the bodies are pushed')
  const belly = run(
    doll(leg),
    doll([
      ['Hips', 0, 1, 0.16],
      ['Spine2', 0, 1.35, 0.16],
    ]),
    [0, 0.8],
    14,
  )
  assert.ok(belly.off[1] - belly.off[0] > 0.3, `only ${(belly.off[1] - belly.off[0]).toFixed(2)} m apart`)
  assert.ok(belly.left < 0.02, `the leg is still ${belly.left.toFixed(3)} m inside`)
  assert.ok(belly.most < 0.07, `a jump of ${belly.most.toFixed(2)} m in one picture`)
})
test('a strike keeps its reach through hit stop, even as the target recoils out of range', () => {
  for (const side of [0, 1])
    for (const dir of [1, -1]) {
      const apart = new Apart(),
        other = 1 - side,
        pair = <T>(a: T, b: T) => (side ? [b, a] : [a, b])
      const balls = pair(
        doll(leg),
        doll([
          ['Hips', 0, 1, 0.16],
          ['Spine2', 0, 1.35, 0.16],
        ]),
      )
      apart.reach[side] = dir * 0.2
      apart.off[side] = -dir * 0.03
      const stop = (distance: number) =>
        apart.freeze(pair(0, dir * distance), pair(dir, -dir), balls, pair(true, false), [false, false], 4.9)
      const contact = stop(1.3)
      assert.ok(contact[other] * dir > 1.3 && contact[other] * dir <= 1.36)
      for (let i = 0; i < 8; i++) {
        const at = stop(1.5 + i * 0.02)
        assert.equal(at[side], contact[side])
        assert.equal(apart.reach[side], dir * 0.2)
        assert.equal(apart.off[side], -dir * 0.03)
        assert.ok(
          Math.abs(apart.off[other] - (contact[other] - dir * 1.3)) < 1e-9,
          'the target keeps the space made at contact',
        )
      }
    }
})
test('in the freeze after a blow the one who was hit gives way at once, a little in each picture, and the other one keeps still', () => {
  const freeze = (x: number[], share: number[], edge = 9) => {
    const a = doll(leg),
      b = doll([
        ['Hips', 0, 1, 0.16],
        ['Spine2', 0, 1.35, 0.16],
      ]),
      apart = new Apart(),
      at = [...x],
      steps = []
    for (let i = 0; i < 8; i++) {
      a.put(at[0], 1)
      b.put(at[1], -1)
      const way = apart.out(at, [a, b], share, edge)
      at[0] += way[0]
      at[1] += way[1]
      steps.push(way)
    }
    a.put(at[0], 1)
    b.put(at[1], -1)
    return { at, steps, off: apart.off, left: deepest(a, b) }
  }
  const { at, steps, off, left } = freeze([0, 1], [0, 1])
  assert.equal(at[0], 0, 'the one who strikes slides')
  assert.ok(at[1] > 1.05)
  assert.ok(left < 0.03, `the leg is still ${left.toFixed(3)} m inside`)
  assert.ok(Math.abs(off[1] - (at[1] - 1)) < 1e-9, 'it jumps back when the freeze is over')
  assert.ok(
    steps.every((w) => Math.abs(w[1]) <= 0.06 + 1e-9),
    'thrown away in one picture',
  )
  assert.deepEqual(steps.at(-1), [0, 0], 'it never comes to rest')
  const wall = freeze([3.9, 4.9], [0, 1], 4.9)
  assert.equal(wall.at[1], 4.9, 'pushed through the wall')
  assert.ok(wall.at[0] < 3.9, 'nobody gives way in front of the wall')
  assert.deepEqual(freeze([0, 3], [0, 1]).off, [0, 0], 'pushed without a touch')
})
test('the way to the target is made during the wind-up and given back slowly, and a slam on the floor does not slide', () => {
  const reach = (more: Partial<DuelOptions>) => {
    const { aim, apart, m } = duel(
        doll(leg),
        doll([
          ['Hips', 0, 1, 0.16],
          ['Spine2', 0, 1.35, 0.16],
        ]),
        { x: [0, 1.7], strikes: ['RightFoot', 'RightLeg'], ...more },
      ),
      f = m.f[0],
      seen: number[] = []
    f.f = f.seen = -4
    for (let i = 0; i < 10; i++) {
      apart.solve([0, 1.7], [1, -1], [doll(leg), doll([['Hips', 0, 1, 0.16]])], [0.5, 0.5], 1, 9)
      aim.update(m, apart, 1)
      f.f++
      seen.push(apart.reach[0])
    }
    return { seen, apart }
  }
  const { seen, apart } = reach({})
  assert.ok(Math.abs(lastItem(seen) - 0.38) < 0.05, `it glides ${lastItem(seen).toFixed(2)} m`)
  seen.forEach((v, i) =>
    assert.ok(
      v >= (seen[i - 1] ?? 0) - 1e-9 && v - (seen[i - 1] ?? 0) < 0.086,
      `pulled back or thrown at step ${i}: ${seen.map((v) => v.toFixed(2)).join(',')}`,
    ),
  )
  apart.going.fill(false)
  for (let i = 0, was = apart.reach[0]; i < 40; i++) {
    apart.fade(1)
    assert.ok(was - apart.reach[0] <= BACK + 1e-9 && apart.reach[0] >= 0)
    was = apart.reach[0]
  }
  assert.ok(apart.reach[0] < 0.01, 'it stays away')
  assert.equal(reach({ def: { quakeAt: 6 } }).seen.at(-1), 0, 'the slam slides over the floor')
})
test('a kick from one leg meets with the leg that kicks, not with the foot she stands on', () => {
  const kicker = doll([
      ['Hips', 0, 1, 0.14],
      ['RightFoot', 0.5, 0.05, 0.05],
      ['LeftFoot', 0.5, 1.4, 0.05],
    ]),
    foe = doll([
      ['Hips', 0, 1, 0.14],
      ['Spine2', 0, 1.35, 0.15],
      ['LeftFoot', 0.35, 0.05, 0.05],
    ]),
    both = ['RightFoot', 'LeftFoot']
  const where = (each?: string[][]) => {
    const { aim, apart, m } = duel(kicker, foe, { x: [0, 1.1], strikes: both, each })
    aim.update(m, apart, 1)
    assert.ok(aim.at[0])
    return aim.at[0][1]
  }
  assert.ok(where() < 0.2, 'the two feet on the floor are closer to each other')
  assert.ok(where([['LeftFoot']]) > 1.3)
})
test('a shock in the floor reaches the nearer foot first, from either side', () => {
  const foe = doll([
    ['Hips', 0, 1, 0.14],
    ['LeftFoot', 0.4, 0.06, 0.05, 0.1],
    ['RightFoot', -0.4, 0.05, 0.05, -0.2],
  ])
  const hit = (dir: number) => {
    const foot = reached(foe.put(2, -1), dir)
    assert.ok(foot)
    return foot
  }
  assert.deepEqual(
    hit(1).map((v) => +v.toFixed(2)),
    [1.6, 0.06, 0.1],
  )
  assert.deepEqual(
    hit(-1).map((v) => +v.toFixed(2)),
    [2.4, 0.05, -0.2],
  )
})
test('a run of blows looks ahead to the next one, and front feet on one line do not push the two through the hall', () => {
  const boxer = doll([
      ['Hips', 0, 1, 0.14],
      ['Spine2', 0, 1.35, 0.15],
      ['RightHand', 0.5, 1.4, 0.05],
      ['LeftFoot', 0.35, 0.05, 0.05],
    ]),
    foe = doll([
      ['Hips', 0, 1, 0.14],
      ['Spine2', 0, 1.35, 0.15],
      ['LeftFoot', 0.35, 0.05, 0.05],
    ]),
    hits = [
      { from: 1, to: 2 },
      { from: 8, to: 9 },
    ]
  const { aim, apart, m } = duel(boxer, foe, { x: [0, 1.2], strikes: ['RightHand'], def: { hits } })
  m.f[0].f = m.f[0].seen = 3
  aim.update(m, apart, 1)
  assert.ok(apart.reach[0] > 0.05, 'the first blow is over, and nobody goes to meet the second one')
  for (let i = 0; i < 90; i++) {
    apart.solve([0, 1.2], [1, -1], [boxer, foe], [0.35, 0.65], 1, 9)
    aim.update(m, apart, 1)
  }
  assert.ok(
    Math.abs(apart.reach[0]) < 0.6 && Math.max(...apart.off.map(Math.abs)) < 0.2,
    `reach ${apart.reach[0].toFixed(2)}, pushed ${apart.off.map((v) => v.toFixed(2)).join(',')}`,
  )
  assert.ok(LANE.sable * LANE.mako < 0, 'both keep to the same side')
})
test('in the air limb and body meet also up and down, and who falls reaches the floor', () => {
  const foot = doll([
      ['Hips', 0, 1.6, 0.15],
      ['RightFoot', 0.5, 1.2, 0.06],
    ]),
    foe = doll([
      ['Hips', 0, 0.8, 0.15],
      ['Spine2', 0, 0.8, 0.15],
    ]),
    { aim, apart, m } = duel(foot, foe, {
      x: [0, 0.6],
      strikes: ['RightFoot'],
      one: { y: 0.6, vy: 0 },
      two: { y: 0.5, state: 'float' },
    })
  for (const f of m.f) f.d = { ...f.d, gravity: 0 }
  const show = () => {
    foot.high = apart.high(0, 0.6)
    foot.put(apart.reach[0], 1)
    foot.high = 0
    foe.high = apart.high(1, 0.5)
    foe.put(0.6 + apart.reach[1], -1)
    const near = nearest(foot, foe, 1, ['RightFoot'])
    assert.ok(near)
    return Math.hypot(near[0], near[1])
  }
  const off = show()
  m.f[0].f = m.f[0].seen = -3
  for (let i = 0; i < 10; i++) {
    show()
    aim.update(m, apart, 1)
    m.f[0].f++
  }
  const left = show()
  assert.ok(off > 0.2 && left < 0.05, `${off.toFixed(2)} m between them before, ${left.toFixed(2)} m at contact`)
  assert.ok(apart.lift[1] > 0.1)
  apart.going.fill(false)
  apart.land = [Infinity, 3]
  for (const land of [3, 2, 1]) {
    apart.land[1] = land
    apart.fade(1)
  }
  assert.equal(apart.lift[1], 0, 'it hangs above the floor when it lands')
  assert.equal(apart.high(1, 0), 0)
})
test('a fighter aims with the own limbs, also after both have changed places', () => {
  const t = danced(12, 1),
    clips = { idle: { take: 't', loop: true }, C: { take: 't', strikes: ['LeftFoot'] } },
    cast = (['sable', 'mako'] as const).map((who) => {
      const anim = new Player(body, { t }, clips)
      anim.lane = LANE[who]
      return { who, anim, balls: new Balls(anim), face: 1 }
    }),
    aim = new Aim(cast),
    side = (i: number) => aim.ghost(i, 'C', 3).p.P[0][2]
  assert.deepEqual(
    [side(0), side(1)].map((v) => +v.toFixed(3)),
    [LANE.sable, LANE.mako],
  )
  cast.reverse()
  assert.deepEqual(
    [side(0), side(1)].map((v) => +v.toFixed(3)),
    [LANE.mako, LANE.sable],
    'the poses stayed with the side',
  )
})
test('when a super stops a get-up the standing fighter gives way', () => {
  for (const side of [0, 1]) {
    const pair = <T>(a: T, b: T) => (side ? [b, a] : [a, b])
    const balls = pair(
      doll(leg),
      doll([
        ['Hips', 0, 1, 0.16],
        ['Spine2', 0, 1.35, 0.16],
      ]),
    )
    const at = new Apart().freeze(pair(0, 1), pair(1, -1), balls, pair(true, false), pair(false, true), 4.9)
    assert.ok(at[side] < 0)
    assert.equal(at[1 - side], 1)
  }
})
