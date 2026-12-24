// Hit effects: what a blow looks like. Every layer lives in its own fixed pool on the graphics card; this file says which layers make which blow, how big they are and when they come.
import * as THREE from 'three'
import { chance, clamp, lerp, smooth } from '../math.js'
import { Lamps } from './lamps.js'
import { Sparks } from './sparks.js'
import { Smoke, BURST, ROLL, WISP } from './smoke.js'
import { Flash, CORE, FAN, GLINT, BEAM } from './flash.js'
import { Liquid, SWEAT, BLOOD } from './liquid.js'
import { Marks, BLOT, BURN, CRACK, WET, DUST } from './marks.js'
import { Stones } from './stones.js'
import { Trails } from './trails.js'
import { Steel } from './steel.js'
import { Rain } from './rain.js'
import { Warp, SHOCK, PUNCH } from './warp.js'
import { createMatter, DUSTY, SOOT, STEAM, HIDE, GREY } from './matter.js'

// core, fan, jet, bend: metres. fine, long, slag, embers, sweat, blood, rags, dust: how many. speed: metres a second, life: how long its sparks live. lamp: candela, fade: how fast it dies
const BLOW = {
  light: { core: .13, fan: .42, fine: 26, long: 5, slag: 1, embers: 0, speed: 13, life: .42, sweat: 14, blood: 0, jet: .22, heat: 1.2, rags: 0, dust: 0, bend: .38, lamp: .28, fade: 20, power: .35 },
  solid: { core: .22, fan: .80, fine: 70, long: 11, slag: 4, embers: 14, speed: 18, life: .72, sweat: 38, blood: 3, jet: .56, heat: 2.0, rags: 3, dust: 2, bend: .68, lamp: .55, fade: 14, power: .6 },
  heavy: { core: .34, fan: 1.50, fine: 200, long: 28, slag: 14, embers: 90, speed: 32, life: 1.1, sweat: 130, blood: 8, jet: 1.95, heat: 3.4, rags: 16, dust: 10, bend: 1.25, lamp: 1.05, fade: 9, power: 1 },
  crush: { core: .44, fan: 1.70, fine: 230, long: 32, slag: 24, embers: 120, speed: 34, life: 1.2, sweat: 140, blood: 10, jet: 2.40, heat: 4, rags: 20, dust: 12, bend: 1.6, lamp: 1.15, fade: 8.5, power: 1.2 },
  lash: { core: .14, fan: .60, fine: 64, long: 10, slag: 4, embers: 8, speed: 18, life: .6, sweat: 16, blood: 3, jet: .32, heat: 1.4, rags: 1, dust: 0, bend: .42, lamp: .34, fade: 16, power: .4 },
}
// what flies depends on what was struck: how much of each, how cold its sparks are, the colour of its dust
const STUFF = {
  skin: { sparks: .75, slag: .8, sweat: 1, blood: 1, cold: 0, tint: DUSTY }, leather: { sparks: .85, slag: 1, sweat: .35, blood: .3, cold: 0, tint: HIDE }, steel: { sparks: 1.35, slag: 1.3, sweat: .3, blood: 0, cold: .55, tint: GREY },
}
const WEARS = { mako: { high: 'skin', mid: 'skin', low: 'leather' }, sable: { high: 'skin', mid: 'skin', low: 'steel' } }
const HOT = [1, .66, .34], WHITE = [.80, .90, 1]
const FAST = ['handR', 'handL', 'footR', 'footL', 'shinR', 'shinL'], WIDE = { hand: .070, fore: .055, foot: .085, toe: .06, shin: .075, head: .10 }

export function createFx({ renderer, quality = 'high', base } = {}) {
  if (globalThis.matchMedia?.('(pointer: coarse)').matches) quality = 'low'          // touch devices load smaller pictures and throw half as many sparks and drops
  const v3 = () => new THREE.Vector3(), r = chance(4711), few = quality === 'low' ? .5 : 1, group = new THREE.Group(); group.name = 'fx'
  const shared = { uClock: { value: new THREE.Vector2() }, uShut: { value: 1 }, uPix: { value: .001 }, uLampDir: { value: [v3(), v3(), v3()] }, uLampCol: { value: [v3(), v3(), v3()] }, uSky: { value: v3() }, uGround: { value: v3() }, uFlashAt: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uFlashCol: { value: [v3(), v3(), v3(), v3()] } }
  const lamps = new Lamps(shared), sparks = new Sparks(shared, r, { count: quality === 'low' ? 900 : 1800 }), smoke = new Smoke(shared, r, { renderer, quality, base: base ?? (import.meta.env?.BASE_URL ?? './') + 'fx/' }), flash = new Flash(shared, r), liquid = new Liquid(shared, r, { count: quality === 'low' ? 550 : 1100 }), marks = new Marks(shared, r), stones = new Stones(shared, r), trails = new Trails(shared), steel = new Steel(shared), rain = new Rain(shared), warp = new Warp(shared, r)
  const parts = [sparks, smoke, flash, liquid, marks, stones, trails, steel, rain]; for (const p of parts) group.add(...p.meshes); group.add(lamps.group)
  for (const m of [...smoke.meshes, ...liquid.meshes, ...marks.meshes, ...trails.meshes, ...rain.meshes, sparks.floor]) m.layers.set(3)          // the wet floor mirrors sparks, flashes, steel and stones, but nothing that is thin or lies on it
  const jobs = Array.from({ length: 16 }, () => ({ what: '', left: 0, owed: 0, x: 0, y: 0, z: 0, dx: 0, dy: 1, dz: 0, amount: 1, size: 1 })), keys = [{}, {}], shots = new Map(), last = [{}, {}], W = [0, 0, 0]
  const out = createMatter({ sparks, smoke, liquid, r, few }), bell = out.bell
  let now = 0, truth = 0, hold = 0, lash = null, turn = 0

  sparks.onland = (x, z, heat, hit, width) => { if (heat > .35) marks.add(BURN, x, z, r() * 6.3, .018 + width * 2.2, 1, 14, .9, heat * .9) }
  liquid.onland = (x, z, vx, vy, vz, width, kind) => { if (r() > (kind === BLOOD ? width < .0022 ? .4 : 1 : .35)) return; const s = Math.hypot(vx, vz), slant = clamp(s / Math.max(-vy, 1), 0, 2.2); marks.add(kind === BLOOD ? BLOT : WET, x, z, Math.atan2(vz, vx), (kind === BLOOD ? .006 : .010) + width * (kind === BLOOD ? 6.4 : 3), 1 + slant * .8, kind === BLOOD ? 600 : 5) }
  const light = (x, y, z, c, power, radius, fade, more) => lamps.cast(x, y, z, c[0], c[1], c[2], power, radius, fade, more)
  const aim = (d) => { if (typeof d === 'number') return [Math.sign(d) * .97, .24]; const l = Math.hypot(d[0], d[1]) || 1; return [d[0] / l, d[1] / l] }

  function blow(x, y, z, dx, dy, b, what) {
    const s = STUFF[what], p = b.power
    flash.add(CORE, x, y, z + .10, dx, dy, 0, .045 + p * .035, b.core, b.core * 1.35, 1, 1, .96, .88, .5, bell() * .5); flash.add(FAN, x, y, z + .05, dx, dy, 0, .05 + p * .05, b.fan * .55, b.fan, .8, 1, .80, .55, .45, bell() * .3)
    out.shower(x, y, z, dx, dy, b, { n: s.sparks, cold: s.cold }); out.slag(x, y, z, dx, dy, p, Math.round(b.slag * s.slag)); if (b.embers) out.embers(x, y, z, dx, dy, Math.round(b.embers * s.sparks), .5 + p * .5, s.cold * .5); out.jet(x, y, z, dx, dy, b.jet, b.heat, .42 + p * .36, s.tint); if (b.rags) out.rags(x, y, z, dx, dy, b.rags, b.jet * .95, .50, s.tint)
    out.sweat(x + dx * .06, y, z, dx, dy + .10, Math.round(b.sweat * s.sweat), 5 + p * 8); if (s.sweat > .5 && p > .5) out.mist(x, y, z, dx * (.5 + p * .5), dy, Math.round(1 + p * 2), .16 + p * .16, .05)
    if (b.blood * s.blood >= 1) out.blood(x + dx * .05, y, z + .06, dx, dy + .12, Math.round(b.blood * s.blood), 4 + p * 6)
    if (b.dust) out.floor(x + dx * .25, 0, dx, b.dust, .16 + p * .30, 1.0 + p * 3.2, .30 + p * .22)
    light(x - dx * .10, y + .12, z + .50 + p * .25, HOT, b.lamp * (1.1 + p * .3), 3.5 + p * 2.5, b.fade); if (b.slag > 8) light(x + dx * .7, .7, z + .3, [1, .50, .18], b.lamp * .22, 3.4, 2.4, { real: false })
    warp.add(SHOCK, x, y, z, dx, dy, 0, .09 + p * .08, b.bend * .15, b.bend, .22 + p * .34); if (p >= .6) warp.add(PUNCH, x, y, z, dx, dy, 0, .09, b.bend * .35, b.bend * .5, .5 * p)
  }

  const fx = {
    group, warp: warp.group, lamps: lamps.group, flashes: lamps.flashes, ready: smoke.ready,
    // somebody is hit. kind says how, dir where to, power 0..1.2 how hard, who takes it. what: skin, leather or steel, if it is known better than from the level
    hit(e) {
      const kind = BLOW[e.kind] ? e.kind : 'solid', b = BLOW[kind], dir = Math.sign(e.dir || (e.by === 1 ? -1 : 1)), up = e.launch ? 1.55 : e.slam ? -1.0 : e.level === 'high' ? .16 : e.level === 'low' ? .22 : .10, l = Math.hypot(1, up), dx = dir / l, dy = up / l, x = e.x, y = Math.max(e.y, .12), z = e.z ?? .1
      if (e.armor) { out.shower(x, y, z, -dx, .2, BLOW.solid, { n: .9, cold: .7 }); flash.add(FAN, x, y, z + .2, -dx, .3, 0, .09, .4, .6, 1.1, 1, .88, .72, .5); light(x - dx * .2, y, z + .4, HOT, .7, 4, 14); warp.add(SHOCK, x, y, z, -dx, 0, 0, .12, .1, .6, .6); return }
      if (e.kind === 'lash') steel.strike()
      const what = STUFF[e.what] ? e.what : WEARS[e.who]?.[e.level] || 'skin', final = e.dead || e.last && e.kind === 'crush'; blow(x, y, z, dx, dy, b, what)
      if (e.counter && !final) { flash.add(FAN, x, y, z + .2, dx, dy, 0, .16, b.fan * .9, b.fan * 1.45, .9, 1, .84, .6, .6, .5); out.shower(x, y, z, dx, dy, b, { n: .5, spread: 1.4 }) }
      if (final) this.ko(x, y, z, dx, dy)
    },
    // the blow that ends it: a wall of sparks, sweat, slag and blood that hangs in the air while time nearly stops
    ko(x, y, z, dx, dy) {
      const b = BLOW.crush; out.shower(x, y, z, dx, dy, b, { n: 1.1, fork: .5, spread: 1.5 }); out.slag(x, y, z, dx, dy, 1.3, 26); out.rags(x, y, z, dx, dy, 14, 1.5, .5); out.sweat(x, y, z, dx, dy + .15, 90, 13); out.blood(x, y, z + .05, dx, dy + .15, 12, 10); out.embers(x, y, z, dx, dy, 90, 1.3)
      flash.add(FAN, x, y, z - .5, dx, dy, 0, .24, 1.6, 2.6, .8, 1, .72, .42, 0); flash.add(FAN, x, y, z - .5, -dx, .4, 0, .16, .9, 1.4, .5, 1, .72, .42, 0); out.jet(x, y, z, dx, dy, 2.2, 5, .55); light(x - dx * .2, y + .1, z + .5, HOT, 1.7, 8, 3.2); warp.add(SHOCK, x, y, z, dx, dy, 0, .32, .3, 2.6, 1)
    },
    // steel on steel: hard, small, cold, and it comes back at the one who struck
    block(e) {
      const dir = Math.sign(e.dir || 1), hard = BLOW[e.kind]?.power ?? .6, x = e.x, y = e.y, z = (e.z ?? .1) + .08, n = Math.round((18 + 44 * hard) * few), t = bell() * .9
      for (let i = 0; i < n; i++) { out.spray(-dir, .12, i % 3 ? Math.abs(t + bell() * .35) : .3 + Math.abs(bell()) * 1.5, r() * 6.283, W); const s = (3 + 12 * r() ** 1.6) * (.6 + hard * .5); sparks.add(x, y, z, W[0] * s, W[1] * s, W[2] * s, .05 + r() * r() * .28, .0014 + r() * r() * .0030, 6 + r() * 3, .012 + r() * .014, .85 + r() * .3, 1, r() * r() * .02, 6) }
      flash.add(FAN, x, y, z + .1, -dir, .2, 0, .06 + hard * .03, .16 + hard * .24, .26 + hard * .34, 1.0, .74, .87, 1, .5, bell() * .6); flash.add(CORE, x, y, z, -dir, .2, 0, .05, .06 + hard * .06, .10 + hard * .07, .9, .70, .85, 1, .5)
      smoke.add(WISP, x, y, z + .12, -dir * .6, .2, 0, .30, .06, .20 + hard * .10, r() * 6, 0, .16, ...STEAM); if (hard > .5) out.slag(x, y, z, -dir, .4, .5, Math.round(hard * 4)); if (hard > .9) out.floor(x + dir * .35, 0, dir, 3, .26, 1.4, .34)
      light(x - dir * .15, y, z + .4, [.62, .80, 1], .35 + hard * .75, 3, 20); warp.add(SHOCK, x, y, z, -dir, 0, 0, .09, .05, .24 + hard * .26, .35 + hard * .3)
    },
    // turned aside in the last moment: one hard fan of sparks, and the picture bends for a moment
    parry(e) {
      const x = e.x, y = e.y, z = (e.z ?? .1) + .1, k = e.tech ? .7 : 1, dir = e.side === 0 ? 1 : -1, a = .55 + r() * .3, dx = dir * Math.cos(a), dy = Math.sin(a)
      flash.add(CORE, x, y, z, dx, dy, 0, .06, .16, .26 * k, 1.2, .85, .93, 1, .6); flash.add(FAN, x, y, z + .1, dx, dy, 0, .11, .9 * k, 1.3 * k, 1.5, .82, .92, 1, .6); flash.add(FAN, x, y, z + .1, -dx, -dy, 0, .08, .5 * k, .8 * k, 1.0, .82, .92, 1, .6)
      for (let i = 0; i < 90 * few; i++) { const back = i % 5 === 0 ? -1 : 1, w = .07 + .55 * r() * r(); out.spray(dx * back, dy * back, w, r() * 6.283, W); const s = 5 + 13 * r() ** 1.3; sparks.add(x, y, z, W[0] * s, W[1] * s, W[2] * s, .08 + r() * r() * .42, .0015 + r() * r() * .0036, 5.5 + r() * 2, .016 + r() * .022, .85 + r() * .3, .9, r() < .25 ? .04 + r() * .05 : r() * .01, 5); if (r() < .18) sparks.fork(x, y, z, W[0] * s, W[1] * s, W[2] * s, .22, 6, 4, 1, .8) }
      out.slag(x, y, z, dx, dy, .8, 6); out.rags(x, y, z, dx, dy, 3, .5, .25, GREY); light(x - dx * .1, y, z + .6, [.78, .90, 1], 1.3 * k, 5, 13); warp.add(SHOCK, x, y, z, dx, dy, 0, .20, .10, 1.5 * k, 1); warp.add(SHOCK, x, y, z, -dx, -dy, 0, .14, .08, .8 * k, .7)
    },
    // feet and bodies on the floor. kind: land, dash, step, fall
    dust({ x, z = 0, dir = 0, power = .5, kind = 'land' }) {
      if (power < .15) return; const n = Math.round((kind === 'dash' ? 3 : 4) + power * 4); out.floor(x, z, dir, n, .20 + power * .20, .9 + power * 1.5, .26 + power * .20)
      if (power > .8) { for (let i = 0; i < 6; i++) stones.add(x + bell() * .2, .02, z + bell() * .2, bell() * 1.6, .8 + r() * 1.4, bell() * 1.2, .005 + r() * .008, 1.4); marks.add(DUST, x, z, r() * 6, .55, 1.3, 9, .5) }
    },
    // a body or a fist breaks the floor: dust that rolls away in clumps, stones, scale, cracks that glow for a moment
    slam(e) {
      const x = e.x, p = e.power ?? 1, n = Math.round(11 * p) + 4, y = .02, off = r() * 6.283
      for (let i = 0; i < n; i++) { const a = off + (r() < .6 ? Math.round(r() * 4) * 1.31 + bell() * .5 : r() * 6.283), c = Math.cos(a), s = Math.sin(a), v = (1.4 + r() ** 1.4 * 3.2) * (.7 + p * .5), k = (.26 + r() * .36) * (.7 + p * .4) * (1 - Math.abs(s) * .25); smoke.add(ROLL, x + c * .18, 0, s * .22, c * v, 0, s * v * .55, .60 + r() * .75, k * .6, k * 1.75, 0, 0, (s > .2 ? .34 : .62) * (.6 + r() * .5), ...DUSTY, 0, { low: true, flip: c < 0, drag: 3 + r() * 1.4, wait: r() * .05 }) }
      for (let i = 0; i < 4; i++) smoke.add(BURST, x + bell() * .2, .05, -.35 - r() * .3, bell() * .5, .7 + r() * 1.5, 0, .8 + r() * .5, .18 * p, (.45 + r() * .45) * p, 1.35 + bell() * .7, 0, .40, ...DUSTY, 0, { drag: 3, flip: r() < .5, wait: r() * .04 })
      for (let i = 0; i < 16 * p; i++) { const a = r() * 6.283, s = .4 + r() ** 1.4 * 3.2; stones.add(x + Math.cos(a) * .12, y, Math.sin(a) * .14, Math.cos(a) * s, 1.4 + r() * 3.8 * p, Math.sin(a) * s * .7, .005 + r() * r() * .025, 2.6 + r(), { flat: .35 + r() * .5, steel: r() < .4 ? 1 : 0 }) }
      for (let i = 0; i < 60 * p * few; i++) { const a = off + (i % 2 ? r() * 6.283 : Math.round(r() * 3) * 1.7 + bell() * .3), s = 2 + r() ** 1.4 * 9; sparks.add(x + Math.cos(a) * .08, y, Math.sin(a) * .08, Math.cos(a) * s, .4 + r() * 3.4, Math.sin(a) * s * .6, .10 + r() * r() * .5, .0016 + r() * .0026, 4.5, .012 + r() * .018, .8 + r() * .3) }
      out.slag(x, .08, 0, 0, 1, .7, Math.round(6 * p)); marks.add(CRACK, x, 0, r() * 6.3, .62 * p, 1.15, 600, .95, 1.05); marks.add(DUST, x, 0, r() * 6.3, 1.05 * p, 1.3, 40, .7); light(x, .75, .5, HOT, .42 * p, 4, 9); warp.add(SHOCK, x, .15, 0, 0, 1, 0, .20, .2, 1.4 * p, .22)
    },
    // thrown against the barrier: dust off the plates, scale and stones rain down
    wall(e) {
      const s = Math.sign(e.dir || e.x || 1), x = e.x, y = e.y, p = e.power ?? 1, b = BLOW.solid
      for (let i = 0; i < 5; i++) smoke.add(BURST, x - s * .02, y + bell() * .5, (i % 2 ? .30 : -.30) + bell() * .1, -s * (.4 + r() * 1.4), bell() * .7, 0, .7 + r() * .6, .22, .45 + r() * .55, bell() * .9, 0, .46, ...DUSTY, 0, { flip: s > 0, drag: 3, wait: r() * .05 })
      out.rags(x - s * .05, y, 0, -s, 0, 8, 1.25, .5); out.shower(x, y, .05, -s, .15, b, { n: 1.1, spread: 1.6 }); out.slag(x, y, 0, -s, .2, .7, 7)
      for (let i = 0; i < 26; i++) stones.add(x - s * (.02 + r() * .1), y + .1 + r() * 1.5, bell() * .9, -s * (.2 + r() ** 1.3 * 2.2), r() * 1.4 - .4, bell() * .7, .005 + r() * r() * .022, 3, { flat: .25 + r() * .5, steel: r() < .6 ? 1 : 0, wait: r() * r() * .45 })
      for (let i = 0; i < 5; i++) smoke.add(WISP, x - s * r() * .3, y + .3 + r() * 1.0, bell() * .6, -s * .2, -.5 - r() * .5, 0, 1.1 + r() * .4, .16, .30 + r() * .35, r() * 6, bell(), .24, ...DUSTY, 0, { drag: 1.5, wait: r() * .25 })
      flash.add(CORE, x, y, .1, -s, .1, 0, .07, .18, .28, .9, 1, .9, .75, .5); light(x - s * .5, y, .5, HOT, .9 * p, 5, 9); warp.add(SHOCK, x, y, 0, -s, 0, 0, .20, .2, 1.4 * p, .9)
    },
    // a flying thing meets another, or its end
    burst(e) {
      if (e.look === 'wave') { out.floor(e.x, 0, 0, 5, .34, 1.4, .44); for (let i = 0; i < 6; i++) stones.add(e.x, .03, bell() * .3, bell() * 1.6, 1 + r() * 1.8, bell(), .006 + r() * .012, 2); return }
      const k = e.small ? .6 : 1, a = r() * 6.283, dx = Math.cos(a), dy = Math.abs(Math.sin(a)); for (let i = 0; i < 40 * k * few; i++) { out.spray(dx, dy, i % 3 ? Math.abs(bell()) * .7 : r() * 3, r() * 6.283, W); const s = 2 + r() ** 1.4 * 11; sparks.add(e.x, e.y, .1, W[0] * s, W[1] * s, W[2] * s, .06 + r() * r() * .26, .0014 + r() * .0016, 6 + r() * 2, .012 + r() * .014, 1, .8, 0, 5) }
      flash.add(FAN, e.x, e.y, .3, dx, dy, 0, .07, .24 * k, .4 * k, 1.1, .8, .9, 1, .5); light(e.x, e.y, .5, [.75, .87, 1], .7 * k, 3, 18); warp.add(SHOCK, e.x, e.y, .1, dx, dy, 0, .10, .05, .4 * k, .5)
    },
    // everything that flies right now, once per picture
    shots(list) {
      steel.begin(); for (const s of shots.values()) s.seen = false
      for (const s of list) {
        let q = shots.get(s.id); if (!q) { q = { seen: true, x: s.x, spin: r() * 6, step: 0, side: s.side }; shots.set(s.id, q); if (s.look !== 'wave') warp.add(PUNCH, s.x, s.y, .1, s.dir, 0, 0, .12, .1, .3, .5) }
        q.seen = true; const x = s.x, moved = Math.abs(x - q.x), t = moved / Math.max(s.v || 6, 1)
        if (s.look === 'wave') { q.step += moved; while (q.step > .17) { q.step -= .17; wave(x - s.dir * q.step, s.dir, s.id) } }
        else {
          const back = t * 52; q.spin += back
          for (let i = -1; i < 2; i++) { const y = s.y + i * .085, z = .12 + i * .05, a = q.spin + i * 1.9, bx = x - s.dir * Math.abs(i) * .10; steel.fly(bx, y, z, s.dir, a, Math.max(back, .25), .5 + i * .35); if (moved > .001) trails.add(2000 + s.id % 50 * 4 + i, bx, y, z, .55, .022, .085, .75, .62, .66, .70); if (Math.cos(a) > .93 && moved > .001) flash.add(GLINT, bx, y, z + .05, 1, 0, 0, .05, .11, .18, 1.3, .85, .93, 1, .3, a) }
          if (moved > .001 && r() < .5) warp.add(PUNCH, x - s.dir * .1, s.y, .1, s.dir, 0, 0, .10, .16, .22, .35)
        }
        q.x = x
      }
      for (const [id, s] of shots) if (!s.seen) shots.delete(id)
    },
    // the chain: on while it is out, from the fist to its tip
    lash(on, from, to) { if (on && from && to) lash = { a: from, b: to, on: true }; else if (lash) lash.on = false },
    // a limb moved from one place to the next during the last picture. speed in metres a second
    limb(side, bone, from, to, speed) {
      const k = smooth(5, 13, speed); if (k <= 0) return; const id = keys[side][bone] ??= 100 + side * 100 + Object.keys(keys[side]).length, c = shared.uLampCol.value[1], q = .13 / Math.max(.4, c.x, c.y, c.z), w = WIDE[bone.replace(/[RL]$/, '')] ?? .06
      trails.add(id, to[0], to[1], to[2], k, w, .13, 0, .10 + c.x * q, .10 + c.y * q, .11 + c.z * q); if (k > .6 && r() < .35) warp.add(PUNCH, to[0], to[1], to[2], to[0] - from[0], to[1] - from[1], 0, .10, w * 1.5, w * 2.6, .4 * k)
    },
    // the same for a whole fighter: where(bone) gives a place in the world. Once per picture
    follow(side, where, dt) {
      for (const b of FAST) { const p = where(b); if (!p) continue; const q = last[side][b]; if (q) { const d = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); if (dt > 1e-6 && d < .9) this.limb(side, b, q, p, d / dt); q[0] = p[0]; q[1] = p[1]; q[2] = p[2] } else last[side][b] = [p[0], p[1], p[2]] }
    },
    blood({ at, dir = 1, power = 1 }) { const d = aim(dir); out.blood(at[0], at[1], at[2] ?? .1, d[0], d[1], Math.round(2 + power * 8), 3 + power * 7) },
    sweat({ at, dir = 1, power = 1 }) { const d = aim(dir); out.sweat(at[0], at[1], at[2] ?? .1, d[0], d[1], Math.round(12 + power * 60), 4 + power * 9) },

    // ---- for the cut scenes
    // a white-hot line from one place to another
    beam(from, to, { power = 1, colour = [1, .78, .5], seconds = .35, wide = .10, matter = false } = {}) { flash.add(BEAM, from[0], from[1], from[2], to[0] - from[0], to[1] - from[1], to[2] - from[2], seconds, wide * .6, wide, 3 * power, ...colour, .1, 0, matter ? 1 : 0); light((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2 + .3, colour, 1.6 * power, 5, 3 / Math.max(seconds, .05)) },
    fire(at, { size = 1, seconds = 1, power = 1 } = {}) { return job('fire', at, [0, 1, 0], power, seconds, size) },
    steam(at, dir = [0, 1, 0], { amount = 1, seconds = 1, size = 1 } = {}) { return job('steam', at, dir, amount, seconds, size) },
    // like a grinder: a stream of sparks. seconds 0 stops a stream that was started at the same place
    sparks(at, dir = [0, 1, 0], amount = 1, seconds = .5) { return job('sparks', at, dir, amount, seconds, 1) },
    // freeze 0: it falls, 1: every drop hangs in the air. amount 0 ends it, red 0..1 is how much blood is in it
    rain(freeze = 0, { amount = 1, red = 0 } = {}) { const off = freeze === false || freeze == null; rain.set(off ? 0 : +freeze, off ? 0 : amount, red) },
    gore(level) { out.gore = level },

    /* dt: slowed seconds, real: true seconds. During a hit stop dt is 0: the bodies stand still, but matter shoots out and then creeps, so that the blow hangs in the air until time runs on */
    update(dt, camera, real = dt) {
      const stopped = real > 0 && dt < 1e-6; hold = stopped ? hold + real : 0; const pace = stopped ? lerp(1, .26, smooth(.045, .12, hold)) : real > 0 ? dt / real : 0, step = stopped ? real * pace : dt
      now += step; truth += real; shared.uClock.value.set(now, truth); shared.uShut.value = clamp(pace * 1.6, .10, 1); shared.uPix.value = 2 / (camera.projectionMatrix.elements[5] * (renderer?.domElement.height || 1080)); camera.updateMatrixWorld()
      for (const j of jobs) if (j.left > 0) work(j, Math.min(step, j.left)); else j.what = ''
      if (lash) { steel.lash(lash.on, lash.a, lash.b, step); if (lash.on && step > 1e-5 && steel.out > .5) whip(step); if (!lash.on && steel.out <= 0) lash = null }
      let root = group; while (root.parent) root = root.parent; lamps.update(root === group ? null : root, step, real)
      sparks.update(now, truth); smoke.update(now, truth); flash.update(now, truth); liquid.update(now); marks.update(now); stones.update(now); trails.update(now, camera); rain.update(dt, real, camera); warp.update(now, truth)
      sparks.flush(now); smoke.flush(now, camera); flash.flush(); liquid.flush(now); marks.flush(now); stones.flush(now); steel.flush(); warp.flush()
    },
    // draws every effect once, small and unseen, behind the loading picture: shaders are ready and pictures are on the card before the first blow
    async warm(gl, scene, camera) {
      await smoke.ready; const x = camera.position.x, e = { x, y: 1.1, dir: 1, kind: 'crush', level: 'high', who: 'mako', dead: true }
      this.hit(e); this.block(e); this.slam({ x, power: 1 }); this.wall({ x, y: 1.1, dir: 1 }); this.beam([x - 1, 1, 0], [x + 1, 1, 0]); this.lash(true, [x - 1, 1, 0], [x + 1, 1, 0]); this.rain(.5); warp.add(PUNCH, x, 1, 0, 1, 0, 0, 1, .2, .3, 1)
      for (let i = 0; i < 3; i++) { this.limb(0, 'handR', [x + i * .2, 1, 0], [x + .2 + i * .2, 1.1, 0], 20); this.shots([{ id: -1, x: x + i * .1, y: 1, dir: 1, look: 'knife', v: 7, side: 0 }]); this.update(1 / 60, camera, 1 / 60) }
      const was = gl.getRenderTarget(), t = new THREE.WebGLRenderTarget(64, 36, { type: THREE.HalfFloatType, samples: 4 }), alone = new THREE.Scene(), home = warp.group.parent, seen = camera.layers.mask; camera.layers.enable(3); gl.setRenderTarget(t); gl.render(scene, camera); alone.add(warp.group); gl.render(alone, camera); if (home) home.add(warp.group); else alone.remove(warp.group)
      gl.setRenderTarget(was); camera.layers.mask = seen; t.dispose(); rain.clear(); this.clear(true); for (const s of last) for (const k in s) delete s[k]
    },
    // a new round: the air is clean, the floor remembers. clear(true) for a new match washes the floor too
    clear(floor = false) { for (const p of parts) if (p !== marks || floor) p.clear(); warp.clear(); lamps.clear(); for (const j of jobs) j.left = 0; shots.clear(); lash = null; hold = 0; for (const s of last) for (const k in s) delete s[k] },
    dispose() { for (const p of parts) p.dispose(); warp.dispose(); lamps.dispose(); group.removeFromParent() },
  }
  function wave(x, dir, id) {
    smoke.add(ROLL, x, 0, (r() < .5 ? .28 : -.28) + bell() * .1, dir * 1.4, 0, bell() * .4, .5 + r() * .5, .16, .36 + r() * .3, 0, 0, .5, ...DUSTY, 0, { low: true, flip: dir < 0 }); smoke.add(BURST, x, .02, -.2, bell() * .3, .8 + r() * .9, 0, .55, .12, .28 + r() * .26, 1.5 + bell() * .5, 0, .42, ...DUSTY, .8, { flip: r() < .5 }); marks.add(CRACK, x, bell() * .08, dir > 0 ? 0 : 3.14, .24, 1.5, 600, .9, 1.1)
    for (let i = 0; i < 5; i++) { stones.add(x, .03, bell() * .15, dir * (.6 + r() * 1.6), 1.4 + r() * 2.2, bell(), .006 + r() * .014, 2); sparks.add(x, .03, bell() * .1, dir * (1 + r() * 4), 1 + r() * 3.6, bell() * 1.4, .15 + r() * .3, .0026, 3, .026, 1) } light(x, .6, .45, [1, .5, .18], .35, 3, 7, { key: 900 + id % 90 })
  }
  function job(what, at, dir, amount, seconds, size) {
    let j = null; for (const q of jobs) if (q.left > 0 && q.what === what && Math.hypot(q.x - at[0], q.y - at[1], q.z - at[2]) < .25) j = q; if (!j) for (const q of jobs) if (q.left <= 0) { j = q; break } if (!j) return null
    const l = Math.hypot(dir[0], dir[1], dir[2]) || 1; j.what = what; j.left = seconds; j.x = at[0]; j.y = at[1]; j.z = at[2]; j.dx = dir[0] / l; j.dy = dir[1] / l; j.dz = dir[2] / l; j.amount = amount; j.size = size; return j
  }
  // what a source gives off during `t` seconds
  function work(j, t) {
    j.left -= t; const rate = j.what === 'sparks' ? 420 * few : j.what === 'fire' ? 26 : 22; j.owed += t * rate * (j.what === 'sparks' ? j.amount : 1)
    while (j.owed >= 1) {
      j.owed--; const a = r() * 6.283, b = Math.abs(bell()) * .34, s = 5 + r() * 9
      if (j.what === 'sparks') { const cx = j.dx + bell() * .22, cy = j.dy + bell() * .22, cz = j.dz + bell() * .22, l = .16 + r() * .6; sparks.add(j.x, j.y, j.z, cx * s, cy * s, cz * s, l, .0018 + r() * .003, 2.2, .024, .9 + r() * .25); if (r() < .16) sparks.fork(j.x, j.y, j.z, cx * s, cy * s, cz * s, l, 2.2, 4, .95, 0); if (r() < .02) sparks.drop(j.x, j.y, j.z, cx * s * .5, cy * s * .5 + 1, cz * s * .5, 1.4, .009) }
      else if (j.what === 'fire') { smoke.add(BURST, j.x + bell() * .12 * j.size, j.y + r() * .05, j.z + bell() * .12 * j.size, bell() * .2, 1.1 * j.size, 0, .55 + r() * .3, .12 * j.size, .46 * j.size, 1.5 + bell() * .35, 0, .22 * j.amount, ...SOOT, 4.2 * j.amount, { flip: a > 3.14, drag: 1.6, lift: 1.2 }); if (r() < .7) sparks.add(j.x + bell() * .2 * j.size, j.y + r() * .3, j.z, bell() * .8, 1.2 + r() * 2.4, bell() * .5, .5 + r() * .8, .0022, 1.2, .02, .85, 0, 0, -1.2) }
      else smoke.add(WISP, j.x, j.y, j.z, (j.dx + Math.cos(a) * b) * 3.4 * j.size, (j.dy + Math.sin(a) * b) * 3.4 * j.size, (j.dz + bell() * .2) * 3 * j.size, .8 + r() * .6, .06 * j.size, .62 * j.size, a, bell() * 2, .34 * j.amount, ...STEAM, 0, { drag: 2.4, lift: .5 })
    }
    if (j.what === 'sparks') light(j.x + j.dx * .2, j.y + j.dy * .2, j.z + .3, HOT, (.6 + r() * .6) * j.amount, 4, 9, { key: 500 + jobs.indexOf(j) }); else if (j.what === 'fire') light(j.x, j.y + .4 * j.size, j.z + .2, [1, .50, .16], (1.0 + .4 * Math.sin(truth * 31) + r() * .4) * j.amount * j.size, 6, 5, { key: 500 + jobs.indexOf(j) })
  }
  // sparks spring off the links while the chain runs out
  function whip(t) {
    turn += t * 150 * few; const L = steel.line; while (turn > 1) { turn--; const k = Math.floor(r() ** .6 * 46) * 3, a = r() * 6.283, s = 1 + r() * 4; sparks.add(L[k], L[k + 1], L[k + 2], (L[k] - steel.old[k]) / t * .12 + Math.cos(a) * s, (L[k + 1] - steel.old[k + 1]) / t * .12 + Math.sin(a) * s, bell() * 1.5, .08 + r() * .25, .0022, 4, .024, .95) }
    const e = 46 * 3; trails.add(3000, L[e], L[e + 1], L[e + 2], .9, .05, .10, .6, .75, .62, .5); trails.add(3001, L[90], L[91], L[92], .6, .04, .09, .4, .5, .42, .35)
  }
  return fx
}
