import test from 'node:test'
import assert from 'node:assert/strict'
import { Player } from '../src/anim/mocap/player.ts'
import { choose } from '../src/anim/mocap/choose.ts'
import { SCORE } from '../src/anim/mocap/score.ts'
import { FIGHTERS } from '../src/sim/moves.ts'
import type { FighterState } from '../src/sim/types.ts'
import { low } from '../src/anim/mocap/low.ts'
import { smooth } from '../src/math.ts'
import { wayOf } from '../src/anim/mocap/way.ts'
import { mirrored, narrow } from '../src/anim/mocap/takes.ts'
import { TakeTrack, travel } from '../src/cinema/takes.ts'
import type { TakeKey } from '../src/cinema/takes.ts'
import { one, bones, take, body, danced, fixture, cue, joint, lastItem } from './take-fixtures.ts'
import type { JointSpec } from './take-fixtures.ts'

const STATES: FighterState[] = [
  'idle',
  'walk',
  'crouch',
  'squat',
  'jump',
  'land',
  'dash',
  'backdash',
  'attack',
  'guard',
  'hit',
  'float',
  'wall',
  'down',
  'rise',
  'daze',
  'held',
  'cinema',
]

for (const who of ['sable', 'mako'])
  test(`${who}: a pack with nothing but the stance goes through every state`, (t) => {
    const said: string[] = []
    t.mock.method(console, 'warn', (...a: unknown[]) => said.push(a.join(' ')))
    const idle = [SCORE[who].idle].flat()[0].take,
      player = new Player(bones, { [idle]: take(40) }, SCORE[who]),
      h = { who, anim: player, clock: 0, cycle: 0 }
    const f = fixture({
      who,
      d: FIGHTERS[who],
      count: 1,
      f: 3,
      pf: 2,
      x: 0,
      prevX: -0.02,
      y: 0,
      prevY: 0,
      vy: 1,
      vy0: 4,
      top: 1,
      face: 1,
      walkDir: 1,
      jumpX: 0,
      level: 'mid',
      heavy: 1,
      stunAll: 20,
      lag: 0,
      move: 'A',
    })
    for (const state of STATES)
      for (const dir of [1, -1]) {
        Object.assign(f, { state, walkDir: dir, jumpX: dir })
        f.count++
        const o = choose(h, f, 1, 1, f)
        player.play({ ...o, df: 1 })
        assert.ok(player.P.flat().every(Number.isFinite), state)
      }
    assert.ok(said.length > 5 && new Set(said).size === said.length, 'every missing take is named once')
    const s = new TakeTrack(player, [
      [
        0,
        {
          take: 'nobody_knows',
          keys: [
            [0, 0],
            [30, 15],
          ],
          at: [0, 0, 0],
        },
      ],
    ])
    assert.ok(s.at(12).go.every(Number.isFinite))
    assert.deepEqual(travel(player, 'nobody_knows', 0, 9), [0, 0])
  })

test('feet stand on the floor, and a kick stays as it was kicked', (t) => {
  t.mock.method(console, 'warn', () => {})
  const up = (i: number) => 1.4 * Math.max(0, 1 - Math.abs(i - 23) / 12),
    C = cue(SCORE.sable.C),
    player = new Player(
      body,
      { [cue(SCORE.sable.idle).take]: danced(40, 1.03), [C.take]: danced(60, 1.03, up) },
      SCORE.sable,
    ),
    h = { who: 'sable', anim: player, clock: 0, cycle: 0 },
    sole = () => player.feet.legs.map((l) => player.feet.sole(l))
  const f = fixture({
      who: 'sable',
      d: FIGHTERS.sable,
      count: 1,
      f: 0,
      pf: 0,
      x: 0,
      prevX: 0,
      y: 0,
      prevY: 0,
      vy: 0,
      vy0: 0,
      top: 0,
      face: 1,
      walkDir: 0,
      jumpX: 0,
      level: 'mid',
      heavy: 0,
      stunAll: 0,
      lag: 0,
      state: 'idle',
    }),
    step = () => {
      f.f++
      f.pf = f.f
      const o = choose(h, f, 1, 1, f)
      player.play({ ...o, df: 1 })
      return sole()
    }
  let now: number[] = []
  for (let i = 0; i < 40; i++) now = step()
  assert.ok(
    now.every((y) => Math.abs(y) < 0.004),
    `the stance hovers: ${now.join(',')}`,
  )
  Object.assign(f, { state: 'attack', move: 'C', id: 'C', f: 0 })
  f.count++
  let top = 0,
    old = now,
    jump = 0
  for (let i = 0; i < 40; i++) {
    now = step()
    top = Math.max(top, now[0])
    jump = Math.max(jump, Math.abs(now[1] - old[1]))
    old = now
    assert.ok(Math.min(...now) > -0.006, `a foot sinks ${now.join(',')}`)
    assert.ok(Math.abs(now[1]) < 0.015, `the standing foot leaves the floor at ${i}: ${now[1]}`)
  }
  assert.ok(top > 0.35, `the kick lost its height: ${top}`)
  assert.ok(jump < 0.008, `the standing foot jumps by ${jump}`)
})

test('in a scene that asks for it a standing foot keeps its place, a lifted one goes back to its take', () => {
  const drift = (n: number, way: number, lift: (i: number) => number = () => 0) => {
      const t = danced(n, 1 - 0.86 * (1 - Math.cos(0.5)))
      for (let i = 0; i < n; i++) {
        t.p[i * 3] = (way * i) / (n - 1)
        for (const s of ['Left', 'Right'])
          for (const [k, a] of [
            ['UpLeg', 0.5 + (s === 'Left' ? lift(i) : 0)],
            ['Leg', -1],
            ['Foot', 0.5],
          ] as const) {
            const j = (i * body.length + body.findIndex((b) => b.name === s + k)) * 4
            t.q[j + 2] = Math.sin(a / 2)
            t.q[j + 3] = Math.cos(a / 2)
          }
      }
      return t
    },
    up = (i: number) => 0.9 * smooth(24, 30, i)
  const played = (planted: boolean, more: Partial<TakeKey[1]> = {}) => {
    const m = new Player(body, { t: drift(40, 0.15), u: drift(40, 0.1, up) }, { idle: { take: 't', loop: true } }),
      track = new TakeTrack(
        m,
        [
          [
            0,
            {
              take: 't',
              keys: [
                [0, 0],
                [40, 20],
              ],
              at: [0, 0, 0],
              melt: 0,
            },
          ],
          [
            40,
            {
              take: 'u',
              keys: [
                [40, 0],
                [118, 39],
              ],
              at: [0.14, 0.03, 0],
              melt: 3,
              ...more,
            },
          ],
        ],
        null,
        planted,
      ),
      out = []
    m.tracks.scene = track
    for (let t = 0; t <= 118; t++) {
      m.play({ name: 'scene', t, key: 'scene1', blend: 0, df: 1 })
      out.push({
        hip: m.P[0].slice(),
        toes: ['LeftToeBase', 'RightToeBase'].map((n) => m.P[joint(m, n)].slice()),
        soles: m.feet.legs.map((l) => m.feet.sole(l)),
      })
    }
    return out
  }
  const free = played(false),
    kept = played(true),
    way = (list: ReturnType<typeof played>, s: number, a: number, b: number) =>
      Math.max(
        ...list
          .slice(a, b)
          .map((o) => Math.hypot(o.toes[s][0] - list[a].toes[s][0], o.toes[s][2] - list[a].toes[s][2])),
      )
  for (const s of [0, 1]) {
    assert.ok(way(free, s, 2, 80) > 0.13, 'without it the feet travel')
    assert.ok(way(kept, s, 2, 80) < 0.012, `foot ${s} travels ${way(kept, s, 2, 80).toFixed(3)}`)
  }
  kept.forEach((o, t) => {
    assert.ok(Math.hypot(...o.hip.map((v, i) => v - free[t].hip[i])) < 0.02, 'the hips stay with the take')
    assert.ok(Math.abs(o.soles[1]) < 0.012, `the sole leaves the floor at ${t}: ${o.soles[1]}`)
  })
  assert.ok(
    Math.hypot(...kept[118].toes[0].map((v, i) => v - free[118].toes[0][i])) < 0.01,
    'the lifted foot is where the take has it',
  )
  for (let t = 1; t < kept.length; t++)
    for (const s of [0, 1])
      assert.ok(
        Math.hypot(
          ...kept[t].toes[s].map((v, i) => v - kept[t - 1].toes[s][i] - free[t].toes[s][i] + free[t - 1].toes[s][i]),
        ) < 0.045,
        `a foot jumps at ${t}`,
      )
  const [cut, loose] = [true, false].map((planted) => played(planted, { at: [0.5, 0, 0], melt: 0 })[40].toes[1])
  assert.ok(Math.hypot(...cut.map((v, i) => v - loose[i])) < 0.002, 'at a cut nothing is held over')
})

test('the knee of an almost straight leg does not flip when the foot is set on the floor', () => {
  const n = 40,
    t = danced(n, 0.97),
    set = (i: number, name: string, a: number) => {
      const j = (i * body.length + body.findIndex((b) => b.name === name)) * 4
      t.q[j + 2] = Math.sin(a / 2)
      t.q[j + 3] = Math.cos(a / 2)
    }
  for (let i = 0; i < n; i++)
    for (const s of ['Left', 'Right']) {
      const a = 0.09 * Math.sin((i / 39) * Math.PI * 4)
      set(i, s + 'UpLeg', a)
      set(i, s + 'Leg', -2 * a)
      set(i, s + 'Foot', a)
    }
  const m = new Player(body, { t }, { idle: { take: 't', loop: true }, one: { take: 't' } }),
    knee = () => m.P[joint(m, 'LeftLeg')].slice(),
    at: number[][] = []
  let off = 0
  for (let k = 0; k <= 78; k += 0.25) {
    m.play({ name: 'one', t: k, key: 'one', blend: 0, df: 0.25 })
    at.push(knee())
    const l = m.feet.legs[0],
      was = m.P[l.foot].slice()
    m.feet.bend(l, 0)
    off = Math.max(off, Math.hypot(...m.P[l.foot].map((v, i) => v - was[i])))
  }
  assert.ok(off < 2e-4, `nothing was asked, and the ankle moves by ${off}`)
  for (let i = 1; i < at.length; i++)
    assert.ok(
      Math.hypot(...at[i].map((v, k) => v - at[i - 1][k])) < 0.02,
      `the knee jumps by ${Math.hypot(...at[i].map((v, k) => v - at[i - 1][k])).toFixed(3)} at ${i / 4}`,
    )
})

test('a take done deep in the knees keeps the knee of the leg that kicks where it was performed', () => {
  const n = 24,
    t = danced(n, 1),
    set = (i: number, name: string, a: number) => {
      const j = (i * body.length + body.findIndex((b) => b.name === name)) * 4
      t.q[j + 2] = Math.sin(a / 2)
      t.q[j + 3] = Math.cos(a / 2)
    }
  for (let i = 0; i < n; i++) {
    const u = smooth(2, 20, i)
    set(i, 'RightUpLeg', 1.5 * u)
    set(i, 'RightLeg', -0.9 * u)
    set(i, 'RightFoot', 1.4 * u)
  }
  const from = new Player(body, { t }, { idle: { take: 't', loop: true } }),
    deep = low(from, t, { top: 1.2 }),
    m = new Player(body, { t, deep }, { idle: { take: 't', loop: true }, a: { take: 't' }, b: { take: 'deep' } })
  const way = (name: string) => {
      const out = []
      for (let k = 0; k <= (n - 1) * 2; k++) {
        m.play({ name, t: k, key: name, blend: 0, df: 1 })
        out.push(['RightLeg', 'RightFoot', 'LeftLeg', 'Head'].map((b) => m.P[joint(m, b)].slice()))
      }
      return out
    },
    a = way('a'),
    b = way('b'),
    D = (x: number[], y: number[]) => Math.hypot(...x.map((v, i) => v - y[i]))
  assert.ok(b[0][3][1] < a[0][3][1] - 0.3, 'he is down in his knees')
  for (let k = 1; k < b.length; k++)
    assert.ok(D(b[k][0], b[k - 1][0]) < 0.09, `the knee swings by ${D(b[k][0], b[k - 1][0]).toFixed(2)} at ${k}`)
  assert.ok(
    lastItem(b)[0][0] > 0.2 && lastItem(b)[0][1] > 0.35,
    `the knee is not in front of him: ${lastItem(b)[0].join(',')}`,
  )
})

const walk = (n: number, way: number, high = 1) => {
  const t = danced(n, high)
  for (let i = 0; i < n; i++) t.p[i * 3] = (way * i) / (n - 1) + 0.02 * Math.sin((i / (n - 1)) * 2 * Math.PI)
  return t
}
test('a walk has no seam: the hips flow on where the recording starts again', () => {
  const t = walk(29, 0.9),
    m = new Player(body, { t }, { idle: { take: 't', loop: true }, walkF: { take: 't', loop: true, go: true } }),
    c = m.clips.walkF,
    q = new Float32Array(m.n * 4),
    hip = [0, 0, 0],
    x = []
  for (let f = 0; f < 60; f += 0.25) {
    m.read(c, f, q, hip)
    x.push(hip[0])
  }
  for (let i = 1; i < x.length; i++)
    assert.ok(
      Math.abs(x[i] - x[i - 1]) < 0.01,
      `the hips jump by ${Math.abs(x[i] - x[i - 1]).toFixed(3)} m at picture ${i / 4}`,
    )
})
test('smaller steps cover less ground and start from the same stance', () => {
  const t = walk(29, 0.9),
    s = narrow(t, 0.7)
  assert.ok(Math.abs(s.p[28 * 3] - s.p[0] - 0.63) < 1e-5)
  for (let i = 0; i < body.length * 4; i++) assert.ok(Math.abs(s.q[i] - t.q[i]) < 1e-6)
})
test('a take in the mirror: the right leg does what the left one did, and twice in the mirror it is the take again', () => {
  const t = danced(24, 1.02, (i) => 1.1 * Math.sin((i / 23) * Math.PI))
  for (let i = 0; i < 24; i++) {
    t.p[i * 3] = (0.2 * i) / 23
    t.p[i * 3 + 2] = (0.3 * i) / 23
  }
  const m = new Player(body, { t }, { idle: { take: 't', loop: true }, one: { take: 't' }, other: { take: 't~' } }),
    way = m.take('t~'),
    back = mirrored(m, way),
    at = (n: string) => m.P[joint(m, n)].slice()
  assert.equal(m.take('t~'), way)
  for (let i = 0; i < 24; i++) {
    assert.equal(way.p[i * 3], t.p[i * 3])
    assert.ok(Math.abs(way.p[i * 3 + 2] + t.p[i * 3 + 2]) < 1e-6)
  }
  for (let i = 0; i < t.q.length; i += 4)
    assert.ok(
      Math.abs(
        Math.abs(
          back.q[i] * t.q[i] + back.q[i + 1] * t.q[i + 1] + back.q[i + 2] * t.q[i + 2] + back.q[i + 3] * t.q[i + 3],
        ) - 1,
      ) < 1e-5,
      'not the same turn',
    )
  const seen = (name: string) => {
      m.cut()
      m.play({ name, t: 22, key: name, blend: 0 })
      return Object.fromEntries(['LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot', 'Head'].map((n) => [n, at(n)]))
    },
    a = seen('one'),
    b = seen('other')
  assert.ok(a.LeftFoot[1] > a.RightFoot[1] + 0.1, 'the left leg is not up')
  for (const [l, r] of [
    ['LeftLeg', 'RightLeg'],
    ['RightLeg', 'LeftLeg'],
    ['LeftFoot', 'RightFoot'],
    ['RightFoot', 'LeftFoot'],
    ['Head', 'Head'],
  ])
    assert.ok(
      Math.hypot(a[l][0] - b[r][0], a[l][1] - b[r][1], a[l][2] + b[r][2]) < 0.012,
      `${l} is not where ${r} is in the mirror: ${a[l].map((v) => v.toFixed(3)).join(',')} / ${b[r].map((v) => v.toFixed(3)).join(',')}`,
    )
})
test('the crouch: the head as low as asked, both feet where they stood', () => {
  const t = danced(12, 1),
    m = new Player(
      body,
      { t },
      {
        idle: { take: 't', loop: true },
        stand: { take: 't' },
        crouch: { take: 't', low: { top: 1.05, tilt: 20, bow: 10 } },
      },
    ),
    at = (n: string) => m.P[joint(m, n)].slice()
  m.play({ name: 'stand', t: 3, key: 'a', blend: 0 })
  const balls = ['LeftToeBase', 'RightToeBase'],
    feet = balls.map(at),
    high = at('Head')[1]
  m.cut()
  m.play({ name: 'crouch', t: 3, key: 'b', blend: 0 })
  assert.ok(Math.abs(at('Head')[1] - 1.05) < 0.03 && high > 1.5, `the head is at ${at('Head')[1].toFixed(2)}`)
  balls.forEach((n, i) => {
    const p = at(n)
    assert.ok(
      Math.hypot(p[0] - feet[i][0], p[2] - feet[i][2]) < 0.03,
      `${n} slid by ${Math.hypot(p[0] - feet[i][0], p[2] - feet[i][2]).toFixed(3)} m`,
    )
  })
  for (const s of ['Left', 'Right']) assert.ok(at(s + 'Leg')[0] > at(s + 'Foot')[0] - 0.02, 'the knees bend forward')
})
test('a blow that would pass over the head goes down, and the body comes up again afterwards', () => {
  const t = danced(12, 1),
    m = new Player(body, { t }, { idle: { take: 't', loop: true } }),
    head = () => m.P[joint(m, 'Head')][1]
  m.play({ name: 'idle', t: 0, key: 'a', blend: 0 })
  for (let i = 0; i < 30; i++) m.play({ name: 'idle', t: i, key: 'a' })
  const high = head()
  m.stoop(0.3, ['RightHand'], 8)
  for (let i = 0; i < 9; i++) m.play({ name: 'idle', t: i, key: 'a' })
  assert.ok(high - head() > 0.12, `only ${(high - head()).toFixed(2)} m lower`)
  const foot = m.P[joint(m, 'LeftFoot')][1]
  assert.ok(Math.abs(foot - body[joint(m, 'LeftFoot')].p[1]) < 0.03, `the foot is at ${foot.toFixed(2)}`)
  m.stoop(0)
  for (let i = 0; i < 60; i++) m.play({ name: 'idle', t: i, key: 'a' })
  assert.ok(Math.abs(high - head()) < 0.01)
})
test('a boot bends less than the bare foot that was recorded, and nothing else changes', () => {
  const t = danced(12, 1),
    toe = body.findIndex((b) => b.name === 'LeftToeBase'),
    bend = [0, 0, Math.sin(0.4), Math.cos(0.4)]
  for (let i = 0; i < 12; i++) t.q.set(bend, (i * body.length + toe) * 4)
  const p = new Player(
      body,
      { t },
      {
        idle: { take: 't', loop: true },
        bare: { take: 't' },
        boot: { take: 't', stiff: 1 },
        half: { take: 't', stiff: 0.5 },
      },
    ),
    turn = (id: string) => 2 * Math.acos(Math.min(1, Math.abs(p.clips[id].take.q[toe * 4 + 3])))
  assert.ok(Math.abs(turn('bare') - 0.8) < 0.01)
  assert.ok(turn('boot') < 0.01)
  assert.ok(Math.abs(turn('half') - 0.4) < 0.02)
  const a = p.clips.bare.take.q,
    b = p.clips.boot.take.q
  for (let i = 0; i < a.length; i++)
    if (Math.floor(i / 4) % body.length !== toe) assert.ok(Math.abs(a[i] - b[i]) < 1e-6)
})
test('a lunge there and back stays with the body, only what is left at the end is taken out', () => {
  const n = 41,
    p = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) p[i * 3] = 0.6 * Math.sin((i / 40) * Math.PI) + (0.2 * i) / 40
  const way = wayOf({ n, p }, { go: 'home', map: (t) => t, end: 40 }),
    hips = (f: number) => p[f * 3] - way.at(f)[0]
  assert.ok(Math.abs(hips(40) - hips(0)) < 0.03, `it ends ${(hips(40) - hips(0)).toFixed(3)} m beside where it began`)
  assert.ok(hips(20) - hips(0) > 0.5, `the lunge is only ${(hips(20) - hips(0)).toFixed(2)} m`)
})
test('the hand that strikes is closed, the other one stays as it was recorded', () => {
  const HANDS: JointSpec[] = [['Hips', -1, [0, 1, 0]]]
  for (const [s, z] of [
    ['Left', -0.2],
    ['Right', 0.2],
  ] as const) {
    const h = HANDS.length
    HANDS.push([s + 'Hand', 0, [0.4, 1.4, z]])
    for (const [f, y] of [
      ['Index', 0.03],
      ['Middle', 0.01],
      ['Ring', -0.01],
      ['Pinky', -0.03],
      ['Thumb', 0.05],
    ] as const)
      for (let k = 1; k < 5; k++)
        HANDS.push([
          s + 'Hand' + f + k,
          k === 1 ? h : HANDS.length - 1,
          [0.4 + (f === 'Thumb' ? 0.02 : 0.08) + k * 0.025, 1.4 + y, z],
        ])
  }
  const own = HANDS.map(([name, up, p]) => ({ name, up, p, q: one })),
    half = own.map(
      (b) =>
        ((/Hand(Index|Middle|Ring|Pinky)[123]$/.test(b.name) ? 55 : /Thumb[23]$/.test(b.name) ? 45 : 0) * Math.PI) /
        180,
    )
  const made = (n: number, k: number) => {
    const B = own.length,
      q = new Float32Array(n * B * 4),
      p = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      p[i * 3 + 1] = 1
      half.forEach((a, b) => {
        q[(i * B + b) * 4 + 2] = -Math.sin((a * k) / 2)
        q[(i * B + b) * 4 + 3] = Math.cos((a * k) / 2)
      })
    }
    return { name: 'hand', n, q, p }
  }
  const body = new Player(
    own,
    { stance: made(30, 0.2), jab: made(30, 1) },
    { idle: { take: 'stance', loop: true }, A: { take: 'jab', strikes: ['LeftHand', 'LeftForeArm'] } },
  )
  const bent = (name: string) => {
    const i = own.findIndex((b) => b.name === name),
      a = body.D[own[i].up],
      b = body.D[i],
      d = Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3])
    return (2 * Math.acos(Math.min(1, d)) * 180) / Math.PI
  }
  for (let i = 0; i < 30; i++) body.play({ name: 'idle', t: i, key: 'idle', df: 1 })
  const open = bent('LeftHandIndex2')
  assert.ok(open < 20, `open in the stance: ${open}`)
  for (let i = 0; i < 9; i++) body.play({ name: 'A', t: i, key: 'A', df: 1 })
  assert.ok(bent('LeftHandIndex2') > 98 && bent('LeftHandMiddle1') > 76, 'the fist is closed to the end when it lands')
  assert.ok(bent('RightHandIndex2') < 60, 'the other hand is left alone')
  assert.ok(body.P.flat().every(Number.isFinite))
  for (let i = 0; i < 30; i++) body.play({ name: 'idle', t: i, key: 'idle2', df: 1 })
  assert.ok(bent('LeftHandIndex2') < 20, 'and it opens again')
})

test('a planted sole stays loaded across a travelling loop in either direction', () => {
  for (const [dx, dz, firm] of [
    [0.01, 0, 1],
    [-0.01, 0, 1],
    [0, -0.01, 1],
    [0.01, 0.01, 0],
    [0, 0.03, 0],
  ]) {
    const t = danced(29, 1.03)
    for (let i = 0; i < t.n; i++) {
      t.p[i * 3] = dx * i
      t.p[i * 3 + 2] = dz * i
    }
    const m = new Player(body, { t }, { idle: { take: 't', loop: true } })
    for (const f of [-1, -0.25, 0, 1, 27.5, 28]) {
      const soles = m.feet.read(m.clips.idle, f, [])
      assert.deepEqual(soles.slice(2), [firm, firm])
    }
  }
})
