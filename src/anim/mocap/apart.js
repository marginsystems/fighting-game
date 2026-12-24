// Keeps two bodies out of each other, whatever they do. Both are made of balls along their bones, so a fist ends on a jaw and a knee on a belly.
// Nothing here changes a pose: the bodies are only moved apart, or the one who strikes a little closer so that the blow really touches.
import { clamp } from '../../math.js'

// from, to, thickness at both ends in metres, how many balls. The chest is wide, so it has three rows
const BODY = [['Head', 'HeadTop_End', .095, .085, 2, .35], ['Neck', 'Head', .062, .062, 1], ['Spine1', 'Neck', .135, .115, 3], ['Hips', 'Spine1', .135, .125, 3]]
const LIMB = [['Shoulder', 'Arm', .07, .066, 2], ['Arm', 'ForeArm', .056, .045, 3], ['ForeArm', 'Hand', .044, .036, 3], ['Hand', 'HandMiddle2', .044, .04, 2], ['UpLeg', 'Leg', .088, .062, 4], ['Leg', 'Foot', .058, .044, 4], ['Foot', 'ToeBase', .046, .038, 2]]
export const TIP = { handR: ['RightHand', 'RightHandMiddle2'], handL: ['LeftHand', 'LeftHandMiddle2'], elbowR: ['RightForeArm'], elbowL: ['LeftForeArm'], footR: ['RightFoot', 'RightToeBase'], footL: ['LeftFoot', 'LeftToeBase'], shinR: ['RightLeg', 'RightFoot'], shinL: ['LeftLeg', 'LeftFoot'], kneeR: ['RightLeg'], kneeL: ['LeftLeg'], head: ['Head'], shoulderR: ['RightArm'], shoulderL: ['LeftArm'], hips: ['Hips'] }

export class Balls {
  constructor(player, big = 1) {
    this.p = player; const ix = player.index, add = (a, b, r0, r1, n, up = 0) => { const i = ix.get(a), j = ix.get(b); if (i === undefined || j === undefined) return; for (let k = 0; k < n; k++) { const t = n === 1 ? .5 : k / (n - 1); this.list.push([i, j, up + (1 - up) * t, (r0 + (r1 - r0) * t) * big, a]) } }
    this.list = []; for (const x of BODY) add(...x); this.core = this.list.length; for (const s of ['Left', 'Right']) for (const [a, b, ...r] of LIMB) add(s + a, s + b, ...r)
    this.xyz = new Float32Array(this.list.length * 4)
  }
  // places in the ring: x of the body, face 1 or -1
  put(x, face) { const P = this.p.P, o = this.xyz; this.list.forEach(([i, j, t, r], k) => { const a = P[i], b = P[j]; k *= 4; o[k] = x + face * (a[0] + (b[0] - a[0]) * t); o[k + 1] = a[1] + (b[1] - a[1]) * t; o[k + 2] = a[2] + (b[2] - a[2]) * t; o[k + 3] = r }); return this }
}

// how far b has to move along dir so that it is clear of a. only: names of the bones of a that count
export function need(a, b, dir, { only = null, far = .6, core = false } = {}) {
  const A = a.xyz, B = b.xyz, end = core ? b.core * 4 : B.length; let most = 0, at = null
  for (let i = 0; i < A.length; i += 4) {
    if (only && !only.includes(a.list[i / 4][4])) continue
    for (let j = 0; j < end; j += 4) { const r = A[i + 3] + B[j + 3], y = A[i + 1] - B[j + 1], z = A[i + 2] - B[j + 2], h = r * r - y * y - z * z; if (h <= 0) continue; const n = Math.sqrt(h) - (B[j] - A[i]) * dir; if (n > most && n < far) { most = n; at = [A[i], A[i + 1], A[i + 2]] } }
  }
  return { most, at }
}
// the space between the striking bones of a and the front of b, seen along dir. Infinity when they pass each other
export function gap(a, b, dir, only, deep = .75) {          // deep: how much it counts that they pass beside each other
  const A = a.xyz, B = b.xyz; let best = Infinity, at = null
  for (let i = 0; i < A.length; i += 4) {
    if (!only.includes(a.list[i / 4][4])) continue
    for (let j = 0; j < B.length; j += 4) { const r = A[i + 3] + B[j + 3] * 1.0, y = A[i + 1] - B[j + 1], z = (A[i + 2] - B[j + 2]) * deep, h = r * r - y * y - z * z; if (h <= 0) continue; const g = (B[j] - A[i]) * dir - Math.sqrt(h); if (g < best) { best = g; at = [B[j] - dir * B[j + 3], A[i + 1], A[i + 2]] } }
  }
  return { gap: best, at }
}

// how much of the way each one gives: share as asked for, but nobody goes through a wall. at: both places, dir: from the first to the second
export const split = (share, at, dir, edge) => { const wall = (i) => Math.abs(at[i]) > edge - .02 && Math.sign(at[i]) === (i ? dir : -dir); return wall(1) ? [1, 0] : wall(0) ? [0, 1] : share }

// Two places, softly corrected. off[i]: metres a fighter stands beside the place of the rules
export class Apart {
  constructor() { this.off = [0, 0]; this.reach = [0, 0] }
  clear() { this.off.fill(0); this.reach.fill(0) }
  fade(df) { for (let i = 0; i < 2; i++) { this.off[i] *= Math.exp(-.13 * df); this.reach[i] *= Math.exp(-.2 * df) } }
  // x: places of the rules, face, balls of both, share: how much of the way each one gives (0..1), df: steps since the last picture, edge: the walls
  solve(x, face, balls, share, df, edge) {
    const dir = x[1] >= x[0] ? 1 : -1; this.fade(df)
    const at = (i) => x[i] + this.off[i] + this.reach[i]; balls[0].put(at(0), face[0]); balls[1].put(at(1), face[1]); const { most } = need(balls[0], balls[1], dir)
    if (most > .002) {
      const s = split(share, [at(0), at(1)], dir, edge), go = Math.min(most, .30); this.off[0] -= dir * go * s[0]; this.off[1] += dir * go * s[1]
    }
    return [at(0), at(1)]
  }
  // a blow landed: the one who strikes stretches the last bit until it touches
  touch(i, g) { if (g > .004 && g < .45) this.reach[i] += g; return this }
}
export { clamp }
