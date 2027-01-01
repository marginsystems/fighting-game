import type { Fighter } from './fighter.ts'
import type { Match } from './match.ts'
import type { MoveId, Move } from './types.ts'
import { clamp } from './scalar.ts'
import { IN } from './limits.ts'
import { hasShotOut, nextMove, wants } from './input.ts'
import { reachOf } from './motion.ts'
import { arrived, drawDown } from './lesson.ts'
import { dropCasting, hangCasting, layCoals, quenchCoals, raiseStatue } from './props.ts'

interface Moment {
  d: Move
  t: number
  at: (x: number) => boolean
}

const CHAIN: readonly MoveId[] = ['A', 'B', 'C', 'bS']

export function swingSpeed(f: Fighter): number {
  return f.def?.pace?.find(([from, to]) => f.f >= from && f.f <= to)?.[2] ?? 1
}

function linksOf(f: Fighter, id: MoveId): number {
  if (f.kit !== 'ranger') return 0
  if (id === 'A') return 1
  const follows = f.landed === 'hit' && f.dealt && f.id === CHAIN[f.links - 1] && id === CHAIN[f.links]
  return follows ? f.links + 1 : 0
}

function strokeOf(f: Fighter, foe: Fighter, d: Move, prev: Move | null, at: number): Fighter['stroke'] {
  const hand = d.hand!,
    before = prev?.hand ? prev : null,
    open = before ? (before.hits[0]?.from ?? 14) + (hand === before.hand ? 5 : 3) : 0,
    crosses = (before?.hand === -1 && hand === 3) || (before?.hand === 1 && hand === -1)
  return {
    hand,
    span: d.step ? clamp(f.face * (foe.x - f.x) - reachOf(d.hits[0], foe), 0, d.step) : 0,
    origin: f.face * f.x,
    total: d.total,
    serial: f.count,
    entry: before && crosses ? clamp((before.total - at) / (before.total - open), 0, 1) : 0,
    linked: !!before,
    at,
    compact: f.id === 'AA',
    impact: d.hits[0]?.from ?? 14,
  }
}

export function beginMove(match: Match, f: Fighter, id: MoveId): void {
  const prev = f.def,
    at = f.f,
    links = linksOf(f, id)
  if (f.kit === 'ranger' && id === 'C' && f.id === 'B' && f.buf[0]?.[0] === 'S') f.buf[0][1] = match.beat
  f.go('attack', { id, links, kept: !!(f.input & IN.S) })
  const d = f.def!
  f.move = d.clip
  f.seen = -1
  f.hitDone = 0
  f.landed = f.turned = false
  f.armorLeft = d.armor?.[2] ?? 0
  if (d.hand) f.stroke = strokeOf(f, match.f[1 - f.side], d, prev, at)
  if (d.cost) f.meter = Math.max(0, f.meter - d.cost)
  if (d.super && d.cost) match.send('super', { who: f.who, kit: f.kit, side: f.side, x: f.x, name: d.name })
  if (d.air) f.used[d.clip] = 1
  match.send('swing', {
    who: f.who,
    kit: f.kit,
    side: f.side,
    move: d.clip,
    id: d.id,
    x: f.x,
    y: f.y + 1,
    level: d.hits[0]?.kind,
    special: !!d.special,
    hot: d.hot,
  })
}

function growMove(match: Match, f: Fighter, at: number, id: MoveId): void {
  if (f.seen >= at || f.f < at || hasShotOut(match, f, f.d.moves[id])) return
  f.id = id
  match.send('grow', { kit: f.kit, side: f.side, id, x: f.x, y: f.y + 1 })
}

export function runAttack(match: Match, f: Fighter, o: Fighter, live: boolean): void {
  if (!(f.input & IN.S)) f.kept = false
  if (f.kept && f.def!.keep) growMove(match, f, ...f.def!.keep)
  if (f.stall > 0) {
    f.stall--
    f.vx *= 0.86
    return
  }
  const d = f.def!,
    t = f.f,
    was = f.seen,
    now: Moment = { d, t, at: (x) => was < x && t >= x }
  if (live && linkPunch(match, f, now)) return
  f.seen = t
  if (d.then && now.at(d.then[0]) && (!d.hits.length || f.landed === 'hit')) return beginMove(match, f, d.then[1])
  if (d.super && d.cost && now.at(1)) {
    match.stop = 34
    match.send('slow', { why: 'super', side: f.side })
  }
  carryBody(f, o, now)
  drawDown(f, o)
  fireShots(match, f, now)
  if (match.phase === 'fight') placeProps(match, f, o, now)
  for (const s of d.drops ?? []) if (now.at(s.at)) dropCasting(match, f, s)
  pullFloor(match, f, now)
  if (d.quakeAt && now.at(d.quakeAt))
    match.send('slam', { x: f.x + f.face * 0.5, y: 0, power: d.hot ? 1.2 : 1, side: f.side })
  if (d.lash && now.at(d.lash[0]))
    match.send('charge', { side: f.side, x: f.x, look: 'lash', time: (d.lash[1] - d.lash[0]) / 60 })
  if (live && (becomeThrow(match, f, now) || flowOn(match, f, now))) return
  endMove(f, now)
}

function linkPunch(match: Match, f: Fighter, { d, t }: Moment): boolean {
  if (!d.hand || !f.buf.length) return false
  const id = nextMove(match, f, (e, n) => {
    if (e.air || e.grab || e.super) return false
    return d.hand === 5 ? t >= 21 && !!e.hand && e.hand !== 5 : canFollow(match, f, d, n, e)
  })
  if (id) beginMove(match, f, id)
  return !!id
}

function carryBody(f: Fighter, o: Fighter, { d, t, at }: Moment): void {
  const first = d.hits[0],
    ahead = (o.x - f.x) * f.face
  if (!d.air && !d.rise) f.vx = 0
  if (f.carry) {
    f.vx += f.carry
    f.carry *= 0.86
    if (Math.abs(f.carry) < 0.1) f.carry = 0
  }
  if (d.step && first && t >= 2 && t <= first.from) {
    f.vx += (f.face * d.step * 60) / (first.from - 1)
    if (d.hand) f.vx = f.face * Math.min(f.vx * f.face, Math.max(0, f.face * (o.x - f.x) - reachOf(first, o)) * 60)
  }
  const spent = f.landed && !d.hits.at(-1)?.hold && f.hitDone >= d.hits.length,
    there = arrived(d, ahead, o.y)
  if (!spent && !there) for (const [from, to, v] of d.drive ?? []) if (t >= from && t <= to) f.vx = f.face * v
  if (d.rise && at(d.rise[0])) {
    f.vy = d.rise[1]
    f.vx = f.face * d.rise[2]
    f.y = Math.max(f.y, 0.01)
  }
  if (!d.dive) return
  if (at(d.dive[0])) {
    f.vx = f.face * d.dive[1]
    f.vy = d.dive[2]
  } else if (t < d.dive[0]) {
    f.vx *= 0.8
    f.vy = Math.max(f.vy, 0) * 0.8
  }
}

function fireShots(match: Match, f: Fighter, { d, at }: Moment): void {
  for (const s of d.shots) {
    if (!at(s.at)) continue
    const x = f.x + f.face * s.x,
      y = f.y + s.y
    match.shots.push({
      ...s,
      ...(s.look === 'lightning' && { source: d.clip }),
      side: f.side,
      who: f.who,
      hot: d.hot,
      x,
      prevX: x,
      y,
      dir: f.face,
      t: 0,
      id: match.next++,
    })
    match.send('shot', {
      side: f.side,
      x,
      y,
      look: s.look,
      hot: d.hot,
      dir: f.face,
      signature: !!s.signature,
      ...(s.ball && { ball: true, r: s.r }),
    })
  }
}

function placeProps(match: Match, f: Fighter, o: Fighter, { d, at }: Moment): void {
  if (d.statue && at(d.statue.at)) raiseStatue(match, f, d, d.statue)
  for (const s of d.drops ?? []) if (at(s.mark)) hangCasting(match, f, o, d, s)
  if (d.coals && at(d.coals.at) && f.landed !== 'block' && !f.turned) layCoals(match, f, d, d.coals)
}

function pullFloor(match: Match, f: Fighter, { d, at }: Moment): void {
  const pull = d.hits[0]
  if (!pull?.haul || !at(pull.from)) return
  const half = pull.box[2] / 2,
    mid = f.x + (f.face * pull.box[2]) / 2
  for (const s of match.coals) if (s && Math.abs((s.x0 + s.x1) / 2 - mid) < half) quenchCoals(match, s, 'floor')
  match.send('haul', { side: f.side, x: f.x, face: f.face, reach: pull.box[2], hot: d.hot })
}

function becomeThrow(match: Match, f: Fighter, { d, t }: Moment): boolean {
  if (t > 3 || d.special || d.super || d.grab || d.air || !wants(f, 'G')) return false
  const id = nextMove(match, f, (e) => !!e.grab)
  if (id) beginMove(match, f, id)
  return !!id
}

function flowOn(match: Match, f: Fighter, { d, t }: Moment): boolean {
  const blow = d.whole ? d.hits.at(-1) : d.hits[f.hitDone - 1]
  if (!f.landed || t <= (blow?.from ?? 99)) return false
  let id = nextMove(match, f, (e, n) => canFollow(match, f, d, n, e))
  if (!id && d.next && f.press && wants(f, f.press) && canFollow(match, f, d, d.next, f.d.moves[d.next], true)) {
    id = d.next
    f.easy = !f.d.moves[id].again
    f.buf.length = 0
  }
  if (id) {
    beginMove(match, f, id)
    return true
  }
  if (!d.chase || f.landed !== 'hit' || !(f.input & IN.U)) return false
  f.go('squat', { f: 1, jumpX: 1.35 })
  return true
}

function endMove(f: Fighter, { d, t }: Moment): void {
  if (t < d.total) return
  if (!d.air || d.rise) {
    if (f.y <= 0) f.go(f.input & IN.D ? 'crouch' : 'idle')
  } else if (!d.dive && !d.quake) f.go('jump', { f: 40 })
}

function canFollow(match: Match, f: Fighter, d: Move, n: MoveId, e: Move, easy?: boolean): boolean {
  if (n === f.id || (e.cost && f.meter < e.cost) || (match.phase !== 'fight' && (e.super || e.grab))) return false
  if (d.hand && d.hits.length) {
    const delay = n === 'AA' ? 5 : e.hand === d.hand ? 9 : e.hand ? 3 : 4
    if (f.f < d.hits[0].from + delay || (n === 'AA' && (f.id !== 'A' || f.f > 16))) return false
  }
  if (e.super) return !d.super
  if (d.super || e.grab || !!d.air !== !!e.air) return false
  if (d.air) return !f.used[e.clip] && (!!d.chain?.includes(n) || (!!e.special && !d.special))
  if (e.special)
    return !d.special ? !easy || f.landed === 'hit' : e.hot && !d.hot && f.landed === 'hit' && e.clip !== d.clip
  return !!d.chain?.includes(n)
}
