// Two bodies that really touch. Works on the solved bones of a rig, after the poses and before the bodies are drawn:
// put a hand on a throat, a foot on a chest, hang a body on a hook. All places are in scene space (see track.js).
import { add, sub, mad, mix3, dot, cross, len, unit, qmul, qinv, qaxis, nlerp, rot, clamp } from '../math.js'

// the shortest turn from one direction to another
export function qarc(a, b) { const u = unit(a), v = unit(b), d = clamp(dot(u, v), -1, 1); if (d > .99999) return [0, 0, 0, 1]; if (d < -.9999) { const s = Math.abs(u[1]) < .9 ? cross(u, [0, 1, 0]) : cross(u, [1, 0, 0]); return qaxis(...unit(s), Math.PI) } return qaxis(...unit(cross(u, v)), Math.acos(d)) }

export class Touch {
  // h: one of world.cast, x: where the scene starts in the world, face: which way it runs, m: 1 the attacker, -1 the other one
  constructor(h, x, face, m) {
    this.h = h; this.rig = h.anim.rig; this.ix = this.rig.ix; this.m = m; this.o = face * x; const b = this.rig.bones
    this.kids = b.map((_, i) => { const out = [i]; for (let j = i + 1; j < b.length; j++) if (out.includes(b[j].up)) out.push(j); return out }); for (let i = 0; i < b.length; i++) for (let j = 0; j < i; j++) if (this.kids[i].includes(b[j].up) && !this.kids[i].includes(j)) this.kids[i].push(j)
  }
  own(p) { return [this.m * (p[0] + this.o), p[1], p[2]] }
  out(p) { return [this.m * p[0] - this.o, p[1], p[2]] }
  way(d) { return [this.m * d[0], d[1], d[2]] }                                   // a direction, there and back
  at(bone, off) { const i = this.ix.get(bone); return this.out(off ? add(this.rig.p[i], rot(this.rig.q[i], off)) : this.rig.p[i]) }
  axis(bone, v) { return this.way(rot(this.rig.q[this.ix.get(bone)], v)) }

  // a bone and everything that hangs on it goes to a new place and turn (own space)
  carry(i, p, q) { const r = this.rig, p0 = r.p[i], d = qmul(q, qinv(r.q[i])); for (const k of this.kids[i]) { r.p[k] = add(p, rot(d, sub(r.p[k], p0))); r.q[k] = qmul(d, r.q[k]) } }
  shift(d) { const w = this.way(d), r = this.rig; for (let i = 0; i < r.p.length; i++) r.p[i] = add(r.p[i], w) }
  // the whole body turns round a place. axis and angle as seen in the scene
  swing(axis, a, pivot) { const q = qaxis(...unit(this.way(axis)), a * this.m), c = this.own(pivot), r = this.rig; for (let i = 0; i < r.p.length; i++) { r.p[i] = add(c, rot(q, sub(r.p[i], c))); r.q[i] = qmul(q, r.q[i]) } }
  // hang the body so that a place on a bone is exactly there. k: how much (0..1)
  hang(bone, to, off = [0, 0, 0], k = 1) { const d = sub(to, this.at(bone, off)); this.shift([d[0] * k, d[1] * k, d[2] * k]); return this }
  /* carried by two hands: the first place lies in the first hand, then the body turns about it until the second place points at the second hand.
     one, two: [bone, offset, place]. The turn stays in the plane of the picture unless `free` */
  span(one, two, k = 1, free = false) {
    if (k <= 0) return this; this.hang(one[0], one[2], one[1], k); const p = this.at(one[0], one[1]), a = sub(this.at(two[0], two[1]), p), b = sub(two[2], p)
    if (free) { const q = qarc(a, b), s = Math.min(1, Math.hypot(q[0], q[1], q[2])), w = 2 * Math.atan2(s, q[3]); if (s > 1e-5) this.swing([q[0] / s, q[1] / s, q[2] / s], w * k, p) }
    else { let w = Math.atan2(b[1], b[0]) - Math.atan2(a[1], a[0]); w = Math.atan2(Math.sin(w), Math.cos(w)); this.swing([0, 0, 1], w * k, p) } return this
  }
  bend(bone, axis, a) { const i = this.ix.get(bone); this.carry(i, this.rig.p[i], qmul(qaxis(...unit(this.way(axis)), a * this.m), this.rig.q[i])) }

  // two bones that reach for a place: arm or leg. The joint between keeps its side, unless `pole` says where it should point
  two(a, b, c, to, k, pole) {
    const r = this.rig, A = this.ix.get(a), B = this.ix.get(b), C = this.ix.get(c), s = r.p[A], now = r.p[C], l1 = len(sub(r.p[B], s)), l2 = len(sub(now, r.p[B])), goal = mix3(now, to, k)
    let d = sub(goal, s), l = len(d); const far = (l1 + l2) * .9985, lo = Math.abs(l1 - l2) + .02; const L = clamp(l, lo, far), u = unit(d)
    let p = pole ? this.way(pole) : sub(r.p[B], mix3(s, now, .5)); p = mad(p, u, -dot(p, u)); if (len(p) < 1e-4) p = cross(u, [0, 0, 1]); p = unit(p)
    const ca = clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1), sa = Math.sqrt(1 - ca * ca), el = add(s, add([u[0] * l1 * ca, u[1] * l1 * ca, u[2] * l1 * ca], [p[0] * l1 * sa, p[1] * l1 * sa, p[2] * l1 * sa])), wr = mad(s, u, L)
    const keep = r.q[C]; this.carry(A, s, qmul(qarc(sub(r.p[B], s), sub(el, s)), r.q[A])); this.carry(B, el, qmul(qarc(sub(r.p[C], r.p[B]), sub(wr, el)), r.q[B])); this.carry(C, wr, keep); return l - far
  }
  /* hand('R', place, { k, off, pole, turn }): the middle of the palm goes to a place. off: a place in the hand to use instead.
     dir: where the fingers point, palm: where the palm looks (scene directions). lean: how far the upper body may help (degrees) when the arm alone is too short */
  hand(s, to, { k = 1, off, pole, dir, palm, lean = 0 } = {}) {
    if (k <= 0) return this; const C = this.ix.get('hand' + s), size = len(this.rig.bones[this.ix.get('middle1' + s)].at)
    if (dir || palm) { const q = this.grip(s, dir, palm); this.rig.q[C] && this.carry(C, this.rig.p[C], nlerp(this.rig.q[C], q, k)) }
    const q = this.rig.q[C], o = rot(q, off || [.0, -size * .82, (s === 'R' ? -1 : 1) * .024]), wrist = sub(this.own(to), o); if (lean) { this.lean(s, wrist, k, lean); this.carry(C, this.rig.p[C], q) }
    this.miss = this.two('arm' + s, 'fore' + s, 'hand' + s, wrist, k, pole); return this
  }
  // the upper body goes after a place (of the wrist) that is further away than the arm is long
  lean(s, goal, k, most) {
    const r = this.rig, W = this.ix.get('waist'), A = this.ix.get('arm' + s), long = (len(r.bones[this.ix.get('fore' + s)].at) + len(r.bones[this.ix.get('hand' + s)].at)) * .985; let left = most / 57.3
    for (let i = 0; i < 4 && left > 0; i++) { const c = r.p[W], sh = r.p[A], d = sub(goal, sh), over = len(d) - long; if (over <= 0) break; const q = qarc(sub(sh, c), sub(mad(sh, unit(d), over * 1.1), c)), n = Math.min(1, Math.hypot(q[0], q[1], q[2])), w = Math.min(left, 2 * Math.atan2(n, q[3])); if (n < 1e-5) break; left -= w; this.carry(W, c, qmul(qaxis(q[0] / n, q[1] / n, q[2] / n, w * k), r.q[W])) }
  }
  // the turn of a hand whose fingers point along dir and whose palm looks along palm. The palm of the right hand looks along its own -z
  grip(s, dir, palm) {
    const C = this.ix.get('hand' + s), q = this.rig.q[C], d = unit(dir ? this.way(dir) : rot(q, [0, -1, 0])); let n = palm ? this.way(palm) : rot(q, [0, 0, s === 'R' ? -1 : 1]); n = mad(n, d, -dot(n, d)); if (len(n) < 1e-3) return q
    n = unit(n); const now = qarc(rot(q, [0, -1, 0]), d), q1 = qmul(now, q), n1 = rot(q1, [0, 0, s === 'R' ? -1 : 1]), a = Math.atan2(dot(cross(n1, n), d), dot(n1, n)); return qmul(qaxis(...d, a), q1)
  }
  // the sole (or the ankle) goes to a place. dir: where the toes point
  foot(s, to, { k = 1, off = [.05, -.075, 0], pole, dir } = {}) {
    if (k <= 0) return this; const C = this.ix.get('foot' + s); if (dir) this.carry(C, this.rig.p[C], nlerp(this.rig.q[C], qmul(qarc(rot(this.rig.q[C], [1, 0, 0]), this.way(dir)), this.rig.q[C]), k))
    this.miss = this.two('thigh' + s, 'shin' + s, 'foot' + s, sub(this.own(to), rot(this.rig.q[C], off)), k, pole); return this
  }
  // the head turns to a place. At most `most` degrees from where the pose had it
  look(to, k = 1, most = 60) {
    const i = this.ix.get('head'), q = this.rig.q[i], a = rot(q, [1, 0, 0]), b = unit(sub(this.own(to), add(this.rig.p[i], rot(q, [.05, .08, 0])))), full = Math.acos(clamp(dot(unit(a), b), -1, 1)), w = full > 1e-4 ? Math.min(1, most * Math.PI / 180 / full) * k : 0
    if (w > 0) this.carry(i, this.rig.p[i], nlerp(q, qmul(qarc(a, b), q), w)); return this
  }
}
