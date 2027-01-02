import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'
import { createCast, validIndex, type Bank, type BankIndex } from '../src/audio/bank.ts'
import { createStageSound } from '../src/audio/conductor.ts'
import { idOf } from '../src/audio/menus.ts'
import { outfit, partOf, WEAR, type Outfit } from '../src/audio/wear.ts'
import { ROSTER } from '../src/fighter/roster.ts'
import { CINEMA_RECORDED } from '../src/sim/moves.ts'
import { desk, fighting, impact } from './sound.ts'

function readIndex(file: string): BankIndex {
  const data: unknown = JSON.parse(readFileSync('public/audio/' + file, 'utf8'))
  assert.ok(validIndex(data), file)
  return data
}

const bank = readIndex('bank.json'),
  cast = readIndex('cast.json'),
  names = new Set(Object.keys(bank.sounds)),
  GUESTS = ['flint', 'bram', 'vesper', 'wren', 'ranger']

function soundsOf(w: Outfit): string[] {
  const own = [w.high, w.mid, w.low, w.big.high, w.big.mid, w.big.low]
  return [...own, w.guard, w.foot, w.stone, w.jump, w.land, w.loose, w.tool, w.ring.name, ...(w.air ? [w.air] : [])]
}

test('every fighter of the roster has an outfit, and every sound of it is in the bank', () => {
  for (const id of ROSTER) assert.ok(id in WEAR, id)
  for (const [id, w] of Object.entries(WEAR)) for (const n of soundsOf(w)) assert.ok(names.has(n), `${id} wears ${n}`)
})

test('no two fighters sound the same when they are hit in the body', () => {
  const bodies = ROSTER.map((id) => outfit(id, '', true).mid),
    heavy = ROSTER.map((id) => outfit(id, '', true).big.mid)
  assert.equal(new Set(bodies).size, ROSTER.length, bodies.join())
  assert.equal(new Set(heavy).size, ROSTER.length, heavy.join())
})

test('a fighter who has not struck yet already sounds like themselves when they are hit', () => {
  for (const id of ROSTER) {
    const M = desk(names),
      show = createStageSound(M),
      m = fighting(id)
    m.scenes = CINEMA_RECORDED
    show.update(m, 1)
    for (const level of ['high', 'mid', 'low'] as const)
      for (const kind of ['light', 'heavy'] as const) {
        M.played.length = 0
        show.hear('hit', impact({ kind, level }), 2)
        const w = outfit(id, '', true),
          expected = kind === 'light' ? w[partOf(level)] : w.big[partOf(level)]
        assert.ok(M.played.includes(expected), `${id} ${level} ${kind}: ${M.played.join()}`)
      }
  }
})

test('whoever wins walks away in their own shoes, also when both move alike', () => {
  for (const pair of [
    ['wren', 'sable'],
    ['wren', 'vesper'],
    ['vesper', 'wren'],
  ])
    for (const [side, open] of [
      [0, false],
      [1, false],
      [0, true],
      [1, true],
    ] as const) {
      const M = desk(open ? new Set([...names, 'falls']) : names),
        show = createStageSound(M),
        m = fighting(pair[1]),
        { foot, stone } = outfit(pair[side], '', true),
        own = open ? stone : foot
      m.f[0].kit = pair[0]
      show.update(m, 1)
      show.hear('win', { side, perfect: false }, 2)
      M.played.length = 0
      show.hear('cue', { name: 'whip', x: 0 }, 2.5)
      for (let t = 2.6; t < 6; t += 0.1) show.update(m, t)
      assert.ok(M.played.includes(own), `${pair[side]} on side ${side}: ${M.played.join()}`)
    }
})

test('a heavy step on the way in belongs to whoever walks in, on either side', () => {
  for (const side of [0, 1]) {
    const M = desk(names),
      show = createStageSound(M),
      m = fighting(side ? 'mako' : 'sable')
    if (!side) {
      m.f[0].who = 'mako'
      m.f[0].kit = 'bram'
    }
    show.update(m, 1)
    show.hear('cue', { name: 'chain', x: 0 }, 2)
    M.played.length = 0
    show.hear('cue', { name: 'stomp', x: 0 }, 2.5)
    for (let t = 2.6; t < 5; t += 0.1) show.update(m, t)
    assert.ok(M.played.includes('step_mako') && !M.played.includes('step_sable'), `side ${side}: ${M.played.join()}`)
  }
})

test('each guest has a voice in a file of its own, and the announcer knows every name', () => {
  for (const id of GUESTS) {
    for (const kind of [
      'effort_light',
      'effort_heavy',
      'pain_light',
      'pain_heavy',
      'shout',
      'ko',
      'win',
      'jump',
      'land_hurt',
    ])
      for (const [file] of cast.sounds[`${id}_${kind}`] ?? [['missing']])
        assert.equal(file, `voice_${id}1`, `${id} ${kind}`)
    assert.ok(!names.has(`${id}_win`), 'the voice does not weigh on the first load')
  }
  for (const id of ROSTER) for (const n of [`call_${id}`, `call_${id}wins`]) assert.ok(names.has(n), n)
  for (const f of cast.files) assert.ok(existsSync('public/audio/' + f.url), f.url)
})

test('the announcer finds the fighter behind the words on the versus picture', () => {
  assert.deepEqual('Dawn Mage against GROK'.split(' against ').map(idOf), ['ranger', 'grok'])
})

test('a fighter cries with their own voice once it is there, and with a borrowed one until then', () => {
  for (const [known, pain, wins] of [
    [names, 'mako_pain_heavy', 'mako_win'],
    [new Set([...names, ...Object.keys(cast.sounds)]), 'flint_pain_heavy', 'flint_win'],
  ] as const) {
    const M = desk(known),
      show = createStageSound(M),
      m = fighting('flint')
    M.r = () => 0
    m.scenes = CINEMA_RECORDED
    show.update(m, 1)
    show.hear('hit', impact({ kind: 'heavy', level: 'mid' }), 2)
    assert.ok(M.played.includes(pain), M.played.join())
    show.hear('win', { side: 1, perfect: false }, 9)
    assert.ok(M.played.includes('call_flintwins') && M.played.includes(wins), M.played.join())
  }
})

test('only the voices of the two fighters are loaded, and a phone lets go of the ones it no longer needs', async () => {
  const asked: string[] = [],
    web = globalThis.fetch,
    page = Object.getOwnPropertyDescriptor(globalThis, 'window'),
    buffer = { getChannelData: () => new Float32Array(10), sampleRate: 24000, numberOfChannels: 1, length: 10 }
  class Decoder {
    decodeAudioData() {
      return Promise.resolve(buffer)
    }
  }
  globalThis.fetch = (input) => {
    const name = (typeof input === 'string' ? input : 'url' in input ? input.url : input.href).split('?')[0]
    asked.push(name)
    return Promise.resolve(new Response(name.endsWith('.json') ? JSON.stringify(cast) : new ArrayBuffer(8)))
  }
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { OfflineAudioContext: Decoder } })
  try {
    for (const small of [false, true]) {
      const held: Bank = { files: {}, sounds: {} },
        invite = createCast('', small)
      asked.length = 0
      await invite(held, ['sable', 'flint'])
      await invite(held, ['sable', 'flint'])
      assert.deepEqual(asked, ['cast.json', 'voice_flint1.webm'])
      assert.equal(held.sounds.flint_ko.length, 2)
      await invite(held, ['wren', 'sable'])
      assert.ok(held.sounds.wren_ko)
      assert.equal('flint_ko' in held.sounds, !small)
      assert.equal('voice_flint1' in held.files, !small)
    }
  } finally {
    globalThis.fetch = web
    if (page) Object.defineProperty(globalThis, 'window', page)
    else Reflect.deleteProperty(globalThis, 'window')
  }
})
