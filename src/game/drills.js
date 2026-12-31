// A training route advances on confirmed moves. A multi-hit special fills one step,
// the jump in an air route counts only once the launcher has actually connected.
// 'all' leads through every combo of the fighter, from easy to hard: one that is done brings the next. Whoever comes back goes on where they were.
import { STRINGS } from '../sim/frames.js'
import { FIGHTERS } from '../sim/moves.js'

export const DRILLS = { ground: 1, sweep: 0, air: 2 }

// a hit names the clip, not the move: a hot one goes by its plain name, and what flies says where it came from
const name = (e) => (e.move === 'shot' ? e.source ?? 'S' : e.move)
const fits = (who, id, e) => !!id && id !== '^' && name(e) === FIGHTERS[who].moves[id].clip && (!id.endsWith('+') || !!e.hot)

export function createDrill(events, show) {
  let route, index, who, face, device, at, note, wait, last, all = false, way = { who: null, n: 0 }
  const won = () => !!route && at === route.length
  function paint() { show(route ? { who, face, device, index, at, note, won: won(), of: all ? STRINGS[who].length : 0 } : null) }
  function set(n, text = '') {
    at = n; note = text; wait = text ? 1.2 : 0
    paint()
  }
  function lose(reason) {
    if (route && at && at < route.length) set(0, reason)
  }
  const land = () => set(at + 1, at + 1 < route.length ? '' : all && index === STRINGS[who].length - 1 ? 'All done' : 'Complete')
  // the next one of all, after the last one the first again
  function next() { way.n = index = (index + 1) % STRINGS[who].length; route = STRINGS[who][index]; last = null }
  events.on('combo', (e) => { if (e.side === 0 && !e.hits) lose('Too slow') })
  events.on('block', (e) => { if (e.by === 0) lose('Blocked') })
  events.on('jump', (e) => { if (e.side === 0 && route?.[at] === '^') set(at + 1) })
  events.on('hit', (e) => {
    if (!route || (all && won())) return
    if (e.by !== 0) return lose('Interrupted')
    if (e.armor || e.scene || e.opener) return lose('Again')
    if (e.combo === 1) last = null
    if (last === name(e)) return
    last = name(e)
    if (at && e.combo > 1 && fits(who, route[at], e)) return land()
    if (fits(who, route[0], e)) return set(1)
    lose(e.combo === 1 ? 'Too slow' : 'Wrong blow')
  })
  return {
    start(fighter, drill, using) {
      who = fighter.kit; face = fighter.face; device = using; all = drill === 'all'
      if (all && way.who !== who) way = { who, n: 0 }
      index = all ? way.n : DRILLS[drill]; route = STRINGS[who]?.[index]; last = null
      set(0)
    },
    update(real, fighter, using) {
      if (!route) return
      const changed = face !== fighter.face || device !== using
      face = fighter.face; device = using
      if (wait > 0 && (wait -= real) <= 0) { if (all && won()) next(); set(0) }
      else if (changed) paint()
    },
  }
}
