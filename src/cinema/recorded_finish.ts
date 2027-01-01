// @ts-nocheck
import { cam, go, ease, out, flow, wide } from './shots.ts'
import { canCircle, passes } from './circle.ts'
import { pair, travel } from './takes.ts'
import { Pieces, clearing } from './recorded_pieces.ts'
import { blade, inHand } from './props.ts'
import { lerp, smooth, clamp, add, sub, mad, unit, dot, cross, mix3 } from '../math.ts'
import { FIT as HIS, knee } from './recorded_mako.ts'

const ROOM = 2.4,
  RAD = Math.PI / 180,
  FLOOR = -0.45
const way = (h) => [Math.cos(h * RAD), Math.sin(h * RAD)]
const face =
  (s, a, b, fov = 33, roll = 0) =>
  ({ u }) => {
    const h = s.p('a', 'head', [0.04, 0.07, 0])
    return go(
      cam(add(h, a), add(h, [0.02, -0.05, 0]), fov, roll, h),
      cam(add(h, b), add(h, [0.02, -0.02, 0]), fov - 4, roll * 0.4, h),
      out(u),
    )
  }
const CUT = [
    ['neck', 0.03, [-0.22, 1, 0.12]],
    ['chest', 0, [0.62, 0.8, 0.16]],
    ['spine', -0.02, [-0.42, 0.9, -0.14]],
    ['root', 0, [0.12, 0, 1]],
    ['shinR', 0.16, [0.3, 1, 0.2]],
  ],
  CUTS = (h) =>
    CUT.map(([n, y, v]) => {
      const p = h.body.where(n)
      return [
        [p[0], p[1] + y, p[2]],
        [-v[0] * h.face, v[1], v[2]],
      ]
    })
const PARTS = [
  [[0, 1]],
  [
    [0, -1],
    [1, 1],
  ],
  [
    [1, -1],
    [2, 1],
  ],
  [
    [2, -1],
    [3, 1],
    [4, 1],
  ],
  [
    [2, -1],
    [3, -1],
    [4, 1],
  ],
  [
    [4, -1],
    [3, 1],
  ],
  [
    [4, -1],
    [3, -1],
  ],
]
const high = (s, shot, tall) => go(shot, tall, 1 - wide(s))
const wet = (s) => s.world.blood !== false,
  rnd = (k = 1) => (Math.random() - 0.5) * 2 * k

function cuts(s) {
  s.x = clamp(s.x, -ROOM, ROOM)
  const X = 1.2,
    h = s.B.h,
    K = s.kit,
    P = (K.pieces ||= new Pieces(s.world, h, { count: 7 })),
    knife = (K.knife ||= blade(0.27, 0.03)),
    CALM = 186,
    OPEN = 212,
    RISE = OPEN + 36,
    SIDE = 0.92
  const circle = canCircle(s.world)
  if (circle) s.x = clamp(s.x + s.face * X, -0.75, 0.75) - s.face * X
  const DASH = [
    [48, 60, 160, 'stab_double', 35, 47, 1, 0.15],
    [70, 80, 280, 'stab_double', 72, 84, 2, 0.12],
    [89, 97, 88, 'stab_double', 35, 47, 4, 0.11],
    [105, 112, 298, 'stab_double', 72, 84, 3, 0.11],
    [120, 129, 102, 'stab_double', 35, 47, 0, 0.3],
  ]
  const RUN = DASH.map(([t0, t1, a, , , , k]) => {
      const d = way(a)
      return { t0, t1, on: (t0 + t1) / 2, k, d, r: [-d[1], d[0]], v: 4.8 / (t1 - t0) }
    }),
    LINE = (i) => 150 + i * 9
  const dash = DASH.map(([t0, t1, a, take, f0, f1], i) => {
    const { d, r, v } = RUN[i]
    return [
      t0,
      {
        take,
        keys: [
          [t0, f0],
          [t1, f1],
          [t1 + 20, f1 + 4],
        ],
        at: [X - r[0] * SIDE - d[0] * 2.4, -r[1] * SIDE - d[1] * 2.4, a],
        melt: 0,
        way: (t) => [d[0] * v * (t - t0), d[1] * v * (t - t0)],
      },
    ]
  })
  const tip = (g, c, m) => {
    const [, y, n] = CUT[g.k],
      l = clamp(m, -0.34, 0.34),
      deep = g.k ? 0.05 : 0.1
    return [
      c[0] + g.d[0] * m + g.r[0] * deep,
      c[1] + y + (g.k === 3 ? 0.1 + l * 0.9 : (-(n[0] * g.d[0] + n[2] * g.d[1]) * l) / n[1]),
      c[2] + g.d[1] * m + g.r[1] * deep,
    ]
  }
  const fist = (b, p) => {
    const z = unit(mad(p, b, -dot(p, b))).map((v) => -v),
      o = cross(z, b),
      x = add(
        b.map((v) => v * Math.cos(0.5)),
        o.map((v) => v * Math.sin(0.5)),
      )
    return { dir: cross(x, z), palm: z.map((v) => -v) }
  }
  return {
    len: 348,
    stay: true,
    wide: true,
    enter: 0,
    mood: 'finish',
    deep: 0.35,
    melt: 0,
    a: [
      [
        0,
        {
          take: 'taunt_wrist',
          keys: [
            [0, 20],
            [36, 46],
            [47, 52],
          ],
          at: [0, 0, 0],
          melt: 0,
        },
      ],
      ...dash,
      [
        138,
        {
          take: 'jump_land',
          keys: [
            [138, 34],
            [152, 42],
            [OPEN + 16, 46.5],
            [RISE + 8, 62],
          ],
          at: [X - 0.95, 0.85, 62],
          melt: 0,
        },
      ],
      [
        RISE + 6,
        {
          take: 'win_box',
          keys: [
            [RISE + 6, 2],
            [RISE + 50, 22],
            [RISE + 98, 40],
          ],
          at: [X - 0.95, 0.85, 62],
          melt: 18,
        },
      ],
    ],
    b: [
      [
        0,
        {
          take: 'stunned',
          keys: [
            [0, 18],
            [36, 24],
            [47, 24.4],
            [48, 24.5],
            [348, 24.5],
          ],
          at: [X, 0, 180],
          melt: 0,
        },
      ],
    ],
    pace: [
      [0, 1],
      [34, 0.9],
      [140, 0.8],
      [CALM, 0.8],
      [CALM + 4, 0.5],
      [OPEN - 1, 0.5],
      [OPEN + 4, 0.16],
      [OPEN + 13, 0.24],
      [OPEN + 22, 0.72],
      [OPEN + 32, 1],
      [348, 1],
    ],
    holds: [...DASH.map(([a, b, , , , , , rest]) => [(a + b) / 2, rest]), [OPEN, 0.22]],
    fix(q, t) {
      for (const g of RUN)
        if (t > g.on) {
          const [bone, a] = [
              ['neck', 13],
              ['chest', 9],
              ['waist', 7],
              ['root', 0],
              ['root', 3],
            ][g.k],
            w = a * RAD * (1 - Math.exp(-(t - g.on) / 2.4))
          if (w) q.B.bend(bone, [g.d[1], 0, -g.d[0]], w)
        }
      const g = RUN.find((g) => t >= g.t0 && t <= g.t1)
      if (g) {
        const c = q.B.at(CUT[g.k][0]),
          m = g.v * (t - g.on),
          k = smooth(1.25, 0.55, Math.abs(m)),
          b = unit([g.r[0] * 0.88 - g.d[0] * 0.36, g.k === 3 ? 0.5 : 0, g.r[1] * 0.88 - g.d[1] * 0.36]),
          p = tip(g, c, m)
        q.A.hand('R', mad(p, b, -0.33), { k, lean: 46, ...fist(b, unit([g.d[0] * 0.7, 0.7, g.d[1] * 0.7])) })
        q.A.look(q.B.at('chest'), 0.7 * k, 60)
      }
      if (t >= 36 && t < RISE) inHand(q.A, 'R', knife, { along: 0.06, turn: -0.5 })
      else knife.visible = false
    },
    each(q, t) {
      q.world.stage.props?.flood?.dust(t < 36 ? 1 : 0.45)
      const E = P.u.uEdge.value
      if (t >= 134 && !P.on) P.cut(CUTS(h), PARTS)
      P.u.uSoak.value.w = P.on && wet(q) ? 0.02 + 0.98 * smooth(OPEN - 2, OPEN + 34, t) : 0
      if (P.on && !P.free) {
        const seen = [0, 0, 0, 0, 0]
        RUN.forEach((g, i) => {
          seen[g.k] = smooth(LINE(i), LINE(i) + 5, t)
        })
        P.lines(seen)
        E.set(
          1,
          0.0036,
          0,
          0.35 +
            0.9 * Math.max(...RUN.map((_, i) => (t > LINE(i) ? Math.exp(-(t - LINE(i)) * 0.16) : 0))) +
            1.4 * smooth(CALM + 6, OPEN, t),
        )
      }
      if (P.free) E.x = 1 - smooth(OPEN + 2, OPEN + 16, t)
      if (t >= OPEN && P.on && !P.free) {
        const f = q.face
        P.push((i) => {
          const k = [
            [-0.5, 1.0, 0.5],
            [0.9, 0.5, -0.2],
            [-0.7, 0.15, 0.35],
            [0.35, 0.1, 0.8],
            [-0.2, 0.1, -0.7],
            [0.5, 0.5, 0.9],
            [-0.4, 0.4, -0.9],
          ][i]
          return [
            [k[0] * f, k[1], k[2]],
            [k[2] * 1.6, k[0] * 0.8, -k[0] * f * 2.4],
          ]
        })
      }
      const hits = P.update(q.dt, 0)
      if (wet(q))
        for (const [x, z, v] of hits.slice(0, 2))
          q.world.fx.blood?.({ at: [x, 0.06, z], dir: [0, 1, 0], power: Math.min(0.5, v * 0.12) })
    },
    stop(q) {
      P.hide()
      knife.visible = false
      q.world.fx.rain?.(null)
      q.world.stage.props?.flood?.dust(1)
    },
    shots: [
      [0, face(s, [0.92, -0.16, 0.86], [0.7, -0.04, 0.7], 34, -5)],
      [36, ({ r }) => passes(X, r, circle), 'both'],
      [
        138,
        ({ u, r }) =>
          go(
            cam([X + 0.15, 0.42, 3.65], [X - 0.35, 1.02, 0.3], 36, -4),
            cam([X + 0.25, 0.6, 3.35], [X - 0.35, 1.1, 0.3], 33, -1.5),
            ease(u * 0.9) + r * 0.02,
          ),
        'both',
      ],
      [
        CALM,
        ({ t, r, s: q, mem }) => {
          const h = (mem.h ||= q.p('a', 'head', [0.04, 0.05, 0])),
            near = go(
              cam(add(h, [-0.16, -0.12, 1.08]), add(h, [0.27, 0.02, 0]), 40, 1),
              cam(add(h, [-0.1, -0.13, 0.92]), add(h, [0.27, 0.03, 0]), 40, -2),
              Math.min(1, r * 0.6),
            )
          if (t >= OPEN) mem.from ??= r
          const since = mem.from === undefined ? 0 : r - mem.from,
            to = cam([X + 0.55, 0.84, 1.95], [X + 0.22, 0.46, 0], 43, 2),
            c = go(near, to, smooth(0.25, 1.65, since))
          c.at = mix3(near.at, to.at, smooth(0.1, 1.1, since))
          c.at[1] = lerp(near.at[1] + 0.06 * smooth(0, 0.8, since), to.at[1], smooth(OPEN + 9, OPEN + 29, t))
          return { ...c, focus: mix3(h, [X, 1, 0], smooth(OPEN - 7, OPEN - 1, t)), lamp: 1.25 }
        },
      ],
      [
        RISE,
        ({ u, r }) => {
          const lift = go(
            cam([X - 0.3, 0.84, 4.5], [X - 0.45, 0.99, 0], 36),
            cam([X - 0.3, 0.92, 5.42], [X - 0.45, 1.16, 0], 38),
            out(u),
          )
          const portrait = cam([X - 0.3, 0.92, 4.68], [X - 0.45, 1.13, 0], 35)
          return high(s, go(lift, portrait, smooth(1.7, 3.2, r)), cam([X - 0.42, 0.95, 6.1], [X - 0.46, 0.42, 0], 44))
        },
      ],
    ],
    grade: [
      [0, { sat: 0.95, con: 1.02, vig: 0.36 }],
      [36, { exp: 1, sat: 0.74, con: 1.07, vig: 0.4 }],
      [CALM, { exp: 0.94, sat: 0.72, con: 1.11, vig: 0.44 }, 'cut'],
      [OPEN, { exp: 0.94, sat: 0.72, con: 1.11, vig: 0.44 }],
      [OPEN + 6, { exp: 0.96, sat: 1, con: 1.1, vig: 0.42 }],
      [RISE, { exp: 1, sat: 1.03, con: 1.07, vig: 0.38 }, 'cut'],
    ],
    cues: [
      [
        1,
        (q) => {
          q.world.fx.rain?.(0, { amount: 1 })
          q.cue('drops')
          q.feel('a', 'rage', 0.85)
        },
      ],
      [
        33,
        (q) => {
          q.world.fx.rain?.(1, { amount: 1 })
          q.cue('freeze')
        },
      ],
      ...RUN.map((g) => [
        g.on,
        (q) => {
          const c = q.p('b', CUT[g.k][0])
          q.cue('line')
          q.world.fx.beam?.(q.w(tip(g, c, -0.62)), q.w(tip(g, c, 0.3)), {
            power: 0.4,
            colour: [1, 0.86, 0.7],
            seconds: 0.2,
            wide: 0.012,
          })
        },
      ]),
      ...RUN.map((_, i) => [LINE(i), (q) => q.cue('line')]),
      [132, (q) => q.feel('a', 'neutral')],
      [
        CALM - 4,
        (q) => {
          q.cue('silence', 0, { time: 0.8 })
          q.feel('a', 'shut', 0.92)
        },
      ],
      [
        OPEN,
        (q) => {
          q.world.fx.rain?.(0, { amount: 1, red: wet(q) ? 1 : 0 })
          q.cue('open')
          q.cue('gore')
          q.world.stage.crowd?.('gasp', 1)
          q.kick(0.8)
          for (const [n, d] of [
            ['neck', [-0.3, 1, 0.4]],
            ['chest', [0.8, 0.5, 0.5]],
            ['spine', [-0.7, 0.4, 0.6]],
            ['thighR', [0.4, 0.3, 0.9]],
            ['shinL', [-0.4, 0.3, -0.6]],
          ])
            q.blood(q.p('b', n), d, 1.3)
        },
      ],
      [OPEN + 20, (q) => q.feel('a', 'neutral')],
      [RISE + 40, (q) => q.world.stage.crowd?.('cheer', 1)],
    ],
  }
}

function gears(s) {
  s.x = clamp(s.x, -ROOM, ROOM)
  const g = s.world.stage.props?.gears,
    at = g?.at || [-2.98, 2.52, -8.75],
    L = (x) => (x - s.x) * s.face,
    C = (x, y, z) => [L(x), y, z],
    N = C(...at),
    H = Math.atan2(N[2], N[0] - 0.4) / RAD,
    d = way(H),
    her = s.A.h.anim,
    K = s.kit,
    P = (K.pieces ||= new Pieces(s.world, s.B.h, { count: 2 }))
  const HIT = 62,
    IN = 108,
    GO = 226,
    OFF = 286,
    HER = 350,
    tr = travel(her, 'spin_back', 48.4, 56, H),
    A = [0, 0.5],
    a = [A[0] + tr[0], A[1] + tr[1]],
    B = [a[0] + d[0] * 1.02, a[1] + d[1] * 1.02],
    home = clearing(s.world, [at[0] - 2.2, at[0] + 2.4], [-7.2, -5]),
    S = [L(at[0] + 1.25), -3.1]
  let from = null
  const back = (turn, far, y) => {
    const w = way(H + 180 + turn)
    return [w[0] * far, y, w[1] * far]
  }
  const lift = (t) =>
      0.05 * smooth(IN + 14, IN + 18, t) +
      0.05 * smooth(IN + 44, IN + 47, t) +
      0.06 * smooth(IN + 72, IN + 75, t) +
      1.4 * smooth(GO, OFF, t) ** 1.2,
    bite = (t) => [N[0] + 0.03, N[1] + 0.06 + (t > GO ? lift(t) - lift(GO) : 0), N[2] + 0.06]
  const hang = (t) => {
    const j = g?.strain ?? 0.5,
      k = t < GO ? 0.008 + 0.014 * j : 0.03
    return [
      N[0] - 0.13 + k * Math.sin(t * 2.1),
      N[1] - 0.84 + lift(t) + k * 0.6 * Math.sin(t * 3.3),
      N[2] + 0.36 - 0.28 * smooth(GO, GO + 18, t),
    ]
  }
  return {
    len: 404,
    stay: true,
    wide: true,
    enter: 0,
    mood: 'finish',
    deep: 0.3,
    melt: 0,
    a: [
      [
        0,
        {
          take: 'bow',
          keys: [
            [0, 52],
            [34, 72],
          ],
          at: [0, 0, 0],
          melt: 0,
        },
      ],
      [
        34,
        {
          take: 'spin_back',
          keys: [
            [34, 48.4],
            [42, 49.2],
            [48, 50.5],
            [HIT, 56],
            [84, 68],
            [120, 84],
          ],
          at: [A[0], A[1], H],
          melt: 0,
        },
      ],
      [
        190,
        {
          take: 'taunt_wrist',
          keys: [
            [190, 14],
            [222, 34],
            [GO, 38],
            [318, 66],
          ],
          at: [S[0], S[1], 82],
          melt: 0,
        },
      ],
      [
        HER,
        {
          take: 'bow',
          keys: [
            [HER, 4],
            [404, 46],
          ],
          at: [S[0], S[1], 78],
          melt: 0,
        },
      ],
    ],
    b: [
      [
        0,
        {
          take: 'stunned',
          keys: [
            [0, 18],
            [34, 30],
            [HIT - 1, 40],
          ],
          at: [B[0], B[1], H + 180],
          melt: 0,
        },
      ],
      [
        HIT,
        {
          take: 'hit_stomach',
          keys: [
            [HIT, 8],
            [HIT + 4, 14],
            [IN, 19],
          ],
          at: [B[0], B[1], H + 180],
          melt: 2,
          how: 'air',
        },
      ],
      [
        IN,
        {
          take: 'v_strangle',
          keys: [
            [IN, 246],
            [150, 262],
            [190, 286],
            [GO, 304],
            [OFF, 330],
          ],
          at: [N[0], N[2] + 0.3, 90],
          melt: 7,
        },
      ],
    ],
    pace: [
      [0, 1],
      [34, 0.95],
      [56, 0.7],
      [HIT, 0.1],
      [68, 0.35],
      [84, 0.7],
      [IN - 8, 0.7],
      [IN, 0.5],
      [120, 0.9],
      [GO - 4, 0.9],
      [GO + 8, 0.8],
      [262, 0.6],
      [OFF, 0.7],
      [OFF + 12, 0.95],
      [404, 1],
    ],
    holds: [
      [HIT, 0.26],
      [IN, 0.14],
    ],
    fix(q, t) {
      if (t < HIT) {
        from = null
        return
      }
      from ||= q.B.at('spine')
      const u = clamp((t - HIT - 3) / (IN - HIT - 3)),
        to = hang(IN),
        fold = smooth(HIT + 1, HIT + 14, t) * (1 - smooth(IN - 9, IN + 3, t))
      if (fold > 0) {
        const over = [d[1], 0, -d[0]]
        q.B.swing(over, 0.95 * fold, q.B.at('root'))
        for (const n of 'LR') {
          q.B.bend('shin' + n, over, (n === 'L' ? 0.3 : 0.55) * fold)
          q.B.hand(n, add(q.B.at('arm' + n), [-d[0] * 0.52, n === 'L' ? -0.1 : 0.06, -d[1] * 0.52]), { k: 0.85 * fold })
        }
      }
      if (t < IN)
        q.B.hang('spine', [
          lerp(from[0], to[0], u),
          lerp(from[1], to[1], u) + 3.3 * u * (1 - u),
          lerp(from[2], to[2], u),
        ])
      else q.B.hang('spine', hang(Math.min(t, OFF)))
      const k = smooth(IN - 7, IN + 1, t)
      if (k) {
        const w = 1 - smooth(GO + 6, GO + 40, t),
          m = bite(Math.min(t, OFF))
        q.B.swing([0, 0, 1], k * w * (0.09 * Math.sin(t * 0.17) + 0.03 * Math.sin(t * 0.61)), m)
        for (const [n, f] of [
          ['L', 0],
          ['R', 2.4],
        ]) {
          q.B.bend('thigh' + n, [1, 0, 0], -k * w * (0.22 + 0.42 * Math.sin(t * 0.3 + f)))
          q.B.bend('shin' + n, [1, 0, 0], k * w * (0.38 + 0.36 * Math.sin(t * 0.3 + f - 1.1)))
        }
        q.B.look(m, 0.85 * k, 58)
        q.B.hand('L', m, { k })
        q.B.hand('R', q.B.at('foreL', [0, -0.1, 0.03]), { k: k * 0.92 })
      }
    },
    each(q, t, real) {
      q.world.stage.props?.flood?.dust(t < 72 ? 1 : (t >= 190 && t < GO + 6) || t >= HER ? 0.45 : 0.12, true)
      if (g && t >= IN && t < GO && !g.jammed) g.jam()
      if (g && t >= GO && g.jammed) g.spin(2.1)
      const line = [at[0], N[1] + 0.1, at[2]]
      if (t >= GO && t < 330 && !P.on) {
        P.cut(
          [
            [line, [0, 1, 0]],
            [q.B.h.body.where('root'), [1, 0, 0]],
          ],
          [
            [
              [0, -1],
              [1, 1],
            ],
            [
              [0, -1],
              [1, -1],
            ],
          ],
        )
        P.u.uEdge.value.set(0, 0.004, 0, 1)
        P.lines([1, 0])
      }
      P.u.uSoak.value.w = P.on && wet(q) ? 1 : 0
      if (P.on && !P.free) {
        P.follow()
        P.slide(1, q.B.h.body.where('root'))
      }
      if (t >= OFF && P.on && !P.free) {
        P.list.forEach((x, i) => {
          x.points = ['shin', 'foot', 'toe'].map((n) =>
            x.at.clone().set(...q.B.h.body.where(n + ((i === 0) === q.face > 0 ? 'L' : 'R'))),
          )
          x.mid.set(0, 0, 0)
          for (const p of x.points) x.mid.addScaledVector(p, 1 / 3)
          x.at.copy(x.mid)
        })
        P.push((i) => [
          [i ? -1.15 : -0.5, -1.2, 2.5 - i * 0.4],
          [2.2 + i, 0.5, i ? 1.8 : -1.5],
        ])
      }
      for (const [x, z, v] of P.update(q.dt, FLOOR).slice(0, 2))
        if (wet(q)) q.world.fx.blood?.({ at: [x, FLOOR + 0.08, z], dir: [0, 1, 0], power: Math.min(0.6, v * 0.1) })
      K.t = (K.t || 0) - real
      if (t > IN + 2 && t < OFF + 14 && K.t <= 0) {
        K.t = 0.08
        const p = q.w([N[0], N[1] + 0.02, N[2] + 0.28]),
          hard = t >= GO
        q.world.fx.sparks?.(p, [rnd(0.7), hard ? 1 : 0.5, 0.9], hard ? 1.1 : 0.7, 0.1)
        if (hard && wet(q)) q.world.fx.blood?.({ at: p, dir: [rnd(0.6), 0.8, 1], power: 1.1 })
      }
    },
    stop() {
      P.hide()
      g?.spin(1)
      home()
      s.world.stage.props?.flood?.dust(1)
    },
    shots: [
      [0, face(s, [0.95, -0.1, 0.8], [0.72, 0.02, 0.62], 33, 4)],
      [
        34,
        ({ u, r }) => {
          const c = [(a[0] + B[0]) / 2, 0, (a[1] + B[1]) / 2],
            k = ease(u) * 0.85 + r * 0.06
          return cam(
            add(c, back(lerp(66, 46, k), lerp(2.5, 3.1, smooth(0, 0.7, k)), lerp(1.5, 1.02, k))),
            add(c, [d[0] * lerp(-0.35, 0.1, k), lerp(1.36, 1.06, smooth(0, 0.7, k)), d[1] * lerp(-0.35, 0.1, k)]),
            40,
            4 - 4 * k,
          )
        },
        'both',
      ],
      [
        72,
        ({ t, s: q }) => {
          const p = q.p('b', 'spine'),
            w = smooth(72, IN, t)
          return {
            ...go(
              cam(add(p, back(30, 2.7, 0.3)), add(p, [d[0] * 0.5, 0.05, d[1] * 0.5]), 42, 7),
              cam(add(p, back(16, 2.9, -0.35)), add(p, [d[0] * 0.4, 0.1, d[1] * 0.4]), 44, -3),
              w,
            ),
            lamp: 1.7,
          }
        },
      ],
      [
        IN,
        ({ u, r }) => ({
          ...go(
            cam(C(-2.3, 1.45, -5.0), add(N, [-0.05, -0.58, 0]), 42, 4),
            cam(C(-2.5, 1.7, -5.9), add(N, [-0.02, -0.42, 0]), 40, 1),
            ease(u) + r * 0.02,
          ),
          lamp: 1.7,
        }),
      ],
      [
        152,
        ({ r }) => ({
          ...cam(add(N, [-0.95 + r * 0.1, 0.95, 1.3]), add(N, [-0.02, -0.22, 0.16]), 44, -10 + r * 3),
          lamp: 1.5,
        }),
      ],
      [
        190,
        ({ u, r }) => {
          const k = ease(u) + r * 0.02,
            p = s.p('a', 'chest')
          return go(
            cam(
              [S[0] + 0.55 * s.face * 0 + 0.3, 1.28, S[1] + 1.75],
              [p[0] - 0.45 * s.face * 1, 1.42, S[1] - 1],
              40,
              2,
              p,
            ),
            cam([S[0] + 0.22, 1.36, S[1] + 1.55], [p[0] - 0.42 * s.face, 1.5, S[1] - 1], 38, 0, p),
            k,
          )
        },
      ],
      [
        GO + 6,
        ({ u, r }) => ({
          ...go(
            cam(C(-2.5, 1.35, -5.6), add(N, [0, -0.35, 0]), 42, -4),
            cam(C(-2.75, 1.55, -5.9), add(N, [0, -0.45, 0]), 42, 2),
            ease(u) + r * 0.03,
          ),
          lamp: 1.7,
        }),
      ],
      [
        OFF - 6,
        ({ t, r }) => {
          const f = Math.max(0, t - OFF) / 60,
            y = Math.max(-0.12, N[1] - 0.55 - 1.1 * f - 4.2 * f * f),
            k = smooth(OFF, OFF + 40, t)
          return cam(
            C(-2.72 - k * 0.12, 1.55 - k * 0.2, -5.35 + k * 0.15 + r * 0.02),
            C(at[0] + 0.02 - k * 0.5, y, at[2] + 0.5 + k * 1.05),
            44 + 6 * k,
            3 - 3 * k,
          )
        },
      ],
      [
        HER,
        ({ u, r }) => {
          const p = [S[0], 1.2, S[1]]
          return high(
            s,
            go(
              cam([p[0] + 0.3, 1.22, p[2] + 1.75], [p[0] - 0.42 * s.face, 1.42, p[2] - 1], 40, 0, p),
              cam([p[0] + 0.38, 1.26, p[2] + 2.25], [p[0] - 0.42 * s.face, 1.46, p[2] - 1], 38, 0, p),
              out(u) + r * 0.01,
            ),
            cam([p[0] + 0.2, 1.1, p[2] + 2.5 + r * 0.02], [p[0], 1.04, p[2]], 40, 0, p),
          )
        },
      ],
    ],
    grade: [
      [0, { sat: 1, con: 1.02, vig: 0.36 }],
      [72, { exp: 0.92, sat: 1.05, con: 1.1, vig: 0.42 }, 'cut'],
      [190, { exp: 1, sat: 1.02, con: 1.05, vig: 0.38 }, 'cut'],
      [GO + 6, { exp: 0.9, sat: 1.08, con: 1.11, vig: 0.42 }, 'cut'],
      [HER, { exp: 1, sat: 1.04, con: 1.05, vig: 0.38 }, 'cut'],
      [404, { sat: 1.04, con: 1.03, vig: 0.38 }],
    ],
    cues: [
      [2, (q) => q.feel('a', 'rage', 0.8)],
      [
        HIT - 1,
        (q) => {
          q.inkFor(0.07)
        },
      ],
      [
        HIT,
        (q) => {
          q.feel('a', 'neutral')
          q.hit(add(q.p('a', 'footR'), [0, 0.05, 0]), 'heavy', 1)
          q.cue('whip')
          q.kick(1.2)
          q.world.stage.crowd?.('gasp', 1)
        },
      ],
      [
        IN,
        (q) => {
          q.cue('gears')
          q.cue('jam')
          q.world.director.quake(1)
          q.world.fx.sparks?.(q.w(add(N, [0, 0, 0.3])), [0, 0.6, 1], 1.4, 0.16)
        },
      ],
      [
        GO,
        (q) => {
          q.cue('grind')
          q.world.stage.crowd?.('gasp', 1)
        },
      ],
      [
        262,
        (q) => {
          q.cue('gore')
          q.world.director.quake(0.6)
        },
      ],
      [HER + 12, (q) => q.world.stage.crowd?.('cheer', 1)],
    ],
  }
}

function furnace(s) {
  s.x = clamp(s.x, -ROOM, ROOM)
  const L = (x) => (x - s.x) * s.face,
    C = (x, y, z) => [L(x), y, z],
    X = L(0.12),
    Z = -10.2,
    h = s.B.h,
    K = s.kit,
    P = (K.skin ||= new Pieces(s.world, h, { count: 1 })),
    F = (K.steel ||= new Pieces(s.world, h, { count: 7, steel: true })),
    UP = 36,
    POUR = 100,
    BACK = 196,
    KNOCK = 250,
    BURST = 322,
    home = clearing(s.world, [-2.6, 2.8], [-7.5, -5]),
    E = 1.02
  return {
    len: 390,
    stay: true,
    wide: true,
    enter: 0,
    mood: 'finish',
    deep: 0.3,
    melt: 0,
    a: [
      [
        0,
        {
          take: 'taunt_chest',
          keys: [
            [0, 34],
            [UP, 50],
          ],
          at: [0, 0, 40],
          melt: 0,
        },
      ],
      [
        UP,
        {
          take: 'a_choke',
          keys: [
            [UP, 30],
            [52, 42],
            [80, 74],
            [POUR, 84],
          ],
          at: [0, 0, 0],
          melt: 0,
        },
      ],
      [
        POUR,
        {
          take: 'a_choke',
          keys: [
            [POUR, 84],
            [150, 100],
            [BACK, 112],
          ],
          at: [X, Z + 0.92, 270],
          y: FLOOR,
          melt: 0,
        },
      ],
      [
        BACK,
        {
          take: 'jab',
          keys: [
            [BACK, 4],
            [236, 10],
            [KNOCK, 17],
            [264, 24],
          ],
          at: [0.12, 0, 0],
          melt: 0,
        },
      ],
      [
        276,
        {
          take: 'roar',
          keys: [
            [276, 2],
            [BURST, 14],
            [390, 34],
          ],
          at: [-0.18, 0.95, 96],
          melt: 0,
        },
      ],
    ],
    b: [
      [
        0,
        {
          take: 'stunned',
          keys: [
            [0, 18],
            [UP, 34],
          ],
          at: [1.1, 0, 180],
          melt: 0,
        },
      ],
      [
        UP,
        {
          take: 'v_strangle',
          keys: [
            [UP, 226],
            [58, 238],
            [POUR, 268],
          ],
          at: [0.85, 0, 180],
          melt: 0,
        },
      ],
      [
        POUR,
        {
          take: 'v_strangle',
          keys: [
            [POUR, 268],
            [124, 290],
            [150, 300],
            [390, 300],
          ],
          at: [X, Z, 90],
          melt: 0,
        },
      ],
      [
        BACK,
        {
          take: 'v_strangle',
          keys: [
            [BACK, 300],
            [390, 300],
          ],
          at: [E, 0, 180],
          melt: 0,
        },
      ],
    ],
    pace: [
      [0, 1],
      [UP, 0.9],
      [56, 0.8],
      [84, 0.8],
      [POUR, 0.8],
      [122, 0.55],
      [150, 0.5],
      [172, 0.7],
      [BACK, 0.8],
      [KNOCK - 6, 0.6],
      [KNOCK + 4, 0.7],
      [276, 0.9],
      [BURST - 4, 0.7],
      [BURST + 2, 0.22],
      [332, 0.5],
      [346, 0.85],
      [390, 1],
    ],
    holds: [
      [KNOCK, 0.2],
      [BURST, 0.16],
    ],
    fix(q, t) {
      if (t >= POUR && t < BACK) q.A.hand('R', C(0.09, 1.84, -9.97), { k: 1 })
      if (t >= 50 && t < BACK) {
        const palm = q.A.at('handR', [0.02, -0.09, 0]),
          k = smooth(50, 60, t)
        q.B.hang(
          'neck',
          add(palm, [t < POUR ? 0.05 : 0, 0.015, t < POUR ? 0 : -0.05]),
          [0.03, 0.02, 0],
          t < POUR ? k : 1,
        )
        if (t < 128) {
          const w = q.A.at('foreR', [0, -0.2, 0])
          q.B.hand('R', add(w, [0, 0, 0.04]), { k: k * 0.95 })
          q.B.hand('L', add(w, [0, 0.02, -0.05]), { k: k * 0.95 })
        }
        if (t >= POUR) q.A.look(q.B.at('head'), 0.85, 62)
      }
      if (t >= BACK) {
        const low = Math.min(q.B.at('footR')[1], q.B.at('footL')[1])
        q.B.shift([0, 0.085 - low, 0])
        const k = smooth(KNOCK - 10, KNOCK, t) * (1 - smooth(KNOCK + 5, KNOCK + 16, t))
        if (k > 0) q.A.hand('L', add(q.B.at('head'), [-0.15, 0.06, 0.02]), { k })
      }
    },
    each(q, t, real) {
      const U = F.u,
        hot = (a, b = 0, y = -99) => U.uHeat.value.set(a, b, y, F.scale),
        W = (n) => q.B.h.body.where(n),
        top = W('head')[1] + 0.22,
        low = Math.min(W('footR')[1], W('footL')[1]) - 0.12,
        front = lerp(top + 0.08, low, smooth(112, 170, t)),
        over = [
          [W('root')[0], front + 0.02, Z],
          [0, 1, 0],
        ]
      if (t >= 111 && t < BACK) {
        if (!F.on) {
          P.cut([over], [[[0, -1]]])
          F.cut([], [[]])
        }
        P.follow()
        F.follow()
        P.slide(0, over[0])
        P.u.uSoak.value.set(0.012, 0.008, 0.006, 1)
        hot(lerp(1.04, 0.8, smooth(140, BACK, t)), (K.run = (K.run || 0) + q.dt), front)
      }
      if (t >= BACK && t < BURST && K.whole !== q.key) {
        K.whole = q.key
        P.hide()
        F.cut([], [[]])
        K.wait = 2
      }
      if (t >= BACK && K.wait > 0) {
        F.follow()
        if (--K.wait === 0) {
          F.cut(CUTS(h), PARTS)
          F.lines([0, 0, 0, 0, 0])
        }
      }
      const warm = t < 111 ? 0 : t < BACK ? smooth(111, 150, t) : 0.55 * (1 - smooth(BACK, KNOCK - 10, t))
      if (warm > 0.02) {
        const p = W('chest')
        q.world.fx.lamp?.([p[0], p[1] - 0.05, p[2]], [1, 0.46, 0.13], 5.5 * warm, 4.5)
      }
      if (t >= BACK) {
        hot(lerp(0.66, 0.13, smooth(BACK, KNOCK - 6, t) ** 0.7))
        const c = smooth(KNOCK, KNOCK + 24, t)
        F.lines([c, c, c, c, c])
        U.uEdge.value.set(
          c * (1 - 0.8 * smooth(BURST + 14, BURST + 50, t)),
          0.0045,
          1,
          lerp(0.35 + 0.75 * smooth(286, BURST, t), 0.62, smooth(BURST + 6, 390, t)),
        )
      }
      if (t >= BURST && !F.free) {
        if (!F.on) F.cut(CUTS(h), PARTS)
        const m0 = W('spine')
        F.push((i, m) => {
          const v = sub(m, m0),
            l = Math.hypot(...v) || 1
          return [
            [(v[0] / l) * 3.3 - 0.5 * q.face, 1.9 + v[1] * 2.6, (v[2] / l) * 2.8 + (i % 2 ? 0.8 : -0.6)],
            [(i - 3) * 1.7, i % 2 ? 2 : -2, (3 - i) * 1.3],
          ]
        })
      }
      for (const [x, z, v] of F.update(q.dt, 0, 0.06).slice(0, 2))
        q.world.fx.sparks?.([x, 0.05, z], [0, 1, 0], Math.min(1, v * 0.2), 0.08)
      K.t = (K.t || 0) - real
      if (t > 108 && t < BACK && K.t <= 0) {
        K.t = 0.1
        q.world.fx.sparks?.([0.12, Math.min(top, front + 0.15), Z + 0.06], [rnd(0.8), 0.9, 0.8], 0.8, 0.1)
      }
      if (t >= BACK && t < BURST && K.t <= 0) {
        K.t = 0.5
        const p = W('chest')
        q.world.fx.steam?.([p[0], p[1] + 0.3, p[2]], [0, 1, 0], { amount: 0.22, seconds: 0.3, size: 0.5 })
      }
    },
    start(q) {
      K.whole = null
      K.wait = 0
      K.run = 0
      q.world.stage.props?.furnace?.heat?.(1)
    },
    stop(q) {
      P.hide()
      F.hide()
      home()
      q.world.stage.props?.furnace?.heat?.(0)
    },
    shots: [
      [0, face(s, [0.95, -0.3, 0.95], [0.74, -0.16, 0.76], 34, -5)],
      [
        UP,
        ({ t }) =>
          flow(
            [
              [UP, cam([0.35, 1.15, 3.1], [0.45, 1.2, 0], 38, 0)],
              [84, cam([0.85, 0.55, 2.8], [0.5, 1.45, 0], 44, -5)],
              [POUR, cam([0.95, 0.5, 2.7], [0.5, 1.5, 0], 44, -6)],
            ],
            t,
          ),
        'both',
      ],
      [
        POUR,
        ({ u, r }) => ({
          ...go(
            cam(C(2.35, 0.85, -8.75), C(-0.02, 1.28, -9.72), 47, 4 * s.face),
            cam(C(2.05, 1.05, -8.9), C(0.0, 1.42, -9.78), 43, 0),
            ease(u) + r * 0.015,
          ),
          lamp: 0.3,
        }),
      ],
      [
        150,
        ({ u, r }) => {
          const p = s.p('b', 'head', [0, 0.05, 0])
          return {
            ...go(
              cam(add(p, [L(0.12 + 0.75) - X, -0.05, 1.35]), add(p, [0, -0.16, 0]), 40, -5),
              cam(add(p, [L(0.12 + 0.55) - X, 0.06, 1.15]), add(p, [0, -0.1, 0]), 36, -1),
              ease(u) + r * 0.02,
            ),
            lamp: 0.2,
          }
        },
      ],
      [
        BACK,
        ({ u, r }) =>
          go(
            cam([0.5, 1.3, 3.2], [0.6, 1.1, 0], 36, 0),
            cam([0.6, 1.42, 2.4], [0.62, 1.3, 0], 32, 0),
            ease(u) + r * 0.02,
          ),
        'both',
      ],
      [
        276,
        ({ u, r }) =>
          go(
            cam([0.5, 0.95, 3.9], [0.42, 1.16, 0.3], 38, 2),
            cam([0.58, 1.0, 3.6], [0.42, 1.18, 0.3], 37, 0),
            ease(u) + r * 0.01,
          ),
        'both',
      ],
      [
        346,
        ({ u, r }) =>
          high(
            s,
            go(
              cam([0.5, 0.85, 4.2], [0.4, 1.08, 0], 36, 0),
              cam([0.45, 0.98, 4.7], [0.4, 1.05, 0], 34, 0),
              out(u) + r * 0.01,
            ),
            cam([0.52, 0.95, 5.9 + r * 0.02], [0.46, 0.42, 0], 44),
          ),
      ],
    ],
    grade: [
      [0, { sat: 1, con: 1.02, vig: 0.36 }],
      [POUR, { exp: 0.65, sat: 1.06, con: 1.1, vig: 0.34 }, 'cut'],
      [150, { exp: 0.6, sat: 1.06, con: 1.1, vig: 0.34 }, 'cut'],
      [BACK, { sat: 1, con: 1.02, vig: 0.36 }, 'cut'],
    ],
    cues: [
      [
        50,
        (q) => {
          q.cue('hook')
          q.feel('b', 'fear')
        },
      ],
      [84, (q) => q.world.stage.crowd?.('gasp', 1)],
      [
        112,
        (q) => {
          q.cue('blaze')
          q.world.director.quake(0.4)
        },
      ],
      [BACK, (q) => q.cue('silence')],
      [
        KNOCK,
        (q) => {
          q.cue('bell', 0.9)
          q.kick(0.35)
        },
      ],
      [
        BURST,
        (q) => {
          q.cue('burst')
          q.world.director.quake(1.1)
          q.kick(1)
          const p = q.p('b', 'chest')
          q.world.fx.hit?.({
            x: q.w(p)[0],
            y: p[1],
            z: p[2],
            dir: q.face,
            kind: 'solid',
            power: 0.9,
            who: q.foe,
            what: 'steel',
            scene: 'furnace',
          })
        },
      ],
      [356, (q) => q.world.stage.crowd?.('cheer', 1)],
    ],
  }
}

function breaker(s) {
  s.x = clamp(s.x, -ROOM, ROOM)
  const ram = s.world.stage.props?.hammer,
    L = (x) => (x - s.x) * s.face,
    C = (x, y, z) => [L(x), y, z],
    top = ram?.at || [3.15, 1.66, -7.5],
    T = [L(top[0]), top[1] + 0.13, top[2] + 0.06],
    home = clearing(s.world, [top[0] - 2.4, top[0] + 2.2], [-7.4, -5]),
    K = s.kit,
    P = (K.arms ||= new Pieces(s.world, s.B.h, { count: 2 })),
    slim = () => 1 - wide(s)
  const ONE = 54,
    TWO = 122,
    FLY = 138,
    LAND = 186,
    STAMP = 224,
    BLOW = STAMP + 39,
    LAST = BLOW + 52,
    SX = top[0] - 1.2,
    FRONT = top[2] + 0.57
  const Q = pair(s.A.h.anim, s.B.h.anim, 'brutal', HIS.brutal, { from: 26, at: [-0.55, 0], aim: 40 }),
    up = (turn) => pair(s.A.h.anim, s.B.h.anim, 'uppercut', HIS.uppercut, { from: 16, at: [0, 0], aim: 34, turn })
  const U = (() => {
      const u = up(0),
        a = u.v(36),
        b = u.v(58),
        d = Math.atan2(T[2] - a[1], T[0] - a[0]) - Math.atan2(b[1] - a[1], b[0] - a[0])
      return up(clamp(Math.atan2(Math.sin(d), Math.cos(d)) / RAD, -34, 34))
    })(),
    V0 = U.v(37),
    fly = unit([T[0] - V0[0], 0, T[2] - V0[1]])
  let from = null
  return {
    len: 420,
    stay: true,
    wide: true,
    enter: 0,
    mood: 'finish',
    deep: 0.3,
    melt: 0,
    a: [
      [
        0,
        {
          take: 'roar',
          keys: [
            [0, 132],
            [28, 146],
          ],
          at: [0, 0, 40],
          melt: 0,
        },
      ],
      [
        28,
        Q.A(
          [
            [28, 26],
            [ONE, 39],
            [86, 56],
          ],
          { melt: 0 },
        ),
      ],
      [
        86,
        U.A(
          [
            [86, 16],
            [110, 29],
            [TWO, 33.6],
            [FLY, 36.5],
            [156, 42],
            [LAND, 58],
          ],
          { melt: 0 },
        ),
      ],
      [
        LAND + 8,
        {
          take: 'stomp',
          keys: [
            [LAND + 8, 6],
            [STAMP - 12, 18],
            [STAMP, 28],
            [STAMP + 32, 36],
            [420, 54],
          ],
          at: [L(SX), -3.4, 90],
          melt: 0,
        },
      ],
      [
        LAST,
        {
          take: 'win_box',
          keys: [
            [LAST, 8],
            [420, 62],
          ],
          at: [L(SX + 0.1), -3.3, 84],
          melt: 0,
        },
      ],
    ],
    b: [
      [
        0,
        {
          take: 'stunned',
          keys: [
            [0, 18],
            [28, 30],
          ],
          at: [1.2, 0, 180],
          melt: 0,
        },
      ],
      [
        28,
        Q.V(
          [
            [28, 26],
            [ONE, 39],
            [86, 56],
          ],
          { melt: 0, way: (t) => [0.05 + 0.1 * smooth(ONE - 3, ONE + 1, t), 0] },
        ),
      ],
      [
        86,
        U.V(
          [
            [86, 16],
            [110, 29],
            [TWO, 33.6],
            [FLY, 36.5],
            [160, 45],
            [LAND - 2, 57],
            [LAND + 12, 70],
            [LAND + 30, 84],
            [420, 96],
          ],
          { melt: 0 },
        ),
      ],
    ],
    pace: [
      [0, 1],
      [28, 0.95],
      [48, 0.5],
      [ONE, 0.1],
      [62, 0.22],
      [74, 0.9],
      [112, 0.9],
      [118, 0.5],
      [TWO, 0.1],
      [131, 0.2],
      [FLY, 0.5],
      [146, 0.75],
      [LAND - 8, 0.75],
      [LAND, 0.4],
      [LAND + 10, 0.9],
      [STAMP, 0.8],
      [BLOW - 14, 0.8],
      [BLOW - 4, 0.45],
      [BLOW, 0.35],
      [BLOW + 8, 0.7],
      [LAST, 0.8],
      [420, 1],
    ],
    holds: [
      [ONE, 0.24],
      [TWO, 0.26],
      [LAND, 0.12],
      [STAMP, 0.08],
      [BLOW, 0.24],
    ],
    fix(q, t) {
      if (t < 86) knee(q, smooth(43, 51, t) * (1 - smooth(60, 74, t)))
      if (t >= 86 && t < FLY) {
        const k = smooth(TWO - 7, TWO - 0.5, t) * (1 - smooth(TWO + 2, TWO + 9, t))
        if (k > 0) q.A.hand('R', add(q.B.at('head'), [-0.05, -0.1, 0.03]), { k })
      }
      if (t < FLY) {
        from = null
        return
      }
      from ||= q.B.at('spine')
      const u = clamp((t - FLY) / (LAND - FLY)),
        down = smooth(LAND - 2, LAND + 16, t)
      const at =
        u < 1 ? [lerp(from[0], T[0], u), lerp(from[1], T[1], u) + 3.9 * u * (1 - u), lerp(from[2], T[2], u)] : T
      q.B.hang('spine', at)
      q.B.swing([0, 1, 0], Math.PI * ease(clamp(u * 1.15)), at)
      if (down > 0)
        for (const [n, k] of [
          ['L', -1],
          ['R', 1],
        ])
          q.B.hand(
            n,
            [
              T[0] + 0.3 * k + 0.03 * Math.sin(t * 0.09 + k),
              lerp(T[1] - 0.02, T[1] - 0.34, smooth(LAND + 4, LAND + 24, t)),
              FRONT + 0.14,
            ],
            { k: down },
          )
    },
    each(q, t, real) {
      const b = q.body('b'),
        one = smooth(ONE - 4, ONE + 1, t) * (1 - smooth(70, 80, t)),
        two = (t < TWO + 1 ? 0 : 1) * (1 - smooth(FLY - 4, FLY, t)),
        x = Math.max(one, two)
      if (x > 0 || K.x > 0) b.xray?.(x, t < 104 ? 'chest' : 'head')
      K.x = x
      if (t >= ONE && !K.one) {
        K.one = true
        b.crack?.('chest', 1)
      }
      if (t >= TWO && !K.two) {
        K.two = true
        b.crack?.('head', 0.45)
      }
      if (ram && t >= 28 && !K.up) {
        K.up = true
        ram.lift()
      }
      if (ram && t >= STAMP && K.up !== 'gone') {
        K.up = 'gone'
        ram.drop()
      }
      if (t >= BLOW && !P.on && !P.free) {
        const c = (x) => [top[0] + x, top[1], FRONT]
        P.cut(
          [
            [c(0), [0, 0, 1]],
            [c(-0.15), [1, 0, 0]],
            [c(0.15), [1, 0, 0]],
          ],
          [
            [
              [0, 1],
              [1, -1],
            ],
            [
              [0, 1],
              [2, 1],
            ],
          ],
        )
        P.u.uEdge.value.set(0, 0.004, 0, 1)
        P.push((i) => [
          [i ? 0.4 : 0.05, -2.1, i ? 0.35 : 0.95],
          [3.4 - i, rnd(0.8), i ? -2.6 : 1.6],
        ])
        if (wet(q)) P.u.uSoak.value.w = 1
      }
      K.t = (K.t || 0) - real
      if (t > BLOW && t < BLOW + 30 && K.t <= 0 && wet(q)) {
        K.t = 0.05
        const k = 1 - (t - BLOW) / 34
        q.world.fx.blood?.({
          at: [top[0] + rnd(0.5), top[1] - 0.03, FRONT + 0.03],
          dir: [rnd(0.5), 0.3 * k, 1],
          power: 1.1 * k,
        })
      }
      for (const [px, pz, v] of P.update(q.dt, FLOOR).slice(0, 2))
        if (wet(q)) q.world.fx.blood?.({ at: [px, FLOOR + 0.08, pz], dir: [0, 1, 0], power: Math.min(0.6, v * 0.1) })
    },
    start() {
      K.up = K.one = K.two = false
      K.x = 0
    },
    stop(q) {
      P.hide()
      q.body('b').group.visible = true
      q.body('b').xray?.(0)
      home()
      if (ram && K.up === true) ram.drop()
    },
    shots: [
      [0, face(s, [0.95, -0.34, 0.95], [0.74, -0.2, 0.76], 34, 5)],
      [
        28,
        ({ t, s: q, r }) => {
          const c = q.p('b', 'chest')
          return go(
            cam([c[0] - 0.6, 1.05, 3.2], [c[0] - 0.25, 1.1, 0], 38, 2),
            cam([c[0] - 0.15, 1.05, 2.15], add(c, [-0.12, -0.02, 0]), 36, -4),
            smooth(30, ONE, t) + r * 0.01,
          )
        },
        'both',
      ],
      [
        ONE + 1,
        ({ t, u, s: q, r }) => {
          const c = q.p('b', 'chest')
          const k = smooth(66, 84, t)
          return {
            ...go(
              go(
                cam(add(c, [0.3, 0.06, 1.15]), add(c, [-0.02, -0.04, 0]), 34, 7),
                cam(add(c, [0.1, 0.0, 0.95]), add(c, [0, -0.05, 0]), 32, 2),
                ease(u) + r * 0.01,
              ),
              cam(add(c, [0.05, 0.2, 3.0]), add(c, [-0.15, 0.28, 0]), 38, -2),
              k,
            ),
            lamp: 0.8 * (1 - k),
          }
        },
      ],
      [
        86,
        ({ t, r }) => {
          const w = slim()
          return go(
            cam([0.75, 0.6, 2.9 + 1.5 * w], [0.55, 1.05, 0], 40, -6),
            cam([0.85, 0.8, 2.15 + 1.4 * w], [0.75, 1.25, 0], 38, 3),
            smooth(90, TWO, t) + r * 0.01,
          )
        },
        'both',
      ],
      [
        TWO + 1,
        ({ u, s: q, r }) => {
          const c = q.p('b', 'head', [0.02, 0.04, 0]),
            a = q.p('a', 'waist'),
            w = Math.atan2(a[2] - c[2], a[0] - c[0]) - 0.58,
            d = [Math.cos(w), 0, Math.sin(w)],
            from_ = (k, y) => add(c, [d[0] * k, y, d[2] * k])
          return {
            ...go(
              cam(from_(1.12, -0.12), add(c, [0, -0.04, 0]), 34, -7),
              cam(from_(0.92, -0.02), add(c, [0, 0.02, 0]), 33, -2),
              ease(u) + r * 0.01,
            ),
            lamp: 0.8,
          }
        },
      ],
      [
        FLY,
        ({ t, s: q, r }) => {
          const p = q.p('b', 'spine'),
            u = smooth(FLY, LAND, t),
            on = (k, y) => [V0[0] + fly[0] * k, y, V0[1] + fly[2] * k]
          return go(
            cam(on(-3.3, 0.72), mix3(p, T, 0.15), 46, 4),
            cam(on(1.7, 1.25), mix3(p, T, 0.5), 34, -1),
            u + r * 0.01,
          )
        },
      ],
      [
        LAND - 1,
        ({ u, r }) =>
          go(
            cam(C(top[0] - 0.85, 1.5, -4.95), add(T, [0, 0.1, 0.2]), 42, 5),
            cam(C(top[0] - 0.7, 1.42, -5.15), add(T, [0, 0.02, 0.2]), 40, 2),
            out(u) + r * 0.02,
          ),
      ],
      [
        LAND + 14,
        ({ u, r }) => {
          const f = C(SX, 0.1, -3.4)
          return {
            ...go(
              cam([f[0] + 0.75, 0.2, f[2] + 1.6], [f[0], 0.42, f[2] + 0.1], 40, -4),
              cam([f[0] + 0.6, 0.14, f[2] + 1.35], [f[0], 0.3, f[2] + 0.1], 40, 0),
              ease(u) + r * 0.02,
            ),
            lamp: 0.12,
          }
        },
      ],
      [
        STAMP + 8,
        ({ t, r }) =>
          go(
            cam(C(top[0] - 0.6, 1.28, -5.0), add(T, [0, 0.55, 0]), 46, 3),
            cam(C(top[0] - 0.42, 1.34, -5.3), add(T, [0, 0.08, 0.1]), 38, 0),
            smooth(STAMP + 8, BLOW - 2, t) + r * 0.02,
          ),
      ],
      [
        BLOW + 8,
        ({ u, r }) => {
          const x = top[0] - 0.42 * slim()
          return {
            ...go(
              cam(C(x - 0.75, FLOOR + 0.22, -4.75), C(x, 0.62, -6.7), 42, -3),
              cam(C(x - 0.62, FLOOR + 0.2, -4.95), C(x + 0.02, FLOOR + 0.3, -6.3), 38, 0),
              ease(clamp(u * 1.9)) + r * 0.02,
            ),
            lamp: 0.25,
          }
        },
      ],
      [
        LAST,
        ({ u, r }) => {
          const f = C(SX + 0.1, 1.2, -3.3),
            o = 0.4 * s.face * wide(s)
          return go(
            cam([f[0] + 0.3, 0.85, f[2] + 2.6], [f[0] + o, 1.45, f[2] - 1], 44, 1, f),
            cam([f[0] + 0.35, 0.95, f[2] + 3.2], [f[0] + o, 1.58, f[2] - 1], 42, 0, f),
            out(u) + r * 0.01,
          )
        },
      ],
    ],
    grade: [
      [0, { sat: 1, con: 1.02, vig: 0.36 }],
      [ONE, { sat: 0.72, con: 1.04, vig: 0.42 }],
      [80, { sat: 1, con: 1.02, vig: 0.36 }],
      [TWO, { sat: 0.72, con: 1.04, vig: 0.42 }],
      [FLY, { sat: 1, con: 1.02, vig: 0.36 }],
      [BLOW, { sat: 1.05, con: 1.03, vig: 0.38 }],
    ],
    cues: [
      [
        ONE,
        (q) => {
          q.hit(q.p('b', 'spine', [0.1, 0.05, 0]), 'heavy', 0.9)
          q.cue('snap')
          q.kick(1)
          q.feel('b', 'pain')
        },
      ],
      [
        TWO,
        (q) => {
          q.hit(q.p('b', 'head', [0.06, -0.06, 0]), 'heavy', 0.9)
          q.cue('snap')
          q.kick(1)
          q.feel('b', 'pain')
        },
      ],
      [
        FLY,
        (q) => {
          q.cue('whip')
          q.world.stage.crowd?.('gasp', 1)
        },
      ],
      [
        LAND,
        (q) => {
          q.cue('press', 2)
          q.world.director.quake(1)
          q.world.fx.sparks?.(q.w(add(T, [0, -0.12, 0.25])), [0, 0.8, 1], 1, 0.1)
          q.world.fx.steam?.(q.w(add(T, [0, -0.05, 0.15])), [0, 1, 0.2], { amount: 0.9, seconds: 1.1, size: 1 })
        },
      ],
      [
        STAMP,
        (q) => {
          const p = q.p('a', 'footR')
          q.cue('stomp')
          q.cue('latch')
          q.world.director.quake(1)
          q.world.fx.dust({ x: q.w(p)[0], z: p[2], dir: 0, power: 0.7, kind: 'land' })
        },
      ],
      [
        BLOW,
        (q) => {
          q.cue('boom')
          q.cue('gore')
          q.world.director.quake(1.8)
          const w = q.w(T)
          for (let i = 0; i < 9; i++)
            if (wet(q))
              q.world.fx.blood?.({
                at: [w[0] + (i - 4) * 0.11, w[1] - 0.1, FRONT + 0.04],
                dir: [(i - 4) * 0.3, 0.35 + 0.1 * (i % 3), 1],
                power: 1.4,
              })
          q.world.fx.sparks?.([w[0], w[1] - 0.1, FRONT + 0.04], [0, 0.5, 1], 1.4, 0.2)
          q.world.fx.steam?.([w[0], w[1], FRONT], [0, 0.6, 1], { amount: 1, seconds: 1.4, size: 1.3 })
        },
      ],
      [LAST + 8, (q) => q.world.stage.crowd?.('cheer', 1)],
    ],
  }
}

export const FINISH = { cuts, gears, furnace, breaker }
