// Sable's scenes with recorded takes. Frames are steps of the rules, pictures belong to the take (30 a second).
import { blade, inHand } from './props.js'
import { cam, go, orbit, ease, out, flow } from './shots.js'
import { pair } from './takes.js'
import { smooth, add, mix3 } from '../math.js'

export const FIT = { shoulder: [-.25, 3.684, -24.75], stealth: [2.147, .5, 297], shackle: [-1.269, .994, 330], brutal: [1.869, .194, 186.75], uppercut: [1, -.4, 30] }

export const FLASH = () => ({
  len: 33, grade: { sat: .86, con: 1.07, vig: .38 }, a: [[0, { take: 'taunt_wrist', keys: [[0, 20], [33, 44]], melt: 7 }]],
  look: (u, s) => { const h = s.p('head', [.04, .07, 0]); return go(cam([h[0] + .95, h[1] - .30, .95], add(h, [.02, -.08, 0]), 34, -6, h), cam([h[0] + .66, h[1] - .10, .74], add(h, [.02, -.03, 0]), 29, -3, h), out(u)) },
})

// under him, over the shoulder and down on his back
function throwSable(s) {
  const DOWN = 67, P = pair(s.A.h.anim, s.B.h.anim, 'shoulder~', FIT.shoulder, { from: 56, at: [.26, 0], aim: 58 }), K = [[0, 56], [10, 62], [34, 80], [56, 96], [DOWN, 104], [92, 116]]
  return {
    level: P.level(12, 58, 116, -1), a: [[0, P.A(K, { melt: 9 })], [79, { take: 'idle_bounce', keys: [[79, 0], [109, 15]], at: [.60, 0, 128], melt: 12, free: true }]], b: [[0, P.V([...K, [122, 134]], { melt: 9 })]],          // she turns to him again before the fight goes on
    pace: [[0, 1.1], [20, .95], [32, .5], [50, .5], [58, .9], [DOWN - 1, 1.2], [DOWN + 1, .45], [92, 1]], holds: [[DOWN, .18]], blows: [{ at: (q) => q.p('b', 'chest'), kind: 'heavy' }],
    shots: [
      // she comes up under him with her face to the lens
      [0, ({ t }) => flow([[0, cam([.4, 1.2, 4.2], [.4, 1.05, 0], 32)], [26, orbit([.2, .98, 0], 40, 1, 3.4, 36, 2)], [56, orbit([-.15, 1.05, 0], 46, -5, 3.2, 40, -3)]], t)],
      // he comes down right in front of it, she stands over him
      [56, ({ t, r }) => flow([[56, orbit([-.50, .82, 0], -46, 1, 3.3, 40, 4)], [DOWN + 8, orbit([-.50, .60, 0], -38, 3, 3.0, 40, 1)], [92, cam([-.4, 1.2, 4.9], [-.4, 1.0, 0], 33, 0)]], t + r)],
    ],
    cues: [[2, (q) => q.cue('throw.grab')], [30, (q) => q.feel('b', 'fear')], [DOWN, (q) => { q.cue('throw.break', -.8); q.slam(q.p('b', 'chest'), 1); q.kick(1, -1); q.dust(q.p('b', 'root'), 1); q.feel('b', 'pain'); q.sweat(q.p('b', 'chest'), [0, 1, .3], 1) }]], enter: .16, leave: .3,
  }
}

// kicks from every side, then she is on his back
function lastlight(s) {
  const X = 1.02, FACE = 264, P = pair(s.A.h.anim, s.B.h.anim, 'stealth', FIT.stealth, { from: 44, at: [-1.1, 0], aim: 44 }), knife = (s.kit.knife ||= blade(.27, .03))
  return {
    level: P.level(160, 230, 166, 1),
    a: [
      [0, { take: 'spin_back', keys: [[0, 52], [6, 56], [24, 68]], at: [0, 0, 0], melt: 4 }], [26, { take: 'snap_double', keys: [[26, 10], [44, 19], [58, 26], [72, 36]], at: [0, 0, 0], melt: 8 }],
      [72, { take: 'kick_high', keys: [[72, 10], [92, 22], [96, 24], [112, 40]], at: [.05, 0, 0], melt: 8 }], [112, { take: 'martelo', keys: [[112, 4], [132, 14], [150, 28]], at: [.05, 0, 0], melt: 8 }],
      [156, P.A([[156, 40], [230, 98], [300, 166]], { melt: 0 })],
    ],
    b: [
      [0, { take: 'hit_body_s', keys: [[0, 8], [8, 14], [30, 30]], at: [X, 0, 180], melt: 3 }], [44, { take: 'hit_stomach', keys: [[44, 8], [50, 13], [58, 17]], at: [X, 0, 180], melt: 3 }], [58, { take: 'hit_head_l1', keys: [[58, 4], [64, 9], [92, 26]], at: [X, 0, 180], melt: 3 }],
      [92, { take: 'hit_head_l3', keys: [[92, 7], [100, 14], [132, 34]], at: [X + .02, 0, 180], melt: 3 }], [132, { take: 'hit_head_s3', keys: [[132, 5], [142, 13], [156, 22]], at: [X + .05, 0, 180], melt: 3 }],
      [156, P.V([[156, 40], [230, 98], [300, 166]], { melt: 0 })],
    ],
    pace: [[0, 1.15], [40, 1.2], [88, .95], [94, .6], [102, 1.1], [128, .8], [134, .5], [146, 1.1], [156, 1.5], [200, 1.4], [218, .8], [226, .55], [238, .8], [248, .5], [258, .4], [FACE, 1.2], [300, 1.5]], holds: [[20, .05], [44, .06], [58, .08], [92, .12], [132, .14], [230, .34]],
    blows: [{ at: (q) => q.p('b', 'spine', [.12, 0, 0]) }, { at: (q) => q.p('a', 'footL', [.1, 0, 0]) }, { at: (q) => q.p('a', 'footL', [.1, 0, 0]) }, { at: (q) => q.p('a', 'footR', [.1, 0, 0]), kind: 'heavy' }, { at: (q) => q.p('b', 'head', [.08, .06, 0]), kind: 'heavy' }, { at: (q) => q.p('b', 'neck', [.06, 0, 0]), kind: 'solid' }],
    each(q, t) { if (t >= 160 && t < 266) inHand(q.A, 'R', knife, { along: .06, turn: -.5 }); else knife.visible = false }, stop() { knife.visible = false },
    shots: [
      // the angles come from the camera that looks for the blow (best_view.js): each one shows where it lands, and each looks from somewhere else than the one before
      [0, ({ t }) => go(cam([.3, 1.1, 3.6], [.55, 1.1, 0], 34, 0), orbit([.55, 1.1, 0], -16, 15, 3.0, 38, 4), smooth(0, 24, t))], [28, ({ u, r }) => go(orbit([.6, 1.1, 0], -42, -6, 2.5, 44, -6), orbit([.6, 1.2, 0], -14, -3, 2.3, 42, -2), ease(u) + r * .03)],
      [74, ({ u, r }) => go(orbit([.55, 1.2, 0], -82, 32, 2.9, 42, 5), orbit([.60, 1.3, 0], -66, 25, 2.5, 39, 2), ease(u) + r * .03)], [114, ({ u, r }) => go(orbit([.50, 1.22, 0], 4, -17, 2.5, 46, 7), orbit([.56, 1.28, 0], -20, -11, 2.25, 43, 2), ease(u) + r * .03)],
      [156, ({ t, s: q }) => { const m = add(mix3(q.p('a', 'chest'), q.p('b', 'chest'), .6), [0, .12, 0]); return { ...flow([[156, orbit([m[0], 1.15, m[2]], 34, 3, 3.3, 38, 0)], [198, orbit(m, 80, 2, 2.3, 40, -5)], [226, orbit(m, 72, 2, 1.9, 38, -3)], [248, orbit(m, 46, 1, 1.7, 36, -1)], [FACE, orbit(m, 40, 0, 1.5, 35, 0)]], t), lamp: 1.25 } }],          // the lens goes round them with the raised blade and comes back to her face over his shoulder
      [FACE, ({ t, s: q }) => { const m = mix3(q.p('a', 'chest'), q.p('b', 'chest'), .6); return go(orbit([m[0], .85, 0], 30, -2, 3.3, 37, 2), cam([m[0], 1.15, 4.8], [m[0], 1.0, 0], 33, 0), smooth(FACE + 6, 300, t)) }],
    ],
    grade: [[0, { sat: .86, con: 1.05, vig: .33 }], [130, { sat: .7, con: 1.08, vig: .38 }], [230, { sat: .6, con: 1.12, vig: .42 }], [250, { sat: .95, con: 1.08, vig: .4 }], [270, { sat: 1, con: 1.05, vig: .32 }]],
    cues: [[2, (q) => { q.cue('lastlight.in'); q.feel('a', 'rage', .85) }], [156, (q) => { q.cue('lastlight.quiet'); q.feel('a', 'neutral') }], [230, (q) => { q.inkFor(.09); q.cue('lastlight.cut'); const n = q.p('b', 'neck'); q.blood(n, [.5, .5, -.9], 1.4); q.blood(n, [.2, .9, -.5], 1); q.kick(.8); q.feel('b', 'ko') }], [262, (q) => q.dust(q.p('b', 'root'), .8)]],
    mood: 'super', leave: .45,
  }
}

export const SCENES = { throwSable, lastlight }
