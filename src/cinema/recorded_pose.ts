import type { Scene, RecordedSpec } from './scene.ts'
import { cam, go, ease, out, flow, wide } from './shots.ts'
import { add } from '../math.ts'

const steamAt = (s: Scene, x: number, z: number, k = 1) =>
  s.world.fx.steam?.(s.w([x, 0.1, z]), [0, 1, 0.1], { amount: k, seconds: 0.5, size: 1.2 })

const alone = (q: Scene) => {
    q.body('b').group.visible = false
  },
  together = (q: Scene) => {
    q.body('b').group.visible = true
  }
const gone = (q: Scene) => {
  if (q.m?.finisher) alone(q)
}

const enter_sable = (): RecordedSpec => ({
  len: 160,
  stay: true,
  enter: 0,
  leave: 0.7,
  a: [
    [
      0,
      {
        take: 'jump_land',
        keys: [
          [0, 28],
          [16, 36],
          [34, 46],
          [92, 66],
          [112, 70],
        ],
        at: [-0.1, 0, -14],
        y: (t: number) => (t < 16 ? 3.4 * (1 - (t / 16) ** 2) : 0),
        melt: 0,
      },
    ],
    [
      104,
      {
        take: 'idle_box',
        keys: [
          [104, 0],
          [160, 28],
        ],
        at: [0, 0, 8],
        melt: 14,
      },
    ],
  ],
  pace: [
    [0, 1],
    [15, 1],
    [17, 0.35],
    [30, 0.6],
    [50, 0.9],
    [160, 1],
  ],
  holds: [[16, 0.08]],
  shots: [
    [
      0,
      ({ t, r }) =>
        flow(
          [
            [0, cam([0.7, 1.75, 3.1], [-0.05, 1.7, 0], 46, 6)],
            [16, cam([0.8, 1.3, 2.7], [-0.02, 0.84, 0], 42, 4)],
            [60, cam([0.98, 1.3, 2.1], [0, 1.1, 0], 38, 0)],
            [120, cam([0.95, 1.38, 1.25], [0.02, 1.42, 0], 33, -2)],
            [160, cam([0.9, 1.42, 1.15 - r * 0.02], [0.02, 1.46, 0], 32, -2)],
          ],
          t,
        ),
    ],
  ],
  each: alone,
  stop: together,
  cues: [
    [1, (q) => q.cue('whip')],
    [
      16,
      (q: Scene) => {
        q.dust([0, 0, 0], 0.9)
        q.world.director.quake(0.5)
        q.cue('stomp')
      },
    ],
    [40, (q) => q.world.stage.crowd?.('cheer', 0.8)],
    [96, (q) => q.cue('sheathe')],
  ],
})

const enter_mako = (): RecordedSpec => ({
  len: 160,
  stay: true,
  enter: 0,
  leave: 0.7,
  a: [
    [
      0,
      {
        take: 'taunt_chest',
        keys: [
          [0, 2],
          [40, 22],
          [104, 56],
          [160, 82],
        ],
        at: [0, 0, 44],
        melt: 0,
      },
    ],
  ],
  pace: [
    [0, 0.9],
    [160, 1],
  ],
  shots: [
    [
      0,
      ({ t, r }) =>
        flow(
          [
            [0, cam([1.1, 0.34, 2.6], [0.05, 0.95, 0], 42, -6)],
            [50, cam([1.05, 0.6, 2.3], [0.05, 1.22, 0], 40, -3)],
            [110, cam([0.95, 1.18, 1.75], [0.05, 1.48, 0], 36, 1)],
            [160, cam([0.98, 1.22, 1.95 + r * 0.02], [0.05, 1.48, 0], 36, 0)],
          ],
          t,
        ),
    ],
  ],
  each(q, t: number, real: number) {
    alone(q)
    q.kit.t = (q.kit.t || 0) - real
    if (t < 50 && q.kit.t <= 0) {
      q.kit.t = 0.14
      steamAt(q, -0.6 + Math.random() * 0.7, -0.9, 0.6)
    }
  },
  stop: together,
  cues: [
    [1, (q) => q.cue('hook')],
    [
      46,
      (q: Scene) => {
        q.cue('stomp')
        q.feel('a', 'rage')
        q.world.stage.crowd?.('cheer', 1)
      },
    ],
    [62, (q) => q.world.director.quake(0.25)],
  ],
})

const RIGHT = (s: Scene) => 0.36 * wide(s) * s.face,
  UP = (s: Scene) => 0.27 * (1 - wide(s))

const win_sable = (s: Scene): RecordedSpec => ({
  len: 240,
  stay: true,
  enter: 0,
  leave: 0,
  a: [
    [
      0,
      {
        take: 'bow',
        keys: [
          [0, 0],
          [52, 24],
          [96, 46],
          [140, 60],
          [240, 72],
        ],
        at: [0, 0, 62],
        melt: 0,
      },
    ],
  ],
  shots: [
    [
      0,
      ({ u, r }) =>
        go(
          cam([0.75, 0.95, 3.0], [0.12, 1.02, 0], 38, 4),
          cam([0.6, 1.02, 2.6], [0.1, 1.12, 0], 36, 1),
          ease(u) + r * 0.01,
        ),
    ],
    [
      96,
      ({ u, r }) => {
        const h = s.p('a', 'head', [0.02, 0.02, 0]),
          d = RIGHT(s),
          l = UP(s)
        return go(
          cam(add(h, [0.55 - d * 0.4, -0.1, 1.3]), add(h, [0.1 - d * 0.4, -0.1, 0]), 33, -3),
          cam(add(h, [0.8 - d, -0.02 - l, 1.6 + l]), add(h, [0.12 - d - l * 0.4, -0.12 - l, 0]), 34, 0),
          out(u) + r * 0.01,
        )
      },
    ],
  ],
  each: gone,
  stop: together,
  cues: [
    [2, (q) => q.world.stage.crowd?.('cheer', 1)],
    [60, (q) => q.cue('sheathe')],
  ],
})

const win_mako = (s: Scene): RecordedSpec => ({
  len: 240,
  stay: true,
  enter: 0,
  leave: 0,
  a: [
    [
      0,
      {
        take: 'win_box',
        keys: [
          [0, 2],
          [40, 20],
          [80, 40],
          [240, 88],
        ],
        at: [0, 0, 66],
        melt: 0,
      },
    ],
  ],
  shots: [
    [
      0,
      ({ u, r }) =>
        go(
          cam([0.6, 0.4, 2.7], [0.08, 1.2, 0], 44, -4),
          cam([0.5, 0.55, 3.1], [0.08, 1.35, 0], 44, 0),
          ease(u) + r * 0.01,
        ),
    ],
    [
      110,
      ({ u, r }) => {
        const h = s.p('a', 'head', [0.02, 0.02, 0]),
          d = RIGHT(s) * 1.25,
          l = UP(s)
        return go(
          cam(add(h, [0.7 - d * 0.4, -0.38, 1.45]), add(h, [0.05 - d * 0.4, 0.02, 0]), 40, 4),
          cam(add(h, [0.95 - d, -0.3 - l, 1.8 + l]), add(h, [0.05 - d - l * 0.2, -l, 0]), 41, 0),
          out(u) + r * 0.01,
        )
      },
    ],
  ],
  each: gone,
  stop: together,
  cues: [
    [20, (q) => q.cue('stomp')],
    [
      40,
      (q: Scene) => {
        q.world.stage.crowd?.('cheer', 1)
        q.world.director.quake(0.3)
      },
    ],
    [150, (q) => q.world.stage.crowd?.('chant', 1)],
  ],
})

export const POSES = { enter_sable, enter_mako, win_sable, win_mako }
