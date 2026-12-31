// The first minutes: one short hint at a time with the keys drawn. It stays until it is done or closed, and each comes only once.
// What is needed right now goes before what is only next in line: who is being hit reads how to block, not how to walk.
import { BARS, IN } from '../sim/match.js'
import { plain } from '../ui/facts.js'

const { L, R, D } = IN
const skill = (f) => f.d?.moves.bS?.name          // the odd one of each fighter lies on back and special, and has its name in the table of the moves
// k: how a button is called here, f: the fighter of the player, back, fwd: the ways as they lie right now
const LESSONS = [
  { id: 'walk', text: (k) => `[${k('L')}] [${k('R')}] Walk` },
  { id: 'strike', text: (k) => `[${k('A')}] Strike` },
  { id: 'string', text: (k, f) => (f.kit === 'ranger' ? `[${k('A')}] [${k('B')}] [${k('C')}] Jab · cross · hook` : `[${k('A')}] [${k('A')}] [${k('A')}] Keep hitting`) },
  { id: 'special', text: (k) => `[${k('S')}] Special` },
  { id: 'skill', has: skill, text: (k, f, back) => `[${k(back)}] + [${k('S')}] ${plain(skill(f))}` },
  { id: 'block', text: (k, f, back) => `[${k(back)}] Hold back to block` },
  { id: 'throw', text: (k) => `[${k('G')}] Throw a blocker` },
  // these never come by themselves, only at their moment
  { id: 'low', late: true, text: (k, f, back) => `[${k('D')}] + [${k(back)}] Block low blows` },
  { id: 'tech', late: true, text: (k) => `[${k('G')}] Break free when grabbed` },
  { id: 'close', late: true, text: (k, f, back, fwd) => `[${k(fwd)}] Too far, step closer` },
  { id: 'super', late: true, has: (f) => f.d?.moves.T?.name, text: (k, f) => `[${k('T')}] Super: ${plain(f.d.moves.T.name)}` },
]
const lesson = (id) => LESSONS.find((l) => l.id === id)
const WAITS = 6, SOON = 3, ROOM = .45          // seconds a need waits for its turn, seconds in which two blows count as a beating, metres beyond the reach of a blow

// say(text): shows a hint, an empty text takes it away
export function createHints({ say, label, memory }) {
  let now = null, on = false, walked = 0, wait = 0, shown = '', match = null, time = 0, beaten = -9, stopped = [], wide = 0, blocks = 0, needs = new Map(); const { data, settings } = memory, known = (id) => data.taught.includes(id)
  const learn = (id) => { needs.delete(id); if (known(id)) return; data.taught.push(id); memory.save(); if (now?.id === id) { now = null; wait = .9 } }
  const show = (text) => { if (text !== shown) { shown = text; say(text) } }
  const need = (id) => { if (!known(id) && now?.id !== id) needs.set(id, time + WAITS) }
  const calm = () => { now = null; needs.clear(); beaten = -9; stopped = []; wide = 0 }
  // whether the blow that lands right now has to be blocked low. `def` is the one move this fighter is doing at this moment, and `level` of an event only says where it met the body. A shot flies on after its move, so it says nothing
  const low = (side, e) => { const d = e.move === 'shot' ? null : match?.f[side]?.def; return !!d && d.hits.some((h) => h.level === 'low') }
  return {
    // while a fight against the computer runs
    get on() { return on }, set on(v) { on = !!v && settings.hints; calm(); if (!on) show(''); else wait = 1.2 },
    get left() { return LESSONS.filter((l) => !known(l.id)).length },
    close() { if (now) learn(now.id) },
    // from the start again, from the settings or the pause screen
    again() { data.taught.length = 0; memory.save(); calm(); walked = blocks = 0; wait = .5 },
    // what happened. side 0 is the player
    hear(name, e) {
      if (!on || !match) return; const [me, foe] = match.f
      if (name === 'hit' && e.by === 0 && !e.armor) { stopped = []; wide = 0; learn('strike'); if (now?.id === 'close') learn('close'); if (e.combo >= 3) learn('string') }
      if (name === 'hit' && e.side === 0 && e.dmg && !e.armor) {
        if (low(1, e) && me.input & (me.face > 0 ? L : R) && !(me.input & D)) need('low'); if (time - beaten < SOON) need('block'); beaten = time
      }
      if (name === 'block' && e.side === 0) { blocks++; if (low(1, e)) learn('low'); if (now?.id === 'block' || blocks >= 4) learn('block') }
      if (name === 'block' && e.side === 1) { wide = 0; stopped = stopped.filter((t) => time - t < SOON); if (stopped.push(time) > 1) need('throw') }
      if (name === 'throw') e.side === 0 ? learn('throw') : need('tech')
      if (name === 'parry' && e.tech && e.side === 0) learn('tech')
      if (name === 'super' && e.side === 0) learn('super')
      if (name === 'swing' && e.side === 0) {
        if (/^bS/.test(me.id)) learn('skill'); else if (e.special) learn('special')
        else if (me.def?.hits.length && foe) { wide = Math.abs(foe.x - me.x) > me.def.hits[0].box[2] + ROOM ? wide + 1 : 0; if (wide > 2) need('close') }
      }
    },
    // away: a menu is open
    update(real, m, away = false) {
      match = m; if (!on) return; const f = m.f[0]; if (away) { show(''); return }
      if (m.phase !== 'fight') { if (now?.late) now = null; show(''); return }          // what waits for its moment waits for the next one after the round
      time += real; if (f.state === 'walk') { walked += real; if (walked > .35) learn('walk') } if (f.meter >= BARS) need('super')
      for (const [id, until] of needs) if (time > until) needs.delete(id)
      const urgent = !(now && now.urgent) && [...needs.keys()].map(lesson).find((l) => !l.has || l.has(f)); if (urgent) { needs.delete(urgent.id); now = { ...urgent, urgent: true }; wait = 0 }
      if (wait > 0) { wait -= real; show(''); return }
      now ||= LESSONS.find((l) => !l.late && !known(l.id) && (!l.has || l.has(f))) || null
      const [back, fwd] = f.face > 0 ? ['L', 'R'] : ['R', 'L']; show(now ? now.text(label, f, back, fwd) : '')
    },
  }
}
