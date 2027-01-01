import type { Scene } from 'three'
import type { CastMember, RecordedMember } from '../fighter/cast.ts'
import type { Match } from '../sim/match.ts'
import type { Events, EventMap, HitEvent } from '../events.ts'
import type { Fx } from '../fx/index.ts'
import type { SceneOverrides } from '../cinema/overrides.ts'
import type { Locate, Seer } from '../fx/foresight.ts'
import { clamp, damp, lerp } from '../math.ts'
import { BARS } from '../sim/limits.ts'
import { Echoes, shaped, type Echo } from './echo.ts'
import { staging } from './staging.ts'
import { Omen } from './omen.ts'
import { Doubles } from './doubles.ts'
import { RiteDoubles } from './horizon-doubles.ts'

const LIMBS: Record<string, string> = {
  LeftHand: 'handL',
  RightHand: 'handR',
  LeftFoot: 'footL',
  RightFoot: 'footR',
  LeftLeg: 'shinL',
  RightLeg: 'shinR',
}

const lost = new Set<string>()
const safely = (h: CastMember): Locate => {
  if (h.mocap) return h.bone
  return (bone) => {
    if (lost.has(bone)) return undefined
    try {
      return h.bone(bone)
    } catch {
      lost.add(bone)
      return undefined
    }
  }
}

const DODGE = /^r(Duck|Slip|Hop)$/,
  TRAIL: Record<string, [from: number, to: number, every: number]> = {
    rHigh: [4, 6, 9],
    S: [9, 12, 9],
    fS: [9, 17, 7],
    jS: [6, 14, 7],
  }

interface Side {
  echoes: Echoes | null
  omen: Omen | null
  doubles: Doubles | null
  rite: RiteDoubles | null
  fuse: number
  due: EventMap['parry'] | null
  of: CastMember | null
  shell: Echo | null
  kept: Echo[]
  count: number
  last: number
  surge: number
  glow: number
  mark: number
  state: string
}

const fresh = (): Side => ({
  echoes: null,
  omen: null,
  doubles: null,
  rite: null,
  fuse: 0,
  due: null,
  of: null,
  shell: null,
  kept: [],
  count: -1,
  last: -99,
  surge: 0,
  glow: 0,
  mark: 0,
  state: '',
})

interface Setting {
  scene: Scene
  fx: Fx
  cast: CastMember[]
  quality?: string
}

export class Seeing {
  private readonly cast: CastMember[]
  private readonly fx: Fx
  private readonly scene: Scene
  private readonly count: number
  private m: Match | null = null
  private readonly foes: (CastMember | null)[] = [null, null]
  private readonly sides = [fresh(), fresh()]
  private readonly seers: Seer[] = [0, 1].map((side) => ({
    side,
    where: () => undefined,
    foe: () => undefined,
    x: 0,
    y: 0,
    dir: 1,
    state: 'idle',
    move: null,
    id: '',
    t: 0,
    hit: 0,
    total: 0,
    count: 0,
    reads: 0,
    learned: 0,
    meter: 0,
    special: false,
    super: false,
    hot: false,
    limb: '',
    flash: false,
    clip: '',
    clock: 0,
  }))
  constructor({ scene, fx, cast, quality = 'high' }: Setting) {
    this.scene = scene
    this.fx = fx
    this.cast = cast
    this.count = quality === 'low' ? 3 : 6
  }
  owns(i: number): boolean {
    return this.cast[i]?.id === 'grok' && this.cast[i].mocap === true
  }
  private side(i: number): Side {
    const o = this.sides[i],
      h = this.cast[i]
    if (o.of !== h || (o.echoes && h.mocap && o.echoes.body !== h.body)) {
      o.rite?.dispose()
      o.echoes?.dispose()
      o.omen?.dispose()
      Object.assign(o, fresh(), { of: h })
    }
    if (!o.echoes && this.owns(i) && h.mocap && shaped(h.body)) {
      o.echoes = new Echoes(h.body, this.scene, this.count)
      o.doubles = new Doubles(h, o.echoes)
    }
    return o
  }
  listen(events: Events): void {
    events.on('parry', (e) => {
      if (!e.read || !this.owns(e.side)) return
      this.side(e.side).due = e
    })
    events.on('hit', (e) => {
      if (e.scene || e.armor || e.move === 'shot' || !this.owns(e.by)) return
      this.struck(e)
    })
    events.on('super', (e) => {
      if (!this.owns(e.side)) return
      this.fx.foresight?.release(e.side)
      const o = this.side(e.side)
      o.surge = 1
      this.drop(o)
    })
  }
  private caught(e: EventMap['parry'], how: string): void {
    const o = this.side(e.side),
      dir = this.cast[e.side].face || 1,
      known = e.read === 'known'
    o.surge = 1
    o.glow = 1
    o.omen?.drop(true)
    if (!o.echoes || !DODGE.test(how)) return
    o.shell?.release()
    const back = how === 'rSlip' ? 0.45 : how === 'rHop' ? 0.35 : 0.25
    o.shell = o.echoes.leave({ alpha: 0.95, fill: 0.5, heat: 0.6, stay: true, dx: -dir * back, dz: -0.3 })
    o.shell.shatter(o.shell.x + dir * 0.25, e.y, -dir, known ? 0.9 : 0.7)
  }
  private drop(o: Side): void {
    o.shell?.release()
    o.shell = null
  }
  private struck(e: HitEvent): void {
    const o = this.side(e.by),
      d = this.m?.f[e.by].def,
      move = e.move ?? ''
    if (d?.answers) {
      o.surge = 1
      this.drop(o)
    } else if (d?.super) {
      o.surge = move === 'T6' ? 1 : 0.7
      if (move === 'T6') o.fuse = 0.35
    } else if (d?.special) o.surge = Math.max(o.surge, 0.6)
    else if (e.kind === 'heavy') o.surge = Math.max(o.surge, 0.25)
  }
  private trail(o: Side, s: Seer, h: RecordedMember, dt: number): void {
    const all = o.echoes
    if (!all) return
    if (s.count !== o.count) {
      o.count = s.count
      o.last = -99
    }
    const span = s.move ? TRAIL[s.move] : undefined
    if (span && s.t >= span[0] && s.t <= span[1] && s.t - o.last >= span[2]) {
      o.last = s.t
      const big = s.super || s.hot || s.id.includes('!')
      all.leave({
        life: big ? 0.36 : 0.26,
        alpha: big ? 0.6 : 0.45,
        fill: 0.3,
        heat: big ? 0.5 : 0.3,
        dx: -s.dir * 0.15,
        dz: -0.15,
      })
    }
    if (s.state === 'dash' || s.state === 'backdash') {
      if (o.state !== s.state) o.last = 0
      const was = o.last
      o.last += dt * 60
      if ((was < 3 && o.last >= 3) || (was < 9 && o.last >= 9))
        all.leave({ life: 0.26, alpha: 0.45, fill: 0.3, heat: 0.2, dz: -0.06, drift: -h.face * 0.2 })
    }
    o.state = s.state
    if (o.shell && !(s.move && DODGE.test(s.move)) && !/^r(High|Mid|Low)$/.test(s.move ?? '')) this.drop(o)
  }
  private perform(o: Side): void {
    for (const c of staging.orders.splice(0)) {
      if (c.what === 'surge') o.surge = Math.max(o.surge, c.k)
      else if (c.what === 'leave' && o.echoes) {
        const e = o.echoes.leave(c.how)
        if (c.how.stay) o.kept.push(e)
      } else if (c.what === 'stand' && o.doubles) {
        const e = o.doubles.stand(c.clip, c.t, c.x, c.z, c.turn, c.how)
        if (c.how.stay) o.kept.push(e)
      } else if (c.what === 'break') {
        for (const e of o.kept)
          if (e.on && e.stay) {
            e.shatter(c.x, c.y, c.dir, c.power)
            e.release()
          }
        o.kept.length = 0
      }
    }
  }
  update(m: Match, a: number, dt: number, real: number, over: SceneOverrides): void {
    this.m = m
    for (let i = 0; i < 2; i++) {
      const h = this.cast[i],
        o = this.side(i)
      if (!this.owns(i) || !h.mocap) continue
      const f = m.f[i],
        s = this.seers[i],
        d = f.state === 'attack' ? f.def : null,
        clip = over[i]
      s.where = h.bone
      const other = this.cast[1 - i]
      if (this.foes[i] !== other) {
        this.foes[i] = other
        s.foe = safely(other)
      }
      s.x = h.x ?? f.x
      s.y = f.y
      s.dir = h.face || f.face
      s.flash = clip?.name === 'flash'
      s.state = clip && !s.flash ? 'cinema' : f.state
      s.move = d && !clip ? d.clip : null
      s.id = (d && !clip && f.id) || ''
      s.clip = h.clip ?? ''
      s.clock = clip && !clip.tape ? clip.t : (h.enter ?? h.won ?? 0)
      s.t = d ? lerp(f.pf, f.f, a) : 0
      s.hit = d?.hits[0]?.from ?? 0
      s.total = d?.total ?? 0
      s.count = f.count
      s.reads = d?.reads && s.t <= d.reads[1] ? Math.max(0.01, s.t / d.reads[1]) : 0
      s.learned = f.learned.length
      s.meter = f.meter
      s.special = !!d?.special
      s.super = !!d?.super
      s.hot = !!d?.hot
      s.limb = (d && LIMBS[h.anim.clips[d.clip]?.strikes[0] ?? '']) || ''
      const staged = staging.side === i && clip?.name === 'scene'
      if (staged) {
        s.clip = staging.clip
        s.clock = staging.clock
        s.reads = staging.reads
      }
      if (o.due) {
        const how = f.move ?? ''
        this.fx.foresight?.caught(o.due, how)
        this.caught(o.due, how)
        o.due = null
      }
      this.fx.foresight?.follow(s, dt, real)
      if (staged) this.perform(o)
      const rite = staged ? staging.rite : null
      if (!o.rite && o.echoes) o.rite = new RiteDoubles(h, o.echoes)
      o.rite?.update(
        rite,
        other.mocap ? other : null,
        dt,
        real,
        this.fx.foresight?.horizon,
        !!this.scene.overrideMaterial,
      )
      const live = !clip && h.body.group.visible,
        want = staged
          ? staging.glow
          : s.flash || s.reads > 0 || (live && (s.super || d?.answers || DODGE.test(s.move ?? '')))
            ? 1
            : live && s.special
              ? 0.75
              : (f.meter / BARS) * 0.6
      o.glow = damp(o.glow, want, want > o.glow ? 18 : 4, real)
      o.surge = Math.max(0, o.surge - real * 1.7)
      o.mark = damp(o.mark, clamp(s.learned / 4), 8, real)
      const u = h.body.u.uOwn2.value
      u.y = o.glow
      u.z = o.surge
      u.w = o.mark
      if (other.mocap && o.echoes && o.omen?.of !== other && shaped(other.body)) {
        o.omen?.dispose()
        o.omen = new Omen(other, this.scene)
      }
      if (live) o.omen?.watch(f, m.f[1 - i])
      else o.omen?.clear()
      o.omen?.update(dt, real, !!this.scene.overrideMaterial)
      if (live) {
        this.trail(o, s, h, dt)
        o.doubles?.follow(s, dt)
        if (o.fuse > 0) {
          o.fuse -= real
          if (o.fuse <= 0) o.doubles?.burst()
        }
      } else if (clip && !s.flash && !staged) o.echoes?.clear()
      o.echoes?.update(dt, real, !!this.scene.overrideMaterial)
    }
  }
  clear(): void {
    this.m = null
    for (const o of this.sides) {
      o.echoes?.clear()
      o.omen?.clear()
      o.doubles?.clear()
      o.rite?.clear()
      Object.assign(o, fresh(), { echoes: o.echoes, omen: o.omen, doubles: o.doubles, rite: o.rite, of: o.of })
    }
  }
  dispose(): void {
    for (const o of this.sides) {
      o.rite?.dispose()
      o.echoes?.dispose()
      o.omen?.dispose()
      Object.assign(o, fresh())
    }
  }
}
