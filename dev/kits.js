// The moves of the kits, picture by picture, in the real hall: where a blow lands, whether the limb is there, and how one take goes over into the next. It never makes a sound.
//   dev/kits.html?still&quality=low     (the page is the sheet: --size 1560x1300)
//   blows('wren', 'mako', ['S', 'fS'])           per blow one row: the pictures around the moment it lands. side: 1 looks the other way, wall: 1 the other one stands at the wall
//   whole('wren', 'mako', ['S', 'fS'])           per move one row: from the stance through the move and back
//   Both return for every blow how far the limb is from the body, in metres: [ahead, up], and how low the feet are
import { createEvents } from '../src/events.js'
import { createWorld } from '../src/view/world.js'
import { createGame } from '../src/game/game.js'
import { EDGE, IN } from '../src/sim/match.js'
import { chance } from '../src/math.js'
import { nearest } from '../src/anim/mocap/apart.js'
import { limbs } from '../src/anim/mocap/aim.js'

const ask = new URLSearchParams(location.search), canvas = document.getElementById('view'), sheet = document.getElementById('sheet'), pen = sheet.getContext('2d'), events = createEvents(), held = [0, 0]
const quiet = new Proxy(function () {}, { get: (t, k) => (k === 'then' || typeof k === 'symbol' ? undefined : quiet), apply: () => undefined })
let world, game, ids = [], view = null, near = 0, eye = { yaw: 0, d: 4.6, y: .97 }, CELL = 260
const LAND = [-4, -1, 0, 3, 8, 14], STEP = 4

async function pair(a, b) { if (ids[0] === a && ids[1] === b) return; const apply = await world.preparePair([a, b]); if (!apply()) throw new Error('another pair came in between'); ids = [a, b] }
// the camera stands beside them, as far as the arms reach, and goes along with the one who strikes
function look() { const f = game.match.f, x = f[near].x + Math.max(-.8, Math.min(.8, (f[1 - near].x - f[near].x) / 2)), a = eye.yaw * Math.PI / 180; view = { eye: [x + Math.sin(a) * eye.d, eye.y + .25, Math.cos(a) * eye.d], at: [x, eye.y, 0], fov: 32, roll: 0 } }
function step(draw) { const f = world.render; if (!draw) world.render = () => {}; look(); game.tick(1 / 60); world.render = f; if (draw) { world.post.motion?.cut(); world.render() } }
function fresh(side, wall, gap) {
  near = side;   world.director.stop?.(0); game.cinema.stop(0); Math.random = chance(5); held[0] = held[1] = 0; game.begin({ who: ids }); const m = game.match, dir = side ? -1 : 1; m.start(1); m.fight(); const o = wall ? EDGE * dir : gap / 2 * dir, p = o - gap * dir
  m.f.forEach((f, i) => { f.x = f.prevX = i === side ? p : o; f.face = i === side ? dir : -dir; f.meter = 2 }); world.cast.forEach((h, i) => { h.face = m.f[i].face }); world.reset(m); look(); world.director.film(() => view, 0); for (let i = 0; i < 30; i++) step(); return m
}
// as far away as the move still reaches, so that the way it makes is seen as well
function far(f, o, d) { let x = (d.step || 0) + (d.hits[0]?.box[2] ?? d.reach ?? 1.2) + o.d.wide * .6; const end = d.hits[0]?.to ?? d.at?.[1] ?? 0; for (const [a, b, v] of d.drive || []) x += Math.max(0, Math.min(b, end) - a) * v / 60; return Math.min(2.6, Math.max(.8, x * .88)) }
const measure = (m, side) => { const h = world.cast[side], e = world.cast[1 - side], c = h.anim.clips[h.clip]; if (!c?.strikes?.length || !h.balls) return null; for (const x of [h, e]) x.balls.put(x.body.group.position.x, x.face); const n = nearest(h.balls, e.balls, m.f[side].face, limbs(c, m.f[side].hitDone - 1)); return n ? [+n[0].toFixed(3), +n[1].toFixed(3)] : null }
const feet = (h) => +Math.min(...['LeftToeBase', 'RightToeBase', 'LeftFoot', 'RightFoot'].map((b) => h.anim.P[h.anim.index.get(b)][1])).toFixed(3)

function put(col, row, text) {
  const s = Math.min(canvas.width, canvas.height); pen.drawImage(canvas, (canvas.width - s) / 2, (canvas.height - s) / 2, s, s, col * CELL, row * CELL, CELL - 2, CELL - 2); pen.font = '12px ui-monospace, monospace'; pen.fillStyle = '#000a'; pen.fillRect(col * CELL, row * CELL, pen.measureText(text).width + 8, 17); pen.fillStyle = '#fff'; pen.fillText(text, col * CELL + 4, row * CELL + 12)
}
// runs a move and hands every step to `each`. Returns the steps on which its blows landed, and on which it was over
function run(side, id, { wall, guard, gap }, each) {
  const m0 = game.match, d = m0.f[side].d.moves[id], m = fresh(side, wall, gap ?? far(m0.f[side], m0.f[1 - side], d)), f = m.f[side], o = m.f[1 - side], lands = [], off = ['hit', 'block', 'throw'].map((n) => events.on(n, () => { if (lands.at(-1) !== t) lands.push(t) })); let t = 0, over = 0
  each?.(0, m); m.begin(f, id)
  for (t = 1; t < 220; t++) { if (guard) { held[1 - side] = o.face > 0 ? IN.L : IN.R; o.backAt = -99 } step(!!each?.(t, m, true)); each?.(t, m); if (!over && f.id !== id && !m.cinema) over = t; if (over && t > over + 14) break }
  held[0] = held[1] = 0; off.forEach((x) => x?.()); return { lands, over }
}
const label = (kit, id, side, o, t) => `${kit} ${id}${side ? ' left' : ''}${o.wall ? ' wall' : ''} ${t}`
async function ready(kit, foe, side) { await pair(...(side ? [foe, kit] : [kit, foe])); game.begin({ who: ids }) }
let row = 0
const clear = (rows, cols, cell) => { CELL = cell; sheet.width = cols * CELL; sheet.height = rows * CELL; pen.fillStyle = '#222'; pen.fillRect(0, 0, sheet.width, sheet.height); row = 0 }

window.blows = async (kit, foe, list, { side = 0, keep = false, at = LAND, cell = 260, ...o } = {}) => {
  const out = {}; await ready(kit, foe, side); const jobs = list.map((id) => [id, run(side, id, o)]); if (!keep) clear(jobs.reduce((n, [, r]) => n + Math.max(1, r.lands.length), 0), at.length, cell)
  for (const [id, r] of jobs) {
    const moments = r.lands.length ? r.lands : [Math.round(r.over / 2)], said = out[id] = { lands: r.lands, over: r.over, gaps: [], feet: 9 }
    run(side, id, o, (t, m, before) => { const hits = moments.flatMap((l, i) => at.flatMap((x, c) => (l + x === t ? [[i, c, x]] : []))); if (before) return hits.length; if (moments.includes(t)) said.gaps.push(measure(m, side)); said.feet = Math.min(said.feet, feet(world.cast[side])); for (const [i, c, x] of hits) put(c, row + i, label(kit, id, side, o, `${x > 0 ? '+' : ''}${x} f${m.f[side].f.toFixed(0)}`)) }); row += moments.length
  }
  return out
}
window.whole = async (kit, foe, list, { side = 0, every = STEP, cols = 9, rows = 2, cell = 173, ...o } = {}) => {
  const out = {}; await ready(kit, foe, side); clear(list.length * rows, cols, cell)
  for (const id of list) { let low = 9; const r = run(side, id, o, (t, m, before) => { const n = t / every, on = t % every === 0 && n < cols * rows; if (before) return on; low = Math.min(low, feet(world.cast[side])); if (on && t) put(n % cols, row + Math.floor(n / cols), label(kit, id, side, o, `f${m.f[side].f.toFixed(0)}`)) }); out[id] = { ...r, low }; row += rows }
  return out
}
window.eye = (o) => Object.assign(eye, o)
window.ready = (async () => {
  const first = (ask.get('pair') || 'sable,mako').split(','); world = await createWorld({ canvas, quality: ask.get('quality') || 'high', pair: first }); ids = first; game = createGame({ world, ui: quiet, audio: quiet, events, input: { read: (i) => held[i], keys: () => ({}), label: () => '' } })
  world.size(400, 400, 1); game.begin({ who: ids }); game.match.start(1); game.match.fight(); step(true); Object.assign(window, { world, game }); return true
})()
