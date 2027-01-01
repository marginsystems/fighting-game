// Hit effects: what a blow looks like. Every layer lives in its own fixed pool on the graphics card; this file says which layers make which blow, how big they are and when they come.
import * as THREE from 'three'
import { chance, clamp, lerp, smooth } from '../math.js'
import { firm } from './pool.js'
import { Lamps } from './lamps.js'
import { Sparks } from './sparks.js'
import { Smoke, BURST, FLAME, ROLL, WISP } from './smoke.js'
import { Flash, CORE, FAN, GLINT, BEAM } from './flash.js'
import { Liquid, SWEAT, BLOOD } from './liquid.js'
import { Splash } from './splash.js'
import { Marks, BLOT, BURN, CRACK, WET, DUST, SPLAT, SCRAPE, SPLIT } from './marks.js'
import { Stones } from './stones.js'
import { Trails } from './trails.js'
import { Steel } from './steel.js'
import { Rain } from './rain.js'
import { Warp, SHOCK, PUNCH, BREATH } from './warp.js'
import { createLightning } from './lightning.js'
import { createFire, SIZE } from './fire.js'
import { Strokes } from './strokes.js'
import { createCraft, ARROW } from './craft.js'
import { Forge, createForge } from './forge.js'
import { Deck, createDeck } from './deck.js'
import { Coals, createCoals } from './coals.js'
import { createMatter, DUSTY, SOOT, ASH, STEAM, HIDE, GREY, PALE } from './matter.js'

// core, fan, jet, bend: metres. fine, long, slag, embers, sweat, blood, rags, dust: how many. speed: metres a second, life: how long its sparks live. lamp: candela, fade: how fast it dies
const BLOW = {
  light: { core: .25, fan: .80, fine: 46, long: 9, slag: 2, embers: 14, speed: 15, life: .45, sweat: 34, blood: 0, jet: .36, heat: 2.4, lick: .26, rags: 0, dust: 0, bend: .42, lamp: .48, fade: 20, power: .35 },
  solid: { core: .40, fan: 1.05, fine: 130, long: 24, slag: 10, embers: 80, speed: 20, life: .74, sweat: 70, blood: 4, jet: .82, heat: 3.0, lick: .42, rags: 5, dust: 4, bend: .68, lamp: .55, fade: 9, power: .6 },
  heavy: { core: .52, fan: 1.50, fine: 220, long: 44, slag: 24, embers: 150, speed: 32, life: 1.1, sweat: 130, blood: 13, jet: 1.50, heat: 3.6, rags: 9, dust: 9, bend: 1.25, lamp: 1.05, fade: 4.5, power: 1 },
  crush: { core: .64, fan: 1.70, fine: 250, long: 50, slag: 32, embers: 190, speed: 34, life: 1.2, sweat: 140, blood: 17, jet: 1.80, heat: 4.2, rags: 11, dust: 11, bend: 1.6, lamp: 1.15, fade: 4.5, power: 1.2 },
  lash: { core: .14, fan: .60, fine: 64, long: 10, slag: 4, embers: 8, speed: 18, life: .6, sweat: 16, blood: 3, jet: .32, heat: .7, rags: 1, dust: 0, bend: .42, lamp: .34, fade: 16, power: .4 },
  fire: { core: .34, fan: .55, fine: 54, long: 6, slag: 6, embers: 110, speed: 14, life: .8, sweat: 30, blood: 0, jet: .50, heat: 3.6, lick: .40, rags: 4, dust: 0, bend: .70, lamp: .60, fade: 8, power: .6 },          // a ball of fire: little steel in it, much that burns. The flames that flow around the body come from fire.js
}
// many blows in one scene: the smoke of each stays small, or the next one is not seen. But a scene holds a hard one up to half a second, three times as long as a fight does: its fire burns longer. The rules call all of them solid but the last one, so solid is hardly thinner there
const THIN = Object.fromEntries(Object.entries(BLOW).map(([k, b]) => [k, { ...b, jet: b.jet * (k === 'solid' ? .95 : k === 'crush' ? .85 : .68), rags: Math.round(b.rags * .35), dust: 0, lick: 0, embers: Math.round(b.embers * .6), stay: b.power < .6 ? 1.1 : 1.5 }]))
// what flies depends on what was struck: how much of each, how cold its sparks are, the colour of its dust
const STUFF = {
  skin: { sparks: .75, slag: .8, sweat: 1, blood: 1, cold: 0, tint: DUSTY }, leather: { sparks: .85, slag: 1, sweat: .35, blood: .3, cold: 0, tint: HIDE }, steel: { sparks: 1.35, slag: 1.3, sweat: .3, blood: 0, cold: .55, tint: GREY },
}
const WEARS = { ranger: { high: 'skin', mid: 'skin', low: 'leather' }, mako: { high: 'skin', mid: 'skin', low: 'leather' }, sable: { high: 'skin', mid: 'skin', low: 'steel' } }
const VOLT = [.30, .55, 1], HOT = [1, .66, .34], FIRE = [1, .44, .13], WHITE = [.80, .90, 1], AIR = 1          // AIR: how bright torn dust shows in the light that falls on it
const WIDE = { hand: .070, fore: .055, foot: .085, toe: .06, shin: .075, head: .10 }
// what sweeps the air: its end, the joint before it, and the tip behind its end (a bone, or metres), how many metres it usually sweeps, how thick it is. Legs first: while a leg strikes, the arms only keep the balance
const LIMBS = [['footR', 'shinR', 'toeR', .45, .08], ['footL', 'shinL', 'toeL', .45, .08], ['handR', 'foreR', .10, .27, .06], ['handL', 'foreL', .10, .27, .06]]
const LOW = .34          // a hip lower than that lies on the floor

export function createFx({ renderer, quality = 'high', base, paved } = {}) {
  if (globalThis.matchMedia?.('(pointer: coarse)').matches) quality = 'low'          // touch devices load smaller pictures and throw half as many sparks and drops
  const v3 = () => new THREE.Vector3(), r = chance(4711), few = quality === 'low' ? .5 : 1, group = new THREE.Group(); group.name = 'fx'
  const shared = { uClock: { value: new THREE.Vector2() }, uShut: { value: 1 }, uPix: { value: .001 }, uLampDir: { value: [v3(), v3(), v3()] }, uLampCol: { value: [v3(), v3(), v3()] }, uSky: { value: v3() }, uGround: { value: v3() }, uOpen: { value: 0 }, uFlashAt: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uFlashCol: { value: [v3(), v3(), v3(), v3()] } }
  const lamps = new Lamps(shared), sparks = new Sparks(shared, r, { count: quality === 'low' ? 900 : 1800 }), smoke = new Smoke(shared, r, { renderer, quality, base: base ?? (import.meta.env?.BASE_URL ?? './') + 'fx/' }), flash = new Flash(shared, r, { low: quality === 'low' }), liquid = new Liquid(shared, r, { count: quality === 'low' ? 700 : 1400 }), stones = new Stones(shared, r), splash = new Splash(shared, r, { renderer, count: quality === 'low' ? 24 : 48, base: base ?? (import.meta.env?.BASE_URL ?? './') + 'fx/' }), marks = new Marks(shared, r, splash.u.tBook), trails = new Trails(shared), steel = new Steel(shared), rain = new Rain(shared), warp = new Warp(shared, r)
  const strokes = new Strokes(shared), iron = new Forge(shared), plates = new Deck(shared, paved === 'stone'), embers = new Coals(shared), parts = [sparks, smoke, flash, liquid, splash, marks, stones, trails, steel, rain, strokes, iron, plates, embers]; for (const p of parts) { group.add(...p.meshes); for (const m of p.meshes) if (m.renderOrder >= 20) m.renderOrder += 20 }          // thin things come after the air of the stage, which uses the orders up to 33
  const thin = [sparks.pool.mesh, liquid.pool.mesh, splash.pool.mesh, rain.mesh, steel.blades].map((m) => [m, firm(m)]); for (const [, d] of thin) group.add(d); group.add(flash.far, strokes.far)
  group.add(lamps.group)
  for (const m of [...smoke.meshes, ...liquid.meshes, ...splash.meshes, ...marks.meshes, ...trails.meshes, ...rain.meshes, sparks.floor]) m.layers.set(3)          // the wet floor mirrors sparks, flashes, steel and stones, but nothing that is thin or lies on it
  const jobs = Array.from({ length: 16 }, () => ({ what: '', left: 0, owed: 0, x: 0, y: 0, z: 0, dx: 0, dy: 1, dz: 0, amount: 1, size: 1 })), keys = [Object.create(null), Object.create(null)], shots = new Map(), sent = [0, 1].map(() => ({ look: '', r: SIZE, hot: false })), last = [{}, {}], heads = [[0, -9, 0], [0, -9, 0]], down = [{ x: 0, left: 0 }, { x: 0, left: 0 }], broke = { x: 0, z: 0, t: -9 }, spit = [0, 1].map(() => ({ left: 0, long: 1, at: 0, f: 1, p: 0, last: false, blind: false, x: 0, y: -9, z: 0 })), W = [0, 0, 0]          // heads: where they were in the picture before. spit: what a blow to the body will drive out of the mouth. sent: what each side threw last
  const out = createMatter({ sparks, smoke, liquid, splash, stones, r, few, paved }), bell = out.bell; stones.wood = paved === 'wood'
  let now = 0, truth = 0, hold = 0, lash = null, turn = 0, loaded = false, awake = 0, woke = 0, guest = false          // awake: 0 not yet, 1 in the next picture, 2 drawn, 3 done. woke: how much the warm-up has thrown. guest: a real blow has come in between
  const files = Promise.all([smoke.ready, splash.ready]); files.then(() => { loaded = true })
  // how large a dot is in the picture that is drawn right now: the mirror, and the picture of a slow machine, have fewer dots than the canvas, and a spark must never get thinner than one
  const dots = (gl, _, camera) => { const t = gl.getRenderTarget(); warp.see(t); shared.uPix.value = 2 / (camera.projectionMatrix.elements[5] * (t?.height || gl.drawn || gl.domElement.height)) }; for (const m of [...sparks.meshes, ...liquid.meshes, ...rain.meshes, ...thin.map(([, d]) => d)]) m.onBeforeRender = dots

  sparks.onland = (x, z, heat, hit, width) => { if (heat > .35) marks.add(BURN, x, z, r() * 6.3, .018 + width * 2.2, 1, 14, .9, heat * .9) }
  liquid.onland = (x, z, vx, vy, vz, width, kind) => { if (r() > (kind === BLOOD ? width < .003 ? .12 : .6 : .2)) return; const s = Math.hypot(vx, vz), slant = clamp(s / Math.max(-vy, 1), 0, 2.2); marks.add(kind === BLOOD ? BLOT : WET, x, z, Math.atan2(vz, vx), (kind === BLOOD ? .006 : .010) + width * (kind === BLOOD ? 6.4 : 3), 1 + slant * .8, kind === BLOOD ? 600 : 5) }
  // the floor breaks. Where it is broken already it does not break once more: the last twelve places
  const broken = new Float32Array(36).fill(99); let cracks = 0
  const crack = (x, z, angle, size, stretch, heat) => { for (let i = 0; i < 36; i += 3) if (Math.hypot(broken[i] - x, broken[i + 1] - z) < Math.max(broken[i + 2], size) * .7) return; broken.set([x, z, size], cracks * 3); cracks = (cracks + 1) % 12; if (paved === 'wood') marks.add(SPLIT, x, z + bell() * .08, bell() * .04, size * .8, stretch * 1.7, 600, .95); else marks.add(CRACK, x, z + bell() * .08, angle, size, stretch, 600, .9, heat) }
  splash.onland = (x, z, dx, dz, size, wait) => marks.add(SPLAT, x, z, Math.atan2(dz, dx), size, 1.4 + r() * .8, 600, 1, 0, wait)
  const steelAt = [{ at: null, size: 1.7, power: 0 }, { at: null, size: 1.7, power: 0 }]          // where the hall is hot: the stream of steel, the mouth of the furnace
  const view = splash.view = { on: false, x: 0, z: 0, ux: 1, uz: 0, vx: 0, vz: 1, back: false, sparks: 0, slag: 0, smoke: 0, flash: 0, liquid: 0, stones: 0, warp: 0 }
  const light = (x, y, z, c, power, radius, fade, more) => { if (view.on) { const a = x - view.x, b = z - view.z; x = view.x + a * view.ux + b * view.vx; z = view.z + a * view.uz + b * view.vz } lamps.cast(x, y, z, c[0], c[1], c[2], power, radius, fade, more) }
  const lightning = createLightning(group, light, flash)
  // what falls out of a ball of lightning: gold that rains to the floor
  const spray = (x, y, n) => { for (let i = 0; i < n * few; i++) { const a = r() * 6.283, s = 1.2 + r() * r() * 5; sparks.add(x, y, .12, Math.cos(a) * s, Math.sin(a) * s + .6, bell() * 1.2, .3 + r() * .55, .0016 + r() ** 3 * .0036, 2.4, .026, .80 + r() * .26, 0, 0, 5) } }
  const electric = e => e.move === 'shot' && (e.look ?? sent[e.by]?.look) === 'lightning'
  const fire = createFire({ flash, smoke, sparks, warp, marks, out, light, r, few, low: quality === 'low' })
  const craft = createCraft({ strokes, smoke, sparks, stones, flash, warp, marks, out, light, r, few, low: quality === 'low' })
  const deck = createDeck(plates, { smoke, sparks, stones, warp, out, light, r, few, low: quality === 'low' })
  const forge = createForge(iron, { smoke, sparks, stones, flash, warp, marks, out, light, r, few, low: quality === 'low' })
  const coals = createCoals(embers, plates.beds.slice(2), iron.toss.bind(iron), { smoke, sparks, stones, warp, out, light, r, few, low: quality === 'low' })
  const aim = (d) => { if (typeof d === 'number') return [Math.sign(d) * .97, .24]; const l = Math.hypot(d[0], d[1]) || 1; return [d[0] / l, d[1] / l] }

  // Whoever is driven back brakes with the soles. The match does not tell that anybody slides, but one sees it: after a blow or a guard a foot low over the floor goes fast the way of the blow. Who strikes is only driven back when the other stands at the barrier
  const slid = [0, 1].map(() => ({ until: -9, f: 0, load: 0, nails: 1, feet: ['R', 'L'].map(() => ({ on: false, x: 0, z: 0, dust: 0, fire: 0, wet: 0, sx: 0, sz: 0, way: 0 })) })), driven = (e, dir) => { const shut = Math.abs(last[e.side]?.hip?.[0] ?? 0) > 4.2; for (const [side, f] of [[e.side, dir], [e.by, -dir]]) { const s = slid[side]; if (s && (side === e.side || shut)) { s.load = 0; s.until = now + .55; s.f = f; s.nails = side === e.side && e.who === 'ranger' ? .35 : 1 } } }
  const scrape = (q) => { if (q.way > .14) marks.add(SCRAPE, (q.x + q.sx) / 2, (q.z + q.sz) / 2, Math.atan2(q.z - q.sz, q.x - q.sx), .075, q.way * .5 / .075 + 1, 40, clamp(q.way * 3, .4, 1), paved === 'wood' ? 1 : 0); q.way = 0 }          // where the foot came to rest or left the floor
  function brake(side, where, dt, hip) {
    const s = slid[side], on = now < s.until && hip && hip[1] > LOW; let pressed = false; for (let i = 0; i < 2; i++) {
      const q = s.feet[i], heel = on && where(i ? 'footL' : 'footR'), toe = heel && where(i ? 'toeL' : 'toeR'); if (!toe) { if (q.way) scrape(q); q.on = false; continue }
      const x = (heel[0] + toe[0]) / 2 + s.f * .05, z = (heel[2] + toe[2]) / 2, v = q.on && dt > 1e-6 ? (x - q.x) / dt * s.f : 0          // while time stands still the body only trembles
      if (s.load && toe[1] < .10) { out.press(x, z, s.f, s.load); pressed = true }
      if (v > .8 && v < 26 && toe[1] < .075) {          // the first picture after a guard can carry a foot along by a quarter of a metre
        out.skid(q, q.x, q.z, x, z, s.f, v, dt, s.nails); if (!q.way) { q.sx = q.x; q.sz = q.z } q.way += Math.hypot(x - q.x, z - q.z); if (v > 1.3 && paved !== 'stone' && paved !== 'wood') light(x + s.f * .16, .30, z + .22, HOT, Math.min((v - 1.3) * .17, .55) * (.6 + r() * .6), 1.9, 10, { key: 700 + side * 2 + i })
      } else if (q.way) scrape(q)
      q.on = true; q.x = x; q.z = z
    }
    if (pressed || !on) s.load = 0          // it waits until a sole is on the floor
  }

  // whoever is struck swings no more: the leg that falls out of its kick would draw a white sickle on the floor
  const calm = [-9, -9]
  // Automatic swings use 100–119, blades 2000 and chains 3000. Keep custom
  // bones separate even when a caller emits both kinds in the same frame.
  let nextLimb = 4000
  const struck = (side) => {
    if (side !== 0 && side !== 1) return
    calm[side] = now + .25
    trails.drop(100 + side * 10, 109 + side * 10)
    for (const id of Object.values(keys[side])) trails.drop(id, id)
  }
  // the head of the one who is struck, if the blow did not land in the face
  const below = (x, y, side) => { const h = heads[side]; return h && h[1] > -1 && Math.hypot(x - h[0], y - h[1]) > .21 ? h : null }
  const mouth = (head, dx, p, last) => { const q = spit[heads.indexOf(head)]; q.left = q.long = last ? .085 : .035; q.at = now; q.f = -Math.sign(dx); q.p = p; q.last = last; q.y = -9 }
  // It pours over some pictures, strong at first, from wherever the head is by then: a head that is thrown round draws an arc. The mouth lies under the eyes, and the face looks across the line from the skull to them.
  // f: which way the body faces, because the bodies are mirrored. A body without eyes (a mask) looks across its neck
  const eyeOf = (where, name) => { try { return where(name) } catch { return null } }
  function pour(q, h, where) {
    const R = q.blind ? null : eyeOf(where, 'eyeR'), L = R && eyeOf(where, 'eyeL'); q.blind = !L; let fx, fy, fz = 0, ux, uy, uz = 0, x, y, z
    if (L) {
      let a = R[0] - L[0], b = R[1] - L[1], c = R[2] - L[2], l = Math.hypot(a, b, c) || 1; a /= l; b /= l; c /= l; const ex = (R[0] + L[0]) / 2, ey = (R[1] + L[1]) / 2, ez = (R[2] + L[2]) / 2
      let vx = ex - h[0], vy = ey - h[1], vz = ez - h[2]; const d = vx * a + vy * b + vz * c; vx -= a * d; vy -= b * d; vz -= c * d; l = Math.hypot(vx, vy, vz) || 1; vx /= l; vy /= l; vz /= l; const px = (b * vz - c * vy) * q.f, py = (c * vx - a * vz) * q.f, pz = (a * vy - b * vx) * q.f
      fx = vx * .643 - px * .766; fy = vy * .643 - py * .766; fz = vz * .643 - pz * .766; ux = vx * .766 + px * .643; uy = vy * .766 + py * .643; uz = vz * .766 + pz * .643; x = ex - ux * .068 + fx * .014; y = ey - uy * .068 + fy * .014; z = ez - uz * .068 + fz * .014
    } else { const n = where('neck') ?? [h[0], h[1] - .1, h[2]], l = Math.hypot(h[0] - n[0], h[1] - n[1]) || 1; ux = (h[0] - n[0]) / l; uy = (h[1] - n[1]) / l; fx = uy * q.f; fy = -ux * q.f; x = h[0] + fx * .11 + ux * .03; y = h[1] + fy * .11 + uy * .03; z = h[2] }
    const step = Math.min(now - q.at, q.left); q.at = now
    if (q.y > -9 && step > 1e-5) { if (q.last && q.left === q.long && out.gore !== 'off') out.spurt(x, y, z, fx, fy, fz, 1.25)          // the last blow of a match, but not in the face: it drives a gush out of the mouth
      const u = 1 - q.left / q.long, k = .5 / Math.max(step, .004); q.left -= step; if (q.left < 1e-4) q.left = 0; out.spit(q.x, q.y, q.z, x, y, z, fx + ux * .12, fy + uy * .12, fz + uz * .12, clamp((x - q.x) * k, -3, 3), clamp((y - q.y) * k, -3, 3), (q.last ? 210 : 40) * q.p * step / q.long * 2 * (1 - u), (q.last ? 6.4 : 3 + q.p * 2) * (1 - u * .55), q.last ? .88 : .35, step) }
    q.x = x; q.y = y; q.z = z
  }
  // how much of the hall one sees at a place: 1 in a fight, less when the camera stands close. There a core would be a white cloud and every ember a grain
  const eye = { x: 0, y: 0, z: 0, k: 0 }, room = (x, y, z) => eye.k ? clamp(Math.hypot(x - eye.x, y - eye.y, z - eye.z) * eye.k / 2.75, .5, 1) : 1
  // In a fight the lens sees every blow from the side. In a scene it may look along it: then the body hides the fire, all sparks fly away from the lens or into it, and what is left is a star. Whatever is thrown between aside() and flown() is laid out anew around the place of the blow: it flies across the picture, to the side where it was going anyway, and what belongs behind the bodies lies behind them for this lens too
  function aside(x, z, dir) {
    let ax = x - eye.x, az = z - eye.z; const l = Math.hypot(ax, az); if (!eye.k || l < .3) return; ax /= l; az /= l; const along = dir * ax, right = -dir * az, far = Math.abs(along) > .62; view.back = right * dir < 0; if (!far && !view.back) return
    view.on = true; view.x = x; view.z = z; view.ux = 1; view.uz = 0; view.vx = -ax; view.vz = -az; if (far) { const i = Math.sign(along) * .51, j = right < 0 ? -.86 : .86; view.ux = dir * (ax * i - az * j); view.uz = dir * (az * i + ax * j) }
    view.sparks = sparks.pool.at; view.slag = sparks.slag; view.smoke = smoke.pool.at; view.flash = flash.pool.at; view.liquid = liquid.pool.at; view.stones = stones.pool.at; view.warp = warp.pool.at
  }
  function flown() { if (!view.on) return; view.on = false; sparks.swing(view, view.sparks, view.slag); smoke.swing(view, view.smoke); flash.pool.swing(view, view.flash); liquid.pool.swing(view, view.liquid, 8); stones.pool.swing(view, view.stones); warp.pool.swing(view, view.warp) }
  // volt: she strikes with lightning. The fire of the blow burns blue then, most sparks are blue, and no steel melts
  function blow(x, y, z, dx, dy, b, what, head, volt) {
    const s = STUFF[what], p = b.power, c = room(x, y, z)
    // white-hot only where it strikes, and torn off along the blow in lumps, each smaller than the last and each gone at its own moment. One large core is a round white sun that hides the fire behind it
    const lump = bell() * .30; for (let i = 0; i < (p > .8 ? 3 : 1); i++) { const s = b.core * c * (p > .8 ? [.46, .34, .24][i] : 1), far = i * .30 * b.core * c, lean = i ? lump * i + bell() * .10 : 0; flash.add(CORE, x + dx * far - dy * lean, y + dy * far + dx * lean, z + .10, dx, dy, 0, (.045 + p * .035) * (1 - i * .22), s, s * 1.35, 1, volt ? .80 - i * .26 : 1, volt ? .92 - i * .14 : .95 - i * .15, volt ? 1 : .84 - i * .28, .5, bell() * .6) }
    flash.add(FAN, x, y, z + .05, dx, dy, 0, .045 + p * .03, b.fan * .55 * c, b.fan * c, .8, volt ? .50 : 1, volt ? .74 : .80, volt ? 1 : .55, .45, bell() * .3)
    out.shower(x, y, z, dx, dy, b, { n: s.sparks, cold: s.cold }); if (!volt) out.slag(x, y, z, dx, dy, p, Math.round(b.slag * s.slag)); if (b.embers) out.embers(x, y, z, dx, dy, Math.round(b.embers * s.sparks * c * c), .5 + p * .5, s.cold * .5); out.jet(x, y, z, dx, dy, b.jet, b.heat, .56 + p * .40, s.tint, 0, b.stay); if (b.rags) out.rags(x, y, z, dx, dy, b.rags, b.jet * .95, .50, s.tint); if (b.lick) out.lick(x, y, z, dx, dy, b.lick, b.lick * 1.25, b.heat * 1.15)
    if (p > .9) out.grind(x + dx * .04, y + dy * .04, z + .06, dx, dy, 130 * p * s.sparks * c, .15 * p, 24, s.cold, .13)          // while the two stand still, the place goes on throwing sparks
    out.sweat(x + dx * .06, y, z, dx, dy + .10, Math.round(b.sweat * s.sweat * c), 5 + p * 8); if (s.sweat > .5 && p > .5) out.mist(x, y, z, dx * (.5 + p * .5), dy, Math.round(1 + p * 2), .16 + p * .16, .05)
    if (head) { if (p > .5) mouth(head, dx, p, false) }          // a blow to the body bleeds nowhere, but it drives spit out of the mouth
    else if (b.blood * s.blood >= 1) out.blood(x + dx * .05, y, z + .06, dx, dy + .12, Math.round(b.blood * s.blood), 3 + p * p * 10, 1 + p * .65)
    if (b.dust) out.floor(x + dx * .25, 0, dx, b.dust, .16 + p * .30, 1.0 + p * 3.2, .36 + p * .34, PALE)
    const over = Math.max(y, .60)          // a lamp right above the floor would burn a white patch into it
    light(x + dx * .30 * p, over + .12 + p * .33, z + .62 + p * .34, volt ? VOLT : [1, .66 - .16 * p, .34 - .16 * p], b.lamp * (1.1 + p * p * 4.6), 3.5 + p * 2.5, b.fade, { flick: p * .10 });          // the bodies stand in the light of the fire, warm and modelled from the side to which it flies. Otherwise it looks laid on top of them
    light(x - dx * .06, over + .06, z + .90, volt ? [.66, .84, 1] : [1, .82, .58], b.lamp * 3.6, 3.4, 26);          // the core itself, for two or three pictures. Both stand an arm's length before the bodies: any closer, and a hand that is held in front of them burns out to a white patch
    if (b.jet > .7) light(x + dx * b.jet * .40, y + dy * b.jet * .4 + .3, z - .50, volt ? VOLT : FIRE, b.lamp * 18, 9, 3.6, { flick: .16 })          // the fire itself: behind the bodies, so it lights the floor, the machines and their edges, for as long as it burns
    if (p >= 1) light(x + dx * 1.3, Math.max(y + dy + .3, 1.2), z - 2.3, volt ? VOLT : FIRE, b.lamp * 13, 9, 4.2, { flick: .16 })          // a hard one throws its light on those who stand behind the railing
    warp.add(SHOCK, x, y, z, dx, dy, 0, .10 + p * .09, b.bend * .2, b.bend * 1.25, .35 + p * .60); if (p >= .6) warp.add(PUNCH, x, y, z, dx, dy, 0, .09, b.bend * .35, b.bend * .5, .7 * p)
    if (b.jet > .7) warp.add(BREATH, x + dx * b.jet * .55, y + dy * b.jet * .5 + .35, z - .7, 0, 1, 0, 1.1, .4 + b.jet * .2, .8 + b.jet * .35, .8, 1)          // the air stays hot for a while where the fire was
  }

  const fx = {
    group, warp: warp.group, lamps: lamps.group, flashes: lamps.flashes, ready: files,
    // somebody is hit. kind says how, dir where to, power 0..1.2 how hard, who takes it. what: skin, leather or steel, if it is known better than from the level
    hit(e) {
      const bolt = electric(e), volt = bolt || e.presentation === 'ranger' && e.move !== 'shot'          // a bolt that lands is a blow like any other, only that lightning strikes
      if (bolt && e.ball) { lightning.shock(e.side, .8); lightning.pop(e.x, e.y, .28, 1.1); spray(e.x, e.y, 26) }          // the ball itself is gold, and so is what rains out of it
      smoke.volt = sparks.volt = volt
      if (bolt && e.armor) { lightning.discharge(e, .56); out.shower(e.x, e.y, .16, e.dir, .15, BLOW.solid, { n: .4 }); warp.add(SHOCK, e.x, e.y, .08, e.dir, .08, 0, .12, .13, .48, .82); smoke.volt = sparks.volt = false; return }
      const ball = e.move === 'shot' && !bolt ? burning(e, stop(e, e.armor ? -1 : 1)) : null, final = !e.armor && (e.dead || e.last && e.kind === 'crush'), kind = final ? 'crush' : ball ? 'fire' : BLOW[e.kind] ? e.kind : 'solid', b = sized((e.scene || e.again ? THIN : BLOW)[kind], final ? null : ball), dir = Math.sign(e.dir || (e.by === 1 ? -1 : 1)), x = e.x, y = Math.max(e.y, .12), z = e.z ?? .1
      let up = e.launch ? 1.55 : e.slam ? -1.0 : e.level === 'high' ? .16 : e.level === 'low' ? .22 : .10; if (final && up > 0) up = Math.max(up, lerp(.75, .20, smooth(.4, 1.4, y)))          // the blow that ends it is a crushing one, whatever move it was, and throws everything up through the picture, also when it was a foot down at the shin
      const l = Math.hypot(1, up), dx = dir / l, dy = up / l
      if (e.armor) { if (ball) fire.split(x, y, z, dir, ball.r, ball.hot); else stop(e, -1); out.shower(x, y, z, -dx, .2, BLOW.solid, { n: .9, cold: .7 }); flash.add(FAN, x, y, z + .2, -dx, .3, 0, .09, .4, .6, 1.1, volt ? .50 : 1, volt ? .74 : .88, volt ? 1 : .72, .5); light(x - dx * .2, y, z + .4, volt ? VOLT : HOT, .7, 4, 14); warp.add(SHOCK, x, y, z, -dx, 0, 0, .12, .1, .7, .8); smoke.volt = sparks.volt = false; return }
      if (e.kind === 'lash') steel.strike(); struck(e.side); driven(e, dir)
      const what = STUFF[e.what] ? e.what : WEARS[e.who]?.[e.level] || 'skin', head = below(x, y, e.side); if (e.scene || e.again) aside(x, z, dir); blow(x, y, z, dx, dy, b, what, head, volt); if (ball) fire.splash(x, y, z, dir, ball.r, ball.hot)
      if (volt && !e.scene) lightning.strike(x, y, z, dir, b.power)
      if (e.stormReady && !final && !e.scene) lightning.ready(x, y, dir)
      if (e.counter && !final) { flash.add(FAN, x, y, z + .2, dx, dy, 0, .075, b.fan * .9, b.fan * 1.45, .9, volt ? .50 : 1, volt ? .74 : .84, volt ? 1 : .6, .6, .5); out.shower(x, y, z, dx, dy, b, { n: .7, spread: 1.3 }); if (b.power > .8) out.hang(x, y, z, dx, dy, STUFF[what].sweat * room(x, y, z)) }
      if (e.scene && !final && b.power >= .6) out.hang(x, y, z, dx, dy, .5 * b.power * room(x, y, z))
      if (final) this.ko(x, y, z, dx, dy, heads[e.side], e.again, !head, volt); flown(); smoke.volt = sparks.volt = false
    },
    // the blow that ends it: a wall of sparks, sweat, slag and blood that hangs in the air while time nearly stops
    ko(x, y, z, dx, dy, head, again, face, volt = false) {
      const b = BLOW.crush, c = room(x, y, z); out.shower(x, y, z, dx, dy, b, { n: .7, fork: .4, spread: 1.2 }); if (!volt) out.slag(x, y, z, dx, dy, 1.3, 26); out.rags(x, y, z, dx, dy, 14, 1.5, .5); out.sweat(x, y, z, dx, dy + .15, 90 * c, 13); out.hang(x, y, z, dx, dy, c); if (head && head[1] > -1) mouth(head, dx, 1.2, true); if (face) out.blood(x, y, z + .05, dx, dy + .20, 22, 14, 1.9)
      flash.add(FAN, x, y, z - .3, dx, dy, 0, .11, 1.7, 2.7, 1, volt ? .46 : 1, volt ? .72 : .78, volt ? 1 : .50, 0); flash.add(CORE, x + dx * .10, y + dy * .10, z + .12, dx, dy, 0, .08, .30 * c, .46 * c, 1, volt ? .58 : 1, volt ? .84 : .80, volt ? 1 : .55, .5, bell() * .3); out.jet(x + dx * .55, y + dy * .55, z - .25, dx, dy, again ? 1.0 : 2.3, 5, .55, undefined, .035); if (!again) out.surge(x + dx * .1, z, .82, .30); light(x - dx * .2, y + .2, z + 1.0, volt ? VOLT : HOT, 3.8, 8, 3.2); light(x + dx * 1.1, y + .8, z - 1.4, volt ? VOLT : FIRE, 11, 11, 4.5);          // the second wave of fire comes a moment after the first, further out and larger. It lights both bodies from behind
      warp.add(SHOCK, x, y, z, dx, dy, 0, .34, .4, 3.0, 1.35)
      // what glows keeps its heat through the slow motion: embers hang in the smoke, and scale that the blow shook loose overhead falls through the whole picture, where there is something overhead. It is already in the air around the blow, wherever that is, or it would arrive too late
      for (let i = 0; i < 260 * few; i++) { const a = r() < .8 ? Math.abs(bell()) * 1.1 : .9 + r() * 1.3; out.spray(dx, dy, a, r() * 6.283, W); const v = (1.5 + r() ** 1.3 * 17) * (1 - Math.min(a, 2) * .38), q = r() * 6.283, h = Math.sqrt(r()) * .16; sparks.add(x + W[0] * .08 - dy * Math.cos(q) * h, y + W[1] * .08 + dx * Math.cos(q) * h, z + W[2] * .08 + Math.sin(q) * h, W[0] * v, W[1] * v + r() * 1.2, W[2] * v, .30 + r() ** 1.5 * .9, .0024 + r() ** 3 * .0085, 6 + r() * 4, .022, .80 + r() * .30, 0, r() * .02, .8, .06) }
      sparks.volt = false; if (lamps.open < .5) for (let i = 0; i < 240 * few; i++) { const px = x + bell() * 4.6, py = 1.5 + r() * 2.4, pz = -1.9 + r() * 2.5, wait = r() * .05; if (i % 7 === 0) sparks.drop(px, py + .6, pz, bell() * .5, -2 - r() * 4, bell() * .4, 1.4 + r(), .0032 + r() * r() * .0062, 1.05, wait, 2); else sparks.add(px, py, pz, dx * .5 + bell() * .9, -1.6 - r() ** 1.5 * 7, bell() * .5, .25 + r() * .7, .0022 + r() ** 3 * .0070, .9, .030 + r() * .030, .82 + r() * .28, 0, wait, 6, .06) }
    },
    // steel on steel: hard, small, cold, and it comes back at the one who struck
    block(e) {
      const bolt = electric(e), volt = sparks.volt = bolt || e.presentation === 'ranger' && e.move !== 'shot'; driven(e, Math.sign(e.dir || 1)); if (bolt) lightning.discharge(e, .55)          // lightning sprays off an arm in its own colour too
      const ball = e.move === 'shot' && !bolt ? burning(e, stop(e, -1)) : null, dir = Math.sign(e.dir || 1), hard = BLOW[e.kind]?.power ?? .6, top = clamp((hard - .9) / .3, 0, 1) + (e.move === 'T' ? .6 : 0), x = e.x, y = e.y, z = (e.z ?? .1) + .08, up = .25 + bell() * .5, l = Math.hypot(1, up)
      if (ball) { fire.split(x, y, z, dir, ball.r, ball.hot); out.squeeze(x, y, z, dir, hard * .7); out.sweat(x + dir * .10, y + .04, z, dir * .55, .60, 14, 5); return }          // no steel in it: arms that hold against gas throw no cold sparks
      out.shower(x, y, z, -dir / l, up / l, { fine: 26 + 90 * hard + 50 * top, long: 2 + 9 * hard + 14 * top, speed: 9 + 11 * hard + 5 * top, life: .45 + hard * .2 + top * .15 }, { cold: .55, spread: 1.15, fork: .3 }); out.shower(x, y, z, -dir * .5, .87, { fine: 30 + 80 * hard, long: 0, speed: 7 + hard * 4, life: .42 }, { cold: .35, spread: 1.7, fork: .1 })
      flash.add(FAN, x, y, z + .1, -dir, .2, 0, .06 + hard * .03, .22 + hard * .26, .38 + hard * .38, 1.1, volt ? .50 : .96, volt ? .74 : .95, volt ? 1 : .92, .5, bell() * .6); flash.add(CORE, x, y, z, -dir, .25, 0, .055 + hard * .03, .16 + hard * .14, .24 + hard * .18, 1.05, .92, .95, 1, .5, bell() * .5)
      const secs = .03 + hard * .115, wide = .05 + hard * .05          // steel grinds on steel until the stop is over: out of the gap between boot and guard, upwards and downwards. Without it a guard would be empty after three pictures while both still stand there
      for (const s of [1, -1]) { const lean = .20 + r() * .45, k = Math.hypot(lean, 1); out.grind(x, y + s * .03, z + .02, -dir * lean / k, s / k, (s > 0 ? 95 : 60) * (.35 + hard), secs, (s > 0 ? 13 : 10) + hard * 7, .6, wide) }
      if (hard > .5) for (let i = 1; i < 3; i++) flash.add(CORE, x + bell() * .03, y + bell() * .05, z, -dir, .25, 0, secs * .32, (.08 + hard * .07) * (1.1 - i * .2), (.11 + hard * .10) * (1.1 - i * .2), 1, volt ? .55 : 1, volt ? .78 : .92, volt ? 1 : .80, .5, bell() * .9, 0, secs * i * .32, 1)
      out.embers(x, y, z, -dir / l, up / l, 20 + 70 * hard, .34 + hard * .40, .3); out.sweat(x + dir * .10, y + .04, z, dir * .55, .60, Math.round(16 + 44 * hard), 4 + hard * 5)          // glowing crumbs hang in the air, sweat flies off the arm that holds
      out.squeeze(x, y, z, dir, hard + top * .35)
      if (top > .3) {          // a guard that holds the hardest blows gives way for a moment: tongues of sparks break out past it on the side of who holds, and the load goes down through the legs into the floor
        for (const q of [1, -1]) { const lean = .15 + r() * .55, k = Math.hypot(1, lean); out.grind(x + dir * .08, y + q * (.05 + r() * .10), z + .04, dir / k, q * lean / k, 62 * top, .05 + r() * .03, 15 + top * 5, .45, .10 + r() * .05) }
        const s = slid[e.side]; if (s) s.load = Math.min(.70 + top * .22, 1.05)
      }
      if (hard > .5 && !volt) out.slag(x, y, z, -dir, .4, .5, Math.round(hard * 9 + top * 6)); if (hard > .9) out.floor(x + dir * .35, 0, dir, 5, .28, 1.9, .40)
      light(x - dir * .15, y, z + .4, volt ? [.66, .84, 1] : [1, .86, .66], .4 + hard * .9, 3.4, 18); light(x - dir * .30, y + .20, z + .30, volt ? VOLT : HOT, .5 + hard * 1.1, 3.2, 8, { flick: .25 }); warp.add(SHOCK, x, y, z, -dir, 0, 0, .10, .06, .30 + hard * .34, .5 + hard * .4); sparks.volt = false
    },
    // turned aside in the last moment: one hard fan of sparks, and the picture bends for a moment
    parry(e) {
      const ball = e.move === 'shot' ? burning(e, stop(e, -1, 1 - e.side)) : (stop(e, -1, 1 - e.side), null), x = e.x, y = e.y, z = (e.z ?? .1) + .1, k = e.tech ? .7 : 1, me = heads[e.side] ?? heads[0], you = heads[1 - e.side] ?? heads[1], dir = me[1] > -1 && you[1] > -1 && me[0] !== you[0] ? Math.sign(you[0] - me[0]) : e.side === 0 ? 1 : -1, a = .32 + r() * .3, dx = dir * Math.cos(a), dy = Math.sin(a)          // back at the one who struck, wherever that is
      if (electric(e)) lightning.discharge({ x, y, dir }, .8)
      if (ball) fire.split(x, y, z, -dir, ball.r, ball.hot)
      flash.add(CORE, x, y, z, dx, dy, 0, .085, .26 * k, .44 * k, 1.15, .88, .94, 1, .6, bell() * .4); flash.add(FAN, x, y, z + .1, dx, dy, 0, .09, .60 * k, .95 * k, 1.3, .82, .92, 1, .6); flash.add(FAN, x, y, z + .1, -dy * dir, dx * dir, 0, .06, .24 * k, .40 * k, .9, .82, .92, 1, .6)
      out.fan(x, y, z, dx, dy, 290 * k, 38 * k, 31); out.shower(x, y, z, -dx, -dy * .3, { fine: 34 * k, long: 3 * k, speed: 13, life: .55 }, { cold: .6, spread: 1.2, fork: .4 })
      // and the two stand there for a quarter of a second: the steel goes on grinding at the place, with small white-hot cores one after the other and a lamp that flickers with them
      const secs = .23 * (e.tech ? .72 : 1); out.grind(x, y, z, dx, dy, 320 * k, secs, 21); for (let i = 1; i < 5; i++) flash.add(CORE, x + bell() * .03, y + bell() * .03, z, dx, dy, 0, secs * .27, .17 * k * (1.12 - i * .14), .28 * k * (1.12 - i * .14), 1, 1, .92 - i * .03, .80 - i * .08, .6, bell() * .9, 0, secs * (i * .20 - .04), 1)
      light(x + dx * .05, y + .05, z + .45, [1, .84, .60], 1.1 * k, 4, 7, { flick: .45 }); out.slag(x, y, z, dx, dy, .8, 6); out.rags(x, y, z, dx, dy, 5, .8, .5, GREY); light(x - dx * .1, y, z + .6, [.92, .95, 1], 1.6 * k, 6, 12); light(x + dx * .3, y, z - .9, [1, .90, .76], 4 * k, 7, 14); warp.add(SHOCK, x, y, z, dx, dy, 0, .20, .15, 1.7 * k, 1.25); warp.add(SHOCK, x, y, z, -dx, -dy, 0, .14, .10, .9 * k, .8)
    },
    // feet and bodies on the floor. kind: land, dash, step, fall
    dust({ x, z = 0, dir = 0, power = .5, kind = 'land' }) {
      if (power < .15) return; if (power > .8 && kind === 'land' && !(now - broke.t < .25 && Math.hypot(broke.x - x, broke.z - z) < 1.2)) {          // a body that lies in the air falls: its head is hardly higher than its hip. The match knows it a few pictures before one sees it lie there, so its dust waits until the hip is down. Who stamps or leaps stands upright and gets his dust at once
        const gap = (h) => h ? Math.hypot(h[0] - x, h[2] - z) : 9, side = gap(last[1].hip) < gap(last[0].hip) ? 1 : 0, h = last[side].hip; if (gap(h) < .9 && heads[side][1] - h[1] < .45) { if (h[1] > LOW) { down[side].left = .14; down[side].x = x } else this.thud({ x: h[0], z: h[2] }); return }
      }
      const n = Math.round((kind === 'dash' ? 3 : 4) + power * 4); out.floor(x, z, dir, n, .20 + power * .20, .9 + power * 1.5, .26 + power * .20)
      if (power > .8) { for (let i = 0; i < 6; i++) stones.add(x + bell() * .2, .02, z + bell() * .2, bell() * 1.6, .8 + r() * 1.4, bell() * 1.2, .005 + r() * .008, 1.4); if (!out.wet) marks.add(DUST, x, z, r() * 6, .55, 1.3, 9, .5) }
    },
    // a body falls flat on the plates: it squeezes out what lies under it along its whole length, dust and water, and grit hops. No sparks, skin and leather strike none
    thud({ x, z = 0, power = 1 }) {
      out.surge(x, z, .60 * power, .42); for (let i = 0; i < 14 * power; i++) stones.add(x + bell() * .7, .02, z + bell() * .3, bell() * 1.8, .7 + r() * 1.7, bell() * 1.3, .004 + r() * r() * .010, 1.6, { flat: .3 + r() * .4, rust: r() < .4 })
      for (let j = 0; j < 2; j++) out.whip(SWEAT, x + (j ? .42 : -.42), .03, z + .10, j ? .75 : -.75, .66, Math.round(46 * power), 3.4 + r() * 1.4, { arcs: 2, wide: 1, size: 1.25, loose: .6, up: .5 }); if (!out.wet) marks.add(DUST, x, z, 0, .62, 1.7, 14, .6)
    },
    // a body or a fist strikes the plates of the floor. The crust on them breaks: pieces as large as a hand hop and turn over, small ones fly. Water and dust are squeezed out to both sides, sparks run low over the steel, and for a moment the place lights the one who fell from below. The cracks stay dark: a body does not heat the floor, only the wave from below does
    slam(e) {
      const x = e.x, z = e.z ?? 0, p = e.power ?? 1; out.surge(x, z, .65 + p * .35); broke.x = x; broke.z = z; broke.t = now; for (const d of down) if (Math.abs(d.x - x) < .8) d.left = 0
      for (let i = 0; i < 36 * p; i++) { const slab = i < 6, a = r() * 6.283, s = (.5 + r() ** 1.4 * 3.4) * (slab ? .5 : 1), c = Math.cos(a), t = Math.sin(a); stones.add(x + c * .18, .02, z + t * .16, c * s, slab ? 1.5 + r() * 1.7 * p : 1.3 + r() * 3.9 * p, t * s * .7, slab ? .018 + r() * .022 : .0035 + r() * r() * .015, 2.6 + r(), { flat: slab ? .20 + r() * .18 : .30 + r() * .5, steel: r() < .4 ? 1 : 0, rust: !slab && r() < .3 }) }
      for (let j = 0; j < 2; j++) {
        const s = j ? 1 : -1, lean = [.05 + r() * .12, .25 + r() * .25, .65 + r() * .5], pace = [.75 + r() * .5, .35 + r() * .75, .25 + r() * .55]
        for (let i = 0; i < 46 * p * few * (out.wet ? .4 : 1); i++) { const f = r() < .5 ? 0 : r() < .6 ? 1 : 2, a = lean[f] + bell() * .16, v = (1.5 + r() ** 1.5 * 13) * pace[f], dz = bell() * .45; sparks.add(x + s * r() * .30, .02 + r() * .03, z + bell() * .20, s * Math.cos(a) * v, Math.abs(Math.sin(a)) * v + .3, dz * v, .10 + r() ** 1.7 * .60, .0013 + r() ** 3 * .0042, 4 + r() * 3, .012 + r() * .022, .78 + r() * .34, 0, r() * .02) }
        out.whip(SWEAT, x + s * .10, .03, z + .05, s * .8, .6, Math.round(70 * p), 5.2 + r() * 2, { arcs: 3, wide: .8, size: 1.25, loose: .5, up: .8 })
      }
      out.slag(x, .08, z, 0, 1, .7, Math.round(8 * p)); if (p > .8) crack(x + bell() * .12, z, r() * 6.3, .72 * p, 1.35, 0); if (!out.wet) marks.add(DUST, x, z, r() * 6.3, 1.05 * p, 1.3, 40, .7); light(x, .22, z + .42, HOT, 1.1 * p, 3.2, 13); light(x, .55, z - .9, HOT, 2.2 * p, 5, 9); warp.add(SHOCK, x, .15, z, 0, 1, 0, .20, .2, 1.6 * p, .6)
    },
    // thrown against the barrier. Its two tubes ring: sparks leave them in sheaves, and what sat on them jumps off along the whole length: rust, water, dust. The fire stands behind the back that hit them
    wall(e) {
      const s = Math.sign(e.dir || e.x || 1), x = s * Math.min(Math.abs(e.x) + .44, 5.24), p = e.power ?? 1, high = e.y > 2.1, y = high ? e.y - .4 : 1.06          // the upper tube. Somebody who flies over it hits what stands behind
      out.rail(x, y, s, high ? .7 : 1); out.slag(x - s * .05, y, .05, -s * .5, .8, 1.1, 20); out.embers(x, y, 0, -s * .3, .9, 40, .8); out.shed(x, y, s, high ? .5 : 1); out.plates(x, y, s, 1); out.floor(x - s * .15, 0, -s, 6, .32, 2.8, .40)
      out.sweat(x - s * .25, e.y + .35, .10, s * .5, .8, 60, 7)          // it is knocked out of the one who hit it
      for (let i = 0; i < 2; i++) {          // a back strikes along the tube, not at one point: two uneven flashes, the second a moment later. A third on the lower tube would stand there alone like a firework, there it is enough that the steel scrapes
        const k = i ? 1 : .50 + r() * .30, z = .02 + (i - .5) * .34 + bell() * .08, a = .35 + bell() * .7, late = i ? 0 : .012
        flash.add(CORE, x, y, z, s * a, .94, 0, .05 + r() * .025, .27 * k, .42 * k, 1.2, 1, .93, .82, .5, 0, 0, late); flash.add(FAN, x, y, z, s * (a + .15), .89, 0, .06 + r() * .03, .55 * k, 1.15 * k, 1, 1, .84, .62, .45, 0, 0, late)
      }
      out.grind(x, y, .05, -s * .30, .95, 110 * p, .11, 15, .35, .30); if (!high) out.grind(x, y * .65, .28, -s * .25, .97, 60 * p, .07, 12, .35, .24)          // steel goes on scraping under his weight
      light(x - s * .02, y + .10, .40, [1, .86, .68], 1.7 * p, 4.5, 14); light(x + s * .10, y + .30, -.55, HOT, 8 * p, 7, 8); warp.add(SHOCK, x, y, 0, -s, .2, 0, .20, .2, 1.8 * p, 1)          // close to the steel, so one side of the body is bright and the other stays dark
    },
    // a flying thing meets another, or its end
    burst(e) {
      const soft = e.look === 'lightning' && lightning.near(e.x, e.y)
      if (soft || e.ball) {          // the ball: struck, lost, met by a shot, or only gone out at the end of its way
        const over = soft && soft.left < .1; stop(e, -1); lightning.pop(e.x, e.y, soft ? soft.r : .25, over ? .45 : 1); if (!over) { spray(e.x, e.y, 30); warp.add(SHOCK, e.x, e.y, .08, 1, 0, 0, .12, .10, .7, .7) } return
      }
      if (e.look === 'lightning') { stop(e, -1); lightning.discharge(e, .7); return }
      const ball = stop(e, -1); if (ball) { if (met.both) fire.meet(met.x, met.y, .1, ball.r, ball.hot); else fire.fade(ball.x, ball.y, .1, ball.dir, ball.r, ball.hot); if (!met.other) return }          // two shots met, or one has come to its end alone. A ball that survives is still in the list of the rules and burns on
      if (e.look === 'wave') { out.floor(e.x, 0, 0, 5, .34, 1.4, .44); for (let i = 0; i < 3; i++) smoke.add(BURST, e.x + bell() * .12, .04, -.2 - i * .06, bell() * .8, 1.8 + r(), 0, .5, .3, .75 + r() * .4, 1.57 + bell() * .5, 0, .85, ...ASH, 2.6, { flip: r() < .5, drag: 5, grow: 12, from: 1, long: 1.2, wait: i * .02 }); for (let i = 0; i < 12; i++) stones.add(e.x, .03, bell() * .3, bell() * 2.2, 1.4 + r() * 2.8, bell(), .006 + r() * .014, 2); light(e.x, .6, -.5, FIRE, 3.5, 6, 8); return }
      const k = e.small ? .6 : 1, a = r() * 6.283, dx = Math.cos(a), dy = Math.abs(Math.sin(a)); for (let i = 0; i < 40 * k * few; i++) { out.spray(dx, dy, i % 3 ? Math.abs(bell()) * .7 : r() * 3, r() * 6.283, W); const s = 2 + r() ** 1.4 * 11; sparks.add(e.x, e.y, .1, W[0] * s, W[1] * s, W[2] * s, .06 + r() * r() * .26, .0014 + r() * .0016, 6 + r() * 2, .012 + r() * .014, 1, .8, 0, 5) }
      flash.add(FAN, e.x, e.y, .3, dx, dy, 0, .07, .24 * k, .4 * k, 1.1, .8, .9, 1, .5); light(e.x, e.y, .5, [.75, .87, 1], .7 * k, 3, 18); warp.add(SHOCK, e.x, e.y, .1, dx, dy, 0, .10, .05, .45 * k, .8)
    },
    // somebody throws. What is thrown at a body right in front of it never flies in any picture: then this is all the hit knows about it
    shoot({ side, look, r: radius, hot, x, y, dir = side ? -1 : 1, signature, ball }) {
      const q = sent[side]; if (!q) return
      q.look = look; q.hot = !!hot; q.r = look === 'arrow' ? ARROW : radius || (hot ? SIZE * 1.3 : SIZE)
      if (ball) lightning.leave(x, dir, radius || .25); else if (look === 'lightning' && Number.isFinite(x) && Number.isFinite(y)) lightning.discharge({ x, y, dir }, signature ? .68 : .44)
    },
    // casts: what somebody has in mind who begins a move. The ball of lightning is wound up in another way than the bolt
    // from: so far the wind-up has come already when it turns out to be a ball
    casts(side, shot, from = 0) { if (sent[side]) Object.assign(sent[side], { round: shot?.ball ? shot.r : 0, from }) },
    arc(side, where, k, dir, signature) {
      palm(where, 'L', left); palm(where, 'R', right)
      lightning.charge(side, left, right, k, dir, signature, signature ? 0 : sent[side]?.round, sent[side]?.from)
    },
    bolts: lightning.draw,
    // what the skills throw: see craft.js. draw: a bow of fire between the hands of somebody, once per picture until it is let go
    craft, forge, deck, coals, haul(side, where) { const h = where('handR'); palm(where, 'R', right); for (let i = 0; i < 3; i++) right[i] = (right[i] + h[i]) / 2; forge.haul(side, right) }, draw(side, where, k, dir) { palm(where, 'L', left); palm(where, 'R', right); craft.draw(side, left, right, k, dir) },
    // Fire gathers between the hands of somebody who is about to throw it. Once per picture until it leaves them: where(bone) as in follow(), k how far it has come (0 to 1), radius, hot and dir as the shot will have them. fx.charge(side, a, b, k, radius, hot, dir) does the same for two places of your own
    gather(side, where, k, radius, hot, dir) { palm(where, 'L', left); palm(where, 'R', right); fire.charge(side, left, right, k, radius, hot, dir) },
    charge(side, a, b, k, radius, hot, dir) { fire.charge(side, a, b, k, radius, hot, dir) },
    // everything that flies right now, once per picture. a: how far the picture is between two steps of the rules, for what must not stand still in slow motion
    shots(list, a = 1) {
      steel.begin(); for (const s of shots.values()) s.seen = false
      for (const s of list) {
        if (s.look === 'lightning') {
          // A restored replay can already have a bolt in flight, without a launch event.
          sent[s.side].look = s.look
          continue
        }
        let q = shots.get(s.id); if (!q) { q = { seen: true, x: s.x, y: s.y, dir: s.dir, look: s.look, spin: r() * 6, back: .3, way: .08, step: 0, side: s.side, went: 0, r: s.look === 'arrow' ? ARROW : s.r || SIZE, hot: !!s.hot, v: s.v || 6 }; shots.set(s.id, q); if (s.look === 'arrow') { fx.shoot(s); q.x = s.prevX ?? s.x; craft.born(s) } else if (s.look === 'fire') { fx.shoot(s); q.x = s.prevX ?? s.x; fire.born(s.id, s.side, q.x, s.y, s.dir, q.r, q.hot, q.v) } else if (s.look !== 'wave') warp.add(PUNCH, s.x, s.y, .1, s.dir, 0, 0, .12, .1, .3, .8) }
        q.seen = true; q.went = 0; const x = s.look === 'fire' || s.look === 'arrow' ? lerp(s.prevX ?? s.x, s.x, a) : s.x, moved = Math.abs(x - q.x), t = moved / Math.max(s.v || 6, 1)
        if (s.look === 'fire') fire.fly(s.id, x, s.y, moved, q.v)
        else if (s.look === 'arrow') craft.fly(s.id, x, s.y, moved, q.v)
        else if (s.look === 'wave') { q.step += moved; while (q.step > .17) { q.step -= .17; wave(x - s.dir * q.step, s.dir, s.id) } }
        else {
          const back = t * 52; q.spin += back; if (moved > .001) { q.back = back * .6; q.way = moved * .6 }          // the shutter is open for a little more than half of a picture. While everything stands still, the smear stays as it was
          for (let i = -1; i < 2; i++) { const y = s.y + i * .085, z = .12 + i * .05, a = q.spin + i * 1.9, bx = x - s.dir * Math.abs(i) * .10; steel.fly(bx, y, z, s.dir * q.way, 0, 0, -s.dir * a, -s.dir * q.back, .5 + i * .35, i ? 1.9 : 2.5, i ? .50 : .62); if (moved > .001) { trails.add(2000 + s.id % 50 * 4 + i, bx, y, z, i ? 1.0 : 1.6, i ? .020 : .034, .13, .82, 1.7, 1.02, .52); if (r() < .45) sparks.add(bx, y, z, -s.dir * (1 + r() * 2.5), bell() * .9, bell() * .6, .18 + r() * .30, .0026, 3.2, .03, .9) } if (Math.cos(a) > .93 && moved > .001) flash.add(GLINT, bx, y, z + .05, 1, 0, 0, .05, .11, .18, 1.3, .85, .93, 1, .3, a) }
          light(x, s.y, .42, HOT, .62, 3.2, 14, { key: 900 + s.id % 50 })                 // what is hot lights the floor and the fighters it passes
          if (moved > .001 && r() < .5) warp.add(PUNCH, x - s.dir * .1, s.y, .1, s.dir, 0, 0, .10, .16, .22, .7)
        }
        q.x = x; q.y = s.y
      }
      steel.thrown = steel.n; for (const [id, s] of shots) if (!s.seen) { shots.delete(id); if (s.look === 'fire') fire.gone(id, s.went, s.v); else if (s.look === 'arrow') craft.gone(id); else if (s.look !== 'wave') spill(s) }
    },
    // the chain: on while it is out, from the fist to its tip
    lash(on, from, to) { if (on && from && to) lash = { a: from, b: to, on: true }; else if (lash) lash.on = false },
    // a limb moved from one place to the next during the last picture. speed in metres a second
    limb(side, bone, from, to, speed) {
      const k = smooth(10, 30, speed); if (k <= 0 || now <= calm[side]) return; const id = keys[side][bone] ??= nextLimb++, w = WIDE[bone.replace(/[RL]$/, '')] ?? .06
      trails.add(id, to[0], to[1], to[2], k, w, .16, 0, AIR, AIR, AIR)
    },
    // the same for a whole fighter: where(bone) gives a place in the world. Once per picture. swings: this one strikes. Who gets up, falls or is thrown moves as fast and leaves no way behind
    follow(side, where, dt, swings = true) {
      const took = dt > 1e-6 ? dt : 1 / 60          // in the picture in which a blow lands time stands still already, but the fist has just made the last and fastest piece of its way
      lightning.follow(side, (n) => eyeOf(where, n)); const h = where('head'); if (h) { for (let i = 0; i < 3; i++) heads[side][i] = h[i]; if (spit[side].left > 0) pour(spit[side], h, where) }
      // a flash step in a scene carries the whole body along faster than anybody runs. Every smear would be a bar of light across the hall, so there is none
      const hip = eyeOf(where, 'root'), was = last[side].hip ??= [0, 0, 0]; let calmly = 1; if (hip) { calmly = 1 - smooth(9, 18, Math.hypot(hip[0] - was[0], hip[1] - was[1], hip[2] - was[2]) / took); for (let k = 0; k < 3; k++) was[k] = hip[k] }
      brake(side, where, dt, hip); const d = down[side]; if (d.left > 0 && hip) { d.left -= dt; if (hip[1] <= LOW) { d.left = 0; this.thud({ x: hip[0], z: hip[2] }) } else if (d.left <= 0) out.floor(hip[0], hip[2], 0, 6, .36, 2.0, .42) }
      let kick = 0; for (let i = 0; i < 4; i++) {
        const [end, joint, more, broad, thick] = LIMBS[i], a = where(joint), b = where(end), q = last[side][end] ??= { on: false, a: [0, 0, 0], b: [0, 0, 0] }; if (!a || !b) continue
        const c = typeof more === 'string' ? where(more) : b, l = c === b ? 1 + more / (Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1) : 1; for (let k = 0; k < 3; k++) W[k] = a[k] + (c[k] - a[k]) * l
        const out = Math.hypot(W[0] - q.b[0], W[1] - q.b[1], W[2] - q.b[2]), up = Math.hypot(a[0] - q.a[0], a[1] - q.a[1], a[2] - q.a[2]), k = swings && q.on && now > calm[side] && out < Math.min(2.4, took * 130) ? (i < 2 ? smooth(10, 30, out / took) : smooth(14, 34, out / took) * (1 - .95 * kick)) * calmly : 0; if (i < 2) kick = Math.max(kick, k)          // further than that nobody swings: the pose was changed
        if (k > 0) trails.add(100 + side * 10 + i, W[0], W[1], W[2], k, thick, .17, 0, AIR, AIR, AIR, a, clamp(up / Math.max(out, 1e-3), .15, 1), broad); q.on = true; for (let k = 0; k < 3; k++) { q.a[k] = a[k]; q.b[k] = W[k] }
      }
    },
    blood({ at, dir = 1, power = 1 }) { const d = aim(dir), l = Array.isArray(dir) ? Math.hypot(dir[0], dir[1]) || 1 : 1; out.spurt(at[0], at[1], at[2] ?? .1, d[0], d[1], (dir[2] || 0) / l, power) },          // the third part in the measure of the other two: spurt() brings the whole way to length one before it gets its speed
    sweat({ at, dir = 1, power = 1 }) { const d = aim(dir); out.sweat(at[0], at[1], at[2] ?? .1, d[0], d[1], Math.round(12 + power * 60), 4 + power * 9) },

    // ---- for the cut scenes
    // a white-hot line from one place to another
    beam(from, to, { power = 1, colour = [1, .78, .5], seconds = .35, wide = .10, matter = false } = {}) { flash.add(BEAM, from[0], from[1], from[2], to[0] - from[0], to[1] - from[1], to[2] - from[2], seconds, wide * .6, wide, 3 * power, ...colour, .1, 0, matter ? 1 : 0); light((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2 + .3, colour, 1.6 * power, 5, 3 / Math.max(seconds, .05)) },
    // a lamp that shines as long as it is asked for in every picture. key: which one
    lamp(at, colour = [1, .93, .84], power = 1, radius = 5, key = 901) { light(at[0], at[1], at[2], colour, power, radius, 14, { key }) },
    fire(at, { size = 1, seconds = 1, power = 1 } = {}) { return job('fire', at, [0, 1, 0], power, seconds, size) },
    steam(at, dir = [0, 1, 0], { amount = 1, seconds = 1, size = 1 } = {}) { return job('steam', at, dir, amount, seconds, size) },
    // like a grinder: a stream of sparks. seconds 0 stops a stream that was started at the same place
    sparks(at, dir = [0, 1, 0], amount = 1, seconds = .5) { return job('sparks', at, dir, amount, seconds, 1) },
    // freeze 0: it falls, 1: every drop hangs in the air. amount 0 ends it, red 0..1 is how much blood is in it
    rain(freeze = 0, { amount = 1, red = 0 } = {}) { const off = freeze === false || freeze == null || lamps.open > .5 && !red;          // under a blue sky no drops hang in the air
      rain.set(off ? 0 : +freeze, off ? 0 : amount, red) },
    // how much blood: 'full', 'low' or 'off', which throws sparks and dark dust instead. The settings of the game know only true and false. fx.gore('off') and fx.gore = false do the same, fx.gore.level tells it
    get gore() { return level }, set gore(v) { level(v) },

    /* dt: slowed seconds, real: true seconds. During a hit stop dt is 0: the bodies stand still, but matter shoots out and then creeps, so that the blow hangs in the air until time runs on */
    update(dt, camera, real = dt) {
      lightning.pass(real)
      if (awake === 1 || awake === 2) guest ||= thrown() !== woke || jobs.some((j) => j.left > 0 && j.x < 900)          // whatever flies up between two updates was not thrown by the warm-up
      if (awake === 2) { awake = 3; const wet = rain.want !== MIST; if (!guest && !wet) this.clear(true); else { coals.forget(900); if (!wet) rain.clear(); if (lash?.a[0] > 900) { lash = null; steel.clear() } } }          // what was only thrown to be drawn once goes away again. Has a real blow come meanwhile, it stays, and the rest dies by itself far away
      else if (loaded && !awake && !parts.some((p) => p !== marks && p.meshes.some((m) => m.visible))) wake(camera)          // the first picture, nothing flies yet
      const stopped = real > 0 && dt < real * .03; hold = stopped ? hold + real : 0; const pace = stopped ? lerp(1, .26, smooth(.045, .12, hold)) : real > 0 ? dt / real : 0, step = stopped ? real * pace : dt
      now += step; truth += real; shared.uClock.value.set(now, truth); shared.uShut.value = clamp(pace * 2.4, .10, 1);          // a scene holds a blow with a hundredth of the pace, not with none: what bursts there goes on as it does in a fight, or it would freeze in its first picture. Wanted slow motion is never below a tenth
      camera.updateMatrixWorld(); { const m = camera.matrixWorld.elements; eye.x = m[12]; eye.y = m[13]; eye.z = m[14]; eye.k = 2 / camera.projectionMatrix.elements[5] }
      for (const j of jobs) if (j.left > 0) work(j, Math.min(step, j.left)); else j.what = ''
      if (lash) { steel.lash(lash.on, lash.a, lash.b, step); if (lash.on && step > 1e-5 && steel.out > .5) whip(step); if (!lash.on && steel.out <= 0) lash = null }
      fire.update(now, step); strokes.begin(); craft.update(step, real); if (awake === 1) forge.fall(FALLS, 0); forge.update(step, real);          // what falls is told anew for each picture, so it has to be there in the one that is drawn as well
      coals.update(step); deck.update(step, real); strokes.flush(); let root = group; while (root.parent) root = root.parent; lamps.update(root === group ? null : root, step, real); out.wet = lamps.wet
      sparks.update(now, truth); smoke.update(now, truth); flash.update(now, truth); liquid.update(now); splash.update(now, camera); marks.update(now); stones.update(now); trails.update(now * .67 + truth * .33, camera, real); rain.update(dt, real, camera); const hall = quality === 'low' ? null : lamps.hall; if (hall) { steelAt[0].at = hall.uPourAt.value; steelAt[0].power = hall.uHot.value; steelAt[1].at = hall.uDoorAt.value; steelAt[1].power = hall.uHot.value * hall.uDoor.value } warp.update(now, truth, hall && steelAt)
      sparks.flush(now); smoke.flush(now, camera); flash.flush(); liquid.flush(now); splash.flush(now); marks.flush(now); stones.flush(now); steel.loose(step, .6 / 60, ring); steel.flush(); warp.flush(); for (const [m, d] of thin) { d.visible = m.visible; if (m.isInstancedMesh) d.count = m.count }
      if (awake === 1) woke = thrown()
    },
    // the next picture draws every effect once, unseen: shaders are ready and pictures are on the card before the first blow. The first update does it by itself if nobody called it before.
    // Every call does it again: while the game loads the first one only builds the shaders, the second one is really drawn
    async warm(gl, scene, camera) { await files; if (awake !== 1) wake(camera) },
    // the floor of another arena: what is torn out of it is steel or stone. within: only as long as draw() takes, with one plate in the picture, so that its shader is there before anybody tears one out
    pave(floor) { paved = out.paved = floor; stones.wood = floor === 'wood'; plates.stone = floor === 'stone' },
    within(paved, draw) { const m = plates.plates, was = plates.stone, { visible, count } = m; plates.stone = paved === 'stone'; m.visible = true; m.count = 1; try { return draw() } finally { plates.stone = was; m.visible = visible; m.count = count } },
    // a new round: the air is clean, the floor remembers. clear(true) for a new match washes the floor too
    clear(floor = false) { for (const p of parts) if (p !== marks || floor) p.clear(); for (const w of slid) { w.until = -9; w.load = 0; for (const q of w.feet) { q.on = false; q.way = q.dust = q.fire = q.wet = 0 } } if (floor) broken.fill(99); for (const [, d] of thin) d.visible = false; warp.clear(); lamps.clear(); fire.clear(); craft.clear(); forge.clear(); deck.clear(); coals.clear(); lightning.clear(); for (const s of sent) s.look = ''; for (const j of jobs) j.left = 0; shots.clear(); lash = null; hold = 0; for (const s of last) for (const k in s) delete s[k]; heads[0][1] = heads[1][1] = calm[0] = calm[1] = -9; spit[0].left = spit[1].left = down[0].left = down[1].left = 0; broke.t = -9 },
    dispose() { for (const p of parts) p.dispose(); for (const [, d] of thin) d.material.dispose(); warp.dispose(); lamps.dispose(); lightning.dispose(); group.removeFromParent() },
  }
  // what has stopped a shot: 1 a body, -1 steel. It is written on the shot that flew there, for this one picture. by: who threw it. A burst names nobody: there two shots have met, or one has struck the barrier
  // It gives back the ball of fire among them, if there is one, and leaves in `met` what else was there: shots of both sides, others than fire, and the middle of them
  const met = { both: false, other: false, x: 0, y: 0 }
  function stop(e, went, by = e.by) {
    let ball = null, n = 0, sides = 0; met.other = false; met.x = met.y = 0
    for (const s of shots.values()) if ((by ?? s.side) === s.side && Math.abs(s.x - e.x) < 1 && Math.abs(s.y - e.y) < 1) { s.went = went; n++; sides |= 1 << s.side; met.x += s.x; met.y += s.y; if (s.look !== 'fire' && s.look !== 'arrow') met.other = true; else if (!ball || s.r > ball.r) ball = s }
    met.both = sides === 3; met.x /= n || 1; met.y /= n || 1; return ball
  }
  // the ball of fire that a hit or a guard speaks of: the one that flew there, or the one that was thrown so near that no picture has shown it
  function burning(e, ball) { const q = sent[e.by]; return ball || (/^(fire|arrow)$/.test(e.look ?? q?.look) ? q : null) }
  const sized = (b, ball) => { if (!ball) return b; const k = ball.r / SIZE * (ball.hot ? 1.15 : 1); return { ...b, core: b.core * k, fan: b.fan * k, jet: b.jet * k, lick: b.lick * k, lamp: b.lamp * k, embers: Math.round(b.embers * k) } }
  // the middle of a hand: the joint is at its root, so a little further along the arm
  const left = [0, 0, 0], right = [0, 0, 0], palm = (where, s, to) => { const h = where('hand' + s), f = where('fore' + s), l = Math.hypot(h[0] - f[0], h[1] - f[1], h[2] - f[2]) || 1; for (let i = 0; i < 3; i++) to[i] = h[i] + (h[i] - f[i]) / l * .09 }
  // three blades have come to the end of their flight. Steel sends them back, hard: a guard, armour, another blade, the barrier. A body lets them go on, and they come out behind it. If nothing stopped them, the round is over, and they fly on and fall. Always past the fighters and never before a face. They turn over, jump on the floor and lie there until they are cold
  function spill(q) {
    const [on, more, up, high] = q.went < 0 ? [-3.6, -3.4, 2.2, 3.2] : q.went ? [2.6, 3, 1.2, 2.6] : [6, 2.6, .2, .8], far = q.went > 0 ? .34 : 0
    for (let i = -1; i < 2; i++) { const v = q.dir * (on + r() * more); steel.drop(q.x + q.dir * (far - Math.abs(i) * .10), q.y + i * .085, far ? -.26 - r() * .10 : .16 + i * .06, v, up + r() * high, far ? -.3 - r() * 1.4 : (i < 1 ? 1 : -1) * (1.6 + r() * 1.6), -q.dir * (q.spin + i * 1.9), -Math.sign(v) * (18 + r() * 20), .5 + i * .35, i ? 1.9 : 2.5, i ? .50 : .62) }
  }
  function ring(x, y, z, hard) { for (let i = 0; i < 3 + hard; i++) sparks.add(x, y + .01, z, bell() * 1.6, .4 + r() * hard * .5, bell() * 1.4, .10 + r() * .22, .0018 + r() * .0012, 4, .02, .9) }
  function level(v) { out.gore = level.level = v === true ? 'full' : v === false ? 'off' : v }
  level(true)
  // every effect once, a kilometre away. It has to be a real picture of the game: the mirror, the shadows and the lamps of the scene each need their own shader
  const FALLS = [{ id: -4, x: 1000, y: 2, k: 8, fall: 15, wide: .4, age: 20 }], MIST = .08, thrown = () => { let n = 0; for (const p of parts) if (p.pool) n += p.pool.at; return n }
  function wake(camera) {
    awake = 1; const x = 1000, e = { x, y: 1.1, dir: 1, kind: 'crush', level: 'high', who: 'mako', dead: true }
    fx.hit(e); fx.block(e); fx.slam({ x, power: 1 }); fx.wall({ x, y: 1.1, dir: 1 }); fx.beam([x - 1, 1, 0], [x + 1, 1, 0]); fx.lash(true, [x - 1, 1, 0], [x + 1, 1, 0]); fx.rain(0, { amount: MIST }); warp.add(PUNCH, x, 1, 0, 1, 0, 0, 1, .2, .3, 1); deck.pull(0, x, 1, 2.9, false); deck.tow(0, 2.4, 1.4); coals.lay(0, { x0: x - .6, x1: x + .6, face: 1, hot: true, lit: .01, time: 9 }); coals.hold(0, 40); lightning.charge(0, [x, 1, 0], [x + .2, 1, 0], 1, 1, false)
    for (let i = 0; i < 3; i++) { fx.limb(0, 'handR', [x + i * .2, 1, 0], [x + .2 + i * .2, 1.1, 0], 20); fx.shots([{ id: -1, x: x + i * .1, y: 1, dir: 1, look: 'knife', v: 7, side: 0 }, { id: -2, x: x + i * .1, y: 1, dir: 1, look: 'fire', v: 6, r: SIZE, side: 0 }, { id: -3, x: x + i * .1, y: .3, dir: 1, look: 'arrow', v: 9, side: 0 }]); craft.draw(1, [x + .4, 1.2, 0], [x - .2, 1.2, 0], .9, 1); forge.haul(0, [x, 1.9, 0]); forge.fall(FALLS, 1 / 60); if (!i) forge.crash({ x, y: 0, on: 'floor' }); fx.update(1 / 60, camera, 1 / 60) }
    shots.delete(-2); shots.delete(-3); craft.gone(-3); sent[0].look = ''; woke = thrown(); guest = false
  }
  flash.meshes[0].onAfterRender = () => { if (awake === 1) awake = 2 }
  function wave(x, dir, id) {
    // the plates break open: a tongue of fire and dark smoke out of every crack, dust to both sides, stones, sparks, and a lamp that runs with it
    const tall = .55 + r() * r() * .75; smoke.add(BURST, x, .03, -.16 - r() * .12, dir * (1.4 + r()), 1.6 + r() * 1.6, 0, .34 + r() * .22, .26 * tall, tall, dir * (1.15 + bell() * .35), 0, .9, ...ASH, 3.4, { flip: dir < 0, drag: 5, lift: .4, grow: 11, from: 1, long: 1.25 }); if (r() < .6) smoke.add(BURST, x - dir * .10, .05, -.34, dir * .5, 1.0 + r(), 0, .6 + r() * .4, .20, .55 + r() * .45, dir * (1.4 + bell() * .5), 0, .7, ...ASH, 0, { flip: dir < 0, drag: 4, lift: .3, grow: 7, from: 6 })
    if (r() < .7) smoke.add(ROLL, x, 0, (r() < .4 ? .30 : -.34) + bell() * .1, dir * 1.8, 0, bell() * .5, .45 + r() * .4, .20, .50 + r() * .35, 0, 0, .5, ...DUSTY, 0, { low: true, flip: dir < 0 }); crack(x, 0, dir > 0 ? 0 : 3.14, .30, 1.5, .7); if (r() < .5) flash.add(FAN, x, .10, .05, dir * .5, .87, 0, .06, .22, .42, .7, 1, .62, .30, .3, bell() * .4)
    for (let i = 0; i < 4; i++) stones.add(x, .03, bell() * .15, dir * (.6 + r() * 2.0), 1.6 + r() * 2.8, bell(), .006 + r() * .016, 2); for (let i = 0; i < 14 * few; i++) sparks.add(x, .03, bell() * .1, dir * (.5 + r() * 5), 1 + r() ** 1.5 * 7, bell() * 1.6, .12 + r() * r() * .5, .0014 + r() * .0018, 4.5, .012 + r() * .012, .8 + r() * .3); light(x, .55, .30, FIRE, 2.4, 5, 8, { key: 900 + id % 90 })
  }
  function job(what, at, dir, amount, seconds, size) {
    const l = Math.hypot(dir[0], dir[1], dir[2]) || 1, dx = dir[0] / l, dy = dir[1] / l, dz = dir[2] / l; let j = null; for (const q of jobs) if (q.left > 0 && q.what === what && Math.hypot(q.x - at[0], q.y - at[1], q.z - at[2]) < .25 && q.dx * dx + q.dy * dy + q.dz * dz > .85) j = q; if (!j) for (const q of jobs) if (q.left <= 0) { j = q; if (what === 'fire') warp.add(BREATH, at[0], at[1] + size * .85, at[2] - .12, 0, 1, 0, seconds + .7, size * .5, size * .95, .5 * Math.min(amount, 1.5), 1); break } if (!j) return null
    j.what = what; j.left = seconds; j.x = at[0]; j.y = at[1]; j.z = at[2]; j.dx = dx; j.dy = dy; j.dz = dz; j.amount = amount; j.size = size; return j
  }
  // what a source gives off during `t` seconds
  function work(j, t) {
    j.left -= t; if (j.what === 'sparks') {
      let all = 0; for (const q of jobs) if (q.left > 0 && q.what === 'sparks') all += q.amount; j.owed += t * 760 * few * j.amount / Math.max(1, all / 3.2); const n = Math.floor(j.owed); j.owed -= n          // many jets at once share the pool, or the last one would erase the first
      out.stream(j.x, j.y, j.z, j.dx, j.dy, j.dz, n, t, truth); if (r() < t * 26) { const s = (.030 + r() * .035) * Math.min(.7 + j.amount * .4, 1.5) * room(j.x, j.y, j.z); flash.add(CORE, j.x + bell() * .02, j.y + bell() * .02, j.z + .04, j.dx, j.dy, 0, .035 + r() * .03, s, s * 1.7, .9, 1, .92, .78, .3, bell() * .9, 0, 0, 1) }
      light(j.x + j.dx * .3, j.y + j.dy * .3, j.z + .65, HOT, Math.min((.5 + r() * .5) * j.amount, .9), 4, 9, { key: 500 + jobs.indexOf(j) }); return
    }
    j.owed += t * (j.what === 'fire' ? 26 : 22)
    while (j.owed >= 1) {
      j.owed--; const a = r() * 6.283, b = Math.abs(bell()) * .34
      if (j.what === 'fire') { smoke.add(FLAME, j.x + bell() * .20 * j.size, j.y + (.12 + r() * .16) * j.size, j.z + bell() * .14 * j.size, bell() * .25, (.5 + r() * .8) * j.size, 0, .75 + r() * .5, .30 * j.size, (.62 + r() * .28) * j.size, 1.5 + bell() * .4, bell() * .5, Math.min(.16 * j.amount, .3), ...SOOT, 3.3 * Math.min(j.amount, 1.2), { flip: a > 3.14, drag: 1.1, lift: 1.7 * j.size, long: 1.35 }); if (r() < .7) sparks.add(j.x + bell() * .2 * j.size, j.y + r() * .3, j.z, bell() * .8, 1.2 + r() * 2.4, bell() * .5, .5 + r() * .8, .0022, 1.2, .02, .85, 0, 0, -1.2) }
      else { const v = (1.6 + r() * 3.0) * j.size, k = r() * .16 * j.size; smoke.add(WISP, j.x + j.dx * k + bell() * .03, j.y + j.dy * k, j.z + bell() * .06, (j.dx + Math.cos(a) * b) * v, (j.dy + Math.sin(a) * b) * v, (j.dz + bell() * .25) * v, .7 + r() * 1.0, (.05 + r() * .05) * j.size, (.42 + r() * .62) * j.size, a, bell() * 2, (.06 + r() * .12) * j.amount, ...STEAM, 0, { flip: r() < .5, drag: 2.6, lift: .8, grow: 1.8, from: r() * 4 | 0 }) }
    }
    if (j.what === 'fire') light(j.x, j.y + .4 * j.size, j.z + .4, [1, .50, .16], (1.0 + .4 * Math.sin(truth * 31) + r() * .4) * j.amount * j.size, 6, 5, { key: 500 + jobs.indexOf(j) })
  }
  // sparks spring off the links while the chain runs out
  function whip(t) {
    turn += t * 320 * few; const L = steel.line; while (turn > 1) { turn--; const k = Math.floor(r() ** .6 * 46) * 3, a = r() * 6.283, s = 1 + r() * 4; sparks.add(L[k], L[k + 1], L[k + 2], (L[k] - steel.old[k]) / t * .12 + Math.cos(a) * s, (L[k + 1] - steel.old[k + 1]) / t * .12 + Math.sin(a) * s, bell() * 1.5, .08 + r() * .25, .0022, 4, .024, .95) }
    const e = 46 * 3; trails.add(3000, L[e], L[e + 1], L[e + 2], .9, .05, .10, .6, 1.5, .62, .16); trails.add(3001, L[90], L[91], L[92], .6, .04, .09, .4, .8, .34, .12); light(L[e], L[e + 1] + .1, L[e + 2] + .25, FIRE, 1.0, 4, 10, { key: 3000 })
  }
  return fx
}
