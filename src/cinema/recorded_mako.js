// Mako's scenes with recorded takes. Frames are steps of the rules, pictures belong to the take (30 a second).
import { cam, go, orbit, ease, out, flow } from './shots.js'
import { pair } from './takes.js'
import { smooth, add, mix3 } from '../math.js'

export const FIT = { slammer: [-.35, 1.894, -4.5], takedown: [1.672, .075, 180.4], shackle: [-1.256, -.291, 30], brutal: [1.9, .266, 179.6], uppercut: [1.4, 1.8, 300] }

export const FLASH = () => ({
  len: 33, grade: { sat: .8, con: 1.08, vig: .4 }, a: [[0, { take: 'taunt_flex', keys: [[0, 24], [33, 46]], melt: 7 }]],
  look: (u, s) => { const h = s.p('head', [.04, .07, 0]); return go(cam([h[0] + 1.0, h[1] - .55, 1.0], add(h, [.02, -.12, 0]), 36, 6, h), cam([h[0] + .74, h[1] - .30, .80], add(h, [.02, -.05, 0]), 30, 3, h), out(u)) },
})

// lifts her off the ground and drives her into the floor
function throwMako(s) {
  const P = pair(s.A.h.anim, s.B.h.anim, 'slammer', FIT.slammer, { from: 134, at: [.35, 0], aim: 150 }), K = [[0, 134], [16, 146], [44, 158], [70, 171], [96, 186]]
  return {
    level: P.level(12, 66, 186), a: [[0, P.A(K, { melt: 9 })]], b: [[0, P.V(K, { melt: 9 })]], pace: [[0, 1], [26, .8], [40, .45], [56, .7], [68, 1.1], [73, .6], [96, 1]], holds: [[70, .2]], blows: [{ at: (q) => q.p('b', 'chest'), kind: 'heavy' }],
    shots: [[0, ({ t }) => flow([[0, cam([.5, 1.2, 4.2], [.5, 1.05, 0], 32)], [38, orbit([.45, 1.12, 0], 42, -4, 3.3, 40, 3)], [70, orbit([.6, .66, 0], 34, 2, 3.0, 42, -4)], [96, cam([.6, 1.2, 4.9], [.6, 1.0, 0], 33, 0)]], t)]],
    cues: [[2, (q) => q.cue('throw.grab')], [30, (q) => q.feel('b', 'fear')], [70, (q) => { q.cue('throw.break', .8); q.slam(q.p('b', 'chest'), 1.3); q.kick(1.1); q.dust(q.p('b', 'root'), 1.2); q.feel('b', 'pain') }]], enter: .16, leave: .3,
  }
}

function steelmill(s) {
  const X = .98, P = pair(s.A.h.anim, s.B.h.anim, 'brutal', FIT.brutal, { from: 24, at: [-.45, 0], aim: 40 }), K = [[100, 24], [126, 39], [150, 54], [186, 74], [196, 82], [230, 104], [300, 132]]
  return {
    level: P.level(104, 180, 132),
    a: [[0, { take: 'right_hook', keys: [[0, 6], [6, 9], [24, 20]], at: [0, 0, 0], melt: 4 }], [24, { take: 'hook_body', keys: [[24, 18], [44, 30], [60, 40]], at: [.1, 0, 0], melt: 8 }], [60, { take: 'uppercut', keys: [[60, 4], [80, 14], [86, 18], [100, 26]], at: [.18, 0, 0], melt: 8 }], [100, P.A(K, { melt: 9 })]],
    b: [[0, { take: 'hit_head_s1', keys: [[0, 5], [8, 10], [30, 24]], at: [X, 0, 180], melt: 3 }], [44, { take: 'hit_rib', keys: [[44, 8], [52, 15], [78, 34]], at: [X + .05, 0, 180], melt: 3 }], [84, { take: 'hit_upper', keys: [[84, 6], [92, 12], [100, 16]], at: [X + .08, 0, 180], melt: 3 }], [100, P.V(K, { melt: 9 })]],
    pace: [[0, 1.1], [40, 1], [48, .8], [60, 1.1], [80, .9], [90, .6], [100, 1.2], [122, .9], [130, .8], [146, 1.4], [176, 1.2], [185, .5], [192, 1], [206, .8], [230, 1.4], [300, 1.5]], holds: [[14, .06], [44, .10], [84, .14], [126, .14], [190, .36]],
    blows: [{ at: (q) => q.p('b', 'head', [.05, .05, 0]) }, { at: (q) => q.p('a', 'handR') }, { at: (q) => q.p('b', 'head', [.08, 0, 0]), kind: 'heavy' }, { at: (q) => q.p('b', 'spine', [.1, 0, 0]), kind: 'heavy' }, { at: (q) => q.p('b', 'chest'), kind: 'crush' }],
    shots: [
      // the angles come from the camera that looks for the blow (best_view.js), see recorded_sable.js
      [0, ({ t }) => go(cam([.2, 1.2, 3.8], [.5, 1.15, 0], 34, 0), orbit([.55, 1.2, 0], -18, 13, 3.1, 39, -4), smooth(0, 26, t))], [30, ({ u, r }) => go(orbit([.55, 1.1, 0], 36, 25, 2.7, 43, 5), orbit([.55, 1.15, 0], 14, 17, 2.4, 40, 2), ease(u) + r * .03)], [66, ({ u, r }) => go(orbit([.52, 1.2, 0], -54, -17, 2.7, 46, -7), orbit([.58, 1.35, 0], -34, -14, 2.4, 43, -3), ease(u) + r * .03)],
      [102, ({ t, s: q }) => { const m = mix3(q.p('a', 'chest'), q.p('b', 'chest'), .5); return flow([[102, cam([m[0] - .6, 1.0, 3.4], [m[0], 1.1, m[2]], 40, 2)], [150, cam([m[0] + .2, .6, 2.7], m, 42, -3)], [190, cam([m[0] + .5, .5, 2.4], [m[0] + .1, .8, 0], 42, -5)], [300, cam([m[0], 1.2, 4.9], [m[0], 1.0, 0], 33, 0)]], t) }],
    ],
    grade: [[0, { sat: .86, con: 1.05, vig: .33 }], [180, { sat: .7, con: 1.1, vig: .4 }], [240, { sat: 1, con: 1.05, vig: .32 }]],
    cues: [[2, (q) => q.cue('steelmill.chain')], [84, (q) => q.cue('steelmill.upper')], [190, (q) => { q.inkFor(.08); q.cue('steelmill.slam'); q.slam(q.p('b', 'chest'), 1.4); q.kick(1.2); q.feel('b', 'ko') }]], mood: 'super', leave: .45,
  }
}

export const SCENES = { throwMako, steelmill }
