// @ts-nocheck
import test from 'node:test'
import assert from 'node:assert/strict'
import { Player } from '../src/anim/mocap/player.ts'
import { choose } from '../src/anim/mocap/choose.ts'
import { mirrored, narrow } from '../src/anim/mocap/takes.ts'
import { Aim } from '../src/anim/mocap/aim.ts'
import { Apart, BACK, LANE, nearest, split, reached } from '../src/anim/mocap/apart.ts'
import { wayOf } from '../src/anim/mocap/way.ts'
import { TakeTrack, travel } from '../src/cinema/takes.ts'
import { SCORE } from '../src/anim/mocap/score.ts'
import { HOME } from '../src/anim/mocap/home.ts'
import { FIGHTERS } from '../src/sim/moves.ts'
import { smooth } from '../src/math.ts'
import { low } from '../src/anim/mocap/low.ts'

const one = [0, 0, 0, 1],
  bones = [
    ['Hips', -1, [0, 1, 0]],
    ['Spine', 0, [0, 1.2, 0]],
    ['Head', 1, [0, 1.6, 0]],
    ['LeftFoot', 0, [0, 0.1, 0.1]],
    ['RightFoot', 0, [0, 0.1, -0.1]],
  ].map(([name, up, p]) => ({ name, up, p, q: one }))
const take = (n) => {
  const q = new Float32Array(n * bones.length * 4),
    p = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    p[i * 3 + 1] = 1
    for (let b = 0; b < bones.length; b++) q[(i * bones.length + b) * 4 + 3] = 1
  }
  return { n, q, p }
}
const STATES = [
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
    const said = []
    t.mock.method(console, 'warn', (...a) => said.push(a.join(' ')))
    const idle = [SCORE[who].idle].flat()[0].take,
      player = new Player(bones, { [idle]: take(40) }, SCORE[who]),
      h = { who, anim: player, clock: 0, cycle: 0 }
    const f = {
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
    }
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

const LEGS = [
  ['Hips', -1, [0, 1, 0]],
  ['Spine', 0, [0, 1.2, 0]],
  ['Head', 1, [0, 1.6, 0]],
]
for (const [s, z] of [
  ['Left', -0.1],
  ['Right', 0.1],
]) {
  const n = LEGS.length
  LEGS.push(
    [s + 'UpLeg', 0, [0, 0.95, z]],
    [s + 'Leg', n, [0.02, 0.52, z]],
    [s + 'Foot', n + 1, [0, 0.09, z]],
    [s + 'ToeBase', n + 2, [0.13, 0.02, z]],
  )
}
const body = LEGS.map(([name, up, p]) => ({ name, up, p, q: one })),
  thigh = body.findIndex((b) => b.name === 'LeftUpLeg')
const danced = (n, high, lift = () => 0) => {
  const q = new Float32Array(n * body.length * 4),
    p = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    p[i * 3 + 1] = high
    for (let b = 0; b < body.length; b++) {
      const a = b === thigh ? lift(i) / 2 : 0
      q[(i * body.length + b) * 4 + 2] = Math.sin(a)
      q[(i * body.length + b) * 4 + 3] = Math.cos(a)
    }
  }
  return { n, q, p }
}

test('feet stand on the floor, and a kick stays as it was kicked', (t) => {
  t.mock.method(console, 'warn', () => {})
  const up = (i) => 1.4 * Math.max(0, 1 - Math.abs(i - 23) / 12),
    C = SCORE.sable.C,
    player = new Player(
      body,
      { [SCORE.sable.idle.take]: danced(40, 1.03), [C.take]: danced(60, 1.03, up) },
      SCORE.sable,
    ),
    h = { who: 'sable', anim: player, clock: 0, cycle: 0 },
    sole = () => player.feet.legs.map((l) => player.feet.sole(l))
  const f = {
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
    },
    step = () => {
      f.f++
      f.pf = f.f
      const o = choose(h, f, 1, 1, f)
      player.play({ ...o, df: 1 })
      return sole()
    }
  let now
  for (let i = 0; i < 40; i++) now = step()
  assert.ok(
    now.every((y) => Math.abs(y) < 0.004),
    `the stance hovers: ${now}`,
  )
  Object.assign(f, { state: 'attack', move: 'C', id: 'C', def: FIGHTERS.sable.moves.C, f: 0 })
  f.count++
  let top = 0,
    old = now,
    jump = 0
  for (let i = 0; i < 40; i++) {
    now = step()
    top = Math.max(top, now[0])
    jump = Math.max(jump, Math.abs(now[1] - old[1]))
    old = now
    assert.ok(Math.min(...now) > -0.006, `a foot sinks ${now}`)
    assert.ok(Math.abs(now[1]) < 0.015, `the standing foot leaves the floor at ${i}: ${now[1]}`)
  }
  assert.ok(top > 0.35, `the kick lost its height: ${top}`)
  assert.ok(jump < 0.008, `the standing foot jumps by ${jump}`)
})

test('in a scene that asks for it a standing foot keeps its place, a lifted one goes back to its take', () => {
  const drift = (n, way, lift = () => 0) => {
      const t = danced(n, 1 - 0.86 * (1 - Math.cos(0.5)))
      for (let i = 0; i < n; i++) {
        t.p[i * 3] = (way * i) / (n - 1)
        for (const s of ['Left', 'Right'])
          for (const [k, a] of [
            ['UpLeg', 0.5 + (s === 'Left' ? lift(i) : 0)],
            ['Leg', -1],
            ['Foot', 0.5],
          ]) {
            const j = (i * body.length + body.findIndex((b) => b.name === s + k)) * 4
            t.q[j + 2] = Math.sin(a / 2)
            t.q[j + 3] = Math.cos(a / 2)
          }
      }
      return t
    },
    up = (i) => 0.9 * smooth(24, 30, i)
  const played = (planted, more = {}) => {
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
        toes: ['LeftToeBase', 'RightToeBase'].map((n) => m.P[m.index.get(n)].slice()),
        soles: m.feet.legs.map((l) => m.feet.sole(l)),
      })
    }
    return out
  }
  const free = played(false),
    kept = played(true),
    way = (list, s, a, b) =>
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
    set = (i, name, a) => {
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
    knee = () => m.P[m.index.get('LeftLeg')].slice(),
    at = []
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
    set = (i, name, a) => {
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
  const way = (name) => {
      const out = []
      for (let k = 0; k <= (n - 1) * 2; k++) {
        m.play({ name, t: k, key: name, blend: 0, df: 1 })
        out.push(['RightLeg', 'RightFoot', 'LeftLeg', 'Head'].map((b) => m.P[m.index.get(b)].slice()))
      }
      return out
    },
    a = way('a'),
    b = way('b'),
    D = (x, y) => Math.hypot(...x.map((v, i) => v - y[i]))
  assert.ok(b[0][3][1] < a[0][3][1] - 0.3, 'he is down in his knees')
  for (let k = 1; k < b.length; k++)
    assert.ok(D(b[k][0], b[k - 1][0]) < 0.09, `the knee swings by ${D(b[k][0], b[k - 1][0]).toFixed(2)} at ${k}`)
  assert.ok(b.at(-1)[0][0] > 0.2 && b.at(-1)[0][1] > 0.35, `the knee is not in front of him: ${b.at(-1)[0]}`)
})

const walk = (n, way, high = 1) => {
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
    at = (name, n) => m.P[m.index.get(n)].slice()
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
  const seen = (name) => {
      m.cut()
      m.play({ name, t: 22, key: name, blend: 0 })
      return Object.fromEntries(['LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot', 'Head'].map((n) => [n, at(name, n)]))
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
      `${l} is not where ${r} is in the mirror: ${a[l].map((v) => v.toFixed(3))} / ${b[r].map((v) => v.toFixed(3))}`,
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
    at = (n) => m.P[m.index.get(n)].slice()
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
    head = () => m.P[m.index.get('Head')][1]
  m.play({ name: 'idle', t: 0, key: 'a', blend: 0 })
  for (let i = 0; i < 30; i++) m.play({ name: 'idle', t: i, key: 'a' })
  const high = head()
  m.stoop(0.3, ['RightHand'], 8)
  for (let i = 0; i < 9; i++) m.play({ name: 'idle', t: i, key: 'a' })
  assert.ok(high - head() > 0.12, `only ${(high - head()).toFixed(2)} m lower`)
  const foot = m.P[m.index.get('LeftFoot')][1]
  assert.ok(Math.abs(foot - body[m.index.get('LeftFoot')].p[1]) < 0.03, `the foot is at ${foot.toFixed(2)}`)
  m.stoop(0)
  for (let i = 0; i < 60; i++) m.play({ name: 'idle', t: i, key: 'a' })
  assert.ok(Math.abs(high - head()) < 0.01)
})
test('a blow that rises or dives is aimed along the way the body will really fly', () => {
  const aim = new Aim([{ who: 'sable' }, { who: 'mako' }]),
    f = (def, y = 0) => ({
      who: 'sable',
      d: FIGHTERS.sable,
      state: 'attack',
      def,
      f: 1,
      seen: 0,
      x: 0,
      y,
      vx: 0,
      vy: 0,
      face: 1,
    }),
    hits = [{ from: 9, to: 12 }]
  const rise = aim.path(f({ hits, rise: [4, 7, 1.5] }))
  assert.ok(Math.max(...rise.map((p) => p[1])) > 0.25, 'it never leaves the floor')
  assert.ok(rise.at(-1)[0] > 0.05, 'it does not go forward')
  const dive = aim.path(f({ hits, air: true, dive: [4, 6, -6] }, 1.5))
  assert.ok(dive.at(-1)[1] < 1.2 && dive.at(-1)[0] > 0.2, `the dive hangs in the air at ${dive.at(-1)}`)
})

const doll = (at) => ({
  list: at.map(([n]) => [0, 0, 0, 0.05, n]),
  core: at.filter(([n]) => /Head|Spine|Hips/.test(n)).length,
  xyz: new Float32Array(at.length * 4),
  high: 0,
  put(x, face) {
    at.forEach(([, a, b, r, z = 0], k) => this.xyz.set([x + face * a, b + this.high, z, r], k * 4))
    return this
  },
})
const deepest = (a, b) => {
  let most = 0
  for (let i = 0; i < a.xyz.length; i += 4)
    for (let j = 0; j < b.xyz.length; j += 4)
      most = Math.max(
        most,
        a.xyz[i + 3] + b.xyz[j + 3] - Math.hypot(...[0, 1, 2].map((k) => a.xyz[i + k] - b.xyz[j + k])),
      )
  return most
}
const man = (x, face, more) => ({
  x,
  y: 0,
  vx: 0,
  vy: 0,
  face,
  f: 5,
  seen: 5,
  hitDone: 0,
  juggle: 0,
  d: FIGHTERS.sable,
  ...more,
})
function duel(a, b, { x = [0, 0.6], strikes, each, def = {}, one = {}, two = {} }) {
  const cast = [
      { who: 'sable', clip: 'C', face: 1, balls: a, anim: { clips: { C: { strikes, each } }, stoop() {} } },
      { who: 'mako', clip: 'idle', face: -1, balls: b, anim: { clips: {}, stoop() {} } },
    ],
    aim = new Aim(cast),
    apart = new Apart()
  aim.ghost = () => a
  return {
    aim,
    apart,
    m: {
      f: [
        man(x[0], 1, {
          state: 'attack',
          move: 'C',
          def: { hits: [{ from: 6, to: 8, box: [0, 1, 1, 0.5], level: 'mid' }], ...def },
          ...one,
        }),
        man(x[1], -1, { state: 'idle', ...two }),
      ],
      hurtBox: (f) => [f.x - 0.2, 0, f.x + 0.2, 3],
      blowBox: (f) => [f.x, 0, f.x + 2, 3],
    },
  }
}
const leg = [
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
  const run = (a, b, x, n) => {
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
        pair = (a, b) => (side ? [b, a] : [a, b])
      const balls = pair(
        doll(leg),
        doll([
          ['Hips', 0, 1, 0.16],
          ['Spine2', 0, 1.35, 0.16],
        ]),
      )
      apart.reach[side] = dir * 0.2
      apart.off[side] = -dir * 0.03
      const stop = (distance) =>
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
  const freeze = (x, share, edge = 9) => {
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
  const reach = (more) => {
    const { aim, apart, m } = duel(
        doll(leg),
        doll([
          ['Hips', 0, 1, 0.16],
          ['Spine2', 0, 1.35, 0.16],
        ]),
        { x: [0, 1.7], strikes: ['RightFoot', 'RightLeg'], ...more },
      ),
      f = m.f[0],
      seen = []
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
  assert.ok(Math.abs(seen.at(-1) - 0.38) < 0.05, `it glides ${seen.at(-1).toFixed(2)} m`)
  seen.forEach((v, i) =>
    assert.ok(
      v >= (seen[i - 1] ?? 0) - 1e-9 && v - (seen[i - 1] ?? 0) < 0.086,
      `pulled back or thrown at step ${i}: ${seen.map((v) => v.toFixed(2))}`,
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
  const where = (each) => {
    const { aim, apart, m } = duel(kicker, foe, { x: [0, 1.1], strikes: both, each })
    aim.update(m, apart, 1)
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
  assert.deepEqual(
    reached(foe.put(2, -1), 1).map((v) => +v.toFixed(2)),
    [1.6, 0.06, 0.1],
  )
  assert.deepEqual(
    reached(foe.put(2, -1), -1).map((v) => +v.toFixed(2)),
    [2.4, 0.05, -0.2],
  )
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
    turn = (id) => 2 * Math.acos(Math.min(1, Math.abs(p.clips[id].take.q[toe * 4 + 3])))
  assert.ok(Math.abs(turn('bare') - 0.8) < 0.01)
  assert.ok(turn('boot') < 0.01)
  assert.ok(Math.abs(turn('half') - 0.4) < 0.02)
  const a = p.clips.bare.take.q,
    b = p.clips.boot.take.q
  for (let i = 0; i < a.length; i++)
    if (Math.floor(i / 4) % body.length !== toe) assert.ok(Math.abs(a[i] - b[i]) < 1e-6)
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
    `reach ${apart.reach[0].toFixed(2)}, pushed ${apart.off.map((v) => v.toFixed(2))}`,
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
  m.f[0].d = m.f[1].d = { ...FIGHTERS.sable, gravity: 0 }
  const show = () => {
    foot.high = apart.high(0, 0.6)
    foot.put(apart.reach[0], 1)
    foot.high = 0
    foe.high = apart.high(1, 0.5)
    foe.put(0.6 + apart.reach[1], -1)
    return nearest(foot, foe, 1, ['RightFoot'])
  }
  const off = Math.hypot(...show().slice(0, 2))
  m.f[0].f = m.f[0].seen = -3
  for (let i = 0; i < 10; i++) {
    show()
    aim.update(m, apart, 1)
    m.f[0].f++
  }
  const left = Math.hypot(...show().slice(0, 2))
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
    cast = ['sable', 'mako'].map((who) => {
      const anim = new Player(body, { t }, clips)
      anim.lane = LANE[who]
      return { who, anim }
    }),
    aim = new Aim(cast),
    side = (i) => aim.ghost(i, 'C', 3).p.P[0][2]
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
test('a lunge there and back stays with the body, only what is left at the end is taken out', () => {
  const n = 41,
    p = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) p[i * 3] = 0.6 * Math.sin((i / 40) * Math.PI) + (0.2 * i) / 40
  const way = wayOf({ n, p }, { go: 'home', map: (t) => t, end: 40 }),
    hips = (f) => p[f * 3] - way.at(f)[0]
  assert.ok(Math.abs(hips(40) - hips(0)) < 0.03, `it ends ${(hips(40) - hips(0)).toFixed(3)} m beside where it began`)
  assert.ok(hips(20) - hips(0) > 0.5, `the lunge is only ${(hips(20) - hips(0)).toFixed(2)} m`)
})
test('a body that bounces off the floor stays lying, the next blow lets it fly again', (t) => {
  t.mock.method(console, 'warn', () => {})
  const idle = [SCORE.mako.idle].flat()[0].take,
    h = { who: 'mako', anim: new Player(bones, { [idle]: take(40) }, SCORE.mako), clock: 0, cycle: 0 },
    f = {
      who: 'mako',
      d: FIGHTERS.mako,
      count: 4,
      f: 20,
      pf: 19,
      x: 0,
      prevX: 0,
      y: 0.2,
      prevY: 0.2,
      vx: 0,
      vy: -8,
      vy0: 6,
      top: 1.2,
      face: 1,
      lag: 0,
      state: 'float',
      level: 'low',
      kick: false,
    }
  const at = (more) => {
      Object.assign(f, more)
      f.prevY = f.y
      f.f++
      return choose(h, f, 1, 1, f).t
    },
    seen = [at({ y: 0.1 }), at({ y: 0.02 })]
  assert.ok(seen[1] > 95)
  Object.assign(f, { bounced: true, vy0: 3, top: 0.3 })
  for (const [vy, y] of [
    [3, 0.01],
    [2, 0.12],
    [1, 0.22],
    [0, 0.3],
    [-1, 0.25],
    [-2, 0.14],
    [-3, 0.02],
  ])
    seen.push(at({ vy, y }))
  seen.forEach(
    (v, i) =>
      i &&
      assert.ok(v > 85 && Math.abs(v - seen[i - 1]) < 12, `it sits up on the way: ${seen.map((v) => v.toFixed(0))}`),
  )
  f.count++
  assert.ok(at({ vy: 5, vy0: 6, y: 0.3, f: 1 }) < 80, 'the next blow finds it frozen')
})

function flight(who, up, take) {
  const player = new Player(
      body,
      { [[SCORE[who].idle].flat()[0].take]: take, [SCORE[who].float.take]: take, [SCORE[who].floatTrip.take]: take },
      SCORE[who],
    ),
    d = FIGHTERS[who],
    g = d.gravity * 0.92,
    h = { who, anim: player, clock: 0, cycle: 0 }
  const f = {
      who,
      d,
      count: 1,
      f: 0,
      pf: 0,
      x: 0,
      prevX: 0,
      y: 0,
      prevY: 0,
      vx: 0,
      vy: up,
      vy0: up,
      top: 0,
      face: 1,
      lag: 0,
      juggle: 0,
      state: 'float',
      level: 'mid',
      kick: false,
    },
    out = []
  player.play({ name: 'idle', t: 0, key: 'idle', df: 1 })
  const stood = player.P[0][1]
  for (let i = 0; i < 200; i++) {
    f.prevY = f.y
    f.vy -= g / 60
    f.y += f.vy / 60
    f.top = Math.max(f.top, f.y)
    f.pf = f.f++
    if (f.y <= 0) break
    const o = choose(h, f, 1, 1, f)
    player.play({ ...o, df: 1 })
    out.push({ o, y: f.y, hips: player.P[0][1], low: Math.min(...player.P.map((q) => q[1])) })
  }
  return { out, stood }
}

test('a body thrown into the air runs through its fall by time, and its hips come down like a thing that falls', (t) => {
  t.mock.method(console, 'warn', () => {})
  for (const who of ['sable', 'mako', 'vesper', 'flint', 'wren', 'bram'])
    for (const up of [2.4, 5, 7]) {
      const { out, stood } = flight(who, up, danced(80, 1)),
        steps = out.slice(1).map((q, i) => q.o.t - out[i].o.t),
        down = steps.slice(Math.ceil(steps.length * 0.55))
      assert.ok(
        Math.min(...steps) >= 0 && Math.max(...down) < 2.2 * Math.min(...down),
        `${who} ${up}: the way down stands still and then races: ${down.map((v) => v.toFixed(1))}`,
      )
      assert.ok(
        out.at(-1).o.t > 90 && out.at(-1).o.fell > 0.9 && out[0].o.fell < 0.15,
        `${who} ${up}: ends at ${out.at(-1).o.t.toFixed(0)}`,
      )
      assert.ok(Math.abs(out[0].hips - stood) < 0.2, `${who} ${up}: the hips leave from where they are`)
      assert.ok(
        out.every((q) => q.low > -0.02),
        `${who} ${up}: sinks into the floor`,
      )
      const speed = out.slice(1).map((q, i) => q.hips - out[i].hips)
      for (let i = 1; i < speed.length; i++)
        assert.ok(
          Math.abs(speed[i] - speed[i - 1]) < 0.05,
          `${who} ${up}: a jerk of ${(speed[i] - speed[i - 1]).toFixed(3)} m in step ${i}`,
        )
    }
})

test('swept off the feet, the body falls and lies down in one recording', (t) => {
  t.mock.method(console, 'warn', () => {})
  for (const who of ['sable', 'mako', 'vesper', 'flint', 'wren', 'bram']) {
    const C = SCORE[who]
    assert.equal(C.floatTrip.take, C.downTrip.take)
    assert.equal(C.floatTrip.keys.at(-1)[1], C.downTrip.keys[0][1], who)
  }
  const player = new Player(bones, { [[SCORE.mako.idle].flat()[0].take]: take(40) }, SCORE.mako),
    f = {
      who: 'mako',
      d: FIGHTERS.mako,
      count: 1,
      f: 3,
      pf: 2,
      x: 0,
      prevX: 0,
      y: 0,
      prevY: 0,
      vx: 0,
      vy: 0,
      vy0: 2,
      top: 0.2,
      face: 1,
      lag: 0,
      juggle: 0,
      state: 'down',
      level: 'low',
    }
  assert.equal(
    choose({ who: 'mako', anim: player, clock: 0, cycle: 0, fell: 'floatTrip' }, f, 1, 1, f).name,
    'downTrip',
  )
  assert.equal(choose({ who: 'mako', anim: player, clock: 0, cycle: 0, fell: 'float' }, f, 1, 1, f).name, 'down')
})

test('the hand that strikes is closed, the other one stays as it was recorded', () => {
  const HANDS = [['Hips', -1, [0, 1, 0]]]
  for (const [s, z] of [
    ['Left', -0.2],
    ['Right', 0.2],
  ]) {
    const h = HANDS.length
    HANDS.push([s + 'Hand', 0, [0.4, 1.4, z]])
    for (const [f, y] of [
      ['Index', 0.03],
      ['Middle', 0.01],
      ['Ring', -0.01],
      ['Pinky', -0.03],
      ['Thumb', 0.05],
    ])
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
  const made = (n, k) => {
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
    return { n, q, p }
  }
  const body = new Player(
    own,
    { stance: made(30, 0.2), jab: made(30, 1) },
    { idle: { take: 'stance', loop: true }, A: { take: 'jab', strikes: ['LeftHand', 'LeftForeArm'] } },
  )
  const bent = (name) => {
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

test('out of a scene the winner stands, only a jump ends in a landing', (t) => {
  t.mock.method(console, 'warn', () => {})
  const idle = [SCORE.mako.idle].flat()[0].take,
    player = new Player(bones, { [idle]: take(40) }, SCORE.mako),
    f = {
      who: 'mako',
      d: FIGHTERS.mako,
      count: 1,
      f: 3,
      pf: 2,
      x: 0,
      prevX: 0,
      y: 0,
      prevY: 0,
      vx: 0,
      vy: 0,
      vy0: 4,
      top: 1,
      face: 1,
      lag: 6,
    }
  const next = (h, ...states) => {
      let o
      for (const state of states) {
        f.state = state
        f.count++
        o = choose(h, f, 1, 1, f)
      }
      return o.name
    },
    one = () => ({ who: 'mako', anim: player, clock: 0, cycle: 0 })
  assert.equal(next(one(), 'cinema', 'land'), 'idle')
  assert.equal(next(one(), 'jump', 'land'), 'land')
  assert.equal(next(one(), 'cinema', 'land', 'idle', 'jump', 'land'), 'land')
})

test('the knees go on giving after the rules let go of a landing, and a kick in the air is over before the floor comes', (t) => {
  t.mock.method(console, 'warn', () => {})
  const idle = [SCORE.sable.idle].flat()[0].take,
    player = new Player(bones, { [idle]: take(40), jump_place: take(60) }, SCORE.sable),
    h = { who: 'sable', anim: player, clock: 0, cycle: 0 },
    f = {
      who: 'sable',
      d: FIGHTERS.sable,
      count: 1,
      x: 0,
      prevX: 0,
      y: 0,
      prevY: 0,
      vx: 0,
      vy: 0,
      vy0: 4,
      top: 1,
      face: 1,
      lag: 3,
    }
  const at = (state, n, more = {}) => {
      if (f.state !== state) f.count++
      Object.assign(f, { state, pf: n - 1, f: n }, more)
      return choose(h, f, 1, 1, f)
    },
    end = player.clips.land.end
  at('jump', 30)
  let last = -1
  for (let n = 1; n <= 3; n++) {
    const o = at('land', n)
    assert.equal(o.name, 'land')
    assert.ok(o.t > last || n === 1)
    last = o.t
  }
  for (let n = 1; last < end - 1; n++) {
    const o = at('idle', n)
    assert.equal(o.name, 'land', `idle ${n}`)
    assert.ok(Math.abs(o.t - last - 1) < 1e-6)
    last = o.t
  }
  assert.equal(at('idle', 30).name, 'idle')
  const down = { y: 0, prevY: 0 },
    up = (state) => at(state, 30, { y: 0.3, prevY: 0.4, vy: -4, def: FIGHTERS.sable.moves.jA, move: 'jA' })
  for (const state of ['jump', 'attack']) {
    up(state)
    assert.equal(at('idle', 2, down).name, 'land', 'the landing fell between two pictures')
    up(state)
    assert.equal(at('idle', 5, down).name, 'land')
  }
  up('jump')
  assert.equal(at('idle', 2, { ...down, hard: true }).name, 'landHard')
  f.hard = false
  up('jump')
  at('idle', 2, down)
  assert.equal(at('idle', 30).name, 'idle')
  const def = FIGHTERS.sable.moves.jA,
    done = def.hits.at(-1).to + 2,
    air = { def, move: 'jA', vy: -4 }
  at('jump', 5, { y: 0.9, prevY: 0.9 })
  assert.equal(at('attack', done, { ...air, y: 1.2, prevY: 1.2 }).name, 'jA')
  const o = at('attack', done + 1, { ...air, y: 0.2, prevY: 0.2 })
  assert.equal(o.name, 'reach')
  assert.ok(o.t > 0 && o.t < 9)
})

test('who lies on the belly gets up from the belly, if the pack has that take', (t) => {
  t.mock.method(console, 'warn', () => {})
  const idle = [SCORE.sable.idle].flat()[0].take,
    f = {
      who: 'sable',
      d: FIGHTERS.sable,
      count: 1,
      x: 0,
      prevX: 0,
      y: 0,
      prevY: 0,
      vx: 0,
      vy: 0,
      face: 1,
      pf: 15,
      f: 16,
      state: 'rise',
    }
  const next = (fell, more) =>
      choose(
        { who: 'sable', anim: new Player(bones, { [idle]: take(40), ...more }, SCORE.sable), clock: 0, cycle: 0, fell },
        f,
        1,
        1,
        f,
      ).name,
    front = { up_stomach: take(259) }
  assert.equal(next('floatSpin', front), 'riseFront')
  assert.equal(next('float', front), 'rise')
  assert.equal(next('floatSpin', {}), 'rise')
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

test('after a throw a body gets up from the side it lies on: head to the other one rolls over the belly, feet to the other one jumps up from the back', (t) => {
  t.mock.method(console, 'warn', () => {})
  const idle = [SCORE.sable.idle].flat()[0].take,
    player = new Player(bones, { [idle]: take(40), up_stomach: take(259) }, SCORE.sable)
  const rise = (face, head, was = 'cinema') => {
    const f = {
        who: 'sable',
        d: FIGHTERS.sable,
        count: 1,
        f: 1,
        pf: 0,
        x: 0,
        prevX: 0,
        y: 0,
        prevY: 0,
        vx: 0,
        vy: 0,
        face,
        state: 'down',
      },
      h = {
        who: 'sable',
        anim: player,
        clock: 0,
        cycle: 0,
        was,
        body: { where: (b) => [b === 'head' ? head : 0, 0.2, 0] },
      }
    choose(h, f, 1, 1, f)
    Object.assign(f, { state: 'rise', count: 2 })
    return Array.from({ length: 32 }, (_, i) => {
      Object.assign(f, { pf: i, f: i + 1 })
      return choose(h, f, 1, 1, f)
    })
  }
  for (const face of [1, -1]) {
    const roll = rise(face, 0.5 * face),
      end = player.clips.riseFront.end
    assert.ok(roll.every((o) => o.name === 'riseFront'))
    assert.ok(roll[0].blend > 10, 'the roll takes its time')
    assert.equal(roll[5].t, 0, 'first over the shoulder, then up')
    assert.ok(roll[31].t > end * 0.93)
    assert.ok(roll.every((o, i) => !i || (o.t >= roll[i - 1].t && o.t - roll[i - 1].t < 1.5)))
    assert.equal(rise(face, 0.02)[0].name, 'riseFront')
    assert.equal(rise(face, -0.5 * face)[0].name, 'rise')
    assert.equal(rise(face, 0.5 * face, 'float')[0].name, 'rise', 'only after a scene')
  }
})

test('a body that flies into the wall comes upright there, and its hips stay where they hit', (t) => {
  t.mock.method(console, 'warn', () => {})
  const idle = [SCORE.mako.idle].flat()[0].take,
    player = new Player(bones, { [idle]: take(40) }, SCORE.mako)
  const at = (before, y) => {
    const h = { who: 'mako', anim: player, clock: 0, cycle: 0 },
      f = {
        who: 'mako',
        d: FIGHTERS.mako,
        count: 1,
        f: 4,
        pf: 3,
        x: 0,
        prevX: 0,
        y,
        prevY: y,
        vx: 0,
        vy: 0,
        vy0: 4,
        top: 1,
        face: 1,
        state: before,
        level: 'mid',
        heavy: 1,
        stunAll: 20,
      }
    choose(h, f, 1, 1, f)
    Object.assign(f, { state: 'wall', count: 2, f: 1, pf: 0 })
    return choose(h, f, 1, 1, f)
  }
  const flown = at('float', 1)
  assert.equal(flown.name, 'wall')
  assert.ok(flown.blend > 5)
  assert.ok(Math.abs(flown.y - 0.3) < 1e-9)
  assert.equal(at('float', 0.4).y, 0)
  const stood = at('hit', 0.25)
  assert.ok(stood.blend < 3, 'who stood is at the wall at once')
  assert.equal(stood.y, 0.25)
})

test('when a super stops a get-up the standing fighter gives way', () => {
  for (const side of [0, 1]) {
    const pair = (a, b) => (side ? [b, a] : [a, b])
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

function recovery(t, who) {
  t.mock.method(console, 'warn', () => {})
  const score = SCORE[who],
    anim = new Player(
      bones,
      {
        [score.idle.take]: take(65),
        up_kip: take(60),
        up_stomach: take(260),
        a_slammer: take(190),
        kick_low: take(40),
      },
      score,
    )
  const h = { anim, clock: 0, cycle: 0 }
  const f = {
    kit: who,
    d: FIGHTERS[who],
    count: 0,
    x: 0,
    prevX: 0,
    y: 0,
    prevY: 0,
    vx: 0,
    vy: 0,
    face: 1,
    walkDir: 1,
    level: 'high',
    stunAll: 16,
  }
  function show(state, frame = 1, move, df = 1, id = move) {
    if (f.state !== state || f.move !== move) f.count++
    Object.assign(f, { state, f: frame, pf: frame - 1, move, id, def: f.d.moves[id] })
    const pose = choose(h, f, 1, df, f)
    anim.play({ ...pose, df })
    return pose
  }
  return { h, f, show }
}

test('every blow with a way home leaves its take after its last hit and before the rules let go', () => {
  for (const [who, list] of Object.entries(HOME))
    for (const [clip, ways] of Object.entries(list)) {
      const c = SCORE[who][clip],
        used = Object.values(FIGHTERS[who].moves).filter((d) => d.clip === clip && d.hits?.length)
      assert.ok(c?.keys, `${who} ${clip} is a clip`)
      assert.equal(ways.length, 2, `${who} ${clip} has a way for standing and for ducking`)
      for (const [at, melt, clock] of ways.filter(Boolean)) {
        assert.ok(at < c.keys.at(-1)[0], `${who} ${clip} leaves at ${at}, its take ends at ${c.keys.at(-1)[0]}`)
        for (const d of used) assert.ok(at > d.hits.at(-1).to, `${who} ${d.id} still hits at ${d.hits.at(-1).to}`)
        assert.ok(melt >= 8 && melt <= 30 && clock >= 0)
      }
    }
})

test('a blow flows into the stance once, and nothing starts again when the rules let go', (t) => {
  for (const who of Object.keys(HOME))
    for (const [move, low] of [
      ['C', 0],
      ['dB', 1],
    ])
      for (const df of [1, 0.5, 2]) {
        const { h, f, show } = recovery(t, who),
          [at, melt, clock] = HOME[who][move][low],
          total = f.d.moves[move].total
        f.input = low ? 8 : 0
        let left = null
        for (let n = df; n <= total; n += df) {
          const pose = show('attack', n, move, df)
          if (n - 1 < at) assert.equal(pose.name, move)
          else {
            left ??= { blend: h.anim.blend, key: h.anim.key }
            assert.equal(pose.name, low ? 'crouchIdle' : 'idle')
            assert.equal(h.anim.key, left.key)
            assert.equal(h.anim.blend, left.blend)
            assert.ok(Math.abs(h.clock - (clock + n - 1 - at)) < 1e-6)
          }
        }
        assert.equal(left.blend, melt)
        const age = h.anim.age
        show(low ? 'crouch' : 'idle', 1, null, df)
        assert.equal(h.anim.key, left.key)
        assert.equal(h.anim.age, age + df)
      }
})

test('a body on its way home stays on it when down is pressed or let go', (t) => {
  for (const who of Object.keys(HOME))
    for (const held of [0, 8]) {
      const { h, f, show } = recovery(t, who),
        { total } = f.d.moves.C,
        way = HOME[who].C[held ? 1 : 0]
      if (!way) continue
      f.input = held
      for (let n = 1; n <= way[0] + 1; n++) show('attack', n, 'C')
      assert.equal(h.anim.key, held ? 'crouch' : 'idle')
      for (let n = way[0] + 2, turn = 0; n <= total; n++) {
        f.input = ++turn % 2 ? 8 - held : held
        assert.notEqual(show('attack', n, 'C').name, 'C', `${who} goes back into the kick at ${n}`)
      }
    }
})

test('Mako settles from a hit straight into a crouch at either picture rate', (t) => {
  const { h, show } = recovery(t, 'mako')
  for (const idle of [[], [1], [1, 1]]) {
    show('hit', 16)
    for (const frame of idle) show('idle', frame, null, 0.5)
    show('crouch', 1, null, idle.length ? 0.5 : 2)
    assert.equal(h.anim.blend, 13)
    assert.equal(h.anim.age, idle.length ? 0.5 : 2)
  }
  show('hit', 16)
  show('idle')
  show('idle', 2)
  assert.equal(show('crouch').blend, 9)
  show('hit', 16)
  show('idle')
  h.seen = false
  assert.equal(show('crouch').blend, 9)
})

test('Vesper folds before the kick up and keeps moving through her first stride', (t) => {
  const { h, f, show } = recovery(t, 'vesper')
  show('down', 20)
  const pictures = []
  for (let i = 1; i <= 32; i++) {
    show('rise', i)
    pictures.push(h.anim.pic)
  }
  assert.ok(pictures.every((p, i) => !i || p >= pictures[i - 1]))
  assert.ok(pictures[3] - pictures[0] < 1 && pictures.at(-1) >= 48)
  show('idle')
  assert.equal(show('walk').blend, 11)
  assert.equal(h.anim.age, 1)
  h.fell = 'thrown'
  assert.equal(show('rise').name, 'riseFront')
  f.walkDir = -1
  assert.equal(show('walk').name, 'walkB')
})

test('only an immediate low kick skips the standing wind-up and it reaches the same contact picture', (t) => {
  const { h, show } = recovery(t, 'vesper')
  const contact = FIGHTERS.vesper.moves.dA.hits[0].from
  show('rise', 32)
  show('idle')
  show('attack', 1, 'dA')
  assert.equal(h.anim.pic, 15)
  assert.equal(h.anim.blend, contact)
  for (let i = 2; i <= contact + 1; i++) show('attack', i, 'dA')
  const kick = h.anim.clips.dA
  assert.equal(h.anim.pic, kick.map(contact))
  assert.equal(h.anim.pic, 17)
  show('attack', 16, 'dA')
  assert.equal(h.anim.pic, 30)
  show('idle')
  show('attack', 1, 'dA')
  assert.equal(h.anim.pic, kick.map(0))
})

test('Bram reaches the opening pose of the slam on time and pulls back on a miss', (t) => {
  const { h, show } = recovery(t, 'bram')
  const {
    at: [grab],
    total,
  } = FIGHTERS.bram.moves.G
  show('idle')
  for (let i = 1; i <= grab; i++) show('attack', i, 'G')
  const { anim } = h
  assert.equal(anim.clip.take, anim.take('a_slammer~'))
  assert.equal(anim.age, anim.blend)
  assert.ok(Math.abs(anim.pic - 134) < 0.5)
  assert.ok(Math.abs(anim.clip.turn(anim.pic) - 163.3) < 0.1)
  for (let i = grab + 1; i <= total; i++) show('attack', i, 'G')
  assert.equal(anim.clip.name, 'idle')
  assert.equal(anim.age, anim.blend)
  show('idle')
  assert.ok(anim.age > anim.blend, 'returning control does not restart the stance')
  assert.equal(SCORE.mako.G.take, 'grab_slam')
})

test('a chained kick and the jab after a low kick carry the raised foot through the full wind-up', (t) => {
  for (const [who, move] of [
    ['sable', 'B'],
    ['vesper', 'A'],
  ]) {
    const { h, f, show } = recovery(t, who)
    const hit = f.d.moves[move].hits[0].from
    for (const idle of [[], [1], [1, 1]]) {
      show('attack', move === 'B' ? 6 : 17, 'dA')
      for (const frame of idle) show('idle', frame, null, 0.5)
      const first = show('attack', 1, move)
      assert.equal(first.pic, move === 'B' ? 11 : 6)
      assert.equal(h.anim.age, 1)
      assert.equal(h.anim.blend, hit)
      for (let frame = 2; frame <= hit + 1; frame++) {
        const prev = h.anim.pic
        show('attack', frame, move)
        assert.ok(h.anim.pic >= prev)
      }
      assert.equal(h.anim.pic, h.anim.clips[move].map(hit))
      assert.ok(h.anim.age >= h.anim.blend)
    }
    show('attack', 17, 'dA')
    show('idle', 2)
    assert.equal(show('attack', 1, move).pic, undefined)
    show('attack', 17, 'dA')
    show('hit', 1)
    assert.equal(show('attack', 1, move).pic, undefined)
    show('attack', 17, 'dA')
    h.seen = false
    assert.equal(show('attack', 1, move).pic, undefined)
  }
})

test('the shared airborne knee starts tucked and meets the original strike on either side', (t) => {
  for (const who of ['wren', 'sable', 'vesper']) {
    const { h, f, show } = recovery(t, who)
    const hit = f.d.moves.jA.hits[0].from
    for (const face of [-1, 1]) {
      Object.assign(f, { face, jumpX: 1, vy: 4, y: 0.24, prevY: 0.18 })
      show('jump', 3)
      for (let i = 0; i <= hit; i++) {
        show('attack', i + 1, 'jA')
        assert.equal(h.anim.pic, Math.max(2, h.anim.clips.jA.map(i)))
      }
      assert.equal(h.anim.blend, hit)
      assert.equal(h.anim.pic, 4.5)
      assert.equal(show('attack', 1, 'jB').pic, undefined)
    }
  }
})

test('hit stop never holds a partly blended knee when a display step skips take-off or contact', (t) => {
  const { h, f, show } = recovery(t, 'wren')
  Object.assign(f, { jumpX: 1, vy: 4, y: 0.24, prevY: 0.18 })
  show('squat', 4)
  show('attack', 2, 'jA', 2)
  assert.equal(h.anim.pic, 2)
  assert.equal(h.anim.age, 0)
  show('attack', 4, 'jA', 2)
  assert.equal(h.anim.age, 2)
  assert.ok(h.anim.age < h.anim.blend)
  for (let i = 0; i < 5; i++) {
    show('attack', 6, 'jA', 0)
    assert.equal(h.anim.age, h.anim.blend)
    assert.equal(h.anim.pic, 4.5)
  }
})

test('Wren folds out of the sweep without standing up for the rising kick', (t) => {
  const { h, f, show } = recovery(t, 'wren')
  const strike = f.d.moves.dC.hits[0].from
  show('attack', 13, 'dB')
  for (let i = 0; i < strike; i++) {
    show('attack', i + 1, 'dC')
    assert.equal(h.anim.pic, Math.max(24, h.anim.clips.dC.map(i)))
  }
  show('attack', strike + 1, 'dC', 0)
  assert.equal(h.anim.pic, 29)
  assert.equal(h.anim.age, strike)
  show('attack', 13, 'dB', 1, 'bS')
  assert.equal(show('attack', 1, 'dC').pic, undefined)
  show('attack', 13, 'dB')
  show('hit', 3)
  assert.equal(show('attack', 1, 'dC').pic, undefined)
  const sable = recovery(t, 'sable')
  sable.show('attack', 13, 'dB')
  assert.equal(sable.show('attack', 1, 'dC').pic, undefined)
})

test('only the powered Compass following a heavy kick carries the turn into the hand plant', (t) => {
  const { h, f, show } = recovery(t, 'wren')
  const strike = f.d.moves['S+'].hits[0].from
  show('attack', 14, 'C')
  const pic = (t) => h.anim.clips.S.map(t)
  for (let i = 0; i < strike; i += 1.35) {
    const turn = show('attack', i + 1, 'S', 1, 'S+')
    assert.equal(turn.pic, pic((strike + i) / 2))
    assert.ok(Math.abs(turn.t - i) < 1e-9)
  }
  show('attack', strike + 1, 'S', 0, 'S+')
  assert.equal(h.anim.pic, pic(strike))
  assert.ok(h.anim.age >= h.anim.blend)
  show('attack', 14, 'C')
  assert.equal(show('attack', 1, 'S').pic, undefined)
  show('attack', 13, 'dB')
  assert.equal(show('attack', 1, 'S', 1, 'S+').pic, undefined)
  show('attack', 14, 'C')
  h.seen = false
  assert.equal(show('attack', 1, 'S', 1, 'S+').pic, undefined)
})

test('Sable pushes off the right boot without planting the attacking leg twice at 30 Hz', (t) => {
  const { h, f, show } = recovery(t, 'sable')
  for (const face of [-1, 1]) {
    Object.assign(f, { face, y: 0, prevY: 0 })
    show('attack', 10, 'dC', 0)
    assert.ok(show('squat', 2, null, 2).tuck)
    const planted = show('squat', 4, null, 2)
    assert.ok(planted.tuck)
    const anim = new Player(
      body,
      { t: danced(40, 1), up: danced(40, 1, () => 1) },
      {
        idle: { take: 't', loop: true },
        kick: { take: 'up' },
        squat: { take: 't' },
      },
    )
    anim.play({ name: 'kick', key: 'kick', t: 0 })
    anim.play({ ...planted, df: 2 })
    anim.play({ ...planted, df: 2 })
    assert.ok(Math.abs(anim.q[4 * thigh + 2]) > 0.1)
    assert.equal(anim.q[4 * anim.index.get('RightUpLeg') + 2], 0)
    Object.assign(f, { jumpX: 1, vy: 4, y: 0.24, prevY: 0.18 })
    assert.ok(!show('attack', 1, 'jA', 2).tuck)
    show('attack', 3, 'jA', 2)
    show('attack', 5, 'jA', 2)
    show('attack', 6, 'jA', 0)
    assert.equal(h.anim.pic, 4.5)
    assert.ok(h.anim.age >= h.anim.blend)
    assert.ok(!show('squat', 2, null, 2).tuck)
    show('attack', 10, 'dC')
    assert.ok(!show('squat', 2).tuck)
    assert.ok(!show('squat', 4, null, 2).tuck)
  }
})
