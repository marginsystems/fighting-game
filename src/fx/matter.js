// How matter leaves a blow: sparks, slag, sweat, blood, torn smoke, dust. Every helper throws a handful along a direction, never evenly and never in a circle.
import { WISP, BURST, ROLL } from './smoke.js'
import { SWEAT, BLOOD } from './liquid.js'
import { clamp } from '../math.js'

export const DUSTY = [.151, .141, .126], SOOT = [.081, .076, .069], ASH = [.102, .0965, .089], STEAM = [.80, .84, .90], SWEATY = [.22, .213, .20], HIDE = [.133, .117, .097], GREY = [.180, .182, .187], PALE = [.195, .186, .170]

export function createMatter({ sparks, smoke, liquid, r, few }) {
  let gore = 'full', wx = 0, wy = 0, wz = 0; const finger = new Float32Array(16)
  // a way that leaves the blow: a is the angle to its direction, b goes round it. The result is left in wx, wy, wz
  const way = (dx, dy, a, b) => { const c = Math.cos(a), s = Math.sin(a), u = Math.cos(b) * s, w = Math.sin(b) * s; wx = dx * c - dy * u; wy = dy * c + dx * u; wz = w * .75 }
  const bell = () => (r() + r() + r() - 1.5) / 1.5, round = () => r() * 6.283
  const facing = (dx, dy) => { const f = dx < 0 ? -1 : 1; return Math.atan2(dy * f, dx * f) }

  const m = {
    bell, set gore(v) { gore = v }, get gore() { return gore },
    // hot sparks of a blow: most go on with it in two or three bundles, some leave across it like sparks from a hammer, few come back
    shower(x, y, z, dx, dy, b, { n = 1, cold = 0, back = false, fork = .22, spread = 1 } = {}) {
      const fine = Math.round(b.fine * n * few), long = Math.round(b.long * n), tilt = clamp(.55 - (b.power ?? 1.1) * .5, 0, .4), t1 = bell() * .5, t2 = bell() * .8, r1 = round(), r2 = round()
      for (let i = 0; i < fine + long; i++) {
        const big = i >= fine, k = r(); let a, q
        if (k < .28) { a = Math.abs(t1 + bell() * .22) * spread; q = r1 + bell() * .6 } else if (k < .50) { a = Math.abs(t2 + bell() * .18) * spread; q = r2 + bell() * .6 } else if (k < (big ? .90 : .76)) { a = Math.abs(bell()) * (big ? .85 : 1.15) * spread; q = round() } else if (k < (big ? .98 : .93)) { a = 1.15 + bell() * .7; q = round() } else { a = 1.6 + r() * 1.3; q = round() }
        way(dx, dy, back ? Math.PI - a : a, q); wz += tilt
        const slow = a > 1 && spread < 1.5 ? .30 + r() * .35 : 1, s = b.speed * slow * (big ? .55 + r() * .85 : .14 + .98 * r() ** 1.35), drag = big ? 8 + r() * 3 : 6 + r() * 6, life = (big ? .16 + r() * .34 : .12 + r() ** 2 * .80) * b.life, w = big ? .0026 + r() * r() * .0036 : .0011 + r() * r() * r() * .0032, wait = r() * r() * .045 - .013, o = big ? .05 + r() * r() * .45 * slow : .02 + r() * .10
        sparks.add(x + wx * o, y + wy * o, z + wz * o + tilt * .12, wx * s, wy * s + (big ? 0 : r() * .8), wz * s, life, w, drag, big ? .032 + r() * .034 : .011 + r() * .018, big ? .88 + r() * .24 : .66 + r() * .42, cold, wait)
        if (!big && life > .22 && r() < fork) sparks.fork(x, y, z, wx * s, wy * s, wz * s, life, drag, 3 + Math.floor(r() * 3), .95, cold)
      }
    },
    // steel turned aside: a hard fan in the plane of the picture, eight fingers of different length with gaps between them, and loose sparks everywhere
    fan(x, y, z, dx, dy, n, long, speed) {
      const a0 = Math.atan2(dy, dx); for (let i = 0; i < 8; i++) { finger[i * 2] = a0 + (i - 3.5) / 3.5 * .95 + bell() * .16; finger[i * 2 + 1] = .30 + r() * .70 }
      for (let i = 0; i < (n + long) * few; i++) {
        const big = i < long * few, k = (r() * 8 | 0) * 2, loose = r() < .26, a = loose ? a0 + (r() * 2 - 1) * 1.45 : finger[k] + bell() * .08, t = bell() * .45, v = speed * (loose ? .25 + r() * .5 : finger[k + 1]) * (big ? .75 + r() * .5 : .12 + .95 * r() ** 1.3), o = .03 + r() * (big ? .12 : .05), c = Math.cos(a), s = Math.sin(a)
        sparks.add(x + c * o, y + s * o, z + t * o, c * v, s * v, t * v, big ? .14 + r() * .20 : .08 + r() ** 2 * .60, big ? .0022 + r() * r() * .0030 : .0010 + r() ** 3 * .0028, big ? 8 : 7 + r() * 5, big ? .020 + r() * .022 : .008 + r() * .015, .80 + r() * .30, r() < .3 ? .15 : .55 + r() * .45, r() * .014)
      }
    },
    // tiny glowing scale that hangs in the warm air of the blow and goes out one by one
    embers(x, y, z, dx, dy, n, size, cold = 0) {
      for (let i = 0; i < n * few; i++) { way(dx, dy, r() < .7 ? Math.abs(bell()) * 1.1 : r() * 3, round()); const s = size * (1.5 + r() ** 1.5 * 13); sparks.add(x + wx * .06, y + wy * .06, z + wz * .06, wx * s, wy * s + r() * .8, wz * s, .30 + r() ** 1.6 * 1.0, .0010 + r() * r() * .0016, 6.5 + r() * 4, .012, .72 + r() * .26, cold, r() * .03, 1.0) }
    },
    // white-hot drops that bounce
    slag(x, y, z, dx, dy, power, n) {
      for (let i = 0; i < n; i++) { way(dx, dy, r() < .7 ? Math.abs(bell()) * 1.0 : 1.3 + bell() * .5, round()); const s = (1.4 + r() ** 1.4 * 5.0) * (.6 + power * .45); sparks.drop(x + wx * .05, y + wy * .05, z + wz * .05, wx * s, wy * s + 1.0 + r() * 2.0, wz * s, .85 + r() * 1.6, .0036 + r() * r() * .0080, 1.0 + r() * .14, r() * .03) }
    },
    // sweat torn off the skin: a cloud of fine drops, a few short threads between them
    sweat(x, y, z, dx, dy, n, speed) {
      const t = bell() * .6, q0 = round()
      for (let i = 0; i < n * few; i++) {
        const k0 = r(), a = k0 < .45 ? Math.abs(t + bell() * .22) : k0 < .85 ? Math.abs(bell()) * .85 : 1.0 + r() * 1.0; way(dx, dy, a, k0 < .45 ? q0 + bell() * .6 : round())
        const s = speed * (.22 + r() ** 1.4 * 1.05), k = r() < .05 ? .80 + r() * .12 : .968 + r() * .03, p = round(), o = .02 + r() * .11; liquid.add(SWEAT, x + Math.cos(p) * o * .6, y + Math.sin(p) * o, z + (r() - .4) * .16, wx * s, wy * s + .9, wz * s, wx * s * k, wy * s * k + .9, wz * s * k, .0015 + r() ** 4 * .0038, .50 + r() * .6, 3.5, r() * r() * .05, r() < .3, .22)
      }
    },
    // blood: a sheet and strings first, then the drops they throw. With blood off, sparks and dark dust take its place
    blood(x, y, z, dx, dy, n, speed, drops = false) {
      if (gore === 'off') { for (let i = 0; i < n * 3; i++) { way(dx, dy, Math.abs(bell()) * .8, round()); const s = speed * (.4 + r()); sparks.add(x, y, z, wx * s, wy * s + r(), wz * s, .15 + r() * .35, .0024, 4, .022, .9) } smoke.add(WISP, x, y, z + .1, dx * 1.6, dy * 1.6, .1, .6, .08, .34, round(), r() - .5, .30, ...SOOT); return }
      if (gore === 'low') n = Math.ceil(n * .4)
      if (drops) { for (let i = 0; i < n * 12; i++) { way(dx, dy, Math.abs(bell()) * .8, round()); const t = speed * (.30 + r() * 1.1), e = .95 + r() * .045, l = r() * 1.4; liquid.add(BLOOD, x, y, z + (r() - .4) * .10, wx * t, wy * t + l, wz * t, wx * t * e, wy * t * e + l * .95, wz * t * e, .0015 + r() ** 4 * .0050, 1.4, 1.5, r() * .03, true, 1) } return }
      const big = clamp(n / 10, .2, 1.3)
      for (let i = 0; i < 1 + n / 4; i++) smoke.add(WISP, x + dx * .06, y + bell() * .05, z + .12, dx * speed * (.3 + r() * .5), dy * speed * .4 + r() * .4, bell() * .4, .22 + r() * .20, .05, .14 + r() * .18, round(), bell() * 2, .08, .13, .006, .005, 0, { drag: 5 })          // the finest of it hangs as a red mist
      for (let i = 0; i < n / 3; i++) { way(dx, dy, Math.abs(bell()) * .7, round()); const s = speed * (.20 + r() * .42), l = .05 + big * (.05 + r() * r() * .13); liquid.sheet(BLOOD, x, y + bell() * .04, z + r() * .12, wx * s, wy * s + .4 + r() * .7, wz * s, .26 + r() * .30, l * .30, l, .30 + r() * .7, bell() * .9) }
      for (let i = 0; i < n; i++) {
        way(dx, dy, Math.abs(bell()) * .75, round()); const s = speed * (.45 + r() * .7), k = .76 + r() * .18, u = (r() - .5) * 1.1, q = (r() - .5) * 1.1
        liquid.add(BLOOD, x, y, z + (r() - .4) * .1, wx * s, wy * s + .8, wz * s, wx * s * k + u, wy * s * k + .6 + q, wz * s * k, .0028 + r() * r() * .0064, .9, 7 + r() * 6, r() * .02, true, 1.3 + r() * 1.0)
        for (let j = 0; j < 16; j++) { way(dx, dy, Math.abs(bell()) * .95, round()); const t = speed * (.20 + r() * 1.25), e = .955 + r() * .04, l = r() * 1.6; liquid.add(BLOOD, x, y, z + (r() - .4) * .12, wx * t, wy * t + l, wz * t, wx * t * e, wy * t * e + l * .95, wz * t * e, .0016 + r() ** 4 * .0088, 1.4, 1.5, r() * .04, true, 1) }
      }
    },
    // smoke torn along the blow: one breath behind the bodies that burns at first, a thinner one in front
    jet(x, y, z, dx, dy, size, heat, solid, tint = DUSTY) {
      const f = dx < 0, a = facing(dx, dy), small = size < .4, life = small ? .10 + size * .14 : .20 + size * .15; if (tint === DUSTY) tint = ASH; if (small) solid *= .6
      smoke.add(BURST, x - dx * size * .10, y - dy * size * .10, z - .45, dx * 2.4, dy * 2.4 + .1, 0, life, size * (small ? .70 : 1.10), size * (small ? 2.0 : 1.45), a + bell() * .14, 0, solid, ...tint, heat, { flip: f, drag: 5, lift: .25, grow: small ? 6 : 20, from: 1, real: small, long: 1.15 })
      // more of it further out, one after the other: most with the blow, two across it
      if (size > .5) for (let i = 0; i < 7; i++) { const s = i % 2 ? -1 : 1, k = i < 5 ? 0 : 1; way(dx, dy, s * (k ? .80 + r() * .35 : .08 + i * .15 + r() * .16), 0); const o = size * (k ? .24 : .10 + r() * .34); smoke.add(BURST, x + wx * o, y + wy * o, z - .30 - i * .06, wx * (3.6 - k), wy * (3.6 - k), 0, life * (.70 + r() * .40), size * (.50 - k * .12), size * (.90 - k * .24 + r() * .34), facing(wx, wy) + bell() * .5, 0, solid * .85, ...tint, heat * (k ? .30 : .65 + r() * .35), { flip: wx < 0, drag: 5, lift: .3, grow: 15, from: r() * 3 | 0, wait: o * .022, long: 1.10 + r() * .25 }) }
      if (size > .4) smoke.add(WISP, x + dx * size * .2, y + dy * size * .2, z + .28, dx * 2.4, dy * 2.4 + .2, 0, .26 + size * .12, size * .10, size * .46, round(), bell(), solid * .22, ...tint, 0, { flip: f, drag: 5, lift: .25, grow: 9 })
    },
    // rags of smoke that roll away from the blow: many with it, a few across, gaps between them, no two alike
    rags(x, y, z, dx, dy, n, size, solid, tint = ASH) {
      if (tint === DUSTY) tint = ASH
      for (let i = 0; i < n; i++) {
        const k = r(), a = k < .55 ? Math.abs(bell()) * .9 : k < .9 ? 1.15 + bell() * .5 : 2.2 + bell() * .5; way(dx, dy, a, round()); const s = size * (1.6 + r() * r() * 8.5), front = wz > .25, big = .5 + r() * 1.0
        const puff = i % 3 > 0; smoke.add(puff ? BURST : WISP, x + wx * .08, y + wy * .08, z + wz * .10 + (front ? .25 : -.25), wx * s, wy * s, wz * s, .38 + r() * .55, .10 * size * big, (.30 + r() * .32) * size * big, puff || r() < .5 ? facing(wx, wy) + bell() * .8 : round(), bell() * (puff ? .8 : 2.4), solid * (.5 + r() * .6) * (front ? .28 : 1), ...tint, puff && i % 2 ? .7 : 0, { drag: 5.5 + r() * 3, lift: .10 + r() * .18, flip: wx < 0, wait: r() * .02, grow: 6, from: puff ? 5 + r() * 5 | 0 : r() * 5 | 0 })
      }
    },
    // a body against the plates of a wall on side s: dust is squeezed out up, down and into the hall, and what lay loose above runs down in streams
    plates(x, y, s, n, tint = PALE) {          // the one blow that lives from its dust, so it is thicker than other cold dust
      for (let i = 0; i < n; i++) {
        const up = i % 5 === 4 ? 0 : i % 2 ? -1 : 1, dx = up ? -s * (.10 + r() * .55) : -s, dy = up || .2 + bell() * .7, v = up ? 2.6 + r() * 3.4 : 3.0 + r() * 2.0, front = i % 4 === 3
        smoke.add(BURST, x - s * r() * .06, y + up * r() * .30, front ? .35 + r() * .2 : -.25 - r() * .40, dx * v, dy * v, 0, .48 + r() * .50, .24, (up ? .74 : .52) + r() * .68, facing(dx, dy) + bell() * .4, 0, front ? .56 : 1.25, ...tint, 0, { flip: dx < 0, drag: 4.5, grow: 14, from: 5 + (r() * 6 | 0), wait: r() * .04, long: 1.0 + r() * .3 })
      }
      for (let i = 0; i < n * 1.4; i++) smoke.add(WISP, x - s * r() ** 2 * .5, y + .5 + r() * 1.5, bell() * .9, -s * r() * .3, -1.2 - r() * 2.0, 0, .9 + r() * .9, .10, .46 + r() * .46, 1.571 + bell() * .25, bell() * .3, .58, ...tint, 0, { drag: 1.2, lift: -.9, grow: 3, wait: .03 + r() * .34, long: 1.9, flip: r() < .5 })
    },
    // steam of sweat
    mist(x, y, z, dx, dy, n, size, solid) { for (let i = 0; i < n; i++) smoke.add(WISP, x + dx * .1, y + bell() * .08, z + (i % 2 ? .30 : -.25), dx * (2 + r() * 6.0), dy * 3 + r() * .7, bell() * .5, .32 + r() * .32, size * .35, size * (.8 + r() * .7), round(), bell() * 2, solid, ...SWEATY, 0, { drag: 6, grow: 7 }) },
    // dust that rolls over the floor
    floor(x, z, dir, n, size, speed, solid, tint = DUSTY) {
      for (let i = 0; i < n; i++) { const d = dir ? (r() < .8 ? dir : -dir) : r() < .5 ? 1 : -1, s = speed * (.4 + r() ** 1.3 * 1.1), k = size * (.7 + r() * r() * 1.1), front = r() < .3, torn = size < .34 || r() < .35; smoke.add(torn ? WISP : ROLL, x + d * r() * size * 1.1 + bell() * .10, .0, z + (front ? .30 + r() * .25 : -.25 - r() * .45), d * s * 2.2, 0, bell() * .8, .36 + r() * r() * .6, k * .40, k * (torn ? 2.0 : 2.7), 0, 0, solid * (front ? .35 : 1) * (torn ? .9 : 1) * (.55 + r() * .6), ...tint, 0, { low: true, flip: d < 0, drag: 5.5 + r() * 2, wait: r() * .02, grow: 8, from: torn ? 3 : r() * 4 | 0 }) }
    },
    // a direction of its own: leaves it in the list `to`
    spray(dx, dy, a, b, to) { way(dx, dy, a, b); to[0] = wx; to[1] = wy; to[2] = wz; return to },
  }
  return m
}
