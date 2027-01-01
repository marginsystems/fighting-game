import test from 'node:test'
import assert from 'node:assert/strict'
import type { At } from '../src/events.ts'
import type { JointSpec } from './take-fixtures.ts'
import { one } from './take-fixtures.ts'
import { recordedActor } from './recorded-actor.ts'
import { present } from './present.ts'
import { desk } from './sound.ts'
import { silentWorld } from '../dev/audio/silent.ts'
import { Player } from '../src/anim/mocap/player.ts'
import { SCORE } from '../src/anim/mocap/score.ts'
import { createCinema } from '../src/cinema/index.ts'
import { wet } from '../src/cinema/finish_helpers.ts'
import { RECORDED } from '../src/audio/scene.ts'
import { createStageSound } from '../src/audio/conductor.ts'
import { createEvents } from '../src/events.ts'
import { Match } from '../src/sim/match.ts'
import { startDaze, endFinisher, finishersIn } from '../src/sim/ending.ts'
import { IN } from '../src/sim/limits.ts'
import { CINEMA_RECORDED, FIGHTERS, FINISHERS, STYLE, finishersOf } from '../src/sim/moves.ts'
import { moveList } from '../src/sim/frames.ts'
import { endings } from '../src/ui/facts.ts'
import { staging } from '../src/view/staging.ts'
import { PerspectiveCamera } from 'three'
import { createFx } from '../src/fx/index.ts'

const ids = (list: { id: string }[]) => list.map((f) => f.id)

function dazed(a: string, b: string, side = 0) {
  const m = new Match(a, b, { send() {} }, { scenes: CINEMA_RECORDED })
  m.start(1)
  m.fight()
  m.winner = side
  startDaze(m, side ? 0.6 : -0.6, side ? -0.6 : 0.6)
  return m
}

test('Grok has a finisher of his own on the same keys, everybody else keeps the list of their style', () => {
  assert.deepEqual(ids(finishersOf('grok')), ['horizon', 'furnace'])
  assert.deepEqual(
    finishersOf('grok').map((f) => f.keys),
    FINISHERS.mako.map((f) => f.keys),
  )
  for (const who of Object.keys(FIGHTERS)) {
    if (who !== 'grok') assert.equal(finishersOf(who), FINISHERS[STYLE[who]])
    assert.deepEqual(ids(endings(who)), ids(finishersOf(who)))
    assert.equal(moveList(who).finishers, finishersOf(who))
  }
  assert.deepEqual(finishersOf('nobody'), [])
})

test('where the scene cannot be shown Grok falls back to the list of Mako', () => {
  assert.equal(finishersOf('grok', 'ranger'), FINISHERS.mako)
  assert.equal(finishersIn(dazed('grok', 'ranger')), FINISHERS.mako)
  const m = dazed('grok', 'sable')
  assert.equal(
    finishersIn(m, () => false),
    FINISHERS.mako,
  )
  assert.equal(
    finishersIn(m, (id) => id === 'horizon'),
    FINISHERS.grok,
  )
  assert.equal(
    finishersOf('sable', 'mako', () => false),
    FINISHERS.sable,
  )
})

test('both keys choose the same slot for Grok as for Mako and end the match alike', () => {
  for (const [key, slot] of [
    [IN.X, 0],
    [IN.Y, 1],
  ])
    for (const side of [0, 1]) {
      const end = (who: string) => {
        const m = side ? dazed('sable', who, 1) : dazed(who, 'sable')
        m.step(side ? 0 : key, side ? key : 0)
        const id = m.finisher
        endFinisher(m)
        return { id, rest: [m.phase, m.done, m.winner, m.tick, ...m.f.map((f) => [f.state, f.x, f.dead])] }
      }
      const a = end('grok'),
        b = end('mako')
      assert.equal(a.id, FINISHERS.grok[slot].id)
      assert.equal(b.id, FINISHERS.mako[slot].id)
      assert.deepEqual(a.rest, b.rest)
    }
})

const LIST: JointSpec[] = [
  ['Hips', -1, [0, 1, 0]],
  ['Spine', 0, [0, 1.1, 0]],
  ['Spine1', 1, [0, 1.2, 0]],
  ['Spine2', 2, [0, 1.3, 0]],
  ['Neck', 3, [0, 1.5, 0]],
  ['Head', 4, [0, 1.6, 0]],
]
for (const [s, z] of [
  ['Left', -1],
  ['Right', 1],
] as const) {
  const n = LIST.length
  LIST.push(
    [s + 'Arm', 3, [0, 1.45, z * 0.18]],
    [s + 'ForeArm', n, [0.1, 1.2, z * 0.2]],
    [s + 'Hand', n + 1, [0.3, 1.3, z * 0.2]],
    [s + 'UpLeg', 0, [0, 0.95, z * 0.1]],
    [s + 'Leg', n + 3, [0.02, 0.52, z * 0.1]],
    [s + 'Foot', n + 4, [0, 0.09, z * 0.1]],
  )
}
function actor(id: string) {
  const bones = LIST.map(([name, up, p]) => ({ name, up, p, q: one })),
    n = 30,
    q = new Float32Array(n * bones.length * 4).map((_, i) => (i % 4 === 3 ? 1 : 0)),
    p = new Float32Array(n * 3).map((_, i) => (i % 3 === 1 ? 1 : 0)),
    idle = present([SCORE[id].idle].flat()[0].take)
  const h = recordedActor(STYLE[id], new Player(bones, { [idle]: { name: idle, n, q, p } }, SCORE[id]))
  Object.assign(h.body, { xray() {}, face() {} })
  return Object.assign(h, { id })
}
function stage(pair: string[]) {
  const cast = pair.map(actor),
    events = createEvents(),
    world = silentWorld(pair.map((id) => STYLE[id]))
  world.cast = cast
  world.mocap = true
  const cinema = createCinema({ world, events }),
    m = new Match(pair[0], pair[1], events, { scenes: CINEMA_RECORDED })
  m.start(1)
  return { cast, events, cinema, m }
}

test('EVENT HORIZON needs the recorded body of Grok and is rehearsed from his side', async (t) => {
  t.mock.method(console, 'warn', () => {})
  assert.equal(stage(['mako', 'sable']).cinema.has('horizon'), false)
  const { cinema, m } = stage(['mako', 'grok']),
    sides = new Set<number>()
  assert.ok(cinema.has('horizon'))
  await cinema.warm(m, () => {
    const now = cinema.now()
    if (now) sides.add(now.side)
  }, ['horizon'])
  assert.deepEqual([...sides], [1])
  assert.equal(staging.side, -1)
})

test('finishers draw blood from people and none from the machine', (t) => {
  t.mock.method(console, 'warn', () => {})
  const bleeds = (foe: string) => {
    const { cinema, m } = stage(['grok', foe])
    void cinema.play('horizon', 0, m)
    const now = cinema.now()
    assert.ok(now)
    const is = wet(now)
    cinema.stop(0)
    return is
  }
  assert.equal(bleeds('mako'), true)
  assert.equal(bleeds('grok'), false)
})

test('EVENT HORIZON takes the loser away, speaks known words and cleans up after itself', (t) => {
  t.mock.method(console, 'warn', () => {})
  const { cast, events, cinema, m } = stage(['grok', 'sable']),
    M = desk(),
    show = createStageSound(M),
    words: string[] = []
  let time = 0
  m.winner = 0
  startDaze(m, -0.8, 0.8)
  show.update(m, time)
  events.on('*', (e, name) => show.hear(name, e, time))
  events.on('cue', (e) => words.push(e.name))
  events.send('finisher', { id: 'horizon', side: 0, name: 'EVENT HORIZON' })
  void cinema.play('horizon', 0, m)
  while (cinema.active && time < 15) {
    const dt = (1 / 60) * cinema.pace
    time += 1 / 60
    cinema.update(dt, 1 / 60, m)
    const spots: At[] = cast.map((h, i) => {
      const clip = present(cinema.over[i])
      assert.ok(!clip.tape)
      h.face = clip.face ?? 1
      h.anim.play({ ...clip, df: dt * 60 })
      return { x: 0, y: 0 }
    })
    cinema.over.fix?.(cast, spots)
    for (const h of cast) for (const p of h.anim.P) assert.ok(p.every(Number.isFinite))
    show.update(m, time)
  }
  assert.ok(time > 6 && time < 8.5, `${time.toFixed(2)} s`)
  assert.equal(cast[1].body.group.visible, false)
  assert.equal(words.filter((w) => w === 'boom').length, 6)
  for (const w of words) assert.ok(RECORDED.cues['horizon.' + w], w)
  assert.ok(M.played.includes('burst') && M.played.includes('blow_crush'))
  cinema.stop(0)
  assert.equal(cast[1].body.group.visible, true)
  assert.equal(staging.rite, null)
})

test('the shaders of the black hole are prepared without Grok in the fight and stay until drawn', async () => {
  const fx = createFx({ base: '' }),
    cam = new PerspectiveCamera(),
    shown = () =>
      ['fx foresight well', 'fx foresight veil', 'fx foresight lens'].filter(
        (n) => (fx.group.getObjectByName(n) ?? fx.warp.getObjectByName(n))?.visible,
      ).length
  await fx.warm(null, null, cam)
  for (let i = 0; i < 180; i++) fx.update(1 / 60, cam, 1 / 60)
  assert.equal(shown(), 3)
  fx.clear(true)
  assert.equal(shown(), 0)
  fx.dispose()
})
