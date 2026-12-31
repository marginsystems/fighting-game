// The weight behind Dawn Mage's punches, where they land, and what a blow does to her. Only looks: the match has already decided who is hit.
// Local space of her rig: +X to the opponent, Y up, +Z her right. Angles in degrees, lengths in metres.
import { clamp, smooth } from '../src/math.js'

// How the body stands behind the fist at contact. yaw: turn of the shoulders, minus brings the left one forward. lean: forward. go: hips forward and up.
// reach: how much of the arm is stretched, 0 for a bent blow. wind: share of all this she first goes the other way
// after: once the body has let go of the fist it swings on. yaw, lean: of the shoulders, sweep, rise: of the hand, across her and upwards. rest: share of the way back that the body takes, a jab snaps
const BEHIND = {
  1: { side: 'L', yaw: -17, lean: 6, go: [.055, -.022], reach: .985, wind: .55, rest: .42 },
  '-1': { side: 'R', yaw: 30, lean: 9, go: [.085, -.034], reach: .985, wind: .55, rest: .62, after: { yaw: 7, lean: 3, sweep: 9, rise: 0 } },
  3: { side: 'L', yaw: -34, lean: 6, go: [.075, -.036], reach: 0, wind: .75, rest: .70, after: { yaw: -20, lean: 3, sweep: -44, rise: -.05 } },
  '-3': { side: 'R', yaw: 24, lean: -4, go: [.07, .045], reach: 0, wind: .85, rest: .70, after: { yaw: 9, lean: -8, sweep: 10, rise: .17 } },
  4: { side: 'L', yaw: -16, lean: 13, go: [.07, -.075], reach: .985, wind: .45, rest: .46 }
}
const KICKS = { frontKick: 'L', roundKick: 'R' }
const HOLD = 1.6          // steps the body stays behind the fist after contact

export const punchOf = (f) => (f.state === 'attack' && f.def?.hand && f.def.hits.length ? BEHIND[f.def.hand] : null)
export const kickOf = (f) => (f.state === 'attack' && f.def?.hits?.length ? KICKS[f.def.motion] : null)
// the joints that hit, by the names the contact code knows
export function strikes(f, clip) {
  const p = punchOf(f), k = kickOf(f)
  if (p) return p.side === 'L' ? ['LeftHand', 'LeftForeArm'] : ['RightHand', 'RightForeArm']
  if (k) return k === 'L' ? ['LeftFoot', 'LeftLeg'] : ['RightFoot', 'RightLeg']
  if (f.state !== 'attack' || !f.def?.hits?.length) return []
  return (clip?.strikes || []).flatMap((id) => { const s = id.at(-1) === 'L' ? 'Left' : 'Right'; return id.length > 1 ? [s + 'Foot', s + 'Leg'] : [s + 'Hand', s + 'ForeArm'] })
}

// The step of the match that lands a blow shows the pose of the contact, not the one before it. t: what the driver counts, from 0
export const lead = (d, t) => { const at = d.hits?.[0]?.from; return !at ? t : t < at - 1 ? t * at / (at - 1) : Math.min(d.total, t + 1) }

// share of the whole effort at step t of a punch: below zero while she winds up, 1 at contact and a moment longer
export function effort(d, t) {
  const at = d.hits[0].from, x = t / at, wind = x < .62 ? Math.sin(Math.PI * clamp(x / .62)) : 0
  const b = BEHIND[d.hand], left = d.total - at, push = t <= at + HOLD ? clamp((x - .40) / .60) ** 1.7 : 1 - smooth(0, 1, (t - at - HOLD) / Math.max(4, left * (b?.rest ?? .80)))
  const v = (t - at - 1) / left, after = v > 0 && v < .85 ? smooth(0, .30, v) * (1 - smooth(.36, .85, v)) : 0
  return { push, wind, after }
}

// L, R: how far each arm is stretched. ownL, ownR: 1 while that hand goes its own way instead of turning with the trunk. The rest belongs to that hand alone
const still = () => ({ yaw: 0, lean: 0, x: 0, y: 0, L: 0, R: 0, ownL: 0, ownR: 0, sweepL: 0, sweepR: 0, riseL: 0, riseR: 0 })
export class Weight {
  constructor() { this.clear() }
  clear() { this.now = still(); this.from = still(); this.age = 9; this.count = -1; this.press = 0 }
  // f: the fighter of the match, t: step of the move, df: steps since the last picture, real: seconds the blow stands still
  step(f, t, df, real) {
    const p = punchOf(f), id = p ? f.count : 0, w = still()
    if (id !== this.count) { this.count = id; this.from = { ...this.now }; this.age = 0; this.press = 0 }
    this.age += df
    // The punch goes on pressing while both stand still.
    this.press = real > 0 ? this.press + (1 - this.press) * (1 - Math.exp(-real * 16)) : this.press * Math.exp(-df * .3)
    if (p) add(w, p, effort(f.def, t), this.press)
    const left = 1 - smooth(0, 9, this.age)
    // The other hand takes over within four steps, before its punch is out. The last one is let go as slowly as the trunk comes back, so no hand is thrown.
    for (const k in w) w[k] = k.startsWith('own') ? Math.max(w[k] * smooth(0, 4, this.age), this.from[k] * left) : w[k] + this.from[k] * left
    return this.now = w
  }
  // the same at contact, for the question where the fist will be
  peak(f) { const w = still(), p = punchOf(f); if (p) add(w, p, { push: 1, wind: 0 }, 0); return w }
}
function add(w, p, { push, wind, after = 0 }, press) {
  const k = push * (1 + .14 * press) - wind * p.wind
  w.yaw += p.yaw * k; w.lean += p.lean * k; w.x += p.go[0] * k; w.y += p.go[1] * (push + wind * .45)
  w[p.side] += push * p.reach; w['own' + p.side] = 1
  if (after && p.after) { w.yaw += p.after.yaw * after; w.lean += p.after.lean * after; w['sweep' + p.side] += p.after.sweep * after; w['rise' + p.side] += p.after.rise * after }
}

// ---- where the fist belongs on the other body. B: its balls (apart.js) at their place, dir: the way the blow goes, y, z: where the punch comes in
const DENT = .012
function front(B, n, dir, y, z, fat = .02) {
  let best = null; const X = B.xyz
  for (let i = 0; i < n * 4; i += 4) {
    const r = X[i + 3], dy = y - X[i + 1], dz = z - X[i + 2], h = (r + fat) ** 2 - dy * dy - dz * dz; if (h <= 0) continue
    const x = X[i] - dir * Math.sqrt(Math.max(0, r * r - Math.min(r * r, dy * dy + dz * dz))); if (best === null || (x - best) * dir < 0) best = x
  }
  return best
}
// guarded: the arms are in front, so the blow ends on them
export function mark(B, dir, f, y, z, guarded) {
  const hand = f.def.hand, X = B.xyz, level = f.def.hits[0].level, dent = (p) => { p[0] += dir * DENT; return p }
  if (!guarded && hand && level === 'high' && Math.abs(X[1] - y) < .42) {
    const [hx, hy, hz, r] = X
    if (hand === 3) return [hx - dir * r * .72, hy - .015, hz - r * .52]
    if (hand === -3) return [hx - dir * r * .66, hy - r * .62, hz + .01]
    const dy = clamp(y - hy, -.045, .02), dz = clamp(z - hz, -.04, .04)
    return dent([hx - dir * Math.sqrt(r * r - dy * dy - dz * dz), hy + dy, hz + dz])
  }
  if (!guarded && hand === -3 && Math.abs(X[1] - y) < .5) return [X[0] - dir * X[3] * .66, X[1] - X[3] * .62, X[2] + .01]
  const x = front(B, guarded || !hand ? B.list.length : B.core, dir, y, z); return x === null ? null : dent([x, y, z])
}

// g: her body at contact, B: the other one. The fist is lifted or lowered to its mark, the arm does that later in the picture
export function raise(g, B, f) {
  const p = punchOf(f); if (!p) return
  const name = (p.side === 'L' ? 'Left' : 'Right') + 'Hand', X = g.xyz; let k = -1
  g.list.forEach((e, i) => { if (e[4] === name) k = i * 4 })
  const at = k < 0 ? null : mark(B, f.face, f, X[k + 1], X[k + 2], false); if (!at) return
  const dy = at[1] - X[k + 1], dz = at[2] - X[k + 2]
  g.list.forEach((e, i) => { if (e[4] === name) { X[i * 4 + 1] += dy; X[i * 4 + 2] += dz } })
}

// ---- what a blow does to her: every part is a small spring that is thrown and comes back. It moves in the freeze of the hit too, so the body gives way in the very picture of the contact
// [turns a second, damping]
const SPRINGS = { headLean: [2.9, .42], headYaw: [2.7, .44], headRoll: [2.6, .46], lean: [2.1, .52], yaw: [2.2, .5], roll: [2.1, .52], x: [1.9, .62], y: [2.4, .58], hands: [2.2, .55], open: [2.3, .55] }
const THROW = {
  // lean and headLean: forward
  high: { headLean: -36, headYaw: 29, headRoll: 12, lean: -16, yaw: 15, x: -.115, y: -.03, hands: -.12, open: .09 },
  up: { headLean: -42, headYaw: 10, headRoll: 6, lean: -17, yaw: 8, x: -.06, y: .03, hands: -.13, open: .13 },
  mid: { headLean: 19, headYaw: 5, headRoll: 4, lean: 21, yaw: 7, x: -.13, y: -.055, hands: -.09, open: -.03 },
  low: { headLean: 9, headYaw: 5, headRoll: 5, lean: 9, roll: 9, x: -.035, y: -.085, hands: -.07, open: .06 },
  down: { headLean: 28, headYaw: 6, headRoll: 5, lean: 16, x: -.03, y: -.10, hands: -.12, open: .06 },
  block: { headLean: 3, lean: -6, x: -.075, y: -.028, hands: .015, open: -.02 }
}
const TURNS = new Set(['headYaw', 'headRoll', 'yaw', 'roll'])
export class Jolt {
  constructor() { this.at = {}; this.v = {}; this.clear() }
  clear() { for (const k in SPRINGS) this.at[k] = this.v[k] = 0; this.alive = false }
  // how: a name above, a throw and a scene have none and go into the middle. power: about .4 for a jab to 1.4, way: 1 when it comes from the front, side: 1 or -1, the way her head turns
  hit(how, power, way = 1, side = 1) {
    const q = how === 'block' ? .35 + power * .7 : .42 + power * .74
    for (const [k, amp] of Object.entries(THROW[how] || THROW.mid)) {
      const [turns, z] = SPRINGS[k], w = turns * 2 * Math.PI, root = Math.sqrt(1 - z * z), over = Math.exp(-z / root * Math.atan2(root, z))
      const go = amp * q * (TURNS.has(k) ? side : /ean|^x/.test(k) ? way : 1)
      // A second blow throws on from where the first one left the body. It never adds up without an end.
      this.v[k] = clamp(this.v[k] * .35 + go * w / over, -1.7 * Math.abs(amp) * w / over, 1.7 * Math.abs(amp) * w / over)
    }
    this.alive = true
  }
  step(seconds) {
    if (!this.alive) return
    let busy = 0
    for (let left = Math.min(seconds, .1); left > 1e-6; left -= 1 / 240) {
      const h = Math.min(left, 1 / 240)
      for (const k in SPRINGS) { const [turns, z] = SPRINGS[k], w = turns * 2 * Math.PI; this.v[k] += (-w * w * this.at[k] - 2 * z * w * this.v[k]) * h; this.at[k] += this.v[k] * h }
    }
    for (const k in SPRINGS) busy = Math.max(busy, Math.abs(this.at[k]) + Math.abs(this.v[k]) * .05)
    if (busy < 2e-4) this.clear()
  }
}
