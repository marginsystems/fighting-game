// The display during a fight: health with a trailing loss, meter, rounds won, time, names, combo count, short calls.
// Its sign for "this just changed" is heat: new things are white-hot and cool down to pale steel.
import { move, wheels, later, loop, SNAP, SOFT, HIT, COOL } from './spring.js'
import { el, clamp } from './dom.js'
import { cap, icon, FLAME } from './glyphs.js'
import { FIGHTERS } from '../sim/moves.js'

// what the rehearsal plays: time, then health, meter and rounds of both, and the count
const ACT = [[88, [1, 0, 0], [1, .4, 0]], [87, [.96, .3, 0], [.93, .7, 0], 2], [86, [.88, .9, 0], [.90, 1.2, 0], 3], [11, [.61, 1.6, 0], [.70, 1.9, 0], 7], [10, [.60, 2.4, 1], [.42, 2.6, 0], 12], [9, [.24, 3, 1], [.20, 3, 1]], [8, [.22, 3, 2], [.05, 3, 1], 5], [7, [0, 0, 2], [0, 1.5, 2], 24]]

const FAST = { f: 7, z: 1 }, DRAIN = { f: .95, z: 1 }, QUICKCOOL = { f: 1.6, z: 1 }

function createSide(i) {
  const loss = el('i.loss', el('i.white')), life = el('i.life', el('i.low'), el('i.white')), tip = el('i.tip'), ticks = el('i.ticks'), cells = [0, 1, 2].map(() => el('i.cell', el('i.fill', el('i.white')))), marks = [0, 1].map(() => el('i.mark', el('i.on')))
  const role = el('span.seat'), name = el('b.name'), button = el('span.trigger'), superName = el('span.technique'), ready = el('span.ready', button, superName), bar = el('div.bar', loss, life, tip, ticks), hold = el('div.hold', el('div.flip', bar)), meter = el('div.meter', cells), under = el('div.under', role, name, meter, ready), wins = el('div.wins', marks), box = el('section.side.' + (i ? 'p2' : 'p1'), { 'aria-hidden': 'true' }, hold, under, wins)
  const m = {
    box: move(box, { x: i ? 60 : -60, y: 0, o: 0 }), hold: move(hold, { x: 0, y: 0 }), loss: move(loss, { xp: 0 }), life: move(life, { xp: 0 }), lossHot: move(loss.firstChild, { o: 0 }), lifeHot: move(life.lastChild, { o: 0 }), low: move(life.firstChild, { o: 0 }), tip: move(tip, { x: 0, o: 0 }), ready: move(ready, { x: i ? 8 : -8, o: 0 }),
    cells: cells.map((c) => ({ fill: move(c.firstChild, { xp: -101 }), hot: move(c.firstChild.firstChild, { o: 0 }) })), marks: marks.map((k) => move(k.firstChild, { s: 1.6, o: 0 })),
  }
  let hp = 1, meterAt = 0, winsAt = 0, wait = 0, wide = 1, who = '', idle = null, full = false, key = ''
  // the loss stays for a moment, then drains
  const watch = () => { idle ||= loop((dt) => { if ((wait -= dt) > 0) return true; m.loss.to({ xp: (1 - hp) * 100 }, DRAIN); idle = null; return false }) }
  const place = (how) => m.tip.to({ x: (1 - hp) * wide }, how)
  return {
    box, m, size() { wide = bar.clientWidth || 1; m.tip.set({ x: (1 - hp) * wide }) },
    set(p) {
      if (p.who !== who || p.name !== name.textContent) { who = p.who; name.textContent = p.name; box.dataset.who = who; superName.textContent = FIGHTERS[who]?.moves.T?.name || 'READY' }
      if (role.textContent !== (p.role || '')) role.textContent = p.role || ''
      if ((p.key || '') !== key) {
        key = p.key || ''
        const sign = key === 'Fire' ? cap(FLAME) : /^[←→↑↓]$/.test(key) ? cap(key) : el('span.key', key)
        button.replaceChildren(...(key ? [sign] : []))
      }
      const h = clamp(p.hp), g = clamp(p.meter, 0, 3), w = p.wins | 0
      if (h !== hp) {
        const by = hp - h; hp = h; m.life.to({ xp: (1 - h) * 100 }, by > 0 ? FAST : SOFT); place(by > 0 ? FAST : SOFT)
        if (by > 0) {
          wait = .55; watch(); m.lossHot.set({ o: 1 }).to({ o: 0 }, QUICKCOOL); m.tip.set({ o: 1 }); m.tip.to({ o: 0 }, { f: 1.1, z: 1 })
          m.lifeHot.set({ o: Math.min(.9, .25 + by * 5) }).to({ o: 0 }, QUICKCOOL); m.hold.kick({ y: 40 + by * 900, x: (i ? 1 : -1) * by * 700 }, HIT)
        } else { wait = 0; idle?.(); idle = null; m.loss.to({ xp: (1 - h) * 100 }, SOFT) }
        m.low.to({ o: h < .26 ? 1 : 0 }, SOFT)
      }
      if (g !== meterAt) {
        m.cells.forEach((c, k) => { const a = clamp(meterAt - k), b = clamp(g - k); if (a !== b) c.fill.to({ xp: -101 + b * 101 }, b > a ? SNAP : SOFT); if (b >= 1 && a < 1) c.hot.set({ o: 1 }).to({ o: 0 }, COOL) })
        meterAt = g; const f = g >= 3; if (f !== full) { full = f; meter.classList.toggle('charged', f); m.ready.to({ x: f ? 0 : i ? 8 : -8, o: f ? 1 : 0 }, SNAP) }
      }
      if (w !== winsAt) { m.marks.forEach((k, n) => { const on = n < w; if (on && n >= winsAt) k.set({ s: 2.4, o: 0 }); k.to({ s: 1, o: on ? 1 : 0 }, on ? HIT : SOFT) }); winsAt = w }
    },
    drain() { wait = 0 },          // no pause before the loss goes
    fresh() { hp = 1; wait = 0; m.life.to({ xp: 0 }, SOFT); m.loss.to({ xp: 0 }, SOFT); m.low.to({ o: 0 }, SOFT); place(SOFT) },
    show(on, now) { m.box[now ? 'set' : 'to']({ x: on ? 0 : i ? 60 : -60, o: on ? 1 : 0 }, on ? SOFT : SNAP) },
  }
}

// the count of a combo, on the side of the one who lands it
function createCombo(i) {
  const num = el('span.num'), word = el('span.word', 'hits'), top = el('div.top', num, word), dmgNum = el('span.dnum'), dmg = el('span.dmg', 'damage'), sub = el('div.sub', dmgNum, dmg), body = el('div.body', top, sub), hot = el('span.hotnum'), box = el('div.combo.' + (i ? 'p2' : 'p1'), { 'aria-hidden': 'true' }, body)
  const align = i ? 'right' : 'left', n = wheels(num, 2, { align, air: .045 }), h = wheels(hot, 2, { align, air: .045 }), d = wheels(dmgNum, 4, { how: { f: 3.4, z: .9 }, align, air: .045 }), out = i ? 90 : -90, m = { box: move(box, { x: out, o: 0 }), num: move(num, { s: 1 }), hot: move(hot, { o: 0 }), word: move(word, { x: 0 }), dmg: move(dmg, { x: 0 }) }
  num.append(hot); let on = false, turn = 0, begun = false, last = 0
  return {
    box, size() { n.size(); h.size(); d.size() },
    set(count, damage) {
      // a short string is read at a glance and makes room for the next exchange, a long one stays a little
      if (count < 2) { if (on) { on = false; const mine = ++turn; later(Math.min(.85, .28 + last * .09), () => { if (mine === turn) m.box.to({ x: out, o: 0 }, SNAP) }) } return }
      last = count; if (!on) { on = true; if (m.box.at('o') < .05) { m.box.set({ x: out }); begun = false } } turn++; const a = n.set(count, !begun); h.set(count, !begun); const b = d.set(damage, !begun); m.box.to({ x: 0, o: 1 }, SNAP)
      // on the left the words follow the end of the number
      if (!i) { m.word[begun ? 'to' : 'set']({ x: -a }, SNAP); m.dmg[begun ? 'to' : 'set']({ x: -b }, SNAP) } begun = true
      m.num.kick({ s: 2.6 }, HIT); m.hot.set({ o: 1 }).to({ o: 0 }, QUICKCOOL)
    },
    clear(now) { on = false; turn++; m.box[now ? 'set' : 'to']({ x: out, o: 0 }, SNAP) },
  }
}

// short calls at the side of the one who earned them: counter, parry, armour
function createTags(i) {
  const box = el('div.tags.' + (i ? 'p2' : 'p1'), { 'aria-hidden': 'true' }), pool = [0, 1, 2].map(() => { const hot = el('span.hot'), text = el('span.text'), e = el('div.tag', text, hot); box.append(e); return { e, text, hot, m: move(e, { x: i ? 70 : -70, y: 0, o: 0 }), h: move(hot, { o: 0 }), turn: 0, live: false } })
  let next = 0, high = 30
  return {
    box, size() { high = pool[0].e.offsetHeight || 30 },          // still without a word at the start: its least height in ui.css is one line
    clear() { for (const t of pool) { t.turn++; t.live = false; t.m.set({ o: 0 }); t.h.set({ o: 0 }) } },
    say(word) {
      const t = pool[next++ % pool.length], mine = ++t.turn; for (const o of pool) if (o !== t && o.live) o.m.to({ y: o.m.goal('y') + high }, SNAP)
      t.text.textContent = t.hot.textContent = word; t.live = true; t.m.set({ x: i ? 70 : -70, y: 0, o: 0 }).to({ x: 0, o: 1 }, { f: 6, z: .7 }); t.h.set({ o: 1 }).to({ o: 0 }, { f: 1, z: 1 })
      later(1.05, () => { if (mine === t.turn) { t.live = false; t.m.to({ x: i ? 40 : -40, o: 0 }, SNAP) } })
    },
  }
}

export function createHud() {
  const label = el('span.round'), endless = icon('M12 10.1C9.7 7.4 8.1 6 5.8 6a6 6 0 0 0 0 12c2.3 0 3.9-1.4 6.2-4.1 2.3 2.7 3.9 4.1 6.2 4.1a6 6 0 0 0 0-12c-2.3 0-3.9 1.4-6.2 4.1ZM10.4 12c-2 2.5-3.2 3.6-4.6 3.6a3.6 3.6 0 0 1 0-7.2c1.4 0 2.6 1.1 4.6 3.6Zm3.2 0c2-2.5 3.2-3.6 4.6-3.6a3.6 3.6 0 0 1 0 7.2c-1.4 0-2.6-1.1-4.6-3.6Z', 'endless')
  const sides = [createSide(0), createSide(1)], combos = [createCombo(0), createCombo(1)], tags = [createTags(0), createTags(1)], clock = el('div.clock', { 'aria-hidden': 'true' }), digits = el('div.digits'), late = el('div.digits.late'); clock.append(digits, late, endless, label)
  const shade = el('i.shade'), box = el('div.hud', shade, sides.map((s) => s.box), clock, combos.map((c) => c.box), tags.map((t) => t.box)), a = wheels(digits, 2, { lead: true }), b = wheels(late, 2, { lead: true }), m = { clock: move(clock, { y: -30, o: 0, s: 1 }), late: move(late, { o: 0 }), dark: move(shade, { o: 0 }), digits: move(digits, { o: 1 }) }
  let shown = null, seconds = null, hot = false, busy = false, wish = null
  const side = (s) => (s === 'p2' || s === 1 ? 1 : 0)
  const look = (on, now) => { const go = now ? 'set' : 'to'; shown = on; sides.forEach((s) => s.show(on, now)); m.clock[go]({ y: on ? 0 : -30, o: on ? 1 : 0 }, on ? SOFT : SNAP); m.dark[go]({ o: on ? 1 : 0 }, SOFT); if (!on) { combos.forEach((c) => c.clear(now)); tags.forEach((t) => t.clear()) } }
  const put = ({ time, p1, p2, round = 1, training = false }) => {
    const caption = training ? 'Training' : 'Round ' + round
    if (label.textContent !== caption) { label.textContent = caption; box.classList.toggle('practice', training) }
    sides[0].set(p1); sides[1].set(p2)
    const t = time == null || time > 99.5 ? null : Math.max(0, Math.ceil(time)); if (t === seconds) return
    if ((t == null) !== (seconds == null)) { m.digits.to({ o: t == null ? 0 : 1 }) }
    if (t != null) { a.set(t); b.set(t); if (t <= 10 && t > 0 && seconds != null) m.clock.kick({ s: 1.5 }, HIT) }
    const h = t != null && t <= 10; if (h !== hot) { hot = h; m.late.to({ o: h ? 1 : 0 }, SOFT) } seconds = t
  }
  const clean = () => { sides.forEach((s) => s.fresh()); combos.forEach((c) => c.clear()) }
  const hud = {
    box, m,
    // null: nobody has shown or hidden it yet
    get shown() { return busy ? wish : shown },
    show(on = true) { if (busy) wish = on; else if (on !== shown) look(on) },
    // the first values of a fight bring it
    set(s) { if (hud.shown === null) hud.show(true); put(s) },
    // who lands a string of their own ends the one of the other
    combo(s, hits, damage) { const i = side(s); combos[i].set(hits, damage); if (hits > 1 && !busy) combos[1 - i].clear() },
    tag(s, word) { tags[side(s)].say(word) },
    fresh() { if (!busy) clean() },
    // out of sight at once, as if nobody had asked for it yet
    gone() { if (busy) wish = null; else { look(false, true); shown = null; clean() } },
    size() { for (const p of [...sides, ...combos, ...tags]) p.size() },
    // A short fight behind the loading picture (index.js makes all of it too faint to be seen); afterwards it is as if nobody had touched it, also when the pictures drawn for the shaders had brought the display already. What was asked for in the meantime comes right after: the game prepares its first match meanwhile and announces it, and a rehearsal that gave way to that would leave out nearly everything.
    // It has to move: a browser builds one drawing program for every mixture of shape, gradient and half light, and stands still for up to a third of a second when it meets one for the first time. So flash, loss, meter and count run here as they do after a blow
    async rehearse(picture) {
      if (busy) return; clean(); busy = true; wish = null; const side = (who, [hp, meter, wins]) => ({ who, name: who.toUpperCase(), hp, meter, wins }), [a, b] = Object.keys(FIGHTERS), wait = async (n) => { for (let i = 0; i < n; i++) await picture() }
      // twice: only when a bar changes on a surface that has been drawn before does the browser take the way it takes in a fight
      for (let round = 0; round < 2; round++) {
        look(false, true); await picture(); look(true)
        for (const [time, p1, p2, hits] of ACT) {
          put({ time, p1: side(a, p1), p2: side(b, p2) }); if (hits) for (const i of [0, 1]) { combos[i].set(hits, hits * 37); if (hits & 1) tags[i].say('Counter') } await wait(4)
          if (time === 87 || time === 10) { sides.forEach((s) => s.drain()); await wait(8) }          // in a fight the loss begins to go half a second after the blow, when the flash has almost cooled. That is a drawing of its own
        }
        await wait(8); put({ time: 88, p1: side(a, [1, 0, 0]), p2: side(b, [1, 0, 0]) }); clean(); tags.forEach((t) => t.clear()); await picture()
      }
      look(false, true); shown = null; busy = false; if (wish !== null) hud.show(wish); wish = null
    },
  }
  return hud
}
