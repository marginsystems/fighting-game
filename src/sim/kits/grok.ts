import type { Box, Hit, KitDraft, MoveDraft, MoveId } from '../types.ts'
import { hit } from './blows.ts'
import { mako } from './mako.ts'

const { fG: _leftOut, ...moves } = mako.moves
const BODY: Box = [0.0, 0.3, 1.3, 2.1]
const HELD: Box = [-0.4, 0, 1.8, 3.2]
const HOT = 1.35

type Blow = Parameters<typeof hit>[3]
const scaled = (blow: Blow, k: number): Blow => ({ ...blow, dmg: Math.round(blow.dmg * k) })

function pair(id: MoveId, move: MoveDraft, more: Partial<MoveDraft> = {}): Record<MoveId, MoveDraft> {
  const hits = (move.hits ?? []).map((h) => ({ ...h, dmg: Math.round(h.dmg * HOT) }))
  return { [id]: move, [id + '+']: { ...move, clip: move.clip ?? id, cost: 1, hits, ...more } }
}

function answer(
  id: MoveId,
  dodge: MoveId,
  clip: MoveId,
  at: number,
  total: number,
  blow: Blow,
  more: Partial<MoveDraft> = {},
): Record<MoveId, MoveDraft> {
  const out: Record<MoveId, MoveDraft> = {}
  for (const [end, k, known] of [
    ['', 1, false],
    ['+', HOT, false],
    ['!', 1.4, true],
    ['!+', 1.7, true],
  ] as const) {
    out[dodge + end] = {
      clip: dodge,
      follows: true,
      total: 13,
      special: true,
      invulnerable: [0, 13],
      then: [12, id + end],
      near: 0.85,
      drive: [[3, 12, 3]],
    }
    const h: Hit = hit(at, at + 4, BODY, { ...scaled(blow, k), kind: known ? 'crush' : blow.kind })
    out[id + end] = {
      clip,
      total,
      special: true,
      invulnerable: [0, at + 4],
      near: 0.85,
      drive: [[1, at, 5]],
      chain: ['A', 'B', 'C', 'dC'],
      answers: true,
      follows: true,
      hits: [h],
      ...more,
    }
  }
  return out
}

const LINK: Blow = { dmg: 34, stop: 6, stun: 40, guard: 16, push: 0.6, kind: 'solid', j: 0.2, noKill: true }
function lesson(id: MoveId, at: number, then?: MoveId, blow: Blow = LINK, near = 0.85, after = 7): [MoveId, MoveDraft] {
  return [
    id,
    {
      clip: id,
      name: 'MASTERCLASS',
      follows: true,
      total: then ? at + after + 1 : at + 30,
      super: true,
      invulnerable: [0, at + Math.max(8, after + 1)],
      near,
      drive: [[1, at, 6]],
      ...(then && { then: [at + after, then] }),
      hits: [hit(at, at + 3, HELD, blow)],
    },
  ]
}

const SWEEP: Blow = { dmg: 112, stop: 12, stun: 30, guard: 18, push: 4.6, kind: 'heavy', wall: true, trip: [4.6, 3.4] }

export const grok: KitDraft = {
  ...mako,
  name: 'GROK',
  walk: 2.1,
  back: 1.7,
  start: 7,
  dash: 5.8,
  dashF: 19,
  backF: 22,
  jump: 6.3,
  drift: 2.4,
  gravity: 17.8,
  wide: 0.32,
  tall: 1.72,
  low: 1.2,
  chin: 1.2,
  weight: 1.15,
  hp: 1060,
  throwReach: 1.05,
  moves: {
    ...moves,
    A: {
      total: 20,
      chain: ['AA', 'B', 'C', 'dA', 'dB', 'dC'],
      next: 'AA',
      step: 0.2,
      hits: [
        hit(6, 8, [0.1, 1.15, 1.05, 1.7], { dmg: 32, stop: 6, stun: 18, guard: 11, level: 'high', kind: 'light' }),
      ],
    },
    AA: {
      total: 24,
      again: true,
      chain: ['B', 'C', 'dC'],
      next: 'B',
      step: 0.3,
      hits: [hit(8, 11, [0.1, 0.95, 1.08, 1.75], { dmg: 42, stop: 6, stun: 21, guard: 12, push: 2 })],
    },
    B: {
      total: 30,
      chain: ['C', 'dC'],
      next: 'S',
      step: 0.45,
      hits: [hit(10, 13, [0.1, 0.9, 1.15, 1.7], { dmg: 76, stop: 9, stun: 26, guard: 15, push: 2, kind: 'heavy' })],
    },
    C: {
      total: 42,
      chain: [],
      next: 'S',
      step: 0.4,
      hits: [
        hit(15, 18, [0.05, 0.6, 1.35, 1.95], {
          dmg: 116,
          stop: 12,
          stun: 30,
          guard: 19,
          push: 3.4,
          kind: 'heavy',
          spin: true,
        }),
      ],
    },
    dA: {
      total: 19,
      low: true,
      chain: ['dB', 'dC', 'B'],
      next: 'dB',
      step: 0.15,
      hits: [hit(6, 8, [0.1, 0, 1.08, 0.6], { dmg: 32, stop: 6, stun: 18, guard: 11, level: 'low', kind: 'light' })],
    },
    dB: {
      total: 33,
      low: true,
      chain: ['dC'],
      step: 0.25,
      hits: [
        hit(11, 14, [0.05, 0, 1.32, 0.6], { dmg: 62, stop: 8, stun: 24, guard: 15, level: 'low', trip: [1.5, 3] }),
      ],
    },
    dC: {
      total: 42,
      low: true,
      chain: [],
      chase: true,
      near: 0.8,
      drive: [[2, 11, 3.2]],
      hits: [
        hit(11, 15, [0.05, 0.5, 1.0, 2.3], {
          dmg: 98,
          stop: 12,
          stun: 34,
          guard: 18,
          launch: [1.0, 7.3],
          kind: 'heavy',
        }),
      ],
    },
    ...pair(
      'S',
      {
        name: 'REBUKE',
        total: 44,
        special: true,
        near: 1.0,
        drive: [[4, 15, 4.2]],
        hits: [hit(15, 18, [0.1, 0.5, 1.4, 1.6], SWEEP)],
      },
      { armor: [2, 16, 1], pace: [[1, 14, 1.3]] },
    ),
    ...pair(
      'fS',
      {
        name: 'TURNABOUT',
        total: 52,
        special: true,
        near: 1.0,
        drive: [[5, 20, 6.2]],
        hits: [
          hit(19, 23, [0.0, 0.5, 1.35, 1.9], {
            dmg: 122,
            stop: 12,
            stun: 32,
            guard: 20,
            push: 4,
            kind: 'heavy',
            spin: true,
            trip: [3.6, 4],
          }),
        ],
      },
      { armor: [1, 22, 2], pace: [[1, 18, 1.3]] },
    ),
    ...pair(
      'dS',
      {
        name: 'GUILLOTINE',
        total: 50,
        special: true,
        step: 0.4,
        hits: [
          hit(22, 25, [0.05, 0.1, 1.3, 2.2], {
            dmg: 104,
            stop: 12,
            stun: 32,
            guard: 20,
            level: 'over',
            kind: 'crush',
            slam: [1.0, -8],
            push: 1.6,
          }),
        ],
      },
      { invulnerable: [0, 12], armor: [13, 24, 1], pace: [[1, 20, 1.25]] },
    ),
    ...pair('bS', { name: 'FORESIGHT', total: 50, special: true, reads: [3, 28] }, { reads: [1, 34] }),
    ...answer(
      'rHigh',
      'rDuck',
      'rHigh',
      7,
      34,
      {
        dmg: 100,
        stop: 12,
        stun: 34,
        guard: 18,
        kind: 'heavy',
        launch: [0.8, 7.4],
      },
      { chase: true, near: 0.65 },
    ),
    ...answer(
      'rMid',
      'rSlip',
      'rMid',
      7,
      30,
      { dmg: 96, stop: 12, stun: 40, guard: 18, push: 1.2, kind: 'heavy' },
      { near: 0.75 },
    ),
    ...answer(
      'rLow',
      'rHop',
      'rLow',
      9,
      36,
      {
        dmg: 100,
        stop: 12,
        stun: 32,
        guard: 18,
        kind: 'heavy',
        slam: [1.0, -8],
        push: 1.4,
      },
      { near: 1.15 },
    ),
    rBack: { total: 22, special: true, follows: true, invulnerable: [0, 12] },
    jS: { ...mako.moves.jS, name: 'VERDICT' },
    'jS+': { ...mako.moves['jS+'], name: 'VERDICT' },
    T: {
      name: 'MASTERCLASS',
      total: 44,
      super: true,
      cost: 3,
      invulnerable: [0, 18],
      armor: [1, 20, 9],
      near: 1.05,
      drive: [
        [2, 3, 3],
        [4, 5, 5.5],
        [6, 16, 7.5],
      ],
      then: [20, 'T2'],
      hits: [hit(14, 18, [0, 0.3, 1.35, 2.6], LINK)],
    },
    ...Object.fromEntries([
      lesson('T2', 7, 'T3', LINK, 0.7, 9),
      lesson('T3', 8, 'T4', LINK, 0.75),
      lesson('T4', 9, 'T5', LINK, 1.0),
      lesson('T5', 10, 'T6', LINK, 1.0, 10),
      lesson(
        'T6',
        14,
        undefined,
        {
          dmg: 150,
          stop: 12,
          stun: 34,
          guard: 24,
          kind: 'crush',
          push: 6,
          wall: true,
          trip: [6.5, 4.4],
          j: 0.2,
        },
        1.0,
      ),
    ]),
    G: { ...mako.moves.G, dmg: 126 },
  },
}
