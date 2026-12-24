// Plays any scene from any frame, for either side. Address: dev/cinema.html?scene=lastlight&side=0&x=-.6&gap=1.2 (add &still for pictures, &clay for bright bodies that show the poses). It never makes a sound
// Keys: space stops and goes on, arrow left and right one picture, R again, S the other side. In the console and for sheets: at('lastlight', 84), step(.25), film(3)
import { createEvents } from '../src/events.js'
import { createWorld } from '../src/view/world.js'
import { createUI } from '../src/ui/index.js'
import { createGame } from '../src/game/game.js'
import { FIGHTERS } from '../src/sim/moves.js'
import { IN } from '../src/sim/match.js'
import { clay } from './clay.js'

const ask = new URLSearchParams(location.search), events = createEvents(), silent = new Proxy({}, { get: (_, n) => (n === 'muted' ? true : () => {}) }), RULES = { lastlight: 'T', steelmill: 'T', throwSable: 'G', throwMako: 'G' }, WHO = { cuts: 'sable', gears: 'sable', breaker: 'mako', furnace: 'mako', enter_sable: 'sable', enter_mako: 'mako', win_sable: 'sable', win_mako: 'mako' }
window.ready = (async () => {
  const world = await createWorld({ canvas: document.getElementById('view'), quality: ask.get('quality') || 'high' }), draw = world.render.bind(world), keys = [0, 0]
  if (ask.has('clay')) clay(world)
  // until the hall is there: something for metal and drops to reflect
  if (!world.scene.environment) { const { RoomEnvironment } = await import('three/examples/jsm/environments/RoomEnvironment.js'), THREE = await import('three'), pm = new THREE.PMREMGenerator(world.gl); world.scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; world.scene.environmentIntensity = .55 }
  const game = createGame({ world, ui: createUI(document.getElementById('ui'), {}), audio: silent, events, input: { read: (i) => keys[i], label: () => '', dispose() {} } }), say = document.getElementById('say')
  const fit = () => world.size(innerWidth, innerHeight, Math.min(devicePixelRatio || 1, 1.5)); fit(); addEventListener('resize', fit); let on = !ask.has('still'), now = [ask.get('scene') || 'lastlight', +(ask.get('side') || 0)]
  let seen = false; const tick = (show, real = 1 / 60) => { world.render = show ? draw : () => {}; if (show && !seen) world.post?.motion?.cut?.(); seen = show; game.tick(real); const s = game.cinema.now(); say.textContent = s ? `${s.id} ${s.t.toFixed(1)} / ${s.len}   shot ${s.shot + 1}   ${s.real.toFixed(2)} s` : game.match?.phase }
  // both stand ready, then the real move starts the scene, so that the way in is the one of the game. side 1: the one who does it stands on the right
  function start(id, side = 0, { x = +(ask.get('x') ?? -.6), gap = +(ask.get('gap') ?? 1.2), show = false } = {}) {
    now = [id, side]; const who = WHO[id] || Object.keys(FIGHTERS).find((w) => Object.values(FIGHTERS[w].moves).some((v) => v.cinema === id || v.hits.some((h) => h.cinema === id))) || 'sable', foe = who === 'sable' ? 'mako' : 'sable', key = RULES[id]
    keys[0] = keys[1] = 0; game.cinema.stop(0); game.begin({ who: side ? [foe, who] : [who, foe], rules: { rounds: 1e9 } }); const m = game.match; m.start(1); m.fight(); const face = side ? -1 : 1, by = side, f = m.f[by], o = m.f[1 - by]; f.x = f.prevX = x * face; o.x = o.prevX = (x + gap) * face; f.face = face; o.face = -face; world.reset(m); for (let k = 0; k < 20; k++) tick(false)
    if (key) { f.meter = 3; keys[by] = IN[key]; tick(show); keys[by] = 0; if (!show) for (let k = 0; k < 200 && !game.cinema.active; k++) tick(false) } else { if (id.startsWith('win_')) { m.winner = by; m.fall(o, face, 1.6); for (let k = 0; k < 110; k++) tick(false) } game.cinema.play(id, by, m) }
    return game.cinema.active
  }
  const blur = +(ask.get('blur') || 1); window.start = start; window.film = (n = 1) => { for (let k = 0; k < n; k++) tick(k > n - 1 - blur); return where() }; window.step = (sec) => film(Math.max(1, Math.round(sec * 60)))
  const where = () => { const s = game.cinema.now(); return s ? [s.id, +s.t.toFixed(1), 'shot', s.shot + 1, +s.real.toFixed(2)] : [game.match?.phase, game.match?.f.map((f) => f.state)] }
  // from the start of a scene to one of its frames
  window.at = (id, frame = 0, side = now[1], o) => { const s = game.cinema.now(); if (!s || s.id !== id || s.t > frame || o || now[1] !== side) start(id, side, o); for (let k = 0; k < 3000 && game.cinema.now() && game.cinema.now().t < frame; k++) tick(false); return film(1) }
  Object.assign(window, { world, game, events }); addEventListener('keydown', (e) => { if (e.code === 'Space') on = !on; if (e.code === 'ArrowRight') film(1); if (e.code === 'KeyR') start(...now, { show: true }); if (e.code === 'KeyS') start(now[0], 1 - now[1], { show: true }) })
  start(...now); film(1); if (ask.has('still')) return true
  let last = performance.now(); const loop = (t) => { if (on) tick(true, Math.min(.05, (t - last) / 1000)); last = t; requestAnimationFrame(loop) }; requestAnimationFrame(loop); return true
})()
