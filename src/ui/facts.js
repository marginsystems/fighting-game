// What the screens say about fighters and moves. The numbers come from the rules (src/sim/frames.js plays every move once and counts), so they are always true.
import { FIGHTERS, FINISHERS } from '../sim/moves.js'
import { frameData, STRINGS } from '../sim/frames.js'

export const LINES = {
  sable: { line: 'Knives and long kicks. Never where you just hit.', role: 'Knife fighter' },
  vesper: { line: 'Long kicks and a fast rush. Sable’s style.', role: 'Knife fighter' },
  flint: { line: 'Armoured blows and heavy throws. Mako’s style.', role: 'Heavyweight' },
  mako: { line: 'Fists like hammers. One mistake is enough.', role: 'Heavyweight' },
}
// THOUSAND CUTS as it is written in a line of text
export const plain = (name) => { const t = String(name ?? ''); return t.slice(0, 1).toUpperCase() + t.slice(1).toLowerCase() }
export const NAME = (who) => plain(FIGHTERS[who]?.name || who)
export const WHO = Object.keys(FIGHTERS)

const reach = (f) => Math.max(...Object.values(f.moves).flatMap((m) => m.hits.map((h) => h.box[2])))
const all = (get) => Object.values(FIGHTERS).map(get), share = (v, get, low = .32) => { const a = all(get), lo = Math.min(...a), hi = Math.max(...a); return hi === lo ? .7 : low + (.96 - low) * (v - lo) / (hi - lo) }
const hurt = (m) => (m.dmg || 0) + [...m.hits, ...m.shots].reduce((n, h) => n + h.dmg, 0)
const POWER = (f) => ['B', 'C', 'dC', 'jC', 'T'].reduce((n, k) => n + hurt(f.moves[k]), 0), SPEED = (f) => f.walk + f.dash * .6 + 60 / f.moves.A.hits[0].from * .2
// four strengths, 0 to 1, measured against the other fighters
export const strengths = (who) => { const f = FIGHTERS[who]; return [['Speed', share(SPEED(f), SPEED)], ['Power', share(POWER(f), POWER)], ['Reach', share(reach(f), reach, .55)], ['Health', share(f.hp, (g) => g.hp, .72)]] }

const TITLE = { A: 'Light', B: 'Medium', C: 'Heavy', dA: 'Low light', dB: 'Sweep', dC: 'Launcher', jA: 'Air light', jB: 'Air medium', jC: 'Air heavy', G: 'Throw' }
export const titled = (who, id) => { const n = FIGHTERS[who]?.moves[id]?.name; return n ? plain(n) : TITLE[id] || plain(id) }
// what to press for a move. A name with + is the version with fire, it has its own button
const button = (id) => (id.endsWith('+') ? 'T' : id.at(-1)), presses = (id) => { const way = { d: 'down', f: 'fwd', j: 'up' }[id[0]]; return way ? [way, button(id)] : [button(id)] }
const signed = (n) => (n == null ? '' : n > 0 ? '+' + n : n < 0 ? '−' + -n : '0')
const GROUPS = [['Special', ['S', 'fS', 'dS', 'jS']], ['With fire, one bar', ['S+', 'fS+', 'dS+', 'jS+']], ['Super, three bars', ['T']], ['Standing', ['A', 'B', 'C', 'G', 'fG']], ['Low', ['dA', 'dB', 'dC']], ['Air', ['jA', 'jB', 'jC']]]
export const moveList = (who) => GROUPS.map(([group, ids]) => [group, ids.filter((id) => FIGHTERS[who].moves[id]).map((id) => {
  const d = frameData(who, id); return { id, name: titled(who, id), steps: presses(id), damage: d.damage, start: d.start, even: signed(d.block), guard: { low: 'Low', over: 'High', grab: 'Throw' }[d.level] || 'Any' }
})])
// strings worth learning, from easy to hard: for each blow what to press. ^ is a jump, in the air nobody has to press up again
export const combos = (who) => (STRINGS[who] || []).map((ids) => {
  const out = []; let air = false
  for (const id of ids) { if (id === '^') { out.push(['up']); air = true } else if (id[0] === 'j') { if (!air) out.push(['up']); air = true; out.push([button(id)]) } else { air = false; out.push(presses(id)) } } return out
})
export const endings = (who) => (FINISHERS[who] || []).map((f) => ({ id: f.id, name: plain(f.name), steps: f.keys }))
// what every fighter can do, in one line each (the rules are in src/sim/match.js)
export const BASICS = [
  ['Block', ['back'], 'Hold it. Crouch against low blows.'], ['Parry', ['back'], 'Tap it just before the blow lands.'], ['Dash', ['fwd', 'fwd'], 'Backwards too.'], ['String', ['A', 'A', 'A'], 'Keep pressing while your blows land.'],
  ['Escape a throw', ['G'], 'As soon as you are grabbed.'], ['Air chase', ['up'], 'After a launcher that lands.'], ['Break out', ['T'], 'While you block, for one bar.'],
]
