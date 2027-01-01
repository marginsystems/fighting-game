import { desk } from './sound.ts'
import { isRecord } from '../src/data.ts'
import assert from 'node:assert/strict'
import test from 'node:test'
import { createPlace, outdoors } from '../src/audio/place.ts'
import { createStageSound } from '../src/audio/conductor.ts'
import { activeStage, mountChoice } from '../src/stage/choice.ts'
import { readFileSync } from 'node:fs'

function listen() {
  const bank: unknown = JSON.parse(readFileSync('public/audio/bank.json', 'utf8'))
  assert.ok(isRecord(bank) && isRecord(bank.sounds))
  const M = desk(new Set(Object.keys(bank.sounds)))
  return { M, calls: M.sounds, levels: M.levels }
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
    levels.slice(-2).map((s) => [s.name, s.v]),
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
    else Reflect.deleteProperty(globalThis, 'location')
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
      show.hear('finisher', { id, name: id, side: 0, recorded }, 1)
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
    show.hear('finisher', { id, name: id, side: 0, recorded: true }, 1)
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
    show.hear('crash', { x: 2, y: 0, id: 1, hot: false, side: 0, on: 'floor' }, 0)
    const fragments = calls.filter((s) => s.name === 'steel' || s.name === 'debris')
    assert.deepEqual(
      fragments.map((s) => s.name),
      Array(4).fill(sound),
    )
  }
})
