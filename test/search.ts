import type { MatchOptions } from '../src/sim/types.ts'
import { Match } from '../src/sim/match.ts'
import { Fighter } from '../src/sim/fighter.ts'
import { IN } from '../src/sim/limits.ts'
import { STYLE } from '../src/sim/moves.ts'
import { keysOf } from '../src/sim/frames.ts'

const quiet = { send() {} }
function shadow<T extends object>(base: T, ctor: (abstract new (...args: never[]) => T) & { prototype: T }): T {
  const target: unknown = Object.create(ctor.prototype)
  if (!(target instanceof ctor)) throw new TypeError('Invalid search branch')
  return Object.assign(target, base)
}

export function copy(m: Match): Match {
  const c = shadow(m, Match)
  c.ev = quiet
  c.shots = m.shots.map((s) => ({ ...s }))
  c.fallen = []
  c.cinema = m.cinema && { ...m.cinema }
  const branch = (f: Fighter) => {
    const g = shadow(f, Fighter)
    g.buf = f.buf.map((b) => [...b])
    g.trail = []
    g.taps = [...f.taps]
    g.used = { ...f.used }
    return g
  }
  c.f = [branch(m.f[0]), branch(m.f[1])]
  return c
}
interface Path {
  route: string[]
  damage: number
  hits: number
}
interface Branch extends Path {
  m: Match
}
interface SearchOptions {
  x?: number
  meter?: number
  wide?: number
  deep?: number
  supers?: boolean
  foe?: string
  gap?: number
  air?: boolean
  rules?: MatchOptions
}
const flat = (m: Match) => m.stop > 0 || !!m.cinema
export function search(
  who: string,
  {
    x = 0,
    meter = 0,
    wide = 160,
    deep = 26,
    supers = true,
    foe = STYLE[who] === 'mako' ? 'sable' : 'mako',
    gap = 0.95,
    air = false,
    rules = {},
  }: SearchOptions = {},
): { best: Path; most: Path; open: number } {
  const base = new Match(who, foe, quiet, { training: true, ...rules }),
    [p, q] = base.f,
    moves = p.d.moves
  base.start(1)
  base.fight()
  p.x = p.prevX = x
  q.x = q.prevX = x + gap
  p.meter = meter
  q.hp = q.max = q.ghost = 100000
  if (air) {
    p.x = p.prevX = x - 0.2
    p.y = p.prevY = 1.1
    p.go('jump')
    p.vy = -1
    p.vx = 1
    p.top = 1.4
  }
  let states: Branch[] = [{ m: base, route: [], damage: 0, hits: 0 }],
    best: Path = { damage: 0, hits: 0, route: [] },
    most = best
  const ids = Object.keys(moves).filter((id) => supers || id !== 'T')
  for (let depth = 0; depth < deep && states.length; depth++) {
    const next: Branch[] = []
    for (const s of states) {
      const f = s.m.f[0],
        choices = ids
          .filter((id) => !!moves[id].air === f.air && (moves[id].cost || 0) <= f.meter)
          .map<[string, number, number]>((id) => [id, keysOf(id, f.face), 0])
      if (f.landed === 'hit' && f.def?.chase) choices.push(['^', IN.U, 0])
      if (f.free) for (const n of [4, 9]) choices.push(['>' + n, f.face > 0 ? IN.R : IN.L, n])
      for (const [id, keys, walk] of choices) {
        const m = copy(s.m),
          a = m.f[0]
        a.buf.length = 0
        a.input = 0
        const count = a.count
        m.step(keys, 0)
        for (let i = 1; i < walk; i++) m.step(keys, 0)
        if (id !== '^' && !walk && a.count === count) {
          let k = 0
          while (a.count === count && k++ < 8) m.step(0, 0)
          if (a.count === count) continue
        }
        const started = a.count
        let ended = false
        for (let t = 0; t < 260; t++) {
          m.step(id === '^' ? IN.U : 0, 0)
          if (a.dealt === 0) {
            ended = true
            if (s.hits > 0 || t > 90) break
          }
          if (flat(m)) continue
          const may =
            a.free ||
            (a.state === 'jump' && a.count !== started) ||
            (a.state === 'jump' && id === '^') ||
            (a.state === 'attack' &&
              a.landed &&
              a.def &&
              a.seen > ((a.def.whole ? a.def.hits.at(-1) : a.def.hits[a.hitDone - 1])?.from ?? 99) &&
              a.count === started)
          if (may) {
            ended = false
            break
          }
        }
        if (a.dealt === 0 && (s.hits > 0 || !walk)) continue
        const e = { m, route: [...s.route, id], hits: a.dealt, damage: a.comboDamage }
        if (e.damage > best.damage) best = { damage: e.damage, hits: e.hits, route: e.route }
        if (e.hits > most.hits) most = { damage: e.damage, hits: e.hits, route: e.route }
        if (!ended) next.push(e)
      }
    }
    const seen = new Set<string>(),
      pick: Branch[] = []
    const add = (list: Branch[], n: number) => {
      let k = 0
      for (const e of list) {
        if (k >= n) break
        const [a, b] = e.m.f,
          key = [
            a.state,
            a.id,
            Math.round(a.x * 10),
            Math.round(a.y * 5),
            b.state,
            Math.round(b.x * 10),
            Math.round(b.y * 5),
            b.juggle,
            e.hits,
            Math.round(a.meter * 4),
          ].join()
        if (seen.has(key)) continue
        seen.add(key)
        pick.push(e)
        k++
      }
    }
    add(
      next.sort((a, b) => b.damage - a.damage),
      wide,
    )
    add(
      next.sort((a, b) => b.hits - a.hits || b.damage - a.damage),
      wide >> 1,
    )
    states = pick
  }
  return { best, most, open: states.length }
}

if (process.argv[1]?.endsWith('search.ts')) {
  const [who = 'sable', meter = 0] = process.argv.slice(2)
  for (const [name, o] of [
    ['middle', { x: 0 }],
    ['wall', { x: 3.4 }],
    ['from the air', { x: 0, air: true }],
  ] as const) {
    const t = Date.now(),
      r = search(who, { ...o, meter: +meter })
    console.log(
      `${who} ${meter} bars, ${name}: ${r.best.damage} in ${r.best.hits} hits  ${r.best.route.join(' ')}   longest ${r.most.hits}: ${r.most.route.join(' ')}   (${r.open} open, ${Date.now() - t} ms)`,
    )
  }
}
