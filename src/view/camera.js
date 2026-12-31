// The camera operator. In a fight it stands at chest height, follows softly and keeps both in the picture; a blow makes it lean in and settle;
// a long combo draws it closer, lower and around the one who strikes; a body in the air is seen from below; a knock-out gets one slow low swing around the falling body; scenes give it exact shots.
import * as THREE from 'three'
import { RAD, clamp, lerp, smooth, mix3 } from '../math.js'

const spring = (s, to, dt, w, z = 1) => { const n = Math.max(1, Math.ceil(dt / .008)), h = dt / n; for (let i = 0; i < n; i++) { s.v += ((to - s.x) * w * w - 2 * z * w * s.v) * h; s.x += s.v * h } return s.x }
const S = (x = 0) => ({ x, v: 0 }), put = (s, x) => { s.x = x; s.v = 0 }
const KEYS = ['yaw', 'pitch', 'd', 'fov', 'roll'], LENS = 32, LENS_TALL = 40, NEAR = 4.95, SIDE = .98, SIDE_TALL = .62
export const HEAD = 1.86                               // head of a jumper above their feet: up to here everybody stays in the picture
const EDGES = .44, CORNER = 3.05                      // space kept beside a fighter, how far the camera goes into a corner
const LOGO = .42                                      // so much of the width belongs to the logo of the title: it ends at .375, the rest is air for an arm or a leg

export class Director {
  constructor(aspect = 16 / 9) {
    this.brow = .06          // so much of the height is covered by the bars, on a phone held sideways more: a head in the air stays below them
    this.cam = new THREE.PerspectiveCamera(LENS, aspect, .06, 400); this.x = S(0); this.y = S(1.09); this.d = S(NEAR); this.push = S(0); this.kickX = S(0); this.kickY = S(0); this.tilt = S(0); this.near = S(0); this.lead = S(0); this.heat = S(0); this.fly = S(0)
    this.aside = 0; this.beside = S(0)          // aside 1: something large stands at the left of the picture (the title), so the fight takes the rest of it
    this.trauma = 0; this.t = 0; this.shot = null; this.out = null; this.mix = 0; this.calm = 1; this.spot = null; this.down = null; this.arc = null; this.swung = -9; this.aim = 0; this.focus = null; this.chain = { k: 0, dir: 1, left: 0 }; this.least = 0
    this.now = { eye: [0, 1.4, NEAR], at: [0, 1.09, 0], fov: LENS, roll: 0 }
  }
  reset(a, b) {
    for (const s of [this.push, this.kickX, this.kickY, this.tilt, this.near, this.lead, this.heat, this.fly]) put(s, 0); this.chain.k = this.chain.left = 0; put(this.beside, this.cam.aspect > 1 ? this.aside : 0)          // another picture stands in its place at once, also beside the logo
    this.trauma = 0; this.shot = null; this.out = null; this.mix = 0; this.spot = null; this.down = null; this.arc = null; this.swung = this.t - 9; this.aim = (a.x + b.x) / 2; this.fight(a, b, 1, true)
  }

  // the shape of the part of the picture that belongs to the fight
  get free() { return this.cam.aspect * (1 - LOGO * this.beside.x) }

  // where the calm camera stands for these two
  fight(a, b, dt, now = false) {
    const asp = this.cam.aspect, tall = asp < 1, fov = tall ? LENS_TALL : LENS, th = Math.tan(fov * RAD / 2), tw = th * this.free, near = tall ? 6 : NEAR, side = tall ? SIDE_TALL : SIDE
    // a jump and a flight are seen coming: where they will be in a moment counts too
    const soon = (f) => f.x + clamp((f.vx || 0) * .22, -.9, .9), rise = (f) => f.y + Math.max(0, f.vy || 0) ** 2 / 34, lo = Math.min(a.x, b.x), hi = Math.max(a.x, b.x), mid = (lo + hi) / 2
    const wide = Math.max(hi, soon(a), soon(b)) - Math.min(lo, soon(a), soon(b)), high = Math.max(a.y, b.y), peak = Math.max(rise(a), rise(b)) + HEAD
    let d = Math.max((wide / 2 + side) / tw, near); if (peak > HEAD + .3) d = Math.max(d, peak / ((1.95 - 2 * this.brow) * th))
    if (Math.abs(mid - this.aim) > .09) this.aim = mid - Math.sign(mid - this.aim) * .09                                                 // small steps do not move the camera
    if (now) { put(this.x, clamp(mid, -CORNER, CORNER)); put(this.d, d) } else {
      const lead = spring(this.lead, clamp(((a.vx || 0) + (b.vx || 0)) / 2 * .12, -.3, .3), dt, 5)                                       // a run is met, not chased
      spring(this.d, d, dt, d > this.d.x ? (peak > HEAD + .3 ? 13 : 7) : 2.8);          // a jump is over in .7 s: the camera has to be back in time, or the edge of the picture pushes it with a jolt
      spring(this.x, clamp(this.aim + lead, -CORNER, CORNER), dt, 6)
    }
    const least = Math.max(((hi - lo) / 2 + EDGES) / tw, (high + HEAD) / ((2 - 2 * this.brow) * th)); this.least = least; if (this.d.x < least) { this.d.x = least; this.d.v = Math.max(0, this.d.v) }          // whatever the springs do, nobody leaves the picture (the slight look down costs two percent at the top)
    const hw = this.d.x * tw, l = hi + EDGES - hw, r = lo - EDGES + hw; this.x.x = l < r ? clamp(this.x.x, l, r) : (l + r) / 2
    // On upright screens leave the lower third for both thumbs. The width still follows the distance between fighters.
    const hh = this.d.x * th, far = clamp((this.d.x - near) / 2.2, 0, 1), y = Math.max(hh * (tall ? .38 : lerp(.76, .68, far)), Math.min(peak - hh, hh * .92)); if (now) put(this.y, y); else spring(this.y, y, dt, 8)
    this.y.x = clamp(this.y.x, Math.min(high + HEAD - hh * (1.06 - 2 * this.brow), hh * .95), hh * .95)
    return { at: [this.x.x, this.y.x, 0], yaw: tall ? 0 : -this.x.x / CORNER * 4, pitch: lerp(3.5, 2.6, far), d: this.d.x, fov, roll: 0 }
  }

  // a blow: a short push in, a nudge along its way, a little roll. A tremble only when it is really heavy. Everything returns by itself
  blow(dir, power) { const p = power * this.calm; this.push.v += 1.15 * p; this.kickX.v += dir * 1.3 * p; this.tilt.v += -dir * 8 * p; if (power > .9) this.trauma = Math.min(1, this.trauma + .34 * p) }
  quake(power) { const p = power * this.calm; this.kickY.v -= 1.9 * p; this.trauma = Math.min(1, this.trauma + .42 * p) }
  // stay close to a place for a moment: a counter, a crushing blow, a super that starts
  lean({ x, y, power = 1, time = .3, dir = 0 }) { if (this.down) return; this.spot = { x, y, power: power * this.calm, left: time, dir } }
  // a heavy counter: the picture swings around the blow while time crawls and is back in its place within a second. Rare on purpose: once in five seconds, never for somebody who wants a calm camera
  swing({ x, y, dir = 1, time = .8 }) { if (this.down || this.shot || this.calm < .5 || this.t - this.swung < 5) return false; this.swung = this.t; this.spot = null; this.arc = { x, y, dir: dir || 1, time, t: 0, w: 0 }; return true }
  // one more blow of a combo. n: how many so far, dir: where they drive the other one
  combo(n, dir = 1) { const c = this.chain; if (n < 2) return; if (c.left <= 0) c.dir = dir; c.k = Math.min(1, (n - 1) / 6) * this.calm; c.left = .75 }
  // the knock-out: a slow low swing around the falling body, then back. body() tells where the body is
  knock({ body, dir = 1, time = 2.5 }) { const p = body(); this.down = { body, dir, time, t: 0, at: [S(p[0]), S(p[1])] } }

  /* A shot list: [[time, { at, yaw, pitch, d, fov, roll, on }, ease], ...]. Places count from `x`, with +x toward the opponent (`face`). The caller moves shot.t.
     ease: 'io' (default), 'lin', 'in', 'out', 'cut'. on: [side, bone] adds the place of a bone. blend: seconds to come from the fight camera, 0 = cut */
  play(keys, { x = 0, face = 1, blend = 0, where } = {}) { const s = { keys, x, face, where, t: 0 }; return this.film(() => this.frame(this.read(s)), blend, s) }
  // a scene that works its own camera: look(real) gives { eye, at, fov, roll, focus } in the world for every picture
  film(look, blend = 0, shot = {}) { shot.look = look; shot.blend = blend; this.from = this.now; this.shot = shot; this.mix = blend ? 0 : 1; this.out = null; this.down = null; this.spot = null; this.arc = null; return shot }
  stop(blend = .5) { if (this.shot) { this.out = blend ? { from: this.now, blend } : null; this.shot = null; this.mix = 1 } }
  pose(k, s) { const [on, bone] = k.on || [], b = on != null && s.where ? s.where(on, bone) : [s.x, 0, 0], a = k.at || [0, 1, 0]; return { at: [b[0] + a[0] * s.face, b[1] + a[1], b[2] + a[2]], yaw: (k.yaw || 0) * s.face, pitch: k.pitch ?? 2, d: k.d ?? 5, fov: k.fov ?? LENS, roll: (k.roll || 0) * s.face } }
  read(s) {
    const k = s.keys, t = s.t; let i = 0; while (i < k.length - 1 && k[i + 1][0] <= t) i++
    const A = { ...k[0][1] }; for (let j = 1; j <= i; j++) Object.assign(A, k[j][1])
    const a = this.pose(A, s); if (i >= k.length - 1 || k[i + 1][2] === 'cut') return a
    const B = { ...A, ...k[i + 1][1] }; if (!k[i + 1][1].on && k[i + 1][1].on !== undefined) delete B.on
    const b = this.pose(B, s), u = (t - k[i][0]) / (k[i + 1][0] - k[i][0]), e = k[i + 1][2] || 'io', w = e === 'lin' ? u : e === 'in' ? u ** 2.2 : e === 'out' ? 1 - (1 - u) ** 2.4 : e === 'snap' ? 1 - (1 - u) ** 5 : smooth(0, 1, u)
    return this.blendPose(a, b, w)
  }
  blendPose(a, b, w) { const o = { at: mix3(a.at, b.at, w) }; for (const k of KEYS) o[k] = lerp(a[k], b[k], w); return o }
  // from "look at this place from there" to the place of the lens itself
  frame({ at, yaw, pitch, d, fov, roll }) { const y = yaw * RAD, p = pitch * RAD; return { at, eye: [at[0] + Math.sin(y) * Math.cos(p) * d, at[1] + Math.sin(p) * d, at[2] + Math.cos(y) * Math.cos(p) * d], fov, roll } }
  between(a, b, w) { return { eye: mix3(a.eye, b.eye, w), at: mix3(a.at, b.at, w), fov: lerp(a.fov, b.fov, w), roll: lerp(a.roll || 0, b.roll || 0, w), focus: b.focus } }

  // around a combo and under a launched body. The picture always stays wide enough for both
  rolling(p, real, a, b) {
    const c = this.chain, tall = this.cam.aspect < 1; if (c.left > 0) c.left -= real; else c.k = 0
    const h = spring(this.heat, c.k, real, c.k > this.heat.x ? 3.6 : 2.2), f = spring(this.fly, smooth(.55, 2.1, Math.max(a.y, b.y)) * this.calm, real, 5); if (h < .002 && f < .002) return p
    return { ...p, d: Math.max(p.d * (1 - .13 * h), this.least * 1.02), yaw: p.yaw - c.dir * 11 * h * (tall ? .4 : 1), pitch: p.pitch - 2.6 * h - 4.6 * f, roll: p.roll + c.dir * .9 * h }
  }
  leaning(p, real, a, b) {
    const s = this.spot, on = !!s && s.left > 0 && !this.down; if (on) s.left -= real
    const k = spring(this.near, on ? s.power : 0, real, on ? 17 : 5.5, .9); if (!s) return p
    if (!on && Math.abs(k) < .002) { this.spot = null; return p }
    const yaw = p.yaw + s.dir * 5 * k, pitch = p.pitch - 2.2 * k, roll = p.roll - s.dir * 1.5 * k, body = (f) => ({ x: f.x, lo: f.y, hi: f.y + HEAD, air: EDGES }), w = this.whole({ x: lerp(p.at[0], s.x, .30 * k), y: lerp(p.at[1], s.y, .20 * k), d: p.d * (1 - .13 * clamp(k, 0, 1.8)), yaw, pitch, roll, fov: p.fov }, [body(a), body(b)])          // as near as it goes with both in the picture. When the angle needs more room than the fight had, the camera gives it
    return { ...p, at: [w.x, w.y, p.at[2]], d: w.d, pitch, yaw, roll }
  }
  /* the nearest frame in which these bodies are whole. want: { x, y, d, yaw, pitch, roll, fov }, who: [{ x, lo, hi, air }]: feet, top of the head, room beside them, in metres.
     Seen at an angle, one of them stands nearer to the lens than the other, so each needs its own distance. A camera that looks up lifts the nearer one and lowers the other, one that leans lifts one side */
  whole({ x, y, d, yaw, pitch, roll, fov }, who) {
    const th = Math.tan(fov * RAD / 2), tw = th * this.free, s = Math.sin(yaw * RAD), c = Math.cos(yaw * RAD), up = Math.sin(pitch * RAD), lean = Math.abs(Math.sin(roll * RAD)) * c, kh = Math.cos(pitch * RAD) + th * up, kf = Math.cos(pitch * RAD) - th * up
    const [l, r] = who[0].x < who[1].x ? who : [who[1], who[0]], kl = c / tw - s, kr = c / tw + s, mid = (l.x * kl + r.x * kr + (r.air - l.air) / tw) / (kl + kr), at = (d) => clamp(x, r.x - (d - r.air / tw) / kr, Math.max(r.x - (d - r.air / tw) / kr, l.x + (d - l.air / tw) / kl)); d = Math.max(d, (mid - l.x) * kl + l.air / tw)
    for (let k = 0; k < 3; k++) { const m = at(d), z = (p) => (p.x - m) * s, side = (p) => Math.abs(p.x - m) * lean; for (const p of who) for (const q of who) d = Math.max(d, (p.hi - q.lo + .22 + (z(p) * (th - up) + side(p)) / kh + (z(q) * (th + up) + side(q)) / kf) / (th / kh + th / kf)) }
    x = at(d); const z = (p) => (p.x - x) * s, room = (p) => (d - z(p)) * th - Math.abs(p.x - x) * lean, low = Math.max(...who.map((p) => p.hi + .13 - (room(p) + z(p) * up) / kh)), top = Math.min(...who.map((p) => p.lo - .09 + (room(p) - z(p) * up) / kf)); return { x, y: clamp(y, low, Math.max(low, top)), d }
  }
  swinging(p, real, a, b) {
    const s = this.arc; if (!s) return p; s.t += real; if (this.down) s.rest = Math.max(0, (s.rest ?? 1) - real / .4); const u = s.t / s.time, rest = s.rest ?? 1; if (u >= 1 || !rest) { this.arc = null; return p }          // a knock-out takes over: it fades, it never cuts
    const tall = this.cam.aspect < 1, go = smooth(0, .8, u), yaw = -s.dir * lerp(14, 27, go), pitch = lerp(1.5, -3.5, go), roll = s.dir * 3 * go, body = (f) => ({ x: f.x, lo: f.y, hi: f.y + HEAD, air: tall ? .3 : .52 }); s.w = smooth(0, .24, u) * (1 - smooth(.66, 1, u)) * smooth(0, 1, rest)
    const { x, y, d } = this.whole({ x: s.x + s.dir * .12, y: clamp(s.y * .55 + .46, .8, 1.3) + Math.max(a.y, b.y) * .4, d: tall ? p.d * .9 : lerp(3.6, 3.05, go), yaw, pitch, roll, fov: p.fov }, [body(a), body(b)])          // as near as it goes with both from head to foot
    return this.blendPose(p, { at: [x, y, 0], yaw, pitch, d, fov: p.fov, roll }, s.w)
  }
  knocked(p, real, a, b) {
    const k = this.down; if (!k) return p
    k.t += real; const u = k.t / k.time; if (u >= 1) { this.down = null; return p }
    const c = k.body(), sx = spring(k.at[0], c[0], real, 7), sy = spring(k.at[1], c[1], real, 7), w = smooth(0, .20, u) * (1 - smooth(.66, 1, u)), go = smooth(-.1, .8, u), yaw = k.dir * lerp(8, 38, go), pitch = lerp(1, -4.5, go), roll = -k.dir * 2.5, tall = this.cam.aspect < 1
    // the fallen lies long, so they need more room beside them than somebody who stands. Whoever is left standing stays in the picture too, from head to foot
    const o = Math.abs(a.x - c[0]) > Math.abs(b.x - c[0]) ? a : b, lies = 1 - clamp(c[1] / .9, 0, 1), { x, y, d } = this.whole({ x: sx, y: Math.max(.42, sy * .8 + .12), d: lerp(4.3, 3.3, go), yaw, pitch, roll, fov: p.fov }, [{ x: c[0], lo: Math.max(0, c[1] - .95), hi: c[1] + .95, air: tall ? .4 : lerp(.52, .95, lies) }, { x: o.x, lo: o.y, hi: o.y + HEAD, air: tall ? .3 : .5 }])
    return this.blendPose(p, { at: [x, y, 0], yaw, pitch, d, fov: p.fov, roll }, w)
  }

  update(real, a, b) {
    // base: another view than that of a fight, for as long as it is set (src/view/roam.js)
    this.t += real; spring(this.beside, this.cam.aspect > 1 ? this.aside : 0, real, 2.6); const calm = this.calm_ = this.base ? this.base(real) : this.frame(this.knocked(this.swinging(this.leaning(this.rolling(this.fight(a, b, real), real, a, b), real, a, b), real, a, b), real, a, b)); let p = calm
    if (this.shot) { const s = this.shot; this.mix = s.blend ? Math.min(1, this.mix + real / s.blend) : 1; p = s.look(real); if (this.mix < 1) p = this.between(this.from, p, smooth(0, 1, this.mix)) }
    else if (this.out) { const o = this.out; this.mix = Math.max(0, this.mix - real / o.blend); if (this.mix <= 0) this.out = null; else p = this.between(calm, o.from, smooth(0, 1, this.mix)) }
    this.now = p; this.focus = (this.shot && p.focus) || null
    const zoom = spring(this.push, 0, real, 13, .62), kx = spring(this.kickX, 0, real, 17, .5), ky = spring(this.kickY, 0, real, 19, .42), roll = spring(this.tilt, 0, real, 14, .5)
    this.trauma = Math.max(0, this.trauma - real * 2.6); const tr = this.trauma * this.trauma, n = (f, s) => Math.sin(this.t * f + s) * .6 + Math.sin(this.t * f * 1.73 + s * 2.1) * .4
    const c = this.cam, e = p.eye, t = p.at, dx = t[0] - e[0], dy = t[1] - e[1], dz = t[2] - e[2], d = Math.hypot(dx, dy, dz) || 1, flat = Math.hypot(dx, dz) || 1, k = clamp(d / 5, .25, 1.6), z = clamp(zoom, -.1, .16)
    const sx = (kx * .45 + tr * n(61, 1) * .07) * k, sy = (ky * .4 + tr * n(53, 4) * .07) * k, rx = -dz / flat, rz = dx / flat, by = -LOGO * this.beside.x * d * Math.tan(p.fov * RAD / 2) * c.aspect            // rx, rz: to the right of the lens. by: the whole picture moves over
    c.position.set(e[0] + dx * z + rx * (sx + by), Math.max(.07, e[1] + dy * z + sy), e[2] + dz * z + rz * (sx + by))
    c.up.set(0, 1, 0); c.lookAt(t[0] + rx * (sx * .8 + by), t[1] + sy * .8, t[2] + rz * (sx * .8 + by)); c.rotateZ(((p.roll || 0) + roll * .5 + tr * n(37, 2) * .5) * RAD); c.fov = p.fov; c.updateProjectionMatrix(); c.updateMatrixWorld()
    return p
  }
  // where a place of the world is on the screen, 0..1
  toScreen(x, y, z = 0) { const v = this.v || (this.v = new THREE.Vector3()); v.set(x, y, z).project(this.cam); return [v.x * .5 + .5, v.y * .5 + .5] }
}
