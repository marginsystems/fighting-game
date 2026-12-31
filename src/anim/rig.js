// From an animator's description of a pose to a place and turn for every bone.
// Space: x is forward (toward the opponent), y up, z toward the camera. Angles in degrees, lengths in metres.
import { RAD, clamp, smooth, add, sub, mad, mix3, cross, dot, len, unit, qmul, qx, qy, qz, qaxis, qlimb, qbetween, nlerp, rot, Q0 } from '../math.js'
import { SHAPES } from './hands.js'

// ---- hands: shapes from the clip library (src/anim/hands.js), mixed by weight. The names on the left are the ones an animator writes
const NAMES = Object.keys(SHAPES), ALSO = { blade: 'flat', snap: 'half', cup: 'grip' }
export const HANDS = Object.fromEntries([...NAMES, ...Object.keys(ALSO)].map((n) => [n, NAMES.map((m) => (m === (ALSO[n] || n) ? 1 : 0))]))
const JOINTS = ['thumb', 'index', 'middle', 'ring', 'pinky'].flatMap((f) => [1, 2, 3].map((i) => f + i))
function shapeOf(k, w) {        // joint k of the hand for the weights w
  let x = 0, y = 0, z = 0, r = 0; for (let i = 0; i < w.length; i++) { const u = w[i]; if (u <= 0) continue; const q = SHAPES[NAMES[i]][k]; x += q[0] * u; y += q[1] * u; z += q[2] * u; r += q[3] * u }
  const l = Math.hypot(x, y, z, r); return l > 1e-6 ? [x / l, y / l, z / l, r / l] : Q0
}

const ARM = ['ar', 'ap', 'ay', 'as', 'tw', 'hf', 'hd'], LEG = ['fx', 'fy', 'fz', 'fp', 'ft', 'ks', 'tb', 'km', 'kr', 'kp', 'ky']
export const CH = ['x', 'y', 'z', 'yaw', 'pitch', 'roll', 'wy', 'wp', 'wr', 'cy', 'cp', 'cr', 'ny', 'np', 'nr', 'hy', 'hp', 'hr', 'shake', 'spin', 'tip',
  ...['R', 'L'].flatMap((s) => [...ARM.map((c) => c + s), ...NAMES.map((_, i) => `f${i}${s}`), ...LEG.map((c) => c + s)])]
export const N = CH.length
export const IX = Object.fromEntries(CH.map((c, i) => [c, i]))

/* Shorthand an animator writes:
   root: [x, y, z]   turn: [yaw (toward camera), lean forward, tilt]   waist/chest/head: [turn, lean, tilt]
   aR / aL: [reach 0..1, up, toward camera, elbow (0 down, 90 out)]    hR / hL: ['fist', twist, flex, bend sideways]
   pR / pL: [x, z, toes toward camera, height, heel up, knee out] planted    kR / kL: [reach, up, toward camera, foot pointed, knee out] kick
   stand: the foot is planted, and kR / kL only say from where a leg in the air came down to it */
export function write(v, d) {
  const s = (c, x) => { if (x !== undefined && x !== null) v[IX[c]] = x }
  if (d.root) { s('x', d.root[0]); s('y', d.root[1]); s('z', d.root[2]) }
  if (d.turn) { s('yaw', d.turn[0]); s('pitch', d.turn[1]); s('roll', d.turn[2]) }
  if (d.waist) { s('wy', d.waist[0]); s('wp', d.waist[1]); s('wr', d.waist[2]) }
  if (d.chest) { s('cy', d.chest[0]); s('cp', d.chest[1]); s('cr', d.chest[2]) }
  if (d.neck) { s('ny', d.neck[0]); s('np', d.neck[1]); s('nr', d.neck[2]) }
  if (d.head) { s('hy', d.head[0]); s('hp', d.head[1]); s('hr', d.head[2]) }
  s('spin', d.spin); s('tip', d.tip)
  for (const S of ['R', 'L']) {
    const a = d['a' + S]; if (a) ['ar', 'ap', 'ay', 'as'].forEach((c, i) => s(c + S, a[i]))
    const h = d['h' + S]
    if (h) { const [name, tw, hf, hd] = Array.isArray(h) ? h : [h]; if (name) { const f = HANDS[name]; if (!f) throw new Error('no hand ' + name); f.forEach((x, i) => { v[IX[`f${i}${S}`]] = x }) } s('tw' + S, tw); s('hf' + S, hf); s('hd' + S, hd) }
    const p = d['p' + S]; if (p) { ['fx', 'fz', 'ft', 'fy', 'fp', 'ks'].forEach((c, i) => s(c + S, p[i] ?? (i > 2 ? 0 : undefined))); v[IX['km' + S]] = 0 }
    const k = d['k' + S]; if (k) { ['kr', 'kp', 'ky', 'fp', 'ks'].slice(0, d.stand ? 3 : 5).forEach((c, i) => s(c + S, k[i] ?? (i > 2 ? 0 : undefined))); v[IX['km' + S]] = d.stand ? 0 : 1 }
    s('tb' + S, d['t' + S])
  }
  return v
}

const dir = (up, side) => [Math.cos(up * RAD) * Math.cos(side * RAD), Math.sin(up * RAD), Math.cos(up * RAD) * Math.sin(side * RAD)]
const perp = (v, d) => unit(mad(v, d, -dot(v, d)))

export class Rig {
  constructor(art) {
    this.bones = art.bones; this.ix = art.index
    const at = (n) => art.bones[art.index.get(n)].at
    this.len = { arm: -at('foreR')[1], fore: -at('handR')[1], thigh: -at('shinR')[1], shin: -at('footR')[1] }
    this.toe = at('toeR'); this.stand = at('root')[1]; this.sole = art.ankle           // ankle height when standing
    this.p = art.bones.map(() => [0, 0, 0]); this.q = art.bones.map(() => Q0); this.w = NAMES.map(() => 0)
  }
  set(name, q, p) { const i = this.ix.get(name); this.q[i] = q; if (p) this.p[i] = p; return i }
  child(name, local = Q0) {      // place a bone on its parent, turned by `local`
    const i = this.ix.get(name), b = this.bones[i], u = b.up
    this.p[i] = add(this.p[u], rot(this.q[u], b.at)); this.q[i] = local === Q0 ? this.q[u] : qmul(this.q[u], local); return i
  }

  solve(v, x0 = 0, y0 = 0) {
    const g = (c) => v[IX[c]], S = this
    // hips: turned toward the camera first, then leaned in the plane of the fight
    const lean = qmul(qz(-g('pitch') * RAD), qx(g('roll') * RAD))
    let hips = qmul(qmul(qz(-g('tip') * RAD), qy(-g('spin') * RAD)), qmul(lean, qy(-g('yaw') * RAD)))
    const root = [x0 + g('x'), y0 + S.stand + g('y'), g('z')]
    S.set('root', hips, root)
    const feet = {}
    // planted feet first: the hips come down when a leg would have to stretch
    for (const s of ['R', 'L']) {
      const km = smooth(0, 1, g('km' + s)), sgn = s === 'R' ? 1 : -1
      const hipAt = S.bones[S.ix.get('thigh' + s)].at
      const fq = qmul(qy(-g('ft' + s) * RAD), qz(-g('fp' + s) * RAD))
      const toe = [S.toe[0], S.toe[1], S.toe[2] * sgn], ball = [x0 + g('fx' + s), y0 + g('fy' + s) + S.sole + S.toe[1], g('fz' + s)]
      const ankle = sub(ball, rot(fq, toe))
      feet[s] = { km, fq, ankle, hipAt, sgn }
    }
    const reach = (S.len.thigh + S.len.shin) * .992
    for (let k = 0; k < 6; k++) {
      let down = 0
      for (const s of ['R', 'L']) {
        const f = feet[s]; if (f.km > .4) continue
        const hip = add(root, rot(hips, f.hipAt)), d = sub(hip, f.ankle), h2 = reach * reach - d[0] * d[0] - d[2] * d[2]
        const want = h2 > 0 ? Math.sqrt(h2) : .05; if (d[1] > want) down = Math.max(down, d[1] - want)
      }
      if (down < 1e-4) break
      root[1] -= down * (1 - 0)
    }
    S.set('root', hips, root)
    // spine: turns are shared out, leans happen in the plane of the fight
    const bend = (name, y, p, r) => { const u = S.q[S.bones[S.ix.get(name)].up], world = qmul(qz(-p * RAD), qx(r * RAD)); const i = S.child(name); S.q[i] = qmul(qmul(world, u), qy(-y * RAD)); return i }
    bend('waist', g('wy'), g('wp'), g('wr')); for (const [n, k] of [['spine', .55], ['chest', .45]]) bend(n, g('cy') * k, g('cp') * k, g('cr') * k)
    bend('neck', g('ny'), g('np'), g('nr'))
    // the head looks where it is told, whatever the shoulders do: hy 0 = at the opponent
    const nk = S.child('head'), face = qmul(qmul(qz(-g('hp') * RAD), qx(g('hr') * RAD)), qy(-g('hy') * RAD)), up = qmul(qz(-g('tip') * RAD), qy(-g('spin') * RAD))
    S.q[nk] = nlerp(S.q[nk], qmul(up, face), .86)

    const frame = up                                       // limbs aim in the frame of the whole figure, so a somersault carries them along
    for (const s of ['R', 'L']) {
      const sgn = s === 'R' ? 1 : -1
      // ---- arm
      const c = S.child('collar' + s), i = S.ix.get('arm' + s), chestQ = S.q[c], out = rot(chestQ, S.bones[i].at), tall = rot(chestQ, [0, 1, 0])
      const r = clamp(g('ar' + s), .06, 1.09), long = Math.max(1, r), d = rot(frame, dir(g('ap' + s), g('ay' + s)))
      // the shoulder rises with the arm and follows a long reach, and the collar bone turns with it
      S.p[i] = mad(mad(add(S.p[c], out), d, .030 * S.stand * smooth(.72, 1, r)), tall, .046 * S.stand * smooth(-.15, 1, dot(d, tall)))
      S.q[c] = qmul(qbetween(unit(out), unit(sub(S.p[i], S.p[c]))), chestQ)
      const A = S.len.arm * long, B = S.len.fore * long, L = r / long * (A + B) * .9985        // more than 1: the arm is drawn a little longer for a moment, the eye reads it as speed
      let pole = rot(frame, [-.42, -1, 0]); pole = perp(pole, d); pole = rot(qaxis(d[0], d[1], d[2], -g('as' + s) * RAD * sgn), pole)
      const ca = clamp((A * A + L * L - B * B) / (2 * A * L), -1, 1), sa = Math.sqrt(1 - ca * ca)
      const el = add(S.p[i], add([d[0] * A * ca, d[1] * A * ca, d[2] * A * ca], [pole[0] * A * sa, pole[1] * A * sa, pole[2] * A * sa])), wr = mad(S.p[i], d, L)
      const hinge = cross(pole, d), tw = g('tw' + s) * RAD * sgn
      S.q[i] = qlimb(sub(el, S.p[i]), hinge)
      const fq = qlimb(sub(wr, el), hinge)
      S.set('fore' + s, qmul(fq, qy(-tw * .5)), el)
      S.set('hand' + s, qmul(qmul(fq, qy(-tw)), qmul(qx(g('hf' + s) * RAD * sgn), qz(g('hd' + s) * RAD))), wr)
      for (let k = 0; k < S.w.length; k++) S.w[k] = g(`f${k}${s}`)
      JOINTS.forEach((n, k) => { const q = shapeOf(k, S.w); S.child(n + s, sgn > 0 ? q : [-q[0], -q[1], q[2], q[3]]) })
      // ---- leg
      const f = feet[s], t = S.child('thigh' + s), hip = S.p[t], { thigh: T, shin: H } = S.len
      let ankle = f.ankle, pl = rot(f.fq, [1, 0, 0]); pl = [pl[0], 0, pl[2]]
      const kd = rot(frame, dir(g('kp' + s), g('ky' + s)))
      if (f.km > 0) { ankle = mix3(ankle, mad(hip, kd, clamp(g('kr' + s), .2, 1) * (T + H) * .9985), f.km); pl = mix3(pl, rot(frame, [.5, 1, 0]), f.km) }
      let e = sub(ankle, hip), l = len(e); const far = (T + H) * .9985
      if (l > far) { e = mad([0, 0, 0], e, far / l); l = far; if (f.km > .4) ankle = add(hip, e) }
      l = Math.max(l, Math.abs(T - H) + .12); const u = unit(e)
      let po = perp(pl, u); po = rot(qaxis(u[0], u[1], u[2], -g('ks' + s) * RAD * sgn), po)
      const ck = clamp((T * T + l * l - H * H) / (2 * T * l), -1, 1), sk = Math.sqrt(1 - ck * ck)
      const kn = add(hip, add([u[0] * T * ck, u[1] * T * ck, u[2] * T * ck], [po[0] * T * sk, po[1] * T * sk, po[2] * T * sk])), an = mad(hip, u, l)
      const hz = cross(u, po)
      S.q[t] = qlimb(sub(kn, hip), hz)
      const sq = qlimb(sub(an, kn), hz); S.set('shin' + s, sq, kn)
      const kickFoot = qmul(sq, qz(-g('fp' + s) * RAD))
      S.set('foot' + s, f.km > 0 ? nlerp(f.fq, kickFoot, f.km) : f.fq, an)
      const lift = f.km > .5 ? 0 : clamp(g('fp' + s), 0, 70)                 // toes stay flat on the floor while the heel rises
      S.child('toe' + s, qz((lift + g('tb' + s)) * RAD))
    }
    return this
  }
  // A leg is told in two ways: by the place of a planted foot, or by the direction of a free leg. The one that is not in use is stale. This reads both from the pose that is drawn,
  // so a foot that leaves the floor or comes back to it starts from where it is. v: that pose. Returns [reach, up, toward camera, x, y, z]
  leg(s, v) {
    const g = (c) => v[IX[c + s]], hip = this.p[this.ix.get('thigh' + s)], ankle = this.p[this.ix.get('foot' + s)], frame = qmul(qz(-v[IX.tip] * RAD), qy(-v[IX.spin] * RAD)), d = rot([-frame[0], -frame[1], -frame[2], frame[3]], sub(ankle, hip)), l = len(d)
    let up = Math.asin(clamp(d[1] / l, -1, 1)) / RAD, side = Math.atan2(d[2], d[0]) / RAD; if (Math.abs(side) > 90) { up = (up < 0 ? -180 : 180) - up; side -= Math.sign(side) * 180 }
    const ball = add(ankle, rot(qmul(qy(-g('ft') * RAD), qz(-g('fp') * RAD)), [this.toe[0], this.toe[1], this.toe[2] * (s === 'R' ? 1 : -1)])); return [l / ((this.len.thigh + this.len.shin) * .9985), up, side, ball[0], ball[1] - this.sole - this.toe[1], ball[2]]
  }
  // the middle of something, for hits, trails and tests
  at(name, off = [0, 0, 0]) { const i = this.ix.get(name); return add(this.p[i], rot(this.q[i], off)) }
}
