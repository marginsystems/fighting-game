// Entrances and win poses with recorded takes. Only the one who acts moves, the other one stands or lies where the rules have them.
import { cam, go, ease, out, flow, wide } from './shots.js'
import { add, smooth } from '../math.js'

const steamAt = (s, x, z, k = 1) => s.world.fx.steam?.(s.w([x, .1, z]), [0, 1, .1], { amount: k, seconds: .5, size: 1.2 })

// in an entrance the other one is not there yet
const alone = (q) => { q.body('b').group.visible = false }, together = (q) => { q.body('b').group.visible = true }
// after a finisher nothing of the loser is left that could lie on the floor in one piece
const gone = (q) => { if (q.m?.finisher) alone(q) }

/* Sable drops from the crane rail, lands low, rises and looks up. Seen from the side and from chest height, never from the floor */
const enter_sable = (s) => ({
  len: 160, stay: true, enter: 0, leave: .7,
  a: [[0, { take: 'jump_land', keys: [[0, 28], [16, 36], [34, 46], [92, 66], [112, 70]], at: [-.10, 0, -14], y: (t) => (t < 16 ? 3.4 * (1 - (t / 16) ** 2) : 0), melt: 0 }], [104, { take: 'idle_box', keys: [[104, 0], [160, 28]], at: [0, 0, 8], melt: 14 }]],
  pace: [[0, 1], [15, 1], [17, .35], [30, .6], [50, .9], [160, 1]], holds: [[16, .08]],
  shots: [[0, ({ t, r }) => flow([[0, cam([.70, 1.75, 3.1], [-.05, 1.70, 0], 46, 6)], [16, cam([.80, 1.30, 2.7], [-.02, .84, 0], 42, 4)], [60, cam([.98, 1.30, 2.1], [0, 1.10, 0], 38, 0)], [120, cam([.95, 1.38, 1.25], [.02, 1.42, 0], 33, -2)], [160, cam([.90, 1.42, 1.15 - r * .02], [.02, 1.46, 0], 32, -2)]], t)]],
  each: alone, stop: together,
  cues: [[1, (q) => q.cue('whip')], [16, (q) => { q.dust([0, 0, 0], .9); q.world.director.quake(.5); q.cue('stomp') }], [40, (q) => q.world.stage.crowd?.('cheer', .8)], [96, (q) => q.cue('sheathe')]],
})

/* Mako comes out of the steam and beats his chest */
const enter_mako = (s) => ({
  len: 160, stay: true, enter: 0, leave: .7,
  a: [[0, { take: 'taunt_chest', keys: [[0, 2], [40, 22], [104, 56], [160, 82]], at: [0, 0, 44], melt: 0 }]],
  pace: [[0, .9], [160, 1]],
  shots: [[0, ({ t, r }) => flow([[0, cam([1.10, .34, 2.6], [.05, .95, 0], 42, -6)], [50, cam([1.05, .60, 2.3], [.05, 1.22, 0], 40, -3)], [110, cam([.95, 1.18, 1.75], [.05, 1.48, 0], 36, 1)], [160, cam([.98, 1.22, 1.95 + r * .02], [.05, 1.48, 0], 36, 0)]], t)]],
  each(q, t, real) { alone(q); q.kit.t = (q.kit.t || 0) - real; if (t < 50 && q.kit.t <= 0) { q.kit.t = .14; steamAt(q, -.6 + Math.random() * .7, -.9, .6) } }, stop: together,
  cues: [[1, (q) => q.cue('hook')], [46, (q) => { q.cue('stomp'); q.feel('a', 'rage'); q.world.stage.crowd?.('cheer', 1) }], [62, (q) => q.world.director.quake(.25)]],
})

// the last picture of a win stays behind the result: the names and numbers stand on the left, so the winner stands on the right, whichever way they look (metres).
// On an upright screen they stand below, so the winner stands in the middle, with the head in the upper half
const RIGHT = (s) => .36 * wide(s) * s.face, UP = (s) => .27 * (1 - wide(s))

/* She lowers her head to the one on the floor. The near picture begins when she looks up again */
const win_sable = (s) => ({
  len: 240, stay: true, enter: 0, leave: 0,
  a: [[0, { take: 'bow', keys: [[0, 0], [52, 24], [96, 46], [140, 60], [240, 72]], at: [0, 0, 62], melt: 0 }]],
  shots: [
    [0, ({ u, r }) => go(cam([.75, .95, 3.0], [.12, 1.02, 0], 38, 4), cam([.60, 1.02, 2.6], [.10, 1.12, 0], 36, 1), ease(u) + r * .01)],
    [96, ({ u, r }) => { const h = s.p('a', 'head', [.02, .02, 0]), d = RIGHT(s), l = UP(s); return go(cam(add(h, [.55 - d * .4, -.10, 1.30]), add(h, [.10 - d * .4, -.10, 0]), 33, -3), cam(add(h, [.80 - d, -.02 - l, 1.60 + l]), add(h, [.12 - d - l * .4, -.12 - l, 0]), 34, 0), out(u) + r * .01) }],
  ],
  each: gone, stop: together,
  cues: [[2, (q) => q.world.stage.crowd?.('cheer', 1)], [60, (q) => q.cue('sheathe')]],
})

/* Both fists up, the hall goes mad */
const win_mako = (s) => ({
  len: 240, stay: true, enter: 0, leave: 0,
  a: [[0, { take: 'win_box', keys: [[0, 2], [40, 20], [80, 40], [240, 88]], at: [0, 0, 66], melt: 0 }]],
  shots: [
    [0, ({ u, r }) => go(cam([.60, .40, 2.7], [.08, 1.20, 0], 44, -4), cam([.50, .55, 3.1], [.08, 1.35, 0], 44, 0), ease(u) + r * .01)],
    [110, ({ u, r }) => { const h = s.p('a', 'head', [.02, .02, 0]), d = RIGHT(s) * 1.25, l = UP(s); return go(cam(add(h, [.70 - d * .4, -.38, 1.45]), add(h, [.05 - d * .4, .02, 0]), 40, 4), cam(add(h, [.95 - d, -.30 - l, 1.80 + l]), add(h, [.05 - d - l * .2, -l, 0]), 41, 0), out(u) + r * .01) }],
  ],
  each: gone, stop: together,
  cues: [[20, (q) => q.cue('stomp')], [40, (q) => { q.world.stage.crowd?.('cheer', 1); q.world.director.quake(.3) }], [150, (q) => q.world.stage.crowd?.('chant', 1)]],
})
void smooth
export const POSES = { enter_sable, enter_mako, win_sable, win_mako }
