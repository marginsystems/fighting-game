import type { Vec3 } from '../math.ts'
import type { Scene, RecordedSpec } from './scene.ts'
import { recorded } from './scene.ts'
import { cam, go, ease, out, wide } from './shots.ts'
import { pair } from './takes.ts'
import { Pieces, clearing } from './recorded_pieces.ts'
import { lerp, smooth, clamp, add, unit, mix3, RAD } from '../math.ts'
import { FIT as HIS, knee } from './recorded_mako.ts'
import { ROOM, FLOOR, face, wet, rnd } from './finish_helpers.ts'

export function breaker(s: Scene): RecordedSpec {
  s.x = clamp(s.x, -ROOM, ROOM)
  const ram = s.world.stage.props?.hammer,
    L = (x: number) => (x - s.x) * s.face,
    C = (x: number, y: number, z: number): Vec3 => [L(x), y, z],
    top = ram?.at || [3.15, 1.66, -7.5],
    T = [L(top[0]), top[1] + 0.13, top[2] + 0.06],
    home = clearing(s.world, [top[0] - 2.4, top[0] + 2.2], [-7.4, -5]),
    K = s.kit,
    P = (K.arms ||= new Pieces(s.world, recorded(s.B.h), { count: 2 })),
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
  const Q = pair(recorded(s.A.h).anim, recorded(s.B.h).anim, 'brutal', HIS.brutal, {
      from: 26,
      at: [-0.55, 0],
      aim: 40,
    }),
    up = (turn: number) =>
      pair(recorded(s.A.h).anim, recorded(s.B.h).anim, 'uppercut', HIS.uppercut, {
        from: 16,
        at: [0, 0],
        aim: 34,
        turn,
      })
  const U = (() => {
      const u = up(0),
        a = u.v(36),
        b = u.v(58),
        d = Math.atan2(T[2] - a[1], T[0] - a[0]) - Math.atan2(b[1] - a[1], b[0] - a[0])
      return up(clamp(Math.atan2(Math.sin(d), Math.cos(d)) / RAD, -34, 34))
    })(),
    V0 = U.v(37),
    fly = unit([T[0] - V0[0], 0, T[2] - V0[1]])
  let from: Vec3 | null = null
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
          { melt: 0, way: (t: number) => [0.05 + 0.1 * smooth(ONE - 3, ONE + 1, t), 0] },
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
    fix(q, t: number) {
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
      const hands: [string, number][] = [
        ['L', -1],
        ['R', 1],
      ]
      if (down > 0)
        for (const [n, k] of hands)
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
    each(q, t: number, real: number) {
      const b = q.body('b'),
        one = smooth(ONE - 4, ONE + 1, t) * (1 - smooth(70, 80, t)),
        two = (t < TWO + 1 ? 0 : 1) * (1 - smooth(FLY - 4, FLY, t)),
        x = Math.max(one, two)
      if (x > 0 || (K.x ?? 0) > 0) b.xray?.(x, t < 104 ? 'chest' : 'head')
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
        const c = (x: number) => [top[0] + x, top[1], FRONT]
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
        P.push((i: number) => [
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
            from_ = (k: number, y: number) => add(c, [d[0] * k, y, d[2] * k])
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
            on = (k: number, y: number): Vec3 => [V0[0] + fly[0] * k, y, V0[1] + fly[2] * k]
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
        (q: Scene) => {
          q.hit(q.p('b', 'spine', [0.1, 0.05, 0]), 'heavy', 0.9)
          q.cue('snap')
          q.kick(1)
          q.feel('b', 'pain')
        },
      ],
      [
        TWO,
        (q: Scene) => {
          q.hit(q.p('b', 'head', [0.06, -0.06, 0]), 'heavy', 0.9)
          q.cue('snap')
          q.kick(1)
          q.feel('b', 'pain')
        },
      ],
      [
        FLY,
        (q: Scene) => {
          q.cue('whip')
          q.world.stage.crowd?.('gasp', 1)
        },
      ],
      [
        LAND,
        (q: Scene) => {
          q.cue('press', 2)
          q.world.director.quake(1)
          q.world.fx.sparks?.(q.w(add(T, [0, -0.12, 0.25])), [0, 0.8, 1], 1, 0.1)
          q.world.fx.steam?.(q.w(add(T, [0, -0.05, 0.15])), [0, 1, 0.2], { amount: 0.9, seconds: 1.1, size: 1 })
        },
      ],
      [
        STAMP,
        (q: Scene) => {
          const p = q.p('a', 'footR')
          q.cue('stomp')
          q.cue('latch')
          q.world.director.quake(1)
          q.world.fx.dust({ x: q.w(p)[0], z: p[2], dir: 0, power: 0.7, kind: 'land' })
        },
      ],
      [
        BLOW,
        (q: Scene) => {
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
