import type { ClipDraft, Pose } from '../src/anim/pose.ts'
import type { SceneFrame } from '../src/cinema/shots.ts'
import { cam, go, ease, wide } from '../src/cinema/shots.ts'
import { FOOTWORK } from './footwork.ts'
const guard = FOOTWORK.walkF.keys[0][1]
const cover: Pose = {
  ...guard,
  root: [-0.132, -0.142, -0.006],
  turn: [24, 6, 0],
  neck: [-13, 0, 2],
  head: [3, 14, -1],
  aL: [0.48, 14, 6, 18],
  aR: [0.53, 14, 5, 12],
}
export const COVER: ClipDraft = {
  flow: 'none',
  keys: [
    [0, cover],
    [3, { ...cover, root: [-0.157, -0.165, -0.006], chest: [4, 2, -2] }],
    [10, cover],
  ],
}

export interface Entrance {
  len: number
  stay: boolean
  enter: number
  leave?: number
  melt: number
  a: ClipDraft & { breath?: number }
  shots: [start: number, move: (frame: { u: number }) => ReturnType<typeof go>][]
}

export function enter_ranger(): Entrance {
  return {
    len: 112,
    stay: true,
    enter: 0,
    leave: 0.56,
    melt: 0,
    a: {
      keys: [
        [0, { ...guard, turn: [30, 2, 0], head: [7, 22, 0], aL: [0.77, -51, 15, 30], aR: [0.69, -42, 30, 24] }],
        [19, { head: [4, 7, -2], aL: [0.63, -12, 8, 25], aR: [0.58, -6, 10, 23] }, 'io'],
        [33, guard, 'io'],
        [43, { ...cover, turn: [23, 8, 6], root: [-0.136, -0.166, 0.05] }, 'in'],
        [52, { ...guard, root: [-0.09, -0.133, -0.012], turn: [25, 6, 0] }, 'out'],
        [
          60,
          {
            ...guard,
            root: [-0.025, -0.106, -0.005],
            turn: [36, 3, 1],
            chest: [14, 2, 0],
            aL: [0.996, 7, -4, 14],
            hL: ['fist', 25, 0, 0],
            pR: [-0.304, 0.269, 37, 0, 23, 3],
          },
          'whip',
        ],
        [64, { aL: [0.91, 6, 0, 21] }, 'in'],
        [77, guard, 'out'],
        [92, { ...guard, root: [-0.13, -0.132, 0.008], head: [2, 14, 0] }],
        [112, guard, 'io'],
      ],
    },
    shots: [
      [
        0,
        ({ u }: { u: number }) =>
          go(cam([1.4, 1.22, 1.62], [0.02, 1.35, 0], 31), cam([1.24, 1.54, 0.93], [0.08, 1.47, 0], 30), ease(u)),
      ],
      [
        46,
        ({ u }: { u: number }) =>
          go(cam([1.52, 0.98, 2.62], [0.16, 1.12, 0], 34), cam([0.6, 1.14, 3.1], [0.15, 1, 0], 38), ease(u)),
      ],
    ],
  }
}

export function win_ranger(s: SceneFrame): Entrance {
  const stand: Pose = {
    ...guard,
    root: [-0.085, -0.055, 0],
    turn: [15, 2, 0],
    waist: [0, 1, 0],
    chest: [-8, 1, 0],
    neck: [0, 0, 0],
    head: [10, 1, 0],
    aL: [0.88, -66, 12, 18],
    aR: [0.72, -28, 11, 35],
  }
  const high: Pose = { ...stand, turn: [12, 0, -3], aR: [0.94, 76, 15, 16], hR: ['fist', 36, 0, 0], head: [-5, -4, 0] }
  const shift = 0.43 * s.face * wide(s)
  return {
    len: 250,
    stay: true,
    enter: 0.75,
    melt: 10,
    a: {
      breath: 1,
      keys: [
        [0, guard],
        [34, { ...stand, head: [7, 17, 0] }, 'io'],
        [61, stand, 'io'],
        [79, { ...stand, aR: [0.56, 17, 12, 25], head: [0, 5, 1] }, 'io'],
        [100, high, 'out'],
        [145, { ...high, head: [-6, 0, 1] }],
        [179, { ...stand, aR: [0.59, 5, 9, 17], head: [-2, 9, 0] }, 'io'],
        [208, { ...stand, head: [-3, 2, 0] }, 'io'],
        [250, { ...stand, head: [-2, 4, 0] }, 'io'],
      ],
    },
    shots: [
      [
        0,
        ({ u }: { u: number }) =>
          go(cam([1.82, 1.04, 2.45], [0.1, 1.17, 0], 38), cam([1.46, 0.95, 2.12], [0.07, 1.37, 0], 40), ease(u)),
      ],
      [
        152,
        ({ u }: { u: number }) =>
          go(
            cam([1.37 - shift, 1.16, 1.4], [0.12 - shift, 1.39, 0], 36),
            cam([1.06 - shift, 1.46, 1.16], [0.12 - shift, 1.47, 0], 36),
            ease(u),
          ),
      ],
    ],
  }
}
