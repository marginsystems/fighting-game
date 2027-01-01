// @ts-nocheck
import { cpus } from 'node:os'
import { isMainThread } from 'node:worker_threads'
import { IN } from '../src/sim/limits.ts'
import { CINEMA_RECORDED, FREE_RULES, STYLE } from '../src/sim/moves.ts'
import { createAI } from '../src/game/ai.ts'
import { RUNGS, against, first } from '../src/game/ladder.ts'
import { chance } from '../src/math.ts'
import { duel } from './duel.ts'
import { PEOPLE } from './people.ts'
import { apart } from './threads.ts'

const { L, R, U, D, A, B, C, S, T, G } = IN,
  ANY = [A, B, C, S, T]
export const masher =
  (pick, { walk = false, down = false, press = [2, 5], pause = [4, 8] } = {}) =>
  (seed) => {
    const r = chance(seed * 17 + 3),
      some = ([a, b]) => a + Math.floor(r() * (b - a + 1))
    let key = 0,
      hold = 0,
      wait = some([0, 20])
    return (me, foe) => {
      if (hold > 0) hold--
      else if (wait > 0) {
        wait--
        key = 0
      } else {
        key = pick(r)
        hold = some(press) - 1
        wait = some(pause)
      }
      return key | (down && (key || !walk) ? D : walk ? (foe.x > me.x ? R : L) : 0)
    }
  }
const one = (key) => () => key,
  any = (r) => ANY[Math.floor(r() * ANY.length)]
export const MASHERS = Object.fromEntries(
  [
    ['light', one(A)],
    ['strong', one(B)],
    ['heavy', one(C)],
    ['special', one(S)],
    ['fire', one(T)],
    ['low light', one(A), true],
    ['any button', any],
  ].flatMap(([name, pick, down]) => [
    [name, masher(pick, { down })],
    [name + ', walking in', masher(pick, { down, walk: true })],
  ]),
)
for (const [name, key] of [
  ['light', A],
  ['strong', B],
])
  MASHERS[name + ', slowly'] = masher(one(key), { walk: true, press: [3, 6], pause: [9, 15] })
export function mixed(seed) {
  const r = chance(seed * 29 + 11),
    some = (a, b) => a + Math.floor(r() * (b - a + 1))
  let c = null,
    plan = null,
    count = -1,
    sees = false,
    held = false
  function* hold(n, k = () => 0) {
    while (n-- > 0) yield k()
  }
  function* tap(k, n = 1) {
    while (n-- > 0) {
      yield* hold(some(3, 5), () => k)
      yield* hold(some(7, 12))
    }
  }
  function* near(d) {
    for (let i = 0; i < 70 && c.gap > d; i++) yield c.fwd
  }
  function* next() {
    const k = r()
    if (k < 0.24) {
      yield* near(1.35)
      yield* tap(A, some(1, 3))
    } else if (k < 0.36) {
      yield* near(1.45)
      yield* tap(D | B)
    } else if (k < 0.46) {
      yield* near(1.6)
      yield* tap(r() < 0.5 ? B : C)
    } else if (k < 0.54) yield* tap(r() < 0.5 ? S : c.fwd | S)
    else if (k < 0.64) {
      yield* near(0.95)
      yield* tap(G)
    } else if (k < 0.72) {
      yield* hold(5, () => U | c.fwd)
      yield* hold(some(14, 20), () => c.fwd)
      yield* tap(C)
    } else if (k < 0.94) {
      const low = r() < 0.45 ? D : 0
      yield* hold(some(24, 60), () => c.back | low)
    } else yield* hold(some(8, 20), () => c.back)
    yield* hold(some(4, 16))
  }
  function* reply() {
    yield* hold(2)
    yield* r() < 0.3 ? tap(G) : tap(A, 3)
  }
  return (me, foe) => {
    const right = foe.x > me.x
    c = { gap: Math.abs(foe.x - me.x), fwd: right ? R : L, back: right ? L : R }
    if (foe.count !== count) {
      count = foe.count
      sees = r() < 0.75
    }
    if (
      (me.free || me.state === 'guard') &&
      foe.state === 'attack' &&
      foe.f > 13 &&
      sees &&
      c.gap < 2.4 &&
      foe.f <= (foe.def.hits.at(-1)?.to ?? 0)
    ) {
      held = true
      return c.back | (foe.def.hits.some((h) => h.level === 'low') ? D : 0)
    }
    if (me.state === 'guard') {
      held = true
      return c.back
    }
    if (held) {
      held = false
      plan = reply()
    }
    for (;;) {
      plan ||= next()
      const n = plan.next()
      if (!n.done) return n.value
      plan = null
    }
  }
}
export const OTHERS = {
  'computer 1': (seed) => computer(seed, 1),
  'computer 2': (seed) => computer(seed, 2),
  mixed,
  wild: PEOPLE.wild,
  jump: PEOPLE.jump,
  one: PEOPLE.one,
}
const computer = (seed, level) => {
  const ai = createAI({ seed: seed * 13 + 1, level })
  return (me, foe, m) => ai.read(me, foe, m)
}
const HANDS = { ...MASHERS, ...OTHERS }

export function bout(
  { hand, who, rung, seed, mirror, free, alert, foe = mirror ? who : first(who), brain = createAI },
  watch,
) {
  const { level, style, hp } = RUNGS[rung],
    ai = brain({ seed: seed * 31 + 5, level, style, alert })
  return duel(
    { who, play: (typeof hand === 'string' ? HANDS[hand] : hand)(seed) },
    { who: foe, play: (me, o, m) => ai.read(me, o, m) },
    {
      rules: { hp: [1, hp], ...(free ? FREE_RULES : { scenes: CINEMA_RECORDED }) },
      watch: watch && ((m) => watch(m, ai)),
    },
  )
}
export function won({ n, from = 1, ...cell }) {
  let w = 0
  for (let i = 0; i < n; i++) if (bout({ ...cell, seed: from + i }).winner === 0) w++
  return w / n
}
export async function table(cells, threads = cpus().length) {
  const jobs = Array.from({ length: threads }, () => [])
  cells.forEach((cell, i) => jobs[i % threads].push([i, cell]))
  const out = []
  await Promise.all(
    jobs
      .filter((j) => j.length)
      .map(async (j) => {
        for (const [k, w] of (await apart('won', { list: j.map((x) => x[1]) })).entries()) out[j[k][0]] = w
      }),
  )
  return out
}

if (isMainThread && process.argv[1]?.endsWith('mashers.ts')) {
  const [n = 100, ...how] = process.argv.slice(2),
    set = how.includes('others') ? OTHERS : MASHERS,
    kits = Object.keys(STYLE),
    asked = (list) => {
      const some = list.filter((x) => how.includes(x))
      return some.length ? some : list
    },
    all6 = how.includes('kits'),
    rows = asked(all6 ? kits : ['sable', 'mako']).flatMap((who) =>
      asked(Object.keys(set)).map((hand) => ({ who, hand })),
    ),
    t = Date.now()
  const worst = how.includes('worst'),
    rungs = RUNGS.map((_, i) => i).filter((i) => !how.some((h) => h.startsWith('rung')) || how.includes('rung' + i)),
    foes = (who, rung) => (worst ? kits.filter((k) => k !== who) : all6 ? [against(who, rung, kits)] : [undefined]),
    cells = rows.flatMap((row) =>
      rungs.flatMap((rung) =>
        foes(row.who, rung).map((foe) => ({
          ...row,
          rung,
          n: +n,
          ...(foe ? { foe } : {}),
          mirror: how.includes('mirror'),
          free: how.includes('free'),
        })),
      ),
    ),
    won = await table(cells)
  const cell = (row, rung) => {
    const mine = cells
      .map((c, i) => [won[i], c.foe])
      .filter((_, i) => cells[i].who === row.who && cells[i].hand === row.hand && cells[i].rung === rung)
      .sort((a, b) => b[0] - a[0])[0]
    return String(Math.round(mine[0] * 100)).padStart(4) + (worst ? ' ' + mine[1].padEnd(6) : '')
  }
  for (const row of rows)
    console.log(row.who.padEnd(6), row.hand.padEnd(24), rungs.map((rung) => cell(row, rung)).join(''))
  console.log(`${cells.length * n} matches in ${((Date.now() - t) / 1000).toFixed(0)} s on ${cpus().length} threads`)
}
