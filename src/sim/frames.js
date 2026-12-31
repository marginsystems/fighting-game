// Reads the frame data out of the rules themselves: it lets one fighter do the move to another one and counts the steps.
// Used by the training screen, the move list and the computer opponent, so all three always tell the truth.
import { Match, IN } from './match.js'
import { FIGHTERS, STYLE, FINISHERS } from './moves.js'

// the buttons for a move, for a fighter who looks along `face`
export function keysOf(id, face = 1) {
  const fwd = face > 0 ? IN.R : IN.L, name = id.replace('+', ''), hot = id.endsWith('+')
  if (name === 'T' || name === 'G') return IN[name]
  if (name === 'fG') return fwd | IN.G
  const b = name.at(-1), dir = name.length < 2 ? 0 : name[0] === 'd' ? IN.D : name[0] === 'f' ? fwd : name[0] === 'b' ? (face > 0 ? IN.L : IN.R) : 0
  return dir | (hot ? IN.T : IN[b])
}

const none = { send() {} }, cache = new Map()
// runs one move against a standing or blocking opponent. gap: metres between the two   block: from which step on the other one holds the guard. Not from the start, or a slow blow would meet nobody, because holding back also walks back
function trial(who, foe, id, { block = 0, gap, rules }) {
  const m = new Match(who, foe, none, { training: true, ...rules }), [p, q] = m.f, d = p.d.moves[id]; m.start(1); m.fight()
  p.x = p.prevX = -gap / 2; q.x = q.prevX = gap / 2; p.meter = 3
  const low = [...d.hits, ...d.shots].some((h) => h.level === 'low'), hold = () => (q.face > 0 ? IN.L : IN.R) | (low ? IN.D : 0)          // away from the blow, also from one that comes out behind the back
  if (d.air) { p.y = p.prevY = p.top = .9; p.go('jump'); p.vy = 0 }          // from the top of a jump
  m.begin(p, id); q.backAt = -99
  let own = 0, pf = 0, qf = 0, first = 0, hits = 0, down = false, damage = 0, hp = q.hp          // the training partner heals, so losses are added up as they come
  for (let t = 1; t < 500; t++) {
    const was = q.count, frozen = m.stop > 0 || m.cinema; m.step(0, block && t >= block ? hold() : 0); q.backAt = -99; damage += Math.max(0, hp - q.hp); hp = q.hp
    if (frozen) continue
    own++; if (q.count !== was && ['hit', 'guard', 'float', 'held', 'wall'].includes(q.state)) { hits++; if (!first) first = own }
    if (q.state === 'down' || q.state === 'held') down = true
    // the last step on which each of them got free
    if (!p.free) pf = 0; else if (!pf) pf = own
    if (!q.free) qf = 0; else if (!qf) qf = own
    if (pf && qf && own > Math.max(pf, qf) + 2 && !m.shots.length && !m.drops.length) break
  }
  return { first, adv: first && pf && qf ? qf - pf : null, damage, hits, down }
}

// the table the game plays with right now. The move list asks without a match, and it has to show what counts in this game
let table = {}
export const playWith = (rules) => { table = rules }
// whose numbers a fighter plays with in a table: their own, or those of their style where the table has none
const kitIn = (fighters, id) => (fighters[id] ? id : STYLE[id])

/* what a player wants to know about a move
   start: steps until it can hit   active: steps it stays dangerous   total: until free again   hit, block: steps of advantage (null: knocked down or not blockable) */
export function frameData(kit, id, { fighters = FIGHTERS, meets = false, f: pair } = table) {          // the last one: a match or its options
  const who = kitIn(fighters, kit), foe = pair?.find((f) => f.kit !== who)?.kit ?? (STYLE[who] === 'mako' ? 'sable' : 'mako')
  const key = who + foe + id + (fighters === FIGHTERS ? '' : '~') + (meets ? '=' : ''); if (cache.has(key)) return cache.get(key)
  const rules = { fighters, meets }, d = fighters[who].moves[id], blows = d.hits, gap = d.shots.length && !blows.length ? 1.6 : d.grab ? .9 : d.air ? .75 : 1.0
  let steps = 0, f = 0, start = 0, active = 0, total = 0
  const pace = (x) => { for (const [a, b, v] of d.pace || []) if (x >= a && x <= b) return v; return 1 }
  while (f < d.total && steps < 200) { f += steps ? pace(f) : 1; steps++; const on = (d.evade && d.duck.some(([a, b]) => f >= a && f <= b)) || blows.some((h) => f >= h.from && f <= h.to) || (d.grab && f >= d.at[0] && f <= d.at[1]) || (!blows.length && d.shots.some((s) => f >= s.at && f < s.at + 1)) || (d.statue && f >= d.statue.at && f < d.statue.at + 1) || d.drops?.some((s) => f >= s.at && f < s.at + 1); if (on) { if (!start) start = steps; active++ } total = steps }
  const hit = trial(who, foe, id, { gap, rules }), blocked = d.grab ? null : trial(who, foe, id, { gap, rules, block: Math.max(1, hit.first - 4) }), late = d.air && !d.special          // in the air it depends on the height
  const out = { id, name: d.name || null, clip: d.clip, start, active: d.dive || d.quake ? null : active, total: d.air ? null : total, hit: hit.down || late ? null : hit.adv, block: blocked && !late ? blocked.adv : null, damage: hit.damage, hits: hit.hits, down: hit.down, level: d.grab ? 'grab' : [...d.hits, ...d.shots, ...(d.drops || [])][0]?.level || 'mid', cost: d.cost || 0, armor: !!d.armor, invulnerable: !!d.invulnerable }
  cache.set(key, out); return out
}

const TITLE = { A: 'Quick blow', AA: 'Second quick blow', B: 'Strong blow', C: 'Heavy blow', dA: 'Low quick blow', dB: 'Sweep', dC: 'Launcher', jA: 'Quick blow in the air', jB: 'Strong blow in the air', jC: 'Heavy blow in the air', G: 'Throw' }
const ORDER = ['A', 'AA', 'B', 'C', 'fC', 'dA', 'dB', 'dC', 'jA', 'jB', 'jC', 'G', 'fG', 'S', 'fS', 'bS', 'bSS', 'dS', 'jS', 'S+', 'fS+', 'bS+', 'dS+', 'jS+', 'T']
// the move list of a fighter: what to press and what it does. keys: words the interface turns into signs
export function moveList(kit) {
  const who = kitIn(table.fighters ?? FIGHTERS, kit)
  const words = (id) => { const n = id.replace('+', ''), b = id.endsWith('+') ? 'T' : n.at(-1); return [...(n[0] === 'd' ? ['down'] : n[0] === 'f' ? ['fwd'] : n[0] === 'b' ? ['back'] : n[0] === 'j' ? ['air'] : n === 'AA' ? ['A'] : []), b] }, kept = (id) => (Object.values(FIGHTERS[who].moves).some((m) => m.keep?.[1] === id) ? ['hold'] : [])
  const moves = ORDER.filter((id) => FIGHTERS[who].moves[id]).map((id) => { const d = FIGHTERS[who].moves[id]; return { id, title: d.name || TITLE[id], hot: d.hot, special: !!(d.special || d.super), keys: [...words(id).slice(0, -1), ...kept(id), ...words(id).slice(-1)], ...frameData(who, id) } })
  return { who, name: FIGHTERS[who].name, moves, finishers: FINISHERS[STYLE[who]], strings: STRINGS[who] }
}
// combos worth learning, from easy to hard. ^ : jump after them. Every one is played by test/first.test.js, press by press
export const STRINGS = {
  ranger: [['A', 'B', 'dB'], ['A', 'B', 'C'], ['A', 'AA', 'B', 'C'], ['A', 'B', 'S'], ['A', 'B', 'C', 'bS']],
  sable: [['dA', 'dB'], ['A', 'B', 'C', 'fS'], ['dC', '^', 'jA', 'jB', 'jC'], ['A', 'B', 'C', 'fS', 'dS+'], ['A', 'B', 'dC', '^', 'jA', 'jC', 'jS']],
  mako: [['dA', 'dB'], ['A', 'B', 'C', 'fS'], ['dC', '^', 'jC'], ['dC', 'A', 'B', 'C', 'fS'], ['S+', 'A', 'B', 'C', 'fS']],
  vesper: [['dA', 'dB'], ['A', 'B', 'C', 'fS'], ['dC', '^', 'jA', 'jB', 'jC'], ['A', 'B', 'S'], ['A', 'B', 'dC', '^', 'jA', 'jC', 'jS']],
  flint: [['dA', 'dB'], ['A', 'B', 'C', 'fS'], ['dC', '^', 'jC'], ['A', 'B', 'S'], ['S', 'A', 'B', 'C']],
  wren: [['dA', 'dB'], ['A', 'AA', 'B', 'S'], ['dC', '^', 'jA', 'jB', 'jC'], ['A', 'B', 'C', 'fS'], ['A', 'AA', 'dC', '^', 'jA', 'jC', 'jS']],
  bram: [['dA', 'dB'], ['A', 'AA', 'B', 'S'], ['dC', '^', 'jC'], ['dS', 'B', 'S'], ['A', 'AA', 'dC', '^', 'jA', 'jS']],
}
