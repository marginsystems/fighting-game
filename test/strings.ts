import type { MatchOptions } from '../src/sim/types.ts'
import { createEvents, type Sender, type HeardEvent } from '../src/events.ts'
import { Match } from '../src/sim/match.ts'
import { IN } from '../src/sim/limits.ts'
import { FIGHTERS, STYLE } from '../src/sim/moves.ts'
import { keysOf } from '../src/sim/frames.ts'

interface Result {
  ok: boolean
  landed: (string | null | undefined)[]
  damage: number
  bars: number
}
interface Room extends Result {
  waits: number[]
  room: number[]
}
interface PlayOptions {
  gap?: number
  from?: number
  meter?: number
  rules?: MatchOptions
  hear?: Sender['send']
}
const other = (who: string) => (STYLE[who] === 'mako' ? 'sable' : 'mako')
export function play(
  who: string,
  ids: readonly string[],
  waits: readonly number[],
  {
    gap = ids[0][0] === 'j' ? 2.1 : ids[0][0] === 'S' ? (FIGHTERS[who].moves.S.step ? 1.3 : 1.8) : 0.85,
    from = 0,
    meter = ids.includes('T') ? 3 : 2,
    rules = {},
    hear,
  }: PlayOptions = {},
): Result {
  const clip = (id: string) => FIGHTERS[who].moves[id].clip,
    leap = ids[0][0] === 'j',
    landed: (string | null | undefined)[] = []
  let t = 0,
    last = -1,
    hits = 0,
    broke = false,
    damage = 0
  const events = createEvents()
  events.on('*', (...[d, n]: HeardEvent) => {
    hear?.(n, d)
    if (n === 'hit' && d.by === 0 && !d.scene) {
      if (hits && d.combo <= hits) broke = true
      hits = d.combo
      last = t
      const now = d.opener ? 'T' : d.move === 'shot' ? (d.source ?? 'S') : d.move
      if (landed.at(-1) !== now) landed.push(now)
    }
  })
  const m = new Match(who, other(who), events, { training: true, ...rules })
  m.heals = false
  m.start(1)
  m.fight()
  const [p, q] = m.f
  p.meter = meter
  p.x = p.prevX = from - gap / 2
  q.x = q.prevX = from + gap / 2
  q.hp = q.max = 9000
  let i = 0,
    hold = 0,
    key = 0,
    off = -1
  for (; t < 480 && !broke; t++) {
    let k = 0
    if (leap && t < 3) k = IN.U | IN.R
    else if (hold > 0) {
      hold--
      k = key
    } else if (i < ids.length) {
      const id = ids[i],
        up = ids[i - 1] === '^'
      if (up && off < 0 && p.y > 0 && p.state === 'jump') off = t
      if (
        i === 0
          ? t >= (leap ? 3 + waits[0] : 1)
          : up
            ? off >= 0 && t - off >= waits[i]
            : landed.length === i - ids.slice(0, i).filter((x) => x === '^').length && t - last >= waits[i]
      ) {
        key = id === '^' ? IN.U : keysOf(id, p.face)
        k = key
        hold = id === '^' ? 14 : 3
        i++
        off = -1
      }
    } else if (t - last > 70 && !m.cinema) break
    m.step(k, 0)
    damage = Math.max(damage, p.comboDamage)
  }
  const want = ids.filter((x) => x !== '^').map(clip)
  return {
    ok: !broke && want.length === landed.length && want.every((x, n) => x === landed[n]),
    landed,
    damage,
    bars: Math.max(0, meter - Math.floor(p.meter)),
  }
}
export function rhythm(who: string, ids: readonly string[], o?: PlayOptions): number[] | null {
  const tries = [2, 7, 12, 17, 22, 27, 32, 37]
  const go = (w: number[]): number[] | null => {
    const i = w.length
    if (i && ids[i - 1] !== '^' && !play(who, ids.slice(0, i), w, o).ok) return null
    if (i === ids.length) return w
    for (const d of i === 0
      ? ids[0][0] === 'j'
        ? [14, 18, 22, 24, 26, 28, 30, 32]
        : [0]
      : ids[i] === '^'
        ? [2]
        : ids[i - 1] === '^'
          ? [0, 4, 8, 12, 16]
          : tries) {
      const found = go([...w, d])
      if (found) return found
    }
    return null
  }
  return go([])
}
export function room(who: string, ids: readonly string[], o?: PlayOptions): Room | null {
  const base = rhythm(who, ids, o)
  if (!base) return null
  return {
    ...play(who, ids, base, o),
    waits: base,
    room: ids.map((x, i) => {
      if (i === 0 && x[0] !== 'j') return 99
      let n = 0
      for (let d = 0; d < 48; d++) {
        const w = [...base]
        w[i] = d
        if (play(who, ids, w, o).ok) n++
      }
      return n
    }),
  }
}
if (globalThis.process?.argv[1]?.endsWith('strings.ts')) {
  const [who, ...list] = process.argv.slice(2)
  for (const s of list) {
    const r = room(who, s.split(' '))
    console.log(
      who.padEnd(6),
      s.padEnd(24),
      r
        ? `${r.damage} damage, ${r.bars} bars, press ${r.waits.join(' ')}, room ${r.room.join(' ')}`
        : 'does not connect',
    )
  }
}
