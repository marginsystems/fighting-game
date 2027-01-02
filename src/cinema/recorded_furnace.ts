import type { Vec3 } from '../math.ts'
import type { Scene, RecordedSpec } from './scene.ts'
import { recorded } from './scene.ts'
import { cam, go, ease, out, flow } from './shots.ts'
import { Pieces, clearing } from './recorded_pieces.ts'
import { lerp, smooth, clamp, add, sub } from '../math.ts'
import { staging } from './furnace_grip.ts'
import { BEAT, rock } from './furnace_beat.ts'
import { ROOM, face, CUTS, PARTS, high as above, rnd } from './finish_helpers.ts'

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
    { up: UP, pour: POUR, back: BACK, knock: KNOCK, burst: BURST } = BEAT,
    home = clearing(s.world, [-2.6, 2.8], [-7.5, -5]),
    E = 1.02,
    G = staging(recorded(s.A.h), h, C(0.12, 0, Z + 0.12), E - 0.05),
    [M, , N] = G.mid,
    [low, high] = G.span,
    far = (high - low) * 2.12,
    mid = (high + low) / 2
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
      ...G.a,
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
      ...G.b,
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
      G.fix(q.A, q.B, t)
    },
    each(q, t: number, real: number) {
      const U = F.u,
        hot = (a: number, b = 0, y = -99) => U.uHeat.value.set(a, b, y, F.scale),
        W = (n: string) => h.body.where(n),
        top = W('head')[1] + 0.22,
        sole = Math.min(W('footR')[1], W('footL')[1]) - 0.12,
        front = lerp(top + 0.08, sole, smooth(112, 170, t)),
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
      if (t >= BACK && t < BURST && F.on && !F.free && !K.wait) {
        const r = rock(t),
          c = q.w(G.pivot)
        for (const x of F.list) {
          const dx = x.mid.x - c[0],
            dy = x.mid.y - c[1],
            a = -r * q.face
          x.q.set(0, 0, Math.sin(a / 2), Math.cos(a / 2))
          x.at.set(c[0] + dx * Math.cos(a) - dy * Math.sin(a), c[1] + dx * Math.sin(a) + dy * Math.cos(a), x.mid.z)
          F.place(x)
        }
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
        for (const x of F.list) {
          x.q.identity()
          x.at.copy(x.mid)
        }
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
              [UP, cam([M - 0.3, 1.05, 4.05 + N], [M - 0.05, 0.94, N], 40, 0)],
              [55, cam([M - 0.22, 1.02, 3.95 + N], [M - 0.04, 0.95, N], 40, -0.5)],
              [86, cam([M + 0.1, 0.85, far + N], [M, mid, N], 42, -3)],
              [POUR, cam([M + 0.25, 0.8, far - 0.05 + N], [M, mid + 0.02, N], 42, -4)],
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
            cam([0.55, 1.3, 3.3], [0.6, 1.1, 0], 36, 0),
            cam([0.62, 1.4, 2.7], [0.64, 1.25, 0], 33, 0),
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
          above(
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
