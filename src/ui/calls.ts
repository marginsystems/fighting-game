// @ts-nocheck
import { move, after, later } from './spring.ts'
import { el } from './dom.ts'
import { fonts } from './fonts.ts'
import { FIGHTERS } from '../sim/moves.ts'

const SMALL = {
  counter: 'Counter',
  punish: 'Punish',
  parry: 'Parry',
  armor: 'Armour',
  armour: 'Armour',
  tech: 'Broken',
  reversal: 'Reversal',
  wall: 'Railing',
  first: 'First blood',
}
const BIG = {
  round: { how: 'pour', size: 0.17, hold: 0.62, gap: 0.02 },
  final: { text: 'FINAL ROUND', how: 'pour', size: 0.17, hold: 0.72, gap: 0.02 },
  fight: { text: 'FIGHT', how: 'slam', size: 0.25, hold: 0.46, sparks: 80 },
  ko: {
    text: 'KNOCKOUT',
    how: 'slam',
    size: 0.18,
    wide: 0.5,
    high: 0.2,
    wait: 0.88,
    hold: 1.0,
    sparks: 120,
    power: 1.0,
    slow: true,
  },
  double: {
    text: 'BOTH DOWN',
    how: 'slam',
    size: 0.18,
    wide: 0.5,
    high: 0.2,
    wait: 0.88,
    hold: 1.1,
    sparks: 120,
    slow: true,
  },
  time: { text: 'TIME', how: 'slam', size: 0.22, hold: 1.0, sparks: 40 },
  firsthit: { text: 'FIRST HIT', how: 'slam', size: 0.2, hold: 1.0, sparks: 60 },
  extra: { text: 'TEN MORE SECONDS', how: 'pour', size: 0.13, hold: 0.8, gap: 0.02 },
  untouched: { text: 'UNTOUCHED', how: 'pour', size: 0.18, hold: 1.1, sparks: 60, gap: 0.02 },
  finish: { text: 'LAST RITES', how: 'burn', size: 0.23, wide: 0.64, small: -0.17, hold: 0.82, sparks: 60, slow: true },
  win: { how: 'pour', size: 0.18, hold: 1.5, gap: 0.02 },
}
const SAME = {
  knockout: 'ko',
  'k.o.': 'ko',
  doubleko: 'double',
  draw: 'double',
  bothdown: 'double',
  timeup: 'time',
  timeover: 'time',
  perfect: 'untouched',
  finisher: 'finish',
  lastrites: 'finish',
  finalround: 'final',
  go: 'fight',
  wins: 'win',
}

const own = (table, key) => (Object.hasOwn(table, key) ? table[key] : undefined)

export function createCalls({ hud, foundry, roster = Object.keys(FIGHTERS) }) {
  const band = el('i.band'),
    said = el('div.said', { role: 'status', 'aria-live': 'polite' }),
    box = el('div.calls', band, said),
    m = { band: move(band, { o: 0, sy: 0.7 }) }
  let live = [],
    W = 1280,
    H = 720,
    set = false,
    turn = 0
  fonts().then(() => {
    set = true
  })
  const form = (o) => ({
    text: o.text,
    px: Math.min(H * o.size, 330) / 0.8,
    weight: o.weight || 850,
    gap: o.gap || 0,
    wide: W * (W < H ? 0.9 : o.wide || 0.74),
  })
  const leave = (s, quick) => {
    if (s.left) return
    s.left = true
    live = live.filter((o) => o !== s)
    s.spark(26, 0.5)
    s.v.set({ light: 1.2 }).to({ slide: H * 0.085, open: H * 0.012 }, { f: quick ? 2.8 : 2.1, z: 1 })
    s.v.to({ light: 0 }, { f: 3, z: 1 })
    s.v.to({ fade: 0 }, { f: quick ? 3 : 2.4, z: 1 }, 0.05)
    if (!live.length) m.band.to({ o: 0, sy: 0.5 }, { f: 2.4, z: 1 })
    later(quick ? 0.42 : 0.55, s.free)
  }
  const big = (o) => {
    said.textContent = o.text
    return new Promise((done) =>
      foundry ? (set ? strike(o, done) : fonts().then(() => strike(o, done))) : later(o.hold, done),
    )
  }
  function strike(o, done) {
    for (const s of [...live]) leave(s, true)
    const slam = o.how === 'slam',
      burn = o.how === 'burn',
      up = H * ((H < 300 && W > H && o.small) || (o.high || 0) * (W < H ? 0.8 : 1)),
      s = foundry.put({ ...form(o), y: H * 0.07 + up }, { heat: 1.35 }),
      v = s.v
    m.band.set({ y: -up })
    s.kind = o.kind
    live.push(s)
    const burst = (at) => o.sparks && later(at, () => s.spark(o.sparks, o.power || 1))
    if (slam) {
      v.set({ scale: 1.7, fade: 0, heat: 1.5 })
      v.to({ scale: 1 }, { f: 5.2, z: 0.84 })
      v.to({ fade: 1 }, { f: 9, z: 1 })
      burst(0.11)
    } else if (burn) {
      v.set({ fade: 0, heat: 1.4, scale: 1.12 })
      v.to({ fade: 1 }, { f: 3.6, z: 1 })
      v.to({ scale: 1 }, { f: 0.55, z: 1 })
      v.to({ crust: 1 }, { f: 0.8, z: 1 }, 0.16)
      burst(0.1)
    } else {
      v.set({ pour: 0 })
      v.to({ pour: 1 }, { f: 1.25, z: 1 })
      burst(0.06)
    }
    v.to({ heat: burn ? 0.92 : 0 }, { f: o.slow ? 0.46 : slam ? 0.74 : 0.9, z: 1 }, slam ? 0.1 : burn ? 0.2 : 0.24)
    v.to({ sweep: 1.8 }, { f: 0.62, z: 1 }, burn ? 0.5 : 0.3)
    m.band.to({ o: 1, sy: 1 }, { f: 3.4, z: 1 })
    later(o.hold + (slam ? 0.12 : 0.3), () => {
      leave(s)
      done(true)
    })
  }
  return {
    box,
    size(w, h) {
      W = w
      H = h
    },
    words() {
      const w = (kind, text = BIG[kind].text) => form({ ...BIG[kind], text })
      return [
        w('round', 'ROUND 1'),
        w('round', 'ROUND 2'),
        ...['final', 'fight', 'ko', 'double', 'time', 'extra', 'firsthit', 'untouched', 'finish'].map((k) => w(k)),
        ...roster.map((id) => w('win', `${FIGHTERS[id].name} WINS`.toUpperCase())),
      ]
    },
    clear(kind) {
      turn++
      for (const s of [...live]) if (!kind || s.kind === kind) leave(s, true)
    },
    call(name, data = {}) {
      if (data === null || typeof data !== 'object') data = data == null ? {} : { n: data, side: data }
      const key = String(name)
          .toLowerCase()
          .replace(/[\s_-]+/g, ''),
        round = /^round(\d*)$/.exec(key),
        small = own(SMALL, key)
      if (small) {
        hud.tag(data.side ?? 0, data.text || small)
        return after(0.3)
      }
      if (round) return big({ ...BIG.round, text: 'ROUND ' + (round[1] || data.n || 1), ...data })
      const kind = own(BIG, key) ? key : own(SAME, key)
      if (kind === 'win')
        return big({ ...BIG.win, text: `${data.name || data.who || ''} WINS`.trim().toUpperCase(), ...data })
      const o = kind && { ...BIG[kind], ...data, kind }
      if (o?.wait && foundry) {
        const mine = ++turn
        return new Promise((go) => later(o.wait, () => (mine === turn ? big(o).then(go) : go(true))))
      }
      return big(o || { how: 'pour', size: 0.18, hold: 0.9, gap: 0.02, text: String(name).toUpperCase(), ...data })
    },
  }
}
