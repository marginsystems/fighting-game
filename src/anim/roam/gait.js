// How somebody stands, walks, runs and dances while nobody fights. One pose for every body: turns away from the T pose, so each skeleton wears it with its own lengths (wear).
import { fitStand } from './stand.js'
import { BONES, FINGERS, STRIDES } from './strides.js'
import { clamp, qinv, qmul, qx, qz, rot } from '../../math.js'
import { jointOf } from '../mocap/joints.js'

const B = BONES.length, UP = 1 / 32767, AT = Object.fromEntries(BONES.map((b, i) => [b, i]))
const open = (s) => { const raw = atob(s.turns), u = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) u[i] = raw.charCodeAt(i); return { ...s, turns: new Int16Array(u.buffer) } }
const CLIP = Object.fromEntries(Object.entries(STRIDES).map(([k, s]) => [k, open(s)]))
// speeds in heights of the hips a second: up to CALM it is a walk, at FAST a full run. BEND keeps the steps of the speeds between them quick instead of long
const CALM = 1.25, FAST = 5.4, BEND = 1.7, PASS = .3          // PASS: the first step begins where one leg swings past the other
// Halfway between a walk and a run the legs swing further than either recording went. So much longer is a round then, for every tenth of running: measured at the foot that stands
const GRIP = [1, 1.02, 1.10, 1.13, 1.15, 1.155, 1.155, 1.147, 1.125, 1.11, 1.096], grip = (u) => { const i = Math.min(9, Math.floor(u * 10)), k = u * 10 - i; return GRIP[i] * (1 - k) + GRIP[i + 1] * k }
const soft = (now, to, rate, dt) => now + (to - now) * (1 - Math.exp(-rate * dt))

export class Gait {
  constructor(wardrobe) { this.stand = wardrobe.stand; this.q = new Float32Array(B * 4); this.hip = [0, 1, 0, 0]; this.phase = PASS; this.time = Math.random() * 9; this.go = 0; this.fast = 0; this.party = 0; this.beat = 0; this.lean = 0; this.bank = 0; this.was = 0 }
  // speed: metres a second, leg: height of the hips in metres, turn: radians a second to the left
  step(dt, speed, leg, { dance = false, turn = 0 } = {}) {
    if (!(dt > 0)) return this; const v = speed / leg, k = clamp((v - CALM) / (FAST - CALM)), run = k ** BEND
    if (this.go < .02 && v > .05) this.phase = PASS
    this.go = soft(this.go, clamp(v / .55), v > .05 ? 14 : 9, dt); this.fast = soft(this.fast, run, 10, dt); this.party = soft(this.party, dance && v < .05 ? 1 : 0, 8, dt); if (this.party < .01) this.beat = 0; else this.beat += dt
    const way = (CLIP.walk.way * (1 - this.fast) + CLIP.run.way * this.fast) * grip(this.fast); this.phase = (this.phase + v * dt / way) % 1; this.time += dt
    // the body leans into a start and out of a stop, and to the inner side of a turn
    this.lean = soft(this.lean, clamp((v - this.was) / dt * .012, -.14, .11), 9, dt); this.was = v; this.bank = soft(this.bank, clamp(turn * v * .012, -.13, .13), 9, dt); return this.mix()
  }
  mix() {
    const { q, hip } = this, on = this.go * (1 - this.party), parts = [[this.stand, this.time / this.stand.time, (1 - this.go) * (1 - this.party)], [CLIP.dance, this.beat / CLIP.dance.time, this.party], [CLIP.walk, this.phase, on * (1 - this.fast)], [CLIP.run, this.phase, on * this.fast]]
    q.fill(0); hip.fill(0)
    for (const [c, t, w] of parts) {
      if (w < 1e-3) continue; const f = (t % 1) * c.n, i = Math.floor(f) % c.n, j = (i + 1) % c.n, u = f - Math.floor(f); for (let k = 0; k < 4; k++) hip[k] += (c.hip[i * 4 + k] * (1 - u) + c.hip[j * 4 + k] * u) * w
      for (let b = 0; b < B; b++) {
        const a = (i * B + b) * 4, d = (j * B + b) * 4, o = b * 4, T = c.turns; let s = 0, m = 0; for (let k = 0; k < 4; k++) s += T[a + k] * T[d + k]; s = s < 0 ? -u : u
        const x = [0, 1, 2, 3].map((k) => (T[a + k] * (1 - u) + T[d + k] * s) * UP); for (let k = 0; k < 4; k++) m += x[k] * q[o + k]; for (let k = 0; k < 4; k++) q[o + k] += x[k] * (m < 0 ? -w : w)
      }
    }
    for (let o = 0; o < q.length; o += 4) { const l = 1 / (Math.hypot(q[o], q[o + 1], q[o + 2], q[o + 3]) || 1); for (let k = 0; k < 4; k++) q[o + k] *= l } return this
  }
  turn(bone) { const o = AT[bone] * 4; return [this.q[o], this.q[o + 1], this.q[o + 2], this.q[o + 3]] }
}

const TRUNK = new Set(['root', 'waist', 'spine', 'chest', 'neck', 'head', 'collarR', 'collarL', 'armR', 'armL', 'foreR', 'foreL', 'handR', 'handL'])
/* what a skeleton has to know to wear a gait. bones: [{ up, at }] with the parent and the place of every joint in the T pose, in metres. name(i): the name the game has for it, or nothing.
   home(i): turn that brings the resting bone into the T pose. t(i): from the parent to this joint, seen from the resting parent */
export class Wardrobe {
  constructor(n, { up, name, home, place, rest }) {
    this.n = n; this.up = up; this.home = home; this.place = place; this.kind = []; const finger = Object.keys(FINGERS)
    for (let i = 0; i < n; i++) { const b = name(i); this.kind[i] = b in AT ? { b } : finger.includes(b) ? { finger: FINGERS[b], hand: 'hand' + b.at(-1) } : null }
    const find = (b) => this.kind.findIndex((k) => k?.b === b); this.feet = ['R', 'L'].map((s) => ({ foot: find('foot' + s), toe: find('toe' + s) })).map((f) => ({ ...f, heel: rest(f.foot)[1], ball: rest(f.toe)[1] })); this.root = find('root'); this.leg = rest(this.root)[1]
    this.stand = fitStand(CLIP.stand, b => rest(find(b)), this.leg)
    this.D = Array.from({ length: n }, () => [0, 0, 0, 1]); this.P = Array.from({ length: n }, () => [0, 0, 0])
  }
  // the lowest point of both soles
  low(P, D) { let low = 9; for (const { foot, toe, heel, ball } of this.feet) low = Math.min(low, P[foot][1] + rot(D[foot], [-.045, -heel, 0])[1], P[toe][1] - ball); return low }
  /* P, D: places and turns (away from the T pose) of all joints as they are now. They become the gait, as far as w says: 0 not at all, 1 altogether */
  wear(gait, P, D, w) {
    if (w <= 0) return; const { n, up, kind, leg, root } = this, own = this.D, at = this.P, tip = qmul(qz(-gait.lean), qx(-gait.bank)), hand = {}
    for (let i = 0; i < n; i++) {
      const k = kind[i]; let d = k?.b ? gait.turn(k.b) : k?.finger ? qmul(hand[k.hand] || [0, 0, 0, 1], k.finger) : up[i] < 0 ? [0, 0, 0, 1] : own[up[i]]; if (k?.b && TRUNK.has(k.b)) d = qmul(tip, d); if (k?.b?.startsWith('hand')) hand[k.b] = d; own[i] = d
      if (w < 1) { const a = D[i], s = a[0] * d[0] + a[1] * d[1] + a[2] * d[2] + a[3] * d[3] < 0 ? -w : w, x = a.map((v, j) => v * (1 - w) + d[j] * s), l = 1 / Math.hypot(...x); d = x.map((v) => v * l) } D[i] = d
    }
    const h = gait.hip, was = P[root].slice(); at[root] = [h[0] * leg, h[1] * leg, h[2] * leg]; const go = (P, D) => { for (let i = 0; i < n; i++) if (up[i] >= 0) { const v = rot(D[up[i]], this.place[i]); P[i] = [P[up[i]][0] + v[0], P[up[i]][1] + v[1], P[up[i]][2] + v[2]] } }
    // hers are other legs than those that were recorded: the soles say how high the hips are
    go(at, own); at[root][1] += h[3] * leg - this.low(at, own); P[root] = was.map((v, k) => v * (1 - w) + at[root][k] * w); go(P, D)
  }
}
// a recorded fighter: every bone rests in the T pose
export function mocapWardrobe(player) {
  const { bones } = player, back = new Map(); for (const b of [...BONES, ...Object.keys(FINGERS)]) back.set(jointOf(b), b)
  return new Wardrobe(bones.length, { up: bones.map((b) => b.up), name: (i) => back.get(bones[i].name), place: bones.map((b) => (b.up < 0 ? [0, 0, 0] : b.p.map((v, k) => v - bones[b.up].p[k]))), rest: (i) => bones[i].p })
}
// the free bodies rest with hanging arms. hang: from hanging to the T pose, for everything below the shoulder
export function rigWardrobe({ bones, ankle }) {
  const up = bones.map((b) => b.up), arm = bones.map((b) => /^(arm|fore|hand|thumb|index|middle|ring|pinky)/.test(b.name)), hang = bones.map((b, i) => (arm[i] ? qx(b.name.endsWith('R') ? -Math.PI / 2 : Math.PI / 2) : [0, 0, 0, 1]))
  const place = bones.map((b, i) => (up[i] < 0 ? [0, 0, 0] : rot(hang[up[i]], b.at))), P = []; bones.forEach((b, i) => { P[i] = up[i] < 0 ? b.at.slice() : P[up[i]].map((v, k) => v + place[i][k]) }); const sole = P[bones.findIndex((b) => b.name === 'footR')][1] - ankle; for (const p of P) p[1] -= sole
  const w = new Wardrobe(bones.length, { up, name: (i) => bones[i].name, place, rest: (i) => P[i] }), out = hang.map(qinv)
  // rig: { p, q } as src/anim/rig.js solves it
  return { leg: w.leg, stand: w.stand, wear(gait, rig, share) { const D = rig.q.map((q, i) => qmul(q, out[i])); w.wear(gait, rig.p, D, share); D.forEach((d, i) => { rig.q[i] = qmul(d, hang[i]) }) } }
}
