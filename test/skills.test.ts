// @ts-nocheck
import * as THREE from 'three'
import test from 'node:test'
import assert from 'node:assert/strict'
import { hurtBox } from '../src/sim/boxes.ts'
import { playScene } from '../src/sim/throws.ts'
import { petrify } from '../src/sim/statues.ts'
import { clearProps } from '../src/sim/props.ts'
import { beginMove } from '../src/sim/attack.ts'
import { Match } from '../src/sim/match.ts'
import { IN, EDGE, STATUE, CRANE } from '../src/sim/limits.ts'
import { away } from '../src/sim/fighter.ts'
import { FIGHTERS, FREE_RULES } from '../src/sim/moves.ts'
import { keysOf, frameData, moveList } from '../src/sim/frames.ts'
import { createAI } from '../src/game/ai.ts'
import { Craft, ROCK, coat, isRock } from '../src/fighter/shared/craft.ts'
import { duel } from './duel.ts'
import { Skills } from '../src/view/skills.ts'

const ear = () => {
  const heard = []
  return {
    heard,
    send: (name, data) => heard.push({ name, ...data }),
    of(name) {
      return heard.filter((e) => e.name === name)
    },
  }
}
function ring(who, foe, { side = 0, gap = 2, at = null, meter = 0, training = false, ...rules } = {}) {
  const ev = ear(),
    m = new Match(side ? foe : who, side ? who : foe, ev, { training, ...rules })
  m.start(1)
  m.fight()
  const me = m.f[side],
    o = m.f[1 - side],
    s = side ? 1 : -1,
    x = at ?? (s * gap) / 2
  me.x = me.prevX = x
  o.x = o.prevX = x - s * gap
  me.face = -s
  o.face = s
  me.meter = meter
  ev.heard.length = 0
  const step = (a = 0, b = 0) => (side ? m.step(b, a) : m.step(a, b))
  return {
    ev,
    m,
    me,
    o,
    step,
    press: (id, b = 0) => step(keysOf(id, me.face), b),
    back: () => (o.face > 0 ? IN.L : IN.R),
    fwd: () => (o.face > 0 ? IN.R : IN.L),
  }
}
const until = (r, done, a = () => 0, b = () => 0, most = 240) => {
  let n = 0
  while (!done() && n++ < most) r.step(a(n), b(n))
  assert.ok(n < most, 'it never happened')
  return n
}
const both = (name, fn) => {
  for (const side of [0, 1]) test(`${name} (${side ? 'from the right' : 'from the left'})`, () => fn(side))
}

test('back and the special button is theirs, and nobody else gets it by accident', () => {
  for (const [who, name] of [
    ['sable', 'VANISH'],
    ['flint', 'HEADSTONE'],
    ['vesper', 'GROUNDFIRE'],
    ['mako', 'DROP FORGE'],
    ['bram', 'DRAGLINE'],
    ['wren', 'HOTFOOT'],
  ]) {
    for (const id of ['bS', 'bS+']) {
      const r = ring(who, 'mako', { meter: id === 'bS' ? 0 : 1 })
      r.press(id)
      assert.equal(r.me.id, id)
      assert.equal(FIGHTERS[who].moves[id].name, name)
    }
    const r = ring(who, 'mako', { meter: 3 })
    r.press('bS+')
    assert.equal(r.me.id, 'T')
    const list = moveList(who).moves.filter((d) => /^bS/.test(d.id))
    assert.deepEqual(
      list.map((d) => d.id),
      ['bS', 'bS+'],
    )
    assert.ok(list.every((d) => d.title === name && d.keys[0] === 'back' && d.start > 0 && d.total > 0))
  }
  const r = ring('ranger', 'mako', { meter: 1 })
  r.press('bS+')
  assert.equal(r.me.id, 'bS+')
  assert.deepEqual(
    moveList('ranger')
      .moves.filter((d) => /^bS/.test(d.id))
      .map((d) => d.title),
    ['Lightning Bolt', 'Ball Lightning', 'Ball Lightning'],
  )
  assert.deepEqual(moveList('ranger').moves.find((d) => d.id === 'bSS').keys, ['back', 'hold', 'S'])
})

both('she burns up, is gone, and cuts into their back', (side) => {
  const r = ring('sable', 'mako', { side, gap: 2.4 }),
    was = r.me.x,
    way = r.me.face
  r.press('bS')
  const d = r.me.def,
    [from, to] = d.gone
  const t0 = until(r, () => away(r.me))
  assert.equal(t0, from - 1)
  assert.deepEqual(
    r.ev.of('vanish').map((e) => [e.side, e.x]),
    [[side, was]],
  )
  assert.equal(hurtBox(r.m, r.me), null)
  const n = until(r, () => !away(r.me))
  assert.equal(n, to - from)
  assert.equal(r.ev.of('appear').length, 1)
  assert.ok(Math.abs(r.me.x - (r.o.x + way * d.behind)) < 1e-9, 'behind the back')
  assert.equal(r.me.prevX, r.me.x)
  assert.equal(r.me.face, -way)
  until(r, () => r.ev.of('hit').length)
  const [h] = r.ev.of('hit')
  assert.equal(h.by, side)
  assert.equal(h.dmg, d.hits[0].dmg)
  assert.equal(h.dir, -way)
})
both('before she is gone anything stops her, while she is gone nothing does', (side) => {
  const early = ring('sable', 'mako', { side, gap: 1.1 })
  early.step(keysOf('bS', early.me.face), IN.A)
  until(early, () => early.ev.of('hit').length)
  assert.equal(early.me.state, 'hit')
  assert.equal(early.ev.of('vanish').length, 0)
  for (const [foe, id, gap, wait] of [
    ['mako', 'C', 1.1, 2],
    ['mako', 'G', 1.0, 9],
    ['vesper', 'S', 1.6, 0],
  ]) {
    const r = ring('sable', foe, { side, gap })
    r.press('bS')
    for (let i = 0; i < wait; i++) r.step()
    r.step(0, keysOf(id, r.o.face))
    assert.equal(r.o.id, id)
    until(r, () => !away(r.me) && r.ev.of('appear').length)
    assert.equal(r.ev.of('hit').filter((e) => e.side === side).length + r.ev.of('throw').length, 0, id)
    assert.equal(r.me.hp, r.me.max)
  }
})
both('nobody pushes who is not there', (side) => {
  const r = ring('sable', 'mako', { side, gap: 0.75 })
  r.press('bS')
  until(r, () => away(r.me))
  const x = r.me.x,
    way = r.o.face
  let through = false
  while (away(r.me)) {
    r.step(0, way > 0 ? IN.R : IN.L)
    if (away(r.me)) {
      assert.equal(r.me.x, x)
      assert.equal(r.o.face, way, 'who cannot be seen is not looked at')
    }
    if (Math.abs(r.o.x - x) < 0.6) through = true
  }
  assert.ok(through)
})
both('with a wall behind them she comes out on the side that has room', (side) => {
  const s = side ? -1 : 1,
    r = ring('sable', 'mako', { side, gap: 1.6, at: s * (EDGE - 1.7) })
  r.press('bS')
  until(r, () => r.ev.of('appear').length)
  assert.ok(Math.abs(r.me.x) <= EDGE)
  assert.ok((r.o.x - r.me.x) * s > 0.9, 'in front of them')
  assert.equal(r.me.face, s)
})
both('who turns round blocks it and has time to answer', (side) => {
  const r = ring('sable', 'mako', { side, gap: 2 })
  r.press('bS')
  until(r, () => r.ev.of('appear').length)
  for (let i = 0; i < 3; i++) r.step()
  until(
    r,
    () => r.ev.of('block').length + r.ev.of('hit').length,
    () => 0,
    () => ((r.o.backAt = -99), r.back()),
  )
  assert.equal(r.ev.of('hit').length, 0)
  assert.equal(r.ev.of('block').length, 1)
  const w = ring('sable', 'mako', { side, gap: 2 }),
    old = w.back()
  w.press('bS')
  until(
    w,
    () => w.ev.of('hit').length + w.ev.of('block').length,
    () => 0,
    () => old,
  )
  assert.equal(w.ev.of('hit').length, 1)
  for (const foe of ['sable', 'mako', 'vesper', 'flint', 'wren', 'bram']) {
    const open = -frameData('sable', 'bS').block
    assert.ok(open > FIGHTERS[foe].moves.A.hits[0].from, `${foe} may hit back, ${open} steps`)
  }
})
test('the hot one is out sooner and hits harder', () => {
  const plain = frameData('sable', 'bS'),
    hot = frameData('sable', 'bS+')
  assert.ok(hot.start < plain.start - 8, `${plain.start} ${hot.start}`)
  assert.ok(hot.damage > plain.damage * 1.3)
  assert.equal(hot.cost, 1)
})
test('two of them at once change places', () => {
  const r = ring('sable', 'sable', { gap: 2 }),
    [p, q] = r.m.f,
    [a, b] = [p.x, q.x]
  r.m.step(keysOf('bS', p.face), keysOf('bS', q.face))
  until(r, () => r.ev.of('appear').length === 2)
  assert.ok(Math.abs(p.x - (b + 0.98)) < 1e-9 && Math.abs(q.x - (a - 0.98)) < 1e-9)
  assert.equal(p.face, -1)
  assert.equal(q.face, 1)
})

both('the arrow: over it, or down behind the guard, but not upright', (side) => {
  const shoot = (b, foe = 'mako', gap = 3) => {
    const r = ring('vesper', foe, { side, gap })
    r.press('bS')
    let n = 0
    while (n++ < 90 && !(n > 30 && !r.m.shots.length)) {
      r.step(0, b(n, r))
      r.o.backAt = -99
    }
    return r
  }
  const still = shoot(() => 0)
  assert.equal(still.ev.of('hit').length, 1)
  assert.equal(still.ev.of('hit')[0].level, 'low')
  assert.equal(still.o.kick, false)
  assert.ok(['float', 'down', 'rise'].includes(still.o.state), 'off their feet')
  const low = shoot((n, r) => r.back() | IN.D)
  assert.equal(low.ev.of('block').length, 1)
  assert.equal(low.ev.of('hit').length, 0)
  const high = shoot((n, r) => r.back())
  assert.equal(high.ev.of('hit').length, 1, 'a guard for the face does not help the shins')
  const duck = shoot(() => IN.D)
  assert.equal(duck.ev.of('hit').length, 1)
  for (const foe of Object.keys(FIGHTERS)) {
    const over = shoot((n) => (n > 20 && n < 26 ? IN.U : 0), foe)
    assert.equal(over.ev.of('hit').length + over.ev.of('block').length, 0, foe + ' jumps over it')
  }
})
test('it flies under the other shots, faster than any of them, and there is only one of hers in the air', () => {
  const v = FIGHTERS.vesper.moves.bS.shots[0].v
  for (const f of Object.values(FIGHTERS))
    for (const [id, d] of Object.entries(f.moves))
      if (!d.hot && !d.super && !(f.name === 'VESPER' && id === 'bS'))
        for (const s of d.shots) assert.ok(v > s.v, `${f.name} ${id}`)
  const r = ring('vesper', 'vesper', { gap: 4 })
  r.m.step(keysOf('bS', 1), keysOf('S', -1))
  until(r, () => r.m.shots.length === 2)
  until(r, () => r.m.shots.length < 2)
  assert.ok(r.ev.of('hit').length, 'the ball did not stop the arrow')
  const one = ring('vesper', 'mako', { gap: 5 })
  one.press('S')
  until(one, () => one.m.shots.length && one.me.free)
  one.press('bS')
  assert.equal(one.me.id, 'B')
})
both('the hot one: the second arrow meets who jumped, and both can be answered', (side) => {
  const fly = (b) => {
    const r = ring('vesper', 'mako', { side, gap: 3, meter: 1 })
    r.press('bS+')
    let n = 0
    while (n++ < 110 && !(n > 50 && !r.m.shots.length)) {
      r.step(0, b(n, r))
      r.o.backAt = -99
    }
    return r
  }
  const none = fly(() => 0),
    d = FIGHTERS.vesper.moves['bS+']
  assert.equal(none.ev.of('shot').length, 2)
  assert.equal(none.ev.of('hit').length, 2, 'the first lifts them into the second')
  assert.ok(d.shots[1].y > 1.4 && d.shots[0].y < 0.4)
  const jump = fly((n) => (n > 14 && n < 20 ? IN.U : 0))
  assert.equal(jump.ev.of('hit').length, 1)
  assert.ok(jump.ev.of('hit')[0].y > 1, 'caught by the high one')
  const down = fly((n, r) => r.back() | IN.D)
  assert.equal(down.ev.of('hit').length, 0)
  assert.equal(down.ev.of('block').length, 1, 'the second passes over')
  const up = fly((n, r) => r.back() | (n < 36 ? IN.D : 0))
  assert.equal(up.ev.of('hit').length, 0)
  assert.equal(up.ev.of('block').length, 2, 'a low guard for the first, and time to rise for the second')
})

const stand = (side, foe = 'mako', o = {}) => {
  const r = ring('flint', foe, { side, gap: 2, ...o })
  r.press(o.meter ? 'bS+' : 'bS')
  until(r, () => r.ev.of('statue').length)
  return r
}
both('he hops back and leaves himself standing there', (side) => {
  const r = ring('flint', 'mako', { side, gap: 2.4 }),
    x = r.me.x
  r.press('bS')
  const n = until(r, () => r.ev.of('statue').length)
  assert.equal(n, FIGHTERS.flint.moves.bS.statue.at)
  const s = r.m.statues[side]
  assert.ok(Math.abs(s.x - x) < 1e-9)
  assert.equal(s.face, r.me.face)
  until(r, () => r.me.free)
  assert.ok((s.x - r.me.x) * r.me.face > 1, 'he stands clear of it')
  assert.equal(r.m.statues[side], s)
  assert.equal(r.o.state, 'idle')
})
both('who walks, dashes or strikes into it turns to stone', (side) => {
  const walk = stand(side)
  until(
    walk,
    () => walk.ev.of('petrify').length,
    () => 0,
    () => walk.fwd(),
  )
  assert.ok(walk.o.stone && walk.o.state === 'hit')
  assert.equal(walk.m.statues[side], null)
  assert.equal(walk.ev.of('crumble').length, 1)
  assert.equal(walk.o.hp, walk.o.max, 'the stone itself does not hurt')
  const dash = stand(side, 'sable', { gap: 2 })
  for (const k of [1, 0, 1, 0]) dash.step(0, k && dash.fwd())
  assert.equal(dash.o.state, 'dash')
  until(dash, () => dash.o.stone)
  const hit = stand(side, 'mako', { gap: 1.4 })
  hit.step(0, IN.B)
  until(hit, () => hit.o.stone)
  assert.equal(hit.me.hp, hit.me.max)
  until(walk, () => walk.me.free)
  const left = walk.o.stun
  assert.ok(left > 24, `${left} steps left`)
  let k = 0
  until(
    walk,
    () => walk.ev.of('hit').length,
    () =>
      k++ % 2 ? 0 : walk.me.x * walk.me.face < walk.o.x * walk.me.face - 1.2 ? (walk.me.face > 0 ? IN.R : IN.L) : IN.A,
  )
  assert.equal(walk.o.stone, false)
  assert.equal(walk.ev.of('hit')[0].stone, true)
  assert.ok(walk.o.stoned, 'not again before they are free')
})
both('who only stands there is left alone, and it does not let them through', (side) => {
  const r = stand(side, 'mako', { gap: 0.85 })
  let near = 9
  for (let i = 0; i < 100; i++) {
    r.step()
    near = Math.min(near, Math.abs(r.o.x - r.m.statues[side].x))
  }
  assert.equal(r.o.stone, false)
  assert.ok(Math.abs(r.o.x - r.m.statues[side].x) >= STATUE.wide + r.o.d.wide - 1e-6)
  const j = stand(side, 'sable', { gap: 1.5 }),
    s = j.m.statues[side],
    was = Math.sign(j.o.x - s.x)
  for (let i = 0; i < 24; i++) j.step()
  until(
    j,
    () => j.o.y > 0,
    () => 0,
    () => j.fwd() | IN.U,
  )
  until(j, () => j.o.y <= 0)
  assert.equal(j.o.stone, false)
  assert.equal(Math.sign(j.o.x - s.x), -was)
})
both('it stops one shot, and falls to pieces by itself in the end', (side) => {
  const r = stand(side, 'vesper', { gap: 3.4 })
  r.step(0, IN.S)
  until(r, () => r.ev.of('crumble').length)
  assert.equal(r.ev.of('crumble')[0].why, 'shot')
  assert.equal(r.m.shots.length, 0)
  assert.equal(r.me.hp, r.me.max)
  const hot = stand(side, 'vesper', { gap: 3.4, meter: 1 })
  hot.step(0, IN.S)
  until(hot, () => hot.ev.of('chip').length)
  assert.ok(hot.m.statues[side], 'the hot one takes two')
  const t = stand(side),
    n = until(t, () => t.ev.of('crumble').length, undefined, undefined, 400)
  assert.equal(n, FIGHTERS.flint.moves.bS.statue.life)
  assert.equal(t.ev.of('crumble')[0].why, 'time')
})
both('only one of them at a time', (side) => {
  const r = stand(side, 'mako', { gap: 3.6 })
  until(r, () => r.me.free)
  r.press('bS')
  until(r, () => r.ev.of('statue').length === 2)
  assert.deepEqual(
    r.ev.of('crumble').map((e) => e.why),
    ['old'],
  )
  assert.equal(r.m.statues.filter(Boolean).length, 1)
})
both('with the wall at his back he shoves it on, and nobody stands in anybody', (side) => {
  const s = side ? 1 : -1,
    r = ring('flint', 'mako', { side, gap: 1, at: s * EDGE })
  r.press('bS')
  until(r, () => r.ev.of('statue').length)
  until(r, () => r.me.free)
  const w = r.m.statues[side]
  assert.ok(Math.abs(w.x - r.me.x) >= STATUE.wide + r.me.d.wide)
  assert.ok(Math.abs(r.o.x - w.x) >= STATUE.wide + r.o.d.wide - 1e-6)
  assert.equal(r.o.stone, false)
})
test('scenes, supers, a new round and the end of one leave no stone standing', () => {
  const r = stand(0, 'mako', { gap: 1.6 })
  playScene(r.m, 'throwMako', r.o, r.me, 10)
  assert.deepEqual(r.m.statues, [null, null])
  const t = stand(0, 'mako', { gap: 1.7 })
  t.o.meter = 3
  t.step(0, IN.T)
  until(t, () => t.ev.of('crumble').length)
  assert.equal(t.o.stone, false, 'a super goes through')
  const k = stand(0)
  k.o.hp = 0
  k.m.fallen.push({ f: k.me, o: k.o, x: 0, y: 1, dir: 1 })
  k.step()
  k.step()
  assert.deepEqual(k.m.statues, [null, null])
  const n = stand(0)
  n.m.start(2)
  assert.deepEqual(n.m.statues, [null, null])
  assert.ok(n.m.f.every((f) => !f.stone && !f.stoned))
})
test('stone in the air comes down like a block and stays one', () => {
  const r = stand(0, 'sable', { gap: 1.7 })
  r.o.go('jump')
  r.o.y = r.o.top = 0.5
  r.o.vy = 1
  petrify(r.m, r.me, r.o, r.m.statues[0])
  assert.ok(r.o.air)
  until(r, () => r.o.y <= 0)
  assert.ok(r.o.stone && r.o.state === 'hit')
})

const forge = (side, foe = 'sable', b = () => 0, o = {}) => {
  const r = ring('mako', foe, { side, gap: 3, ...o })
  r.press(o.meter ? 'bS+' : 'bS')
  let n = 0
  while (n++ < 120 && !(n > 60 && !r.m.drops.length)) {
    r.step(0, b(n, r))
    r.o.backAt = -99
  }
  return r
}
both('the casting comes down where they stood when he took hold of the chain, and nowhere else', (side) => {
  const r = ring('mako', 'sable', { side, gap: 3 }),
    x = r.o.x,
    d = FIGHTERS.mako.moves.bS.drops[0]
  r.press('bS')
  until(r, () => r.m.drops.length)
  assert.ok(r.me.f >= d.mark && r.me.f < d.mark + 1.01)
  assert.equal(r.ev.of('mark')[0].x, x)
  for (let i = 0; i < 4; i++) {
    r.step(0, r.back())
    assert.equal(r.m.drops[0].x, x, 'it never looks again')
    assert.equal(r.m.drops[0].y, CRANE.high)
  }
  const still = forge(side),
    [h] = still.ev.of('hit')
  assert.equal(still.ev.of('hit').length, 1)
  assert.equal(h.dmg, d.dmg)
  assert.equal(h.move, 'shot')
  assert.equal(h.dir, still.me.face)
  assert.equal(still.ev.of('crash')[0].on, 'hit')
  assert.equal(still.m.drops.length, 0)
})
both('a guard held high stops it, one held low does not, and nobody ducks under it', (side) => {
  const high = forge(side, 'sable', (n, r) => (n > 24 ? r.back() : 0))
  assert.equal(high.ev.of('block').length, 1)
  assert.equal(high.ev.of('crash')[0].on, 'block')
  assert.equal(high.ev.of('hit').length, 0)
  for (const b of [(n, r) => (n > 24 ? r.back() | IN.D : IN.D), () => IN.D])
    assert.equal(forge(side, 'sable', b).ev.of('hit').length, 1)
})
both(
  'there is time to get off the place, on foot for the quick ones, forward with a dash for the heavy ones, and then it strikes the floor',
  (side) => {
    for (const foe of Object.keys(FIGHTERS))
      for (const way of ['fwd', 'back']) {
        const quick = FIGHTERS[foe].walk > 2
        if (FIGHTERS[foe].back < 1.9 && way === 'back') continue
        const r = forge(side, foe, (n, r) => (n > (quick ? 12 : 16) && (quick || n !== 18) ? r[way]() : 0))
        assert.equal(r.ev.of('hit').length + r.ev.of('block').length, 0, `${foe} ${way}`)
        assert.deepEqual(
          r.ev.of('crash').map((e) => e.on),
          ['floor'],
        )
        assert.equal(r.ev.of('slam').length, 1)
      }
  },
)
both('who hits him before the haul stops it, afterwards it falls all the same', (side) => {
  const early = ring('mako', 'sable', { side, gap: 1.1 })
  early.press('bS', 0)
  until(early, () => early.m.drops.length)
  early.step(0, IN.A)
  until(early, () => early.ev.of('hit').length)
  assert.equal(early.me.state, 'hit')
  until(early, () => !early.m.drops.length)
  for (let i = 0; i < 60; i++) early.step()
  assert.equal(early.ev.of('drop').length + early.ev.of('crash').length, 0)
  assert.ok(early.ev.of('hit')[0].counter)
  const late = ring('mako', 'sable', { side, gap: 1.1 })
  late.press('bS')
  until(late, () => late.ev.of('drop').length)
  late.me.go('hit')
  late.me.stun = 20
  until(late, () => late.ev.of('crash').length)
  const one = ring('mako', 'sable', { side, gap: 1.1, meter: 1 })
  one.press('bS+', 0)
  one.step(0, IN.A)
  until(one, () => one.ev.of('hit').length)
  for (let i = 0; i < 70; i++) one.step()
  assert.ok(one.ev.of('hit')[0].armor)
  assert.ok(one.ev.of('drop').length > 0)
})
both('it breaks on a figure of stone, and falls past who is not there', (side) => {
  const r = ring('mako', 'flint', { side, gap: 3 })
  r.o.meter = 0
  r.step(0, keysOf('bS', r.o.face))
  until(r, () => r.ev.of('statue').length)
  const w = r.m.statues[1 - side]
  r.o.x = r.o.prevX = w.x
  r.press('bS')
  until(r, () => r.ev.of('mark').length)
  r.o.x = r.o.prevX = w.x - r.o.face * 1.4
  until(r, () => r.ev.of('crash').length)
  assert.equal(r.ev.of('crash')[0].on, 'stone')
  assert.equal(r.ev.of('crumble')[0].why, 'shot')
  assert.equal(r.o.hp, r.o.max)
  const s = ring('mako', 'sable', { side, gap: 3 })
  s.press('bS')
  until(s, () => s.ev.of('mark').length)
  for (let i = 0; i < 3; i++) s.step()
  s.step(0, keysOf('bS', s.o.face))
  until(s, () => s.ev.of('crash').length)
  assert.equal(s.ev.of('crash')[0].on, 'floor')
  assert.equal(s.o.hp, s.o.max)
})
both('the hot one lets a second go on the place they have run to', (side) => {
  const none = forge(side, 'sable', () => 0, { meter: 1 }),
    d = FIGHTERS.mako.moves['bS+']
  assert.equal(none.ev.of('drop').length, 2)
  assert.equal(none.ev.of('hit').length, 2, 'the first throws them up under the second')
  const run = forge(side, 'sable', (n, r) => (n > 8 && n < 28 ? r.back() : 0), { meter: 1 }),
    [a, b] = run.ev.of('mark')
  assert.ok(Math.abs(a.x - b.x) > 0.3, 'it looks once more')
  assert.equal(run.ev.of('hit').length, 1)
  assert.ok(frameData('mako', 'bS+').damage > frameData('mako', 'bS').damage * 1.5)
  assert.equal(d.cost, 1)
  const away = forge(side, 'sable', (n, r) => (n > 8 ? r.back() : 0), { meter: 1 })
  assert.equal(away.ev.of('hit').length, 0, 'who walks on is past both')
})
test('a new round and a scene leave nothing in the air. After the last blow it still comes down, and hurts nobody', () => {
  const hang = () => {
    const r = ring('mako', 'sable', { gap: 3 })
    r.press('bS')
    until(r, () => r.ev.of('drop').length)
    assert.equal(r.m.drops.length, 1)
    return r
  }
  const n = hang()
  n.m.start(2)
  assert.deepEqual(n.m.drops, [])
  const s = hang()
  playScene(s.m, 'throwMako', s.me, s.o, 10)
  assert.deepEqual(s.m.drops, [])
  const k = hang()
  k.o.hp = 0
  k.m.fallen.push({ f: k.me, o: k.o, x: 0, y: 1, dir: 1 })
  k.step()
  k.o.hp = 1
  until(k, () => k.ev.of('crash').length)
  assert.equal(k.ev.of('crash')[0].on, 'floor')
  assert.equal(k.ev.of('hit').length, 0)
})

const drag = (side, { gap = 2.4, id = 'bS', b = () => 0, foe = 'sable', ...o } = {}) => {
    const r = ring('bram', foe, { side, gap, ...o })
    r.press(id)
    let n = 0
    while (n++ < 80) r.step(0, b(n, r))
    return r
  },
  apart = (r) => Math.abs(r.me.x - r.o.x)
both('the floor comes, and whoever stands on it ends up in front of his hands, from near and from far', (side) => {
  for (const gap of [1.4, 2, 2.9]) {
    const r = drag(side, { gap }),
      [h] = r.ev.of('hit')
    assert.equal(h.dmg, FIGHTERS.bram.moves.bS.hits[0].dmg)
    assert.ok(Math.abs(apart(r) - 1) < 0.06, `${gap} m: ${apart(r).toFixed(2)}`)
    const [t] = r.ev.of('tow')
    assert.ok(Math.abs(t.from - gap) < 0.1 && Math.abs(t.by - (gap - 1)) < 0.1)
  }
  const near = drag(side, { gap: 0.9 })
  assert.ok(apart(near) > 0.8 && apart(near) < 1.1, 'who stands close already stays there')
  const far = drag(side, { gap: 3.8 })
  assert.equal(far.ev.of('hit').length, 0)
  assert.equal(far.ev.of('haul').length, 1)
  assert.ok(apart(far) > 3.7)
  const back = ring('bram', 'sable', { side, gap: 2.2, at: (side ? 1 : -1) * (EDGE - 2.3) })
  back.press('bS')
  for (let i = 0; i < 80; i++) back.step()
  assert.ok(Math.abs(apart(back) - 1) < 0.06, 'away from the wall too')
})
both('a low guard holds half of it, a high one nothing, and in the air there is no floor', (side) => {
  const low = drag(side, { b: (n, r) => (n > 8 ? r.back() | IN.D : 0) })
  assert.equal(low.ev.of('block').length, 1)
  assert.ok(Math.abs(apart(low) - 1.7) < 0.2, apart(low).toFixed(2))
  assert.equal(drag(side, { gap: 2, b: (n, r) => (n > 15 ? r.back() : 0) }).ev.of('hit').length, 1)
  const up = drag(side, { b: (n) => (n > 8 && n < 12 ? IN.U : 0) })
  assert.equal(up.ev.of('hit').length + up.ev.of('block').length, 0)
  const over = ring('bram', 'sable', { side, gap: 2.3 })
  over.press('bS')
  let n = 0
  while (n++ < 70)
    over.step(
      0,
      n > 8 && n < 12
        ? IN.U | over.fwd()
        : over.o.y > 0 && over.o.vy < 0 && over.o.y < 1.1
          ? keysOf('jB', over.o.face)
          : 0,
    )
  assert.ok(over.ev.of('hit').some((e) => e.side === side))
})
both('a figure of stone falls over, and he does not turn to stone', (side) => {
  const r = ring('bram', 'flint', { side, gap: 2 })
  r.step(0, keysOf('bS', r.o.face))
  until(r, () => r.ev.of('statue').length)
  for (let i = 0; i < 24; i++) r.step()
  r.press('bS')
  until(r, () => r.ev.of('crumble').length)
  assert.equal(r.ev.of('petrify').length, 0)
  assert.equal(r.me.state, 'attack')
})
both('the hot one reaches further, shrugs off a blow and throws them up in front of him', (side) => {
  let high = 0
  const r = drag(side, {
    gap: 3.6,
    id: 'bS+',
    meter: 1,
    b: (n, q) => {
      high = Math.max(high, q.o.y)
      return 0
    },
  })
  assert.equal(r.ev.of('hit').length, 1)
  assert.equal(r.ev.of('hit')[0].launch, true)
  assert.ok(high > 0.4, `only ${high.toFixed(2)} m up`)
  until(r, () => r.o.y === 0 && r.o.state !== 'float')
  assert.ok(apart(r) < 1.5, apart(r).toFixed(2))
  const hot = ring('bram', 'sable', { side, gap: 1.1, meter: 1 })
  hot.press('bS+', 0)
  hot.step(0, IN.A)
  for (let i = 0; i < 40; i++) hot.step()
  assert.ok(hot.ev.of('hit').some((e) => e.armor) && hot.ev.of('haul').length === 1)
  const plain = ring('bram', 'sable', { side, gap: 1.1 })
  plain.press('bS', 0)
  plain.step(0, IN.A)
  for (let i = 0; i < 40; i++) plain.step()
  assert.equal(plain.ev.of('haul').length, 0)
})

const BALL = FIGHTERS.ranger.moves['bS+'].shots[0],
  hang = (side, { foe = 'sable', gap = 2.6, b = () => 0, ...o } = {}) => {
    const r = ring('ranger', foe, { side, gap, meter: 1, ...o })
    r.press('bS+', b(0, r))
    until(
      r,
      () => r.m.shots.length,
      () => 0,
      (n) => b(n, r),
    )
    return r
  },
  over_ = (r, a, b) => until(r, () => !r.m.shots.length, a, b)
both(
  'a slow ball at the height of a head: it holds who stands there, a guard stops it, and everybody can crouch under it',
  (side) => {
    const r = hang(side),
      s = r.m.shots[0],
      x = s.x
    assert.equal(r.me.meter, 0)
    for (let i = 0; i < 20; i++) r.step()
    assert.ok(Math.abs(s.x - x) < 0.6 && Math.abs(s.x - x) > 0.3, 'slow')
    assert.ok(s.y > 1.55)
    over_(r)
    const [e] = r.ev.of('hit')
    assert.ok(e.ball && e.move === 'shot' && e.dmg === BALL.dmg)
    assert.equal(r.o.stunAll, BALL.stun)
    assert.ok(r.me.free, 'and she is free to go on')
    const g = hang(side, { b: (n, q) => q.back() })
    over_(
      g,
      () => 0,
      () => g.back(),
    )
    assert.equal(g.ev.of('hit').length, 0)
    for (const foe of Object.keys(FIGHTERS)) {
      const d = hang(side, { foe })
      over_(
        d,
        () => 0,
        () => IN.D,
      )
      assert.equal(d.ev.of('hit').length + d.ev.of('block').length, 0, foe)
      assert.ok(!d.ev.of('burst').at(-1).why)
    }
  },
)
both('nobody jumps over it: a blow is what bursts it, and struck she loses it', (side) => {
  for (const at of [0.6, 0.8, 1, 1.2]) {
    const j = hang(side)
    over_(
      j,
      () => 0,
      () => (j.m.shots[0] && Math.abs(j.m.shots[0].x - j.o.x) < at ? IN.U | j.fwd() : 0),
    )
    assert.equal(j.ev.of('hit').length, 1)
  }
  const r = hang(side)
  over_(
    r,
    () => 0,
    () => (r.o.free && r.m.shots[0] && Math.abs(r.m.shots[0].x - r.o.x) < 0.85 ? IN.A : 0),
  )
  assert.equal(r.ev.of('burst').at(-1).why, 'struck')
  assert.equal(r.ev.of('hit').length, 0)
  const l = hang(side, { gap: 3 })
  l.o.x = l.o.prevX = l.me.x + 0.9 * -l.o.face
  l.m.shots[0].x = l.o.x + 1.4 * -l.o.face
  until(
    l,
    () => l.ev.of('burst').length,
    () => 0,
    (n) => (n === 1 ? IN.A : 0),
  )
  assert.equal(l.ev.of('burst')[0].why, 'lost')
})
both('she drives it along when she walks, never stands in it, and her blow sends it off', (side) => {
  const r = hang(side, { gap: 4.6 }),
    s = r.m.shots[0]
  let near = 9
  until(r, () => r.me.free)
  for (let i = 0; i < 40; i++) {
    r.step(r.me.face > 0 ? IN.R : IN.L)
    near = Math.min(near, (s.x - r.me.x) * s.dir)
  }
  assert.ok(near >= BALL.ahead - 1e-9, `${near}`)
  const v = s.v
  r.press('B')
  until(r, () => s.sent === null)
  assert.ok(s.v > v * 4 && !s.ball && !s.tough)
  assert.equal(r.ev.of('shot').length, 2)
  over_(r)
  const [e] = r.ev.of('hit')
  assert.equal(e.dmg, BALL.sent.dmg)
  assert.ok(!e.ball)
})

const PLAIN = FIGHTERS.ranger.moves.bSS.shots[0],
  hold = (side, n, { foe = 'sable', gap = 2.6, b = () => 0, ...o } = {}) => {
    const r = ring('ranger', foe, { side, gap, ...o }),
      k = keysOf('bS', r.me.face)
    until(
      r,
      () => r.m.shots.length,
      (i) => (i <= n ? k : 0),
      (i) => b(i, r),
      60,
    )
    return r
  }
both(
  'a tap is the bolt, and whoever keeps the button down has the ball without a bar, a little later and weaker',
  (side) => {
    const [at, id] = FIGHTERS.ranger.moves.bS.keep
    assert.equal(id, 'bSS')
    for (const n of [1, 6, at]) {
      const r = hold(side, n)
      assert.equal(r.me.id, 'bS')
      assert.ok(!r.m.shots[0].ball)
      assert.equal(r.ev.of('grow').length, 0)
    }
    const r = hold(side, 60),
      [s] = r.m.shots
    assert.equal(r.me.id, 'bSS')
    assert.ok(s.ball && !s.hot)
    assert.deepEqual(
      r.ev.of('grow').map((e) => [e.side, e.id]),
      [[side, 'bSS']],
    )
    assert.equal(r.ev.of('swing').length, 1, 'one cast')
    const [free, bar] = [frameData('ranger', 'bSS'), frameData('ranger', 'bS+')]
    assert.ok(free.start > bar.start + 4 && free.cost === 0 && bar.cost === 1)
    assert.ok(
      PLAIN.dmg < BALL.dmg &&
        PLAIN.stun < BALL.stun &&
        PLAIN.r < BALL.r &&
        PLAIN.life < BALL.life &&
        !PLAIN.tough &&
        PLAIN.sent.dmg < BALL.sent.dmg,
    )
    over_(r)
    const [e] = r.ev.of('hit')
    assert.ok(e.ball)
    assert.equal(e.dmg, PLAIN.dmg)
    const t = ring('ranger', 'sable', { side, gap: 3 }),
      k = keysOf('bS', t.me.face)
    until(
      t,
      () => t.m.shots.length,
      (i) => (i < 4 || i > 8 ? k : 0),
    )
    assert.ok(!t.m.shots[0].ball)
  },
)
both('the plain ball has the same answers: under it, a guard, a blow, and struck she loses it', (side) => {
  for (const foe of Object.keys(FIGHTERS)) {
    const d = hold(side, 60, { foe })
    over_(
      d,
      () => 0,
      () => IN.D,
    )
    assert.equal(d.ev.of('hit').length + d.ev.of('block').length, 0, foe)
  }
  const g = hold(side, 60, { b: (n, q) => q.back() })
  over_(
    g,
    () => 0,
    () => g.back(),
  )
  assert.equal(g.ev.of('hit').length, 0)
  const s = hold(side, 60)
  over_(
    s,
    () => 0,
    () => (s.o.free && s.m.shots[0] && Math.abs(s.m.shots[0].x - s.o.x) < 0.85 ? IN.A : 0),
  )
  assert.equal(s.ev.of('burst').at(-1).why, 'struck')
  assert.equal(s.ev.of('hit').length, 0)
  const l = ring('ranger', 'sable', { side, gap: 1 }),
    k = keysOf('bS', l.me.face)
  for (let i = 0; i < 70; i++) l.step(i < 40 ? k : 0, i === 9 ? IN.A : 0)
  assert.equal(l.ev.of('hit')[0].side, side)
  assert.equal(l.ev.of('shot').length, 0)
})
both(
  'she strikes the plain ball on as well, and while a ball hangs there the button is the bolt under it, held or not',
  (side) => {
    const r = hold(side, 60, { gap: 3.8 }),
      [s] = r.m.shots
    until(r, () => r.me.free)
    r.press('B')
    until(r, () => s.sent === null)
    assert.ok(!s.ball)
    over_(r)
    const [e] = r.ev.of('hit')
    assert.equal(e.dmg, PLAIN.sent.dmg)
    assert.ok(!e.signature)
    for (const [n, start] of [
      [1, () => hold(side, 60, { gap: 4.2 })],
      [40, () => hold(side, 60, { gap: 4.2 })],
      [40, () => hang(side, { gap: 4.2 })],
    ]) {
      const q = start(),
        k = keysOf('bS', q.me.face)
      until(q, () => q.me.free)
      until(
        q,
        () => q.m.shots.length === 2,
        (i) => (i <= n ? k : 0),
      )
      assert.deepEqual(
        q.m.shots.map((h) => !!h.ball),
        [true, false],
      )
      assert.equal(q.me.meter, 0)
      const low = q.m.shots[1]
      until(
        q,
        () => !q.m.shots.includes(low),
        () => 0,
        () => IN.D,
      )
      assert.equal(q.ev.of('hit').length, 1)
      assert.equal(q.ev.of('hit')[0].dmg, FIGHTERS.ranger.moves.bS.shots[0].dmg)
    }
    for (const start of [() => hold(side, 60, { gap: 4.2 }), () => hang(side, { gap: 4.2 })]) {
      const t = start()
      until(t, () => t.me.free)
      t.me.meter = 1
      t.press('bS+')
      assert.equal(t.me.id, 'bS')
      until(t, () => t.m.shots.length === 2)
      assert.deepEqual(
        t.m.shots.map((h) => !!h.ball),
        [true, false],
      )
      assert.ok(t.me.meter >= 1)
    }
    const g = hold(side, 60, { gap: 4.2 }),
      k = keysOf('bS', g.me.face)
    until(g, () => g.me.free)
    until(
      g,
      () => g.m.shots.length === 2,
      () => k,
    )
    over_(
      g,
      () => 0,
      () => g.back() | IN.D,
    )
    assert.equal(g.ev.of('hit').length, 0)
    assert.equal(g.ev.of('block').length, 1)
  },
)

const COALS = FIGHTERS.wren.moves.bS.coals,
  lit = (side, { gap = 2.2, id = 'bS', foe = 'sable', b = () => 0, ...o } = {}) => {
    const r = ring('wren', foe, { side, gap, ...o })
    r.press(id, b(0, r))
    until(
      r,
      () => r.ev.of('coals').length,
      () => 0,
      (n) => b(n, r),
    )
    return r
  },
  dirOf = (r) => Math.sign(r.o.x - r.me.x)
both(
  'a strip of coals lies in front of her, catches, burns whoever has a foot on it, guard or not, and is used up',
  (side) => {
    for (const b of [() => 0, (n, r) => r.back(), (n, r) => r.back() | IN.D]) {
      const r = lit(side, { b }),
        [s] = r.ev.of('coals'),
        hp = r.o.hp,
        s0 = r.me.x + r.me.face * COALS.from
      assert.ok(Math.min(Math.abs(s.x0 - s0), Math.abs(s.x1 - s0)) < 1e-9)
      assert.ok(Math.abs(s.x1 - s.x0 - (COALS.to - COALS.from)) < 1e-9)
      if (b(1, r)) r.o.x = r.o.prevX = (s.x0 + s.x1) / 2 + dirOf(r) * 0.1
      for (let i = 0; i < COALS.lit - 2; i++) r.step(0, 0)
      assert.equal(r.o.hp, hp, 'not before it has caught')
      r.step(0, b(1, r))
      r.step(0, b(1, r))
      r.step(0, b(1, r))
      const [e] = r.ev.of('scorch')
      assert.equal(e.side, r.o.side)
      assert.equal(r.o.hp, hp - COALS.dmg)
      assert.equal(r.ev.of('block').length + r.ev.of('parry').length, 0)
      assert.equal(r.o.state, 'hit')
      assert.equal(r.m.coals[side], null)
      assert.equal(r.ev.of('quench')[0].why, 'used')
      for (let i = 0; i < 40; i++) r.step()
      assert.ok(r.o.x > Math.max(s.x0, s.x1) || r.o.x < Math.min(s.x0, s.x1), 'and out of it they hop')
    }
  },
)
both('she walks over her own, a jump goes over them, and after their time they are cold', (side) => {
  const r = lit(side, { gap: 4 }),
    hp = r.me.hp
  until(r, () => r.me.free)
  for (let i = 0; i < 45; i++) r.step(r.me.face > 0 ? IN.R : IN.L)
  assert.equal(r.me.hp, hp)
  assert.ok(r.m.coals[side])
  until(r, () => r.ev.of('quench').length)
  assert.equal(r.ev.of('quench')[0].why, 'time')
  assert.equal(r.ev.of('scorch').length, 0)
  const over = lit(side, { gap: 2.5 })
  for (let i = 0; i < 26; i++) over.step()
  const x = over.o.x
  for (let i = 0; i < 60; i++) over.step(0, i < 4 ? IN.U | over.fwd() : 0)
  assert.equal(over.ev.of('scorch').length, 0)
  assert.ok(Math.abs(over.o.x - x) > COALS.to - COALS.from)
})
both(
  'who blocks the sweep stops her foot, and no coals fly; who is swept off the feet falls into them and puts them out',
  (side) => {
    const r = ring('wren', 'sable', { side, gap: 1.2 })
    r.press('bS', r.back() | IN.D)
    for (let i = 0; i < 60; i++) r.step(0, r.back() | IN.D)
    assert.equal(r.ev.of('block').length, 1)
    assert.equal(r.ev.of('coals').length, 0)
    const p = ring('wren', 'sable', { side, gap: 1.2 }),
      lands = FIGHTERS.wren.moves.bS.hits[0].from
    p.press('bS')
    for (let i = 1; i < 80; i++) p.step(0, i >= lands - 4 ? p.back() | IN.D : 0)
    assert.equal(p.ev.of('parry').length, 1)
    assert.equal(p.ev.of('coals').length, 0)
    const hit = ring('wren', 'sable', { side, gap: 1.2 })
    hit.press('bS')
    for (let i = 0; i < 90; i++) hit.step()
    const [e] = hit.ev.of('scorch')
    assert.ok(e.lies && e.dmg > 0 && e.dmg < COALS.dmg)
    assert.equal(hit.ev.of('quench')[0].why, 'body')
    assert.equal(hit.ev.of('hit').length, 1)
    const last = ring('wren', 'sable', { side, gap: 1.2 })
    last.press('bS')
    until(last, () => last.ev.of('hit').length)
    last.o.hp = 1
    for (let i = 0; i < 90; i++) last.step()
    assert.equal(last.o.hp, 1, 'the floor finishes nobody who lies on it already')
  },
)
both('with fire it is longer and burns twice, one strip at a time, and nothing is left of it after a scene', (side) => {
  const r = lit(side, { gap: 2.2, id: 'bS+', meter: 1 }),
    [s] = r.ev.of('coals')
  assert.ok(s.x1 - s.x0 > COALS.to - COALS.from + 0.2)
  until(r, () => r.ev.of('scorch').length === 1)
  assert.ok(r.m.coals[side])
  until(r, () => r.o.free)
  until(
    r,
    () => r.ev.of('scorch').length === 2,
    () => 0,
    () => r.fwd(),
  )
  assert.equal(r.m.coals[side], null)
  const two = lit(side, { gap: 4.4 })
  until(two, () => two.me.free)
  two.press('bS')
  until(two, () => two.ev.of('coals').length === 2)
  assert.equal(two.ev.of('quench')[0].why, 'old')
  clearProps(two.m)
  assert.deepEqual(two.m.coals, [null, null])
  assert.equal(two.ev.of('quench')[1].why, 'end')
})
both('the wall never holds them in it, and a floor that is torn away takes the fire along', (side) => {
  const s = side ? -1 : 1,
    r = lit(side, { gap: 1.7, at: s * (EDGE - 1.7) })
  for (let i = 0; i < 60; i++) r.step()
  assert.equal(r.ev.of('scorch').length, 1)
  assert.ok(Math.abs(r.o.x) <= EDGE)
  const q = lit(side, { gap: 3.4, foe: 'bram' })
  q.step(0, keysOf('bS', q.o.face))
  until(q, () => q.ev.of('quench').length)
  assert.equal(q.ev.of('quench')[0].why, 'floor')
})

test('the same buttons give the same fight, from both sides', () => {
  const play = (a, b, flip, rules = {}) => {
    const m = new Match(flip ? b : a, flip ? a : b, { send() {} }, { ...rules })
    m.start(1)
    m.fight()
    const log = []
    let seed = 9
    const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    const swap = (k) => (k & ~3) | (k & 1 ? 2 : 0) | (k & 2 ? 1 : 0)
    let ka = 0,
      kb = 0
    for (let i = 0; i < 1500; i++) {
      if (i % 9 === 0) {
        const some = [IN.L | IN.S, IN.R, IN.R | IN.A, IN.L | IN.T, IN.U | IN.R, IN.S, IN.L | IN.D, 0, IN.B, IN.L]
        ka = some[Math.floor(r() * some.length)]
        kb = swap(some[Math.floor(r() * some.length)])
      } else if (i % 9 === 5) {
        ka &= 15
        kb &= 15
      }
      if (flip) m.step(swap(kb), swap(ka))
      else m.step(ka, kb)
      const [p, q] = flip ? [m.f[1], m.f[0]] : m.f,
        s = flip ? -1 : 1
      log.push(
        [p, q]
          .map((f) => `${f.state}${f.id || ''}${(f.x * s).toFixed(4)},${f.y.toFixed(4)},${f.hp},${f.stone ? 1 : 0}`)
          .join(' ') +
          m.statues.filter(Boolean).length +
          m.drops.map((d) => (d.x * s).toFixed(4) + ',' + d.y.toFixed(4)).join() +
          m.coals.filter(Boolean).length,
      )
    }
    return log
  }
  for (const [a, b] of [
    ['sable', 'flint'],
    ['vesper', 'flint'],
    ['sable', 'vesper'],
    ['flint', 'flint'],
    ['sable', 'sable'],
    ['mako', 'sable'],
    ['mako', 'flint'],
    ['mako', 'mako'],
    ['bram', 'sable'],
    ['bram', 'flint'],
    ['bram', 'bram'],
    ['wren', 'sable'],
    ['wren', 'bram'],
    ['wren', 'wren'],
  ]) {
    const one = play(a, b)
    assert.deepEqual(play(a, b), one, `${a} ${b} twice`)
    assert.ok(one.some((l) => /bS/.test(l)))
    const other = play(a, b, true),
      at = one.findIndex((l, i) => l !== other[i])
    assert.equal(at, -1, `${a} ${b} mirrored, step ${at}:\n${one[at]}\n${other[at]}`)
  }
  const free = play('sable', 'mako', false, FREE_RULES)
  assert.ok(free.some((l) => /bS/.test(l)))
  assert.deepEqual(play('sable', 'mako', false, FREE_RULES), free)
})

both('as deep as she stands with the bow, a jab passes over her', (side) => {
  const r = ring('vesper', 'mako', { side, gap: 1 })
  r.press('bS')
  until(r, () => r.me.f >= 8)
  r.step(0, keysOf('A', r.o.face))
  until(r, () => r.o.f > 12)
  assert.equal(r.ev.of('hit').length, 0)
  assert.equal(r.me.state, 'attack')
})
function drill(who, foe, id, level, n, count, gap = 3.2) {
  let all = 0,
    got = 0
  for (let seed = 1; seed <= n; seed++)
    for (const side of [0, 1]) {
      const r = ring(who, foe, { side, gap, training: true }),
        ai = createAI({ level, seed: seed * 7 + side }),
        see = () => ai.read(r.o, r.me, r.m)
      r.m.time = 0
      for (let i = 0; i < 400 && (i < 40 || !r.me.free || !r.o.free || r.o.y > 0); i++) r.step(0, see())
      const s = Math.sign(r.o.x - r.me.x)
      r.me.x = r.me.prevX = Math.max(-EDGE, Math.min(EDGE, r.o.x - s * gap))
      r.ev.heard.length = 0
      if (id.endsWith('+')) r.me.meter = 1
      const k = keysOf(id, r.me.face),
        kept = id === 'bSS' ? 40 : 0
      r.step(k, see())
      for (let i = 0; i < 230; i++) r.step(i < kept ? k : 0, see())
      all++
      if (count(r)) got++
    }
  return got / all
}
test('the opponent uses these moves, good or not, and not all the time', () => {
  for (const who of ['sable', 'flint', 'vesper', 'mako', 'bram', 'wren', 'ranger']) {
    const used = [1, 4].map((level) => {
      let n = 0
      for (let seed = 1; seed <= 12; seed++) {
        let last = -1
        duel(
          { who, level, seed },
          { who: 'mako', level, seed: seed * 7 + 3 },
          {
            watch: ({ f: [f] }) => {
              if (f.state === 'attack' && f.count !== last) {
                last = f.count
                if (/^bS/.test(f.id)) n++
              }
            },
          },
        )
      }
      return n / 12
    })
    assert.ok(
      used.every((n) => n > 0.4 && n < 8),
      `${who}: ${used.map((n) => n.toFixed(1))} times a match`,
    )
  }
})
test('it jumps the arrow or blocks it low, the better ones nearly always', () => {
  const [weak, good] = [1, 5].map((level) =>
    drill(
      'vesper',
      'mako',
      'bS',
      level,
      30,
      (r) => r.ev.of('hit').some((e) => e.by === r.me.side && e.move === 'shot'),
      4.5,
    ),
  )
  assert.ok(good < weak && good < 0.35, `${weak.toFixed(2)}, ${good.toFixed(2)}`)
})
test('it walks into the double of stone now and then, but never every time', () => {
  const [weak, good] = [1, 5].map((level) =>
    drill('flint', 'mako', 'bS', level, 30, (r) => r.ev.of('petrify').length > 0, 1.8),
  )
  assert.ok(
    [weak, good].every((x) => x > 0.1 && x < 0.6),
    `${weak.toFixed(2)}, ${good.toFixed(2)}`,
  )
})
test('it steps out from under the casting or holds its guard up, the better the more often', () => {
  for (const foe of ['sable', 'mako']) {
    const [weak, good] = [1, 5].map((level) =>
      drill('mako', foe, 'bS', level, 30, (r) => r.ev.of('hit').some((e) => e.by === r.me.side && e.move === 'shot')),
    )
    assert.ok(good < weak && good < 0.35 && weak > 0.2, `${foe}: ${weak.toFixed(2)}, ${good.toFixed(2)}`)
  }
})
test('it is in the air when the floor goes, or blocks it low, the better the more often', () => {
  for (const foe of ['sable', 'mako']) {
    const [weak, good] = [1, 5].map((level) =>
      drill(
        'bram',
        foe,
        'bS',
        level,
        30,
        (r) => r.ev.of('hit').some((e) => e.by === r.me.side && e.move === 'dS'),
        2.4,
      ),
    )
    assert.ok(good < weak - 0.1 && good < 0.6 && weak > 0.3, `${foe}: ${weak.toFixed(2)}, ${good.toFixed(2)}`)
  }
})
test('it gets off the coals before they have caught, and does not walk into them, the better the more often', () => {
  for (const foe of ['sable', 'mako']) {
    const [weak, good] = [1, 5].map((level) =>
      drill('wren', foe, 'bS', level, 30, (r) => r.ev.of('scorch').length > 0, 2.1),
    )
    assert.ok(good < weak - 0.1 && good < 0.5 && weak > 0.3, `${foe}: ${weak.toFixed(2)}, ${good.toFixed(2)}`)
  }
})
test('it goes under the ball or bursts it, the better the more often', () => {
  for (const foe of ['sable', 'mako']) {
    const [weak, good] = [1, 5].map((level) =>
      drill('ranger', foe, 'bS+', level, 30, (r) => r.ev.of('hit').some((e) => e.ball), 2.8),
    )
    assert.ok(good < weak - 0.1 && good < 0.65 && weak > 0.5, `${foe}: ${weak.toFixed(2)}, ${good.toFixed(2)}`)
  }
})
test('it knows the plain ball as well, and as the Dawn Mage it keeps the button down for one', () => {
  for (const foe of ['sable', 'mako']) {
    const [weak, good] = [1, 5].map((level) =>
      drill('ranger', foe, 'bSS', level, 30, (r) => r.ev.of('hit').some((e) => e.ball), 2.8),
    )
    assert.ok(good < weak - 0.1 && good < 0.65 && weak > 0.4, `${foe}: ${weak.toFixed(2)}, ${good.toFixed(2)}`)
  }
  const used = [1, 4].map((level) => {
    let n = 0
    for (let seed = 1; seed <= 12; seed++) {
      let last = null
      duel(
        { who: 'ranger', level, seed },
        { who: 'mako', level, seed: seed * 7 + 3 },
        {
          watch: ({ f: [f] }) => {
            if (f.id === 'bSS' && last !== f.count) {
              last = f.count
              n++
            }
          },
        },
      )
    }
    return n / 12
  })
  assert.ok(
    used.every((n) => n > 0.2 && n < 5),
    used.join(', '),
  )
})
test('it turns for the one who vanished, the better the more often', () => {
  const [weak, good] = [1, 5].map((level) =>
    drill('sable', 'mako', 'bS', level, 30, (r) => r.ev.of('hit').some((e) => e.by === r.me.side), 2.4),
  )
  assert.ok(good < weak && good > 0.05 && good < 0.5, `${weak.toFixed(2)}, ${good.toFixed(2)}`)
})

test('a surface wears stone only while there is stone to see, never before it is built, and gets back exactly what it had', () => {
  const look = (defines, more = {}) => ({ defines, side: 0, blending: 1, userData: {}, ...more }),
    was = { SKIN: '', LOW: '' },
    skin = look(was),
    cloth = look({ CLOTH: '', LOW: '' }, { side: 2 }),
    lids = look({ SKIN: '', BALLS: '' }),
    ball = look({ EYES: '', BALLS: '' }),
    hairs = look({ HAIR: '', GROWN: '' }),
    craft = new Craft({ meshes: [skin, cloth, hairs, lids, ball].map((material) => ({ material })) }, true),
    hard = () => [skin, cloth, hairs].map(isRock)
  craft.stone(1)
  assert.deepEqual(hard(), [false, false, false], 'not built yet: plain grey')
  craft.reset()
  craft.ready = true
  craft.stone(0.3)
  assert.deepEqual(hard(), [false, false, false], 'grey grows over it in its own program')
  craft.stone(0.5)
  assert.deepEqual(hard(), [true, true, false], 'single hairs are no stone')
  assert.ok(skin.needsUpdate)
  assert.deepEqual(
    [skin.defines, skin.side, skin.blending],
    [cloth.defines, cloth.side, cloth.blending],
    'everything of stone shares one program',
  )
  assert.ok('LOW' in skin.defines)
  assert.ok('BALLS' in lids.defines, 'lids stay on the eyeballs')
  assert.ok(!('BALLS' in ball.defines), 'which do not make room for themselves')
  craft.reset()
  assert.deepEqual(hard(), [false, false, false])
  assert.equal(skin.defines, was)
  assert.deepEqual([skin.side, cloth.side, skin.blending], [0, 2, 1])
  assert.equal(craft.u.uStone.value.x, 0)
})
test('a body with ordinary materials gets twins of stone, which stand on the same bones and share one small program', () => {
  const surface = (name, more = {}) => {
      const m = new THREE.SkinnedMesh(new THREE.BufferGeometry(), new THREE.MeshPhysicalMaterial({ name, ...more }))
      m.bind(bones)
      m.morphTargetInfluences = [0, 1]
      return m
    },
    bones = new THREE.Skeleton([new THREE.Bone()]),
    coatOf = surface('coat'),
    eye = surface('wet', { transparent: true, opacity: 0.2 }),
    craft = coat([coatOf, eye, surface('skin')]),
    twin = coatOf.children[0]
  assert.equal(craft.of().length, 2)
  assert.equal(eye.children.length, 0, 'glass over an eye gets none')
  const own = (mesh) => {
    const s = { uniforms: {}, vertexShader: '', fragmentShader: '' }
    mesh.material.onBeforeCompile(s)
    return s.uniforms.uTwin
  }
  assert.notEqual(own(eye), craft.u.uTwin, 'and never makes room for one')
  assert.equal(own(coatOf), craft.u.uTwin)
  assert.equal(twin.skeleton, bones)
  assert.equal(twin.morphTargetInfluences, coatOf.morphTargetInfluences, 'the face it had')
  assert.equal(new Set(craft.of().map((m) => m.customProgramCacheKey() + Object.keys(m.defines))).size, 1)
  assert.ok(craft.of().every(isRock))
  craft.stone(1)
  assert.ok(!twin.visible, 'not built yet: plain grey')
  assert.equal(craft.u.uTwin.value, 0)
  craft.reset()
  craft.wear(true)
  assert.ok(twin.visible)
  craft.wear(false)
  craft.ready = true
  craft.stone(0.01)
  assert.ok(twin.visible, 'it grows from the start')
  assert.equal(craft.u.uTwin.value, 1)
  craft.reset()
  assert.ok(!twin.visible)
  assert.equal(craft.u.uTwin.value, 0)
})
test('only who burns carries the ash, and nobody carries the stone', () => {
  const text = (c) =>
      ['top', 'cut', 'hurt', 'end']
        .map((k) => {
          const t = c.glsl[k]
          return typeof t === 'function' ? t('skin') : t || ''
        })
        .join('\n'),
    body = { meshes: [] },
    burns = text(new Craft(body, true)),
    other = text(new Craft(body))
  assert.match(burns, /ashLeft < 0/)
  assert.doesNotMatch(other, /craftNoise/)
  for (const t of [burns, other]) assert.doesNotMatch(t, /craftPlates|craftStone|uBreak/)
  assert.match(ROCK.map((c) => Object.values(c).join('')).join(''), /craftPlates/)
})

test('a body that a finisher took apart, or an entrance hides, stays hidden. Who burned up comes back', () => {
  const nothing = () => {},
    body = () => ({ group: new THREE.Group(), where: () => [0, 1, 0], shade: { visible: true }, craft: null }),
    cast = ['sable', 'mako'].map((id) => ({ id, who: id, body: body(), bone: () => [0, 1, 0], face: 1 }))
  const fx = { craft: { ashes: nothing, crust: nothing }, forge: { fall: nothing }, haul: nothing },
    view = new Skills({ cast, fx, scene: new THREE.Scene() }),
    { m, me, step } = ring('sable', 'mako', { gap: 2 }),
    none = [],
    scene = [{ name: 'scene' }, { name: 'scene' }]
  const seen = () => cast[0].body.group.visible
  view.update(m, 1, 1 / 60, 1 / 60, none)
  assert.ok(seen())
  for (const over of [scene, none]) {
    cast[1].body.group.visible = false
    for (let i = 0; i < 5; i++) view.update(m, 1, 1 / 60, 1 / 60, over)
    assert.equal(cast[1].body.group.visible, false)
    assert.equal(cast[1].body.shade.visible, false)
  }
  cast[1].body.group.visible = true
  beginMove(m, me, 'bS')
  let went = false
  for (let i = 0; i < 80; i++) {
    step()
    view.update(m, 1, 1 / 60, 1 / 60, none)
    went ||= !seen()
  }
  assert.ok(went, 'she was away')
  assert.ok(seen(), 'and is there again')
})
