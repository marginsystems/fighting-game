import type { Vec3 } from '../math.ts'
import type { Scene, RecordedSpec } from './scene.ts'
import { recorded } from './scene.ts'
import { cam, go, ease, out } from './shots.ts'
import { travel } from './takes.ts'
import { Pieces, clearing } from './recorded_pieces.ts'
import { lerp, smooth, clamp, add, RAD } from '../math.ts'
import { ROOM, FLOOR, way, face, high, wet, rnd } from './finish_helpers.ts'

export function gears(s: Scene): RecordedSpec {
  s.x = clamp(s.x, -ROOM, ROOM)
  const g = s.world.stage.props?.gears,
    at = g?.at || [-2.98, 2.52, -8.75],
    L = (x: number) => (x - s.x) * s.face,
    C = (x: number, y: number, z: number): Vec3 => [L(x), y, z],
    N = C(at[0], at[1], at[2]),
    H = Math.atan2(N[2], N[0] - 0.4) / RAD,
    d = way(H),
    her = recorded(s.A.h).anim,
    K = s.kit,
    P = (K.pieces ||= new Pieces(s.world, recorded(s.B.h), { count: 2 }))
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
  let from: Vec3 | null = null
  const back = (turn: number, far: number, y: number) => {
    const w = way(H + 180 + turn)
    return [w[0] * far, y, w[1] * far]
  }
  const lift = (t: number) =>
      0.05 * smooth(IN + 14, IN + 18, t) +
      0.05 * smooth(IN + 44, IN + 47, t) +
      0.06 * smooth(IN + 72, IN + 75, t) +
      1.4 * smooth(GO, OFF, t) ** 1.2,
    bite = (t: number) => [N[0] + 0.03, N[1] + 0.06 + (t > GO ? lift(t) - lift(GO) : 0), N[2] + 0.06]
  const hang = (t: number) => {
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
    fix(q, t: number) {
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
        const legs: [string, number][] = [
          ['L', 0],
          ['R', 2.4],
        ]
        for (const [n, f] of legs) {
          q.B.bend('thigh' + n, [1, 0, 0], -k * w * (0.22 + 0.42 * Math.sin(t * 0.3 + f)))
          q.B.bend('shin' + n, [1, 0, 0], k * w * (0.38 + 0.36 * Math.sin(t * 0.3 + f - 1.1)))
        }
        q.B.look(m, 0.85 * k, 58)
        q.B.hand('L', m, { k })
        q.B.hand('R', q.B.at('foreL', [0, -0.1, 0.03]), { k: k * 0.92 })
      }
    },
    each(q, t: number, real: number) {
      q.world.stage.props?.flood?.dust(t < 72 ? 1 : (t >= 190 && t < GO + 6) || t >= HER ? 0.45 : 0.12, true)
      if (g && t >= IN && t < GO && !g.jammed) g.jam()
      if (g && t >= GO && g.jammed) g.spin(2.1)
      const line = [at[0], N[1] + 0.1, at[2]]
      if (t >= GO && t < 330 && !P.on) {
        P.cut(
          [
            [line, [0, 1, 0]],
            [recorded(q.B.h).body.where('root'), [1, 0, 0]],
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
        P.slide(1, recorded(q.B.h).body.where('root'))
      }
      if (t >= OFF && P.on && !P.free) {
        P.list.forEach((x, i: number) => {
          x.points = ['shin', 'foot', 'toe'].map((n) =>
            x.at.clone().fromArray(recorded(q.B.h).body.where(n + ((i === 0) === q.face > 0 ? 'L' : 'R'))),
          )
          x.mid.set(0, 0, 0)
          for (const p of x.points) x.mid.addScaledVector(p, 1 / 3)
          x.at.copy(x.mid)
        })
        P.push((i: number) => [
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
          const p: Vec3 = [S[0], 1.2, S[1]]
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
        (q: Scene) => {
          q.inkFor(0.07)
        },
      ],
      [
        HIT,
        (q: Scene) => {
          q.feel('a', 'neutral')
          q.hit(add(q.p('a', 'footR'), [0, 0.05, 0]), 'heavy', 1)
          q.cue('whip')
          q.kick(1.2)
          q.world.stage.crowd?.('gasp', 1)
        },
      ],
      [
        IN,
        (q: Scene) => {
          q.cue('gears')
          q.cue('jam')
          q.world.director.quake(1)
          q.world.fx.sparks?.(q.w(add(N, [0, 0, 0.3])), [0, 0.6, 1], 1.4, 0.16)
        },
      ],
      [
        GO,
        (q: Scene) => {
          q.cue('grind')
          q.world.stage.crowd?.('gasp', 1)
        },
      ],
      [
        262,
        (q: Scene) => {
          q.cue('gore')
          q.world.director.quake(0.6)
        },
      ],
      [HER + 12, (q) => q.world.stage.crowd?.('cheer', 1)],
    ],
  }
}
