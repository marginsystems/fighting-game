// The steam drop hammer on the right. In the fight it works by itself: lift, hang, fall. For a finisher it lifts to the top, waits a breath and slams.
// Everything is moved with forces in small fixed steps, so the time of the blow is known in advance.
import L from './layout.json'
import D from './hammer.json'

const DROP = L.hammer.drop, STEP = 1 / 240, STEAM = D.run.steam, FAST = Math.sqrt(2 * STEAM * DROP)       // metres a second squared: gravity plus steam on the piston. Speed of the hardest blow

export function createHammer(nodes, U) {
  const ram = nodes.hammer_ram, base = ram ? [ram.position.x, ram.position.y, ram.position.z] : [L.hammer.at[0], L.hammer.at[1] + D.die + D.billet, L.hammer.at[2]]
  const start = () => ({ y: DROP * .92, v: 0, on: 'hang', wait: 2.2, top: DROP * .92, big: false, hold: false, seed: 5, ring: 0, t: 0 })
  let s = start(), rest = 0, heat = .7; U.uBlockAt.value.set(base[0], base[1] - D.billet * .4, base[2]); const glow = () => U.uBlockCol.value.set(1, .36, .10).multiplyScalar(1.5 * heat)
  const dice = (q) => { q.seed = (q.seed * 16807) % 2147483647; return q.seed / 2147483647 }

  // one step of 1/240 s. Returns the speed of a blow, or 0
  function step(q, h) {
    q.t += h; q.ring *= Math.exp(-5.5 * h)
    if (q.on === 'lift') {                                              // steam under the piston: it sticks, jerks free, climbs, and is throttled near the top
      const left = q.top - q.y, max = q.big ? 2.5 : .85, want = Math.min(max, Math.sqrt(Math.max(0, left) * (q.big ? 7 : 1.6)) + .02); q.v += Math.max(-9, Math.min(q.big ? 9 : 2.6, (want - q.v) * 14)) * h; q.y += q.v * h
      if (left < .004) { q.v = 0; q.on = 'hang'; q.wait = q.hold ? 1e9 : q.big ? D.run.pause : 2.0 + 1.6 * dice(q); q.ring = .5 }
    } else if (q.on === 'hang') { if ((q.wait -= h) <= 0) { q.on = 'fall'; q.v = 0 } }
    else if (q.on === 'fall') {
      q.v -= STEAM * h; q.y += q.v * h
      if (q.y <= 0) { const hit = -q.v; q.y = 0; q.ring = Math.max(q.ring, hit / FAST); q.v = hit * D.run.bounce; if (q.v < .22) { q.v = 0; q.on = 'rest'; q.wait = q.big ? 1.6 : 1.1 + .9 * dice(q) } return hit }
    } else if ((q.wait -= h) <= 0) { q.on = 'lift'; q.big = false; q.top = DROP * (.78 + .2 * dice(q)) }
    return 0
  }
  function go(big, hold) { s.hold = hold; s.big = big; if (s.on === 'fall') { s.big = false; s.next = true } else { s.on = 'lift'; s.top = DROP } }
  const strong = (q, hit) => q.big && hit > FAST * .8

  const api = {
    at: [...base],                                                      // where the die meets the steel
    // lifts to the top, waits, slams. Returns the seconds until the blow
    drop() {
      if (s.on === 'hang' && s.hold) { s.hold = false; s.big = true; s.wait = .28 } else go(true, false)
      const q = { ...s }; let t = 0; while (t < 12) { const hit = advance(q); t += STEP; if (strong(q, hit)) break } return t - rest
    },
    // lifts to the top and stays there until drop() or reset(). Returns the seconds until it stands
    lift() { go(true, true); const q = { ...s }; let t = 0; while (t < 12 && !(q.on === 'hang' && q.hold)) { advance(q); t += STEP } return t },
    get heat() { return heat },                                         // glow of the billet, 0..1: jumps up with every blow
    set heat(x) { heat = x },
    get height() { return s.y / DROP },
  }
  // a wish that came during a fall waits for the end of that blow
  function advance(q) { const hit = step(q, STEP); if (q.next && q.on === 'rest') { q.next = false; q.on = 'lift'; q.big = true; q.top = DROP } return hit }

  const out = {
    api, onHit: null,
    update(dt) {
      rest += dt; let n = 0
      while (rest >= STEP && n++ < 120) { rest -= STEP; const hit = advance(s); if (hit > FAST * .3) { heat = Math.min(1, heat + .5 * hit / FAST); out.onHit?.(Math.min(1, (hit / FAST) ** 2) * (s.big ? 1 : .6)) } }
      if (n >= 120) rest = 0
      heat += (.7 - heat) * (1 - Math.exp(-dt * 1.4)); glow()
      if (ram) { const w = s.t * 6.2832; ram.position.y = base[1] + Math.max(0, s.y + (s.on === 'rest' || s.on === 'fall' ? .004 : .0025) * s.ring * Math.abs(Math.sin(w * 13)) + (s.on === 'hang' ? .0015 * Math.sin(w * 3.1) * Math.sin(w * .7) - .0015 : 0)) }
    },
    reset() { s = start(); rest = 0; heat = .7; glow(); if (ram) ram.position.y = base[1] + s.y },
  }
  out.reset(); return out
}
