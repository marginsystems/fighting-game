// @ts-nocheck
import { FIGHTERS, STYLE, FINISHERS } from '../sim/moves.ts'
import { frameData, STRINGS } from '../sim/frames.ts'

export const LINES = {
  sable: { line: 'Knives and long kicks. Never where you just hit.', role: 'Knife fighter' },
  vesper: { line: 'Fire from afar. Jump in and she kicks you down.', role: 'Fire dancer' },
  flint: { line: 'Walks through a blow and gets hold of you.', role: 'Brawler' },
  wren: { line: 'Dances around you, then sweeps the floor.', role: 'Footwork' },
  bram: { line: 'Takes a blow to land a bigger one. Then he grabs.', role: 'Wrestler' },
  mako: { line: 'Fists like hammers. One mistake is enough.', role: 'Heavyweight' },
  ranger: { line: 'Jab, cross, hook. Finish with lightning.', role: 'Storm boxer' },
}
export const plain = (name) => {
  const t = String(name ?? '')
  return t.slice(0, 1).toUpperCase() + t.slice(1).toLowerCase()
}
export const NAME = (who) =>
  String(FIGHTERS[who]?.name || who || '')
    .split(' ')
    .map(plain)
    .join(' ')
export const WHO = Object.keys(FIGHTERS)

const reach = (f) => Math.max(...Object.values(f.moves).flatMap((m) => m.hits.map((h) => h.box[2])))
const share = (among, v, get, low = 0.32) => {
  const a = among.map((id) => get(FIGHTERS[id])),
    lo = Math.min(...a),
    hi = Math.max(...a)
  return hi === lo ? 0.7 : low + ((0.96 - low) * (v - lo)) / (hi - lo)
}
const hurt = (m) => (m.dmg || 0) + [...m.hits, ...m.shots].reduce((n, h) => n + h.dmg, 0)
const POWER = (f) => ['B', 'C', 'dC', 'jC', 'T'].reduce((n, k) => n + hurt(f.moves[k]), 0),
  SPEED = (f) => f.walk + f.dash * 0.6 + (60 / f.moves.A.hits[0].from) * 0.2
export const strengths = (who, among = WHO) => {
  const f = FIGHTERS[who],
    of = (get, low) => share(among, get(f), get, low)
  return [
    ['Speed', of(SPEED)],
    ['Power', of(POWER)],
    ['Reach', of(reach, 0.55)],
    ['Health', of((g) => g.hp, 0.72)],
  ]
}

const TITLE = {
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
export const titled = (who, id) => {
  const n = FIGHTERS[who]?.moves[id]?.name
  return n ? plain(n) : TITLE[id] || plain(id)
}
const button = (id) => (id.endsWith('+') ? 'T' : id.at(-1)),
  presses = (id) => {
    if (id === 'AA') return ['A', 'A']
    if (id === 'bSS') return ['back', 'hold', 'S']
    const way = { d: 'down', f: 'fwd', b: 'back', j: 'up' }[id[0]]
    return way ? [way, button(id)] : [button(id)]
  }
export const oddOne = (who) => {
  const id = ['bSS', 'bS', 'S'].find((k) => FIGHTERS[who]?.moves[k]?.name)
  return id ? { id, name: titled(who, id), steps: presses(id) } : null
}
const signed = (n) => (n == null ? '' : n > 0 ? '+' + n : n < 0 ? '−' + -n : '0')
const all = (m) => [...m.hits, ...m.shots],
  some = (m, k) => all(m).some((h) => h[k]),
  low = (m) => all(m).some((h) => h.level === 'low'),
  over = (m) => m.hits.some((h) => h.level === 'over'),
  runs = (m) => m.drive?.some((d) => d[2] > 2)
const SAYS = [
  [(m) => m.gone, 'Gone, then behind them.'],
  [(m) => m.statue, 'Leaves a stone trap behind.'],
  [(m) => m.drops, 'Iron falls where they stand.'],
  [(m) => m.coals, 'Leaves fire on the floor.'],
  [(m) => m.shots.some((s) => s.ball), 'A slow ball. Punch it to shoot it.'],
  [(m) => m.hits[0]?.haul, 'Tears the floor toward you.'],
  [(m) => m.evade, 'Rolls under a blow.'],
  [(m) => m.grab && m.drive, 'Runs in, grabs through a block.'],
  [(m) => m.grab, 'Grabs through a block.'],
  [(m) => m.super && !m.hits.length, 'One huge shot.'],
  [(m) => m.super, 'Runs in. Nothing hits harder.'],
  [(m) => m.air && over(m), 'Dives. Beats a crouching block.'],
  [over, 'Beats a crouching block.'],
  [(m) => !m.hits.length && low(m), 'Flies low and trips them.'],
  [(m) => !m.hits.length && m.shots.length, 'Flies across the hall.'],
  [(m) => m.quakeAt, 'Quake. Beats a standing block.'],
  [low, 'Low. Beats a standing block.'],
  [(m) => some(m, 'launch'), 'Throws them up. Jump after them.'],
  [(m) => some(m, 'wall') && runs(m), 'Runs in, sends them to the wall.'],
  [(m) => some(m, 'wall'), 'Sends them to the wall.'],
  [(m) => m.hits.length > 2, 'A row of blows in one run.'],
  [(m) => m.armor, 'Walks through a blow.'],
  [(m) => m.hits.length, 'One hard blow.'],
]
const does = (m) => SAYS.find(([fits]) => fits(m))?.[1] || ''
export const says = (who, id) => {
  const { [id]: m, [id.replace('+', '')]: plain } = FIGHTERS[who].moves
  return !(m?.special || m?.super) || (m !== plain && plain && does(m) === does(plain)) ? '' : does(m)
}
const GROUPS = [
  ['Special', ['S', 'bS', 'bSS', 'fS', 'dS', 'jS']],
  ['With fire, one bar', ['S+', 'bS+', 'fS+', 'dS+', 'jS+']],
  ['Super, three bars', ['T']],
  ['Blows', ['A', 'AA', 'B', 'C', 'fC', 'G', 'fG', 'dA', 'dB', 'dC', 'jA', 'jB', 'jC']],
]
export const moveList = (who) =>
  GROUPS.map(([group, ids]) => [
    group,
    ids
      .filter((id) => FIGHTERS[who].moves[id])
      .map((id) => {
        const d = frameData(who, id),
          m = FIGHTERS[who].moves[id]
        return {
          id,
          name: titled(who, id),
          says: says(who, id),
          steps: presses(id),
          damage: d.damage,
          start: d.start,
          even: signed(d.block),
          guard: { low: 'Low', over: 'High', grab: 'Throw' }[d.level] || 'Any',
        }
      }),
  ])
export const combos = (who) =>
  (STRINGS[who] || []).map((ids) => {
    const out = []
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
export const endings = (who) =>
  (FINISHERS[STYLE[who]] || []).map((f) => ({ id: f.id, name: plain(f.name), steps: f.keys }))
export const basics = (who) => [
  ['Block', ['back'], 'Hold it. Crouch against low blows.'],
  ['Throw', ['G'], 'Up close. No block stops it.'],
  who === 'ranger'
    ? ['String', ['A', 'B', 'C'], 'Jab, cross, hook. Then back + special.']
    : ['String', ['A', 'A', 'A'], 'Keep pressing while your blows land.'],
  ['Dash', ['fwd', 'fwd'], 'Backwards too.'],
  ['Escape a throw', ['G'], 'As soon as you are grabbed.'],
  ['Parry', ['back'], 'Tap it just before the blow lands.'],
  ['Air chase', ['up'], 'After a launcher that lands.'],
  ['Break out', ['T'], 'While you block, for one bar.'],
]
