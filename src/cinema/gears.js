// Sable's finisher INTO THE GEARS. She looks at the loser, looks at the wheels behind them, and has an idea. One kick carries them over the rail and across the hall, onto the place where the two wheels meet.
// The teeth take a leg, pull, slow down and jam. For a moment there is hope. Then she snaps her fingers, and the machine wins, one tooth at a time. She does not turn round for the boot.
import { cam, go, ease, out, follow, wide } from './shots.js'
import { lerp, smooth, add, sub, mad, mix3, len, unit, clamp } from '../math.js'
import { clearing } from './machines.js'
import { piecesOf } from './pieces.js'
import { walk } from './track.js'

const X = 1.2, RUN = 60, SIDE = 78, HIT = 98, CATCH = 136, RIDE = 160, JAM = 206, HER = 262, SNAP = 292, WIN = 300, HOME = 354, BOOT = 428, BITES = [303, 312, 321, 338]
// the wheels in the world: the middle of the big one, its size, the place on top where they bite when they run backwards, and where the scene stands so that the loser flies straight at it
const BIG = [-4.75, 2.1, -8.9], RIM = 2.12, BITE = [-2.86, 3.02, -8.9], AT = -2.5, LANE = .35, FROM = -2.9

export function gears(s) {
  const P = piecesOf(s.B.h), gore = s.gore, f = s.face, big = s.foe === 'mako' ? 1.12 : 1, api = Number.isFinite(s.world.stage.props?.gears?.at?.[0]) ? s.world.stage.props.gears : null, W = (x, y, z) => [(x - AT) * f, y, z], lane = LANE * f, bite = W(...BITE)
  // the leg on the side of the big wheel is the one that is caught
  const H = f > 0 ? 'L' : 'R', O = H === 'L' ? 'R' : 'L', o = H === 'L' ? -1 : 1, limbs = (kind, caught, free) => ({ [kind + H]: caught.map((v, i) => (i === 2 ? v * o : v)), [kind + O]: free.map((v, i) => (i === 2 ? -v * o : v)) }), hands = (caught, free) => ({ ['h' + H]: caught, ['h' + O]: free })
  let back = () => {}, wheel = null, gone = false, pull = 0, fall = false
  const flight = (t) => { const k = clamp((t - HIT) / (CATCH - HIT)); return [lerp(lane, (BITE[0] - AT) * f, k), lerp(1.12 * big, BITE[1] + 1.02 * big, k) + 3.1 * k * (1 - k), lerp(FROM - .1, BITE[2], k ** .94)] }
  // how deep the leg is between the teeth. First as fast as the wheels turn, at the end tooth by tooth
  const deep = (t) => pull + BITES.reduce((n, b, i) => n + [.40, .44, .16, 1.2][i] * big * (1 - (1 - clamp((t - b) / 6)) ** 3), 0)
  const seen = () => W(-3.2, 2.9, -8.8)
  return {
    len: 446, stay: true, near: X, room: [-.6, 1.8], enter: .45, leave: .5, melt: 10, wide: true, moveAt: RUN, stand: () => AT,
    a: { loose: 1, keys: [
      [0, {}], [22, { root: [-.02, -.05, 0], turn: [58, 0, 0], waist: [0, 0, 0], chest: [4, -2, 0], neck: [6, 2, 0], head: [10, 0, 6], aL: [.86, -66, 30, 30], hL: ['relax', 40, 0, 0], aR: [.88, -72, 70, 30], hR: ['relax', 30, 0, 0], pL: [.20, -.07, 20, 0, 0, 8], pR: [-.20, .09, 64, 0, 0, 10] }, 'io'],
      [40, { head: [14, 2, 8] }, 'io'], [54, { root: [-.05, -.14, 0], turn: [50, 14, 0], waist: [0, 4, 0], chest: [0, 6, 0], neck: [0, -6, 0], head: [6, -4, 0], aL: [.80, -40, 0, 60], hL: ['fist', 40, 0, 0], aR: [.80, -60, 90, 60], hR: ['fist', 40, 0, 0], pL: [.24, -.08, 14, 0, 0, 16], pR: [-.26, .10, 60, 0, 18, 18] }, 'io'],
      // three long steps straight at the lens, and off the floor
      ...walk({ from: RUN, to: 84, steps: 3, wide: .06, lift: .12, toe: 0, roll: 40, mid: true, first: 'L', path: (k) => [lane, 1.55 - 2.75 * k], pose: (p, foot) => { const q = foot === 'L' ? 1 : -1, w = Math.cos(p * Math.PI); return { root: [.10, -.10 - .03 * Math.cos(p * Math.PI * 2), 0], turn: [-12 * q * w, 20, 0], waist: [8 * q * w, 4, 0], chest: [14 * q * w, 2, 0], neck: [0, -10, 0], head: [-8 * q * w, -8, 0], aL: [.74, -40 - 50 * q * w, 0, 80], hL: ['blade', 60, 0, 0], aR: [.74, -40 + 50 * q * w, 20, 80], hR: ['blade', 60, 0, 0] } } }).map((k, i) => (i ? k : [k[0], k[1], 'cut'])),
      [91, { go: [lane, -1.62], root: [.02, .22, 0], turn: [34, -6, 0], waist: [6, 10, 0], chest: [10, 6, 0], neck: [0, -6, 0], head: [-34, -6, 0], aL: [.76, -10, -10, 70], aR: [.82, -30, 120, 60], hR: ['fist', 40, 0, 0], kR: [.52, -30, 10, 20, 60], kL: [.62, -100, 0, 50, 60] }, 'out'],
      [HIT, { go: [lane, -2.04], root: [.02, .30, 0], turn: [66, -34, 0], waist: [4, -4, 0], chest: [6, -6, 0], neck: [0, 16, 0], head: [-56, 14, 0], aL: [.86, -8, 40, 40], hL: ['fist', 40, 0, 0], aR: [.92, -30, 150, 40], kR: [1, 2, 0, -14, 2], kL: [.50, -70, 0, 60, 80] }, 'whip'],
      [104, { go: [lane, -2.12], root: [.02, .24, 0], turn: [70, -30, 0], kR: [.94, -10, 8, 10, 10] }, 'out'],
      [118, { go: [lane, -1.96], root: [-.04, -.34, 0], turn: [40, 26, 0], waist: [0, 10, 0], chest: [0, 10, 0], neck: [0, -20, 0], head: [-20, -16, 0], aL: [.70, -50, -40, 60], hL: ['spread', 0, 0, 0], aR: [.92, -20, 140, 30], hR: ['spread', 0, 0, 0], pL: [.30, -.12, 10, 0, 0, 36], pR: [-.36, .14, 70, 0, 40, 34] }, 'in'],
      [140, { root: [0, -.10, 0], turn: [20, 6, 0], waist: [0, 0, 0], chest: [0, 0, 0], neck: [0, 0, 0], head: [0, 0, 0], aL: [.90, -76, -20, 30], hL: ['relax', 40, 0, 0], aR: [.90, -76, 60, 30], hR: ['relax', 40, 0, 0] }, 'io'],
      // her back to the wheels. She listens
      [HER, { go: [lane, -3.05, 82], root: [0, -.035, 0], turn: [10, 0, 0], waist: [0, 0, 0], chest: [4, -2, 0], neck: [0, 2, 0], head: [8, 8, 6], aL: [.90, -80, -30, 26], hL: ['relax', 40, 0, 0], aR: [.90, -80, 40, 26], hR: ['relax', 40, 0, 0], pL: [.07, -.09, -4, 0, 0, 4], pR: [-.07, .09, 26, 0, 0, 12] }, 'cut'],
      [280, { head: [4, 2, 4], aR: [.58, 6, 26, 40], hR: ['snap', -60, 0, 0] }, 'io'], [SNAP - 2, { aR: [.57, 14, 24, 40], hR: ['snap', -66, 10, 0], head: [2, 0, 2] }, 'io'], [SNAP, { aR: [.60, 10, 26, 40], hR: ['fist', -50, -14, 0], head: [2, 4, 2] }, 'snap'], [HOME - 1, { aR: [.60, 6, 28, 40], head: [0, 2, 0] }, 'io'],
      ...walk({ from: HOME, to: 402, steps: 4, wide: .055, lift: .055, toe: 5, roll: 24, mid: true, first: 'L', path: (k) => [lerp(lane, lane - .10 * f, k), -3.0 + 1.95 * k], pose: (p, foot) => { const q = foot === 'L' ? 1 : -1, w = Math.cos(p * Math.PI); return { root: [0, -.03 - .02 * Math.cos(p * Math.PI * 2), 0], turn: [-7 * q * w, 0, 0], waist: [4 * q * w, 0, 0], chest: [9 * q * w, -2, 0], neck: [0, 2, 0], head: [-4 * q * w, 0, 0], aL: [.92, -72 - 10 * q * w, -78, 24], hL: ['relax', 40, 0, 0], aR: [.92, -72 + 10 * q * w, 66, 24], hR: ['relax', 40, 0, 0] } } }).map((k, i) => (i ? k : [k[0], k[1], 'cut'])),
      [BOOT + 2, { root: [0, -.035, 0], turn: [8, 0, 0], waist: [0, 0, 0], chest: [4, -2, 0], head: [0, 2, 0], pL: [.06, -.09, -4, 0, 0, 4], pR: [-.08, .09, 24, 0, 0, 10] }, 'io'], [BOOT + 16, { head: [f * 26, 18, 0] }, 'io'], [BOOT + 44, { head: [f * 24, 16, 0] }, 'io'], [BOOT + 62, { head: [-2, 4, 3] }, 'io'], [620, { head: [0, 2, 0], chest: [2, 0, 0] }, 'io'],
    ] },
    b: { base: 'hurt', loose: 1.8, jolts: [[HIT, { hp: 20, apR: 30, apL: 30 }, 3, 6], [CATCH, { hp: -40, apR: 40, apL: 40, cp: 20 }, 3.4, 5], [JAM, { hp: 24, apR: 20, apL: 30, cp: 10 }, 3.2, 5], [BITES[1], { hp: 20, apR: 26, apL: 20 }, 3.4, 5], [BITES[2], { hp: -16, apR: 20, apL: 26 }, 3.4, 5]], keys: [
      [0, { go: [X], root: [-.02, -.14, 0], turn: [56, 10, 3], waist: [0, 6, 0], chest: [0, 12, 2], neck: [0, 4, 0], head: [24, 24, 12], aL: [.93, -80, 20, 24], hL: ['relax', 30, 0, 0], aR: [.93, -84, 70, 24], hR: ['relax', 30, 0, 0] }],
      [30, { root: [.04, -.17, 0], turn: [52, 14, -4], chest: [0, 14, -3], head: [14, 26, -8] }, 'io'], [RUN - 1, { root: [-.03, -.13, 0], turn: [56, 8, 2], head: [22, 20, 8] }, 'io'],
      [RUN, { go: [lane, FROM, 90], root: [0, -.12, 0], turn: [14, 8, 3], waist: [0, 6, 0], chest: [0, 10, 2], neck: [0, 4, 0], head: [6, 22, 10], aL: [.93, -82, -12, 24], aR: [.93, -84, 40, 24], pL: [.14, -.17, -2, 0, 0, 10], pR: [-.14, .17, 30, 0, 0, 12] }, 'cut'],
      [82, { root: [.03, -.13, 0], head: [2, 12, 0], neck: [0, 0, 0] }, 'io'], [HIT - 1, { root: [-.02, -.10, 0], chest: [0, 2, 0], head: [0, 0, 0], aL: [.84, -40, -30, 60], hL: ['spread', 20, 0, 0], aR: [.84, -44, 60, 60], hR: ['spread', 20, 0, 0] }, 'io'],
      // folded round the boot, then the hall goes past
      [HIT + 4, { turn: [0, 24, 0], waist: [0, 30, 0], chest: [0, 26, 0], neck: [0, 16, 0], head: [0, 10, 0], root: [0, 0, 0], ...limbs('a', [.97, 8, 12, 20], [.97, 2, 18, 20]), ...hands(['spread', 0, 0, 0], ['spread', 0, 0, 0]), ...limbs('k', [.96, 2, 8, 30, 8], [.92, -12, 10, 30, 18]) }, 'whip'],
      [116, { turn: [0, 0, 0], waist: [0, 34, 0], chest: [0, 26, 0], neck: [0, 20, 0], head: [0, 14, 0], ...limbs('a', [.93, 20, 40, 40], [.95, 4, 50, 30]), ...limbs('k', [.72, 10, 10, 30, 50], [.80, -8, 14, 30, 40]) }, 'io'],
      [CATCH - 5, { waist: [0, 6, 0], chest: [0, 4, 0], neck: [0, 0, 0], head: [0, 0, 0], ...limbs('a', [.95, 40, 70, 20], [.95, 30, 80, 20]), ...limbs('k', [.985, -90, 0, 40, 3], [.80, -50, 20, 30, 40]) }, 'io'],
      [CATCH + 5, { turn: [0, 14, 0], waist: [0, 22, 0], chest: [0, 18, 0], neck: [0, 10, 0], head: [0, 20, 0], ...limbs('a', [.80, -20, 40, 60], [.84, -10, 60, 60]), ...limbs('k', [.985, -90, 0, 40, 3], [.70, -40, 24, 20, 60]) }, 'whip'],
      [150, { turn: [0, 0, o * -4], waist: [0, -4, o * -4], chest: [0, -10, 0], neck: [0, -8, 0], head: [0, -24, 0], ...limbs('a', [.90, 60, 60, 40], [.92, 70, 50, 40]), ...hands(['spread', 0, 0, 0], ['spread', 0, 0, 0]) }, 'io'],
      [164, { waist: [0, 16, o * -8], chest: [0, 14, o * -6], neck: [0, 8, 0], head: [0, 18, o * -12], ...limbs('a', [.78, -50, 30, 60], [.80, -10, 30, 60]) }, 'io'], [178, { waist: [0, 2, o * 6], chest: [0, -4, o * 4], neck: [0, -4, 0], head: [0, -14, o * 6], ...limbs('a', [.90, 30, 70, 40], [.94, 66, 40, 30]) }, 'io'], [192, { waist: [0, 14, o * -6], chest: [0, 10, o * -4], head: [0, 6, 0], ...limbs('a', [.76, -46, 30, 60], [.88, 30, 70, 50]) }, 'io'],
      [JAM + 5, { waist: [0, -8, 0], chest: [0, -14, 0], neck: [0, -12, 0], head: [0, -30, 0], ...limbs('a', [.94, 20, 80, 30], [.95, 40, 80, 30]) }, 'whip'],
      [228, { turn: [0, 6, 0], waist: [0, 14, 0], chest: [0, 14, 0], neck: [0, 10, 0], head: [0, 22, 0], ...limbs('a', [.86, -64, 20, 50], [.86, -60, 24, 50]) }, 'io'],
      // both hands at the thigh: out of there
      [242, { turn: [0, 20, o * 6], waist: [0, 26, 0], chest: [0, 22, 0], neck: [0, 0, 0], head: [0, 10, 0], ...limbs('a', [.80, -70, 4, 50], [.80, -66, -20, 50]), ...hands(['grip', 0, 0, 0], ['grip', 0, 0, 0]) }, 'io'],
      [HER - 2, { turn: [0, 18, o * 6], waist: [0, 27, 0], chest: [0, 22, 0], neck: [0, -8, 0], head: [0, -20, 0] }, 'io'], [SNAP + 2, { turn: [0, 20, o * 3], waist: [0, 26, 0], chest: [0, 22, 0] }, 'io'], [WIN - 1, { turn: [0, 0, 0], waist: [0, 6, 0], chest: [0, 2, 0], head: [0, -8, 0], ...limbs('a', [.80, -40, 40, 50], [.80, -40, 40, 50]) }, 'io'],
      [WIN + 7, { turn: [0, 0, 0], waist: [0, -6, 0], chest: [0, -10, 0], neck: [0, -14, 0], head: [0, -34, 0], ...limbs('a', [.96, 62, 44, 24], [.97, 74, 30, 20]), ...hands(['spread', 0, 0, 0], ['spread', 0, 0, 0]), ...limbs('k', [.985, -90, 0, 40, 3], [.90, -70, 20, 40, 20]) }, 'whip'],
      [319, { waist: [0, 0, 0], chest: [0, 0, 0], neck: [0, 0, 0], head: [0, -10, 0], ...limbs('a', [.95, 86, 6, 20], [.80, 80, 20, 60]), ...hands(['spread', 0, 10, 0], ['claw', 0, 0, 0]) }, 'io'], [325, { ...limbs('a', [.985, 90, 2, 10], [.70, 70, 20, 80]), ...hands(['claw', 30, -20, 0], ['claw', 0, 0, 0]) }, 'io'], [331, { ...hands(['spread', -20, 24, 0], ['claw', 0, 0, 0]) }, 'io'], [337, { ...hands(['claw', 10, -30, 0], ['claw', 0, 0, 0]) }, 'io'], [700, {}, 'lin'],
    ] },
    pace: [[0, 1], [RUN - 1, .95], [RUN, .8], [84, .8], [91, .60], [HIT - 1, .62], [HIT + 1, .30], [HIT + 8, .62], [112, .80], [CATCH, .85], [CATCH + 3, .5], [CATCH + 14, .85], [JAM - 2, .9], [JAM + 2, .6], [JAM + 14, .9], [HER, .95], [SNAP + 4, .9], [WIN, .9], [BITES[2] + 5, .8], [BITES[3] - 2, .75], [HOME, .85], [BOOT, .9], [BOOT + 10, 1]],
    holds: [[HIT + .4, .12], [CATCH + .4, .08], [JAM + .4, .06]],
    grade: [[0, {}], [RUN, { con: 1.06, vig: .36 }], [JAM, { con: 1.09, vig: .44 }], [HER, { con: 1.07, vig: .40 }], [600, { con: 1.06, vig: .40 }]],
    start: (q) => { P.off(); api?.spin(-1); q.feel('a', 'neutral'); q.feel('b', 'pain', .5); q.body('b').look?.preload?.(); wheel = q.world.stage.group?.getObjectByName?.('gear_a') || null; if (!Number.isFinite(wheel?.rotation?.z)) wheel = null; q.cue('gears', -2) },
    stop: () => { back(); P.off(); api?.spin(1); s.world.stage.props?.flood?.dust(1) },
    cues: [
      [RUN, (q) => { q.cue('whip', 0); q.feel('a', 'effort', .8); back = clearing(q.world, [-6.4, .6], [-7, -5]) }], [88, (q) => q.cue('whip', 0)],
      [HIT, (q) => { const p = q.p('b', 'chest', [.11, .02, 0]); q.cue('boom', 0); q.hit(p, 'solid', 1); q.sweat(p, [0, .6, 1], 1.4); q.inkFor(.07); q.kick(1.2); q.feel('b', 'pain', 1); if (gore) q.blood(q.p('b', 'head', [.09, 0, 0]), [0, .3, 1], .7); q.world.stage.crowd?.('gasp', 1) }], [HIT + 6, (q) => { q.cue('swell', 0, { time: .7 }); q.feel('b', 'fear', 1); api?.spin(-1.3) }],
      [CATCH, (q) => { const p = add(bite, [0, .12, .2]); q.cue('boom', 0); q.hit(p, 'solid', 1); q.sparks(p, [.3, .8, .6], 1.6, .4); q.slam([p[0], 0, p[2]], .9); P.show(true, 'flesh'); P.look({ meat: gore ? 1 : 0 }); P.edge([0, -1, 0], -(BITE[1] - .06)); q.kick(1.1); q.feel('b', 'pain', 1) }], [CATCH + 10, (q) => { q.cue('grind', 0); q.feel('b', 'fear', 1) }],
      [186, () => api?.spin(-.4)], [JAM, (q) => { api?.jam(); q.cue('jam', 0); q.kick(1.2); shower(q, 2.2); q.feel('b', 'pain', 1); q.world.stage.crowd?.('gasp', 1); q.dust([bite[0], 0, BITE[2] + .5], .7) }],
      [JAM + 9, (q) => q.feel('b', 'fear', 1)], [246, (q) => { q.feel('b', 'effort', 1); q.cue('sparks', 0) }], [HER, (q) => { q.cue('silence', 0, { time: 1 }); q.feel('a', 'neutral', 1) }], [SNAP, (q) => q.cue('latch', 0)],
      [WIN, (q) => { api?.spin(-3.4); q.cue('grind', 0); q.kick(1.4); q.feel('b', 'fear', 1); shower(q, 2.6) }], ...BITES.map((b, i) => [b, (q) => { q.cue(i % 2 ? 'snap' : gore ? 'gore' : 'sparks', 0); q.kick(.7); shower(q, 3) }]), [BITES[3] + 4, (q) => q.world.stage.crowd?.('cheer', 1)],
      [HOME, (q) => { gone = true; P.edge(null); P.split(); P.hide(P.parts.map((q) => q.name)) }], [BOOT, (q) => { q.cue('stomp', .8); q.kick(.35); q.dust([lane + .62 * f, 0, -.75], .5) }],
    ],
    each(q, t) {
      q.world.stage.props?.flood?.dust(t < HIT ? 1 : (t >= HER && t < WIN) || t >= HOME ? .45 : .15, t >= CATCH)          // while they fly the air gets clear: in the lit dust at the wheels they would fade
      if (t >= CATCH && t < JAM) pull = Math.min(.58 * big, pull + q.dt * (api ? clamp(-api.feed, .2, 1) : .5) * .75)
      const spray = t >= CATCH + 6 && t < JAM ? .5 : t >= JAM && t < HER ? .22 : t >= WIN && t < BITES[3] + 12 ? 1.2 : t >= HOME && t < HOME + 34 ? .6 : 0; q.next = (q.next || 0) - q.dt; if (spray && q.next <= 0) { q.next = t < WIN ? .10 : .05; shower(q, spray) }
      if (t > HIT - 4 && t < HIT + 22) q.xray('b', smooth(HIT - 3, HIT, t) * smooth(HIT + 20, HIT + 9, t), 'chest')
      // toss() wants a place in the world, like where() gives it, and not one of the scene
      if (gone) { if (!fall && t > 372) { fall = true; P.toss('shin' + O, q.w([lane + .62 * f, 4.6, -.75]), [0, 0, 0], 5) } if (fall) P.step(q.dt, { floor: 0, gravity: 9.8 }) }
    },
    fix(q, t) {
      const { A, B } = q
      if (t < RUN) A.look(seen(), .9 * smooth(16, 27, t) * smooth(47, 40, t), 74)
      if (t >= RUN && t < HIT + 9) { A.foot('R', B.at('chest', [.115, .01, 0]), { k: smooth(HIT - 5, HIT, t) * (1 - smooth(HIT + 2, HIT + 8, t)), off: [.02, -.09, 0] }); A.look(B.at('head'), .8, 50) }
      if (t >= HIT && t < CATCH) { B.shift(mix3([0, 0, 0], sub(flight(t), B.at('waist')), smooth(HIT, HIT + 2, t))); B.swing([1, 0, 0], -Math.PI * 2 * smooth(HIT + 3, CATCH, t), B.at('waist')) }
      if (t >= CATCH) {
        if (gone) P.still(); else {
          B.hang('foot' + H, W(BITE[0], BITE[1] + .10 - deep(t), BITE[2])); B.swing([0, 0, 1], .05 * Math.sin(t * .31) * smooth(CATCH, CATCH + 8, t) * (t < JAM || t > WIN ? 1 : .3), bite)
          // the free foot against the small wheel, a hand on the teeth, later both hands at the leg
          const push = smooth(CATCH + 6, CATCH + 14, t) * (1 - smooth(WIN - 2, WIN + 3, t)); B.foot(O, W(-2.20, 3.46, -8.82), { k: push }); const hold = smooth(234, 243, t) * (1 - smooth(SNAP + 2, WIN - 1, t)); B.hand(H, B.at('thigh' + H, [.09, .01, 0]), { k: hold, lean: 34 }); B.hand(O, B.at('thigh' + H, [.09, .07, 0]), { k: hold, lean: 10 })
          if (t > CATCH + 10 && t < WIN) B.look(t < JAM ? W(-3.6, 4.2, -8.9) : t < 234 ? W(-2.15, 1.6, -3) : t < 250 ? bite : W(-2.15, 1.6, -3), .8 * smooth(CATCH + 10, CATCH + 20, t), 60)
        }
      }
      if (t > HER && t < HOME) A.look(add(A.at('head'), [-.1 * f, 0, 2]), .5, 30)
    },
    shots: [
      // her face, and behind it, out of focus, what she looks at
      [0, ({ u, s: q }) => go(cam([-.45, 1.12, 2.95], [.60 + q.off * .5, 1.05, 0], 36, 0), cam([-.52, 1.30, 2.0], [.40 + q.off * .5, 1.30, 0], 34, 0), ease(u))],
      [15, (k) => { const h = k.mem.h ||= k.s.p('a', 'head', [.04, .05, 0]), w = [(BITE[0] - .5 - k.s.x) * f, 2.2, -8.9], d = unit([h[0] - w[0], 0, h[2] - w[2]]), r = [d[2], 0, -d[0]], at = (a, b, y) => [h[0] + d[0] * a + r[0] * b, h[1] + y, h[2] + d[2] * a + r[2] * b]; return go(cam(at(1.10, .26, -.02), at(0, .13, -.02), 30, 0, h), cam(at(.86, .20, .02), at(0, .11, -.01), 29, 0, h), ease(k.u)) }],
      // low behind her: she runs, he stands before the wheels that turn
      [RUN, ({ u }) => go(cam([lane - 1.15 * f, .17, 2.55], [lane + .02 * f, 1.10, -3], 42, 5, [lane, 1.2, FROM]), cam([lane - 1.30 * f, .22, 2.30], [lane - .06 * f, 1.22, -3], 38, 1, [lane, 1.2, FROM]), ease(u))],
      // the kick, the rail, the hall, the wheels, in one
      [SIDE, (k) => { const h = follow(k, 'h', k.t < HIT ? [lane, 1.22, -2.35] : k.s.p('b', 'waist'), 11); return go(cam([lane + 2.45 * f, .82, -2.05], h, 46, 4, h), cam(W(-.55, 1.15, -4.95), h, 48, -3, h), smooth(HIT + 2, CATCH, k.t)) }],
      [CATCH + 2, ({ r }) => go(cam(W(-1.62, 2.30, -6.25), W(-2.76, 3.62, -8.9), 44, -5), cam(W(-1.86, 2.44, -6.55), W(-2.80, 3.66, -8.9), 43, 1), out(r / 1.1))],
      // on a tooth of the big wheel, down toward the bite
      [RIDE, (k) => { if (k.mem.a === undefined) k.mem.a = wheel ? wheel.rotation.z : 0; const a = 1.16 + (wheel ? wheel.rotation.z - k.mem.a : -k.r * .3), p = [BIG[0] + Math.cos(a) * (RIM + .26), BIG[1] + Math.sin(a) * (RIM + .26), BIG[2] + .32 + .75 * Math.max(0, 1.16 - a)], h = follow(k, 'h', k.s.p('b', 'neck'), 9); return cam(W(...p), h, 62, (a - 1.16) * 40 * f - 6 * f, h) }],
      // stuck
      [JAM + 1, (k) => { const h = follow(k, 'h', k.s.p('b', 'chest', [.04, .04, 0]), 6), j = (api?.strain || 0) * .012; return go(cam(add(W(-2.05, 2.86, -7.02), [j, -j, 0]), mix3(h, bite, .22), 46, 5, h), cam(add(W(-2.36, 3.02, -7.22), [j, -j, 0]), mix3(h, bite, .16), 42, 0, h), ease(k.u)) }],
      // hope is a matter of three seconds
      [HER, (k) => { const h = k.mem.h ||= k.s.p('a', 'head', [.05, .02, 0]); return go(cam(add(h, [.34 * f, -.26, 1.40]), add(h, [-.04 * f, -.04, 0]), 39, 0, h), cam(add(h, [.26 * f, -.24, 1.12]), add(h, [-.04 * f, -.02, 0]), 38, 0, h), ease(k.u)) }],
      [WIN, ({ r }) => go(cam(W(-1.92, 2.20, -6.35), W(-2.82, 3.50, -8.9), 44, -4), cam(W(-2.10, 2.30, -6.65), W(-2.84, 3.42, -8.9), 41, 2), out(r / 1.4))],
      // she comes to us, the camera gives way, and there is room beside her for what still falls out
      [HOME, (k) => { const h = follow(k, 'h', k.s.p('a', 'chest', [0, .06, 0]), 6), w = smooth(HOME + 6, BOOT - 4, k.t), n = wide(k.s); return go(cam([lane + .62 * f, .42, .62], add(h, [-.12 * f, .06, 0]), 40, 0, h), cam([lane + (.30 + .52 * n) * f, .40, 1.86 + .3 * (1 - n)], add(h, [(.20 - .72 * n) * f, -.38, 0]), 41, 0, h), w) }],
    ],
  }
  // what the teeth throw: sparks, and what they get out of the loser
  function shower(q, k) {
    const p = add(bite, [0, .10, .20]); q.sparks(p, [.35 * f, .9, .7], .7 * k, .3); q.sparks(p, [-.45 * f, .7, .8], .5 * k, .25); if (gore && q.t > CATCH) q.blood(add(bite, [.03 * f, .10, .18]), q.t > WIN ? [.15 * f, 1, .45] : [.2 * f, .5, .8], .45 * k); else q.dust([bite[0], 0, BITE[2] + .4], .2 * k)
  }
}
