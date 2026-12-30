// Close pictures of both fighters in the real hall, with the real light and the real last step (open it with ?still). It never makes a sound
// shot(0, 'face', { yaw: 20, clip: 'idle', t: 0 })   sheet([[0, 'face'], [0, 'hands', { yaw: 40 }], ...], { cols: 4 })   cost()
import { createEvents } from '../src/events.js'
import { createWorld } from '../src/view/world.js'
import { createGame } from '../src/game/game.js'

const ask = new URLSearchParams(location.search), canvas = document.getElementById('view'), paper = document.getElementById('sheet'), pen = paper.getContext('2d'), events = createEvents(), none = new Proxy(function () {}, { get: () => none, apply: () => none }), RAD = Math.PI / 180
const world = await createWorld({ canvas, quality: ask.get('quality') || 'high' }), game = createGame({ world, ui: none, audio: none, events, input: { read: () => 0, together: false } }); world.listen(events); game.begin({ who: world.cast.map((c) => c.who), hands: [0, 1].map(() => ({ read: () => 0 })) }); const m = game.match; m.start(1); m.fight()
// what to look at: joint, a little beside it, how far away, width of the lens
const VIEWS = { face: ['head', [.02, .08, 0], .62, 30], head: ['head', [0, .06, 0], .95, 30], chest: ['chest', [0, .05, 0], 1.25, 32], back: ['chest', [0, .05, 0], 1.3, 32], waist: ['root', [0, .05, 0], 1.2, 32], handR: ['handR', [0, 0, 0], .55, 30], handL: ['handL', [0, 0, 0], .55, 30], legs: ['shinR', [0, .12, 0], 1.5, 32], foot: ['footR', [0, .08, 0], .8, 30], body: ['root', [0, -.02, 0], 3.4, 32], fight: [null, [0, 1.05, 0], 5, 32] }
let seen = null, clock = 0
world.director.film(() => seen, 0)
function place({ x = [-.65, .65], poses = [], steps = 6, turn = false }) {
  const over = [0, 1].map((i) => ({ name: 'idle', t: 40 + i * 50 + clock, key: 'looks' + i, blend: 0, y: 0, ...poses[i], x: x[i] })); m.f.forEach((f, i) => { f.x = f.prevX = x[i]; f.face = (i ? -1 : 1) * (turn ? -1 : 1); f.y = f.prevY = 0 }); for (let k = 0; k < steps; k++) world.update(m, 1, 1, 1 / 60, 1 / 60, over)
}
// yaw 0: from the camera side, 90: from the front of the fighter, 180: from behind the ring. turn: both on the other side
window.shot = (who, view = 'body', { yaw = 0, pitch = 4, d, fov, clip, t, pic, alone = true, x, at: off, steps = 6, turn = false } = {}) => {
  const [bone, o, dist, lens] = VIEWS[view], h = world.cast[who], poses = []; if (clip) poses[who] = { name: clip, t: t ?? 0, ...(pic === undefined ? {} : { pic }) }; const spot = x || (alone ? (who ? [-6, 0] : [0, 6]) : [-.65, .65]).map((v) => (turn ? -v : v)); seen ||= { eye: [0, 1, 5], at: [0, 1, 0], fov: 32, roll: 0 }; place({ x: spot, poses, steps, turn })
  const p = bone ? h.body.where(bone) : [(spot[0] + spot[1]) / 2, 0, 0], a = [p[0] + (off || o)[0] * h.face, p[1] + (off || o)[1], p[2] + (off || o)[2]], D = d || dist, X = yaw * RAD, Y = pitch * RAD; seen = { eye: [a[0] + Math.sin(X) * Math.cos(Y) * D * h.face, Math.max(.05, a[1] + Math.sin(Y) * D), a[2] + Math.cos(X) * Math.cos(Y) * D], at: a, fov: fov || lens, roll: 0 }
  place({ x: spot, poses, steps: 2, turn }); world.post.motion?.cut(); world.render(); world.render(); return p.map((q) => +q.toFixed(3))
}
window.sheet = (list, { cols = 4, crop = 1 } = {}) => {
  const W = innerWidth, H = innerHeight, rows = Math.ceil(list.length / cols), w = W / cols, h = H / rows; paper.width = W; paper.height = H; paper.style.display = 'block'; document.querySelectorAll('b').forEach((b) => b.remove())
  list.forEach((s, i) => { shot(...s); const r = w / h, sw = Math.min(W, H * r) * crop, sh = sw / r; pen.drawImage(canvas, (W - sw) / 2, (H - sh) / 2, sw, sh, (i % cols) * w, Math.floor(i / cols) * h, w - 1, h - 1); const b = document.createElement('b'); b.textContent = `${world.cast[s[0]].who} ${s[1]} ${s[2]?.yaw ?? 0} ${s[2]?.clip || ''}`; b.style.left = (i % cols) * w + 3 + 'px'; b.style.top = Math.floor(i / cols) * h + 2 + 'px'; document.body.append(b) }); return list.length
}
window.plain = () => { paper.style.display = 'none'; document.querySelectorAll('b').forEach((b) => b.remove()) }
// milliseconds of the graphics card for one picture, with and without the fighters. Short runs that alternate, the best of each counts: another page may be using the card too
window.cost = async (n = 12, rounds = 14) => {
  const gl = world.gl.getContext(), px = new Uint8Array(4), show = (on) => { for (const h of world.cast) h.body.group.visible = on }, run = () => { gl.finish(); const t = performance.now(); for (let i = 0; i < n; i++) world.render(); world.gl.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return (performance.now() - t) / n }, best = [99, 99]
  for (let r = 0; r < rounds; r++) for (const k of [0, 1]) { show(!k); world.render(); best[k] = Math.min(best[k], run()); await new Promise((f) => setTimeout(f, 30)) } show(true); return { all: +best[0].toFixed(2), withoutFighters: +best[1].toFixed(2), fighters: +(best[0] - best[1]).toFixed(2) }
}
// puts another file of the same body in the place of a fighter, its takes stay: await swap(0, 'local/sable-body.glb')
window.swap = async (who, url) => {
  const h = world.cast[who], old = h.body, { loadActor, MocapBody } = await import('../src/fighter/mixamo.js'), { dressActor } = await import('../src/fighter/outfit.js'), start = performance.now()
  const actor = await loadActor('/' + url, { tall: old.actor.tall, takes: () => h.anim.takes }), read = performance.now(), body = await MocapBody.make(h.who, actor, h.anim, await dressActor({ who: h.who, renderer: world.gl, quality: old.quality })); old.group.parent.add(body.group); world.post.motion?.drop(old.group); old.dispose(); h.body = body; world.post.motion?.add(body.group); return { read: Math.round(read - start), made: Math.round(performance.now() - read), joints: actor.bones.length }
}
world.size(innerWidth, innerHeight, 1); shot(0, 'fight', { alone: false }); Object.assign(window, { world, game, m, THREE: await import('three') }); window.ready = true
