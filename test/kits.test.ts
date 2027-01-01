import type { ClipLibrary } from '../src/anim/pose.ts'
import { ear } from './ring.ts'
import { present } from './present.ts'
import { silentWorld } from '../dev/audio/silent.ts'
import type { Kits, MatchOptions } from '../src/sim/types.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { beginMove } from '../src/sim/attack.ts'
import { Match } from '../src/sim/match.ts'
import { IN, EDGE, REVISION } from '../src/sim/limits.ts'
import { FIGHTERS, FREE, FREE_RULES, STYLE } from '../src/sim/moves.ts'
import { keysOf, frameData, moveList, STRINGS } from '../src/sim/frames.ts'
import { SCORE } from '../src/anim/mocap/score.ts'
import { moves } from '../ranger/runtime/moves.ts'
import { KICKS } from '../ranger/kicks.ts'
import { LIGHTNING } from '../ranger/lightning.ts'
import { CLIPS } from '../src/anim/sable.ts'
import { ROUTES, HABITS, LEAN } from '../src/game/ai.ts'
import { ROSTER, pairLoader } from '../src/fighter/roster.ts'
import { LINES, strengths, endings, titled } from '../src/ui/facts.ts'
import { against, first } from '../src/game/ladder.ts'
import { table } from './table.ts'
import { trace } from './trace.ts'

const sable: ClipLibrary['CLIPS'] = CLIPS
const { L, R, U, D, A, B, C, S, T, G } = IN,
  KITS = Object.keys(FIGHTERS)
const setup = (a: string, b: string, gap = 1, options: MatchOptions = {}) => {
  const e = ear(),
    m = new Match(a, b, e, options)
  m.start(1)
  m.fight()
  m.f[0].x = m.f[0].prevX = -gap / 2
  m.f[1].x = m.f[1].prevX = gap / 2
  return Object.assign(m, { heard: e.of.bind(e) })
}
const hold = (m: Match, a: number, b: number, n = 1) => {
  for (let i = 0; i < n; i++) m.step(a, b)
}

test('Sable and Mako have the numbers they always had', () => {
  const sum = (t: Kits) =>
    createHash('sha256')
      .update(
        JSON.stringify(
          [t.sable, t.mako].map((f) => ({
            ...f,
            moves: Object.fromEntries(Object.entries(f.moves).filter(([id]) => !id.startsWith('bS'))),
          })),
        ),
      )
      .digest('hex')
      .slice(0, 16)
  assert.equal(sum(FIGHTERS), 'af7a8b8177059386')
  assert.equal(sum(FREE), '6dcd20a1e93fd5ec')
})
test('and fight as they always did. When this fails on purpose, raise REVISION in src/sim/limits.ts, or old tapes and players online would not notice', () => {
  assert.equal(REVISION, 8)
  const was = {
    recorded: {
      'sable mako': '71c7c37f1a9cf6cc',
      'mako sable': '5b8101ad8974ba13',
      'sable sable': '22c8f67a43aacaba',
      'mako mako': 'bce3caa0a45e695b',
    },
    free: {
      'sable mako': 'e11da0dd8d1d315a',
      'mako sable': 'c87f359195e7d89a',
      'sable sable': 'b2db1d96c2dac050',
      'mako mako': '7477deac4ab3425b',
    },
  }
  const kept = [FIGHTERS, FREE].flatMap((t) => [t.sable, t.mako].map((f) => [f, f.moves] as const))
  for (const [k, moves] of kept)
    k.moves = Object.fromEntries(Object.entries(moves).filter(([id]) => !id.startsWith('bS')))
  try {
    for (const [name, list] of Object.entries(was))
      for (const [pair, sum] of Object.entries(list))
        assert.equal(
          trace(pair.split(' ')[0], pair.split(' ')[1], { rules: name === 'free' ? FREE_RULES : {} }),
          sum,
          `${pair} (${name})`,
        )
  } finally {
    for (const [k, moves] of kept) k.moves = moves
  }
})
test('a fighter has a kit for the numbers and a style for everything else. The free bodies have numbers for the styles only', () => {
  const m = new Match('vesper', 'flint', { send() {} }),
    n = new Match('vesper', 'flint', { send() {} }, FREE_RULES)
  assert.deepEqual(
    m.f.map((f) => [f.who, f.kit]),
    [
      ['sable', 'vesper'],
      ['mako', 'flint'],
    ],
  )
  m.f.forEach((f) => assert.equal(f.d, FIGHTERS[f.kit]))
  assert.deepEqual(
    n.f.map((f) => [f.who, f.kit]),
    [
      ['sable', 'sable'],
      ['mako', 'mako'],
    ],
  )
  n.f.forEach((f) => assert.equal(f.d, FREE[f.kit]))
})
test('a kit is complete: numbers, takes, plans, strings and words', () => {
  assert.deepEqual([...ROSTER], KITS)
  for (const id of KITS) assert.ok(['sable', 'mako'].includes(STYLE[id]))
  for (const id of KITS) {
    for (const list of [ROUTES, HABITS, LEAN, STRINGS, LINES]) assert.ok(list[id], id)
    if (id !== 'ranger') assert.ok(SCORE[id], id)
    for (const [k, m] of Object.entries(FIGHTERS[id].moves)) {
      assert.ok(m.super || m.hits.every((h) => (h.meet ?? 0) > 0), `${id} ${k} has no height to land at`)
      if (id === 'ranger') {
        if (m.hand) {
          const take = present(Object.entries(moves).find(([k]) => Number(k) === m.hand))[1]
          assert.equal(m.motion, take.id)
          assert.equal(m.total, m.again ? 16 : take.length)
          if (!take.defense) assert.equal(m.hits[0].from, m.again ? 5 : take.impact)
        } else {
          const clip = m.motion || m.clip
          const take =
            clip === 'frontKick' || clip === 'roundKick'
              ? KICKS[clip]
              : (sable[clip] ?? (clip === 'lightning' ? LIGHTNING : undefined))
          assert.ok(take?.keys?.length || m.grab, `${id} ${clip} has no take`)
          if (clip === 'lightning') assert.ok(present(take).keys.some(([t]) => t === m.shots[0].at))
        }
        continue
      }
      const s = SCORE[id][m.clip]
      if (!s) assert.ok(m.grab, `${id} ${m.clip} has no take`)
      if (Array.isArray(s) || !s?.keys) continue
      for (let i = 1; i < s.keys.length; i++)
        assert.ok(s.keys[i][0] > s.keys[i - 1][0] && s.keys[i][1] >= s.keys[i - 1][1], `${id} ${m.clip} runs forward`)
      if (id !== 'sable' && id !== 'mako' && m.special && !m.air)
        assert.equal(present(s.keys.at(-1))[0], m.total, `${id} ${m.clip} is as long as the move`)
    }
    for (const [, v] of strengths(id)) assert.ok(v > 0 && v <= 1)
    assert.equal(endings(id).length, 2)
    assert.ok(moveList(id).moves.length >= 18)
  }
  for (const a of KITS)
    for (const b of KITS)
      if (a < b && STYLE[a] === STYLE[b])
        for (const k of ['S', 'fS', 'dS', 'jS']) assert.notEqual(titled(a, k), titled(b, k))
})

test('only one own ball of fire flies at a time: until it is gone the button gives the plain kicks', () => {
  for (const key of [S, T]) {
    const m = setup('vesper', 'flint', 7),
      p = m.f[0]
    p.meter = 2
    hold(m, S, 0)
    while (!m.shots.length) m.step(0, 0)
    while (!p.free) m.step(0, 0)
    assert.equal(m.shots.length, 1)
    p.meter = 2
    m.step(key, 0)
    assert.equal(p.id, 'B')
    assert.ok(p.meter >= 2, 'that costs nothing')
    while (m.shots.length || !p.free) m.step(0, 0)
    p.meter = 2
    m.step(key, 0)
    assert.equal(p.id, key === S ? 'S' : 'S+')
  }
  const m = setup('vesper', 'vesper', 7)
  m.step(S, 0)
  while (!m.shots.length) m.step(0, 0)
  m.step(0, S)
  assert.equal(m.f[1].id, 'S')
  const n = setup('sable', 'mako', 7),
    p = n.f[0]
  n.step(S, 0)
  while (!n.shots.length) n.step(0, 0)
  while (!p.free) n.step(0, 0)
  hold(n, 0, 0, 30)
  n.shots.push({
    ...FIGHTERS.sable.moves.S.shots[0],
    hot: false,
    who: 'sable',
    side: 0,
    dir: -1,
    x: -4,
    prevX: -4,
    t: 0,
    id: 900,
  })
  n.step(S, 0)
  assert.equal(p.id, 'S')
})
test('two balls that meet are both gone, the one with fire goes through the first', () => {
  const meet = (a: number, b: number, who = 'vesper') => {
    const m = setup('vesper', who, 5)
    m.f.forEach((f) => {
      f.meter = 2
    })
    m.step(a, b)
    let most = 0
    for (let i = 0; i < 80 && !m.heard('burst').length; i++) {
      m.step(0, 0)
      most = Math.max(most, m.shots.length)
    }
    assert.equal(most, 2)
    assert.equal(m.heard('burst').length, 1)
    return m.shots.map((s) => s.side)
  }
  assert.deepEqual(meet(S, S), [])
  assert.deepEqual(meet(T, T), [])
  assert.deepEqual(meet(T, S), [0])
  assert.deepEqual(meet(S, T), [1])
  assert.deepEqual(meet(T, S, 'sable'), [0], 'through a knife too')
  const m = setup('vesper', 'sable', 6.5)
  m.f[0].meter = 1
  m.step(T, 0)
  while (m.shots.length < 1) m.step(0, 0)
  const [ball] = m.shots
  assert.equal(ball.tough, 1)
  for (const n of [1, 2]) {
    m.shots.push({ ...ball, side: 1, tough: 0, dir: -1, x: ball.x + 0.8, prevX: ball.x + 0.8, id: 900 + n })
    hold(m, 0, 0, 8)
    assert.equal(m.shots.length, n === 1 ? 1 : 0)
  }
})
test('the ball hits, is blocked, parried and jumped over, from both sides, in the open and at the wall', () => {
  for (const side of [0, 1])
    for (const wall of [false, true]) {
      const run = (act: (step: { away: number; back: number }) => number, id = 'S') => {
          const m = setup(side ? 'mako' : 'vesper', side ? 'vesper' : 'mako', 2.8),
            p = m.f[side],
            o = m.f[1 - side],
            face = side ? -1 : 1,
            back = side ? L : R
          p.meter = 2
          if (wall) {
            o.x = o.prevX = EDGE * face
            p.x = p.prevX = o.x - 2.8 * face
          }
          const both = (a: number, b: number) => m.step(side ? b : a, side ? a : b)
          both(keysOf(id, face), 0)
          let t = 0
          while (t++ < 160 && !(m.shots.length === 0 && t > 40)) {
            const s = m.shots[0]
            both(0, act({ away: s ? Math.abs(s.x - o.x) : 9, back }))
          }
          return { m, o, p }
        },
        text = `side ${side}${wall ? ' at the wall' : ''}`
      const plain = run(() => 0)
      assert.equal(plain.m.heard('hit')[0]?.dmg, FIGHTERS.vesper.moves.S.shots[0].dmg, text)
      assert.equal(plain.m.heard('hit')[0].move, 'shot')
      const block = run(({ back }) => back)
      assert.equal(block.m.heard('block').length, 1, text)
      assert.equal(block.m.heard('hit').length, 0)
      assert.ok(block.o.hp > block.o.max - 20)
      const parry = run(({ away, back }) => (away < 0.85 ? back : 0))
      assert.equal(parry.m.heard('parry').length, 1, text)
      assert.equal(parry.o.hp, parry.o.max)
      const jump = run(({ away }) => (away < 2.1 ? U : 0))
      assert.equal(jump.m.heard('hit').length + jump.m.heard('block').length, 0, text)
      const fire = run(() => 0, 'S+')
      assert.equal(fire.m.heard('hit')[0]?.dmg, FIGHTERS.vesper.moves['S+'].shots[0].dmg, text)
      hold(fire.m, 0, 0, 60)
      assert.ok(
        fire.m.heard('land').some((e) => e.side === 1 - side && e.fall),
        `${text}: with fire it throws them down`,
      )
    }
})

const mid = (kit: string, id: string, f: number, foe: string, gap = 3) => {
  const m = setup(kit, foe, gap),
    p = m.f[0]
  p.meter = 2
  beginMove(m, p, id)
  while (p.f < f) m.step(0, 0)
  return m
}
test('while the legs are off the floor a low blow and a floor wave pass under them, and no hand gets hold of them', () => {
  for (const [kit, id, at] of [
    ['vesper', 'fS', 14],
    ['flint', 'fS', 17],
    ['wren', 'fS', 14],
  ] as const) {
    const strike = (foe: string, move: string, from: number = at) => {
      const m = mid(kit, id, from, foe),
        [p, q] = m.f
      q.x = q.prevX = p.x + 0.8
      const d = q.d.moves[move]
      beginMove(m, q, move)
      q.f = (d.hits[0]?.from ?? present(d.at)[0]) - 1
      const hp = p.hp
      hold(m, 0, 0, 3)
      return { p, lost: hp - p.hp }
    }
    for (const [foe, move] of [
      ['sable', 'dA'],
      ['sable', 'dB'],
      ['mako', 'dA'],
      ['mako', 'dB'],
      ['flint', 'dS'],
    ])
      assert.equal(strike(foe, move).lost, 0, `${foe} ${move} passes under ${kit}`)
    assert.ok(strike('sable', 'dA', 3).lost > 0, 'not before they are off')
    assert.notEqual(strike('mako', 'G').p.state, 'held')
    assert.equal(strike('mako', 'G', 3).p.state, 'held')
    const high = strike('sable', 'A')
    assert.ok(high.lost > 0)
    assert.equal(high.p.state, 'float', 'a blow that lands throws them over')
    const m = mid(kit, id, at, 'mako'),
      wave = FIGHTERS.mako.moves.dS.shots[0],
      x = m.f[0].x + 0.5
    m.shots.push({ ...wave, side: 1, hot: false, who: 'mako', dir: -1, x, prevX: x, t: 0, id: 900 })
    hold(m, 0, 0, 8)
    assert.equal(m.f[0].hp, m.f[0].max, `the wave passes under ${kit}`)
  }
})
test('who lands on their own back can be hit there, but not grabbed', () => {
  const m = mid('flint', 'fS', 40, 'sable'),
    [p, q] = m.f
  q.x = q.prevX = p.x + 0.8
  beginMove(m, q, 'dA')
  hold(m, 0, 0, 7)
  assert.ok(p.hp < p.max)
  assert.equal(p.state, 'float')
  const n = mid('flint', 'fS', 40, 'mako')
  n.f[1].x = n.f[1].prevX = n.f[0].x + 0.8
  beginMove(n, n.f[1], 'G')
  hold(n, 0, 0, 12)
  assert.notEqual(n.f[0].state, 'held')
})

test('under Compass there is nothing to hit up high: a ball, a knife and a blow to the head pass over her', () => {
  const { duck } = FIGHTERS.wren.moves.S,
    [[a, b, high]] = present(duck)
  assert.ok(high < FIGHTERS.wren.low)
  const shot = (foe: string, at: number) => {
    const m = mid('wren', 'S', at, foe),
      p = m.f[0],
      x = p.x + 0.7
    m.shots.push({
      ...FIGHTERS[foe].moves.S.shots[0],
      side: 1,
      hot: false,
      who: STYLE[foe],
      dir: -1,
      x,
      prevX: x,
      t: 0,
      id: 900,
    })
    hold(m, 0, 0, 12)
    return p.max - p.hp
  }
  for (const foe of ['sable', 'vesper']) {
    assert.equal(shot(foe, a), 0, foe)
    assert.ok(shot(foe, b + 1) > 0, `${foe}: she stands again`)
  }
  const strike = (foe: string, move: string) => {
    const m = mid('wren', 'S', a, foe),
      [p, q] = m.f
    q.x = q.prevX = p.x + 0.8
    q.face = -1
    beginMove(m, q, move)
    q.f = q.d.moves[move].hits[0].from - 1
    hold(m, 0, 0, 3)
    return p.max - p.hp
  }
  assert.equal(strike('sable', 'A'), 0)
  assert.equal(strike('vesper', 'C'), 0)
  assert.ok(strike('sable', 'dB') > 0, 'a sweep finds her')
})

test('Wren and Bram have a second blow on the light button, and it counts in full', () => {
  for (const kit of ['wren', 'bram', 'sable', 'vesper']) {
    const m = setup(kit, 'mako', 0.9),
      p = m.f[0],
      seen: string[] = []
    m.step(A, 0)
    for (let i = 0; i < 120 && seen.length < 3; i++) {
      m.step(i % 6 < 3 ? 0 : A, 0)
      if (p.id && seen.at(-1) !== p.id) seen.push(p.id)
    }
    assert.deepEqual(
      seen,
      { sable: ['A', 'B', 'dB'], vesper: ['A', 'B', 'dB'], wren: ['A', 'AA', 'dB'], bram: ['A', 'AA', 'B'] }[kit],
      kit,
    )
    if (!FIGHTERS[kit].moves.AA) continue
    const { AA } = FIGHTERS[kit].moves,
      second = present(m.heard('hit').find((e) => e.move === 'AA'))
    assert.ok(second.dmg > AA.hits[0].dmg * 0.85, `${kit}: ${second.dmg} of ${AA.hits[0].dmg}`)
    assert.ok(p.easy, 'what comes after it by itself is the easy string')
  }
})
test('Armada comes from the stand only: in a string forward and the button is the plain kick, and nobody else has it', () => {
  const m = setup('wren', 'mako', 1.4),
    p = m.f[0]
  m.step(R | C, 0)
  assert.equal(p.id, 'fC')
  const n = setup('wren', 'mako', 0.9),
    q = n.f[0]
  n.step(A, 0)
  while (!n.heard('hit').length) n.step(R, 0)
  for (let i = 0; i < 30 && q.id === 'A'; i++) n.step(i % 2 ? R : R | C, 0)
  assert.equal(q.id, 'C')
  for (const kit of KITS)
    if (kit !== 'wren') {
      const o = setup(kit, 'wren', 1.4)
      o.step(R | C, 0)
      assert.equal(o.f[0].id, 'C', kit)
    }
})
test('Cartwheel has to be blocked standing, Windfall low', () => {
  for (const [id, wrong, right] of [
    ['fS', R | D, R],
    ['dS', R, R | D],
  ] as const)
    for (const [keys, state] of [
      [wrong, 'hit'],
      [right, 'block'],
    ] as const) {
      const m = setup('wren', 'mako', 1.3),
        [p, q] = m.f
      hold(m, 0, keys, 1)
      beginMove(m, p, id)
      for (let i = 0; i < 60 && !m.heard('hit').length && !m.heard('block').length; i++) {
        q.backAt = -99
        m.step(0, keys)
      }
      assert.equal(m.heard(state).length, 1, `${id} ${state}`)
    }
})
test('no guard helps against Bearhug, but a jump, a blow and the throw button do', () => {
  const run = (act: (step: { t: number; m: Match; q: Match['f'][number] }) => number, id = 'fS') => {
    const m = setup('bram', 'sable', 1.5),
      [p, q] = m.f
    p.meter = 1
    m.step(keysOf(id), 0)
    for (let i = 0; i < 90 && p.id === id; i++) {
      q.backAt = -99
      m.step(0, act({ t: p.f, m, q }))
    }
    return { m, p, q }
  }
  assert.equal(run(() => 0).m.heard('throw').length, 1)
  assert.equal(run(({ t }) => (t > 14 ? R : 0)).m.heard('throw').length, 1, 'blocked')
  const jump = run(({ t }) => (t > 15 && t < 20 ? U | R : 0))
  assert.equal(jump.m.heard('throw').length, 0)
  const { m, p } = run(({ t }) => (t > 14 && t < 17 ? A : 0))
  assert.ok(m.heard('hit').some((e) => e.by === 1 && !e.armor))
  assert.equal(m.heard('throw').length, 0)
  assert.ok(p.hp < p.max)
  const torn = run(({ m }) => (m.f[0].f > 20 ? (m.tick % 2 ? G : 0) : 0))
  assert.equal(torn.q.hp, torn.q.max, 'torn loose')
  const hot = run(({ t }) => (t > 14 && t < 17 ? A : 0), 'fS+')
  assert.ok(hot.m.heard('hit').some((e) => e.armor))
  assert.equal(hot.m.heard('throw').length, 1, 'with fire he walks through one blow')
  assert.ok(
    FIGHTERS.bram.moves.fS.total - present(FIGHTERS.bram.moves.fS.at)[1] >= 28,
    'and who sees it coming has all the time in the world',
  )
})
test('Bram takes one blow on the way to a bigger one, and Groundbreaker throws them up for more', () => {
  for (const id of ['C', 'S']) {
    const m = mid('bram', id, present(FIGHTERS.bram.moves[id].armor)[0] + 1, 'sable', 1.1),
      [, q] = m.f
    beginMove(m, q, 'A')
    hold(m, 0, 0, 60)
    assert.ok(
      m.heard('hit').some((e) => e.armor && e.by === 1),
      id,
    )
    assert.ok(
      m.heard('hit').some((e) => e.by === 0 && e.move === id),
      id,
    )
  }
  const m = setup('bram', 'sable', 1.0),
    [p, q] = m.f
  m.step(D | S, 0)
  while (q.state !== 'float') m.step(0, 0)
  const x = q.x
  let most = 0
  while (!p.free) {
    m.step(0, 0)
    most = Math.max(most, q.y)
  }
  assert.ok(most > 1.2, `only ${most} m up`)
  assert.ok(Math.abs(q.x - x) < 0.5)
  assert.ok(q.y > 0.3, 'there is time for one more')
})
test('Vesper has two kicks on one button, and nothing goes between them', () => {
  const m = setup('vesper', 'mako', 0.9),
    p = m.f[0]
  let t = 0
  m.step(B, 0)
  while (!m.heard('hit').length) m.step(0, 0)
  while (p.id === 'B' && t++ < 80) m.step(t % 4 ? 0 : C, 0)
  assert.equal(m.heard('hit').filter((e) => e.move === 'B').length, 2)
  assert.equal(p.id, 'C')
})
test('the ball keeps her safe from afar only: who stands close may answer a blocked one', () => {
  assert.ok(-present(frameData('vesper', 'S').block) > 5)
  const m = setup('vesper', 'flint', 4.5)
  m.step(S, 0)
  while (!m.heard('block').length) m.step(0, R)
  while (m.f[1].state === 'guard') m.step(0, 0)
  assert.ok(m.f[0].free)
})
test('Updraft beats a jump from its first steps, but only the one with fire is a way out', () => {
  const { dS, 'dS+': hot } = FIGHTERS.vesper.moves
  assert.deepEqual(dS.invulnerable, [1, 7])
  assert.ok(dS.hits[0].from >= dS.invulnerable[1])
  assert.ok(hot.invulnerable && hot.invulnerable[0] === 0 && hot.invulnerable[1] > hot.hits[1].to - 1)
  const m = setup('vesper', 'mako', 1.7),
    [p, q] = m.f
  m.step(0, U | L)
  while (q.y <= 0 || q.vy > 0.3) m.step(0, L)
  m.step(D | S, C)
  hold(m, 0, L, 30)
  assert.ok(m.heard('hit').some((e) => e.by === 0 && e.move === 'dS'))
  assert.equal(p.hp, p.max)
})
test('Flint walks through a light answer with Deadbolt, and pays for a blocked one', () => {
  const m = setup('flint', 'sable', 1.2),
    [p] = m.f
  m.step(S, 0)
  m.step(0, A)
  hold(m, 0, 0, 40)
  assert.ok(m.heard('hit').some((e) => e.armor))
  assert.ok(m.heard('hit').some((e) => e.by === 0 && e.move === 'S'))
  assert.ok(p.hp < p.max)
  const d = frameData('flint', 'S')
  assert.ok(present(d.hit) >= 10, 'it leaves them dazed')
  assert.ok(-present(d.block) >= frameData('sable', 'C').start, 'long enough for a heavy blow')
  assert.ok(present(frameData('flint', 'S+').block) > 0, 'with fire it breaks the guard open')
  assert.ok(-present(frameData('flint', 'fS').block) > 25, 'Wrecking Ball is a gift when it is blocked')
  assert.ok(-present(frameData('flint', 'dS').block) > 8)
})

const everybody = async (who: string) => {
  const t = table(),
    loads: string[] = []
  function body(id: string) {
    const member = silentWorld([STYLE[id]]).cast[0]
    return Object.assign(member, { id, body: Object.assign(member.body, { dispose() {} }) })
  }
  const cast = [body('sable'), body('mako')]
  t.world.cast = cast
  t.world.mocap = true
  const own = pairLoader(
    cast,
    (id) => {
      loads.push(id)
      return body(id)
    },
    (next) => cast.splice(0, 2, ...next),
  )
  Object.assign(t.g, { preparePair: own.preparePair.bind(own), cancelPair: own.cancel.bind(own) })
  t.g.roster.push(...KITS.slice(2))
  t.audio.setMuted(true)
  t.g.start()
  t.g.act('play', { mode: 'ladder' })
  await t.soon()
  t.g.act('pick', { p1: who, p2: 'mako', mode: 'ladder' })
  await t.soon()
  await t.soon()
  return { ...t, loads }
}
test('the rungs of the ladder go through all the others, the first one is who it always was', async () => {
  assert.deepEqual(
    Array.from({ length: 8 }, (_, n) => against('sable', n, ['sable', 'mako'])),
    Array(8).fill('mako'),
    'with two bodies nothing changes',
  )
  for (const who of KITS) {
    const met = Array.from({ length: 8 }, (_, n) => against(who, n, KITS))
    assert.equal(met[0], first(who))
    assert.ok(!met.includes(who))
    assert.equal(new Set(met).size, KITS.length - 1)
    met.forEach((id, n) => assert.notEqual(id, met[n + 1]))
  }
  const t = await everybody('vesper'),
    { g, ui, until, soon, run } = t,
    met = []
  for (let n = 0; n < 6; n++) {
    until(() => g.match.phase === 'fight', 12)
    met.push(g.match.f[1].kit)
    assert.equal(g.match.f[0].kit, 'vesper')
    assert.deepEqual(g.pair, ['vesper', met.at(-1)])
    while (ui.open !== 'result') {
      if (g.match.phase === 'fight') {
        g.match.f[1].hp = 1
        g.match.f[1].x = g.match.f[0].x + g.match.f[0].face * 0.7
        g.match.f[1].safe = 0
        t.g.tap(0, A)
      }
      if (g.match.phase === 'daze') g.act('finisher', { id: 'cuts' })
      run(0.1)
    }
    if (n % 2) {
      run(1.2)
      await soon()
    }
    g.act('rematch')
    await soon()
    await soon()
    assert.equal(ui.open, null)
    assert.equal(present(g.flow.run).rung, n + 1)
  }
  assert.deepEqual(
    met,
    [0, 1, 2, 3, 4, 5].map((n) => against('vesper', n, KITS)),
  )
})
