import { ear } from './ring.ts'
import { present } from './present.ts'
import type { ClipChoice } from '../src/anim/choose.ts'
import type { At } from '../src/events.ts'
import type { FighterState } from '../src/sim/types.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { Match } from '../src/sim/match.ts'
import { IN } from '../src/sim/limits.ts'
import { FIGHTERS, FREE_RULES } from '../src/sim/moves.ts'
import { keysOf, moveList } from '../src/sim/frames.ts'
import { duel } from './duel.ts'
import { driver } from '../ranger/ranger.ts'
import { Animator } from '../src/anim/animator.ts'
import { skeleton } from '../ranger/skeleton.ts'
import * as base from '../src/anim/sable.ts'
import { JUMPS } from '../ranger/jumps.ts'

const { A, B, C, L, R, D, S, T, G } = IN
function fight({ side = 0, foe = 'mako', gap = 1.1, rules = {} } = {}) {
  const pair = side ? [foe, 'ranger'] : ['ranger', foe]
  const events = ear(),
    m = new Match(pair[0], pair[1], events, rules)
  m.start()
  m.fight()
  m.f.forEach((f, i) => {
    f.x = f.prevX = (i ? 0.5 : -0.5) * gap
  })
  const step = (a = 0, b = 0) => (side ? m.step(b, a) : m.step(a, b))
  const heard = events.of.bind(events)
  return { m, p: m.f[side], q: m.f[1 - side], step, heard }
}

test('Dawn Mage keeps her kit in either cast and charges a bolt on the clean four-button string', () => {
  for (const rules of [{}, FREE_RULES])
    for (const side of [0, 1])
      for (const foe of ['sable', 'mako', 'ranger']) {
        const { p, q, step, heard } = fight({ side, foe, rules })
        assert.deepEqual([p.who, p.kit, p.d.name, p.d.presentation], ['sable', 'ranger', 'DAWN MAGE', 'ranger'])
        const back = side ? R : L
        assert.equal(keysOf('bS', p.face), back | S)
        const buttons = [A, A | B, C, back | S]
        for (let t = 0; t < 145; t++) step(buttons[t])
        const hits = heard('hit')
        assert.deepEqual(
          heard('swing').map((e) => e.move),
          ['A', 'B', 'C', 'bS'],
        )
        assert.deepEqual(
          hits.map((e) => e.combo),
          [1, 2, 3, 4],
        )
        assert.equal(hits[3].signature, true)
        assert.equal(heard('shot')[0].dir, side ? -1 : 1)
        assert.ok(p.free && q.hp < q.max - 250)
        assert.equal(p.d.moves.bS, FIGHTERS.ranger.moves.bS)
        assert.equal(p.d.moves.bS.signature, undefined)
      }
})

test('the string ends in the charged bolt as well when the button is kept down or her ball hangs in the air', () => {
  for (const side of [0, 1])
    for (const [kept, ball] of [
      [true, false],
      [false, true],
      [true, true],
    ]) {
      const { m, p, step, heard } = fight({ side }),
        back = side ? R : L,
        buttons = [A, A | B, C, back | S]
      if (ball)
        m.shots.push({
          ...p.d.moves.bSS.shots[0],
          side,
          who: p.who,
          hot: false,
          x: side ? 3 : -3,
          prevX: 0,
          y: 1.6,
          dir: side ? 1 : -1,
          t: 0,
          id: 99,
        })
      for (let t = 0; t < 145; t++) step(buttons[t] ?? (kept && t < 90 ? back | S : 0))
      assert.deepEqual(
        heard('hit').map((e) => e.combo),
        [1, 2, 3, 4],
      )
      assert.equal(heard('hit')[3].signature, true)
      assert.equal(heard('hit')[3].source, 'bS')
      assert.equal(heard('grow').length, 0)
    }
})

test('jab repeats from partial recovery, holding a key never repeats and a parry clears the string', () => {
  const jab = fight(),
    held = fight(),
    parry = fight()
  let short = null
  for (let t = 0; t < 80; t++) {
    jab.step(t === 0 || t === 2 ? A : 0)
    if (jab.p.id === 'AA') short = jab.p.stroke
    held.step(A)
    parry.step(t === 0 ? A | B | C : 0, t >= 5 ? R : 0)
  }
  const hits = jab.heard('hit')
  assert.deepEqual(
    hits.map((e) => e.move),
    ['A', 'AA'],
  )
  assert.ok(short && short.compact && short.linked && short.at >= 11 && hits[1].dmg < hits[0].dmg)
  assert.equal(held.heard('swing').length, 1)
  assert.equal(parry.heard('parry').length, 1)
  assert.equal(parry.heard('swing').length, 1)
})

test('back casts, forward kicks, down rolls and simultaneous lightning cancels in a mirror', () => {
  const list = moveList('ranger')
  assert.deepEqual(list.moves.find((m) => m.id === 'bS')?.keys, ['back', 'S'])
  for (const side of [0, 1]) {
    const back = side ? R : L,
      forward = side ? L : R
    const kick = fight({ side }),
      roll = fight({ side, foe: 'ranger' }),
      bolt = fight({ side, gap: 2.8 })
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
  for (const side of [0, 1])
    for (const key of [G, T]) {
      const { m, p, q, step, heard } = fight({ gap: 0.9, rules: { scenes: {} } })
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
  assert.deepEqual(
    heard('hit').map((hit) => hit.move),
    ['B', 'C', 'shot'],
  )
  assert.equal(heard('shot')[0].signature, false)
})

test('CPU matches complete on each side and in a mirror across round transitions', () => {
  for (const rules of [{}, FREE_RULES])
    for (const [a, b] of [
      ['ranger', 'mako'],
      ['sable', 'ranger'],
      ['ranger', 'ranger'],
    ]) {
      const game = duel({ who: a, seed: 83, level: 3 }, { who: b, seed: 109, level: 4 }, { rules })
      assert.ok(game.match && game.round >= 2)
      assert.equal(game.f[game.winner].wins, 2)
      for (const f of game.f) assert.ok(Number.isFinite(f.x + f.y + f.hp + f.meter))
    }
})

test('down + special rolls and down + meter launches with Dawn’s uppercut on both sides', () => {
  for (const rules of [{}, FREE_RULES])
    for (const side of [0, 1]) {
      const roll = fight({ side, rules })
      roll.p.meter = 1
      roll.step(D | S)
      assert.equal(roll.p.def?.motion, 'roll')
      assert.equal(roll.p.meter, 1)
      const launch = fight({ side, rules })
      launch.p.meter = 1
      launch.step(D | T)
      assert.equal(launch.p.id, 'dS+')
      assert.equal(launch.p.def?.motion, 'upper')
      assert.equal(launch.p.def?.hits[0].dmg, 122)
      assert.equal(launch.p.meter, 0)
      assert.ok(moveList('ranger').moves.some((m) => m.id === 'dS+' && m.title === 'Rising uppercut'))
    }
})

test('late in a match her knees still go on giving after a landing', () => {
  const clips = Object.fromEntries(Object.entries(JUMPS).map(([name, c]) => [name, { end: present(c.keys.at(-1))[0] }]))
  for (const wait of [0, 400]) {
    const { m, p, q, step } = fight({ gap: 3 }),
      h = driver(0, { clips }, {}),
      seen: [FighterState, ClipChoice][] = []
    const go = (key: number, n: number) => {
      for (let i = 0; i < n; i++) {
        step(key)
        seen.push([p.state, h.choose(h, p, 1, 1, q)])
      }
    }
    go(0, wait)
    m.time = 99
    go(IN.U, 1)
    go(0, 60)
    const down = seen.findIndex(([s]) => s === 'land'),
      after = seen.slice(down),
      kept = after.filter(([s, o]) => s === 'idle' && o.name !== 'idle')
    assert.ok(down > 0 && kept.length > 2, `after ${wait} steps the landing goes on for ${kept.length}`)
    let last = -1
    for (const [, o] of after) {
      if (o.name === 'idle') break
      assert.ok(o.t > last && o.t < last + 2.01, `${last} to ${o.t}`)
      last = o.t
    }
    assert.equal(present(seen.at(-1))[1].name, 'idle')
  }
})

test('a computer that draws every fourth step still shows her landing', () => {
  const clips = Object.fromEntries(Object.entries(JUMPS).map(([name, c]) => [name, { end: present(c.keys.at(-1))[0] }]))
  for (let late = 0; late < 4; late++) {
    const { p, q, step } = fight({ gap: 3 }),
      h = driver(0, { clips }, {}),
      seen = []
    for (let i = 0; i < 70; i++) {
      step(i < 3 ? IN.U : 0)
      if (i % 4 === late) seen.push(h.choose(h, p, 1, 4, q).name)
    }
    assert.ok(seen.includes('land'), `${late}: ${seen.join(' ')}`)
    assert.equal(seen.at(-1), 'idle')
  }
})

test('off the floor again she lies in the air as she lay on it, and against the wall she comes upright without rising', () => {
  const clips = Object.fromEntries(
    ['float', 'floatDown', 'floatSpin', 'floatTrip', 'wall', 'down', 'idle'].map((name) => [name, { end: 100 }]),
  )
  const fly = (set: At & { vx: number; vy: number; bounceV?: number; wallable?: boolean; walled?: boolean }) => {
    const { p, q, step } = fight({ gap: 3 }),
      h = driver(0, { clips }, {}),
      seen = []
    p.go('float')
    Object.assign(p, set, { prevX: set.x, prevY: set.y, vy0: 4.6, top: 1.2, hitDir: -1 })
    for (let i = 0; i < 80 && p.state !== 'down'; i++) {
      step(0)
      seen.push({ ...h.choose(h, p, 1, 1, q), state: p.state, bounced: p.bounced, rules: p.y })
    }
    return seen
  }
  const back = fly({ x: 0, y: 1.1, vx: -1, vy: 1, bounceV: 3 }).filter((o) => o.state === 'float'),
    first = back.findIndex((o) => o.bounced)
  assert.ok(first > 5 && back.length - first > 8)
  for (let i = first; i < back.length; i++) {
    assert.ok(back[i].t >= 86, `${i}: ${back[i].t}`)
    if (i > first) assert.ok(Math.abs(back[i].t - back[i - 1].t) < 8, `${back[i - 1].t} to ${back[i].t}`)
  }
  assert.ok(back[first].blend >= 5)
  const wall = fly({ x: -3.4, y: 0.7, vx: -5, vy: 2.4, wallable: true, walled: false }).filter(
    (o) => o.state === 'wall',
  )
  assert.ok(wall.length > 10)
  assert.ok(wall[0].blend > 5)
  for (const o of wall) assert.ok(Math.abs(present(o.y) - Math.max(0, o.rules - 0.7)) < 1e-9, `${o.y} for ${o.rules}`)
  const { p, q } = fight({ gap: 3 }),
    h = driver(0, { clips }, {})
  p.go('float')
  Object.assign(p, { y: 1.2, prevY: 1.2, vy0: 4.6, top: 1.2 })
  h.choose(h, p, 1, 1, q)
  p.go('wall')
  Object.assign(p, { y: 1, prevY: 1.2 })
  assert.ok(Math.abs(present(h.choose(h, p, 0.5, 1, q).y) - 0.4) < 1e-9, 'halfway between two steps she is halfway')
})

test('the flip flows out of an airborne kick and reaches its own pose before hit stop', () => {
  for (const df of [0.5, 1, 2]) {
    const { p, q } = fight()
    const anim = new Animator(skeleton, base),
      h = driver(0, anim, {})
    function show(move: string, frame: number, step = df) {
      if (p.move !== move) p.go('attack', { id: move, move, y: 1, prevY: 1, vy: 1 })
      Object.assign(p, { pf: frame - 1, f: frame })
      const pose = h.choose(h, p, 1, step, q)
      h.clip = pose.name
      anim.play({ ...pose, df: step, y: p.y })
      return pose
    }
    assert.equal(show('jC', 1).blend, 2.5)
    show('jA', 6)
    assert.equal(show('jC', 1).blend, 2.5)
    show('jB', 11)
    const hit = p.d.moves.jC.hits[0].from
    for (let t = 0; t < hit; t += df) {
      assert.equal(show('jC', t + 1).t, t)
      assert.equal(anim.age, t + df)
      assert.equal(anim.blend, 4.5)
    }
    show('jC', hit + 1, 0)
    assert.deepEqual(anim.v, anim.raw)
    show('jB', 11)
    h.seen = false
    assert.equal(show('jC', 1).blend, 2.5)
  }
})
