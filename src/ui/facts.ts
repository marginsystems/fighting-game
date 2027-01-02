import { NAME, plain } from '../names.ts'
import type { Kit, Move } from '../sim/types.ts'
import { FIGHTERS, finishersOf } from '../sim/moves.ts'
import { frameData, STRINGS } from '../sim/frames.ts'

export const LINES: Record<string, { line: string; role: string }> = {
  sable: { line: 'Knives and long kicks. Never where you just hit.', role: 'Knife fighter' },
  vesper: { line: 'Fire from afar. Jump in and she kicks you down.', role: 'Fire dancer' },
  flint: { line: 'Walks through a blow and gets hold of you.', role: 'Brawler' },
  wren: { line: 'Dances around you, then sweeps the floor.', role: 'Footwork' },
  bram: { line: 'Takes a blow to land a bigger one. Then he grabs.', role: 'Wrestler' },
  grok: { line: 'Watches once. The second time, he is waiting.', role: 'Oracle machine' },
  mako: { line: 'Fists like hammers. One mistake is enough.', role: 'Heavyweight' },
  ranger: { line: 'Jab, cross, hook. Finish with lightning.', role: 'Storm boxer' },
}
export { NAME, plain } from '../names.ts'
export const WHO = Object.keys(FIGHTERS)

type Measure = (kit: Kit) => number
const reach = (f: Kit) => Math.max(...Object.values(f.moves).flatMap((m) => m.hits.map((h) => h.box[2])))
const share = (among: string[], v: number, get: Measure, low = 0.32) => {
  const a = among.map((id) => get(FIGHTERS[id])),
    lo = Math.min(...a),
    hi = Math.max(...a)
  return hi === lo ? 0.7 : low + ((0.96 - low) * (v - lo)) / (hi - lo)
}
const hurt = (m: Move) => (m.dmg || 0) + [...m.hits, ...m.shots].reduce((n, h) => n + h.dmg, 0)
const POWER = (f: Kit) => ['B', 'C', 'dC', 'jC', 'T'].reduce((n, k) => n + hurt(f.moves[k]), 0),
  SPEED = (f: Kit) => f.walk + f.dash * 0.6 + (60 / f.moves.A.hits[0].from) * 0.2
export const strengths = (who: string, among = WHO): [label: string, value: number][] => {
  const f = FIGHTERS[who],
    of = (get: Measure, low?: number) => share(among, get(f), get, low)
  return [
    ['Speed', of(SPEED)],
    ['Power', of(POWER)],
    ['Reach', of(reach, 0.55)],
    ['Health', of((g) => g.hp, 0.72)],
  ]
}

const TITLE: Record<string, string> = {
  A: 'Light',
  AA: 'Light again',
  B: 'Medium',
  C: 'Heavy',
  dA: 'Low light',
  dB: 'Sweep',
  dC: 'Launcher',
  jA: 'Air light',
  jB: 'Air medium',
  jC: 'Air heavy',
  G: 'Throw',
}
export const titled = (who: string, id: string): string => {
  const n = FIGHTERS[who]?.moves[id]?.name
  return n ? plain(n) : TITLE[id] || plain(id)
}
const button = (id: string) => (id.endsWith('+') ? 'T' : id.slice(-1)),
  presses = (id: string) => {
    if (id === 'AA') return ['A', 'A']
    if (id === 'bSS') return ['back', 'hold', 'S']
    const way = { d: 'down', f: 'fwd', b: 'back', j: 'up' }[id[0]]
    return way ? [way, button(id)] : [button(id)]
  }
interface MoveLabel {
  id: string
  name: string
  steps: string[]
}
interface MoveRow extends MoveLabel {
  says: string
  damage: number
  start: number
  even: string
  guard: string
}
export const oddOne = (who: string): MoveLabel | null => {
  const id = ['bSS', 'bS', 'S'].find((k) => FIGHTERS[who]?.moves[k]?.name)
  return id ? { id, name: titled(who, id), steps: presses(id) } : null
}
interface Introduction {
  name: string
  line: string
  odd: string
}
export const introduced = (ids: string[], label: (action: string) => string, first = 0): Introduction[] => {
  const known = ids.filter((id) => LINES[id] && FIGHTERS[id]),
    at = Math.floor(first * known.length)
  return [...known.slice(at), ...known.slice(0, at)].map((id) => {
    const o = oddOne(id),
      back = o && o.id !== 'S' ? `[${label('L')}] + ` : ''
    return {
      name: NAME(id),
      line: LINES[id].line,
      odd: o ? `${back}[${label('S')}] ${o.id === 'bSS' ? 'Hold: ' : ''}${o.name}` : '',
    }
  })
}
const signed = (n: number | null) => (n == null ? '' : n > 0 ? '+' + n : n < 0 ? '−' + -n : '0')
const all = (m: Move) => [...m.hits, ...m.shots],
  some = (m: Move, k: 'launch' | 'wall') => all(m).some((h) => h[k]),
  low = (m: Move) => all(m).some((h) => h.level === 'low'),
  over = (m: Move) => m.hits.some((h) => h.level === 'over'),
  runs = (m: Move) => !!m.drive?.some((d) => d[2] > 2)
const SAYS: [fits: (move: Move) => boolean, text: string][] = [
  [(m) => Boolean(m.reads && m.hot), 'Waits longer for the blow.'],
  [(m) => Boolean(m.reads), 'Answers a blow and remembers it.'],
  [(m) => Boolean(m.super && m.then), 'Six blows. Nothing hits harder.'],
  [(m) => Boolean(m.follows && !m.hits.length), 'Slips the blow.'],
  [(m) => Boolean(m.gone), 'Gone, then behind them.'],
  [(m) => Boolean(m.statue), 'Leaves a stone trap behind.'],
  [(m) => Boolean(m.drops), 'Iron falls where they stand.'],
  [(m) => Boolean(m.coals), 'Leaves fire on the floor.'],
  [(m) => m.shots.some((s) => s.ball), 'A slow ball. Punch it to shoot it.'],
  [(m) => Boolean(m.hits[0]?.haul), 'Tears the floor toward you.'],
  [(m) => Boolean(m.evade), 'Rolls under a blow.'],
  [(m) => Boolean(m.grab && m.drive), 'Runs in, grabs through a block.'],
  [(m) => Boolean(m.grab), 'Grabs through a block.'],
  [(m) => Boolean(m.super && !m.hits.length), 'One huge shot.'],
  [(m) => Boolean(m.super), 'Runs in. Nothing hits harder.'],
  [(m) => Boolean(m.air && over(m)), 'Dives. Beats a crouching block.'],
  [over, 'Beats a crouching block.'],
  [(m) => !m.hits.length && low(m), 'Flies low and trips them.'],
  [(m) => !m.hits.length && m.shots.length > 0, 'Flies across the hall.'],
  [(m) => Boolean(m.quakeAt), 'Quake. Beats a standing block.'],
  [low, 'Low. Beats a standing block.'],
  [(m) => some(m, 'launch'), 'Throws them up. Jump after them.'],
  [(m) => some(m, 'wall') && runs(m), 'Runs in, sends them to the wall.'],
  [(m) => some(m, 'wall'), 'Sends them to the wall.'],
  [(m) => m.hits.length > 2, 'A row of blows in one run.'],
  [(m) => Boolean(m.armor), 'Walks through a blow.'],
  [(m) => Boolean(m.hits.length), 'One hard blow.'],
]
const does = (m: Move) => SAYS.find(([fits]) => fits(m))?.[1] || ''
export const says = (who: string, id: string): string => {
  const { [id]: m, [id.replace('+', '')]: plain } = FIGHTERS[who].moves
  return !(m?.special || m?.super) || (m !== plain && plain && does(m) === does(plain)) ? '' : does(m)
}
const GROUPS: [group: string, ids: string[]][] = [
  ['Special', ['S', 'bS', 'bSS', 'fS', 'dS', 'jS']],
  ['With fire, one bar', ['S+', 'bS+', 'fS+', 'dS+', 'jS+']],
  ['Super, three bars', ['T']],
  ['Blows', ['A', 'AA', 'B', 'C', 'fC', 'G', 'fG', 'dA', 'dB', 'dC', 'jA', 'jB', 'jC']],
]
const GUARD: Record<string, string> = { low: 'Low', over: 'High', grab: 'Throw' }
export function* lessons(roster: string[]): Generator<undefined, void, unknown> {
  for (const who of roster)
    for (const id of GROUPS.flatMap(([, ids]) => ids))
      if (FIGHTERS[who].moves[id]) {
        frameData(who, id)
        yield
      }
}
const fastest = (who: string): number =>
  Math.min(...['A', 'dA', 'B', 'dB'].filter((id) => FIGHTERS[who]?.moves[id]).map((id) => frameData(who, id).start))

export function verdict(
  { block, level }: { block?: number | null; level?: string },
  foe = 'mako',
): { line: string; good: boolean } {
  if (level === 'grab') return { line: 'Goes through every block', good: true }
  if (block == null) return { line: '', good: true }
  if (block > 0) return { line: 'Blocked: you act first', good: true }
  if (!block) return { line: 'Blocked: both act at once', good: true }
  return -block >= fastest(foe)
    ? { line: 'Blocked: up close they strike first', good: false }
    : { line: 'Blocked: safe, their turn', good: true }
}
export const moveList = (who: string): (readonly [group: string, moves: MoveRow[]])[] =>
  GROUPS.map(
    ([group, ids]) =>
      [
        group,
        ids
          .filter((id) => FIGHTERS[who].moves[id])
          .map((id: string) => {
            const d = frameData(who, id)
            return {
              id,
              name: titled(who, id),
              says: says(who, id),
              steps: presses(id),
              damage: d.damage,
              start: d.start,
              even: signed(d.block),
              guard: GUARD[d.level] || 'Any',
            }
          }),
      ] as const,
  )
export const combos = (who: string): string[][][] =>
  (STRINGS[who] || []).map((ids) => {
    const out: string[][] = []
    let air = false
    for (const id of ids) {
      if (id === '^') {
        out.push(['up'])
        air = true
      } else if (id[0] === 'j') {
        if (!air) out.push(['up'])
        air = true
        out.push([button(id)])
      } else {
        air = false
        out.push(id === 'AA' ? ['A'] : presses(id))
      }
    }
    return out
  })
export const endings = (who: string): MoveLabel[] =>
  finishersOf(who).map((f) => ({ id: f.id, name: plain(f.name), steps: f.keys }))
export type BasicMove = [name: string, steps: string[], advice: string]
export const basics = (who: string): BasicMove[] => [
  ['Block', ['back'], 'Hold it. Crouch against low blows.'],
  ['Throw', ['G'], 'Up close. No block stops it.'],
  who === 'ranger'
    ? ['String', ['A', 'B', 'C'], 'Jab, cross, hook. Then back + special.']
    : ['String', ['A', 'A', 'A'], 'Keep pressing while your blows land.'],
  ...(who === 'grok'
    ? ([['Foresight', ['back', 'S'], 'Just before a blow. Throws and supers go through.']] as BasicMove[])
    : []),
  ['Dash', ['fwd', 'fwd'], 'Backwards too.'],
  who === 'ranger'
    ? ['Avoid a throw', ['up'], 'Before they take hold. No one breaks free here.']
    : ['Escape a throw', ['G'], 'As soon as you are grabbed.'],
  ['Parry', ['back'], 'Tap it just before the blow lands.'],
  ['Air chase', ['up'], 'After a launcher that lands.'],
  ['Break out', ['T'], 'While you block, for one bar.'],
]
