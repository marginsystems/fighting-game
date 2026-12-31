// What the flesh of a body knows about itself: how round the surface is, how soft, which muscles lie below, and how hard every muscle works in a pose.
import * as THREE from 'three'
import { add, sub, rot, qinv, len, unit, clamp, smooth, damp, dot, Q0 } from '../../math.js'
import { jointName } from '../pack.js'

// name, bone, place (x, part of the bone's length, z), size (x, part, z), how far it swells in metres
const PAIRED = [
  ['biceps', 'arm', [.026, .56, .002], [.050, .25, .055], .0105], ['triceps', 'arm', [-.036, .46, .004], [.050, .30, .055], .0075], ['deltoid', 'arm', [.004, .12, .034], [.085, .28, .060], .0060],
  ['flexors', 'fore', [.014, .26, -.016], [.050, .27, .050], .0050], ['extensors', 'fore', [-.012, .24, .018], [.050, .27, .050], .0048],
  ['quad', 'thigh', [.060, .50, .010], [.080, .36, .090], .0085], ['ham', 'thigh', [-.060, .55, 0], [.075, .32, .085], .0070], ['calf', 'shin', [-.050, .28, 0], [.065, .22, .070], .0080],
]
const TRUNK = [['pec', 'chest', [.105, .185, .105], [.090, .085, .110], .0065], ['trap', 'chest', [-.030, .315, .075], [.080, .070, .090], .0070], ['lat', 'chest', [-.080, .080, .150], [.100, .150, .080], .0065]]
const MIDDLE = [['abs', 'waist', [.120, .080, 0], [.090, .200, .120], .0030], ['neck', 'neck', [.030, .050, 0], [.090, .080, .090], .0030]]
const SOFT = { root: .85, waist: 1, spine: .9, chest: .60, collar: .5, neck: .45, head: .10, arm: .85, fore: .45, hand: .08, thigh: 1, shin: .35, foot: .03, toe: 0 }

// flesh that comes a little late: part of a joint (rest space, share of the way to the next joint), how much of it swings
const LATE = { pelvis: .7, spine_01: .9, spine_02: .8, spine_03: .6, neck_01: .25, Head: .6, upperarm_top: .6, upperarm_mid: 1, upperarm: .3, lowerarm_top: .7, lowerarm: .5, lowerarm_end: .15, thigh_top: .8, thigh_mid: 1, thigh: .3, calf: .8 }
const LATE_AT = { upperarm_top: ['lowerarm', .1], upperarm_mid: ['lowerarm', .46], upperarm: ['lowerarm', .9], lowerarm_top: ['hand', .1], lowerarm: ['hand', .4], lowerarm_end: ['hand', .9], thigh_top: ['calf', .1], thigh_mid: ['calf', .46], thigh: ['calf', .9], calf: ['foot', .3] }
const FRONT = { pelvis: [-.05, 0, 0], spine_01: [.08, .04, 0], spine_02: [.08, .04, 0], spine_03: [.09, .06, 0], Head: [.05, .05, 0] }

export class Flesh {
  // home: places and turns of the joints when the body stands with hanging arms, the rest pose of skeleton.js. All muscle places are written for that stance
  constructor(skeleton, bones, index, home) {
    this.s = skeleton; this.bones = bones; this.home = home; const at = (n) => index.get(jointName(n)), far = (a, b) => len(sub(home.P[at(a)], home.P[at(b)])), size = home.P[at('root')][1]
    this.length = { arm: far('armR', 'foreR'), fore: far('foreR', 'handR'), thigh: far('thighR', 'shinR'), shin: far('shinR', 'footR') }; this.muscles = []; this.head = at('head')
    for (const [name, bone, c, r, amp] of [...PAIRED, ...TRUNK]) for (const s of ['R', 'L']) {
      const one = PAIRED.some((m) => m[0] === name), L = one ? this.length[bone] : size, g = one ? this.length.arm / .29 : 1
      this.muscles.push({ name: name + s, bone: one ? bone + s : bone, at: home.P[at(one ? bone + s : bone)], c: [c[0] * g, one ? -c[1] * L : c[1] * L, c[2] * g * (s === 'R' ? 1 : -1)], r: [r[0] * g, r[1] * L, r[2] * g], amp: amp * size })
    }
    for (const [name, bone, c, r, amp] of MIDDLE) this.muscles.push({ name, bone, at: home.P[at(bone)], c: [c[0], c[1] * size, 0], r, amp: amp * size })
    this.index = Object.fromEntries(this.muscles.map((m, i) => [m.name, i])); this.work = new Float32Array(this.muscles.length); this.swell = new Float32Array(24); this.last = null; this.fast = {}; this.effort = 0; this.heat = 0; this.mass = null; this.side = 0
  }

  // two extra attributes: flesh = [roundness 1/m, softness, how much head, 0], muscle = [number, share, number, share]
  mark(mesh) { for (const _ of this.marking(mesh)); }
  *marking(mesh) {
    const g = mesh.geometry, p = g.attributes.position.array, nr = g.attributes.normal.array, si = g.attributes.skinIndex.array, sw = g.attributes.skinWeight.array, n = p.length / 3, ix = g.index.array, { id, count } = mesh.twin, B = this.bones
    const k = new Float32Array(count), c = new Float32Array(count), one = new Uint32Array(count); for (let i = 0; i < n; i++) one[id[i]] = i
    const edge = (a, b) => { const A = a * 3, D = b * 3, x = p[D] - p[A], y = p[D + 1] - p[A + 1], z = p[D + 2] - p[A + 2], l = x * x + y * y + z * z; if (l < 1e-9) return; const q = ((nr[D] - nr[A]) * x + (nr[D + 1] - nr[A + 1]) * y + (nr[D + 2] - nr[A + 2]) * z) / l; k[id[a]] += q; c[id[a]]++; k[id[b]] += q; c[id[b]]++ }
    for (let t = 0; t < ix.length; t += 3) { edge(ix[t], ix[t + 1]); edge(ix[t + 1], ix[t + 2]); edge(ix[t + 2], ix[t]) }
    for (let i = 0; i < count; i++) k[i] /= c[i] || 1
    for (let round = 0; round < 2; round++) { const s = new Float32Array(count), m = new Float32Array(count); for (let t = 0; t < ix.length; t += 3) for (let e = 0; e < 3; e++) { const a = id[ix[t + e]], b = id[ix[t + (e + 1) % 3]]; s[a] += k[b]; m[a]++; s[b] += k[a]; m[b]++ } for (let i = 0; i < count; i++) if (m[i]) k[i] = k[i] * .5 + s[i] / m[i] * .5 }
    yield; const flesh = new Float32Array(n * 4), mus = new Float32Array(n * 4), stem = B.map((x) => (x.sim || !x.ours ? '' : x.ours.replace(/[RL]$/, ''))), soft = B.map((x, i) => (x.sim ? 0 : SOFT[stem[i]] ?? .02)), isHead = B.map((x, i) => (stem[i] === 'head' || x.eye ? 1 : stem[i] === 'neck' ? .35 : 0)), { P, D } = this.home, wide = /pec|trap|lat|deltoid/
    for (let i = 0; i < n; i++) {
      if (i % 2000 === 1999) yield
      const v = [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]], at = [0, 0, 0]; let s = 0, h = 0, free = 0
      for (let j = 0; j < 4; j++) {
        const b = si[i * 4 + j], w = sw[i * 4 + j]; if (!w) continue
        const u = b < P.length ? b : B[b].up, q = add(P[u] || [0, 0, 0], rot(D[u] || Q0, sub(v, B[u].p))); for (let c = 0; c < 3; c++) at[c] += q[c] * w
        s += soft[b] * w; h += isHead[b] * w; if (B[b].sim) free += w; if (stem[b] === 'shin') s += w * .55 * smooth(0, .05, -(q[0] - P[u][0]))
      }
      if (h > .5) { const q = sub(at, P[this.head]); s = Math.max(s, .8 * smooth(.02, .06, Math.abs(q[2])) * smooth(.12, .05, q[1]) * smooth(-.02, .04, q[0])) }
      flesh[i * 4] = Math.min(300, k[id[i]] > 0 ? k[id[i]] : -k[id[i]] * .8);         // light creeps into a narrow hollow as well as around an edge
      flesh[i * 4 + 1] = s * (1 - free); flesh[i * 4 + 2] = h
      let a = [0, 0], b = [0, 0]
      if (free < .5) this.muscles.forEach((m, x) => {
        let w = 0; for (let j = 0; j < 4; j++) if (B[si[i * 4 + j]].ours === m.bone) w += sw[i * 4 + j]
        if (w < .05 && !wide.test(m.name)) return
        const q = sub(at, m.at), d = Math.hypot((q[0] - m.c[0]) / m.r[0], (q[1] - m.c[1]) / m.r[1], (q[2] - m.c[2]) / m.r[2]), e = smooth(1.15, .1, d) * Math.min(1, w * 1.6 + (wide.test(m.name) ? .3 : 0))
        if (e > a[1]) { b = a; a = [x, e] } else if (e > b[1]) b = [x, e]
      })
      mus.set([a[0], a[1], b[0], b[1]], i * 4)
    }
    g.setAttribute('flesh', new THREE.BufferAttribute(flesh, 4)); g.setAttribute('muscle', new THREE.BufferAttribute(mus, 4))
  }

  // how hard each muscle works: bent joints, fists, and limbs that are being thrown
  tense(rig, dt) {
    const q = (n) => rig.q[this.s.index.get(n)], down = (n) => rot(q(n), [0, -1, 0]), up = (n) => rot(q(n), [0, 1, 0]), bend = (a, b) => Math.acos(clamp(dot(a, b), -1, 1)), chest = q('chest'), want = {}, h = Math.max(dt, 1e-3)
    const pace = (name, value) => { const old = this.fast[name] ?? value, v = dt > 0 ? (value - old) / h : 0; if (dt > 0) this.fast[name] = value; return v }
    for (const s of ['R', 'L']) {
      const arm = down('arm' + s), fore = down('fore' + s), hand = down('hand' + s), fist = clamp(bend(hand, rot(q('middle2' + s), [0, -1, 0])) / 2.2), elbow = bend(arm, fore), side = rot(qinv(chest), arm), lift = clamp((side[1] + 1) * .62), ve = pace('e' + s, elbow), va = Math.abs(pace('a' + s, lift))
      want['biceps' + s] = clamp(elbow / 2.1) * .85 + clamp(ve * .05) * .5; want['triceps' + s] = clamp(1 - elbow / .9) * .35 + clamp(-ve * .09) * .9; want['deltoid' + s] = lift * .9 + clamp(va * .1) * .4
      want['flexors' + s] = fist * .8 + clamp(Math.abs(ve) * .05) * .4; want['extensors' + s] = fist * .5 + clamp(bend(fore, hand) / .8) * .6
      want['pec' + s] = clamp(side[0] * .7 + .1) * .8 + clamp(va * .1) * .5; want['trap' + s] = lift * .8 + .15; want['lat' + s] = clamp(1 - lift * 1.2) * .4 + clamp(va * .12) * .5
      const thigh = down('thigh' + s), shin = down('shin' + s), knee = bend(thigh, shin), vk = pace('k' + s, knee), heel = bend(shin, rot(q('foot' + s), [1, 0, 0])) - 1.57
      want['quad' + s] = clamp(knee / 1.3) * .7 + clamp(-vk * .08) * .8; want['ham' + s] = clamp(knee / 2) * .5 + clamp(vk * .08) * .5; want['calf' + s] = clamp(-heel * 1.6 + .15) * .9
    }
    want.abs = clamp(bend(up('root'), up('chest')) * 1.2) * .7 + .15; want.neck = .15
    this.effort = damp(this.effort, this.push || 0, 9, dt)
    this.muscles.forEach((m, i) => { const t = clamp((want[m.name] || 0) + this.effort * .45), a = this.work[i]; this.work[i] = dt > 0 ? damp(a, t, t > a ? 22 : 7, dt) : a; this.swell[i] = this.work[i] * m.amp })
  }

  // ---- what blows and quick moves do to it
  // a wave runs away from a blow: place and way on the resting body, power 0..1.2. Three at a time
  wave(at, way, power) {
    const i = this.slot = ((this.slot ?? -1) + 1) % 3, { uWaveAt, uWaveGo, uWaveDir } = this.u, d = len(way) > 1e-3 ? unit(way) : [0, 0, 0]
    uWaveAt.value[i].set(...at, .0042 + .0085 * power); uWaveGo.value[i].set(0, 1.35 + .5 * power, .085 + .035 * power, .085 + .10 * power); uWaveDir.value[i].set(...d, 0)
  }
  still() { this.mass = null; if (this.u) for (const w of this.u.uWaveAt.value) w.w = 0 }
  // P, D: places and turns of the joints now. Writes how far the flesh of every joint is behind into the third row of the pose
  follow(P, D, pose, dt, real, side) {
    const n = this.bones.length, time = clamp(dt > 0 ? dt : real * .3, 0, .05), { uWaveAt, uWaveGo } = this.u
    for (let i = 0; i < 3; i++) if (uWaveAt.value[i].w > 0) { uWaveGo.value[i].x += time; if (uWaveGo.value[i].x > 1.1) uWaveAt.value[i].w = 0 }
    let sum = 0; for (const w of this.work) sum += w; this.heat = sum / this.work.length
    if (!this.mass || this.side !== side) {
      this.side = side; const place = this.mass; this.mass = place || this.bones.map((b, i) => {
        const m = /^(.*?)(_[rl])?(_top|_mid|_end)?$/.exec(b.name), stem = m[1] + (m[3] || ''), k = LATE[stem]; if (!k) return null
        const to = LATE_AT[stem], src = b.helper ? b.up : i, off = to ? sub(this.bones.find((x) => x.name === to[0] + (m[2] || '')).p, this.bones[src].p).map((x) => x * to[1]) : FRONT[stem] || [0, .05, 0]; return { i, k, off, x: [0, 0, 0], v: [0, 0, 0], t: [0, 0, 0], fresh: true }
      }).filter(Boolean); for (const m of this.mass) m.fresh = true
    }
    const steps = Math.max(1, Math.ceil(time * 300)), h = time / steps, stiff = 2100, slow = 25
    for (const m of this.mass) {
      const t = add(P[m.i], rot(D[m.i], m.off)), o = 8 * n + m.i * 4, jump = len(sub(t, m.t)); if (m.fresh || jump > .45) { m.x = t.slice(); m.v = [0, 0, 0]; m.t = t; m.fresh = false; pose[o] = pose[o + 1] = pose[o + 2] = 0; continue }
      if (time > 0) for (let j = 1; j <= steps; j++) for (let c = 0; c < 3; c++) { const goal = m.t[c] + (t[c] - m.t[c]) * j / steps; m.v[c] += ((goal - m.x[c]) * stiff - (m.v[c] - (t[c] - m.t[c]) / time) * slow) * h; m.x[c] += m.v[c] * h }
      m.t = t; const g = sub(m.x, t), l = len(g), f = m.k / (1 + l / .017); pose[o] = g[0] * f; pose[o + 1] = g[1] * f; pose[o + 2] = g[2] * f
    }
  }
}
