// Sets the feet on the floor. A take was performed by somebody with other legs, so on our fighters the soles hover or sink by a few centimetres.
// Every take is read once: when does a foot really stand (low and still), and how high is its sole then. That error goes away, and on the way from one stand to the next it fades from one error
// to the other, so a step keeps its shape. While the game runs hip, knee and ankle bring the sole to the height that was found.
import { clamp, qmul, rot, smooth, sub } from '../../math.js'

const SIDES = ['Left', 'Right'], REACH = .9994
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const between = (a, b) => { const l = Math.hypot(...a) * Math.hypot(...b) || 1, w = 1 + (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / l, x = (a[1] * b[2] - a[2] * b[1]) / l, y = (a[2] * b[0] - a[0] * b[2]) / l, z = (a[0] * b[1] - a[1] * b[0]) / l, m = 1 / Math.hypot(x, y, z, w); return [x * m, y * m, z * m, w * m] }

export class Feet {
  constructor(player) {
    const { bones, index } = player; this.player = player
    this.legs = SIDES.map((s) => {
      const [hip, knee, foot, toe] = ['UpLeg', 'Leg', 'Foot', 'ToeBase'].map((n) => index.get(s + n)), end = index.get(s + 'Toe_End'); if (hip === undefined || knee === undefined || foot === undefined || toe === undefined) return null
      // six points of the sole in the resting body, whose soles lie at height 0: heel, ball and tip, inside and outside
      const F = bones[foot].p, T = bones[toe].p, l = Math.hypot(T[0] - F[0], T[2] - F[2]) || 1, f = [(T[0] - F[0]) / l, (T[2] - F[2]) / l], e = end === undefined ? .06 : Math.hypot(bones[end].p[0] - T[0], bones[end].p[2] - T[2])
      const point = (b, along, side) => [b, sub([F[0] + f[0] * along - f[1] * side, 0, F[2] + f[1] * along + f[0] * side], bones[b].p)], under = (b, top) => { for (let k = bones[b].up; k >= 0; k = bones[k].up) if (k === top) return true; return false }, all = bones.map((_, i) => i)
      return { hip, knee, foot, toe, soles: [-1, 1].flatMap((k) => [point(foot, -.05, .025 * k), point(foot, l, .036 * k), point(toe, l + e * .85, .022 * k)]), tail: all.filter((b) => b === foot || under(b, foot)), shin: all.filter((b) => under(b, knee) && b !== foot && !under(b, foot)), thigh: all.filter((b) => under(b, hip) && b !== knee && !under(b, knee)) }
    }); this.ok = this.legs.every(Boolean); this.known = [new WeakMap(), new WeakMap()]      // what was found, per take: played once, played round
  }

  // for every picture of a take and both feet: how far the sole is off (metres), and how firmly the foot stands (0..1)
  steps(take, loop) {
    const known = this.known[loop ? 1 : 0]; if (known.has(take)) return known.get(take)
    const { player: M, legs } = this, N = take.n, B = M.n, off = new Float32Array(N * 2), firm = new Float32Array(N * 2), round = loop ? N - 1 : N, at = (i) => (loop ? ((i % round) + round) % round : clamp(i, 0, N - 1))
    legs.forEach((leg, s) => {
      const chain = []; for (let b = leg.toe; b >= 0; b = M.bones[b].up) chain.unshift(b)
      const spots = [], h = new Float32Array(N)
      for (let i = 0; i < N; i++) {
        const P = {}, D = {}; let up = null, Rup = null
        for (const b of chain) { const o = (i * B + b) * 4, l = [take.q[o], take.q[o + 1], take.q[o + 2], take.q[o + 3]]; if (up === null) { P[b] = [take.p[i * 3], take.p[i * 3 + 1], take.p[i * 3 + 2]]; Rup = l } else { const v = rot(Rup, M.t[b]), p = P[up]; P[b] = [p[0] + v[0], p[1] + v[1], p[2] + v[2]]; Rup = qmul(Rup, l) } D[b] = qmul(Rup, M.home[b]); up = b }
        const pts = leg.soles.map(([b, o]) => { const v = rot(D[b], o); return [P[b][0] + v[0], P[b][1] + v[1], P[b][2] + v[2]] }); spots.push(pts); h[i] = Math.min(...pts.map((p) => p[1]))
      }
      // it stands when a low point of it neither slides nor rises. 30 pictures a second
      let least = Infinity; for (let i = 0; i < round; i++) least = Math.min(least, h[i])
      // The next lap starts one stride further along the floor. Compare neighbours
      // in the same space as Player.sample, even when the rear foot spans the seam.
      const dx = take.p[(N - 1) * 3] - take.p[0], dz = take.p[(N - 1) * 3 + 2] - take.p[2]
      const on = new Uint8Array(N)
      for (let i = 0; i < round; i++) {
        const a = spots[at(i - 1)], b = spots[at(i + 1)]
        const laps = loop ? Number(i === 0) + Number(i === round - 1) : 0
        const rate = !loop && (i === 0 || i === round - 1) ? 30 : 15
        if (h[i] < Math.min(least + .045, .10) && spots[i].some((p, j) =>
          p[1] < h[i] + .02 && Math.abs(b[j][1] - a[j][1]) * rate < .30 &&
          Math.hypot(b[j][0] - a[j][0] + laps * dx, b[j][2] - a[j][2] + laps * dz) * rate < .40
        )) on[i] = 1
      }
      for (let i = 0; i < round; i++) if (on[i] && !on[at(i - 1)] && !on[at(i + 1)] && round > 3) on[i] = 0
      const list = []; for (let i = 0; i < round; i++) if (on[i]) list.push(i)
      for (let i = 0; i < round; i++) {
        firm[i * 2 + s] = (on[at(i - 1)] + 2 * on[i] + on[at(i + 1)]) / 4; if (on[i] || !list.length) { off[i * 2 + s] = on[i] ? h[i] : 0; continue }
        let a = list.filter((k) => k < i).at(-1), b = list.find((k) => k > i); if (loop) { if (a === undefined) a = list.at(-1) - round; if (b === undefined) b = list[0] + round } else { a ??= b; b ??= a }
        off[i * 2 + s] = a === b ? h[at(a)] : h[at(a)] + (h[at(b)] - h[at(a)]) * smooth(0, 1, (i - a) / (b - a))
      }
      if (loop) { off[(N - 1) * 2 + s] = off[s]; firm[(N - 1) * 2 + s] = firm[s] }
    })
    const r = { off, firm, n: N, round, loop }; known.set(take, r); return r
  }
  // between two pictures: [left off, right off, left firm, right firm]
  read(c, f, o) {
    const r = this.steps(c.take, !!c.loop); if (r.loop) f = ((f % r.round) + r.round) % r.round; else f = clamp(f, 0, r.n - 1)
    const i = Math.max(0, Math.min(r.n - 2, Math.floor(f))), u = f - i, j = Math.min(r.n - 1, i + 1); for (let s = 0; s < 2; s++) { o[s] = r.off[i * 2 + s] * (1 - u) + r.off[j * 2 + s] * u; o[2 + s] = r.firm[i * 2 + s] * (1 - u) + r.firm[j * 2 + s] * u } return o
  }

  sole(leg) { const { P, D } = this.player; let low = Infinity; for (const [b, o] of leg.soles) low = Math.min(low, P[b][1] + rot(D[b], o)[1]); return low }
  // foot: what read() gives, k: how much of it is done. Lying and flying bodies keep their legs
  plant(foot, k) {
    const { P } = this.player, hips = P[0][1] / this.player.tall; k *= smooth(.30, .44, hips); if (k < .002 || !this.ok) return
    const off = this.legs.map((l, s) => {
      const high = this.sole(l), left = high - foot[s], to = left - clamp(left, -.045, .045) * foot[2 + s], t = to / .006                   // where it should be after all. The last step to the floor is round, and nothing goes through it
      return clamp((high - (t > 1 ? to : t < -1 ? 0 : (t + 1) * (t + 1) * .0015)) * k, -.16, .16)
    }), both = off[0] > 0 && off[1] > 0 ? Math.min(...off) : off[0] < 0 && off[1] < 0 ? Math.max(...off) : 0
    // what both feet have in common the whole body does. A leg that is too short for its place pulls the hips down a little
    const sink = this.player.low.sink * k; let down = both + sink; this.legs.forEach((l, s) => { const A = P[l.hip], F = P[l.foot], reach = (dist(A, P[l.knee]) + dist(P[l.knee], F)) * REACH, y = A[1] - down - (F[1] - off[s]), flat = Math.hypot(A[0] - F[0], A[2] - F[2]), most = Math.sqrt(Math.max(0, reach * reach - flat * flat)); if (y > most) down += Math.min(y - most, .05) })
    if (down) for (const p of P) p[1] -= down
    this.legs.forEach((l, s) => { const d = off[s] - down + sink * (1 - foot[2 + s]); if (Math.abs(d) > 2e-4) this.bend(l, d) })
  }
  // the ankle goes down by d metres, the knee keeps its direction and the foot keeps its turn
  bend(l, d) {
    const { P, D, R } = this.player, A = P[l.hip].slice(), K = P[l.knee].slice(), F = P[l.foot].slice(), a = dist(A, K), b = dist(K, F), v = [F[0] - A[0], F[1] - d - A[1], F[2] - A[2]], far = Math.hypot(...v), full = a + b, give = .022, c = clamp(far > full - give ? full - give * Math.exp((full - give - far) / give) : far, Math.abs(a - b) + 1e-3, full * .9999), u = v.map((x) => x / far)      // a knee never snaps straight: near its full length the leg gives in softly
    const k = sub(K, A), on = k[0] * u[0] + k[1] * u[1] + k[2] * u[2]; let w = [k[0] - u[0] * on, k[1] - u[1] * on, k[2] - u[2] * on], m = Math.hypot(...w); if (m < 1e-3) { const g = rot(D[l.knee], [1, 0, 0]), q = g[0] * u[0] + g[1] * u[1] + g[2] * u[2]; w = [g[0] - u[0] * q, g[1] - u[1] * q, g[2] - u[2] * q]; m = Math.hypot(...w) || 1 }
    const x = (a * a - b * b + c * c) / (2 * c), y = Math.sqrt(Math.max(0, a * a - x * x)) / m, K2 = [0, 1, 2].map((i) => A[i] + u[i] * x + w[i] * y), F2 = [0, 1, 2].map((i) => A[i] + u[i] * c), q1 = between(k, sub(K2, A)), q2 = between(sub(F, K), sub(F2, K2))
    const turn = (i, q) => { D[i] = put(D[i], qmul(q, D[i])); R[i] = put(R[i], qmul(q, R[i])) }, go = (i, from, to, q) => { const r = rot(q, sub(P[i], from)); for (let j = 0; j < 3; j++) P[i][j] = to[j] + r[j] }
    for (const i of l.thigh) { go(i, A, A, q1); turn(i, q1) } for (const i of l.shin) { go(i, K, K2, q2); turn(i, q2) }
    turn(l.hip, q1); turn(l.knee, q2); for (let j = 0; j < 3; j++) { P[l.knee][j] = K2[j]; const e = F2[j] - F[j]; for (const i of l.tail) P[i][j] += e }
  }
}
const put = (o, v) => { for (let i = 0; i < 4; i++) o[i] = v[i]; return o }
