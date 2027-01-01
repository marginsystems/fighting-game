// @ts-nocheck
import { IN, EDGE, NEAR, RISE, STATUE, reaches } from '../sim/limits.ts'
import { footing } from '../sim/fighter.ts'
import { keysOf, frameData } from '../sim/frames.ts'
import { chance } from '../math.ts'

export const LEVELS = [
  null,
  {
    delay: 27,
    pause: [24, 60],
    guard: 0.3,
    tech: 0.05,
    air: 0.08,
    punish: 0.1,
    drop: 0.45,
    confirm: 0,
    fire: 0.1,
    learn: 0.15,
    calm: 600,
    route: 1,
  },
  {
    delay: 22,
    pause: [14, 40],
    guard: 0.5,
    tech: 0.15,
    air: 0.22,
    punish: 0.35,
    drop: 0.26,
    confirm: 0.35,
    fire: 0.3,
    learn: 0.35,
    calm: 480,
    route: 2,
  },
  {
    delay: 19,
    pause: [14, 36],
    guard: 0.8,
    tech: 0.22,
    air: 0.3,
    punish: 0.5,
    drop: 0.24,
    confirm: 0.4,
    fire: 0.3,
    learn: 0.9,
    calm: 360,
    route: 2,
  },
  {
    delay: 15,
    pause: [6, 20],
    guard: 0.75,
    tech: 0.42,
    air: 0.56,
    punish: 0.78,
    drop: 0.08,
    confirm: 0.85,
    fire: 0.8,
    learn: 0.93,
    calm: 210,
    route: 4,
  },
  {
    delay: 13,
    pause: [2, 10],
    guard: 0.9,
    tech: 0.6,
    air: 0.8,
    punish: 0.97,
    drop: 0.015,
    confirm: 1,
    fire: 1,
    learn: 1,
    calm: 165,
    route: 5,
  },
]

export const CATCH = [null, [5, 0.7, 7, 0.25, 0.1], [5, 0.65, 8], [4, 0.75, 8], [4, 0.95, 9], [4, 0.98, 9]]
const SLOW = 0.015,
  ANYWAY = 0.1
const HASTE = 16,
  REST = 60
const LYING = ['held', 'float', 'wall', 'down', 'rise']

export const ROUTES = {
  sable: {
    A: [
      [1, 0, 'B'],
      [2, 0, 'B C'],
      [3, 0, 'B C fS'],
      [4, 0, 'B dC ^ jA jB jC'],
      [5, 0, 'B dB dC ^ jA jC jS'],
      [4, 1, 'B C S+'],
    ],
    B: [
      [2, 0, 'C'],
      [3, 0, 'C fS'],
      [4, 0, 'dC ^ jA jB jC'],
      [5, 0, 'dB dC ^ jB jC'],
      [4, 1, 'C S+'],
    ],
    C: [
      [2, 0, 'fS'],
      [4, 1, 'S+'],
      [5, 1, 'fS+'],
    ],
    dA: [
      [1, 0, 'dB'],
      [3, 0, 'B C fS'],
      [4, 0, 'B dC ^ jA jB jC'],
      [5, 0, 'B dB dC ^ jA jB jC'],
    ],
    dB: [
      [4, 0, 'dC ^ jB jC'],
      [3, 0, ''],
    ],
    dC: [
      [2, 0, '^ jA jB'],
      [3, 0, '^ jA jB jC'],
      [5, 0, '^ jA jB jC jS'],
      [5, 1, '^ jA jS+'],
    ],
    jA: [
      [2, 0, 'jB'],
      [3, 0, 'jB jC'],
    ],
    jB: [[3, 0, 'jC']],
    jC: [],
    S: [],
    fS: [[5, 1, 'S+']],
    dS: [],
    jS: [],
  },
  mako: {
    A: [
      [1, 0, 'B'],
      [2, 0, 'B C'],
      [3, 0, 'B fS'],
      [4, 0, 'B dC ^ jA jS'],
      [5, 0, 'dA B dC ^ jA jB jS'],
      [4, 1, 'B C fS+'],
    ],
    B: [
      [2, 0, 'C'],
      [3, 0, 'C fS'],
      [4, 0, 'dC ^ jA jS'],
      [5, 0, 'dC ^ jB jS'],
      [4, 1, 'C fS S+'],
    ],
    C: [
      [2, 0, 'fS'],
      [4, 1, 'fS+'],
    ],
    dA: [
      [1, 0, 'dB'],
      [3, 0, 'B fS'],
      [4, 0, 'B dC ^ jA jS'],
    ],
    dB: [
      [4, 0, 'dC ^ jS'],
      [3, 0, 'fS'],
    ],
    dC: [
      [2, 0, '^ jA jB'],
      [4, 0, '^ jA jS'],
      [5, 0, '^ jB jS'],
    ],
    jA: [
      [2, 0, 'jB'],
      [3, 0, 'jB jS'],
    ],
    jB: [[3, 0, 'jS']],
    jC: [],
    S: [[5, 1, 'fS+']],
    'S+': [
      [3, 0, 'dC ^ jA jS'],
      [2, 0, 'B C'],
    ],
    fS: [],
    dS: [],
    jS: [],
  },
  vesper: {
    A: [
      [1, 0, 'B'],
      [2, 0, 'B C'],
      [3, 0, 'B S'],
      [4, 0, 'B dC ^ jA jB jC'],
      [5, 0, 'B dC ^ jA jC jS'],
      [4, 1, 'B C S+'],
    ],
    B: [
      [2, 0, 'C'],
      [3, 0, 'C fS'],
      [4, 0, 'dC ^ jA jB jC'],
      [5, 0, 'dC ^ jB jC jS'],
      [4, 1, 'C S+'],
    ],
    C: [
      [2, 0, 'S'],
      [3, 0, 'fS'],
      [4, 1, 'S+'],
      [5, 1, 'fS+'],
    ],
    dA: [
      [1, 0, 'dB'],
      [3, 0, 'B S'],
      [4, 0, 'B dC ^ jA jB jC'],
    ],
    dB: [
      [4, 0, 'dC ^ jB jC'],
      [3, 0, ''],
    ],
    dC: [
      [2, 0, '^ jA jB'],
      [3, 0, '^ jA jB jC'],
      [5, 0, '^ jA jB jC jS'],
      [5, 1, '^ jA jS+'],
    ],
    jA: [
      [2, 0, 'jB'],
      [3, 0, 'jB jC'],
    ],
    jB: [[3, 0, 'jC']],
    jC: [],
    S: [],
    fS: [[5, 1, 'S+']],
    dS: [],
    jS: [],
  },
  wren: {
    A: [
      [1, 0, 'AA'],
      [2, 0, 'AA B'],
      [3, 0, 'AA B S'],
      [4, 0, 'AA dC ^ jA jB jC'],
      [5, 0, 'AA dC ^ jA jC jS'],
      [4, 1, 'AA B S+'],
    ],
    B: [
      [2, 0, 'C'],
      [3, 0, 'C S'],
      [4, 0, 'dC ^ jA jB jC'],
      [5, 0, 'dC ^ jB jC jS'],
      [4, 1, 'C S+'],
    ],
    C: [
      [2, 0, 'S'],
      [3, 0, 'fS'],
      [4, 1, 'S+'],
      [5, 1, 'dS+'],
    ],
    fC: [],
    dA: [
      [1, 0, 'dB'],
      [3, 0, 'B S'],
      [4, 0, 'B dC ^ jA jB jC'],
    ],
    dB: [
      [4, 0, 'dC ^ jB jC'],
      [3, 0, ''],
    ],
    dC: [
      [2, 0, '^ jA jB'],
      [3, 0, '^ jA jB jC'],
      [5, 0, '^ jA jB jC jS'],
      [5, 1, '^ jA jS+'],
    ],
    jA: [
      [2, 0, 'jB'],
      [3, 0, 'jB jC'],
    ],
    jB: [[3, 0, 'jC']],
    jC: [],
    S: [],
    fS: [],
    dS: [],
    jS: [],
  },
  bram: {
    A: [
      [1, 0, 'AA'],
      [2, 0, 'AA B'],
      [3, 0, 'AA B S'],
      [4, 0, 'B dC ^ jA jS'],
      [5, 0, 'AA dC ^ jA jB jS'],
      [4, 1, 'AA B S+'],
    ],
    B: [
      [2, 0, 'S'],
      [4, 0, 'dC ^ jA jS'],
      [5, 0, 'dC ^ jB jS'],
      [4, 1, 'S+'],
    ],
    C: [
      [2, 0, 'S'],
      [4, 1, 'S+'],
    ],
    dA: [
      [1, 0, 'dB'],
      [3, 0, 'B S'],
      [4, 0, 'B dC ^ jA jS'],
    ],
    dB: [
      [4, 0, 'dC ^ jS'],
      [3, 0, ''],
    ],
    dC: [
      [2, 0, '^ jA jB'],
      [4, 0, '^ jA jS'],
      [5, 0, '^ jB jS'],
    ],
    jA: [
      [2, 0, 'jB'],
      [3, 0, 'jB jS'],
    ],
    jB: [[3, 0, 'jS']],
    jC: [],
    S: [],
    dS: [
      [2, 0, 'B'],
      [3, 0, 'B S'],
      [4, 0, 'dC ^ jA jS'],
    ],
    jS: [],
  },
  flint: {
    A: [
      [1, 0, 'B'],
      [2, 0, 'B C'],
      [3, 0, 'B S'],
      [4, 0, 'B dC ^ jA jS'],
      [5, 0, 'dA B dC ^ jA jB jS'],
      [4, 1, 'B C fS+'],
    ],
    B: [
      [2, 0, 'C'],
      [3, 0, 'C fS'],
      [4, 0, 'dC ^ jA jS'],
      [5, 0, 'dC ^ jB jS'],
      [4, 1, 'C S+'],
    ],
    C: [
      [2, 0, 'fS'],
      [4, 1, 'fS+'],
    ],
    dA: [
      [1, 0, 'dB'],
      [3, 0, 'B S'],
      [4, 0, 'B dC ^ jA jS'],
    ],
    dB: [
      [4, 0, 'dC ^ jS'],
      [3, 0, 'S'],
    ],
    dC: [
      [2, 0, '^ jA jB'],
      [4, 0, '^ jA jS'],
      [5, 0, '^ jB jS'],
    ],
    jA: [
      [2, 0, 'jB'],
      [3, 0, 'jB jS'],
    ],
    jB: [[3, 0, 'jS']],
    jC: [],
    S: [
      [2, 0, 'A B'],
      [3, 0, 'B C fS'],
      [4, 0, 'B dC ^ jA jS'],
      [5, 1, 'B C fS+'],
    ],
    'S+': [],
    fS: [],
    dS: [],
    jS: [],
  },
}
export const SHORTER = {
  'dA B dC ^ jA jB jS': 'dA B dC ^ jA jS',
  'dC ^ jB jS': 'dC ^ jA jS',
  '^ jB jS': '^ jA jS',
  'jB jS': 'jS',
}
const PLAY = {
  sable: [
    ['walk', 3.2, 1.7, 9],
    ['dash', 1.5, 1.9, 4.2],
    ['shoot', 1.7, 2.3, 9, 'S'],
    ['jump', 1.1, 1.5, 2.7],
    ['strike', 0.7, 1.9, 2.6, 'fS'],
    ['strike', 2.2, 1.2, 1.98, 'B'],
    ['strike', 0.9, 1.5, 2.3, 'C'],
    ['strike', 1.0, 0.6, 1.6, 'dB'],
    ['strike', 1.6, 0.6, 1.4, 'dA'],
    ['strike', 1.7, 0.6, 1.5, 'A'],
    ['strike', 0.5, 0.6, 1.3, 'dC'],
    ['throw', 1.7, 0.6, 1.5, 'G'],
    ['back', 0.9, 0.6, 1.6],
    ['hover', 1.2, 1.5, 3.2],
    ['wait', 0.8, 0.6, 2.2],
    ['skill', 1.5, 1.6, 4.6, 'bS'],
  ],
  mako: [
    ['walk', 2.8, 2.0, 9],
    ['dash', 1.3, 2.0, 4.5],
    ['shoot', 1.0, 2.0, 4.0, 'dS'],
    ['jump', 0.7, 1.0, 2.1],
    ['strike', 1.0, 1.8, 2.7, 'fS'],
    ['strike', 1.9, 1.5, 2.2, 'S'],
    ['strike', 1.9, 1.2, 1.95, 'B'],
    ['strike', 0.9, 1.0, 2.05, 'C'],
    ['strike', 1.0, 0.6, 1.65, 'dB'],
    ['strike', 1.3, 0.6, 1.4, 'dA'],
    ['strike', 1.6, 0.6, 1.55, 'A'],
    ['strike', 0.5, 0.6, 1.3, 'dC'],
    ['throw', 1.2, 0.6, 1.6, 'G'],
    ['throw', 0.8, 0.8, 2.0, 'fG'],
    ['back', 0.5, 0.6, 1.5],
    ['hover', 1.0, 1.6, 3.2],
    ['wait', 0.9, 0.6, 2.2],
    ['skill', 3.6, 2.0, 9, 'bS'],
  ],
  vesper: [
    ['walk', 1.9, 2.2, 9],
    ['dash', 1.0, 2.0, 4.2],
    ['shoot', 3.0, 2.3, 9, 'S'],
    ['shoot', 1.5, 2.5, 9, 'bS'],
    ['jump', 0.8, 1.5, 2.7],
    ['strike', 1.0, 1.7, 2.6, 'fS'],
    ['strike', 1.9, 1.0, 1.75, 'B'],
    ['strike', 1.2, 1.3, 2.0, 'C'],
    ['strike', 1.0, 0.6, 1.6, 'dB'],
    ['strike', 1.6, 0.6, 1.4, 'dA'],
    ['strike', 1.6, 0.6, 1.5, 'A'],
    ['strike', 0.5, 0.6, 1.3, 'dC'],
    ['throw', 1.2, 0.6, 1.5, 'G'],
    ['back', 1.6, 0.6, 2.0],
    ['hover', 1.2, 1.7, 3.4],
    ['wait', 0.7, 0.6, 2.2],
  ],
  flint: [
    ['walk', 3.6, 1.8, 9],
    ['dash', 1.7, 2.0, 4.5],
    ['jump', 0.8, 1.0, 2.1],
    ['strike', 0.9, 1.8, 2.6, 'fS'],
    ['strike', 1.8, 0.9, 1.7, 'S'],
    ['strike', 1.7, 1.0, 1.85, 'B'],
    ['strike', 1.1, 1.3, 2.1, 'C'],
    ['strike', 1.0, 0.6, 1.65, 'dB'],
    ['strike', 0.5, 0.8, 2.0, 'dS'],
    ['strike', 1.3, 0.6, 1.4, 'dA'],
    ['strike', 1.6, 0.6, 1.55, 'A'],
    ['strike', 0.5, 0.6, 1.3, 'dC'],
    ['throw', 1.7, 0.6, 1.6, 'G'],
    ['throw', 1.4, 0.8, 2.1, 'fG'],
    ['back', 0.3, 0.6, 1.5],
    ['hover', 0.8, 1.6, 3.2],
    ['wait', 0.8, 0.6, 2.2],
    ['skill', 1.3, 0.9, 2.6, 'bS'],
  ],
  wren: [
    ['walk', 2.6, 1.9, 9],
    ['dash', 1.9, 2.0, 4.4],
    ['jump', 1.0, 1.5, 2.7],
    ['strike', 1.2, 1.7, 2.9, 'fS'],
    ['strike', 0.8, 1.4, 2.3, 'S'],
    ['strike', 0.8, 0.9, 1.8, 'dS'],
    ['strike', 0.3, 1.7, 2.5, 'fC'],
    ['strike', 1.9, 1.2, 2.0, 'B'],
    ['strike', 1.0, 1.4, 2.2, 'C'],
    ['strike', 1.2, 0.7, 1.7, 'dB'],
    ['strike', 1.7, 0.6, 1.6, 'dA'],
    ['strike', 1.8, 0.7, 1.7, 'A'],
    ['strike', 0.4, 0.6, 1.3, 'dC'],
    ['throw', 0.9, 0.6, 1.5, 'G'],
    ['back', 1.2, 0.6, 1.8],
    ['hover', 1.9, 1.5, 3.4],
    ['wait', 0.6, 0.6, 2.2],
    ['skill', 2.2, 1.45, 3.1, 'bS'],
  ],
  bram: [
    ['walk', 3.8, 1.8, 9],
    ['dash', 1.4, 2.0, 4.5],
    ['jump', 0.5, 1.0, 2.1],
    ['strike', 1.6, 1.5, 2.4, 'S'],
    ['strike', 1.8, 1.0, 1.9, 'B'],
    ['strike', 1.0, 1.0, 2.0, 'C'],
    ['strike', 0.9, 0.6, 1.65, 'dB'],
    ['strike', 0.8, 0.7, 1.7, 'dS'],
    ['strike', 1.2, 0.6, 1.4, 'dA'],
    ['strike', 1.7, 0.6, 1.6, 'A'],
    ['strike', 0.4, 0.6, 1.3, 'dC'],
    ['throw', 1.1, 0.6, 1.7, 'G'],
    ['throw', 1.2, 1.2, 2.5, 'fS'],
    ['back', 0.3, 0.6, 1.5],
    ['hover', 0.7, 1.6, 3.2],
    ['wait', 0.9, 0.6, 2.2],
    ['skill', 2.0, 1.7, 2.5, 'bS'],
  ],
}
export const HABITS = {
  sable: {
    answer: ['C', 'dC', 'B', 'fS', 'dB', 'A', 'dA'],
    turn: ['B', 'A', 'dA', 'dB', 'C'],
    punish: ['C', 'B', 'dB', 'fS', 'A'],
    stop: ['B', 'C', 'dB'],
    air: [
      [0.55, 'dC'],
      [0.8, 'dS'],
      [1, 'A'],
    ],
    leap: [
      [0.45, 'jB'],
      [0.6, 'jC'],
      [0.5, 'jA'],
      [1, 'jS'],
    ],
    landed: 'B',
    cancel: 0.82,
    far: 'S',
    through: [['bS', 1.6, 9, 0.4, false, [12, 30]]],
    wake: 'dS',
  },
  mako: {
    answer: ['C', 'dC', 'B', 'fS', 'G', 'A', 'dA'],
    turn: ['B', 'A', 'dA', 'fS', 'dB'],
    punish: ['C', 'fS', 'B', 'dB', 'A'],
    stop: ['B', 'S', 'C'],
    air: [
      [0.7, 'dC'],
      [1, 'A'],
    ],
    leap: [
      [0.5, 'jB'],
      [1, 'jC'],
    ],
    under: 'jC',
    landed: 'A',
    cancel: 0.9,
    far: 'dS',
    through: [['fS', 1.5, 3.3, 0.5]],
    wake: 'dS',
  },
}
HABITS.vesper = {
  ...HABITS.sable,
  air: [
    [0.7, 'dS'],
    [0.8, 'dC'],
    [1, 'A'],
  ],
  through: [['fS', 1.2, 2.6, 0.5, true]],
  landed: 'A',
}
HABITS.flint = {
  ...HABITS.mako,
  answer: ['C', 'S', 'dC', 'B', 'G', 'A', 'dA'],
  turn: ['B', 'A', 'S', 'dA'],
  punish: ['C', 'S', 'B', 'fS', 'dB', 'A'],
  stop: ['S', 'B', 'C'],
  cancel: 0.86,
  far: null,
  reads: true,
  through: [
    ['S', 0.6, 1.6, 0.7],
    ['fS', 1.8, 2.9, 0.6, false, [20, 31]],
  ],
  wake: 'S',
}
HABITS.wren = {
  ...HABITS.sable,
  answer: ['C', 'dC', 'B', 'S', 'dB', 'A', 'dA'],
  turn: ['A', 'B', 'dA', 'dB', 'C'],
  punish: ['C', 'S', 'B', 'dB', 'A'],
  air: [
    [0.7, 'dC'],
    [1, 'A'],
  ],
  through: [
    ['S', 1.1, 2.1, 0.45, false, [8, 17]],
    ['fS', 1.2, 2.8, 0.5, true],
  ],
  landed: 'A',
  cancel: 0.86,
  far: null,
  wake: 'dS',
}
HABITS.bram = {
  ...HABITS.mako,
  answer: ['S', 'dC', 'B', 'G', 'A', 'dA'],
  turn: ['B', 'A', 'dA', 'S'],
  punish: ['S', 'B', 'dB', 'A'],
  stop: ['S', 'B', 'dB'],
  cancel: 0.9,
  far: null,
  reads: true,
  through: [['S', 1.2, 2.0, 0.6, false, [2, 19]]],
  wake: 'S',
}
export const STYLES = {
  even: {},
  rush: { walk: 1.6, dash: 2.2, jump: 1.5, wait: 0.3, hover: 0.4, back: 0.4, shoot: 0.5 },
  far: { shoot: 2.6, back: 2.2, hover: 1.6, walk: 0.6, dash: 0.5, throw: 0.7 },
  grab: { throw: 2.6, walk: 1.3, dash: 1.5, shoot: 0.6 },
  wall: { wait: 2.6, hover: 1.7, back: 1.5, dash: 0.4, jump: 0.4, walk: 0.8 },
  air: { jump: 3, dash: 1.2, wait: 0.6 },
}

export const LEAN = {
  sable: [0, 0, 0, 0.11, 0.17, 0.38],
  mako: [0, 0.74, 0.46, 0, 0, 0],
  vesper: [0, 0, 0, 0, 0.1, 0.3],
  flint: [0, 0.4, 0.15, 0.09, 0.08, 0.08],
  wren: [0, 0, 0, 0, 0, 0],
  bram: [0, 0.9, 0.5, 0, 0, 0],
}
export const LEAN_FREE = { sable: [0, 0, 0, 0, -0.12, -0.12], mako: [0, 1.16, 0.58, 0.04, 0, 0] }

ROUTES.ranger = {
  ...ROUTES.sable,
  A: [
    [1, 0, 'B'],
    [2, 0, 'B C'],
    [3, 0, 'B C S'],
    [4, 0, 'B C bS'],
    [4, 1, 'B C S+'],
  ],
  AA: [],
  B: [
    [1, 0, 'C'],
    [3, 0, 'C S'],
    [4, 0, 'C fS'],
    [4, 1, 'C S+'],
  ],
  dA: [
    [1, 0, 'B'],
    [2, 0, 'B C'],
    [3, 0, 'B C S'],
    [4, 0, 'B C fS'],
    [4, 1, 'B C S+'],
  ],
  C: [
    [2, 0, 'S'],
    [4, 1, 'S+'],
  ],
  dB: [],
  dC: [[2, 0, '^ jA jB']],
  fS: [],
  bS: [],
}
PLAY.ranger = [
  ['shoot', 1.7, 2.15, 9, 'bS'],
  ['skill', 2.2, 2, 5, 'bSS'],
  ['walk', 4, 1.36, 9],
  ['dash', 2, 1.6, 4.5],
  ['jump', 0.75, 1.6, 2.7],
  ['strike', 1.4, 1.25, 1.7, 'fS'],
  ['strike', 1.6, 0.9, 1.5, 'S'],
  ['strike', 2.6, 0.6, 1.42, 'A'],
  ['strike', 1.5, 0.6, 1.78, 'B'],
  ['strike', 1.55, 0.6, 1.36, 'dA'],
  ['strike', 1, 1.2, 1.66, 'dB'],
  ['strike', 0.65, 0.6, 1.2, 'dC'],
  ['strike', 1.1, 1.25, 2.01, 'C'],
  ['throw', 0.75, 0.6, 1, 'G'],
  ['back', 0.85, 0.6, 1.3],
  ['wait', 0.6, 0.6, 2],
]
HABITS.ranger = {
  ...HABITS.sable,
  answer: ['dC', 'dA', 'A', 'B', 'C'],
  turn: ['dA', 'A', 'B', 'C'],
  punish: ['dC', 'B', 'A'],
  stop: ['A', 'dA', 'B'],
  air: [[1, 'dC']],
  through: null,
  far: 'bS',
  hang: 'bSS',
  landed: 'B',
  wake: 'dC',
}
LEAN.ranger = LEAN_FREE.ranger = [0, 0.08, -0.06, -0.15, -0.34, -0.45]
function skill(level, who, lean, style) {
  const z = LEVELS[level],
    k = lean[who][level]
  const mind = {
    ...z,
    pause: z.pause.map((x) => x * (1 + k)),
    guard: z.guard * (1 - 0.3 * k),
    tech: z.tech * (1 - 0.4 * k),
    punish: z.punish * (1 - 0.5 * k),
    air: z.air * (1 - 0.4 * k),
    drop: z.drop + 0.12 * k,
  }
  if (level === 2 && style === 'rush') {
    mind.pause = mind.pause.map((n) => n * 0.68)
    mind.drop -= 0.07
  }
  if (level === 4 && style === 'air') {
    mind.route = 3
    mind.delay += 2
    mind.punish *= 0.8
    mind.drop += 0.08
    mind.pause = mind.pause.map((n) => n + 6)
    mind.fire = 0.45
  }
  return mind
}

function urgency(m, me, foe) {
  if (m.training || m.sudden || !(m.time > 0 && m.time < 12 * 60)) return 0
  return Math.sign(foe.hp / foe.max - me.hp / me.max) * (1 - m.time / (12 * 60))
}

const OPEN = { shots: [], drops: [], phase: 'fight', p: 0, winner: -1 }

export function createAI(options = {}) {
  const {
    seed = 5,
    level = 3,
    style = 'even',
    alert = true,
  } = typeof options === 'number' ? { seed: options } : options
  const r = chance(seed),
    own = chance(seed + 77),
    step = Math.max(1, Math.min(5, Math.round(level))),
    S = STYLES[style] || STYLES.even
  let Z = LEVELS[step],
    W = HABITS.sable
  const ring = Array.from({ length: 48 }, () => ({
    state: 'idle',
    id: null,
    f: 0,
    count: 0,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    low: false,
    lag: 0,
    meter: 0,
    stone: false,
  }))
  const c = {
    me: null,
    foe: null,
    m: null,
    last: null,
    gap: 0,
    fwd: 0,
    back: 0,
    seen: ring[0],
    danger: null,
    late: 0,
    rut: null,
    any: false,
  }
  const works = {},
    habit = { jump: 0.1, low: 0.3, throw: 0.1, block: 0.3, crouch: 0.5, shoot: 0.1, on: 0.4, press: 0.3 },
    met = {}
  let now = 0,
    plan = null,
    name = '',
    start = null,
    judged = -1,
    guards = false,
    wasCount = -1,
    wasWay = 0,
    noise = 0,
    up = null,
    think = null,
    loose = null,
    reach = null,
    blocked = -99,
    again = 0,
    hurt = -1,
    cover = 0,
    braced = -1,
    wise = false
  const tapped = [0, -99, -99, 0]
  const keys = (id) => keysOf(id, c.me.face),
    move = (f, id) => f.d.moves[id],
    data = (f, id) => frameData(f.kit, id, c.m),
    pick = (list) => list.find(([p]) => p === 1 || r() < p)[1],
    between = (a, b) => Math.floor(a + (b - a + 1) * r())
  const skin = (f) => (c.m?.meets ? f.d.front + NEAR : f.d.wide * 1.15)
  const range = (f, o, id) => {
    const k = f.kit + id
    if (reach[k]) return reach[k]
    const d = move(f, id)
    let far = d.grab ? d.reach || f.d.throwReach : 0
    if (d.grab) for (const [a, b, v] of d.drive || []) far += (Math.max(0, Math.min(b, d.at[1]) - a) * v) / 60
    for (const h of d.hits) {
      let x = h.box[2] + (d.step || 0)
      for (const [a, b, v] of d.drive || []) x += (Math.max(0, Math.min(b, h.to) - a) * v) / 60
      far = Math.max(far, x + skin(o))
    }
    if (d.shots.length) far = Math.max(far, d.shots[0].x + d.shots[0].v * d.shots[0].life)
    if (d.drops) far = 9
    return (reach[k] = far)
  }

  function look(me, foe, m) {
    now++
    Object.assign(c, { me, foe, m })
    if (!reach) {
      reach = {}
      Z = skill(step, me.kit, m?.meets ? LEAN_FREE : LEAN, style)
      W = HABITS[me.kit]
    }
    const before = ring[(now + 47) % 48],
      frozen = foe.f === before.f && foe.count === before.count,
      e = ring[now % 48]
    e.state = foe.state
    e.id = foe.id
    e.f = foe.f
    e.count = foe.count
    e.x = foe.x
    e.y = foe.y
    e.vx = foe.vx
    e.vy = foe.vy
    e.low = foe.state === 'crouch' || ((foe.state === 'guard' || foe.state === 'hit') && foe.crouched)
    e.lag = foe.lag
    e.meter = foe.meter
    e.stone = !!foe.stone
    const known = met[c.last] || 0
    c.late = Z.delay + Math.max(-2, noise - Math.min(4, known * Z.learn))
    c.seen = ring[(now - Math.min(now - 1, Math.round(c.late)) + 48) % 48]
    c.gap = Math.abs(foe.x - me.x)
    c.fwd = foe.x > me.x ? IN.R : IN.L
    c.back = foe.x > me.x ? IN.L : IN.R
    c.wall = EDGE - me.x * (foe.x > me.x ? -1 : 1)
    c.foeWall = EDGE - foe.x * (foe.x > me.x ? 1 : -1)
    ashes()
    marble()
    embers()
    const s = c.seen,
      way = me.input & 3
    if (way && way !== wasWay) tapped[way] = now
    wasWay = way
    if (s.count !== wasCount) {
      wasCount = s.count
      noise = Math.floor(own() * 6) - 2
      const p = 0.12 + 0.1 * Z.learn,
        note = (k, on) => {
          habit[k] += ((on ? 1 : 0) - habit[k]) * p
        }
      if (s.state === 'attack') {
        c.last = s.id
        met[s.id] = Math.min(8, (met[s.id] || 0) + 1)
        note('low', move(foe, s.id).hits[0]?.level === 'low')
        note('throw', !!move(foe, s.id).grab)
        note('jump', false)
        note('shoot', !!move(foe, s.id).shots.length || !!move(foe, s.id).drops)
      }
      if (s.state === 'jump') {
        note('jump', true)
        note('shoot', false)
      }
      if (s.state === 'guard') {
        note('block', true)
        note('crouch', s.low)
      }
      if (s.state === 'hit') note('block', false)
      notice(s)
    } else if ((s.state === 'idle' || s.state === 'crouch' || s.state === 'walk') && ++rut.still > REST) {
      c.rut = rut.id = null
      rut.n = rut.any = 0
    }
    if (c.gap < 2 && !frozen) habit.press += ((s.state === 'attack' ? 1 : 0) - habit.press) * 0.012 * Z.learn
    c.wild = Math.max(0, habit.press - 0.42) * Z.learn
    c.danger = threat(s)
  }
  const hunch = { count: -1, knows: false, fwd: 0 }
  function ashes() {
    const { me, foe } = c,
      g = foe.state === 'attack' && foe.def?.gone
    if (!g) return
    if (hunch.count !== foe.count) {
      hunch.count = foe.count
      hunch.fwd = c.fwd
      const dir = c.fwd === IN.R ? 1 : -1,
        room = EDGE + dir * me.x > foe.def.behind
      hunch.knows = !room || own() < Math.min(0.94, 0.08 + 0.13 * step + 0.09 * (met.bS || 0) * Z.learn)
    }
    if (foe.f < g[0] || foe.f >= g[1] + c.late) return
    const same = !hunch.knows || EDGE + (hunch.fwd === IN.R ? 1 : -1) * me.x <= foe.def.behind
    c.fwd = same ? hunch.fwd : IN.L + IN.R - hunch.fwd
    c.back = IN.L + IN.R - c.fwd
  }
  const stone = { of: null, minds: false, judged: -1, used: -999 }
  function marble() {
    const { me, foe, m } = c,
      s = m?.statues?.[1 - me.side] || null
    c.mine = !!m?.statues?.[me.side]
    c.ahead = null
    if (!s) return
    if (stone.of !== s) {
      stone.of = s
      stone.minds = own() < 0.3 + 0.13 * step
    }
    const d = (s.x - me.x) * (foe.x > me.x ? 1 : -1)
    const knows = s.t > c.late || (c.seen.state === 'attack' && move(foe, c.seen.id).statue && c.seen.f > 1)
    if (stone.minds && knows && d > 0 && d < c.gap) c.ahead = d
  }
  const fire = { of: null, minds: false, left: null }
  function embers() {
    const { me, foe, m } = c,
      s = m?.coals?.[1 - me.side] || null,
      own_ = m?.coals?.[me.side],
      way = foe.x > me.x ? 1 : -1
    c.fire = null
    if (own_ && ((own_.x0 + own_.x1) / 2 - me.x) * way > 0 && ((own_.x0 + own_.x1) / 2 - foe.x) * way < 0) c.mine = true
    if (!s) return
    if (fire.of !== s) {
      fire.of = s
      fire.minds = own() < 0.34 + 0.13 * step
    }
    if (fire.minds && (s.t > c.late || (c.seen.state === 'attack' && move(foe, c.seen.id).coals && c.seen.f > 1))) {
      const near = way > 0 ? s.x0 - me.x : me.x - s.x1,
        far = way > 0 ? s.x1 - me.x : me.x - s.x0
      if (far > -0.6) c.fire = [near, far]
    }
  }
  const onIt = () => c.fire !== null && c.fire[0] < footing(c.me) + 0.02 && c.fire[1] > -footing(c.me) - 0.02,
    off = (far) => (c.gap > far && c.wall > 1 ? (c.me.d.walk < 2 ? jump(c.back) : hop()) : jump(c.fwd))
  const barred = () => c.fire !== null && c.fire[0] >= footing(c.me) + 0.02 && c.fire[0] < c.gap,
    goesOver = () => c.fire[1] + footing(c.me) + 0.1 < (c.me.d.drift * 2 * c.me.d.jump) / c.me.d.gravity
  const intoIt = (d) =>
    (onIt() && !d.air && !d.super && !d.loose) ||
    (barred() &&
      !d.air &&
      !d.super &&
      !d.loose &&
      (d.step || 0) + (d.drive || []).reduce((n, [a, b, v]) => n + ((b - a + 1) * v) / 60, 0) >
        c.fire[0] - footing(c.me)) ||
    (c.ahead !== null &&
      !d.air &&
      !d.super &&
      (d.hits.length ? d.hits[0].box[2] + (d.step || 0) : d.grab ? 0.6 : -9) + (d.drive?.length ? 0.9 : 0) >
        c.ahead - STATUE.wide - 0.1)
  function* rob() {
    const k = r()
    yield* strike(step > 2 && k < 0.4 ? 'C' : k < 0.7 ? 'B' : 'A', true)
  }
  function* skillful(id) {
    stone.used = now
    const n = c.me.meter > 1.8 && r() < Z.fire * 0.25 && move(c.me, id + '+') ? id + '+' : id
    yield* move(c.me, n).hits[0]?.haul ? reel(n) : move(c.me, n).shots[0]?.ball ? shoot(n) : strike(n)
  }
  function* reel(id) {
    const { me, foe } = c
    if (!(yield* press(id))) return
    const got = yield* lands(id)
    while (me.state === 'attack') yield 0
    if (got !== 'hit') return
    if (foe.state === 'float') yield* strike(r() < 0.6 ? 'dC' : 'A')
    else if (now >= again && r() < 0.55) yield* grab('G')
    else yield* strike(r() < 0.5 ? 'A' : r() < 0.5 ? 'dB' : 'C')
  }
  const rut = { id: null, n: 0, any: 0, last: null, still: 0, rest: 4, hot: false, did: [], count: -1, at: -99 }
  function notice(s) {
    if (!alert || s.count <= rut.count) return
    rut.count = s.count
    const { foe } = c,
      [need, , most] = CATCH[step],
      d = s.state === 'attack' ? move(foe, s.id) : null,
      less = (n) => {
        rut.n = Math.min(rut.n, need) - n
        rut.any = Math.min(rut.any, most) - n * 2
      }
    if (d ? (d.grab && !d.drive) || d.air : s.state === 'guard' || s.state === 'backdash') less(1)
    else if (s.state === 'squat' || s.state === 'jump' || (s.state === 'walk' && s.vx * (c.me.x - s.x) < 0)) less(2)
    else if (d && !d.super && !(rut.last && move(foe, rut.last).next === d.clip)) {
      const quick = rut.still < HASTE && now - rut.at < (d.grab ? 400 : 90)
      if (quick) rut.any++
      else if (rut.still >= HASTE) rut.any = Math.min(rut.any, need) - 1
      if (d.hot) rut.hot = true
      if (d.clip !== rut.id) {
        if (rut.n >= need) rut.n = need - 1
        else {
          rut.id = d.clip
          rut.n = d.grab ? 2 : 1
        }
      } else if (quick) {
        rut.n += d.grab ? 3 : 1
        rut.rest += (rut.still - rut.rest) * (rut.still < rut.rest ? 0.7 : 0.15)
      }
    }
    rut.last = d ? s.id : null
    if (d) {
      rut.still = 0
      rut.at = now
    }
    if (rut.n < 0) rut.n = 0
    if (rut.any < 0) rut.any = 0
    c.any = rut.n < need
    c.rut = !c.any
      ? rut.id + (rut.hot && s.meter >= 1 && move(foe, rut.id + '+') ? '+' : '')
      : rut.any >= most
        ? 'A'
        : null
  }
  const wit = () =>
    c.rut && r() < (dull() || CATCH[step][1] + (c.any ? ANYWAY : (first(move(c.foe, c.rut)) - 5) * SLOW))
  const falls = (d) => d.drops && d.drops[0].at + reaches(d.drops[0].fall, 1.7)
  const first = (d) => d.hits[0]?.from ?? d.shots[0]?.at ?? d.at?.[0] ?? falls(d) ?? 0
  let day = null
  const dull = () => {
    const [, , , often, badly] = CATCH[step]
    if (often) day ??= r() < often ? badly : 0
    return day
  }
  const out = (d) =>
      (d.hits[0] && (!d.shots[0] || c.gap < d.hits[0].box[2] + 0.3) ? d.hits[0].from : null) ??
      d.at?.[0] ??
      (d.shots[0] ? d.shots[0].at + (Math.max(0, c.gap - d.shots[0].x - 0.5) / d.shots[0].v) * 60 : (falls(d) ?? 99)),
    ends = (d) => d.hits.at(-1)?.to ?? d.at?.[1] ?? out(d) + 3
  const flies = (d) => (d.shots[0] ? Math.max(0, out(d) - d.shots[0].at) : 0)
  function due() {
    const s = c.seen,
      next = move(c.foe, c.rut),
      all = next.total + rut.rest,
      f = s.f + c.late,
      d = s.state === 'attack' ? move(c.foe, s.id) : null
    if (d ? f <= ends(d) : !(s.state === 'idle' || s.state === 'walk' || s.state === 'crouch'))
      return d ? Math.max(0, out(d) - f) : 0
    const g = f - (d ? d.total : 0) - (c.any ? 0 : rut.rest)
    if (g < 0) return out(next) - g
    if (c.any) return 0
    return g % all <= ends(next) ? Math.max(0, out(next) - (g % all)) : all - (g % all) + out(next)
  }
  const ducks = (id) => {
    const h = move(c.foe, id).hits
    return !c.any && h.length > 0 && h.every((b) => b.level === 'high' && c.me.d.low < b.box[1] + 0.05)
  }
  const goes = (id) => {
    const next = move(c.foe, id).next
    return next && !move(c.foe, next).special && habit.on > 0.2 ? next : null
  }
  let squat = false
  const facing = (id) => {
    const level = (move(c.foe, id).hits[0] || move(c.foe, id).shots[0] || move(c.foe, id).drops?.[0])?.level
    return c.back | (level === 'low' || ducks(id) || (level !== 'over' && squat) ? IN.D : 0)
  }
  function openings(t, id = c.rut) {
    const { me, foe } = c,
      theirs = move(foe, id),
      far = theirs.shots.length || theirs.drops || c.any ? 99 : range(foe, me, id),
      under = ducks(id),
      soft = (armor, h) => armor && (armor[3] !== 'light' || h?.kind === 'light')
    return Object.keys(me.d.moves).filter((n) => {
      const d = move(me, n),
        reach = range(me, foe, n),
        h = d.hits[0],
        at = out(d) + 2,
        theirF = out(theirs) - t + at,
        fly = d.drive ? flies(theirs) : 0
      if (
        d.air ||
        d.cost ||
        d.shots[0]?.ball ||
        d.statue ||
        d.gone ||
        d.drops ||
        intoIt(d) ||
        n === 'fG' ||
        (d.grab && (now < again || theirs.grab)) ||
        reach < c.gap + 0.05 ||
        over(n, theirs.low) ||
        (!h && !d.grab && c.gap < (d.shots[0]?.look === 'arrow' ? 2.8 : 1.7))
      )
        return false
      if (
        c.danger?.shot &&
        !d.invulnerable &&
        at >= c.danger.t / (d.drive ? 2 : 1) &&
        !(d.duck && d.duck[0][0] <= c.danger.t && d.duck[0][1] > c.danger.t + 4)
      )
        return false
      if (!d.grab && soft(theirs.armor, h) && theirF >= theirs.armor[0] && theirF <= theirs.armor[1]) return false
      if (h && theirs.duck?.some(([a, b, high]) => theirF >= a && theirF <= b && h.box[1] > high)) return false
      if (at < t - fly || (under && d.low) || (d.invulnerable && d.invulnerable[0] <= t && d.invulnerable[1] >= at - 2))
        return true
      if (
        soft(d.armor, theirs.hits[0]) &&
        !(c.any && d.armor[3] === 'light') &&
        theirs.hits.length === 1 &&
        d.armor[0] < t &&
        d.armor[1] >= t &&
        at < t + 14
      )
        return true
      return c.gap - (h ? reach - h.box[2] - skin(foe) : 0) > far + 0.06
    })
  }
  function* counter(list) {
    const worth = (id) => {
      const d = move(c.me, id)
      return (
        (40 + (d.dmg || 0) + [...d.hits, ...d.shots].reduce((sum, h) => sum + h.dmg, 0)) *
        (works['answer' + id] ?? 1) *
        (rut.did.includes(id) ? 0.2 : 1)
      )
    }
    let k = r() * list.reduce((sum, id) => sum + worth(id), 0)
    const id = list.find((x) => (k -= worth(x)) <= 0) || list[0]
    rut.did = [id, ...rut.did].slice(0, 2)
    name = 'answer' + id
    yield* move(c.me, id).grab ? grab(id) : strike(id)
  }
  function* outwit(calm = 0) {
    const { me, foe } = c,
      close = r() < 0.5
    let n = calm + between(30, 60),
      count = -1,
      last = null,
      next = null,
      then = 0,
      up = 0,
      there = false
    squat = c.any
      ? !Object.values(foe.d.moves).some((d) => !d.air && d.hits.some((h) => h.level === 'over'))
      : r() < 0.6
    while (c.rut && (n-- > 0 || me.state === 'guard' || now < then || now < up)) {
      calm--
      if (me.state === 'guard') {
        if (me.count !== count) {
          count = me.count
          last = foe.state === 'attack' ? foe.id : null
          next = last && goes(last)
          then = next ? now + out(move(foe, next)) + 8 : 0
          if (now - blocked < 30) learnt(true)
          blocked = now
        }
        if (me.stun <= 3 && last && !more(foe) && !next) {
          const list = openings(out(move(foe, c.rut)) - (data(foe, last).block ?? 0) - flies(move(foe, last)))
          if (list.length) {
            yield* counter(list)
            return
          }
        }
        yield facing(last && more(foe) ? last : next || c.rut)
        continue
      }
      if (now < then && me.free) {
        const list = openings(Math.max(0, then - now - 6), next)
        if (list.length && r() < 0.2) {
          yield* counter(list)
          return
        }
        yield facing(next)
        continue
      }
      if (me.state === 'rise' || me.state === 'land') {
        yield facing(c.rut)
        continue
      }
      if (!me.free) return
      if (LYING.includes(c.seen.state)) {
        if (c.gap < 1.3 || (c.seen.state === 'rise' && c.seen.f + c.late > RISE - 12)) there = true
        yield there ? facing(c.rut) : tidy(c.fwd)
        continue
      }
      there = false
      const hands = !!move(foe, c.rut).grab,
        t = due() || (hands ? 14 : 0),
        far = hands || move(foe, c.rut).hits.length ? range(foe, me, c.rut) : 1.1,
        list = calm > 0 && !hands ? [] : openings(t)
      if (list.length) {
        yield* counter(list)
        return
      }
      if (hands && t < 16) {
        if (c.gap < far && (move(foe, c.rut).armor || r() < 0.05)) yield* hop()
        else yield 0
        continue
      }
      if ((c.danger?.shot && c.danger.t < 12) || (t < 10 && (c.gap < far + 0.15 || far < 1.2 || (c.any && c.gap < 3))))
        up = now + 8
      yield now < up
        ? facing(c.rut)
        : tidy(
            c.gap > far + 0.3 || (c.gap > far - 0.2 && (close || c.any))
              ? c.fwd
              : facing(c.rut) & IN.D
                ? facing(c.rut)
                : 0,
          )
    }
  }
  function* hop() {
    yield c.back
    yield 0
    yield c.back
    while (c.me.state === 'backdash') yield 0
  }
  const tidy = (k) => (k & 3 && (k & 3) !== (c.me.input & 3) && now - tapped[k & 3] < 15 ? k & ~3 : k)

  function threat(s) {
    const { me, foe, m } = c,
      d = s.state === 'attack' ? move(foe, s.id) : null,
      age = s.f + c.late
    for (const h of m.shots)
      if (h.side !== me.side && h.t > c.late && (h.x - me.x) * h.dir < 0.2) {
        const far = Math.abs(h.x - me.x) - (m.meets ? skin(me) : me.d.wide),
          t = (far / h.v) * 60
        if (t < (h.ball ? 90 : 34)) return { key: 'shot' + h.id, level: h.level || 'mid', shot: h, far, t }
      }
    for (const h of m.drops)
      if (h.side !== me.side && h.t > c.late && Math.abs(me.x - h.x) < h.wide + skin(me) + 0.1) {
        const t = reaches(h.fall, me.d.tall) + (h.k < 0 ? 4 : -h.k)
        if (t > 0) return { key: 'drop' + h.id, level: h.level, drop: h, t }
      }
    if (d?.gone && age > 8) {
      const h = d.hits.at(-1)
      return age < h.to + 4 ? { key: s.count, level: h.level || 'mid', id: s.id, t: d.hits[0].from - age } : null
    }
    if (d?.coals && age < d.coals.at + d.coals.lit && c.gap > range(foe, me, s.id) - 0.05 && c.gap < d.coals.to + 0.3)
      return { key: s.count, level: 'low', id: s.id, floor: d.coals, t: d.coals.at + d.coals.lit - age }
    const ball = (W.reads || d?.shots[0]?.look === 'arrow' || d?.shots[0]?.ball) && d?.shots[0]
    if (ball && age <= ball.at + c.late) {
      const far = c.gap - ball.x - me.d.wide - (Math.max(0, age - ball.at) * ball.v) / 60,
        t = Math.max(0, ball.at - age) + (far / ball.v) * 60
      if (far > 0 && t < (ball.ball ? 90 : 34)) return { key: s.count, level: ball.level || 'mid', shot: ball, far, t }
    }
    if (d?.grab && d.drive) {
      if (age <= d.at[1] && c.gap < range(foe, me, s.id) + 0.2)
        return { key: s.count, level: 'mid', hands: true, id: s.id, t: d.at[0] - age }
    } else if (d?.hits.length && !d.grab) {
      const last = d.hits.at(-1)?.to ?? 0
      if (age < last + 4 && c.gap < range(foe, me, s.id) + 0.3)
        return {
          key: s.count,
          level: d.hits.find((h) => h.to >= age)?.level || d.hits.at(-1).level,
          id: s.id,
          haul: !!d.hits[0].haul,
          t: (d.hits[0]?.from ?? 0) - age,
        }
    }
    if ((s.state === 'jump' || (d && d.air)) && foe.y > 0 && c.gap < 2.6 && (s.vx * (me.x - s.x) > 0 || c.gap < 1))
      return { key: 'air' + s.count, level: 'over', air: true, t: 9 }
    return null
  }

  const over = (id, low) => low && c.foe.d.low < (move(c.me, id).hits[0]?.box[1] ?? 0) + 0.05

  function* rest(n, k = 0) {
    while (n-- > 0) yield k
  }
  const mine = (d) => c.m.shots.some((h) => h.side === c.me.side && (!d?.each || !!h.ball === !!d.shots[0].ball))
  function* keep(id, from) {
    const { me } = c
    if (mine(move(me, id)) || mine(move(me, from))) return false
    for (let i = 0; i < 14 && me.id !== from; i++) yield i % 7 === 6 ? keys(from) & 15 : keys(from)
    while (me.id === from) yield keys(from)
    return me.id === id
  }
  function* press(id) {
    const { me } = c,
      from = Object.keys(me.d.moves).find((n) => move(me, n).keep?.[1] === id)
    if (from) return yield* keep(id, from)
    if ((move(me, id).one && mine(move(me, id))) || intoIt(move(me, id))) return false
    for (let i = 0; i < 14; i++) {
      if (me.id === id) return true
      const k = keys(id)
      yield i % 3 === 0 ? k : k & 15
    }
    return me.id === id
  }
  function* lands(id) {
    const { me } = c,
      d = me.d.moves[id],
      end = Math.max(d.hits.at(-1)?.to ?? 0, d.at?.[1] ?? 0) + 1
    while (me.id === id && !(me.landed && (!d.whole || me.hitDone >= d.hits.length)) && me.f <= end)
      yield d.air ? c.fwd : 0
    return me.id === id || me.landed ? me.landed : false
  }
  function* strike(id, spacing) {
    if (spacing) yield* walkTo(range(c.me, c.foe, id) - 0.12, 26)
    if (!(yield* press(id))) return
    const got = yield* lands(id)
    if (got === 'hit') yield* combo(id)
    else if (got === 'block') yield* pressure(id)
    while (c.me.state === 'attack' || c.me.state === 'land') yield c.back
  }
  function* walkTo(d, most = 60) {
    while (most-- > 0 && c.gap > d) {
      if (c.danger && guards) return
      yield c.fwd
    }
  }
  function* combo(from, floor = c.me.y > 0) {
    const { me, foe } = c,
      all = (ROUTES[me.kit][from] || []).filter(
        ([l, bars]) => l <= Z.route && bars <= me.meter && (!bars || r() < Z.fire * 0.55),
      ),
      rich = all.filter((x) => x[1]),
      list = rich.length ? rich : all,
      best = list.filter((x) => x[0] >= Z.route - 1),
      pool = best.length ? best : list
    const line = pool.length ? pool[Math.floor(r() * pool.length)][2] : ''
    let route = ((c.m?.meets && SHORTER[line]) || line).split(' ').filter(Boolean)
    const super1 = me.meter >= 3 && !floor && r() < Z.fire && (foe.hp < 330 || r() < 0.4)
    if (super1) route = route.slice(0, from === 'A' || from === 'dA' ? 1 : 0).concat('T')
    yield* follow(route)
  }
  function* follow(route) {
    const { me } = c
    for (const id of route) {
      if (r() < Z.drop) {
        yield* rest(between(6, 14))
        return
      }
      if (id === '^') {
        for (let i = 0; i < 20 && me.state === 'attack'; i++) yield IN.U
        if (me.state !== 'squat') return
        while (me.state === 'squat') yield 0
        continue
      }
      if (!(yield* press(id))) return
      if ((yield* lands(id)) !== 'hit') return
    }
  }
  function* pressure(from) {
    const { me } = c,
      d = me.d.moves[from],
      light = from === 'A' || from === 'dA'
    if (d.air) {
      while (me.y > 0 || me.state === 'land') yield 0
      const k = r()
      yield* k < 0.35 ? strike(habit.crouch > 0.5 ? 'A' : 'dA') : k < 0.6 ? grab(hands()) : rest(6, c.back)
      return
    }
    if (r() > Z.confirm) {
      const [, , route] = (ROUTES[me.kit][from] || [])[0] || [0, 0, '']
      for (const id of route.split(' ').filter((x) => x && x !== '^')) {
        if (!(yield* press(id))) return
        if (!(yield* lands(id))) return
      }
      return
    }
    const k = r()
    if (light && k < 0.34) {
      while (me.state === 'attack') yield 0
      yield* grab(hands())
      return
    }
    if (light && k < 0.62) {
      const id = r() < 0.5 || !d.chain.includes('dB') ? 'B' : 'dB'
      if ((yield* press(id)) && (yield* lands(id)) === 'hit') yield* combo(id)
      return
    }
    if (!d.special && k > W.cancel) {
      if (yield* press('S')) {
        if (move(me, 'S').shots.length) while (me.state === 'attack') yield 0
        else yield* lands('S')
      }
      return
    }
  }
  const hands = () => (move(c.me, 'fG') && r() < Z.confirm * 0.55 ? 'fG' : 'G')
  function* grab(id) {
    if (now < again) return yield* strike(r() < 0.5 ? 'A' : 'dA')
    yield* walkTo(range(c.me, c.foe, id) - 0.1, 34)
    if (yield* press(id)) {
      again = now + Math.max(150, Z.calm / (S.throw ?? 1))
      while (c.me.state === 'attack') yield 0
    }
  }
  function* dash() {
    const { me } = c
    yield c.fwd
    yield 0
    yield c.fwd
    let n = 0
    while (me.state === 'dash' && n++ < me.d.dashF - 5) yield 0
    const k = r()
    yield* c.gap < 1.5 && k < 0.35
      ? grab(hands())
      : c.gap < 1.9 && k < 0.8
        ? strike(k < 0.55 ? 'A' : habit.crouch < 0.4 ? 'dA' : 'B')
        : rest(5, c.back)
  }
  function* jump(dir = c.fwd) {
    const { me, foe } = c
    for (let i = 0; i < 8 && me.y <= 0; i++) yield IN.U | dir
    if (me.y <= 0) return
    const any = pick(W.leap),
      id = (c.seen.low && W.under) || any
    const h = me.d.moves[id].hits[0],
      wait = (h.from + 1) / 60,
      there = () => me.y + me.vy * wait - (me.d.gravity * wait * wait) / 2 + h.box[1]
    while (me.y > 0 && !(me.vy < 1.2 && c.gap < 1.45 && there() < (c.seen.low ? foe.d.low : foe.d.tall) - 0.06)) yield 0
    const swing = me.y > 0 && me.state === 'jump' && dir === c.fwd
    let got
    if (swing) {
      if (!(yield* press(id))) return
      got = yield* lands(id)
      if (got === 'hit' && r() < 0.6 && ROUTES[me.kit][id].length) yield* combo(id)
    }
    while (me.y > 0 || me.state === 'land') yield 0
    if (got === 'hit' && foe.state !== 'float') yield* strike(W.landed)
    else if (got === 'block') yield* pressure('jA')
    else if (!got && style === 'air' && step === 4) yield* rest(12)
    else if (!swing) yield* grab('G')
  }
  function* slip() {
    const { me } = c,
      t = c.danger?.t ?? 0
    yield* t > data(me, 'A').start + 3 && !move(c.foe, c.danger.id).armor ? strike('A') : t > 5 ? jump(c.back) : back()
  }
  function* through() {
    const { me } = c,
      way = W.through?.find(
        ([, a, b, , low, on]) =>
          c.gap > a &&
          c.gap < b &&
          (!low || c.danger?.level === 'low') &&
          (!on || (c.danger?.t >= on[0] && c.danger.t <= on[1])),
      )
    if (way && r() < way[3]) {
      yield* strike(way[0])
      return
    }
    for (let i = 0; i < 40 && c.danger?.shot; i++) {
      const meet = Math.max(
        c.danger.shot.look === 'arrow' ? c.danger.t : 0,
        (c.danger.far / (c.danger.shot.v + me.d.drift)) * 60,
      )
      if (meet < 12) return yield* shield()
      if (meet < 17) return yield* jump(c.fwd)
      yield c.fwd
    }
  }
  function* aside() {
    const { me } = c,
      h = c.danger.drop,
      way = Math.sign(me.x - h.x) || (c.back === IN.R ? 1 : -1),
      slow = me.d.walk < 2,
      on = c.fwd === IN.R ? 1 : -1,
      need = h.wide + skin(me) + 0.16,
      room = (s) => EDGE - s * h.x > need,
      go = slow
        ? on
        : room(way) && Math.abs(me.x - h.x) > 0.12
          ? way
          : c.gap > 2.2 && room(on)
            ? on
            : room(way)
              ? way
              : -way,
      k = go > 0 ? IN.R : IN.L
    if (slow && (c.gap < 1.8 || !room(on))) return yield* guard()
    if (me.input & k) yield 0
    yield k
    yield 0
    yield k
    while (me.state === 'dash' || me.state === 'backdash') yield 0
    for (let i = 0; i < 20 && c.m.drops.includes(h) && (me.x - h.x) * go < need; i++) yield k
  }
  function* shield() {
    for (let i = 0; i < 60 && (c.danger?.shot || c.me.state === 'guard'); i++)
      yield !c.danger?.shot || c.danger.t < 11 ? c.back | (c.danger?.level === 'low' ? IN.D : 0) : c.fwd
  }
  function* shoot(id) {
    if (r() < 0.5) yield* rest(between(2, 12), 0)
    if (
      yield* press(
        c.me.meter > 1.8 && r() < Z.fire * 0.25 && (id === 'S' || id === 'bS') && move(c.me, id + '+') ? id + '+' : id,
      )
    ) {
      yield* lands(id)
      while (c.me.state === 'attack') yield c.back
      if (hung()) yield* sends()
      else if (move(c.me, id).one && r() < 0.7) yield* follows()
    }
  }
  const bursts = (q, far) =>
    ['A', 'B'].find((id) => {
      const h = c.me.d.moves[id].hits[0],
        left = far - (q.v * (h.from + 2)) / 60 - q.r
      return (
        h.box[1] < q.y + q.r - 0.05 &&
        h.box[3] > q.y - q.r + 0.05 &&
        left < h.box[2] - 0.04 &&
        left > (c.m.meets ? skin(c.me) : c.me.d.wide) + 0.04
      )
    })
  function* meetBall(seen) {
    const { me, foe } = c,
      burst = r() < 0.2 + Z.air * 0.5
    if (!seen) {
      yield* rest(between(8, 20), 0)
      const q = c.m.shots.find((s) => s.ball && s.side !== me.side)
      if (q) judged = 'shot' + q.id
      return
    }
    for (let i = 0; i < 160; i++) {
      const q = c.m.shots.find((s) => s.ball && s.side !== me.side)
      if (!q) {
        if (foe.state !== 'attack' || !me.free) return
        yield 0
        continue
      }
      const far = (me.x - q.x) * q.dir,
        id = burst && me.free && bursts(q, far)
      if (far < -q.r - me.d.wide || c.gap < far - 0.1) return
      if (id) {
        if (yield* press(id)) yield* lands(id)
        return
      }
      yield far < (burst ? 0.86 : 1.15) ? c.back | IN.D : 0
    }
  }
  const hung = () => c.m.shots.find((s) => s.side === c.me.side && s.ball)
  function* sends() {
    const { me } = c,
      strike = r() < 0.25 + Z.route * 0.12,
      bolt = !strike && r() < Z.confirm ? between(2, 30) : 999
    for (let i = 0; i < 110 && !c.danger; i++) {
      const q = hung()
      if (!q) return
      const far = (q.x - me.x) * me.face
      if (i > bolt && me.free && c.gap > 1.8 && (c.seen.low || c.gap > 3)) {
        yield* press('bS')
        while (me.state === 'attack') yield c.back
        return
      }
      if (strike && me.free && far > 0.2 && far < 1.25 && q.y > 1.5) {
        if (yield* press('B')) yield* lands('B')
        return
      }
      if (c.gap < 1.35) return
      yield far > 0.55 || !strike ? c.fwd : 0
    }
  }
  function* follows() {
    for (let i = 0; i < 70 && mine() && c.gap > 1.5 && !c.danger; i++) yield c.fwd
  }
  function* ready(n) {
    const near = c.gap < 2.5,
      k =
        near && r() < Z.guard + 0.08
          ? c.back | (r() < 0.5 + habit.low * 0.6 - habit.jump * 0.5 ? IN.D : 0)
          : near || r() < 0.6
            ? 0
            : c.fwd
    while (n-- > 0) {
      if (c.me.state === 'guard') {
        yield* guard()
        return
      }
      const d = c.danger
      yield k & c.back && d ? c.back | (d.level === 'low' || (d.level !== 'over' && k & IN.D) ? IN.D : 0) : k
    }
  }
  function* hover() {
    for (let i = between(1, 3); i > 0; i--) {
      yield* rest(between(7, 16), c.gap > 1.8 ? c.fwd : c.back)
      yield* rest(between(3, 9), r() < 0.4 ? c.back | IN.D : c.back)
    }
  }
  function* back() {
    if (r() < 0.4) {
      yield c.back
      yield 0
      yield c.back
      while (c.me.state === 'backdash') yield 0
    } else yield* rest(between(12, 26), c.back)
  }
  function* wait() {
    let n = between(14, 40)
    while (n-- > 0 || c.danger) {
      if (c.me.state === 'guard') {
        yield* guard()
        return
      }
      yield c.back | (lowNow() ? IN.D : 0)
      if (n < -60) return
    }
  }

  const lowNow = () => {
    const d = c.danger
    if (d) return d.level === 'low' || (d.level !== 'over' && r() < 0.5)
    return habit.low > 0.22 || c.gap < 1.4
  }
  function* guard() {
    const { me, foe } = c
    let calm = 0,
      low = lowNow(),
      last = null,
      sure = false,
      count = -1
    const right = r() < 0.55 + Z.guard * 0.45
    while (calm < 5) {
      const d = c.danger
      if (d) low = right ? (d.level === 'low' ? true : d.level === 'over' ? false : low) : low
      if (me.state === 'guard') {
        calm = 0
        if (me.count !== count) {
          count = me.count
          last = foe.state === 'attack' ? foe.id : null
          sure = r() < Z.punish
          if (now - blocked < 30) learnt(true)
          blocked = now
        }
        if (me.stun <= 3 && last && sure && !more(foe)) {
          const id = answer(last) || turn(last)
          if (id) {
            yield* id === 'G' ? grab('G') : strike(id)
            return
          }
        }
        if (me.stun === 4 && me.meter >= 1 && r() < Z.fire * 0.035) {
          yield IN.T
          yield* rest(20, 0)
          return
        }
      } else calm = d ? 0 : calm + 1
      if (me.state === 'hit' || me.y > 0) return
      yield c.back | (low ? IN.D : 0)
    }
    if (c.gap < 1.4 && r() < 0.5 - c.wild * 1.2)
      yield* r() < 0.5 ? strike(r() < 0.5 ? 'A' : 'dA') : r() < 0.5 ? grab('G') : back()
  }
  const more = (foe) => foe.def && foe.hitDone < foe.def.hits.length
  const learnt = (on) => {
    habit.on += ((on ? 1 : 0) - habit.on) * (0.1 + 0.15 * Z.learn)
  }
  function answer(id) {
    const { me, foe } = c,
      open = -(data(foe, id).block ?? 0),
      low = move(foe, id).low || c.seen.low,
      can = (n) => data(me, n).start < open && range(me, foe, n) > c.gap + 0.05 && !over(n, low)
    if (me.meter >= 3 && open > 14 && can('T') && r() < Z.fire * 0.5) return 'T'
    for (const n of W.answer)
      if (n === 'G' ? open > 8 && c.gap < (c.m?.meets ? range(me, foe, 'G') - 0.05 : 1.15) : can(n)) return n
    return null
  }
  function turn(id) {
    const { me, foe } = c,
      plus = -(data(foe, id).block ?? 0),
      quick = data(foe, 'A').start
    if (plus < 1) return null
    if (move(foe, id).chain?.length && r() < habit.on * (0.4 + 0.5 * Z.learn)) return null
    const list = W.turn.filter(
      (n) =>
        data(me, n).start < plus + quick &&
        range(me, foe, n) > c.gap + 0.04 &&
        !over(n, move(foe, id).low || c.seen.low),
    )
    if (c.gap < range(me, foe, 'G') - 0.05 && r() < 0.2 + habit.block * 0.4) return 'G'
    return list.length ? list[Math.floor(r() * Math.min(2, list.length))] : null
  }
  function* antiAir() {
    const { me, foe } = c,
      id = pick(W.air),
      d = data(me, id).start
    for (let i = 0; i < 34 && foe.y > 0; i++) {
      const t = d / 60,
        x = Math.abs(foe.x + foe.vx * t - me.x),
        y = foe.y + foe.vy * t - 8.8 * t * t
      if (x < range(me, foe, id) - 0.1 && y < 1.5 && y > 0.1 && foe.vy < 2) {
        yield* strike(id)
        return
      }
      yield y < 0.1 ? c.back : 0
    }
    yield* rest(6, c.back)
  }

  function choose() {
    const { me, foe } = c,
      s = c.seen
    if (onIt()) return ['off', off(1.8)]
    if (s.state === 'down' || s.state === 'rise') {
      const k = r()
      return k < 0.22 || barred()
        ? ['wait', wait()]
        : k < 0.4 && W.far
          ? ['shoot', shoot(W.hang && r() < Z.confirm * 0.7 ? W.hang : W.far)]
          : ['meaty', meaty()]
    }
    if ((s.state === 'attack' || s.state === 'land') && foe.y <= 0 && r() < Z.punish) {
      const d = s.id && move(foe, s.id),
        left = d ? d.total - s.f - c.late : s.lag - s.f - c.late,
        past = !d || s.f + c.late > (d.hits.at(-1)?.to ?? d.at?.[1] ?? 0)
      if (past && left > 4)
        for (const id of W.punish)
          if (data(me, id).start < left + 2 && range(me, foe, id) > c.gap + 0.04 && !over(id, d?.low || s.low))
            return ['punish' + id, strike(id)]
    }
    if (s.stone) return ['rob', rob()]
    if ((s.state === 'walk' || s.state === 'dash') && s.vx * (me.x - s.x) > 0 && r() < Z.air * 0.55) {
      const near = (n) => c.gap - (Math.abs(s.vx) * data(me, n).start) / 60,
        id = W.stop.filter((n) => near(n) < range(me, foe, n) - 0.06 && c.gap > range(me, foe, n) - 0.45)[0]
      if (id) return ['stop' + id, strike(id)]
    }
    const defending = Math.max(0, habit.block - 0.42) * Z.learn
    const clock = step >= 3 ? urgency(c.m, me, foe) : 0
    const list = [],
      above = (id) => move(me, id)?.hits[0]?.level === 'over',
      slower = data(me, 'A').start > data(foe, 'A').start
    let sum = 0
    for (const [plan, w, a, b, id] of PLAY[me.kit]) {
      if (c.gap < a || c.gap > b) continue
      let v = w * (S[plan] ?? 1) * (works[plan + (id || '')] ?? 1)
      if (plan === 'throw') v *= now < again ? 0 : (0.5 + habit.block * 1.6) * (id === 'fG' ? Z.confirm * 1.4 : 1)
      if (plan === 'jump') v *= c.wall < 0.8 ? 1.8 : 1
      if (id === 'dA' || id === 'dB') v *= 1.35 - habit.crouch * 0.7
      if (above(id)) v *= 0.5 + habit.crouch * 1.3
      if (plan === 'back' && c.wall < 1) v *= 0.1
      if (c.gap > 1.8 && (plan === 'shoot' || plan === 'hover' || plan === 'back' || plan === 'wait'))
        v *= Math.max(0.1, 1 - habit.shoot * 1.3 * Z.learn)
      if ((plan === 'skill' || id === 'bS') && c.gap < 3) v *= Math.max(0.1, 1 - c.wild * 2)
      if (plan === 'skill')
        v *= now - stone.used < 260 || (c.mine && move(me, id).statue) ? 0.06 : [0, 0.15, 0.25, 0.6, 0.7, 0.7][step]
      if (c.ahead !== null)
        v *=
          plan === 'jump'
            ? c.ahead < 1.9
              ? 5
              : 1
            : plan === 'shoot'
              ? 2.4
              : plan === 'wait' || plan === 'hover' || plan === 'back'
                ? 2
                : plan === 'walk'
                  ? 0.5
                  : 0.05
      if (barred())
        v *=
          plan === 'jump'
            ? goesOver()
              ? 4
              : 0.2
            : plan === 'shoot' || plan === 'skill'
              ? 2.2
              : plan === 'wait' || plan === 'hover' || plan === 'back'
                ? 2
                : plan === 'strike'
                  ? 0.7
                  : plan === 'walk'
                    ? 0.4
                    : 0.05
      if (c.mine)
        v *=
          plan === 'wait' || plan === 'hover' || plan === 'shoot'
            ? 2
            : plan === 'walk' || plan === 'dash' || plan === 'strike'
              ? 0.4
              : 1
      if (plan === 'wait' && c.gap < 2) v *= 1 + c.wild * 14
      if (
        c.gap < 1.9 &&
        (slower
          ? plan === 'strike' || plan === 'throw' || plan === 'dash'
          : plan === 'strike' && data(me, id).start > 7)
      )
        v *= Math.max(slower ? 0.08 : 0.15, 1 - c.wild * (slower ? 2.6 : 2))
      if (plan === 'wait' || plan === 'hover') v *= 1.25 - Z.confirm * 0.4
      if (defending > 0) {
        if (id === 'dA' || id === 'dB') v *= 1 + defending * (1 - habit.crouch) * 6
        if (plan === 'jump' || above(id)) v *= 1 + defending * habit.crouch * 5
      }
      if (clock) {
        if (plan === 'wait' || plan === 'hover' || plan === 'back') v *= 1 - 0.94 * clock
        else if (plan === 'dash' || plan === 'walk' || plan === 'jump') v *= 1 + 0.85 * clock
        else if (plan === 'strike') v *= 1 + 0.5 * clock
      }
      list.push([(sum += v), plan, id])
    }
    const k = r() * sum,
      [, p, id] = list.find((x) => x[0] >= k) || [0, 'walk']
    return [
      p + (id || ''),
      p === 'walk'
        ? walkIn()
        : p === 'dash'
          ? dash()
          : p === 'shoot'
            ? shoot(id)
            : p === 'skill'
              ? skillful(id)
              : p === 'jump'
                ? jump()
                : p === 'strike'
                  ? strike(id, true)
                  : p === 'throw'
                    ? grab(id)
                    : p === 'back'
                      ? back()
                      : p === 'hover'
                        ? hover()
                        : wait(),
    ]
  }
  function* walkIn() {
    yield* walkTo(1.55 + r() * 0.5, between(16, 60))
  }
  function* meaty() {
    yield* walkTo(1.25, 60)
    while (c.seen.state === 'down') yield 0
    const k = r()
    yield* rest(between(RISE - 20, RISE - 10), c.back)
    yield* k < 0.3 ? grab(hands()) : k < 0.55 ? strike('dA') : k < 0.8 ? strike('B') : wait()
  }

  function judge() {
    if (!start) return
    const { me, foe } = c,
      won = start.foe - foe.hp - (start.me - me.hp),
      k = name
    works[k] = Math.max(
      0.3,
      Math.min(2.2, (works[k] ?? 1) * (won > 25 ? 1 + 0.22 * Z.learn : won < -25 ? 1 - 0.35 * Z.learn : 1)),
    )
    for (const q in works) works[q] += (1 - works[q]) * 0.015
    start = null
  }
  const take = (n, g, knows = false) => {
    judge()
    name = n
    plan = g
    wise = knows
    start = { me: c.me.hp, foe: c.foe.hp }
  }

  function read(me, foe, m = OPEN) {
    look(me, foe, m)
    if (m.phase === 'daze') {
      if (m.winner !== me.side) return 0
      think ??= between(50, 150)
      return m.p > think ? (r() < 0.5 ? IN.X : IN.Y) : 0
    }
    if (m.phase !== 'fight') {
      plan = null
      start = null
      up = think = null
      return 0
    }
    if (me.state === 'held') {
      loose ??= r() < Z.tech + habit.throw * 0.3 ? between(2, 8) : 99
      plan = null
      return loose-- === 0 ? IN.G : 0
    }
    loose = null
    if (me.state === 'hit') {
      plan = null
      if (hurt !== me.count) {
        hurt = me.count
        cover = wit()
          ? facing(goes(foe.id || c.rut) || c.rut)
          : r() < Z.guard + 0.1
            ? c.back | (habit.low > 0.3 || me.crouched ? IN.D : 0)
            : 0
      }
      return cover
    }
    if (me.state === 'float' || me.state === 'wall' || me.state === 'cinema') {
      plan = null
      return 0
    }
    if (c.seen.stone && me.free && stone.judged !== c.seen.count) {
      stone.judged = c.seen.count
      take('rob', rob())
    }
    if (me.state === 'down') {
      up ??= r() < 0.4 ? IN.U : r() < 0.3 ? IN.D : 0
      plan = null
      return up
    }
    if (me.state === 'rise') {
      up = null
      if (me.f < RISE - 9) return c.back
      if (!plan) {
        if (wit()) take('outwit', outwit(), true)
        else take('rise', getUp())
      }
    } else if (me.free || me.state === 'guard') {
      if (onIt() && me.free && fire.left !== fire.of && name !== 'off') {
        fire.left = fire.of
        if (r() < Z.guard) take('off', off(1.8))
      }
      const d = c.danger
      if (
        d &&
        d.key !== judged &&
        !(wise && !d.air && !d.shot && !d.drop) &&
        !(d.shot?.ball && plan && name === 'ball')
      ) {
        judged = d.key
        const p = Math.min(0.97, d.air ? Z.guard : Z.guard + (met[d.id] || 0) * 0.02 + c.wild * 0.5)
        guards = r() < p || wit()
        if (d.hands) {
          if (guards && me.free) take('slip', slip())
        } else if (d.air && !d.shot && r() < Z.air + habit.jump * 0.4 * Z.learn && me.free) {
          take('air', antiAir())
        } else if (d.drop) {
          if (me.free && d.t > 8)
            if (r() < 0.3 + Z.guard * 0.7) take('aside', aside())
            else if (guards) take('guard', guard())
        } else if (d.floor && me.free) {
          if (r() < Z.guard * 0.85) take('off', off(d.floor.to - 0.55))
          else if (guards) take('guard', guard())
        } else if (d.haul && me.free && d.t > 4 && c.gap > 1.3 && r() < Z.guard * 0.8) take('jump', jump(c.fwd))
        else if (d.shot?.ball && me.free) take('ball', meetBall(guards))
        else if (d.shot && me.free) {
          if (c.gap > 1.4 && r() < (0.3 + habit.shoot) * Z.air * 1.3) take('through', through())
          else if (guards) take('shield', shield())
        } else if (guards && !(plan && name === 'guard')) take('guard', guard())
      }
      if (me.state === 'guard' && !wise && c.rut && braced !== me.count) {
        braced = me.count
        if (wit()) take('outwit', outwit(), true)
      }
      if (me.state === 'guard' && !wise && name !== 'guard' && name !== 'wait' && name !== 'shield')
        take('guard', guard())
      if (blocked > 0 && now - blocked === 30) learnt(false)
    }
    for (let i = 0; i < 3; i++) {
      if (!plan) {
        if (wit()) take('outwit', outwit(), true)
        else {
          const [n, g] = choose()
          take(n, g)
        }
      }
      const n = plan.next()
      if (!n.done) {
        const k = n.value | 0
        if (barred() && c.fire[0] < footing(me) + 0.2 && me.y <= 0 && k & c.fwd && !(k & IN.U)) return k & ~c.fwd
        return c.ahead !== null && c.ahead < STATUE.wide + me.d.wide + 0.22 && me.y <= 0 && k & c.fwd && !(k & IN.U)
          ? k & ~c.fwd
          : k
      }
      plan = null
      judge()
      const k = between(Z.pause[0], Z.pause[1])
      if (name !== 'pause' && k > 1 && me.free && !onIt()) {
        const chase = step >= 3 ? Math.max(0, urgency(m, me, foe)) : 0
        if (wit()) take('pause', outwit(k >> 1), true)
        else take('pause', ready(Math.ceil(k * (1 - 0.8 * chase) * (c.rut ? 0.6 : 1))))
      }
    }
    return 0
  }
  function* getUp() {
    const k = r() + c.wild * 1.6,
      hot = c.me.meter >= 1 && r() < Z.fire * 0.5
    if (k < 0.14 + (hot ? 0.08 : 0)) {
      yield* press(hot ? 'dS+' : W.wake)
      yield* rest(12)
    } else if (k < 0.26) yield* jump(r() < 0.5 ? c.back : c.fwd)
    else if (k < 0.36) yield* grab('G')
    else if (k < 0.46) {
      yield c.back
      yield 0
      yield c.back
    } else yield* guard()
  }

  return {
    level: step,
    read,
    get plan() {
      return name
    },
  }
}
