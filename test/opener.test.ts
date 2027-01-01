import type { TestContext } from 'node:test'
import type { At, HitEvent } from '../src/events.ts'
import type { Quat, Vec3 } from '../src/math.ts'
import { recordedActor } from './recorded-actor.ts'
import { silentWorld } from '../dev/audio/silent.ts'
import { present } from './present.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Player } from '../src/anim/mocap/player.ts'
import { SCORE } from '../src/anim/mocap/score.ts'
import { choose } from '../src/anim/mocap/choose.ts'
import { createCinema } from '../src/cinema/index.ts'
import { createEvents } from '../src/events.ts'
import { beginMove } from '../src/sim/attack.ts'
import { Match } from '../src/sim/match.ts'
import { DT } from '../src/sim/limits.ts'
import { CINEMA_RECORDED } from '../src/sim/moves.ts'

const one: Quat = [0, 0, 0, 1]
const LIST: [string, number, Vec3][] = [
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
] as const) {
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
  still = (name: string, n: number) => {
    const q = new Float32Array(n * bones.length * 4),
      p = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      p[i * 3 + 1] = 1
      for (let b = 0; b < bones.length; b++) q[(i * bones.length + b) * 4 + 3] = 1
    }
    return { name, n, q, p }
  }

function ring(t: TestContext, id: string, side: number, x: number, gap: number) {
  t.mock.method(console, 'warn', () => {})
  const who = id === 'lastlight' ? ['sable', 'mako'] : ['mako', 'sable']
  if (side) who.reverse()
  const cast = who.map((w) => {
    const idle = present([SCORE[w].idle].flat()[0].take)
    const anim = new Player(bones, { [idle]: still(idle, 60) }, SCORE[w])
    return recordedActor(w, anim)
  })
  const log: string[] = [],
    events = createEvents(),
    world = silentWorld(who)
  world.cast = cast
  world.mocap = true
  const cinema = createCinema({ world, events }),
    hits: HitEvent[] = []
  const film = world.director.film.bind(world.director)
  world.director.film = (...args) => {
    log.push(cinema.active ? 'film' : 'flash')
    return film(...args)
  }
  world.director.lean = () => {
    log.push('lean')
  }
  events.on('hit', (e) => hits.push({ ...e }))
  const m = new Match(who[0], who[1], events, { scenes: CINEMA_RECORDED }),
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
  const tick = (real: number) => {
    const held = m.stop > 0
    left += real * (held ? 1 : cinema.pace)
    while (left >= DT - 1e-9) {
      left -= DT
      m.step(0, 0)
    }
    const dt = m.stop > 0 ? 0 : real * cinema.pace
    cinema.update(dt, real, m, left / DT)
    const over = cinema.over,
      spots: At[] = []
    cast.forEach((h, i) => {
      const q = m.f[i],
        face = over[i]?.face ?? q.face
      if (face !== h.face) {
        if (h.face) h.anim.flip()
        h.face = face
      }
      const clip = over[i]
      assert.ok(!clip?.tape)
      const p = { x: q.x, y: q.y, ...(clip || choose(h, q, 1, dt * 60, m.f[1 - i])) }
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
        let real = 0
        for (let i = 0; i < 60 && !g.log.includes('film'); i++) {
          const over = g.cinema.over
          const strike = present(over[side]),
            hurt = present(over[1 - side])
          assert.equal(strike.name, 'T', 'the one who strikes is still in the blow')
          assert.match(present(hurt.name), /^hitHigh/)
          assert.equal(strike.x, g.f.x)
          assert.equal(hurt.x, g.o.x)
          assert.equal(over.by, side)
          g.tick(1 / fps)
          real += 1 / fps
        }
        assert.ok(real > 0.12 && real < 0.26, `the blow is seen for ${real.toFixed(2)} s`)
        assert.deepEqual(
          g.log.filter((x) => x !== 'flash'),
          ['lean', 'film'],
        )
        assert.equal(g.cinema.over[side]?.name, 'scene')
        const e = present(g.hits.find((h) => h.opener)),
          head = g.o.x
        assert.ok(
          e.placed && Math.abs(e.x - head) < 0.25 && e.y > 1.5,
          `the sparks fly at his head: ${[e.x - head, e.y].join(',')}`,
        )
        assert.ok(present(g.cinema.now()).t < 2, 'the scene starts at its beginning')
      })
