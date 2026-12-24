// Test page of the hit effects: the real game with two fighters that do what a key says, one key for every call.
//   dev/fx.html              one key for every call, Space makes time slower
//   dev/fx.html?still        nothing runs by itself. For pictures: await strike('mako', 'C'), then film(1) for each picture of a row
import * as THREE from 'three'
import { createEvents } from '../src/events.js'
import { createWorld } from '../src/view/world.js'
import { createGame } from '../src/game/game.js'
import { IN } from '../src/sim/match.js'

const ask = new URLSearchParams(location.search), canvas = document.getElementById('view'), events = createEvents(), held = [0, 0]
// screens and sound are not needed here: a stand-in that takes every call
const quiet = new Proxy(function () {}, { get: (t, k) => (k === 'then' || typeof k === 'symbol' ? undefined : quiet), apply: () => undefined })
let world, game, pair = ask.get('pair')?.split(',') || ['mako', 'sable'], slowest = 1


// a hall of our own with the light that docs/LOOK.md plans for the foundry, so that effects can be judged while the stage is being built: dark steel plates, a hard key from the front left, molten steel pouring behind the middle, a cool moon through the roof. ?stage shows the real stage instead
function hall() {
  const g = new THREE.Group(), c = document.createElement('canvas'), k = c.getContext('2d'); c.width = c.height = 1024; k.fillStyle = '#4b4b4d'; k.fillRect(0, 0, 1024, 1024); let q = 7; const r = () => ((q = (q * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < 9000; i++) { const v = 48 + r() * 66 | 0; k.fillStyle = `rgba(${v},${v},${v},.10)`; const w = 2 + r() * 40; k.fillRect(r() * 1024, r() * 1024, w, 1 + r() * 3) } for (let i = 0; i < 260; i++) { k.fillStyle = `rgba(14,13,12,${.05 + r() * .12})`; k.beginPath(); k.ellipse(r() * 1024, r() * 1024, 10 + r() * 90, 6 + r() * 40, r() * 3, 0, 7); k.fill() }
  k.strokeStyle = 'rgba(9,9,9,.9)'; k.lineWidth = 5; for (let i = 0; i <= 2; i++) { k.strokeRect(-4 + i * 512, -4, 512, 1032); k.strokeRect(-4, -4 + i * 512, 1032, 512) } k.fillStyle = 'rgba(16,16,16,.9)'; for (let x = 0; x < 2; x++) for (let y = 0; y < 2; y++) for (const [a, b] of [[30, 30], [482, 30], [30, 482], [482, 482]]) { k.beginPath(); k.arc(x * 512 + a, y * 512 + b, 7, 0, 7); k.fill() }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(12, 7); t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace; const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 24).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: t, color: 0xffffff, roughness: .78 })); floor.receiveShadow = true
  const w = document.createElement('canvas'), o = w.getContext('2d'); w.width = 1024; w.height = 512; o.fillStyle = '#232324'; o.fillRect(0, 0, 1024, 512); o.filter = 'blur(7px)'; for (let i = 0; i < 40; i++) { const v = 22 + r() * 40 | 0; o.fillStyle = `rgb(${v},${v},${v})`; o.fillRect(r() * 1024, 60 + r() * 260, 12 + r() * 60, 420) } for (let i = 0; i < 7; i++) { o.fillStyle = 'rgba(150,160,172,.30)'; o.fillRect(70 + i * 132, 46, 74, 92) }
  o.filter = 'none'; const glow = o.createRadialGradient(512, 330, 10, 512, 330, 330); glow.addColorStop(0, 'rgba(246,186,124,.42)'); glow.addColorStop(.35, 'rgba(206,140,88,.13)'); glow.addColorStop(1, 'rgba(150,100,60,0)'); o.fillStyle = glow; o.fillRect(0, 0, 1024, 512); o.filter = 'blur(3px)'; for (let i = 0; i < 12; i++) { o.fillStyle = `rgba(255,${150 + r() * 60 | 0},84,.75)`; o.beginPath(); o.arc(r() * 1024, 210 + r() * 150, 2 + r() * 5, 0, 7); o.fill() }
  const b = new THREE.CanvasTexture(w); b.colorSpace = THREE.SRGBColorSpace; const back = new THREE.Mesh(new THREE.PlaneGeometry(34, 13).translate(0, 5, -9), new THREE.MeshBasicMaterial({ map: b, color: 0xffffff })), pour = new THREE.Mesh(new THREE.CylinderGeometry(.03, .05, 1.9, 10).translate(.35, 1.9, -8.6), new THREE.MeshBasicMaterial({ color: new THREE.Color(4.4, 2.5, 1.1) }))
  const key = new THREE.DirectionalLight(0xfff1e2, 3.4), heat = new THREE.DirectionalLight(0xffb274, 2.0), roof = new THREE.DirectionalLight(0xd5e0ec, 1.7), sky = new THREE.HemisphereLight(0xb4bac2, 0x4a4038, .55); key.position.set(-4, 7, 6); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -7, right: 7, top: 5, bottom: -3, near: 1, far: 24 }); heat.position.set(2.5, 2.6, -7); roof.position.set(-5, 6, -6)
  g.add(floor, back, pour, key, heat, roof, sky); return g
}

// a fresh match with both at a distance that suits the move
function place(a, b, gap = 1.1, at = 0) {
  game.begin({ who: pair }); const m = game.match; m.start(1); m.fight(); held[0] = held[1] = 0
  m.f.forEach((f, i) => { f.x = f.prevX = at + (i ? 1 : -1) * gap / 2; f.face = i ? -1 : 1; f.hp = f.ghost = f.max }); world.cast.forEach((h, i) => { h.face = m.f[i].face }); world.director.reset(m.f[0], m.f[1]); return m
}
// n pictures further. Only the last two are drawn (the blur of fast limbs needs the one before), so a long row does not wait for pictures that nobody looks at. One dot is read back, so that the answer comes when the picture is really there
const dot = new Uint8Array(4), film = (n = 1, show = 2) => { const render = world.render, g = world.gl.getContext(); for (let i = 0; i < n; i++) { world.render = i < n - show ? () => {} : render; game.tick(1 / 60) } world.render = render; if (show && ask.has('still')) g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, dot); return game.match.f.map((f) => [f.state, f.move, Math.round(f.hp)]) }

/* One side (0 left, 1 right) does a move, time runs until something happens to the other (or `until` comes), and stops at the first picture of it.
   gap: metres between them, at: where on the floor, guard: 'back' to block, 'parry' to turn it aside, dead: the blow ends the round, counter: the other was striking too, air: the other hangs in the air */
async function strike(who, move, how = {}) { const n = act(who, move, how, 0); return act(who, move, how, n) }                       // once unseen, to learn when it lands, then with its last two pictures drawn
function act(who, move, { gap, at = 0, guard, dead, counter, air, until = ['hit', 'block', 'parry'], ahead = 0, max = 90 }, known) {
  const side = pair.indexOf(who), d = game.match.f[side].d.moves[move], box = d.hits?.[0]?.box; gap ??= box ? Math.max(.75, box[2] * .82) : 2.4; const m = place(0, 0, gap, at), f = m.f[side], o = m.f[1 - side]
  if (dead) o.hp = 1; if (d.air) { f.go('jump'); f.y = f.prevY = .55; f.vy = 1.2; f.top = .8 } if (air) { o.go('float'); o.y = o.prevY = .9; o.vy = o.vy0 = 1.5; o.top = 1 }
  let done = false; const off = until.map((n) => events.on(n, () => { done = true })); m.begin(f, move); film(1, 0); if (counter) { m.begin(o, 'C'); o.f = 0 }
  const from = d.hits?.[0]?.from ?? 14, back = o.face > 0 ? IN.L : IN.R
  let i = 0; for (; i < max && !done; i++) { if (guard === 'back' || guard === 'parry' && f.f >= from - 3) held[1 - side] = back | (d.hits?.[0]?.level === 'low' ? IN.D : 0); film(1, known && i >= known - 2 ? 1 : 0) } for (const x of off) x(); held[1 - side] = 0; if (!known) return Math.max(i, 1); if (ahead) film(ahead)
  return done ? m.f.map((x) => [x.state, x.move, Math.round(x.hp)]) : 'nothing happened'
}
// no fighters in the way: only the effect, for a close look
const alone = (on = true) => { world.cast.forEach((h) => { h.body.group.visible = !on }); return on }

// a camera of our own for a close look. look() gives it back to the game
const look = (at, d = 3, yaw = 0, pitch = 2) => { const c = world.director; if (at) c.play([[0, { at, d, yaw, pitch }]]); else c.stop(0) }

// how much of the picture the effects cover right now, 0..1: the same picture with and without them, compared on a grid of 192 x 108
const cover = () => {
  const c = cover.c ??= Object.assign(document.createElement('canvas'), { width: 192, height: 108 }), k = c.getContext('2d', { willReadFrequently: true }), see = (on) => { world.fx.group.traverse((o) => { if (o.isMesh) { if (on) o.layers.mask = o.userData.see; else { o.userData.see = o.layers.mask; o.layers.set(31) } } if (o.isPointLight) { if (on) o.intensity = o.userData.was; else { o.userData.was = o.intensity; o.intensity = 0 } } }); world.render(); k.drawImage(canvas, 0, 0, 192, 108); return k.getImageData(0, 0, 192, 108).data }
  const a = see(false), b = see(true); let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 18) n++; return +(n / (192 * 108)).toFixed(3)
}

const POINT = { x: .3, y: 1.35, dir: 1, side: 1, by: 0, level: 'high' }, KEYS = {
  1: ['light', () => strike('sable', 'A')], 2: ['solid', () => strike('mako', 'A')], 3: ['heavy', () => strike('mako', 'B')], 4: ['crush', () => strike('mako', 'C')], 5: ['chain', () => strike('mako', 'S', { gap: 1.7 })], 6: ['kick', () => strike('sable', 'C')], 7: ['launch', () => strike('mako', 'dC')], 8: ['wall', () => strike('mako', 'fS', { at: 3.6, until: ['wall'] })], 9: ['slam', () => strike('mako', 'jC')], 0: ['knock-out', () => strike('mako', 'B', { dead: true })],
  b: ['block', () => strike('mako', 'B', { guard: 'back' })], p: ['parry', () => strike('mako', 'B', { guard: 'parry' })], c: ['counter', () => strike('sable', 'C', { counter: true })], a: ['armour', () => world.fx.hit({ ...POINT, kind: 'heavy', armor: true })], k: ['blades', () => strike('sable', 'S', { until: ['shot'] })], w: ['floor wave', () => strike('mako', 'dS', { gap: 2.6, until: ['shot'] })], u: ['burst', () => world.fx.burst({ x: 0, y: 1.2 })],
  l: ['land', () => world.fx.dust({ x: 0, power: 1, kind: 'land' })], d: ['dash', () => world.fx.dust({ x: 0, dir: -1, power: .6, kind: 'dash' })], q: ['blood', () => world.fx.blood({ at: [.3, 1.4, .1], dir: 1, power: 1 })], e: ['sweat', () => world.fx.sweat({ at: [.3, 1.4, .1], dir: 1, power: 1 })],
  m: ['beam', () => world.fx.beam([-1.4, .4, 0], [1.2, 1.9, 0])], f: ['fire', () => world.fx.fire([0, .1, -.2], { seconds: 3 })], t: ['steam', () => world.fx.steam([-1, .3, 0], [.5, 1, 0], { seconds: 2 })], s: ['sparks', () => world.fx.sparks([0, 1, 0], [.6, 1, .2], 1, 2)], r: ['rain, hangs, off', () => { const n = KEYS.r.n = ((KEYS.r.n || 0) + 1) % 3; if (n) world.fx.rain(n - 1, { amount: 1, red: 0 }); else world.fx.rain(false) }], g: ['blood on, low, off', () => { const n = KEYS.g.n = ((KEYS.g.n || 0) + 1) % 3; world.fx.gore(['full', 'low', 'off'][n]) }], x: ['clean', () => world.fx.clear(true)],
}
window.ready = (async () => {
  world = await createWorld({ canvas, quality: ask.get('quality') || 'high', pair }); await world.fx.ready; if (!ask.has('stage')) { world.stage.group.visible = false; world.scene.add(hall()) }
  game = createGame({ world, ui: quiet, audio: quiet, events, input: { read: (i) => held[i], keys: () => ({}), label: () => '' } }); game.begin({ who: pair })
  // trails of fast limbs, until the game itself tells them
  const update = world.update.bind(world); world.update = (m, a, df, dt, real, over) => { const v = update(m, a, df, dt, real, over); if (!ask.has('nolimb')) world.cast.forEach((h, i) => world.fx.follow(i, (b) => h.body.where(b), dt)); for (const f of m.f) if (f.def?.lash) world.fx.lash(f.f >= f.def.lash[0] && f.f <= f.def.lash[1], world.where(f.side, 'handR'), [f.x + f.face * 2.0, f.y + 1.15 + Math.sin(f.f * .5) * .25, .1]); return v }
  const lit = world.stage.update.bind(world.stage); world.stage.update = (dt, real, how) => lit(dt, real, { ...how, flashes: world.fx.flashes })          // the place is lit by a blow, until world.js tells it
  const fit = () => world.size(innerWidth, innerHeight, Math.min(devicePixelRatio || 1, 1.5)); fit(); addEventListener('resize', fit); place(0, 0, 1.3)
  Object.assign(window, { THREE, game, world, events, strike, film, place, alone, look, cover, call: (k) => KEYS[k][1](), fx: world.fx, info: () => { const n = world.gl.info; let calls = 0; world.fx.group.traverse((o) => { if (o.isMesh && o.visible) calls++ }); return { calls, all: n.render.calls, programs: n.programs.length } } })
  if (ask.has('still')) { film(2); return true }
  document.getElementById('keys').innerHTML = Object.entries(KEYS).map(([k, v]) => `<b>${k}</b> ${v[0]}`).join(' &nbsp; ') + ' &nbsp; <b>Space</b> slower'
  addEventListener('keydown', (e) => { if (e.repeat) return; if (e.key === ' ') { slowest = slowest > .2 ? slowest / 2 : 1; return } KEYS[e.key.toLowerCase()]?.[1]() })
  let t0 = performance.now(); const loop = (t) => { game.tick(Math.min(.05, (t - t0) / 1000) * slowest); t0 = t; requestAnimationFrame(loop) }; requestAnimationFrame(loop); return true
})()
