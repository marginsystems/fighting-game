import type { Fighter } from './fighter.ts'
import type { Match } from './match.ts'
import type { Finisher } from './types.ts'
import { sign } from './scalar.ts'
import { IN, CHOOSE } from './limits.ts'
import { finishersOf } from './moves.ts'

function isTyped(trail: Fighter['trail'], keys: string[], now: number, guided: boolean) {
  if (guided) {
    const start = trail.length - keys.length
    return start >= 0 && keys.every((key, i) => trail[start + i][0] === key)
  }
  let i = keys.length - 1
  for (let j = trail.length - 1; j >= 0 && i >= 0; j--) {
    if (now - trail[j][1] > 50) break
    if (trail[j][0] === keys[i]) i--
    else if (j === trail.length - 1) break
  }
  return i < 0
}
export function settleRound(match: Match): void {
  if (!match.fallen.length) return
  const all = match.fallen,
    { f, o, x, y } = all[0],
    both = all.some((e) => e.o !== o)
  match.fallen = []
  if (match.phase !== 'fight') return
  const last = !both && f.wins + 1 >= match.need
  for (const e of all) {
    const b = e.o,
      stay = last && match.finishers
    b.dead = !stay
    b.beaten = stay
    if (b.state === 'hit' && stay) {
      b.stun = b.stunAll = 40
      b.heavy = 2
    } else if (b.state === 'hit' || b.state === 'attack') {
      b.go('float')
      b.vx = e.dir * 2.6
      b.vy = b.vy0 = 4.2
      b.y = b.top = 0.02
    }
  }
  if (both) return drawRound(match, { x, y })
  endRound(match, f)
  match.send('slow', { why: match.match && match.finishers ? 'last' : 'ko' })
  match.send('ko', { side: o.side, by: f.side, fallen: [o.side], x, y, match: match.match, double: false })
}

function endRound(match: Match, w: Fighter | null): void {
  match.phase = 'ending'
  match.p = 0
  match.winner = w ? w.side : -1
  if (w) w.wins++
  match.match = !!w && w.wins >= match.need
}

export function drawRound(match: Match, at?: { x: number; y: number }): void {
  for (const f of match.f) f.wins = Math.min(match.need - 1, f.wins + 1)
  endRound(match, null)
  if (at) {
    match.send('slow', { why: 'ko' })
    match.send('ko', { side: -1, by: -1, fallen: [0, 1], ...at, match: false, double: true })
  } else match.send('timeup', { by: -1, match: false })
}

export function runClock(match: Match): void {
  const [p, q] = match.f,
    a = p.hp / p.max,
    b = q.hp / q.max
  if (--match.time > 0 && !(match.sudden && a !== b)) return
  if (a !== b) {
    const w = a > b ? p : q
    endRound(match, w)
    match.late = match.done = true
    match.send('timeup', { by: w.side, match: match.match })
  } else if (match.sudden) drawRound(match)
  else {
    match.sudden = true
    match.time = 600
    match.send('extra', {})
  }
}

export function offerFinisher(match: Match): void {
  const w = match.f[match.winner],
    o = match.f[1 - match.winner]
  if (match.finishers && o.beaten && o.state === 'daze' && w.free) {
    match.phase = 'daze'
    match.p = 0
    w.trail.length = w.buf.length = 0
    match.shots = []
    match.drops = []
    match.send('finish', { side: w.side })
  }
}

export const finishersIn = (match: Match, can?: (id: string) => boolean, side = match.winner): Finisher[] =>
  finishersOf(match.f[side].kit, match.f[1 - side].kit, can)

export function chooseFinisher(match: Match): void {
  const w = match.f[match.winner],
    now = match.beat,
    list = finishersIn(match),
    pressed = w.trail.at(-1)
  let pick: Finisher | null | undefined = w.input & IN.X ? list[0] : w.input & IN.Y ? list[1] : null
  if (!pick && pressed && pressed[1] === now)
    pick = list.find(({ keys }) => isTyped(w.trail, keys, now, match.guidedFinish))
  if (pick) {
    match.phase = 'finisher'
    match.p = 0
    match.finisher = pick.id
    if (w.y <= 0) w.go('idle')
    w.buf.length = 0
    match.send('finisher', { id: pick.id, side: w.side, name: pick.name })
  } else if (match.p >= CHOOSE) fallDown(match, match.f[1 - match.winner], w.face)
}

export function typedKeys(match: Match): number[] {
  const w = match.f[match.winner]
  return finishersIn(match).map(({ keys }) => {
    for (let n = keys.length; n > 0; n--)
      if (isTyped(w.trail, keys.slice(0, n), match.beat, match.guidedFinish)) return n
    return 0
  })
}

export function fallDown(match: Match, o: Fighter, dir: number, hard = 1): void {
  if (o.state !== 'float') {
    o.go('float')
    o.vx = dir * 1.1 * hard
    o.vy = o.vy0 = 1.7 * hard
    o.y = o.top = 0.02
    o.kick = false
  }
  o.dead = true
  o.beaten = false
  match.phase = 'ending'
  match.p = 0
  match.done = true
}

export function endFinisher(match: Match): void {
  const o = match.f[1 - match.winner]
  match.phase = 'ending'
  match.p = 0
  match.done = true
  o.dead = true
  o.beaten = false
  o.go('down')
  o.y = o.vx = o.vy = 0
}

export function startDaze(match: Match, x0?: number | null, x1?: number): void {
  if (match.winner < 0) match.winner = 0
  const w = match.f[match.winner],
    o = match.f[1 - match.winner]
  match.phase = 'daze'
  match.p = 0
  match.match = true
  o.dead = false
  o.beaten = true
  o.go('daze')
  o.y = 0
  o.vx = o.vy = 0
  w.go('idle')
  w.y = 0
  if (x0 != null) {
    w.x = w.prevX = x0
    o.x = o.prevX = x1!
  }
  w.face = sign(o.x - w.x)
  o.face = -w.face
  match.shots = []
  match.drops = []
}
