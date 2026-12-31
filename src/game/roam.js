// Walking around in the hall while nobody fights: where the floor is, what stands in the way, and how somebody gets from one place to another.
// x goes to the right of the picture, z toward the camera, metres. The floor of the fight is .45 m higher than the hall around it.
import { DT, IN } from '../sim/match.js'
import { clamp } from '../math.js'

export const LOW = -.45, RUN = 3.5
const R = .32, WAYS = IN.L | IN.R | IN.U | IN.D, PLAY = IN.A | IN.B | IN.C, DANCE = IN.S          // R: how much room a body needs. PLAY: the blows one can show the others while standing there
// Keep a body's radius inside the rails at ±5.24 and the lit paving up to z = 4.
// The spectators reach out from z = -1.65, in front of the stalls.
const STREET = [-4.8, 4.8, -.7, 3.6], DECK = [-4.68, 4.68, -1.32, 1.32]
// Of each arena: floors, where the middle of a body may be (left, right, back, front). things, what stands there: x, z, half as wide, half as deep, without a depth it is round. top: where the floor of the fight ends, beyond it one stands lower
const GROUNDS = {
  // the floor of the fight, the hall in front of it, and the aisle on each side. Barrels, crates and the feet of the pillars
  foundry: { floors: [[-4.85, 4.85, -3, 4.8], [-13, 13, 3.15, 8.1], [-13, -9.1, -5.1, 3.2], [9.1, 13, -5.1, 3.2]], top: (x, z) => Math.abs(x) < 8.75 && z > -4.6 && z < 4.45,
    things: [[-8.02, 3.4, .42], [-4.6, 4.05, .42], [5.2, 3.95, .38], [8.05, 3.5, .42], [-12.6, 6.1, .75, .85], [-9.2, 5.8, .55, .55], [9.2, 5.8, .55, .55], [-9.2, -1.15, .5, .5], [9.2, -1.15, .5, .5], [-8.98, .9, .2, 2.4], [8.98, .9, .2, 2.4]] },
  // the pilgrims' path between the posts, the glade in front of it, and the grass beside the posts. All of it is level. The posts and a tree
  shrine: { floors: [[-7, 7, -.95, 2.6], [-11.7, 11.7, 1.9, 8.1], [-11.7, -6, -.95, 2.6], [6, 11.7, -.95, 2.6]], top: () => true,
    things: [[-5.5, .1, .5, 1.7], [5.25, .1, .5, 1.7], [10.7, 8.2, .95]] },
  crossing: { floors: [DECK], lane: DECK, top: () => true, things: [] },
  'night-market': { floors: [STREET], lane: STREET, top: () => true, things: [] },
}
let ground = GROUNDS.foundry
// which arena stands around the fight. Said once, when it is built (src/view/world.js)
export const standOn = (place) => { ground = GROUNDS[place] || GROUNDS.foundry }
export const floorAt = (x, z) => (ground.top(x, z) ? 0 : LOW)
const inside = (x, z) => ground.floors.some(([l, r, b, f]) => x >= l && x <= r && z >= b && z <= f)
export const near = (a, b) => { const d = (b - a) % (Math.PI * 2); return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d }

// out of everything that stands there. people: [{ x, z }], they give way less than they take
export function clear(x, z, was, people = []) {
  for (const [cx, cz, a, b] of ground.things) {
    const dx = x - cx, dz = z - cz
    if (b === undefined) { const d = Math.hypot(dx, dz), far = a + R; if (d < far) { const k = d > 1e-4 ? far / d : 0; x = cx + (k ? dx * k : far); z = cz + dz * k } }
    else { const ox = a + R - Math.abs(dx), oz = b + R - Math.abs(dz); if (ox > 0 && oz > 0) { if (ox < oz) x += dx < 0 ? -ox : ox; else z += dz < 0 ? -oz : oz } }
  }
  for (const p of people) { const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz), far = R * 1.9; if (d < far && d > 1e-4) { const k = Math.min(far - d, .05) / d; x += dx * k; z += dz * k } }
  if (inside(x, z)) return [x, z]; if (inside(x, was[1])) return [x, was[1]]; if (inside(was[0], z)) return [was[0], z]; return was
}
// how high somebody is who walks over the edge of the upper floor: a step up, a short fall down
export function rise(man, dt) {
  const to = floorAt(man.x, man.z); if (man.y < to) { man.y = Math.min(to, man.y + dt * 2.7); man.vy = 0 } else if (man.y > to) { man.vy = (man.vy || 0) - 11 * dt; man.y = Math.max(to, man.y + man.vy * dt); if (man.y === to) man.vy = 0 } return man.y
}

// Me. The match underneath only plays my blows: it stands still while I walk, and what a blow moves in its lane happens along the way I look
export function createRoam(random = Math.random) {
  const me = { x: 0, z: 0, y: 0, vy: 0, yaw: 0, vx: 0, vz: 0, speed: 0, turn: 0, dance: false, was: { x: 0, z: 0, y: 0, yaw: 0 } }; let lane = null, held = 0, placed = null          // placed: the ground I was put on. Another arena has another one
  return {
    me, get placed() { return !!placed },
    // somewhere on the floor in the middle, where the others see who comes
    enter() { if (placed === ground) return; placed = ground; me.x = (random() * 2 - 1) * 3.4; me.z = random() * 2.4 + (ground.lane === DECK ? -1.2 : .4); me.y = 0; me.yaw = me.x > 0 ? Math.PI * .86 : Math.PI * -.14; Object.assign(me.was, { x: me.x, z: me.z, y: 0, yaw: me.yaw }) },
    rest() { me.vx = me.vz = me.speed = me.turn = 0; me.dance = false; lane = null; held = 0; Object.assign(me.was, { x: me.x, z: me.z, y: me.y, yaw: me.yaw }) },
    // one step of the rules. Returns what the match may hear of the buttons
    step(keys, f, people = []) {
      // Up moves into the scene. The unused Fire button becomes one jump
      // press, replayed as Up by both the local match and remote Shadows.
      const jump = !!(keys & IN.T & ~held) && f.state === 'idle' && !(keys & PLAY) && me.y === floorAt(me.x, me.z)
      const flying = f.state === 'squat' || f.state === 'jump' || (f.state === 'attack' && f.air)
      const { was } = me; was.x = me.x; was.z = me.z; was.y = me.y; was.yaw = me.yaw; const at = [me.x, me.z], free = flying || (f.state === 'idle' && !(keys & PLAY))
      if (jump || flying) me.dance = false
      else if (keys & DANCE & ~held && free) me.dance = !me.dance
      held = keys
      if (f.state !== 'idle') {
        if (lane !== null) { const d = f.x - lane; me.x += Math.cos(me.yaw) * d; me.z -= Math.sin(me.yaw) * d }
        lane = f.x; me.dance = false
        if (!flying) { me.vx *= .8; me.vz *= .8 }
      } else { lane = f.x = f.prevX = -3; }
      let wx = free ? !!(keys & IN.R) - !!(keys & IN.L) : 0, wz = free ? !!(keys & IN.D) - !!(keys & IN.U) : 0; if (wx || wz) { const l = RUN / Math.hypot(wx, wz); wx *= l; wz *= l; me.dance = false }
      if (free) { const k = 1 - Math.exp(-(wx || wz ? 8.5 : 11) * DT); me.vx += (wx - me.vx) * k; me.vz += (wz - me.vz) * k; if (!wx && !wz && Math.hypot(me.vx, me.vz) < .06) me.vx = me.vz = 0; me.x += me.vx * DT; me.z += me.vz * DT }
      ;[me.x, me.z] = clear(me.x, me.z, at, people); rise(me, DT)
      // the body turns into its way, past the camera when both sides are as near: a face says more than a back
      if (wx || wz) { const to = Math.atan2(-wz, wx); let d = near(me.yaw, to); if (Math.abs(d) > 2.75) { const front = near(me.yaw, -Math.PI / 2); d = Math.sign(front || 1) * Math.abs(d) } me.turn += (clamp(d * 13, -11, 11) - me.turn) * (1 - Math.exp(-22 * DT)) } else me.turn *= Math.exp(-16 * DT)
      me.yaw = near(0, me.yaw + me.turn * DT); me.speed = free ? Math.hypot(me.x - was.x, me.z - was.z) / DT : 0
      return jump ? IN.U : keys & ~WAYS & PLAY
    },
  }
}

// ---- the others: their places come ten times a second and unevenly. They are shown a little late, so that there is nearly always a next place to go to
const LATE = .14, ON = .18
// A visitor may be in a much larger hall. Keep the original samples and
// limit only the displayed target, including the short lead after a gap.
// Project along the ray from the middle of the lane. Clamping each
// axis separately would pile everyone beyond the two rails in one corner.
function guest(x, z) {
  const [l, r, b, f] = ground.lane
  const mid = (b + f) / 2
  const k = Math.max(Math.abs(x) / r, Math.abs(z - mid) / (f - mid))
  if (k <= 1) return [x, z]
  return [clamp(x / k, l, r), clamp(mid + (z - mid) / k, b, f)]
}
export class Trace {
  constructor(p) { const [x, z] = ground.lane ? guest(p[0], p[1]) : p; this.list = []; this.shift = null; this.now = { x, z, y: floorAt(x, z), vy: 0, yaw: p[2], speed: 0, turn: 0, dance: !!p[4] }; this.last = { s: 0, p } }
  // p: x, z, yaw, speed, dance. s: the clock of the sender in seconds, now: mine
  hear(p, s, now) { const d = now - s; this.shift = this.shift === null || Math.abs(d - this.shift) > 2 ? d : d < this.shift ? d : this.shift + (d - this.shift) * .02; if (this.list.length && s <= this.list.at(-1).s) { if (this.list.at(-1).s - s < 2) return; this.list.length = 0 } this.list.push({ s, p }); if (this.list.length > 40) this.list.shift() }
  step(now, dt) {
    const { list, now: m } = this; if (!(dt > 0)) return m; if (list.length) {
      const t = now - this.shift - LATE; while (list.length > 2 && list[1].s <= t) list.shift(); const a = list[0], b = list[1] || a; let x, z, yaw
      // no newer word: who runs goes on for a moment, who had stopped stands there
      if (t <= a.s || t >= b.s) { const q = t >= b.s ? b.p : a.p, v = t >= b.s && q[3] > .3 ? q[3] * Math.min(t - b.s, ON) : 0; x = q[0] + Math.cos(q[2]) * v; z = q[1] - Math.sin(q[2]) * v; yaw = q[2] }
      else { const u = (t - a.s) / (b.s - a.s); x = a.p[0] + (b.p[0] - a.p[0]) * u; z = a.p[1] + (b.p[1] - a.p[1]) * u; yaw = a.p[2] + near(a.p[2], b.p[2]) * u }
      if (ground.lane) [x, z] = guest(x, z)
      m.dance = !!(t >= b.s ? b : a).p[4]; const k = 1 - Math.exp(-18 * dt), ox = m.x, oz = m.z, oy = m.yaw, far = Math.hypot(x - m.x, z - m.z) > 6; m.x += (x - m.x) * (far ? 1 : k); m.z += (z - m.z) * (far ? 1 : k); m.yaw = near(0, m.yaw + near(m.yaw, yaw) * k)
      const v = far ? 0 : Math.hypot(m.x - ox, m.z - oz) / dt; m.speed += (v - m.speed) * (1 - Math.exp(-14 * dt)); if (m.speed < .02) m.speed = 0; m.turn = near(oy, m.yaw) / dt
    } rise(m, dt); return m
  }
}
// what I say about my place: x, z, heading, speed, dance. Often while I move, now and then when I stand
const round = (v, k = 100) => Math.round(v * k) / k
export const spot = (me) => [round(me.x), round(me.z), round(me.yaw), round(me.speed), me.dance ? 1 : 0]
export function createReport(say) {
  let last = null, due = 0, quiet = 0
  return { reset() { last = null }, step(dt, me, now) { due -= dt; quiet += dt; const p = spot(me), same = last && p.every((v, i) => Math.abs(v - last[i]) < (i === 3 ? .15 : .005)); if (same ? quiet < 2 : due > 0) return; last = p; due = .1; quiet = 0; say({ t: 'at', p, s: round(now, 1000) }) } }
}
