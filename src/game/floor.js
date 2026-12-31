// The practice world: everybody trains on one floor and sees the others. Each browser counts only its own training. What the others do comes as their held buttons,
// and a silent match of their own (Shadow) turns those into movement again, so a combo looks here as it does there.
import { Match, DT } from '../sim/match.js'
import { CINEMA_RECORDED } from '../sim/moves.js'

const PACK = 6, CALM = 2, DELAY = 9, LONG = 45, LOST = 1.1, HIGH = 3.9, AWAY = 6, STILL = .25, NEWS = 2.6          // steps in one message, seconds between two while nothing happens, steps that are held back against an uneven line, when it hurries, metres at which a place is simply taken over, how high the walkway is, seconds of silence until somebody counts as away, until an unfinished move goes on without word, how long one line of news stands
const mute = { send() {} }, plain = (f) => f.state === 'idle' && !f.vx

export class Shadow {
  constructor(kit, [x, d] = [-1.25, 1.25], partner = 'mako') {
    this.m = new Match(kit, partner, mute, { training: true, rounds: 1e9, finishers: false, scenes: CINEMA_RECORDED }); this.m.start(1); this.m.full = true; this.m.fight()
    this.kit = kit; this.f = this.m.f[0]; this.foe = this.m.f[1]; this.line = []; this.wait = true; this.held = this.quiet = 0; this.left = 0; this.a = 1; this.df = 0; this.falls = false; this.gone = false; this.stand(x, d)
  }
  stand(x, d) { const { f, foe } = this; f.x = f.prevX = x; foe.x = foe.prevX = d; if (plain(f)) f.face = d < x ? -1 : 1 }
  // a second one in the same place: the body can leap away with it while the player goes on training
  ghost() { const s = new Shadow(this.kit, [this.f.x, this.foe.x]); s.f.y = s.f.prevY = this.f.y; s.f.face = this.f.face; return s }
  // down from the walkway, or from where a leap has got to
  drop(y = HIGH) { this.f.go('jump', { y, prevY: y, vx: 0, vy: 0, vy0: 0, top: HIGH, jumpX: 0 }); this.falls = true }
  // and up again. Nobody listens to buttons any more
  leap() { this.line.length = 0; this.falls = true; this.up = true; this.f.go('jump', { y: Math.max(this.f.y, .01), vx: 0, vy: Math.sqrt(2.3 * this.f.d.gravity * HIGH), jumpX: 0 }); this.f.vy0 = this.f.vy }
  // one message: where both stood, then runs of buttons and steps
  hear({ x, d, k }) { if (this.up) return; let first = true; for (let i = 0; i < k.length; i += 2) for (let n = Math.min(k[i + 1], LONG); n > 0 && this.line.length <= 300; n--) { this.line.push(first ? [k[i], x, d] : [k[i]]); first = false } if (this.line.length > 300) this.line.splice(0, this.line.length - 60) }
  one([keys, x, d]) {
    const { m, f, foe } = this
    // both browsers count the same, so there is hardly ever anything to correct. Where there is, it goes in small parts
    if (x !== undefined) { const off = x - f.x; if (Math.abs(off) > LOST) { f.x = x } else f.x += off * .3; if (foe.state !== 'cinema') foe.x = d }
    m.step(keys, 0)
  }
  step(real) {
    this.left += real; let n = Math.floor(this.left / DT + 1e-6); this.left -= n * DT; this.df = 0
    if (this.falls) { for (; n > 0; n--) { this.m.step(0, 0); this.df++ } this.a = this.left / DT; if (this.up) this.gone = this.f.y > HIGH - .3 || (this.f.vy <= 0 && this.f.y > 0); else if (this.f.state !== 'jump') this.falls = false; return }
    const { line } = this
    if (this.wait && line.length && (line.length >= DELAY || (this.held += real) > .3)) { this.wait = false; this.held = 0 }
    if (line.length > LONG) n++
    this.a = this.left / DT
    for (; n > 0; n--) {
      if (!this.wait && line.length) { this.one(line.shift()); this.quiet = 0 }
      else {          // no word: who stands goes on standing, who was in the middle of something waits a moment for the rest of it
        if (!this.wait) { this.wait = true; this.held = 0 }
        if (!plain(this.f) && (this.quiet += DT) < STILL) { this.a = 1; return }
        this.m.step(0, 0)
      }
      this.df++
    }
  }
}

// what I do, packed for the others. send({ t: 'do', ... })
export function createRecorder(send) {
  let x = 0, d = 0, k = [], n = 0, quiet = 0, calm = false
  const round = (v) => Math.round(v * 1000) / 1000
  function out() { if (!n) return; send({ t: 'do', x: round(x), d: round(d), k }); k = []; n = 0; quiet = 0 }
  return {
    // before every step of my own match
    step(keys, m) {
      const f = m.f[0], still = !keys && plain(f)
      if (still && calm && !n) { x = f.x; d = m.f[1].x; return }
      if (!n) { x = f.x; d = m.f[1].x }
      const l = k.length; if (l && k[l - 2] === keys) k[l - 1]++; else k.push(keys, 1)
      if (++n >= PACK) { calm = k.length === 2 && still; out() }
    },
    // a picture without a message still tells the others now and then that somebody is here. In a pause the steps that were already packed go out with it
    idle(real, m) { if ((quiet += real) < CALM) return; if (!n) { x = m.f[0].x; d = m.f[1].x; k = [0, 1]; n = 1 } out() },
    reset() { k = []; n = 0; quiet = CALM; calm = false },
  }
}

/* Who is here, who asks whom. net: ask(id), unask(), yes(id), no(id), say(message). show(state): for the interface, only when something changed.
   shift: so many metres to the side somebody is drawn here (src/view/guests.js). ring(): somebody challenges me. partner(kit): who stands across from them in their training, as in every training */
export function createFloor({ net, ring, partner }) {
  const guests = new Map(), record = createRecorder((message) => net.say(message)); let asked = null, near = null, news = '', fresh = 0
  const add = (p) => { if (p && typeof p.id === 'string' && !guests.has(p.id)) guests.set(p.id, { id: p.id, name: p.name, handle: p.x, kit: p.fighter, shadow: new Shadow(p.fighter, p.at, partner(p.fighter)), silent: 0, asks: 0, shift: 0 }) }
  const note = (text) => { news = text; fresh = NEWS }
  const asking = () => { let first = null; for (const g of guests.values()) if (g.asks > 0 && (!first || g.asks < first.asks)) first = g; return first }
  return {
    guests, get asked() { return asked && guests.get(asked) }, get near() { return near && guests.get(near) }, get asking() { return asking() },
    enter({ players }) { this.clear(); players.forEach(add); record.reset() },
    clear() { guests.clear(); asked = near = null; news = '' },
    again() { record.reset() },
    came(p) { add(p); if (guests.has(p?.id)) note(`${p.name} is here`) },
    gone(id) { const g = guests.get(id); if (!g) return; guests.delete(id); if (asked === id) { asked = null; note(`${g.name} left`) } if (near === id) near = null },
    did(d) { const g = guests.get(d.id); if (g) { g.silent = 0; g.shadow.hear(d) } },
    askedBy(id, ms) { const g = guests.get(id); if (!g) return; g.asks = ms / 1000; ring(g) },
    unasked(id) { const g = guests.get(id); if (g) g.asks = 0 },
    refused(id, late) { const g = guests.get(id); if (asked !== id) return; asked = null; if (g) note(late ? `${g.name} did not answer` : `${g.name} said not now`) },
    // the one button: an answer when somebody asks, otherwise a challenge to whoever is nearest or was tapped
    meet(id) {
      const by = id ? guests.get(id) : asking(); if (by?.asks > 0) { net.yes(by.id); return 'yes' }
      const to = id ? by : near && guests.get(near); if (!to || asked === to.id) return null
      asked = to.id; net.ask(to.id); return 'ask'
    },
    // not now, or my own challenge taken back
    refuse() { const by = asking(); if (by) { by.asks = 0; net.no(by.id); return true } if (asked) { asked = null; net.unask(); return true } return false },
    step: (keys, m) => record.step(keys, m),
    // for the interface. off: a line instead of the others while there is no connection
    look(off = '') {
      const by = asking(), to = asked && guests.get(asked), n = guests.size + 1, one = by || to || (near && guests.get(near))
      return {
        head: fresh > 0 && news ? news : off || n < 2 ? 'Practice world' : `${n} fighters here`,
        what: off ? 'off' : by ? 'asked' : to ? 'wait' : one ? 'near' : 'alone', id: one?.id || '', name: one?.name || '', text: off,
        tags: [...guests.values()].map((g) => ({ id: g.id, name: g.name, near: g.id === one?.id, away: g.away, hot: g.asks > 0 || g.id === asked, x: g.shadow.f.x + g.shift })),
      }
    },
    // still: my own picture stands (pause), the others wait with it
    update(real, m, still = false) {
      record.idle(real, m); fresh -= real; let best = 1e9; const mine = m.f[0].x, had = near
      near = null
      for (const g of guests.values()) {
        g.silent += real; if (g.asks > 0) g.asks = Math.max(0, g.asks - real); if (!still) g.shadow.step(real); g.away = g.silent > AWAY
        const far = Math.abs(g.shadow.f.x + g.shift - mine) + (g.away ? 20 : 0) - (g.id === had ? .35 : 0); if (far < best) { best = far; near = g.id }          // the one who was nearest stays so for a moment, so the name does not flicker between two
      }
    },
  }
}
