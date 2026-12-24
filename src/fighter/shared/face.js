// The face acts: named moods blend fast and natural, eyes blink and follow the opponent, and the face answers blows and effort by itself.
import { clamp, damp, qy, qz, qmul, chance } from '../../math.js'

const MOODS = {
  neutral: {}, shut: { blinkL: 1, blinkR: 1, brow_down: .55, lips_tight: .4 }, focus: { brow_down: .46, lips_tight: .28, snarl: .06, blinkL: .12, blinkR: .12 }, weary: { brow_down: .30, brow_up: .30, jaw: .20, mouth_wide: .14, blinkL: .22, blinkR: .22 }, effort: { brow_down: .75, snarl: .50, lips_tight: .55, cheek_puff: .10, blinkL: .16, blinkR: .16 }, pain: { brow_down: .85, snarl: .75, mouth_wide: .60, jaw: .30, blinkL: .78, blinkR: .88 },
  shout: { jaw: .95, brow_down: .65, snarl: .45, mouth_wide: .35 }, ko: { jaw: .34, blinkL: .86, blinkR: .80, brow_up: .22 }, rage: { brow_down: 1, snarl: .95, jaw: .32, mouth_wide: .45 }, grin: { smile: .90, brow_down: .35, blinkL: .14, blinkR: .10 }, fear: { brow_up: .95, mouth_wide: .42, jaw: .34, brow_down: .16, open: .30 }, blink: {},
}
const NAMES = ['blinkL', 'blinkR', 'jaw', 'smile', 'snarl', 'brow_up', 'brow_down', 'cheek_puff', 'mouth_wide', 'lips_tight']

// The true shape of an eyeball. at: points of its surface, mid and r: middle and radius of the box around it. The ball sits a little behind the middle of the box and its clear front stands out:
// { back: how far behind, r: radius of the ball, out: how far the front stands out, wide: how far down the side it reaches (radians) }
export function ballOf(at, mid, r) {
  const all = at.map((p) => [p[0] - mid[0], p[1] - mid[1], p[2] - mid[2]]).filter((d) => { const l = Math.hypot(...d); return l > r * .75 && l < r * 1.2 }); let use = all.filter((d) => d[0] < Math.hypot(...d) * .85), back = 0, R = r
  for (const off of [.0012, .0005, .0003]) {             // on a ball the square of the distance is a straight line along the axis of the eye
    let n = use.length, sx = 0, sy = 0, xx = 0, xy = 0; if (n < 16) break; for (const d of use) { const y = d[0] ** 2 + d[1] ** 2 + d[2] ** 2; sx += d[0]; sy += y; xx += d[0] ** 2; xy += d[0] * y }
    const k = (n * xy - sx * sy) / Math.max(n * xx - sx * sx, 1e-12); back = clamp(-k / 2, -.2 * r, .2 * r); R = Math.sqrt(Math.max((sy + 2 * back * sx) / n + back * back, r * r * .5)); use = use.filter((d) => Math.abs(Math.hypot(d[0] + back, d[1], d[2]) - R) < off)
  }
  const front = all.map((d) => { const l = Math.hypot(d[0] + back, d[1], d[2]); return [Math.acos(clamp((d[0] + back) / l, -1, 1)), l - R] }).filter(([a, h]) => a < .5 && h < r * .25), out = Math.max(0, ...front.map(([, h]) => h)); let wide = .3
  if (out > 1e-4) for (const [a, h] of front) if (h > 5e-5 && h < out * .97) wide = Math.max(wide, a / Math.sqrt(1 - h / out))
  return { back, r: R, out, wide: Math.min(.65, wide * 1.12) }
}

export class Face {
  // own: moods that this face shows in its own way
  constructor(meshes, seed = 1, own = {}) { this.moods = { ...MOODS, ...own }; this.meshes = meshes.filter((m) => m.dict); this.x = Object.fromEntries(NAMES.map((n) => [n, 0])); this.v = { ...this.x }; this.rand = chance(seed); this.t = 0; this.room = null; this.level = 0; this.most = 1; this.has = this.meshes.some((m) => m.dict.blinkL !== undefined); this.reset() }
  reset() { this.under = null; this.mood = 'neutral'; this.amount = 0; this.hold = 0; this.flash = null; this.next = 1.5; this.shut = 1; this.deep = 1; this.slow = 1; this.clench = 0; this.look = [0, this.level]; this.wander = [0, 0]; this.rest = [0, 0]; this.dart = .6; this.tick = .3; this.wide = 0; this.lid = 0; this.pupil = .36; this.open = 0; for (const n of NAMES) { this.x[n] = 0; this.v[n] = 0 } }
  set(name, amount = 1) { if (name === 'blink') { this.shut = 0; this.deep = 1; return } if (!this.moods[name]) return; this.mood = name; this.amount = amount; this.hold = 1e9; if (name === 'neutral') this.hold = 0 }
  // the mood that lies under all others while nobody asks for one
  stay(name, amount = 1) { this.under = this.moods[name] ? [name, amount] : null }
  // the eyes snap shut before the head knows what hit it, and open slowly again
  flinch(amount = 1) { this.shut = 0; this.deep = 1; this.slow = 1; this.clench = Math.max(this.clench, .10 + .22 * amount); this.wide = Math.max(this.wide, .5 * amount); this.next = Math.max(this.next, .5) }
  // a mood of its own for a moment: pain after a blow, a shout with one, effort while striking. A mood that was asked for hides only the effort
  react(name, amount, time) { if (this.flash && this.flash.amount * clamp(this.flash.t / .15) > amount) return; this.flash = { name, amount, t: time } }

  // aim: [turn, lift] of the eyes toward the opponent, in the head's own space, radians
  update(dt, aim, work) {
    const h = Math.min(dt, .05), to = {}; this.t += h
    const put = (name, k) => { for (const [n, w] of Object.entries(this.moods[name])) to[n] = Math.max(to[n] || 0, w * k) }
    if (this.hold > 0) put(this.mood, this.amount); else if (this.under) put(...this.under); if (this.hold <= 0 && work > .35) put('effort', clamp((work - .35) * 1.6) * .9)
    if (this.flash) { this.flash.t -= h; if (this.flash.t <= 0) this.flash = null; else if (this.hold <= 0 || this.flash.name !== 'effort') put(this.flash.name, this.flash.amount * clamp(this.flash.t / .15)) }
    // the mouth breathes, brows never stand quite still
    to.jaw = Math.max(to.jaw || 0, .035 + .035 * Math.sin(this.t * 2.4)); to.brow_down = (to.brow_down || 0) + .05 * Math.sin(this.t * 1.7) * Math.sin(this.t * .61) + .10
    for (const n of NAMES) { const w = clamp(to[n] || 0, 0, 1.1), rate = w > this.x[n] ? 26 : n === 'blinkL' || n === 'blinkR' ? 17 : 9; this.x[n] = damp(this.x[n], w, rate, h) }
    this.open = damp(this.open, to.open || 0, 14, h)       // eyes torn open: the lids go above their resting place
    // blinks come unevenly: some are only half, some come twice, tired ones are slow; a long look aside takes one along
    if ((this.next -= h) < 0 && this.shut >= 1) { const x = this.rand(); this.shut = 0; this.deep = x < .22 ? .45 + .3 * this.rand() : 1; this.slow = .85 + .5 * this.rand() * this.rand(); this.next = x > .86 ? .12 + .1 * this.rand() : .9 + 7.5 * this.rand() ** 1.4 }
    let lid = 0; if (this.shut < 1) { const down = this.shut < .34; if (!down && this.clench > 0) this.clench -= h; else this.shut += h / (.19 * this.slow); const u = clamp(this.shut); lid = u < .34 ? u / .34 : 1 - (u - .34) / .66; lid = lid * lid * (3 - 2 * lid) * this.deep } else this.clench = 0
    // the eyes jump, they never slide: small jumps around the target, now and then a longer one, and tiny ones all the time
    if ((this.dart -= h) < 0) { const far_ = this.rand() < .12 ? 2.4 : 1; this.dart = .25 + 1.5 * this.rand() ** 1.5; this.rest = [this.rand.range(-.040, .040) * far_, this.rand.range(-.028, .022) * far_]; if (far_ > 1 && this.rand() < .5) this.next = Math.min(this.next, .05) }
    if ((this.tick -= h) < 0) { this.tick = .10 + .28 * this.rand(); this.wander = [this.rest[0] + this.rand.range(-.007, .007), this.rest[1] + this.rand.range(-.005, .005)] }
    const r = this.room, low = r ? r[0] + .10 : -.35, high = r ? Math.max(low, r[1] - (r[1] - r[0]) * Math.min(this.x.blinkL, this.x.blinkR) - .07) : .30
    for (let i = 0; i < 2; i++) { const to = clamp((aim[i] || 0) + this.wander[i] + (i ? this.level : 0), i ? low : -.55, i ? high : .55), d = to - this.look[i]; this.look[i] += Math.sign(d) * Math.min(Math.abs(d), Math.max(Math.abs(d) * (1 - Math.exp(-55 * h)), .9 * h)) }
    // lids go with the look: down with it, and a little open when it goes up. A blow and rage open the pupil, light and effort close it, it is never quite still
    const lift = this.look[1] - this.level, down = clamp(-lift / .35) * .42, up = Math.max(clamp(lift / .30) * .16, this.open); this.wide = Math.max(0, this.wide - h * .7)
    this.pupil = damp(this.pupil, .35 + .10 * clamp(this.wide + this.x.snarl * .3) - .03 * clamp(work) + .012 * Math.sin(this.t * 1.9) + .008 * Math.sin(this.t * 5.3 + 1), 7, h)
    for (const m of this.meshes) if (m.weights) for (const n in m.dict) { let x = this.x[n]; if (x === undefined) continue; if (n === 'blinkL' || n === 'blinkR') x = Math.max(x, lid * (n === 'blinkL' ? 1 : .97) * this.most, down) - (lid > .02 || x > .1 ? 0 : up); m.weights[m.dict[n]] = x }
    this.lid = this.has ? Math.max(lid, Math.min(this.x.blinkL, this.x.blinkR), down * .6) : 0
  }
  // the room between the resting lids (lidsOf: how far below and above the middle of the ball they leave it open). With it the look turns around the middle
  // of the opening and stops before the pupil hides behind a lid: a head that hangs down does not show two white eyes
  fit(lids) { const m = lids.filter(Boolean).flatMap((l) => { const k = l.edges.length >> 1; return [l.edges[k - 1], l.edges[k]] }), n = m.length; if (!n) return; this.room = [0, 1].map((i) => m.reduce((a, e) => a + e[i], 0) / n); this.level = (this.room[0] + this.room[1]) / 2 + .03; this.look[1] = this.level; this.most = .94 }
  // the turn of an eye in the head
  get gaze() { return qmul(qy(-this.look[0]), qz(this.look[1])) }
}
