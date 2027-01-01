import { present } from './present.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { playScene } from '../src/sim/throws.ts'
import { IN, EDGE, CRANE } from '../src/sim/limits.ts'
import { FIGHTERS } from '../src/sim/moves.ts'
import { keysOf, frameData } from '../src/sim/frames.ts'
import { ring, until, both, type Reply, type RingOptions, type SpecialOptions, type Ring } from './ring.ts'

const forge = (side: number, foe = 'sable', b: Reply = () => 0, o: RingOptions = {}) => {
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
    d = present(FIGHTERS.mako.moves.bS.drops)[0]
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
  for (const b of [(n: number, r: Ring) => (n > 24 ? r.back() | IN.D : IN.D), () => IN.D])
    assert.equal(forge(side, 'sable', b).ev.of('hit').length, 1)
})
both(
  'there is time to get off the place, on foot for the quick ones, forward with a dash for the heavy ones, and then it strikes the floor',
  (side) => {
    for (const foe of Object.keys(FIGHTERS))
      for (const way of ['fwd', 'back'] as const) {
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
  const w = present(r.m.statues[1 - side])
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

const drag = (side: number, { gap = 2.4, id = 'bS', b = () => 0, foe = 'sable', ...o }: SpecialOptions = {}) => {
    const r = ring('bram', foe, { side, gap, ...o })
    r.press(id)
    let n = 0
    while (n++ < 80) r.step(0, b(n, r))
    return r
  },
  apart = (r: Ring) => Math.abs(r.me.x - r.o.x)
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
