// Mako's finisher BONEBREAKER. He throws the loser up like a sack, plucks them out of the air and breaks them over his knee: spine, ribs, arm, each in near standstill with a look inside.
// Then he hurls them across the hall onto the hot block of the drop hammer, and puts his boot on the release.
import { cam, go, ease, out, into, follow, wide } from './shots.js'
import { lerp, smooth, add, sub, mix3, clamp } from '../math.js'
import { Hammer, Pedal, stand, clearing } from './machines.js'
import { piecesOf } from './pieces.js'

const X = .98, K = .62, ON = [88, 118, 146], CUT = 176, LET = 204, LAND = 232, BOOT = 268, PLATE = [-.34, -3.72], UP = 1.66
const COLLAR = [.045, .095, 0], THIGH = [.07, -.33, 0], HALL = { at: [3.15, -.45, -7.5], drop: 1.55 }     // where the hammer stands (src/stage/layout.json)

// the hammer of the hall, or our own where the hall has none
export function hammerOf(q) {
  const real = q.world.stage.props?.hammer; if (Array.isArray(real?.at)) return { at: real.at, lift: () => real.lift(), drop: () => real.drop() * 60, get height() { return real.height }, update() {}, own: null }
  const h = q.kit.hammer ||= new Hammer({ anvil: UP, top: HALL.drop }), at = [HALL.at[0], UP, HALL.at[2]]; let wait = -1
  return { at, own: h, lift() { h.raise(1) }, drop() { wait = .28; return (.28 + Math.sqrt(2 * h.top / 26)) * 60 }, get height() { return h.y / h.top }, update(dt, stop) { if (wait > 0 && (wait -= dt) <= 0) h.drop(); h.update(dt, stop) } }
}

export function breaker(s) {
  const kit = s.kit, pedal = kit.pedal ||= new Pedal(), P = piecesOf(s.B.h), gore = s.gore, ham = hammerOf(s); let room = null, blow = 1e9, gone = false, back = () => {}
  const hot = (q) => [0, UP + .02, ham.at[2]]
  return {
    len: 372, stay: true, near: X, room: [-.6, 2.0], enter: .45, leave: .5, melt: 10, wide: true, moveAt: CUT, stand: (q) => ham.at[0],
    a: { loose: 1, keys: [
      [0, {}],
      // both hands under her ribs
      [13, { go: [.32], root: [.12, -.36, 0], turn: [18, 34, 0], waist: [0, 10, 0], chest: [0, 14, 0], neck: [0, -24, 0], head: [12, -4, 0], aL: [.86, -30, -8, 60], hL: ['claw', 60, 0, 0], aR: [.86, -30, 30, 60], hR: ['claw', 60, 0, 0], pL: [.56, -.16, 16, 0, 0, 24], pR: [-.44, .2, 56, 0, 34, 20] }, 'io'],
      [22, { root: [.12, -.48, 0], turn: [12, 38, 0], waist: [0, 12, 0], chest: [0, 14, 0], head: [12, 8, 0], pL: [.56, -.16, 16, 0, 0, 34], pR: [-.44, .2, 58, 0, 30, 32] }, 'io'],
      [31, { go: [.46], root: [.06, .03, 0], turn: [4, -8, 0], waist: [0, -4, 0], chest: [0, -10, 0], neck: [0, 0, 0], head: [12, 40, 0], aL: [.98, 76, -14, 40], hL: ['spread', 0, 70, 0], aR: [.98, 76, 34, 40], hR: ['spread', 0, 70, 0], pL: [.46, -.16, 16, 0, 26, 12], pR: [-.32, .2, 52, 0, 52, 12] }, 'whip'],
      [42, { root: [.02, -.10, 0], turn: [48, -6, 0], head: [16, 50, 0], aL: [.92, 66, -30, 40], aR: [.92, 66, 60, 40], pL: [.42, -.16, 24, 0, 0, 16], pR: [-.34, .2, 66, 0, 0, 18] }, 'out'],
      // he turns under her, arms open, all the time in the world
      [58, { go: [.50, -.22, 50], root: [0, -.10, 0], turn: [28, -6, 0], waist: [0, -2, 0], chest: [0, -8, 0], head: [6, 52, 0], aL: [.90, 56, -60, 40], aR: [.90, 56, 66, 40], pL: [.26, -.22, -10, 0, 0, 18], pR: [-.22, .20, 24, 0, 0, 18] }, 'io'],
      [74, { go: [K, -.44, 90], root: [0, -.10, 0], turn: [0, -4, 0], waist: [0, -2, 0], chest: [0, -8, 0], neck: [0, -4, 0], head: [0, 50, 0], aL: [.95, 64, -58, 40], aR: [.95, 64, 58, 40], pL: [.02, -.24, -12, 0, 0, 16], pR: [.02, .24, 12, 0, 0, 16] }, 'io'],
      [81, { root: [0, -.06, 0], head: [0, 40, 0], aL: [.95, 50, -56, 40], hL: ['claw', 0, 50, 0], aR: [.95, 50, 56, 40], hR: ['claw', 0, 50, 0] }, 'io'],
      // down on one knee, her back across the other
      [88, { root: [.02, -.505, 0], turn: [0, 20, 0], waist: [0, 8, 0], chest: [0, 10, 0], neck: [0, -10, 0], head: [0, 0, 0], aL: [.74, -30, -54, 50], aR: [.74, -34, 54, 50], pR: [.46, .13, 4, 0, 0, 4], pL: [-.36, -.13, -8, 0, 68, -8] }, 'in'],
      [96, { root: [.03, -.515, 0], turn: [0, 24, 0], head: [0, 8, 0] }, 'out'],
      [108, { root: [0, -.47, 0], turn: [-10, 10, 0], waist: [-2, 4, 0], chest: [-10, 0, 0], neck: [0, -6, 0], head: [12, -14, 0], aR: [.62, 44, 92, 74], hR: ['fist', 60, 0, 0], aL: [.72, -40, -48, 50] }, 'io'], [112, { turn: [-12, 9, 0], aR: [.60, 48, 96, 74] }, 'io'],
      [118, { root: [.06, -.52, 0], turn: [22, 30, 0], waist: [6, 10, 0], chest: [20, 16, 0], neck: [0, -20, 0], head: [-8, -6, 0], aR: [.80, -40, 10, 70], hR: ['fist', 60, 0, 0] }, 'in'],
      [124, { turn: [20, 26, 0] }, 'out'],
      // the arm
      [134, { root: [.02, -.48, 0], turn: [4, 10, 0], waist: [0, 4, 0], chest: [6, 4, 0], neck: [0, -8, 0], head: [6, -8, 0], aR: [.72, 0, 30, 60], hR: ['fist', 30, 0, 0], aL: [.74, -10, -40, 60], hL: ['fist', 30, 0, 0] }, 'io'], [141, { root: [.0, -.47, 0], turn: [8, 6, 0], head: [6, -10, 0] }, 'io'],
      [146, { root: [.02, -.49, 0], turn: [-16, 14, 0], waist: [-6, 4, 0], chest: [-14, 6, 0], neck: [0, -10, 0], head: [22, -4, 0], aR: [.76, -10, 60, 60] }, 'whip'], [153, { turn: [-14, 12, 0], head: [20, 6, 0] }, 'out'],
      // up with her
      [164, { root: [0, -.44, 0], turn: [0, 14, 0], waist: [0, 6, 0], chest: [0, 6, 0], neck: [0, -8, 0], head: [0, 4, 0], aL: [.78, -30, -54, 50], hL: ['claw', 0, 40, 0], aR: [.78, -30, 54, 50], hR: ['claw', 0, 40, 0] }, 'io'],
      [CUT - 1, { root: [0, -.10, 0], turn: [0, -6, 0], waist: [0, -2, 0], chest: [0, -6, 0], neck: [0, 0, 0], head: [0, 16, 0], aL: [.80, 20, -56, 50], aR: [.80, 20, 56, 50], pL: [.04, -.26, -12, 0, 0, 16], pR: [.06, .24, 12, 0, 0, 18] }, 'io'],
      // in front of the hammer, his back to us
      [CUT, { go: [0, -1.30, -90], root: [0, -.08, 0], turn: [0, -8, 0], waist: [0, -2, 0], chest: [0, -8, 0], head: [0, 14, 0], aL: [.94, 66, -66, 40], hL: ['spread', 0, 70, 0], aR: [.94, 66, 66, 40], hR: ['spread', 0, 70, 0], pL: [.16, -.22, -10, 0, 0, 16], pR: [-.20, .22, 14, 0, 6, 18] }, 'cut'],
      [188, { go: [0, -1.72, -90], root: [-.04, -.10, 0], turn: [0, -12, 0], chest: [0, -12, 0], aL: [.97, 78, -70, 40], aR: [.97, 78, 70, 40], pL: [-.20, -.20, -8, 0, 14, 14], pR: [.24, .22, 10, .0, 0, 16] }, 'io'],
      [197, { go: [0, -2.02, -90], root: [-.10, -.16, 0], turn: [0, -20, 0], waist: [0, -6, 0], chest: [0, -18, 0], neck: [0, 8, 0], head: [0, 20, 0], aL: [.96, 96, -70, 40], aR: [.96, 96, 70, 40], pL: [.36, -.20, -8, 0, -8, 18], pR: [-.10, .22, 10, 0, 6, 22] }, 'io'],
      [LET, { go: [0, -2.24, -90], root: [.16, -.18, 0], turn: [0, 24, 0], waist: [0, 10, 0], chest: [0, 16, 0], neck: [0, -16, 0], head: [0, -4, 0], aL: [1, 34, -30, 40], hL: ['spread', 0, 30, 0], aR: [1, 34, 30, 40], hR: ['spread', 0, 30, 0], pL: [.42, -.20, -8, 0, 0, 26], pR: [-.42, .22, 10, 0, 56, 16] }, 'whip'],
      [214, { root: [.20, -.22, 0], turn: [0, 32, 0], aL: [.96, 0, -26, 40], aR: [.96, 0, 26, 40], hL: ['relax', 0, 10, 0], hR: ['relax', 0, 10, 0], head: [0, 6, 0] }, 'out'],
      [234, { go: [-.10, -2.70, -90], root: [0, -.12, 0], turn: [0, 6, 0], waist: [0, 2, 0], chest: [0, 0, 0], neck: [0, -2, 0], head: [0, 2, 0], aL: [.86, -66, -60, 50], hL: ['fist', 60, 0, 0], aR: [.86, -66, 60, 50], hR: ['fist', 60, 0, 0], pL: [.20, -.20, -8, 0, 0, 16], pR: [-.24, .22, 12, 0, 10, 16] }, 'io'],
      [252, { go: [PLATE[0] - .13, PLATE[1] + .52, -90], root: [0, -.14, 0], turn: [-14, 0, 0], head: [6, 0, 0], pL: [.14, -.20, -8, 0, 0, 16], pR: [-.18, .22, 14, 0, 10, 16] }, 'io'],
      // the boot
      [262, { root: [-.06, -.10, 0], turn: [-20, -8, 0], chest: [0, -4, 0], neck: [0, 6, 0], head: [8, 6, 0], pL: [.06, -.18, -10, 0, 0, 14], pR: [.40, .13, 4, .34, -14, 40] }, 'io'],
      [BOOT, { root: [.10, -.20, 0], turn: [-12, 8, 0], chest: [0, 4, 0], neck: [0, -4, 0], head: [6, 0, 0], aL: [.84, -60, -70, 50], aR: [.84, -60, 70, 50], pL: [-.06, -.18, -10, 0, 20, 16], pR: [.52, .13, 4, .10, 0, 30] }, 'in'],
      [290, { root: [.10, -.19, 0], turn: [-10, 6, 0], head: [4, 2, 0] }, 'out'], [300, { head: [4, 8, 0] }, 'io'],
      // it lands. He does not blink
      [310, { root: [.06, -.20, 0], turn: [-12, 2, 0], chest: [0, 2, 0], head: [4, -6, 0] }, 'snap'], [330, { root: [.04, -.17, 0], head: [4, 2, 0] }, 'io'],
      [364, { go: [PLATE[0] - .13, PLATE[1] + .60, 40], root: [0, -.14, 0], turn: [0, 2, 0], waist: [0, 0, 0], chest: [0, 0, 0], neck: [0, -2, 0], head: [-6, 4, 0], aL: [.62, -24, 10, 60], hL: ['fist', 70, 0, 0], aR: [.62, -28, 40, 60], hR: ['flat', 70, 0, 0], pL: [.20, -.22, -8, 0, 0, 16], pR: [-.18, .22, 20, 0, 0, 16] }, 'io'],
      [400, { head: [0, -4, 0], aL: [.60, -20, 14, 60], aR: [.60, -22, 34, 60] }, 'io'], [440, { aL: [.90, -76, -40, 40], aR: [.90, -76, 70, 40], hR: ['fist', 40, 0, 0], head: [-4, 2, 0] }, 'io'],
    ] },
    b: { base: 'hurt', loose: 2.4, jolts: [[88, { hp: -34, apR: 46, apL: 46, kpR: 34, kpL: 30, cp: -14 }, 3.6, 5], [118, { hp: 30, apR: 30, apL: 34, kpR: 30, kpL: 26, cp: 16 }, 4, 6], [146, { hp: -26, kpR: 22, kpL: 26, cp: -10 }, 3.6, 5], [LAND, { hp: 26, apR: 60, apL: 50, kpR: 40, kpL: 36 }, 3.2, 5]], keys: [
      [0, { go: [X], root: [-.02, -.13, 0], turn: [58, 8, 4], waist: [0, 6, 0], chest: [0, 12, 3], neck: [0, 6, 0], head: [26, 26, 14], aL: [.93, -80, 20, 20], hL: ['relax', 30, 0, 0], aR: [.93, -84, 70, 20], hR: ['relax', 30, 0, 0] }],
      [14, { go: [.92], root: [.04, -.12, 0], turn: [48, 20, 0], chest: [0, 14, 0], head: [16, 30, 6] }, 'io'],
      [22, { root: [.03, -.18, 0], turn: [42, 26, 0], head: [12, 10, 0], aL: [.8, -60, -10, 40], aR: [.8, -64, 50, 40] }, 'io'],
      [31, { go: [.86], root: [0, .74, 0], turn: [30, -6, 0], waist: [0, 4, 0], chest: [0, 12, 0], neck: [0, 10, 0], head: [12, 36, 0], aL: [.94, -76, -30, 40], hL: ['spread', 10, 0, 0], aR: [.94, -78, 60, 40], hR: ['spread', 10, 0, 0], kL: [.95, -84, 0, 50, 10], kR: [.92, -100, 8, 60, 12] }, 'whip'],
      [42, { go: [.80, -.06], root: [0, 1.42, 0], tip: -30, turn: [20, -10, 0], chest: [0, -8, 0], head: [8, -10, 0], aL: [.92, 10, -60, 40], aR: [.92, 14, 60, 40], kL: [.90, -60, -6, 50, 12], kR: [.90, -88, 10, 50, 14] }, 'flow'],
      [54, { go: [.70, -.12], root: [0, 1.72, 0], tip: -66, turn: [8, -8, 0], waist: [0, -8, 0], chest: [0, -14, 0], neck: [0, -10, 0], head: [4, -20, 0], aL: [.90, 24, -70, 40], aR: [.90, 30, 70, 40], kL: [.86, -56, -8, 50, 14], kR: [.92, -76, 10, 50, 12] }, 'flow'],
      [68, { go: [K, -.14], root: [0, 1.50, 0], tip: -86, turn: [2, -4, 0], aL: [.90, 34, -64, 40], aR: [.90, 40, 66, 40], kL: [.90, -64, -8, 50, 12], kR: [.92, -72, 10, 50, 12] }, 'flow'],
      [80, { go: [K, -.10], root: [0, .72, 0], tip: -90, turn: [0, 0, 0], waist: [0, 4, 0], chest: [0, 6, 0], neck: [0, 0, 0], head: [0, 10, 0], aL: [.92, 50, -50, 40], aR: [.92, 54, 50, 40], kL: [.92, -70, -8, 50, 12], kR: [.92, -76, 10, 50, 12] }, 'flow'],
      [88, { go: [K, .04], root: [0, -.30, 0], tip: -92, waist: [0, -26, 0], chest: [0, -34, 0], neck: [0, -14, 0], head: [4, -34, 0], aL: [.93, 22, -130, 40], hL: ['spread', 10, 0, 0], aR: [.93, 26, 120, 40], hR: ['spread', 10, 0, 0], kL: [.93, -116, -8, 50, 10], kR: [.90, -112, 10, 50, 12] }, 'in'],
      [100, { waist: [0, -20, 0], chest: [0, -26, 0], head: [6, -26, 6], aL: [.92, 12, -140, 40], hL: ['relax', 20, 0, 0], aR: [.92, 16, 130, 40], hR: ['relax', 20, 0, 0], kL: [.90, -122, -8, 40, 14], kR: [.86, -116, 12, 40, 18] }, 'out'], [116.6, { chest: [0, -24, 0], head: [6, -20, 4] }, 'io'],
      [118, { waist: [0, -28, 0], chest: [0, -16, 0], neck: [0, 10, 0], head: [6, 10, 0], kL: [.92, -106, -8, 40, 12], kR: [.90, -100, 12, 40, 14] }, 'in'], [128, { waist: [0, -20, 0], chest: [0, -26, 0], neck: [0, -14, 0], head: [10, -28, 10], kL: [.88, -122, -8, 40, 16], kR: [.86, -118, 12, 40, 18] }, 'io'],
      [140, { aR: [.96, 20, 60, 40], head: [16, -20, 6] }, 'io'], [160, { aR: [.90, 14, 126, 40], head: [6, -30, 8] }, 'io'],
      [CUT - 1, { go: [K, -.10], root: [0, .34, 0], waist: [0, -10, 0], chest: [0, -14, 0] }, 'io'],
      [CUT, { go: [0, -1.30, 0], root: [0, 1.30, 0], tip: -90, waist: [0, -10, 0], chest: [0, -14, 0], head: [6, -26, 8], aL: [.93, 10, -130, 40], aR: [.93, 14, 130, 40], kL: [.92, -110, -8, 40, 12], kR: [.90, -104, 12, 40, 14] }, 'cut'],
      [LET, { go: [0, -2.62, 0], root: [0, 1.30, 0] }, 'lin'],
      // across the hall, turning flat like a plate
      [214, { go: [0, -4.10, 0], root: [0, 1.52, 0], waist: [0, 4, 0], chest: [0, 0, 0], neck: [0, 0, 0], head: [10, 0, 0], aL: [.93, 30, -80, 40], aR: [.93, 34, 80, 40], kL: [.90, -74, -10, 40, 14], kR: [.92, -92, 12, 40, 12] }, 'flow'], [223, { go: [0, -5.80, 0], root: [0, 1.36, 0], aL: [.93, 44, -70, 40], aR: [.93, 48, 70, 40] }, 'flow'],
      [LAND, { go: [0, -7.42, 0], root: [0, .98, 0], tip: -90, waist: [0, -4, 0], chest: [0, -6, 0], neck: [0, -8, 0], head: [6, -24, 0], aL: [.93, 26, -110, 40], hL: ['spread', 10, 0, 0], aR: [.93, 30, 110, 40], hR: ['spread', 10, 0, 0], kL: [.92, -112, -10, 40, 12], kR: [.90, -106, 12, 40, 14] }, 'lin'],
      [244, { waist: [0, -10, 0], chest: [0, -14, 0], head: [10, -34, 8], aL: [.92, 14, -136, 40], hL: ['relax', 20, 0, 0], aR: [.92, 18, 132, 40], hR: ['relax', 20, 0, 0], kL: [.86, -122, -10, 40, 18], kR: [.84, -114, 12, 40, 20] }, 'out'],
      // she sees it
      [262, { chest: [0, -6, 0], neck: [0, 10, 0], head: [2, 4, 0], aR: [.84, 40, 100, 50] }, 'io'], [284, { neck: [0, 16, 0], head: [0, 10, 0], aR: [.90, 6, 40, 50], hR: ['spread', 0, 60, 0], aL: [.90, 4, -40, 50], hL: ['spread', 0, 60, 0] }, 'io'],
    ] },
    pace: [[0, 1], [22, .9], [31, .8], [42, .5], [50, .30], [64, .32], [76, .8], [88, 1], [92, .5], [104, .9], [118, 1], [122, .5], [134, .9], [146, 1], [150, .5], [160, 1], [CUT, .95], [196, .8], [LET, .8], [212, .6], [226, .6], [LAND, .9], [240, .7], [254, .7], [262, .55], [BOOT, .6], [278, .8], [290, .45], [302, .40], [312, .45], [326, .8], [340, 1]],
    holds: [[ON[0] + .5, .52], [ON[1] + .5, .46], [ON[2] + .5, .50]],
    grade: [[0, {}], [40, { con: 1.08, vig: .40 }], [86, { con: 1.10, vig: .46, sat: .92 }], [150, { con: 1.10, vig: .46, sat: .92 }], [CUT, { con: 1.08, vig: .38 }], [440, { con: 1.08, vig: .42 }]],
    start: (q) => { P.off(); q.body('b').look?.preload?.(); ham.lift(); q.feel('a', 'effort', .4); q.feel('b', 'pain', .6) },
    stop: (q) => { back(); P.off(); pedal.group.visible = false; room?.off(); room = null; q.body('b').group.visible = true; if (ham.own) ham.own.group.visible = false; q.xray('b', 0) },
    cues: [
      [22, (q) => { q.cue('whip', .8); q.feel('a', 'effort', 1) }], [30, (q) => { q.kick(.7); q.dust([.4, 0, .1], .5) }], [46, (q) => q.cue('silence', 0, { time: .7 })], [80, (q) => q.cue('whip', .6)],
      [ON[0], (q) => bone(q, 0, 'spine', 'waist', [K, .62, .05])], [ON[1], (q) => bone(q, 1, 'chest', 'chest', [K + .28, .72, .05])], [ON[2], (q) => bone(q, 2, 'foreR', 'foreR', q.p('b', 'foreR', [0, -.10, 0]))],
      [CUT, (q) => { back = clearing(q.world, [ham.at[0] - 1.35, ham.at[0] + 1.3], [-7, -5]); room = stand(q, [pedal, ...(ham.own ? [ham.own] : [])]); pedal.group.position.set(PLATE[0], 0, PLATE[1]); pedal.group.rotation.y = Math.PI; pedal.press(0); if (ham.own) ham.own.group.position.set(0, 0, ham.at[2]); q.feel('a', 'effort', 1) }],
      [200, (q) => q.cue('whip', 0)], [LAND, (q) => { const p = hot(q); q.cue('boom', 0); q.hit([0, UP + .1, p[2] + .5], 'solid', .8); q.sparks(p, [0, .8, 1], 1.6, .5); q.sparks(p, [.9, .5, .3], 1, .4); q.sparks(p, [-.9, .5, .3], 1, .4); q.world.fx.steam?.(q.w(p), [0, 1, .2], { amount: 1, seconds: 1.6, size: 1 }); q.kick(.9); q.feel('b', 'pain', 1) }],
      [256, (q) => q.cue('rise', 0)], [BOOT, (q) => { q.cue('latch', PLATE[0]); q.dust([PLATE[0], 0, PLATE[1]], .35); q.kick(.35); blow = q.t + ham.drop(); q.feel('b', 'fear', 1) }],
    ],
    each(q, t) {
      if (room) room.place(); if (t > CUT) pedal.press(smooth(BOOT - 1.5, BOOT, t) * (1 - smooth(352, 364, t))); ham.update(q.dt)
      for (const [i, b] of ['waist', 'chest', 'foreR'].entries()) if (t > ON[i] - 5 && t < ON[i] + 14) { q.xray('b', smooth(ON[i] - 4, ON[i] - .5, t) * smooth(ON[i] + 11, ON[i] + 3, t), b) }
      if (t > ON[2] + 14 && t < ON[2] + 17) q.xray('b', 0)
      if (!gone && t >= blow) { gone = true; crushed(q) }
      if (gone) P.step(q.dt, { hold: ['hips', 'chestR', 'chestL'], floor: HALL.at[1], gravity: 9.8 })
    },
    fix(q, t) {
      const { A, B } = q, on = (a, b, c, d) => smooth(a, b, t) * (1 - smooth(c, d, t))
      // thrown up
      const grab = on(8, 14, 30.5, 34); if (grab > 0) { if (t > 20) { const m = mix3(A.at('handL', [0, -.09, .02]), A.at('handR', [0, -.09, -.02]), .5); B.hang('waist', add(m, [.02, 0, 0]), [.02, .12, 0], smooth(20, 26, t) * (1 - smooth(30, 34, t))) } A.hand('L', B.at('waist', [.03, .12, -.145]), { k: grab }); A.hand('R', B.at('waist', [.03, .12, .145]), { k: grab }) }
      // out of the air, onto the knee
      const knee = add(A.at('shinR', [0, 0, 0]), [0, .072, .0]), hold = on(78, 81, 86, 88), lie = on(86, 88, 158, 166)
      if (hold > 0) B.span(['chest', COLLAR, A.at('handL', [0, -.09, .03])], ['thighR', THIGH, A.at('handR', [0, -.09, -.03])], hold); if (lie > 0) B.hang('waist', knee, [-.088, .03, 0], lie)
      if (t >= CUT) B.swing([0, 1, 0], Math.PI * (1 + .5 * smooth(LET - 1, LAND + 1, t)), B.at('waist'))      // head to his left, then in between the posts, feet first
      const lift = on(158, 170, LET - .5, LET + 1.5); if (lift > 0) B.span(['chest', [-.09, .06, 0], A.at('handL', [0, -.09, .03])], ['thighR', [-.08, -.22, 0], A.at('handR', [0, -.09, -.03])], lift)
      A.hand('L', B.at('chest', COLLAR), { k: on(78, 82, 100, 107) + on(116, 118, 128, 133) }); A.hand('R', B.at('thighR', THIGH), { k: on(78, 82, 89, 94) })
      A.hand('R', B.at('chest', [.085, -.05, .06]), { k: on(113, 118, 121, 127), off: [0, -.11, 0] })
      // the arm: held at the wrist and under the elbow, then over the edge of his hand
      const arm = on(130, 138, 148, 156); if (arm > 0) { const w = [K + .30 - .05 * smooth(141, 145, t), .97, .07]; B.hand('R', w, { k: arm }); if (t > 144) B.bend('foreR', [0, 0, 1], -1.15 * smooth(144.4, 146, t) * (1 - smooth(150, 160, t) * .5)); A.hand('R', B.at('handR', [0, -.03, 0]), { lean: 26, k: on(131, 137, 144.6, 148), off: [0, -.08, -.03] }); A.hand('L', B.at('foreR', [0, .02, 0]), { k: on(131, 137, 145, 149), off: [0, -.08, .03] }) }
      if (lift > 0) { A.hand('L', B.at('chest', [-.09, .06, 0]), { k: on(160, 170, LET - 2, LET + 2) }); A.hand('R', B.at('thighR', [-.08, -.22, 0]), { lean: 10, k: on(160, 170, LET - 2, LET + 2) }) }
      // over the hot block
      if (gone) P.still(); else if (t >= LAND - 3) B.hang('waist', [0, UP + .015, ham.at[2] + .06], [-.09, .05, 0], smooth(LAND - 3, LAND, t))
      if (t > 254 && t < 356) A.foot('R', [PLATE[0], pedal.leaf.position.y + .02, PLATE[1] + .10], { k: on(264, BOOT, 340, 352), off: [.10, -.085, 0], dir: [0, 0, -1] })
      if (t > 34 && t < 80) A.look(B.at('head'), .7, 40); if (t > CUT && t < 300) A.look(t < LET ? [0, 1.7, -7] : B.at('chest'), .6, 40)
    },
    shots: [
      [0, ({ u, s: q }) => go(cam([-.40, 1.10, 3.0], [.62 + q.off * .5, 1.05, 0], 36, 0), cam([-.30, .46, 1.95], [.66 + q.off * .7, 1.10, 0], 48, -5), ease(u))],
      // from above: she comes up into the lens, he waits below
      [33, ({ u, r }) => go(cam([1.04, 3.70, .92], [.72, 1.30, -.12], 46, -10), cam([.40, 3.86, .60], [.62, 1.20, -.16], 44, 14), ease(clamp(u * .7 + r * .16)))],
      // under her, from the floor, both arms open
      [66, ({ u }) => go(cam([1.25, .30, 1.85], [K, 1.72, -.2], 50, 5), cam([1.05, .34, 1.75], [K, .92, -.1], 48, -2), into(u))],
      [87, ({ r }) => go(cam([K + .22, .70, 2.42], [K + .20, .86, 0], 38, -4), cam([K + .62, .56, 1.72], [K + .26, .82, 0], 37, 2), out(r / 1.3))],
      [101, ({ u, r }) => go(cam([K + 1.18, .62, 1.10], [K + .16, .96, -.12], 46, 6), cam([K + 1.02, .60, .98], [K + .22, .84, -.05], 42, 3), ease(clamp(u * .8 + r * .1)))],
      [127, ({ r }) => go(cam([K + 1.42, .84, 1.32], [K + .24, 1.00, 0], 43, -5), cam([K + 1.36, .92, 1.06], [K + .28, 1.02, 0], 42, 3), out(r / 1.5))],
      [153, ({ u }) => go(cam([K + .9, .34, 2.0], [K, .92, -.2], 46, 4), cam([K + .7, .30, 2.1], [K, 1.30, -.2], 48, 0), ease(u))],
      // the whole hall: he, the hammer, and the way between them
      [CUT, ({ u, t }) => go(cam([.95, .52, .85], [.12, 1.95, -3.6], 47, -3), cam([.70, .60, .30], [.05, 1.75, -4.6], 44, 1), smooth(CUT, LAND + 6, t))],
      [LAND + 7, ({ u, r }) => go(cam([1.18, 2.06, -5.55], [.02, 1.82, -7.05], 40, 7), cam([.86, 1.98, -5.62], [.02, 1.86, -7.0], 38, 2), out(r / 1.2))],
      // boot, pedal, and what hangs over her
      [255, ({ u, r }) => go(cam([.04, .19, -2.92], [-.31, .46, -5.4], 54, 4, [PLATE[0], .15, PLATE[1]]), cam([.0, .16, -3.02], [-.31, .42, -5.4], 52, 2, [PLATE[0], .15, PLATE[1]]), ease(clamp(u * .6 + r * .25)))],
      // up at the steel
      [279, ({ u, t }) => go(cam([.34, 1.78, -5.98], [0, 2.52, -7.45], 58, -8), cam([.28, 1.76, -6.08], [0, 2.26, -7.45], 60, 4), smooth(279, 305, t))],
      [301, ({ r }) => go(cam([.94, 1.24, -2.55], [-.06, 1.60, -7.5], 33, 3), cam([.86, 1.14, -2.30], [-.10, 1.54, -7.5], 35, 0), out(r / 1.6))],
      [338, (k) => { const h = k.mem.h ||= k.s.p('a', 'head', [0, 0, 0]), n = wide(k.s); return go(cam([.42, 1.30, -1.42 + .9 * (1 - n)], add(h, [.26 * n, -.10, -.4]), 40, 0, h), cam([.30, 1.34, -1.62 + .9 * (1 - n)], add(h, [.24 * n, -.06, -.4]), 39, -1, h), out(k.r / 4)) }],
    ],
  }
  // what gives way: the look inside is there just before, the crack comes with the blow
  function bone(q, i, name, where, at) { q.cue('snap', at[0]); q.body('b').crack?.(name, 1); q.hit(at, 'solid', .6); q.sweat(at, [.9, .5, .3], .5); q.world.stage.crowd?.('gasp', .9); if (gore && i) q.blood(at, [.3, .7, .6], .5); q.kick(i === 0 ? 1 : .7); q.feel('b', 'pain', 1); if (i === 0) q.dust([K, 0, .2], .8) }
  // the ram is down. What stuck out at the sides jumps
  function crushed(q) {
    const at = hot(q), z = ham.at[2]; q.cue('press', 0); P.split((n) => q.way({ head: [.25, 1.6, 3.4], armR: [1.9, 2.0, 1.2], foreR: [2.4, 2.8, 1.6], armL: [-1.9, 1.8, 1.0], handL: [-2.8, 2.9, 1.4], legR: [.7, 1.4, -2.0], legL: [-.7, 1.2, -2.0], shinR: [.9, 1.0, -2.2], shinL: [-1, 1, -2.2] }[n] || [0, 0, 0]), 9); P.look({ meat: gore ? 1 : 0 }); P.hide(['hips', 'chestR', 'chestL'])
    for (const d of [[0, .5, 1], [.9, .45, .5], [-.9, .45, .5], [.5, 1, .4], [-.5, 1, .4]]) { q.sparks([d[0] * .4, UP + .04, z + .4], d, 2.4, .7); if (gore) q.blood([d[0] * .4, UP + .05, z + .45], d, 1.4) }
    q.hit([0, UP + .1, z + .55], 'crush', 1.2); q.slam([0, 0, z], 1.4); q.dust([-.8, 0, z + 2.4], 1); q.dust([.8, 0, z + 2.4], 1); q.world.fx.steam?.(q.w(at), [0, .6, 1], { amount: 1.2, seconds: 2.4, size: 1.4 }); q.kick(1.6)
  }
}
void sub; void lerp; void follow
