import type { TakeKey } from './takes.ts'
import type { Scene, RecordedSpec, RecordedFlash } from './scene.ts'
import { recorded } from './scene.ts'
import type { Span } from '../sim/types.ts'
import { blade, inHand } from './props.ts'
import { cam, go, orbit, ease, out, flow } from './shots.ts'
import { pair, travel } from './takes.ts'
import { smooth, add, mix3 } from '../math.ts'
import { CINEMA_RECORDED } from '../sim/moves.ts'

const FIT = {
  shoulder: [-0.25, 3.684, -24.75],
  stealth: [2.147, 0.5, 297],
  shackle: [-1.269, 0.994, 330],
  brutal: [1.869, 0.194, 186.75],
  uppercut: [1, -0.4, 30],
}

export const FLASH = (): RecordedFlash => ({
  len: 33,
  grade: { sat: 0.86, con: 1.07, vig: 0.38 },
  a: [
    [
      0,
      {
        take: 'taunt_wrist',
        keys: [
          [0, 20],
          [33, 44],
        ],
        melt: 7,
      },
    ],
  ],
  look: (u: number, s) => {
    const h = s.p('head', [0.04, 0.07, 0])
    return go(
      cam([h[0] + 0.95, h[1] - 0.3, 0.95], add(h, [0.02, -0.08, 0]), 34, -6, h),
      cam([h[0] + 0.66, h[1] - 0.1, 0.74], add(h, [0.02, -0.03, 0]), 29, -3, h),
      out(u),
    )
  },
})

function throwSable(s: Scene): RecordedSpec {
  const DOWN = 67,
    P = pair(recorded(s.A.h).anim, recorded(s.B.h).anim, 'shoulder~', FIT.shoulder, {
      from: 56,
      at: [0.26, 0],
      aim: 58,
    }),
    K: Span[] = [
      [0, 56],
      [10, 62],
      [34, 80],
      [56, 96],
      [DOWN, 104],
      [92, 116],
    ]
  return {
    level: P.level(12, 58, 116, -1),
    a: [
      [0, P.A(K, { melt: 9 })],
      [
        79,
        {
          take: 'idle_bounce',
          keys: [
            [79, 0],
            [109, 15],
          ],
          at: [0.6, 0, 128],
          melt: 12,
          free: true,
        },
      ],
    ],
    b: [[0, P.V([...K, [122, 134]], { melt: 9 })]],
    pace: [
      [0, 1.1],
      [20, 0.95],
      [32, 0.5],
      [50, 0.5],
      [58, 0.9],
      [DOWN - 1, 1.2],
      [DOWN + 1, 0.45],
      [92, 1],
    ],
    holds: [[DOWN, 0.18]],
    blows: [{ at: (q) => q.p('b', 'chest'), kind: 'heavy' }],
    shots: [
      [
        0,
        ({ t }) =>
          flow(
            [
              [0, cam([0.4, 1.2, 4.2], [0.4, 1.05, 0], 32)],
              [26, orbit([0.2, 0.98, 0], 40, 1, 3.4, 36, 2)],
              [56, orbit([-0.15, 1.05, 0], 46, -5, 3.2, 40, -3)],
            ],
            t,
          ),
      ],
      [
        56,
        ({ t, r }) =>
          flow(
            [
              [56, orbit([-0.5, 0.82, 0], -46, 1, 3.3, 40, 4)],
              [DOWN + 8, orbit([-0.5, 0.6, 0], -38, 3, 3.0, 40, 1)],
              [92, cam([-0.4, 1.2, 4.9], [-0.4, 1.0, 0], 33, 0)],
            ],
            t + r,
          ),
      ],
    ],
    cues: [
      [2, (q) => q.cue('throw.grab')],
      [30, (q) => q.feel('b', 'fear')],
      [
        DOWN,
        (q: Scene) => {
          q.cue('throw.break', -0.8)
          q.slam(q.p('b', 'chest'), 1)
          q.kick(1, -1)
          q.dust(q.p('b', 'root'), 1)
          q.feel('b', 'pain')
          q.sweat(q.p('b', 'chest'), [0, 1, 0.3], 1)
        },
      ],
    ],
    enter: 0.16,
    leave: 0.3,
  }
}

function lastlight(s: Scene): RecordedSpec {
  const X = 1.02,
    FACE = 264,
    CUT = [30, 74, 114],
    P = pair(recorded(s.A.h).anim, recorded(s.B.h).anim, 'stealth', FIT.stealth, {
      from: 44,
      at: [-1.103, -0.297],
      aim: 44,
      turn: 77.46,
    }),
    knife = (s.kit.knife ||= blade(0.27, 0.03))
  const hurt = (take: string, keys: Span[], melt = 3, x = X): TakeKey => {
    const d = travel(recorded(s.B.h).anim, take, 0, keys[0][1], 180)
    return [keys[0][0], { take, keys, melt, at: [x + d[0], d[1], 180] }]
  }
  const from = P.a(166),
    to = P.v(166),
    far = Math.hypot(to[0] - from[0], to[1] - from[1]),
    LACK = CINEMA_RECORDED.lastlight.end.gap - P.level(160, 230, 166, 1).gap
  return {
    level: P.level(160, 230, 166, 1, LACK),
    a: [
      [
        0,
        {
          take: 'spin_back',
          keys: [
            [0, 44],
            [20, 56],
            [30, 62],
          ],
          at: [-0.45, 0, 0],
          melt: 0,
          way: (t: number) => [-0.16 * smooth(21, 28, t), 0],
        },
      ],
      [
        CUT[0],
        {
          take: 'snap_double',
          keys: [
            [CUT[0], 11],
            [44, 19],
            [51, 22],
            [58, 26.2],
            [64, 28.5],
            [CUT[1], 34],
          ],
          at: [0.14, 0, 0],
          melt: 0,
        },
      ],
      [
        CUT[1],
        {
          take: 'kick_high',
          keys: [
            [CUT[1], 9],
            [92, 17.7],
            [98, 20.5],
            [CUT[2], 29],
          ],
          at: [-0.12, 0, 0],
          melt: 0,
        },
      ],
      [
        CUT[2],
        {
          take: 'martelo',
          keys: [
            [CUT[2], 4.5],
            [132, 13.4],
            [138, 15.6],
            [156, 26],
          ],
          at: [-0.4, 0, 0],
          melt: 0,
        },
      ],
      [
        156,
        P.A(
          [
            [156, 40],
            [230, 98],
            [300, 166],
          ],
          { melt: 0 },
        ),
      ],
    ],
    b: [
      hurt(
        'hit_head_l1',
        [
          [0, 4],
          [12, 12],
          [20, 17],
        ],
        0,
      ),
      hurt('hit_body_s', [
        [20, 3],
        [27, 10],
        [CUT[0], 12],
      ]),
      hurt(
        'hit_body_s',
        [
          [CUT[0], 19],
          [44, 27],
        ],
        0,
      ),
      hurt('hit_body_s', [
        [44, 3],
        [50, 6.5],
        [58, 8.5],
      ]),
      hurt('hit_upper', [
        [58, 2],
        [64, 8],
        [CUT[1], 12],
      ]),
      hurt(
        'hit_head_l3',
        [
          [CUT[1], 31],
          [92, 40],
        ],
        0,
      ),
      hurt('hit_head_r3', [
        [92, 3],
        [98, 8],
        [CUT[2], 17],
      ]),
      hurt(
        'hit_side',
        [
          [CUT[2], 23],
          [132, 33],
        ],
        0,
      ),
      hurt('hit_head_l3', [
        [132, 3],
        [139, 9],
        [156, 16],
      ]),
      [
        156,
        P.V(
          [
            [156, 40],
            [230, 98],
            [300, 166],
          ],
          {
            melt: 0,
            way: (t: number) => {
              const k = (LACK * smooth(234, 264, t)) / far
              return [(to[0] - from[0]) * k, (to[1] - from[1]) * k]
            },
          },
        ),
      ],
    ],
    pace: [
      [0, 1.15],
      [40, 1.2],
      [88, 0.95],
      [94, 0.6],
      [102, 1.1],
      [128, 0.8],
      [134, 0.5],
      [146, 1.1],
      [156, 1.5],
      [200, 1.4],
      [218, 0.8],
      [226, 0.55],
      [238, 0.8],
      [248, 0.5],
      [258, 0.4],
      [FACE, 1.2],
      [300, 1.5],
    ],
    holds: [
      [20, 0.05],
      [44, 0.06],
      [58, 0.08],
      [92, 0.12],
      [132, 0.14],
      [230, 0.34],
    ],
    blows: [
      { at: (q) => q.p('a', 'footR', [0.04, 0, 0]) },
      { at: (q) => q.p('a', 'footL', [0.1, 0, 0]) },
      { at: (q) => q.p('a', 'footR', [0.1, 0, 0]) },
      { at: (q) => q.p('a', 'footR', [0.1, 0, 0]), kind: 'heavy' },
      { at: (q) => q.p('b', 'head', [0.08, 0.06, 0]), kind: 'heavy' },
      { at: (q) => q.p('b', 'neck', [0.06, 0, 0]), kind: 'solid' },
    ],
    each(q, t: number) {
      if (t >= 160 && t < 266) inHand(q.A, 'R', knife, { along: 0.06, turn: -0.5 })
      else knife.visible = false
    },
    stop() {
      knife.visible = false
    },
    shots: [
      [
        0,
        ({ t, r }) =>
          go(
            orbit([0.3, 1.15, 0], -24, 20, 3.4, 38, 5),
            orbit([0.56, 1.18, 0], -33, 32, 2.6, 40, 3),
            smooth(0, 18, t) + r * 0.02,
          ),
      ],
      [
        CUT[0],
        ({ u, r }) =>
          go(
            orbit([0.6, 1.1, 0], -12, -5, 2.6, 43, -5),
            orbit([0.62, 1.2, 0], -30, -2, 2.3, 42, -2),
            ease(u) + r * 0.03,
          ),
      ],
      [
        CUT[1],
        ({ u, r }) =>
          go(orbit([0.55, 1.2, 0], -80, 27, 2.9, 42, 5), orbit([0.6, 1.3, 0], -66, 27, 2.5, 39, 2), ease(u) + r * 0.03),
      ],
      [
        CUT[2],
        ({ u, r }) =>
          go(
            orbit([0.44, 1.22, 0], -34, 30, 2.9, 42, 6),
            orbit([0.56, 1.28, 0], -50, 28, 2.45, 41, 2),
            ease(u) + r * 0.03,
          ),
      ],
      [
        156,
        ({ t, s: q }) => {
          const m = add(mix3(q.p('a', 'chest'), q.p('b', 'chest'), 0.6), [0, 0.12, 0])
          return {
            ...flow(
              [
                [156, 62, 3, 3.4, 38, 0],
                [190, 96, 6, 2.6, 40, -4],
                [212, 124, -8, 2.25, 38, -3],
                [231, 126, -10, 2.05, 37, -2],
                [250, 62, 0, 1.8, 36, -1],
                [FACE, 55, 0, 1.6, 35, 0],
              ].map(([f, yaw, el, d, fov, roll]) => [
                f,
                orbit(f < 160 ? [m[0], 1.12, m[2]] : m, yaw, el, d, fov, roll),
              ]),
              t,
            ),
            lamp: 1.25,
          }
        },
      ],
      [
        FACE,
        ({ t, s: q }) => {
          const m = mix3(q.p('a', 'chest'), q.p('b', 'chest'), 0.6)
          return go(
            orbit([m[0], 0.85, 0], 30, -2, 3.3, 37, 2),
            cam([m[0], 1.15, 4.8], [m[0], 1.0, 0], 33, 0),
            smooth(FACE + 6, 300, t),
          )
        },
      ],
    ],
    grade: [
      [0, { sat: 0.86, con: 1.05, vig: 0.33 }],
      [130, { sat: 0.7, con: 1.08, vig: 0.38 }],
      [230, { sat: 0.6, con: 1.12, vig: 0.42 }],
      [250, { sat: 0.95, con: 1.08, vig: 0.4 }],
      [270, { sat: 1, con: 1.05, vig: 0.32 }],
    ],
    cues: [
      [
        2,
        (q: Scene) => {
          q.cue('lastlight.in')
          q.feel('a', 'rage', 0.85)
        },
      ],
      [
        156,
        (q: Scene) => {
          q.cue('lastlight.quiet')
          q.feel('a', 'neutral')
        },
      ],
      [
        230,
        (q: Scene) => {
          q.inkFor(0.09)
          q.cue('lastlight.cut')
          const n = q.p('b', 'neck')
          q.blood(n, [0.5, 0.5, -0.9], 1.4)
          q.blood(n, [0.2, 0.9, -0.5], 1)
          q.kick(0.8)
          q.feel('b', 'ko')
        },
      ],
      [262, (q) => q.dust(q.p('b', 'root'), 0.8)],
    ],
    mood: 'super',
    enter: 0,
    melt: 0,
    leave: 0.45,
    planted: true,
    opens: { clip: 'T', step: 12.3, limb: 'footR', from: [-0.6, -0.8], far: 0.15, lift: 0.24 },
  }
}

export const SCENES = { throwSable, lastlight }
