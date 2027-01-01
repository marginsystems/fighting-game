// @ts-nocheck
import { cam, go, ease, follow } from './shots.ts'
import { add, sub, rot, len, qmul, qz, lerp, mix3, smooth, clamp } from '../math.ts'
import { blade, inHand } from './props.ts'
import { walk } from './track.ts'
import { clearing } from './machines.ts'

const FALL = 9.8 / 3600
const RIGHT = 0.38,
  aside = (s) => RIGHT * s.face * clamp((s.world.director.cam.aspect - 0.8) / 0.8)
const clang = (q, p, kind = 'solid') => {
  const [x, y, z] = q.w(p)
  for (const dir of [1, -1])
    q.world.fx.hit?.({ x, y, z, dir, kind, power: 1, what: 'steel', level: 'high', scene: q.id })
}
function flying(A, side, thing, palm, turn) {
  inHand(A, side, thing)
  const i = A.ix.get('hand' + side),
    q = A.rig.q[i],
    size = len(A.rig.bones[A.ix.get('middle1' + side)].at),
    own = add(A.rig.p[i], rot(q, [0, -size * 0.82, (side === 'R' ? -1 : 1) * 0.024])),
    d = sub(A.own(palm), own)
  thing.position.x += d[0]
  thing.position.y += d[1]
  thing.position.z += d[2]
  thing.quaternion.set(...qmul(qz(turn), thing.quaternion.toArray()))
}
const first = (s) => s.m?.phase === 'off' && s.side === 0,
  hide = (q) => {
    if (q.first) q.body('b').group.visible = false
  },
  show = (q) => {
    q.body('b').group.visible = true
  }

const CATCH = 46,
  SHOW = 66,
  KICK = 88,
  FACE = 100,
  STAND = 122
export function enter_sable(s) {
  const knife = (s.kit.knife ||= blade()),
    C = [0.2, 1.49, 0.27],
    SOLE = [0.63, 1.35, 0.22]
  s.first = first(s)
  return {
    len: 160,
    stay: true,
    enter: 0,
    leave: 0.7,
    melt: 0,
    a: {
      loose: 1.4,
      breath: 1,
      jolts: [[CATCH, { apL: -10, hp: 2 }, 5, 9]],
      keys: [
        [
          0,
          {
            root: [-0.02, -0.035, 0],
            turn: [60, 1, 0],
            waist: [0, 0, 0],
            chest: [0, 5, 0],
            neck: [0, 8, 0],
            head: [54, 24, 2],
            aL: [0.92, -78, 14, 26],
            hL: ['relax', 30, 0, 0],
            aR: [0.92, -82, 78, 22],
            hR: ['relax', 30, 0, 0],
            pL: [0.14, -0.08, 40, 0, 0, 4],
            pR: [-0.13, 0.08, 84, 0, 0, 8],
          },
        ],
        [30, { head: [52, 20, 2], neck: [0, 6, 0], aL: [0.8, -60, 30, 40], hL: ['open', 30, 0, 0] }, 'io'],
        [
          CATCH - 2,
          { root: [-0.015, -0.045, 0], aL: [0.6, 6, 40, 40], hL: ['half', 30, 0, 0], head: [52, 14, 0] },
          'in',
        ],
        [CATCH + 1, { hL: ['fist', 30, 0, 0] }, 'whip'],
        [CATCH + 9, { neck: [0, 0, 0], head: [48, 0, 0] }, 'io'],
        [SHOW - 1, { root: [-0.01, -0.04, 0], head: [46, -1, -2] }, 'io'],
        [
          SHOW,
          {
            from: 'stance',
            go: [-0.04, 0, 0],
            head: [16, 2, 0],
            pL: [0.1, -0.05, 50, 0, 0, 10],
            pR: [-0.24, 0.1, 58, 0, 6, 14],
          },
          'cut',
        ],
        [
          77,
          {
            root: [-0.02, -0.05, 0],
            turn: [70, -10, 0],
            waist: [0, 0, 0],
            chest: [0, 4, 0],
            head: [16, 4, 0],
            aL: [0.66, -20, 50, 70],
            hL: ['fist', 40, 0, 0],
            aR: [0.6, -30, 110, 70],
            hR: ['fist', 40, 0, 0],
            kR: [0.55, -10, 12, 0, 60],
            pL: [0.1, -0.05, 70, 0, 4, 10],
          },
          'in',
        ],
        [
          KICK,
          {
            root: [0.02, -0.02, 0],
            turn: [80, -36, 0],
            waist: [0, -4, 0],
            chest: [0, -2, 0],
            neck: [0, 14, 0],
            head: [18, 10, 0],
            aL: [0.7, -34, 60, 60],
            aR: [0.86, -40, 150, 40],
            kR: [0.985, 30, 14, -12, 4],
          },
          'whip',
        ],
        [FACE, { root: [0.015, -0.022, 0], turn: [80, -35, 0], head: [18, 8, 0], kR: [0.985, 30, 14, -12, 4] }, 'io'],
        [
          FACE + 9,
          {
            root: [-0.01, -0.04, 0],
            turn: [72, -14, 0],
            waist: [0, 0, 0],
            neck: [0, 6, 0],
            head: [20, 2, 0],
            kR: [0.56, 0, 14, 10, 70],
            aL: [0.62, -20, 40, 70],
            aR: [0.62, -30, 100, 70],
          },
          'io',
        ],
        [STAND, { from: 'stance', go: [0, 0, 0], root: [-0.02, -0.11, 0], turn: [52, 8, 0], head: [2, 4, 0] }, 'io'],
        [142, { from: 'stance' }, 'io'],
        [160, { from: 'stance' }, 'io'],
      ],
    },
    pace: [
      [0, 0.95],
      [CATCH - 14, 0.8],
      [CATCH - 8, 0.34],
      [CATCH + 3, 0.3],
      [CATCH + 10, 0.85],
      [SHOW, 1],
      [KICK - 5, 0.9],
      [KICK - 1, 0.34],
      [KICK + 5, 0.22],
      [FACE, 0.55],
      [FACE + 8, 1],
      [160, 1],
    ],
    holds: [
      [CATCH + 0.5, 0.06],
      [KICK + 0.4, 0.05],
    ],
    grade: [
      [0, { con: 1.06, vig: 0.38 }],
      [SHOW, { con: 1.06, vig: 0.34 }],
      [150, {}],
    ],
    start: (q) => {
      q.feel('a', 'neutral')
      hide(q)
    },
    stop: (q) => {
      knife.visible = false
      show(q)
      q.feel('a', 'neutral')
    },
    cues: [
      [2, (q) => q.cue('swell', 0, { time: 0.7, db: -8 })],
      [CATCH - 12, (q) => q.cue('whip', 0, { db: -4 })],
      [
        CATCH,
        (q) => {
          q.cue('draw', 0)
          q.feel('a', 'effort', 0.35)
          q.sparks(add(C, [0, 0.05, 0.02]), [0.3, 0.9, 0.4], 0.35, 0.2)
        },
      ],
      [KICK - 6, (q) => q.cue('whip', 0)],
      [
        KICK,
        (q) => {
          q.cue('boom', 0, { db: -7 })
          q.feel('a', 'effort', 0.8)
          q.kick(0.5)
          q.world.stage.crowd?.('cheer', 0.8)
        },
      ],
      [
        FACE + 4,
        (q) => {
          q.cue('whip', 0, { db: -5 })
          q.feel('a', 'grin', 0.35)
        },
      ],
      [
        STAND,
        (q) => {
          q.cue('stomp', 0, { db: -4 })
          q.dust([-0.2, 0, 0.1], 0.35)
        },
      ],
    ],
    each: hide,
    fix: (q, t) => {
      const { A } = q,
        up = smooth(CATCH - 14, CATCH - 3, t) * smooth(SHOW, SHOW - 6, t)
      if (up > 0)
        A.hand('L', C, { k: up, dir: [0.5, 0.24, 0.8], palm: [-0.85, 0, 0.53], pole: [0.3, -1, -0.2], lean: 6 })
      if (t < CATCH) flying(A, 'L', knife, add(C, [0, (FALL / 2) * (CATCH - t) ** 2, 0]), (CATCH - t) * 0.4)
      else if (t < SHOW) inHand(A, 'L', knife)
      else knife.visible = false
      if (t > KICK - 9 && t < FACE + 7) {
        A.foot('R', SOLE, { k: smooth(KICK - 7, KICK, t) * (1 - smooth(FACE, FACE + 7, t)), off: [0.03, -0.09, 0] })
        A.look([1.3, 1.5, 0.5], 0.8 * smooth(KICK - 8, KICK, t) * (1 - smooth(FACE + 4, FACE + 16, t)), 50)
      }
    },
    shots: [
      [
        0,
        (k) => {
          const { t } = k,
            h = k.s.p('a', 'head', [0.05, 0.06, 0.02]),
            n = Math.max(0, CATCH - t),
            up = smooth(CATCH - 2, 10, t),
            w = smooth(CATCH - 20, CATCH + 1, t),
            b = [C[0], C[1] + 0.07 + (FALL / 2) * n * n, C[2]],
            slow = smooth(CATCH, SHOW, t)
          return {
            ...cam(
              mix3(add(b, [0.4, 0.36 * up, 0.44]), [0.76 - 0.05 * slow, 1.5, 0.84 - 0.06 * slow], w),
              mix3(add(b, [-0.05, -0.42 * up, -0.05]), add(h, [0.05, -0.04, 0.06]), w),
              lerp(50, 27, w),
              lerp(14, -2, w),
            ),
            focus: b,
            open: 4,
          }
        },
      ],
      [
        SHOW,
        (k) => {
          const { t } = k,
            h = k.s.p('a', 'head', [0.05, 0.06, 0.02]),
            w = smooth(KICK + 5, FACE + 4, t),
            hit = Math.exp(-Math.max(0, t - KICK) * 0.16) * smooth(KICK - 1, KICK + 1, t)
          return {
            ...cam(
              add([0.99, 1.4, 0.45], [0.05 * hit, 0.012 * hit, 0.01 * hit]),
              mix3([0.06, 1.33, 0.02], add(h, [0.1, -0.04, -0.06]), 0.5 * w),
              lerp(48, 42, w),
              3 * hit,
            ),
            focus: mix3(SOLE, h, w),
            open: 5,
          }
        },
      ],
      [
        FACE + 12,
        ({ u }) =>
          go(
            cam([1.55, 0.62, 2.55], [0.04, 0.98, 0], 40, 2),
            cam([1.1, 0.98, 3.05], [0.18, 1.02, 0], 37, 0),
            1 - (1 - u) ** 2.4,
          ),
      ],
    ],
  }
}

const STEPS = 50,
  STOP = 57,
  FISTS = 86,
  ROAR = 112
export function enter_mako(s) {
  const f = [0.56, 0, 0.83],
    right = [-0.83, 0, 0.56]
  s.first = first(s)
  const heavy = (p, foot) => {
    const o = foot === 'R' ? 1 : -1,
      w = Math.cos(p * Math.PI)
    return {
      root: [0, -0.07 - 0.035 * Math.cos(p * Math.PI * 2), 0],
      turn: [6 - 9 * o * w, 6, -3 * o * Math.sin(p * Math.PI)],
      waist: [3 * o * w, 2, 0],
      chest: [12 * o * w, 6, 0],
      neck: [0, 2, 0],
      head: [-4 * o * w, 6, 0],
      aR: [0.9, -72 + 14 * o * w, 58, 40],
      hR: ['fist', 40, 0, 0],
      aL: [0.9, -72 - 14 * o * w, 58, 40],
      hL: ['fist', 40, 0, 0],
    }
  }
  const meet = (q) => add(q.p('a', 'chest'), [0.42 * f[0], 0.15, 0.42 * f[2]])
  return {
    len: 160,
    stay: true,
    enter: 0,
    leave: 0.7,
    melt: 0,
    a: {
      loose: 1.6,
      breath: 1,
      jolts: [[FISTS, { cp: -9, hp: 8 }, 5, 8]],
      keys: [
        ...walk({
          from: 0,
          to: STEPS,
          steps: 2,
          path: (k) => [lerp(-1.22, 0, k), 0],
          wide: 0.13,
          lift: 0.13,
          toe: 14,
          roll: 16,
          mid: true,
          pose: heavy,
        }),
        [
          STOP,
          {
            from: 'stance',
            go: [0, 0, 0],
            root: [-0.03, -0.05, 0],
            turn: [56, -4, 0],
            waist: [0, -4, 0],
            chest: [0, -8, 0],
            neck: [0, 0, 0],
            head: [42, 8, 0],
            aL: [0.8, -16, 10, 70],
            hL: ['fist', 40, 0, 0],
            aR: [0.8, -16, 104, 70],
            hR: ['fist', 40, 0, 0],
            pL: [0.24, -0.15, 34, 0, 0, 12],
            pR: [-0.24, 0.15, 76, 0, 0, 14],
          },
          'cut',
        ],
        [FISTS - 8, { root: [-0.05, -0.04, 0], turn: [56, -8, 0], chest: [0, -14, 0], head: [42, 4, 0] }, 'io'],
        [
          FISTS,
          { root: [0.02, -0.075, 0], turn: [56, 6, 0], waist: [0, 6, 0], chest: [0, 12, 0], head: [42, 12, 0] },
          'whip',
        ],
        [
          102,
          {
            root: [0.01, -0.06, 0],
            turn: [56, 2, 0],
            waist: [0, 2, 0],
            chest: [0, 4, 0],
            neck: [0, -2, 0],
            head: [42, 0, 0],
          },
          'io',
        ],
        [ROAR - 1, { head: [40, -4, 0] }, 'io'],
        [
          ROAR + 8,
          {
            root: [-0.02, -0.1, 0],
            turn: [50, -10, 0],
            waist: [0, -8, 0],
            chest: [0, -16, 0],
            neck: [0, -10, 0],
            head: [30, -18, 0],
            aL: [0.92, -44, -20, 60],
            hL: ['fist', 60, 0, 0],
            aR: [0.92, -44, 122, 60],
            hR: ['fist', 60, 0, 0],
          },
          'whip',
        ],
        [132, { chest: [0, -18, 0], head: [30, -20, 3] }, 'io'],
        [148, { from: 'stance' }, 'io'],
        [160, { from: 'stance' }, 'io'],
      ],
    },
    pace: [
      [0, 1],
      [STEPS, 1],
      [FISTS - 6, 1],
      [FISTS - 1, 0.55],
      [FISTS + 1, 0.22],
      [FISTS + 7, 0.4],
      [FISTS + 14, 0.95],
      [160, 1],
    ],
    holds: [[FISTS + 0.4, 0.07]],
    grade: [
      [0, { con: 1.06, vig: 0.38 }],
      [ROAR, { con: 1.06, vig: 0.34 }],
      [150, {}],
    ],
    start: (q) => {
      q.feel('a', 'effort', 0.4)
      hide(q)
    },
    stop: (q) => {
      show(q)
      q.feel('a', 'neutral')
    },
    cues: [
      [3, (q) => q.cue('chain', -1, { db: -6 })],
      ...[STEPS * 0.46, STEPS * 0.96].map((n, i) => [
        n,
        (q) => {
          q.cue('stomp', 0, { db: 2 * i })
          q.dust([-0.55 + i * 0.62, 0, i ? -0.13 : 0.13], 0.7)
          q.kick(0.35 + 0.2 * i)
        },
      ]),
      [FISTS - 10, (q) => q.cue('whip', 0, { db: -3 })],
      [
        FISTS,
        (q) => {
          const p = meet(q)
          q.cue('bell', 0, { db: -4 })
          q.cue('chain', 0)
          q.cue('sparks', 0, { db: -3 })
          clang(q, add(p, [-0.75 * f[0], 0.02, -0.75 * f[2]]))
          q.sparks(p, [0.35, 0.6, 0.8], 2.2, 0.12)
          q.feel('a', 'rage', 1)
          q.kick(0.7)
        },
      ],
      [
        ROAR + 4,
        (q) => {
          q.cue('boom', 0, { db: -6 })
          q.feel('a', 'shout', 1)
          q.kick(0.4)
          q.dust([0, 0, 0], 0.8)
          for (const x of [-1.05, 0.85])
            q.world.fx.steam?.(q.w([x, 0.05, -0.95]), [0, 1, 0.05], { amount: 0.8, seconds: 0.45, size: 1.1 })
          q.world.stage.crowd?.('cheer', 1)
        },
      ],
      [142, (q) => q.feel('a', 'effort', 0.4)],
    ],
    each: hide,
    fix: (q, t) => {
      if (t < STOP || t > ROAR + 6) return
      const { A } = q,
        p = meet(q),
        k = smooth(STOP + 2, FISTS - 10, t) * smooth(ROAR + 6, ROAR - 3, t),
        apart = lerp(0.38, 0.07, clamp((t - FISTS + 5) / 5) ** 2) + 0.035 * smooth(FISTS + 1, FISTS + 10, t)
      for (const [h, o] of [
        ['R', 1],
        ['L', -1],
      ])
        A.hand(h, add(p, [right[0] * apart * o, -0.03 * smooth(FISTS, FISTS + 12, t), right[2] * apart * o]), {
          k,
          dir: [-right[0] * o, 0, -right[2] * o],
          palm: [-f[0], -0.5, -f[2]],
          pole: [right[0] * o, -0.35, right[2] * o],
          lean: 6,
          off: [0, -0.085, 0],
        })
    },
    shots: [
      [
        0,
        ({ t, u }) => {
          const hit = [STEPS * 0.46, STEPS * 0.96].reduce(
            (n, x, i) => Math.max(n, (0.6 + 0.6 * i) * Math.exp(-Math.max(0, t - x) * 0.2) * smooth(x - 1, x, t)),
            0,
          )
          return go(
            cam([0.62, 0.11 + 0.012 * hit, 0.44], [-0.7, 0.34, -0.02], 44, 4 + hit),
            cam([0.46, 0.1 + 0.016 * hit, 0.4], [-0.26, 0.2, 0.02], 46, 2 - 2 * hit),
            ease(u),
          )
        },
      ],
      [
        STOP,
        (k) => {
          const { t } = k,
            h = k.s.p('a', 'head', [0.05, 0.06, 0.02]),
            hit = Math.exp(-Math.max(0, t - FISTS) * 0.18) * smooth(FISTS - 1, FISTS + 1, t)
          return {
            ...go(
              cam(add(h, [0.76, -0.34, 1.06]), add(h, [0.1, -0.2, 0.16]), 40, -3),
              cam(add(h, [0.58, -0.24, 0.88]), add(h, [0.08, -0.14, 0.12]), 38, 1),
              ease(k.u),
            ),
            roll: lerp(-3, 1, k.u) + 2.5 * hit,
            focus: add(h, [0.06, -0.02, 0.1]),
            open: 4,
          }
        },
      ],
      [
        ROAR,
        ({ t }) =>
          go(
            cam([0.92, 0.98, 1.5], [0.0, 1.46, 0], 46, -5),
            cam([1.1, 0.88, 3.3], [0.2, 1.1, 0], 38, 0),
            smooth(ROAR + 12, 159, t),
          ),
      ],
    ],
  }
}

const TOSS = 46,
  TURN = 56,
  BACK = 128,
  HERS = 136,
  NEAR = 168
export function win_sable(s) {
  const knife = (s.kit.knife ||= blade()),
    way = (k) => [0.08 * smooth(0, 1, k), 1.1 * k ** 1.1],
    END = way(1 - 0.5 / 4),
    stride = (p, foot) => {
      const o = foot === 'R' ? 1 : -1,
        w = Math.cos(p * Math.PI)
      return {
        root: [0, -0.03 - 0.02 * Math.cos(p * Math.PI * 2), 0],
        turn: [-7 * o * w, 1, 0],
        waist: [4 * o * w, 0, 0],
        chest: [9 * o * w, -2, 0],
        neck: [0, 2, 0],
        head: [-5 * o * w, 2, 0],
        aR: [0.93, -78 + 8 * o * w, 64, 24],
        hR: ['relax', 30, 0, 0],
        aL: [0.93, -78 - 8 * o * w, 64, 24],
        hL: ['relax', 30, 0, 0],
      }
    }
  const FALLS = [END[0] + 0.27, 1.13, END[1] + 0.24],
    HOLD = [END[0] + 0.21, 1.4, END[1] + 0.22]
  let from = null
  return {
    len: 210,
    stay: true,
    enter: 0.8,
    leave: 0,
    room: [-0.9, 0.9],
    a: {
      loose: 1.4,
      breath: 1,
      jolts: [[HERS, { apL: -8, hp: 1 }, 5, 9]],
      keys: [
        [0, { from: 'stance' }],
        [
          18,
          {
            root: [-0.02, -0.035, 0],
            turn: [40, 0, 0],
            waist: [0, 0, 0],
            chest: [0, 4, 0],
            neck: [0, 6, 0],
            head: [6, 22, 0],
            aL: [0.9, -76, 30, 30],
            hL: ['half', 30, 0, 0],
            aR: [0.92, -80, 70, 24],
            hR: ['relax', 30, 0, 0],
            pL: [0.16, -0.08, 20, 0, 0, 6],
            pR: [-0.16, 0.09, 62, 0, 0, 8],
          },
          'io',
        ],
        [30, { hL: ['fist', 40, 0, 0], head: [6, 18, 0] }, 'io'],
        [40, { root: [-0.02, -0.075, 0], aL: [0.74, -50, 40, 44] }, 'io'],
        [TOSS, { root: [-0.02, -0.02, 0], aL: [0.86, 34, 40, 30], hL: ['open', 30, 0, 0], head: [14, -6, 0] }, 'whip'],
        [TURN - 1, { aL: [0.9, -10, 50, 30], head: [30, 0, 0] }, 'io'],
        ...walk({
          from: TURN,
          to: BACK,
          steps: 4,
          path: way,
          wide: 0.055,
          lift: 0.055,
          toe: 5,
          roll: 22,
          mid: true,
          pose: stride,
        }).map((k, i) => (i ? k : [k[0], k[1], 'cut'])),
        [
          HERS,
          {
            root: [0, -0.045, 0],
            turn: [4, 0, 0],
            waist: [0, 0, 0],
            chest: [0, 0, 0],
            neck: [0, 2, 0],
            head: [-2, 1, 0],
            aL: [0.7, -30, -20, 30],
            hL: ['half', 30, 0, 0],
            aR: [0.92, -80, 70, 24],
            hR: ['relax', 30, 0, 0],
          },
          'io',
        ],
        [HERS + 2, { hL: ['fist', 30, 0, 0] }, 'whip'],
        [NEAR, { root: [0, -0.05, 0], turn: [8, 0, 2], chest: [-4, 0, -1], head: [-8, 5, -5] }, 'io'],
        [210, { head: [-8, 4, -5] }, 'io'],
      ],
    },
    pace: [
      [0, 1],
      [TOSS - 1, 1],
      [TOSS + 1, 0.45],
      [TOSS + 6, 0.8],
      [BACK, 0.9],
      [HERS - 6, 0.42],
      [HERS + 5, 0.42],
      [HERS + 14, 0.95],
      [210, 1],
    ],
    grade: [
      [0, {}],
      [TURN, { con: 1.09, vig: 0.42 }],
      [400, { con: 1.09, vig: 0.46 }],
    ],
    start: (q) => {
      q.feel('a', 'effort', 0.35)
      knife.visible = false
    },
    stop: () => {
      knife.visible = false
    },
    cues: [
      [24, (q) => q.cue('draw', 0, { db: -4 })],
      [
        TOSS - 3,
        (q) => {
          q.cue('whip', 0)
          q.world.stage.crowd?.('cheer', 1)
        },
      ],
      [HERS - 8, (q) => q.cue('whip', 0, { db: -6 })],
      [
        HERS,
        (q) => {
          q.cue('grab', 0, { db: -2 })
          q.cue('draw', 0, { db: -6 })
        },
      ],
      [
        HERS + 8,
        (q) => {
          q.feel('a', 'grin', 0.9)
          q.world.stage.crowd?.('chant', 0.8)
        },
      ],
    ],
    fix: (q, t) => {
      const { A } = q,
        hip = smooth(8, 20, t) * smooth(34, 27, t),
        h = q.p('a', 'head')
      if (t >= TURN) A.look([h[0] + 0.22 - aside(q) * 0.7, h[1] - 0.16, h[2] + 1.3], 0.9, 40)
      const got = smooth(BACK - 6, HERS - 1, t),
        w = smooth(HERS + 6, NEAR, t)
      if (hip > 0) A.hand('L', A.at('thighL', [0.02, 0.05, -0.12]), { k: hip })
      if (got > 0)
        A.hand('L', mix3(FALLS, HOLD, w), {
          k: got,
          dir: mix3([0.3, -0.1, 0.95], [-0.25, 0.35, 0.9], w),
          palm: mix3([-0.75, 0.65, 0], [-0.95, 0.1, -0.2], w),
          pole: [0.5, -1, -0.3],
          lean: 5,
        })
      if (t < 24) knife.visible = false
      else if (t < TOSS) {
        inHand(A, 'L', knife)
        from = A.at('handL', [0, -0.07, 0.02])
      } else if (t < HERS) {
        const n = HERS - TOSS,
          u = (t - TOSS) / n,
          p = mix3(from || FALLS, FALLS, u)
        p[1] += (FALL / 2) * n * n * u * (1 - u)
        flying(A, 'L', knife, p, (HERS - t) * 0.36)
      } else inHand(A, 'L', knife)
    },
    shots: [
      [
        0,
        (k) => {
          const w = smooth(TOSS - 3, TURN, k.t)
          return go(
            cam([1.25, 1.18, 2.5], [0.08, 1.12, 0], 36, 0),
            cam([0.98, 0.92, 1.95], [0.08, 1.3 + 0.22 * w, 0], 38, -3),
            ease(k.u),
          )
        },
      ],
      [
        TURN,
        (k) => {
          const { t } = k,
            h = k.s.p('a', 'head', [0.05, 0.05, 0]),
            z = follow(k, 'z', [h[0], 0, h[2]], 9),
            d = aside(k.s),
            n = Math.abs(d) / RIGHT,
            w = smooth(BACK - 4, 200, t)
          return {
            ...go(
              cam([z[0] + 0.24 - d * 0.8, 1.3, z[2] + 1.95 - 0.4 * n], [z[0] + 0.03 * n - d * 0.8, 1.4, z[2]], 34, 3),
              cam([z[0] + 0.2 - d * 0.66, 1.42, z[2] + 1.62 - 0.5 * n], [z[0] + 0.06 - d * 0.66, 1.45, z[2]], 33, 0),
              w,
            ),
            focus: h,
            open: 3,
          }
        },
      ],
    ],
  }
}

const WIPE = 32,
  LIFT = 76,
  SLAM = 108,
  FIST = 138,
  PRESS = 39
export function win_mako(s) {
  const real = s.world.stage.props?.hammer,
    ham = Array.isArray(real?.at) ? real : null,
    at = [((ham ? ham.at[0] : 3.15) - s.x) * s.face, ham ? ham.at[2] : -7.5],
    l = Math.hypot(...at),
    way = [at[0] / l, at[1] / l],
    turn = Math.atan2(-way[1], -way[0]) * 57.3
  const eye = (back, up, side) => [
      -way[0] * back - way[1] * side * -s.face,
      up,
      -way[1] * back + way[0] * side * -s.face,
    ],
    aim = (up, d) => [way[1] * d * s.face, up, -way[0] * d * s.face]
  const f = [-way[0], 0, -way[1]],
    right = [-f[2], 0, f[0]],
    front = (q) => add(q.p('a', 'chest'), [f[0] * 0.39, 0.07, f[2] * 0.39]),
    die = [at[0], (ham ? ham.at[1] : 0.5) + 0.25, at[1] + 1.0]
  let gone = null,
    asked = false
  return {
    len: 210,
    stay: true,
    enter: 0.8,
    leave: 0,
    a: {
      loose: 1.6,
      breath: 1.7,
      jolts: [[SLAM, { cp: 7, hp: 7 }, 5, 7]],
      keys: [
        [0, { from: 'stance' }],
        [
          20,
          {
            root: [-0.02, -0.07, 0],
            turn: [60, 2, 0],
            waist: [0, 0, 0],
            chest: [0, 6, 0],
            neck: [0, 6, 0],
            head: [30, 14, 0],
            aL: [0.7, 0, 20, 60],
            hL: ['fist', 30, 0, 0],
            aR: [0.9, -76, 74, 34],
            hR: ['fist', 30, 0, 0],
            pL: [0.24, -0.14, 30, 0, 0, 10],
            pR: [-0.24, 0.14, 74, 0, 0, 12],
          },
          'io',
        ],
        [WIPE, { head: [40, 8, -5] }, 'io'],
        [WIPE + 14, { head: [34, 10, 5], aL: [0.86, -50, 0, 50] }, 'io'],
        [
          TURN,
          {
            from: 'stance',
            go: [0, 0, turn],
            root: [0, -0.06, 0],
            turn: [0, 0, 0],
            waist: [0, 0, 0],
            chest: [0, 0, 0],
            neck: [0, 4, 0],
            head: [0, 8, 0],
            aL: [0.9, -76, 36, 34],
            hL: ['half', 30, 0, 0],
            aR: [0.9, -76, 36, 34],
            hR: ['fist', 30, 0, 0],
            pL: [0.06, -0.24, -16, 0, 0, 10],
            pR: [-0.04, 0.24, 18, 0, 0, 12],
          },
          'cut',
        ],
        [LIFT, { root: [-0.01, -0.05, 0], hL: ['open', 0, 0, 0], head: [0, 4, 0], aR: [0.84, -20, 60, 60] }, 'io'],
        [
          SLAM - 10,
          {
            root: [-0.03, -0.04, 0],
            turn: [-12, -4, 0],
            waist: [-8, -2, 0],
            chest: [-16, -6, 0],
            head: [16, 2, 0],
            aR: [0.8, -6, 74, 80],
          },
          'io',
        ],
        [
          SLAM,
          {
            root: [0.03, -0.1, 0],
            turn: [6, 6, 0],
            waist: [5, 5, 0],
            chest: [10, 9, 0],
            neck: [0, 0, 0],
            head: [-10, 8, 0],
            aR: [0.6, -10, 40, 60],
          },
          'whip',
        ],
        [SLAM + 14, { root: [0.02, -0.08, 0], head: [-4, 2, 0] }, 'io'],
        [
          FIST,
          {
            root: [-0.01, -0.03, 0],
            turn: [0, -2, 0],
            waist: [0, -4, 0],
            chest: [-6, -10, 0],
            neck: [0, -8, 0],
            head: [0, -12, 0],
            aR: [0.955, 80, 16, 40],
            hR: ['fist', 0, 0, 0],
            aL: [0.9, -66, 50, 50],
            hL: ['fist', 40, 0, 0],
          },
          'whip',
        ],
        [166, { chest: [-6, -8, 0], head: [2, -8, 0] }, 'io'],
        [
          194,
          {
            root: [0, -0.06, 0],
            turn: [0, 4, 0],
            waist: [0, 2, 0],
            chest: [0, 6, 0],
            neck: [0, 4, 0],
            head: [4, 4, 3],
            aR: [0.88, -66, 50, 50],
            hR: ['fist', 40, 0, 0],
            aL: [0.88, -66, 50, 50],
          },
          'io',
        ],
        [210, {}, 'io'],
      ],
    },
    pace: [
      [0, 1],
      [SLAM - 4, 1],
      [SLAM - 1, 0.55],
      [SLAM + 1, 0.2],
      [SLAM + 9, 0.4],
      [SLAM + 17, 0.95],
      [210, 1],
    ],
    holds: [[SLAM + 1.2, 0.08]],
    grade: [
      [0, {}],
      [TURN, { con: 1.05, vig: 0.34 }],
      [400, { con: 1.05, vig: 0.36 }],
    ],
    start: (q) => {
      ham?.lift?.()
      q.feel('a', 'effort', 0.4)
    },
    stop: () => {
      gone?.()
      gone = null
    },
    cues: [
      [
        TURN,
        (q) => {
          const x = ham ? ham.at[0] : 3.15
          gone = clearing(q.world, [Math.min(q.x, x) - 1.8, Math.max(q.x, x) + 1.8], [-7.2, -4])
          q.feel('a', 'neutral', 1)
          q.cue('rise', 0, { db: -4 })
        },
      ],
      [SLAM - 8, (q) => q.cue('whip', 0)],
      [
        SLAM,
        (q) => {
          q.cue('press', at[0])
          q.cue('boom', 0)
          q.kick(1)
          q.feel('a', 'rage', 1)
          q.dust([0, 0, 0], 0.8)
          clang(q, die, 'crush')
          clang(q, add(die, [0, 0.5, 0]), 'heavy')
          q.world.stage.crowd?.('cheer', 1)
        },
      ],
      [FIST - 8, (q) => q.cue('whip', 0, { db: -4 })],
      [
        FIST,
        (q) => {
          q.feel('a', 'shout', 1)
          q.world.stage.crowd?.('chant', 1)
        },
      ],
      [176, (q) => q.feel('a', 'grin', 0.6)],
    ],
    each: (q, t) => {
      if (ham && !asked && t >= SLAM - PRESS) {
        asked = true
        ham.drop()
      }
    },
    fix: (q, t) => {
      const { A } = q,
        w = smooth(8, WIPE - 8, t) * smooth(WIPE + 14, WIPE + 5, t)
      if (w > 0 && t < TURN) {
        const n = smooth(WIPE - 9, WIPE + 6, t)
        A.hand('L', q.p('a', 'head', [0.125, -0.035, lerp(0.05, -0.1, n)]), {
          k: w,
          off: [0, -0.02, -0.035],
          dir: [-0.8, 0.1, 0.45],
          palm: [0.5, -0.25, 0.85],
          pole: [0.2, -0.5, -1],
          lean: 8,
        })
      }
      const palm = smooth(TURN + 4, LIFT, t) * smooth(SLAM + 20, SLAM + 10, t)
      if (palm > 0)
        A.hand('L', add(front(q), [-right[0] * 0.03, 0, -right[2] * 0.03]), {
          k: palm,
          dir: [f[0] * 0.45, 0.9, f[2] * 0.45],
          palm: right,
          pole: [-right[0], -0.5, -right[2]],
          lean: 6,
        })
      const hit = smooth(SLAM - 5, SLAM, t) * smooth(SLAM + 20, SLAM + 10, t)
      if (hit > 0)
        A.hand('R', add(front(q), [right[0] * 0.035, 0, right[2] * 0.035]), {
          k: hit,
          dir: [-right[0], 0, -right[2]],
          palm: [-f[0], -0.4, -f[2]],
          pole: [right[0], -0.1, right[2]],
          off: [0, -0.085, 0],
          lean: 6,
        })
    },
    shots: [
      [
        0,
        ({ u }) =>
          go(cam([1.4, 1.4, 2.7], [0.06, 1.3, 0], 36, 0), cam([1.0, 1.56, 1.65], [0.08, 1.64, 0], 33, -2), ease(u)),
      ],
      [
        TURN,
        (k) => {
          const d = aside(k.s) * k.s.face,
            w = smooth(FIST - 8, FIST + 14, k.t)
          return go(
            go(
              cam(eye(2.05, 0.98, 0.55), aim(1.44, d), 46, -3),
              cam(eye(1.75, 1.06, 0.5), aim(1.44, d), 45, 1),
              ease((k.t - TURN) / (SLAM - TURN)),
            ),
            go(
              cam(eye(2.6, 0.6, 0.6), aim(1.58, d * 1.1), 47, 0),
              cam(eye(1.55, 1.36, 0.42), aim(1.64, d * 0.82), 40, 0),
              smooth(FIST + 30, 208, k.t),
            ),
            w,
          )
        },
      ],
    ],
  }
}
