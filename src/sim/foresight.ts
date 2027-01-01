import type { Fighter } from './fighter.ts'
import type { Match } from './match.ts'
import type { Hit, Impact, LiveShot, Move } from './types.ts'
import { beginMove } from './attack.ts'
import { freeze, gainMeter } from './damage.ts'

const LONGER = 14,
  HELD = 40,
  FARTHEST = 2.4

export function reads(o: Fighter, key: string, dir: number): boolean {
  const span = o.state === 'attack' ? o.def?.reads : undefined
  if (!span || o.face !== -dir) return false
  const known = o.learned.includes(key)
  return o.f >= (known ? 0 : span[0]) && o.f <= span[1] + (known ? LONGER : 0)
}

const keyOf = (d: Move | null): string => d?.id.replace('+', '') ?? ''

function learn(match: Match, f: Fighter, o: Fighter, key: string, x: number, y: number, move: string | null) {
  const known = o.learned.includes(key)
  if (!known) o.learned.push(key)
  gainMeter(o, known ? 0.4 : 0.25)
  freeze(match, known ? 12 : 9)
  match.send('parry', { x, y, side: o.side, by: f.side, move, read: known ? 'known' : 'new' })
  match.send('slow', { why: known ? 'known' : 'read', side: o.side })
  return known
}

export function catches(f: Fighter, o: Fighter, h: Hit): boolean {
  return (
    !h.cinema &&
    !f.def?.super &&
    !h.haul &&
    h.level !== 'floor' &&
    Math.abs(f.x - o.x) < FARTHEST &&
    reads(o, keyOf(f.def), f.face)
  )
}

export function catchBlow(match: Match, f: Fighter, o: Fighter, h: Hit, x: number, y: number): void {
  const hot = o.def?.hot ? '+' : '',
    dodge =
      h.level === 'low'
        ? 'rHop'
        : h.level === 'high' || h.level === 'over' || f.air || y - o.y > 1.48
          ? 'rDuck'
          : 'rSlip',
    known = learn(match, f, o, keyOf(f.def), x, y, f.move)
  f.vx = f.carry = 0
  f.stall = HELD
  f.f = Math.max(f.f, (f.def?.hits.at(-1)?.to ?? h.to) + 1)
  f.hitDone = f.def?.hits.length ?? 0
  f.landed = false
  f.turned = true
  beginMove(match, o, dodge + (known ? '!' : '') + hot)
}

export const shotKey = (s: LiveShot): string => 'shot:' + s.look

export function catchShot(match: Match, f: Fighter, o: Fighter, s: LiveShot, h: Impact): void {
  const known = learn(match, f, o, shotKey(s), s.x, Math.max(s.y, 0.15), 'shot')
  beginMove(match, o, 'rBack')
  const back: LiveShot = {
    ...s,
    side: o.side,
    dir: -s.dir,
    x: s.x - s.dir * 0.3,
    prevX: s.x - s.dir * 0.3,
    t: 0,
    v: Math.max(s.v, 7) * 1.25,
    life: Math.max(s.life, 1.2),
    dmg: Math.round(h.dmg * (known ? 1.6 : 1.2)),
    id: match.next++,
    ball: false,
    sent: null,
    climb: null,
    gone: false,
    past: false,
  }
  match.shots.push(back)
  match.send('shot', {
    side: o.side,
    x: back.x,
    y: back.y,
    look: back.look,
    hot: back.hot,
    dir: back.dir,
    signature: false,
  })
}
