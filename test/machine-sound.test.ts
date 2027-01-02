import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { validIndex } from '../src/audio/bank.ts'
import { createStageSound } from '../src/audio/conductor.ts'
import { hum } from '../src/audio/machine.ts'
import { CINEMA_RECORDED } from '../src/sim/moves.ts'
import { desk, fighting } from './sound.ts'

test('the announcer names Grok, his finisher and his win', () => {
  const bank: unknown = JSON.parse(readFileSync('public/audio/bank.json', 'utf8'))
  assert.ok(validIndex(bank))
  const M = desk(new Set(Object.keys(bank.sounds))),
    show = createStageSound(M),
    m = fighting('grok')
  m.scenes = CINEMA_RECORDED
  show.menu('versus', { names: ['sable', 'grok'] }, 0)
  show.update(m, 4)
  show.hear('finisher', { id: 'horizon', name: 'horizon', side: 1, recorded: true }, 5)
  show.hear('win', { side: 1, perfect: false }, 20)
  for (const n of ['call_grok', 'call_horizon', 'call_grokwins']) assert.ok(M.played.includes(n), n)
})

test('the motor of Grok starts at another place each time and stays inside its take', () => {
  const M = desk()
  let r = 0
  M.r = () => r
  for (const kind of ['effort_light', 'effort_heavy', 'jump', 'pain_heavy', 'ko', 'shout', 'win'])
    for (r of [0, 0.99]) {
      hum(M, kind, 0, 0, 0)
      const { from = 0, last = 0 } = M.last.crane
      assert.ok(from > 0 && from + last < 3.2, `${kind} ends at ${from + last}`)
    }
  r = 0
  hum(M, 'effort_light', 0, 0, 0)
  const a = M.last.crane.from
  r = 0.9
  hum(M, 'effort_light', 1, 0, 0)
  assert.notEqual(M.last.crane.from, a)
})
