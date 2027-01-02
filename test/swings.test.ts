import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { validIndex } from '../src/audio/bank.ts'
import { createStageSound } from '../src/audio/conductor.ts'
import { outfit } from '../src/audio/wear.ts'
import { createEvents } from '../src/events.ts'
import { beginMove } from '../src/sim/attack.ts'
import { Match } from '../src/sim/match.ts'
import { CINEMA_RECORDED } from '../src/sim/moves.ts'
import { desk } from './sound.ts'

function soundsIn(file: string): string[] {
  const data: unknown = JSON.parse(readFileSync('public/audio/' + file, 'utf8'))
  assert.ok(validIndex(data), file)
  return Object.keys(data.sounds)
}
const first = soundsIn('bank.json'),
  all = new Set([...first, ...soundsIn('cast.json')]),
  GUESTS = ['flint', 'bram', 'vesper', 'wren', 'ranger'],
  BORROWED = ['chain_air', 'blade_air']

function strike(kit: string, move: string, names: Set<string>) {
  const events = createEvents(),
    M = desk(names),
    show = createStageSound(M),
    m = new Match(kit, 'sable', events),
    hits: number[] = []
  let t = 1
  m.scenes = CINEMA_RECORDED
  m.phase = 'fight'
  m.time = 5940
  for (const f of m.f) f.hp = f.max = 1000
  m.f[1].x = m.f[1].prevX = m.f[0].x + 1.1
  show.update(m, t)
  M.sounds.length = 0
  events.on('hit', () => hits.push(t))
  events.on('swing', (e) => show.hear('swing', e, t))
  beginMove(m, m.f[0], move)
  for (let i = 0; i < 60; i++) {
    t += 1 / 60
    m.step(0, 0)
    show.update(m, t)
  }
  return { sounds: M.sounds, hits }
}

test('a heavy swing of a guest carries a sound of their own, loudest when it lands', () => {
  for (const kit of GUESTS) {
    const { sounds, hits } = strike(kit, 'C', all),
      own = sounds.filter((s) => s.name === `${kit}_air`)
    assert.equal(own.length, 1, `${kit}: ${sounds.map((s) => s.name).join()}`)
    assert.ok(hits.length, `${kit} lands`)
    const loudest = own[0].at + 0.09 - (own[0].from ?? 0)
    assert.ok(Math.abs(loudest - hits[0]) < 0.035, `${kit}: loudest at ${loudest}, lands at ${hits[0]}`)
    assert.ok(!sounds.some((s) => BORROWED.includes(s.name)), kit)
  }
})

test('a light swing stays a plain whoosh, and Mako and Sable keep chain and blade', () => {
  for (const kit of GUESTS) assert.ok(!strike(kit, 'dA', all).sounds.some((s) => s.name.endsWith('_air')), kit)
  for (const [kit, move, sound] of [
    ['mako', 'C', 'chain_air'],
    ['sable', 'fS', 'blade_air'],
  ])
    assert.ok(
      strike(kit, move, all).sounds.some((s) => s.name === sound),
      kit,
    )
})

test('until the file of a fighter is there, a heavy swing is only the whoosh', () => {
  for (const kit of GUESTS) {
    const names = strike(kit, 'C', new Set(first)).sounds.map((s) => s.name)
    assert.ok(names.some((n) => n.startsWith('whoosh_')) && !names.includes(`${kit}_air`), `${kit}: ${names.join()}`)
  }
})

test('a body falls and is thrown in what it wears', () => {
  for (const kit of ['grok', 'flint', 'bram', 'ranger']) {
    const M = desk(all),
      show = createStageSound(M),
      m = new Match('bram', kit, createEvents()),
      w = outfit(kit, '', true)
    m.scenes = CINEMA_RECORDED
    m.phase = 'fight'
    show.update(m, 1)
    M.played.length = 0
    show.hear('land', { side: 1, x: 0, fall: true, heavy: false }, 2)
    assert.ok(
      ['fall', w.big.mid].every((n) => M.played.includes(n)),
      `${kit} falls: ${M.played.join()}`,
    )
    M.played.length = 0
    show.hear('throw', { side: 0, x: 0, y: 1.1 }, 3)
    assert.ok(M.played.includes(w.mid), `${kit} is thrown: ${M.played.join()}`)
  }
})
