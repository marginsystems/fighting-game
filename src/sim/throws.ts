import type { Fighter } from './fighter.ts'
import type { Match } from './match.ts'
import { clamp, sign } from './scalar.ts'
import { EDGE, JUGGLE, comboScale } from './limits.ts'
import { away } from './fighter.ts'
import { liftOf } from './boxes.ts'
import { freeze, takeHealth } from './damage.ts'
import { wants } from './input.ts'
import { settleRound } from './ending.ts'
import { clearProps } from './props.ts'

export function tryThrows(match: Match, p: Fighter, q: Fighter): void {
  const on = (f: Fighter) =>
    f.state === 'attack' && f.def!.grab && !f.hitDone && f.f >= f.def!.at![0] && f.f <= f.def!.at![1]
  const got = (f: Fighter, o: Fighter) => {
    if (
      !on(f) ||
      !(o.free || o.state === 'attack' || o.state === 'dash' || o.state === 'backdash' || o.state === 'land')
    )
      return false
    if (
      o.air ||
      away(o) ||
      liftOf(o) ||
      o.invincible ||
      o.safe ||
      Math.abs(o.x - f.x) > (f.def!.reach || f.d.throwReach)
    )
      return false
    return !(o.def?.super || (o.def?.invulnerable && o.f <= o.def.invulnerable[1]))
  }
  const a = got(p, q),
    b = got(q, p)
  if (!a && !b) return
  const same = a && b && !!p.def!.firm === !!q.def!.firm,
    [f, o] = a && b ? (p.def!.firm ? [p, q] : [q, p]) : a ? [p, q] : [q, p],
    d = f.def!
  f.hitDone = 1
  if (same || (!d.firm && wants(o, 'G'))) return breakThrow(match, f, o)
  if (match.hasMage) {
    const dmg = Math.round(d.dmg! * Math.max(0.5, comboScale(f.worn)))
    f.landed = 'hit'
    f.dealt++
    f.vx = o.vx = f.carry = o.carry = 0
    o.go('float', {
      hitDir: f.face,
      kick: true,
      y: 0.02,
      top: 0.02,
      vy: 4.6,
      vy0: 4.6,
      vx: f.face * 3.4,
      juggle: JUGGLE,
    })
    freeze(match, 10)
    takeHealth(match, f, o, dmg, d)
    match.send('hit', {
      x: o.x,
      y: 1.1,
      dmg,
      side: o.side,
      by: f.side,
      kind: 'heavy',
      combo: f.dealt,
      dir: f.face,
      move: f.move,
      last: o.hp <= 0,
    })
    if (o.hp <= 0) match.fallen.push({ f, o, x: o.x, y: 1.1, dir: f.face })
  } else playScene(match, d.cinema!, f, o, d.dmg!, d.firm)
  match.send('throw', { side: f.side, x: o.x, y: 1.1 })
}

export function breakThrow(match: Match, f: Fighter, o: Fighter): void {
  if (match.cinema) {
    match.send('cinemaEnd', { id: match.cinema.id, side: match.cinema.by, tech: true })
    match.cinema = null
  }
  for (const q of [f, o]) {
    q.buf.length = 0
    q.go('guard')
    q.stun = 16
    q.crouched = false
    q.vx = -q.face * 4.5
  }
  match.stop = 10
  match.send('parry', { x: (f.x + o.x) / 2, y: 1.2, side: o.side, tech: true })
}

export function playScene(match: Match, id: string, f: Fighter, o: Fighter, dmg: number, firm?: boolean): void {
  clearProps(match)
  const c = match.scenes[id]
  o.go('held')
  f.go('cinema')
  o.y = 0
  f.y = 0
  f.vx = f.vy = o.vx = o.vy = 0
  f.carry = o.carry = 0
  o.face = -f.face
  match.near = null
  match.cinema = {
    id,
    t: 0,
    len: c.len,
    by: f.side,
    dmg,
    firm,
    x: f.x,
    face: f.face,
    gap: Math.abs(o.x - f.x),
    k: 0,
    scale: comboScale(f.worn),
  }
  match.send('cinema', { id, side: f.side, x: f.x, face: f.face, len: c.len })
}

export function runScene(match: Match): void {
  const s = match.cinema!,
    c = match.scenes[s.id],
    f = match.f[s.by],
    o = match.f[1 - s.by]
  s.t++
  if (!s.firm && s.t <= (c.tech || 0) && wants(o, 'G')) return breakThrow(match, f, o)
  while (s.k < c.hits.length && s.t >= c.hits[s.k][0]) {
    const [, share] = c.hits[s.k++],
      dmg = Math.round(s.dmg * share * Math.max(0.5, s.scale)),
      last = s.k === c.hits.length
    const combo = f.dealt + s.k
    takeHealth(match, f, o, dmg, { noKill: !last }, combo)
    match.send('hit', {
      x: s.x + s.face * 1,
      y: 1.1,
      dmg,
      side: o.side,
      by: f.side,
      kind: last ? 'crush' : 'solid',
      scene: s.id,
      n: s.k - 1,
      last,
      dir: s.face,
      combo,
    })
  }
  if (s.t < s.len) return
  const e = c.end
  match.cinema = null
  const own = s.x + s.face * (e.own || 0),
    need = s.x + s.face * e.gap,
    far = Math.abs(need) > Math.abs(own) ? need : own,
    over = Math.max(0, Math.abs(far) - EDGE) * sign(far)
  f.x = clamp(own - over, -EDGE, EDGE)
  o.x = clamp(need - over * (e.own === undefined ? 0 : 1), -EDGE, EDGE)
  f.prevX = f.x
  o.prevX = o.x
  f.go('land')
  f.lag = 6
  f.hard = false
  if (e.gap < (e.own || 0)) {
    f.face = -s.face
    o.face = s.face
  }
  if (e.lie) {
    o.go('down', { kick: true })
    o.y = o.prevY = 0
    o.vx = o.vy = 0
  } else {
    o.go('float')
    o.y = e.y!
    o.prevY = o.y
    o.vx = f.face * e.fall![0]
    o.vy = o.vy0 = e.fall![1]
    o.top = o.y
    o.hitDir = f.face
    o.juggle = 9
    o.kick = true
  }
  match.send('cinemaEnd', { id: s.id, side: f.side })
  if (o.hp <= 0) {
    match.fallen.push({ f, o, x: o.x, y: 1, dir: f.face })
    settleRound(match)
  }
}
