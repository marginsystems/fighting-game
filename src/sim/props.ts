import type { Fighter } from './fighter.ts'
import type { Match } from './match.ts'
import type { Drop, LiveDrop, Statue, Coals, Move } from './types.ts'
import { clamp } from './scalar.ts'
import { EDGE, STATUE, CRANE } from './limits.ts'

export function raiseStatue(match: Match, f: Fighter, d: Move, plan: NonNullable<Move['statue']>): void {
  const old = match.statues[f.side]
  if (old) crumbleStatue(match, old, 'old')
  const lack = Math.max(0, STATUE.room - (EDGE + f.face * f.x))
  match.statues[f.side] = {
    ...plan,
    side: f.side,
    x: f.x,
    prevX: f.x,
    to: f.x + f.face * lack,
    face: f.face,
    hot: d.hot,
    t: 0,
    clear: false,
  }
  match.send('statue', { side: f.side, x: f.x, face: f.face, hot: d.hot })
}

export function crumbleStatue(match: Match, s: Statue, why: string): void {
  if (match.statues[s.side] !== s) return
  match.statues[s.side] = null
  match.send('crumble', { side: s.side, x: s.x, face: s.face, why, hot: s.hot })
}

export function clearProps(match: Match): void {
  match.drops = []
  for (const s of match.statues) if (s) crumbleStatue(match, s, 'end')
  for (const s of match.coals) if (s) quenchCoals(match, s, 'end')
}

export function hangCasting(match: Match, f: Fighter, o: Fighter, d: Move, s: Drop): void {
  const q: LiveDrop = {
    ...s,
    side: f.side,
    who: f.who,
    hot: d.hot,
    x: clamp(o.x, -EDGE, EDGE),
    y: CRANE.high,
    prevY: CRANE.high,
    t: 0,
    k: -1,
    of: s,
    by: f.count,
    id: match.next++,
  }
  match.drops.push(q)
  match.send('mark', { side: f.side, x: q.x, id: q.id, hot: d.hot })
}

export function dropCasting(match: Match, f: Fighter, s: Drop): void {
  const q = match.drops.find((e) => e.side === f.side && e.of === s && e.by === f.count && e.k < 0)
  if (q) {
    q.k = 0
    match.send('drop', { side: f.side, x: q.x, id: q.id, hot: q.hot, time: q.fall / 60 })
  }
}

export function layCoals(match: Match, f: Fighter, d: Move, c: NonNullable<Move['coals']>): void {
  const old = match.coals[f.side],
    a = f.x + f.face * c.from,
    b = f.x + f.face * c.to,
    x0 = Math.max(Math.min(a, b), -EDGE - 0.25),
    x1 = Math.min(Math.max(a, b), EDGE + 0.25)
  if (old) quenchCoals(match, old, 'old')
  if (x1 - x0 > 0.4) {
    match.coals[f.side] = { ...c, side: f.side, hot: d.hot, x0, x1, t: 0, left: c.touches, wait: 0 }
    match.send('coals', { side: f.side, x0, x1, face: f.face, hot: d.hot, lit: c.lit / 60, time: c.life / 60 })
  }
}

export function quenchCoals(match: Match, s: Coals, why: string): void {
  if (match.coals[s.side] !== s) return
  match.coals[s.side] = null
  match.send('quench', { side: s.side, x0: s.x0, x1: s.x1, hot: s.hot, why })
}
