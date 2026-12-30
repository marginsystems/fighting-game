// A standing take, done deep in the knees: the hips come down, both feet stay where they were performed, the knees open the way the feet point (over a foot in the air the way they were performed),
// the back leans in, and head and arms are turned back so that the eyes and the guard stay up. Works on every picture once, when the takes are loaded.
import { RAD, clamp, cross, dot, len, qaxis, qbasis, qbetween, qinv, qmul, rot, smooth, sub, unit } from '../../math.js'

const pitch = (deg) => qaxis(0, 0, 1, -deg * RAD), frame = (down, hinge) => { const y = unit(down.map((v) => -v)), z = unit(sub(hinge, y.map((v) => v * dot(hinge, y)))); return qbasis(cross(y, z), y, z) }

// top: height of the crown in metres, tilt: degrees the hips lean in, bow: degrees the back adds, back: metres the hips go back, arms: how much of the leaning the arms undo
export function low(player, take, { top = 1.2, tilt = 18, bow = 16, back = .05, arms = .55 } = {}) {
  const { bones, index, t, rest, home, n: B } = player, N = take.n, id = (x) => index.get(x), q = new Float32Array(take.q.length), p = new Float32Array(take.p.length)
  const spine = ['Spine', 'Spine1', 'Spine2'].map(id), neck = [id('Neck'), id('Head')], arm = [id('LeftArm'), id('RightArm')], crown = id('HeadTop_End') ?? id('Head')
  const legs = ['Left', 'Right'].map((s) => { const [hip, knee, foot, toe] = ['UpLeg', 'Leg', 'Foot', 'ToeBase'].map((n) => id(s + n)); if ([hip, knee, foot, toe].includes(undefined)) return null; return { hip, knee, foot, toe, a: len(t[knee]), b: len(t[foot]), thigh: qinv(frame(sub(bones[knee].p, bones[hip].p), [0, 0, 1])), shin: qinv(frame(sub(bones[foot].p, bones[knee].p), [0, 0, 1])), ahead: unit([bones[toe].p[0] - bones[foot].p[0], 0, bones[toe].p[2] - bones[foot].p[2]]) } })
  if (!legs.every(Boolean)) return take          // a body without whole legs stays as it is
  const pose = (i, drop) => {
    const P = [], R = [], P0 = [], R0 = [], L = (b) => { const k = (i * B + b) * 4; return [take.q[k], take.q[k + 1], take.q[k + 2], take.q[k + 3]] }, hold = [take.p[i * 3], take.p[i * 3 + 1], take.p[i * 3 + 2]]
    const put = (b, P, R, l, start) => { const up = bones[b].up; if (up < 0) { P[b] = start; R[b] = l } else { const v = rot(R[up], t[b]); P[b] = [P[up][0] + v[0], P[up][1] + v[1], P[up][2] + v[2]]; R[b] = qmul(R[up], l) } }
    for (let b = 0; b < B; b++) put(b, P0, R0, L(b), hold)
    for (let b = 0; b < B; b++) {
      put(b, P, R, L(b), [hold[0] - back, hold[1] - drop, hold[2]]); if (bones[b].up < 0) R[b] = qmul(pitch(tilt), R[b]); else if (spine.includes(b)) R[b] = qmul(pitch(bow / 3), R[b]); else if (neck.includes(b)) R[b] = qmul(pitch(-(tilt + bow) * .46), R[b]); else if (arm.includes(b)) R[b] = qmul(pitch(-(tilt + bow) * arms), R[b])
      const l = legs.find((l) => l.hip === b); if (l) {
        // two bones between hip and ankle. When the shin leans too far over the foot, the heel comes up and the ball stays
        const way = rot(qmul(R0[l.foot], home[l.foot]), l.ahead), d = unit([way[0], 0, way[2]]), side = [-d[2], 0, d[0]], ball = P0[l.toe], A = P[b]; let lift = 0, F = P0[l.foot], K, h
        // a foot that kicks points up and round, and the knee would swing with it. Its own front, and that of the shin, say where it was
        const high = smooth(.16, .30, F[1]), along = unit(sub(F, P0[b])), own = high && [l.hip, l.knee].reduce((s, k) => { const v = rot(qmul(R0[k], home[k]), [1, 0, 0]); return s.map((x, j) => x + v[j]) }, [0, 0, 0]), front = high && unit(own.map((x, j) => x - along[j] * dot(own, along)))
        for (let k = 0; k < 6; k++) {
          const v = sub(F, A), c = clamp(len(v), Math.abs(l.a - l.b) + .02, (l.a + l.b) * .998), u = unit(v), to = high ? rot(qbetween(along, u), front).map((x, j) => x * high + d[j] * (1 - high)) : d, g = unit(sub(to, u.map((x) => x * dot(to, u)))), x = (l.a * l.a - l.b * l.b + c * c) / (2 * c), y = Math.sqrt(Math.max(0, l.a * l.a - x * x))
          K = [0, 1, 2].map((j) => A[j] + u[j] * x + g[j] * y); h = unit(cross(u, g)); const over = Math.asin(clamp(dot(unit(sub(K, F)), d), -1, 1)) / RAD; if (P0[l.foot][1] > .22) break
          lift = clamp(lift + (over - 34) * .5, 0, 48); const r = rot(qaxis(side[0], side[1], side[2], -lift * RAD), sub(P0[l.foot], ball)); F = [ball[0] + r[0], ball[1] + r[1], ball[2] + r[2]]
        }
        l.now = { thigh: qmul(qmul(frame(sub(K, A), h), l.thigh), rest[b]), shin: qmul(qmul(frame(sub(F, K), h), l.shin), rest[l.knee]), foot: qmul(qaxis(side[0], side[1], side[2], -lift * RAD), R0[l.foot]), toe: R0[l.toe] }; R[b] = l.now.thigh
      }
      for (const l of legs) { if (b === l.knee) R[b] = l.now.shin; if (b === l.foot) R[b] = l.now.foot; if (b === l.toe) R[b] = l.now.toe }
    }
    return { P, R }
  }
  // how far the hips have to come down for the crown to be where it should
  let a = 0, b = .75; const mid = Math.floor(N / 2); for (let k = 0; k < 14; k++) { const m = (a + b) / 2; if (pose(mid, m).P[crown][1] > top) a = m; else b = m }
  for (let i = 0; i < N; i++) { const { P, R } = pose(i, a); p.set(P[0], i * 3); for (let b = 0; b < B; b++) { const up = bones[b].up; q.set(up < 0 ? R[b] : qmul(qinv(R[up]), R[b]), (i * B + b) * 4) } }
  for (let i = 1; i < N; i++) for (let b = 0; b < B; b++) { const k = (i * B + b) * 4, j = k - B * 4; if (q[k] * q[j] + q[k + 1] * q[j + 1] + q[k + 2] * q[j + 2] + q[k + 3] * q[j + 3] < 0) for (let c = 0; c < 4; c++) q[k + c] *= -1 }
  return { ...take, q, p }
}
