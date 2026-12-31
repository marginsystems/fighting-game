// The interface: fight display, announcements and every screen. It shows what it is told and sends wishes through onAction(name, data). No rules of the game in here.
//
// onAction gets
//   play { mode: 'ladder' | 'versus' | 'training' }      chosen on the title            hover { p1, p2, side }   the fighters looked at in the choice
//   skip {}                  a press on Skip, or Enter or Space while the names or an entrance are seen
//   light, renew             the light picture, or the one chosen in the settings: the page is loaded again, no data
//   pick { p1, p2, mode }    both fighters are chosen     resume, restart, select, title, rematch                 from pause and result, no data
//   set { name, value }      sound, master, music, effects, voices, blood, camera, rumble, hints, quality 'auto' | 'full'        bind { player, button, code }   a key was changed
//   train { name, value }    dummy, refill, meter, boxes, numbers                         finisher { id }   chosen with mouse or finger      pause {}   the touch button
//   touch { held }           the bits of the thumbs, the same as ui.touch.read()          back { from }     moves, settings, options, select   moves, settings {}   were opened
//   arena { id }             another arena was chosen on the title
//   hint {}                  the cross at the hint that prompt(text) shows was pressed
// result(data) takes { who, names, rounds, rows, streak, best, line, next } and, when known, at: where the winner's face stands in the picture, 0 left to 1 right.
// The column then stands on the other side of it
import { cover } from './first.js'
import './ui.css'
import { move, drive, later, picture, still, SNAP, SOFT } from './spring.js'
import { el, clamp } from './dom.js'
import { fonts } from './fonts.js'
import { createFoundry } from './forge.js'
import { createHud } from './hud.js'
import { createCalls } from './calls.js'
import { createNav } from './nav.js'
import { createScreens, defaults } from './screens.js'
import { turning } from './controls.js'
import { createOnline } from './online.js'
import { createFloorSigns } from './floor.js'
import { createSelect, createVersus } from './select.js'
import { createCorners } from './corners.js'
import { createTouch } from './touch.js'
import { moveList, WHO } from './facts.js'
import { icon, keyed, SHUT } from './glyphs.js'
export { keyed }

export function createUI(root, { onAction = () => {}, roster = WHO, online = false, account = false } = {}) {
  const config = { ...defaults(), online }, canvas = el('canvas.forge', { 'aria-hidden': 'true' }), foundry = createFoundry(canvas), hud = createHud(), calls = createCalls({ hud, foundry, roster }), up = el('i'), down = el('i'), film = el('div.film', { 'aria-hidden': 'true' }, up, down), tip = el('span', { role: 'status' }), sign = icon(SHUT), shut = el('div.shut', { role: 'button', tabindex: '0', 'aria-label': 'Close the hint' }, sign), say = el('div.say', tip, shut), help = el('div.prompt', say), news = el('div.toast', { role: 'status' }), box = el('div.ui', film, hud.box, calls.box)
  const ui = {}, act = (name, data = {}) => ui.onAction(name, data), nav = createNav(); root.replaceChildren(box)
  // a screen over the fight borrows the place of the fight display and of the thumbs, and gives it back when it closes
  const OVER = ['pause', 'moves', 'settings', 'options']; let lent = null
  const changed = (name) => {
    ui.onScreen?.()
    ui.speaker.show(!!name); kit.exit.show(name); if (!name) { if (lent?.hud) hud.show(true); if (lent?.touch) touch.show(true); lent = null; return }
    lent = OVER.includes(name) ? lent || { hud: hud.shown, touch: touch.on } : null; hud.show(false); touch.show(false)
  }
  // title, choice and result lie over a fight that nobody plays: what it wants to say is not shown
  const away = () => !!kit.now && !OVER.includes(kit.now.name), clean = () => { calls.clear(); versus.clear(); ui.finishers(); ui.prompt('') }
  const kit = createScreens({ root: box, foundry, nav, act, config, changed, roster }); box.append(canvas, news); ui.speaker = kit.speaker
  const corners = createCorners(box)
  // the hint lies above the thumbs, so its cross can be reached
  const touch = createTouch({ root: box, act, config }); const signs = createFloorSigns({ root: box, act, free: touch.free, labels: device => kit.labels(0, device) }); box.append(help, kit.front); const lobby = createOnline({ kit, act }), choose = createSelect({ kit, foundry, nav, act, roster, online: account }), versus = createVersus({ layer: kit.layer, foundry }), bars = [move(up, { yp: -101 }), move(down, { yp: 101 })], hint = move(help, { y: 14, o: 0 }), cross = move(sign, { s: 1, o: .74 }), glide = move(shut, { x: 0 }), toast = move(news, { y: -10, o: 0 })
  // Skip. Enter and Space do it too, for the names as well
  const skill = el('strong'), reps = el('span'), command = el('div.cue', { role: 'status' }), principle = el('p')
  const schoolBack = el('button.lesson-exit', { type: 'button', onclick: () => act('pause') }, 'Lessons')
  const coach = el('section.coach', { hidden: true, 'aria-label': 'Lesson' }, el('div.progress', skill, reps), command, principle, schoolBack)
  box.append(coach)
  const pass = turning('pass'), next = el('div.skip', { role: 'button', tabindex: '-1', 'aria-hidden': 'true', 'aria-label': 'Skip', onclick: () => act('skip') }, pass.box), gone = move(next, { y: 8, o: 0 }); let passing = false; box.append(next)
  const enter = (e) => { if (!/^(Enter|NumpadEnter|Space)$/.test(e.code) || e.repeat || kit.now || !(passing || versus.on)) return; e.preventDefault(); act('skip') }; addEventListener('keydown', enter)
  let wide = null, turn = 0, driven = false, warm = null, casts = 0, told = '', noted = false
  const size = () => {
    const w = box.clientWidth || innerWidth, h = box.clientHeight || innerHeight, k = Math.min(w / 1720, h / 968), tall = h > w, low = h < 520 && !tall; box.dataset.shape = tall ? 'tall' : low ? (w < 560 ? 'mini' : 'low') : 'wide'
    // reading text never gets smaller than 12 px. In a smaller window the logo, the names and the room around them go on with the window: --d
    const d = tall || low ? 1 : clamp(k / .86, .58, 1); box.style.setProperty('--d', d.toFixed(4)); box.toggleAttribute('data-tight', d < .94)
    box.style.setProperty('--u', clamp(k, .62, 2.4).toFixed(4)); box.style.setProperty('--s', (tall ? clamp(Math.min(w / 388, h / 760), .92, 2) : low ? clamp(Math.min(w / 900, h / 415), .78, 1.3) : clamp(k, .86, 2.4)).toFixed(4)); foundry?.size(w, h); hud.size(); calls.size(w, h); touch.size(w, h); kit.size(); versus.size()
  }
  // casts every word that can come at this size, one in each picture, so nobody ever waits for one. After a change of the window again
  const cast = async (bite) => { const mine = ++casts, list = []; for (const job of [calls.words, versus.words, ...kit.words([choose])]) { list.push(...job()); await picture(); if (mine !== casts) return } await foundry?.keep(list, bite) }
  const fit = () => { size(); if (told) hinting(); if (!warm) return; const mine = ++casts; later(.6, () => mine === casts && cast()) }; addEventListener('resize', fit); size(); const ready = fonts().then(size), quiet = () => Promise.resolve()
  // the cross: mouse, finger, the View button of a gamepad, or Tab and then Enter or Space. It grows and gets lighter while it is pointed at. Its keys never reach the fight, all others do
  const lit = (on) => cross.to({ s: on ? 1.3 : 1, o: on ? 1 : .74 }, SNAP), leave = () => { ui.prompt(''); act('hint') }
  // another hint while one is still to be seen: the old line goes up, the new one comes from below, and the cross glides to where the new one ends
  let line = null
  const spell = (text) => {
    if (line?.text === text) return; const old = line, seen = old && hint.at('o') > .05, a = seen && spot(say), box = el('span.hint_', keyed(text)); line = { text, box, at: move(box, seen ? { y: 14, o: 0 } : { y: 0, o: 1 }) }
    if (!seen) { tip.replaceChildren(box); glide.set({ x: 0 }); return }
    const x = glide.at('x'); old.box.setAttribute('aria-hidden', 'true'); old.box.classList.add('old'); tip.append(box); const b = spot(say); for (const gone of tip.querySelectorAll('.old')) gone.style.left = (parseFloat(gone.style.left) || 0) + a.l - b.l + 'px'
    old.at.to({ y: -14, o: 0 }, SNAP).then(() => old.box.remove()); line.at.to({ y: 0, o: 1 }, SNAP); glide.set({ x: x + a.r - b.r }); glide.to({ x: 0 }, SNAP)
  }
  // the hint stands as long as it is wanted. Only where a note needs its place it steps aside and comes back
  // the places are those of the layout, where both come to rest, not where a spring holds them right now
  const spot = (e) => { let l = 0, t = 0; for (let n = e; n && n !== box; n = n.offsetParent) { l += n.offsetLeft; t += n.offsetTop } return { l, t, r: l + e.offsetWidth, b: t + e.offsetHeight } }
  const meet = (a, b, air = 8) => a.l < b.r + air && b.l < a.r + air && a.t < b.b + air && b.t < a.b + air
  const hinting = () => { const on = !!told && !(noted && [help.firstChild, shut].some((e) => meet(spot(news.firstChild), spot(e)))); shut.style.pointerEvents = on ? 'auto' : 'none'; nav.aside(on ? leave : null); if (!on) { shut.blur(); lit(false) } return hint.to(on ? { y: 0, o: 1 } : { y: 14, o: 0 }, SNAP) }
  for (const [name, on] of [['focus', true], ['pointerenter', true], ['blur', false], ['pointerleave', false]]) shut.addEventListener(name, () => lit(on))
  shut.addEventListener('click', leave); shut.addEventListener('keydown', (e) => { if (!/^(Enter|NumpadEnter|Space)$/.test(e.code)) return; e.preventDefault(); e.stopPropagation(); if (!e.repeat) leave() })
  Object.defineProperty(ui, 'open', { get: () => kit.now?.name ?? null })
  // For a rehearsal the interface lies over the loading picture, far too faint to be seen: a browser does not draw what is covered, and would meet every bar and gradient for the first time in the middle of a fight
  let plays = 0; const over = async (play) => { if (!plays++) Object.assign(root.style, { zIndex: 10, opacity: .004 }); try { await play() } finally { if (!--plays) Object.assign(root.style, { zIndex: '', opacity: '' }) } }
  Object.assign(ui, {
    box, ready, onAction, config,
    lockMenu(on) { box.inert = on; nav.set(on ? null : kit.now) },
    // builds and draws every screen once, casts every word and plays a short fight on the display, in small pieces, one a picture. The display and the rest go on side by side, two seconds in all. Start it as early as you can: once the shaders are built there are hardly any pictures. Wait for it before the first screen
    warm: () => (warm ||= (async () => { await ready; await Promise.all([over(() => hud.rehearse(picture)), (async () => { for (const w of roster) { moveList(w); await picture() } await over(() => kit.rehearse(picture, [choose])); await cast(24) })()]) })()),
    hud: {
      show: (on = true) => hud.show(on), fresh: hud.fresh, gone: hud.gone, tag: (side, word) => { if (!away()) hud.tag(side, word) }, combo: (side, hits, damage) => { if (!away()) hud.combo(side, hits, damage) },
      set(s) { if (still && !driven) drive(1 / 60); if (!kit.now || hud.shown) hud.set(s); const p = s.localSide ? s.p2 : s.p1; if (p) touch.ready(p.meter) },
    },
    // only for pages that make their pictures one by one (?still): moves everything on by so many seconds
    update(real) { driven = true; drive(real) },
    call(name, data) { if (away()) return quiet(); if (/^(round|final|fight)/i.test(name)) hud.show(true); return calls.call(name, data) },
    // the big words go away at once
    hush() { calls.clear() },
    // black bars for a scene; the fight display and the thumbs step aside and come back
    letterbox(on = true) { if (!!on === !!wide) return quiet(); if (on) { wide = { hud: hud.shown !== false, touch: touch.on }; hud.show(false); touch.show(false) } else { if (wide.hud) hud.show(true); if (wide.touch) touch.show(true); wide = null } bars[0].to({ yp: on ? 0 : -101 }, SOFT); return bars[1].to({ yp: on ? 0 : 101 }, SOFT) },
    corners,
    // stays until prompt('') or its cross takes it away
    prompt(text) { told = text || ''; if (told) spell(told); return hinting() },
    // a note goes by itself. In a scene it stands in the lower black bar, never on the picture
    toast(text, seconds = 1.8) {
      const mine = ++turn, from = wide ? 1 : -1; news.classList.toggle('low', !!wide); news.replaceChildren(el('span', keyed(text))); noted = true; if (told) hinting(); touch.calm(!!text && touch.on && meet(spot(news.firstChild), spot(touch.stop), 2), 'note'); toast.set({ y: from * 10 }); toast.to({ y: 0, o: 1 }, SNAP)
      return new Promise((go) => later(seconds, () => { if (mine === turn) { noted = false; touch.calm(false, 'note'); toast.to({ y: from * 8, o: 0 }, SNAP); if (told) hinting() } go() }))
    },
    // resultLine(text): the line under the big word of the result says something else, as long as it takes
    // screens. title({ best }), select({ mode, p1, p2, mirror }), versus(a, b) with a = 'sable' or { who, name, line }, pause({ who, training }), result({ who, line, rounds, streak, best, rows: [[label, a, b]], tip: { text: 'Press [A]', why } })
    title(d) { clean(); kit.show('title', d) },
    school(d) { clean(); kit.show('school', d) },
    opponent(state) { if (kit.now?.name === 'result') kit.now.opponent(state) },
    coach(d) {
      coach.hidden = !d
      if (!d) return
      coach.dataset.state = d.state
      skill.textContent = d.name
      reps.textContent = d.wins + ' / 3' + '   ·   ' + (d.speed === 1 ? 'Match speed' : Math.round(d.speed * 100) + '% speed')
      command.replaceChildren(...keyed(d.line))
      principle.textContent = d.why
    },
    // the arenas on the title: { here, wish, share }, see arenas.js
    arena: (d) => kit.arenas.set(d),
    lobby(d) { clean(); lobby(d) },
    profile(p) { choose.profile(p) },
    select(d) { clean(); choose.fill(d || {}); if (kit.now !== choose) kit.open(choose); else choose.came() },
    // versus.skip() lets the names go at once
    versus: Object.assign((a, b, o) => { clean(); kit.close(); hud.show(false); touch.show(false); return versus.show(a, b, o) }, { skip: () => versus.clear() }),
    // a press goes on: says so in the lower bar, with the key of the device
    skip(on, device) { if (on) pass.set(device || nav.device, () => (device === 'touch' ? ['Skip'] : [...keyed(device === 'pad' ? '[A]' : '[Enter]'), 'Skip'])); passing = !!on; next.style.pointerEvents = on ? 'auto' : 'none'; next.setAttribute('aria-hidden', String(!on)); gone.to(on ? { y: 0, o: 1 } : { y: 8, o: 0 }, SNAP) },
    pause(d) { kit.show('pause', d) }, moves(who) { kit.show('moves', { who }, !!kit.now) }, settings(values) { if (values) ui.set(values); kit.show('settings', {}, !!kit.now) }, options(values) { if (values) ui.set(values); kit.show('options', {}, !!kit.now) }, result(d) { clean(); kit.show('result', d) }, resultLine(text) { if (kit.now?.name === 'result') kit.now.say(text) },
    // the interface shows these values; the game keeps them. size: the share of the picture size that is drawn right now. Same names as in the 'set', 'train' and 'bind' actions, keys: [input.keys(0), input.keys(1)] as src/game/input.js gives them
    set(values) { Object.assign(config, values); if (values.keys) config.keys = values.keys.map((k) => ({ ...k })); kit.refresh() },
    // training: numbers of the last move, as frameData() of src/sim/frames.js gives them ({ id, name, start, active, total, damage, hit, block }, with who), or false to hide them
    drill: kit.panel.drill,
    // the open world: createFloor().look() of src/game/floor.js with a place in the picture for every name, or null
    floor(d, device) { const active = kit.now ? null : d; touch.hall(!!active); signs.set(active, device, box.clientWidth || innerWidth, box.clientHeight || innerHeight) },
    training(d) { box.toggleAttribute('data-training', d !== false); kit.panel.show(d !== false); if (d && d !== true) kit.panel.set(d) },
    // finishers(FINISHERS[who], { face: -1 when the winner looks to the left, player: whose keys, restore: skip entrance after a pause })
    // finishers.remaining(fraction), finishers.step(id, n, done), finishers() hides them
    // the fight display makes room for them; the next round or hud.show(true) brings it back
    finishers: Object.assign((items, o) => { const on = !!items?.length; touch.calm(on); if (on) hud.show(false); else calls.clear('finish'); return kit.finish.show(items, o) }, { remaining: kit.finish.remaining, step(id, n, done) { if (done) calls.clear('finish'); kit.finish.step(id, n, done) } }),
    // the loading picture comes over everything, then the page may be loaded again
    cover,
    close: () => kit.close(), touch, sound(state) { config.sound = !!(state?.on ?? state); kit.refresh() },
    dispose() { casts++; removeEventListener('resize', fit); removeEventListener('keydown', enter); nav.dispose(); touch.dispose(); root.replaceChildren() },
  })
  return ui
}
