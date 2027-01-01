import type { Force, Hit, Kit, Level, Move, MoveDraft, MoveId } from '../types.ts'
import type { Hand } from './dawn.ts'
import { FOOTWORK_SPEED, moves } from './dawn.ts'

type Draft = MoveDraft & Pick<Move, 'clip' | 'hits' | 'shots'>

const BOLT: Draft = {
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

const BALL: Draft = {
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
const FULL_BALL: Draft = {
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

function stormbreak(bolt: Move): Move {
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

const TEMPEST: Draft = {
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

const strike = (
  clip: string,
  name: string,
  total: number,
  from: number,
  reach: number,
  height: number,
  level: Level,
  kind: Force,
  dmg: number,
  stop: number,
  stun: number,
  push: number,
  step: number,
  more: Partial<Move> = {},
): Draft => ({
  clip,
  name,
  total,
  step,
  shots: [],
  hits: [
    {
      from,
      to: from + 2,
      box: [0.09, height - 0.17, reach, height + 0.14],
      meet: height,
      level,
      kind,
      dmg,
      stop,
      stun,
      guard: kind === 'heavy' ? 16 : 11,
      push,
    },
  ],
  ...more,
})
function punch(
  hand: Hand,
  reach: number,
  y: number,
  kind: Force,
  dmg: number,
  stop: number,
  stun: number,
  push: number,
  step: number,
  chain: MoveId[],
) {
  const { id, name, length, impact } = moves[hand]
  return strike(
    id,
    name,
    length,
    impact,
    reach,
    y,
    hand === 4 || hand === -3 ? 'mid' : 'high',
    kind,
    dmg,
    stop,
    stun,
    push,
    step,
    { hand, chain },
  )
}
export function createMage(base: Kit, recorded: Kit): Kit {
  const string = ['AA', 'B', 'C', 'dA', 'dB', 'dC']
  const kit: Record<MoveId, Draft> = {
    bS: { ...BOLT },
    bSS: { ...BALL },
    T: { ...TEMPEST },
    A: punch(1, 0.865, 1.54, 'light', 39, 6, 17, 0.7, 0.37, string),
    AA: punch(1, 0.865, 1.54, 'light', 27, 5, 16, 0.5, 0.22, string.slice(1)),
    B: punch(-1, 0.865, 1.54, 'solid', 72, 8, 22, 1.5, 0.745, ['C', 'dC', 'dB']),
    C: punch(3, 0.89, 1.54, 'heavy', 111, 11, 28, 3, 0.945, []),
    dA: punch(4, 0.865, 1.13, 'light', 43, 6, 18, 0.6, 0.3, ['B', 'C', 'dC', 'dB']),
    dC: punch(-3, 0.865, 1.49, 'heavy', 88, 11, 30, 2, 0.48, []),
    S: strike('frontKick', 'Lead front kick', 34, 13, 1.064, 1.031, 'mid', 'solid', 86, 8, 25, 3.9, 0.23, {
      special: true,
    }),
    fS: strike('roundKick', 'Low round kick', 44, 16, 1.211, 0.607, 'low', 'heavy', 114, 10, 28, 3.4, 0.33, {
      special: true,
    }),
    dS: {
      name: 'Defensive roll',
      clip: 'roll',
      hand: 5,
      special: true,
      evade: true,
      duck: [[6, 23, 1.09]],
      total: 34,
      shots: [],
      hits: [],
    },
  }
  Object.assign(kit.AA, { name: 'Quick second jab', total: 16, again: true })
  Object.assign(kit.AA.hits[0], { from: 5, to: 7 })
  kit.A.next = 'AA'
  kit.AA.pace = [[8, 16, 0.52]]
  kit.C.pace = [[17, 29, 0.68]]
  kit.AA.hits[0].guard = 8
  kit.C.hits[0].guard = 13
  kit.dA.duck = [[6, 15, 1.34]]
  kit.dC.chase = true
  kit.dC.invulnerable = [1, 5]
  kit.dC.hits[0].launch = [1.3, 6.75]
  kit.fS.hits[0].trip = [2.6, 3.8]
  kit.dB = {
    ...kit.fS,
    step: 0.145,
    total: 37,
    special: false,
    hits: [{ ...kit.fS.hits[0], from: 14, to: 16, dmg: 81 }],
  }
  function armoredKick(move: Draft, hit: Partial<Hit>): Draft {
    return { ...move, hot: true, cost: 1, armor: [3, move.hits[0].from - 2, 1], hits: [{ ...move.hits[0], ...hit }] }
  }
  kit['S+'] = armoredKick(kit.S, { wall: true, push: 5, dmg: 126 })
  kit['fS+'] = armoredKick(kit.fS, { trip: [3.6, 5], dmg: 150 })
  kit['bS+'] = { ...FULL_BALL }
  kit['dS+'] = {
    ...kit.dC,
    name: 'Rising uppercut',
    hot: true,
    special: true,
    cost: 1,
    hits: [{ ...kit.dC.hits[0], launch: [1.5, 7.2], dmg: 122 }],
    invulnerable: [1, 14],
  }
  const complete: Record<MoveId, Move> = {}
  for (const [id, d] of Object.entries(kit)) {
    complete[id] = { ...d, id, hot: id.endsWith('+'), motion: d.clip, clip: id.replace('+', '') }
  }
  complete.bSS.clip = 'bS'
  complete.bS.charged = stormbreak(complete.bS)
  for (const id of ['jA', 'jB', 'jC', 'jS', 'jS+']) {
    const air = base.moves[id]
    complete[id] = { ...air, hits: air.hits.map((h, i) => ({ ...h, meet: recorded.moves[id].hits[i].meet })) }
    if (air.special) complete[id].name = 'Falling Star'
  }
  return {
    ...base,
    ...FOOTWORK_SPEED,
    name: 'DAWN MAGE',
    presentation: 'ranger',
    tall: 1.78,
    front: 0.18,
    wide: 0.34,
    chin: 1.41,
    hp: 1060,
    moves: { ...base.moves, ...complete },
  }
}
