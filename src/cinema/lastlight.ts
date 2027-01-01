import { tracks } from './lastlight_tracks.ts'
import type { Scene, SceneSpec, FlashSpec } from './scene.ts'
import { cam, go, orbit, ease, out } from './shots.ts'
import { lerp, smooth, add } from '../math.ts'
import { blade, inHand, Seam } from './props.ts'

export const flashSable = (): FlashSpec => ({
  len: 33,
  grade: { sat: 0.86, con: 1.07, vig: 0.38 },
  a: [
    [0, {}],
    [
      9,
      {
        root: [-0.02, -0.1, 0],
        turn: [30, 6, 0],
        chest: [-14, 6, 0],
        neck: [0, 2, 0],
        head: [34, 12, -4],
        aR: [0.62, -8, 40, 70],
        hR: ['fist', 30, 0, 0],
        aL: [0.66, -30, 60, 30],
      },
      'out',
    ],
    [
      20,
      {
        root: [-0.02, -0.06, 0],
        turn: [38, 0, 0],
        chest: [-4, -4, 0],
        head: [40, -2, 2],
        aR: [0.7, 30, 34, 88],
        hR: ['fist', 88, 0, 0],
        aL: [0.62, -34, 70, 30],
      },
      'io',
    ],
    [
      33,
      { root: [-0.05, -0.13, 0], turn: [58, 12, 0], chest: [2, 6, 0], head: [22, 2, 0], aR: [0.72, 6, 110, 50] },
      'in',
    ],
  ],
  look: (u: number, s) => {
    const h = s.p('head', [0.04, 0.07, 0])
    return go(
      cam([h[0] + 0.72, h[1] - 0.2, 0.92], add(h, [0.02, -0.05, 0]), 34, -7, h),
      cam([h[0] + 0.5, h[1] - 0.06, 0.7], add(h, [0.02, -0.01, 0]), 28, -3, h),
      out(u),
    )
  },
})

export function lastlight(s: Scene): SceneSpec {
  const X = 1.28
  const kit = s.kit,
    knives = (kit.knives ||= [blade(), blade()]),
    seam = (kit.seam ||= new Seam({ y: 0.1, slope: -0.09 }))
  const chest =
      (off = [0.085, -0.03, 0]) =>
      (q: Scene) =>
        q.p('b', 'chest', off),
    head = (q: Scene) => q.p('b', 'head', [0.09, 0.04, 0])
  return {
    ...tracks(s.gap, X),
    pace: [
      [0, 1],
      [16, 0.85],
      [24, 0.6],
      [30, 0.8],
      [36, 0.6],
      [44, 0.85],
      [64, 0.75],
      [80, 0.6],
      [88, 0.7],
      [92, 0.8],
      [104, 0.7],
      [112, 0.45],
      [140, 0.4],
      [147, 0.3],
      [149, 1],
      [153, 0.6],
      [160, 0.62],
      [196, 0.75],
      [205, 0.5],
      [214, 0.9],
    ],
    holds: [
      [26, 0.07],
      [38, 0.11],
      [50, 0.05],
      [60, 0.05],
      [69, 0.05],
      [77, 0.06],
      [84, 0.5],
      [90, 0.09],
      [104, 0.1],
      [152, 0.36],
      [206.5, 0.34],
    ],
    blows: [
      { at: chest([0.08, -0.16, 0.02]) },
      { at: () => [X - 0.21, 1.53, 0.02] },
      { at: chest(), kind: 'light' },
      { at: () => [X + 0.1, 1.26, 0.1], kind: 'light' },
      { at: chest([0.08, -0.12, 0]) },
      { at: head },
      { at: chest([0.085, -0.04, 0]), kind: 'heavy' },
      { at: () => [X + 0.07, 1.66, 0.06], kind: 'heavy' },
      { at: chest([0, -0.12, 0.16]), kind: 'light' },
      { at: chest([-0.21, -0.04, 0]), dir: -1, kind: 'light' },
      { at: (q) => q.p('b', 'shinR'), dir: -1, kind: 'light' },
      { at: chest([0.07, 0, 0.1]), dir: -1, kind: 'light' },
    ],
    each(q, t: number, real) {
      const c = (q.cutAge = t >= 152 ? (q.cutAge || 0) + real : 0),
        k = Math.exp(-c * 8) * (c > 0.085 ? 1 : 0)
      q.cut(k > 0.02 ? { slide: 0.022 * k, gap: 0.003 * k, light: 0.1 * k } : 0, q.w([X - 0.1, 1.02, 0]), 0.16)
    },
    fix(q, t: number) {
      const { A, B } = q,
        on = (f: number, a = 3, b = 3) => smooth(f - a, f, t) * (1 - smooth(f, f + b, t))
      A.foot('L', B.at('chest', [0.08, -0.18, 0.02]), { k: on(26, 4, 4), off: [0.06, -0.07, 0] })
      A.foot('R', B.at('head', [0.09, 0.03, 0.02]), { k: on(38, 2, 2), off: [0.05, 0.02, 0] })
      A.hand('R', B.at('chest', [0.085, -0.05, 0]), { k: on(84, 2, 3), palm: [1, 0, 0] })
      A.foot('L', B.at('shinR', [-0.06, -0.02, 0]), { k: on(104, 2, 2), off: [0.04, -0.05, 0] })
      if (t > 42 && t < 106) inHand(A, 'L', knives[1])
      else knives[1].visible = false
      if ((t > 42 && t < 106) || (t > 140 && t < 198)) inHand(A, 'R', knives[0])
      else knives[0].visible = false
      const ache = smooth(158, 170, t) * (1 - smooth(204, 206, t))
      B.hand('R', B.at('chest', [0.1, -0.06, 0.05]), { k: ache, palm: [-1, 0, 0] })
      B.hand('L', B.at('spine', [0.075, -0.03, 0.1]), {
        k: smooth(107, 116, t) * (1 - smooth(204, 206, t)),
        palm: [1, 0, -0.4],
      })
      seam.on(B, 'chest', t < 152 ? 0 : 1, smooth(151.5, 157, t) * 1.1, smooth(204, 208, t))
      if (t < 46) A.look(B.at('head'), 0.6, 40)
      else if (t > 64 && t < 92) A.look(B.at('head'), 0.5, 40)
    },
    shots: [
      [
        0,
        ({ u }) =>
          go(cam([0.1, 1.3, 3.9], [0.62, 1.12, 0], 33, 0), cam([0.05, 0.8, 2.9], [0.7, 1.1, 0], 38, 5), out(u)),
      ],
      [
        21,
        ({ u, r }) =>
          go(
            cam([0.3, 0.26, 1.5], [0.86, 1.1, 0], 54, -9),
            cam([0.62, 0.3, 1.62], [1.02, 1.28, 0], 50, -4),
            ease(u) * 0.8 + r * 0.1,
          ),
      ],
      [
        45,
        ({ u, r }) =>
          go(
            cam([2.16, 1.84, 0.74], [0.62, 1.26, 0.02], 40, 7),
            cam([2.02, 1.7, 0.92], [0.72, 1.26, 0], 38, 3),
            ease(u) + r * 0.06,
          ),
      ],
      [
        65,
        ({ t, r }) => {
          const w = smooth(65, 80, t),
            x = smooth(80, 84.5, t)
          return go(
            orbit([1.0, 1.14, 0], lerp(44, -14, w), lerp(-4, 2, w), lerp(2.15, 1.95, w), 40, lerp(-6, 2, w)),
            orbit([1.0, 1.26, 0], 16 - r * 14, 3, 1.62, 40, -5),
            x * (1 - smooth(87, 90, t) * 0.55),
          )
        },
      ],
      [
        92,
        ({ u, r }) =>
          go(
            cam([1.02, 0.7, 2.45], [1.12, 1.02, 0.1], 44, 6),
            cam([1.55, 0.52, 2.1], [1.52, 0.92, 0], 42, -5),
            ease(u) + r * 0.05,
          ),
      ],
      [
        107,
        ({ u, r }) =>
          go(
            cam([-0.62, 0.78, 1.1], [1.4, 1.05, -0.04], 34, -2),
            cam([-0.28, 0.84, 0.92], [1.46, 1.08, -0.04], 31, 0),
            ease(u) * 0.7 + r * 0.1,
          ),
      ],
      [
        141,
        ({ r, s: q }) => {
          const h = q.p('a', 'head', [0.05, 0.06, 0])
          return cam(
            [h[0] - 0.82 + r * 0.08, h[1] - 0.14, h[2] + 0.5],
            [h[0] - 0.05, h[1] - 0.02, h[2] - 0.02],
            27,
            3,
            h,
          )
        },
      ],
      [148.6, ({ r }) => cam([1.1, 0.92, 4.35 - r * 0.16], [1.02, 0.98, 0], 33, 0)],
      [
        160,
        ({ t, r }) =>
          go(
            cam([-2.0, 0.46, 1.05], [0.24, 0.86, 0.04], 36, 4),
            cam([-2.22, 1.02, 0.86], [0.36, 1.08, 0.02], 40, 1),
            smooth(162, 200, t) + r * 0.01,
          ),
      ],
      [208.5, () => cam([1.62, 1.18, 5.3], [1.66, 1.02, 0], 33, 0)],
    ],
    grade: [
      [0, { sat: 0.86, con: 1.05, vig: 0.33 }],
      [40, { sat: 0.82, con: 1.06, vig: 0.34 }],
      [84, { sat: 0.7, con: 1.09, vig: 0.38, fringe: 0.1 }],
      [90, { sat: 0.82, con: 1.06, vig: 0.34, fringe: 0 }],
      [106, { sat: 0.74, con: 1.07, vig: 0.38 }],
      [146, { sat: 0.5, con: 1.1, vig: 0.43 }],
      [152, { sat: 0.5, con: 1.1, vig: 0.43 }],
      [204, { sat: 0.74, con: 1.07, vig: 0.38 }],
      [207, { sat: 1, con: 1.06, vig: 0.34 }],
      [214, { sat: 1, con: 1.04, vig: 0.29 }],
    ],
    cues: [
      [2, (q) => q.cue('lastlight.in')],
      [
        18,
        (q: Scene) => {
          q.dust([0, 0, 0], 0.5)
        },
      ],
      [
        24,
        (q: Scene) => {
          q.feel('b', 'pain')
          q.feel('a', 'effort')
        },
      ],
      [27, (q) => q.sweat(q.p('b', 'chest', [0.08, -0.05, 0]), [1, 0.4, 0.2], 0.8)],
      [38.5, (q) => q.sweat(q.p('b', 'head'), [0.8, 0.5, -0.6], 1)],
      [50, (q) => q.blood(q.p('b', 'chest', [0.085, 0, 0]), [-0.3, 0.2, 1], 0.6)],
      [60, (q) => q.blood(q.p('b', 'chest', [0.085, 0, 0]), [0.2, 0.9, 0.3], 0.7)],
      [83, (q) => q.xray('b', 1, 'chest')],
      [88, (q) => q.xray('b', 0, 'chest')],
      [90.5, (q) => q.sweat(q.p('b', 'head'), [0.2, 1, 0], 1)],
      [96, (q) => q.blood(q.p('b', 'chest', [0, -0.12, 0.16]), [0.8, 0.3, 0.6], 0.8)],
      [
        106,
        (q: Scene) => {
          q.cue('lastlight.quiet', 1.3)
          q.feel('b', 'grin', 0)
          q.feel('a', 'neutral')
        },
      ],
      [111, (q) => q.dust([1.3, 0, 0], 0.7)],
      [148.5, (q) => q.cue('lastlight.draw', 1.4)],
      [
        152,
        (q: Scene) => {
          q.inkFor(0.085)
          q.cue('lastlight.cut', 0.8)
        },
      ],
      [
        153,
        (q: Scene) => {
          q.feel('b', 'shout', 0.3)
        },
      ],
      [200, (q) => q.cue('lastlight.sheath', 0)],
      [
        205.5,
        (q: Scene) => {
          q.cue('lastlight.open', 1.3)
          const c = q.p('b', 'chest', [0.085, -0.05, 0])
          q.hit(c, 'crush', 1.1)
          q.blood(c, [-1, 0.6, 0.4], 1.2)
          q.blood(c, [-0.6, 0.9, -0.3], 1.2)
          q.kick(1.2)
          q.feel('b', 'ko')
        },
      ],
    ],
    stop() {
      for (const k of knives) {
        k.visible = false
        k.removeFromParent()
      }
      seam.off()
      s.cut(0)
    },
    mood: 'super',
    leave: 0.45,
    dash: [146, 153],
  }
}
