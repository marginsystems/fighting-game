// Keeps two bodies out of each other, whatever they do. Both are made of balls along their bones, so a fist ends on a jaw and a knee on a belly.
// Nothing here changes a pose: the bodies are only moved apart, or the one who strikes a little closer so that the blow really touches.
import { clamp } from '../../math.js'

// from, to, thickness at both ends in metres, how many balls. The chest is wide, so it has three rows
const BODY = [['Head', 'HeadTop_End', .095, .085, 2, .35], ['Neck', 'Head', .062, .062, 1], ['Spine1', 'Neck', .135, .115, 3], ['Hips', 'Spine1', .135, .125, 3]]
const LIMB = [['Shoulder', 'Arm', .07, .066, 2], ['Arm', 'ForeArm', .056, .045, 3], ['ForeArm', 'Hand', .044, .036, 3], ['Hand', 'HandMiddle2', .044, .04, 2], ['UpLeg', 'Leg', .088, .062, 4], ['Leg', 'Foot', .058, .044, 4], ['Foot', 'ToeBase', .046, .038, 2]]
export const TIP = { handR: ['RightHand', 'RightHandMiddle2'], handL: ['LeftHand', 'LeftHandMiddle2'], elbowR: ['RightForeArm'], elbowL: ['LeftForeArm'], footR: ['RightFoot', 'RightToeBase'], footL: ['LeftFoot', 'LeftToeBase'], shinR: ['RightLeg', 'RightFoot'], shinL: ['LeftLeg', 'LeftFoot'], kneeR: ['RightLeg'], kneeL: ['LeftLeg'], head: ['Head'], shoulderR: ['RightArm'], shoulderL: ['LeftArm'], hips: ['Hips'] }

// both stand with the same foot in front. Each one keeps a little to one side, so the front feet pass each other instead of running into each other
export const LANE = { sable: -.04, mako: .04 }

const TRUNK = 1.6, LIMBS = .8, SHOVE = .12          // metres apart for each metre inside each other, when a head or trunk is part of it and when only limbs are, and the most in one picture
const DENT = .02, OUT = .06          // in the freeze after a blow: how deep a limb may stay in the other body, and the most in one picture

export class Balls {
  constructor(player, big = 1) {
    this.p = player; const ix = player.index, add = (a, b, r0, r1, n, up = 0) => { const i = ix.get(a), j = ix.get(b); if (i === undefined || j === undefined) return; for (let k = 0; k < n; k++) { const t = n === 1 ? .5 : k / (n - 1); this.list.push([i, j, up + (1 - up) * t, (r0 + (r1 - r0) * t) * big, a]) } }
    this.list = []; for (const x of BODY) add(...x); this.core = this.list.length; for (const s of ['Left', 'Right']) for (const [a, b, ...r] of LIMB) add(s + a, s + b, ...r)
    this.xyz = new Float32Array(this.list.length * 4)
  }
  // places in the ring: x of the body, face 1 or -1
  put(x, face) { const P = this.p.P, o = this.xyz; this.list.forEach(([i, j, t, r], k) => { const a = P[i], b = P[j]; k *= 4; o[k] = x + face * (a[0] + (b[0] - a[0]) * t); o[k + 1] = a[1] + (b[1] - a[1]) * t; o[k + 2] = a[2] + (b[2] - a[2]) * t; o[k + 3] = r }); return this }
}

// how far the two are moved apart along dir in this picture. Only parts that really touch count, and nobody goes much further than the parts are inside each other: what is left follows in the next pictures.
// So two limbs that pass each other do not throw both bodies through the hall, and a leg in a belly is still out after three pictures.
export function press(a, b, dir) {
  const A = a.xyz, B = b.xyz, ca = a.core * 4, cb = b.core * 4, past = a.past || b.past; let most = 0
  for (let i = 0; i < A.length; i += 4) for (let j = 0; j < B.length; j += 4) {
    if (past && ((j >= cb && a.past?.includes(a.list[i / 4][4])) || (i >= ca && b.past?.includes(b.list[j / 4][4])))) continue          // a fist that goes past the arms to the body behind them
    const r = A[i + 3] + B[j + 3], x = (B[j] - A[i]) * dir, y = A[i + 1] - B[j + 1], z = A[i + 2] - B[j + 2], s = y * y + z * z, h = r * r - s; if (h <= 0 || x * x >= h) continue
    const go = Math.min(Math.sqrt(h) - x, (r - Math.sqrt(x * x + s)) * (i < ca || j < cb ? TRUNK : LIMBS)); if (go > most) most = go
  }
  return most
}
// the space between the striking bones of a and the front of b, seen along dir. Infinity when they pass each other
export function gap(a, b, dir, only, deep = .75, n = b.list.length) {          // deep: how much it counts that they pass beside each other, n: only the first balls of b, for a blow that goes past the arms
  const A = a.xyz, B = b.xyz, end = n * 4; let best = Infinity, at = null
  for (let i = 0; i < A.length; i += 4) {
    if (!only.includes(a.list[i / 4][4])) continue
    for (let j = 0; j < end; j += 4) { const r = A[i + 3] + B[j + 3] * 1.0, y = A[i + 1] - B[j + 1], z = (A[i + 2] - B[j + 2]) * deep, h = r * r - y * y - z * z; if (h <= 0) continue; const g = (B[j] - A[i]) * dir - Math.sqrt(h); if (g < best) { best = g; at = [B[j] - dir * B[j + 3], A[i + 1], A[i + 2]] } }
  }
  return { gap: best, at }
}

export const BACK = .05          // metres a step on the way back: nobody is pulled away from the one they have just hit

// the shortest way, seen from the side, that brings a striking bone of a to a part of b: [forward, up, where they touch]. A part it would pass beside in depth is only taken when nothing better is near
export function nearest(a, b, dir, strikes) {
  const A = a.xyz, B = b.xyz; let best = Infinity, out = null
  for (let i = 0; i < A.length; i += 4) {
    if (!strikes.includes(a.list[i / 4][4])) continue
    for (let j = 0; j < B.length; j += 4) {
      const r = A[i + 3] + B[j + 3], z = (B[j + 2] - A[i + 2]) * .75, x = B[j] - A[i], y = B[j + 1] - A[i + 1], l = Math.hypot(x, y) || 1e-6, far = l - Math.sqrt(Math.max(r * r - z * z, r * r * .04)), cost = far + Math.max(0, Math.abs(z) - r); if (cost >= best) continue
      const k = Math.max(0, far) / l, m = A[i + 3] / r; best = cost; out = [x * k * dir, y * k, [A[i] + x * (k + (1 - k) * m), A[i + 1] + y * (k + (1 - k) * m), A[i + 2]]]
    }
  }
  return out
}

// a shock runs through the floor along dir: the foot of b that it reaches first
export function reached(b, dir) {
  const B = b.xyz; let at = null; for (let i = 0; i < B.length; i += 4) if (/Foot$/.test(b.list[i / 4][4]) && (!at || (B[i] - at[0]) * dir < 0)) at = [B[i], B[i + 1], B[i + 2]]
  return at
}

// so far a can go along dir before any part of it runs into b, but for the bones that strike. Parts that are already past each other do not count
export function room(a, b, dir, strikes, n = b.list.length) {
  const A = a.xyz, B = b.xyz, end = n * 4; let best = Infinity
  for (let i = 0; i < A.length; i += 4) { if (strikes.includes(a.list[i / 4][4])) continue; for (let j = 0; j < end; j += 4) { const r = A[i + 3] + B[j + 3], y = A[i + 1] - B[j + 1], z = A[i + 2] - B[j + 2], h = r * r - y * y - z * z; if (h <= 0) continue; const g = (B[j] - A[i]) * dir - Math.sqrt(h); if (g > -.25 && g < best) best = g } }
  return best
}

// how much of the way each one gives: share as asked for, but nobody goes through a wall. at: both places, dir: from the first to the second
export const split = (share, at, dir, edge) => { const wall = (i) => Math.abs(at[i]) > edge - .02 && Math.sign(at[i]) === (i ? dir : -dir); return wall(1) ? [1, 0] : wall(0) ? [0, 1] : share }

// Two places, softly corrected. off[i]: metres a fighter stands beside the place of the rules. reach[i]: metres gone toward the other one so that a blow touches (aim.js), lift[i]: metres a body that flies is moved up or down for the same reason, going[i]: still on the way there, nothing pulls back yet, ahead[i]: makes room for a blow that is about to land (aim.js), land[i]: steps until a falling body is on the floor
export class Apart {
  constructor() { this.off = [0, 0]; this.reach = [0, 0]; this.lift = [0, 0]; this.going = [false, false]; this.ahead = [false, false]; this.land = [Infinity, Infinity] }
  clear() { this.off.fill(0); this.reach.fill(0); this.lift.fill(0); this.going.fill(false); this.ahead.fill(false) }
  fade(df) { for (let i = 0; i < 2; i++) { if (!this.ahead[i]) this.off[i] *= Math.exp(-.13 * df); if (this.going[i]) continue; const r = this.reach[i]; this.reach[i] -= Math.sign(r) * Math.min(Math.abs(r) * (1 - Math.exp(-.2 * df)), BACK * df); this.lift[i] *= Math.max(0, Math.min(Math.exp(-.12 * df), 1 - df / this.land[i])) } }          // nothing is left of the lift when a body meets the floor
  // x: places of the rules, face, balls of both, share: how much of the way each one gives (0..1), df: steps since the last picture, edge: the walls
  solve(x, face, balls, share, df, edge) {
    const dir = x[1] >= x[0] ? 1 : -1; this.fade(df)
    const at = (i) => x[i] + this.off[i] + this.reach[i]; balls[0].put(at(0), face[0]); balls[1].put(at(1), face[1]); const most = press(balls[0], balls[1], dir)
    if (most > .002) {
      const s = split(share, [at(0), at(1)], dir, edge), go = Math.min(most, SHOVE); this.off[0] -= dir * go * s[0]; this.off[1] += dir * go * s[1]
    }
    return [at(0), at(1)]
  }
  // During hit stop the attacker keeps the reach earned on the way in. A wall can still force them back.
  freeze(x, face, balls, attacking, lying, edge) {
    const at = x.map((v, i) => v + this.off[i] + this.reach[i])
    if (lying[0] && lying[1]) return at
    balls.forEach((b, i) => b.put(at[i], face[i]))
    const share = lying[0] ? [0, 1] : lying[1] ? [1, 0] : attacking[0] === attacking[1] ? [.5, .5] : attacking[0] ? [0, 1] : [1, 0]
    const shift = this.out(at, balls, share, edge)
    return at.map((v, i) => v + shift[i])
  }
  // x: where both stand now, returns how far each one goes. A finger's breadth stays, flesh gives way
  out(x, balls, share, edge) {
    const dir = x[1] >= x[0] ? 1 : -1, most = press(balls[0], balls[1], dir) - DENT; if (most <= 0) return [0, 0]
    const s = split(share, x, dir, edge), go = Math.min(most, OUT), way = [-dir * go * s[0], dir * go * s[1]]; this.off[0] += way[0]; this.off[1] += way[1]; return way
  }
  // the height a body is shown at when the rules have it at y
  high(i, y) { return y > 0 ? Math.max(.001, y + this.lift[i]) : y }
}
export { clamp }
