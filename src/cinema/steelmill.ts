import { classic } from './scene.ts'
import { tracks } from './steelmill_tracks.ts'
import type { Scene, SceneSpec, FlashSpec } from './scene.ts'
import { cam, go, orbit, ease, out } from './shots.ts'
import { lerp, smooth, add, mix3, sub, len, clamp } from '../math.ts'
import { Chain, swingChain, wrappedChain } from './props.ts'

export const flashMako = (): FlashSpec => ({
  len: 33,
  grade: { sat: 0.88, con: 1.08, vig: 0.38 },
  a: [
    [0, {}],
    [
      10,
      {
        root: [-0.03, -0.26, 0],
        turn: [40, 14, 0],
        waist: [0, 6, 0],
        chest: [-4, 8, 0],
        neck: [0, -12, 0],
        head: [30, 6, 0],
        aR: [0.6, -4, 42, 62],
        hR: ['claw', 70, 0, 0],
        aL: [0.72, -44, 20, 50],
      },
      'out',
    ],
    [
      20,
      {
        root: [-0.03, -0.22, 0],
        turn: [36, 8, 0],
        chest: [-8, 4, 0],
        head: [32, -2, -4],
        aR: [0.56, 20, 36, 70],
        hR: ['fist', 88, 0, 0],
        aL: [0.7, -50, 24, 50],
      },
      'io',
    ],
    [26, { aR: [0.54, 22, 34, 74] }, 'io'],
    [
      33,
      {
        root: [-0.1, -0.3, 0],
        turn: [46, 6, 0],
        chest: [-6, -2, 0],
        neck: [0, -10, 0],
        head: [16, 0, 0],
        aR: [0.8, 0, 80, 60],
        hR: ['fist', 40, 0, 0],
        aL: [0.86, 0, -30, 60],
        hL: ['spread', 40, 0, 0],
      },
      'in',
    ],
  ],
  look: (u: number, s) => {
    const h = s.p('head', [0.06, 0.08, 0]),
      f = s.p('handR')
    return go(
      cam([h[0] + 1.02, h[1] - 0.62, 1.02], add(mix3(h, f, 0.45), [0, 0, 0]), 38, 6, f),
      cam([h[0] + 0.74, h[1] - 0.44, 0.82], add(mix3(h, f, 0.32), [0, 0.02, 0]), 33, 3, h),
      out(u),
    )
  },
})

export function steelmill(s: Scene): SceneSpec {
  const kit = s.kit,
    chain = (kit.chain ||= new Chain(s.world.scene, { links: 88, size: 0.062, wire: 0.0092 })),
    FAR = 1.92,
    G = s.gap
  chain.hide()
  chain.mesh.material.color.set(0x9a968e)
  const RX = 0.108,
    RZ = 0.134,
    TURNS = 2.1,
    ROUND = (Math.PI * 2 * (RX + RZ)) / 2,
    wrap = (q: Scene, u: number) => {
      const a = ((78 + 360 * u) * Math.PI) / 180
      return q.B.at('spine', [Math.cos(a) * RX - 0.026, 0.02 - u * 0.056, Math.sin(a) * RZ])
    }
  function links(q: Scene, t: number) {
    const hand = q.A.at('handR', [0, -0.1, -0.02]),
      first = wrap(q, 0),
      D = len(sub(first, hand))
    let fn, long: number
    if (t >= 115) {
      const T = 0.42
      long = T + ROUND * TURNS
      fn = (x: number) => {
        if (x > T) return wrap(q, (x - T) / ROUND)
        const d = T - x
        return [
          first[0] + (Math.sin(t * 0.11) * 0.1 * d) / T,
          first[1] - d * 0.96,
          first[2] + 0.03 + (Math.sin(t * 0.09 + 1) * 0.06 * d) / T,
        ]
      }
    } else if (t < 27) {
      const out1 = smooth(5, 15, t),
        a = ((-90 - 40 * (1 - out1) - Math.max(0, t - 11) ** 1.35 * 12.6) * Math.PI) / 180
      long = 0.15 + 1.0 * out1
      fn = swingChain(hand, a, 0.62, out1)
    } else {
      q.free ||= D
      const fly = smooth(26.5, 33, t),
        round = clamp((t - 32) / 4.5),
        tight = smooth(31, 37, t),
        w = (1 - tight) * 0.24
      q.free = t < 40 ? D : q.free
      const F = t < 40 ? D : Math.max(D, q.free),
        sag = 0.47 * Math.sqrt(F * F - D * D),
        jerk = Math.exp(-Math.max(0, t - 44) / 5) * (t > 44 ? 0.05 : 0)
      long = F * lerp(0.55, 1, fly) + round * ROUND * TURNS
      fn = wrappedChain(
        hand,
        first,
        F,
        ROUND,
        (u) => wrap(q, u),
        (p, u, e) => {
          const low = 1 - Math.abs(2 * u - 1) ** 1.45
          return [
            p[0],
            Math.max(0.03, p[1] + Math.sin(u * 9 - t * 0.9) * w * e - sag * low + Math.sin(u * 25 + t * 2) * jerk * e),
            p[2] + Math.cos(u * 7 - t * 0.7) * w * 0.5 * e,
          ]
        },
      )
    }
    chain.along((x: number) => q.w(fn(x)), long)
    classic(q.A.h).body.chain?.(false)
  }
  return {
    ...tracks(G, FAR),
    pace: [
      [0, 1],
      [12, 0.85],
      [22, 0.7],
      [27, 0.5],
      [30, 0.32],
      [34, 0.4],
      [38, 0.8],
      [44, 0.75],
      [48, 0.45],
      [58, 0.4],
      [68, 0.7],
      [73, 0.7],
      [90, 1],
      [104, 0.75],
      [109, 0.7],
      [114, 0.3],
      [122, 0.24],
      [128, 0.55],
      [134, 0.8],
      [146, 0.7],
      [152, 0.55],
      [164, 0.9],
      [178, 0.7],
      [186, 0.5],
      [191, 0.22],
      [194, 0.8],
      [200, 0.55],
      [214, 0.7],
      [228, 0.6],
      [232, 0.5],
      [236, 0.95],
    ],
    holds: [
      [34, 0.07],
      [72, 0.16],
      [110, 0.13],
      [150, 0.56],
      [196, 0.46],
    ],
    blows: [
      { at: (q) => q.p('b', 'chest', [0.08, -0.08, 0.05]) },
      { at: (q) => q.p('b', 'waist', [0.06, 0.06, 0]) },
      { at: (q) => q.p('b', 'head', [0.05, -0.05, 0]) },
      { at: () => [1.08, 1.42, 0.04] },
      { at: () => [1.02, 0.1, 0.3] },
    ],
    each(q, t: number) {
      if (t >= 196) {
        chain.hide()
        classic(q.A.h).body.chain?.(true)
      }
    },
    fix(q, t: number) {
      const { A, B } = q,
        on = (a: number, b: number, c: number, d: number) => smooth(a, b, t) * (1 - smooth(c, d, t))
      A.hand('L', B.at('chest', [0.05, 0.085, -0.115]), { k: on(0, 4.5, 5.5, 8) })
      A.hand('R', B.at('chest', [0.05, 0.085, 0.115]), { k: on(0, 4.5, 5.5, 8) })
      const ram = on(70, 72, 80, 90)
      if (ram > 0) {
        const p = A.at('armL')
        B.hang('waist', [p[0] + 0.07, p[1] - 0.02, p[2] + 0.12], [0.06, 0.03, 0], ram)
      }
      A.hand('L', B.at('chest', [0.06, 0.06, -0.05]), { k: on(87, 92, 104, 108) })
      A.hand('R', B.at('head', [0.03, -0.04, 0]), { k: on(107.5, 110, 111, 113.5), off: [0, -0.1, 0] })
      const held = on(126, 130, 164, 170)
      if (held > 0) {
        B.hang('neck', A.at('handL', [0.02, -0.1, 0.05]), [0.03, 0.03, 0], held)
        const w = on(131, 136, 151, 154)
        B.hand('L', A.at('foreL', [0, -0.24, 0.03]), { k: w })
        B.hand('R', A.at('foreL', [0, -0.19, -0.03]), { k: w })
      }
      A.hand('R', B.at('chest', [0.07, -0.12, 0.04]), { k: on(149, 150.2, 156, 160), off: [0, -0.11, 0] })
      const up = on(170, 179, 190.5, 194)
      const COLLAR = [0.045, 0.095, 0],
        THIGH = [0.07, -0.33, 0]
      if (up > 0)
        B.span(
          ['chest', COLLAR, A.at('handL', [0, -0.09, 0.03])],
          ['thighR', THIGH, A.at('handR', [0, -0.09, -0.03])],
          up,
        )
      const grip = on(175, 180, 206, 212)
      A.hand('L', B.at('chest', COLLAR), { k: grip })
      A.hand('R', B.at('thighR', THIGH), { k: grip })
      if (t > 41 && t < 50)
        A.hand('L', mix3(A.at('handR', [0, -0.1, 0]), B.at('chest', [0.06, -0.08, 0.12]), 0.3), {
          k: on(41, 45, 46, 50),
        })
      if (t >= 5 && t < 196) links(q, t)
      if (t > 110 && t < 166) A.look(B.at('head'), 0.8, 60)
      else if (t > 8 && t < 70) A.look(B.at('head'), 0.5, 40)
    },
    shots: [
      [
        0,
        ({ u }) =>
          go(cam([-0.55, 1.05, 3.2], [0.7, 1.1, 0], 36, 0), cam([-1.05, 0.46, 1.75], [0.9, 1.16, 0], 48, -5), out(u)),
      ],
      [
        14,
        ({ u, r }) =>
          go(
            cam([1.35, 0.42, 1.15], [-0.08, 1.42, 0.12], 50, 7),
            cam([1.2, 0.6, 1.05], [0.0, 1.4, 0.1], 47, 3),
            ease(u) + r * 0.06,
          ),
      ],
      [
        27,
        ({ u, r }) =>
          go(
            cam([2.9, 1.36, 0.78], [0.3, 1.3, 0.06], 42, -4),
            cam([2.72, 1.3, 0.88], [0.9, 1.18, 0.04], 46, 2),
            ease(u) + r * 0.06,
          ),
      ],
      [
        39.5,
        ({ u, r }) =>
          go(
            cam([0.98, 0.3, 2.6], [0.92, 0.96, 0], 49, 3),
            cam([0.4, 0.34, 2.42], [0.66, 1.0, 0], 48, -4),
            ease(u) + r * 0.04,
          ),
      ],
      [
        60,
        ({ t, r }) =>
          go(
            cam([1.8, 1.06, 1.9], [0.74, 1.1, 0], 42, 3),
            cam([1.86, 1.3, 1.72], [1.1, 1.04, 0.05], 42, -3),
            smooth(60, 86, t) * 0.85 + r * 0.05,
          ),
      ],
      [
        92,
        ({ t, s: q }) => {
          const h = q.p('b', 'head'),
            w = smooth(107, 113, t)
          return go(
            cam([1.4, 0.34, 1.96], [1.02, 1.02, 0], 47, -3),
            cam([1.28, 0.3, 1.86], [lerp(1.1, h[0], 0.5), lerp(1.4, h[1], 0.55), 0], 50, 6),
            w,
          )
        },
      ],
      [
        115,
        ({ t, r }) => {
          const w = smooth(120, 134, t),
            x = smooth(146, 151, t)
          return go(
            orbit([1.24, 1.92, 0], lerp(62, 22, w), lerp(24, -6, w), lerp(1.9, 2.35, w), 42, lerp(-8, 0, w)),
            orbit([1.06, 1.6, 0.04], 26 - r * 12, -3, 1.72, 40, 4),
            x,
          )
        },
      ],
      [
        166,
        ({ t, r }) =>
          go(
            go(
              cam([1.05, 0.24, 2.05], [0.74, 1.26, 0], 54, 4),
              cam([0.7, 0.14, 2.05], [0.44, 1.36, 0], 60, -2),
              smooth(166, 182, t) + r * 0.02,
            ),
            cam([1.02, 0.16, 1.62], [0.6, 1.98, 0], 62, 3),
            smooth(184, 190, t),
          ),
      ],
      [
        192.5,
        ({ t, r }) =>
          go(
            go(
              cam([0.84, 0.5, 3.05], [0.7, 0.62, 0], 42, 0),
              cam([0.98, 0.44, 2.6], [0.72, 0.46, 0.1], 41, -2),
              out(r / 1.4),
            ),
            cam([0.85, 1.2, 5.15], [0.85, 1.03, 0], 33, 0),
            smooth(212, 236, t),
          ),
      ],
    ],
    grade: [
      [0, { sat: 0.92, con: 1.05, vig: 0.31 }],
      [60, { sat: 0.9, con: 1.07, vig: 0.34 }],
      [148, { sat: 0.88, con: 1.08, vig: 0.34 }],
      [150, { sat: 0.72, con: 1.1, vig: 0.4, fringe: 0.1 }],
      [156, { sat: 0.86, con: 1.08, vig: 0.34, fringe: 0 }],
      [190, { sat: 0.8, con: 1.1, vig: 0.36 }],
      [212, { sat: 0.92, con: 1.06, vig: 0.33 }],
      [236, { sat: 1, con: 1.04, vig: 0.29 }],
    ],
    cues: [
      [
        5,
        (q: Scene) => {
          q.cue('steelmill.chain', 0)
          q.feel('a', 'effort')
        },
      ],
      [6, (q) => q.dust([0, 0, 0], 0.5)],
      [19, (q) => q.dust([FAR, 0, 0], 0.4)],
      [26, (q) => q.cue('steelmill.whip', 0.2)],
      [
        34,
        (q: Scene) => {
          q.cue('steelmill.wrap', FAR)
          q.sparks(q.p('b', 'chest', [0.08, -0.06, 0.08]), [-1, 0.5, 0.6], 0.8, 0.2)
          q.feel('b', 'pain')
        },
      ],
      [
        44,
        (q: Scene) => {
          q.cue('steelmill.yank', 0)
          q.dust([-0.4, 0, 0.1], 0.5, -1)
        },
      ],
      [
        72,
        (q: Scene) => {
          q.cue('steelmill.ram', 1)
          q.sweat(q.p('b', 'chest'), [0.8, 0.6, 0.3], 1)
          q.kick(1)
        },
      ],
      [73, (q) => q.dust([0.9, 0, 0], 0.6, 1)],
      [
        110,
        (q: Scene) => {
          q.cue('steelmill.upper', 1.2)
          const h = q.p('b', 'head')
          q.sweat(h, [0.2, 1, 0.1], 1.2)
          q.blood(h, [0.3, 1, 0.3], 0.7)
          q.sparks(q.p('b', 'chest', [0.08, -0.1, 0.08]), [0, 1, 0.3], 0.7, 0.2)
        },
      ],
      [
        129.5,
        (q: Scene) => {
          q.cue('steelmill.choke', 0.9)
          q.feel('b', 'fear')
        },
      ],
      [148.5, (q) => q.xray('b', 1, 'chest')],
      [
        150.5,
        (q: Scene) => {
          q.cue('steelmill.ribs', 1)
          q.feel('b', 'pain')
          q.sweat(q.p('b', 'chest'), [1, 0.2, 0.3], 1)
          q.blood(q.p('b', 'head', [0.08, 0, 0]), [-0.3, 0.3, 0.5], 0.6)
        },
      ],
      [156, (q) => q.xray('b', 0, 'chest')],
      [170, (q) => q.cue('steelmill.lift', 0.4)],
      [
        186,
        (q: Scene) => {
          q.cue('steelmill.leap', 0.3)
          q.dust([0.36, 0, 0], 0.9)
          q.feel('a', 'shout')
        },
      ],
      [
        196,
        (q: Scene) => {
          q.inkFor(0.09)
          q.cue('steelmill.slam', 1)
          q.slam([1.05, 0, 0], 1.35)
          q.kick(1.3)
          q.feel('b', 'ko')
          q.dust([1.05, 0, 0], 1.4)
        },
      ],
      [199, (q) => q.sparks([1.05, 0.1, 0.1], [0.3, 1, 0.4], 1, 0.3)],
      [
        230,
        (q: Scene) => {
          q.dust([1.05, 0, 0], 0.7, 1)
          q.feel('a', 'neutral')
        },
      ],
    ],
    stop(q) {
      chain.hide()
      classic(q.A.h).body.chain?.(true)
    },
    mood: 'super',
    leave: 0.4,
  }
}
