// The braid: small weights on a string that hang from the head, follow every turn, and lie on neck, back and shoulders instead of going through them.
import { add, sub, mad, dot, len, unit, rot, qmul, qinv, qbetween, clamp } from '../../math.js'

// what it lies on: from bone, to bone, radius at both ends, moved by (in the axes of the first bone)
const BODY = [['chest', 'neck', .118, .062, [-.012, .02, 0]], ['spine', 'chest', .112, .118, [0, 0, 0]], ['root', 'spine', .128, .112, [-.01, 0, 0]], ['collarR', 'armR', .060, .066, [0, 0, 0]], ['collarL', 'armL', .060, .066, [0, 0, 0]], ['neck', 'head', .062, .070, [-.012, 0, 0]]]
const DRAG = 1.5, SHAPE = 1.6, THICK = .020, STEP = 1 / 120

export class Braid {
  // rest: the joints of the resting body (name, up, p, q), sims: their numbers in order from root to tip
  constructor(rest, sims, index) {
    this.index = index; this.n = sims.length; this.head = rest[sims[0]].up; const at = rest[this.head]
    const back = qinv(at.q), ends = sims.map((s, i) => (i + 1 < sims.length ? rest[sims[i + 1]].p : add(rest[s].p, sub(rest[s].p, rest[sims[i - 1]].p))))
    this.own = sims.map((s, i) => ({ p: rot(back, sub(rest[s].p, at.p)), q: qmul(back, rest[s].q), end: rot(back, sub(ends[i], at.p)), l: len(sub(ends[i], rest[s].p)) })); this.x = this.own.map(() => [0, 0, 0]); this.o = this.own.map(() => [0, 0, 0]); this.fresh = true; this.face = 1; this.left = 0
  }
  // P, Q: place and turn of all joints in this picture; writes those of the braid
  update(rig, facing, P, Q, first, dt) {
    const hp = P[this.head], hq = Q[this.head], want = this.own.map((b) => add(hp, rot(hq, b.end))), root = add(hp, rot(hq, this.own[0].p))
    // when she turns round, Animator.flip mirrors her pose in the same moment, so that the body stays where it is in the world. The braid must do the same
    if (facing !== this.face) { for (const l of [this.x, this.o]) for (const v of l) v[0] *= -1; this.face = facing }
    if (this.fresh || len(sub(this.x[0], want[0])) > 1.2) { this.fresh = false; want.forEach((w, i) => { this.x[i] = w.slice(); this.o[i] = w.slice() }) }
    const caps = BODY.map(([a, b, r, s, off]) => { const i = this.index.get(a), j = this.index.get(b), o = rot(rig.q[i], off); return { a: add(rig.p[i], o), ab: sub(rig.p[j], rig.p[i]), r, s } })
    this.left = Math.min(this.left + dt, .05)
    for (; this.left >= STEP; this.left -= STEP) {
      this.x.forEach((v, i) => {
        const o = this.o[i], f = Math.exp(-DRAG * STEP), k = 1 - Math.exp(-SHAPE * (1 - i / this.n * .7) * STEP); let d = sub(v, o).map((a) => a * f); const l = len(d), top = 13 * STEP; if (l > top) d = d.map((a) => a * top / l)
        for (let c = 0; c < 3; c++) { o[c] = v[c]; v[c] += d[c] + (want[i][c] - v[c]) * k } v[1] -= 9.8 * STEP * STEP
      })
      for (let k = 0; k < 3; k++) { let up = root; this.x.forEach((v, i) => { this.push(v, caps); const d = sub(v, up), l = len(d) || 1, e = this.own[i].l / l; for (let c = 0; c < 3; c++) v[c] = up[c] + d[c] * e; up = v }) }
    }
    let up = root; this.x.forEach((v, i) => { const q = qmul(hq, this.own[i].q), was = rot(hq, unit(sub(this.own[i].end, this.own[i].p))); P[first + i] = up; Q[first + i] = qmul(qbetween(was, unit(sub(v, up))), q); up = add(up, unit(sub(v, up)).map((a) => a * this.own[i].l)) })
  }
  push(v, caps) {
    for (const c of caps) { const t = clamp(dot(sub(v, c.a), c.ab) / (dot(c.ab, c.ab) || 1)), m = mad(c.a, c.ab, t), d = sub(v, m), l = len(d) || 1, r = c.r + (c.s - c.r) * t + THICK; if (l < r) for (let k = 0; k < 3; k++) v[k] = m[k] + d[k] * r / l }
    if (v[1] < .02) v[1] = .02
  }
}
