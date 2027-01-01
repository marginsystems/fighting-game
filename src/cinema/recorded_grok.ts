import { recorded, type RecordedFlash, type RecordedSpec, type Scene } from './scene.ts'
import type { Player } from '../anim/mocap/player.ts'
import { cam, go, out, ease, flow, orbit, follow, wide } from './shots.ts'
import { add, smooth, RAD, type Vec3 } from '../math.ts'
import { stage, staging, unstage } from '../view/staging.ts'
import { CROWN, crown } from './recorded_crown.ts'

export const FLASH = (): RecordedFlash => ({
  len: 33,
  grade: { sat: 0.85, con: 1.12, vig: 0.5, fringe: 0.25 },
  a: [
    [
      0,
      {
        take: 'g_ready',
        keys: [
          [0, 3],
          [14, 11],
          [33, 22],
        ],
        melt: 7,
      },
    ],
  ],
  look: (u: number, s) => {
    const h = s.p('head', [0.04, 0.07, 0])
    return go(
      cam([h[0] + 1.5, h[1] - 0.55, 1.5], add(h, [0.1, -0.25, 0]), 38, -7, h),
      cam([h[0] + 0.8, h[1] - 0.08, 0.8], add(h, [0.06, -0.05, 0]), 30, -2, h),
      out(u),
    )
  },
})

const alone = (q: Scene) => {
    q.body('b').group.visible = false
  },
  leave = (q: Scene) => {
    q.body('b').group.visible = true
    q.world.fx.rain?.(false)
    unstage()
  }

const STILL = 34,
  STRIKE = 92,
  HOME = 124,
  KICK = [0.021, 0.013, 0.215, 0.296]

const onto = (M: Player, take: string, f: number, x: number, z: number): number[] => {
  const t = M.take(take),
    i = Math.min(f, t.n - 1) * 3
  return [x + t.p[i], z + t.p[i + 2], 0]
}
const swung = ([x, y, z]: Vec3, by = -12 * RAD): Vec3 => [
  x * Math.cos(by) - z * Math.sin(by),
  y,
  x * Math.sin(by) + z * Math.cos(by),
]

const enter_grok = (s: Scene): RecordedSpec => {
  const M = recorded(s.A.h).anim,
    home = M.clips.idle?.way.at(0) ?? [0, 0],
    x0 = -home[0],
    z0 = M.lane - home[1],
    x1 = x0 - KICK[2],
    z1 = z0 - KICK[3],
    seen = (x: number, y: number): Vec3 => [x1 + KICK[0] + x, y, z1 + KICK[1]]
  return {
    len: 170,
    stay: true,
    planted: true,
    enter: 0,
    leave: 0.7,
    mood: 'super',
    deep: 0.45,
    a: [
      [
        0,
        {
          take: 'g_ready',
          keys: [
            [0, 0],
            [STILL, 11],
            [74, 26],
          ],
          at: onto(M, 'g_ready', 0, x1 + KICK[0], z1 + KICK[1]),
          melt: 0,
        },
      ],
      [
        70,
        {
          take: 'g_spinkick',
          keys: [
            [70, 6],
            [STRIKE, 25],
            [STRIKE + 14, 28],
            [HOME + 8, 48],
          ],
          at: onto(M, 'g_spinkick', 6, x1, z1),
          melt: 8,
        },
      ],
      [
        HOME,
        {
          take: 'g_ready',
          keys: [
            [HOME, 31],
            [HOME + 26, 39],
          ],
          at: onto(M, 'g_ready', 31, x0, z0),
          melt: 10,
        },
      ],
      [
        HOME + 24,
        {
          take: 'g_idle',
          keys: [
            [HOME + 24, 0],
            [HOME + 120, 48],
          ],
          at: onto(M, 'g_idle', 0, x0, z0),
          melt: 10,
        },
      ],
    ],
    pace: [
      [0, 1],
      [STRIKE - 4, 1],
      [STRIKE, 0.4],
      [STRIKE + 14, 0.6],
      [STRIKE + 26, 1],
    ],
    holds: [[STRIKE, 0.1]],
    grade: [
      [0, { sat: 0.9, con: 1.08, vig: 0.5 }],
      [STILL, { sat: 0.75, con: 1.12, vig: 0.58 }],
      [STRIKE, { sat: 0.75, con: 1.12, vig: 0.58 }],
      [STRIKE + 2, { sat: 1.05, con: 1.12, vig: 0.5 }],
      [STRIKE + 14, { sat: 1.05, con: 1.08, vig: 0.45 }],
      [170, { sat: 1.08, con: 1.06, vig: 0.4 }],
    ],
    shots: [
      [
        0,
        ({ t }) =>
          flow(
            [
              [0, orbit(seen(0.1, 1.0), 50, -8, 3.4, 40, -5)],
              [STILL, orbit(seen(0.6, 1.1), 24, -4, 3.8, 40, -3)],
              [70, orbit(seen(0.7, 1.2), 10, -2, 3.5, 38, -1)],
            ],
            t,
          ),
      ],
      [70, ({ u }) => go(orbit(seen(0.7, 1.1), -10, -8, 4.1, 40, 5), orbit(seen(0.8, 1.1), 8, -5, 3.8, 40, 2), out(u))],
      [
        HOME,
        (k) => {
          const h = follow(k, 'h', s.p('a', 'head', [0.04, 0.06, 0]), 6)
          return go(
            cam(add(h, swung([1.5, -0.25, 1.65])), add(h, [0.05, -0.14, 0]), 34, -2, h),
            cam(add(h, swung([1.25, -0.08, 1.4 + k.r * 0.01])), add(h, [0.05, -0.1, 0]), 32, 0, h),
            out(k.u),
          )
        },
      ],
    ],
    start: (q) => {
      stage(q.side, 'enter')
      q.world.fx.rain?.(0, { amount: 0.7 })
    },
    each(q, t) {
      alone(q)
      staging.clock = t - (STILL - 20)
      staging.reads = t > 8 && t < 70 ? smooth(8, 70, t) + 0.01 : 0
      staging.glow = t < STRIKE ? smooth(6, STILL, t) : 1 - 0.6 * smooth(STRIKE, 160, t)
      if (t > 78 && t < STRIKE - 3 && Math.floor(t / 6) !== q.kit.t) {
        q.kit.t = Math.floor(t / 6)
        staging.orders.push({ what: 'leave', how: { life: 0.35, alpha: 0.5, fill: 0.35, heat: 0.5 } })
      }
    },
    stop: leave,
    cues: [
      [1, (q) => q.cue('drops')],
      [
        STILL,
        (q: Scene) => {
          q.world.fx.rain?.(1, { amount: 0.7 })
          q.cue('freeze', 0, { time: 1 })
          q.feel('a', 'focus')
          staging.orders.push({ what: 'surge', k: 1 })
          const [x, , z] = q.w([x1 + 1.45, 0, z1 + 0.2])
          staging.orders.push({
            what: 'stand',
            clip: 'AA',
            t: 9,
            x,
            z,
            turn: q.face > 0 ? Math.PI : 0,
            how: { stay: true, life: 0.6, alpha: 0.85, fill: 0.55, heat: 1 },
          })
        },
      ],
      [72, (q) => q.cue('whip')],
      [
        STRIKE,
        (q: Scene) => {
          const p = q.w(q.p('a', 'footR'))
          q.world.fx.rain?.(0, { amount: 0.5 })
          q.world.fx.foresight?.strike?.({
            x: p[0],
            y: p[1],
            z: p[2],
            dir: q.face,
            kind: 'heavy',
            move: 'fS',
            by: q.side,
          })
          q.mood('fight', 1)
          q.cue('release')
          q.cue('burst', 0.6, { db: -4 })
          q.kick(0.9)
          q.feel('a', 'rage')
          q.world.stage.crowd?.('cheer', 1)
          staging.orders.push({ what: 'break', x: p[0], y: p[1], dir: q.face, power: 1.8 })
          staging.orders.push({ what: 'surge', k: 1 })
        },
      ],
      [130, (q) => q.world.fx.rain?.(false)],
    ],
  }
}

const RIGHT = (s: Scene) => 0.36 * wide(s) * s.face,
  UP = (s: Scene) => 0.27 * (1 - wide(s))

const win_grok = (s: Scene): RecordedSpec => ({
  len: 240,
  stay: true,
  planted: true,
  enter: 0,
  leave: 0,
  a: [
    [
      0,
      {
        take: 'g_enter',
        keys: [
          [0, 8],
          [50, 40],
          [72, 48],
          [112, 62],
          [124, 60],
        ],
        at: [0, 0, 62],
        melt: 0,
      },
    ],
    [
      112,
      {
        take: 'g_win',
        keys: [
          [112, 0],
          [240, 14],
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
          cam([1.5, 0.6, 2.8], [0.05, 1.1, 0], 40, -3),
          cam([1.0, 1.0, 2.4], [0.05, 1.25, 0], 38, 0),
          ease(u) + r * 0.01,
        ),
    ],
    [
      112,
      ({ u, r }) => {
        const h = s.p('a', 'head', [0.02, 0.02, 0]),
          d = RIGHT(s) * 1.2,
          l = UP(s)
        return go(
          cam(add(h, [0.7 - d * 0.4, -0.2, 1.4]), add(h, [0.05 - d * 0.4, -0.08, 0]), 36, 3),
          cam(add(h, [0.9 - d, -0.18 - l, 1.7 + l]), add(h, [0.05 - d - l * 0.2, -0.12 - l, 0]), 38, 0),
          out(u) + r * 0.01,
        )
      },
    ],
  ],
  start: (q) => stage(q.side, 'won'),
  each(q, t) {
    if (q.m?.finisher) alone(q)
    staging.clock = t - 60
    staging.glow = 0.8 * smooth(60, 100, t)
  },
  stop: leave,
  cues: [
    [2, (q) => q.world.stage.crowd?.('cheer', 1)],
    [
      92,
      (q: Scene) => {
        q.cue('bell')
        staging.orders.push({ what: 'surge', k: 1 })
      },
    ],
    [150, (q) => q.world.stage.crowd?.('chant', 1)],
  ],
})

export const SCENES = {
  enter_grok,
  win_grok: (s: Scene): RecordedSpec => (recorded(s.A.h).anim.takes[CROWN] ? crown(s) : win_grok(s)),
}
