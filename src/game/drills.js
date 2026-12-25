// A training route advances on confirmed moves. A multi-hit special fills one step,
// the jump in an air route counts only once the launcher has actually connected.
import { STRINGS } from '../sim/frames.js'

export const DRILLS = { ground: 1, sweep: 0, air: 2 }

export function createDrill(events, show) {
  let route, index, who, face, device, at, note, wait, last
  function paint() { show(route ? { who, face, device, index, at, note } : null) }
  function set(n, text = '') {
    at = n; note = text; wait = text ? 1.2 : 0
    paint()
  }
  function lose(reason) {
    if (route && at && at < route.length) set(0, reason)
  }
  events.on('combo', (e) => { if (e.side === 0 && !e.hits) lose('Dropped') })
  events.on('block', (e) => { if (e.by === 0) lose('Blocked') })
  events.on('jump', (e) => { if (e.side === 0 && route?.[at] === '^') set(at + 1) })
  events.on('hit', (e) => {
    if (!route) return
    if (e.by !== 0) return lose('Interrupted')
    if (e.armor || e.scene || e.opener) return lose('Reset')
    if (e.combo === 1) last = null
    if (last === e.move) return
    last = e.move
    if (e.move === route[0]) return set(1)
    if (e.combo === 1 || e.move !== route[at]) return lose('Reset')
    set(at + 1, at + 1 === route.length ? 'Complete' : '')
  })
  return {
    start(fighter, drill, using) {
      index = DRILLS[drill]; who = fighter.who; face = fighter.face; device = using
      route = STRINGS[who]?.[index]; last = null
      set(0)
    },
    update(real, fighter, using) {
      if (!route) return
      const changed = face !== fighter.face || device !== using
      face = fighter.face; device = using
      if (wait > 0 && (wait -= real) <= 0) set(0)
      else if (changed) paint()
    },
  }
}
