import type { Fighter } from './fighter.ts'
import type { Match } from './match.ts'
import type { Hit, Impact, LiveShot, Move } from './types.ts'
import { clamp } from './scalar.ts'
import { findHit, isInvulnerable, liftOf } from './boxes.ts'
import { chip, freeze, gainMeter, takeHealth, tow } from './damage.ts'
import { fallDown } from './ending.ts'
import { holds } from './input.ts'
import { COST, DRAG, EASY, EDGE, HALF, IN, JUST, comboScale } from './limits.ts'
import { closeGap } from './motion.ts'
import { petrify, struckStatue } from './statues.ts'
import { breakThrow, playScene } from './throws.ts'
import { catchBlow, catches } from './foresight.ts'
import { setDown } from './lesson.ts'

export type Thrown = Pick<LiveShot, 'dir'> & Partial<Pick<LiveShot, 'hot' | 'source' | 'signature' | 'ball'>>
type Answer = 'parry' | 'block' | 'armor' | 'hit'
type Attack = Pick<Fighter, 'def' | 'move'>

interface Meeting {
  f: Fighter
  o: Fighter
  x: number
  y: number
}
export type Contact = Meeting &
  ({ h: Hit; shot: null; trade?: Attack } | { h: Impact; shot: Thrown; trade?: undefined })
type Blow = Contact & { dir: number; by: Attack }

interface Timing {
  counter: boolean
  punish: boolean
}

const hauled = ({ f, o, h }: Blow): number => (h.haul ? Math.max(0, Math.abs(o.x - f.x) - h.haul) : 0)
const nameOf = ({ shot, by }: Blow): string | null => (shot ? 'shot' : by.move)
const firstDanger = (d: Move): number => d.hits[0]?.from ?? d.at?.[1] ?? d.shots[0]?.at ?? d.drops?.[0].at ?? 0

export function exchangeBlows(match: Match, p: Fighter, q: Fighter): void {
  if (match.cinema) return
  const m = struckStatue(match, p, q),
    n = struckStatue(match, q, p),
    a = m ? null : findHit(match, p, q),
    b = n ? null : findHit(match, q, p)
  if (a) p.hitDone++
  if (b) q.hitDone++
  if (m) petrify(match, q, p, m)
  if (n) petrify(match, p, q, n)
  if (a && b) {
    if (a.h.cinema && b.h.cinema) return breakThrow(match, p, q)
    const [mine, theirs] = [p, q].map((f): Attack => ({ def: f.def, move: f.move }))
    if (!b.h.cinema) applyContact(match, { f: p, o: q, ...a, shot: null, trade: mine })
    if (!a.h.cinema) applyContact(match, { f: q, o: p, ...b, shot: null, trade: theirs })
  } else if (a) applyContact(match, { f: p, o: q, ...a, shot: null })
  else if (b) applyContact(match, { f: q, o: p, ...b, shot: null })
}

export function applyContact(match: Match, contact: Contact): Answer | false {
  const { f, o, x, y, shot, trade } = contact
  if (o.invincible > 0 || isInvulnerable(o)) {
    match.send('miss', { x, y, side: o.side })
    return false
  }
  const blow: Blow = { ...contact, dir: shot ? shot.dir : f.face, by: trade ?? { def: f.def, move: f.move } }
  if (match.phase === 'fight') {
    if (!contact.shot && !trade && catches(f, o, contact.h)) {
      catchBlow(match, f, o, contact.h, x, y)
      return 'parry'
    }
    if (isGuarded(blow)) return match.beat - o.backAt <= JUST ? parry(match, blow) : block(match, blow)
    if (isArmored(blow)) return shrugOff(match, blow)
  }
  if (!blow.shot && blow.h.cinema) {
    if (match.hasMage) blow.h = { ...blow.h, cinema: null, trip: [4.6, 4.2] }
    else if (!o.air) return openScene(match, blow, blow.h.cinema)
  }
  return land(match, blow)
}

function isGuarded({ o, f, h, dir }: Blow): boolean {
  const low = !!(o.input & IN.D),
    fits = h.level === 'low' ? low : h.level === 'over' ? !low : h.level !== 'floor',
    faces = o.face === -dir || Math.abs(o.x - f.x) < 0.1
  return fits && faces && !o.air && (o.free || o.state === 'guard') && holds(o, 'back')
}

function parry(match: Match, blow: Blow): Answer {
  const { f, o, x, y, dir } = blow
  o.go('guard')
  o.stun = 5
  o.crouched = !!(o.input & IN.D)
  o.vx = 0
  o.backAt = -99
  gainMeter(o, 0.34)
  freeze(match, 14)
  if (!blow.shot) {
    f.vx = -dir * 2.4
    f.stall = 16
    f.f = Math.max(f.f, blow.h.to + 1)
    f.landed = false
    f.turned = true
  }
  match.send('parry', { x, y, side: o.side, by: f.side, move: nameOf(blow) })
  return 'parry'
}

function block(match: Match, blow: Blow): Answer {
  const { f, o, h, x, y, dir, shot, by } = blow,
    far = hauled(blow)
  o.go('guard')
  o.stun = h.guard
  o.crouched = !!(o.input & IN.D)
  o.vx = h.haul ? -dir * far * HALF : dir * h.push * 0.8
  if (h.haul) tow(match, f, o, far / 2)
  if (!shot && h.push > 0 && Math.abs(o.x) > EDGE - 0.1) f.carry = -dir * h.push * 0.7
  closeGap(match, blow)
  if (shot || by.def?.special || by.def?.super) chip(o, Math.round(h.dmg * 0.1))
  gainMeter(o, 0.05)
  gainMeter(f, 0.05)
  if (!shot) f.landed = 'block'
  freeze(match, h.stop * 0.7)
  match.send('block', { x, y, side: o.side, by: f.side, kind: h.kind, dir, move: nameOf(blow) })
  return 'block'
}

function isArmored(blow: Blow): boolean {
  const { o, h } = blow,
    arm = o.def?.armor
  if (!arm || o.f < arm[0] || o.f > arm[1] || o.armorLeft <= 0) return false
  if (!blow.shot && blow.h.cinema) return false
  return arm[3] !== 'light' || h.kind === 'light'
}

function shrugOff(match: Match, blow: Blow): Answer {
  const { f, o, h, x, y, dir, shot } = blow,
    dmg = Math.round(h.dmg * 0.5)
  o.armorLeft--
  chip(o, dmg)
  freeze(match, h.stop)
  closeGap(match, blow)
  if (!shot) f.landed = 'hit'
  match.send('hit', {
    x,
    y,
    dmg,
    side: o.side,
    by: f.side,
    kind: h.kind,
    armor: true,
    dir,
    combo: 0,
    move: nameOf(blow),
  })
  return 'armor'
}

function openScene(match: Match, { f, o, h, x, y, dir }: Blow, scene: string): Answer {
  f.landed = 'hit'
  f.dealt++
  freeze(match, h.stop)
  playScene(match, scene, f, o, h.dmg, true)
  takeHealth(match, f, o, 0, h)
  match.send('hit', { x, y, dmg: 0, side: o.side, by: f.side, kind: 'heavy', dir, combo: f.dealt, opener: true })
  return 'hit'
}

function timingOf({ o, h, trade, by, shot }: Blow): Timing {
  if (!shot && by.def?.answers) return { counter: true, punish: false }
  const d = o.state === 'attack' && !trade && h.level !== 'floor' ? o.def : null,
    counter = !!d && o.f < firstDanger(d) + 2,
    late = !!d && !counter && o.f > (d.hits.at(-1)?.to ?? 99)
  return { counter, punish: late || (o.state === 'land' && o.lag > 5) }
}

function markBody({ o, h, y, dir }: Blow): void {
  const high = y - o.y
  o.hitDir = dir
  o.level = high > o.d.chin ? 'high' : high < o.d.tall * 0.34 ? 'low' : 'mid'
  o.heavy = h.dmg >= 90 || h.kind === 'heavy' || h.kind === 'crush' ? 2 : h.dmg >= 50 ? 1 : 0
  o.crouched = o.state === 'crouch' || !!o.def?.low || ((o.state === 'hit' || o.state === 'guard') && o.crouched)
  o.spun = !!h.spin
  o.kick = false
}

function throwBack(match: Match, blow: Blow, wasAir: boolean, cost: number, before: number, timing: Timing): void {
  const { f, o, h, dir, shot, trade } = blow,
    light = 1 / Math.sqrt(o.d.weight),
    tired = Math.max(0, before - 3) * 2.5,
    lift = Math.max(0.5, 1 - o.juggle * 0.06),
    again = o.launched && o.launched !== f.count,
    air = h.launch ? (again ? [h.launch[0], 3.6] : h.launch) : wasAir ? [1.35, 3.6] : h.trip
  if (h.launch && !again) o.launched = f.count
  if (h.slam) {
    o.go('float')
    o.vx = dir * h.slam[0]
    if (wasAir) o.vy = h.slam[1]
    else {
      o.vy = 3.4
      o.kick = true
    }
    o.juggle += cost
    if (h.bounce && !o.bounced) o.bounceV = h.bounce
  } else if (air) {
    o.go('float')
    o.vx = dir * air[0] * light
    o.vy = air[1] * light * lift
    o.y = Math.max(o.y, 0.02)
    o.juggle += cost
  } else {
    o.go('hit')
    o.stun = o.stunAll = Math.max(7, Math.round(h.stun + (timing.counter ? 6 : timing.punish ? 3 : 0) - tired))
    o.vx = dir * h.push * light * (h.push > 0 ? 1 + tired * 0.05 : 1)
  }
  if (h.haul) {
    const far = hauled(blow)
    tow(match, f, o, far)
    o.vx = -dir * far * (o.state === 'hit' ? DRAG : o.d.gravity / Math.max(4, 2 * o.vy))
  }
  o.vy0 = Math.max(0.5, o.vy)
  o.top = o.y
  o.wallable = !!h.wall || (wasAir && h.kind === 'heavy')
  if (trade || shot) return
  if (!wasAir && !air && !h.slam && h.push > 0 && Math.abs(o.x) > EDGE - 0.15) f.carry = -dir * h.push * 0.7
  if (h.hop && f.y > 0) hopOff(f, h.hop)
}

function hopOff(f: Fighter, speed: number): void {
  f.vy = speed
  if (!f.def?.dive) {
    f.vx *= 0.5
    return
  }
  f.go('jump', { f: 10 })
  f.vx = -f.face * 1.4
  f.used.jS = 1
}

function land(match: Match, blow: Blow): Answer {
  const { f, o, h, x, y, dir, shot, by } = blow,
    stone = o.stone,
    timing = timingOf(blow),
    { counter, punish } = timing,
    cost = h.j ?? COST[h.kind],
    dmg = Math.round(h.dmg * comboScale(f.worn) * (counter ? 1.2 : 1) * (f.easy && !shot ? EASY : 1)),
    aloft = o.y > 0 || o.state === 'float' || o.state === 'wall' || !!liftOf(o),
    taught = aloft && !shot && !blow.trade && !!by.def?.super && !!by.def.then,
    wasAir = aloft && !taught
  if (taught) setDown(f, o)
  f.dealt++
  f.worn += cost
  if (!shot) f.landed = 'hit'
  markBody(blow)
  throwBack(match, blow, wasAir, cost, f.dealt - 1, timing)
  closeGap(match, blow)
  gainMeter(f, dmg / (by.def?.super || by.def?.hot || shot?.hot ? 1500 : 560))
  gainMeter(o, dmg / 850)
  takeHealth(match, f, o, dmg, h)
  const gone = o.hp <= 0 && match.phase === 'fight'
  freeze(match, gone ? 22 : counter ? clamp(h.stop * 1.55, 16, 21) : h.stop)
  match.send('hit', {
    x,
    y,
    dmg,
    side: o.side,
    by: f.side,
    kind: h.kind,
    dir,
    combo: f.dealt,
    counter,
    punish,
    level: o.level,
    launch: !!h.launch,
    slam: !!h.slam,
    air: wasAir,
    dead: gone,
    last: gone,
    ...(stone && { stone }),
    move: nameOf(blow),
    hot: !!(shot?.hot || by.def?.hot),
    ...(shot?.source && { source: shot.source }),
    ...(shot?.signature && { signature: true }),
    ...(shot?.ball && { ball: true }),
    ...(h.level === 'floor' && { floor: true }),
  })
  if (counter && o.heavy > 1 && o.hp > 0 && !by.def?.answers) match.send('slow', { why: 'counter' })
  if (gone) match.fallen.push({ f, o, x, y, dir })
  else if (match.phase === 'daze') fallDown(match, o, dir, 2)
  return 'hit'
}
