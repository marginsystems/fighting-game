// The face acts: named moods blend fast and natural, eyes blink and follow the opponent, and the face answers blows and effort by itself.
import { clamp, damp, qy, qz, qmul, chance } from '../../math.js'

const MOODS = {
  neutral: {}, effort: { brow_down: .75, snarl: .50, lips_tight: .55, cheek_puff: .10, blinkL: .16, blinkR: .16 }, pain: { brow_down: .85, snarl: .75, mouth_wide: .60, jaw: .30, blinkL: .78, blinkR: .88 },
  shout: { jaw: .95, brow_down: .65, snarl: .45, mouth_wide: .35 }, ko: { jaw: .34, blinkL: .86, blinkR: .80, brow_up: .22 }, rage: { brow_down: 1, snarl: .95, jaw: .32, mouth_wide: .45 }, grin: { smile: .90, brow_down: .35, blinkL: .14, blinkR: .10 }, blink: {},
}
const NAMES = ['blinkL', 'blinkR', 'jaw', 'smile', 'snarl', 'brow_up', 'brow_down', 'cheek_puff', 'mouth_wide', 'lips_tight']

export class Face {
  constructor(meshes, seed = 1) { this.meshes = meshes.filter((m) => m.dict); this.x = Object.fromEntries(NAMES.map((n) => [n, 0])); this.v = { ...this.x }; this.rand = chance(seed); this.t = 0; this.reset() }
  reset() { this.mood = 'neutral'; this.amount = 0; this.hold = 0; this.flash = null; this.next = 1.5; this.shut = 1; this.look = [0, 0]; this.aim = [0, 0]; this.wander = [0, 0]; this.dart = .6; for (const n of NAMES) { this.x[n] = 0; this.v[n] = 0 } }
  set(name, amount = 1) { if (name === 'blink') { this.shut = 0; return } if (!MOODS[name]) return; this.mood = name; this.amount = amount; this.hold = 1e9; if (name === 'neutral') this.hold = 0 }
  // a mood of its own for a moment: pain after a blow, effort while striking. A mood that was asked for wins
  react(name, amount, time) { if (this.flash && this.flash.amount * clamp(this.flash.t / .15) > amount) return; this.flash = { name, amount, t: time } }

  // aim: [turn, lift] of the eyes toward the opponent, in the head's own space, radians
  update(dt, aim, work) {
    const h = Math.min(dt, .05), to = {}; this.t += h
    const put = (name, k) => { for (const [n, w] of Object.entries(MOODS[name])) to[n] = Math.max(to[n] || 0, w * k) }
    if (this.hold > 0) put(this.mood, this.amount); else if (work > .35) put('effort', clamp((work - .35) * 1.6) * .9)
    if (this.flash) { this.flash.t -= h; if (this.flash.t <= 0) this.flash = null; else if (this.hold <= 0 || this.flash.name === 'pain') put(this.flash.name, this.flash.amount * clamp(this.flash.t / .15)) }
    // the mouth breathes, brows never stand quite still
    to.jaw = Math.max(to.jaw || 0, .035 + .035 * Math.sin(this.t * 2.4)); to.brow_down = (to.brow_down || 0) + .05 * Math.sin(this.t * 1.7) * Math.sin(this.t * .61) + .10
    for (const n of NAMES) { const w = clamp(to[n] || 0, 0, 1.1), rate = w > this.x[n] ? 26 : 9; this.x[n] = damp(this.x[n], w, rate, h) }
    if ((this.next -= h) < 0) { this.shut = 0; this.next = 1.4 + this.rand() * 3.6; if (this.rand() < .15) this.next = .22 }
    let lid = 0; if (this.shut < 1) { this.shut += h / .17; const u = clamp(this.shut); lid = u < .38 ? u / .38 : 1 - (u - .38) / .62; lid = lid * lid * (3 - 2 * lid) }
    if ((this.dart -= h) < 0) { this.dart = .35 + this.rand() * 1.4; this.wander = [this.rand.range(-.045, .045), this.rand.range(-.03, .025)] }
    for (let i = 0; i < 2; i++) this.look[i] = damp(this.look[i], clamp(aim[i] + this.wander[i], i ? -.35 : -.55, i ? .30 : .55), 38, h)
    for (const m of this.meshes) for (const [n, i] of Object.entries(m.dict)) { let x = this.x[n]; if (x === undefined) continue; if (n === 'blinkL' || n === 'blinkR') x = Math.max(x, lid * (n === 'blinkL' ? 1 : .97), clamp(-this.look[1]) * .5); m.weights[i] = x }
    this.lid = Math.max(lid, this.x.blinkL * .8)
  }
  // the turn of an eye in the head
  get gaze() { return qmul(qy(-this.look[0]), qz(this.look[1])) }
}
