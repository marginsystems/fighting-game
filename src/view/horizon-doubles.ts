import type { RecordedMember } from '../fighter/cast.ts'
import { Echoes, shaped, type Echo } from './echo.ts'
import type { Horizon } from '../fx/foresight-horizon.ts'
import { Poser } from './poser.ts'
import { Balls, gap } from '../anim/mocap/apart.ts'
import { clamp, lerp, smooth, type Vec3 } from '../math.ts'

export interface RiteBlow {
  clip: string
  hit: number
  at: number
  lead: number
  turn: number
  up: number
  power: number
  touch?: Vec3
  miss?: number
  sunk?: number
}
export interface Rite {
  t: number
  blows: RiteBlow[]
  shell: number
  broken: boolean
  well: Vec3
}

interface Live {
  blow: RiteBlow
  echo: Echo
  x: number
  y: number
  z: number
  back: number
  struck: boolean
  aimed: boolean
}

const SKIN = 0.01,
  GIVE = 0.04

function foremost(b: Balls, name: string): Vec3 {
  let best = -1
  b.list.forEach((c, i) => {
    if (c[4] === name && (best < 0 || b.xyz[i * 4] > b.xyz[best * 4])) best = i
  })
  return best < 0 ? [0, 0, 0] : [b.xyz[best * 4], b.xyz[best * 4 + 1], b.xyz[best * 4 + 2]]
}

function level(b: Balls, y: number): Vec3 {
  const B = b.xyz,
    o: Vec3 = [0, y, 0]
  let sum = 0
  for (let j = 0; j < b.core * 4; j += 4) {
    const w = Math.exp(-(((B[j + 1] - y) / 0.12) ** 2)) + 1e-6
    o[0] += B[j] * w
    o[2] += B[j + 2] * w
    sum += w
  }
  o[0] /= sum
  o[2] /= sum
  return o
}

function sunk(a: Balls, b: Balls, x: number, y: number, z: number): number {
  const A = a.xyz,
    B = b.xyz
  let most = 0
  for (let i = 0; i < A.length; i += 4)
    for (let j = 0; j < b.core * 4; j += 4)
      most = Math.max(
        most,
        A[i + 3] + B[j + 3] - Math.hypot(A[i] + x - B[j], A[i + 1] + y - B[j + 1], A[i + 2] + z - B[j + 2]),
      )
  return most
}

export class RiteDoubles {
  private readonly poser: Poser
  private readonly echoes: Echoes
  private readonly own: Balls
  private readonly live: Live[] = []
  private readonly seen = new Set<RiteBlow>()
  private readonly targets = new WeakMap<RecordedMember, Balls>()
  private readonly joints: Vec3[]
  private of: Rite | null = null
  private husk: Echoes | null = null
  private shell: Echo | null = null
  constructor(of: RecordedMember, echoes: Echoes) {
    this.poser = new Poser(of)
    this.echoes = echoes
    this.joints = of.anim.bones.map((b) => this.poser.at(b.name))
    this.own = new Balls({ index: of.anim.index, P: this.joints })
  }
  private measure(clip: string, t: number): Balls {
    this.poser.set(clip, t, 1)
    this.poser.of.anim.bones.forEach((b, i) => (this.joints[i] = this.poser.at(b.name)))
    return this.own.put(0, 1)
  }
  private facing(foe: RecordedMember, turn: number, into: Balls): Balls {
    const g = foe.body.group.position,
      c = Math.cos(turn),
      s = Math.sin(turn),
      P = foe.anim.P.map((p): Vec3 => {
        const x = g.x + foe.face * p[0],
          z = g.z + p[2]
        return [x * c - z * s, p[1] + g.y, x * s + z * c]
      })
    into.p = { index: foe.anim.index, P }
    return into.put(0, 1)
  }
  private aim(l: Live, foe: RecordedMember, target: Balls, k: number): number | null {
    const { blow } = l,
      strikes = this.poser.of.anim.clips[blow.clip].strikes,
      own = this.measure(blow.clip, blow.hit),
      B = this.facing(foe, blow.turn, target),
      end = foremost(own, strikes[0]),
      A = own.xyz,
      y = clamp(B.p.P[0][1] + 0.04 - end[1], 0, 0.1),
      goal = level(B, end[1] + y),
      z = goal[2] - end[2],
      from = goal[0] - end[0] - 0.6
    for (let i = 0; i < A.length; i += 4) {
      A[i] += from
      A[i + 1] += y
      A[i + 2] += z
    }
    let met = gap(own, B, 1, strikes.slice(0, 1), 1, B.core)
    if (!met.at) met = gap(own, B, 1, strikes, 1, B.core)
    if (!met.at) met = gap(own, B, 1, strikes, 1)
    const c = Math.cos(blow.turn),
      s = Math.sin(blow.turn),
      world = (x: number, y: number, z: number): Vec3 => [x * c + z * s, y, -x * s + z * c]
    if (!met.at) {
      blow.touch = world(goal[0], goal[1], goal[2])
      if (!l.aimed) Object.assign(l, { x: from + 0.4, y, z, aimed: true })
      return null
    }
    const w = l.aimed ? k : 1
    l.aimed = true
    l.x = lerp(l.x, from + met.gap + SKIN, w)
    l.y = lerp(l.y, y, w)
    l.z = lerp(l.z, z, w)
    blow.touch = world(end[0] + from + met.gap + 0.04, end[1] + y, end[2] + z)
    return gap(own, B, 1, strikes, 1, B.core).gap - (l.x - from)
  }
  private spawn(blow: RiteBlow, foe: RecordedMember, target: Balls, fx?: Horizon): void {
    if (!this.poser.of.anim.clips[blow.clip]?.strikes.length) return
    const echo = this.echoes.leave({ stay: true, life: 0.16, alpha: 0.92, fill: 0.45, heat: 0.6 }),
      l: Live = { blow, echo, x: 0, y: 0, z: 0, back: 0, struck: false, aimed: false }
    this.aim(l, foe, target, 1)
    echo.wear(this.poser.set(blow.clip, Math.max(0, blow.hit - blow.lead), 1))
    this.live.push(l)
    const c = Math.cos(blow.turn),
      s = Math.sin(blow.turn)
    fx?.appear(l.x * c + l.z * s, l.y + 1.1, -l.x * s + l.z * c)
  }
  private overlap(own: Balls, target: Balls, x: number, y: number, z: number, n = target.xyz.length): number {
    const A = own.xyz,
      B = target.xyz
    let need = 0
    for (let i = 0; i < A.length; i += 4)
      for (let j = 0; j < n; j += 4) {
        const r = A[i + 3] + B[j + 3] - (j < target.core * 4 ? SKIN : GIVE),
          dy = A[i + 1] + y - B[j + 1],
          dz = A[i + 2] + z - B[j + 2],
          h = r * r - dy * dy - dz * dz
        if (h <= 0) continue
        const dx = B[j] - (A[i] + x)
        if (dx < -0.45) continue
        need = Math.max(need, Math.sqrt(h) - dx)
      }
    return need
  }
  private prepare(foe: RecordedMember | null, dt: number, real: number, hidden: boolean): void {
    if (this.husk && this.husk.body !== foe?.body) this.shed()
    const scene = this.echoes.group.parent
    if (!this.husk && foe && scene && shaped(foe.body)) this.husk = new Echoes(foe.body, scene, 1)
    if (this.husk && !this.of) this.husk.update(dt, real, hidden)
  }
  private shed(): void {
    this.husk?.dispose()
    this.husk = this.shell = null
  }
  private gild(rite: Rite, foe: RecordedMember, dt: number, real: number, hidden: boolean): void {
    const husk = this.husk
    if (!husk) return
    if (rite.shell > 0 && !rite.broken) {
      this.shell ||= husk.leave({ stay: true, life: 0.3, alpha: 1, fill: 0.85, heat: 1 })
      this.shell.wear(foe.body.pose)
      const c = foe.bone('chest'),
        { position: g, scale } = foe.body.group,
        k = 1.03
      this.shell.group.scale.copy(scale).multiplyScalar(k)
      this.shell.group.position.set(c[0] + (g.x - c[0]) * k, c[1] + (g.y - c[1]) * k, c[2] + (g.z - c[2]) * k)
      this.shell.heat = 0.5 + rite.shell * 0.8
      this.shell.show(rite.shell)
    } else if (rite.broken && this.shell && !this.shell.broken) {
      const c = foe.bone('chest')
      this.shell.shatter(c[0], c[1], Math.sign(rite.well[0] - c[0]) || 1, 1.2)
      this.shell.release()
    }
    if (this.shell?.broken) {
      const g = this.shell.group.position,
        c = foe.bone('chest'),
        k = dt * 1.5
      g.x += (rite.well[0] - c[0]) * k
      g.y += (rite.well[1] - c[1]) * k
      g.z += (rite.well[2] - c[2]) * k
    }
    husk.update(dt, real, hidden)
  }
  update(rite: Rite | null, foe: RecordedMember | null, dt: number, real: number, fx?: Horizon, hidden = false): void {
    if (rite !== this.of) {
      this.clear()
      this.of = rite
    }
    this.prepare(foe, dt, real, hidden)
    if (!rite || !foe) return
    this.gild(rite, foe, dt, real, hidden)
    let target = this.targets.get(foe)
    if (!target) this.targets.set(foe, (target = new Balls(foe.anim, foe.balls.list[0][3] / 0.095)))
    for (const b of rite.blows)
      if (!this.seen.has(b) && rite.t >= b.at - b.lead) {
        for (const l of this.live) l.echo.release()
        this.seen.add(b)
        if (rite.t < b.at + 4) this.spawn(b, foe, target, fx)
      }
    for (let i = this.live.length - 1; i >= 0; i--) {
      const l = this.live[i],
        b = l.blow,
        since = rite.t - b.at
      if (!l.echo.on) {
        this.live.splice(i, 1)
        continue
      }
      const t = Math.max(0, b.hit + (since < 0 ? since : 4 * (1 - Math.exp(-since / 14)))),
        come = 1 - smooth(-b.lead, 0, since),
        lead = come * come * 0.18 + smooth(1, 24, since) * 0.15
      const lands = !l.struck && since >= 0,
        miss = l.struck ? null : this.aim(l, foe, target, Math.max(1 - Math.exp(-dt * 14), smooth(-5, 0, since))),
        own = this.measure(b.clip, t),
        B = this.facing(foe, b.turn, target),
        y = l.y,
        need = this.overlap(own, B, l.x - lead, y, l.z, since > 5 ? B.core * 4 : undefined)
      l.back = Math.max(need, l.back * Math.exp(-dt * (l.struck ? 10 : 30)) * (l.struck ? 1 : 1 - smooth(-3, 0, since)))
      if (lands) {
        l.struck = true
        l.echo.heat = 0.8
        if (miss !== null) b.miss = miss + l.back
        b.sunk = 0
        const p = b.touch ?? foe.bone('chest')
        fx?.strike(p[0], p[1], p[2], Math.cos(b.turn) || 0.1, b.up, b.power)
      }
      if (l.struck) b.sunk = Math.max(b.sunk ?? 0, sunk(own, B, l.x - lead - l.back, y, l.z))
      if (since > 5 && l.echo.stay) l.echo.release()
      l.echo.wear(this.poser.pose)
      const c = Math.cos(b.turn),
        s = Math.sin(b.turn),
        x = l.x - l.back - lead
      l.echo.place(x * c + l.z * s, -x * s + l.z * c, b.turn)
      l.echo.group.position.y = y
      if (l.echo.stay) l.echo.show(1 - come * 0.85)
    }
  }
  clear(): void {
    for (const l of this.live) l.echo.hide()
    this.live.length = 0
    this.seen.clear()
    this.of = null
    this.husk?.clear()
    this.shell = null
  }
  dispose(): void {
    this.clear()
    this.shed()
  }
}
