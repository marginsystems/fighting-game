// The loop of the game: steps of the rules, pace of time, and what the picture, the sound and the interface get each time. What happens when is decided in flow.js.
import { Match, DT, IN } from '../sim/match.js'
import { createInput } from './input.js'
import { createMemory, createBookmark } from './settings.js'
import { createPace } from './pace.js'
import { createQuality } from './quality.js'
import { createShots } from './shots.js'
import { createHall } from './hall.js'
import { createBoxes } from './training.js'
import { createFlow, FINGER } from './flow.js'
import { createArenas } from './arenas.js'
import { createCinema } from '../cinema/index.js'
import { CINEMA, CINEMA_RECORDED, FIGHTERS, FREE_RULES } from '../sim/moves.js'
import { playWith } from '../sim/frames.js'
import { near } from './roam.js'
import { reload as again } from '../stage/choice.js'
import { clamp, lerp } from '../math.js'

const ROLES = { ladder: ['YOU', 'CPU'], training: ['YOU', 'CPU'], versus: ['P1', 'P2'] }
const POWER = { light: .35, solid: .6, heavy: 1, crush: 1.2, lash: .4 }
const safe = (fn) => { try { return fn() } catch (e) { console.warn('game', e) } }
// a mistake somewhere must not stop the game: it is written down once, what broke is left out of this picture, and the next one comes anyway
const told = new Set(), keep = (fn) => { try { fn(); return true } catch (e) { const what = String(e?.stack || e).split('\n', 2).join(); if (!told.has(what)) { told.add(what); console.error('game', e) } return false } }
// without scenes every move is played by the rules alone
const NONE = { active: null, own: false, pace: 1, over: [], has: () => false, now: () => null, play: async () => {}, update() {}, skip() {}, stop() {} }

export function createGame({ world, ui, audio, events, host = null, visit = null, input = createInput(), memory = createMemory(), page = globalThis.document, cinema = createCinema({ world, events }), bookmark = createBookmark(), reload = () => again() }) {
  cinema ||= NONE
  const pace = createPace(), { settings } = memory, asked = new URLSearchParams(globalThis.location?.search || ''), still = asked.has('still'), tapped = [0, 0], chase = [null, null]
  let m = null, hands = [null, null], finger = 0, left = 0, heard = 1, idle = 0, quiet = 0, dirty = true, drawn = false, stuck = false, few = false
  // the rules never hear when somebody who listens to them breaks
  const wire = { send(name, data) { keep(() => events.send(name, data)) } }

  // ---- the inner picture gets smaller only when a machine cannot hold 60, and never without a word
  const size = world.size?.bind(world) || (() => {}); let want = null, tired = false; const lasts = memory.lasts && bookmark.works; safe(() => ui.set?.({ light: !!world.light, lasts }))
  const quality = createQuality((k) => { if (want) size(want[0], want[1], want[2], k); dirty = true; safe(() => ui.set?.({ size: k })) }, { weak: () => { tired = !world.light; if (tired && lasts) safe(() => ui.set?.({ slow: true })) } })          // from then on the pause and the result offer the light picture. Nobody is told in the middle of a fight
  world.size = (w, h, ratio = 1) => { want = [w, h, ratio]; size(w, h, ratio, quality.k); dirty = true }

  const game = {
    host, visit, roster: world.roster || ['sable', 'mako'], preparePair: world.preparePair, cancelPair: world.cancelPair, melt: world.melt,
    // who may be chosen next is made while the choice is open. A phone lets them go again when the fight starts
    soon: world.soon, settled: () => { if (world.light) world.thin?.(0) },
    idle: (who) => { if (!world.light && world.soon) setTimeout(() => { if (flow.place === 'title') world.soon(who()) }, 1200) },
    get pair() { return world.cast.map(h => h.id || h.who) },
    get match() { return m }, get free() { return !(world.recorded ?? world.mocap) }, cinema,          // free: the free bodies stand there, their limbs end elsewhere than those of the recorded ones
    bookmark, reload, paused: false, demo: false, intro: false, input, memory, get size() { return quality.k }, get pace() { return pace.k },
    // called once by main.js
    start() { flow.tell(); arenas.show(); if (this.demo || !flow.comeBack(bookmark.was)) flow.go(this.demo ? 'show' : asked.get('go') || 'title'); if (!this.demo) flow.connectArcade(asked.get('room')) },
    // a new match. who: [left, right], hands: a computer opponent or null for a person. The rules always get the two who stand there, by name: each has numbers of their own
    begin(o) {
      if (!o.floor) world.guests?.clear(); else world.thin?.(world.light ? 0 : 2); if ((world.cast[0].id || world.cast[0].who) !== o.who[0]) world.cast.reverse()
      const own = (o.free ?? game.free) ? FREE_RULES : {}; playWith(own); m = new Match(...game.pair, wire, { scenes: world.mocap === true ? CINEMA_RECORDED : CINEMA, ...own, ...o.rules }); stuck = false; hands = o.hands || [null, null]; left = 0; tapped.fill(0); chase.fill(null); pace.reset(); world.reset(m); world.fx.clear(true); hall.reset(); safe(() => ui.hud.fresh?.()); input.clear?.()
    },
    // behind the loading picture: every scene, effect and screen once, so that nothing has to be built in the middle of a fight. said(share): how far it is. brief: for phones, the scenes are only prepared and not drawn as well, the wait is long enough there
    async warm(said, how) { const back = safe(() => world.ahead?.everywhere?.(world.scene)); try { return await this.rehearse(said, how) } finally { back?.() } },
    async rehearse(said = () => {}, { brief = false } = {}) {
      const breath = () => new Promise((go) => setTimeout(go)), draw = () => { world.update(m, 1, 1, 1 / 60, 1 / 60, cinema.over); world.render() }, ahead = world.ahead, dry = (f) => safe(() => ahead?.dry(f)); let n = 0
      const effects = () => world.fx.warm?.(world.gl, world.scene, world.director.cam), marks = () => world.cast.forEach((h) => h.body.wounds?.warm?.(true)); this.begin({ who: world.cast.map((c) => c.who) }); m.start(1); size(480, 270, 1, .9)          // smaller than the canvas, so that the step that enlarges it is built too
      // first without drawing: all shaders start to build at the same time, and what the processor has to prepare is done meanwhile (view/ahead.js)
      await dry(draw); said(.04); await breath(); await safe(() => Promise.all(world.cast.map((h) => h.body.inside?.preload?.(60)))); said(.06); await dry(marks); await dry(effects); said(.07); await dry(() => cinema.warm?.(m, async (k) => { draw(); if (++n % 6 === 0) { said(.07 + .05 * k); await breath() } })); said(.12)
      const shown = safe(() => ui.warm?.()); let alone = false; Promise.resolve(shown).then(() => { alone = true }, () => {})
      safe(() => ahead?.lamps(world.scene, world.director.cam)); await safe(() => ahead?.ready((k) => said(.12 + .5 * k), null, 16, () => { if (!alone) return false; draw() }))          // the page has nothing to do while the shaders are built: time for the interface
      // then for real, because a graphics card also has to see each of them once
      await safe(draw); said(.64); await breath(); await safe(marks); await safe(effects); said(.68); await breath(); if (!brief) { await safe(() => cinema.warm?.(m, async (k) => { draw(); said(.68 + .24 * k); await breath() })); for (const h of world.cast) h.body.kindled = true } await shown; safe(() => ui.hud.gone?.()); said(1); ahead?.playing?.(); world.harden?.(); world.stage.reset?.(); m = null
    },
    // when the others in the hall have jumped back up. Their bodies make room for two new ones
    async alone() { const { guests } = world; if (!guests?.live?.size) return; for (let i = 0; i < 12 && guests.live.size; i++) await new Promise((go) => setTimeout(go, 80)); if (world.light) guests.drop(); else guests.clear() },
    // a finger on a name instead of keys
    tap(side, bit) { tapped[side] |= bit },
    act: (name, data) => flow.act(name, data),
    // one picture. real: seconds since the last one, at most a twentieth, so that nobody jumps after a stop. gap: how long it truly was
    tick(real, gap = real) {
      const { place, kind } = this.flow || {}; world.room = this.paused || place !== 'fight' ? 2 : kind === 'training' || ['off', 'ready', 'between'].includes(m?.phase) ? 1 : 0; world.hold?.(!this.paused && (place === 'names' || (place === 'fight' && kind !== 'training' && kind !== 'world')))          // names: both are chosen and announced, the fight begins in a moment. The choice itself is 'select'. The open world is no fight
      const blind = !still && quality.looking; keep(() => input.update?.()); if (still) keep(() => ui.update?.(real)); else quality.tick(gap, this.paused || !m || ['off', 'ready', 'between'].includes(m.phase), !!world.awaited || !!arenas.wish || (world.laying > 0 && world.room !== 0)); if (!still && !flow.net && !this.paused && ++quiet % 5 === 0 && (flow.place === 'names' || (flow.place === 'fight' && m?.phase === 'between'))) safe(() => world.kindle?.()); if (tired && this.flow?.place === 'title') { tired = false; safe(() => ui.toast?.('Slow? Settings has a light picture', 4)) }          // picture by picture the interface has no clock of its own
      visit?.tick(!this.paused && flow.playing && m?.phase === 'fight')
      if (this.paused) { finger = 0; keep(() => flow.update(real)); keep(signs); if (dirty || ++idle % 12 === 0) { dirty = false; keep(() => (flow.strolls ? stroll(0, 0) : world.update(m, left / DT, 0, 0, 0, cinema.over))); keep(() => world.render()) } return }          // a scene keeps its poses while the game waits
      keep(() => flow.clock(real)); if (flow.place === 'names') { const keys = input.read(0) | input.read(1) | finger; finger = 0; keep(() => flow.hurry(keys, real)) } else if (cinema.own && m.phase !== 'off') { const keys = input.read(0) | input.read(1) | finger; finger = 0; keep(() => flow.hurry(keys, real)) }          // the rules wait and see no keys
      // held: a blow stops both. A scene with its own clock does not wait for that
      const net = flow.net
      const held = m.stop > 0 && !cinema.own, bent = held ? 1 : pace.update(real), k = net ? 1 : flow.lesson ? flow.lesson.speed : held ? 1 : cinema.own ? cinema.pace : bent * cinema.pace; left = Math.min(left + real * k, DT * 5)
      // when the rules themselves cannot go on, the fight ends and the title comes. When that happens behind the title, the picture stands still there and the menu still works
      if (!stuck && !keep(net ? () => onlineSteps(net, real) : steps)) { stuck = true; if (flow.place !== 'title') keep(() => flow.title()) }
      if (Math.abs(k - heard) > .02 || (k === 1 && heard !== 1)) { heard = k; safe(() => audio.slow?.(k)) }
      const dt = m.stop > 0 && !cinema.own ? 0 : real * k
      const side = (f) => {
        const role = m.online ? (f.side === flow.side ? 'YOU' : 'RIVAL') : ROLES[flow.kind]?.[f.side]
        const key = f.meter >= 3 && role && role !== 'CPU' && role !== 'RIVAL' ? input.label(m.online ? 0 : f.side, 'T', input.deviceFor?.(m.online ? 0 : f.side)) : ''
        const picked = world.cast[f.side].id || f.kit
        return { who: picked, name: FIGHTERS[picked]?.name ?? f.d.name, hp: f.hp / (f.max || 1), meter: f.meter, wins: Math.min(f.wins, 9), role, key }
      }
      keep(() => arenas.update()); keep(() => flow.update(real)); keep(() => hall.update(real, m)); keep(() => cinema.update(dt, real, m, left / DT)); keep(() => { if (world.director) world.director.aside = flow.place === 'title' ? 1 : 0; world.others = flow.others; if (world.guests) world.guests.most = world.light ? 1 : (few = quality.k < .85 || few && quality.auto) ? 2 : 4; if (flow.strolls) return stroll(dt, real); world.update(m, left / DT, dt * 60, dt, real, cinema.over); world.fx.shots(m.shots, m.stop > 0 ? 1 : left / DT) })
      keep(signs); keep(() => ui.hud.set({ time: m.time == null ? m.limit : m.time / 60, round: m.round || 1, training: m.training, localSide: m.online ? flow.side : 0, p1: side(m.f[0]), p2: side(m.f[1]) })); safe(() => audio.update?.(m, real, world.stage)); if (!blind || !drawn) { drawn = true; keep(() => world.render()) } keep(() => boxes.draw(m))
    },
  }
  // Carry a quick Up press through a confirmed launcher’s freeze to the first
  // actionable step. Record the held input itself so old tapes and AI stay unchanged.
  function controls(i) {
    const f = m.f[i], foe = m.f[1 - i]
    if (hands[i]) return hands[i].read(f, foe, m) | tapped[i]
    let keys = input.read(i) | tapped[i]
    if (m.phase === 'fight' && f.def?.chase && f.landed === 'hit' && foe.state === 'float' && !(keys & IN.D)) {
      if (m.stop > 0 && (keys & IN.U)) chase[i] = f.count
      if (chase[i] === f.count) keys |= IN.U
    } else chase[i] = null
    if (!m.stop) chase[i] = null
    return keys
  }
  function onlineSteps(net, real) {
    const side = flow.side
    net.input(input.active ? input.read(0) | tapped[side] : 0)
    tapped.fill(0); finger = 0
    left = DT * net.read(real, (a, b) => {
      flow.step(m, a, b)
      flow.record(a, b)
      m.step(a, b)
      flow.after(m)
    })
  }
  function steps() {
    while (left >= DT && !game.paused) {
      left -= DT; if (cinema.own && m.phase !== 'off') continue          // a scene with its own clock: the rules wait. Before the first round they only count, so that a button is heard and goes on
      const player = flow.player; let a = 0, b = 0
      if (player) { flow.step(m, 0, 0); [a, b] = player.keys() } else {
        a = controls(0); b = controls(1)
        if (flow.lesson) [a, b] = flow.lesson.inputs(a)
        if (flow.strolls) { a = flow.stroll(a); b = 0 } tapped.fill(0); flow.step(m, a | finger, b); finger = 0; flow.record(a, b)
      }
      m.step(a, b); flow.after(m)
    }
  }
  // the open world: I walk, the match below only knows my blows
  const here = {}
  function stroll(dt, real) {
    const { me } = flow, { was } = me, a = clamp(left / DT); Object.assign(here, me); for (const k of ['x', 'y', 'z']) here[k] = lerp(was[k], me[k], a); here.yaw = was.yaw + near(was.yaw, me.yaw) * a
    world.wander(m, here, a, dt * 60, dt, real); world.fx.shots([], 1)
  }
  // the names over the others, and what Space does
  function signs() {
    const d = flow.meets ? flow.look() : null; if (!ui.floor) return; if (d) for (const g of d.tags) { const p = world.guests?.head(g.g) || [0, 1.95, -2]; g.at = world.director.toScreen(...p) }
    ui.floor(d, input.device)
  }
  const boxes = createBoxes((x, y) => world.director.toScreen(x, y)), shots = createShots(world.director), hall = createHall({ events, crowd: (name, amount) => safe(() => world.stage.crowd?.(name, amount)) })
  // where a face stands in the picture, 0 left to 1 right. Nothing when it is not in it
  const face = (side) => { const p = world.where?.(side, 'head'); if (!p) return; const [x, y] = world.director.toScreen(p[0], p[1] + .08, p[2]); if (x > 0 && x < 1 && y > 0 && y < 1) return x }
  const flow = createFlow({ game, ui, audio, events, input, memory, shots, boxes, cinema, face }); game.flow = flow; if (ui) ui.onAction = flow.act
  // the picture belongs to nobody while the menus are open, and behind the names
  const arenas = game.arenas = createArenas({ world, cinema, audio, ui, match: () => m, free: () => ['title', 'select', 'names', 'lobby'].includes(flow.place) && !cinema.own && !cinema.active })

  // ---- the settings take effect where they belong. The interface knows five names for sound, the sound itself has more groups
  const LOUD = { master: ['master'], music: ['music'], effects: ['hits', 'place', 'crowd'], voices: ['voices'] }, apply = (key) => {
    if (LOUD[key]) for (const group of LOUD[key]) safe(() => audio.volume?.(group, settings[key]))
    else if (key === 'camera') world.director.calm = settings.camera; else if (key === 'quality') quality.choose(settings.quality); else if (key === 'rumble') input.rumble = settings.rumble; else if (key === 'hints') flow.hints.on = settings.hints && flow.teaches()
    else if (key === 'blood') { world.blood = settings.blood; if (world.fx) world.fx.gore = settings.blood; cinema.gore = settings.blood ? 1 : 0 }
  }
  if (!settings.sound) safe(() => audio.setMuted?.(true)); for (const k of [...Object.keys(LOUD), 'camera', 'quality', 'blood']) apply(k); memory.on(apply)

  // ---- who hears about what
  const power = (e) => POWER[e.kind] || .5; world.listen?.(events)          // bodies that snap, faces, and the jolt of the picture: view/feel.js, view/moods.js
  events.on('hit', (e) => {
    const p = power(e), attacker = m.f[e.by]
    const stormReady = m.phase === 'fight' && e.move === 'C' && attacker?.kit === 'ranger' &&
      attacker.links === 3 && attacker.landed === 'hit' && !m.shots.some(s => s.side === e.by && !s.gone)
    world.fx.hit({ ...e, stormReady, z: e.z ?? .1, power: p, who: m.f[e.side].d.presentation ?? m.f[e.side].who, presentation: m.f[e.by]?.d.presentation }); world.cast[e.side].body.hurt({ at: [e.x, e.y, 0], dir: e.dir || 1, power: p, kind: e.kind }); if (p > .5) world.director.blow(e.dir || 1, p); input.shake?.(e.side, p * .8, p, 60 + p * 110); if (p > .5) input.shake?.(e.by, p * .3, p * .5, 50) })
  events.on('block', (e) => { world.fx.block({ ...e, who: m.f[e.side].d.presentation ?? m.f[e.side].who, presentation: m.f[e.by]?.d.presentation }); input.shake?.(e.side, .1, .35, 45) }); events.on('parry', (e) => world.fx.parry({ ...e, presentation: m.f[e.by]?.d.presentation }))
  events.on('hit', (e) => { if (!e.scene && !e.last) world.director.combo?.(e.combo || 0, e.dir || 1) })
  events.on('slam', (e) => { world.fx.slam(e); world.stage.slam(e); world.director.quake(e.power) }); events.on('wall', (e) => { world.fx.wall({ ...e, power: 1 }); world.stage.wall({ side: e.dir, y: e.y, power: 3 }); world.director.quake(1) })
  // the skills of view/skills.js as the hand and the camera feel them
  events.on('petrify', (e) => { world.director.quake(.35); input.shake?.(e.side, .5, .8, 170) }); events.on('crumble', (e) => { if (/^(body|touched|shot)$/.test(e.why)) world.director.quake(.3) }); events.on('appear', (e) => input.shake?.(e.side, .15, .4, 60))
  events.on('land', (e) => world.fx.dust({ x: e.x, z: 0, dir: 0, power: e.heavy ? 1 : .4, kind: 'land' })); events.on('dash', (e) => world.fx.dust({ x: e.x, z: 0, dir: -e.dir, power: .6, kind: 'dash' })); events.on('burst', (e) => world.fx.burst(e)); events.on('shot', (e) => world.fx.shoot?.(e))
  // the camera leans into a counter or a crushing blow, and swings once around a falling body. The scenes do this themselves
  if (!cinema.scenes) {
    events.on('hit', (e) => { if ((e.counter || e.kind === 'crush') && e.dmg && !e.last) world.director.lean?.({ x: e.x, y: e.y, power: e.counter ? 1 : .7, time: .28, dir: e.dir || 0 }) })
    events.on('ko', (e) => { if (e.double) return; if (e.match && m.finishers) world.director.lean?.({ x: e.x, y: e.y, power: 1.5, time: 1.1, dir: 0 }); else world.director.knock?.({ body: () => { const f = m.f[e.side]; return [f.x, f.y + .8] }, dir: m.f[e.side].hitDir || 1, time: 2.6 }) })
  }
  events.on('combo', (e) => ui.hud.combo(e.side ? 'p2' : 'p1', e.hits, e.dmg)); events.on('slow', ({ why }) => pace.bend(why))

  // ---- the pause key, and a page that is left: the fight waits and is quiet
  const on = (target, what, fn) => target?.addEventListener?.(what, fn), win = globalThis.window, lost = () => { if (flow.net) { input.clear(); flow.net.input(0) } else flow.pause() }
  input.on?.('pause', () => (cinema.own ? flow.leave() : game.paused ? flow.resume() : flow.pause())); on(win, 'keydown', (e) => { if (e.code === 'Backspace') flow.hints.close() }); on(win, 'pointerdown', () => { finger = FINGER })
  on(page, 'visibilitychange', () => { if (page.hidden) { flow.hide(); lost() } else flow.wake() }); on(win, 'online', () => flow.wake()); on(win, 'pagehide', () => { flow.hide(); if (flow.connected) flow.title(); else lost() }); if (!still) on(win, 'blur', () => (flow.meets ? input.clear() : lost()));          // the open world goes on behind another window, so that a challenge can still be seen
  on(world.gl?.domElement, 'webglcontextlost', lost)
  if (globalThis.window) window.replay = (tape) => flow.loadReplay(tape ?? flow.tape)
  return game
}
export { IN }
