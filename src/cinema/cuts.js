// Sable's finisher THOUSAND CUTS. The rain stops in the air. She walks through the hanging drops round him, and where her blade passes a hair-thin line stays. She sheathes it; the click lets time go on, and every cut opens at once.
import { cam, go, ease, out, follow, wide } from './shots.js'
import { lerp, smooth, add, sub, len, clamp, mix3, unit, cross } from '../math.js'
import { blade, inHand } from './props.js'
import { walk, curve } from './track.js'
import { Drops } from './drops.js'

const X = 1.35, STILL = 62, FROM = 100, TO = 430, CLICK = 474, APART = 492
const path = curve([[0, 0], [.50, .46], [1.20, .90], [1.95, .72], [2.26, 0], [1.88, -.58], [1.32, -.66], [.88, -.52], [.10, -.12], [-1.15, .30]])
/* The planes of the cuts, all told on the frozen body: a joint and a place on it, and the way the plane looks. up: how much along the world, along: how much along the joint itself, side: toward the camera, x: to the right */
const PLANES = [
  ['chest', [.02, -.10, 0], { up: .72, side: -.66, x: .18 }], ['armR', [0, -.17, 0], { along: .92, up: .12, x: .30 }], ['foreR', [0, -.13, 0], { along: .96, x: -.22 }],
  ['waist', [0, .05, 0], { up: .93, side: .30, x: -.20 }], ['thighL', [0, -.22, 0], { up: .90, side: .34, x: .24 }], ['armL', [0, -.24, 0], { along: .95, up: -.10, side: .2 }],
  ['shinR', [0, -.16, 0], { up: .94, side: -.22, x: -.24 }], ['neck', [0, .055, 0], { up: .95, x: -.20, side: .18 }],
]
/* her strokes: frames, hand, from one place on him to another, and which planes open there */
const STROKES = [
  [150, 168, 'L', ['chest', [.10, .02, .14]], ['waist', [.04, .02, .15]], [0]],
  [176, 190, 'L', ['armR', [.02, .03, .05]], ['armR', [0, -.20, .05]], [1]],
  [197, 212, 'L', ['foreR', [0, -.02, .03]], ['handR', [0, 0, .03]], [2]],
  [222, 250, 'L', ['chest', [-.13, .16, .14]], ['waist', [-.13, .09, -.14]], [3]],
  [290, 302, 'L', ['thighL', [-.07, -.12, -.09]], ['thighL', [.04, -.16, -.09]], [4]],
  [305, 315, 'L', ['armL', [-.02, -.05, -.05]], ['handL', [0, -.02, -.02]], [5]],
  [318, 324, 'L', ['chest', [.08, .02, -.12]], ['chest', [.10, .10, -.04]], [6]],
  [327, 338, 'L', ['neck', [.05, .05, -.06]], ['neck', [.08, .06, -.03]], [7]],
]

export function cuts(s) {
  const kit = s.kit, knives = kit.knives ||= [blade(), blade()], rain = kit.drops ||= new Drops(), body = s.body('b'), gore = s.gore, big = s.foe === 'mako' ? 1.12 : 1; let lines = null
  // the planes in the world, at the pose he is frozen in
  const planes = () => PLANES.map(([bone, off, w]) => { const at = s.B.at(bone, off.map((n) => n * big)), k = w.along ? unit(sub(at, s.B.at(bone, [off[0], off[1] - .1, off[2]]))) : [0, 0, 0]; return { at: s.w(at), normal: unit(s.way([k[0] * (w.along || 0) + (w.x || 0), k[1] * (w.along || 0) + (w.up || 0), k[2] * (w.along || 0) + (w.side || 0)])) } })
  const stride = (p, foot, k) => { const o = foot === 'R' ? 1 : -1, w = Math.cos(p * Math.PI), dip = smooth(.50, .57, k) * (1 - smooth(.62, .69, k)); return { root: [.05 * dip, -.03 - .022 * Math.cos(p * Math.PI * 2) - .25 * dip, 0], turn: [-7 * o * w, 2 + 20 * dip, 0], waist: [4 * o * w, 0, 0], chest: [9 * o * w, -2, 0], neck: [0, 2, 0], head: [-5 * o * w, 4, 0], aR: [.93, -76 + 7 * o * w, 62, 24], hR: ['fist', 30, 0, 0], aL: [.93, -76 - 7 * o * w, 62, 24], hL: ['fist', 30, 0, 0] } }
  const seen = () => s.p('b', 'head', [.02, .08, 0])
  return {
    len: 566, stay: true, near: X, room: [-3.4, 2.9], enter: .5, leave: .5, melt: 10,
    a: { loose: 1, keys: [
      [0, {}], [34, { root: [-.02, -.04, 0], turn: [46, 0, 0], waist: [0, 0, 0], chest: [-4, -2, 0], neck: [0, 2, 0], head: [22, 6, 0], aL: [.80, -58, 10, 30], hL: ['relax', 40, 0, 0], aR: [.88, -72, 70, 30], hR: ['fist', 30, 0, 0], pL: [.20, -.07, 14, 0, 0, 8], pR: [-.20, .09, 60, 0, 0, 10] }, 'io'],
      [58, { root: [-.02, -.035, 0], turn: [36, -3, 0], chest: [-6, -4, 0], head: [20, -4, -3], aL: [.62, 22, 14, 54], hL: ['point', 10, 34, 0] }, 'io'], [82, { head: [16, 2, 2], aL: [.63, 26, 12, 54] }, 'io'],
      ...walk({ from: FROM, to: TO, steps: 14, path, wide: .055, lift: .055, toe: 5, roll: 22, mid: true, pose: stride }),
      // she stands, the blade turns once in her hand and goes home
      [446, { root: [0, -.05, 0], turn: [18, 0, 0], waist: [0, 0, 0], chest: [6, 0, 0], neck: [0, 2, 0], head: [-4, 4, 0], aR: [.86, -74, 90, 30], aL: [.60, -30, 34, 44], hL: ['fist', 40, 0, 0] }, 'io'],
      [462, { turn: [22, 2, 0], head: [-2, 10, 0], aL: [.52, -58, 40, 40], hL: ['fist', 70, 0, 0] }, 'io'], [CLICK, { root: [0, -.055, 0], aL: [.60, -70, 60, 34], hL: ['fist', 80, 10, 0], head: [0, 12, 0] }, 'in'],
      [492, { aL: [.88, -70, -50, 24], hL: ['relax', 40, 0, 0], head: [0, 6, 0] }, 'io'], [526, { root: [0, -.04, 0], turn: [10, 0, 0], head: [0, 2, 0], aR: [.92, -80, 80, 24], hR: ['relax', 30, 0, 0], aL: [.92, -74, -56, 24] }, 'io'], [566, { head: [16, 8, 0], neck: [6, 4, 0], chest: [4, 0, 0] }, 'io'], [640, { head: [4, 2, 0], neck: [0, 2, 0], chest: [0, 0, 0] }, 'io'],
    ] },
    b: { base: 'hurt', loose: 2, keys: [
      [0, { go: [X], root: [-.02, -.14, 0], turn: [56, 10, 3], waist: [0, 6, 0], chest: [0, 12, 2], neck: [0, 4, 0], head: [24, 24, 12], aL: [.93, -80, 20, 24], hL: ['relax', 30, 0, 0], aR: [.93, -84, 70, 24], hR: ['relax', 30, 0, 0] }],
      [26, { root: [.03, -.16, 0], turn: [52, 14, -3], chest: [0, 14, -2], head: [10, 28, -6] }, 'io'],
      // he sways back with open arms, and there he stays
      [STILL, { root: [-.05, -.10, 0], turn: [48, -6, 2], waist: [0, -2, 0], chest: [-4, -8, 2], neck: [0, -6, 0], head: [20, -16, 8], aL: [.93, -46, -34, 30], hL: ['spread', 20, 0, 0], aR: [.93, -50, 82, 30], hR: ['spread', 20, 0, 0], pL: [.24, -.13, 18, 0, 0, 8], pR: [-.24, .14, 62, 0, 0, 8] }, 'out'], [CLICK, {}, 'lin'],
      [APART - 2, { root: [-.035, -.125, 0], turn: [48, -3, 2], head: [18, -10, 6] }, 'in'],
    ] },
    pace: [[0, 1], [320, 1], [327, .42], [339, .42], [352, 1], [CLICK, 1], [CLICK + 3, .50], [APART, .34], [506, .30], [530, .32], [542, .8], [552, 1]],
    grade: [[0, {}], [40, { sat: .96, con: 1.06, vig: .36 }], [STILL, { sat: .74, con: 1.09, vig: .44 }], [CLICK, { sat: .74, con: 1.09, vig: .44 }], [CLICK + 5, { sat: 1.08, con: 1.08, vig: .40 }], [700, { sat: 1.08, con: 1.08, vig: .42 }]],
    start: (q) => { body.slice?.([]); q.world.fx.rain?.(0, { amount: 1 }); q.feel('a', 'neutral'); q.feel('b', 'pain', .5); const h = q.w([.10, 1.5, .1]), c = q.w([X, 1.4, .2]); rain.start(q.world.scene, [[[c[0] - 3.2, c[0] + 3.2], [.06, 3.0], [-2.2, 2.7], 420], [[h[0] - .6, h[0] + 1.0], [1.15, 1.9], [-.5, .75], 60], [[c[0] - 1.2, c[0] + 1.2], [.7, 2.6], [-1.2, 1.3], 160]]) },
    stop: (q) => { body.slice?.([]); rain.off(); q.world.fx.rain?.(false); for (const k of knives) k.visible = false },
    cues: [
      [44, (q) => { q.world.fx.rain?.(1, { amount: 1 }); q.cue('freeze', .6) }], [FROM + 6, (q) => q.cue('drops', 0)], [268, (q) => q.cue('drops', 1.4)], [364, (q) => q.cue('heart', 1.2)], ...STROKES.map(([a]) => [a + 2, (q) => q.cue('line', 1.2)]), [446, (q) => q.cue('whip', -1)],
      [CLICK, (q) => { q.cue('sheathe', -1); q.cue('release', 1); rain.drop(); q.world.fx.rain?.(0, { amount: 1, red: gore ? .25 : 0 }) }], [CLICK + 4, (q) => { q.cue('open', 1.3); q.feel('b', 'ko') }],
      [FROM + 2, () => { lines = body.slice?.(planes(), { line: 0 }) || null }],
      [APART, (q) => { lines?.open(.55); q.world.fx.rain?.(0, { amount: 1, red: gore }); burst(q, 1); if (lines) lines.land = (at, speed) => { if (speed > 1.6) { q.world.fx.dust?.({ x: at[0], z: at[2], power: .25, kind: 'land' }); q.cue('gore', X, { db: -8 }) } } }],
      [APART + 8, (q) => burst(q, .8)], [APART + 20, (q) => burst(q, .6)], [524, (q) => { q.dust([X, 0, 0], .5); q.cue('gore', X) }],
    ],
    each: (q, t, real) => {
      const f = smooth(44, STILL, t), still = t < CLICK; if (rain.on) { const at = (b, o) => q.w(q.p('a', b, o)); rain.update(still ? real : q.dt, still ? f : 0, still && t > 40 ? [[at('head', [0, .08, 0]), .19], [at('chest', [0, .05, 0]), .27], [at('waist'), .24], [at('handL'), .10], [at('handR'), .10], [at('shinL'), .12], [at('shinR'), .12]] : [], q.real) }
      // a line comes up behind the blade, thin and pale at first; the click opens them all
      if (lines && t < APART) for (const [a, b, , , , which] of STROKES) for (const i of which) lines.line(smooth(a + 1, b + 6, t) * lerp(.42, 1, gape(t)), i)
    },
    fix: (q, t) => {
      const { A } = q
      if (t > 104 && t < 380) A.look(seen(), smooth(104, 126, t) * smooth(380, 360, t), 62)
      for (const [a, b, h, from, to] of STROKES) { const k = smooth(a - 9, a, t) * smooth(b + 10, b, t); if (k <= 0) continue; const u = smooth(a, b, t), p = mix3(q.p('b', from[0], from[1].map((n) => n * big)), q.p('b', to[0], to[1].map((n) => n * big)), u), own = A.at('arm' + h), n = unit([own[0] - p[0], (own[1] - p[1]) * .5, own[2] - p[2]]), i = [-n[0], -n[1], -n[2]], d = unit(cross(i, [0, -1, 0])), far = clamp(len(sub(own, p)) - .42, .225, .276);      // the point just touches where the arm is short
        A.hand(h, add(p, [n[0] * far, n[1] * far + .012, n[2] * far]), { k, lean: 28, dir: h === 'L' ? d : [-d[0], -d[1], -d[2]], palm: [0, -1, 0] }) }
      const home = smooth(456, CLICK, t) * smooth(490, 477, t); if (home > 0) A.hand('L', A.at('thighL', [.02, .05, -.12]), { k: home })
      for (const [i, h] of ['L', 'R'].entries()) if (t > 8 && t < (h === 'L' ? CLICK - 3 : 700)) inHand(A, h, knives[i], { along: .045, turn: h === 'L' && t > 430 && t < 462 ? smooth(436, 458, t) * Math.PI * 2 : 0 }); else knives[i].visible = false
    },
    shots: [
      [0, ({ u, s: q }) => go(cam([-.70, 1.30, 2.70], [.72 + q.off * .5, 1.08, 0], 36, 0), cam([-.62, 1.28, 1.90], [.95 + q.off * .8, 1.22, 0], 34, -1), ease(u))],
      // her eyes over the blade while the rain comes to a stop
      [44, (k) => { const h = k.mem.h ||= k.s.p('a', 'head', [.05, .06, 0]); return go(cam(add(h, [.72, -.02, .66]), add(h, [.03, -.05, .02]), 30, 0, h), cam(add(h, [.60, .02, .42]), add(h, [.03, -.03, .03]), 27, -2, h), ease(k.u)) }],
      [FROM - 2, ({ u }) => go(cam([.10, .34, 3.60], [.70, 1.00, 0], 41, 0), cam([1.05, .52, 3.05], [.95, 1.04, .05], 39, 0), ease(u))],
      // he hangs there with open arms, she comes past, the point runs along his ribs
      [144, ({ u, s: q }) => { const c = q.p('b', 'chest', [.02, .02, .06]); return go(cam([-.46, 1.12, .12], add(c, [-.06, .02, .30]), 36, 2, c), cam([-.16, 1.26, .30], add(c, [0, .06, .28]), 35, -1, c), ease(u)) }],
      [194, ({ u, s: q }) => { const c = q.p('b', 'chest', [-.05, 0, 0]); return go(cam([2.66, 1.62, -1.28], add(c, [.12, .02, .06]), 40, -2), cam([2.24, 1.50, -1.66], add(c, [.10, -.02, 0]), 38, 2), ease(u)) }],
      // from above: her circle round him, the drops like stars over wet steel
      [262, ({ u }) => go(cam([1.00, 3.70, 1.05], [1.56, 1.10, -.30], 45, -16), cam([1.30, 3.30, .72], [1.44, 1.15, -.34], 44, 12), ease(u))],
      // the last one, slow, across the throat. Both faces
      [320, (k) => { const c = k.s.p('b', 'head', [.05, .04, 0]), h = follow(k, 'h', mix3(c, k.s.p('a', 'head', [.05, .05, 0]), .5), 7); return go(cam(add(h, [-.06, -.02, 1.36]), add(h, [0, -.07, 0]), 35, 0, c), cam(add(h, [-.10, .02, 1.10]), add(h, [0, -.05, 0]), 33, -2, c), ease(k.u)) }],
      [353, (k) => { const h = follow(k, 'h', k.s.p('a', 'chest', [0, .20, 0]), 6); return go(cam([-2.95, .62, .72], add(h, [0, -.12, 0]), 33, 0, h), cam([-2.62, 1.08, .92], add(h, [.02, -.02, 0]), 31, 1, h), ease(k.u)) }],
      // the blade goes home. He is still standing, out of focus
      [448, (k) => { const h = k.mem.h ||= k.s.p('a', 'head', [.05, .05, 0]); return go(cam(add(h, [-.72, .02, .50]), add(h, [.10, -.09, -.06]), 32, 1, h), cam(add(h, [-.60, .04, .36]), add(h, [.10, -.05, -.05]), 30, 0, h), ease(k.u)) }],
      [CLICK + 3, ({ r }) => go(cam([.12, 1.16, 2.35], [1.33, 1.08, 0], 39, 0), cam([.40, .96, 1.90], [1.33, .98, 0], 40, 3), out(r / 1.6))],
      // she does not look back
      [506, (k) => { const h = k.mem.h ||= k.s.p('a', 'chest', [0, .05, 0]); return go(cam([-2.84, .44, 1.30], add(h, [.30 + 1.48 * wide(k.s), -.02, -.16]), 47, 0, h), cam([-3.10, .38, 1.52], add(h, [.34 + 1.72 * wide(k.s), -.02, -.16]), 46, 0, h), out(k.r / 5)) }],
    ],
  }
  function gape(t) { return smooth(CLICK + 1, APART, t) }
  // what the opened cuts throw: blood, or sparks and dust when blood is off
  function burst(q, k) {
    const at = [['neck', [0, .05, 0], [-.2, 1, .1]], ['chest', [.05, .05, .08], [-.6, .3, .8]], ['waist', [.05, .05, 0], [-.7, .2, -.5]], ['foreR', [0, -.05, 0], [-.3, .4, 1]], ['armL', [0, -.15, 0], [-.2, .4, -1]], ['thighR', [.03, -.15, 0], [-.6, .2, .6]], ['thighL', [.03, -.25, 0], [-.6, .3, -.5]]]
    for (const [b, o, d] of at) { const p = q.p('b', b, o); if (gore) q.blood(p, d, k); else { q.sparks(p, d, k * .5, .25); q.dust([p[0], 0, p[2]], .3 * k) } }
  }
}
