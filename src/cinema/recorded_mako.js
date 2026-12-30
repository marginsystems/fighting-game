// Mako's scenes with recorded takes. Frames are steps of the rules, pictures belong to the take (30 a second).
import { cam, go, orbit, ease, out, flow } from './shots.js'
import { pair, travel } from './takes.js'
import { smooth, add, clamp, mix3, sub, unit, mad, cross, len } from '../math.js'

export const FIT = { slammer: [-.35, 1.894, -4.5], takedown: [1.672, .075, 180.4], shackle: [-1.256, -.291, 30], brutal: [1.9, .266, 179.6], uppercut: [1.4, 1.8, 300] }

export const FLASH = () => ({
  len: 33, grade: { sat: .8, con: 1.08, vig: .4 }, a: [[0, { take: 'taunt_flex', keys: [[0, 24], [33, 46]], melt: 7 }]],
  look: (u, s) => { const h = s.p('head', [.04, .07, 0]); return go(cam([h[0] + 1.0, h[1] - .55, 1.0], add(h, [.02, -.12, 0]), 36, 6, h), cam([h[0] + .74, h[1] - .30, .80], add(h, [.02, -.05, 0]), 30, 3, h), out(u)) },
})

// in the recording his knee passes beside her. Here it drives into her belly and the shin folds under it. k: how much
export function knee(q, k) {
  if (k <= 0) return; const h = q.A.at('thighR'), j = q.A.at('shinR'), f = q.A.at('footR'), to = mad(h, unit(sub(add(q.B.at('waist'), [-.23, .02, 0]), h)), len(sub(j, h))), foot = mad(to, unit([-.22, -.97, 0]), len(sub(f, j)))
  q.A.foot('R', foot, { k, off: [0, 0, 0], pole: mix3(unit(sub(j, mix3(h, f, .5))), unit(sub(to, mix3(h, foot, .5))), k) })
}
const BACK = .10, SHOVE = .08          // she stands a little further away for it, and is pushed back by it

// ducks under her arm, whips her over by the wrist and drives her into the floor
function throwMako(s) {
  const DOWN = 79, SLIDE = .18, P = pair(s.A.h.anim, s.B.h.anim, 'slammer~', FIT.slammer, { from: 134, at: [.35, 0], aim: 150 }), K = [[0, 134], [16, 146], [44, 158], [66, 169.2], [DOWN, 178.5], [96, 186]]
  return {
    level: P.level(12, 66, 186, 1, SLIDE), a: [[0, P.A(K, { melt: 9 })]], b: [[0, P.V([...K, [112, 195], [126, 202]], { melt: 9, way: (t) => [SLIDE * smooth(62, DOWN, t), 0] })]], pace: [[0, 1.1], [22, 1], [40, .7], [58, .5], [64, .5], [72, 1.1], [DOWN - 1, 1.2], [DOWN + 1, .45], [96, 1]], holds: [[DOWN, .2]], blows: [{ at: (q) => q.p('b', 'chest'), kind: 'heavy' }],
    fix(q, t) {          // both his hands stay on her wrist until she has gone over
      const k = smooth(2, 8, t) * (1 - smooth(65, 71, t)); if (k <= 0) return
      q.B.hand('R', mix3(mix3(q.A.at('handL'), q.A.at('handR'), .5), q.B.at('handR'), .15 + .5 * smooth(44, 62, t)), { k, off: [0, 0, 0] }); const w = q.B.at('handR'), up = unit(sub(q.B.at('foreR'), w)); q.A.hand('R', mad(w, up, .02), { k }); q.A.hand('L', mad(w, up, .12), { k })
    },
    shots: [[0, ({ t }) => flow([[0, cam([.5, 1.2, 4.2], [.5, 1.05, 0], 32)], [34, orbit([.45, 1.12, 0], 42, -4, 3.0, 40, 3)], [60, orbit([.55, .93, 0], 34, -5, 3.0, 40, -2)], [DOWN, orbit([.6, .74, 0], 20, 1, 3.2, 41, -4)], [96, cam([.6, 1.2, 4.9], [.6, 1.0, 0], 33, 0)]], t)]],
    cues: [[2, (q) => q.cue('throw.grab')], [30, (q) => q.feel('b', 'fear')], [DOWN, (q) => { q.cue('throw.break', .8); q.slam(q.p('b', 'chest'), 1.3); q.kick(1.1); q.dust(q.p('b', 'root'), 1.2); q.feel('b', 'pain') }]], enter: .16, leave: .3,
  }
}

// the hook that started it swings through, hook to the body, knee: she folds over it, and the uppercut lifts her off her feet. The last hit is the floor
function steelmill(s) {
  const X = .98, BODY = 26, GRAB = 38, HAUL = 45, KNEE = 56, CUT = 70, UP = 88, LAND = 140, P = pair(s.A.h.anim, s.B.h.anim, 'brutal', FIT.brutal, { from: 27.5, at: [.08, .43], aim: 39 }), v = P.v(45.5), u0 = pair(s.A.h.anim, s.B.h.anim, 'uppercut', FIT.uppercut, { from: 25, at: [0, 0], aim: 33.6 }).v(25)
  const U = pair(s.A.h.anim, s.B.h.anim, 'uppercut', FIT.uppercut, { from: 25, at: [v[0] - u0[0], v[1] - u0[1]], aim: 33.6 }), FAR = 1.5, NEAR = .20, za = U.a(96)[1], zb = U.v(96)[1]          // she stands NEAR metres closer than in the recording, so that his arm stays bent, and is carried FAR metres further. Both end in the line of the fight
  const hurt = (take, keys, melt = 3) => { const d = travel(s.B.h.anim, take, 0, keys[0][1], 180); return [keys[0][0], { take, keys, melt, at: [X + d[0], d[1], 180] }] }          // see recorded_sable.js: the feet stay
  return {
    a: [[0, { take: 'hook_body', keys: [[0, 15.5], [10, 21.5], [20, 25.8], [BODY, 29.3], [31, 30.4], [GRAB, 33.5]], at: [-.21, 0, 0], melt: 0 }], [GRAB, P.A([[GRAB, 30.2], [KNEE, 39], [CUT, 45.5]], { melt: 0 })], [CUT, U.A([[CUT, 25], [UP, 33.4], [UP + 6, 36.5], [110, 43], [LAND, 57], [184, 76], [232, 96]], { melt: 0, way: (t) => [0, t < LAND - 10 ? 0 : -za] })]],
    b: [hurt('hit_head_l3', [[0, 7], [6, 13], [BODY, 25]], 0), hurt('hit_stomach', [[BODY, 4], [32, 10], [GRAB, 13]]), [GRAB, { take: 'hit_stomach', keys: [[GRAB, 14], [HAUL, 17]], at: [.975 + BACK, -.095, 102], melt: 0 }], [HAUL, P.V([[HAUL, 33.6], [KNEE, 39], [CUT, 45.5]], { melt: 9, way: (t) => [BACK + SHOVE * smooth(KNEE - 1, KNEE + 4, t), 0] })], [CUT, U.V([[CUT, 25], [UP, 33.6], [UP + 6, 36.5], [110, 43], [LAND, 59.2], [164, 71], [188, 82], [232, 96]], { melt: 0, way: (t) => { const u = clamp((t - UP) / (LAND - UP)), w = u + .06 * smooth(LAND, LAND + 26, t); return [(FAR + NEAR) * w / 1.06 - NEAR, -zb * w / 1.06] } })]],
    pace: [[0, .45], [6, .9], [14, 1.05], [23, .9], [28, .5], [35, 1.05], [52, .8], [57, .6], [61, 1.3], [CUT - 1, 1.2], [CUT, .7], [UP - 5, .5], [UP, .12], [UP + 7, .22], [UP + 14, .6], [118, .75], [LAND - 4, 1.1], [LAND, .4], [LAND + 10, .9], [232, 1.35]], holds: [[BODY, .12], [KNEE, .14], [UP, .26], [LAND, .10]],
    blows: [{ at: (q) => q.p('a', 'handL'), kind: 'heavy' }, { at: (q) => q.p('b', 'spine', [.1, 0, 0]), kind: 'heavy' }, { at: (q) => q.p('a', 'handR') }, { at: (q) => { const c = q.p('b', 'chest'); return [c[0], .10, c[2]] }, kind: 'solid' }],          // the last one is the floor under her back
    fix(q, t) {
      const body = smooth(BODY - 4, BODY, t) * (1 - smooth(BODY + 4, BODY + 10, t)); if (body > 0) q.A.hand('L', add(q.B.at('waist'), [-.19, .03, .05]), { k: body, lean: 14 })
      if (t < CUT) { knee(q, smooth(47, 56, t) * (1 - smooth(63, 78, t))); return } const bent = 1 - smooth(UP - 5, UP + .5, t), k = smooth(UP - 7, UP - .5, t) * (1 - smooth(UP + 2, UP + 9, t))
      if (bent > 0) { const w = sub(add(q.B.at('toeL'), q.B.at('toeR')), add(q.B.at('footL'), q.B.at('footR'))), axis = unit(cross([0, 1, 0], [w[0], 0, w[2]])); q.B.bend('waist', axis, .60 * bent); q.B.bend('neck', axis, .20 * bent) } if (k > 0) q.A.hand('R', add(q.B.at('head'), [-.08, -.14, .03]), { k })          // still folded from the knee when the fist comes up under the chin
    },
    shots: [
      // the angles come from the camera that looks for the blow (best_view.js), see recorded_sable.js
      [0, ({ t, r }) => flow([[0, orbit([.40, 1.2, 0], -20, 5, 3.4, 37, -2)], [20, orbit([.52, 1.10, 0], -36, 3, 2.9, 39, -4)], [40, orbit([.56, 1.03, 0], -42, 2, 2.6, 39, -3)]], t + r * 2)],
      [GRAB, ({ t, r }) => go(orbit([.60, 1.10, 0], 2, -7, 3.1, 41, 4), orbit([.66, 1.13, 0], -10, -6, 2.8, 40, 2), smooth(GRAB, KNEE + 4, t) + r * .02)],
      [CUT, ({ t, r }) => go(orbit([.45, 1.05, 0], -30, -14, 3.1, 40, -6), orbit([.62, 1.35, 0], -20, -20, 2.6, 40, -3), smooth(CUT, UP + 6, t) + r * .02)],
      // she goes up and away over the wet floor
      [UP + 9, ({ t, r }) => go(orbit([.80, 1.32, 0], -20, 2, 3.3, 42, 3), orbit([1.35, 1.22, 0], -40, 3, 3.4, 42, -2), smooth(UP + 9, LAND - 8, t) + r * .01)],
      // from beside his leg: head and shoulders meet the floor, then back to the view of the fight
      [LAND - 10, ({ t, r }) => flow([[LAND - 10, orbit([1.95, .78, 0], -72, -7, 3.0, 40, 4)], [LAND + 18, orbit([2.05, .50, 0], -62, -2, 2.8, 38, 1)], [232, cam([1.1, 1.2, 4.9], [1.05, 1.0, 0], 34, 0)]], t + r * 2)],
    ],
    grade: [[0, { sat: .86, con: 1.05, vig: .33 }], [UP - 8, { sat: .7, con: 1.1, vig: .4 }], [LAND + 20, { sat: 1, con: 1.05, vig: .32 }]],
    cues: [[2, (q) => q.cue('steelmill.chain')], [UP, (q) => { q.inkFor(.08); q.cue('steelmill.upper'); q.kick(1.2); q.feel('b', 'pain'); q.blood(q.p('b', 'head'), [.4, 1, .2], .8) }], [LAND, (q) => { q.cue('steelmill.slam'); q.slam(q.p('b', 'chest'), 1.4); q.dust(q.p('b', 'chest'), 1.2); q.feel('b', 'ko') }]], mood: 'super', enter: 0, melt: 0, leave: .45, planted: true, opens: { clip: 'T', step: 15.2, limb: 'handR', from: [-.8, .6], far: .19, yields: .8 },
  }
}

export const SCENES = { throwMako, steelmill }
