import { present } from './present.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { hurtBox } from '../src/sim/boxes.ts'
import { playScene } from '../src/sim/throws.ts'
import { petrify } from '../src/sim/statues.ts'
import { IN, EDGE, STATUE } from '../src/sim/limits.ts'
import { away } from '../src/sim/fighter.ts'
import { FIGHTERS } from '../src/sim/moves.ts'
import { keysOf, frameData, moveList } from '../src/sim/frames.ts'
import { ring, until, both, type Reply, type RingOptions } from './ring.ts'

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
    assert.ok(list.every((d) => d.title === name && d.keys[0] === 'back' && d.start > 0 && (d.total ?? 0) > 0))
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
  assert.deepEqual(moveList('ranger').moves.find((d) => d.id === 'bSS')?.keys, ['back', 'hold', 'S'])
})

both('she burns up, is gone, and cuts into their back', (side) => {
  const r = ring('sable', 'mako', { side, gap: 2.4 }),
    was = r.me.x,
    way = r.me.face
  r.press('bS')
  const d = present(r.me.def),
    [from, to] = present(d.gone)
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
  assert.ok(Math.abs(r.me.x - (r.o.x + way * present(d.behind))) < 1e-9, 'behind the back')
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
  ] as const) {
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
    const open = -present(frameData('sable', 'bS').block)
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
  const shoot = (b: Reply, foe = 'mako', gap = 3) => {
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
  const fly = (b: Reply) => {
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

const stand = (side: number, foe = 'mako', o: RingOptions = {}) => {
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
  assert.equal(n, present(FIGHTERS.flint.moves.bS.statue).at)
  const s = present(r.m.statues[side])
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
    near = Math.min(near, Math.abs(r.o.x - present(r.m.statues[side]).x))
  }
  assert.equal(r.o.stone, false)
  assert.ok(Math.abs(r.o.x - present(r.m.statues[side]).x) >= STATUE.wide + r.o.d.wide - 1e-6)
  const j = stand(side, 'sable', { gap: 1.5 }),
    s = present(j.m.statues[side]),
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
  assert.equal(n, present(FIGHTERS.flint.moves.bS.statue).life)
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
  const w = present(r.m.statues[side])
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
  petrify(r.m, r.me, r.o, present(r.m.statues[0]))
  assert.ok(r.o.air)
  until(r, () => r.o.y <= 0)
  assert.ok(r.o.stone && r.o.state === 'hit')
})
