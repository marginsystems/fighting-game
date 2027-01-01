import { FOOTWORK } from './footwork.ts'
import type { Move, MoveDraft } from '../src/sim/types.ts'

type Draft = MoveDraft & Pick<Move, 'hits' | 'shots'>
const guard = FOOTWORK.walkF.keys[0][1]
export const BOLT: Draft = {
  name: 'Lightning Bolt',
  clip: 'lightning',
  total: 44,
  one: 'S',
  each: true,
  keep: [14, 'bSS'],
  special: true,
  hits: [],
  shots: [
    {
      at: 17,
      x: 0.7,
      y: 1.25,
      v: 7.6,
      r: 0.205,
      life: 1.2,
      dmg: 74,
      stop: 8,
      stun: 24,
      guard: 16,
      push: 3.1,
      level: 'mid',
      kind: 'solid',
      look: 'lightning',
    },
  ],
}

export const BALL: Draft = {
  name: 'Ball Lightning',
  clip: 'lightning',
  total: 44,
  pace: [
    [14, 17, 0.35],
    [18, 44, 1.2],
  ],
  one: 'bS',
  each: true,
  special: true,
  hits: [],
  shots: [
    {
      at: 17,
      x: 0.7,
      y: 1.25,
      v: 1.5,
      r: 0.21,
      life: 2.2,
      ball: true,
      climb: [1.6, 0.02],
      ahead: 0.62,
      dmg: 56,
      stop: 7,
      stun: 24,
      guard: 16,
      push: 1.2,
      level: 'mid',
      kind: 'solid',
      look: 'lightning',
      sent: { ball: false, t: 0, v: 7.6, dmg: 78, stop: 8, guard: 16, push: 3.1 },
    },
  ],
}
export const FULL_BALL: Draft = {
  name: 'Ball Lightning',
  clip: 'lightning',
  total: 42,
  one: 'bS',
  each: true,
  special: true,
  cost: 1,
  hits: [],
  shots: [
    {
      at: 17,
      x: 0.7,
      y: 1.25,
      v: 1.5,
      r: 0.25,
      life: 2.8,
      ball: true,
      climb: [1.62, 0.02],
      ahead: 0.66,
      tough: 1,
      dmg: 66,
      stop: 8,
      stun: 42,
      guard: 24,
      push: 0.8,
      level: 'mid',
      kind: 'solid',
      look: 'lightning',
      sent: {
        ball: false,
        tough: 0,
        signature: true,
        t: 0,
        v: 8.6,
        dmg: 104,
        stop: 11,
        stun: 28,
        guard: 16,
        push: 4.2,
        kind: 'heavy',
      },
    },
  ],
}

export function stormbreak(bolt: Move): Move {
  const retreat = 0.68,
    x = (t: number) => retreat * t * t * (3 - 2 * t)
  const drive = Array.from({ length: 13 }, (_, i): [number, number, number] => [
    i + 1,
    i + 1,
    60 * (x(i / 13) - x((i + 1) / 13)),
  ])
  return {
    ...bolt,
    keep: null,
    signature: true,
    name: 'Stormbreak',
    drive,
    retreat,
    shots: bolt.shots.map((s) => ({ ...s, signature: true, v: 11, dmg: 110, stop: 11, kind: 'heavy' })),
  }
}

export const TEMPEST: Draft = {
  name: 'Tempest',
  clip: 'lightning',
  total: 44,
  super: true,
  signature: true,
  cost: 3,
  invulnerable: [0, 15],
  hits: [],
  shots: [
    {
      ...BOLT.shots[0],
      signature: true,
      tough: 1,
      dmg: 270,
      v: 10,
      r: 0.29,
      stop: 12,
      kind: 'crush',
      guard: 22,
      trip: [4.6, 4.2],
    },
  ],
}

export const LIGHTNING = {
  flow: 'none',
  keys: [
    [0, guard],
    [
      5,
      {
        root: [-0.158, -0.15, 0.023],
        turn: [29, 6, 2],
        chest: [9, 2, 0],
        aL: [0.52, -16, 17, 28],
        aR: [0.48, -21, -11, 31],
        hL: ['claw', 34, 0, 0],
        hR: ['claw', 32, 0, 0],
      },
    ],
    [
      11,
      {
        root: [-0.186, -0.193, 0.04],
        turn: [34, 3, 0],
        waist: [5, -3, 0],
        chest: [13, -2, 0],
        head: [-7, 9, 0],
        aL: [0.48, -27, 30, 35],
        aR: [0.55, -13, -2, 42],
        hL: ['claw', 20, 8, 0],
        hR: ['claw', 25, 8, 0],
      },
      'io',
    ],
    [14, { root: [-0.096, -0.162, 0], turn: [16, 6, 1], aL: [0.65, -19, 23, 36], aR: [0.71, -10, -11, 38] }],
    [
      17,
      {
        root: [-0.021, -0.128, -0.013],
        turn: [3, 9, 0],
        waist: [0, 5, 0],
        chest: [-3, 2, 0],
        head: [0, 6, 0],
        aL: [0.98, -15, 7, 30],
        aR: [0.972, -11, -7, 32],
        hL: ['open', 38, -32, 0],
        hR: ['open', 36, -32, 0],
      },
      'snap',
    ],
    [19, { aL: [0.968, -14, 8, 30], aR: [0.965, -10, -6, 32] }],
    [
      23,
      {
        root: [-0.161, -0.171, 0.011],
        turn: [7, -2, 0],
        waist: [0, -1, 0],
        chest: [2, -3, 0],
        head: [-2, 11, 2],
        aL: [0.79, 0, 6, 42],
        aR: [0.76, 4, -4, 40],
        hL: ['claw', 30, -14, 0],
        hR: ['claw', 30, -14, 0],
      },
    ],
    [
      30,
      {
        root: [-0.161, -0.145, 0.009],
        turn: [18, 3, 2],
        chest: [4, 5, 0],
        aL: [0.64, -18, 3, 21],
        aR: [0.52, -4, 6, 25],
      },
    ],
    [39, { ...guard, root: [-0.102, -0.121, -0.006] }],
    [44, guard],
  ],
}
