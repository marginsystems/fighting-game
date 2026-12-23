// The rules of the fight at 60 steps a second. Same input, same fight, every time. Knows nothing about pictures or sound: it only tells what happened.
import { FIGHTERS, CINEMA } from './moves.js'

export const DT = 1 / 60, EDGE = 4.55, FAR = 5.1
export const IN = { L: 1, R: 2, U: 4, D: 8, A: 16, B: 32, C: 64, S: 128, T: 256, G: 512 }
const BUTTONS = [['T', IN.T], ['G', IN.G], ['S', IN.S], ['C', IN.C], ['B', IN.B], ['A', IN.A]]
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), sign = (x) => (x < 0 ? -1 : 1)
const SCALE = [1, 1, .92, .84, .76, .68, .6, .52, .46, .4, .36, .32]

export class Fighter {
  constructor(who, side) { this.who = who; this.side = side; this.d = FIGHTERS[who]; this.wins = 0; this.meter = 0; this.reset() }
  reset() {
    const s = this.side ? 1 : -1
    Object.assign(this, { x: s * 1.25, y: 0, vx: 0, vy: 0, face: -s, state: 'idle', f: 0, move: null, hp: this.d.hp, ghost: this.d.hp, stun: 0, combo: 0, taken: 0, dealt: 0, juggle: 0, scale: 0, hitDone: 0, landed: false, used: {}, buf: [], input: 0, last: 0, tapL: -99, tapR: -99, backAt: -99, armorLeft: 0, wallHit: false, airMoves: 0, hitDir: 1, level: 'mid', heavy: 0, invincible: 0, prevX: s * 1.25, prevY: 0, lock: false, kneel: 0, dead: false, bounced: false, kick: false })
  }
  get air() { return this.y > 0 || this.state === 'jump' || this.state === 'float' }
  get free() { return this.state === 'idle' || this.state === 'walk' || this.state === 'crouch' }
  get def() { return this.move ? this.d.moves[this.move] : null }
  go(state, extra) { this.state = state; this.f = 0; this.pf = 0; this.count = (this.count || 0) + 1; this.off = false; this.move = null; if (extra) Object.assign(this, extra); return this }
}

export class Match {
  constructor(a, b, events, { rounds = 2, time = 99, training = false, hp = [1, 1] } = {}) {
    this.f = [new Fighter(a, 0), new Fighter(b, 1)]; this.ev = events; this.need = rounds; this.limit = time; this.training = training; this.hpScale = hp
    this.round = 0; this.tick = 0; this.shots = []; this.cinema = null; this.stop = 0; this.phase = 'off'; this.p = 0; this.next = 1
  }
  send(name, data) { this.ev.send(name, data) }
  start(n = 1) {
    this.round = n; this.stop = 0; this.shots = []; this.cinema = null; this.phase = 'ready'; this.p = 0; this.time = this.limit * 60; this.blow = null
    this.f.forEach((f, i) => { f.reset(); f.hp = f.ghost = Math.round(f.d.hp * this.hpScale[i]); f.max = f.hp })
    this.send('round', { n, final: this.f[0].wins === this.need - 1 && this.f[1].wins === this.need - 1 })
  }
  fight() { this.phase = 'fight'; this.p = 0; for (const f of this.f) if (!f.free) f.go('idle'); this.send('fight', {}) }

  // one step of 1/60 s. a, b: bit fields of held buttons
  step(a, b) {
    this.tick++; this.p++
    const [p, q] = this.f; p.pf = p.f; q.pf = q.f; p.prevX = p.x; p.prevY = p.y; q.prevX = q.x; q.prevY = q.y
    for (const s of this.shots) s.prevX = s.x
    this.read(p, a, q); this.read(q, b, p)
    if (this.stop > 0) { this.stop--; return }
    if (this.cinema) return this.scene()
    if (this.phase === 'fight' && !this.training) { if (--this.time <= 0) this.timeUp() }
    this.act(p, q); this.act(q, p)
    this.move(p, q); this.move(q, p)
    this.push(p, q)
    this.flyShots()
    if (this.phase === 'fight') { this.strike(p, q); this.strike(q, p) }
    for (const f of this.f) { f.f++; if (f.invincible > 0) f.invincible--; if (f.ghost > f.hp && f.state !== 'hit' && f.state !== 'float') f.ghost = Math.max(f.hp, f.ghost - 7) }
    if (this.training) for (const f of this.f) if (f.free && f.f > 50 && f.hp < f.max) { f.hp = f.ghost = f.max; this.send('heal', { side: f.side }) }
  }

  read(f, input, o) {
    const press = input & ~f.input
    if (press & IN.L) { if (this.tick - f.tapL < 14) f.tap = -1, f.tapT = this.tick; f.tapL = this.tick }
    if (press & IN.R) { if (this.tick - f.tapR < 14) f.tap = 1, f.tapT = this.tick; f.tapR = this.tick }
    if (press & (f.face > 0 ? IN.L : IN.R)) f.backAt = this.tick
    if ((press & IN.A && input & IN.B) || (press & IN.B && input & IN.A)) f.buf.push(['G', this.tick, input])
    for (const [n, bit] of BUTTONS) if (press & bit) { f.buf.push([n, this.tick, input]); break }
    while (f.buf.length && this.tick - f.buf[0][1] > 9) f.buf.shift()
    f.input = input
  }
  holds(f, d) { return !!(f.input & (d === 'fwd' ? (f.face > 0 ? IN.R : IN.L) : d === 'back' ? (f.face > 0 ? IN.L : IN.R) : IN[d])) }
  // the newest wish in the buffer that is allowed right now
  wish(f, ok) {
    for (let i = f.buf.length - 1; i >= 0; i--) {
      const [n, , held] = f.buf[i], fwd = held & (f.face > 0 ? IN.R : IN.L), down = held & IN.D
      let m = n
      if (f.air) m = n === 'S' || n === 'T' || n === 'G' ? 'jS' : 'j' + n
      else if (n === 'S') m = down ? 'dS' : fwd ? 'fS' : 'S'
      else if (n === 'A' || n === 'B' || n === 'C') m = down ? 'd' + n : n
      if (n === 'T' && !f.air && f.meter < 3) m = down ? 'dS' : 'fS'
      if (ok(m, f.d.moves[m])) { f.buf.length = 0; return m }
    }
    return null
  }
  begin(f, m) {
    const d = f.d.moves[m]; f.go('attack'); f.move = m; f.f = 0; f.hitDone = 0; f.landed = false; f.armorLeft = d.armor ? 1 : 0; f.shotDone = false; f.quaked = false
    if (d.super) { f.meter = 0; this.send('super', { who: f.who, side: f.side, x: f.x, name: d.name }) }
    if (d.air) f.used[m] = 1
    this.send('swing', { who: f.who, side: f.side, move: m, x: f.x, y: f.y + 1, level: d.hits?.[0]?.kind, special: !!d.special })
  }

  act(f, o) {
    const live = this.phase === 'fight'
    switch (f.state) {
      case 'idle': case 'walk': case 'crouch': {
        if (sign(o.x - f.x) !== f.face && Math.abs(o.x - f.x) > .05) f.face = sign(o.x - f.x)
        f.vx = 0
        if (!live) { if (f.state !== 'idle') f.go('idle'); break }
        const m = this.wish(f, (n, d) => d && !d.air); if (m) { this.begin(f, m); break }
        if (f.tap && this.tick - f.tapT < 8) { const t = f.tap; f.tap = 0; f.go(t === f.face ? 'dash' : 'backdash'); this.send('dash', { side: f.side, x: f.x, dir: t }); break }
        if (f.input & IN.U) { f.go('squat'); f.jumpX = this.holds(f, 'fwd') ? 1 : this.holds(f, 'back') ? -1 : 0; break }
        if (f.input & IN.D) { if (f.state !== 'crouch') f.go('crouch'); break }
        const w = this.holds(f, 'fwd') ? 1 : this.holds(f, 'back') ? -1 : 0
        if (w) { if (f.state !== 'walk' || f.walkDir !== w) f.go('walk', { walkDir: w }); f.vx = f.face * w * (w > 0 ? f.d.walk : f.d.back) } else if (f.state !== 'idle') f.go('idle')
        break
      }
      case 'dash': {
        const t = f.f / f.d.dashF; f.vx = f.face * f.d.dash * (t < .2 ? .7 : t < .65 ? 1 : 1 - (t - .65) * 2)
        const m = f.f > 5 && this.wish(f, (n, d) => d && !d.air); if (m) { const v = f.vx; this.begin(f, m); f.carry = v * .55; break }
        if (f.f > 5 && f.input & IN.U) { f.go('squat'); f.jumpX = 1.25; break }
        if (f.f >= f.d.dashF) f.go('idle'); break
      }
      case 'backdash': { const t = f.f / f.d.backF; f.vx = -f.face * f.d.dash * .95 * Math.max(0, 1 - t * 1.3); if (f.f < 9) f.invincible = 1; if (f.f >= f.d.backF) f.go('idle'); break }
      case 'squat': f.vx = 0; if (f.f >= 4) { f.go('jump'); f.vy = f.d.jump; f.top = 0; f.vx = f.jumpX * f.d.drift * f.face; f.y = .01; f.used = {}; this.send('jump', { side: f.side, x: f.x }) } break
      case 'jump': { const m = live && this.wish(f, (n, d) => d && d.air && !f.used[n]); if (m) this.begin(f, m); break }
      case 'land': f.vx = 0; if (f.f >= f.lag) { f.go('idle'); f.lag = 0 } break
      case 'attack': this.attack(f, o, live); break
      case 'guard': f.vx *= .84; if (--f.stun <= 0) f.go(f.input & IN.D ? 'crouch' : 'idle'); break
      case 'hit': f.vx *= .86; if (--f.stun <= 0) { f.combo = 0; this.dropped(o); f.go('idle') } break
      case 'wall': f.vx = 0; f.vy = 0; if (f.f > 16) { f.go('float'); f.vy = f.vy0 = 2.2; f.top = f.y; f.vx = -f.hitDir * 1.1; f.off = true } break
      case 'down': f.vx *= .8; if (f.dead) break; if (f.f >= (f.kick ? 34 : 26)) { f.go('rise'); f.invincible = 30; f.combo = 0; this.dropped(o) } break
      case 'rise': f.vx = 0; f.invincible = 6; if (f.f >= 24) f.go('idle'); break
      case 'daze': f.vx = 0; break
    }
  }
  dropped(o) { if (o.dealt) this.send('combo', { side: o.side, hits: 0 }); o.dealt = 0; o.comboDamage = 0; o.scale = 0 }

  attack(f, o, live) {
    const d = f.def, t = f.f
    if (d.super && t === 1) { this.stop = 34; this.send('slow', { why: 'super', side: f.side }) }
    if (!d.air && !d.rise) f.vx = 0
    if (f.carry) { f.vx += f.carry; f.carry *= .86; if (Math.abs(f.carry) < .1) f.carry = 0 }
    if (d.step && t >= 2 && d.hits[0] && t <= d.hits[0].from) f.vx += f.face * d.step * 60 / (d.hits[0].from - 1)
    for (const [a, b, v] of d.drive || []) if (t >= a && t <= b && !(f.landed && !d.hits.at(-1).hold && f.hitDone >= d.hits.length)) f.vx = f.face * v
    if (d.rise && t === d.rise[0]) { f.vy = d.rise[1]; f.vx = f.face * d.rise[2]; f.y = Math.max(f.y, .01) }
    if (d.dive && t === d.dive[0]) { f.vx = f.face * d.dive[1]; f.vy = d.dive[2] } else if (d.dive && t < d.dive[0]) { f.vx *= .8; f.vy = Math.max(f.vy, 0) * .8 }
    if (d.shot && t === d.shot.at) { const s = d.shot; this.shots.push({ ...s, side: f.side, who: f.who, x: f.x + f.face * s.x, prevX: f.x + f.face * s.x, y: f.y + s.y, dir: f.face, t: 0, id: this.next++ }); this.send('shot', { side: f.side, x: f.x + f.face * s.x, y: f.y + s.y, look: s.look }) }
    if (d.quakeAt === t) this.send('slam', { x: f.x + f.face * .5, y: 0, power: 1, side: f.side })
    if (d.lash && t === d.lash[0]) this.send('charge', { side: f.side, x: f.x, look: 'lash', time: (d.lash[1] - d.lash[0]) / 60 })
    // a landed blow can flow into the next one
    if (live && f.landed && t > (d.hits[f.hitDone - 1]?.from ?? 99)) {
      const m = this.wish(f, (n, e) => { if (!e || n === f.move) return false; if (e.super) return true; if (d.super) return false; if (d.air) return e.air && (d.chain?.includes(n) || (n === 'jS' && !d.special)) && !f.used[n]; if (e.special || e.grab) return !d.special && !e.grab; return d.chain?.includes(n) })
      if (m) { this.begin(f, m); f.chained = true; return }
      if (f.move === 'dC' && f.landed === 'hit' && f.input & IN.U) { f.go('squat'); f.f = 1; f.jumpX = 1.35; return }          // chase them into the air
    }
    if (d.grab && t >= d.at[0] && t <= d.at[1] && live && !f.hitDone) this.grab(f, o, d)
    if (d.air && !d.rise) { if (t >= d.total && !d.dive && !d.quake) f.go('jump', { f: 40 }) }
    else if (t >= d.total && f.y <= 0) f.go(f.input & IN.D ? 'crouch' : 'idle')
  }

  grab(f, o, d) {
    if (o.air || o.invincible || Math.abs(o.x - f.x) > f.d.throwReach || !(o.free || o.state === 'attack' || o.state === 'dash' || o.state === 'guard') || (o.state === 'guard' && o.f < 4)) return
    if (o.def?.super || o.def?.invulnerable && o.f <= o.def.invulnerable[1]) return
    f.hitDone = 1
    if (o.buf.some((b) => b[0] === 'G')) { o.buf.length = 0; for (const [q, s] of [[f, -1], [o, -1]]) { q.go('guard'); q.stun = 16; q.vx = q.face * s * 4.5 } this.send('parry', { x: (f.x + o.x) / 2, y: 1.2, tech: true }); this.stop = 10; return }
    this.play(d.cinema, f, o, d.dmg); this.send('throw', { side: f.side, x: o.x, y: 1.1 })
  }
  play(id, f, o, dmg) {
    const c = CINEMA[id]; o.go('held'); f.state = 'cinema'; f.move = null; f.f = 0; o.y = 0; f.y = 0; f.vx = f.vy = o.vx = o.vy = 0; o.face = -f.face
    this.cinema = { id, t: 0, len: c.len, by: f.side, dmg, x: f.x, face: f.face, gap: Math.abs(o.x - f.x), k: 0, scale: SCALE[Math.min(11, f.dealt)] }
    this.send('cinema', { id, side: f.side, x: f.x, face: f.face, len: c.len })
  }
  scene() {
    const s = this.cinema, c = CINEMA[s.id], f = this.f[s.by], o = this.f[1 - s.by]; s.t++
    while (s.k < c.hits.length && s.t >= c.hits[s.k][0]) {
      const [, share] = c.hits[s.k++], dmg = Math.round(s.dmg * share * Math.max(.5, s.scale)), last = s.k === c.hits.length
      this.hurt(f, o, dmg, { kind: last ? 'crush' : 'solid', noKill: !last }); this.send('hit', { x: s.x + s.face * 1, y: 1.1, dmg, side: o.side, by: f.side, kind: last ? 'crush' : 'solid', scene: s.id, n: s.k - 1, last, combo: f.dealt })
    }
    if (s.t < s.len) return
    const e = c.end; this.cinema = null
    const need = s.x + s.face * e.gap, over = Math.max(0, Math.abs(need) - EDGE) * sign(need); f.x = clamp(s.x - over, -EDGE, EDGE); o.x = clamp(need, -EDGE, EDGE); f.prevX = f.x; o.prevX = o.x
    f.go('land'); f.lag = 6; o.go('float'); o.y = e.y; o.prevY = o.y; o.vx = f.face * e.fall[0]; o.vy = o.vy0 = e.fall[1]; o.top = o.y; o.hitDir = f.face; o.juggle = 9; o.kick = true; o.dead = o.hp <= 0
    this.send('cinemaEnd', { id: s.id, side: f.side }); if (o.dead) this.ko(f, o, {})
  }

  move(f, o) {
    const g = f.d.gravity
    if (f.state === 'cinema' || f.state === 'held' || f.state === 'wall') return
    if (f.y > 0 || f.vy > 0) {
      const dive = f.def?.dive && f.f >= f.def.dive[0]
      if (!dive) f.vy -= g * DT * (f.state === 'float' ? .92 + Math.min(.5, f.juggle * .05) : 1)
      f.y += f.vy * DT; if (f.y > f.top) f.top = f.y
      if (f.y <= 0) this.touch(f, o)
    }
    f.x += f.vx * DT
    const lim = EDGE
    if (Math.abs(f.x) > lim) {
      const s = sign(f.x); f.x = s * lim
      if (f.wallable && (f.state === 'float' || f.state === 'hit') && Math.abs(f.vx) > 2.2) {
        f.wallable = false; f.vx = 0; f.state = 'wall'; f.f = 0; f.stun = 0; this.stop = 9; f.y = Math.max(f.y, .25); this.send('wall', { x: s * (lim + f.d.wide), y: f.y + 1, side: f.side, dir: s })
      }
    }
  }
  touch(f, o) {
    f.y = 0; const v = -f.vy; f.vy = 0
    if (f.state === 'float') {
      if (v > 7.5 && !f.bounced && !f.dead) { f.bounced = true; f.vy = f.vy0 = v * .36; f.y = f.top = .01; f.vx *= .6; this.send('slam', { x: f.x, y: 0, power: 1, side: f.side }); return }
      f.go('down', { kick: f.kick, dead: f.dead }); f.bounced = false; f.vx *= .5; this.send('land', { side: f.side, x: f.x, heavy: true, fall: true }); return
    }
    if (f.state === 'attack') {
      const d = f.def; this.send('land', { side: f.side, x: f.x, heavy: !!d.quake }); if (d.quake) this.send('slam', { x: f.x + f.face * .2, y: 0, power: 1.1, side: f.side })
      const lag = d.rise ? 16 : d.quake ? 18 : d.special ? 11 : 5; f.vx = 0; f.go('land'); f.lag = lag; f.hard = !!(d.quake || d.rise); return
    }
    f.vx = 0; f.go('land'); f.lag = 3; f.hard = false; this.send('land', { side: f.side, x: f.x })
  }
  push(p, q) {
    if (this.cinema) return
    const solid = (f) => f.state !== 'down' && f.state !== 'rise' && !f.dead
    if (solid(p) && solid(q)) {
      const need = p.d.wide + q.d.wide, d = q.x - p.x, high = Math.min(p.y + (p.air ? p.d.tall * .85 : p.d.tall), q.y + (q.air ? q.d.tall * .85 : q.d.tall)) - Math.max(p.y + (p.air ? .35 : 0), q.y + (q.air ? .35 : 0))
      if (Math.abs(d) < need && high > .2) {
        const s = d === 0 ? (p.side ? -1 : 1) : sign(d), over = need - Math.abs(d), w = p.d.weight / (p.d.weight + q.d.weight), k = Math.min(over, .12)
        p.x -= s * k * (1 - w); q.x += s * k * w
        for (const [a, b] of [[p, q], [q, p]]) if (Math.abs(a.x) > EDGE) { const e = Math.abs(a.x) - EDGE, t = sign(a.x); a.x -= t * e; b.x -= t * e }
      }
    }
    const gap = Math.abs(p.x - q.x); if (gap > FAR) { const s = sign(q.x - p.x), e = (gap - FAR) / 2; p.x += s * e; q.x -= s * e }
  }

  hurtBox(f) {
    const w = f.d.wide, t = f.d.tall
    if (f.state === 'down' || f.state === 'rise' || f.state === 'held' || f.state === 'cinema' || f.dead) return null
    if (f.state === 'float' || f.state === 'wall') return [f.x - w * 1.5, f.y + .05, f.x + w * 1.5, f.y + t * .82]
    if (f.y > 0) return [f.x - w * 1.15, f.y + t * .20, f.x + w * 1.15, f.y + t]
    const low = f.state === 'crouch' || (f.def?.low && !(f.def.leap && f.f > f.def.hits[0].from)) || (f.state === 'guard' && f.crouched) || (f.state === 'hit' && f.crouched)
    return [f.x - w * 1.1, 0, f.x + w * 1.2, low ? f.d.low : t]
  }
  strike(f, o) {
    if (f.state !== 'attack' || f.dead || this.cinema) return      // when both land on the same frame, the first blow decides
    const d = f.def, h = d.hits[f.hitDone]; if (!h) return
    if (f.f > h.to) { f.hitDone++; return this.strike(f, o) }
    if (f.f < h.from) return
    const b = this.hurtBox(o); if (!b) return
    const x0 = f.x + f.face * h.box[0], x1 = f.x + f.face * h.box[2], a = [Math.min(x0, x1), f.y + h.box[1], Math.max(x0, x1), f.y + h.box[3]]
    if (a[2] < b[0] || a[0] > b[2] || a[3] < b[1] || a[1] > b[3]) return
    if (h.level === 'high' && b[3] < f.y + h.box[1] + .05) return
    const x = clamp(f.x + f.face * (h.box[2] - .12), b[0] + .02, b[2] - .02), y = clamp((Math.max(a[1], b[1]) + Math.min(a[3], b[3])) / 2, b[1], b[3])
    f.hitDone++; this.contact(f, o, h, x, y)
  }
  contact(f, o, h, x, y, shot) {
    if (o.invincible > 0 || (o.def?.invulnerable && o.f >= o.def.invulnerable[0] && o.f <= o.def.invulnerable[1])) { this.send('miss', { x, y, side: o.side }); return false }
    const from = shot ? shot.dir : f.face, facing = o.face === -from || Math.abs(o.x - f.x) < .1
    // block: hold away. Just in time: parry.
    const canBlock = (o.free || o.state === 'guard') && !o.air && facing && this.holds(o, 'back') && this.phase === 'fight'
    const low = !!(o.input & IN.D), right = h.level === 'low' ? low : h.level === 'over' ? !low : true
    if (canBlock && right) {
      const parry = this.tick - o.backAt <= 6 && o.state !== 'guard'
      o.crouched = low
      if (parry) {
        o.go('guard'); o.stun = 8; o.crouched = low; o.meter = Math.min(3, o.meter + .34); this.stop = 15; if (!shot) { f.vx = -from * 2.4; f.f = Math.max(f.f, h.to); f.stall = 12; f.landed = false }
        this.send('parry', { x, y, side: o.side }); return 'parry'
      }
      o.go('guard'); o.stun = h.guard; o.crouched = low; o.vx = from * h.push * .8; if (!shot && Math.abs(o.x) > EDGE - .1) f.carry = -from * h.push * .7
      o.meter = Math.min(3, o.meter + .05); f.meter = Math.min(3, f.meter + .05); if (!shot) f.landed = 'block'; this.stop = Math.round(h.stop * .7)
      this.send('block', { x, y, side: o.side, by: f.side, kind: h.kind, dir: from }); return 'block'
    }
    // armour shrugs one blow off
    if (o.def?.armor && o.f >= o.def.armor[0] && o.f <= o.def.armor[1] && o.armorLeft > 0 && !h.cinema && this.phase === 'fight') {
      o.armorLeft--; this.hurt(f, o, Math.round(h.dmg * .5), { noKill: true }); this.stop = h.stop; if (!shot) f.landed = 'hit'
      this.send('hit', { x, y, dmg: h.dmg * .5, side: o.side, by: f.side, kind: h.kind, armor: true, dir: from, combo: 0 }); return 'armor'
    }
    const counter = o.state === 'attack' && o.f < (o.def.hits[0]?.from ?? 0) + 2, n = f.dealt
    if (h.cinema && !o.air && o.state !== 'float') { f.landed = 'hit'; f.dealt++; this.stop = h.stop; this.play(h.cinema, f, o, h.dmg); this.send('hit', { x, y, dmg: 0, side: o.side, by: f.side, kind: 'heavy', dir: from, combo: f.dealt, opener: true }); return 'hit' }
    const dmg = Math.round(h.dmg * SCALE[Math.min(11, n)] * (counter ? 1.2 : 1)); f.dealt = n + 1; if (!shot) f.landed = 'hit'
    const wasAir = o.y > 0 || o.state === 'float' || o.state === 'wall', dead = o.hp - dmg <= 0
    o.hitDir = from; o.level = y - o.y > o.d.tall * .72 ? 'high' : y - o.y < o.d.tall * .34 ? 'low' : 'mid'; o.heavy = h.dmg >= 90 || h.kind === 'heavy' || h.kind === 'crush' ? 2 : h.dmg >= 50 ? 1 : 0; o.crouched = o.state === 'crouch' || !!o.def?.low || (o.state === 'hit' && o.crouched); o.spun = !!h.spin; o.kick = false
    const heavyW = 1 / Math.sqrt(o.d.weight), air = h.launch || (wasAir ? [1.35, 3.6] : h.trip) || (dead ? [2.6, 4.4] : null)
    if (h.slam) { o.go('float', { hitDir: from }); o.vx = from * h.slam[0]; if (wasAir) { o.vy = h.slam[1] } else { o.vy = 3.4; o.kick = true } o.juggle++ }
    else if (air) { o.go('float', { hitDir: from }); const k = Math.max(.55, 1 - o.juggle * .055); o.vx = from * air[0] * heavyW; o.vy = air[1] * heavyW * k; o.y = Math.max(o.y, .02); o.juggle++ }
    else { o.go('hit'); o.stun = o.stunAll = h.stun + (counter ? 6 : 0); o.vx = from * h.push * heavyW; o.juggle = 0 }
    o.vy0 = Math.max(.5, o.vy); o.top = o.y; o.wallable = !!h.wall || (wasAir && h.kind === 'heavy'); o.bounced = !!(o.bounced && wasAir)
    if (!wasAir && !air && !h.slam && !shot && Math.abs(o.x) > EDGE - .15) f.carry = -from * h.push * .7
    if (h.hop && !shot && f.y > 0) { f.vy = h.hop; if (f.def?.dive) { f.go('jump', { f: 10 }); f.vx = -f.face * 1.4; f.used.jS = 1 } else f.vx *= .5 }
    f.meter = Math.min(3, f.meter + dmg / 520); o.meter = Math.min(3, o.meter + dmg / 900)
    this.stop = Math.round(h.stop * (counter ? 1.35 : 1)); this.hurt(f, o, dmg, h)
    this.send('hit', { x, y, dmg, side: o.side, by: f.side, kind: h.kind, dir: from, combo: f.dealt, counter, level: o.level, launch: !!h.launch, slam: !!h.slam, air: wasAir, dead: o.hp <= 0, move: shot ? 'shot' : f.move })
    if (counter && o.heavy > 1 && o.hp > 0) this.send('slow', { why: 'counter' })
    if (o.hp <= 0) { o.dead = true; if (o.state === 'hit') { o.go('float', { hitDir: from }); o.vx = from * 2.6; o.vy = o.vy0 = 4.2; o.y = o.top = .02 } this.ko(f, o, { x, y, dir: from }) }
    return 'hit'
  }
  hurt(f, o, dmg, h) {
    if (this.phase !== 'fight' && !this.cinema) return
    f.comboDamage = (f.comboDamage || 0) + dmg; o.hp = Math.max(h.noKill || this.training ? 1 : 0, o.hp - dmg)
    if (f.dealt > 1 || this.cinema) this.send('combo', { side: f.side, hits: Math.max(f.dealt, 1) + (this.cinema ? this.cinema.k : 0), dmg: f.comboDamage })
  }

  flyShots() {
    for (const s of this.shots) {
      s.t++; s.x += s.dir * s.v * DT; const f = this.f[s.side], o = this.f[1 - s.side], b = this.hurtBox(o)
      if (b && this.phase === 'fight' && !s.gone && s.x + s.r > b[0] && s.x - s.r < b[2] && s.y + s.r > b[1] && s.y - s.r < b[3]) { const r = this.contact(f, o, { level: 'mid', ...s }, s.x, Math.max(s.y, .15), s); if (r) s.gone = true }
      for (const e of this.shots) if (e.side !== s.side && !e.gone && !s.gone && Math.abs(e.x - s.x) < e.r + s.r && Math.abs(e.y - s.y) < e.r + s.r) { e.gone = s.gone = true; this.send('burst', { x: s.x, y: s.y, small: true }) }
      if (s.t > s.life * 60 || Math.abs(s.x) > EDGE + .6) { s.gone = true; this.send('burst', { x: s.x, y: s.y, small: true, look: s.look }) }
    }
    this.shots = this.shots.filter((s) => !s.gone)
  }

  ko(f, o, at) {
    if (this.phase !== 'fight') return
    this.phase = 'ending'; this.p = 0; f.wins++; this.winner = f.side; o.dead = true
    this.match = f.wins >= this.need
    this.send('slow', { why: 'ko' }); this.send('ko', { side: o.side, by: f.side, x: at.x ?? o.x, y: at.y ?? 1, match: this.match })
  }
  timeUp() {
    const [p, q] = this.f; if (p.hp / p.max === q.hp / q.max) { this.time = 600; this.send('extra', {}); return }
    const w = p.hp / p.max > q.hp / q.max ? p : q; w.wins++; this.winner = w.side; this.phase = 'ending'; this.p = 0; this.match = w.wins >= this.need; this.late = true; this.send('timeup', { by: w.side, match: this.match })
  }
  // the beaten one stands up once more, swaying, for the finisher
  daze(x0, x1) { const w = this.f[this.winner], o = this.f[1 - this.winner]; this.phase = 'daze'; this.p = 0; o.dead = false; o.go('daze'); o.y = 0; o.vx = o.vy = 0; w.go('idle'); w.y = 0; if (x0 != null) { w.x = w.prevX = x0; o.x = o.prevX = x1 } w.face = sign(o.x - w.x); o.face = -w.face; this.shots = [] }
}
