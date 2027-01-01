import type { Span } from '../sim/types.ts'

export interface LevelSettings {
  delay: number
  pause: number[]
  guard: number
  tech: number
  air: number
  punish: number
  drop: number
  confirm: number
  fire: number
  learn: number
  calm: number
  route: number
}

type Recognition = [need: number, probability: number, most: number, often?: number, badly?: number]
type Combo = [level: number, bars: number, line: string]
type Approach = 'walk' | 'dash' | 'jump' | 'hover' | 'back' | 'wait'
type Attack = 'throw' | 'strike' | 'skill' | 'shoot'
type Tactic = Approach | Attack
export type Choice = [sum: number, plan: Approach, id?: undefined] | [sum: number, plan: Attack, id: string]
type Play =
  | [plan: Approach, weight: number, from: number, to: number, id?: undefined]
  | [plan: Attack, weight: number, from: number, to: number, id: string]
export type PickList = [chance: number, id: string][]
export interface Behaviors {
  answer: string[]
  turn: string[]
  punish: string[]
  stop: string[]
  air: PickList
  leap: PickList
  under?: string
  landed: string
  cancel: number
  far: string | null
  hang?: string
  through: [id: string, from: number, to: number, chance: number, low?: boolean, on?: Span][] | null
  wake: string
  reads?: boolean
}

export const LEVELS: (LevelSettings | null)[] = [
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

export const CATCH: (Recognition | null)[] = [
  null,
  [5, 0.7, 7, 0.25, 0.1],
  [5, 0.65, 8],
  [4, 0.75, 8],
  [4, 0.95, 9],
  [4, 0.98, 9],
]

type Routes = Record<string, Combo[]>
const aerialChain = (): Routes => ({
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
})
const airSpecial = (): Routes => ({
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
})
const lowChain = (): Combo[] => [
  [1, 0, 'dB'],
  [3, 0, 'B S'],
  [4, 0, 'B dC ^ jA jB jC'],
]
const launch = (): Combo[] => [
  [4, 0, 'B dC ^ jA jS'],
  [5, 0, 'dA B dC ^ jA jB jS'],
  [4, 1, 'B C fS+'],
]
const follow = (): Combo[] => [
  [2, 0, 'C'],
  [3, 0, 'C fS'],
  [4, 0, 'dC ^ jA jS'],
  [5, 0, 'dC ^ jB jS'],
]

const intoAir = (medium: string): Combo[] => [
  [2, 0, 'C'],
  [3, 0, medium],
  [4, 0, 'dC ^ jA jB jC'],
  [5, 0, 'dC ^ jB jC jS'],
  [4, 1, 'C S+'],
]

export const ROUTES: Record<string, Routes> = {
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
    ...aerialChain(),
    S: [],
    fS: [[5, 1, 'S+']],
    dS: [],
    jS: [],
  },
  mako: {
    A: [[1, 0, 'B'], [2, 0, 'B C'], [3, 0, 'B fS'], ...launch()],
    B: [...follow(), [4, 1, 'C fS S+']],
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
    ...airSpecial(),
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
    B: intoAir('C fS'),
    C: [
      [2, 0, 'S'],
      [3, 0, 'fS'],
      [4, 1, 'S+'],
      [5, 1, 'fS+'],
    ],
    dA: lowChain(),
    ...aerialChain(),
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
    B: intoAir('C S'),
    C: [
      [2, 0, 'S'],
      [3, 0, 'fS'],
      [4, 1, 'S+'],
      [5, 1, 'dS+'],
    ],
    fC: [],
    dA: lowChain(),
    ...aerialChain(),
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
    ...airSpecial(),
    S: [],
    dS: [
      [2, 0, 'B'],
      [3, 0, 'B S'],
      [4, 0, 'dC ^ jA jS'],
    ],
    jS: [],
  },
  flint: {
    A: [[1, 0, 'B'], [2, 0, 'B C'], [3, 0, 'B S'], ...launch()],
    B: [...follow(), [4, 1, 'C S+']],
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
    ...airSpecial(),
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
export const SHORTER: Record<string, string> = {
  'dA B dC ^ jA jB jS': 'dA B dC ^ jA jS',
  'dC ^ jB jS': 'dC ^ jA jS',
  '^ jB jS': '^ jA jS',
  'jB jS': 'jS',
}
export const PLAY: Record<string, Play[]> = {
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
export const HABITS: Record<string, Behaviors> = {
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
export const STYLES: Record<string, Partial<Record<Tactic, number>>> = {
  even: {},
  rush: { walk: 1.6, dash: 2.2, jump: 1.5, wait: 0.3, hover: 0.4, back: 0.4, shoot: 0.5 },
  far: { shoot: 2.6, back: 2.2, hover: 1.6, walk: 0.6, dash: 0.5, throw: 0.7 },
  grab: { throw: 2.6, walk: 1.3, dash: 1.5, shoot: 0.6 },
  wall: { wait: 2.6, hover: 1.7, back: 1.5, dash: 0.4, jump: 0.4, walk: 0.8 },
  air: { jump: 3, dash: 1.2, wait: 0.6 },
}

export const LEAN: Record<string, number[]> = {
  sable: [0, 0, 0, 0.11, 0.17, 0.38],
  mako: [0, 0.74, 0.46, 0, 0, 0],
  vesper: [0, 0, 0, 0, 0.1, 0.3],
  flint: [0, 0.4, 0.15, 0.09, 0.08, 0.08],
  wren: [0, 0, 0, 0, 0, 0],
  bram: [0, 0.9, 0.5, 0, 0, 0],
}
export const LEAN_FREE: Record<string, number[]> = {
  sable: [0, 0, 0, 0, -0.12, -0.12],
  mako: [0, 1.16, 0.58, 0.04, 0, 0],
}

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
ROUTES.grok = {
  A: [
    [1, 0, 'AA B'],
    [2, 0, 'AA B'],
    [3, 0, 'AA B S'],
    [4, 0, 'B dC ^ jA jS'],
    [5, 0, 'AA dC ^ jA jB jS'],
    [4, 1, 'AA B fS+'],
  ],
  B: [...follow(), [4, 1, 'C S+']],
  C: [
    [2, 0, 'S'],
    [4, 1, 'fS+'],
  ],
  dA: [
    [1, 0, 'dB'],
    [3, 0, 'B S'],
    [4, 0, 'B dC ^ jA jS'],
  ],
  dB: [[4, 0, 'dC ^ jS']],
  ...airSpecial(),
  S: [],
  fS: [],
  dS: [],
  bS: [],
  jS: [],
}
PLAY.grok = [
  ['walk', 3.2, 1.5, 9],
  ['dash', 1.6, 1.8, 4.4],
  ['jump', 0.7, 1.3, 2.3],
  ['strike', 1.2, 1.8, 2.8, 'fS'],
  ['strike', 1.6, 1.3, 2.2, 'S'],
  ['strike', 0.8, 0.9, 1.7, 'dS'],
  ['strike', 2.0, 0.9, 1.75, 'B'],
  ['strike', 1.0, 1.1, 1.9, 'C'],
  ['strike', 1.0, 0.6, 1.7, 'dB'],
  ['strike', 1.4, 0.6, 1.4, 'dA'],
  ['strike', 1.8, 0.6, 1.45, 'A'],
  ['strike', 0.5, 0.6, 1.4, 'dC'],
  ['throw', 1.2, 0.6, 1.4, 'G'],
  ['back', 0.5, 0.6, 1.5],
  ['hover', 0.9, 1.6, 3.2],
  ['wait', 0.7, 0.6, 2.2],
  ['skill', 1.4, 0.9, 1.7, 'bS'],
]
HABITS.grok = {
  ...HABITS.mako,
  answer: ['C', 'dC', 'B', 'S', 'G', 'A', 'dA'],
  turn: ['B', 'A', 'dA', 'dB'],
  punish: ['C', 'S', 'B', 'dB', 'A'],
  stop: ['B', 'S', 'C'],
  cancel: 0.88,
  far: null,
  reads: true,
  through: [['bS', 1.2, 9, 0.8]],
  wake: 'dC',
}
LEAN.grok = [0, 0.43, 0.33, 0.34, 0.38, 0.67]
LEAN.ranger = LEAN_FREE.ranger = [0, 0.08, -0.06, -0.15, -0.34, -0.45]
export function skill(level: number, who: string, lean: typeof LEAN_FREE, style: string): LevelSettings {
  const z = LEVELS[level]!,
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
