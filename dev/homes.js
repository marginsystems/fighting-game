// Finds for every blow the best way home (src/anim/mocap/home.js): await import('/dev/homes.js') in dev/cinema.html?still, then homes(anim, id). tools/anim/homes.mjs asks for all of them and writes the table.
// It plays the end of the blow with the real player, lets go of the take at every step, with every length and into every moment of the stance, and keeps the way in which every hand and foot moves once instead of twice.
import { freeOf } from '../src/anim/mocap/choose.js'

const POINTS = ['LeftFoot', 'RightFoot', 'LeftHand', 'RightHand', 'Head'], EASY = freeOf('idle'), LEAD = 12
const COST = { twice: 1, hang: .45, other: .3, late: .35, early: .3, slide: .1, skate: .5, burst: .8 }          // what each fault of a way weighs, see faults()
const LATE = 9, EARLY = 6          // steps after the rules let go at which the body stands at the latest, and steps before it at the earliest

// centimetres a hand, a foot and the head travel in every step, once the blow is over: at: step of the blow at which the body leaves it, melt: steps into the stance, clock: moment of the stance
// planted: how far the feet on the floor slide, and a foot that carries the body alone must not slide at all
// high: how high the rules have the body in every step of the blow
function way(anim, c, from, { at, melt, clock }, stance, steps, high) {
  anim.cut(); const V = POINTS.map(() => []), planted = []; let old = null
  for (let i = -LEAD; i < steps; i++) {
    const t = from + i; if (t < 0) continue
    if (t < at) anim.play({ name: c.name, key: 'blow', t, blend: 0, df: 1, free: EASY, how: c.how || 'floor', y: high[Math.round(t)] || 0 })
    else anim.play({ name: stance, key: 'home', t: clock + t - at, blend: melt, df: 1, contact: true, free: EASY })
    const now = POINTS.map((n) => anim.P[anim.index.get(n)].slice()); if (old && i >= 0) { now.forEach((p, k) => V[k].push(Math.hypot(p[0] - old[k][0], p[1] - old[k][1], p[2] - old[k][2]) * 100)); planted.push([0, 1].map((s) => (now[s][1] < .13 ? Math.hypot(now[s][0] - old[s][0], now[s][2] - old[s][2]) * 100 * (now[1 - s][1] > .16 ? COST.skate : COST.slide) : 0))) } old = now
  }
  return { V, planted }
}
const round = (v) => v.map((_, i) => { const w = v.slice(Math.max(0, i - 1), i + 2); return w.reduce((a, b) => a + b, 0) / w.length })
// how much a speed rises again after it has fallen: 0 when it goes up once and down once
export function twice(v) { let up = 0, top = 0; for (let i = 1; i < v.length; i++) { up += Math.max(0, v[i] - v[i - 1]); top = Math.max(top, v[i]) } return Math.max(0, up - Math.max(0, top - v[0])) }
// how far a speed stays below what is needed to be home on time: a limb that hangs on the way has to hurry later. 0 for a limb that only gets slower. n: steps until it is there
export function hangs(v, n) { let top = 0; for (let i = 1; i < n; i++) if (v[i] > v[top]) top = i; let sum = 0, left = 0; for (let i = n - 1; i > top; i--) { left += v[i]; sum += Math.max(0, left / (n - i) - v[i] - .4) } return sum }
function faults(r, strikes, end, choice, first) {
  const arrive = choice.at + choice.melt, n = Math.max(4, Math.round(Math.max(arrive, end) - first + 3)); let sum = 0
  r.V.forEach((v, k) => {
    const s = round(v.slice(0, n)), own = strikes.includes(POINTS[k]), cut = Math.max(1, Math.round(choice.at - first)), before = Math.max(...s.slice(0, cut + 1)), after = Math.max(...s.slice(cut), 0); let jerk = 0; for (let i = cut; i < Math.min(s.length, cut + 4); i++) jerk = Math.max(jerk, Math.abs(v[i] - v[i - 1]))
    sum += (twice(s) * COST.twice + hangs(s, Math.min(s.length, Math.round(arrive - first))) * COST.hang) * (own ? 1 : COST.other) + (Math.max(0, after - Math.max(before, 6)) + Math.max(0, jerk - 2.5)) * COST.burst * (own ? 1 : .4)
  })
  const cut = Math.max(0, Math.round(choice.at - first)); sum += [0, 1].reduce((a, s) => a + r.planted.slice(cut).reduce((x, y) => x + y[s], 0), 0)
  return sum + Math.max(0, arrive - end - LATE) * COST.late + Math.max(0, end - EARLY - arrive) * COST.early
}

// at: leave the take at this step and no other, and give the speeds of all points too
// rules: { last: the last step in which it hits, high } from the rules, see tools/anim/homes.mjs
export function homes(anim, id, stance = 'idle', at_ = null, { last = null, high = [] } = {}) {
  const c = anim.clips[id], rest = anim.clips[stance]; if (!c?.strikes?.length || !c.keys || c.keys.length < 3 || !rest) return null
  const strikes = POINTS.filter((n) => c.strikes.some((s) => n === s || (n === 'LeftFoot' && s === 'LeftLeg') || (n === 'RightFoot' && s === 'RightLeg') || (n === 'LeftHand' && s === 'LeftForeArm') || (n === 'RightHand' && s === 'RightForeArm')))
  const first = last ?? c.keys.at(-2)[0], land = Math.max(first + 2, high.findLastIndex((y) => y > .02) + 2), end = c.end, lap = (rest.take.n - 1) / (rest.rate ?? .5), steps = Math.ceil(end - first) + 34, rate = (o) => faults(way(anim, c, first, o, stance, steps, high), strikes, end, o, first)
  const old = { at: end, melt: Math.min(20, 13 + (c.rest || 0) * 1.3), clock: 0 }; let was = 0; for (let k = 0; k < 6; k++) was += rate({ ...old, clock: k * lap / 6 }) / 6          // as it was: any moment of the stance
  let best = { cost: Infinity }; const tops = {}, look = (o) => { if ((at_ !== null && o.at !== at_) || o.at < land || o.at > end - 1 || o.melt < 8 || o.melt > 30) return; const cost = rate(o); if (cost < best.cost) best = { ...o, cost }; if (!(tops[o.at]?.cost <= cost)) tops[o.at] = { ...o, cost } }
  for (let at = at_ ?? land; at < end; at += at_ === null ? 3 : 1e9) for (const melt of [10, 15, 20, 26]) for (let k = 0; k < 8; k++) look({ at, melt, clock: k * lap / 8 })
  // the best four of the coarse search are looked at closely
  for (const start of Object.values(tops).sort((a, b) => a.cost - b.cost).slice(0, 4)) { let near = start; for (const [a, m, k] of [[1, 3, lap / 16], [1, 1, lap / 32]]) { const b = near; for (const x of [-a, 0, a]) for (const y of [-m, 0, m]) for (const z of [-k, 0, k]) { const o = { at: b.at + x, melt: b.melt + y, clock: (b.clock + z + lap) % lap }; if ((x || y || z) && o.at >= land && o.at < end && o.melt > 7 && o.melt < 31 && (at_ === null || !x)) { const cost = rate(o); if (cost < near.cost) near = { ...o, cost } } } } if (near.cost < best.cost) best = near }
  const V = at_ === null ? null : way(anim, c, first, best, stance, steps, high).V.map((v) => v.map((x) => +x.toFixed(1))); anim.cut(); return { V, id, stance, was: +was.toFixed(1), cost: +best.cost.toFixed(1), end, first, way: [Math.round(best.at), Math.round(best.melt), Math.round(best.clock)] }
}
window.homes = homes
