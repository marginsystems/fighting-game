interface RoamingWalker extends Walker {
  vx: number
  vz: number
  was: Pick<Walker, 'x' | 'z' | 'y' | 'yaw'>
}
import type { Fighter } from '../sim/fighter.ts'
import type { FloorMessage, FloorPosition } from './online.ts'
import { DT, IN } from '../sim/limits.ts'
import { clamp } from '../math.ts'

const LOW = -0.45
export const RUN = 3.5
const R = 0.32,
  WAYS = IN.L | IN.R | IN.U | IN.D,
  PLAY = IN.A | IN.B | IN.C,
  DANCE = IN.S
type Area = [left: number, right: number, back: number, front: number]
interface Ground {
  floors: Area[]
  lane?: Area
  top(x: number, z: number): boolean
  things: [x: number, z: number, radius: number, depth?: number][]
}

export interface Walker {
  x: number
  z: number
  y: number
  vy: number
  yaw: number
  speed: number
  turn: number
  dance: boolean
}
type Pedestrian = Pick<Walker, 'x' | 'z'>
type Travel = Pick<Walker, 'x' | 'z' | 'yaw' | 'speed' | 'dance'>

const STREET: Area = [-4.8, 4.8, -0.7, 3.6],
  DECK: Area = [-4.68, 4.68, -1.32, 1.32]
const GROUNDS: Record<string, Ground> = {
  foundry: {
    floors: [
      [-4.85, 4.85, -3, 4.8],
      [-13, 13, 3.15, 8.1],
      [-13, -9.1, -5.1, 3.2],
      [9.1, 13, -5.1, 3.2],
    ],
    top: (x: number, z: number) => Math.abs(x) < 8.75 && z > -4.6 && z < 4.45,
    things: [
      [-8.02, 3.4, 0.42],
      [-4.6, 4.05, 0.42],
      [5.2, 3.95, 0.38],
      [8.05, 3.5, 0.42],
      [-12.6, 6.1, 0.75, 0.85],
      [-9.2, 5.8, 0.55, 0.55],
      [9.2, 5.8, 0.55, 0.55],
      [-9.2, -1.15, 0.5, 0.5],
      [9.2, -1.15, 0.5, 0.5],
      [-8.98, 0.9, 0.2, 2.4],
      [8.98, 0.9, 0.2, 2.4],
    ],
  },
  shrine: {
    floors: [
      [-7, 7, -0.95, 2.6],
      [-11.7, 11.7, 1.9, 8.1],
      [-11.7, -6, -0.95, 2.6],
      [6, 11.7, -0.95, 2.6],
    ],
    top: () => true,
    things: [
      [-5.5, 0.1, 0.5, 1.7],
      [5.25, 0.1, 0.5, 1.7],
      [10.7, 8.2, 0.95],
    ],
  },
  crossing: { floors: [DECK], lane: DECK, top: () => true, things: [] },
  'night-market': { floors: [STREET], lane: STREET, top: () => true, things: [] },
}
let ground = GROUNDS.foundry
export const standOn = (place: string): void => {
  ground = GROUNDS[place] || GROUNDS.foundry
}
export const floorAt = (x: number, z: number): 0 | -0.45 => (ground.top(x, z) ? 0 : LOW)
const inside = (x: number, z: number) => ground.floors.some(([l, r, b, f]) => x >= l && x <= r && z >= b && z <= f)
export const near = (a: number, b: number): number => {
  const d = (b - a) % (Math.PI * 2)
  return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d
}

export function clear(x: number, z: number, was: number[], people: Pedestrian[] = []): number[] {
  for (const [cx, cz, a, b] of ground.things) {
    const dx = x - cx,
      dz = z - cz
    if (b === undefined) {
      const d = Math.hypot(dx, dz),
        far = a + R
      if (d < far) {
        const k = d > 1e-4 ? far / d : 0
        x = cx + (k ? dx * k : far)
        z = cz + dz * k
      }
    } else {
      const ox = a + R - Math.abs(dx),
        oz = b + R - Math.abs(dz)
      if (ox > 0 && oz > 0) {
        if (ox < oz) x += dx < 0 ? -ox : ox
        else z += dz < 0 ? -oz : oz
      }
    }
  }
  for (const p of people) {
    const dx = x - p.x,
      dz = z - p.z,
      d = Math.hypot(dx, dz),
      far = R * 1.9
    if (d < far && d > 1e-4) {
      const k = Math.min(far - d, 0.05) / d
      x += dx * k
      z += dz * k
    }
  }
  if (inside(x, z)) return [x, z]
  if (inside(x, was[1])) return [x, was[1]]
  if (inside(was[0], z)) return [was[0], z]
  return was
}
function rise(man: Pick<Walker, 'x' | 'z' | 'y' | 'vy'>, dt: number): number {
  const to = floorAt(man.x, man.z)
  if (man.y < to) {
    man.y = Math.min(to, man.y + dt * 2.7)
    man.vy = 0
  } else if (man.y > to) {
    man.vy = (man.vy || 0) - 11 * dt
    man.y = Math.max(to, man.y + man.vy * dt)
    if (man.y === to) man.vy = 0
  }
  return man.y
}

export interface Roam {
  me: RoamingWalker
  readonly placed: boolean
  enter(): void
  rest(): void
  step(keys: number, f: Pick<Fighter, 'state' | 'x' | 'prevX' | 'air'>, people?: Pedestrian[]): number
}
export const entry = (random: () => number): [x: number, z: number] => [
  (random() * 2 - 1) * 3.4,
  random() * 2.4 + (ground.lane === DECK ? -1.2 : 0.4),
]
export function createRoam(random = Math.random): Roam {
  const me = {
    x: 0,
    z: 0,
    y: 0,
    vy: 0,
    yaw: 0,
    vx: 0,
    vz: 0,
    speed: 0,
    turn: 0,
    dance: false,
    was: { x: 0, z: 0, y: 0, yaw: 0 },
  }
  let lane: number | null = null,
    held = 0,
    placed: Ground | null = null
  return {
    me,
    get placed() {
      return !!placed
    },
    enter() {
      if (placed === ground) return
      placed = ground
      ;[me.x, me.z] = entry(random)
      me.y = 0
      me.yaw = me.x > 0 ? Math.PI * 0.86 : Math.PI * -0.14
      Object.assign(me.was, { x: me.x, z: me.z, y: 0, yaw: me.yaw })
    },
    rest() {
      me.vx = me.vz = me.speed = me.turn = 0
      me.dance = false
      lane = null
      held = 0
      Object.assign(me.was, { x: me.x, z: me.z, y: me.y, yaw: me.yaw })
    },
    step(keys: number, f: Pick<Fighter, 'state' | 'x' | 'prevX' | 'air'>, people: Pedestrian[] = []) {
      const jump = !!(keys & IN.T & ~held) && f.state === 'idle' && !(keys & PLAY) && me.y === floorAt(me.x, me.z)
      const flying = f.state === 'squat' || f.state === 'jump' || (f.state === 'attack' && f.air)
      const { was } = me
      was.x = me.x
      was.z = me.z
      was.y = me.y
      was.yaw = me.yaw
      const at = [me.x, me.z],
        free = flying || (f.state === 'idle' && !(keys & PLAY))
      if (jump || flying) me.dance = false
      else if (keys & DANCE & ~held && free) me.dance = !me.dance
      held = keys
      if (f.state !== 'idle') {
        if (lane !== null) {
          const d = f.x - lane
          me.x += Math.cos(me.yaw) * d
          me.z -= Math.sin(me.yaw) * d
        }
        lane = f.x
        me.dance = false
        if (!flying) {
          me.vx *= 0.8
          me.vz *= 0.8
        }
      } else {
        lane = f.x = f.prevX = -3
      }
      let wx = free ? Number(!!(keys & IN.R)) - Number(!!(keys & IN.L)) : 0,
        wz = free ? Number(!!(keys & IN.D)) - Number(!!(keys & IN.U)) : 0
      if (wx || wz) {
        const l = RUN / Math.hypot(wx, wz)
        wx *= l
        wz *= l
        me.dance = false
      }
      if (free) {
        const k = 1 - Math.exp(-(wx || wz ? 8.5 : 11) * DT)
        me.vx += (wx - me.vx) * k
        me.vz += (wz - me.vz) * k
        if (!wx && !wz && Math.hypot(me.vx, me.vz) < 0.06) me.vx = me.vz = 0
        me.x += me.vx * DT
        me.z += me.vz * DT
      }
      ;[me.x, me.z] = clear(me.x, me.z, at, people)
      rise(me, DT)
      if (wx || wz) {
        const to = Math.atan2(-wz, wx)
        let d = near(me.yaw, to)
        if (Math.abs(d) > 2.75) {
          const front = near(me.yaw, -Math.PI / 2)
          d = Math.sign(front || 1) * Math.abs(d)
        }
        me.turn += (clamp(d * 13, -11, 11) - me.turn) * (1 - Math.exp(-22 * DT))
      } else me.turn *= Math.exp(-16 * DT)
      me.yaw = near(0, me.yaw + me.turn * DT)
      me.speed = free ? Math.hypot(me.x - was.x, me.z - was.z) / DT : 0
      return jump ? IN.U : keys & ~WAYS & PLAY
    },
  }
}

const LATE = 0.14,
  ON = 0.18
function guest(x: number, z: number, lane: Area) {
  const [l, r, b, f] = lane
  const mid = (b + f) / 2
  const k = Math.max(Math.abs(x) / r, Math.abs(z - mid) / (f - mid))
  if (k <= 1) return [x, z]
  return [clamp(x / k, l, r), clamp(mid + (z - mid) / k, b, f)]
}
export class Trace {
  declare now: Walker
  declare list: FloorPosition[]
  declare shift: number | null
  constructor(p: number[]) {
    const [x, z] = ground.lane ? guest(p[0], p[1], ground.lane) : p
    this.list = []
    this.shift = null
    this.now = { x, z, y: floorAt(x, z), vy: 0, yaw: p[2], speed: 0, turn: 0, dance: !!p[4] }
  }
  hear(p: number[], s: number, now: number): void {
    const d = now - s
    this.shift =
      this.shift === null || Math.abs(d - this.shift) > 2
        ? d
        : d < this.shift
          ? d
          : this.shift + (d - this.shift) * 0.02
    const tail = this.list.at(-1)
    if (tail && s <= tail.s) {
      if (tail.s - s < 2) return
      this.list.length = 0
    }
    this.list.push({ s, p })
    if (this.list.length > 40) this.list.shift()
  }
  step(now: number, dt: number): Walker {
    const { list, now: m } = this
    if (!(dt > 0)) return m
    if (list.length && this.shift !== null) {
      const t = now - this.shift - LATE
      while (list.length > 2 && list[1].s <= t) list.shift()
      const a = list[0],
        b = list[1] || a
      let x, z, yaw
      if (t <= a.s || t >= b.s) {
        const q = t >= b.s ? b.p : a.p,
          v = t >= b.s && q[3] > 0.3 ? q[3] * Math.min(t - b.s, ON) : 0
        x = q[0] + Math.cos(q[2]) * v
        z = q[1] - Math.sin(q[2]) * v
        yaw = q[2]
      } else {
        const u = (t - a.s) / (b.s - a.s)
        x = a.p[0] + (b.p[0] - a.p[0]) * u
        z = a.p[1] + (b.p[1] - a.p[1]) * u
        yaw = a.p[2] + near(a.p[2], b.p[2]) * u
      }
      if (ground.lane) [x, z] = guest(x, z, ground.lane)
      m.dance = !!(t >= b.s ? b : a).p[4]
      const k = 1 - Math.exp(-18 * dt),
        ox = m.x,
        oz = m.z,
        oy = m.yaw,
        far = Math.hypot(x - m.x, z - m.z) > 6
      m.x += (x - m.x) * (far ? 1 : k)
      m.z += (z - m.z) * (far ? 1 : k)
      m.yaw = near(0, m.yaw + near(m.yaw, yaw) * k)
      const v = far ? 0 : Math.hypot(m.x - ox, m.z - oz) / dt
      m.speed += (v - m.speed) * (1 - Math.exp(-14 * dt))
      if (m.speed < 0.02) m.speed = 0
      m.turn = near(oy, m.yaw) / dt
    }
    rise(m, dt)
    return m
  }
}
const round = (v: number, k = 100) => Math.round(v * k) / k
export const spot = (me: Travel): number[] => [
  round(me.x),
  round(me.z),
  round(me.yaw),
  round(me.speed),
  me.dance ? 1 : 0,
]
interface RoamReport {
  reset(): void
  step(dt: number, me: Travel, now: number): void
}
export function createReport(say: (message: Extract<FloorMessage, { t: 'at' }>) => void): RoamReport {
  let last: number[] | null = null,
    due = 0,
    quiet = 0
  return {
    reset() {
      last = null
    },
    step(dt: number, me: Travel, now: number) {
      due -= dt
      quiet += dt
      const p = spot(me),
        previous = last,
        same = previous && p.every((v, i) => Math.abs(v - previous[i]) < (i === 3 ? 0.15 : 0.005))
      if (same ? quiet < 2 : due > 0) return
      last = p
      due = 0.1
      quiet = 0
      say({ t: 'at', p, s: round(now, 1000) })
    },
  }
}
