import type { CinemaWorld, Cut, Grade } from './scene.ts'
import type { Events, EventMap, HitEvent } from '../events.ts'
import type { Match } from '../sim/match.ts'
import type { CameraTake } from '../view/camera.ts'
import type { CameraShot } from './shots.ts'
import { clamp, damp, lerp, smooth, RAD, type Vec3 } from '../math.ts'
import { EDGE } from '../sim/limits.ts'

interface Hands {
  keep(): void
  grade(g: Grade, k: number): void
  free(): void
  ink(seconds: number): void
  cut(k: Cut, at?: Vec3, angle?: number): void
  lens(real: number, view: (CameraShot & { open?: number; hard?: boolean }) | null): void
  blur(): void
  mood(name: string, k: number): void
}

type Angle = [yaw: number, pitch: number, d: number, fov: number, roll: number, y: number]
interface Beat {
  from: Angle
  to: Angle
  over: number
  bone?: string
  pace: number
}
const BEATS: Record<string, Beat> = {
  T: { from: [-30, -6, 3.8, 36, -4, 1.05], to: [-20, -4, 3.4, 36, -3, 1.05], over: 0.5, pace: 1 },
  T2: { from: [8, 0, 3.8, 38, 4, 1.1], to: [12, 2, 3.6, 38, 5, 1.1], over: 0.4, pace: 1 },
  T3: { from: [-14, -9, 3.7, 38, -5, 1.2], to: [-6, -7, 3.5, 38, -3, 1.25], over: 0.5, bone: 'head', pace: 1 },
  T4: { from: [10, 12, 4.0, 40, 5, 1.0], to: [4, 9, 3.8, 40, 3, 1.05], over: 0.45, pace: 1 },
  T5: { from: [-20, -6, 3.7, 40, -6, 1.15], to: [-12, -4, 3.5, 40, -4, 1.2], over: 0.45, bone: 'chest', pace: 1 },
  T6: { from: [6, -6, 4.3, 40, 0, 1.15], to: [16, -5, 3.6, 38, 5, 1.2], over: 0.6, pace: 0.5 },
}
const AFTER: Beat = { from: [18, -6, 3.5, 40, 6, 1.2], to: [10, -2, 4.8, 36, 1, 1.1], over: 1.1, pace: 0.3 }
const ORBITS: Record<string, Beat> = {
  rDuck: { from: [-16, 2, 3.9, 34, -2, 1.05], to: [-34, -7, 3.2, 36, -4, 1.05], over: 1.1, pace: 1 },
  rSlip: { from: [-8, 10, 3.9, 34, 2, 1.1], to: [-24, 4, 3.2, 36, 4, 1.1], over: 1.1, pace: 1 },
  rHop: { from: [-14, -2, 4.0, 34, -2, 1.1], to: [-30, -8, 3.5, 36, -4, 1.2], over: 1.1, pace: 1 },
}
const SEES: Record<string, string> = { rHigh: 'head', rMid: 'waist', rLow: 'chest' }
const SLANT: Record<string, number> = { rHigh: 1.15, rMid: 0.5, rLow: -1.1 }

export class Lesson {
  private readonly w: CinemaWorld
  private readonly hands: Hands
  private m: Match | null = null
  private still = 0
  private hold = 0
  private depth = 0
  private split = 0
  private reach = 0
  private reachTo = 0
  private shine = 0
  private seed = 1
  private rays = 0
  private at: Vec3 = [0, 1, 0]
  private slash = 0
  private slant = 0
  private slashAt: Vec3 = [0, 1, 0]
  private punch = 0
  private white = 0
  private graded = false
  private seen = -1
  private bone = 'chest'
  private xray = 0
  private wait = 0
  private slow = 1
  private slowLeft = 0
  private slowBack = 0.3
  private wet = false
  private side = -1
  private beat: Beat | null = null
  private move = ''
  private t = 0
  private face = 1
  private mid = 0
  private take: CameraTake | null = null
  private hard = false
  private after = -1
  private swung = -9
  private orbit = -1
  private watcher = 0
  private wide = 1
  private answered = -1
  private clock = 0
  private bars = 0
  private fuse = 0
  pace = 1
  constructor(world: CinemaWorld, events: Events, hands: Hands) {
    this.w = world
    this.hands = hands
    events.on('parry', (e) => this.caught(e))
    events.on('hit', (e) => this.struck(e))
  }
  private is(i: number): boolean {
    const h = this.w.cast[i]
    return !!h && h.mocap === true && 'id' in h && h.id === 'grok'
  }
  private bend(k: number, hold: number, back: number): void {
    this.slow = k
    this.slowLeft = hold
    this.slowBack = back
  }
  private crack(x: number, y: number, k: number, reach: number, shine: number): void {
    this.at = [x, y, 0]
    this.split = k
    this.reach = reach * 0.25
    this.reachTo = reach
    this.shine = shine
    this.seed = (this.seed * 7.13 + 3.7) % 50
  }
  private slice(x: number, y: number, move: string, dir: number, k: number): void {
    const a = SLANT[move] ?? 0.6
    this.slant = dir > 0 ? a : Math.PI - a
    this.slashAt = [x, y, 0]
    this.slash = k
  }
  private look(side: number, bone: string, time: number, breaks: number, wait = 0): void {
    const h = this.w.cast[side]
    if (!h || h.tape || !h.mocap || !h.body.inside?.geometry || h.body.inside.building) return
    if (breaks) h.body.crack(bone === 'waist' ? 'chest' : bone, breaks)
    this.seen = side
    this.bone = bone
    this.xray = time
    this.wait = wait
  }
  private caught(e: EventMap['parry']): void {
    if (!e.read || !this.is(e.side)) return
    const known = e.read === 'known',
      dir = this.w.cast[e.side].face || 1,
      d = this.w.director
    this.depth = known ? 1 : 0.85
    this.hold = 1.1
    this.crack(e.x, e.y, known ? 1 : 0.9, known ? 1.2 : 0.95, known ? 0.8 : 0.85)
    this.reach = this.reachTo * 0.5
    this.punch = known ? 0.5 : 0.65
    this.white = 0
    this.rays = known ? 0.4 : 0.25
    if (e.move !== 'shot') {
      this.wet = true
      this.w.fx.rain?.(1, { amount: known ? 0.45 : 0.3 })
    }
    if (this.side < 0 && e.move !== 'shot' && (known || this.clock - this.swung > 3) && this.free()) {
      this.swung = this.clock
      this.orbit = 0
      this.watcher = e.side
      this.face = dir
      this.after = -1
      this.wide = known ? 1 : 0.75
      this.mid = this.m ? (this.m.f[0].x + this.m.f[1].x) / 2 : e.x
      this.turn(ORBITS[this.m?.f[e.side].move ?? ''] ?? ORBITS.rSlip, 'orbit')
      this.hard = false
      this.take = d.film((real) => this.view(real), 0.22)
      return
    }
    d.lean({ x: e.x, y: e.y, power: 1.4, time: 0.7, dir })
  }
  private free(): boolean {
    const d = this.w.director
    return d.calm >= 0.5 && !d.shot && !d.down && !d.base && d.cam.aspect > 1
  }
  private struck(e: HitEvent): void {
    if (e.scene || e.armor || e.move === 'shot' || !this.is(e.by)) return
    const f = this.m?.f[e.by],
      d = f?.def,
      move = e.move ?? '',
      dir = e.dir || 1,
      cam = this.w.director
    if (SEES[move]) {
      const known = !!f?.id?.includes('!')
      this.hold = 0.25
      if (this.orbit >= 0) this.answered = 0
      this.crack(e.x, e.y, known ? 0.9 : 0.6, known ? 1.4 : 1.0, 0.9)
      this.slice(e.x, e.y, move, dir, known ? 1 : 0.6)
      this.punch = 1
      this.white = known ? 0.08 : 0.04
      this.rays = 0.5
      this.dry()
      if (known) {
        this.hands.ink(0.07)
        this.look(e.side, SEES[move], 0.6, 0.6, 0.1)
      }
      this.bend(known ? 0.22 : 0.3, known ? 0.3 : 0.2, 0.3)
      cam.blow(dir, known ? 1.3 : 0.9)
      if (e.slam) cam.quake(0.8)
      return
    }
    if (d?.super) {
      if (move === 'T') this.begin(e.by, dir)
      if (this.side !== e.by) return
      this.punch = 0.6
      this.rays = 0.3
      this.at = [e.x, e.y, 0]
      cam.blow(dir, 0.8)
      const bone = BEATS[move]?.bone
      if (bone) {
        this.look(e.side, bone, 0.45, 0)
        this.bend(0.3, 0.2, 0.15)
      } else if (move !== 'T6') this.bend(0.45, 0.1, 0.12)
      if (move === 'T6') {
        this.hands.ink(0.08)
        this.look(e.side, 'chest', 0.3, 1, 0.1)
        this.turn(AFTER, 'after')
        this.after = 0
        this.fuse = 0.35
        this.bend(0.08, 0.2, 0.1)
      } else if (move === 'T') {
        this.crack(e.x, e.y, 0.85, 1.0, 1.1)
        this.punch = 0.9
        this.rays = 0.45
      } else if (move === 'T4') this.crack(e.x, e.y, 0.6, 0.8, 0.8)
      return
    }
    if (d?.special) {
      this.punch = Math.max(this.punch, e.hot ? 0.6 : 0.35)
      this.rays = Math.max(this.rays, e.hot ? 0.4 : 0.2)
      this.at = [e.x, e.y, 0]
      if (e.hot) this.crack(e.x, e.y, 0.5, 0.7, 0.6)
      if (e.hot) this.bend(0.4, 0.1, 0.2)
    }
  }
  private burst(): void {
    const [x, y] = this.at,
      cam = this.w.director
    this.crack(x, y, 1.1, 2.0, 0.95)
    this.punch = 1
    this.white = 0.05
    this.rays = 0.5
    this.dry()
    this.bend(0.25, 0.45, 0.5)
    cam.blow(this.face, 1.6)
    cam.quake(1)
  }
  private dry(): void {
    if (!this.wet) return
    this.wet = false
    this.w.fx.rain?.(false)
  }
  private begin(side: number, dir: number): void {
    const d = this.w.director
    if (this.orbit >= 0) this.end(0)
    this.side = side
    this.wide = 1
    this.face = dir
    this.after = -1
    this.depth = 1
    this.hold = 0.5
    this.wet = true
    this.w.fx.rain?.(0.85, { amount: 0.35 })
    const m = this.m
    this.mid = m ? (m.f[0].x + m.f[1].x) / 2 : 0
    this.turn(BEATS.T, 'T')
    if (this.free()) this.take = d.film((real) => this.view(real), 0.12)
  }
  private turn(beat: Beat, move: string): void {
    this.beat = beat
    this.move = move
    this.t = 0
    this.hard = move !== 'T'
  }
  private view(real: number): CameraShot {
    const b = this.beat ?? AFTER,
      m = this.m,
      u = clamp(this.t / b.over),
      k = this.orbit >= 0 ? smooth(0, 1, u) : 1 - (1 - u) ** 2.2,
      v = (i: number) => lerp(b.from[i], b.to[i], k)
    if (m) {
      const want = (m.f[0].x + m.f[1].x) / 2
      this.mid = this.hard ? want : damp(this.mid, want, 6, real)
    }
    const lift = m && this.orbit >= 0 ? Math.max(m.f[0].y, m.f[1].y) : 0,
      yaw = v(0) * this.face * this.wide * RAD,
      pitch = v(1) * RAD,
      far = v(2) + (1 - this.wide) * 1.2 + lift * 0.8,
      at: Vec3 = [this.mid + this.face * (this.side >= 0 && this.move !== 'T' ? 0.35 : 0.1), v(5) + lift * 0.4, 0],
      eye: Vec3 = [
        clamp(at[0] + Math.sin(yaw) * Math.cos(pitch) * far, -EDGE - 0.6, EDGE + 0.6),
        Math.max(0.2, at[1] + Math.sin(pitch) * far),
        Math.cos(yaw) * Math.cos(pitch) * far,
      ],
      shot = { eye, at, fov: v(3), roll: v(4) * this.face }
    if (this.hard) this.hands.blur()
    this.hands.lens(real, { ...shot, open: 6, hard: this.hard })
    this.hard = false
    const x = eye[0] - at[0],
      z = eye[2] - at[2],
      a = -0.85 * this.face,
      c = Math.cos(a),
      q = Math.sin(a)
    this.w.fx.lamp?.(
      [at[0] + (x * c - z * q) * 0.85, at[1] + 0.35 * far + 0.2, at[2] + (x * q + z * c) * 0.85],
      [1, 0.94, 0.86],
      (this.orbit >= 0 ? 0.4 : 0.7) * far * far,
      far * 2.6,
    )
    return shot
  }
  private end(blend = 0.5): void {
    if (this.take && this.w.director.shot === this.take) this.w.director.stop(blend)
    this.take = null
    this.fuse = 0
    this.side = -1
    this.orbit = -1
    this.answered = -1
    this.beat = null
    this.after = -1
    this.hold = 0
    this.dry()
  }
  get filming(): boolean {
    return !!this.take && this.w.director.shot === this.take
  }
  update(real: number, m: Match | null, busy: boolean): void {
    this.m = m
    this.clock += real
    if (!m) return
    if (busy) {
      if (this.side >= 0 || this.still > 0 || this.split > 0 || this.graded || this.seen >= 0) this.clear(true)
      return
    }
    if (this.orbit >= 0) {
      const f = m.f[this.watcher]
      this.t += real
      this.orbit += real
      if (this.answered >= 0) this.answered += real
      const going = f.state === 'attack' && /^r/.test(f.move ?? '')
      if (this.answered > 0.5 || this.orbit > 2 || (!going && this.answered < 0) || !this.filming) {
        const hold = this.hold,
          wet = this.wet
        this.wet = false
        this.end(0.55)
        this.hold = hold
        this.wet = wet
      }
    }
    if (this.side >= 0) {
      const f = m.f[this.side],
        move = f.state === 'attack' && f.def?.super ? (f.move ?? '') : ''
      this.t += real
      if (this.after >= 0) {
        this.after += real
        if (this.fuse > 0) {
          this.fuse -= real
          if (this.fuse <= 0) this.burst()
        }
        this.hold = this.after < 0.8 ? 0.3 : 0
        if (this.after > 1.25) this.end(0.6)
      } else if (!move) this.end(0.4)
      else {
        this.hold = 0.4
        if (move !== this.move && BEATS[move]) this.turn(BEATS[move], move)
      }
    }
    let want = 0
    for (let i = 0; i < 2; i++) {
      const f = m.f[i]
      if (f.state === 'attack' && f.def?.reads && f.f <= f.def.reads[1] && this.is(i)) want = 0.3
    }
    if (this.hold > 0) {
      this.hold -= real
      want = this.depth
      if (this.hold <= 0) this.dry()
    }
    this.still = damp(this.still, want, want > this.still ? 22 : 5, real)
    if (this.still < 0.004 && !want) this.still = 0
    this.reach = damp(this.reach, this.reachTo, 26, real)
    this.split = damp(this.split, 0, this.hold > 0.3 && this.side < 0 ? 0.8 : 4.5, real)
    if (this.split < 0.01) this.split = 0
    this.shine = damp(this.shine, 0.25, 5, real)
    this.punch = damp(this.punch, 0, 9, real)
    this.white = damp(this.white, 0, 16, real)
    this.rays = damp(this.rays, 0, 7, real)

    let pace = 1
    if (this.slowLeft > 0) {
      if (!(m.stop > 0)) this.slowLeft -= real
      pace = this.slow
    } else if (this.slow < 1) {
      this.slow = Math.min(1, this.slow + real / this.slowBack)
      pace = this.slow
    }
    if (this.side >= 0 && this.beat && this.after < 0) pace = Math.min(pace, this.beat.pace)
    this.pace = pace

    if (this.seen >= 0 && this.wait > 0) this.wait -= real
    else if (this.seen >= 0) {
      this.xray -= real
      const h = this.w.cast[this.seen]
      if (h && !h.tape) h.body.xray?.(smooth(0, 0.18, this.xray), this.bone)
      if (this.xray <= 0) this.seen = -1
    }
    if (this.slash > 0) {
      this.slash = Math.max(0, this.slash - real * 3.2)
      const k = this.slash * this.slash
      this.hands.cut(k > 0.01 ? { slide: 0.02 * k, gap: 0.0022 * k, light: 0.5 * k } : 0, this.slashAt, this.slant)
      if (k <= 0.01) this.slash = 0
    }
    const u = this.w.post?.u
    const wideOn = this.side >= 0 && this.filming && this.after < 0.9
    this.bars = damp(this.bars, wideOn ? 1 : 0, wideOn ? 10 : 6, real)
    if (this.bars < 0.01 && !wideOn) this.bars = 0
    if (u?.uBars) u.uBars.value = this.bars
    if (u?.uStill) {
      u.uStill.value.set(this.still, 0.3, this.rays < 0.01 ? 0 : this.rays, this.clock * 3)
      u.uSplit.value.set(this.split, this.reach, this.shine, this.seed)
      if (this.split > 0 || this.rays > 0.01) u.uSplitAt.value.set(...this.w.director.toScreen(...this.at))
    }
    const on = this.still > 0.01 || this.punch > 0.02 || this.white > 0.01
    if (on) {
      if (!this.graded) this.hands.keep()
      this.graded = true
      this.hands.mood('super', this.still * 0.6)
      const s = this.still
      this.hands.grade(
        {
          con: 1.05 + 0.07 * s,
          vig: 0.34 + 0.22 * s,
          glow: 0.55 + 0.08 * s,
          zoom: 0.18 * this.punch,
          fringe: 0.4 * this.punch + 0.1 * s,
          flash: this.white,
        },
        1,
      )
      if (u?.uAt && this.slash <= 0) u.uAt.value.set(...this.w.director.toScreen(...this.at))
    } else if (this.graded) {
      this.graded = false
      this.hands.mood('fight', 1)
      this.hands.free()
    }
  }
  clear(busy = false): void {
    if (this.side >= 0 || this.orbit >= 0) this.end(0)
    this.dry()
    if (this.seen >= 0) {
      const h = this.w.cast[this.seen]
      if (h && !h.tape) h.body.xray?.(0)
    }
    if (this.slash > 0) this.hands.cut(0)
    this.seen = -1
    this.still = this.hold = this.split = this.slash = this.punch = this.white = this.rays = 0
    this.slow = this.pace = 1
    this.slowLeft = 0
    const u = this.w.post?.u
    this.bars = 0
    if (u?.uBars) u.uBars.value = 0
    u?.uStill?.value.set(0, 0, 0, 0)
    u?.uSplit?.value.set(0, 0, 0, 0)
    if (this.graded && !busy) {
      this.hands.mood('fight', 1)
      this.hands.free()
    }
    this.graded = false
  }
}
