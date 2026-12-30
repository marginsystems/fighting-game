// Sable's scenes with recorded takes. Frames are steps of the rules, pictures belong to the take (30 a second).
import { blade, inHand } from './props.js'
import { cam, go, orbit, ease, out, flow } from './shots.js'
import { pair, travel } from './takes.js'
import { smooth, add, mix3 } from '../math.js'
import { CINEMA_RECORDED } from '../sim/moves.js'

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
  const X = 1.02, FACE = 264, CUT = [30, 74, 114], P = pair(s.A.h.anim, s.B.h.anim, 'stealth', FIT.stealth, { from: 44, at: [-1.103, -.297], aim: 44, turn: 77.46 }), knife = (s.kit.knife ||= blade(.27, .03))
  // all hurt takes begin in one stance. Placed by it and not by the hips, his feet stay where they are when one goes over into the next
  const hurt = (take, keys, melt = 3, x = X) => { const d = travel(s.B.h.anim, take, 0, keys[0][1], 180); return [keys[0][0], { take, keys, melt, at: [x + d[0], d[1], 180] }] }
  // the rules lay the loser down where a tall man falls. A smaller one gets there while she falls, so that nobody is moved when the fight takes over
  const from = P.a(166), to = P.v(166), far = Math.hypot(to[0] - from[0], to[1] - from[1]), LACK = CINEMA_RECORDED.lastlight.end.gap - P.level(160, 230, 166, 1).gap
  return {
    level: P.level(160, 230, 166, 1, LACK),
    // every kick is at its longest in the step of its blow, and he moves only when it arrives. A new take begins at a cut, so that no foot slides from one to the other
    a: [
      [0, { take: 'spin_back', keys: [[0, 44], [20, 56], [30, 62]], at: [-.45, 0, 0], melt: 0, way: (t) => [-.16 * smooth(21, 28, t), 0] }],
      [CUT[0], { take: 'snap_double', keys: [[CUT[0], 11], [44, 19], [51, 22], [58, 26.2], [64, 28.5], [CUT[1], 34]], at: [.14, 0, 0], melt: 0 }],
      [CUT[1], { take: 'kick_high', keys: [[CUT[1], 9], [92, 17.7], [98, 20.5], [CUT[2], 29]], at: [-.12, 0, 0], melt: 0 }],
      [CUT[2], { take: 'martelo', keys: [[CUT[2], 4.5], [132, 13.4], [138, 15.6], [156, 26]], at: [-.40, 0, 0], melt: 0 }],
      [156, P.A([[156, 40], [230, 98], [300, 166]], { melt: 0 })],
    ],
    b: [
      hurt('hit_head_l1', [[0, 4], [12, 12], [20, 17]], 0), hurt('hit_body_s', [[20, 3], [27, 10], [CUT[0], 12]]),
      hurt('hit_body_s', [[CUT[0], 19], [44, 27]], 0), hurt('hit_body_s', [[44, 3], [50, 6.5], [58, 8.5]]), hurt('hit_upper', [[58, 2], [64, 8], [CUT[1], 12]]),
      hurt('hit_head_l3', [[CUT[1], 31], [92, 40]], 0), hurt('hit_head_r3', [[92, 3], [98, 8], [CUT[2], 17]]),
      hurt('hit_side', [[CUT[2], 23], [132, 33]], 0), hurt('hit_head_l3', [[132, 3], [139, 9], [156, 16]]),
      [156, P.V([[156, 40], [230, 98], [300, 166]], { melt: 0, way: (t) => { const k = LACK * smooth(234, 264, t) / far; return [(to[0] - from[0]) * k, (to[1] - from[1]) * k] } })],
    ],
    pace: [[0, 1.15], [40, 1.2], [88, .95], [94, .6], [102, 1.1], [128, .8], [134, .5], [146, 1.1], [156, 1.5], [200, 1.4], [218, .8], [226, .55], [238, .8], [248, .5], [258, .4], [FACE, 1.2], [300, 1.5]], holds: [[20, .05], [44, .06], [58, .08], [92, .12], [132, .14], [230, .34]],
    blows: [{ at: (q) => q.p('a', 'footR', [.04, 0, 0]) }, { at: (q) => q.p('a', 'footL', [.1, 0, 0]) }, { at: (q) => q.p('a', 'footR', [.1, 0, 0]) }, { at: (q) => q.p('a', 'footR', [.1, 0, 0]), kind: 'heavy' }, { at: (q) => q.p('b', 'head', [.08, .06, 0]), kind: 'heavy' }, { at: (q) => q.p('b', 'neck', [.06, 0, 0]), kind: 'solid' }],
    each(q, t) { if (t >= 160 && t < 266) inHand(q.A, 'R', knife, { along: .06, turn: -.5 }); else knife.visible = false }, stop() { knife.visible = false },
    shots: [
      // the angles come from the camera that looks for the blow (best_view.js): each one shows where it lands, and each looks from somewhere else than the one before
      [0, ({ t, r }) => go(orbit([.30, 1.15, 0], -24, 20, 3.4, 38, 5), orbit([.56, 1.18, 0], -33, 32, 2.6, 40, 3), smooth(0, 18, t) + r * .02)],          // she comes spinning into the picture. The heel lands on the far side of his head: only from above is it seen
      [CUT[0], ({ u, r }) => go(orbit([.6, 1.1, 0], -12, -5, 2.6, 43, -5), orbit([.62, 1.2, 0], -30, -2, 2.3, 42, -2), ease(u) + r * .03)],
      [CUT[1], ({ u, r }) => go(orbit([.55, 1.2, 0], -80, 27, 2.9, 42, 5), orbit([.60, 1.3, 0], -66, 27, 2.5, 39, 2), ease(u) + r * .03)],
      [CUT[2], ({ u, r }) => go(orbit([.44, 1.22, 0], -34, 30, 2.9, 42, 6), orbit([.56, 1.28, 0], -50, 28, 2.45, 41, 2), ease(u) + r * .03)],
      [156, ({ t, s: q }) => { const m = add(mix3(q.p('a', 'chest'), q.p('b', 'chest'), .6), [0, .12, 0]); return { ...flow([[156, 62, 3, 3.4, 38, 0], [190, 96, 6, 2.6, 40, -4], [212, 124, -8, 2.25, 38, -3], [231, 126, -10, 2.05, 37, -2], [250, 62, 0, 1.8, 36, -1], [FACE, 55, 0, 1.6, 35, 0]].map(([f, yaw, el, d, fov, roll]) => [f, orbit(f < 160 ? [m[0], 1.12, m[2]] : m, yaw, el, d, fov, roll)]), t), lamp: 1.25 } }],
      [FACE, ({ t, s: q }) => { const m = mix3(q.p('a', 'chest'), q.p('b', 'chest'), .6); return go(orbit([m[0], .85, 0], 30, -2, 3.3, 37, 2), cam([m[0], 1.15, 4.8], [m[0], 1.0, 0], 33, 0), smooth(FACE + 6, 300, t)) }],
    ],
    grade: [[0, { sat: .86, con: 1.05, vig: .33 }], [130, { sat: .7, con: 1.08, vig: .38 }], [230, { sat: .6, con: 1.12, vig: .42 }], [250, { sat: .95, con: 1.08, vig: .4 }], [270, { sat: 1, con: 1.05, vig: .32 }]],
    cues: [[2, (q) => { q.cue('lastlight.in'); q.feel('a', 'rage', .85) }], [156, (q) => { q.cue('lastlight.quiet'); q.feel('a', 'neutral') }], [230, (q) => { q.inkFor(.09); q.cue('lastlight.cut'); const n = q.p('b', 'neck'); q.blood(n, [.5, .5, -.9], 1.4); q.blood(n, [.2, .9, -.5], 1); q.kick(.8); q.feel('b', 'ko') }], [262, (q) => q.dust(q.p('b', 'root'), .8)]],
    mood: 'super', enter: 0, melt: 0, leave: .45, planted: true, opens: { clip: 'T', step: 12.3, limb: 'footR', from: [-.6, -.8], far: .15, lift: .24 },
  }
}

export const SCENES = { throwSable, lastlight }
