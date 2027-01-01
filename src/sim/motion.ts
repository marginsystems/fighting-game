import type { Fighter } from './fighter.ts'
import type { Contact } from './contact.ts'
import type { Match } from './match.ts'
import type { Hit } from './types.ts'
import { clamp, sign } from './scalar.ts'
import { DT, EDGE, FAR, DEEP, LIES } from './limits.ts'
import { comesOut, away } from './fighter.ts'

export function moveFighter(match: Match, f: Fighter): void {
  if (f.state === 'cinema' || f.state === 'held' || f.state === 'wall') return
  if ((f.y > 0 || f.vy > 0) && f.state !== 'squat') {
    const dive = f.def?.dive && f.f >= f.def.dive[0]
    if (!dive) f.vy -= f.d.gravity * DT * (f.state === 'float' ? 0.92 + Math.min(0.6, f.juggle * 0.06) : 1)
    f.y += f.vy * DT
    if (f.y > f.top) f.top = f.y
    if (f.y <= 0) touchDown(match, f)
  }
  f.x += f.vx * DT
  if (Math.abs(f.x) <= EDGE) return
  const s = sign(f.x)
  f.x = s * EDGE
  if (f.wallable && !f.walled && (f.state === 'float' || f.state === 'hit') && Math.abs(f.vx) > 2.2) {
    f.wallable = false
    f.walled = true
    f.vx = 0
    f.state = 'wall'
    f.f = 0
    f.stun = 0
    f.y = Math.max(f.y, 0.25)
    match.stop = Math.max(match.stop, 9)
    match.send('wall', { x: s * (EDGE + f.d.wide), y: f.y + 1, side: f.side, dir: s })
  }
}

function touchDown(match: Match, f: Fighter): void {
  const v = -f.vy
  f.y = 0
  f.vy = 0
  if (f.stone) {
    f.vx = 0
    match.send('land', { side: f.side, x: f.x, heavy: true, fall: true })
    return
  }
  if (f.state === 'float') {
    const up = f.bounced || f.dead || f.beaten ? 0 : f.bounceV || (v > 7.5 ? v * 0.36 : 0)
    f.bounceV = 0
    if (up) {
      f.bounced = true
      f.vy = f.vy0 = up
      f.y = f.top = 0.01
      f.vx *= 0.6
      match.send('slam', { x: f.x, y: 0, power: 1, side: f.side })
      return
    }
    f.go('down', { kick: f.kick })
    f.vx *= 0.5
    match.send('land', { side: f.side, x: f.x, heavy: true, fall: true })
    return
  }
  if (f.state === 'attack') {
    const d = f.def!
    match.send('land', { side: f.side, x: f.x, heavy: !!d.quake })
    if (d.quake) match.send('slam', { x: f.x + f.face * 0.2, y: 0, power: d.hot ? 1.2 : 1.1, side: f.side })
    f.vx = 0
    f.go('land', { lag: d.lag ?? 5, hard: !!(d.quake || d.rise) })
    return
  }
  f.vx = 0
  f.go('land', { lag: 3, hard: false })
  match.send('land', { side: f.side, x: f.x })
}

export function reachOf(h: Hit, o: Fighter): number {
  const at = (typeof h.fit === 'object' ? h.fit[o.who] : h.fit) ?? h.box[2]
  return at ? at + (o.d.front ?? o.d.wide * 0.5) - DEEP : 0
}

function roomFor(f: Fighter, o: Fighter): number {
  const d = f.state === 'attack' && f.y <= 0 ? f.def : null,
    last = d?.hits.at(-1),
    h = d?.hits[f.hitDone] ?? (last && f.f <= last.to ? last : null)
  if (!h || f.f > h.to || f.face * (o.x - f.x) <= 0) return 0
  const k = f.hitDone ? 1 : clamp(f.f / h.from, 0, 1),
    base = f.d.wide + o.d.wide
  return Math.max(0, reachOf(h, o) - base) * k * k * (3 - 2 * k)
}

export function closeGap(match: Match, blow: Contact): void {
  if (!match.meets || blow.shot) return
  const { f, o, h } = blow,
    now = f.face * (o.x - f.x),
    want = now <= 0 ? 0 : reachOf(h, o),
    was = match.stop > 0 ? match.near : null
  if (!want) return
  match.near = { by: was && was.by !== f.side ? -1 : f.side, gap: Math.max(want, now - 0.2, was ? was.gap : 0) }
}

function keepInside(a: Fighter, b: Fighter): void {
  const over = Math.abs(a.x) - EDGE
  if (over <= 0) return
  const by = sign(a.x) * over
  a.x -= by
  b.x -= by
}

export function meetBodies(match: Match): void {
  const n = match.near
  if (!n) return
  const [p, q] = match.f,
    s = sign(q.x - p.x) || 1,
    e = clamp((n.gap - Math.abs(q.x - p.x)) * 0.5, -0.1, 0.14),
    w = n.by < 0 ? 0.5 : (n.by === 0) === e > 0 ? 1 : 0
  q.x += s * e * w
  p.x -= s * e * (1 - w)
  keepInside(p, q)
  keepInside(q, p)
  if (match.stop <= 0) match.near = null
}

export function pushApart(match: Match, p: Fighter, q: Fighter): void {
  if (match.cinema) return
  const solid = (f: Fighter) => f.state !== 'down' && f.state !== 'rise' && !f.dead && !away(f)
  if (solid(p) && solid(q)) {
    const top = (f: Fighter) => f.y + (f.air ? f.d.tall * 0.85 : f.d.tall),
      foot = (f: Fighter) => f.y + (f.air ? 0.35 : 0)
    const room = match.meets ? Math.max(roomFor(p, q), roomFor(q, p)) : 0,
      need = p.d.wide + q.d.wide + room,
      d = q.x - p.x,
      high = Math.min(top(p), top(q)) - Math.max(foot(p), foot(q))
    if (Math.abs(d) < need && high > 0.2) {
      const s = d === 0 ? p.face || 1 : sign(d),
        k = Math.min(need - Math.abs(d), room ? 0.2 : 0.12),
        w = p.d.weight / (p.d.weight + q.d.weight)
      p.x -= s * k * (1 - w)
      q.x += s * k * w
      keepInside(p, q)
      keepInside(q, p)
    }
  }
  stepOff(p, q)
  stepOff(q, p)
  const gap = Math.abs(p.x - q.x)
  if (gap > FAR && !away(p) && !away(q)) {
    const s = sign(q.x - p.x),
      e = (gap - FAR) / 2
    p.x += s * e
    q.x -= s * e
  }
}

export function vanish(match: Match): void {
  const past = (f: Fighter, k: 0 | 1) =>
    f.state === 'attack' && !!f.def!.gone && f.pf < f.def!.gone[k] && f.f >= f.def!.gone[k]
  const to = match.f.map((f, i) => {
    if (past(f, 0)) match.send('vanish', { side: f.side, x: f.x, dir: f.face, hot: f.def!.hot })
    if (!past(f, 1)) return null
    return comesOut(f, match.f[1 - i])
  })
  const was = match.f.map((f) => f.x)
  to.forEach((x, i) => {
    if (x !== null) match.f[i].x = match.f[i].prevX = x
  })
  to.forEach((x, i) => {
    if (x === null) return
    const f = match.f[i]
    f.face = sign(match.f[1 - i].x - x)
    match.send('appear', { side: i, x, from: was[i], dir: f.face, hot: f.def!.hot })
  })
}

function stepOff(a: Fighter, b: Fighter): void {
  if ((a.state !== 'down' && a.state !== 'rise') || b.state === 'down' || b.state === 'rise' || b.y > 0.5 || away(b))
    return
  const d = b.x - a.x,
    t = d === 0 ? -a.face : sign(d),
    need = (a.state === 'down' ? LIES : LIES - 0.3 * clamp((a.f - 14) / 14, 0, 1)) + b.d.wide * 0.5,
    lack = need - Math.abs(d)
  if (lack <= 0) return
  const come = Math.max(0, (b.prevX - b.x) * t)
  b.x += t * Math.min(lack, 0.03 + come)
  const out = Math.abs(b.x) - EDGE
  if (out > 0) {
    b.x -= sign(b.x) * out
    if (a.y <= 0) a.x = clamp(a.x - t * Math.min(out, 0.03), -EDGE, EDGE)
  }
}
