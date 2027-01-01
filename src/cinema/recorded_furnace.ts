import type { Vec3 } from '../math.ts'
import type { Scene, RecordedSpec } from './scene.ts'
import { recorded } from './scene.ts'
import { cam, go, ease, out, flow } from './shots.ts'
import { Pieces, clearing } from './recorded_pieces.ts'
import { lerp, smooth, clamp, add, sub } from '../math.ts'
import { ROOM, FLOOR, face, CUTS, PARTS, high, rnd } from './finish_helpers.ts'

export function furnace(s: Scene): RecordedSpec {
  s.x = clamp(s.x, -ROOM, ROOM)
  const L = (x: number) => (x - s.x) * s.face,
    C = (x: number, y: number, z: number): Vec3 => [L(x), y, z],
    X = L(0.12),
    Z = -10.2,
    h = recorded(s.B.h),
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
    fix(q, t: number) {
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
    each(q, t: number, real: number) {
      const U = F.u,
        hot = (a: number, b = 0, y = -99) => U.uHeat.value.set(a, b, y, F.scale),
        W = (n: string) => h.body.where(n),
        top = W('head')[1] + 0.22,
        low = Math.min(W('footR')[1], W('footL')[1]) - 0.12,
        front = lerp(top + 0.08, low, smooth(112, 170, t)),
        over: [Vec3, Vec3] = [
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
      if (t >= BACK && K.wait && K.wait > 0) {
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
        F.push((i: number, m) => {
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
        (q: Scene) => {
          q.cue('hook')
          q.feel('b', 'fear')
        },
      ],
      [84, (q) => q.world.stage.crowd?.('gasp', 1)],
      [
        112,
        (q: Scene) => {
          q.cue('blaze')
          q.world.director.quake(0.4)
        },
      ],
      [BACK, (q) => q.cue('silence')],
      [
        KNOCK,
        (q: Scene) => {
          q.cue('bell', 0.9)
          q.kick(0.35)
        },
      ],
      [
        BURST,
        (q: Scene) => {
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
