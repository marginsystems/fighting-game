// @ts-nocheck
import assert from 'node:assert/strict'
import test from 'node:test'
import { createPlace, outdoors } from '../src/audio/place.ts'
import { createStageSound } from '../src/audio/conductor.ts'
import { activeStage, mountChoice } from '../src/stage/choice.ts'
import { readFileSync } from 'node:fs'

const sounds = JSON.parse(readFileSync('public/audio/bank.json', 'utf8')).sounds

function listen() {
  const calls = [],
    levels = []
  const M = {
    r: () => 0.5,
    has: (name) => name in sounds,
    stop() {},
    free() {},
    duck() {},
    length: () => 1,
    play(name, opts) {
      assert.ok(name in sounds, name)
      const source = { name, ...opts }
      calls.push(source)
      return source
    },
    level(source, value, at, seconds) {
      levels.push({ name: source.name, value, at, seconds })
    },
  }
  return { M, calls, levels }
}

test('the market keeps rain and spectators while the foundry machines are silent', (t) => {
  const before = activeStage()
  t.after(() => mountChoice(before))
  mountChoice('night-market')
  const { M, calls, levels } = listen()
  assert.equal(outdoors(M), false)
  const show = createStageSound(M)
  show.start(0)
  show.place.start(1)
  assert.equal(calls.filter((s) => s.name === 'rain' && s.loop).length, 1)
  assert.ok(calls.some((s) => s.name === 'murmur'))
  show.place.machines({ props: { hammer: { height: 1 } } }, 1)
  show.place.machines({ props: { hammer: { height: 0 } } }, 2)
  show.place.run(180)
  const lane = calls.filter((s) => s.group === 'place')
  assert.deepEqual([...new Set(lane.map((s) => s.name))], ['rain', 'thunder'])
  assert.ok(lane.filter((s) => s.name === 'thunder').length >= 3)
  show.place.rain(0, 181)
  show.place.rain(1, 183)
  assert.deepEqual(
    levels.slice(-2).map((s) => [s.name, s.value]),
    [
      ['rain', 0],
      ['rain', 1],
    ],
  )
})

test('a failed market download starts the actual Foundry ambience even on the market URL', (t) => {
  const before = activeStage()
  const old = Object.getOwnPropertyDescriptor(globalThis, 'location')
  t.after(() => {
    if (old) Object.defineProperty(globalThis, 'location', old)
    else delete globalThis.location
    mountChoice(before)
  })
  Object.defineProperty(globalThis, 'location', { configurable: true, value: { search: '?stage=night-market' } })
  mountChoice('foundry')
  const { M, calls } = listen()
  const place = createPlace(M)
  place.start(0)
  place.machines({ props: { hammer: { height: 1 } } }, 1)
  place.machines({ props: { hammer: { height: 0 } } }, 2)
  assert.deepEqual(
    calls.map((s) => s.name),
    ['works', 'furnace', 'rain', 'hammer'],
  )
})

test('market falls keep the gasp and music but never call or play a machine, live or on tape', (t) => {
  const before = activeStage()
  t.after(() => mountChoice(before))
  mountChoice('night-market')
  for (const id of ['gears', 'breaker', 'furnace'])
    for (const recorded of [false, true]) {
      const { M, calls } = listen(),
        show = createStageSound(M)
      show.hear('finisher', { id, side: 0, recorded }, 1)
      for (let n = 0; n <= 120; n++) show.scene.update(null, 1 + n / 10)
      assert.equal(show.scene.runs, false)
      assert.deepEqual(
        calls.map((s) => s.name),
        ['hit_finisher', 'gasp'],
      )
    }
  for (const [place, id] of [
    ['night-market', 'cuts'],
    ['foundry', 'gears'],
  ]) {
    mountChoice(place)
    const { M, calls } = listen(),
      show = createStageSound(M)
    show.hear('finisher', { id, side: 0, recorded: true }, 1)
    assert.equal(show.scene.on, true)
    assert.ok(calls.some((s) => s.name === 'call_' + id))
  }
})

test('Bram pulls up wet stone in the market and steel in the hall', (t) => {
  const before = activeStage()
  t.after(() => mountChoice(before))
  for (const [place, sound] of [
    ['night-market', 'debris'],
    ['foundry', 'steel'],
  ]) {
    mountChoice(place)
    const { M, calls } = listen(),
      show = createStageSound(M)
    show.hear('crash', { x: 2, on: 'floor' }, 0)
    const fragments = calls.filter((s) => s.name === 'steel' || s.name === 'debris')
    assert.deepEqual(
      fragments.map((s) => s.name),
      Array(4).fill(sound),
    )
  }
})
