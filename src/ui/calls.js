// The big announcements: round, fight, knockout, time, the finisher call. Type, light and motion, gone again quickly.
//   call('round', { n }) or call('round1'), 'final', 'fight', 'ko', 'double', 'time', 'extra', 'firsthit', 'untouched' (or 'perfect'), 'finish', 'win' { name }
//   the words after the last blow come a moment later and stand high, above the bodies: the blow and the fall belong to the picture
//   small ones at the side of a fighter: 'counter', 'parry', 'punish', 'armour', 'tech', 'reversal', 'wall' with { side }
// Any other text is shown in capitals. The promise is kept when the word begins to leave.
import { move, after, later } from './spring.js'
import { el } from './dom.js'
import { fonts } from './fonts.js'
import { FIGHTERS } from '../sim/moves.js'

const SMALL = { counter: 'Counter', punish: 'Punish', parry: 'Parry', armor: 'Armour', armour: 'Armour', tech: 'Broken', reversal: 'Reversal', wall: 'Railing', first: 'First blood' }
// how: pour = molten steel runs into the letters, slam = it lands. size: share of the picture height
const BIG = {
  round: { how: 'pour', size: .17, hold: .62, gap: .02 }, final: { text: 'FINAL ROUND', how: 'pour', size: .17, hold: .72, gap: .02 }, fight: { text: 'FIGHT', how: 'slam', size: .25, hold: .46, sparks: 80 },
  ko: { text: 'KNOCKOUT', how: 'slam', size: .18, wide: .5, high: .20, wait: .88, hold: 1.0, sparks: 120, power: 1.0, slow: true }, double: { text: 'BOTH DOWN', how: 'slam', size: .18, wide: .5, high: .20, wait: .88, hold: 1.1, sparks: 120, slow: true }, time: { text: 'TIME', how: 'slam', size: .22, hold: 1.0, sparks: 40 }, firsthit: { text: 'FIRST HIT', how: 'slam', size: .2, hold: 1.0, sparks: 60 }, extra: { text: 'TEN MORE SECONDS', how: 'pour', size: .13, hold: .8, gap: .02 },
  untouched: { text: 'UNTOUCHED', how: 'pour', size: .18, hold: 1.1, sparks: 60, gap: .02 }, finish: { text: 'LAST RITES', how: 'burn', size: .23, wide: .64, small: -.17, hold: .82, sparks: 60, slow: true }, win: { how: 'pour', size: .18, hold: 1.5, gap: .02 },
}
const SAME = { knockout: 'ko', 'k.o.': 'ko', doubleko: 'double', draw: 'double', bothdown: 'double', timeup: 'time', timeover: 'time', perfect: 'untouched', finisher: 'finish', lastrites: 'finish', finalround: 'final', go: 'fight', wins: 'win' }

// only names that stand in the table, never what every object has by itself
const own = (table, key) => (Object.hasOwn(table, key) ? table[key] : undefined)

export function createCalls({ hud, foundry, roster = Object.keys(FIGHTERS) }) {
  const band = el('i.band'), said = el('div.said', { role: 'status', 'aria-live': 'polite' }), box = el('div.calls', band, said), m = { band: move(band, { o: 0, sy: .7 }) }
  let live = [], W = 1280, H = 720, set = false, turn = 0; fonts().then(() => { set = true })
  // high: how far above its place, small: the same in the smallest frame, where the choice of the finisher needs the top
  const form = (o) => ({ text: o.text, px: Math.min(H * o.size, 330) / .8, weight: o.weight || 850, gap: o.gap || 0, wide: W * (W < H ? .90 : o.wide || .74) })
  // cut in two, the halves slide apart
  const leave = (s, quick) => {
    if (s.left) return; s.left = true; live = live.filter((o) => o !== s); s.spark(26, .5); s.v.set({ light: 1.2 }).to({ slide: H * .085, open: H * .012 }, { f: quick ? 2.8 : 2.1, z: 1 }); s.v.to({ light: 0 }, { f: 3, z: 1 }); s.v.to({ fade: 0 }, { f: quick ? 3 : 2.4, z: 1 }, .05)
    if (!live.length) m.band.to({ o: 0, sy: .5 }, { f: 2.4, z: 1 }); later(quick ? .42 : .55, s.free)
  }
  const big = (o) => { said.textContent = o.text; return new Promise((done) => (foundry ? (set ? strike(o, done) : fonts().then(() => strike(o, done))) : later(o.hold, done))) }
  function strike(o, done) {
    for (const s of [...live]) leave(s, true)
    const slam = o.how === 'slam', burn = o.how === 'burn', up = H * ((H < 300 && W > H && o.small) || (o.high || 0) * (W < H ? .8 : 1)), s = foundry.put({ ...form(o), y: H * .07 + up }, { heat: 1.35 }), v = s.v; m.band.set({ y: -up })
    s.kind = o.kind; live.push(s); const burst = (at) => o.sparks && later(at, () => s.spark(o.sparks, o.power || 1))
    if (slam) { v.set({ scale: 1.7, fade: 0, heat: 1.5 }); v.to({ scale: 1 }, { f: 5.2, z: .84 }); v.to({ fade: 1 }, { f: 9, z: 1 }); burst(.11) } else if (burn) { v.set({ fade: 0, heat: 1.4, scale: 1.12 }); v.to({ fade: 1 }, { f: 3.6, z: 1 }); v.to({ scale: 1 }, { f: .55, z: 1 }); v.to({ crust: 1 }, { f: .8, z: 1 }, .16); burst(.10) } else { v.set({ pour: 0 }); v.to({ pour: 1 }, { f: 1.25, z: 1 }); burst(.06) }
    v.to({ heat: burn ? .92 : 0 }, { f: o.slow ? .46 : slam ? .74 : .9, z: 1 }, slam ? .10 : burn ? .2 : .24); v.to({ sweep: 1.8 }, { f: .62, z: 1 }, burn ? .5 : .3)
    m.band.to({ o: 1, sy: 1 }, { f: 3.4, z: 1 })
    later(o.hold + (slam ? .12 : .30), () => { leave(s); done(true) })
  }
  return {
    box, size(w, h) { W = w; H = h },
    // every word of a fight as it will be cast at this size
    words() { const w = (kind, text = BIG[kind].text) => form({ ...BIG[kind], text }); return [w('round', 'ROUND 1'), w('round', 'ROUND 2'), ...['final', 'fight', 'ko', 'double', 'time', 'extra', 'firsthit', 'untouched', 'finish'].map((k) => w(k)), ...roster.map((id) => w('win', `${FIGHTERS[id].name} WINS`.toUpperCase()))] },
    // clear() takes every word away, clear('finish') only that one
    clear(kind) { turn++; for (const s of [...live]) if (!kind || s.kind === kind) leave(s, true) },
    call(name, data = {}) {
      if (data === null || typeof data !== 'object') data = data == null ? {} : { n: data, side: data }
      const key = String(name).toLowerCase().replace(/[\s_-]+/g, ''), round = /^round(\d*)$/.exec(key), small = own(SMALL, key)
      if (small) { hud.tag(data.side ?? 0, data.text || small); return after(.3) }
      if (round) return big({ ...BIG.round, text: 'ROUND ' + (round[1] || data.n || 1), ...data })
      const kind = own(BIG, key) ? key : own(SAME, key); if (kind === 'win') return big({ ...BIG.win, text: `${data.name || data.who || ''} WINS`.trim().toUpperCase(), ...data })
      const o = kind && { ...BIG[kind], ...data, kind }; if (o?.wait && foundry) { const mine = ++turn; return new Promise((go) => later(o.wait, () => (mine === turn ? big(o).then(go) : go(true)))) }
      return big(o || { how: 'pour', size: .18, hold: .9, gap: .02, text: String(name).toUpperCase(), ...data })
    },
  }
}
