import { walk } from './track.ts'
import type { ScenePose, TrackKey } from './track.ts'
import type { Scene, SceneSpec } from './scene.ts'
import type { Vec3 } from '../math.ts'
import { cam, go, ease, follow } from './shots.ts'
import { add, lerp, mix3, smooth } from '../math.ts'
import { blade, inHand } from './props.ts'
import { clearing } from './machines.ts'
import { FALL, RIGHT, clang, flying, aside } from './entrance_props.ts'

const TOSS = 46,
  TURN = 56,
  BACK = 128,
  HERS = 136,
  NEAR = 168
export function win_sable(s: Scene): SceneSpec {
  const knife = (s.kit.knife ||= blade()),
    way = (k: number) => [0.08 * smooth(0, 1, k), 1.1 * k ** 1.1],
    END = way(1 - 0.5 / 4),
    stride = (p: number, foot: string): ScenePose => {
      const o = foot === 'R' ? 1 : -1,
        w = Math.cos(p * Math.PI)
      return {
        root: [0, -0.03 - 0.02 * Math.cos(p * Math.PI * 2), 0],
        turn: [-7 * o * w, 1, 0],
        waist: [4 * o * w, 0, 0],
        chest: [9 * o * w, -2, 0],
        neck: [0, 2, 0],
        head: [-5 * o * w, 2, 0],
        aR: [0.93, -78 + 8 * o * w, 64, 24],
        hR: ['relax', 30, 0, 0],
        aL: [0.93, -78 - 8 * o * w, 64, 24],
        hL: ['relax', 30, 0, 0],
      }
    }
  const FALLS = [END[0] + 0.27, 1.13, END[1] + 0.24],
    HOLD = [END[0] + 0.21, 1.4, END[1] + 0.22]
  let from: Vec3 | null = null
  return {
    len: 210,
    stay: true,
    enter: 0.8,
    leave: 0,
    room: [-0.9, 0.9],
    a: {
      loose: 1.4,
      breath: 1,
      jolts: [[HERS, { apL: -8, hp: 1 }, 5, 9]],
      keys: [
        [0, { from: 'stance' }],
        [
          18,
          {
            root: [-0.02, -0.035, 0],
            turn: [40, 0, 0],
            waist: [0, 0, 0],
            chest: [0, 4, 0],
            neck: [0, 6, 0],
            head: [6, 22, 0],
            aL: [0.9, -76, 30, 30],
            hL: ['half', 30, 0, 0],
            aR: [0.92, -80, 70, 24],
            hR: ['relax', 30, 0, 0],
            pL: [0.16, -0.08, 20, 0, 0, 6],
            pR: [-0.16, 0.09, 62, 0, 0, 8],
          },
          'io',
        ],
        [30, { hL: ['fist', 40, 0, 0], head: [6, 18, 0] }, 'io'],
        [40, { root: [-0.02, -0.075, 0], aL: [0.74, -50, 40, 44] }, 'io'],
        [TOSS, { root: [-0.02, -0.02, 0], aL: [0.86, 34, 40, 30], hL: ['open', 30, 0, 0], head: [14, -6, 0] }, 'whip'],
        [TURN - 1, { aL: [0.9, -10, 50, 30], head: [30, 0, 0] }, 'io'],
        ...walk({
          from: TURN,
          to: BACK,
          steps: 4,
          path: way,
          wide: 0.055,
          lift: 0.055,
          toe: 5,
          roll: 22,
          mid: true,
          pose: stride,
        }).map((k, i): TrackKey => (i ? k : [k[0], k[1], 'cut'])),
        [
          HERS,
          {
            root: [0, -0.045, 0],
            turn: [4, 0, 0],
            waist: [0, 0, 0],
            chest: [0, 0, 0],
            neck: [0, 2, 0],
            head: [-2, 1, 0],
            aL: [0.7, -30, -20, 30],
            hL: ['half', 30, 0, 0],
            aR: [0.92, -80, 70, 24],
            hR: ['relax', 30, 0, 0],
          },
          'io',
        ],
        [HERS + 2, { hL: ['fist', 30, 0, 0] }, 'whip'],
        [NEAR, { root: [0, -0.05, 0], turn: [8, 0, 2], chest: [-4, 0, -1], head: [-8, 5, -5] }, 'io'],
        [210, { head: [-8, 4, -5] }, 'io'],
      ],
    },
    pace: [
      [0, 1],
      [TOSS - 1, 1],
      [TOSS + 1, 0.45],
      [TOSS + 6, 0.8],
      [BACK, 0.9],
      [HERS - 6, 0.42],
      [HERS + 5, 0.42],
      [HERS + 14, 0.95],
      [210, 1],
    ],
    grade: [
      [0, {}],
      [TURN, { con: 1.09, vig: 0.42 }],
      [400, { con: 1.09, vig: 0.46 }],
    ],
    start: (q) => {
      q.feel('a', 'effort', 0.35)
      knife.visible = false
    },
    stop: () => {
      knife.visible = false
    },
    cues: [
      [24, (q) => q.cue('draw', 0, { db: -4 })],
      [
        TOSS - 3,
        (q: Scene) => {
          q.cue('whip', 0)
          q.world.stage.crowd?.('cheer', 1)
        },
      ],
      [HERS - 8, (q) => q.cue('whip', 0, { db: -6 })],
      [
        HERS,
        (q: Scene) => {
          q.cue('grab', 0, { db: -2 })
          q.cue('draw', 0, { db: -6 })
        },
      ],
      [
        HERS + 8,
        (q: Scene) => {
          q.feel('a', 'grin', 0.9)
          q.world.stage.crowd?.('chant', 0.8)
        },
      ],
    ],
    fix: (q, t: number) => {
      const { A } = q,
        hip = smooth(8, 20, t) * smooth(34, 27, t),
        h = q.p('a', 'head')
      if (t >= TURN) A.look([h[0] + 0.22 - aside(q) * 0.7, h[1] - 0.16, h[2] + 1.3], 0.9, 40)
      const got = smooth(BACK - 6, HERS - 1, t),
        w = smooth(HERS + 6, NEAR, t)
      if (hip > 0) A.hand('L', A.at('thighL', [0.02, 0.05, -0.12]), { k: hip })
      if (got > 0)
        A.hand('L', mix3(FALLS, HOLD, w), {
          k: got,
          dir: mix3([0.3, -0.1, 0.95], [-0.25, 0.35, 0.9], w),
          palm: mix3([-0.75, 0.65, 0], [-0.95, 0.1, -0.2], w),
          pole: [0.5, -1, -0.3],
          lean: 5,
        })
      if (t < 24) knife.visible = false
      else if (t < TOSS) {
        inHand(A, 'L', knife)
        from = A.at('handL', [0, -0.07, 0.02])
      } else if (t < HERS) {
        const n = HERS - TOSS,
          u = (t - TOSS) / n,
          p = mix3(from || FALLS, FALLS, u)
        p[1] += (FALL / 2) * n * n * u * (1 - u)
        flying(A, 'L', knife, p, (HERS - t) * 0.36)
      } else inHand(A, 'L', knife)
    },
    shots: [
      [
        0,
        (k) => {
          const w = smooth(TOSS - 3, TURN, k.t)
          return go(
            cam([1.25, 1.18, 2.5], [0.08, 1.12, 0], 36, 0),
            cam([0.98, 0.92, 1.95], [0.08, 1.3 + 0.22 * w, 0], 38, -3),
            ease(k.u),
          )
        },
      ],
      [
        TURN,
        (k) => {
          const { t } = k,
            h = k.s.p('a', 'head', [0.05, 0.05, 0]),
            z = follow(k, 'z', [h[0], 0, h[2]], 9),
            d = aside(k.s),
            n = Math.abs(d) / RIGHT,
            w = smooth(BACK - 4, 200, t)
          return {
            ...go(
              cam([z[0] + 0.24 - d * 0.8, 1.3, z[2] + 1.95 - 0.4 * n], [z[0] + 0.03 * n - d * 0.8, 1.4, z[2]], 34, 3),
              cam([z[0] + 0.2 - d * 0.66, 1.42, z[2] + 1.62 - 0.5 * n], [z[0] + 0.06 - d * 0.66, 1.45, z[2]], 33, 0),
              w,
            ),
            focus: h,
            open: 3,
          }
        },
      ],
    ],
  }
}

const WIPE = 32,
  LIFT = 76,
  SLAM = 108,
  FIST = 138,
  PRESS = 39
export function win_mako(s: Scene): SceneSpec {
  const real = s.world.stage.props?.hammer,
    ham = Array.isArray(real?.at) ? real : null,
    at = [((ham ? ham.at[0] : 3.15) - s.x) * s.face, ham ? ham.at[2] : -7.5],
    l = Math.hypot(...at),
    way = [at[0] / l, at[1] / l],
    turn = Math.atan2(-way[1], -way[0]) * 57.3
  const eye = (back: number, up: number, side: number): Vec3 => [
      -way[0] * back - way[1] * side * -s.face,
      up,
      -way[1] * back + way[0] * side * -s.face,
    ],
    aim = (up: number, d: number): Vec3 => [way[1] * d * s.face, up, -way[0] * d * s.face]
  const f = [-way[0], 0, -way[1]],
    right = [-f[2], 0, f[0]],
    front = (q: Scene) => add(q.p('a', 'chest'), [f[0] * 0.39, 0.07, f[2] * 0.39]),
    die = [at[0], (ham ? ham.at[1] : 0.5) + 0.25, at[1] + 1.0]
  let gone: (() => void) | null = null,
    asked = false
  return {
    len: 210,
    stay: true,
    enter: 0.8,
    leave: 0,
    a: {
      loose: 1.6,
      breath: 1.7,
      jolts: [[SLAM, { cp: 7, hp: 7 }, 5, 7]],
      keys: [
        [0, { from: 'stance' }],
        [
          20,
          {
            root: [-0.02, -0.07, 0],
            turn: [60, 2, 0],
            waist: [0, 0, 0],
            chest: [0, 6, 0],
            neck: [0, 6, 0],
            head: [30, 14, 0],
            aL: [0.7, 0, 20, 60],
            hL: ['fist', 30, 0, 0],
            aR: [0.9, -76, 74, 34],
            hR: ['fist', 30, 0, 0],
            pL: [0.24, -0.14, 30, 0, 0, 10],
            pR: [-0.24, 0.14, 74, 0, 0, 12],
          },
          'io',
        ],
        [WIPE, { head: [40, 8, -5] }, 'io'],
        [WIPE + 14, { head: [34, 10, 5], aL: [0.86, -50, 0, 50] }, 'io'],
        [
          TURN,
          {
            from: 'stance',
            go: [0, 0, turn],
            root: [0, -0.06, 0],
            turn: [0, 0, 0],
            waist: [0, 0, 0],
            chest: [0, 0, 0],
            neck: [0, 4, 0],
            head: [0, 8, 0],
            aL: [0.9, -76, 36, 34],
            hL: ['half', 30, 0, 0],
            aR: [0.9, -76, 36, 34],
            hR: ['fist', 30, 0, 0],
            pL: [0.06, -0.24, -16, 0, 0, 10],
            pR: [-0.04, 0.24, 18, 0, 0, 12],
          },
          'cut',
        ],
        [LIFT, { root: [-0.01, -0.05, 0], hL: ['open', 0, 0, 0], head: [0, 4, 0], aR: [0.84, -20, 60, 60] }, 'io'],
        [
          SLAM - 10,
          {
            root: [-0.03, -0.04, 0],
            turn: [-12, -4, 0],
            waist: [-8, -2, 0],
            chest: [-16, -6, 0],
            head: [16, 2, 0],
            aR: [0.8, -6, 74, 80],
          },
          'io',
        ],
        [
          SLAM,
          {
            root: [0.03, -0.1, 0],
            turn: [6, 6, 0],
            waist: [5, 5, 0],
            chest: [10, 9, 0],
            neck: [0, 0, 0],
            head: [-10, 8, 0],
            aR: [0.6, -10, 40, 60],
          },
          'whip',
        ],
        [SLAM + 14, { root: [0.02, -0.08, 0], head: [-4, 2, 0] }, 'io'],
        [
          FIST,
          {
            root: [-0.01, -0.03, 0],
            turn: [0, -2, 0],
            waist: [0, -4, 0],
            chest: [-6, -10, 0],
            neck: [0, -8, 0],
            head: [0, -12, 0],
            aR: [0.955, 80, 16, 40],
            hR: ['fist', 0, 0, 0],
            aL: [0.9, -66, 50, 50],
            hL: ['fist', 40, 0, 0],
          },
          'whip',
        ],
        [166, { chest: [-6, -8, 0], head: [2, -8, 0] }, 'io'],
        [
          194,
          {
            root: [0, -0.06, 0],
            turn: [0, 4, 0],
            waist: [0, 2, 0],
            chest: [0, 6, 0],
            neck: [0, 4, 0],
            head: [4, 4, 3],
            aR: [0.88, -66, 50, 50],
            hR: ['fist', 40, 0, 0],
            aL: [0.88, -66, 50, 50],
          },
          'io',
        ],
        [210, {}, 'io'],
      ],
    },
    pace: [
      [0, 1],
      [SLAM - 4, 1],
      [SLAM - 1, 0.55],
      [SLAM + 1, 0.2],
      [SLAM + 9, 0.4],
      [SLAM + 17, 0.95],
      [210, 1],
    ],
    holds: [[SLAM + 1.2, 0.08]],
    grade: [
      [0, {}],
      [TURN, { con: 1.05, vig: 0.34 }],
      [400, { con: 1.05, vig: 0.36 }],
    ],
    start: (q) => {
      ham?.lift?.()
      q.feel('a', 'effort', 0.4)
    },
    stop: () => {
      gone?.()
      gone = null
    },
    cues: [
      [
        TURN,
        (q: Scene) => {
          const x = ham ? ham.at[0] : 3.15
          gone = clearing(q.world, [Math.min(q.x, x) - 1.8, Math.max(q.x, x) + 1.8], [-7.2, -4])
          q.feel('a', 'neutral', 1)
          q.cue('rise', 0, { db: -4 })
        },
      ],
      [SLAM - 8, (q) => q.cue('whip', 0)],
      [
        SLAM,
        (q: Scene) => {
          q.cue('press', at[0])
          q.cue('boom', 0)
          q.kick(1)
          q.feel('a', 'rage', 1)
          q.dust([0, 0, 0], 0.8)
          clang(q, die, 'crush')
          clang(q, add(die, [0, 0.5, 0]), 'heavy')
          q.world.stage.crowd?.('cheer', 1)
        },
      ],
      [FIST - 8, (q) => q.cue('whip', 0, { db: -4 })],
      [
        FIST,
        (q: Scene) => {
          q.feel('a', 'shout', 1)
          q.world.stage.crowd?.('chant', 1)
        },
      ],
      [176, (q) => q.feel('a', 'grin', 0.6)],
    ],
    each: (q, t: number) => {
      if (ham && !asked && t >= SLAM - PRESS) {
        asked = true
        ham.drop()
      }
    },
    fix: (q, t: number) => {
      const { A } = q,
        w = smooth(8, WIPE - 8, t) * smooth(WIPE + 14, WIPE + 5, t)
      if (w > 0 && t < TURN) {
        const n = smooth(WIPE - 9, WIPE + 6, t)
        A.hand('L', q.p('a', 'head', [0.125, -0.035, lerp(0.05, -0.1, n)]), {
          k: w,
          off: [0, -0.02, -0.035],
          dir: [-0.8, 0.1, 0.45],
          palm: [0.5, -0.25, 0.85],
          pole: [0.2, -0.5, -1],
          lean: 8,
        })
      }
      const palm = smooth(TURN + 4, LIFT, t) * smooth(SLAM + 20, SLAM + 10, t)
      if (palm > 0)
        A.hand('L', add(front(q), [-right[0] * 0.03, 0, -right[2] * 0.03]), {
          k: palm,
          dir: [f[0] * 0.45, 0.9, f[2] * 0.45],
          palm: right,
          pole: [-right[0], -0.5, -right[2]],
          lean: 6,
        })
      const hit = smooth(SLAM - 5, SLAM, t) * smooth(SLAM + 20, SLAM + 10, t)
      if (hit > 0)
        A.hand('R', add(front(q), [right[0] * 0.035, 0, right[2] * 0.035]), {
          k: hit,
          dir: [-right[0], 0, -right[2]],
          palm: [-f[0], -0.4, -f[2]],
          pole: [right[0], -0.1, right[2]],
          off: [0, -0.085, 0],
          lean: 6,
        })
    },
    shots: [
      [
        0,
        ({ u }) =>
          go(cam([1.4, 1.4, 2.7], [0.06, 1.3, 0], 36, 0), cam([1.0, 1.56, 1.65], [0.08, 1.64, 0], 33, -2), ease(u)),
      ],
      [
        TURN,
        (k) => {
          const d = aside(k.s) * k.s.face,
            w = smooth(FIST - 8, FIST + 14, k.t)
          return go(
            go(
              cam(eye(2.05, 0.98, 0.55), aim(1.44, d), 46, -3),
              cam(eye(1.75, 1.06, 0.5), aim(1.44, d), 45, 1),
              ease((k.t - TURN) / (SLAM - TURN)),
            ),
            go(
              cam(eye(2.6, 0.6, 0.6), aim(1.58, d * 1.1), 47, 0),
              cam(eye(1.55, 1.36, 0.42), aim(1.64, d * 0.82), 40, 0),
              smooth(FIST + 30, 208, k.t),
            ),
            w,
          )
        },
      ],
    ],
  }
}
