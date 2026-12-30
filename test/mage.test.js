import test from 'node:test'
import assert from 'node:assert/strict'
import { Match, IN } from '../src/sim/match.js'
import { FIGHTERS, FREE_RULES } from '../src/sim/moves.js'
import { keysOf, moveList } from '../src/sim/frames.js'
import { duel } from './duel.js'

const { A, B, C, L, R, D, S, T, G } = IN
function fight({ side = 0, foe = 'mako', gap = 1.1, rules = {} } = {}) {
  const pair = side ? [foe, 'ranger'] : ['ranger', foe]
  const events = [], m = new Match(...pair, { send: (name, data) => events.push([name, data]) }, rules)
  m.start(); m.fight()
  m.f.forEach((f, i) => { f.x = f.prevX = (i ? .5 : -.5) * gap })
  const step = (a = 0, b = 0) => side ? m.step(b, a) : m.step(a, b)
  const heard = name => events.filter(([key]) => key === name).map(([, data]) => data)
  return { m, p: m.f[side], q: m.f[1 - side], step, heard }
}

test('Dawn Mage keeps her kit in either cast and charges a bolt on the clean four-button string', () => {
  for (const rules of [{}, FREE_RULES]) for (const side of [0, 1]) for (const foe of ['sable', 'mako', 'ranger']) {
    const { p, q, step, heard } = fight({ side, foe, rules })
    assert.deepEqual([p.who, p.kit, p.d.name, p.d.presentation], ['sable', 'ranger', 'DAWN MAGE', 'ranger'])
    const back = side ? R : L
    assert.equal(keysOf('bS', p.face), back | S)
    const buttons = [A, A | B, C, back | S]
    for (let t = 0; t < 145; t++) step(buttons[t])
    const hits = heard('hit')
    assert.deepEqual(heard('swing').map(e => e.move), ['A', 'B', 'C', 'bS'])
    assert.deepEqual(hits.map(e => e.combo), [1, 2, 3, 4])
    assert.equal(hits[3].signature, true)
    assert.equal(heard('shot')[0].dir, side ? -1 : 1)
    assert.ok(p.free && q.hp < q.max - 250)
    assert.equal(p.d.moves.bS, FIGHTERS.ranger.moves.bS)
    assert.equal(p.d.moves.bS.signature, undefined)
  }
})

test('jab repeats from partial recovery, holding a key never repeats and a parry clears the string', () => {
  const jab = fight(), held = fight(), parry = fight()
  let short = null
  for (let t = 0; t < 80; t++) {
    jab.step(t === 0 || t === 2 ? A : 0)
    if (jab.p.id === 'AA') short = jab.p.stroke
    held.step(A)
    parry.step(t === 0 ? A | B | C : 0, t >= 5 ? R : 0)
  }
  const hits = jab.heard('hit')
  assert.deepEqual(hits.map(e => e.move), ['A', 'AA'])
  assert.ok(short.compact && short.linked && short.at >= 11 && hits[1].dmg < hits[0].dmg)
  assert.equal(held.heard('swing').length, 1)
  assert.equal(parry.heard('parry').length, 1)
  assert.equal(parry.heard('swing').length, 1)
})

test('back casts, forward kicks, down rolls and simultaneous lightning cancels in a mirror', () => {
  const list = moveList('ranger')
  assert.deepEqual(list.moves.find(m => m.id === 'bS').keys, ['back', 'S'])
  for (const side of [0, 1]) {
    const back = side ? R : L, forward = side ? L : R
    const kick = fight({ side }), roll = fight({ side, foe: 'ranger' }), bolt = fight({ side, gap: 2.8 })
    kick.step(forward | S)
    assert.equal(kick.p.id, 'fS')
    for (let t = 0; t < 90; t++) {
      roll.step(t === 0 ? D | S : 0, t === 2 ? A : 0)
      bolt.step(t === 0 ? back | S : 0, forward)
    }
    assert.equal(roll.heard('hit').length, 0)
    assert.equal(bolt.heard('shot')[0].signature, false)
    assert.equal(bolt.heard('block').length, 1)
  }
  const mirror = fight({ foe: 'ranger', gap: 4 })
  mirror.step(L | S, R | S)
  for (let t = 0; t < 90; t++) mirror.step()
  assert.equal(mirror.heard('burst').length, 1)
  assert.equal(mirror.heard('hit').length, 0)
})

test('throws and supers resolve on stage for both fighters without paired takes', () => {
  for (const side of [0, 1]) for (const key of [G, T]) {
    const { m, p, q, step, heard } = fight({ gap: .9, rules: { scenes: {} } })
    m.f[side].meter = 3
    step(side ? 0 : key, side ? key : 0)
    for (let t = 0; t < 180; t++) step()
    assert.equal(heard('cinema').length, 0)
    assert.equal(heard('hit').length, 1)
    assert.ok(p.free && q.free)
    const victim = m.f[1 - side]
    assert.ok(victim.hp < victim.max)
    if (key === T) {
      assert.equal(heard('super')[0].kit, m.f[side].kit)
      assert.ok(m.f[side].meter < 1)
      if (!side) assert.equal(heard('shot')[0].signature, true)
    }
  }
})

test('a travelling grab stops on contact even though it has no strike frames', () => {
  const { p, step, heard } = fight({ foe: 'bram', gap: 1.4, rules: { scenes: {} } })
  step(0, L | S)
  for (let t = 0; t < 180; t++) step()
  assert.equal(heard('throw').length, 1)
  assert.equal(heard('hit').length, 1)
  assert.ok(p.free && p.hp < p.max)
})

test('a missed jab cannot charge the follow-up, even when the cross and hook connect', () => {
  const { step, heard } = fight({ gap: 2 })
  const keys = [A, B, C, L | S]
  for (let t = 0; t < 140; t++) step(keys[t])
  assert.deepEqual(heard('hit').map(hit => hit.move), ['B', 'C', 'shot'])
  assert.equal(heard('shot')[0].signature, false)
})

test('CPU matches complete on each side and in a mirror across round transitions', () => {
  for (const rules of [{}, FREE_RULES]) for (const [a, b] of [['ranger', 'mako'], ['sable', 'ranger'], ['ranger', 'ranger']]) {
    const game = duel({ who: a, seed: 83, level: 3 }, { who: b, seed: 109, level: 4 }, { rules })
    assert.ok(game.match && game.round >= 2)
    assert.equal(game.f[game.winner].wins, 2)
    for (const f of game.f) assert.ok(Number.isFinite(f.x + f.y + f.hp + f.meter))
  }
})

test('down + special rolls and down + meter launches with Dawn’s uppercut on both sides', () => {
  for (const rules of [{}, FREE_RULES]) for (const side of [0, 1]) {
    const roll = fight({side, rules})
    roll.p.meter = 1
    roll.step(D | S)
    assert.equal(roll.p.def.motion, 'roll')
    assert.equal(roll.p.meter, 1)
    const launch = fight({side, rules})
    launch.p.meter = 1
    launch.step(D | T)
    assert.equal(launch.p.id, 'dS+')
    assert.equal(launch.p.def.motion, 'upper')
    assert.equal(launch.p.def.hits[0].dmg, 122)
    assert.equal(launch.p.meter, 0)
    assert.ok(moveList('ranger').moves.some(m => m.id === 'dS+' && m.title === 'Rising uppercut'))
  }
})
