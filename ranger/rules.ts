import { BALL, BOLT, FULL_BALL, stormbreak, TEMPEST } from './lightning.ts'
import { moves } from './runtime/moves.ts'
import { FOOTWORK_SPEED } from './footwork.ts'
import type { Hand } from './runtime/moves.ts'
import type { Force, Hit, Kit, Level, Move, MoveDraft, MoveId } from '../src/sim/types.ts'

type Draft = MoveDraft & Pick<Move, 'hits' | 'shots'>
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
  const kit = {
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
  } satisfies Record<MoveId, Draft> as Record<MoveId, Draft>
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
  for (const [id, d] of Object.entries(kit)) {
    d.id = id
    d.hot = id.endsWith('+')
    d.motion = d.clip
    d.clip = id.replace('+', '')
  }
  kit.bSS.clip = 'bS'
  kit.bS.charged = stormbreak(kit.bS as Move)
  for (const id of ['jA', 'jB', 'jC', 'jS', 'jS+']) {
    const air = base.moves[id]
    kit[id] = { ...air, hits: air.hits.map((h, i) => ({ ...h, meet: recorded.moves[id].hits[i].meet })) }
    if (air.special) kit[id].name = 'Falling Star'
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
    moves: { ...base.moves, ...(kit as Record<MoveId, Move>) },
  }
}
