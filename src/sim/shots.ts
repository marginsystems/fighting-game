import type { Fighter } from './fighter.ts'
import type { Match } from './match.ts'
import type { LiveShot, FighterState } from './types.ts'
import { DT, EDGE, STATUE } from './limits.ts'
import { passesUnder, hurtBox, blowBox } from './boxes.ts'
import { applyContact } from './contact.ts'
import { crumbleStatue } from './props.ts'
import { catchShot, reads, shotKey } from './foresight.ts'

const LOST = new Set<FighterState>(['hit', 'float', 'wall', 'down', 'held'])

export function updateShots(match: Match): void {
  for (const s of match.shots) {
    s.t++
    s.x += s.dir * s.v * DT
    if (s.climb && s.y < s.climb[0]) s.y = Math.min(s.climb[0], s.y + s.climb[1])
    const f = match.f[s.side],
      o = match.f[1 - s.side],
      b = hurtBox(match, o, true),
      w = match.statues[o.side]
    if (s.ball) hoverBall(match, s, f, o)
    if (w && !s.gone && Math.abs(s.x - w.x) < s.r + STATUE.wide && s.y - s.r < STATUE.tall) {
      s.gone = true
      match.send('burst', { x: s.x, y: s.y, small: true, look: s.look })
      if (w.tough) {
        w.tough--
        match.send('chip', { side: w.side, x: s.x, y: s.y, dir: s.dir })
      } else crumbleStatue(match, w, 'shot')
    }
    if (
      b &&
      !s.gone &&
      !s.past &&
      (match.phase === 'fight' || match.phase === 'daze') &&
      s.x + s.r > b[0] &&
      s.x - s.r < b[2] &&
      s.y + s.r > b[1] &&
      s.y - s.r < b[3] &&
      !passesUnder(s, o)
    ) {
      if (match.phase === 'fight' && !(f.def?.super && s.source) && reads(o, shotKey(s), s.dir)) {
        s.gone = true
        catchShot(match, f, o, s, { level: 'mid', ...s })
      } else if (applyContact(match, { f, o, h: { level: 'mid', ...s }, x: s.x, y: Math.max(s.y, 0.15), shot: s }))
        s.gone = true
      else s.past = true
    }
    for (const e of match.shots)
      if (
        e.side !== s.side &&
        !e.gone &&
        !s.gone &&
        Math.abs(e.x - s.x) < e.r + s.r &&
        Math.abs(e.y - s.y) < e.r + s.r
      ) {
        const a = s.tough || 0,
          b = e.tough || 0,
          k = Math.min(a, b) || (a === b ? 0 : 1)
        s.gone = a <= b
        e.gone = b <= a
        s.tough = a - k
        e.tough = b - k
        const lost = s.gone ? s : e
        match.send('burst', { x: lost.x, y: lost.y, small: true, look: lost.look })
      }
    if (!s.gone && (s.t > s.life * 60 || Math.abs(s.x) > EDGE + 0.6)) {
      s.gone = true
      match.send('burst', { x: s.x, y: s.y, small: true, look: s.look })
    }
  }
  if (match.shots.some((s) => s.gone)) match.shots = match.shots.filter((s) => !s.gone)
}

function hoverBall(match: Match, s: LiveShot, f: Fighter, o: Fighter): void {
  if ((s.x - f.x) * s.dir < s.ahead! && f.face === s.dir && !LOST.has(f.state)) s.x = f.x + s.dir * s.ahead!
  const met = (a: Fighter) =>
    a.state === 'attack' &&
    a.def!.hits.some((h) => {
      if (a.f < h.from || a.f > h.to) return false
      const b = blowBox(a, h)
      return b[0] < s.x + s.r && b[2] > s.x - s.r && b[1] < s.y + s.r && b[3] > s.y - s.r
    })
  const why = LOST.has(f.state) ? 'lost' : met(o) ? 'struck' : ''
  if (why) {
    s.gone = true
    match.send('burst', { x: s.x, y: s.y, look: s.look, ball: true, why, dir: -s.dir })
    return
  }
  if (s.sent && f.face === s.dir && met(f)) {
    Object.assign(s, s.sent, { sent: null, climb: null })
    match.send('shot', {
      side: s.side,
      x: s.x,
      y: s.y,
      look: s.look,
      hot: s.hot,
      dir: s.dir,
      signature: !!s.signature,
      sent: true,
    })
  }
}
