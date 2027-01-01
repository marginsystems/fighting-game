import type { Cuts } from '../fighter/shared/slice_types.ts'
import { MAKO_STAGGER } from '../anim/mako_poses.ts'
import type { Vec3 } from '../math.ts'
import type { ScenePose } from './track.ts'
import { classic } from './scene.ts'
import type { Scene, SceneSpec, Cue } from './scene.ts'
import { cam, go, ease, out, follow, wide } from './shots.ts'
import { lerp, smooth, add, sub, len, clamp, mix3, unit, cross } from '../math.ts'
import { blade, inHand } from './props.ts'
import { walk, curve } from './track.ts'
import { Drops } from './drops.ts'

const X = 1.35,
  STILL = 62,
  FROM = 100,
  TO = 430,
  CLICK = 474,
  APART = 492
const path = curve([
  [0, 0],
  [0.5, 0.46],
  [1.2, 0.9],
  [1.95, 0.72],
  [2.26, 0],
  [1.88, -0.58],
  [1.32, -0.66],
  [0.88, -0.52],
  [0.1, -0.12],
  [-1.15, 0.3],
])
type Tendon = [bone: string, off: Vec3]
type Plane = [...Tendon, axis: Partial<Record<'along' | 'up' | 'side' | 'x', number>>]
type Stroke = [start: number, end: number, hand: 'L' | 'R', from: Tendon, to: Tendon, cuts: number[]]
const PLANES: Plane[] = [
  ['chest', [0.02, -0.1, 0], { up: 0.72, side: -0.66, x: 0.18 }],
  ['armR', [0, -0.17, 0], { along: 0.92, up: 0.12, x: 0.3 }],
  ['foreR', [0, -0.13, 0], { along: 0.96, x: -0.22 }],
  ['waist', [0, 0.05, 0], { up: 0.93, side: 0.3, x: -0.2 }],
  ['thighL', [0, -0.22, 0], { up: 0.9, side: 0.34, x: 0.24 }],
  ['armL', [0, -0.24, 0], { along: 0.95, up: -0.1, side: 0.2 }],
  ['shinR', [0, -0.16, 0], { up: 0.94, side: -0.22, x: -0.24 }],
  ['neck', [0, 0.055, 0], { up: 0.95, x: -0.2, side: 0.18 }],
]
const STROKES: Stroke[] = [
  [150, 168, 'L', ['chest', [0.1, 0.02, 0.14]], ['waist', [0.04, 0.02, 0.15]], [0]],
  [176, 190, 'L', ['armR', [0.02, 0.03, 0.05]], ['armR', [0, -0.2, 0.05]], [1]],
  [197, 212, 'L', ['foreR', [0, -0.02, 0.03]], ['handR', [0, 0, 0.03]], [2]],
  [222, 250, 'L', ['chest', [-0.13, 0.16, 0.14]], ['waist', [-0.13, 0.09, -0.14]], [3]],
  [290, 302, 'L', ['thighL', [-0.07, -0.12, -0.09]], ['thighL', [0.04, -0.16, -0.09]], [4]],
  [305, 315, 'L', ['armL', [-0.02, -0.05, -0.05]], ['handL', [0, -0.02, -0.02]], [5]],
  [318, 324, 'L', ['chest', [0.08, 0.02, -0.12]], ['chest', [0.1, 0.1, -0.04]], [6]],
  [327, 338, 'L', ['neck', [0.05, 0.05, -0.06]], ['neck', [0.08, 0.06, -0.03]], [7]],
]

export function cuts(s: Scene): SceneSpec {
  const kit = s.kit,
    knives = (kit.knives ||= [blade(), blade()]),
    rain = (kit.drops ||= new Drops()),
    body = classic(s.B.h).body,
    gore = s.gore,
    big = s.foe === 'mako' ? 1.12 : 1
  let lines: Cuts | null = null
  const planes = () =>
    PLANES.map(([bone, off, w]) => {
      const at = s.B.at(
          bone,
          off.map((n: number) => n * big),
        ),
        k = w.along ? unit(sub(at, s.B.at(bone, [off[0], off[1] - 0.1, off[2]]))) : [0, 0, 0]
      return {
        at: s.w(at),
        normal: unit(
          s.way([
            k[0] * (w.along || 0) + (w.x || 0),
            k[1] * (w.along || 0) + (w.up || 0),
            k[2] * (w.along || 0) + (w.side || 0),
          ]),
        ),
      }
    })
  const stride = (p: number, foot: string, k: number): ScenePose => {
    const o = foot === 'R' ? 1 : -1,
      w = Math.cos(p * Math.PI),
      dip = smooth(0.5, 0.57, k) * (1 - smooth(0.62, 0.69, k))
    return {
      root: [0.05 * dip, -0.03 - 0.022 * Math.cos(p * Math.PI * 2) - 0.25 * dip, 0],
      turn: [-7 * o * w, 2 + 20 * dip, 0],
      waist: [4 * o * w, 0, 0],
      chest: [9 * o * w, -2, 0],
      neck: [0, 2, 0],
      head: [-5 * o * w, 4, 0],
      aR: [0.93, -76 + 7 * o * w, 62, 24],
      hR: ['fist', 30, 0, 0],
      aL: [0.93, -76 - 7 * o * w, 62, 24],
      hL: ['fist', 30, 0, 0],
    }
  }
  const seen = () => s.p('b', 'head', [0.02, 0.08, 0])
  return {
    len: 566,
    stay: true,
    near: X,
    room: [-3.4, 2.9],
    enter: 0.5,
    leave: 0.5,
    melt: 10,
    a: {
      loose: 1,
      keys: [
        [0, {}],
        [
          34,
          {
            root: [-0.02, -0.04, 0],
            turn: [46, 0, 0],
            waist: [0, 0, 0],
            chest: [-4, -2, 0],
            neck: [0, 2, 0],
            head: [22, 6, 0],
            aL: [0.8, -58, 10, 30],
            hL: ['relax', 40, 0, 0],
            aR: [0.88, -72, 70, 30],
            hR: ['fist', 30, 0, 0],
            pL: [0.2, -0.07, 14, 0, 0, 8],
            pR: [-0.2, 0.09, 60, 0, 0, 10],
          },
          'io',
        ],
        [
          58,
          {
            root: [-0.02, -0.035, 0],
            turn: [36, -3, 0],
            chest: [-6, -4, 0],
            head: [20, -4, -3],
            aL: [0.62, 22, 14, 54],
            hL: ['point', 10, 34, 0],
          },
          'io',
        ],
        [82, { head: [16, 2, 2], aL: [0.63, 26, 12, 54] }, 'io'],
        ...walk({
          from: FROM,
          to: TO,
          steps: 14,
          path,
          wide: 0.055,
          lift: 0.055,
          toe: 5,
          roll: 22,
          mid: true,
          pose: stride,
        }),
        [
          446,
          {
            root: [0, -0.05, 0],
            turn: [18, 0, 0],
            waist: [0, 0, 0],
            chest: [6, 0, 0],
            neck: [0, 2, 0],
            head: [-4, 4, 0],
            aR: [0.86, -74, 90, 30],
            aL: [0.6, -30, 34, 44],
            hL: ['fist', 40, 0, 0],
          },
          'io',
        ],
        [462, { turn: [22, 2, 0], head: [-2, 10, 0], aL: [0.52, -58, 40, 40], hL: ['fist', 70, 0, 0] }, 'io'],
        [CLICK, { root: [0, -0.055, 0], aL: [0.6, -70, 60, 34], hL: ['fist', 80, 10, 0], head: [0, 12, 0] }, 'in'],
        [492, { aL: [0.88, -70, -50, 24], hL: ['relax', 40, 0, 0], head: [0, 6, 0] }, 'io'],
        [
          526,
          {
            root: [0, -0.04, 0],
            turn: [10, 0, 0],
            head: [0, 2, 0],
            aR: [0.92, -80, 80, 24],
            hR: ['relax', 30, 0, 0],
            aL: [0.92, -74, -56, 24],
          },
          'io',
        ],
        [566, { head: [16, 8, 0], neck: [6, 4, 0], chest: [4, 0, 0] }, 'io'],
        [640, { head: [4, 2, 0], neck: [0, 2, 0], chest: [0, 0, 0] }, 'io'],
      ],
    },
    b: {
      base: 'hurt',
      loose: 2,
      keys: [
        [
          0,
          {
            go: [X],
            ...MAKO_STAGGER,
          },
        ],
        [26, { root: [0.03, -0.16, 0], turn: [52, 14, -3], chest: [0, 14, -2], head: [10, 28, -6] }, 'io'],
        [
          STILL,
          {
            root: [-0.05, -0.1, 0],
            turn: [48, -6, 2],
            waist: [0, -2, 0],
            chest: [-4, -8, 2],
            neck: [0, -6, 0],
            head: [20, -16, 8],
            aL: [0.93, -46, -34, 30],
            hL: ['spread', 20, 0, 0],
            aR: [0.93, -50, 82, 30],
            hR: ['spread', 20, 0, 0],
            pL: [0.24, -0.13, 18, 0, 0, 8],
            pR: [-0.24, 0.14, 62, 0, 0, 8],
          },
          'out',
        ],
        [CLICK, {}, 'lin'],
        [APART - 2, { root: [-0.035, -0.125, 0], turn: [48, -3, 2], head: [18, -10, 6] }, 'in'],
      ],
    },
    pace: [
      [0, 1],
      [320, 1],
      [327, 0.42],
      [339, 0.42],
      [352, 1],
      [CLICK, 1],
      [CLICK + 3, 0.5],
      [APART, 0.34],
      [506, 0.3],
      [530, 0.32],
      [542, 0.8],
      [552, 1],
    ],
    grade: [
      [0, {}],
      [40, { sat: 0.96, con: 1.06, vig: 0.36 }],
      [STILL, { sat: 0.74, con: 1.09, vig: 0.44 }],
      [CLICK, { sat: 0.74, con: 1.09, vig: 0.44 }],
      [CLICK + 5, { sat: 1.08, con: 1.08, vig: 0.4 }],
      [700, { sat: 1.08, con: 1.08, vig: 0.42 }],
    ],
    start: (q) => {
      body.slice?.([])
      q.world.fx.rain?.(0, { amount: 1 })
      q.feel('a', 'neutral')
      q.feel('b', 'pain', 0.5)
      const h = q.w([0.1, 1.5, 0.1]),
        c = q.w([X, 1.4, 0.2])
      rain.start(q.world.scene, [
        [[c[0] - 3.2, c[0] + 3.2], [0.06, 3.0], [-2.2, 2.7], 420],
        [[h[0] - 0.6, h[0] + 1.0], [1.15, 1.9], [-0.5, 0.75], 60],
        [[c[0] - 1.2, c[0] + 1.2], [0.7, 2.6], [-1.2, 1.3], 160],
      ])
    },
    stop: (q) => {
      body.slice?.([])
      rain.off()
      q.world.fx.rain?.(false)
      for (const k of knives) k.visible = false
    },
    cues: [
      [
        44,
        (q: Scene) => {
          q.world.fx.rain?.(1, { amount: 1 })
          q.cue('freeze', 0.6)
        },
      ],
      [FROM + 6, (q) => q.cue('drops', 0)],
      [268, (q) => q.cue('drops', 1.4)],
      [364, (q) => q.cue('heart', 1.2)],
      ...STROKES.map(([a]): Cue => [a + 2, (q) => q.cue('line', 1.2)]),
      [446, (q) => q.cue('whip', -1)],
      [
        CLICK,
        (q: Scene) => {
          q.cue('sheathe', -1)
          q.cue('release', 1)
          rain.drop()
          q.world.fx.rain?.(0, { amount: 1, red: gore ? 0.25 : 0 })
        },
      ],
      [
        CLICK + 4,
        (q: Scene) => {
          q.cue('open', 1.3)
          q.feel('b', 'ko')
        },
      ],
      [
        FROM + 2,
        () => {
          lines = body.slice?.(planes(), { line: 0 }) || null
        },
      ],
      [
        APART,
        (q: Scene) => {
          lines?.open(0.55)
          q.world.fx.rain?.(0, { amount: 1, red: gore })
          burst(q, 1)
          if (lines)
            lines.land = (at: number[], speed: number) => {
              if (speed > 1.6) {
                q.world.fx.dust?.({ x: at[0], z: at[2], power: 0.25, kind: 'land' })
                q.cue('gore', X, { db: -8 })
              }
            }
        },
      ],
      [APART + 8, (q) => burst(q, 0.8)],
      [APART + 20, (q) => burst(q, 0.6)],
      [
        524,
        (q: Scene) => {
          q.dust([X, 0, 0], 0.5)
          q.cue('gore', X)
        },
      ],
    ],
    each: (q, t: number, real) => {
      const f = smooth(44, STILL, t),
        still = t < CLICK
      if (rain.on) {
        const at = (b: string, o?: number[]) => q.w(q.p('a', b, o))
        rain.update(
          still ? real : q.dt,
          still ? f : 0,
          still && t > 40
            ? [
                [at('head', [0, 0.08, 0]), 0.19],
                [at('chest', [0, 0.05, 0]), 0.27],
                [at('waist'), 0.24],
                [at('handL'), 0.1],
                [at('handR'), 0.1],
                [at('shinL'), 0.12],
                [at('shinR'), 0.12],
              ]
            : [],
          q.real,
        )
      }
      if (lines && t < APART)
        for (const [a, b, , , , which] of STROKES)
          for (const i of which) lines.line(smooth(a + 1, b + 6, t) * lerp(0.42, 1, gape(t)), i)
    },
    fix: (q, t: number) => {
      const { A } = q
      if (t > 104 && t < 380) A.look(seen(), smooth(104, 126, t) * smooth(380, 360, t), 62)
      for (const [a, b, h, from, to] of STROKES) {
        const k = smooth(a - 9, a, t) * smooth(b + 10, b, t)
        if (k <= 0) continue
        const u = smooth(a, b, t),
          p = mix3(
            q.p(
              'b',
              from[0],
              from[1].map((n: number) => n * big),
            ),
            q.p(
              'b',
              to[0],
              to[1].map((n: number) => n * big),
            ),
            u,
          ),
          own = A.at('arm' + h),
          n = unit([own[0] - p[0], (own[1] - p[1]) * 0.5, own[2] - p[2]]),
          i = [-n[0], -n[1], -n[2]],
          d = unit(cross(i, [0, -1, 0])),
          far = clamp(len(sub(own, p)) - 0.42, 0.225, 0.276)
        A.hand(h, add(p, [n[0] * far, n[1] * far + 0.012, n[2] * far]), {
          k,
          lean: 28,
          dir: h === 'L' ? d : [-d[0], -d[1], -d[2]],
          palm: [0, -1, 0],
        })
      }
      const home = smooth(456, CLICK, t) * smooth(490, 477, t)
      if (home > 0) A.hand('L', A.at('thighL', [0.02, 0.05, -0.12]), { k: home })
      for (const [i, h] of ['L', 'R'].entries())
        if (t > 8 && t < (h === 'L' ? CLICK - 3 : 700))
          inHand(A, h, knives[i], {
            along: 0.045,
            turn: h === 'L' && t > 430 && t < 462 ? smooth(436, 458, t) * Math.PI * 2 : 0,
          })
        else knives[i].visible = false
    },
    shots: [
      [
        0,
        ({ u, s: q }) =>
          go(
            cam([-0.7, 1.3, 2.7], [0.72 + q.off * 0.5, 1.08, 0], 36, 0),
            cam([-0.62, 1.28, 1.9], [0.95 + q.off * 0.8, 1.22, 0], 34, -1),
            ease(u),
          ),
      ],
      [
        44,
        (k) => {
          const h = (k.mem.h ||= k.s.p('a', 'head', [0.05, 0.06, 0]))
          return go(
            cam(add(h, [0.72, -0.02, 0.66]), add(h, [0.03, -0.05, 0.02]), 30, 0, h),
            cam(add(h, [0.6, 0.02, 0.42]), add(h, [0.03, -0.03, 0.03]), 27, -2, h),
            ease(k.u),
          )
        },
      ],
      [
        FROM - 2,
        ({ u }) =>
          go(cam([0.1, 0.34, 3.6], [0.7, 1.0, 0], 41, 0), cam([1.05, 0.52, 3.05], [0.95, 1.04, 0.05], 39, 0), ease(u)),
      ],
      [
        144,
        ({ u, s: q }) => {
          const c = q.p('b', 'chest', [0.02, 0.02, 0.06])
          return go(
            cam([-0.46, 1.12, 0.12], add(c, [-0.06, 0.02, 0.3]), 36, 2, c),
            cam([-0.16, 1.26, 0.3], add(c, [0, 0.06, 0.28]), 35, -1, c),
            ease(u),
          )
        },
      ],
      [
        194,
        ({ u, s: q }) => {
          const c = q.p('b', 'chest', [-0.05, 0, 0])
          return go(
            cam([2.66, 1.62, -1.28], add(c, [0.12, 0.02, 0.06]), 40, -2),
            cam([2.24, 1.5, -1.66], add(c, [0.1, -0.02, 0]), 38, 2),
            ease(u),
          )
        },
      ],
      [
        262,
        ({ u }) =>
          go(
            cam([1.0, 3.7, 1.05], [1.56, 1.1, -0.3], 45, -16),
            cam([1.3, 3.3, 0.72], [1.44, 1.15, -0.34], 44, 12),
            ease(u),
          ),
      ],
      [
        320,
        (k) => {
          const c = k.s.p('b', 'head', [0.05, 0.04, 0]),
            h = follow(k, 'h', mix3(c, k.s.p('a', 'head', [0.05, 0.05, 0]), 0.5), 7)
          return go(
            cam(add(h, [-0.06, -0.02, 1.36]), add(h, [0, -0.07, 0]), 35, 0, c),
            cam(add(h, [-0.1, 0.02, 1.1]), add(h, [0, -0.05, 0]), 33, -2, c),
            ease(k.u),
          )
        },
      ],
      [
        353,
        (k) => {
          const h = follow(k, 'h', k.s.p('a', 'chest', [0, 0.2, 0]), 6)
          return go(
            cam([-2.95, 0.62, 0.72], add(h, [0, -0.12, 0]), 33, 0, h),
            cam([-2.62, 1.08, 0.92], add(h, [0.02, -0.02, 0]), 31, 1, h),
            ease(k.u),
          )
        },
      ],
      [
        448,
        (k) => {
          const h = (k.mem.h ||= k.s.p('a', 'head', [0.05, 0.05, 0]))
          return go(
            cam(add(h, [-0.72, 0.02, 0.5]), add(h, [0.1, -0.09, -0.06]), 32, 1, h),
            cam(add(h, [-0.6, 0.04, 0.36]), add(h, [0.1, -0.05, -0.05]), 30, 0, h),
            ease(k.u),
          )
        },
      ],
      [
        CLICK + 3,
        ({ r }) =>
          go(
            cam([0.12, 1.16, 2.35], [1.33, 1.08, 0], 39, 0),
            cam([0.4, 0.96, 1.9], [1.33, 0.98, 0], 40, 3),
            out(r / 1.6),
          ),
      ],
      [
        506,
        (k) => {
          const h = (k.mem.h ||= k.s.p('a', 'chest', [0, 0.05, 0]))
          return go(
            cam([-2.84, 0.44, 1.3], add(h, [0.3 + 1.48 * wide(k.s), -0.02, -0.16]), 47, 0, h),
            cam([-3.1, 0.38, 1.52], add(h, [0.34 + 1.72 * wide(k.s), -0.02, -0.16]), 46, 0, h),
            out(k.r / 5),
          )
        },
      ],
    ],
  }
  function gape(t: number) {
    return smooth(CLICK + 1, APART, t)
  }
  function burst(q: Scene, k: number) {
    const at: [bone: string, off: Vec3, dir: Vec3][] = [
      ['neck', [0, 0.05, 0], [-0.2, 1, 0.1]],
      ['chest', [0.05, 0.05, 0.08], [-0.6, 0.3, 0.8]],
      ['waist', [0.05, 0.05, 0], [-0.7, 0.2, -0.5]],
      ['foreR', [0, -0.05, 0], [-0.3, 0.4, 1]],
      ['armL', [0, -0.15, 0], [-0.2, 0.4, -1]],
      ['thighR', [0.03, -0.15, 0], [-0.6, 0.2, 0.6]],
      ['thighL', [0.03, -0.25, 0], [-0.6, 0.3, -0.5]],
    ]
    for (const [b, o, d] of at) {
      const p = q.p('b', b, o)
      if (gore) q.blood(p, d, k)
      else {
        q.sparks(p, d, k * 0.5, 0.25)
        q.dust([p[0], 0, p[2]], 0.3 * k)
      }
    }
  }
}
