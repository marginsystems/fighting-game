// @ts-nocheck
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Player } from '../src/anim/mocap/player.ts'
import { SCORE } from '../src/anim/mocap/score.ts'
import { jointOf } from '../src/anim/mocap/joints.ts'
import { choose } from '../src/anim/mocap/choose.ts'
import { createCinema } from '../src/cinema/index.ts'
import { createEvents } from '../src/events.ts'
import { beginMove } from '../src/sim/attack.ts'
import { Match } from '../src/sim/match.ts'
import { DT } from '../src/sim/limits.ts'
import { CINEMA_RECORDED } from '../src/sim/moves.ts'

const one = [0, 0, 0, 1],
  any = () => new Proxy(() => {}, { get: (_, k) => (k === 'then' ? undefined : any()), apply: () => undefined })
const LIST = [
  ['Hips', -1, [0, 1, 0]],
  ['Spine', 0, [0, 1.1, 0]],
  ['Spine1', 1, [0, 1.2, 0]],
  ['Spine2', 2, [0, 1.3, 0]],
  ['Neck', 3, [0, 1.5, 0]],
  ['Head', 4, [0, 1.6, 0]],
]
for (const [s, z] of [
  ['Left', -0.1],
  ['Right', 0.1],
]) {
  let n = LIST.length
  LIST.push(
    [s + 'Shoulder', 3, [0, 1.45, z * 0.5]],
    [s + 'Arm', n, [0, 1.45, z * 1.6]],
    [s + 'ForeArm', n + 1, [0.2, 1.35, z * 1.6]],
    [s + 'Hand', n + 2, [0.4, 1.4, z]],
  )
  n = LIST.length
  LIST.push(
    [s + 'UpLeg', 0, [0, 0.95, z]],
    [s + 'Leg', n, [0.02, 0.52, z]],
    [s + 'Foot', n + 1, [0, 0.09, z]],
    [s + 'ToeBase', n + 2, [0.13, 0.02, z]],
  )
}
const bones = LIST.map(([name, up, p]) => ({ name, up, p, q: one })),
  still = (n) => {
    const q = new Float32Array(n * bones.length * 4),
      p = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      p[i * 3 + 1] = 1
      for (let b = 0; b < bones.length; b++) q[(i * bones.length + b) * 4 + 3] = 1
    }
    return { n, q, p }
  }

function ring(t, id, side, x, gap) {
  t.mock.method(console, 'warn', () => {})
  const who = id === 'lastlight' ? ['sable', 'mako'] : ['mako', 'sable']
  if (side) who.reverse()
  const cast = who.map((w) => {
    const anim = new Player(bones, { [[SCORE[w].idle].flat()[0].take]: still(60) }, SCORE[w]),
      h = { who: w, id: w, anim, clock: 0, cycle: 0, face: 0 },
      group = { position: { x: 0, y: 0, z: 0 } }
    h.body = new Proxy(
      {
        group,
        where: (b) => {
          const p = anim.P[anim.index.get(jointOf(b))]
          return [p[0] * h.face + group.position.x, p[1], p[2]]
        },
      },
      { get: (o, k) => (k in o ? o[k] : any()) },
    )
    return h
  })
  const log = [],
    events = createEvents(),
    director = new Proxy(
      { film: () => log.push(cinema.active ? 'film' : 'flash'), lean: () => log.push('lean') },
      { get: (o, k) => (k in o ? o[k] : any()) },
    ),
    world = { mocap: true, cast, director, scene: any(), stage: any(), fx: any(), post: null },
    cinema = createCinema({ world, events }),
    hits = []
  events.on('hit', (e) => hits.push({ ...e }))
  const m = new Match(...who, events, { scenes: CINEMA_RECORDED }),
    F = side ? -1 : 1,
    f = m.f[side],
    o = m.f[1 - side]
  m.start(1)
  m.fight()
  f.x = f.prevX = x * F
  o.x = o.prevX = (x + gap) * F
  f.face = F
  o.face = -F
  f.meter = 3
  beginMove(m, f, 'T')
  let left = 0
  const tick = (real) => {
    const held = m.stop > 0
    left += real * (held ? 1 : cinema.pace)
    while (left >= DT - 1e-9) {
      left -= DT
      m.step(0, 0)
    }
    const dt = m.stop > 0 ? 0 : real * cinema.pace
    cinema.update(dt, real, m, left / DT)
    const over = cinema.over,
      spots = []
    cast.forEach((h, i) => {
      const q = m.f[i],
        face = over[i]?.face ?? q.face
      if (face !== h.face) {
        if (h.face) h.anim.flip()
        h.face = face
      }
      const p = { x: q.x, y: q.y, ...(over[i] || choose(h, q, 1, dt * 60, m.f[1 - i])) }
      h.clip = p.name
      h.anim.play({ ...p, df: p.reactionStep ?? dt * 60 })
      spots[i] = { x: p.x, y: p.y }
      h.body.group.position.x = p.x
    })
    over.fix?.(cast, spots)
    return over
  }
  return { cinema, cast, m, tick, log, hits, f, o }
}

for (const id of ['lastlight', 'steelmill'])
  for (const side of [0, 1])
    for (const fps of [30, 60, 120])
      test(`${id} from side ${side} at ${fps} pictures: the opening blow is seen before the cut`, (t) => {
        const g = ring(t, id, side, -0.6, 1.2)
        for (let i = 0; i < 200 && !g.cinema.active; i++) g.tick(1 / fps)
        assert.equal(g.cinema.active, id)
        assert.ok(g.m.stop > 0)
        const seen = []
        let real = 0
        for (let i = 0; i < 60 && !g.log.includes('film'); i++) {
          const over = g.cinema.over
          seen.push(over[side].name)
          assert.equal(over[side].name, 'T', 'the one who strikes is still in the blow')
          assert.match(over[1 - side].name, /^hitHigh/)
          assert.equal(over[side].x, g.f.x)
          assert.equal(over[1 - side].x, g.o.x)
          assert.equal(over.by, side)
          g.tick(1 / fps)
          real += 1 / fps
        }
        assert.ok(real > 0.12 && real < 0.26, `the blow is seen for ${real.toFixed(2)} s`)
        assert.deepEqual(
          g.log.filter((x) => x !== 'flash'),
          ['lean', 'film'],
        )
        assert.equal(g.cinema.over[side].name, 'scene')
        const e = g.hits.find((h) => h.opener),
          head = g.o.x
        assert.ok(
          e.placed && Math.abs(e.x - head) < 0.25 && e.y > 1.5,
          `the sparks fly at his head: ${[e.x - head, e.y]}`,
        )
        assert.ok(g.cinema.now().t < 2, 'the scene starts at its beginning')
      })
