import { present } from './present.ts'
import assert from 'node:assert/strict'
import { clearProps } from '../src/sim/props.ts'
import { IN, EDGE } from '../src/sim/limits.ts'
import { FIGHTERS } from '../src/sim/moves.ts'
import { keysOf, frameData } from '../src/sim/frames.ts'
import { ring, until, both, type SpecialOptions, type Ring, type Buttons } from './ring.ts'

const BALL = FIGHTERS.ranger.moves['bS+'].shots[0],
  hang = (side: number, { foe = 'sable', gap = 2.6, b = () => 0, ...o }: SpecialOptions = {}) => {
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
  over_ = (r: Ring, a?: Buttons, b?: Buttons) => until(r, () => !r.m.shots.length, a, b)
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
      assert.ok(!present(d.ev.of('burst').at(-1)).why)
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
  assert.equal(present(r.ev.of('burst').at(-1)).why, 'struck')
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
  assert.ok(near >= present(BALL.ahead) - 1e-9, `${near}`)
  const v = s.v
  r.press('B')
  until(r, () => s.sent === null)
  assert.ok(s.v > v * 4 && !s.ball && !s.tough)
  assert.equal(r.ev.of('shot').length, 2)
  over_(r)
  const [e] = r.ev.of('hit')
  assert.equal(e.dmg, present(present(BALL.sent).dmg))
  assert.ok(!e.ball)
})

const PLAIN = FIGHTERS.ranger.moves.bSS.shots[0],
  hold = (side: number, n: number, { foe = 'sable', gap = 2.6, b = () => 0, ...o }: SpecialOptions = {}) => {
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
    const [at, id] = present(FIGHTERS.ranger.moves.bS.keep)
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
        present(present(PLAIN.sent).dmg) < present(present(BALL.sent).dmg),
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
  assert.equal(present(s.ev.of('burst').at(-1)).why, 'struck')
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
    assert.equal(e.dmg, present(present(PLAIN.sent).dmg))
    assert.ok(!e.signature)
    for (const [n, start] of [
      [1, () => hold(side, 60, { gap: 4.2 })],
      [40, () => hold(side, 60, { gap: 4.2 })],
      [40, () => hang(side, { gap: 4.2 })],
    ] as const) {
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

const COALS = present(FIGHTERS.wren.moves.bS.coals),
  lit = (side: number, { gap = 2.2, id = 'bS', foe = 'sable', b = () => 0, ...o }: SpecialOptions = {}) => {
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
  dirOf = (r: Ring) => Math.sign(r.o.x - r.me.x)
both(
  'a strip of coals lies in front of her, catches, burns whoever has a foot on it, guard or not, and is used up',
  (side) => {
    for (const b of [() => 0, (_n: number, r: Ring) => r.back(), (_n: number, r: Ring) => r.back() | IN.D]) {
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
    assert.ok(e.lies && e.dmg !== undefined && e.dmg > 0 && e.dmg < COALS.dmg)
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
