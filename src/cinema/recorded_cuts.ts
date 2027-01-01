import type { Span } from '../sim/types.ts'
import type { Scene, RecordedSpec, Cue } from './scene.ts'
import { recorded } from './scene.ts'
import type { Vec3 } from '../math.ts'
import { cam, go, ease, out } from './shots.ts'
import { canCircle, passes } from './circle.ts'
import { Pieces } from './recorded_pieces.ts'
import { blade, inHand } from './props.ts'
import { lerp, smooth, clamp, add, mad, unit, dot, cross, mix3, RAD } from '../math.ts'
import { CUT, ROOM, way, face, CUTS, PARTS, high, wet } from './finish_helpers.ts'
import type { TakeKey } from './takes.ts'

export function cuts(s: Scene): RecordedSpec {
  s.x = clamp(s.x, -ROOM, ROOM)
  const X = 1.2,
    h = recorded(s.B.h),
    K = s.kit,
    P = (K.pieces ||= new Pieces(s.world, h, { count: 7 })),
    knife = (K.knife ||= blade(0.27, 0.03)),
    CALM = 186,
    OPEN = 212,
    RISE = OPEN + 36,
    SIDE = 0.92
  const circle = canCircle(s.world)
  if (circle) s.x = clamp(s.x + s.face * X, -0.75, 0.75) - s.face * X
  const DASH: [number, number, number, string, number, number, number, number][] = [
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
    LINE = (i: number) => 150 + i * 9
  const dash = DASH.map(([t0, t1, a, take, f0, f1], i): TakeKey => {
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
        way: (t: number) => [d[0] * v * (t - t0), d[1] * v * (t - t0)],
      },
    ]
  })
  const tip = (g: (typeof RUN)[number], c: Vec3, m: number): Vec3 => {
    const [, y, n] = CUT[g.k],
      l = clamp(m, -0.34, 0.34),
      deep = g.k ? 0.05 : 0.1
    return [
      c[0] + g.d[0] * m + g.r[0] * deep,
      c[1] + y + (g.k === 3 ? 0.1 + l * 0.9 : (-(n[0] * g.d[0] + n[2] * g.d[1]) * l) / n[1]),
      c[2] + g.d[1] * m + g.r[1] * deep,
    ]
  }
  const fist = (b: Vec3, p: Vec3) => {
    const z = unit(mad(p, b, -dot(p, b))).map((v) => -v),
      o = cross(z, b),
      x = add(
        b.map((v: number) => v * Math.cos(0.5)),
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
    holds: [...DASH.map(([a, b, , , , , , rest]): Span => [(a + b) / 2, rest]), [OPEN, 0.22]],
    fix(q, t: number) {
      for (const g of RUN)
        if (t > g.on) {
          const turns: [string, number][] = [
              ['neck', 13],
              ['chest', 9],
              ['waist', 7],
              ['root', 0],
              ['root', 3],
            ],
            [bone, a] = turns[g.k],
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
    each(q, t: number) {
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
        (q: Scene) => {
          q.world.fx.rain?.(0, { amount: 1 })
          q.cue('drops')
          q.feel('a', 'rage', 0.85)
        },
      ],
      [
        33,
        (q: Scene) => {
          q.world.fx.rain?.(1, { amount: 1 })
          q.cue('freeze')
        },
      ],
      ...RUN.map((g): Cue => [
        g.on,
        (q: Scene) => {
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
      ...RUN.map((_, i): Cue => [LINE(i), (q) => q.cue('line')]),
      [132, (q) => q.feel('a', 'neutral')],
      [
        CALM - 4,
        (q: Scene) => {
          q.cue('silence', 0, { time: 0.8 })
          q.feel('a', 'shut', 0.92)
        },
      ],
      [
        OPEN,
        (q: Scene) => {
          q.world.fx.rain?.(0, { amount: 1, red: wet(q) ? 1 : 0 })
          q.cue('open')
          q.cue('gore')
          q.world.stage.crowd?.('gasp', 1)
          q.kick(0.8)
          const sprays: [string, Vec3][] = [
            ['neck', [-0.3, 1, 0.4]],
            ['chest', [0.8, 0.5, 0.5]],
            ['spine', [-0.7, 0.4, 0.6]],
            ['thighR', [0.4, 0.3, 0.9]],
            ['shinL', [-0.4, 0.3, -0.6]],
          ]
          for (const [n, d] of sprays) q.blood(q.p('b', n), d, 1.3)
        },
      ],
      [OPEN + 20, (q) => q.feel('a', 'neutral')],
      [RISE + 40, (q) => q.world.stage.crowd?.('cheer', 1)],
    ],
  }
}
