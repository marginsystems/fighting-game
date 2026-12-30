// The way of one body through a scene, told with recorded takes: which take, which of its pictures on which frame, and where in the scene.
// Scene space: x toward the opponent, y up, z toward the camera. Both bodies stand in it the same way round, so takes recorded by two people fit together.
import { curve } from '../anim/mocap/way.js'
import { RAD } from '../math.js'

const POSE = new WeakMap()
const hips = (player, take, f) => { let q = POSE.get(player); if (!q) POSE.set(player, q = new Float32Array(player.n * 4)); const hip = [0, 0, 0]; player.sample(player.take(take), f, q, hip, false); return hip }
const turned = (a, b, h) => { const c = Math.cos(h * RAD), s = Math.sin(h * RAD); return [a * c - b * s, a * s + b * c] }

// how far a take walks between two of its pictures when it starts at a heading
export function travel(player, take, f0, f1, heading = 0) { const a = hips(player, take, f0), b = hips(player, take, f1); return turned(b[0] - a[0], b[2] - a[2], heading) }

/* Two takes recorded together. fit: [x, z, heading], how the second one stood seen from the first in picture 0 (found with dev/lab.html).
   A name that ends with ~ plays both takes in a mirror: who turned the back to the camera now shows the front, and all ways over the floor stay as long as they were.
   from: the picture the scene enters with, at: [x, z] where the hips of the first one are then, aim: the picture in which both stand in one line with the camera plane, turn: more turn */
export function pair(A, V, name, fit, { from = 0, at = [0, 0], aim = from, turn = 0 } = {}) {
  if (name.endsWith('~')) fit = [fit[0], -fit[1], -fit[2]]; const a = 'a_' + name, v = 'v_' + name, a0 = hips(A, a, 0), v0 = hips(V, v, 0), A_ = (f) => { const p = hips(A, a, f); return [p[0] - a0[0], p[2] - a0[2]] }, V_ = (f) => { const p = hips(V, v, f), r = turned(p[0] - v0[0], p[2] - v0[2], fit[2]); return [fit[0] + r[0], fit[1] + r[1]] }
  const pa = A_(aim), pv = V_(aim), h = -Math.atan2(pv[1] - pa[1], pv[0] - pa[0]) / RAD + turn, o = A_(from), place = (p) => { const r = turned(p[0] - o[0], p[1] - o[1], h); return [at[0] + r[0], at[1] + r[1]] }
  /* the fight goes on in one line: between two frames the pair turns as a whole, so that in picture `last` both are at z 0. side -1: the other one ends up behind, more: how much further away the scene carries that one.
     Gives what the scene needs (level) and where both end (own, gap: write them into the table of the rules) */
  const level = (t0, t1, last, side = 1, more = 0) => { const p = place(A_(last)), q = place(V_(last)), dx = q[0] - p[0], dz = q[1] - p[1], r = Math.hypot(dx, dz); let w = (side > 0 ? 0 : 180) - Math.atan2(dz, dx) / RAD; w = ((w + 540) % 360) - 180; return { at: p, turn: curve([[t0, 0], [t1, w]]), z: curve([[t0, 0], [t1, -p[1]]]), own: p[0], gap: p[0] + side * (r + more) } }
  return { level, a: (f) => [...place(A_(f)), h], v: (f) => [...place(V_(f)), h + fit[2]], A: (keys, more) => ({ take: a, keys, at: [...place(A_(keys[0][1])), h], ...more }), V: (keys, more) => ({ take: v, keys, at: [...place(V_(keys[0][1])), h + fit[2]], ...more }) }
}

export class TakeTrack {
  /* list: [frame, { take, keys: [[frame, picture], ...], at: [x, z, heading] | 'on', turn, melt, how, y }]
     at: where the hips are in the first picture of the piece. Heading 0 as recorded (looking along +x), 90 into the camera, 180 back. 'on': goes on where the body is, turned by `turn`
     way(frame): more travel [x, z, turn] on top
     level: turns and shifts the whole way, for both bodies alike (see pair)
     planted: a foot that stands keeps its place, also where one take goes over into the next (anim/mocap/feet.js) */
  constructor(player, list, level = null, planted = false) {
    this.player = player; this.planted = planted; this.end = 0; this.parts = []; this.level = level
    list.forEach(([from, d], i) => {
      const take = player.take(d.take), keys = d.keys || [[from, 0], [from + (take.n - 1) * 2, take.n - 1]], clip = { ...player.prepare('scene' + i, { ...d, keys }, take), way: { at: () => [0, 0] } }, o = hips(player, d.take, keys[0][1]); let at = d.at
      if (at === 'on' || !at) { const b = this.parts[i - 1]; if (!b) at = [0, 0, 0]; else { const p = hips(player, b.take, b.clip.map(from)), r = turned(p[0] - b.go[3], p[2] - b.go[4], b.go[2]); at = [b.go[0] + r[0], b.go[1] + r[1], b.go[2] + (d.turn || 0)] } }
      this.parts.push({ from, take: d.take, clip, go: [at[0], at[1], at[2] || 0, o[0], o[2]], way: d.way, melt: d.melt ?? 8, how: d.how || 'floor', y: d.y || 0, lift: d.lift, key: `:${from}` }); this.end = Math.max(this.end, keys.at(-1)[0])
    })
  }
  at(t) {
    let i = 0; while (i < this.parts.length - 1 && this.parts[i + 1].from <= t) i++; const s = this.parts[i], l = this.level; let g = s.go
    if (l && !s.clip.free) { const w = l.turn(t), r = turned(g[0] - l.at[0], g[1] - l.at[1], w); g = [l.at[0] + r[0], l.at[1] + r[1] + l.z(t), g[2] + w, g[3], g[4]] }
    if (s.way) { const w = s.way(t); g = [g[0] + w[0], g[1] + w[1], g[2] + (w[2] || 0), g[3], g[4]] }
    return { ...s, planted: this.planted, y: typeof s.y === 'function' ? s.y(t) : s.y, go: g, pic: s.clip.map(t), pic2: s.clip.map(t + .5) }
  }
}
