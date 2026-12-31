// What the skills throw into the air: a body that goes up in ash and embers and gathers out of them again, a bow of fire and its arrows, stone that rises, cracks and falls to pieces.
// Everything uses the layers of the blows (index.js). Only the bow and the arrows are strokes of their own.
import { BURST, WISP, ROLL } from './smoke.js'
import { PUNCH, BREATH } from './warp.js'
import { CORE } from './flash.js'
import { DUST } from './marks.js'
import { SOOT, ASH, PALE } from './matter.js'
import { lerp, smooth } from '../math.js'

export const ARROW = .15          // an arrow that meets something bursts like a ball of fire of this radius
const GLOW = [1, .50, .17], DEPTH = .10, LONG = .92, STONE = [.205, .197, .182]
// the parts of a body that burn, and how much of it each of them is
const PARTS = [['head', 1], ['chest', 1.6], ['root', 1.5], ['handR', .5], ['handL', .5], ['foreR', .7], ['foreL', .7], ['shinR', .9], ['shinL', .9], ['footR', .6], ['footL', .6]]

const CLOUD = [.150, .138, .124]          // ash that hangs in the light of the hall

export function createCraft({ strokes, smoke, sparks, stones, flash, warp, marks, out, light, r, few, low }) {
  const bell = out.bell, round = () => r() * 6.283
  // state of the bow of each side: how far it is out, how far it is drawn, when somebody last asked for it. at: grip, nock, both tips
  const bows = [0, 1].map((side) => ({ side, on: 0, k: 0, asked: 9, dir: 1, grip: [0, 0, 0], nock: [0, 0, 0], tip: [0, 0, 0], up: [0, 1, 0], loose: 9, seed: r(), owed: 0, lamp: { key: 4200 + side, flick: .12 } }))
  const arrows = Array.from({ length: 6 }, (_, i) => ({ id: null, side: 0, x: 0, y: 0, dir: 1, v: 9, off: [0, 0, 0], flown: 0, gone: 0, seed: r(), step: 0, tail: [0, 0, 0], bend: [0, 0, 0], head: [0, 0, 0], lamp: { key: 4210 + i, flick: .12 }, back: { key: 4220 + i, flick: .14 } }))
  const A = [0, 0, 0], B = [0, 0, 0], C = [0, 0, 0], rag = { drag: 2.4, lift: .8, grow: 3, from: 2, near: 0, flip: false }, dusty = { drag: 3.6, lift: .10, grow: 5, from: 0, near: 0, flip: false, low: true }
  const ember = (x, y, z, vx, vy, vz, life, fat = 1, fall = 1.6) => sparks.add(x, y, z, vx, vy, vz, life, (.0015 + r() ** 3 * .0042) * fat, 2.2, .026, .74 + r() * .32, 0, 0, fall)
  const dark = (x, y, z, vx, vy, life, s0, s1, solid, tint = SOOT) => { rag.flip = r() < .5; rag.from = r() * 4 | 0; smoke.add(WISP, x, y, z, vx, vy, bell() * .3, life, s0, s1, round(), bell() * 1.4, solid, tint[0], tint[1], tint[2], 0, rag) }
  const dust = (x, y, z, vx, vy, life, s0, s1, solid, tint = PALE) => { dusty.flip = r() < .5; dusty.from = r() * 3 | 0; dusty.low = y < .3; smoke.add(y < .3 ? ROLL : BURST, x, y, z, vx, vy, bell() * .3, life, s0, s1, y < .3 ? 0 : round(), 0, solid, tint[0], tint[1], tint[2], 0, dusty) }
  const chunk = (x, y, z, vx, vy, vz, size, life, flat = .5) => stones.add(x, y, z, vx, vy, vz, size, life, { flat: flat + r() * .35 })

  return {
    // Somebody burns up (come 0) or gathers out of the ashes (come 1). where(bone) as in follow(). For as long as it lasts, once per picture. t: seconds since the last one, k: how much of the body is still there
    ashes(where, t, k, come, dir) {
      const n = t * 60 * (.4 + .6 * k); for (const [bone, share] of PARTS) {
        const p = where(bone); if (!p) continue; let many = 4.2 * n * share * few; many = Math.floor(many) + (r() < many % 1 ? 1 : 0)
        for (let i = 0; i < many; i++) {
          const x = bell() * .13, y = bell() * .14, z = bell() * .13; if (come) { const l = .16 + r() * .14, R = 2.4 + r() * 2.2, q = -5, v = q / (1 - Math.exp(-q * l)); sparks.add(p[0] + x * R - dir * .25, Math.max(.03, p[1] + y * R + .1), p[2] + z * R, (-x * R + dir * .25) * v, (-y * R - .1) * v, -z * R * v, l, .0014 + r() ** 3 * .0036, q, .030, .78 + r() * .28, 0, 0, 0) } else ember(p[0] + x, p[1] + y, p[2] + z, x * 5 + bell() * .8 - dir * .3, .9 + r() * r() * 3.6, z * 5, .25 + r() * r() * .95, 1.15, -.9)
        }
        if (r() < n * .30 * share && !low) dark(p[0] + bell() * .1, p[1] + bell() * .1, p[2] - .06, bell() * .5 - dir * .2, .5 + r() * .8, .5 + r() * .5, .10 + r() * .07, .34 + r() * .30, .50, r() < .5 ? SOOT : ASH)
      }
      const c = where('chest'); if (c) light(c[0], c[1], c[2] + .50, GLOW, 1.7 * (come ? k : 1), 4.2, 9)
    },
    // the moment she is gone: what was a body hangs there as a cloud of ash in her shape, and falls apart
    vanish(where, dir, hot) {
      let x = 0, y = 0; for (const [bone, share] of PARTS) {
        const p = where(bone); if (!p) continue; if (bone === 'chest') { x = p[0]; y = p[1] } const m = Math.round(15 * share * few * (hot ? 1.4 : 1)); for (let i = 0; i < m; i++) ember(p[0] + bell() * .14, p[1] + bell() * .15, p[2] + bell() * .14, dir * (.2 + r() * 1.7) + bell() * 1.3, .5 + r() * r() * 4.2, bell() * 1.2, .3 + r() * r() * 1.2, 1.2, -.5)
        for (let i = 0; i < (low ? 1 : share > .8 ? 3 : 1); i++) dark(p[0] + bell() * .09, p[1] + bell() * .12, p[2] - .04 + bell() * .1, dir * (.25 + r() * .7) + bell() * .25, .25 + r() * .7, .62 + r() * .60, .13 + share * .05, .40 + r() * .34, .68, i % 2 ? ASH : SOOT)
        // the shape itself: thick, close to where the limb was and almost at rest, so that for a moment it still is somebody. It thins out from the edges
        for (let i = 0; i < (low ? 1 : share > 1 ? 7 : share > .8 ? 5 : 2); i++) dark(p[0] + bell() * .05, p[1] + bell() * .07 + .02, p[2] + bell() * .05, dir * (.06 + r() * .22), .05 + r() * .22, .62 + r() * .48, .13 + share * .05, .25 + r() * .15, 1, i % 3 ? CLOUD : SOOT)
        if (share > .6) { rag.flip = r() < .5; smoke.add(BURST, p[0], p[1], p[2] - .02, dir * (.2 + r() * .5), .2 + r() * .4, 0, .46 + r() * .22, .15 + share * .07, .36 + share * .10, round(), bell(), .80, SOOT[0], SOOT[1], SOOT[2], .10, rag) }
      }
      for (let i = 0; i < 4; i++) dust(x + bell() * .3, .04, bell() * .2, (i % 2 ? 1 : -1) * (.6 + r()), 0, .5 + r() * .4, .14, .44 + r() * .2, .4, ASH)
      flash.add(CORE, x, y, .10, dir * .3, .95, 0, .075, .20, .34, .8, 1, .74, .40, .5, bell()); light(x, y + .1, .55, GLOW, 2.6 * (hot ? 1.3 : 1), 5, 7); warp.add(PUNCH, x, y, .1, 0, 1, 0, .16, .5, .25, .9, 1); warp.add(BREATH, x, y + .5, -.3, 0, 1, 0, .8, .4, .8, .8, 1)
    },
    // and the moment she stands somewhere else: the air is pushed away, the ash that came along drifts off
    appear(x, dir, hot) {
      for (let i = 0; i < (low ? 3 : 7); i++) { const y = .25 + r() * 1.4; dark(x + bell() * .22, y, -.05 + bell() * .1, bell() * 1.6, .2 + r() * .6, .45 + r() * .4, .16, .48 + r() * .3, .58, i % 2 ? ASH : SOOT) }
      for (let i = 0; i < 46 * few; i++) { const a = round(), s = 1 + r() * r() * 4.5; ember(x + Math.cos(a) * .1, .3 + r() * 1.35, bell() * .2, Math.cos(a) * s, Math.sin(a) * s * .6 + .4, bell() * s * .4, .14 + r() * r() * .6, 1.1, 1) }
      for (const s of [-1, 1]) for (let i = 0; i < 2; i++) dust(x + s * .1, .04, bell() * .2, s * (1.3 + r()), 0, .45 + r() * .3, .13, .42 + r() * .2, .42, ASH); light(x, 1.05, .55, GLOW, 2.2 * (hot ? 1.3 : 1), 4.6, 8); warp.add(PUNCH, x, 1, .1, dir, 0, 0, .14, .2, .7, 1, 1)
    },

    // ---- a bow of fire. a: the hand in front, b: the hand on the string, k: how far it is drawn (0 to 1). Once per picture until it is let go
    draw(side, a, b, k, dir) {
      const q = bows[side], lead = (a[0] - b[0]) * dir >= 0 ? a : b, rear = lead === a ? b : a; q.asked = 0; q.dir = dir; q.k = k; q.loose = 9
      for (let i = 0; i < 3; i++) { q.grip[i] = lead[i]; q.nock[i] = rear[i] } let dx = lead[0] - rear[0], dy = lead[1] - rear[1]; const l = Math.hypot(dx, dy) || 1; if (l < .22 || dx * dir < .1) { dx = dir; dy = -.12 } else { dx /= l; dy /= l }
      q.way ??= [dir, 0]; q.way[0] = dx; q.way[1] = dy; q.up[0] = -dy * dir; q.up[1] = dx * dir; q.up[2] = -.20
    },
    // the rules let it go. Gives back where the arrow leaves the bow
    born(s) {
      let q = arrows.find((o) => o.id === null) || arrows.reduce((o, p) => (p.flown > o.flown ? p : o)); const w = bows[s.side], held = w.asked < 5, x = s.prevX ?? s.x; Object.assign(q, { id: s.id, side: s.side, x, y: s.y, dir: s.dir, v: s.v, flown: 0, gone: 0, step: 0, seed: r() })
      q.off[0] = 0; q.off[1] = held ? w.grip[1] + (w.way?.[1] || 0) * .3 - s.y : 0; q.off[2] = held ? w.grip[2] - DEPTH : 0; q.slope = held ? w.way[1] : 0; w.loose = 0
      const hx = held ? w.grip[0] : x, hy = held ? w.grip[1] : s.y; warp.add(PUNCH, hx, hy, .1, s.dir, 0, 0, .13, .12, .42, 1, 1); flash.add(CORE, hx + s.dir * .1, hy, .14, s.dir, 0, 0, .05, .14, .26, 1, 1, .84, .52, .5, 0); light(hx + s.dir * .2, hy, .5, GLOW, 2.0, 4.5, 9)
      for (let i = 0; i < 26 * few; i++) { const v = s.v * (.15 + r() ** 1.6 * .8); ember(hx, hy + bell() * .05, DEPTH + bell() * .05, s.dir * v, bell() * v * .22 + .2, bell() * v * .18, .10 + r() * r() * .45) }
    },
    fly(id, x, y, moved, v) {
      const q = arrows.find((o) => o.id === id); if (!q) return; q.x = x; q.y = y; q.flown += moved; q.step += moved; const near = Math.exp(-q.flown / .42), hy = y + q.off[1] * near, hz = DEPTH + q.off[2] * near
      while (q.step > .05) { q.step -= .05; const X = x - q.dir * (q.step + r() * .3); if (!low || r() < .5) ember(X, hy + bell() * .035, hz + bell() * .05, q.dir * v * (.04 + r() * .22), bell() * .5 + .15, bell() * .4, .16 + r() * r() * .7, .9, 2.4) }
      if (!low && moved > 0 && r() < moved * 3.4) dark(x - q.dir * (LONG * .9), hy + .03, hz - .08, q.dir * v * .06, .22 + r() * .3, .5 + r() * .4, .05, .24 + r() * .16, .36)
      if (hy < .5 && moved > 0 && r() < moved * 1.5) dust(x - q.dir * LONG, .03, hz + bell() * .12, q.dir * (.5 + r()), 0, .4 + r() * .3, .07, .24 + r() * .12, .26)
    },
    // it has met something, or its end. Whoever asks throws the flames
    gone(id) { const q = arrows.find((o) => o.id === id); if (q) { q.id = null; q.gone = .07 } },

    // ---- stone. A figure of it stands up out of somebody who leaves: the dust of it runs down and to both sides
    statue(x, dir) {
      for (let i = 0; i < (low ? 4 : 9); i++) dust(x + bell() * .2, i < 5 ? .04 : .4 + r() * 1.1, bell() * .16, (i % 2 ? 1 : -1) * (.5 + r() * 1.1), i < 5 ? 0 : -.35, .45 + r() * .45, .12, .40 + r() * .26, .42)
      for (let i = 0; i < 12; i++) chunk(x + bell() * .22, .3 + r() * 1.3, .1 + bell() * .16, bell() * .9, .3 + r() * .8, .3 + bell() * .6, .004 + r() * r() * .012, 1.8); marks.add(DUST, x, 0, round(), .5, 1.2, 14, .5)
    },
    // a statue breaks. p: how hard, dir: where to (0 it only falls in)
    crumble(x, dir, p, struck) {
      // the core of it: lumps as thick as a fist and a head, from the trunk and the thighs. The pieces of the surface that fly with them are shells, and between lumps they read as what broke off them
      for (let i = 0; i < (low ? 9 : 16); i++) { const h = .55 + r() * .95; chunk(x + bell() * .12, h, bell() * .10, dir * (.3 + r() * 1.7) * p + bell() * .7, .2 + r() * 1.5 * p, bell() * .8, i < 4 ? .085 + r() * .035 : .045 + r() * .035, 2.8 + r() * 1.6, .62) }
      const y = 1.02; for (let i = 0; i < 46; i++) { const h = r() * 1.62, big = i < 12; chunk(x + bell() * .20, h, bell() * .18, dir * (.4 + r() * 2.6) * p + bell() * 1.2, .4 + r() * 2.0 * p, bell() * 1.3, big ? .026 + r() * .030 : .006 + r() * r() * .018, 2.4 + r() * 1.6, .55) }
      for (let i = 0; i < (low ? 6 : 13); i++) { const h = .1 + r() * 1.5; dust(x + bell() * .2, h, bell() * .2, dir * (.3 + r() * 1.5) * p + bell() * .8, bell() * .4, .55 + r() * .65, .18 + r() * .08, .55 + r() * .45, .55, i % 3 ? PALE : STONE) }
      out.surge(x, 0, .55 + p * .25, .34); marks.add(DUST, x, 0, round(), .85, 1.3, 30, .7); if (struck) { flash.add(CORE, x, y, .16, dir || 1, .2, 0, .05, .13, .22, .9, 1, .92, .78, .5, bell()); warp.add(PUNCH, x, y, .1, dir || 1, 0, 0, .12, .15, .6, .9) }
    },
    // a chip off a statue that holds
    chip(x, y, dir) { for (let i = 0; i < 16; i++) chunk(x, y + bell() * .1, .1 + bell() * .1, -dir * (.4 + r() * 2.6), .3 + r() * 2.2, bell() * 1.2, .005 + r() * r() * .018, 2.2); for (let i = 0; i < 4; i++) dust(x, y + bell() * .1, .05, -dir * (.6 + r()), .2, .4 + r() * .3, .10, .34 + r() * .16, .5) },
    // somebody turns to stone from the place where they touched it, or comes out of it again. p: how hard they are knocked out of it, 0: it only falls off them
    crust(where, p, dir) {
      for (const [bone, share] of PARTS) { const q = where(bone); if (!q) continue; const n = Math.round((p > 0 ? 3.4 : 1.4) * share); for (let i = 0; i < n; i++) chunk(q[0] + bell() * .10, q[1] + bell() * .10, q[2] + .08 + bell() * .08, dir * r() * 2.6 * p + bell() * (.5 + p), .2 + r() * (.7 + 1.9 * p), .3 + bell() * 1.0, .006 + r() * r() * (p > 0 ? .024 : .012), 2.0 + r()); if (r() < .75 * share) dust(q[0], q[1], q[2], dir * r() * p + bell() * .5, .1, .40 + r() * .35, .11, .34 + r() * .20, .42) }
    },

    // once per picture, before the layers go to the card. The strokes are begun and sent off by index.js
    update(t, real) {
      for (const q of bows) {
        q.asked += real * 60; if (q.loose < 9) q.loose += t; const want = q.asked < 2.5 ? 1 : 0, was = q.on; q.on = want ? Math.min(1, q.on + t * 9) : Math.max(0, q.on - real * 5.5); if (!(q.on > 0)) continue
        const g = q.grip, out_ = smooth(0, .42, want ? Math.min(q.k * 1.15, q.on) : q.on), pull = smooth(.22, .88, q.k), hum = q.loose < .4 ? Math.sin(q.loose * 95) * Math.exp(-q.loose * 13) * .05 : 0, heat = (want ? .55 + .45 * smooth(.1, .8, q.k) : q.on) * (was > 0 ? 1 : .5), [wx, wy] = q.way || [q.dir, 0], S = .66 * (1 - .10 * pull)
        for (const s of [1, -1]) {          // two limbs out of the hand, bent back by the string
          const back = .10 + .20 * pull, H = S * out_ * (s > 0 ? 1.05 : .95); for (let i = 0; i < 3; i++) { const d = i === 0 ? wx : i === 1 ? wy : 0; A[i] = g[i]; B[i] = g[i] + q.up[i] * s * H * .62 + d * (.075 - .02 * pull); C[i] = g[i] + q.up[i] * s * H - d * back } strokes.add(A, B, C, .021, .008, heat, { flow: 1.1, seed: q.seed + s * .31 })
          if (out_ > .9 && (want || q.on > .5)) { for (let i = 0; i < 3; i++) { const d = i === 0 ? wx : i === 1 ? wy : 0, rest = g[i] - d * (.11 + hum); A[i] = want && q.loose > 8 ? lerp(rest, q.nock[i], smooth(.25, .5, q.k)) : rest; B[i] = (A[i] + C[i]) / 2 } strokes.add(A, B, C, .0045, .0045, heat * .62, { flow: .3, seed: q.seed + s * .77 }) }
        }
        if (want && q.k > .34) { const n = smooth(.34, .62, q.k), L = .30 + .5 * n; for (let i = 0; i < 3; i++) { const d = i === 0 ? wx : i === 1 ? wy : 0; q.tip[i] = g[i] + d * .24; A[i] = q.tip[i] - d * L * n; B[i] = (A[i] + q.tip[i]) / 2 } strokes.add(A, B, q.tip, .010, .017, .35 + .65 * n, { flow: -1.6, kind: 1, seed: q.seed }) }
        q.owed += t * 34 * few * heat; while (q.owed > 1) { q.owed--; const s = bell(), H = S * out_ * s; ember(g[0] + q.up[0] * H, g[1] + q.up[1] * H, g[2] + bell() * .04, bell() * .5, .5 + r() * 1.4, bell() * .4, .18 + r() * r() * .6, .85, -.6) }
        light(g[0] + q.dir * .05, Math.max(g[1], .6), g[2] + .42, GLOW, 1.9 * heat * out_, 4, 12, q.lamp)
      }
      for (const q of arrows) {
        const live = q.id !== null; if (!live && !(q.gone > 0)) continue; if (!live) q.gone -= real; const near = Math.exp(-q.flown / .42), before = Math.exp(-Math.max(0, q.flown - LONG) / .42), L = Math.min(LONG, .42 + q.flown), heat = live ? 1 : Math.max(0, q.gone / .07)
        q.head[0] = q.x + q.dir * .06; q.head[1] = q.y + q.off[1] * near; q.head[2] = DEPTH + q.off[2] * near; q.tail[0] = q.x - q.dir * L; q.tail[1] = q.y + q.off[1] * before + .015; q.tail[2] = DEPTH + q.off[2] * before; for (let i = 0; i < 3; i++) q.bend[i] = (q.head[i] + q.tail[i]) / 2; strokes.add(q.tail, q.bend, q.head, .012, .024, heat, { flow: -q.v * .55, kind: 1, seed: q.seed })
        if (live) { light(q.head[0] - q.dir * .15, Math.max(q.head[1] + .16, .42), q.head[2] + .40, GLOW, 2.3, 4.2, 13, q.lamp); if (!low) light(q.head[0] - q.dir * .3, Math.max(q.head[1], .5), -.85, GLOW, 5, 5.5, 13, q.back) }
      }
    },
    clear() { for (const q of bows) { q.on = 0; q.asked = 9; q.loose = 9 } for (const q of arrows) { q.id = null; q.gone = 0 } strokes.clear() },
  }
}
