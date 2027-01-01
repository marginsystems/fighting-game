import { desk, fighting, impact, knockout } from './sound.ts'
import type { LiveShot } from '../src/sim/types.ts'
import type { HitEvent } from '../src/events.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { createFight } from '../src/audio/fight.ts'
import { createMusic } from '../src/audio/music.ts'
import { table } from './table.ts'

function fireball(id: number, x: number, side: number): LiveShot {
  return {
    id,
    x,
    side,
    look: 'fire',
    at: 0,
    y: 1.1,
    v: 0.09,
    r: 0.15,
    life: 60,
    kind: 'solid',
    dmg: 60,
    stop: 5,
    stun: 10,
    guard: 10,
    push: 0.1,
    who: 'sable',
    hot: false,
    prevX: x,
    dir: side ? -1 : 1,
    t: 0,
  }
}

function score(n = 1, final = false) {
  const M = desk(),
    music = createMusic(M)
  music.ask('fight', 0)
  music.hear('round', { n, final }, 0)
  music.hear('fight', {}, 2)
  const m = fighting()
  return { ...M, music, m }
}

test('all five parts share the round downbeat, with a new phrase and orchestration each round', () => {
  for (const [n, bars, audible] of [
    [1, 0, 2],
    [2, 8, 3],
    [3, 24, 4],
  ]) {
    const { sounds, music, levels } = score(n, n === 3)
    const band = sounds.filter((h) => h.name.startsWith('fight_'))
    assert.equal(band.length, 5)
    assert.ok(band.every((h) => h.loop && h.at === music.began && h.from === bars * music.bar))
    assert.equal(levels.filter((l) => l.v).length, audible)
  }
})

test('a combo brings in the bells on the next beat and lets them fall away on a phrase boundary', () => {
  const { music, m, levels } = score(),
    t = music.began + 0.2
  music.hear('hit', impact({ combo: 3, armor: true }), t)
  music.update(m, t)
  assert.equal(levels.length, 5)
  music.hear('hit', impact({ combo: 3 }), t)
  music.update(m, t)
  assert.deepEqual(levels.at(-2), { name: 'fight_4', v: 1, at: music.began + music.bar / 4 })
  music.update(m, t + 2 * music.bar)
  assert.deepEqual(levels.at(-2), { name: 'fight_4', v: 0, at: music.began + 4 * music.bar })
})

test('the clock doubles on the grid, skips training, and cancels an upcoming strike on KO', () => {
  const { music, m, sounds } = score(),
    ticks = () => sounds.filter((h) => h.name === 'latch')
  const beat = (i: number) => music.began + (i * music.bar) / 4
  m.time = 600
  m.training = true
  music.update(m, beat(0))
  assert.equal(ticks().length, 0)
  m.training = false
  for (let i = 0; i <= 5; i++) {
    if (i === 3) m.time = 240
    music.update(m, beat(i) - 0.09)
    music.update(m, beat(i) - 0.04)
  }
  assert.deepEqual(
    ticks().map((h) => h.at),
    [0, 2, 3, 4, 5].map(beat),
  )
  assert.ok(ticks().every((h) => h.group === 'music'))
  music.hear('ko', knockout(1, false), beat(5) - 0.02)
  music.update(m, beat(6))
  assert.equal(ticks().at(-1)?.stop, beat(5) - 0.02)
  music.ask('victory', beat(7))
  music.hear('win', { side: 0, perfect: false }, beat(7))
  assert.equal(sounds.filter((h) => h.name === 'victory').length, 1)
})

test('the two combos climb in pitch, with separate sounds for a punish or light counter', () => {
  const M = desk(),
    { on } = createFight(M)
  function hit(by: number, extra: Partial<HitEvent>) {
    M.sounds.length = 0
    on.hit(impact({ by, side: 1 - by, kind: 'light', ...extra }), 1)
    return M.sounds
  }
  for (const [by, name] of [
    [0, 'latch'],
    [1, 'blade_stop'],
  ] as const) {
    let rate = 0
    for (const combo of [2, 3, 5, 8]) {
      const h = hit(by, { combo }).find((h) => h.name === name)
      assert.ok(h?.rate && h.rate > rate && h.at > 1)
      rate = h.rate
    }
    for (const flag of ['scene', 'armor', 'dead', 'opener'] as const) {
      assert.ok(!hit(by, { combo: 3, [flag]: flag === 'scene' ? 'throw' : true }).some((h) => h.name === name))
    }
  }
  assert.ok(hit(0, { punish: true }).some((h) => h.name === 'snap'))
  assert.ok(hit(0, { counter: true }).some((h) => h.name === 'tech'))
})

test('restart from pause respects the chosen music volume', async () => {
  const { g, audio, enter, until, memory } = table()
  await enter()
  until(() => g.match.phase === 'fight', 9)
  memory.set('music', 0.65)
  g.act('pause')
  assert.ok(g.paused)
  g.act('restart')
  until(() => !g.paused, 3)
  assert.equal(audio.loud.music, 0.65)
})

test('joining a deciding round after the bank loads uses the correct phrase', () => {
  const M = desk(),
    music = createMusic(M)
  music.ask('fight', 0)
  const m = fighting()
  m.round = 3
  m.need = 2
  m.f[0].wins = m.f[1].wins = 1
  m.f[0].hp = 50
  m.f[1].hp = 92
  music.update(m, 1)
  assert.equal(M.sounds.find((h) => h.name === 'fight_1')?.from, 24 * music.bar)
})

test('a ball of fire roars while it flies, moves with the ball, stops with it, and has no steel in it', () => {
  const M = desk(),
    { on, steps } = createFight(M),
    names = () => M.sounds.map((h) => h.name),
    m = fighting()
  m.f[0].x = -1.5
  m.f[1].x = 1.5
  steps(m, 0)
  on.shot({ hot: false, dir: 1, signature: false, side: 0, x: -1, y: 1.1, look: 'fire' }, 1)
  assert.ok(names().includes('flare') && !names().includes('throw_blade'))
  const s = fireball(7, -1, 0)
  m.shots.push(s)
  M.sounds.length = 0
  for (let i = 0; i < 20; i++) {
    s.x += 0.09
    steps(m, 1 + i / 60)
  }
  const voice = M.sounds.find((h) => h.name === 'blaze')
  assert.equal(names().filter((n) => n === 'blaze').length, 1)
  assert.ok(voice)
  assert.ok(!voice.loop, 'it can never go on for ever')
  assert.ok(voice.way[voice.way.length - 1] > voice.way[0] + 0.2 && voice.stop === undefined)
  M.sounds.length = 0
  on.hit(impact({ by: 0, side: 1, kind: 'solid', move: 'shot', x: 0.8, combo: 3 }), 2)
  m.shots = []
  steps(m, 2)
  assert.equal(voice.stop, 2)
  assert.ok(names().includes('flare') && !names().includes('blade_stop'))
  M.sounds.length = 0
  on.block({ y: 1.1, dir: 1, by: 0, side: 1, kind: 'solid', move: 'shot', x: 0.8 }, 3)
  assert.ok(names().includes('steam') && !names().some((n) => /steel|block/.test(n)))
  on.shot({ hot: false, dir: 1, signature: false, side: 0, x: -1, y: 1.1, look: 'knife' }, 4)
  M.sounds.length = 0
  on.hit(impact({ by: 0, side: 1, kind: 'solid', move: 'shot', x: 0.8 }), 4)
  assert.ok(names().includes('blade_stop'), 'her blades still sound like blades')
})

test('two balls that meet are louder than one that goes out', () => {
  const M = desk(),
    { on, steps } = createFight(M),
    m = fighting('sable')
  m.f[0].x = -1
  m.f[1].x = 1
  m.shots.push(fireball(1, -0.1, 0), fireball(2, 0.1, 1))
  steps(m, 0)
  M.sounds.length = 0
  on.burst({ y: 1.1, x: 0, look: 'fire', small: true }, 1)
  assert.ok(M.sounds.some((h) => h.name === 'boom'))
  m.shots.pop()
  steps(m, 1)
  M.sounds.length = 0
  on.burst({ y: 1.1, x: 0, look: 'fire', small: true }, 2)
  assert.deepEqual(
    M.sounds.map((h) => h.name),
    ['flare'],
  )
})
export type Desk = ReturnType<typeof desk>
