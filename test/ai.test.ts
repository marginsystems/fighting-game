import { present } from './present.ts'
import type { Rules } from '../src/sim/types.ts'
import type { Fighter } from '../src/sim/fighter.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { Match } from '../src/sim/match.ts'
import { IN } from '../src/sim/limits.ts'
import { createAI, STYLES, LEVELS, ROUTES, SHORTER } from '../src/game/ai.ts'
import { FIGHTERS, FREE_RULES } from '../src/sim/moves.ts'
import { duel, type Contestant } from './duel.ts'
import { mixed } from './mashers.ts'
import { apart } from './threads.ts'
import { rhythm } from './strings.ts'

const { L, R, U, D, A, B, C, G, S } = IN,
  foe = (who: string) => (who === 'sable' ? 'mako' : 'sable')
const STEPS = ['sable', 'mako'].flatMap((who) => [2, 3, 4, 5].map((level) => ({ who, level, n: 160 }))),
  climbs = STEPS.map((x) => apart('wins', x))

const rulesets: [string, Rules][] = [
  ['recorded', {}],
  ['free', FREE_RULES],
]
for (const [name, rules] of rulesets)
  test(`it only goes for combos that connect (${name})`, () => {
    for (const who of Object.keys(rules.fighters ?? FIGHTERS))
      for (const [from, list] of Object.entries(ROUTES[who]))
        for (const [, , line] of list) {
          const way = [from, ...((rules.meets && SHORTER[line]) || line).split(' ')].filter(Boolean)
          if (way.length > 1) assert.ok(rhythm(who, way, { rules }), `${who}: ${way.join(' ')}`)
        }
  })
test('a plain number is a seed, and it plays without being told about the match', () => {
  const keys = (options: Parameters<typeof createAI>[0], noMatch = false) => {
    const m = new Match('sable', 'mako', { send() {} }),
      ai = createAI(options),
      out = []
    m.start(1)
    m.fight()
    for (let i = 0; i < 1500 && m.phase === 'fight'; i++) {
      const k = noMatch ? ai.read(m.f[0], m.f[1]) : ai.read(m.f[0], m.f[1], m)
      out.push(k)
      m.step(k, i % 5 < 2 ? A : i % 160 < 40 ? L : 0)
    }
    return out
  }
  assert.deepEqual(keys(9), keys({ seed: 9 }))
  assert.deepEqual(keys(9, true), keys(9))
  assert.notDeepEqual(keys(9), keys(10))
})
test('the same seed plays the same fight, another seed another one', () => {
  const run = (seed: number) => {
    let sum = 7
    duel(
      { who: 'sable', level: 4, seed },
      { who: 'mako', level: 4, seed: seed + 9 },
      {
        watch: (m) => {
          for (const f of m.f) sum = (Math.imul(sum, 31) + Math.round(f.x * 1e4) + f.hp) | 0
        },
      },
    )
    return sum
  }
  assert.equal(run(3), run(3))
  assert.notEqual(run(3), run(4))
})
test('it understands what it sees only after a human reaction time', () => {
  const PRESS: Record<string, number> = { special: S, grab: G, blade: 0, often: S },
    press = (sight: string, who: string) => PRESS[sight] | (PRESS[sight] === S && foe(who) === 'mako' ? IN.D : 0)
  let seen = 0
  for (const sight of Object.keys(PRESS))
    for (const who of ['sable', 'mako'])
      for (let level = 1; level <= 5; level++)
        for (let seed = 1; seed <= 12; seed++) {
          const world = () => {
              const m = new Match(foe(who), who, { send() {} }, { training: true })
              m.start(1)
              m.fight()
              m.f[0].x = m.f[0].prevX = -2
              m.f[1].x = m.f[1].prevX = 2
              return { m, ai: createAI({ seed, level }) }
            },
            a = world(),
            b = world(),
            at = 2 + seed,
            sudden = sight === 'blade'
          let same = 0,
            felt = false
          if (sight === 'often')
            for (let i = 0; i < 900; i++) {
              const k = i % 90 === 0 ? press('often', who) : 0
              for (const w of [a, b]) w.m.step(k, w.ai.read(w.m.f[1], w.m.f[0], w.m))
            }
          for (const w of [a, b]) {
            w.m.f[0].x = w.m.f[0].prevX = -2
            w.m.f[1].x = w.m.f[1].prevX = 2
          }
          for (let i = 0; i < at + 60; i++) {
            const ka = a.ai.read(a.m.f[1], a.m.f[0], a.m),
              kb = b.ai.read(b.m.f[1], b.m.f[0], b.m)
            if (ka !== kb) {
              felt = ['hit', 'guard', 'float'].includes(b.m.f[1].state)
              break
            }
            if (i === at && sudden)
              b.m.shots.push({
                hot: false,
                at: 0,
                side: 0,
                who: foe(who),
                look: 'blade',
                x: -1.4,
                prevX: -1.4,
                y: 1.2,
                dir: 1,
                v: 5,
                r: 0.2,
                t: 0,
                life: 3,
                dmg: 60,
                stop: 6,
                stun: 20,
                guard: 15,
                push: 2,
                kind: 'solid',
                level: 'mid',
                id: 900,
              })
            if (i > at) same++
            a.m.step(0, ka)
            b.m.step(i === at ? press(sight, who) : 0, kb)
          }
          if (!felt) seen++
          assert.ok(
            felt || same >= Math.max(9, present(LEVELS[level]).delay - 2),
            `${sight}: ${who} level ${level} seed ${seed} knew it after ${same} steps`,
          )
        }
  assert.ok(seen > 280, `only ${seen} of 480 end by seeing, the others by being struck`)
})
test('below level 4 nobody is thrown over and over: after a grab it does something else for some seconds', () => {
  let all = 0
  for (const level of [1, 2, 3])
    for (const who of ['sable', 'mako'])
      for (const style of Object.keys(STYLES))
        for (let seed = 1; seed <= 2; seed++) {
          const at: number[] = [],
            calm = present(LEVELS[level]).calm / (STYLES[style].throw ?? 1)
          let count = -1
          duel(
            { who: foe(who), play: () => 0 },
            { who, level, style, seed },
            {
              watch(m) {
                const f = m.f[1]
                if (f.count !== count) {
                  count = f.count
                  if (f.def?.grab) at.push(m.tick)
                }
              },
            },
          )
          all += at.length
          for (let i = 1; i < at.length; i++)
            assert.ok(
              at[i] - at[i - 1] >= calm,
              `level ${level}, ${who}, ${style}: again after ${at[i] - at[i - 1]} steps`,
            )
        }
  assert.ok(all > 30, `only ${all} grabs`)
})
test('Mako does not kick over somebody who crouches, and the blow that is chosen instead lands', () => {
  let heavy = 0,
    landed = 0,
    over = 0
  for (const level of [3, 4, 5])
    for (let seed = 1; seed <= 20; seed++) {
      let low = 0,
        count = -1,
        open = false
      duel(
        { who: 'sable', play: () => IN.D },
        { who: 'mako', level, seed },
        {
          watch(m) {
            const [a, b] = m.f
            low = a.state === 'crouch' ? low + 1 : 0
            if (b.count !== count) {
              count = b.count
              open = b.y > 0 && b.move === 'jC' && low > 40
              if (open) heavy++
              if (b.y > 0 && b.move === 'jB' && low > 40) over++
            }
            if (open && b.landed) {
              open = false
              landed++
            }
          },
        },
      )
    }
  assert.equal(over, 0, 'kicks over the head')
  assert.ok(heavy > 9 && landed > heavy * 0.6, `${landed} of ${heavy} land`)
})
test('an old friend is not known before it was seen', () => {
  for (const who of ['sable', 'mako'])
    for (const level of [2, 3, 4, 5])
      for (let seed = 1; seed <= 16; seed++) {
        const world = () => {
            const m = new Match(foe(who), who, { send() {} }, { training: true })
            m.start(1)
            m.fight()
            return { m, ai: createAI({ seed, level }) }
          },
          a = world(),
          b = world(),
          walk = (i: number) => (i % 26 < 13 ? R : L),
          id = foe(who) === 'mako' ? IN.D | S : S,
          at = 6 + seed
        for (let i = 0; i < 900; i++)
          for (const w of [a, b]) w.m.step(i % 90 === 0 ? id : walk(i), w.ai.read(w.m.f[1], w.m.f[0], w.m))
        for (const w of [a, b]) {
          w.m.shots.length = 0
          w.m.f.forEach((f, i) => {
            f.x = f.prevX = i ? 2.2 : -2.2
            f.y = 0
            f.go('idle')
          })
        }
        let same = 0
        for (let i = 0; i < at + 60; i++) {
          const ka = a.ai.read(a.m.f[1], a.m.f[0], a.m),
            kb = b.ai.read(b.m.f[1], b.m.f[0], b.m)
          if (ka !== kb) {
            if (['hit', 'guard', 'float'].includes(b.m.f[1].state)) same = 99
            break
          }
          if (i > at) same++
          a.m.step(i < at ? walk(i) : i === at ? G : 0, ka)
          b.m.step(i < at ? walk(i) : i === at ? id : 0, kb)
        }
        assert.ok(
          same >= present(LEVELS[level]).delay - 2,
          `${who} level ${level} seed ${seed} knew it after ${same} steps`,
        )
      }
})
test('a higher level wins, with either fighter', async () => {
  for (const [i, { who, level }] of STEPS.entries()) {
    const w = await climbs[i]
    assert.ok(w >= 0.6, `${who} level ${level} wins only ${Math.round(w * 100)}% against level ${level - 1}`)
  }
})
test('every way to play ends its matches', () => {
  for (const style of Object.keys(STYLES))
    for (const who of ['sable', 'mako'])
      for (let seed = 1; seed <= 4; seed++) {
        const m = duel({ who, level: 3, style, seed }, { who: foe(who), level: 3, seed: seed + 50 })
        assert.ok(m.match, `${who} ${style}`)
      }
})

const TRICKS: Record<string, (me: Fighter, o: Fighter, t: number, f: number, b: number) => number> = {
  jump: (me, _o, t, f) => (me.y > 0 ? (me.vy < 1 && t % 3 === 0 ? C : 0) : me.free ? U | f : 0),
  sweep: (me, o, t, f) => (Math.abs(o.x - me.x) > 1.6 ? f : t % 3 === 0 ? D | B : D),
  rush: (me, o, t, f) => (t % 4 === 0 ? f | S : Math.abs(o.x - me.x) > 2.2 ? f : 0),
  throw: (me, o, t, f) => (Math.abs(o.x - me.x) > me.d.throwReach - 0.05 ? f : t % 3 === 0 ? G : 0),
  shots: (me, o, t, f, b) => (Math.abs(o.x - me.x) < 1.6 ? b : t % 4 === 0 ? S : 0),
  mash: (me, o, t, f) => (Math.abs(o.x - me.x) > 1.5 ? f : t % 5 < 2 ? A : 0),
  heavy: (me, o, t, f) => (Math.abs(o.x - me.x) > 2.1 ? f : t % 5 < 2 ? C : 0),
}
const player = (trick: string, who: string): Contestant => ({
  who,
  play: (me, o, m) => {
    const f = o.x > me.x ? R : L
    return m.phase === 'fight' ? TRICKS[trick](me, o, m.tick, f, f === R ? L : R) : 0
  },
})
test('level 5 beats every one-trick player', () => {
  for (const who of ['sable', 'mako'])
    for (const trick of Object.keys(TRICKS)) {
      let w = 0
      for (let i = 0; i < 12; i++)
        if (duel(player(trick, who), { who: foe(who), level: 5, seed: i * 7 + 5 }).winner === 1) w++
      assert.ok(w >= 7, `${who} wins by ${trick}: ${12 - w} of 12`)
    }
})
test('level 1 lets a beginner win who mixes blows, blocks and throws, but not one who only knows one button', () => {
  const wins = (who: string, play: (i: number) => Contestant) => {
    let w = 0
    for (let i = 0; i < 12; i++) if (duel(play(i), { who: foe(who), level: 1, seed: i * 7 + 1 }).winner === 0) w++
    return w
  }
  for (const who of ['sable', 'mako']) {
    const w = wins(who, (i) => ({ who, play: mixed(i + 1) })),
      one = wins(who, () => player('mash', who))
    assert.ok(w >= 8, `${who} won ${w} of 12`)
    assert.ok(one <= 6, `${who} won ${one} of 12 with one button`)
  }
})
