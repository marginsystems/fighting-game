import { beginMove } from './attack.ts'
import { Match } from './match.ts'
import { IN } from './limits.ts'
import { FIGHTERS, STYLE, FINISHERS } from './moves.ts'
import type { FighterId, Kits, Level, MoveId, Rules } from './types.ts'

type Button = keyof typeof IN
interface PlayRules extends Rules {
  f?: readonly { kit: FighterId }[]
}
export interface FrameData {
  id: MoveId
  name: string | null
  clip: string
  start: number
  active: number | null
  total: number | null
  hit: number | null
  block: number | null
  damage: number
  hits: number
  down: boolean
  level: Level | 'grab'
  cost: number
  armor: boolean
  invulnerable: boolean
}
interface MoveEntry extends FrameData {
  title: string
  hot: boolean
  special: boolean
  keys: (string | undefined)[]
}
interface MoveList {
  who: FighterId
  name: string
  moves: MoveEntry[]
  finishers: (typeof FINISHERS)[string]
  strings: string[][]
}

export function keysOf(id: MoveId, face = 1): number {
  const fwd = face > 0 ? IN.R : IN.L,
    name = id.replace('+', ''),
    hot = id.endsWith('+')
  if (name === 'T' || name === 'G') return IN[name as Button]
  if (name === 'fG') return fwd | IN.G
  const b = name.at(-1),
    dir =
      name.length < 2
        ? 0
        : name[0] === 'd'
          ? IN.D
          : name[0] === 'f'
            ? fwd
            : name[0] === 'b'
              ? face > 0
                ? IN.L
                : IN.R
              : 0
  return dir | (hot ? IN.T : IN[b as Button])
}

const none = { send() {} },
  cache = new Map<string, FrameData>()
function trial(
  who: FighterId,
  foe: FighterId,
  id: MoveId,
  { block = 0, gap, rules }: { block?: number; gap: number; rules: Rules },
) {
  const m = new Match(who, foe, none, { training: true, ...rules }),
    [p, q] = m.f,
    d = p.d.moves[id]
  m.start(1)
  m.fight()
  p.x = p.prevX = -gap / 2
  q.x = q.prevX = gap / 2
  p.meter = 3
  const low = [...d.hits, ...d.shots].some((h) => h.level === 'low'),
    hold = () => (q.face > 0 ? IN.L : IN.R) | (low ? IN.D : 0)
  if (d.air) {
    p.y = p.prevY = p.top = 0.9
    p.go('jump')
    p.vy = 0
  }
  beginMove(m, p, id)
  q.backAt = -99
  let own = 0,
    pf = 0,
    qf = 0,
    first = 0,
    hits = 0,
    down = false,
    damage = 0,
    hp = q.hp
  for (let t = 1; t < 500; t++) {
    const was = q.count,
      frozen = m.stop > 0 || m.cinema
    m.step(0, block && t >= block ? hold() : 0)
    q.backAt = -99
    damage += Math.max(0, hp - q.hp)
    hp = q.hp
    if (frozen) continue
    own++
    if (q.count !== was && ['hit', 'guard', 'float', 'held', 'wall'].includes(q.state)) {
      hits++
      if (!first) first = own
    }
    if (q.state === 'down' || q.state === 'held') down = true
    if (!p.free) pf = 0
    else if (!pf) pf = own
    if (!q.free) qf = 0
    else if (!qf) qf = own
    if (pf && qf && own > Math.max(pf, qf) + 2 && !m.shots.length && !m.drops.length) break
  }
  return { first, adv: first && pf && qf ? qf - pf : null, damage, hits, down }
}

let table: PlayRules = {}
export const playWith = (rules: PlayRules): void => {
  table = rules
}
const kitIn = (fighters: Kits, id: FighterId) => (fighters[id] ? id : STYLE[id])

export function frameData(
  kit: FighterId,
  id: MoveId,
  { fighters = FIGHTERS, meets = false, f: pair }: PlayRules = table,
): FrameData {
  const who = kitIn(fighters, kit),
    foe = pair?.find((f) => f.kit !== who)?.kit ?? (STYLE[who] === 'mako' ? 'sable' : 'mako')
  const key = who + foe + id + (fighters === FIGHTERS ? '' : '~') + (meets ? '=' : '')
  if (cache.has(key)) return cache.get(key)!
  const rules = { fighters, meets },
    d = fighters[who].moves[id],
    blows = d.hits,
    gap = d.shots.length && !blows.length ? 1.6 : d.grab ? 0.9 : d.air ? 0.75 : 1.0
  let steps = 0,
    f = 0,
    start = 0,
    active = 0,
    total = 0
  const pace = (x: number) => {
    for (const [a, b, v] of d.pace || []) if (x >= a && x <= b) return v
    return 1
  }
  while (f < d.total && steps < 200) {
    f += steps ? pace(f) : 1
    steps++
    const on =
      (d.evade && d.duck!.some(([a, b]) => f >= a && f <= b)) ||
      blows.some((h) => f >= h.from && f <= h.to) ||
      (d.grab && f >= d.at![0] && f <= d.at![1]) ||
      (!blows.length && d.shots.some((s) => f >= s.at && f < s.at + 1)) ||
      (d.reads && f >= d.reads[0] && f <= d.reads[1]) ||
      (d.statue && f >= d.statue.at && f < d.statue.at + 1) ||
      d.drops?.some((s) => f >= s.at && f < s.at + 1)
    if (on) {
      if (!start) start = steps
      active++
    }
    total = steps
  }
  const hit = trial(who, foe, id, { gap, rules }),
    blocked = d.grab ? null : trial(who, foe, id, { gap, rules, block: Math.max(1, hit.first - 4) }),
    late = d.air && !d.special
  const out: FrameData = {
    id,
    name: d.name || null,
    clip: d.clip,
    start,
    active: d.dive || d.quake ? null : active,
    total: d.air ? null : total,
    hit: hit.down || late ? null : hit.adv,
    block: blocked && !late ? blocked.adv : null,
    damage: hit.damage,
    hits: hit.hits,
    down: hit.down,
    level: d.grab ? 'grab' : [...d.hits, ...d.shots, ...(d.drops || [])][0]?.level || 'mid',
    cost: d.cost || 0,
    armor: !!d.armor,
    invulnerable: !!d.invulnerable,
  }
  cache.set(key, out)
  return out
}

const TITLE: Record<MoveId, string> = {
  A: 'Quick blow',
  AA: 'Second quick blow',
  B: 'Strong blow',
  C: 'Heavy blow',
  dA: 'Low quick blow',
  dB: 'Sweep',
  dC: 'Launcher',
  jA: 'Quick blow in the air',
  jB: 'Strong blow in the air',
  jC: 'Heavy blow in the air',
  G: 'Throw',
}
const ORDER = [
  'A',
  'AA',
  'B',
  'C',
  'fC',
  'dA',
  'dB',
  'dC',
  'jA',
  'jB',
  'jC',
  'G',
  'fG',
  'S',
  'fS',
  'bS',
  'bSS',
  'dS',
  'jS',
  'S+',
  'fS+',
  'bS+',
  'dS+',
  'jS+',
  'T',
]
export function moveList(kit: FighterId): MoveList {
  const who = kitIn(table.fighters ?? FIGHTERS, kit)
  const words = (id: MoveId) => {
      const n = id.replace('+', ''),
        b = id.endsWith('+') ? 'T' : n.at(-1)
      return [
        ...(n[0] === 'd'
          ? ['down']
          : n[0] === 'f'
            ? ['fwd']
            : n[0] === 'b'
              ? ['back']
              : n[0] === 'j'
                ? ['air']
                : n === 'AA'
                  ? ['A']
                  : []),
        b,
      ]
    },
    kept = (id: MoveId) => (Object.values(FIGHTERS[who].moves).some((m) => m.keep?.[1] === id) ? ['hold'] : [])
  const moves = ORDER.filter((id) => FIGHTERS[who].moves[id]).map((id) => {
    const d = FIGHTERS[who].moves[id]
    return {
      title: d.name || TITLE[id],
      hot: d.hot,
      special: !!(d.special || d.super),
      keys: [...words(id).slice(0, -1), ...kept(id), ...words(id).slice(-1)],
      ...frameData(who, id),
    }
  })
  return { who, name: FIGHTERS[who].name, moves, finishers: FINISHERS[STYLE[who]], strings: STRINGS[who] }
}
export const STRINGS: Record<FighterId, string[][]> = {
  ranger: [
    ['A', 'B', 'dB'],
    ['A', 'B', 'C'],
    ['A', 'AA', 'B', 'C'],
    ['A', 'B', 'S'],
    ['A', 'B', 'C', 'bS'],
  ],
  sable: [
    ['dA', 'dB'],
    ['A', 'B', 'C', 'fS'],
    ['dC', '^', 'jA', 'jB', 'jC'],
    ['A', 'B', 'C', 'fS', 'dS+'],
    ['A', 'B', 'dC', '^', 'jA', 'jC', 'jS'],
  ],
  mako: [
    ['dA', 'dB'],
    ['A', 'B', 'C', 'fS'],
    ['dC', '^', 'jC'],
    ['dC', 'A', 'B', 'C', 'fS'],
    ['S+', 'A', 'B', 'C', 'fS'],
  ],
  vesper: [
    ['dA', 'dB'],
    ['A', 'B', 'C', 'fS'],
    ['dC', '^', 'jA', 'jB', 'jC'],
    ['A', 'B', 'S'],
    ['A', 'B', 'dC', '^', 'jA', 'jC', 'jS'],
  ],
  flint: [
    ['dA', 'dB'],
    ['A', 'B', 'C', 'fS'],
    ['dC', '^', 'jC'],
    ['A', 'B', 'S'],
    ['S', 'A', 'B', 'C'],
  ],
  wren: [
    ['dA', 'dB'],
    ['A', 'AA', 'B', 'S'],
    ['dC', '^', 'jA', 'jB', 'jC'],
    ['A', 'B', 'C', 'fS'],
    ['A', 'AA', 'dC', '^', 'jA', 'jC', 'jS'],
  ],
  grok: [
    ['A', 'AA', 'B'],
    ['A', 'B', 'C', 'S'],
    ['dA', 'B', 'fS'],
    ['dC', '^', 'jA', 'jB'],
    ['A', 'AA', 'B', 'dC', '^', 'jA', 'jB', 'jS'],
  ],
  bram: [
    ['dA', 'dB'],
    ['A', 'AA', 'B', 'S'],
    ['dC', '^', 'jC'],
    ['dS', 'B', 'S'],
    ['A', 'AA', 'dC', '^', 'jA', 'jS'],
  ],
}
