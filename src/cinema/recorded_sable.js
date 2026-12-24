// Sable's scenes with recorded takes. Frames are steps of the rules, pictures belong to the take (30 a second).
import { cam, go, orbit, ease, out, flow } from './shots.js'
import { pair } from './takes.js'
import { smooth, add, mix3 } from '../math.js'

export const FIT = { shoulder: [-.25, 3.684, -24.75], stealth: [2.147, .5, 297], shackle: [-1.269, .994, 330], brutal: [1.869, .194, 186.75], uppercut: [1, -.4, 30] }

export const FLASH = () => ({
  len: 33, grade: { sat: .86, con: 1.07, vig: .38 }, a: [[0, { take: 'taunt_wrist', keys: [[0, 20], [33, 44]], melt: 7 }]],
  look: (u, s) => { const h = s.p('head', [.04, .07, 0]); return go(cam([h[0] + .95, h[1] - .30, .95], add(h, [.02, -.08, 0]), 34, -6, h), cam([h[0] + .66, h[1] - .10, .74], add(h, [.02, -.03, 0]), 29, -3, h), out(u)) },
})

// over the shoulder and down on his back
function throwSable(s) {
  const P = pair(s.A.h.anim, s.B.h.anim, 'shoulder', FIT.shoulder, { from: 56, at: [.26, 0], aim: 58 })
  return {
    level: P.level(12, 58, 116, -1), a: [[0, P.A([[0, 56], [10, 62], [34, 80], [62, 100], [92, 116]], { melt: 9 })]], b: [[0, P.V([[0, 56], [10, 62], [34, 80], [62, 100], [92, 116]], { melt: 9 })]],
    pace: [[0, 1], [22, .95], [32, .5], [50, .55], [60, 1], [64, .6], [92, 1]], holds: [[62, .16]], blows: [{ at: (q) => q.p('b', 'chest'), kind: 'heavy' }],
    shots: [[0, ({ t }) => flow([[0, cam([.4, 1.2, 4.2], [.4, 1.05, 0], 32)], [30, cam([.2, .9, 3.2], [.15, 1.15, 0], 38, 3)], [60, cam([-.2, .55, 2.9], [-.4, .75, 0], 42, -4)], [92, cam([-.4, 1.2, 4.9], [-.4, 1.0, 0], 33, 0)]], t)]],
    cues: [[2, (q) => q.cue('throw.grab')], [30, (q) => q.feel('b', 'fear')], [62, (q) => { q.cue('throw.break', -.8); q.slam(q.p('b', 'chest'), 1); q.kick(1, -1); q.dust(q.p('b', 'root'), 1); q.feel('b', 'pain'); q.sweat(q.p('b', 'chest'), [0, 1, .3], 1) }]], enter: .16, leave: .3,
  }
}

// kicks from every side, then she is on his back
function lastlight(s) {
  const X = 1.02, P = pair(s.A.h.anim, s.B.h.anim, 'stealth', FIT.stealth, { from: 44, at: [-1.1, 0], aim: 44 })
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
    pace: [[0, 1.15], [40, 1.2], [88, .95], [94, .6], [102, 1.1], [128, .8], [134, .5], [146, 1.1], [156, 1.5], [200, 1.4], [218, .8], [226, .55], [240, .8], [256, 1.4], [300, 1.5]], holds: [[20, .05], [44, .06], [58, .08], [92, .12], [132, .14], [230, .34]],
    blows: [{ at: (q) => q.p('b', 'spine', [.12, 0, 0]) }, { at: (q) => q.p('a', 'footL', [.1, 0, 0]) }, { at: (q) => q.p('a', 'footL', [.1, 0, 0]) }, { at: (q) => q.p('a', 'footR', [.1, 0, 0]), kind: 'heavy' }, { at: (q) => q.p('b', 'head', [.08, .06, 0]), kind: 'heavy' }, { at: (q) => q.p('b', 'neck', [.06, 0, 0]), kind: 'crush' }],
    shots: [
      [0, ({ t }) => go(cam([.3, 1.1, 3.6], [.55, 1.1, 0], 34, 0), cam([.5, .75, 3.0], [.6, 1.15, 0], 38, 4), smooth(0, 24, t))], [28, ({ u, r }) => go(orbit([.6, 1.1, 0], -42, -6, 2.5, 44, -6), orbit([.6, 1.2, 0], -14, -3, 2.3, 42, -2), ease(u) + r * .03)],
      [74, ({ u, r }) => go(orbit([.6, 1.25, 0], 50, 2, 2.4, 42, 5), orbit([.62, 1.35, 0], 20, 6, 2.1, 38, 2), ease(u) + r * .03)], [114, ({ u, r }) => go(cam([1.9, .5, 1.6], [.6, 1.3, 0], 46, 7), cam([1.75, .9, 1.7], [.6, 1.35, 0], 42, 2), ease(u) + r * .03)],
      [156, ({ t, s: q }) => { const m = mix3(q.p('a', 'chest'), q.p('b', 'chest'), .6); return flow([[156, cam([m[0] - .3, 1.0, 3.6], [m[0], 1.2, m[2]], 38, 0)], [200, cam([m[0] + .5, .7, 2.6], m, 42, -5)], [232, cam([m[0] + .7, .55, 2.2], m, 40, -3)], [300, cam([m[0], 1.15, 4.8], [m[0], 1.0, 0], 33, 0)]], t) }],
    ],
    grade: [[0, { sat: .86, con: 1.05, vig: .33 }], [130, { sat: .7, con: 1.08, vig: .38 }], [230, { sat: .55, con: 1.12, vig: .42 }], [270, { sat: 1, con: 1.05, vig: .32 }]],
    cues: [[2, (q) => q.cue('lastlight.in')], [156, (q) => q.cue('lastlight.quiet')], [230, (q) => { q.inkFor(.09); q.cue('lastlight.cut'); q.blood(q.p('b', 'neck'), [.8, .5, .4], 1.2); q.feel('b', 'ko') }], [262, (q) => q.dust(q.p('b', 'root'), .8)]],
    mood: 'super', leave: .45,
  }
}

export const SCENES = { throwSable, lastlight }
