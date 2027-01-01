import type { Match } from './match.ts'
import { clamp, sign } from './scalar.ts'
import { STATUE, CRANE } from './limits.ts'
import { hurtBox } from './boxes.ts'
import { applyContact } from './contact.ts'
import { crumbleStatue } from './props.ts'

export function updateCastings(match: Match): void {
  for (const s of match.drops) {
    const f = match.f[s.side],
      o = match.f[1 - s.side],
      w = match.statues[o.side]
    s.t++
    s.prevY = s.y
    if (s.k < 0) {
      s.gone = f.state !== 'attack' || f.count !== s.by
      continue
    }
    s.y = Math.max(0, CRANE.high * (1 - (++s.k / s.fall) ** 2))
    const crash = (on: string) => {
      s.gone = true
      match.send('crash', { side: s.side, x: s.x, y: s.y, id: s.id, hot: s.hot, on })
      if (on === 'floor') match.send('slam', { x: s.x, y: 0, power: s.hot ? 1.1 : 1, side: s.side })
    }
    if (w && Math.abs(s.x - w.x) < s.wide + STATUE.wide && s.y < STATUE.tall) {
      if (w.tough) {
        w.tough--
        match.send('chip', { side: w.side, x: s.x, y: STATUE.tall, dir: f.face })
      } else crumbleStatue(match, w, 'shot')
      crash('stone')
      continue
    }
    const b = s.past || match.phase !== 'fight' ? null : hurtBox(match, o, true)
    if (b && s.x + s.wide > b[0] && s.x - s.wide < b[2] && s.y < b[3] && s.y + CRANE.tall > b[1]) {
      const got = applyContact(match, {
        f,
        o,
        h: s,
        x: clamp(s.x, b[0], b[2]),
        y: clamp(s.y, b[1] + 0.2, b[3] - 0.1),
        shot: { dir: o.x === f.x ? f.face : sign(o.x - f.x), hot: s.hot },
      })
      if (got) {
        crash(got)
        continue
      }
      s.past = true
    }
    if (s.k >= s.fall) crash('floor')
  }
  if (match.drops.some((s) => s.gone)) match.drops = match.drops.filter((s) => !s.gone)
}
