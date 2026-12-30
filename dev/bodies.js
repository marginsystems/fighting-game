// Any two fighters of the roster in the real hall, in the poses that show a body, always the same picture for the same call: to compare a new body with an old one. It never makes a sound.
//   dev/bodies.html?still&pair=wren,mako&quality=low
//   await pair('bram', 'sable')   other bodies, without a new page
//   pose('jab')                   the camera of the game: idle jab kick crouch block face lying super (side 0 does it) and taken (side 1 does it to side 0)
//   near(0, 'face', { yaw: 60 })  a close look at one of them: face head chest back hands legs boots body. yaw 0: from the camera, 90: from the front. hurt: after so many blows, wet: 0 to 1. The first picture after a jump of the camera is soft: ask twice, with t: 41 the second time
//   facts()                       what the bodies are made of, and how many programs the graphics card holds
import { createEvents } from '../src/events.js'
import { createWorld } from '../src/view/world.js'
import { createGame } from '../src/game/game.js'
import { IN } from '../src/sim/match.js'
import { chance } from '../src/math.js'

const ask = new URLSearchParams(location.search), canvas = document.getElementById('view'), events = createEvents(), held = [0, 0], RAD = Math.PI / 180
const quiet = new Proxy(function () {}, { get: (t, k) => (k === 'then' || typeof k === 'symbol' ? undefined : quiet), apply: () => undefined })
let world, game, ids = ask.get('pair')?.split(',') || ['sable', 'mako'], seen = null
const VIEWS = { face: ['head', [.02, .08, 0], .62, 30], head: ['head', [0, .06, 0], .95, 30], chest: ['chest', [0, .05, 0], 1.25, 32], back: ['chest', [0, .05, 0], 1.3, 32], waist: ['root', [0, .05, 0], 1.2, 32], hands: ['handR', [0, 0, 0], .6, 30], legs: ['shinR', [0, .12, 0], 1.5, 32], boots: ['footR', [0, .08, 0], .8, 30], body: ['root', [0, -.02, 0], 3.4, 32] }

// pictures that nobody looks at are not drawn, only the last two: the blur of fast limbs needs the one before
function film(n = 1, seen = 2) { const draw = world.render; for (let i = 0; i < n; i++) { world.render = i < n - seen ? () => {} : draw; game.tick(1 / 60) } world.render = draw; return game.match.f.map((f) => `${f.state} ${f.move || ''} ${Math.round(f.hp)}`) }
function fresh(gap = 1.3) {
  seen = null; world.director.stop?.(0); game.cinema.stop(0); Math.random = chance(5); held[0] = held[1] = 0; game.begin({ who: ids }); const m = game.match; m.start(1); m.fight()
  m.f.forEach((f, i) => { f.x = f.prevX = (i ? 1 : -1) * gap / 2; f.face = i ? -1 : 1 }); world.cast.forEach((h, i) => { h.face = m.f[i].face }); world.reset(m); return m
}
// one side strikes, the picture stops `after` steps behind the moment it lands
function strike(side, move, { guard = 0, after = 1, gap } = {}) {
  const run = (n) => { let hit = false; const m = fresh(1), f = m.f[side], o = m.f[1 - side], box = f.d.moves[move].hits[0]?.box, off = ['hit', 'block'].map((e) => events.on(e, () => { hit = true })), wide = gap ?? Math.max(.75, box[2] * .82); m.f.forEach((g, i) => { g.x = g.prevX = (i ? 1 : -1) * wide / 2 }); film(24, 0); m.begin(f, move); let k = 0; for (; n === undefined ? !hit && k < 90 : k < n; k++) { if (guard) held[1 - side] = o.face > 0 ? IN.L : IN.R; film(1, 0) } off.forEach((x) => x()); held[1 - side] = 0; return k }
  const lands = run(); run(lands); return film(after + 1)
}
const POSES = {
  idle: () => { fresh(); return film(60) },
  jab: (s) => strike(s, 'A'), kick: (s) => strike(s, 'C'), block: (s) => strike(1 - s, 'B', { guard: 1, after: 4 }), face: (s) => strike(1 - s, 'A', { after: 5 }),
  crouch: (s) => { fresh(); held[s] = IN.D; const r = film(40); held[s] = 0; return r },
  lying: (s) => { for (const move of ['dC', 'dB', 'C', 'fS']) { strike(1 - s, move, { after: 1 }); for (let k = 0; k < 160 && game.match.f[s].state !== 'down'; k++) film(1, 0); if (game.match.f[s].state === 'down') break } return film(8) },
  super: (s, t = 84) => { const m = fresh(1.2); film(10, 0); m.f[s].meter = 3; held[s] = IN.T; film(1, 0); held[s] = 0; for (let k = 0; k < 200 && !game.cinema.active; k++) film(1, 0); for (let k = 0; k < 2000 && game.cinema.now() && game.cinema.now().t < t; k++) film(1, 0); const now = game.cinema.now(); film(2); return now ? [now.id, +now.t.toFixed(1)] : 'no scene' },
}
POSES.taken = (s, t) => POSES.super(1 - s, t)

function near(side, view = 'body', { yaw = 0, pitch = 4, d, fov, clip = 'idle', t = 40, pic, face, x = 3, hurt = 0, wet = 0 } = {}) {
  const [bone, off, dist, lens] = VIEWS[view], m = fresh(), h = world.cast[side], over = [0, 1].map((i) => ({ name: 'idle', t: 40 + i * 50, key: 'near' + i, blend: 0, y: 0, x: i === side ? 0 : (i ? 1 : -1) * x, ...(i === side ? { name: clip, t, key: 'near' + clip + t, ...(pic === undefined ? {} : { pic }) } : {}) }))
  const place = (n) => { m.f.forEach((f, i) => { f.x = f.prevX = over[i].x }); for (let k = 0; k < n; k++) { if (face) h.body.face(...face); world.update(m, 1, 1, 1 / 60, 1 / 60, over) } }; seen = { eye: [0, 1, 5], at: [0, 1, 0], fov: 32, roll: 0 }; world.director.film(() => seen, 0); place(8)
  for (let k = 0; k < hurt; k++) { const b = ['head', 'chest', 'head', 'chest', 'chest'][k % 5], p = h.body.where(b); h.body.hurt({ at: [p[0], p[1] + [.02, .10, -.04, -.06, .02][k % 5], p[2] + [.05, .08, -.05, -.10, .02][k % 5]], dir: -h.face, power: .95, kind: 'heavy' }); place(14) } if (hurt) place(150); if (wet) { h.body.soak(wet); place(2) }
  const p = h.body.where(bone), a = [p[0] + off[0] * h.face, p[1] + off[1], p[2] + off[2]], D = d || dist, X = yaw * RAD, Y = pitch * RAD
  seen = { eye: [a[0] + Math.sin(X) * Math.cos(Y) * D * h.face, Math.max(.05, a[1] + Math.sin(Y) * D), a[2] + Math.cos(X) * Math.cos(Y) * D], at: a, fov: fov || lens, roll: 0 }; place(2); world.post.motion?.cut(); world.render(); world.render(); return p.map((q) => +q.toFixed(3))
}
window.ready = (async () => {
  world = await createWorld({ canvas, quality: ask.get('quality') || 'high', pair: ids }); game = createGame({ world, ui: quiet, audio: quiet, events, input: { read: (i) => held[i], keys: () => ({}), label: () => '' } }); 
  world.size(innerWidth, innerHeight, 1); fresh(); film(2)
  Object.assign(window, {
    world, game, film, near, pose: (name, side = 0, t) => POSES[name](side, t),
    pair: async (a, b) => { const apply = await world.preparePair([a, b]); if (!apply()) throw new Error('another pair came in between'); ids = [a, b]; fresh(); film(2); return ids },
    facts: () => ({ programs: world.gl.info.programs.length, own: ids.map((id) => world.gl.info.programs.filter((p) => p.cacheKey.includes('fighter ') && p.cacheKey.includes(' ' + id)).length), bodies: world.cast.map((h) => ({ id: h.id, parts: h.body.parts.map((p) => `${p.name}:${p.geometry.index.count / 3}`).join(' '), eyes: h.body.eyes.map((e) => [...e.mid, e.r].map((v) => +v.toFixed(4))), lids: h.body.lids.map((l) => (l ? `${l.from.toFixed(2)}..${l.to.toFixed(2)}` : 'none')).join(), joints: h.body.count })) }),
  }); return true
})()
