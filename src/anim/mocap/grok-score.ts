import type { Cue, Score } from './types.ts'
import { BASE } from './base-score.ts'

const JUMP: Cue = {
  take: 'g_jump',
  keys: [
    [0, 20.5],
    [2.4, 22.1],
    [7, 23.5],
    [50, 32.5],
    [100, 41.7],
  ],
  how: 'air',
  rise: [
    [0, -0.2],
    [3, -0.19],
    [12, -0.12],
    [50, 0],
    [80, 0],
    [100, -0.09],
  ],
}

export const GROK_SCORE: Score = {
  ...BASE.mako,
  enter: {
    take: 'g_enter',
    go: 'home',
    keys: [
      [0, 11],
      [26, 40],
      [40, 52],
      [76, 94],
    ],
  },
  won: {
    take: 'g_win',
    go: 'home',
    keys: [
      [0, 47],
      [60, 83],
      [104, 101],
    ],
    stay: [70, 104],
  },
  idle: { take: 'g_idle', loop: true },
  squat: {
    take: 'g_jump',
    keys: [
      [0, 19],
      [2, 18],
      [4, 21.5],
    ],
  },
  jumpN: JUMP,
  jumpB: JUMP,
  jumpF: { ...JUMP, take: 'g_jumpf' },
  land: {
    take: 'g_jump',
    keys: [
      [0, 41.7],
      [3, 44],
      [8, 50],
      [16, 64],
    ],
  },
  landHard: {
    take: 'g_slam',
    keys: [
      [0, 0],
      [5, 4],
      [12, 9],
      [26, 25],
    ],
    blend: 6,
  },
  reach: {
    take: 'g_jump',
    keys: [
      [0, 34],
      [9, 41.7],
    ],
    how: 'air',
    rise: [
      [0, 0],
      [5, -0.02],
      [9, -0.09],
    ],
  },
  jA: {
    take: 'g_airknee',
    go: true,
    keys: [
      [0, 19],
      [7, 25],
      [13, 28],
      [34, 40],
    ],
    how: 'air',
    strikes: ['RightLeg', 'RightUpLeg'],
  },
  jB: {
    take: 'g_airkick',
    go: true,
    keys: [
      [0, 5],
      [10, 12],
      [16, 14],
      [38, 21],
    ],
    how: 'air',
    strikes: ['LeftFoot', 'LeftLeg'],
  },
  walkF: { take: 'g_walk', loop: true, go: true, gait: [0.66, 0] },
  walkB: { take: 'g_back', loop: true, go: true, gait: [0.66, 0] },
  dash: {
    take: 'g_dash',
    go: true,
    keys: [
      [0, 5],
      [20, 24],
    ],
  },
  backdash: {
    take: 'g_backdash',
    go: true,
    keys: [
      [0, 6],
      [20, 23],
    ],
  },
  guard: {
    take: 'g_guard',
    go: true,
    keys: [
      [0, 7],
      [5, 13],
      [30, 27],
    ],
  },
  crouchIdle: { take: 'g_idle', loop: true, low: { top: 1.36, tilt: 16, bow: 14, back: 0.07, arms: 0.9 } },
  guardLow: {
    take: 'g_guard',
    go: true,
    keys: [
      [0, 7],
      [5, 13],
      [30, 27],
    ],
    low: { top: 1.36, tilt: 16, bow: 14, back: 0.07, arms: 0.9 },
  },
  hitCrouch: [
    { take: 'hit_head_s1', hit: [3, 8, 32], low: { top: 1.36, tilt: 16, bow: 14, back: 0.07, arms: 0.9 } },
    { take: 'hit_body_u', hit: [12, 17, 45], low: { top: 1.26, tilt: 4, bow: 0, back: 0.07, arms: 0.9 } },
  ],
  A: {
    take: 'g_jab',
    keys: [
      [0, 4],
      [6, 10],
      [8, 11.2],
      [20, 28],
    ],
    strikes: ['LeftHand', 'LeftForeArm'],
  },
  AA: {
    take: 'g_cross',
    keys: [
      [0, 4],
      [8, 13],
      [10, 14.2],
      [24, 32],
    ],
    strikes: ['RightHand', 'RightForeArm'],
  },
  B: {
    take: 'g_hook',
    keys: [
      [0, 4],
      [10, 15],
      [13, 16.2],
      [30, 34],
    ],
    strikes: ['LeftHand', 'LeftForeArm'],
  },
  C: {
    take: 'g_kick',
    keys: [
      [0, 4],
      [15, 18],
      [18, 20],
      [42, 41],
    ],
    strikes: ['RightFoot', 'RightLeg'],
  },
  dA: {
    take: 'g_lowjab',
    keys: [
      [0, 4],
      [6, 12],
      [8, 13.2],
      [19, 31],
    ],
    strikes: ['LeftHand', 'LeftForeArm'],
    low: { top: 1.28, tilt: 12, bow: 10, back: 0.07, arms: 0.3 },
  },
  dB: {
    take: 'g_lowkick',
    keys: [
      [0, 7.8],
      [11, 21],
      [14, 23],
      [33, 43],
    ],
    strikes: ['RightFoot', 'RightLeg'],
    low: { top: 1.4, tilt: 10, bow: 10, back: 0.07, arms: 0.7 },
  },
  dC: {
    take: 'g_upper',
    keys: [
      [0, 4],
      [11, 15],
      [16, 17.5],
      [42, 33],
    ],
    strikes: ['RightHand', 'RightForeArm'],
  },
  S: {
    take: 'g_push',
    go: true,
    keys: [
      [0, 4],
      [15, 20],
      [20, 22],
      [44, 36],
    ],
    strikes: ['LeftFoot', 'LeftLeg'],
  },
  fS: {
    take: 'g_spinkick',
    go: true,
    keys: [
      [0, 4],
      [19, 24],
      [22, 26],
      [52, 48],
    ],
    strikes: ['RightFoot', 'RightLeg'],
  },
  dS: {
    take: 'g_axe',
    go: true,
    keys: [
      [0, 7],
      [6, 13.5],
      [16, 20.5],
      [22, 25],
      [26, 27.5],
      [50, 42],
    ],
    strikes: ['LeftFoot', 'LeftLeg'],
  },
  bS: {
    take: 'g_ready',
    go: true,
    keys: [
      [0, 2],
      [7, 10],
      [34, 28],
      [50, 39],
    ],
  },
  rDuck: {
    take: 'g_duck',
    go: true,
    keys: [
      [0, 10],
      [4, 14],
      [13, 22],
    ],
    blend: 3,
  },
  rSlip: {
    take: 'g_slip',
    go: true,
    keys: [
      [0, 7],
      [4, 12],
      [13, 22],
    ],
    blend: 3,
  },
  rHop: {
    take: 'g_hopkick',
    keys: [
      [0, 2],
      [4, 7],
      [12, 16],
      [13, 17],
    ],
    blend: 3,
  },
  rHigh: {
    take: 'g_upper',
    keys: [
      [0, 11],
      [7, 15.3],
      [12, 17.3],
      [34, 33],
    ],
    strikes: ['RightHand', 'RightForeArm'],
    blend: 5,
  },
  rMid: {
    take: 'g_knee',
    go: 'home',
    keys: [
      [0, 12],
      [7, 19],
      [12, 22],
      [30, 42],
    ],
    strikes: ['RightLeg', 'RightUpLeg'],
  },
  rLow: {
    take: 'g_hopkick',
    keys: [
      [0, 16],
      [9, 26.5],
      [13, 30.5],
      [36, 46],
    ],
    strikes: ['LeftFoot', 'LeftLeg'],
    blend: 2,
  },
  rBack: {
    take: 'g_deflect',
    go: true,
    keys: [
      [0, 9],
      [5, 13],
      [22, 26],
    ],
    blend: 3,
    fist: 'L',
  },
  T: {
    take: 'g_push',
    go: true,
    keys: [
      [0, 6],
      [14, 20],
      [16, 22],
      [44, 36],
    ],
    strikes: ['LeftFoot', 'LeftLeg'],
  },
  T2: {
    take: 'g_knee',
    go: 'home',
    keys: [
      [0, 12],
      [7, 19],
      [10, 23],
      [17, 33],
    ],
    strikes: ['RightLeg', 'RightUpLeg'],
    blend: 5,
  },
  T3: {
    take: 'g_upper',
    go: 'home',
    keys: [
      [0, 9],
      [8, 15.3],
      [12, 17.3],
      [16, 19.7],
    ],
    strikes: ['RightHand', 'RightForeArm'],
    blend: 6,
  },
  T4: {
    take: 'g_twice',
    keys: [
      [0, 0],
      [17, 17],
    ],
    strikes: ['RightFoot', 'RightLeg'],
    blend: 5,
  },
  T5: {
    take: 'g_twice',
    keys: [
      [0, 16],
      [21, 37],
    ],
    strikes: ['RightFoot', 'RightLeg'],
    blend: 2,
  },
  T6: {
    take: 'g_spinkick',
    go: true,
    keys: [
      [0, 7],
      [14, 24],
      [20, 26.5],
      [44, 48],
    ],
    strikes: ['RightFoot', 'RightLeg'],
    blend: 8,
  },
}
