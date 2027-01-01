import type { Fighter } from './fighter.ts'
import type { Match } from './match.ts'
import type { Statue } from './types.ts'
import { clamp, sign } from './scalar.ts'
import { EDGE, STATUE, COST } from './limits.ts'
import { away } from './fighter.ts'
import { isUnstoppable, blowBox } from './boxes.ts'
import { gainMeter, freeze } from './damage.ts'
import { crumbleStatue } from './props.ts'

export function updateStatues(match: Match): void {
  for (const s of match.statues) {
    if (!s) continue
    if (++s.t > s.life || match.phase !== 'fight') {
      crumbleStatue(match, s, s.t > s.life ? 'time' : 'end')
      continue
    }
    s.prevX = s.x
    s.x += clamp(s.to - s.x, -STATUE.slide, STATUE.slide)
    for (const b of [match.f[1 - s.side], match.f[s.side]]) {
      const own = b.side === s.side,
        d = b.x - s.x,
        t = d === 0 ? -b.face : sign(d),
        lap = STATUE.wide + b.d.wide - Math.abs(d)
      if (own && lap <= 0) s.clear = true
      if (
        lap <= 0 ||
        (own && !s.clear) ||
        b.y >= STATUE.over ||
        b.dead ||
        away(b) ||
        b.state === 'down' ||
        b.state === 'rise'
      )
        continue
      const comes = b.vx * t < -0.3,
        will = b.y <= 0 && (b.state === 'walk' || b.state === 'dash' || b.state === 'backdash' || b.state === 'attack'),
        flies = b.state === 'float' || (b.state === 'hit' && !b.stone)
      if (comes && (flies || (own && will && b.state !== 'walk') || (will && isUnstoppable(b)))) {
        crumbleStatue(match, s, own ? 'own' : 'body')
        break
      }
      if (comes && will && !own && !b.invincible) {
        petrify(match, match.f[s.side], b, s)
        break
      }
      b.x = clamp(b.x + t * Math.min(lap, 0.12), -EDGE, EDGE)
    }
  }
}

export function struckStatue(match: Match, f: Fighter, o: Fighter): Statue | null {
  const s = match.statues[o.side]
  if (!s || match.phase !== 'fight' || f.state !== 'attack' || f.stall > 0) return null
  const h = f.def!.hits.find((e, i) => i >= f.hitDone && f.f >= e.from && f.f <= e.to)
  if (!h) return null
  const a = blowBox(f, h)
  if (
    a[2] < s.x - STATUE.wide ||
    a[0] > s.x + STATUE.wide ||
    a[1] > STATUE.tall ||
    (o.x - f.x) * f.face < (s.x - f.x) * f.face - 0.02
  )
    return null
  if (isUnstoppable(f) || h.haul) {
    crumbleStatue(match, s, 'body')
    return null
  }
  return s
}

export function petrify(match: Match, f: Fighter, o: Fighter, s: Statue): void {
  crumbleStatue(match, s, 'touched')
  if (o.stoned) return
  o.go('hit', {
    stone: true,
    stoned: true,
    stun: s.stun,
    stunAll: s.stun,
    vx: 0,
    vy: Math.min(0, o.vy),
    carry: 0,
    crouched: o.state === 'crouch',
    level: 'mid',
    heavy: 0,
    spun: false,
  })
  o.buf.length = 0
  f.worn += COST.solid
  gainMeter(f, 0.1)
  freeze(match, 10)
  match.send('petrify', { side: o.side, by: f.side, x: o.x, y: o.y, from: s.x, time: s.stun / 60, hot: s.hot })
}
