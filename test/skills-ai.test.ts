import test from 'node:test'
import assert from 'node:assert/strict'
import { Match } from '../src/sim/match.ts'
import { IN, EDGE } from '../src/sim/limits.ts'
import { FREE_RULES } from '../src/sim/moves.ts'
import { keysOf } from '../src/sim/frames.ts'
import { createAI } from '../src/game/ai.ts'
import { duel } from './duel.ts'
import { ring, until, both, type Ring } from './ring.ts'

test('the same buttons give the same fight, from both sides', () => {
  const play = (a: string, b: string, flip = false, rules = {}) => {
    const m = new Match(flip ? b : a, flip ? a : b, { send() {} }, { ...rules })
    m.start(1)
    m.fight()
    const log = []
    let seed = 9
    const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    const swap = (k: number) => (k & ~3) | (k & 1 ? 2 : 0) | (k & 2 ? 1 : 0)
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
function drill(who: string, foe: string, id: string, level: number, n: number, count: (r: Ring) => unknown, gap = 3.2) {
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
                if (/^bS/.test(f.id ?? '')) n++
              }
            },
          },
        )
      }
      return n / 12
    })
    assert.ok(
      used.every((n) => n > 0.4 && n < 8),
      `${who}: ${used.map((n) => n.toFixed(1)).join(',')} times a match`,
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
      let last: number | null = null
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
