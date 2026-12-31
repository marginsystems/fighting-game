// Choosing fighters, and the moment before the fight. The middle stays free for the real bodies.
import { first } from '../game/ladder.js'
import { move, later, SNAP, SOFT, HIT } from './spring.js'
import { el } from './dom.js'
import { words, turning } from './controls.js'
import { arrow, cap } from './glyphs.js'
import { casting, unseen } from './screens.js'
import { LINES, NAME, WHO, oddOne, strengths } from './facts.js'
import { marker } from './mark.js'
import { fonts } from './fonts.js'

export function createSelect({ kit, foundry, nav, act, roster: ids, online = false }) {
  const s = kit.sheet('select', { label: 'Choose your fighter', scrim: 'both' }); let mode = 'ladder', mirror = false, with_ = ['', ''], at = [0, 1], done = [false, false], ended = false, shown = false, last = 0
  const WHO = ids || ['sable', 'mako'], facts = WHO.map(id => strengths(id, WHO))
  let profile = null
  const save = el('button', { type: 'button', onclick: () => act('saveFighter', { fighter: WHO[at[0]] }) })
  const edit = el('button', { type: 'button', onclick: () => act('editProfile') })
  const account = el('div.save-pick', { hidden: !online }, save, edit)
  account.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') e.stopPropagation() })
  s.box.append(account); s.put(account, { x: 0, y: -14 })
  s.profile = p => {
    profile = p
    const fighter = WHO[at[0]]
    save.textContent = profile?.fighter === fighter ? NAME(fighter) + ' saved' : profile ? 'Save ' + NAME(fighter) : 'Sign up to save ' + NAME(fighter)
    edit.hidden = !profile
    edit.textContent = profile ? 'Edit @' + profile.handle : ''
  }
  const sides = [0, 1].map((i) => {
    const tag = words('tag_', ''), name = el('h2.cast', { 'aria-live': 'polite' }), line = words('line_', ''), stats = facts[0].map(([label]) => { const b = el('i'), m = move(b, { sx: .1 }); return { label, m, e: el('div.stat', el('span', label), el('span.gauge', b)) } }), odd = turning('odd'), skill = el('div.stat.skill', el('span', 'Skill'), odd.box), box = el('section.pick.' + (i ? 'p2' : 'p1'), tag.box, name, line.box, el('div.stats', stats.map((q) => q.e), skill))
    s.box.append(box); s.put(box, { x: i ? 50 : -50 }); return { box, tag, name, line, stats, odd, skill, cast: casting(foundry, name, '', { px: 'high', align: i ? 'right' : 'left', gap: .005 }, { heat: 1.2, pour: 0 }) }
  })
  // the row at the bottom: the names, and the plate of each player lying on one of them
  const names = WHO.map((w, k) => el('div.name_', { role: 'button', tabindex: '-1', 'aria-label': NAME(w), 'data-who': w, onclick: () => { const i = now(); if (at[i] === k) lock(i); else turn(i, k - at[i]) } }, el('span', NAME(w)))), row = el('div.names', names), marks = ['', 'warm'].map((tone) => marker(row, names.map((e) => e.firstChild), { tone }))
  const now = () => (done[0] && mode !== 'ladder' ? 1 : 0), side = (way, text, by) => el('span.nudge', { role: 'button', 'aria-label': text, onclick: () => turn(now(), by) }, arrow(way)), roster = el('div.roster' + (WHO.length > 4 ? '.many' : ''), side('left', 'Previous', -1), row, side('right', 'Next', 1)); s.box.append(roster); s.put(roster, { x: 0, y: 30, wait: .1 })

  // the button that goes on. Beside it the key that does the same, for whoever plays with keys or a gamepad
  const GO = { ladder: 'Fight', training: 'Train', school: 'Learn', online: 'Join', versus: 'Lock in' }, goes = words('goes', GO.ladder), glow = el('i.hot'), key = turning('by'), plate = el('div.go_', { role: 'button', tabindex: '0', onclick: () => lock(now()) }, glow, goes.box), go = el('div.go', plate, key.box), press_ = move(plate, { s: 1 }), heat = move(glow, { o: 0 }); s.box.append(go); s.put(go, { x: 0, y: 30, wait: .16 })
  const lit = (on) => press_.to({ s: on ? 1.05 : 1 }, SNAP); for (const [name, on] of [['focus', true], ['pointerenter', true], ['blur', false], ['pointerleave', false]]) plate.addEventListener(name, () => lit(on))

  // which key confirms: a gamepad has its own button once its player has touched it here
  const press = (i) => { return nav.device === 'touch' ? '' : `, press ${with_[i] === 'pad' ? 'A' : i ? 'Enter' : 'J'}` }
  // the odd one of each fighter: its keys for whoever plays with them, and its name as the rules call it
  const skills = (i) => { const o = oddOne(WHO[at[i]]), mine = i === 0 || mode === 'versus', L = kit.labels(i); if (!o) return; sides[i].skill.classList.toggle('keyed', mine); sides[i].skill.setAttribute('aria-label', 'Skill ' + o.name); sides[i].odd.set([o.name, mine, ...o.steps.map((k) => L[k] || k)].join(), () => [...(mine ? kit.signs(o.steps, L, i ? -1 : 1) : []), el('b', o.name)]) }
  const tags = () => {
    s.profile(profile)
    sides.forEach((d, i) => {
      const seat = mode === 'versus' ? `Player ${i + 1}${press(i)}` : i ? (mode === 'school' ? 'Partner' : mode === 'training' ? 'Dummy' : 'Opponent') : 'You'
      d.tag.set(done[i] ? 'Ready' : seat); skills(i)
    })
    const by = nav.device === 'pad' ? 'A' : nav.device === 'keys' ? 'Enter' : ''; goes.set(GO[mode] || GO.ladder); plate.setAttribute('aria-label', goes.text); key.set(mode === 'versus' ? '' : by, () => (by && mode !== 'versus' ? [cap(by)] : []))
  }
  const mark = (now) => marks.forEach((m, i) => { m.to(at[i], now, at[0] === at[1] ? [i / 2, (i + 1) / 2] : [0, 1]); m.show(i === 0 || mode === 'versus') })          // who fights the computer chooses one fighter, so one plate
  // a line that would need a third row is set in narrower letters instead
  const narrow = (box) => { for (const w of box.children) { w.style.fontStretch = ''; for (const n of [84, 78, 72, 66, 62]) { if (!w.textContent || w.scrollHeight <= box.clientHeight + 1) break; w.style.fontStretch = n + '%' } } }
  const show = (i, now) => {
    if (i === 1 && mode === 'online') { sides[i].cast.hide(); return }
    const w = WHO[at[i]], d = sides[i]; d.box.dataset.who = w; d.name.setAttribute('aria-label', NAME(w)); d.line.set(LINES[w]?.line || ''); narrow(d.line.box); d.stats.forEach((q, k) => { const v = facts[at[i]][k][1]; q.m.to({ sx: v }, { f: 2.6, z: .74 }, now ? .25 + k * .05 : k * .03); q.e.setAttribute('aria-label', `${q.label} ${Math.round(v * 10)} of 10`) })
    if (d.cast.text === NAME(w).toUpperCase() && d.cast.slot) return
    d.cast.hide({ f: 4, x: i ? 120 : -120 }); d.cast.text = NAME(w).toUpperCase(); if (shown) d.cast.show({ heat: 1.15, pour: 0 }, (c) => { c.v.to({ pour: 1 }, { f: 1.9, z: 1 }); c.v.to({ heat: 0 }, { f: 1.1, z: 1 }, .12); c.v.to({ sweep: 1.8 }, { f: .7, z: 1 }, .3) })
  }
  // the focus goes with the plate of the one who is choosing
  // a browser gives no focus to what cannot be seen yet: then it is tried again
  const aim = (again = 8) => { const f = names[at[now()]]; for (const e of names) e.tabIndex = e === f ? 0 : -1; f.focus({ preventScroll: true }); if (again && document.activeElement !== f) later(.1, () => { if (kit.now === s && !s.box.contains(document.activeElement)) aim(again - 1) }) }
  const turn = (i, by) => {
    if (done[i] || ended || !by) return; const n = WHO.length; if (!mirror && n === 2 && done[1 - i]) return marks[i].nudge(Math.sign(by))          // the other one is taken
    at[i] = (at[i] + by + n) % n
    if (mode !== 'versus') at[1] = WHO.indexOf(first(WHO[at[0]]))
    else if (!mirror && n === 2) at[1 - i] = 1 - at[i]
    show(0); show(1); tags(); mark(); aim(); act('hover', { p1: WHO[at[0]], p2: WHO[at[1]], side: i })
  }
  const lock = (i) => {
    if (done[i] || ended) return; done[i] = true; marks[i].flash(); heat.set({ o: 1 }).to({ o: 0 }, { f: 1.5, z: 1 }); press_.kick({ s: -1.6 }, HIT); const c = sides[i].cast.slot; if (c) { c.v.set({ heat: 1.3 }).to({ heat: 0 }, { f: .62, z: 1 }); c.v.kick({ scale: .9 }, HIT); c.v.to({ scale: 1 }, HIT); c.spark(70, .8) } tags()
    if (mode !== 'versus' && !(mirror && mode === 'training')) done[1] = true
    if (done[0] && done[1]) { ended = true; tags(); const mine = ++last; later(.6, () => { if (ended && mine === last) act('pick', { p1: WHO[at[0]], p2: WHO[at[1]], mode }) }) }
    else aim()
  }
  nav.watch(() => { if (kit.now === s) tags() })          // a finger after a key, or the other way round
  s.on = (cmd, { player = 0, device } = {}) => {
    // alone, both halves of the keyboard belong to you; with two players each has their own
    const i = mode === 'versus' ? (player < 0 ? 0 : player > 1 ? 1 : player) : done[0] ? 1 : 0; if (device && device !== with_[i]) { with_[i] = device; tags() }
    if (cmd === 'left' || cmd === 'right') turn(i, cmd === 'left' ? -1 : 1); else if (cmd === 'up' || cmd === 'down') turn(i, 1); else if (cmd === 'ok') lock(mode === 'versus' && done[i] && !mirror ? 1 - i : i)          // whoever is ready may also start for the other one, who has only one fighter left
    else if (cmd === 'back') { const k = mode === 'versus' ? i : done[0] ? 0 : i; ended = false; if (done[k]) { done[k] = false; if (mode !== 'versus') done[1] = false; tags(); aim() } else act('back', { from: 'select' }) }
    return true
  }
  s.fill = (d = {}) => { mode = d.mode || 'ladder'; mirror = !!d.mirror; s.box.classList.toggle('online-choice', mode === 'online'); const a = WHO.indexOf(d.p1), b = WHO.indexOf(d.p2); at = [a < 0 ? 0 : a, b < 0 ? (a === 1 ? 0 : 1) : b]; if (!mirror && at[0] === at[1]) at[1] = (at[0] + 1) % WHO.length; done = [false, false]; ended = false; tags() }
  s.came = () => { account.inert = false; marks.forEach((m) => m.size()); mark(true); fonts().then(() => { if (kit.now !== s) return; shown = true; sides.forEach((q) => { q.cast.text = '' }); later(.12, () => { if (kit.now !== s) return; show(0, true); show(1, true) }) }); later(.2, () => { if (kit.now === s) aim() }) }
  s.went = () => { account.inert = true; shown = false; ended = false; sides.forEach((q, i) => { q.cast.hide({ x: i ? 90 : -90 }); q.stats.forEach((t) => t.m.to({ sx: .1 }, SNAP)) }) }
  s.words = () => WHO.flatMap((w) => sides.map((d) => d.cast.spec(NAME(w).toUpperCase())))
  s.fit = () => { marks.forEach((m) => m.size()); mark(true); sides.forEach((q) => { q.cast.size(); narrow(q.line.box) }) }
  return s
}

// Two names thrown in from both sides, on two dark halves that meet along a slanted cut
export function createVersus({ layer, foundry }) {
  const number = el('span'), notches = el('div.rungs', { 'aria-hidden': 'true' }), progress = el('div.ladder', number, notches)
  const rise = move(progress, { y: -14, o: 0 })
  const over = el('i.half.a'), under = el('i.half.b'), one = el('div.one', el('h2.cast'), words('lead', '').box), two = el('div.two', el('h2.cast'), words('lead', '').box), box = el('section.versus', { role: 'status', hidden: true }, el('div.slash', over, under), progress, one, two); layer.append(box)
  const m = { over: move(over, { xp: -30, yp: -46, o: 0 }), under: move(under, { xp: 30, yp: 46, o: 0 }), a: move(one.lastChild, { x: -40, o: 0 }), b: move(two.lastChild, { x: 40, o: 0 }) }; let casts = [], turn = 0, done = null
  const info = (p) => { const who = typeof p === 'string' ? p : p?.who; return { name: (p?.name || NAME(who)).toUpperCase(), role: p?.line || LINES[who]?.role || '' } }
  const leave = () => {
    rise.to({ y: -14, o: 0 }, SNAP); const mine = turn, go = done, [x, y] = casts; casts = []; done = null; x?.hide({ x: -420 }); y?.hide({ x: 420 }); m.a.to({ x: -60, o: 0 }, SNAP); m.b.to({ x: 60, o: 0 }, SNAP); m.over.to({ yp: -46, o: 0 }, { f: 1.7, z: 1 }); m.under.to({ yp: 46, o: 0 }, { f: 1.7, z: 1 })
    later(.7, () => { if (mine === turn) box.hidden = true }); go?.(true)
  }
  return {
    size() { for (const c of casts) c.size() },
    words: () => unseen(box, () => WHO.flatMap((w) => [one, two].map((p) => casting(foundry, p.firstChild, NAME(w).toUpperCase(), { px: 'high', weight: 900 }).spec()))),
    get on() { return !!done },
    // away with it at once, when something else is shown or a press goes on
    clear() { if (done) leave() },
    show(a, b, { hold = 1.7, ladder } = {}) {
      this.clear(); const mine = ++turn, A = info(a), B = info(b); box.hidden = false; box.setAttribute('aria-label', `${A.name} against ${B.name}`); one.lastChild.firstChild.textContent = A.role; two.lastChild.firstChild.textContent = B.role
      progress.hidden = !ladder
      if (ladder) {
        const { fight, total } = ladder, endless = fight > total
        number.textContent = endless ? 'Endless' : `Fight ${fight} of ${total}`
        notches.replaceChildren(...Array.from({ length: total }, (_, i) => el('i' + (i + 1 === fight ? '.here' : i < fight ? '.lit' : ''))))
        rise.set({ y: -14, o: 0 }).to({ y: 0, o: 1 }, SOFT, .16)
      }
      return fonts().then(() => new Promise((go) => {
        if (mine !== turn) return go(false); done = go; const still = () => mine === turn && done === go
        for (const [w, d] of [[m.over, -1], [m.under, 1]]) { w.set({ xp: 30 * d, yp: 46 * d }); w.to({ xp: 0, yp: 0 }, { f: 2.1, z: .92 }); w.to({ o: 1 }, { f: 4, z: 1 }) }
        const come = (place, text, side) => { const c = casting(foundry, place, text, { px: 'high', align: side < 0 ? 'left' : 'right', weight: 900 }, { heat: 1.45, x: side * 620, fade: 0 }, (w) => { w.v.to({ x: 0 }, { f: 2.7, z: .9 }); w.v.to({ fade: 1 }, { f: 6, z: 1 }); w.v.to({ heat: 0 }, { f: .62, z: 1 }, .22); w.v.to({ sweep: 1.8 }, { f: .5, z: 1 }, .5); later(.2, () => w.spark(90, .9, -side)) }); c.show(); casts.push(c); return c }
        come(one.firstChild, A.name, -1); later(.09, () => still() && come(two.firstChild, B.name, 1)); m.a.set({ x: -40 }); m.b.set({ x: 40 }); later(.34, () => still() && m.a.to({ x: 0, o: 1 }, SOFT)); later(.42, () => still() && m.b.to({ x: 0, o: 1 }, SOFT)); later(hold, () => still() && leave())
      }))
    },
  }
}
