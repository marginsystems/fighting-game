// Mako's scenes with recorded takes. Frames are steps of the rules, pictures belong to the take (30 a second).
import { cam, go, orbit, ease, out, flow } from './shots.js'
import { pair } from './takes.js'
import { smooth, add, clamp, mix3, sub, unit, mad } from '../math.js'

export const FIT = { slammer: [-.35, 1.894, -4.5], takedown: [1.672, .075, 180.4], shackle: [-1.256, -.291, 30], brutal: [1.9, .266, 179.6], uppercut: [1.4, 1.8, 300] }

export const FLASH = () => ({
  len: 33, grade: { sat: .8, con: 1.08, vig: .4 }, a: [[0, { take: 'taunt_flex', keys: [[0, 24], [33, 46]], melt: 7 }]],
  look: (u, s) => { const h = s.p('head', [.04, .07, 0]); return go(cam([h[0] + 1.0, h[1] - .55, 1.0], add(h, [.02, -.12, 0]), 36, 6, h), cam([h[0] + .74, h[1] - .30, .80], add(h, [.02, -.05, 0]), 30, 3, h), out(u)) },
})

// ducks under her arm, whips her over by the wrist and drives her into the floor
function throwMako(s) {
  const DOWN = 79, P = pair(s.A.h.anim, s.B.h.anim, 'slammer', FIT.slammer, { from: 134, at: [.35, 0], aim: 150 }), K = [[0, 134], [16, 146], [44, 158], [66, 169.2], [DOWN, 178.5], [96, 186]]
  return {
    level: P.level(12, 66, 186), a: [[0, P.A(K, { melt: 9 })]], b: [[0, P.V([...K, [112, 195], [126, 202]], { melt: 9, way: (t) => [.18 * smooth(62, DOWN, t), 0] })]], pace: [[0, 1.1], [22, 1], [40, .7], [58, .5], [64, .5], [72, 1.1], [DOWN - 1, 1.2], [DOWN + 1, .45], [96, 1]], holds: [[DOWN, .2]], blows: [{ at: (q) => q.p('b', 'chest'), kind: 'heavy' }],
    fix(q, t) {          // both his hands stay on her wrist until she has gone over
      const k = smooth(2, 8, t) * (1 - smooth(65, 71, t)); if (k <= 0) return
      q.B.hand('L', mix3(mix3(q.A.at('handL'), q.A.at('handR'), .5), q.B.at('handL'), .15 + .5 * smooth(44, 62, t)), { k, off: [0, 0, 0] }); const w = q.B.at('handL'), up = unit(sub(q.B.at('foreL'), w)); q.A.hand('L', mad(w, up, .02), { k }); q.A.hand('R', mad(w, up, .12), { k })
    },
    shots: [[0, ({ t }) => flow([[0, cam([.5, 1.2, 4.2], [.5, 1.05, 0], 32)], [34, orbit([.45, 1.12, 0], 56, -4, 3.2, 40, 3)], [60, orbit([.55, .90, 0], 62, -5, 3.0, 40, -2)], [DOWN, orbit([.6, .55, 0], 40, 2, 2.9, 41, -4)], [96, cam([.6, 1.2, 4.9], [.6, 1.0, 0], 33, 0)]], t)]],
    cues: [[2, (q) => q.cue('throw.grab')], [30, (q) => q.feel('b', 'fear')], [DOWN, (q) => { q.cue('throw.break', .8); q.slam(q.p('b', 'chest'), 1.3); q.kick(1.1); q.dust(q.p('b', 'root'), 1.2); q.feel('b', 'pain') }]], enter: .16, leave: .3,
  }
}

// hook, hook to the body, knee: she folds over it, and the uppercut lifts her off her feet. The last hit is the floor
function steelmill(s) {
  const X = .98, KNEE = 84, CUT = 98, UP = 116, LAND = 168, P = pair(s.A.h.anim, s.B.h.anim, 'brutal', FIT.brutal, { from: 27.5, at: [.08, .43], aim: 39 }), v = P.v(45.5), u0 = pair(s.A.h.anim, s.B.h.anim, 'uppercut', FIT.uppercut, { from: 25, at: [0, 0], aim: 33.6 }).v(25)
  const U = pair(s.A.h.anim, s.B.h.anim, 'uppercut', FIT.uppercut, { from: 25, at: [v[0] - u0[0], v[1] - u0[1]], aim: 33.6 }), FAR = 1.5, NEAR = .20, za = U.a(96)[1], zb = U.v(96)[1]          // she stands NEAR metres closer than in the recording, so that his arm stays bent, and is carried FAR metres further. Both end in the line of the fight
  return {
    a: [[0, { take: 'right_hook', keys: [[0, 6], [6, 9], [24, 20]], at: [0, 0, 0], melt: 4 }], [24, { take: 'hook_body', keys: [[24, 18], [44, 30], [60, 40]], at: [.1, 0, 0], melt: 8 }], [60, P.A([[60, 27.5], [KNEE, 39], [CUT, 45.5]], { melt: 8 })], [CUT, U.A([[CUT, 25], [UP, 33.6], [UP + 6, 36.5], [138, 43], [LAND, 57], [212, 76], [260, 96]], { melt: 0, way: (t) => [0, -za * smooth(LAND, 250, t)] })]],
    b: [[0, { take: 'hit_head_s1', keys: [[0, 5], [8, 10], [30, 24]], at: [X, 0, 180], melt: 3 }], [44, { take: 'hit_rib', keys: [[44, 8], [52, 15], [78, 30]], at: [X + .05, 0, 180], melt: 3 }], [77, P.V([[77, 35.6], [KNEE, 39], [CUT, 45.5]], { melt: 5 })], [CUT, U.V([[CUT, 25], [UP, 33.6], [UP + 6, 36.5], [138, 43], [LAND, 57], [192, 70], [216, 82], [260, 96]], { melt: 0, way: (t) => { const u = clamp((t - UP) / (LAND - UP)), w = u + .06 * smooth(LAND, LAND + 26, t); return [(FAR + NEAR) * w / 1.06 - NEAR, -zb * w / 1.06] } })]],
    pace: [[0, 1.1], [40, 1], [48, .8], [60, 1.1], [80, .8], [92, .6], [CUT, .7], [UP - 5, .5], [UP, .12], [UP + 7, .22], [UP + 14, .6], [146, .75], [LAND - 4, 1.1], [LAND, .4], [LAND + 10, .9], [260, 1.35]], holds: [[14, .06], [44, .10], [KNEE, .14], [UP, .26], [LAND, .10]],
    blows: [{ at: (q) => q.p('b', 'head', [.05, .05, 0]) }, { at: (q) => q.p('a', 'handR') }, { at: (q) => q.p('b', 'spine', [.1, 0, 0]), kind: 'heavy' }, { at: (q) => q.p('a', 'handR') }, { at: (q) => q.p('b', 'chest'), kind: 'solid' }],
    fix(q, t) {
      if (t < CUT) return; const bent = 1 - smooth(UP - 5, UP + .5, t), k = smooth(UP - 7, UP - .5, t) * (1 - smooth(UP + 2, UP + 9, t))
      if (bent > 0) { q.B.bend('waist', [0, 0, 1], -.70 * bent); q.B.bend('neck', [0, 0, 1], -.25 * bent) } if (k > 0) q.A.hand('R', add(q.B.at('head'), [-.05, -.10, .03]), { k })          // still folded from the knee when the fist comes up under the chin
    },
    shots: [
      // the angles come from the camera that looks for the blow (best_view.js), see recorded_sable.js
      [0, ({ t }) => go(cam([.2, 1.2, 3.8], [.5, 1.15, 0], 34, 0), orbit([.55, 1.2, 0], -18, 13, 3.1, 39, -4), smooth(0, 26, t))], [30, ({ u, r }) => go(orbit([.55, 1.1, 0], 36, 25, 2.7, 43, 5), orbit([.55, 1.15, 0], 14, 17, 2.4, 40, 2), ease(u) + r * .03)],
      [66, ({ t, r }) => go(orbit([.62, 1.0, 0], 24, -9, 3.0, 40, 5), orbit([.72, 1.0, 0], 8, -6, 2.5, 38, 2), smooth(66, KNEE + 4, t) + r * .02)],
      [CUT, ({ t, r }) => go(orbit([.45, 1.05, 0], -30, -14, 3.1, 40, -6), orbit([.62, 1.35, 0], -20, -20, 2.6, 40, -3), smooth(CUT, UP + 6, t) + r * .02)],
      // she goes up and away over the wet floor
      [UP + 9, ({ t, r }) => go(orbit([.80, 1.32, 0], -20, 2, 3.3, 42, 3), orbit([1.35, 1.22, 0], -40, 3, 3.4, 42, -2), smooth(UP + 9, LAND - 8, t) + r * .01)],
      // from beside his leg: head and shoulders meet the floor, then back to the view of the fight
      [LAND - 10, ({ t, r }) => flow([[LAND - 10, orbit([1.95, .78, 0], -72, -7, 3.0, 40, 4)], [LAND + 18, orbit([2.05, .50, 0], -62, -2, 2.8, 38, 1)], [260, cam([1.1, 1.2, 4.9], [1.05, 1.0, 0], 34, 0)]], t + r * 2)],
    ],
    grade: [[0, { sat: .86, con: 1.05, vig: .33 }], [UP - 8, { sat: .7, con: 1.1, vig: .4 }], [LAND + 20, { sat: 1, con: 1.05, vig: .32 }]],
    cues: [[2, (q) => q.cue('steelmill.chain')], [UP, (q) => { q.inkFor(.08); q.cue('steelmill.upper'); q.kick(1.2); q.feel('b', 'pain'); q.blood(q.p('b', 'head'), [.4, 1, .2], .8) }], [LAND, (q) => { q.cue('steelmill.slam'); q.slam(q.p('b', 'chest'), 1.4); q.dust(q.p('b', 'chest'), 1.2); q.feel('b', 'ko') }]], mood: 'super', leave: .45,
  }
}

export const SCENES = { throwMako, steelmill }
