import type { ClipDraft } from '../src/anim/pose.ts'
import type { Rules, MatchOptions, LiveShot, Phase } from '../src/sim/types.ts'
import { createEvents, type EventName, type TapedEvent, type EventMap } from '../src/events.ts'
import { present } from './present.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { endFinisher } from '../src/sim/ending.ts'
import { beginMove } from '../src/sim/attack.ts'
import { updateShots } from '../src/sim/shots.ts'
import { Match } from '../src/sim/match.ts'
import { IN, EDGE } from '../src/sim/limits.ts'
import { FIGHTERS, STYLE, FINISHERS, FREE_RULES } from '../src/sim/moves.ts'
import { keysOf, frameData, moveList, STRINGS } from '../src/sim/frames.ts'
import { search } from './search.ts'
import { chance } from '../src/math.ts'
import { Clip, makePoses } from '../src/anim/clip.ts'
import { Rig } from '../src/anim/rig.ts'
import { skeleton as mako } from '../src/fighter/mako/skeleton.ts'
import { skeleton as sable } from '../src/fighter/sable/skeleton.ts'
import * as M from '../src/anim/mako.ts'
import * as S from '../src/anim/sable.ts'

const { L, R, U, D, A, B, C, T, G } = IN,
  SP = IN.S
const KEYS = [
  0,
  0,
  L,
  R,
  U,
  D,
  A,
  B,
  C,
  SP,
  T,
  G,
  R | SP,
  L | SP,
  D | SP,
  D | C,
  D | B,
  D | A,
  U | R,
  U | L,
  R | T,
  L | T,
  D | T,
  R | G,
  L | G,
  D | L,
  D | R,
]
const TABLES: Record<string, Rules> = { recorded: {}, free: FREE_RULES }
const KITS = Object.keys(FIGHTERS),
  PAIRS = [
    ['sable', 'mako'],
    ['mako', 'sable'],
    ['mako', 'mako'],
    ['sable', 'sable'],
    ['vesper', 'flint'],
    ['flint', 'sable'],
    ['mako', 'vesper'],
    ['flint', 'flint'],
  ]
const other = (k: number) => (k & ~3) | (k & L ? R : 0) | (k & R ? L : 0)
const setup = (a = 'sable', b = 'mako', gap = 1, options: MatchOptions = {}) => {
  const events = createEvents(),
    m = new Match(a, b, events, options)
  events.tape(true)
  m.start(1)
  m.fight()
  m.f[0].x = m.f[0].prevX = -gap / 2
  m.f[1].x = m.f[1].prevX = gap / 2
  return Object.assign(m, {
    heard<K extends EventName>(name: K): EventMap[K][] {
      return events.log
        .filter((event): event is TapedEvent & { data: EventMap[K] } => event.name === name)
        .map((event) => event.data)
    },
  })
}
const hold = (m: Match, a: number, b: number, n = 1) => {
  for (let i = 0; i < n; i++) m.step(a, b)
}

interface PlayOptions {
  a?: string
  b?: string
  watch?: (m: Match, i: number) => void
  limit?: number
  options?: MatchOptions
}
function play(
  seed: number,
  { a = 'sable', b = 'mako', watch = () => {}, limit = 60 * 700, options }: PlayOptions = {},
) {
  const r = chance(seed),
    m = setup(a, b, 2.5, options)
  let ka = 0,
    kb = 0,
    i = 0
  for (; i < limit; i++) {
    if (i % 5 === 0) ka = KEYS[Math.floor(r() * KEYS.length)]
    if (i % 7 === 0) kb = KEYS[Math.floor(r() * KEYS.length)]
    m.step(ka, kb)
    watch(m, i)
    if (m.phase === 'finisher' && m.p > 5) endFinisher(m)
    if (m.phase === 'ending' && m.p > 90 && (!m.match || m.done)) {
      if (m.match) return { m, steps: i }
      m.start(m.round + 1)
      m.fight()
    }
  }
  return { m, steps: i, stuck: true }
}
const digest = () => {
  let sum = 7
  return {
    add(m: Match) {
      for (const f of m.f)
        sum =
          (Math.imul(sum, 31) +
            Math.round(f.x * 1e5) +
            Math.round(f.y * 1e5) * 7 +
            f.hp * 13 +
            Math.round(f.meter * 1e4)) |
          0
    },
    get value() {
      return sum
    },
  }
}

for (const [name, options] of Object.entries(TABLES))
  test(`whole matches with random input stay inside the rules and always end (${name})`, () => {
    for (let s = 1; s <= 120; s++) {
      const still = [0, 0],
        pair = PAIRS[s % PAIRS.length]
      const { stuck, m } = play(s, {
        a: pair[0],
        b: pair[1],
        options,
        watch(m) {
          for (const f of m.f) {
            assert.ok(
              Number.isFinite(f.x) && Number.isFinite(f.y) && Math.abs(f.x) <= EDGE + 1e-9 && f.y >= 0,
              `inside the arena, seed ${s}`,
            )
            assert.ok(f.hp >= 0 && f.hp <= f.max && f.meter >= 0 && f.meter <= 3, 'health and meter have limits')
            still[f.side] =
              m.phase === 'fight' &&
              !f.free &&
              !m.cinema &&
              m.stop === 0 &&
              f.prevX === f.x &&
              f.prevY === f.y &&
              f.f === f.pf
                ? still[f.side] + 1
                : 0
            assert.ok(still[f.side] < 60, `${f.who} hangs in ${f.state}, seed ${s}`)
          }
          assert.ok(m.stop < 40)
        },
      })
      assert.ok(!stuck, `match ${s} never ended: ${m.phase} ${m.f.map((f) => f.state).join(',')}`)
      assert.equal(m.f[m.winner].wins, 2)
    }
  })
test('the same input gives the same fight', () => {
  const run = (options: MatchOptions) => {
    const d = digest()
    play(9, { options, watch: (m) => d.add(m) })
    return d.value
  }
  for (const options of Object.values(TABLES)) assert.equal(run(options), run(options))
})
for (const [name, options] of Object.entries(TABLES))
  test(`no side has an advantage: mirrored input gives the mirrored fight (${name})`, () => {
    for (let s = 1; s <= 30; s++) {
      const r = chance(s),
        [p, q] = PAIRS[s % PAIRS.length],
        m = setup(p, q, 2.5, options),
        n = setup(q, p, 2.5, options)
      let a = 0,
        b = 0
      for (let i = 0; i < 4000 && m.phase === 'fight'; i++) {
        if (i % 5 === 0) a = KEYS[Math.floor(r() * KEYS.length)]
        if (i % 7 === 0) b = KEYS[Math.floor(r() * KEYS.length)]
        m.step(a, b)
        n.step(other(b), other(a))
        for (const k of [0, 1]) {
          const f = m.f[k],
            g = n.f[1 - k]
          assert.ok(
            Math.abs(f.x + g.x) < 1e-6 && f.hp === g.hp && f.state === g.state,
            `seed ${s} step ${i}: ${f.who} ${f.state} ${f.x} ${f.hp} is not ${g.state} ${-g.x} ${g.hp}`,
          )
        }
      }
    }
  })

test('a press shows on the very next step, and one made during a hit stop is not lost', () => {
  const m = setup()
  m.step(A, 0)
  assert.equal(m.f[0].id, 'A')
  while (!m.f[0].landed) m.step(0, 0)
  assert.ok(m.stop > 0)
  m.stop = 30
  m.step(B, 0)
  hold(m, 0, 0, 30)
  m.step(0, 0)
  assert.equal(m.f[0].id, 'B', 'thirty frozen steps later it still counts')
})
test('hit stop: light 4 to 6, heavy 9 to 12, counter and last hit 16 to 22', () => {
  for (const who of KITS)
    for (const d of Object.values(FIGHTERS[who].moves))
      for (const h of [...d.hits, ...d.shots]) {
        const [least, most] = {
          light: [4, 6],
          solid: h.dmg < 50 ? [4, 6] : [6, 8],
          lash: h.trip ? [9, 12] : [4, 6],
          heavy: [9, 12],
          crush: [9, 12],
        }[h.kind]
        assert.ok(h.stop >= least && h.stop <= most, `${who} ${d.id} ${h.kind} ${h.stop}`)
      }
  const m = setup('sable', 'mako', 1)
  hold(m, 0, D | C, 3)
  hold(m, B, 0, 1)
  while (!m.heard('hit').length) m.step(0, 0)
  assert.ok(m.heard('hit')[0].counter && m.stop >= 15 && m.stop <= 22, `counter ${m.stop}`)
  const n = setup()
  n.f[1].hp = 5
  n.step(A, 0)
  while (!n.heard('hit').length) n.step(0, 0)
  assert.ok(n.stop >= 16 && n.stop <= 22)
  assert.ok(n.heard('hit')[0].last)
})
test('every move starts from plain button input', () => {
  for (const who of KITS)
    for (const [id, d] of Object.entries(FIGHTERS[who].moves))
      for (const side of d.again || d.follows ? [] : [0, 1]) {
        const m = setup(side ? 'sable' : who, side ? who : 'mako', 3),
          f = m.f[side],
          give = (k: number) => m.step(side ? 0 : k, side ? k : 0)
        f.meter = id === 'T' ? 3 : id.endsWith('+') ? 1 : 0
        if (id[0] === 'j') {
          give(U)
          for (let i = 0; i < 12; i++) give(0)
        }
        give(keysOf(id, f.face))
        if (Object.values(FIGHTERS[who].moves).some((e) => e.keep?.[1] === id))
          for (let i = 0; i < 20; i++) give(keysOf(id, f.face))
        assert.equal(f.id, id, `${who} ${id} on side ${side}`)
      }
})
test('two buttons together throw, also when they are not pressed quite at once', () => {
  const m = setup()
  m.step(A | B, 0)
  assert.equal(m.f[0].id, 'G')
  const n = setup()
  n.step(A, 0)
  n.step(A, 0)
  n.step(A | B, 0)
  hold(n, 0, 0, 1)
  assert.equal(n.f[0].id, 'G')
})

test('one button gives a first combo', () => {
  for (const [who, foe, want] of [
    ['sable', 'mako', ['A', 'B', 'dB']],
    ['mako', 'sable', ['A', 'B', 'C']],
  ] as const) {
    const m = setup(who, foe, 1),
      seen: string[] = []
    for (let t = 0; t < 110; t++) {
      m.step(t % 8 < 3 ? A : 0, 0)
      if (m.f[0].id && m.f[0].id !== seen.at(-1)) seen.push(m.f[0].id)
    }
    assert.deepEqual(seen.slice(0, want.length), want)
    assert.ok(Math.max(...m.heard('hit').map((h) => h.combo)) >= want.length)
  }
})
for (const [name, rules] of Object.entries(TABLES))
  test(`no endless combos, and no combo without the super takes more than half the health (${name})`, () => {
    for (const who of Object.keys(rules.fighters || FIGHTERS))
      for (const meter of [0, 3])
        for (const x of [0, 3.4]) {
          const { best, most, open } = search(who, { x, meter, wide: 70, supers: false, rules }),
            hp = (rules.fighters || FIGHTERS)[STYLE[who] === 'mako' ? 'sable' : 'mako'].hp
          assert.equal(open, 0, `${who} can go on: ${most.route.join(' ')}`)
          assert.ok(most.hits <= 16, `${most.hits} hits: ${most.route.join(' ')}`)
          assert.ok(best.damage < hp * 0.5, `${best.damage}: ${best.route.join(' ')}`)
          assert.ok(best.damage > hp * 0.22, 'and combos are worth learning')
        }
  })

test('blocking: high and low count, a tap just in time is a parry, hammering is not', () => {
  const blow = (id: string, dir: number, foe = 'mako') => {
    const m = setup(foe === 'mako' ? 'sable' : 'mako', foe, 1)
    hold(m, 0, R | dir, 12)
    m.step(keysOf(id), R | dir)
    for (let i = 0; i < 40 && !m.heard('hit').length && !m.heard('block').length; i++) m.step(0, R | dir)
    return m.heard('block').length ? 'block' : m.heard('hit').length ? 'hit' : 'none'
  }
  assert.equal(blow('dA', 0), 'hit')
  assert.equal(blow('dA', D), 'block')
  assert.equal(blow('B', 0), 'block')
  assert.equal(blow('C', D, 'sable'), 'hit')
  assert.equal(blow('C', 0, 'sable'), 'block')
  const m = setup()
  m.step(B, 0)
  hold(m, 0, 0, 4)
  hold(m, 0, R, 6)
  assert.equal(m.heard('parry').length, 1)
  assert.ok(m.f[1].meter > 0.3)
  const n = setup()
  for (let i = 0; i < 30; i++) n.step(i === 12 ? B : 0, i % 2 ? R : 0)
  assert.equal(n.heard('parry').length, 0)
  assert.ok(n.heard('hit').length + n.heard('block').length > 0)
})
test('two throws tear loose when each has hold of the other', () => {
  const both = (keys: number, safe: number) => {
    const m = setup('mako', 'mako', 1)
    m.f[1].safe = safe
    m.step(R | keys, L | keys)
    hold(m, 0, 0, 24)
    return m
  }
  assert.ok(both(G, 0).heard('parry')[0].tech)
  assert.ok(both(G, 0).heard('throw').length === 0)
  const m = setup('mako', 'mako', 1)
  m.step(G, G)
  hold(m, 0, 0, 24)
  assert.equal(m.heard('throw').length, 0)
  const one = both(G, 99)
  assert.equal(one.heard('throw').length, 1)
  assert.equal(one.heard('throw')[0].side, 1, 'the one who cannot be grabbed throws')
  const n = setup('sable', 'sable', 0.8)
  n.f[1].safe = 99
  n.step(G, G)
  hold(n, 0, 0, 24)
  assert.equal(n.heard('throw')[0]?.side, 1, 'the same with plain throws')
})
test('every combo gets its one real launch', () => {
  const m = setup('sable', 'mako', 0.9, { training: true }),
    high = () => {
      m.f[0].x = m.f[0].prevX = -0.45
      m.f[1].x = m.f[1].prevX = 0.45
      m.step(D | C, 0)
      let top = 0
      for (let i = 0; i < 150; i++) {
        m.step(0, 0)
        top = Math.max(top, m.f[1].y)
      }
      return top
    }
  const first = high(),
    second = high()
  assert.ok(first > 0.8)
  assert.ok(Math.abs(first - second) < 1e-9, `${first} then ${second}`)
})
test('a throw can be escaped before and shortly after the grab, the command grab cannot', () => {
  const grab = (keys: number, late: number) => {
    const m = setup('mako', 'sable', 1)
    m.step(keys, 0)
    while (!m.cinema && m.tick < 40) m.step(0, 0)
    assert.ok(m.cinema, 'grabbed')
    hold(m, 0, 0, late)
    m.step(0, G)
    hold(m, 0, 0, 200)
    return m
  }
  assert.equal(grab(G, 5).f[1].hp, 1000)
  assert.ok(grab(G, 14).f[1].hp < 1000, 'too late')
  assert.ok(grab(R | G, 2).f[1].hp < 1000, 'command grab')
})
test('both blows of one step count: a trade hurts both, two last blows are a double knock-out', () => {
  const m = setup('sable', 'sable', 1)
  hold(m, B, B, 1)
  hold(m, 0, 0, 30)
  assert.equal(m.f[0].hp, m.f[1].hp)
  assert.ok(m.f[0].hp < 1000)
  const n = setup('sable', 'sable', 1)
  n.f[0].hp = n.f[1].hp = 10
  hold(n, B, B, 1)
  hold(n, 0, 0, 60)
  assert.equal(n.heard('ko').length, 1)
  assert.ok(n.heard('ko')[0].double)
  assert.deepEqual(
    [n.heard('ko')[0].fallen, n.heard('ko')[0].side, n.heard('ko')[0].by],
    [[0, 1], -1, -1],
    'both fell, nobody won',
  )
  assert.deepEqual(
    n.f.map((f) => f.wins),
    [1, 1],
  )
  assert.equal(n.match, false)
  n.start(2)
  n.fight()
  n.f[0].x = -0.5
  n.f[1].x = 0.5
  n.f[0].hp = n.f[1].hp = 10
  hold(n, 0, 0, 1)
  hold(n, B, B, 1)
  hold(n, 0, 0, 60)
  assert.deepEqual(
    n.f.map((f) => f.wins),
    [1, 1],
    'nobody wins the match by falling too',
  )
  assert.equal(n.match, false)
})
test('a trade of two hot moves treats both sides alike', () => {
  const m = setup('sable', 'sable', 1.6)
  m.f[0].meter = m.f[1].meter = 1
  m.step(R | T, L | T)
  for (let i = 0; i < 20 && !m.heard('hit').length; i++) m.step(0, 0)
  const hits = m.heard('hit')
  assert.equal(hits.length, 2)
  for (const h of hits) {
    assert.equal(h.move, 'fS')
    assert.equal(h.hot, true)
  }
  assert.equal(m.f[0].meter, m.f[1].meter)
  assert.equal(m.f[0].hp, m.f[1].hp)
})
test('time: more health wins, level goes to sudden death, still level is a draw', () => {
  const m = setup('sable', 'mako', 3, { time: 1 })
  m.f[0].hp = 500
  hold(m, 0, 0, 61)
  assert.equal(m.phase, 'ending')
  assert.equal(m.winner, 1)
  const n = setup('sable', 'mako', 1, { time: 1 })
  hold(n, 0, 0, 61)
  assert.equal(n.heard('extra').length, 1)
  assert.equal(n.phase, 'fight')
  hold(n, A, 0, 30)
  assert.equal(n.phase, 'ending')
  assert.equal(n.winner, 0)
  const o = setup('sable', 'mako', 3, { time: 1 })
  hold(o, 0, 0, 662)
  assert.equal(o.phase, 'ending')
  assert.equal(o.winner, -1)
  assert.deepEqual(
    o.f.map((f) => f.wins),
    [1, 1],
  )
})
test('the loser of a round gets up again and can strike in the next one', () => {
  const m = setup('sable', 'mako', 0.9)
  m.f[1].hp = 1
  m.step(A, 0)
  hold(m, 0, 0, 30)
  assert.ok(m.f[1].dead)
  assert.equal(m.phase, 'ending')
  m.start(2)
  m.fight()
  assert.ok(!m.f[1].dead && !m.f[1].beaten)
  const hits = m.heard('hit').length
  m.f[0].x = m.f[0].prevX = -0.45
  m.f[1].x = m.f[1].prevX = 0.45
  m.step(0, A)
  hold(m, 0, 0, 30)
  assert.equal(m.heard('hit').length, hits + 1)
})
test('no blow lands any more once the time is up', () => {
  const run = (time: number) => {
    const m = setup('sable', 'mako', 0.9),
      [p, q] = m.f,
      h = FIGHTERS.sable.moves.A.hits[0]
    q.hp -= 100
    m.time = time
    beginMove(m, p, 'A')
    p.f = h.from - 1
    hold(m, 0, 0, 12)
    return { phase: m.phase, hits: m.heard('hit').length }
  }
  assert.deepEqual(run(600), { phase: 'fight', hits: 1 })
  assert.deepEqual(run(1), { phase: 'ending', hits: 0 })
})
test('a blade in the air passes harmlessly once the round is decided', () => {
  const shot = (): LiveShot => ({
    who: 'sable',
    hot: false,
    prevX: 0,
    id: 1,
    look: 'blade',
    at: 0,
    side: 0,
    x: 0,
    y: 1.2,
    dir: 1,
    v: 6,
    r: 0.12,
    t: 0,
    life: 3,
    dmg: 40,
    stun: 14,
    guard: 10,
    push: 2,
    stop: 6,
    kind: 'light',
  })
  const run = (phase: Phase) => {
    const m = setup('sable', 'mako', 2)
    m.phase = phase
    m.shots.push(shot())
    for (let i = 0; i < 30; i++) updateShots(m)
    return m.heard('hit').length
  }
  assert.equal(run('fight'), 1)
  assert.equal(run('ending'), 0)
})
test('a jump clears a blade, standing in its way does not', () => {
  const run = (key: number) => {
    const m = setup('sable', 'mako', 3)
    m.step(keysOf('S'), 0)
    hold(m, 0, 0, 14)
    hold(m, 0, key, 40)
    return m.heard('hit').length
  }
  assert.equal(run(0), 1)
  assert.equal(run(U), 0)
})
test('steps start and stop with weight: speed grows, brakes and turns without a jump', () => {
  for (const who of ['sable', 'mako']) {
    const m = setup(who, 'mako', 4),
      f = m.f[0],
      most = f.d.walk / 60
    let x = f.x,
      v = 0
    const go = (keys: number, n: number) => {
      for (let i = 0; i < n; i++) {
        m.step(keys, 0)
        const w = f.x - x
        assert.ok(Math.abs(w - v) < most * 0.4, `${who} jumps from ${v} to ${w}`)
        v = w
        x = f.x
      }
    }
    go(R, 1)
    assert.ok(v > 0 && v < most * 0.5, 'it moves on the first step, but not at full speed')
    go(R, 14)
    assert.ok(Math.abs(v - most) < 1e-6, 'full speed')
    go(L, 20)
    assert.ok(v < 0)
    go(0, 12)
    assert.equal(v, 0)
    assert.equal(f.state, 'idle')
  }
})
test('the end of a match: the loser sways, keys or a direct pick choose a finisher, without input the loser falls', () => {
  const end = (blow = B) => {
    const m = setup()
    m.f[0].wins = 1
    m.f[1].hp = 5
    m.step(blow, 0)
    for (let i = 0; i < 400 && m.phase !== 'daze'; i++) m.step(0, 0)
    assert.equal(m.phase, 'daze', 'after ' + blow)
    assert.equal(m.f[1].state, 'daze')
    return m
  }
  for (const blow of [B, D | C, D | B]) end(blow)
  const press = (m: Match, list: string[]) => {
    for (const k of list) {
      const f = m.f[0].face > 0
      const keys: Record<string, number> = { ...IN, down: D, up: U, fwd: f ? R : L, back: f ? L : R }
      hold(m, present(keys[k]), 0, 3)
      hold(m, 0, 0, 3)
    }
  }
  for (const f of FINISHERS.sable) {
    const m = end()
    press(m, f.keys)
    assert.equal(m.phase, 'finisher')
    assert.equal(m.finisher, f.id)
    endFinisher(m)
    hold(m, 0, 0, 10)
    assert.ok(m.done && m.f[1].dead)
  }
  const m = end()
  m.step(IN.Y, 0)
  assert.equal(m.finisher, FINISHERS.sable[1].id)
  const n = end()
  hold(n, 0, 0, 420)
  assert.equal(n.phase, 'ending')
  assert.ok(n.done)
  assert.equal(n.f[1].state, 'down')
  const o = end()
  hold(o, R, 0, 30)
  hold(o, A, 0, 60)
  assert.ok(o.done && o.finisher === null, 'one more blow ends it too')
})
test('off the wall: only Sable kicks herself away from it', () => {
  for (const [who, want] of [
    ['sable', 1],
    ['mako', 0],
  ] as const) {
    const m = setup(who, 'mako', 3)
    m.f[0].x = -4.2
    m.f[1].x = -2.4
    hold(m, U | L, 0, 18)
    hold(m, 0, 0, 2)
    hold(m, R, 0, 8)
    assert.equal(m.heard('jump').filter((j) => j.wall).length, want, who)
  }
})
test('a way out of blocking costs one bar', () => {
  const m = setup('mako', 'sable', 1)
  m.f[1].meter = 1.2
  hold(m, 0, R, 12)
  m.step(B, R)
  while (!m.heard('block').length) m.step(0, R)
  hold(m, 0, R, 9)
  m.step(0, R | T)
  hold(m, 0, 0, 1)
  assert.equal(m.f[1].id, 'dS+')
  hold(m, 0, 0, 20)
  assert.ok(m.f[0].hp < m.f[0].max)
})

test('frame data and the move list tell what the rules do', () => {
  for (const who of KITS)
    for (const id of Object.keys(FIGHTERS[who].moves)) {
      const data = frameData(who, id)
      if (who === 'ranger' && id === 'dS') {
        assert.deepEqual(
          [data.damage, data.hits, data.start, data.active, data.total, data.hit, data.block],
          [0, 0, 6, 18, 34, null, null],
        )
      } else if (FIGHTERS[who].moves[id].statue || FIGHTERS[who].moves[id].reads)
        assert.deepEqual(
          [data.damage, data.hits, data.hit, data.block],
          [0, 0, null, null],
          `${who} ${id} leaves a double and does not strike`,
        )
      else if (!FIGHTERS[who].moves[id].follows) assert.ok(data.damage > 0, `${who} ${id} does damage`)
    }
  for (const who of KITS)
    for (const [id, m] of Object.entries(FIGHTERS[who].moves))
      if (!m.grab && !m.evade && !m.statue && !m.reads && !m.follows && (!m.air || m.special))
        assert.equal(typeof frameData(who, id).block, 'number', `${who} ${id} on block`)
  assert.ok(
    -present(frameData('mako', 'dC').block) > frameData('sable', 'A').start,
    'a blocked launcher can be punished',
  )
  const d = frameData('sable', 'A')
  assert.equal(d.damage, 34)
  assert.equal(d.start, 5)
  assert.equal(d.hit, 5)
  assert.equal(d.block, 0)
  for (const who of KITS) {
    const list = moveList(who)
    assert.ok(list.moves.length >= 18)
    for (const m of list.moves) assert.ok(m.start > 0 && m.damage >= 0 && m.keys.length, `${who} ${m.id}`)
    for (const s of STRINGS[who]) for (const id of s) assert.ok(id === '^' || FIGHTERS[who].moves[id], id)
  }
})
test('every move has an animation that solves to real numbers', () => {
  for (const [who, lib, body] of [
    ['mako', M, mako],
    ['sable', S, sable],
  ] as const) {
    const poses = makePoses(lib.POSES),
      rig = new Rig(body),
      v = new Float32Array(poses.stance.length)
    for (const d of Object.values(FIGHTERS[who].moves))
      assert.ok(Object.hasOwn(lib.CLIPS, d.clip), `${who} has no clip for ${d.id}`)
    for (const [n, d] of Object.entries<ClipDraft>(lib.CLIPS)) {
      const c = new Clip({ name: n, ...d }, poses)
      for (let t = 0; t <= c.end; t += Math.max(0.5, c.end / 24)) {
        rig.solve(c.at(t, v), 0, 0)
        for (const p of rig.p) assert.ok(p.every(Number.isFinite), `${who} ${n} ${t}`)
      }
    }
  }
})
