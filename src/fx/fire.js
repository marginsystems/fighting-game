// A ball of fire: gathered between two hands, thrown, and torn apart at its end. The gas itself is one card for each ball in the first places of flash.js. What it leaves behind (tongues, soot, embers) and what becomes of it on a body, a guard, another ball or a barrier comes from the layers that every blow uses.
// Everything is measured in the radius the rules give the ball, and runs on the clock of the fight. Nothing here makes an object while a ball flies.
import { clamp, lerp, smooth } from '../math.js'
import { BURST, WISP } from './smoke.js'
import { PUNCH, BREATH } from './warp.js'
import { BURN } from './marks.js'
import { CORE, KEPT } from './flash.js'
import { SOOT, ASH } from './matter.js'

export const SIZE = .26          // the radius that all numbers of metres and candela below were found with
const GLOW = [1, .50, .17], EDGE = 4.9          // EDGE: beyond that a ball has met the barrier
const DEPTH = .10          // how far in front of the plane of the fight it flies

export function createFire({ flash, smoke, sparks, warp, marks, out, light, r, few, low }) {
  const bell = out.bell, round = () => r() * 6.283, facing = (dx, dy) => { const f = dx < 0 ? -1 : 1; return Math.atan2(dy * f, dx * f) }
  // state: 0 none, 1 gathered between the hands of `side`, 2 flies as shot `id`, 3 goes out. rest: how far the speed pulls it out in the end, grow: radii per second, shines: it has lamps and hot air of its own. idle: pictures since somebody asked for it last (seconds would let it die on a slow machine). off: how far it still is from the way of its shot
  const fires = Array.from({ length: KEPT }, (_, i) => ({ state: 0, i, id: 0, side: -1, at: [0, 0, 0], off: [0, 0, 0], v: [0, 0, 0], way: [1, 0, 0], r: SIZE, hot: false, size: 0, tear: 0, run: 0, heat: 0, seed: 0, lit: 0, near: .1, come: 0, dirt: 1, idle: 0, left: 0, long: 1, rest: 0, grow: 0, shines: true, dir: 1, step: 0, owed: 0, soot: 0, lamp: { key: 4000 + i, flick: .10 }, back: { key: 4100 + i, flick: .14 } }))
  const tongue = { drag: 3.2, lift: .5, grow: 7, from: 0, long: 1.3, near: 0, flip: false, wait: 0 }, rag = { drag: 2.6, lift: .7, grow: 3, from: 2, near: 0, flip: false }          // one list of wishes for all of them: they are written into the pool at once
  let now = 0
  const free = () => { let best = fires[0]; for (const f of fires) { if (!f.state) return f; if (f.state === 3 && (best.state !== 3 || f.left < best.left)) best = f } return best }
  const held = (side) => { for (const f of fires) if (f.state === 1 && f.side === side) return f; return null }
  const flying = (id) => { for (const f of fires) if (f.state === 2 && f.id === id) return f; return null }
  function start(f, state, side, dir, radius, hot) { f.state = state; f.side = side; f.dir = dir; f.r = radius; f.hot = hot; f.size = f.tear = f.run = f.heat = f.idle = f.step = f.owed = f.soot = 0; f.off.fill(0); f.v.fill(0); f.seed = r(); f.lit = now; f.near = .1; f.dirt = 1; f.shines = true; return f }
  // it goes out within `secs` and drifts on with vx, vy meanwhile
  function die(f, secs, vx, vy) { f.state = 3; f.left = f.long = secs; f.rest = .15; f.grow = 1.1; f.v[0] = vx; f.v[1] = vy; f.v[2] = 0 }
  // What bursts streams away from the place where it burst: a flame whose root stays there while its tongues are torn out along dx, dy, dz. Some of them with one root are one fire, not many small ones that fly apart
  function stream(x, y, z, dx, dy, dz, v, R, size, pull, secs, near) {
    const f = start(free(), 3, -1, dx < 0 ? -1 : 1, R, false), l = Math.hypot(dx, dy, dz) || 1; f.at[0] = x; f.at[1] = y; f.at[2] = z; f.way[0] = -dx / l; f.way[1] = -dy / l; f.way[2] = -dz / l; f.left = f.long = secs; f.v[0] = dx / l * v; f.v[1] = dy / l * v + .3; f.v[2] = dz / l * v; f.size = size * .75; f.grow = size * 1.3; f.run = pull * .35; f.rest = pull; f.heat = 1; f.near = near; f.dirt = .22; f.shines = false          // little soot: they lie on each other, and one would black out the next
  }
  // a tongue of burning gas that is thrown from x, y, z along vx, vy
  function flame(x, y, z, vx, vy, vz, life, s0, s1, solid, heat, lean = 0, wait = 0, from = 0, near = 0, drag = 3.2) { tongue.flip = vx < 0; tongue.wait = wait; tongue.from = from; tongue.near = near; tongue.drag = drag; smoke.add(BURST, x, y, z, vx, vy, vz, life, s0, s1, facing(vx, vy) + lean, 0, solid, ASH[0], ASH[1], ASH[2], heat, tongue) }
  function dark(x, y, z, vx, vy, life, s0, s1, solid) { rag.flip = r() < .5; rag.from = r() * 4 | 0; smoke.add(WISP, x, y, z, vx, vy, bell() * .2, life, s0, s1, round(), bell() * 1.6, solid, SOOT[0], SOOT[1], SOOT[2], 0, rag) }
  function ember(x, y, z, vx, vy, vz, life, fat = 1) { sparks.add(x, y, z, vx, vy, vz, life, (.0015 + r() ** 3 * .0042) * fat, 2.4, .028, .78 + r() * .30, 0, 0, 2.4) }
  const shine = (x, y, z, power, radius, fade, more) => light(x, Math.max(y, .55), z, GLOW, power, radius, fade, more)

  // what is left behind on the way: a little dark smoke and embers. Its tongues tear off in the shader: single cards of flame stood in the air like scraps, and they cost two more draw calls. A phone leaves nothing behind in the air. Counted by the metres it has flown, so a slow picture leaves as much as a fast one
  function shed(f, x, y, v) {
    const R = f.r, d = f.dir; f.soot++; if (!low) {
      if (f.soot % 2 === 0) dark(x - d * R * (1.5 + r()), y + bell() * R * .4 + R * .2, DEPTH - R * .6, d * v * .10, .15 + r() * .3, .7 + r() * .5, R * .8, R * (2.0 + r() * 1.3), .42)
      for (let i = 0; i < 4; i++) ember(x - d * R * r() * 1.4, y + bell() * R * .9, DEPTH + bell() * R * .7, d * v * (.05 + r() * .55), .25 + bell() * 1.0, bell() * .6, .22 + r() * r() * .75)
    }
    if (y - R * 1.05 < .06 && f.soot % 2) marks.add(BURN, x + bell() * R * .3, DEPTH + bell() * .05, bell() * .35, R * (.62 + r() * .45), 1.7, 20, 1)          // only where it really touches the plates: a dark smear, each piece of it another size, or it would be a row of dashes. Without heat of its own: glowing it was a red line on the floor
  }

  return {
    fires,
    // Fire gathers between two hands. To be called once per picture, from the first step of the throw to its release: a and b are the two hands, k how far it has come (0 to 1), radius and hot as the shot will have them, dir where it will fly.
    // When the calls stop it goes over into the shot of this side, or it goes out by itself: the one who held it was struck
    charge(side, a, b, k, radius = SIZE, hot = false, dir = 1) {
      let f = held(side); if (!f) { if (!(k < 1)) return; f = start(free(), 1, side, dir, radius, hot) } f.idle = 0; f.r = radius; f.hot = hot; f.dir = dir; k = clamp(k)
      const gap = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), apart = smooth(.45, .85, gap), lead = (a[0] - b[0]) * dir > 0 ? a : b          // hands that are far apart do not hold it between them: then it lies in the one that will throw
      for (let i = 0; i < 3; i++) f.at[i] = lerp((a[i] + b[i]) / 2, lead[i], apart)
      f.come = k; f.size = .16 + .50 * smooth(0, 1, k) + .06 * k; f.heat = .52 + .44 * smooth(0, .8, k); f.run = .10 + .16 * k; f.way[0] = dir * (.25 + .5 * k * k); f.way[1] = 1 - .45 * k * k; f.way[2] = 0; f.near = .06
    },
    // a shot of the rules that is seen for the first time. What was gathered goes along with it, from where the hands are
    born(id, side, x, y, dir, radius, hot, v) {
      const R = radius, had = held(side), f = had || start(free(), 2, side, dir, R, hot); f.state = 2; f.id = id; f.r = R; f.hot = hot; f.dir = dir; f.idle = 0; f.step = 0; f.near = R * .8
      if (had) { f.off[0] = f.at[0] - x; f.off[1] = f.at[1] - y; f.off[2] = f.at[2] - DEPTH } else { f.size = .15; f.heat = .6; f.way[0] = dir; f.way[1] = f.way[2] = 0; f.at[0] = x; f.at[1] = y; f.at[2] = DEPTH }
      const hx = f.at[0], hy = f.at[1]; warp.add(PUNCH, x, y, .1, dir, 0, 0, .15, R * .9, R * 2.2, 1, 1)          // a push of hot air, embers, and flames that lick on from the hands
      if (!low) for (let i = 0; i < 3; i++) { const a = bell() * .55; flame(hx + dir * R * .2, hy + bell() * R * .4, DEPTH + (i ? -R * .7 : R * .6), dir * v * (.35 + r() * .25), Math.sin(a) * 2, bell() * .4, .34 + r() * .16, R * .7, R * (2.0 + r() * .8), .3, 3.3, a * .4) }
      if (!low) dark(hx - dir * R * .4, hy + R * .3, DEPTH - R, dir * .7, .5, .8, R * .7, R * 2.4, .4)
      for (let i = 0; i < 34 * few; i++) { const a = bell() * .75, s = v * (.35 + r() ** 1.5 * 1.5); ember(hx, hy + bell() * R * .7, DEPTH + bell() * R * .6, dir * Math.cos(a) * s, Math.sin(a) * s * .8 + .3, bell() * 1.6, (.14 + r() * r() * .6) * (low ? .5 : 1)) }
    },
    // where that shot is in this picture, and how far it came since the last one
    fly(id, x, y, moved, v) {
      const f = flying(id); if (!f) return; f.idle = 0; f.at[0] = x + f.off[0]; f.at[1] = y + f.off[1]; f.at[2] = DEPTH + f.off[2]
      f.step += moved; const each = f.r * (low ? 1.1 : .62); for (let n = 0; f.step > each && n < 6; n++) { f.step -= each; shed(f, f.at[0] - f.dir * f.step, f.at[1], v) } if (f.step > each) f.step = 0
    },
    // that shot is over. went: 1 a body, -1 steel or another shot, 0 nothing was in its way
    gone(id, went, v) { const f = flying(id); if (!f) return; if (went > 0) die(f, .17, f.dir * v * .55, .2); else if (went < 0) die(f, .17, f.dir * v * .10, 1.4); else die(f, .42, f.dir * v * .40, .5) },

    // It bursts against a body and flows around it: most of it behind, a part in front, all of it on with the flight, above and below
    splash(x, y, z, dir, R, hot) {
      const n = low ? 1 : 2, p = hot ? 1.2 : 1; for (let i = 0; i < 4; i++) { if (low && i === 3) break; const a = [.62, -.55, .15, 1.15][i] + bell() * .22, front = i === 2; stream(x - dir * R * .1, y + Math.sin(a) * R * .35, z + (front ? R * .6 : -R * (.7 + i * .15)), dir * Math.cos(a), Math.sin(a), front ? .5 : -.35, 1.5 + r(), R, (front ? .62 : .95 + r() * .25) * p, .55 + r() * .35, .34 + r() * .14, front ? .34 : .02) }
      for (let i = 0; i < n; i++) {
        const s = i % 2 ? 1 : -1, front = i % 3 === 1, a = s * (.10 + r() * .75) + .12, v = (3.4 + r() * 3.4) * p * (1 - Math.abs(a) * .28); flame(x + dir * R * (front ? -.2 : .1), y + Math.sin(a) * R * .9, z + (front ? R * 1.1 : -R * (1.1 + r() * .6)), dir * Math.cos(a) * v, Math.sin(a) * v + .3, (front ? .5 : -.5) * r(), .52 + r() * .30, R * (front ? .8 : 1.3), R * (front ? 2.4 + r() : 3.2 + r() * 1.9), front ? .22 : .32, 3.8, bell() * .22, i * .006, r() * 2 | 0, front ? .25 : 0, 4.2)
      }
      for (let i = 0; i < 3; i++) dark(x + dir * R * (1 + r() * 2), y + R * (.4 + bell()), z - R, dir * (1 + r() * 2), .7 + r() * .5, .9 + r() * .4, R, R * (3 + r() * 1.4), .30)
      for (let i = 0; i < 90 * p * few; i++) { const a = bell() * 1.15, q = bell(), s = 1.4 + r() ** 1.6 * 11; ember(x, y + bell() * R * .7, z + q * R, dir * Math.cos(a) * s, Math.sin(a) * s * .8 + .6, q * s * .4, .18 + r() * r() * .8, 1.2) }
      const b = R / SIZE * p; shine(x + dir * .10, y + .15, z + .55, 2.4 * b, 5, 6, undefined); if (!low) shine(x + dir * R * 2.5, y + .4, z - .8, 13 * b, 8, 4.5, undefined); warp.add(BREATH, x + dir * R * 1.5, y + R * 1.5, z - .5, 0, 1, 0, .8, R * 1.8, R * 3.4, .8, 1)
    },
    // A guard splits it: most of it goes up over the arms, some past both sides of the one who holds, a little under them
    split(x, y, z, dir, R, hot) {
      const p = hot ? 1.2 : 1; for (let i = 0; i < (low ? 3 : 5); i++) { const a = [1.40, .62, -.70, 2.05, 1.05][i] + bell() * .16, front = i === 4; stream(x - dir * R * .15 + dir * Math.cos(a) * R * .2, y + Math.sin(a) * R * .2, z + (front ? R * .6 : -R * (.4 + i * .1)), dir * Math.cos(a), Math.sin(a), front ? .5 : -.4, .5 + r() * .5, R, [1.30, 1.10, .80, .85, .62][i] * p, [.80, .65, .45, .45, .45][i] + bell() * .1, .34 + r() * .14, front ? .30 : .04) }
      for (let i = 0; i < 2; i++) dark(x - dir * R * .5, y + R * (.9 + i * .6), z - R * .6, -dir * .3, 1.0 + r() * .5, .8 + r() * .3, R * .8, R * 2.8, .28)
      for (let i = 0; i < 64 * p * few; i++) { const up = r() < .72, a = up ? 1.45 + bell() * .9 : -.6 + bell() * .5, s = 1.4 + r() ** 1.5 * 8; ember(x, y + bell() * R * .4, z + bell() * R, dir * Math.cos(a) * s, Math.sin(a) * s, bell() * s * .45, .16 + r() * r() * .7) }
      flash.add(CORE, x - dir * R * .2, y, z + .05, -dir * .3, .95, 0, .07, R * .8, R * 1.3, .8, 1, .82, .52, .4, bell() * .4); const b = R / SIZE * p; shine(x - dir * .25, y + .20, z + .5, 1.9 * b, 4.5, 7, undefined); if (!low) shine(x - dir * .2, y + .8, z - .7, 8 * b, 7, 5, undefined); warp.add(PUNCH, x, y + R, z, 0, 1, 0, .14, R, R * 2, .8, 1)
    },
    // Two of them meet and blow each other out. Neither can go on, so the gas is pressed out between them: one body that climbs, tongues from it up and to both sides, never the same way round
    meet(x, y, z, R, hot) {
      const p = hot ? 1.2 : 1, s = r() < .5 ? -1 : 1; for (let i = 0; i < (low ? 3 : 5); i++) { const a = [1.55, 1.12, 2.15, .12, 3.45][i] + bell() * .16; stream(x + s * [0, .35, -.45, .5, -.5][i] * R, y + [-.1, .1, .15, -.1, -.25][i] * R, z + [.4, -.5, -.3, -.7, -.6][i] * R, s * Math.cos(a), Math.sin(a), bell() * .4, .4 + r() * .5, R, [1.75, 1.45, 1.25, 1.05, .85][i] * p, [.55, .85, .65, .50, .40][i] + bell() * .1, .38 + r() * .18, i ? .05 : .25) }
      for (let i = 0; i < 4; i++) dark(x + bell() * R * 1.6, y + R * (.3 + r()), z - R * .9, bell() * .8, .9 + r() * .6, .9 + r() * .5, R, R * (3 + r()), .30)
      for (let i = 0; i < 130 * p * few; i++) { const a = round(), s = 1 + r() ** 1.5 * 10; ember(x, y, z, Math.cos(a) * s, Math.sin(a) * s * .9 + 1, bell() * s * .5, .18 + r() * r() * .9, 1.1) }
      flash.add(CORE, x, y, z + .05, bell(), 1, 0, .10, R * 1.3, R * 2.2, 1, 1, .86, .58, .4, bell()); const b = R / SIZE * p; shine(x, y + .2, z + .6, 3.2 * b, 6, 6, undefined); if (!low) shine(x, y + .5, z - .8, 14 * b, 9, 4.5, undefined)
      warp.add(PUNCH, x, y, z, 0, 1, 0, .16, R * 1.4, R * 3, .9, 1); warp.add(BREATH, x, y + R * 2, z - .4, 0, 1, 0, .9, R * 2, R * 4, .8, 1)
    },
    // It has burnt out, or met the barrier: nothing bangs, the gas tears apart and its last tongues climb
    fade(x, y, z, dir, R, hot) {
      const wall = Math.abs(x) > EDGE; if (wall) for (let i = 0; i < 3; i++) { const a = [1.35, 1.95, -.7][i] + bell() * .2; stream(x, y, z, dir * Math.cos(a), Math.sin(a), bell() * .6, 1 + r(), R, [1, .85, .6][i], .45 + r() * .3, .34 + r() * .12, .1) }
      for (let i = 0; i < (low ? 1 : 3); i++) { const a = wall ? 1.45 + bell() * .7 : .25 + bell() * .9, v = (wall ? 2.8 : 2.0) + r() * 1.4, d = wall && i % 2 ? -dir : dir; flame(x - dir * R * r() * .8, y + bell() * R * .7, z + (i % 2 ? -R * .7 : R * .4), d * Math.cos(a) * v, Math.sin(a) * v + .5, bell() * .4, .50 + r() * .34, R * .8, R * (1.9 + r() * 1.2), .28, 3.1, bell() * .3, i * .03, 1 + r() * 2 | 0) }
      for (let i = 0; i < 3; i++) dark(x + dir * R * r(), y + R * r(), z - R * .4, dir * .6, .7 + r() * .4, 1 + r() * .4, R, R * 3, .30)
      for (let i = 0; i < (wall ? 60 : 28) * few; i++) { const a = wall ? 1.4 + bell() * 1.3 : bell() * 1.2 + .3, s = 1 + r() ** 1.5 * (wall ? 6 : 4); ember(x, y + bell() * R * .7, z + bell() * R, (wall && r() < .6 ? -dir : dir) * Math.abs(Math.cos(a)) * s, Math.sin(a) * s, bell() * s * .4, .2 + r() * r() * .8) }
      shine(x, y + .2, z + .5, (wall ? 1.8 : 1.1) * R / SIZE, 4.5, 5, undefined)
    },

    // once per picture, before the layers are sent to the graphics card. t: seconds on the clock of the fight
    update(clock, t) {
      now = clock; let air = 0; for (const f of fires) {
        if (!f.state) continue; if (t > 0) f.idle++; const R = f.r, big = R / SIZE * (f.hot ? 1.15 : 1)
        if (f.state !== 3 && f.idle > 3) die(f, f.state === 1 ? .26 : .30, 0, .6)          // nobody asks for it any more
        if (f.state === 3) { f.left -= t; if (f.left <= 0) { f.state = 0; flash.cool(f.i); continue } f.tear = (1 - f.left / f.long) ** 1.25; f.run = lerp(f.run, f.rest, 1 - Math.exp(-t * 13)); const e = Math.exp(-4 * t); for (let i = 0; i < 3; i++) { f.at[i] += f.v[i] * t; f.v[i] *= e } f.size += t * f.grow }
        else if (f.state === 2) { const e = Math.exp(-t * 16); f.tear *= e; f.size = 1 - (1 - f.size) * e; f.heat = 1 - (1 - f.heat) * e; f.run = 1 - (1 - f.run) * Math.exp(-t * 8); for (let i = 0; i < 3; i++) f.off[i] *= e; f.way[0] = lerp(f.dir, f.way[0], e); f.way[1] *= e }
        else {
          f.owed += t * (30 + 70 * f.size) * few; while (f.owed > 1) {          // embers and small tongues are drawn in from all sides and get faster on their way
            f.owed--; const a = round(), b = bell() * .9, c = Math.cos(b), x = Math.cos(a) * c, y = Math.sin(a) * c, z = Math.sin(b), R0 = R * (1.6 + r() * 2.2), life = .20 + r() * .22, q = -7, v = R0 * q / (1 - Math.exp(-q * life)); sparks.add(f.at[0] + x * R0, Math.max(f.at[1] + y * R0, .03), f.at[2] + z * R0, -x * v, -y * v, -z * v, life, .0012 + r() ** 3 * .0032, q, .030, .74 + r() * .30, 0, 0, 0)
            if (f.come < .62 && r() < .22) { const l = .22 + r() * .10, w = R0 * .55;          // later the hands move too fast: tongues would stay behind where the hands were
              flame(f.at[0] + x * w, f.at[1] + y * w, f.at[2] + z * w * .5 - R * .3, -x * w * 3.0, -y * w * 3.0 + .2, 0, l, R * .35, R * (.8 + r() * .7), .22, 2.4 + f.size, bell() * .5, 0, 1, 0, 1.5) }
          }
        }
        const alive = f.size * (1 - f.tear * f.tear), wide = R * f.size; flash.burn(f.i, f.at, f.way, wide, f.tear, f.run, f.heat * (f.hot ? 1 : .95), f.hot ? 1 : .92, f.seed, f.near, f.lit, f.dirt)
        if (!f.shines) continue
        shine(f.at[0] - f.dir * R * .2, f.at[1] - .05, f.at[2] + .42, 3.0 * big * alive * f.heat, 4.6, 12, f.lamp); if (!low && f.state === 2) shine(f.at[0] - f.dir * R, f.at[1] + .1, -.95, 9 * big * alive, 7, 12, f.back)          // what burns lights the fighters it passes, the floor, and with a second lamp behind the fight the hall
        if (!low && air < 2) warp.hold(air++, f.at[0] - f.dir * R * 1.3 * f.run, f.at[1] + R * .5, f.at[2] - R, R * (1.5 + 1.6 * f.run) * Math.max(f.size, .3), 1.1 * alive)
      }
      while (air < 2) warp.hold(air++, 0, 0, 0, 0, 0)
    },
    clear() { for (const f of fires) f.state = 0 },
  }
}
