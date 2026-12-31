// A blow reaches its mark. While the limb is on its way, the pose it will have at contact is known, and with it the space that will be left to the other body.
// The one who strikes glides over that space during the wind-up: nothing jumps at contact and no fist stops in the air. Only looks, the rules have already decided who is hit.
import { BACK, Balls, gap, nearest, press, room, split } from './apart.js'
import { clamp, qmul, rot, RAD } from '../../math.js'
import { EDGE, DT } from '../../sim/match.js'

const LEAD = 12, FAR = .9, FAST = .085, HIGH = .35, SOFT = .05          // steps before contact in which the way is made, the longest way in metres, the longest way in one step, both once more for up and down in the air

// the bones that strike with blow n of a clip. each: a list of its own for every blow, for a move that kicks with one leg while it stands on the other
export const limbs = (c, n) => c?.each?.[n] || c?.strikes || []
// the same for any fighter: one with a rig of its own names them itself (ranger/fighter.js)
export const blows = (h, f, n) => (h.strikes ? h.strikes(f) : h.clip === f.move ? limbs(h.anim.clips[h.clip], n) : [])
// how many balls of the other body count for this blow: all, or only head and trunk when it goes past the arms
export const behind = (h, f, o, balls) => (h.through?.(f, o) ? balls.core : balls.list.length)

// The room for a blow that comes from too close is made on the way to the contact, not in its picture. Most of it by the one who strikes: they are in motion anyway.
// One whose arm bends to its mark (raise, ranger/blow.js) only needs what the arm cannot give (meet, ranger/mageRig.js), and a run of kicks would push away the one it wants to reach next
const ROOM = .22, STEP = .045, FLESH = .04          // metres: all of it, in one step, and how deep a blow may go
function make(apart, i, face, deep, n, df, places) {
  if (deep <= 0) return; const go = Math.min(Math.min(deep, ROOM) * Math.min(1, df / n), STEP * df), dir = i ? -face : face, give = split(i ? [.35, .65] : [.65, .35], places, dir, EDGE + .1)
  apart.ahead.fill(true); apart.off[0] -= dir * go * give[0]; apart.off[1] += dir * go * give[1]
}

export class Aim {
  // cast: both fighters with anim (player.js) and balls (apart.js)
  constructor(cast) { this.cast = cast; this.known = new Map(cast.map((h) => [h, new Map()])); this.clear() }          // by fighter, not by side: the two change places
  clear() { this.at = [null, null] }

  // the striking body at rule time t of a clip, seen from the place where the rules have it. Read once
  ghost(i, id, t) {
    const key = id + ':' + t, known = this.known.get(this.cast[i]); if (known.has(key)) return known.get(key)
    const M = this.cast[i].anim, c = M.clips[id], q = new Float32Array(M.n * 4), hip = [0, 0, 0], P = [], R = []; M.read(c, M.picture(c, t), q, hip); hip[2] += M.lane || 0; if (c.how === 'air') hip[1] = M.tall * .985 + (c.lift || 0) + (c.rise ? c.rise(clamp(t, 0, c.end)) : 0)
    for (let b = 0; b < M.n; b++) {
      const up = M.bones[b].up, k = b * 4, l = [q[k], q[k + 1], q[k + 2], q[k + 3]], h = -(c.tilt || 0) * RAD / 2
      if (up < 0) { P[b] = hip; R[b] = h ? qmul([0, 0, Math.sin(h), Math.cos(h)], l) : l } else { R[b] = qmul(R[up], l); const v = rot(R[up], M.t[b]); P[b] = [P[up][0] + v[0], P[up][1] + v[1], P[up][2] + v[2]] }
    }
    const g = new Balls({ index: M.index, P }); known.set(key, g); return g
  }

  // the next steps of f as the rules will move them (match.js: attack, move): place, height and the count of the move in each
  path(f) {
    const d = f.state === 'attack' ? f.def : null, first = d?.hits[0], out = []; let { x, y, vx, vy, carry = 0 } = f, was = f.seen ?? 0, t = f.f
    for (let k = 0; k < LEAD; k++) {
      if (d) {
        const old = was, at = (e) => old < e && t >= e; was = t; if (!d.air && !d.rise) vx = 0; vx += carry; carry *= .86
        if (d.step && first && t >= 2 && t <= first.from) vx += f.face * d.step * 60 / (first.from - 1); for (const [a, b, v] of d.drive || []) if (t >= a && t <= b) vx = f.face * v
        if (d.rise && at(d.rise[0])) { vy = d.rise[1]; vx = f.face * d.rise[2]; y = Math.max(y, .01) }
        if (d.dive) { if (at(d.dive[0])) { vx = f.face * d.dive[1]; vy = d.dive[2] } else if (t < d.dive[0]) { vx *= .8; vy = Math.max(vy, 0) * .8 } }
      }
      if (y > 0 || vy > 0) { if (!(d?.dive && t >= d.dive[0])) vy -= f.d.gravity * DT * (f.state === 'float' ? .92 + Math.min(.6, f.juggle * .06) : 1); y += vy * DT; if (y <= 0) y = vy = vx = 0 }
      x = clamp(x + vx * DT, -EDGE, EDGE); out.push([x, y, t]); t++
    }
    return out
  }

  // apart: how far both already stand beside the place of the rules (apart.js), df: steps since the last picture. Returns nothing, moves apart.reach
  update(m, apart, df) {
    apart.going.fill(false); apart.ahead.fill(false)
    for (let i = 0; i < 2; i++) {
      const f = m.f[i], o = m.f[1 - i], h = this.cast[i], e = this.cast[1 - i], b = f.state === 'attack' && f.def.hits[f.hitDone]; this.at[i] = null; if ((!h.strikes && h.clip !== f.move) || f.state !== 'attack' || (f.hitDone && f.f > (f.def.hits[f.hitDone - 1]?.to ?? 0) + 5)) h.anim.stoop?.(0); if (!b || f.def.quakeAt || b.from - f.f > LEAD || !blows(h, f, f.hitDone).length || (o.x - f.x) * f.face <= 0) continue
      // the first step on which the rules will let them meet. Out of reach for one blow of a run, the next one may get there
      const mine = this.path(f), his = this.path(o), was = [f.x, f.y, o.x, o.y]; let n = 0, blow = f.hitDone
      for (let k = 0; k < LEAD && !n; k++) { const t = mine[k][2], b = f.def.hits.find((h, j) => j >= f.hitDone && t <= h.to); if (!b) break; blow = f.def.hits.indexOf(b); if (t < b.from) continue; [f.x, f.y] = mine[k]; [o.x, o.y] = his[k]; const box = m.hurtBox(o), a = m.blowBox(f, b); if (box && a[2] >= box[0] && a[0] <= box[2] && a[3] >= box[1] && a[1] <= box[3] && !(b.level === 'high' && box[3] < f.y + b.box[1] + .05)) n = k + 1 }
      [f.x, f.y, o.x, o.y] = was; if (!n) { if (!f.hitDone) h.anim.stoop?.(0); continue }          // out of reach after all: nobody stays bent over
      const strikes = blows(h, f, blow), parts = behind(h, f, o, e.balls), [ax, ay, t] = mine[n - 1], [bx, by] = his[n - 1], side = (k) => apart.off[k] + apart.reach[k], up = (g, y) => { if (y) for (let k = 1; k < g.xyz.length; k += 4) g.xyz[k] += y }
      const g = (h.ghost ? h.ghost(f) : this.ghost(i, h.clip, t)).put(ax + side(i), h.face); up(g, apart.high(i, ay)); e.balls.put(bx + side(1 - i), e.face); up(e.balls, apart.high(1 - i, by) - apart.high(1 - i, o.y))
      h.raise?.(g, e.balls, f)
      let { gap: left, at } = gap(g, e.balls, f.face, strikes, .75, parts)
      // in the air nobody stands on a floor: the limb and the body meet on the shortest way, also up and down. Most of it is done by the one who is hit
      const flies = by > .02, jumps = ay > .02; if (flies || (jumps && !(left < FAR))) {
        const way = nearest(g, e.balls, f.face, strikes); if (!way || Math.abs(way[0]) > FAR) continue
        const k = Math.min(1, df / n), shift = (s, v) => { const l = clamp(clamp(v, -HIGH - apart.lift[s], HIGH - apart.lift[s]) * k, -SOFT * df, SOFT * df); apart.lift[s] += l; apart.going[s] = true; return l }
        h.anim.stoop?.(0); if (flies) shift(1 - i, way[1] * (jumps ? -.75 : -1)); if (jumps) shift(i, way[1] * (flies ? .25 : 1)); this.at[i] = way[2]; apart.going[i] = true; apart.reach[i] += clamp(Math.min(way[0], Math.max(0, room(g, e.balls, f.face, strikes))) * k, -FAST * df, FAST * df) * f.face; continue
      }
      if (!(left < FAR)) {          if (!h.anim.stoop) continue          // it would pass over the head of somebody who crouches: the striker goes down with the blow, just as far as it takes
        const A = g.xyz, B = e.balls.xyz; let tip = -1, top = 0; for (let k = 0; k < A.length; k += 4) if (strikes.includes(g.list[k / 4][4]) && (tip < 0 || (A[k] - A[tip]) * f.face > 0)) tip = k; for (let k = 0; k < B.length; k += 4) top = Math.max(top, B[k + 1] + B[k + 3])
        if (A[tip + 1] < .5) continue          // a slam on the floor: the shock does the rest
        const deep = clamp(A[tip + 1] - top + .13, 0, .38); h.anim.stoop(deep, strikes, n); for (let k = 0; k < A.length; k += 4) if (strikes.includes(g.list[k / 4][4])) A[k + 1] -= deep
        const again = gap(g, e.balls, f.face, strikes, .3, parts); left = again.gap; at = again.at; if (!(left < FAR)) continue
      }
      // so close that the limb would end inside the other body: both get moved apart until it is out (apart.js), and that is where the spark belongs
      if (left < -.01) { const push = (g, v) => { for (let k = 0; k < g.xyz.length; k += 4) g.xyz[k] += v }, give = split(o.state === 'attack' ? [.5, .5] : i ? [.65, .35] : [.35, .65], [0, 1].map((k) => (k === i ? ax : bx) + side(k)), i ? -f.face : f.face, EDGE + .1); let deep = 0; for (let k = 0; k < 12; k++) { const most = press(g, e.balls, f.face); if (most < .01) break; deep += most; push(g, -f.face * most * give[i]); push(e.balls, f.face * most * give[1 - i]) } at = gap(g, e.balls, f.face, strikes, .75, parts).at || at; if (!h.raise && f.def.hits.length === 1) make(apart, i, f.face, Math.min(deep, -left - FLESH), n, df, [0, 1].map((k) => (k === i ? ax : bx) + side(k))) }
      this.at[i] = at; apart.going[i] = true; const gone = apart.reach[i] * f.face, all = Math.min(left, Math.max(0, room(g, e.balls, f.face, strikes, parts)))          // the limb goes only as far as the rest of the body has room, or both would push each other through the hall
      const close = h.body?.meet?.(f, e.balls, f.face, { x: ax + side(i) + f.face * (all > .004 ? all : left < -.01 && gone > 0 ? -Math.min(-left, gone) : 0), n, guarded: !h.through(f, o) })          // an arm that aims (ranger/mageRig.js) learns now where the other one will be. It can bend, but not to nothing
      if (close > 0) make(apart, i, f.face, close, n, df, [0, 1].map((k) => (k === i ? ax : bx) + side(k)))
      if (all > .004) apart.reach[i] += Math.min(all * Math.min(1, df / n), FAST * df) * f.face; else if (left < -.01 && gone > 0) apart.reach[i] -= Math.min(-left, gone, BACK * df) * f.face          // gone too far: back again before anybody is pushed
    }
  }
}
