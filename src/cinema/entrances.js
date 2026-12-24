// Entrances and win poses. Each shows one thing this fighter can do, once, and hands the picture back to the fight or holds it under the result.
// Only the one who acts moves.
import { cam, go, ease, follow } from './shots.js'
import { add, sub, rot, len, qmul, qz, lerp, mix3, smooth, clamp } from '../math.js'
import { blade, inHand } from './props.js'
import { walk } from './track.js'
import { clearing } from './machines.js'

const FALL = 9.8 / 3600          // metres a frame, a frame
// names and numbers of the result stand on the left, so the winner stands on the right, whichever way they look (metres)
const RIGHT = .38, aside = (s) => RIGHT * s.face * clamp((s.world.director.cam.aspect - .8) / .8)
// steel on steel: a fan of sparks to both sides
const clang = (q, p, kind = 'solid') => { const [x, y, z] = q.w(p); for (const dir of [1, -1]) q.world.fx.hit?.({ x, y, z, dir, kind, power: 1, what: 'steel', level: 'high', scene: q.id }) }
// a thing in the air, told by the hand it leaves or falls into: at the moment it is caught nothing jumps
function flying(A, side, thing, palm, turn) {
  inHand(A, side, thing); const i = A.ix.get('hand' + side), q = A.rig.q[i], size = len(A.rig.bones[A.ix.get('middle1' + side)].at), own = add(A.rig.p[i], rot(q, [0, -size * .82, (side === 'R' ? -1 : 1) * .024])), d = sub(A.own(palm), own)
  thing.position.x += d[0]; thing.position.y += d[1]; thing.position.z += d[2]; thing.quaternion.set(...qmul(qz(turn), thing.quaternion.toArray()))
}
// whoever comes first is alone in the hall, the second one is awaited
const first = (s) => s.m?.phase === 'off' && s.side === 0, hide = (q) => { if (q.first) q.body('b').group.visible = false }, show = (q) => { q.body('b').group.visible = true }

/* SABLE. Her blade comes down out of the light, turning. She does not look up. She catches it in front of her eye, and then a boot stops a hand's width before the lens */
const CATCH = 46, SHOW = 66, KICK = 88, FACE = 100, STAND = 122
export function enter_sable(s) {
  const knife = s.kit.knife ||= blade(), C = [.20, 1.49, .27], SOLE = [.63, 1.35, .22]; s.first = first(s)
  return {
    len: 160, stay: true, enter: 0, leave: .7, melt: 0,
    a: { loose: 1.4, breath: 1, jolts: [[CATCH, { apL: -10, hp: 2 }, 5, 9]], keys: [
      [0, { root: [-.02, -.035, 0], turn: [60, 1, 0], waist: [0, 0, 0], chest: [0, 5, 0], neck: [0, 8, 0], head: [54, 24, 2], aL: [.92, -78, 14, 26], hL: ['relax', 30, 0, 0], aR: [.92, -82, 78, 22], hR: ['relax', 30, 0, 0], pL: [.14, -.08, 40, 0, 0, 4], pR: [-.13, .08, 84, 0, 0, 8] }],
      [30, { head: [52, 20, 2], neck: [0, 6, 0], aL: [.80, -60, 30, 40], hL: ['open', 30, 0, 0] }, 'io'], [CATCH - 2, { root: [-.015, -.045, 0], aL: [.60, 6, 40, 40], hL: ['half', 30, 0, 0], head: [52, 14, 0] }, 'in'],
      // the hand is shut, the eyes come up
      [CATCH + 1, { hL: ['fist', 30, 0, 0] }, 'whip'], [CATCH + 9, { neck: [0, 0, 0], head: [48, 0, 0] }, 'io'], [SHOW - 1, { root: [-.01, -.04, 0], head: [46, -1, -2] }, 'io'],
      // the leg goes up once and stays there
      [SHOW, { from: 'stance', go: [-.04, 0, 0], head: [16, 2, 0], pL: [.10, -.05, 50, 0, 0, 10], pR: [-.24, .10, 58, 0, 6, 14] }, 'cut'],
      [77, { root: [-.02, -.05, 0], turn: [70, -10, 0], waist: [0, 0, 0], chest: [0, 4, 0], head: [16, 4, 0], aL: [.66, -20, 50, 70], hL: ['fist', 40, 0, 0], aR: [.60, -30, 110, 70], hR: ['fist', 40, 0, 0], kR: [.55, -10, 12, 0, 60], pL: [.10, -.05, 70, 0, 4, 10] }, 'in'],
      [KICK, { root: [.02, -.02, 0], turn: [80, -36, 0], waist: [0, -4, 0], chest: [0, -2, 0], neck: [0, 14, 0], head: [18, 10, 0], aL: [.70, -34, 60, 60], aR: [.86, -40, 150, 40], kR: [.985, 30, 14, -12, 4] }, 'whip'],
      [FACE, { root: [.015, -.022, 0], turn: [80, -35, 0], head: [18, 8, 0], kR: [.985, 30, 14, -12, 4] }, 'io'],
      [FACE + 9, { root: [-.01, -.04, 0], turn: [72, -14, 0], waist: [0, 0, 0], neck: [0, 6, 0], head: [20, 2, 0], kR: [.56, 0, 14, 10, 70], aL: [.62, -20, 40, 70], aR: [.62, -30, 100, 70] }, 'io'],
      [STAND, { from: 'stance', go: [0, 0, 0], root: [-.02, -.11, 0], turn: [52, 8, 0], head: [2, 4, 0] }, 'io'], [142, { from: 'stance' }, 'io'], [160, { from: 'stance' }, 'io'],
    ] },
    pace: [[0, .95], [CATCH - 14, .80], [CATCH - 8, .34], [CATCH + 3, .30], [CATCH + 10, .85], [SHOW, 1], [KICK - 5, .9], [KICK - 1, .34], [KICK + 5, .22], [FACE, .55], [FACE + 8, 1], [160, 1]],
    holds: [[CATCH + .5, .06], [KICK + .4, .05]],
    grade: [[0, { con: 1.06, vig: .38 }], [SHOW, { con: 1.06, vig: .34 }], [150, {}]],
    start: (q) => { q.feel('a', 'neutral'); hide(q) }, stop: (q) => { knife.visible = false; show(q); q.feel('a', 'neutral') },
    cues: [
      [2, (q) => q.cue('swell', 0, { time: .7, db: -8 })], [CATCH - 12, (q) => q.cue('whip', 0, { db: -4 })], [CATCH, (q) => { q.cue('draw', 0); q.feel('a', 'effort', .35); q.sparks(add(C, [0, .05, .02]), [.3, .9, .4], .35, .2) }],
      [KICK - 6, (q) => q.cue('whip', 0)], [KICK, (q) => { q.cue('boom', 0, { db: -7 }); q.feel('a', 'effort', .8); q.kick(.5); q.world.stage.crowd?.('cheer', .8) }], [FACE + 4, (q) => { q.cue('whip', 0, { db: -5 }); q.feel('a', 'grin', .35) }],
      [STAND, (q) => { q.cue('stomp', 0, { db: -4 }); q.dust([-.2, 0, .1], .35) }],
    ],
    each: hide,
    fix: (q, t) => {
      const { A } = q, up = smooth(CATCH - 14, CATCH - 3, t) * smooth(SHOW, SHOW - 6, t)
      if (up > 0) A.hand('L', C, { k: up, dir: [.50, .24, .80], palm: [-.85, 0, .53], pole: [.3, -1, -.2], lean: 6 })
      if (t < CATCH) flying(A, 'L', knife, add(C, [0, FALL / 2 * (CATCH - t) ** 2, 0]), (CATCH - t) * .40); else if (t < SHOW) inHand(A, 'L', knife); else knife.visible = false
      if (t > KICK - 9 && t < FACE + 7) { A.foot('R', SOLE, { k: smooth(KICK - 7, KICK, t) * (1 - smooth(FACE, FACE + 7, t)), off: [.03, -.09, 0] }); A.look([1.3, 1.5, .5], .8 * smooth(KICK - 8, KICK, t) * (1 - smooth(FACE + 4, FACE + 16, t)), 50) }
    },
    shots: [
      // the camera falls with the blade, out of the roof down to the one who waits below, and both stop before her face
      [0, (k) => { const { t } = k, h = k.s.p('a', 'head', [.05, .06, .02]), n = Math.max(0, CATCH - t), up = smooth(CATCH - 2, 10, t), w = smooth(CATCH - 20, CATCH + 1, t), b = [C[0], C[1] + .07 + FALL / 2 * n * n, C[2]], slow = smooth(CATCH, SHOW, t); return { ...cam(mix3(add(b, [.40, .36 * up, .44]), [.76 - .05 * slow, 1.50, .84 - .06 * slow], w), mix3(add(b, [-.05, -.42 * up, -.05]), add(h, [.05, -.04, .06]), w), lerp(50, 27, w), lerp(14, -2, w)), focus: b, open: 4 } }],
      // the sole stops before the lens. Then the focus runs along the leg to her eyes
      [SHOW, (k) => { const { t } = k, h = k.s.p('a', 'head', [.05, .06, .02]), w = smooth(KICK + 5, FACE + 4, t), hit = Math.exp(-Math.max(0, t - KICK) * .16) * smooth(KICK - 1, KICK + 1, t); return { ...cam(add([.99, 1.40, .45], [.05 * hit, .012 * hit, .01 * hit]), mix3([.06, 1.33, .02], add(h, [.1, -.04, -.06]), .5 * w), lerp(48, 42, w), 3 * hit), focus: mix3(SOLE, h, w), open: 5 } }],
      [FACE + 12, ({ u }) => go(cam([1.55, .62, 2.55], [.04, .98, 0], 40, 2), cam([1.10, .98, 3.05], [.18, 1.02, 0], 37, 0), 1 - (1 - u) ** 2.4)],
    ],
  }
}

/* MAKO. Boots first, straight at the lens. Then steel on steel in front of his face */
const STEPS = 50, STOP = 57, FISTS = 86, ROAR = 112
export function enter_mako(s) {
  const f = [.56, 0, .83], right = [-.83, 0, .56]; s.first = first(s)
  const heavy = (p, foot) => { const o = foot === 'R' ? 1 : -1, w = Math.cos(p * Math.PI); return { root: [0, -.07 - .035 * Math.cos(p * Math.PI * 2), 0], turn: [6 - 9 * o * w, 6, -3 * o * Math.sin(p * Math.PI)], waist: [3 * o * w, 2, 0], chest: [12 * o * w, 6, 0], neck: [0, 2, 0], head: [-4 * o * w, 6, 0], aR: [.90, -72 + 14 * o * w, 58, 40], hR: ['fist', 40, 0, 0], aL: [.90, -72 - 14 * o * w, 58, 40], hL: ['fist', 40, 0, 0] } }
  const meet = (q) => add(q.p('a', 'chest'), [.42 * f[0], .15, .42 * f[2]])
  return {
    len: 160, stay: true, enter: 0, leave: .7, melt: 0,
    a: { loose: 1.6, breath: 1, jolts: [[FISTS, { cp: -9, hp: 8 }, 5, 8]], keys: [
      ...walk({ from: 0, to: STEPS, steps: 2, path: (k) => [lerp(-1.22, 0, k), 0], wide: .13, lift: .13, toe: 14, roll: 16, mid: true, pose: heavy }),
      [STOP, { from: 'stance', go: [0, 0, 0], root: [-.03, -.05, 0], turn: [56, -4, 0], waist: [0, -4, 0], chest: [0, -8, 0], neck: [0, 0, 0], head: [42, 8, 0], aL: [.80, -16, 10, 70], hL: ['fist', 40, 0, 0], aR: [.80, -16, 104, 70], hR: ['fist', 40, 0, 0], pL: [.24, -.15, 34, 0, 0, 12], pR: [-.24, .15, 76, 0, 0, 14] }, 'cut'],
      [FISTS - 8, { root: [-.05, -.04, 0], turn: [56, -8, 0], chest: [0, -14, 0], head: [42, 4, 0] }, 'io'], [FISTS, { root: [.02, -.075, 0], turn: [56, 6, 0], waist: [0, 6, 0], chest: [0, 12, 0], head: [42, 12, 0] }, 'whip'],
      [102, { root: [.01, -.06, 0], turn: [56, 2, 0], waist: [0, 2, 0], chest: [0, 4, 0], neck: [0, -2, 0], head: [42, 0, 0] }, 'io'], [ROAR - 1, { head: [40, -4, 0] }, 'io'],
      // the arms go down and out, the whole hall hears him
      [ROAR + 8, { root: [-.02, -.10, 0], turn: [50, -10, 0], waist: [0, -8, 0], chest: [0, -16, 0], neck: [0, -10, 0], head: [30, -18, 0], aL: [.92, -44, -20, 60], hL: ['fist', 60, 0, 0], aR: [.92, -44, 122, 60], hR: ['fist', 60, 0, 0] }, 'whip'], [132, { chest: [0, -18, 0], head: [30, -20, 3] }, 'io'],
      [148, { from: 'stance' }, 'io'], [160, { from: 'stance' }, 'io'],
    ] },
    pace: [[0, 1], [STEPS, 1], [FISTS - 6, 1], [FISTS - 1, .55], [FISTS + 1, .22], [FISTS + 7, .40], [FISTS + 14, .95], [160, 1]],
    holds: [[FISTS + .4, .07]],
    grade: [[0, { con: 1.06, vig: .38 }], [ROAR, { con: 1.06, vig: .34 }], [150, {}]],
    start: (q) => { q.feel('a', 'effort', .4); hide(q) }, stop: (q) => { show(q); q.feel('a', 'neutral') },
    cues: [
      [3, (q) => q.cue('chain', -1, { db: -6 })], ...[STEPS * .46, STEPS * .96].map((n, i) => [n, (q) => { q.cue('stomp', 0, { db: 2 * i }); q.dust([-.55 + i * .62, 0, i ? -.13 : .13], .7); q.kick(.35 + .2 * i) }]),
      [FISTS - 10, (q) => q.cue('whip', 0, { db: -3 })], [FISTS, (q) => { const p = meet(q); q.cue('bell', 0, { db: -4 }); q.cue('chain', 0); q.cue('sparks', 0, { db: -3 }); clang(q, add(p, [-.75 * f[0], .02, -.75 * f[2]])); q.sparks(p, [.35, .6, .8], 2.2, .12); q.feel('a', 'rage', 1); q.kick(.7) }],
      [ROAR + 4, (q) => { q.cue('boom', 0, { db: -6 }); q.feel('a', 'shout', 1); q.kick(.4); q.dust([0, 0, 0], .8); for (const x of [-1.05, .85]) q.world.fx.steam?.(q.w([x, .05, -.95]), [0, 1, .05], { amount: .8, seconds: .45, size: 1.1 }); q.world.stage.crowd?.('cheer', 1) }], [142, (q) => q.feel('a', 'effort', .4)],
    ],
    each: hide,
    fix: (q, t) => {
      if (t < STOP || t > ROAR + 6) return; const { A } = q, p = meet(q), k = smooth(STOP + 2, FISTS - 10, t) * smooth(ROAR + 6, ROAR - 3, t), apart = lerp(.38, .070, clamp((t - FISTS + 5) / 5) ** 2) + .035 * smooth(FISTS + 1, FISTS + 10, t)
      for (const [h, o] of [['R', 1], ['L', -1]]) A.hand(h, add(p, [right[0] * apart * o, -.03 * smooth(FISTS, FISTS + 12, t), right[2] * apart * o]), { k, dir: [-right[0] * o, 0, -right[2] * o], palm: [-f[0], -.5, -f[2]], pole: [right[0] * o, -.35, right[2] * o], lean: 6, off: [0, -.085, 0] })
    },
    shots: [
      // the floor, and boots that shake it
      [0, ({ t, u }) => { const hit = [STEPS * .46, STEPS * .96].reduce((n, x, i) => Math.max(n, (.6 + .6 * i) * Math.exp(-Math.max(0, t - x) * .2) * smooth(x - 1, x, t)), 0); return go(cam([.62, .11 + .012 * hit, .44], [-.70, .34, -.02], 44, 4 + hit), cam([.46, .10 + .016 * hit, .40], [-.26, .20, .02], 46, 2 - 2 * hit), ease(u)) }],
      [STOP, (k) => { const { t } = k, h = k.s.p('a', 'head', [.05, .06, .02]), hit = Math.exp(-Math.max(0, t - FISTS) * .18) * smooth(FISTS - 1, FISTS + 1, t); return { ...go(cam(add(h, [.76, -.34, 1.06]), add(h, [.10, -.20, .16]), 40, -3), cam(add(h, [.58, -.24, .88]), add(h, [.08, -.14, .12]), 38, 1), ease(k.u)), roll: lerp(-3, 1, k.u) + 2.5 * hit, focus: add(h, [.06, -.02, .1]), open: 4 } }],
      // near while he roars, then back until the whole man stands there
      [ROAR, ({ t }) => go(cam([.92, .98, 1.50], [.0, 1.46, 0], 46, -5), cam([1.10, .88, 3.30], [.20, 1.10, 0], 38, 0), smooth(ROAR + 12, 159, t))],
    ],
  }
}

/* SABLE wins. She throws the blade into the roof, turns her back on the one on the floor and walks. It falls into her hand without a look */
const TOSS = 46, TURN = 56, BACK = 128, HERS = 136, NEAR = 168
export function win_sable(s) {
  const knife = s.kit.knife ||= blade(), way = (k) => [.08 * smooth(0, 1, k), 1.10 * k ** 1.1], END = way(1 - .5 / 4), stride = (p, foot) => { const o = foot === 'R' ? 1 : -1, w = Math.cos(p * Math.PI); return { root: [0, -.03 - .020 * Math.cos(p * Math.PI * 2), 0], turn: [-7 * o * w, 1, 0], waist: [4 * o * w, 0, 0], chest: [9 * o * w, -2, 0], neck: [0, 2, 0], head: [-5 * o * w, 2, 0], aR: [.93, -78 + 8 * o * w, 64, 24], hR: ['relax', 30, 0, 0], aL: [.93, -78 - 8 * o * w, 64, 24], hL: ['relax', 30, 0, 0] } }
  // where it falls into her hand, and where she holds it then: beside her face
  const FALLS = [END[0] + .27, 1.13, END[1] + .24], HOLD = [END[0] + .21, 1.40, END[1] + .22]; let from = null
  return {
    len: 210, stay: true, enter: .8, leave: 0, room: [-.9, .9],
    a: { loose: 1.4, breath: 1, jolts: [[HERS, { apL: -8, hp: 1 }, 5, 9]], keys: [
      [0, { from: 'stance' }], [18, { root: [-.02, -.035, 0], turn: [40, 0, 0], waist: [0, 0, 0], chest: [0, 4, 0], neck: [0, 6, 0], head: [6, 22, 0], aL: [.90, -76, 30, 30], hL: ['half', 30, 0, 0], aR: [.92, -80, 70, 24], hR: ['relax', 30, 0, 0], pL: [.16, -.08, 20, 0, 0, 6], pR: [-.16, .09, 62, 0, 0, 8] }, 'io'],
      [30, { hL: ['fist', 40, 0, 0], head: [6, 18, 0] }, 'io'], [40, { root: [-.02, -.075, 0], aL: [.74, -50, 40, 44] }, 'io'], [TOSS, { root: [-.02, -.02, 0], aL: [.86, 34, 40, 30], hL: ['open', 30, 0, 0], head: [14, -6, 0] }, 'whip'], [TURN - 1, { aL: [.90, -10, 50, 30], head: [30, 0, 0] }, 'io'],
      ...walk({ from: TURN, to: BACK, steps: 4, path: way, wide: .055, lift: .055, toe: 5, roll: 22, mid: true, pose: stride }).map((k, i) => (i ? k : [k[0], k[1], 'cut'])),
      [HERS, { root: [0, -.045, 0], turn: [4, 0, 0], waist: [0, 0, 0], chest: [0, 0, 0], neck: [0, 2, 0], head: [-2, 1, 0], aL: [.70, -30, -20, 30], hL: ['half', 30, 0, 0], aR: [.92, -80, 70, 24], hR: ['relax', 30, 0, 0] }, 'io'], [HERS + 2, { hL: ['fist', 30, 0, 0] }, 'whip'],
      [NEAR, { root: [0, -.05, 0], turn: [8, 0, 2], chest: [-4, 0, -1], head: [-8, 5, -5] }, 'io'], [210, { head: [-8, 4, -5] }, 'io'],
    ] },
    pace: [[0, 1], [TOSS - 1, 1], [TOSS + 1, .45], [TOSS + 6, .8], [BACK, .9], [HERS - 6, .42], [HERS + 5, .42], [HERS + 14, .95], [210, 1]],
    grade: [[0, {}], [TURN, { con: 1.09, vig: .42 }], [400, { con: 1.09, vig: .46 }]],
    start: (q) => { q.feel('a', 'effort', .35); knife.visible = false }, stop: () => { knife.visible = false },
    cues: [[24, (q) => q.cue('draw', 0, { db: -4 })], [TOSS - 3, (q) => { q.cue('whip', 0); q.world.stage.crowd?.('cheer', 1) }], [HERS - 8, (q) => q.cue('whip', 0, { db: -6 })], [HERS, (q) => { q.cue('grab', 0, { db: -2 }); q.cue('draw', 0, { db: -6 }) }], [HERS + 8, (q) => { q.feel('a', 'grin', .9); q.world.stage.crowd?.('chant', .8) }]],
    fix: (q, t) => {
      const { A } = q, hip = smooth(8, 20, t) * smooth(34, 27, t), h = q.p('a', 'head'); if (t >= TURN) A.look([h[0] + .22 - aside(q) * .7, h[1] - .16, h[2] + 1.3], .9, 40)
      const got = smooth(BACK - 6, HERS - 1, t), w = smooth(HERS + 6, NEAR, t)
      if (hip > 0) A.hand('L', A.at('thighL', [.02, .05, -.12]), { k: hip }); if (got > 0) A.hand('L', mix3(FALLS, HOLD, w), { k: got, dir: mix3([.30, -.10, .95], [-.25, .35, .90], w), palm: mix3([-.75, .65, 0], [-.95, .1, -.2], w), pole: [.5, -1, -.3], lean: 5 })
      if (t < 24) knife.visible = false; else if (t < TOSS) { inHand(A, 'L', knife); from = A.at('handL', [0, -.07, .02]) }
      else if (t < HERS) { const n = HERS - TOSS, u = (t - TOSS) / n, p = mix3(from || FALLS, FALLS, u); p[1] += FALL / 2 * n * n * u * (1 - u); flying(A, 'L', knife, p, (HERS - t) * .36) } else inHand(A, 'L', knife)
    },
    shots: [
      [0, (k) => { const w = smooth(TOSS - 3, TURN, k.t); return go(cam([1.25, 1.18, 2.50], [.08, 1.12, 0], 36, 0), cam([.98, .92, 1.95], [.08, 1.30 + .22 * w, 0], 38, -3), ease(k.u)) }],
      // she comes, the lens gives way before her face. Then it stands, and the blade is there
      [TURN, (k) => { const { t } = k, h = k.s.p('a', 'head', [.05, .05, 0]), z = follow(k, 'z', [h[0], 0, h[2]], 9), d = aside(k.s), n = Math.abs(d) / RIGHT, w = smooth(BACK - 4, 200, t); return { ...go(cam([z[0] + .24 - d * .8, 1.30, z[2] + 1.95 - .4 * n], [z[0] + .03 * n - d * .8, 1.40, z[2]], 34, 3), cam([z[0] + .20 - d * .66, 1.42, z[2] + 1.62 - .5 * n], [z[0] + .06 - d * .66, 1.45, z[2]], 33, 0), w), focus: h, open: 3 } }],
    ],
  }
}

/* MAKO wins. He wipes his mouth, his fist goes into his palm, and behind him the great hammer falls in the same moment */
const WIPE = 32, LIFT = 76, SLAM = 108, FIST = 138, PRESS = 39          // PRESS: frames from the word to the blow of the hammer
export function win_mako(s) {
  const real = s.world.stage.props?.hammer, ham = Array.isArray(real?.at) ? real : null, at = [((ham ? ham.at[0] : 3.15) - s.x) * s.face, ham ? ham.at[2] : -7.5], l = Math.hypot(...at), way = [at[0] / l, at[1] / l], turn = Math.atan2(-way[1], -way[0]) * 57.3
  // the lens, he and the hammer nearly in one line: he stands right in the picture, the hammer left of him
  const eye = (back, up, side) => [-way[0] * back - way[1] * side * -s.face, up, -way[1] * back + way[0] * side * -s.face], aim = (up, d) => [way[1] * d * s.face, up, -way[0] * d * s.face]
  const f = [-way[0], 0, -way[1]], right = [-f[2], 0, f[0]], front = (q) => add(q.p('a', 'chest'), [f[0] * .39, .07, f[2] * .39]), die = [at[0], (ham ? ham.at[1] : .5) + .25, at[1] + 1.0]; let gone = null, asked = false
  return {
    len: 210, stay: true, enter: .8, leave: 0,
    a: { loose: 1.6, breath: 1.7, jolts: [[SLAM, { cp: 7, hp: 7 }, 5, 7]], keys: [
      [0, { from: 'stance' }], [20, { root: [-.02, -.07, 0], turn: [60, 2, 0], waist: [0, 0, 0], chest: [0, 6, 0], neck: [0, 6, 0], head: [30, 14, 0], aL: [.70, 0, 20, 60], hL: ['fist', 30, 0, 0], aR: [.90, -76, 74, 34], hR: ['fist', 30, 0, 0], pL: [.24, -.14, 30, 0, 0, 10], pR: [-.24, .14, 74, 0, 0, 12] }, 'io'], [WIPE, { head: [40, 8, -5] }, 'io'], [WIPE + 14, { head: [34, 10, 5], aL: [.86, -50, 0, 50] }, 'io'],
      [TURN, { from: 'stance', go: [0, 0, turn], root: [0, -.06, 0], turn: [0, 0, 0], waist: [0, 0, 0], chest: [0, 0, 0], neck: [0, 4, 0], head: [0, 8, 0], aL: [.90, -76, 36, 34], hL: ['half', 30, 0, 0], aR: [.90, -76, 36, 34], hR: ['fist', 30, 0, 0], pL: [.06, -.24, -16, 0, 0, 10], pR: [-.04, .24, 18, 0, 0, 12] }, 'cut'],
      [LIFT, { root: [-.01, -.05, 0], hL: ['open', 0, 0, 0], head: [0, 4, 0], aR: [.84, -20, 60, 60] }, 'io'], [SLAM - 10, { root: [-.03, -.04, 0], turn: [-12, -4, 0], waist: [-8, -2, 0], chest: [-16, -6, 0], head: [16, 2, 0], aR: [.80, -6, 74, 80] }, 'io'],
      [SLAM, { root: [.03, -.10, 0], turn: [6, 6, 0], waist: [5, 5, 0], chest: [10, 9, 0], neck: [0, 0, 0], head: [-10, 8, 0], aR: [.60, -10, 40, 60] }, 'whip'], [SLAM + 14, { root: [.02, -.08, 0], head: [-4, 2, 0] }, 'io'],
      // up with it. Then he stands there and breathes
      [FIST, { root: [-.01, -.03, 0], turn: [0, -2, 0], waist: [0, -4, 0], chest: [-6, -10, 0], neck: [0, -8, 0], head: [0, -12, 0], aR: [.955, 80, 16, 40], hR: ['fist', 0, 0, 0], aL: [.90, -66, 50, 50], hL: ['fist', 40, 0, 0] }, 'whip'], [166, { chest: [-6, -8, 0], head: [2, -8, 0] }, 'io'],
      [194, { root: [0, -.06, 0], turn: [0, 4, 0], waist: [0, 2, 0], chest: [0, 6, 0], neck: [0, 4, 0], head: [4, 4, 3], aR: [.88, -66, 50, 50], hR: ['fist', 40, 0, 0], aL: [.88, -66, 50, 50] }, 'io'], [210, {}, 'io'],
    ] },
    pace: [[0, 1], [SLAM - 4, 1], [SLAM - 1, .55], [SLAM + 1, .20], [SLAM + 9, .40], [SLAM + 17, .95], [210, 1]],
    holds: [[SLAM + 1.2, .08]],
    grade: [[0, {}], [TURN, { con: 1.05, vig: .34 }], [400, { con: 1.05, vig: .36 }]],
    start: (q) => { ham?.lift?.(); q.feel('a', 'effort', .4) }, stop: () => { gone?.(); gone = null },
    cues: [
      [TURN, (q) => { const x = ham ? ham.at[0] : 3.15; gone = clearing(q.world, [Math.min(q.x, x) - 1.8, Math.max(q.x, x) + 1.8], [-7.2, -4]); q.feel('a', 'neutral', 1); q.cue('rise', 0, { db: -4 }) }], [SLAM - 8, (q) => q.cue('whip', 0)],
      [SLAM, (q) => { q.cue('press', at[0]); q.cue('boom', 0); q.kick(1); q.feel('a', 'rage', 1); q.dust([0, 0, 0], .8); clang(q, die, 'crush'); clang(q, add(die, [0, .5, 0]), 'heavy'); q.world.stage.crowd?.('cheer', 1) }],
      [FIST - 8, (q) => q.cue('whip', 0, { db: -4 })], [FIST, (q) => { q.feel('a', 'shout', 1); q.world.stage.crowd?.('chant', 1) }], [176, (q) => q.feel('a', 'grin', .6)],
    ],
    each: (q, t) => { if (ham && !asked && t >= SLAM - PRESS) { asked = true; ham.drop() } },
    fix: (q, t) => {
      const { A } = q, w = smooth(8, WIPE - 8, t) * smooth(WIPE + 14, WIPE + 5, t)
      // the back of the hand goes across the mouth
      if (w > 0 && t < TURN) { const n = smooth(WIPE - 9, WIPE + 6, t); A.hand('L', q.p('a', 'head', [.125, -.035, lerp(.05, -.10, n)]), { k: w, off: [0, -.02, -.035], dir: [-.80, .10, .45], palm: [.50, -.25, .85], pole: [.2, -.5, -1], lean: 8 }) }
      const palm = smooth(TURN + 4, LIFT, t) * smooth(SLAM + 20, SLAM + 10, t); if (palm > 0) A.hand('L', add(front(q), [-right[0] * .03, 0, -right[2] * .03]), { k: palm, dir: [f[0] * .45, .9, f[2] * .45], palm: right, pole: [-right[0], -.5, -right[2]], lean: 6 })
      const hit = smooth(SLAM - 5, SLAM, t) * smooth(SLAM + 20, SLAM + 10, t); if (hit > 0) A.hand('R', add(front(q), [right[0] * .035, 0, right[2] * .035]), { k: hit, dir: [-right[0], 0, -right[2]], palm: [-f[0], -.4, -f[2]], pole: [right[0], -.1, right[2]], off: [0, -.085, 0], lean: 6 })
    },
    shots: [
      [0, ({ u }) => go(cam([1.40, 1.40, 2.70], [.06, 1.30, 0], 36, 0), cam([1.00, 1.56, 1.65], [.08, 1.64, 0], 33, -2), ease(u))],
      [TURN, (k) => { const d = aside(k.s) * k.s.face, w = smooth(FIST - 8, FIST + 14, k.t); return go(go(cam(eye(2.05, .98, .55), aim(1.44, d), 46, -3), cam(eye(1.75, 1.06, .50), aim(1.44, d), 45, 1), ease((k.t - TURN) / (SLAM - TURN))), go(cam(eye(2.60, .60, .60), aim(1.58, d * 1.1), 47, 0), cam(eye(1.55, 1.36, .42), aim(1.64, d * .82), 40, 0), smooth(FIST + 30, 208, k.t)), w) }],
    ],
  }
}
