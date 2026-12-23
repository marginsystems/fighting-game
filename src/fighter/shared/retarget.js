// Turns a pose of our own bones (src/anim/rig.js) into the 65 joints of the pack bodies. The body keeps its own lengths: feet stand exactly where the pose puts them,
// hands reach as far as the arms allow, collar bones follow the arms. Every joint gets a place P and a turn D away from the resting body.
import { add, sub, mad, rot, dot, cross, unit, len, qmul, qinv, qlimb, qbasis, qfrom, qx, qy, qunit, nlerp, clamp, RAD, Q0 } from '../../math.js'

const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky']
// our name -> name in the pack
export const PACK = { root: 'pelvis', waist: 'spine_01', chest: 'spine_03', neck: 'neck_01', head: 'Head' }
for (const s of ['R', 'L']) {
  const e = '_' + s.toLowerCase(); for (const [a, b] of [['arm', 'upperarm'], ['fore', 'lowerarm'], ['hand', 'hand'], ['thigh', 'thigh'], ['shin', 'calf'], ['foot', 'foot'], ['toe', 'ball']]) PACK[a + s] = b + e
  for (const f of FINGERS) for (const k of [1, 2, 3]) PACK[f + k + s] = `${f}_0${k}${e}`
}
const OURS = Object.fromEntries(Object.entries(PACK).map(([a, b]) => [b, a])); Object.assign(OURS, { spine_02: 'chest', clavicle_r: 'chest', clavicle_l: 'chest', root: 'root' })
export const oursOf = (joint) => OURS[joint] || OURS[joint.replace(/_04_leaf/, '_03').replace(/ball_leaf/, 'ball')] || null

// how the axes of a pack limb lie in our bone space (limb along -y, front +x, own right +z)
const ARM = qbasis([0, 0, 1], [0, -1, 0], [1, 0, 0]), LEG = qbasis([0, 0, -1], [0, -1, 0], [-1, 0, 0])
export const turnTo = (a, b) => { const c = cross(a, b), w = 1 + dot(a, b); return w < 1e-5 ? [1, 0, 0, 0] : qunit([c[0], c[1], c[2], w]) }

export function restOf(skeleton) {     // where every bone of skeleton.js rests
  const p = [], q = []
  for (const [i, b] of skeleton.bones.entries()) { const r = b.rest ? qfrom(b.rest) : Q0; if (b.up < 0) { p[i] = b.at.slice(); q[i] = r } else { p[i] = add(p[b.up], rot(q[b.up], b.at)); q[i] = b.rest ? qmul(q[b.up], r) : q[b.up] } }
  return { p, q }
}

export class Retarget {
  constructor(skeleton, bones, index, ground = 0) {
    this.s = skeleton; this.B = bones; this.ix = index; this.ground = ground; const at = (n) => skeleton.bones[skeleton.index.get(n)].at, p = (n) => bones[index.get(n)].p, far = (a, b) => len(sub(p(a), p(b)))
    this.rest = restOf(skeleton); this.own = (n) => skeleton.index.get(n)
    const hip = [(at('thighR')[0] + at('thighL')[0]) / 2, (at('thighR')[1] + at('thighL')[1]) / 2, 0], mid = add(p('thigh_r'), p('thigh_l')).map((x) => x / 2); this.seat = sub(hip, sub(mid, p('pelvis')))
    this.legs = (far('thigh_r', 'calf_r') + far('calf_r', 'foot_r')) / -(at('shinR')[1] + at('footR')[1])
    const stand = this.rest.p[this.own('toeR')][1]; this.floor = p('ball_r')[1] + ground - stand      // how much higher the ball of the foot lies than in our own bones
    this.limbs = ['R', 'L'].map((s) => {
      const e = '_' + s.toLowerCase(), i = (n) => index.get(n + e), o = (n) => this.own(n + s), A = (n, C) => qmul(C, qinv(bones[i(n)].q))
      return {
        sgn: s === 'R' ? 1 : -1, clav: i('clavicle'), up: i('upperarm'), low: i('lowerarm'), hand: i('hand'), thigh: i('thigh'), calf: i('calf'), foot: i('foot'), ball: i('ball'), a: far('upperarm' + e, 'lowerarm' + e), b: far('lowerarm' + e, 'hand' + e), c: far('thigh' + e, 'calf' + e), d: far('calf' + e, 'foot' + e),
        Au: A('upperarm', ARM), Al: A('lowerarm', ARM), Ah: A('hand', ARM), At: A('thigh', LEG), Ac: A('calf', LEG), o: { arm: o('arm'), fore: o('fore'), hand: o('hand'), thigh: o('thigh'), shin: o('shin'), foot: o('foot'), toe: o('toe') },
        fingers: FINGERS.flatMap((f) => [1, 2, 3].map((k) => ({ j: i(`${f}_0${k}`), o: o(f + k), home: qinv(this.rest.q[o(f + k)]) }))), leaf: FINGERS.map((f) => i(`${f}_04_leaf`)).filter((x) => x !== undefined), tip: i('ball_leaf'), twist: Q0, plain: Q0,
      }
    })
    this.spine = ['root', 'pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head'].map((n) => index.get(n))
  }

  // how far a foot has to come up so that neither heel nor toes go through the floor
  above(an, foot, toe, L) {
    const B = this.B, h = B[L.foot].p[1] + this.ground, ball = add(an, rot(foot, sub(B[L.ball].p, B[L.foot].p))), low = Math.min(add(an, rot(foot, [-.045, -h, 0]))[1], add(ball, rot(foot, [0, -B[L.ball].p[1] - this.ground, 0]))[1], add(ball, rot(toe, [.07, -B[L.ball].p[1] - this.ground, 0]))[1])
    return low < 0 ? -low : 0
  }

  // rig: { p, q } of our own bones. Fills P and D of the pack joints
  solve(rig, P, D) {
    const B = this.B, q = rig.q, p = rig.p, o = this.own, kid = (j) => { const u = B[j].up; P[j] = add(P[u], rot(D[u], sub(B[j].p, B[u].p))) }, [r0, pel, s1, s2, s3, nk, hd] = this.spine
    const root = q[o('root')], waist = q[o('waist')], chest = q[o('chest')], low = Math.min(p[o('footR')][1], p[o('footL')][1])
    if (r0 !== undefined) { P[r0] = B[r0].p; D[r0] = Q0 }
    D[pel] = root; P[pel] = add(p[o('root')], rot(root, this.seat)); P[pel][1] += (this.legs - 1) * clamp(P[pel][1] - low, 0, 1.2)
    kid(s1); D[s1] = nlerp(root, waist, .65); kid(s2); D[s2] = nlerp(waist, chest, .55); kid(s3); D[s3] = chest; kid(nk); D[nk] = q[o('neck')]; kid(hd); D[hd] = q[o('head')]
    const home = add(p[o('chest')], [0, 0, 0])
    for (const L of this.limbs) {
      // collar bone: lifts with a raised arm, comes forward with a reaching one, and follows where the pose pushes the shoulder
      const O = L.o, reach = sub(p[O.hand], p[O.arm]), aim = rot(qinv(chest), unit(sub(p[O.fore], p[O.arm]))), rise = Math.asin(clamp(aim[1], -1, 1)) / (Math.PI / 2)
      D[L.clav] = qmul(chest, qmul(qy(L.sgn * aim[0] * (aim[0] > 0 ? 20 : 13) * RAD), qx(-L.sgn * rise * (rise > 0 ? 27 : 10) * RAD))); kid(L.clav); kid(L.up)
      const push = sub(p[O.arm], add(home, rot(chest, this.s.bones[O.arm].at))); if (len(push) > 1e-4) { const a = sub(P[L.up], P[L.clav]), b = add(a, push); D[L.clav] = qmul(turnTo(unit(a), unit(b)), D[L.clav]); P[L.up] = add(P[L.clav], b) }
      // arm: the hand goes where the pose has it, softly held back where the arm would have to stretch
      let d = sub(p[O.hand], P[L.up]), l = len(d); if (!(l > .02)) { d = reach; l = len(d) || 1e-6 }
      const all = L.a + L.b, x = l / all, u = unit(d), far = clamp((x < .84 ? x : .84 + .158 * (1 - Math.exp(-(x - .84) / .158))) * all, Math.abs(L.a - L.b) + .03, all * .998), hz = rot(q[O.arm], [0, 0, 1])
      let pole = cross(u, hz); pole = unit(mad(pole, u, -dot(pole, u))); let c = clamp((L.a * L.a + far * far - L.b * L.b) / (2 * L.a * far), -1, 1), n = Math.sqrt(1 - c * c)
      const el = add(P[L.up], [0, 1, 2].map((k) => u[k] * L.a * c + pole[k] * L.a * n)), wr = mad(P[L.up], u, far), hinge = cross(pole, u), up = qlimb(sub(el, P[L.up]), hinge), lo = qlimb(sub(wr, el), hinge), was = qlimb(sub(p[O.hand], p[O.fore]), hz), fix = qmul(lo, qinv(was))
      L.twist = qmul(qinv(was), q[O.fore]); L.plain = qmul(lo, L.Al); L.lo = lo
      D[L.up] = qmul(up, L.Au); P[L.low] = el; D[L.low] = qmul(qmul(lo, L.twist), L.Al); P[L.hand] = wr; D[L.hand] = qmul(qmul(fix, q[O.hand]), L.Ah)
      for (const f of L.fingers) { kid(f.j); D[f.j] = qmul(qmul(fix, qmul(q[f.o], f.home)), L.Ah) }
      for (const j of L.leaf) { kid(j); D[j] = D[B[j].up] }
      // leg: the ball of the foot stands exactly where the pose has it
      kid(L.thigh); const foot = q[O.foot], ball = add(p[O.toe], [0, this.floor, 0]), an = sub(ball, rot(foot, sub(B[L.ball].p, B[L.foot].p))); an[1] += this.above(an, foot, q[O.toe], L); let e = sub(an, P[L.thigh]), m = len(e) || 1e-6; const v = unit(e), hl = rot(q[O.thigh], [0, 0, 1]), most = (L.c + L.d) * .9985; m = clamp(m, Math.abs(L.c - L.d) + .10, most)
      let kp = cross(hl, v); kp = unit(mad(kp, v, -dot(kp, v))); c = clamp((L.c * L.c + m * m - L.d * L.d) / (2 * L.c * m), -1, 1); n = Math.sqrt(1 - c * c)
      const kn = add(P[L.thigh], [0, 1, 2].map((k) => v[k] * L.c * c + kp[k] * L.c * n)), hg = cross(v, kp), end = mad(P[L.thigh], v, m)
      D[L.thigh] = qmul(qlimb(sub(kn, P[L.thigh]), hg), L.At); P[L.calf] = kn; D[L.calf] = qmul(qlimb(sub(end, kn), hg), L.Ac); P[L.foot] = end; D[L.foot] = foot; kid(L.ball); D[L.ball] = q[O.toe]; if (L.tip !== undefined) { kid(L.tip); D[L.tip] = D[L.ball] }
    }
  }
}
