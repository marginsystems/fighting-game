// How matter leaves a blow: sparks, slag, sweat, blood, torn smoke, dust. Every helper throws a handful along a direction, never evenly and never in a circle.
import { WISP, BURST, ROLL, FLAME } from './smoke.js'
import { SWEAT, BLOOD } from './liquid.js'
import { clamp, lerp, smooth } from '../math.js'

export const DUSTY = [.151, .141, .126], SOOT = [.081, .076, .069], ASH = [.102, .0965, .089], STEAM = [.80, .84, .90], SWEATY = [.22, .213, .20], HIDE = [.133, .117, .097], GREY = [.180, .182, .187], PALE = [.195, .186, .170], RUST = [.205, .158, .114], SPRAY = [.235, .262, .300]
// what lies on a floor, light and dark: powder of its own stone, or the sand that the wind blows over planks
const LIES = { stone: [[.152, .176, .205], [.112, .130, .150]], wood: [[.40, .305, .215], [.31, .235, .165]] }
const JET = [.35, 1, 1, .95, .28, .8, .45, -.85, .75, -.8, .62, .6]          // where the air goes that a body squeezes out against a barrier: along the blow, up, how strong

// paved: what the floor of this place is made of, 'stone' or 'wood'. Else it is steel
export function createMatter({ sparks, smoke, liquid, splash, stones, r, few, paved }) {
  let gore = 'full', wet = false, wx = 0, wy = 0, wz = 0; const finger = new Float32Array(16)
  // a way that leaves the blow: a is the angle to its direction, b goes round it. The result is left in wx, wy, wz
  const way = (dx, dy, a, b) => { const c = Math.cos(a), s = Math.sin(a), u = Math.cos(b) * s, w = Math.sin(b) * s; wx = dx * c - dy * u; wy = dy * c + dx * u; wz = w * .75 }
  const bell = () => (r() + r() + r() - 1.5) / 1.5, round = () => r() * 6.283
  const facing = (dx, dy) => { const f = dx < 0 ? -1 : 1; return Math.atan2(dy * f, dx * f) }

  // the dust of a blow takes the colour of what lies on this floor. bite: how much fire nails strike out of it
  const lies = (tint) => { const own = LIES[paved]; return !own ? tint : tint === PALE ? own[0] : tint === DUSTY ? own[1] : tint }, bite = () => paved === 'stone' ? .22 : paved === 'wood' ? 0 : 1

  // matter in a hit stop: how fast it goes t seconds after the blow, and how far its clock has come by then. The same numbers as in update()
  const held = (t) => lerp(1, .26, smooth(.045, .12, t)), passed = (t) => { let s = Math.min(t, .045); for (let a = .045; a < t; a += .01) s += held(a + .005) * Math.min(.01, t - a); return s }

  const m = {
    bell, set gore(v) { gore = v }, get gore() { return gore }, set paved(v) { paved = v }, get paved() { return paved }, set wet(v) { wet = v }, get wet() { return wet },
    // hot sparks of a blow: most go on with it in two or three bundles, some leave across it like sparks from a hammer, few come back
    shower(x, y, z, dx, dy, b, { n = 1, cold = 0, back = false, fork = .22, spread = 1 } = {}) {
      const fine = Math.round(b.fine * n * few), long = Math.round(b.long * n), fat = clamp((b.power ?? 1.1) * 1.3 - .30, .12, 1), tilt = clamp(.55 - (b.power ?? 1.1) * .5, 0, .4), t1 = bell() * .5, t2 = bell() * .8, r1 = round(), r2 = round(), hand = .035 + .055 * Math.min(b.power ?? 1.1, 1.5)          // hand: as wide as the fist or the boot that struck. Lines that all meet in one point are a star
      for (let i = 0; i < fine + long; i++) {
        const big = i >= fine, k = r(); let a, q
        const w = big ? 1.8 : 1; if (k < (big ? .20 : .28)) { a = Math.abs(t1 + bell() * .22 * w) * spread; q = r1 + bell() * .6 * w } else if (k < (big ? .36 : .50)) { a = Math.abs(t2 + bell() * .18 * w) * spread; q = r2 + bell() * .6 * w } else if (k < (big ? .90 : .76)) { a = Math.abs(bell()) * (big ? .85 : 1.15) * spread; q = round() } else if (k < (big ? .98 : .93)) { a = 1.15 + bell() * .7; q = round() } else { a = 1.6 + r() * 1.3; q = round() }
        way(dx, dy, back ? Math.PI - a : a, q); wz += tilt
        const slow = a > 1 && spread < 1.5 ? .30 + r() * .35 : 1, s = b.speed * slow * (big ? .28 + r() ** 1.3 * 1.20 : .14 + .98 * r() ** 1.35), drag = big ? 8 + r() * 3 : 6 + r() * 6, life = (big ? .16 + r() * .34 : .12 + r() ** 2 * .80) * b.life, thick = big ? .0022 + r() ** 3 * .0062 * fat : .0011 + r() * r() * r() * .0032, wait = r() * r() * .045 - .013, o = big ? .05 + r() * r() * .45 * slow : .02 + r() * .10
        const c = round(), h = hand * Math.sqrt(r()), px = x - dy * Math.cos(c) * h, py = y + dx * Math.cos(c) * h, pz = z + Math.sin(c) * h * .7
        sparks.add(px + wx * o, py + wy * o, pz + wz * o + tilt * .12, wx * s, wy * s + (big ? 0 : r() * .8), wz * s, life, thick, drag, big ? .026 + r() * .040 : .011 + r() * .018, big ? .88 + r() * .24 : .66 + r() * .42, cold, wait)
        if (!big && life > .22 && r() < fork) sparks.fork(px, py, pz, wx * s, wy * s, wz * s, life, drag, 4 + Math.floor(r() * 4), .95, cold)
      }
    },
    // steel turned aside: a hard fan in the plane of the picture, eight fingers of different length with gaps between them, and loose sparks everywhere
    fan(x, y, z, dx, dy, n, long, speed) {
      const a0 = Math.atan2(dy, dx); for (let i = 0; i < 8; i++) { finger[i * 2] = a0 + (i - 3.5) / 3.5 * .95 + bell() * .16; finger[i * 2 + 1] = .30 + r() * .70 }
      for (let i = 0; i < (n + long) * few; i++) {
        const big = i < long * few, k = (r() * 8 | 0) * 2, loose = r() < .26, a = loose ? a0 + (r() * 2 - 1) * 1.45 : finger[k] + bell() * .08, t = bell() * .45, v = speed * (loose ? .25 + r() * .5 : finger[k + 1]) * (big ? .75 + r() * .5 : .12 + .95 * r() ** 1.3), o = .03 + r() * (big ? .12 : .05), c = Math.cos(a), s = Math.sin(a)
        sparks.add(x + c * o, y + s * o, z + t * o, c * v, s * v, t * v, big ? .16 + r() * .26 : .10 + r() ** 1.7 * .75, big ? .0026 + r() * r() * .0042 : .0013 + r() ** 3 * .0038, big ? 8 : 7 + r() * 5, big ? .026 + r() * .030 : .010 + r() * .018, .82 + r() * .30, r() < .3 ? .15 : .55 + r() * .45, r() ** 2 * .035 - .022, undefined, .14)          // they keep their heat for as long as the two stand there
      }
    },
    // steel grinds on steel for as long as the two stand still: sparks go on leaving the place in tongues that wander, many at first, then fewer and fewer. They are born and fly in true time while all other matter creeps, so each is given the pace of the moment it is born in. secs: how long
    grind(x, y, z, dx, dy, n, secs, speed, cold = .8, wide = .05) {
      const a0 = Math.atan2(dy, dx); for (let i = 0; i < 4; i++) { finger[i * 2] = a0 + (i - 1.5) * .52 + bell() * .22; finger[i * 2 + 1] = bell() * .55; finger[8 + i * 2] = ((i - 1.5) * .7 + bell() * .35) * wide; finger[9 + i * 2] = bell() * 1.6 * wide }          // each tongue has its own root, and the roots wander: from one fixed point it would be a sparkler
      for (let i = 0; i < n * few; i++) {
        const u = r() ** 1.35, t = u * secs, k = (r() * 4 | 0) * 2, loose = r() < .30, a = loose ? a0 + bell() * 1.7 : finger[k] + finger[k + 1] * u + bell() * .10, f = held(t), tilt = bell() * .5, big = r() < .16
        const v = speed * (loose ? .10 + r() * .45 : .25 + r() ** 1.4 * .85) * (1 - u * .30) / f, life = (.07 + r() ** 1.5 * .22) * f, o = .015 + r() * .05, root = loose ? bell() * wide * 1.3 : finger[8 + k] + finger[9 + k] * u
        sparks.add(x - dy * root + Math.cos(a) * o, y + dx * root + Math.sin(a) * o, z + .03 + tilt * o, Math.cos(a) * v, Math.sin(a) * v, tilt * v, life, big ? .0034 + r() * .0034 : .0010 + r() ** 3 * .0044, (7 + r() * 4) / f, .030 * f / Math.min(f * 2.4, 1), (big ? .90 + r() * .24 : .62 + r() ** 1.5 * .50) - u * .10, r() < .5 * (1 - u) ? cold : 0, passed(t), 9.8 / f, 0)          // many thin orange ones and few white ones: all alike they glitter like confetti when they fly at the lens
      }
    },
    // a barrier of steel that runs away from us and is struck. The place itself throws a torn fan over the tube and on with the blow: how many sparks go a way and how far they get has holes and peaks, so no star stands there. Then the blow runs along the tubes: posts and links of the chain knock one after the other, and what was hot rains down
    rail(x, y, s, p) {
      for (let i = 0; i < 16; i++) finger[i] = i < 8 ? r() ** 1.5 : .22 + r() ** 1.3 * .78; const at = (o, t) => { t = clamp(t, 0, 6.99); const i = t | 0, f = t - i; return lerp(finger[o + i], finger[o + i + 1], f * f * (3 - 2 * f)) }, n = 210 * p * few, long = 34 * few
      for (let i = 0; i < n + long; i++) {
        const big = i < long; let a = 0, t = 0; for (let k = 0; k < 4; k++) { a = .62 + bell() * (r() < .3 ? 2.0 : 1.05); t = (a + 1.6) / 4.4 * 7; if (r() < at(0, t) + .06) break }
        const v = 29 * at(8, t) * (big ? .50 + r() * .65 : .10 + .95 * r() ** 1.6), dz = bell() * .85 + .12, l = Math.hypot(1, dz), dx = s * Math.sin(a) * v / l, dy = Math.cos(a) * v / l, vz = dz * v / l, o = r() * .006, pz = bell() * .26, py = y - r() ** 3 * .16
        const life = big ? .16 + r() * .34 : .14 + r() ** 2 * .72, drag = big ? 5 + r() * 3 : 3.5 + r() * 5; sparks.add(x + dx * o, py + dy * o, pz + vz * o, dx, dy, vz, life, big ? .0020 + r() ** 3 * .0050 : .0011 + r() ** 3 * .0032, drag, big ? .022 + r() * .030 : .010 + r() * .018, big ? .88 + r() * .22 : .68 + r() * .38, r() < .15 ? .3 : 0, r() * r() * .05 - .012)
        if (!big && life > .24 && r() < .3) sparks.fork(x + dx * o, py + dy * o, pz + vz * o, dx, dy, vz, life, drag, 3 + Math.floor(r() * 4), .95, 0)
      }
      for (let i = 0; i < 7; i++) {
        const post = i < 2, z = i === 0 ? -.75 : i === 1 ? .92 : bell() * 1.7, oy = post ? y : y * (i % 2 ? .88 : .65), wait = .012 + Math.abs(z) * .055 + r() * .03, lean = bell() * .9, m = (post ? 26 : 5 + r() * 9) * p * few
        for (let k = 0; k < m; k++) { const a = lean + bell() * (r() < .35 ? 1.9 : .55), v = (post ? 13 : 10) * (.08 + r() ** 1.7), dz = bell() * .9; sparks.add(x - s * .02, oy + bell() * .05, z + bell() * (post ? .22 : .13), -s * Math.sin(a) * v, Math.cos(a) * v, dz * v, .10 + r() ** 2 * .60, .0009 + r() ** 3 * .0030, 3 + r() * 5, .010 + r() * .020, .70 + r() * .40, r() < .3 ? .5 : 0, wait + r() * .035) }          // the links knock along a hand's width, or a tuft stands there like a shuttlecock
      }
      for (let i = 0; i < 80 * p * few; i++) { const v = .8 + r() ** 1.8 * 4.6, a = .30 + r() * 1.5, b = bell() * .8, k = Math.cos(b) * v, z = bell() * 1.7; sparks.add(x - s * .03, i % 3 ? y + bell() * .03 : y * .65, z, -s * Math.cos(a) * k, Math.sin(a) * k, Math.sin(b) * v, .40 + r() * .8, .0013 + r() ** 3 * .0034, 1.1 + r() * 1.3, .014 + r() * .022, .90 + r() * .2, 0, Math.abs(z) * .05 + r() ** 2 * .10, undefined, .2) }
    },
    // what sat on a barrier jumps off along its whole length when somebody hits it, first where the blow lands and then on and on to both sides: rust and soot that slide down from the tubes as a curtain with holes, flakes, drops of water
    shed(x, y, s, p) {
      for (let i = 0; i < 80 * p * few; i++) { const u = r(), z = bell() * 2.0, vx = -s * (.2 + u * u * 2.6), vy = .4 + r() * 2.2, vz = bell() * .5; liquid.add(SWEAT, x - s * .03, y + .03, z, vx, vy, vz, vx * .98, vy * .98, vz * .98, .0009 + r() ** 3 * .0028, .9 + r() * .6, 0, Math.abs(z) * .04 + r() * .03, r() < .3, .2) }
      for (let i = 0; i < 60 * p; i++) { const big = r() ** 2.6, u = r(), z = bell() * 1.5, body = Math.abs(z) < .75, out = (body ? .5 - u * 2.4 : .3 + u * u * 4.4) * (1 - big * .5); stones.add(x - s * r() * .08, i % 3 ? y : y * .65, z, -s * out, (.2 + r() * 2.7) * (body ? .8 : 1), bell() * 1.2 + z * .5, .0032 + big * .0095, 2.4 + r(), { flat: .10 + r() * .22, rust: r() < .75, steel: 1, wait: Math.abs(z) * .05 + r() ** 3 * .16 }) }          // beside the body they leave with the blow: dark flakes before skin look like holes in it
      for (let i = 0; i < 12 * p; i++) {
        const z = (i / 12 - .5) * 3.0 + bell() * .30, near = 1 - Math.min(Math.abs(z) / 2.0, 1), low = i % 3 === 2, k = .5 + r() * .9; smoke.add(i % 4 ? WISP : ROLL, x - s * (.02 + r() * .10), (low ? y * .65 : y) + .02, z, -s * (.1 + r() * .7), (low ? -.3 : -.1) - r() * 1.2, bell() * .4, .55 + r() * .55, .07 + near * .06, (.20 + .22 * near) * k, 1.571 + bell() * .4, bell() * .5, (.60 + .50 * near) * (.6 + r() * .6), ...RUST, 0, { drag: 2.2, lift: -1.2, grow: 4.5, wait: Math.abs(z) * .05 + r() * .03, long: 1.6 + r() * .6, flip: r() < .5, from: r() * 3 | 0 })
      }          // narrow streaks that fall. A wide veil would hide the tubes, the chain and all who stand behind them
    },
    // tiny glowing scale that hangs in the warm air of the blow and goes out one by one
    embers(x, y, z, dx, dy, n, size, cold = 0) {
      for (let i = 0; i < n * few; i++) { way(dx, dy, r() < .7 ? Math.abs(bell()) * 1.1 : r() * 3, round()); const s = size * (1.5 + r() ** 1.5 * 13); sparks.add(x + wx * .06 + bell() * .09, y + wy * .06 + bell() * .09, z + wz * .06 + bell() * .07, wx * s, wy * s + r() * .8, wz * s, .20 + r() ** 1.8 * 1.1, .0009 + r() ** 4 * .0072, 5.5 + r() * 5, .012 + r() * .012, .50 + r() ** 2.2 * .50, cold, r() * .03, 1.0) }          // scale glows orange, only a crumb here and there is white
    },
    // white-hot drops that bounce
    slag(x, y, z, dx, dy, power, n) {
      for (let i = 0; i < n; i++) { way(dx, dy, r() < .7 ? Math.abs(bell()) * 1.0 : 1.3 + bell() * .5, round()); const s = (1.4 + r() ** 1.4 * 5.0) * (.6 + power * .45); sparks.drop(x + wx * .05, y + wy * .05, z + wz * .05, wx * s, wy * s + 1.0 + r() * 2.0, wz * s, .85 + r() * 1.6, .0036 + r() * r() * .0080, 1.0 + r() * .14, r() * .03) }
    },
    // liquid that is flung off, as from a head that is thrown round: a few arcs, each a torn cord of threads with fine drops along it, and loose drops between them. In slow motion one sees every one of them hang there
    whip(kind, x, y, z, dx, dy, n, speed, { arcs = 4, wide = 1, size = 1, loose = .35, up = .5 } = {}) {
      n *= few; const red = kind === BLOOD; for (let a = 0; a < arcs; a++) {
        const a0 = bell() * .75 * wide, turn = (.35 + r() * .75) * (r() < .5 ? -1 : 1) * wide, b0 = bell() * .9, b1 = b0 + bell() * .9, v0 = .25 + r() * .35, v1 = .50 + r() * .55, wave = round(), m = n * (1 - loose) / arcs * (.6 + r() * .8), cord = Math.max(2, Math.round(m * (red ? .11 : .24))), late = r() * .015, open = red ? .030 : .008
        const fling = (t, k) => { const g = a0 + turn * t, h = b0 + (b1 - b0) * t, c = Math.cos(g), s = Math.sin(g), v = speed * k * lerp(v0, v1, t) * (1 + .13 * Math.sin(t * 7 + wave)); wx = (dx * c - dy * s) * Math.cos(h) * v; wy = (dy * c + dx * s) * Math.cos(h) * v + up; wz = Math.sin(h) * .75 * v }
        for (let i = 0; i < m; i++) {
          const long = i < cord, t = long ? (i + r() * .4) / cord : r(), k = 1 + bell() * (long ? .015 : .07), o = .02 + r() * .03; fling(t, k); const tx = wx, ty = wy, tz = wz; if (long) fling(t + (.6 + r()) / Math.max(cord, red ? 8 : 16), k)          // short threads: one that spans the arc breaks into a dashed line
          const f = long ? 1 : .985; liquid.add(kind, x + dx * o + bell() * (long ? open : .02), y + dy * o + bell() * (long ? open * 1.25 : .03), z + bell() * (long ? open + .007 : .05), wx, wy, wz, tx * f, ty * f, tz * f, size * (long ? (red ? .0005 + r() ** 3 * .0020 : .0014 + r() * r() * .0018) * (1.3 - t * .6) : red ? .0007 + r() ** 5 * .0036 : .0006 + r() ** 4 * .0029), .6 + r() * .9, long ? (red ? 4 : 7) + r() * 6 : 0, late + r() * .006, red || r() < .3, long ? .35 : .2)
        }
      }
      for (let i = 0; i < n * loose; i++) { way(dx, dy, Math.abs(bell()) * 1.05 * wide, round()); const k = r(), s = speed * (.10 + k ** 1.5 * 1.0), o = r() * .06; liquid.add(kind, x + wx * o, y + wy * o + bell() * .04, z + bell() * .06, wx * s, wy * s + up, wz * s, wx * s * .985, wy * s * .985 + up, wz * s * .985, size * (red ? .0007 + (r() * .75 + k * .25) ** 6 * .0044 : .0006 + r() ** 5 * .0028), .5 + r() * .8, 0, r() * .03, red || r() < .3, .2) }
    },
    // sweat torn off the skin
    sweat(x, y, z, dx, dy, n, speed) { this.whip(SWEAT, x, y, z, dx, dy, n, speed, { arcs: 2 + (n / 45 | 0), size: 1.4, loose: .5, up: .9 }) },
    // blood that a blow tears off. With blood off, sparks and dark dust take its place. hard: 1 to 2, how hard the blow is: its sheets are faster and already out of the wound when the picture stands still
    blood(x, y, z, dx, dy, n, speed, hard) {
      if (gore === 'off') { for (let i = 0; i < n * 3; i++) { way(dx, dy, Math.abs(bell()) * .8, round()); const s = speed * (.4 + r()); sparks.add(x, y, z, wx * s, wy * s + r(), wz * s, .15 + r() * .35, .0024, 4, .022, .9) } smoke.add(WISP, x, y, z + .1, dx * 1.6, dy * 1.6, .1, .6, .08, .34, round(), r() - .5, .30, ...SOOT); return }
      if (gore === 'low') n = Math.ceil(n * .4)
      const last = hard > 1.85 && gore !== 'low', sheets = n > 19 ? 4 : n > 11 ? 3 : n > 5 ? 2 : 1; for (let i = 0; i < sheets; i++) { const main = last && i < 2; way(dx, dy, i ? .25 + r() * .45 : r() * .2, round()); const o = i ? .035 : 0; splash.add(BLOOD, x + dx * .02 + bell() * o, y + dy * .02 + bell() * o, z + .04 + bell() * o, wx, wy, wz, (2.2 + Math.min(speed, 12) * .30) * hard * (i ? .60 + r() * .30 : .90 + r() * .25), { wide: main ? .95 + r() * .35 : .55 + r() * .55, turn: main ? .35 : 1, which: i ? -1 : r() < .3 ? 4 : -1, wait: i * .012 - (hard - 1) * .045, life: main ? .75 + r() * .25 : .45 + r() * .25, pace: main ? .50 + r() * .20 : .65 + r() * .55, stain: i > 1 ? 0 : (.07 + Math.min(n, 22) * .010) * (i ? .55 : 1) * (.8 + r() * .4) }) }          // torn sheets that become threads and drops. With the last blow of a match it is not left to chance: two of them are wide, face the viewer and tear slowly
      this.whip(BLOOD, x, y, z, dx, dy, Math.min(n, 16) * 18, Math.min(speed, 13), { arcs: 1 + Math.round(Math.min(n, 12) / 5), size: 1.5, loose: .6 })
    },
    // blood under pressure out of a cut: it does not burst, it is pumped. Three to seven pushes, each a narrow brush of threads that the next one follows on nearly the same way, and beside them jets that sway, grow weaker and break into drops. k: how hard, .3 to 1.4
    spurt(x, y, z, dx, dy, dz, k) {
      if (gore === 'off') return this.blood(x, y, z, dx, dy, Math.round(3 + k * 13), 3 + k * 6, 1); k = Math.min(gore === 'low' ? k * .4 : k, 1.4)
      const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; const w = Math.hypot(dx, dz), sx = w > .05 ? -dz / w : 1, sz = w > .05 ? dx / w : 0, tx = -sz * dy, ty = sz * dx - sx * dz, tz = sx * dy, hard = 3.8 + k * 2.8, jets = 2 + Math.round(k), n = Math.round((9 + k * 6) * few), lean = bell() * .8, cl = Math.cos(lean), sl = Math.sin(lean), pushes = Math.round((3 + k * 3) * Math.max(few, .6))
      for (let i = 0; i < pushes; i++) {
        const a = bell() * (.10 + i * .07), b = bell() * (.10 + i * .07); splash.add(BLOOD, x, y, z, dx + sx * a + tx * b, dy + ty * b, dz + sz * a + tz * b, hard * (1.08 - i * .13) * (.85 + r() * .30), { wide: .22 + r() * r() * .34, turn: .5, wait: i * (.026 + r() * .018), life: .50 + r() * .30, pace: .66 + r() * .44, stain: i ? 0 : .05 + k * .06 })
      }
      for (let j = 0; j < jets; j++) {
        const at = (j + .2 + r() * .6) / jets * 2 - 1, o = at * (.04 + k * .04), px = x + o * (sx * cl + tx * sl), py = y + o * ty * sl, pz = z + o * (sz * cl + tz * sl), v0 = hard * (.55 + r() * .60), a0 = at * .16 + bell() * .14, b0 = bell() * .16, wa = round(), wb = round(), last = .05 + k * .04 + r() * .03, thick = .0018 + k * .0012 + r() * .0014
        for (let i = 0; i < n; i++) {
          const t = i / n, v = v0 * (.62 + .38 * Math.abs(Math.sin(t * 9 + wa))) * (1 - t * .5), a = a0 + .10 * Math.sin(t * 9 + wa), b = b0 + .10 * Math.sin(t * 8 + wb), ux = dx + sx * a + tx * b, uy = dy + ty * b, uz = dz + sz * a + tz * b, wait = t * last + r() * .002, tail = .74 + r() * .14
          liquid.add(BLOOD, px, py, pz, ux * v, uy * v + .25, uz * v, ux * v * tail, uy * v * tail + .25, uz * v * tail, thick * (.6 + r() * .8) * (1.15 - t * .5), .55 + r() * .8, 2.5 + r() * 5, wait, true, .30)
          for (let q = r() < .5 ? 2 : 1; q > 0; q--) { const f = v * (.45 + r() * .85), g = bell() * .30, u = bell() * .30, vx = (ux + sx * g + tx * u) * f, vy = (uy + ty * u) * f, vz = (uz + sz * g + tz * u) * f; liquid.add(BLOOD, px, py, pz, vx, vy + .25, vz, vx * .985, vy * .985 + .25, vz * .985, .0008 + r() ** 4 * .0044, .5 + r() * .8, 0, wait, r() < .5, .2) }
        }
      }
    },
    // what stays in the air near the bodies while time crawls: slow drops that shine, and scale that glows on
    hang(x, y, z, dx, dy, wet) { this.whip(SWEAT, x, y, z, dx, dy + .25, 190 * wet, 4.6, { arcs: 6, size: 1.5, wide: 1.4, loose: .4, up: .7 }); this.embers(x, y, z, dx, dy, 70, .42) },
    // out of a mouth on its way from a to b, along f, with the speed v of the head: mostly fine drops, some short threads, few heavy ones. red: how much of it is blood
    spit(ax, ay, az, bx, by, bz, fx, fy, fz, vx, vy, n, speed, red, step) {
      if (gore === 'off') red = 0; else if (gore === 'low') red *= .4; const l = Math.hypot(fx, fy, fz) || 1; fx /= l; fy /= l; fz /= l; const w = Math.hypot(fx, fz) || 1, sx = -fz / w, sz = fx / w, tx = -sz * fy, ty = sz * fx - sx * fz, tz = sx * fy
      for (n = Math.floor(n * few + r()); n > 0; n--) {
        const k = r(), long = r() < .22, kind = r() < red ? BLOOD : SWEAT, a = Math.abs(bell()) * (long ? .42 : .70), q = round(), c = Math.cos(a), p = Math.sin(a) * Math.cos(q), t = Math.sin(a) * Math.sin(q) * .8, s = speed * (1 - a * .45) * (.16 + r() ** 1.5 * 1.0), e = long ? .80 + r() * .15 : .975 + r() * .024
        const dx = (fx * c + sx * p + tx * t) * s, dy = (fy * c + ty * t) * s, dz = (fz * c + sz * p + tz * t) * s, u = (r() - .5) * .8
        liquid.add(kind, ax + (bx - ax) * k + bell() * .012, ay + (by - ay) * k + bell() * .008, az + (bz - az) * k + bell() * .012, dx + vx, dy + vy + .2, dz, dx * e + vx, dy * e + vy + .2 + (long ? u : 0), dz * e, (kind === BLOOD ? 2 : 1.3) * (long ? .0012 + r() * r() * .0016 : .0009 + r() ** 3 * .0026), .5 + r() * .8, long ? 4 + r() * 6 : 0, k * step, kind === BLOOD, long ? .6 + r() * .6 : .5)
      }
    },
    // smoke torn along the blow: one breath behind the bodies that burns at first, a thinner one in front
    jet(x, y, z, dx, dy, size, heat, solid, tint = DUSTY, late = 0, stay = 1) {
      const f = dx < 0, a = facing(dx, dy), small = size < .4, life = (small ? .10 + size * .14 : .27 + size * .20 + Math.max(size - 1.5, 0) * .35) * stay; if (tint === DUSTY) tint = ASH; if (small) solid *= .6
      smoke.add(BURST, x - dx * size * .10, y - dy * size * .10, z - .45, dx * 2.4, dy * 2.4 + .1, 0, life, size * (small ? .70 : 1.10), size * (small ? 2.0 : 1.45), a + bell() * .14, 0, solid, ...tint, heat, { flip: f, drag: 5, lift: .25, grow: small ? 6 : 20, from: 1, real: small, long: 1.15, hold: heat > 2, wait: late })
      // more of it further out, one after the other: most with the blow, two across it. The further one leaves the way of the blow, the smaller, longer and cooler it is: tongues that hang on the one fire, never a second blast beside it
      if (size > .5) for (let i = 0; i < 7; i++) {
        const s = i % 2 ? -1 : 1, k = i < 5 ? 0 : 1, off = k ? .95 : i / 4; way(dx, dy, s * (k ? .75 + r() * .35 : .08 + i * .13 + r() * .14), 0); const o = size * (k ? .16 : .10 + r() * .30), v = 3.6 - off * 1.4
        smoke.add(BURST, x + wx * o, y + wy * o, z - .30 - i * .06, wx * v, wy * v, 0, life * (.70 + r() * .40), size * (.50 - off * .20), size * (.92 - off * .42 + r() * .30), facing(wx, wy) + bell() * .35, 0, solid * .85, ...tint, heat * (k ? .30 : 1 - off * .40 - r() * .15), { flip: wx < 0, drag: 5, lift: .3, grow: 15, from: (r() * 3 | 0) + (off > .6 ? 2 : 0), wait: late + o * .022, long: 1.10 + off * .70 + r() * .25, hold: heat > 2 })
      }
      if (size > .4) smoke.add(WISP, x + dx * size * .2, y + dy * size * .2, z + .28, dx * 2.4, dy * 2.4 + .2, 0, .26 + size * .12, size * .10, size * .46, round(), bell(), solid * .22, ...tint, 0, { flip: f, drag: 5, lift: .25, grow: 9 })
    },
    // the place itself burns on in front of the bodies while they stand still: a few short tongues that lick along the blow, in true time, and never two of them alike
    lick(x, y, z, dx, dy, size, life, heat) {
      for (let i = 0; i < 3; i++) { way(dx, dy, i ? (i % 2 ? -1 : 1) * (.45 + r() * .55) : r() * .2, 0); const k = size * (i ? .50 + r() * .25 : 1); smoke.add(FLAME, x + wx * .04, y + wy * .04, z + .20 + i * .03, wx * 1.7, wy * 1.7 + .15, 0, life * (i ? .75 + r() * .35 : 1.15), k * .42, k, facing(wx, wy) + bell() * .3, 0, .42, ...ASH, heat * (i ? .85 : 1), { flip: wx < 0, drag: 7, lift: .35, grow: 12, from: i ? 2 : 1, real: true, near: .25, long: 1.35 }) }
    },
    // rags of smoke that roll away from the blow: many with it, a few across, gaps between them, no two alike
    rags(x, y, z, dx, dy, n, size, solid, tint = ASH) {
      if (tint === DUSTY) tint = ASH
      for (let i = 0; i < n; i++) {
        const k = r(), a = k < .55 ? Math.abs(bell()) * .9 : k < .9 ? 1.15 + bell() * .5 : 2.2 + bell() * .5; way(dx, dy, a, round()); const s = size * (1.6 + r() * r() * 8.5), front = wz > .25, big = .5 + r() * 1.0
        const puff = i % 3 > 0; smoke.add(puff ? BURST : WISP, x + wx * .08, y + wy * .08, z + wz * .10 + (front ? .25 : -.25), wx * s, wy * s, wz * s, .38 + r() * .55, .10 * size * big, (.30 + r() * .32) * size * big, puff || r() < .5 ? facing(wx, wy) + bell() * .8 : round(), bell() * (puff ? .8 : 2.4), solid * (.5 + r() * .6) * (front ? .28 : 1), ...tint, puff && i % 2 && !front && n > 6 ? .7 : 0, { drag: 5.5 + r() * 3, lift: .10 + r() * .18, flip: wx < 0, wait: r() * .02, grow: 6, from: puff ? 5 + r() * 5 | 0 : r() * 5 | 0 })
      }
    },
    // a body against a barrier on side s: the air between back and steel is squeezed out in four jets that carry rust and dust with them, over the tube, under it, on into the crowd and a little back into the hall. None is as long or as thick as the next, and in half a second they are gone
    plates(x, y, s, p, tint = RUST) {
      for (let j = 0; j < 4; j++) {
        const a = JET[j * 3] + bell() * .22, b = JET[j * 3 + 1] + bell() * .22, l = Math.hypot(a, b), k = JET[j * 3 + 2] * (.75 + r() * .5) * p, dx = s * a / l, dy = b / l, n = j < 2 ? 4 : 3
        for (let i = 0; i < n; i++) {
          const far = (i + .4 + r() * .5) / n, lean = bell() * .35, vx = (dx - dy * lean) * k * (1.5 + far * 8.5), vy = (dy + dx * lean) * k * (1.5 + far * 8.5), puff = i % 3 !== 1; smoke.add(puff ? BURST : WISP, x + dx * .05, y + dy * .06, i % 2 ? .10 + r() * .16 : -.10 - r() * .30, vx, vy, bell() * .7, .24 + r() * .24, .08, (.24 + far * .32) * (.7 + k * .4) * (.8 + r() * .4), facing(vx, vy) + bell() * .4, bell() * .8, (1.05 - far * .45) * (i % 2 ? .62 : 1), ...tint, 0, { flip: vx < 0, drag: 6 + r() * 2, lift: .1, grow: 11, from: puff ? 2 + r() * 5 | 0 : r() * 4 | 0, wait: far * .012, long: 1.25 + r() * .5 })
        }
      }
    },
    // a guard holds: the air between it and what struck it is squeezed out as dust, over the arm and under it, back to where the blow came from
    squeeze(x, y, z, dir, hard) {
      smoke.add(BURST, x, y, z - .25, -dir * .8, .4, 0, .16 + hard * .08, .12, .22 + hard * .26, facing(-dir, .4) + bell() * .3, 0, .5, ...GREY, .5 + hard, { flip: dir > 0, drag: 5, grow: 9, from: 2 })          // what burns stays at the place itself
      for (let i = 0; i < 4; i++) { const s = i % 2 ? -1 : 1, vx = -dir * (.5 + r() * 1.3), vy = s * (1.2 + hard * 2.2) * (.7 + r() * .6), back = i < 2; smoke.add(i < 3 ? BURST : WISP, x - dir * .05, y + s * .06, z + (back ? -.20 : .10), vx, vy, bell() * .5, .24 + hard * .22, .08, (.24 + hard * .34) * (back ? 1 : .7) * (.8 + r() * .4), facing(vx, vy) + bell() * .3, 0, back ? .85 : .40, ...GREY, 0, { flip: vx < 0, drag: 5.5, lift: .15, grow: 10, from: 2 + r() * 4 | 0, long: 1.25 + r() * .5 }) }
    },
    // steam of sweat
    mist(x, y, z, dx, dy, n, size, solid) { for (let i = 0; i < n; i++) smoke.add(WISP, x + dx * .1, y + bell() * .08, z + (i % 2 ? .30 : -.25), dx * (2 + r() * 6.0), dy * 3 + r() * .7, bell() * .5, .32 + r() * .32, size * .35, size * (.8 + r() * .7), round(), bell() * 2, solid, ...SWEATY, 0, { drag: 6, grow: 7 }) },
    // a sole that is driven over the floor. f: which way, s: how fast, from a to b since the last picture. It ploughs the dust before it, which shoots out low ahead of the heel, brakes and stays behind as a torn track; its nails strike sparks out of steel, out of stone only a few, and it throws up the wet that lies there. nails: how much steel is under it. q keeps what is still owed, so that it is the same at every number of pictures
    skid(q, ax, az, bx, bz, f, s, t, nails = 1) {
      const k = clamp((s - .7) / 3.3, 0, 1), way = Math.hypot(bx - ax, bz - az) * Math.min(1, 6 / s); q.dust += way * (12 + 34 * k) * Math.max(few, .6) * (wet ? .45 : 1); q.fire += way * 460 * k * few * nails * bite(); q.wet += way * (wet ? 330 : 80) * few
      for (; q.dust >= 1; q.dust--) { const u = r(), front = r() < .4, torn = r() < .55, v = Math.min(s, 6) * (.35 + r() ** 1.5 * 1.35); smoke.add(torn ? WISP : ROLL, ax + (bx - ax) * u + f * r() * .14, 0, az + (bz - az) * u + (front ? .06 + r() * .08 : -.10 - r() * .14), f * v, 0, (front ? 1 : -1) * (.10 + r() * .8) * (.4 + k), .30 + r() ** 2 * .75, .06 + r() * .06, (.24 + r() ** 1.7 * .50) * (.55 + k * .65) * (torn ? 1 : 1.25), 0, 0, Math.min((front ? .60 : 1.7) * (paved ? 1.2 : 1) * (.35 + k * .75) * (.6 + r() * .6), 1.15) * (wet ? .55 : 1), ...(wet ? SPRAY : lies(PALE)), 0, { low: true, flip: f < 0, drag: 5.5 + r() * 2, grow: 8, from: torn ? 3 : r() * 4 | 0, wait: u * t }) }
      for (; q.fire >= 1; q.fire--) { const u = r(), h = r(), long = h > .88, g = r() < .85 ? f : -f, a = .04 + r() ** 1.7 * .85, b = bell() * .9, v = (long ? 5 + r() * 8 : .5 + h ** 3 * 7) * (.5 + k * .7), c = Math.cos(a) * v; sparks.add(ax + (bx - ax) * u + bell() * .05, .012 + r() * .015, az + (bz - az) * u + bell() * .05, g * Math.cos(b) * c, Math.sin(a) * v, Math.sin(b) * c, long ? .14 + r() * .26 : .07 + r() ** 2.4 * .6, long ? .0016 + r() ** 2 * .0032 : .0007 + r() ** 4 * .0030, long ? 3 + r() * 2 : 2.2 + r() * 4.5, long ? .016 + r() * .030 : .006 + r() ** 1.5 * .020, long ? .80 + r() * .28 : .46 + r() ** 1.5 * .58, 0, u * t) }
      for (; q.wet >= 1; q.wet--) { const u = r(), a = .10 + r() * r() * 1.0, b = bell() * 1.1, v = (.8 + r() ** 1.5 * 3.2) * (.5 + k * .8), c = Math.cos(a) * v; liquid.add(SWEAT, ax + (bx - ax) * u + bell() * .04, .015, az + (bz - az) * u + bell() * .05, f * Math.cos(b) * c, Math.sin(a) * v, Math.sin(b) * c, f * Math.cos(b) * c * .97, Math.sin(a) * v * .97, Math.sin(b) * c * .97, .0009 + r() ** 4 * .0022, .3 + r() * .5, 0, u * t, false, .3) }
    },
    // the load of a blow that somebody holds goes down through the legs: under this sole dust is pressed out to both sides, more of it the way of the blow, and grit jumps. big: 1 for a heavy blow, more for a super
    press(x, z, f, big) {
      if (wet) { m.gush(x, z, f, .55 * big, .52 + big * .18, .06); m.gush(x, z, -f, .30 * big, .44 + big * .14, .06) }
      for (let i = wet ? 5 : 0; i < 5; i++) { const s = i < 3 ? f : -f, torn = r() < .5, v = (1.6 + r() * 3.6) * big * (s === f ? 1 : .7), front = r() < .35, size = (.24 + r() * .30) * big; smoke.add(torn ? WISP : ROLL, x + s * (.06 + r() * .10), 0, z + (front ? .08 : -.12) + bell() * .06, s * v, 0, (front ? 1 : -1) * r() * 1.1, .36 + r() * .40, size * .3, size * (torn ? 1.1 : 1.45), 0, 0, Math.min((front ? .55 : 1.5) * (.6 + r() * .6) * big, 1.15), ...lies(PALE), 0, { low: true, flip: s < 0, drag: 6 + r() * 2, grow: 9, from: torn ? 3 : r() * 3 | 0, wait: r() * .015 }) }
      for (let i = 0; i < 26 * big * few * Math.min(bite() * 5, 1); i++) { const s = r() < .65 ? f : -f, a = .15 + r() ** 1.5 * 1.1, b = bell() * 1.3, v = (.8 + r() ** 1.6 * 3.6) * big, c = Math.cos(a) * v; sparks.add(x + s * r() * .10, .012, z + bell() * .06, s * Math.cos(b) * c, Math.sin(a) * v, Math.sin(b) * c, .12 + r() ** 2 * .5, .0008 + r() ** 3 * .0026, 3 + r() * 3, .012 + r() * .016, (paved ? .12 : .42) + r() ** 1.5 * (paved ? .3 : .5), 0, r() * .02) }
    },
    // rain lies on this floor: what strikes it drives the water out to side s. Low torn sheets that open and break, before them and over them drops of every size, each with a way of its own, and behind them a thin breath of spray. n: how much, big: how fast, wide: half the length of what falls
    gush(x, z, s, n, big, wide = .10) {
      for (let i = 0; i < 4.2 * n * Math.max(few, .5); i++) { const a = .14 + r() ** 1.3 * .95, b = bell() * .8, c = Math.cos(a), v = (3.4 + r() * 6.4) * big * (1.15 - a * .4); splash.add(SWEAT, x + s * (wide * r() * 1.2 + r() * .10), .012, z + bell() * .22 + .04, s * Math.cos(b) * c, Math.sin(a), Math.sin(b) * c, v, { wide: .34 + r() * .50, which: r() < .3 ? 4 : -1, turn: .8, life: .34 + r() * .36, pace: .8 + r() * .5, wait: r() * .04 }) }
      for (let i = 0; i < 74 * n * few; i++) { const far = r() < .6, a = (far ? .10 : .45) + r() ** 1.5 * .8, b = bell() * 1.2, v = (.9 + r() ** 1.7 * (far ? 6.6 : 3.8)) * big, c = Math.cos(a) * v, long = r() < .24, e = long ? .90 + r() * .06 : .98, vx = s * Math.cos(b) * c, vy = Math.sin(a) * v, vz = Math.sin(b) * c; liquid.add(SWEAT, x + s * wide * r() * 1.2 + bell() * .08, .015, z + bell() * .32, vx, vy, vz, vx * e, vy * e, vz * e, .0011 + r() ** 3 * .0040, .34 + r() * .5, long ? 4 + r() * 4 : 0, r() * .035, false, .3) }
      for (let i = 0; i < 4 * n * Math.max(few, .6); i++) { const u = r(), torn = r() < .7, front = r() < .3, k = (.20 + r() * .30) * (.5 + big * .5), v = (1.2 + 6.5 * u) * big; smoke.add(torn ? WISP : ROLL, x + s * wide * r(), 0, z + (front ? .10 : -.14) + bell() * .08, s * v, 0, bell() * v * .25, .24 + r() * .26, k * .35, k * (torn ? 1.9 : 2.2), 0, 0, (front ? .30 : .72) * (.5 + r() * .6), ...SPRAY, 0, { low: true, flip: s < 0, drag: 5.5 + r() * 2, wait: r() * .03, grow: 9, from: torn ? 3 : 1 + r() * 3 | 0, long: 1.1 + r() * .6 }) }
    },
    // a heavy body strikes the floor. The air under it is squeezed out to both sides and takes along what lies there: two torn fronts shoot out low over the plates, brake and roll up, with gaps in them, and neither gets as far as the other. Behind them grit jumps up steeply for a moment. big: how heavy, wide: half the length of what falls
    surge(x, z, big, wide = .10, tint = PALE) {
      if (wet) { for (const s of [-1, 1]) m.gush(x, z, s, (1.5 + r() * .8) * Math.min(big, 1.4), .80 + big * .62, Math.max(wide, .34)); return }
      tint = lies(tint)
      for (let j = 0; j < 2; j++) {
        const s = j ? 1 : -1, far = (.70 + r() * .55) * big, gap = .25 + r() * .5
        for (let i = 0; i < 9; i++) {
          const u = (i + r()) / 9, a = bell() * (.95 - u * .6), c = Math.cos(a), t = Math.sin(a), v = (1.3 + 9.5 * u) * far, torn = r() < .5 - u * .2, high = !torn && r() < .38, k = (.20 + .20 * u + r() ** 2 * .24) * big * (Math.abs(u - gap) < .10 ? .5 : 1), shade = .80 + r() * .34
          smoke.add(torn ? WISP : ROLL, x + s * wide * (wide > .2 ? .2 + r() * .8 : c), 0, z + t * .22 - .08, s * c * v, 0, t * v * .45, .42 + r() * .35 + .2 * u, k * .35, k * (torn ? 1.9 : 2.3), 0, 0, (t > .25 ? .7 : 1.5) * (.55 + .45 * u + r() * .4), tint[0] * shade, tint[1] * shade, tint[2] * shade, 0, { low: true, flip: s < 0, drag: 5.3 + r() * 1.5, wait: r() * .02, grow: 8, from: torn ? 3 : r() * 3 | 0, long: high ? 1 + r() * .15 : 1.3 + r() * .4 + u * .4 })          // flat and long, thick at the front and thin behind it, and only here and there a billow stands up in it: many cards as high as they are wide are balls of cotton wool
        }
        for (let i = 0; i < 3; i++) { const a = .45 + r() * .75, v = 2.2 + r() * 2.6, dx = s * Math.cos(a), dy = Math.sin(a); smoke.add(BURST, x + s * (wide + r() * .22), .04, z - .20 - r() * .25, dx * v, dy * v, 0, .42 + r() * .3, .16 * big, (.42 + r() * .34) * big, facing(dx, dy) + bell() * .3, 0, 1.1, ...tint, 0, { drag: 5, lift: -.4, grow: 9, flip: s < 0, from: 2 + r() * 3 | 0, long: 1.2, wait: r() * .02 }) }
      }
    },
    // dust that rolls over the floor
    floor(x, z, dir, n, size, speed, solid, tint = DUSTY) {
      if (wet) { const k = Math.min(n * size * .22, .8), f = Math.min(.34 + speed * .13, 1); if (dir) m.gush(x, z, dir, k, f); m.gush(x, z, -dir || 1, k * (dir ? .3 : .6), f * (dir ? .7 : 1)); if (!dir) m.gush(x, z, -1, k * .6, f); return }
      tint = lies(tint)
      for (let i = 0; i < n; i++) { const d = dir ? (r() < .8 ? dir : -dir) : r() < .5 ? 1 : -1, s = speed * (.4 + r() ** 1.3 * 1.1), k = size * (.7 + r() * r() * 1.1), front = r() < .3, torn = size < .34 || r() < .35; smoke.add(torn ? WISP : ROLL, x + d * r() * size * 1.1 + bell() * .10, .0, z + (front ? .30 + r() * .25 : -.25 - r() * .45), d * s * 2.2, 0, bell() * .8, .36 + r() * r() * .6, k * .40, k * (torn ? 2.0 : 2.7), 0, 0, Math.min(solid * (front ? .55 : 1.8) * (torn ? .9 : 1) * (.55 + r() * .6), 1), ...tint, 0, { low: true, flip: d < 0, drag: 5.5 + r() * 2, wait: r() * .02, grow: 8, from: torn ? 3 : r() * 4 | 0 }) }
    },
    // a direction of its own: leaves it in the list `to`
    // steel that goes on grinding: a hard bundle of long sparks, a loose fan of fine ones round it that the air soon stops, and some that only fall. The bundle swings to and fro and its roots wander: always the same lines out of one point would be wires
    stream(x, y, z, dx, dy, dz, n, t, clock) {
      const flat = Math.hypot(dx, dy) > .3, l = flat ? Math.hypot(dx, dy) : Math.hypot(dx, dz) || 1, ux = flat ? -dy / l : dz / l, uy = flat ? dx / l : 0, uz = flat ? 0 : -dx / l, vx = dy * uz - dz * uy, vy = dz * ux - dx * uz, vz = dx * uy - dy * ux          // two directions across the stream
      const sway = Math.sin(clock * 23 + x * 9) * .10 + Math.sin(clock * 51 + y * 7) * .07, nod = Math.sin(clock * 31 + z * 5) * .08
      for (let i = 0; i < n; i++) {
        const k = r(), kind = k < .46 ? 0 : k < .86 ? 1 : 2, a = Math.abs(bell()) * (kind === 0 ? .20 : kind === 1 ? .95 : 1.9), q = r() * 6.283, sa = Math.sin(a), ca = Math.cos(a), e = Math.cos(q) * sa + sway * ca, f = Math.sin(q) * sa + nod * ca, gx = dx * ca + ux * e + vx * f, gy = dy * ca + uy * e + vy * f, gz = dz * ca + uz * e + vz * f
        const s = kind === 0 ? 5 + 15 * r() ** 1.4 : kind === 1 ? 2 + 10 * r() ** 1.7 : .6 + r() * 2.6, drag = kind === 0 ? 2.2 + r() * 2.4 : kind === 1 ? 4 + r() * 6 : 1.4, life = kind === 0 ? .14 + r() ** 2 * .52 : kind === 1 ? .11 + r() ** 1.5 * .52 : .30 + r() * .8, o = r() * r() * .10, px = x + bell() * .035 + gx * o, py = y + bell() * .035 + gy * o, pz = z + bell() * .03 + gz * o, wait = r() * t
        sparks.add(px, py, pz, gx * s, gy * s, gz * s, life, kind === 0 ? .0012 + r() ** 3 * .0046 : .0009 + r() ** 3 * .0026, drag, kind === 0 ? .018 + r() * .016 : .014 + r() * .012, kind === 0 ? .86 + r() * .28 : .62 + r() ** 1.6 * .46, 0, wait)
        if (kind === 0 && life > .24 && r() < .20) sparks.fork(px, py, pz, gx * s, gy * s, gz * s, life, drag, 4 + Math.floor(r() * 3), .95, 0); if (r() < .012) sparks.drop(x, y, z, gx * s * .4, gy * s * .4 + 1, gz * s * .4, 1.4, .004 + r() * r() * .005)
      }
    },
    spray(dx, dy, a, b, to) { way(dx, dy, a, b); to[0] = wx; to[1] = wy; to[2] = wz; return to },
  }
  return m
}
