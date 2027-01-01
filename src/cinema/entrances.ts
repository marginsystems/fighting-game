import { walk } from './track.ts'
import type { ScenePose } from './track.ts'
import type { Scene, SceneSpec, Cue } from './scene.ts'
import type { Vec3 } from '../math.ts'
import { cam, go, ease } from './shots.ts'
import { add, lerp, mix3, smooth, clamp } from '../math.ts'
import { blade, inHand } from './props.ts'
import { FALL, clang, flying } from './entrance_props.ts'
export { win_sable, win_mako } from './victories.ts'

const first = (s: Scene) => s.m?.phase === 'off' && s.side === 0,
  hide = (q: Scene) => {
    if (q.first) q.body('b').group.visible = false
  },
  show = (q: Scene) => {
    q.body('b').group.visible = true
  }

const CATCH = 46,
  SHOW = 66,
  KICK = 88,
  FACE = 100,
  STAND = 122
export function enter_sable(s: Scene): SceneSpec {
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
        (q: Scene) => {
          q.cue('draw', 0)
          q.feel('a', 'effort', 0.35)
          q.sparks(add(C, [0, 0.05, 0.02]), [0.3, 0.9, 0.4], 0.35, 0.2)
        },
      ],
      [KICK - 6, (q) => q.cue('whip', 0)],
      [
        KICK,
        (q: Scene) => {
          q.cue('boom', 0, { db: -7 })
          q.feel('a', 'effort', 0.8)
          q.kick(0.5)
          q.world.stage.crowd?.('cheer', 0.8)
        },
      ],
      [
        FACE + 4,
        (q: Scene) => {
          q.cue('whip', 0, { db: -5 })
          q.feel('a', 'grin', 0.35)
        },
      ],
      [
        STAND,
        (q: Scene) => {
          q.cue('stomp', 0, { db: -4 })
          q.dust([-0.2, 0, 0.1], 0.35)
        },
      ],
    ],
    each: hide,
    fix: (q, t: number) => {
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
            b: Vec3 = [C[0], C[1] + 0.07 + (FALL / 2) * n * n, C[2]],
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
export function enter_mako(s: Scene): SceneSpec {
  const f = [0.56, 0, 0.83],
    right = [-0.83, 0, 0.56]
  s.first = first(s)
  const heavy = (p: number, foot: string): ScenePose => {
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
  const meet = (q: Scene) => add(q.p('a', 'chest'), [0.42 * f[0], 0.15, 0.42 * f[2]])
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
          path: (k: number) => [lerp(-1.22, 0, k), 0],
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
      ...[STEPS * 0.46, STEPS * 0.96].map((n, i): Cue => [
        n,
        (q: Scene) => {
          q.cue('stomp', 0, { db: 2 * i })
          q.dust([-0.55 + i * 0.62, 0, i ? -0.13 : 0.13], 0.7)
          q.kick(0.35 + 0.2 * i)
        },
      ]),
      [FISTS - 10, (q) => q.cue('whip', 0, { db: -3 })],
      [
        FISTS,
        (q: Scene) => {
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
        (q: Scene) => {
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
    fix: (q, t: number) => {
      if (t < STOP || t > ROAR + 6) return
      const { A } = q,
        p = meet(q),
        k = smooth(STOP + 2, FISTS - 10, t) * smooth(ROAR + 6, ROAR - 3, t),
        apart = lerp(0.38, 0.07, clamp((t - FISTS + 5) / 5) ** 2) + 0.035 * smooth(FISTS + 1, FISTS + 10, t)
      const hands: [string, number][] = [
        ['R', 1],
        ['L', -1],
      ]
      for (const [h, o] of hands)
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
