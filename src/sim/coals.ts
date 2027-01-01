import type { Match } from './match.ts'
import type { Impact } from './types.ts'
import { clamp, sign } from './scalar.ts'
import { EDGE, COST, comboScale, DRAG } from './limits.ts'
import { footing, away } from './fighter.ts'
import { isInvulnerable, liftOf } from './boxes.ts'
import { applyContact } from './contact.ts'
import { takeHealth } from './damage.ts'
import { quenchCoals } from './props.ts'

export function updateCoals(match: Match): void {
  for (const s of match.coals) {
    if (!s) continue
    if (++s.t > s.life || match.phase !== 'fight') {
      quenchCoals(match, s, s.t > s.life ? 'time' : 'end')
      continue
    }
    if (s.wait > 0) s.wait--
    const f = match.f[s.side],
      o = match.f[1 - s.side],
      foot = footing(o),
      lies = o.state === 'down' || o.state === 'rise',
      lit = s.t >= s.lit
    if (o.y > 0 || o.dead || o.beaten || o.x + foot <= s.x0 || o.x - foot >= s.x1) continue
    if (lies) {
      if (lit && o.state === 'down' && o.f <= 1) {
        const dmg = Math.round(s.dmg * 0.6 * comboScale(f.worn))
        f.dealt++
        f.worn += COST.light
        takeHealth(match, f, o, dmg, { noKill: true })
        match.send('scorch', { side: o.side, by: f.side, x: o.x, dir: 0, hot: s.hot, dmg, lies: true })
      }
      quenchCoals(match, s, 'body')
      continue
    }
    if (
      !lit ||
      s.wait > 0 ||
      o.state === 'float' ||
      o.state === 'wall' ||
      o.state === 'held' ||
      o.state === 'cinema' ||
      away(o) ||
      liftOf(o) ||
      o.invincible > 0 ||
      isInvulnerable(o)
    )
      continue
    const mid = (s.x0 + s.x1) / 2,
      to = o.x === mid ? sign(o.x - f.x) : sign(o.x - mid),
      dir = (to > 0 ? s.x1 : -s.x0) + foot > EDGE ? -to : to,
      way = (dir > 0 ? s.x1 - o.x : o.x - s.x0) + foot + 0.1
    const at = clamp(o.x + clamp(mid - o.x, -foot, foot), s.x0, s.x1)
    s.wait = 40
    s.left--
    match.send('scorch', { side: o.side, by: f.side, x: at, dir, hot: s.hot, left: s.left })
    const burn: Impact = {
      level: 'floor',
      kind: 'light',
      dmg: s.dmg,
      stop: 6,
      stun: s.stun,
      guard: 0,
      push: way * DRAG * Math.sqrt(o.d.weight),
    }
    applyContact(match, { f, o, h: burn, x: at, y: 0.14, shot: { dir, hot: s.hot } })
    if (s.left <= 0) quenchCoals(match, s, 'used')
  }
}
