import type { EventMap, EventName, Sender } from '../events.ts'
import type {
  Box,
  Coals,
  Drop,
  Facing,
  FighterId,
  FighterState,
  Finisher,
  Force,
  Hit,
  Impact,
  Kit,
  Kits,
  Level,
  LiveDrop,
  LiveShot,
  MatchOptions,
  Move,
  MoveId,
  Phase,
  RunningScene,
  ScenePlans,
  Statue,
  Stroke,
} from './types.ts'
import { FIGHTERS, STYLE, CINEMA, FINISHERS } from './moves.ts'

export const REVISION = 8

export const DT = 1 / 60,
  EDGE = 4.55,
  FAR = 5.1,
  BARS = 3
export const IN = { L: 1, R: 2, U: 4, D: 8, A: 16, B: 32, C: 64, S: 128, T: 256, G: 512, X: 1024, Y: 2048 }
type ButtonKey = 'A' | 'B' | 'C' | 'S' | 'T' | 'G'
type Press = [key: ButtonKey, at: number, held: number]
type Thrown = Pick<LiveShot, 'dir'> & Partial<Pick<LiveShot, 'hot' | 'source' | 'signature' | 'ball'>>
interface Fallen {
  f: Fighter
  o: Fighter
  x: number
  y: number
  dir: number
}
const BUTTONS: [key: ButtonKey, bit: number][] = [
    ['T', IN.T],
    ['G', IN.G],
    ['S', IN.S],
    ['C', IN.C],
    ['B', IN.B],
    ['A', IN.A],
  ],
  SIDES = [
    [IN.L, -1],
    [IN.R, 1],
  ]
const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x),
  sign = (x: number) => (x < 0 ? -1 : 1)
const COST: Record<Force, number> = { light: 1.2, solid: 1.6, lash: 0.4, heavy: 1.8, crush: 2.2 },
  SCALE = [1, 0.95, 0.87, 0.78, 0.69, 0.61, 0.53, 0.46, 0.4, 0.35, 0.31, 0.28]
const scale = (n: number) => {
  const i = Math.min(SCALE.length - 1, Math.floor(n)),
    j = Math.min(SCALE.length - 1, i + 1)
  return SCALE[i] + (SCALE[j] - SCALE[i]) * (n - Math.floor(n))
}
function typed(trail: Fighter['trail'], keys: string[], now: number, guided: boolean) {
  if (guided) {
    const start = trail.length - keys.length
    return start >= 0 && keys.every((key, i) => trail[start + i][0] === key)
  }
  let i = keys.length - 1
  for (let j = trail.length - 1; j >= 0 && i >= 0; j--) {
    if (now - trail[j][1] > 50) break
    if (trail[j][0] === keys[i]) i--
    else if (j === trail.length - 1) break
  }
  return i < 0
}
export const BUFFER = 10
const TAP = 14,
  JUST = 6,
  SAFE = 6
export const CHOOSE = 330
export const NEAR = 0.12
const DEEP = 0.03
const LIES = 0.95
export const RISE = 32
const EASY = 0.65
export const STATUE = { wide: 0.34, tall: 1.76, over: 0.55, room: 0.84, slide: 0.09 }
const lag = (f: Fighter, o: Fighter, h: Impact) => Math.max(0, Math.abs(o.x - f.x) - h.haul!),
  DRAG = (60 * 0.14) / 0.86,
  HALF = (60 * 0.16) / 0.84 / 2
export const CRANE = { high: 2.3, tall: 0.9 }
export const reaches = (fall: number, tall: number) => fall * Math.sqrt(Math.max(0, 1 - tall / CRANE.high))
export const footing = (f: Fighter) => Math.min(0.3, f.d.wide + 0.06)
const LOST = new Set<FighterState>(['hit', 'float', 'wall', 'down', 'held'])
const JUGGLE = 8

export const comesOut = (f: Fighter, o: Fighter) => {
  const x = o.x - o.face * f.def!.behind!
  return Math.abs(x) > EDGE ? o.x + o.face * f.def!.behind! : x
}
export const away = (f: Fighter) => {
  const g = f.state === 'attack' && f.def?.gone
  return !!g && f.f >= g[0] && f.f < g[1]
}

export class Fighter {
  declare who: FighterId
  declare kit: FighterId
  declare side: number
  declare d: Kit
  declare wins: number
  declare meter: number
  declare count: number
  declare home: number
  declare turned: boolean
  declare x: number
  declare y: number
  declare vx: number
  declare vy: number
  declare vy0: number
  declare top: number
  declare prevX: number
  declare prevY: number
  declare face: Facing
  declare state: FighterState
  declare f: number
  declare pf: number
  declare seen: number
  declare move: string | null
  declare id: MoveId | null
  declare hp: number
  declare max: number
  declare ghost: number
  declare stun: number
  declare stunAll: number
  declare dealt: number
  declare worn: number
  declare comboDamage: number
  declare easy: boolean
  declare juggle: number
  declare hitDone: number
  declare landed: 'hit' | 'block' | false
  declare used: Record<string, number>
  declare carry: number
  declare stall: number
  declare lag: number
  declare links: number
  declare kept: boolean
  declare stroke: Stroke | null
  declare stone: boolean
  declare stoned: boolean
  declare buf: Press[]
  declare trail: [key: string, at: number][]
  declare input: number
  declare press: string | null
  declare taps: [left: number, right: number]
  declare tap: number
  declare tapT: number
  declare backAt: number
  declare backTap: number
  declare armorLeft: number
  declare invincible: number
  declare safe: number
  declare wallable: boolean
  declare walled: boolean
  declare launched: number
  declare bounced: boolean
  declare bounceV: number
  declare kicked: boolean
  declare hitDir: number
  declare level: Level
  declare heavy: number
  declare crouched: boolean
  declare kick: boolean
  declare spun: boolean
  declare off: boolean
  declare hard: boolean
  declare dead: boolean
  declare beaten: boolean
  declare jumpX: number
  declare walkDir: number
  declare speed: number
  constructor(id: FighterId, side: number, table: Kits = FIGHTERS) {
    this.who = STYLE[id] ?? id
    this.kit = table[id] ? id : this.who
    this.side = side
    this.d = table[this.kit]
    this.wins = 0
    this.meter = 0
    this.count = 0
    this.reset()
  }
  reset() {
    const s = this.side ? 1 : -1
    Object.assign(this, {
      x: s * 1.25,
      y: 0,
      vx: 0,
      vy: 0,
      vy0: 0,
      top: 0,
      prevX: s * 1.25,
      prevY: 0,
      face: -s,
      state: 'idle',
      f: 0,
      pf: 0,
      seen: -1,
      move: null,
      id: null,
      hp: this.d.hp,
      max: this.d.hp,
      ghost: this.d.hp,
      stun: 0,
      stunAll: 0,
      dealt: 0,
      worn: 0,
      comboDamage: 0,
      easy: false,
      juggle: 0,
      hitDone: 0,
      landed: false,
      used: {},
      carry: 0,
      stall: 0,
      lag: 0,
      links: 0,
      kept: false,
      stroke: null,
      stone: false,
      stoned: false,
      buf: [],
      trail: [],
      input: 0,
      press: null,
      taps: [-99, -99],
      tap: 0,
      tapT: -99,
      backAt: -99,
      backTap: -99,
      armorLeft: 0,
      invincible: 0,
      safe: 0,
      wallable: false,
      walled: false,
      launched: 0,
      bounced: false,
      bounceV: 0,
      kicked: false,
      hitDir: 1,
      level: 'mid',
      heavy: 0,
      crouched: false,
      kick: false,
      spun: false,
      off: false,
      hard: false,
      dead: false,
      beaten: false,
      jumpX: 0,
      walkDir: 0,
      speed: 0,
    })
  }
  get air() {
    return this.y > 0 || this.state === 'jump' || this.state === 'float'
  }
  get free() {
    return this.state === 'idle' || this.state === 'walk' || this.state === 'crouch'
  }
  get def(): Move | null {
    const d = this.id ? this.d.moves[this.id] : null
    return this.links === 4 && d?.charged ? d.charged : d
  }
  go(state: FighterState, extra?: Partial<Fighter>) {
    this.state = state
    this.f = 0
    this.pf = 0
    this.count++
    this.off = false
    this.move = null
    this.id = null
    this.links = 0
    this.stall = 0
    this.stone = false
    if (extra) Object.assign(this, extra)
    return this
  }
}

export class Match {
  declare guidedFinish: boolean
  declare f: [Fighter, Fighter]
  declare fighters: Kits
  declare meets: boolean
  declare near: { by: number; gap: number } | null
  declare ev: Sender
  declare need: number
  declare limit: number
  declare training: boolean
  declare heals: boolean
  declare full: boolean
  declare hpScale: [number, number]
  declare finishers: boolean
  declare scenes: ScenePlans
  declare hasMage: boolean
  declare round: number
  declare tick: number
  declare beat: number
  declare time: number
  declare shots: LiveShot[]
  declare drops: LiveDrop[]
  declare statues: [Statue | null, Statue | null]
  declare coals: [Coals | null, Coals | null]
  declare fallen: Fallen[]
  declare cinema: RunningScene | null
  declare stop: number
  declare phase: Phase
  declare p: number
  declare next: number
  declare winner: number
  declare match: boolean
  declare done: boolean
  declare sudden: boolean
  declare late: boolean
  declare finisher: string | null
  constructor(
    a: FighterId,
    b: FighterId,
    events: Sender,
    {
      rounds = 2,
      time = 99,
      training = false,
      hp = [1, 1],
      finishers = true,
      guidedFinish = false,
      scenes = CINEMA,
      fighters = FIGHTERS,
      meets = false,
    }: MatchOptions = {},
  ) {
    this.guidedFinish = guidedFinish === true
    this.f = [new Fighter(a, 0, fighters), new Fighter(b, 1, fighters)]
    this.fighters = fighters
    this.meets = meets
    this.near = null
    this.ev = events
    this.need = rounds
    this.limit = time
    this.training = this.heals = training
    this.full = false
    this.hpScale = hp
    this.finishers = finishers
    this.scenes = scenes
    this.hasMage = this.f.some((f) => f.kit === 'ranger')
    this.round = 0
    this.tick = 0
    this.beat = 0
    this.shots = []
    this.drops = []
    this.statues = [null, null]
    this.coals = [null, null]
    this.fallen = []
    this.cinema = null
    this.stop = 0
    this.phase = 'off'
    this.p = 0
    this.next = 1
    this.winner = -1
    this.match = false
    this.done = false
    this.finisher = null
  }
  send<K extends EventName>(name: K, data: EventMap[K]) {
    this.ev.send(name, data)
  }
  start(n = 1, stay = false) {
    Object.assign(this, {
      round: n,
      stop: 0,
      near: null,
      shots: [],
      drops: [],
      statues: [null, null],
      coals: [null, null],
      fallen: [],
      cinema: null,
      phase: 'ready',
      p: 0,
      time: this.limit * 60,
      sudden: false,
      late: false,
      winner: -1,
      match: false,
      done: false,
      finisher: null,
    })
    this.f.forEach((f, i) => {
      const { x, face, count } = f
      f.reset()
      if (stay) Object.assign(f, { x, prevX: x, face, count })
      f.max = f.hp = f.ghost = Math.round(f.d.hp * this.hpScale[i])
    })
    this.send('round', { n, final: this.need > 1 && this.f.every((f) => f.wins === this.need - 1) })
  }
  again() {
    const [p, q] = this.f,
      mid = clamp((p.x + q.x) * 0.2, -1.6, 1.6),
      s = p.x <= q.x ? 1.25 : -1.25
    p.home = mid - s
    q.home = mid + s
    for (const f of this.f) {
      f.dead = f.beaten = false
      f.buf.length = f.trail.length = 0
    }
    this.phase = 'between'
    this.p = 0
    this.shots = []
    this.sweep()
  }
  closing() {
    let ready = this.p > 40
    for (const f of this.f) {
      f.hp = f.ghost = Math.min(f.max, f.hp + Math.ceil(f.max / 80))
      if (f.state !== 'idle' || f.hp < f.max || Math.abs(f.home - f.x) > 0.2) ready = false
    }
    if (ready || this.p > 480) this.start(this.round + 1, true)
  }
  homeward(f: Fighter) {
    if (this.phase !== 'between') return 0
    const d = f.home - f.x,
      v = f.state === 'walk' ? f.speed : 0
    return Math.abs(d) < 0.05 + (v * v) / ((120 * f.d.walk) / f.d.start) ? 0 : sign(d) * f.face
  }
  fight() {
    this.phase = 'fight'
    this.p = 0
    for (const f of this.f) if (!f.free) f.go('idle')
    this.send('fight', {})
  }

  step(a: number, b: number): void {
    const [p, q] = this.f
    this.tick++
    this.p++
    for (const f of this.f) {
      f.pf = f.f
      f.prevX = f.x
      f.prevY = f.y
    }
    for (const s of this.shots) s.prevX = s.x
    if (this.stop <= 0) this.beat++
    this.read(p, a)
    this.read(q, b)
    if (this.stop > 0) {
      this.stop--
      this.meet()
      return
    }
    if (this.cinema) return this.scene()
    if (this.phase === 'fight' && !this.training) this.clock()
    if (this.phase === 'ending' && this.match && !this.done) this.wake()
    if (this.phase === 'daze') this.choose()
    if (this.phase === 'between') this.closing()
    this.act(p, q)
    this.act(q, p)
    if (this.phase === 'fight') this.hands(p, q)
    this.move(p)
    this.move(q)
    this.push(p, q)
    this.stones()
    if (this.phase !== 'finisher') {
      this.flyShots()
      this.tumble()
      this.smoulder()
    }
    if (this.phase === 'fight' || this.phase === 'daze') this.strike(p, q)
    this.settle()
    for (const f of this.f) {
      if (
        this.stop > 0 &&
        this.phase === 'fight' &&
        f.state === 'attack' &&
        f.def!.hits.length > 1 &&
        f.hitDone < f.def!.hits.length
      ) {
        this.send('swingPause', { side: f.side, frame: f.f, next: f.hitDone, wait: this.stop + f.stall })
      }
      f.f += f.stall > 0 ? 0 : this.pace(f)
      if (f.invincible > 0) f.invincible--
      if (f.safe > 0) f.safe--
      if (f.ghost > f.hp && f.state !== 'hit' && f.state !== 'float') f.ghost = Math.max(f.hp, f.ghost - 7)
    }
    this.burn()
    if (this.training)
      for (const f of this.f) {
        if (this.heals && f.free && f.f > 50 && f.hp < f.max) {
          f.hp = f.ghost = f.max
          this.send('heal', { side: f.side })
        }
        if (this.full && f.free) f.meter = BARS
      }
  }
  pace(f: Fighter) {
    const d = f.def
    if (d?.pace) for (const [a, b, v] of d.pace) if (f.f >= a && f.f <= b) return v
    return 1
  }

  read(f: Fighter, input: number) {
    if ((input & 3) === 3) input &= ~3
    if ((input & 12) === 12) input &= ~IN.D
    const press = input & ~f.input,
      now = this.beat
    f.input = input
    const ordered = f.kit === 'ranger' && !f.air && this.phase === 'fight'
    if (ordered) this.readString(f, press)
    if (press) {
      for (const [bit, dir] of SIDES)
        if (press & bit) {
          const k = dir > 0 ? 1 : 0
          if (now - f.taps[k] < TAP) {
            f.tap = dir
            f.tapT = now
          }
          f.taps[k] = now
          if (dir !== f.face) {
            if (now - f.backTap > 18) f.backAt = now
            f.backTap = now
          }
          f.trail.push([dir === f.face ? 'fwd' : 'back', now])
        }
      if (press & IN.U) f.trail.push(['up', now])
      if (press & IN.D) f.trail.push(['down', now])
      if (ordered) {
        for (const [name, bit] of BUTTONS) if (press & bit) f.trail.push([name, now])
      } else if ((press & IN.A && input & IN.B) || (press & IN.B && input & IN.A)) f.buf.push(['G', now, input])
      else
        for (const [n, bit] of BUTTONS)
          if (press & bit) {
            f.buf.push([n, now, input])
            f.trail.push([n, now])
            break
          }
      if (f.trail.length > 8) f.trail.splice(0, f.trail.length - 8)
    }
    if (!ordered) while (f.buf.length && now - f.buf[0][1] > BUFFER) f.buf.shift()
  }
  readString(f: Fighter, press: number) {
    const ready = f.free || f.state === 'dash' || (f.state === 'attack' && !f.stall)
    const queue = f.buf
    if (!ready && f.state !== 'guard' && f.state !== 'land') queue.length = 0
    while (queue.length && this.beat - queue[0][1] > (ready ? 36 : BUFFER)) queue.shift()
    for (const n of ['A', 'B', 'C', 'S', 'T', 'G'] as ButtonKey[])
      if (press & IN[n]) {
        if (n === 'G' || !ready) queue.length = 0
        const tail = queue.at(-1)
        if (tail?.[0] === n && !((tail[2] ^ f.input) & (IN.L | IN.R | IN.D))) continue
        const end = n === 'S' && (f.id || '') + queue.map(([k]) => k).join('') === 'ABC'
        if (queue.length < (f.state === 'attack' ? 2 : 3) || end) queue.push([n, this.beat, f.input])
      }
  }
  holds(f: Fighter, d: string) {
    return !!(
      f.input &
      (d === 'fwd' ? (f.face > 0 ? IN.R : IN.L) : d === 'back' ? (f.face > 0 ? IN.L : IN.R) : IN[d as keyof typeof IN])
    )
  }
  named(f: Fighter, n: string, held: number) {
    const fwd = held & (f.face > 0 ? IN.R : IN.L),
      down = held & IN.D,
      back = !fwd && held & (IN.L | IN.R),
      hot = f.meter >= 1 ? '+' : ''
    if (f.air) return n === 'T' ? 'jS' + hot : 'j' + n
    if (n === 'T')
      return f.meter >= BARS && !down ? 'T' : (down ? 'dS' : fwd ? 'fS' : back && f.d.moves['bS+'] ? 'bS' : 'S') + hot
    if (n === 'G') return fwd && f.d.moves.fG ? 'fG' : 'G'
    if (n === 'S') return down ? 'dS' : fwd ? 'fS' : f.d.moves.bS && back ? 'bS' : 'S'
    return down ? 'd' + n : fwd && f.state !== 'attack' && f.d.moves['f' + n] ? 'f' + n : n
  }
  wish(f: Fighter, ok: (d: Move, id: MoveId, key: string) => unknown): MoveId | null {
    const ordered = f.kit === 'ranger' && !f.air && this.phase === 'fight'
    if (!f.buf.length) return null
    for (let i = ordered ? 0 : f.buf.length - 1; i >= 0; i--) {
      const [n, , held] = f.buf[i]
      let id = this.named(f, n, held)
      if (ordered && id === 'A' && f.id === 'A' && f.f <= 16) id = 'AA'
      let d: Move
      while ((d = f.d.moves[id])?.one && this.flies(f, d)) id = d.one
      if (d && ok(d, id, n)) {
        if (ordered) f.buf.shift()
        else f.buf.length = 0
        f.press = n
        f.easy = false
        return id
      }
    }
    return null
  }
  flies(f: Fighter, d: Move) {
    return this.shots.some((s) => s.side === f.side && !s.gone && (!d.each || !!s.ball === !!d.shots[0].ball))
  }
  begin(f: Fighter, id: MoveId) {
    const prev = f.def,
      at = f.f
    let links = 0
    if (f.kit === 'ranger') {
      const route = ['A', 'B', 'C', 'bS']
      if (id === 'A') links = 1
      else if (f.landed === 'hit' && f.dealt && f.id === route[f.links - 1] && id === route[f.links])
        links = f.links + 1
      if (id === 'C' && f.id === 'B' && f.buf[0]?.[0] === 'S') f.buf[0][1] = this.beat
    }
    f.go('attack', { id, links, kept: !!(f.input & IN.S) })
    const d = f.def!
    f.move = d.clip
    f.seen = -1
    f.hitDone = 0
    f.landed = f.turned = false
    f.armorLeft = d.armor?.[2] ?? 0
    if (d.hand) {
      const hand = d.hand,
        linked = !!prev?.hand
      const open = linked ? (prev!.hits[0]?.from ?? 14) + (hand === prev!.hand ? 5 : 3) : 0
      const entry =
        linked && ((prev!.hand === -1 && hand === 3) || (prev!.hand === 1 && hand === -1))
          ? clamp((prev!.total - at) / (prev!.total - open), 0, 1)
          : 0
      const foe = this.f[1 - f.side]
      const span = d.step ? clamp(f.face * (foe.x - f.x) - this.apart(f, d.hits[0], foe), 0, d.step) : 0
      f.stroke = {
        hand,
        span,
        origin: f.face * f.x,
        total: d.total,
        serial: f.count,
        entry,
        linked,
        at,
        compact: id === 'AA',
        impact: d.hits[0]?.from ?? 14,
      }
    }
    if (d.cost) f.meter = Math.max(0, f.meter - d.cost)
    if (d.super) this.send('super', { who: f.who, kit: f.kit, side: f.side, x: f.x, name: d.name })
    if (d.air) f.used[d.clip] = 1
    this.send('swing', {
      who: f.who,
      kit: f.kit,
      side: f.side,
      move: d.clip,
      id: d.id,
      x: f.x,
      y: f.y + 1,
      level: d.hits[0]?.kind,
      special: !!d.special,
      hot: d.hot,
    })
  }
  ground(f: Fighter) {
    const all = this.phase === 'fight'
    return this.wish(f, (d) => !d.air && (all || !(d.super || d.grab)))
  }

  act(f: Fighter, o: Fighter) {
    const live = this.phase === 'fight' || (this.phase === 'daze' && f.side === this.winner)
    switch (f.state) {
      case 'idle':
      case 'walk':
      case 'crouch': {
        if (sign(o.x - f.x) !== f.face && Math.abs(o.x - f.x) > 0.05 && !away(o)) f.face = sign(o.x - f.x)
        f.vx = 0
        if (live) {
          const id = this.ground(f)
          if (id) {
            this.begin(f, id)
            break
          }
          if (f.tap && this.beat - f.tapT < 8) {
            const t = f.tap
            f.tap = 0
            f.go(t === f.face ? 'dash' : 'backdash')
            this.send('dash', { side: f.side, x: f.x, dir: t })
            break
          }
          if (f.input & IN.U) {
            f.go('squat')
            f.jumpX = this.holds(f, 'fwd') ? 1 : this.holds(f, 'back') ? -1 : 0
            break
          }
          if (f.input & IN.D) {
            if (f.state !== 'crouch') f.go('crouch')
            break
          }
        }
        const w = !live ? this.homeward(f) : this.holds(f, 'fwd') ? 1 : this.holds(f, 'back') ? -1 : 0,
          want = w > 0 ? f.d.walk : w < 0 ? -f.d.back : 0,
          now = f.state === 'walk' ? f.speed : 0,
          grip = (f.d.walk / f.d.start) * (want * now <= 0 && now ? 1.7 : 1)
        f.speed = now + clamp(want - now, -grip, grip)
        if (Math.abs(f.speed) > 0.02) {
          const dir = sign(f.speed)
          if (f.state !== 'walk' || f.walkDir !== dir) f.go('walk', { walkDir: dir })
          f.vx = f.face * f.speed
        } else if (f.state !== 'idle') f.go('idle')
        break
      }
      case 'dash': {
        const t = f.f / f.d.dashF
        f.vx = f.face * f.d.dash * (t < 0.15 ? 0.5 + t * 3.33 : t < 0.6 ? 1 : 1 - 0.88 * ((t - 0.6) / 0.4) ** 1.15)
        if (live && f.f > 5) {
          const id = this.ground(f)
          if (id) {
            const v = f.vx
            this.begin(f, id)
            f.carry = v * 0.55
            break
          }
          if (f.input & IN.U) {
            f.go('squat')
            f.jumpX = 1.25
            break
          }
          if (f.f > 10 && this.holds(f, 'back')) {
            f.go('idle')
            break
          }
        }
        if (f.f >= f.d.dashF) f.go('idle')
        break
      }
      case 'backdash': {
        const t = f.f / f.d.backF
        f.vx = -f.face * f.d.dash * 0.92 * Math.min(1, 0.55 + t * 4) * Math.max(0, 1 - t * 1.15)
        if (f.f < 9) f.invincible = 1
        if (f.f >= f.d.backF) f.go('idle')
        break
      }
      case 'squat':
        f.vx = 0
        if (f.f >= 4) {
          const wall = f.y > 0
          f.go('jump')
          f.vy = f.d.jump * (wall ? 0.9 : 1)
          f.vx = f.jumpX * f.d.drift * f.face
          f.y = Math.max(f.y, 0.01)
          f.top = f.y
          if (!wall) {
            f.used = {}
            f.kicked = false
          }
          this.send('jump', { side: f.side, x: f.x, wall })
        }
        break
      case 'jump': {
        const id = live && this.wish(f, (d) => d.air && !f.used[d.clip])
        if (id) {
          this.begin(f, id)
          break
        }
        const away = f.x > 0 ? -1 : 1
        if (
          live &&
          f.d.wallJump &&
          !f.kicked &&
          f.y > 0.45 &&
          Math.abs(f.x) >= EDGE - 0.02 &&
          this.beat - f.taps[away > 0 ? 1 : 0] < 8
        ) {
          f.go('squat', { f: 1, kicked: true, jumpX: away * f.face * 1.2 })
          f.vy = 0
        }
        break
      }
      case 'land':
        f.vx = 0
        if (f.f >= f.lag) {
          f.go('idle')
          f.lag = 0
        }
        break
      case 'attack':
        this.attack(f, o, live)
        break
      case 'guard':
        f.vx *= 0.84
        if (live && f.meter >= 1 && f.buf.some((b) => b[0] === 'T')) {
          f.buf.length = 0
          f.press = 'T'
          f.easy = false
          this.begin(f, 'dS+')
          break
        }
        if (--f.stun <= 0) {
          f.go(f.input & IN.D ? 'crouch' : 'idle')
          f.safe = SAFE
        }
        break
      case 'hit':
        f.vx *= 0.86
        if (--f.stun <= 0) {
          this.dropped(o)
          f.go(f.beaten ? 'daze' : 'idle')
          f.safe = SAFE
        }
        break
      case 'wall':
        f.vx = 0
        f.vy = 0
        if (f.f > 16) {
          f.go('float')
          f.vy = f.vy0 = 2.2
          f.top = f.y
          f.vx = -f.hitDir * 1.1
          f.off = true
        }
        break
      case 'down': {
        f.vx *= 0.8
        if (f.dead) break
        const base = f.kick ? 28 : 22,
          need = f.beaten ? 44 : f.input & (IN.U | IN.A | IN.B | IN.C | IN.S) ? 14 : f.input & IN.D ? base + 14 : base
        if (f.f >= need) {
          f.go('rise')
          f.invincible = RISE + 6
          this.dropped(o)
        }
        break
      }
      case 'rise':
        f.vx = 0
        f.invincible = 3
        if (f.f >= RISE) {
          f.go(f.beaten ? 'daze' : 'idle')
          f.safe = SAFE + 2
        }
        break
      case 'daze':
        f.vx = 0
        break
    }
  }
  dropped(attacker: Fighter) {
    if (attacker.dealt || attacker.comboDamage) this.send('combo', { side: attacker.side, hits: 0 })
    attacker.dealt = 0
    attacker.worn = 0
    attacker.comboDamage = 0
    const victim = this.f[1 - attacker.side]
    victim.juggle = victim.launched = 0
    victim.walled = victim.bounced = victim.stoned = false
    victim.bounceV = 0
  }

  grow(f: Fighter, at: number, id: MoveId) {
    if (f.seen < at && f.f >= at && !this.flies(f, f.d.moves[id])) {
      f.id = id
      this.send('grow', { kit: f.kit, side: f.side, id, x: f.x, y: f.y + 1 })
    }
  }
  attack(f: Fighter, o: Fighter, live: boolean) {
    if (f.kept && !(f.input & IN.S)) f.kept = false
    if (f.kept && f.def!.keep) this.grow(f, ...f.def!.keep)
    const d = f.def!,
      was = f.seen,
      t = f.f,
      first = d.hits[0],
      at = (x: number) => was < x && t >= x
    if (f.stall > 0) {
      f.stall--
      f.vx *= 0.86
      return
    }
    if (live && d.hand && f.buf.length) {
      const id = this.wish(f, (e, n) => {
        if (e.air || e.grab || e.super) return false
        if (d.hand === 5) return t >= 21 && e.hand && e.hand !== 5
        return this.follows(f, d, n, e)
      })
      if (id) {
        this.begin(f, id)
        return
      }
    }
    f.seen = t
    if (d.super && at(1)) {
      this.stop = 34
      this.send('slow', { why: 'super', side: f.side })
    }
    if (!d.air && !d.rise) f.vx = 0
    if (f.carry) {
      f.vx += f.carry
      f.carry *= 0.86
      if (Math.abs(f.carry) < 0.1) f.carry = 0
    }
    if (d.step && first && t >= 2 && t <= first.from) {
      f.vx += (f.face * d.step * 60) / (first.from - 1)
      if (d.hand) {
        const room = Math.max(0, f.face * (o.x - f.x) - this.apart(f, first, o))
        f.vx = f.face * Math.min(f.vx * f.face, room * 60)
      }
    }
    for (const [a, b, v] of d.drive || [])
      if (
        t >= a &&
        t <= b &&
        !(f.landed && !d.hits.at(-1)?.hold && f.hitDone >= d.hits.length) &&
        !(d.near && o.y < 1 && (o.x - f.x) * f.face > 0 && (o.x - f.x) * f.face < d.near)
      )
        f.vx = f.face * v
    if (d.rise && at(d.rise[0])) {
      f.vy = d.rise[1]
      f.vx = f.face * d.rise[2]
      f.y = Math.max(f.y, 0.01)
    }
    if (d.dive) {
      if (at(d.dive[0])) {
        f.vx = f.face * d.dive[1]
        f.vy = d.dive[2]
      } else if (t < d.dive[0]) {
        f.vx *= 0.8
        f.vy = Math.max(f.vy, 0) * 0.8
      }
    }
    for (const s of d.shots)
      if (at(s.at)) {
        const x = f.x + f.face * s.x,
          y = f.y + s.y
        this.shots.push({
          ...s,
          ...(s.look === 'lightning' && { source: d.clip }),
          side: f.side,
          who: f.who,
          hot: d.hot,
          x,
          prevX: x,
          y,
          dir: f.face,
          t: 0,
          id: this.next++,
        })
        this.send('shot', {
          side: f.side,
          x,
          y,
          look: s.look,
          hot: d.hot,
          dir: f.face,
          signature: !!s.signature,
          ...(s.ball && { ball: true, r: s.r }),
        })
      }
    if (d.statue && at(d.statue.at) && this.phase === 'fight') this.raise(f, d)
    for (const s of d.drops || []) {
      if (at(s.mark) && this.phase === 'fight') this.hang(f, o, d, s)
      if (at(s.at)) this.letGo(f, s)
    }
    if (d.coals && at(d.coals.at) && f.landed !== 'block' && !f.turned && this.phase === 'fight') this.lay(f, d)
    if (d.hits[0]?.haul && at(d.hits[0].from)) {
      for (const s of this.coals)
        if (s && Math.abs((s.x0 + s.x1) / 2 - f.x - (f.face * d.hits[0].box[2]) / 2) < d.hits[0].box[2] / 2)
          this.quench(s, 'floor')
    }
    if (d.hits[0]?.haul && at(d.hits[0].from))
      this.send('haul', { side: f.side, x: f.x, face: f.face, reach: d.hits[0].box[2], hot: d.hot })
    if (d.quakeAt && at(d.quakeAt))
      this.send('slam', { x: f.x + f.face * 0.5, y: 0, power: d.hot ? 1.2 : 1, side: f.side })
    if (d.lash && at(d.lash[0]))
      this.send('charge', { side: f.side, x: f.x, look: 'lash', time: (d.lash[1] - d.lash[0]) / 60 })
    if (live && t <= 3 && !d.special && !d.super && !d.grab && !d.air && f.buf.some((b) => b[0] === 'G')) {
      const id = this.wish(f, (e) => e.grab)
      if (id) {
        this.begin(f, id)
        return
      }
    }
    if (live && f.landed && t > ((d.whole ? d.hits.at(-1) : d.hits[f.hitDone - 1])?.from ?? 99)) {
      let id = this.wish(f, (e, n) => this.follows(f, d, n, e))
      if (!id && d.next && f.buf.some((b) => b[0] === f.press) && this.follows(f, d, d.next, f.d.moves[d.next], true)) {
        id = d.next
        f.easy = !f.d.moves[id].again
        f.buf.length = 0
      }
      if (id) {
        this.begin(f, id)
        return
      }
      if (d.chase && f.landed === 'hit' && f.input & IN.U) {
        f.go('squat', { f: 1, jumpX: 1.35 })
        return
      }
    }
    if (d.air && !d.rise) {
      if (t >= d.total && !d.dive && !d.quake) f.go('jump', { f: 40 })
    } else if (t >= d.total && f.y <= 0) f.go(f.input & IN.D ? 'crouch' : 'idle')
  }
  follows(f: Fighter, d: Move, n: MoveId, e: Move, easy?: boolean) {
    if (n === f.id || (e.cost && f.meter < e.cost) || (this.phase !== 'fight' && (e.super || e.grab))) return false
    if (d.hand && d.hits.length) {
      const delay = n === 'AA' ? 5 : e.hand === d.hand ? 9 : e.hand ? 3 : 4
      if (f.f < d.hits[0].from + delay || (n === 'AA' && (f.id !== 'A' || f.f > 16))) return false
    }
    if (e.super) return !d.super
    if (d.super || e.grab || !!d.air !== !!e.air) return false
    if (d.air) return !f.used[e.clip] && (!!d.chain?.includes(n) || (!!e.special && !d.special))
    if (e.special)
      return !d.special ? !easy || f.landed === 'hit' : e.hot && !d.hot && f.landed === 'hit' && e.clip !== d.clip
    return !!d.chain?.includes(n)
  }

  hands(p: Fighter, q: Fighter): void {
    const on = (f: Fighter) =>
      f.state === 'attack' && f.def!.grab && !f.hitDone && f.f >= f.def!.at![0] && f.f <= f.def!.at![1]
    const got = (f: Fighter, o: Fighter) => {
      if (
        !on(f) ||
        !(o.free || o.state === 'attack' || o.state === 'dash' || o.state === 'backdash' || o.state === 'land')
      )
        return false
      if (
        o.air ||
        away(o) ||
        this.loose(o) ||
        o.invincible ||
        o.safe ||
        Math.abs(o.x - f.x) > (f.def!.reach || f.d.throwReach)
      )
        return false
      return !(o.def?.super || (o.def?.invulnerable && o.f <= o.def.invulnerable[1]))
    }
    const a = got(p, q),
      b = got(q, p)
    if (!a && !b) return
    const same = a && b && !!p.def!.firm === !!q.def!.firm,
      [f, o] = a && b ? (p.def!.firm ? [p, q] : [q, p]) : a ? [p, q] : [q, p],
      d = f.def!
    f.hitDone = 1
    if (same || (!d.firm && o.buf.some((x) => x[0] === 'G'))) return this.tear(f, o)
    if (this.hasMage) {
      const dmg = Math.round(d.dmg! * Math.max(0.5, scale(f.worn)))
      f.landed = 'hit'
      f.dealt++
      f.vx = o.vx = f.carry = o.carry = 0
      o.go('float', {
        hitDir: f.face,
        kick: true,
        y: 0.02,
        top: 0.02,
        vy: 4.6,
        vy0: 4.6,
        vx: f.face * 3.4,
        juggle: JUGGLE,
      })
      this.freeze(10)
      this.hurt(f, o, dmg, d)
      this.send('hit', {
        x: o.x,
        y: 1.1,
        dmg,
        side: o.side,
        by: f.side,
        kind: 'heavy',
        combo: f.dealt,
        dir: f.face,
        move: f.move,
        last: o.hp <= 0,
      })
      if (o.hp <= 0) this.fallen.push({ f, o, x: o.x, y: 1.1, dir: f.face })
    } else this.play(d.cinema!, f, o, d.dmg!, d.firm)
    this.send('throw', { side: f.side, x: o.x, y: 1.1 })
  }
  tear(f: Fighter, o: Fighter) {
    if (this.cinema) {
      this.send('cinemaEnd', { id: this.cinema.id, side: this.cinema.by, tech: true })
      this.cinema = null
    }
    for (const q of [f, o]) {
      q.buf.length = 0
      q.go('guard')
      q.stun = 16
      q.crouched = false
      q.vx = -q.face * 4.5
    }
    this.stop = 10
    this.send('parry', { x: (f.x + o.x) / 2, y: 1.2, side: o.side, tech: true })
  }
  play(id: string, f: Fighter, o: Fighter, dmg: number, firm?: boolean) {
    this.sweep()
    const c = this.scenes[id]
    o.go('held')
    f.go('cinema')
    o.y = 0
    f.y = 0
    f.vx = f.vy = o.vx = o.vy = 0
    f.carry = o.carry = 0
    o.face = -f.face
    this.near = null
    this.cinema = {
      id,
      t: 0,
      len: c.len,
      by: f.side,
      dmg,
      firm,
      x: f.x,
      face: f.face,
      gap: Math.abs(o.x - f.x),
      k: 0,
      scale: scale(f.worn),
    }
    this.send('cinema', { id, side: f.side, x: f.x, face: f.face, len: c.len })
  }
  scene(): void {
    const s = this.cinema!,
      c = this.scenes[s.id],
      f = this.f[s.by],
      o = this.f[1 - s.by]
    s.t++
    if (!s.firm && s.t <= (c.tech || 0) && o.buf.some((b) => b[0] === 'G')) return this.tear(f, o)
    while (s.k < c.hits.length && s.t >= c.hits[s.k][0]) {
      const [, share] = c.hits[s.k++],
        dmg = Math.round(s.dmg * share * Math.max(0.5, s.scale)),
        last = s.k === c.hits.length
      const combo = f.dealt + s.k
      this.hurt(f, o, dmg, { noKill: !last }, combo)
      this.send('hit', {
        x: s.x + s.face * 1,
        y: 1.1,
        dmg,
        side: o.side,
        by: f.side,
        kind: last ? 'crush' : 'solid',
        scene: s.id,
        n: s.k - 1,
        last,
        dir: s.face,
        combo,
      })
    }
    if (s.t < s.len) return
    const e = c.end
    this.cinema = null
    const own = s.x + s.face * (e.own || 0),
      need = s.x + s.face * e.gap,
      far = Math.abs(need) > Math.abs(own) ? need : own,
      over = Math.max(0, Math.abs(far) - EDGE) * sign(far)
    f.x = clamp(own - over, -EDGE, EDGE)
    o.x = clamp(need - over * (e.own === undefined ? 0 : 1), -EDGE, EDGE)
    f.prevX = f.x
    o.prevX = o.x
    f.go('land')
    f.lag = 6
    f.hard = false
    if (e.gap < (e.own || 0)) {
      f.face = -s.face
      o.face = s.face
    }
    if (e.lie) {
      o.go('down', { kick: true })
      o.y = o.prevY = 0
      o.vx = o.vy = 0
    } else {
      o.go('float')
      o.y = e.y!
      o.prevY = o.y
      o.vx = f.face * e.fall![0]
      o.vy = o.vy0 = e.fall![1]
      o.top = o.y
      o.hitDir = f.face
      o.juggle = 9
      o.kick = true
    }
    this.send('cinemaEnd', { id: s.id, side: f.side })
    if (o.hp <= 0) {
      this.fallen.push({ f, o, x: o.x, y: 1, dir: f.face })
      this.settle()
    }
  }

  move(f: Fighter) {
    if (f.state === 'cinema' || f.state === 'held' || f.state === 'wall') return
    if ((f.y > 0 || f.vy > 0) && f.state !== 'squat') {
      const dive = f.def?.dive && f.f >= f.def.dive[0]
      if (!dive) f.vy -= f.d.gravity * DT * (f.state === 'float' ? 0.92 + Math.min(0.6, f.juggle * 0.06) : 1)
      f.y += f.vy * DT
      if (f.y > f.top) f.top = f.y
      if (f.y <= 0) this.touch(f)
    }
    f.x += f.vx * DT
    if (Math.abs(f.x) <= EDGE) return
    const s = sign(f.x)
    f.x = s * EDGE
    if (f.wallable && !f.walled && (f.state === 'float' || f.state === 'hit') && Math.abs(f.vx) > 2.2) {
      f.wallable = false
      f.walled = true
      f.vx = 0
      f.state = 'wall'
      f.f = 0
      f.stun = 0
      f.y = Math.max(f.y, 0.25)
      this.stop = Math.max(this.stop, 9)
      this.send('wall', { x: s * (EDGE + f.d.wide), y: f.y + 1, side: f.side, dir: s })
    }
  }
  touch(f: Fighter) {
    const v = -f.vy
    f.y = 0
    f.vy = 0
    if (f.stone) {
      f.vx = 0
      this.send('land', { side: f.side, x: f.x, heavy: true, fall: true })
      return
    }
    if (f.state === 'float') {
      const up = f.bounced || f.dead || f.beaten ? 0 : f.bounceV || (v > 7.5 ? v * 0.36 : 0)
      f.bounceV = 0
      if (up) {
        f.bounced = true
        f.vy = f.vy0 = up
        f.y = f.top = 0.01
        f.vx *= 0.6
        this.send('slam', { x: f.x, y: 0, power: 1, side: f.side })
        return
      }
      f.go('down', { kick: f.kick })
      f.vx *= 0.5
      this.send('land', { side: f.side, x: f.x, heavy: true, fall: true })
      return
    }
    if (f.state === 'attack') {
      const d = f.def!
      this.send('land', { side: f.side, x: f.x, heavy: !!d.quake })
      if (d.quake) this.send('slam', { x: f.x + f.face * 0.2, y: 0, power: d.hot ? 1.2 : 1.1, side: f.side })
      f.vx = 0
      f.go('land', { lag: d.lag ?? 5, hard: !!(d.quake || d.rise) })
      return
    }
    f.vx = 0
    f.go('land', { lag: 3, hard: false })
    this.send('land', { side: f.side, x: f.x })
  }
  apart(f: Fighter, h: Hit, o: Fighter): number {
    const at =
      (h.fit as Record<FighterId, number> | undefined)?.[o.who] ?? (typeof h.fit === 'number' ? h.fit : h.box[2])
    return at ? at + (o.d.front ?? o.d.wide * 0.5) - DEEP : 0
  }
  room(f: Fighter, o: Fighter) {
    const d = f.state === 'attack' && f.y <= 0 ? f.def : null,
      h = d && (d.hits[f.hitDone] || (f.f <= d.hits.at(-1)?.to! ? d.hits.at(-1) : null))
    if (!h || f.f > h.to || f.face * (o.x - f.x) <= 0) return 0
    const k = f.hitDone ? 1 : clamp(f.f / h.from, 0, 1),
      base = f.d.wide + o.d.wide
    return Math.max(0, this.apart(f, h, o) - base) * k * k * (3 - 2 * k)
  }
  close(f: Fighter, o: Fighter, h: Impact, shot?: Thrown | null) {
    if (!this.meets) return
    const now = f.face * (o.x - f.x),
      want = shot || now <= 0 ? 0 : this.apart(f, h as Hit, o),
      was = this.stop > 0 ? this.near : null
    if (!want) return
    this.near = { by: was && was.by !== f.side ? -1 : f.side, gap: Math.max(want, now - 0.2, was ? was.gap : 0) }
  }
  meet() {
    const n = this.near
    if (!n) return
    const [p, q] = this.f,
      s = sign(q.x - p.x) || 1,
      e = clamp((n.gap - Math.abs(q.x - p.x)) * 0.5, -0.1, 0.14),
      w = n.by < 0 ? 0.5 : (n.by === 0) === e > 0 ? 1 : 0
    q.x += s * e * w
    p.x -= s * e * (1 - w)
    for (const [a, b] of [
      [p, q],
      [q, p],
    ])
      if (Math.abs(a.x) > EDGE) {
        const t = sign(a.x),
          over = Math.abs(a.x) - EDGE
        a.x -= t * over
        b.x -= t * over
      }
    if (this.stop <= 0) this.near = null
  }
  push(p: Fighter, q: Fighter) {
    if (this.cinema) return
    const solid = (f: Fighter) => f.state !== 'down' && f.state !== 'rise' && !f.dead && !away(f)
    if (solid(p) && solid(q)) {
      const top = (f: Fighter) => f.y + (f.air ? f.d.tall * 0.85 : f.d.tall),
        foot = (f: Fighter) => f.y + (f.air ? 0.35 : 0)
      const room = this.meets ? Math.max(this.room(p, q), this.room(q, p)) : 0,
        need = p.d.wide + q.d.wide + room,
        d = q.x - p.x,
        high = Math.min(top(p), top(q)) - Math.max(foot(p), foot(q))
      if (Math.abs(d) < need && high > 0.2) {
        const s = d === 0 ? p.face || 1 : sign(d),
          k = Math.min(need - Math.abs(d), room ? 0.2 : 0.12),
          w = p.d.weight / (p.d.weight + q.d.weight)
        p.x -= s * k * (1 - w)
        q.x += s * k * w
        for (const [a, b] of [
          [p, q],
          [q, p],
        ])
          if (Math.abs(a.x) > EDGE) {
            const t = sign(a.x),
              e = Math.abs(a.x) - EDGE
            a.x -= t * e
            b.x -= t * e
          }
      }
    }
    for (const [a, b] of [
      [p, q],
      [q, p],
    ])
      this.clear(a, b)
    const gap = Math.abs(p.x - q.x)
    if (gap > FAR && !away(p) && !away(q)) {
      const s = sign(q.x - p.x),
        e = (gap - FAR) / 2
      p.x += s * e
      q.x -= s * e
    }
  }

  burn() {
    const past = (f: Fighter, k: 0 | 1) =>
      f.state === 'attack' && !!f.def!.gone && f.pf < f.def!.gone[k] && f.f >= f.def!.gone[k]
    const to = this.f.map((f, i) => {
      if (past(f, 0)) this.send('vanish', { side: f.side, x: f.x, dir: f.face, hot: f.def!.hot })
      if (!past(f, 1)) return null
      return comesOut(f, this.f[1 - i])
    })
    const was = this.f.map((f) => f.x)
    to.forEach((x, i) => {
      if (x !== null) this.f[i].x = this.f[i].prevX = x
    })
    to.forEach((x, i) => {
      if (x === null) return
      const f = this.f[i]
      f.face = sign(this.f[1 - i].x - x)
      this.send('appear', { side: i, x, from: was[i], dir: f.face, hot: f.def!.hot })
    })
  }

  raise(f: Fighter, d: Move) {
    if (this.statues[f.side]) this.crumble(this.statues[f.side]!, 'old')
    const lack = Math.max(0, STATUE.room - (EDGE + f.face * f.x))
    this.statues[f.side] = {
      ...d.statue!,
      side: f.side,
      x: f.x,
      prevX: f.x,
      to: f.x + f.face * lack,
      face: f.face,
      hot: d.hot,
      t: 0,
      clear: false,
    }
    this.send('statue', { side: f.side, x: f.x, face: f.face, hot: d.hot })
  }
  crumble(s: Statue, why: string) {
    if (this.statues[s.side] !== s) return
    this.statues[s.side] = null
    this.send('crumble', { side: s.side, x: s.x, face: s.face, why, hot: s.hot })
  }
  sweep() {
    this.drops = []
    for (const s of this.statues) if (s) this.crumble(s, 'end')
    for (const s of this.coals) if (s) this.quench(s, 'end')
  }
  sure(f: Fighter) {
    const d = f.def
    return !!d && (!!d.super || (!!d.invulnerable && f.f >= d.invulnerable[0] && f.f <= d.invulnerable[1]))
  }
  stones() {
    for (const s of this.statues) {
      if (!s) continue
      if (++s.t > s.life || this.phase !== 'fight') {
        this.crumble(s, s.t > s.life ? 'time' : 'end')
        continue
      }
      s.prevX = s.x
      s.x += clamp(s.to - s.x, -STATUE.slide, STATUE.slide)
      for (const b of [this.f[1 - s.side], this.f[s.side]]) {
        const own = b.side === s.side,
          d = b.x - s.x,
          t = d === 0 ? -b.face : sign(d),
          lap = STATUE.wide + b.d.wide - Math.abs(d)
        if (own && lap <= 0) s.clear = true
        if (
          lap <= 0 ||
          (own && !s.clear) ||
          b.y >= STATUE.over ||
          b.dead ||
          away(b) ||
          b.state === 'down' ||
          b.state === 'rise'
        )
          continue
        const comes = b.vx * t < -0.3,
          will =
            b.y <= 0 && (b.state === 'walk' || b.state === 'dash' || b.state === 'backdash' || b.state === 'attack'),
          flies = b.state === 'float' || (b.state === 'hit' && !b.stone)
        if (comes && (flies || (own && will && b.state !== 'walk') || (will && this.sure(b)))) {
          this.crumble(s, own ? 'own' : 'body')
          break
        }
        if (comes && will && !own && !b.invincible) {
          this.petrify(this.f[s.side], b, s)
          break
        }
        b.x = clamp(b.x + t * Math.min(lap, 0.12), -EDGE, EDGE)
      }
    }
  }
  struckStone(f: Fighter, o: Fighter) {
    const s = this.statues[o.side]
    if (!s || this.phase !== 'fight' || f.state !== 'attack' || f.stall > 0) return null
    const h = f.def!.hits.find((e, i) => i >= f.hitDone && f.f >= e.from && f.f <= e.to)
    if (!h) return null
    const a = this.blowBox(f, h)
    if (
      a[2] < s.x - STATUE.wide ||
      a[0] > s.x + STATUE.wide ||
      a[1] > STATUE.tall ||
      (o.x - f.x) * f.face < (s.x - f.x) * f.face - 0.02
    )
      return null
    if (this.sure(f) || h.haul) {
      this.crumble(s, 'body')
      return null
    }
    return s
  }
  petrify(f: Fighter, o: Fighter, s: Statue) {
    this.crumble(s, 'touched')
    if (o.stoned) return
    o.go('hit', {
      stone: true,
      stoned: true,
      stun: s.stun,
      stunAll: s.stun,
      vx: 0,
      vy: Math.min(0, o.vy),
      carry: 0,
      crouched: o.state === 'crouch',
      level: 'mid',
      heavy: 0,
      spun: false,
    })
    o.buf.length = 0
    f.worn += COST.solid
    this.gain(f, 0.1)
    this.freeze(10)
    this.send('petrify', { side: o.side, by: f.side, x: o.x, y: o.y, from: s.x, time: s.stun / 60, hot: s.hot })
  }

  clear(a: Fighter, b: Fighter) {
    if ((a.state !== 'down' && a.state !== 'rise') || b.state === 'down' || b.state === 'rise' || b.y > 0.5 || away(b))
      return
    const d = b.x - a.x,
      t = d === 0 ? -a.face : sign(d),
      need = (a.state === 'down' ? LIES : LIES - 0.3 * clamp((a.f - 14) / 14, 0, 1)) + b.d.wide * 0.5,
      lack = need - Math.abs(d)
    if (lack <= 0) return
    const come = Math.max(0, (b.prevX - b.x) * t)
    b.x += t * Math.min(lack, 0.03 + come)
    const out = Math.abs(b.x) - EDGE
    if (out > 0) {
      b.x -= sign(b.x) * out
      if (a.y <= 0) a.x = clamp(a.x - t * Math.min(out, 0.03), -EDGE, EDGE)
    }
  }

  loose(f: Fighter) {
    return f.state === 'attack' && f.y <= 0 ? f.def!.loose?.find(([a, b]) => f.f >= a && f.f <= b) : undefined
  }
  duck(f: Fighter) {
    return f.state === 'attack' && f.y <= 0 ? f.def!.duck?.find(([a, b]) => f.f >= a && f.f <= b) : undefined
  }
  under(h: Pick<Partial<Impact>, 'level'>, o: Fighter) {
    return h.level === 'low' && this.loose(o)?.[2]! > 0
  }
  hurtBox(f: Fighter, shot?: boolean): Box | null {
    const w = this.meets ? f.d.front! + NEAR : f.d.wide * 1.15,
      t = f.d.tall,
      fly = this.meets ? w * 1.3 : f.d.wide * 1.5
    if (
      f.state === 'down' ||
      f.state === 'rise' ||
      f.state === 'held' ||
      f.state === 'cinema' ||
      f.dead ||
      away(f) ||
      (f.beaten && this.phase !== 'daze')
    )
      return null
    if (f.state === 'float' || f.state === 'wall')
      return f.juggle >= JUGGLE ? null : [f.x - fly, f.y + 0.05, f.x + fly, f.y + t * 0.82]
    if (f.y > 0) return [f.x - w, f.y + t * (shot && !f.move ? 0.42 : 0.2), f.x + w, f.y + t]
    const low =
      f.state === 'crouch' ||
      (f.def?.low && !(f.def.leap && f.f > f.def.hits[0].from)) ||
      ((f.state === 'guard' || f.state === 'hit') && f.crouched)
    return [f.x - w, this.loose(f)?.[2] ?? 0, f.x + w, this.duck(f)?.[2] ?? (low ? f.d.low : t)]
  }
  blowBox(f: Fighter, h: Hit): Box {
    const x0 = f.x + f.face * h.box[0],
      x1 = f.x + f.face * h.box[2]
    return [Math.min(x0, x1), f.y + h.box[1], Math.max(x0, x1), f.y + h.box[3]]
  }
  touches(f: Fighter, o: Fighter) {
    if (f.state !== 'attack' || f.stall > 0) return null
    const d = f.def!
    while (d.hits[f.hitDone] && f.f > d.hits[f.hitDone].to) f.hitDone++
    const h = d.hits[f.hitDone]
    if (!h || f.f < h.from) return null
    const b = this.hurtBox(o)
    if (!b) return null
    const a = this.blowBox(f, h)
    if (a[2] < b[0] || a[0] > b[2] || a[3] < b[1] || a[1] > b[3]) return null
    if ((h.level === 'high' && b[3] < f.y + h.box[1] + 0.05) || this.under(h, o)) return null
    const tip = f.x + f.face * (h.box[2] - 0.12),
      front = o.x - f.face * o.d.wide * 0.75,
      x = f.face > 0 ? clamp(tip, front, Math.max(front, o.x)) : clamp(tip, Math.min(front, o.x), front)
    return {
      h,
      x,
      y: h.meet
        ? clamp(f.y + h.meet, b[1] + 0.05, b[3] - 0.1)
        : clamp((Math.max(a[1], b[1]) + Math.min(a[3], b[3])) / 2, b[1], b[3]),
    }
  }
  strike(p: Fighter, q: Fighter): void {
    if (this.cinema) return
    const m = this.struckStone(p, q),
      n = this.struckStone(q, p),
      a = m ? null : this.touches(p, q),
      b = n ? null : this.touches(q, p)
    if (a) p.hitDone++
    if (b) q.hitDone++
    if (m) this.petrify(q, p, m)
    if (n) this.petrify(p, q, n)
    if (a && b) {
      if (a.h.cinema && b.h.cinema) return this.tear(p, q)
      const [mine, theirs] = [p, q].map((f) => ({ def: f.def, move: f.move }))
      if (!b.h.cinema) this.contact(p, q, a.h, a.x, a.y, null, mine)
      if (!a.h.cinema) this.contact(q, p, b.h, b.x, b.y, null, theirs)
    } else if (a) this.contact(p, q, a.h, a.x, a.y)
    else if (b) this.contact(q, p, b.h, b.x, b.y)
  }
  tow(f: Fighter, o: Fighter, by: number) {
    this.send('tow', { side: f.side, from: Math.abs(o.x - f.x), by })
  }
  gain(f: Fighter, x: number) {
    f.meter = Math.min(BARS, f.meter + x)
  }
  freeze(n: number) {
    this.stop = Math.max(this.stop, Math.round(n))
  }
  contact(
    f: Fighter,
    o: Fighter,
    h: Impact,
    x: number,
    y: number,
    shot?: Thrown | null,
    trade?: { def: Move | null; move: string | null },
  ) {
    const guardedBy = o.def,
      { def, move } = trade || f
    if (
      o.invincible > 0 ||
      (guardedBy?.invulnerable && o.f >= guardedBy.invulnerable[0] && o.f <= guardedBy.invulnerable[1])
    ) {
      this.send('miss', { x, y, side: o.side })
      return false
    }
    const from = shot ? shot.dir : f.face,
      facing = o.face === -from || Math.abs(o.x - f.x) < 0.1,
      live = this.phase === 'fight'
    const low = !!(o.input & IN.D),
      right = h.level === 'low' ? low : h.level === 'over' ? !low : h.level !== 'floor'
    if (live && right && facing && !o.air && (o.free || o.state === 'guard') && this.holds(o, 'back')) {
      o.crouched = low
      if (this.beat - o.backAt <= JUST) {
        o.go('guard')
        o.stun = 5
        o.crouched = low
        o.vx = 0
        o.backAt = -99
        this.gain(o, 0.34)
        this.freeze(14)
        if (!shot) {
          f.vx = -from * 2.4
          f.stall = 16
          f.f = Math.max(f.f, (h as Hit).to + 1)
          f.landed = false
          f.turned = true
        }
        this.send('parry', { x, y, side: o.side, by: f.side, move: shot ? 'shot' : move })
        return 'parry'
      }
      o.go('guard')
      o.stun = h.guard
      o.crouched = low
      o.vx = h.haul ? -from * lag(f, o, h) * HALF : from * h.push * 0.8
      if (h.haul) this.tow(f, o, lag(f, o, h) / 2)
      if (!shot && h.push > 0 && Math.abs(o.x) > EDGE - 0.1) f.carry = -from * h.push * 0.7
      this.close(f, o, h, shot)
      if (shot || def?.special || def?.super) o.hp = Math.max(Math.min(o.hp, 1), o.hp - Math.round(h.dmg * 0.1))
      this.gain(o, 0.05)
      this.gain(f, 0.05)
      if (!shot) f.landed = 'block'
      this.freeze(h.stop * 0.7)
      this.send('block', { x, y, side: o.side, by: f.side, kind: h.kind, dir: from, move: shot ? 'shot' : move })
      return 'block'
    }
    const arm = guardedBy?.armor
    if (
      live &&
      arm &&
      o.f >= arm[0] &&
      o.f <= arm[1] &&
      o.armorLeft > 0 &&
      !h.cinema &&
      (arm[3] !== 'light' || h.kind === 'light')
    ) {
      const dmg = Math.round(h.dmg * 0.5)
      o.armorLeft--
      o.hp = Math.max(Math.min(o.hp, 1), o.hp - dmg)
      this.freeze(h.stop)
      this.close(f, o, h, shot)
      if (!shot) f.landed = 'hit'
      this.send('hit', {
        x,
        y,
        dmg,
        side: o.side,
        by: f.side,
        kind: h.kind,
        armor: true,
        dir: from,
        combo: 0,
        move: shot ? 'shot' : move,
      })
      return 'armor'
    }
    const stone = o.stone,
      swinging = o.state === 'attack' && !trade && h.level !== 'floor',
      lastBlow = guardedBy?.hits.at(-1)?.to ?? 99,
      counter =
        swinging &&
        o.f <
          (guardedBy!.hits[0]?.from ?? guardedBy!.at?.[1] ?? guardedBy!.shots[0]?.at ?? guardedBy!.drops?.[0].at ?? 0) +
            2,
      punish = (swinging && !counter && o.f > lastBlow) || (o.state === 'land' && o.lag > 5),
      n = f.dealt
    if (h.cinema && this.hasMage) h = { ...h, cinema: null, trip: [4.6, 4.2] }
    if (h.cinema && !o.air) {
      f.landed = 'hit'
      f.dealt++
      this.freeze(h.stop)
      this.play(h.cinema, f, o, h.dmg, true)
      this.hurt(f, o, 0, h)
      this.send('hit', {
        x,
        y,
        dmg: 0,
        side: o.side,
        by: f.side,
        kind: 'heavy',
        dir: from,
        combo: f.dealt,
        opener: true,
      })
      return 'hit'
    }
    const cost = h.j ?? COST[h.kind],
      dmg = Math.round(h.dmg * scale(f.worn) * (counter ? 1.2 : 1) * (f.easy && !shot ? EASY : 1))
    f.dealt = n + 1
    f.worn += cost
    if (!shot) f.landed = 'hit'
    const wasAir = o.y > 0 || o.state === 'float' || o.state === 'wall' || !!this.loose(o),
      high = y - o.y
    o.hitDir = from
    o.level = high > o.d.chin ? 'high' : high < o.d.tall * 0.34 ? 'low' : 'mid'
    o.heavy = h.dmg >= 90 || h.kind === 'heavy' || h.kind === 'crush' ? 2 : h.dmg >= 50 ? 1 : 0
    o.crouched = o.state === 'crouch' || !!guardedBy?.low || ((o.state === 'hit' || o.state === 'guard') && o.crouched)
    o.spun = !!h.spin
    o.kick = false
    const light = 1 / Math.sqrt(o.d.weight),
      tired = Math.max(0, n - 3) * 2.5,
      k = Math.max(0.5, 1 - o.juggle * 0.06)
    const again = h.launch && o.launched && o.launched !== f.count,
      air = again ? [h.launch![0], 3.6] : h.launch || (wasAir ? [1.35, 3.6] : h.trip)
    if (h.launch && !again) o.launched = f.count
    if (h.slam) {
      o.go('float')
      o.vx = from * h.slam[0]
      if (wasAir) o.vy = h.slam[1]
      else {
        o.vy = 3.4
        o.kick = true
      }
      o.juggle += cost
      if (h.bounce && !o.bounced) o.bounceV = h.bounce
    } else if (air) {
      o.go('float')
      o.vx = from * air[0] * light
      o.vy = air[1] * light * k
      o.y = Math.max(o.y, 0.02)
      o.juggle += cost
    } else {
      o.go('hit')
      o.stun = o.stunAll = Math.max(7, Math.round(h.stun + (counter ? 6 : punish ? 3 : 0) - tired))
      o.vx = from * h.push * light * (h.push > 0 ? 1 + tired * 0.05 : 1)
    }
    if (h.haul) this.tow(f, o, lag(f, o, h))
    if (h.haul) o.vx = -from * lag(f, o, h) * (o.state === 'hit' ? DRAG : o.d.gravity / Math.max(4, 2 * o.vy))
    o.vy0 = Math.max(0.5, o.vy)
    o.top = o.y
    o.wallable = !!h.wall || (wasAir && h.kind === 'heavy')
    if (!trade && !shot) {
      if (!wasAir && !air && !h.slam && h.push > 0 && Math.abs(o.x) > EDGE - 0.15) f.carry = -from * h.push * 0.7
      if (h.hop && f.y > 0) {
        f.vy = h.hop
        if (f.def?.dive) {
          f.go('jump', { f: 10 })
          f.vx = -f.face * 1.4
          f.used.jS = 1
        } else f.vx *= 0.5
      }
    }
    this.close(f, o, h, shot)
    const spent = def?.super || def?.hot || shot?.hot
    this.gain(f, dmg / (spent ? 1500 : 560))
    this.gain(o, dmg / 850)
    this.hurt(f, o, dmg, h)
    const gone = o.hp <= 0 && live
    this.freeze(gone ? 22 : counter ? clamp(h.stop * 1.55, 16, 21) : h.stop)
    this.send('hit', {
      x,
      y,
      dmg,
      side: o.side,
      by: f.side,
      kind: h.kind,
      dir: from,
      combo: f.dealt,
      counter,
      punish,
      level: o.level,
      launch: !!h.launch,
      slam: !!h.slam,
      air: wasAir,
      dead: gone,
      last: gone,
      ...(stone && { stone }),
      move: shot ? 'shot' : move,
      hot: !!(shot?.hot || def?.hot),
      ...(shot?.source && { source: shot.source }),
      ...(shot?.signature && { signature: true }),
      ...(shot?.ball && { ball: true }),
      ...(h.level === 'floor' && { floor: true }),
    })
    if (counter && o.heavy > 1 && o.hp > 0) this.send('slow', { why: 'counter' })
    if (gone) this.fallen.push({ f, o, x, y, dir: from })
    else if (this.phase === 'daze') this.fall(o, from, 2)
    return 'hit'
  }
  hurt(f: Fighter, o: Fighter, dmg: number, h: { noKill?: boolean }, hits = f.dealt) {
    if (this.phase !== 'fight') return
    f.comboDamage += dmg
    o.hp = Math.max(h.noKill || this.training ? Math.min(o.hp, 1) : 0, o.hp - dmg)
    if (hits > 1) this.send('combo', { side: f.side, hits, dmg: f.comboDamage })
  }

  flyShots() {
    for (const s of this.shots) {
      s.t++
      s.x += s.dir * s.v * DT
      if (s.climb && s.y < s.climb[0]) s.y = Math.min(s.climb[0], s.y + s.climb[1])
      const f = this.f[s.side],
        o = this.f[1 - s.side],
        b = this.hurtBox(o, true),
        w = this.statues[o.side]
      if (s.ball) this.hover(s, f, o)
      if (w && !s.gone && Math.abs(s.x - w.x) < s.r + STATUE.wide && s.y - s.r < STATUE.tall) {
        s.gone = true
        this.send('burst', { x: s.x, y: s.y, small: true, look: s.look })
        if (w.tough) {
          w.tough--
          this.send('chip', { side: w.side, x: s.x, y: s.y, dir: s.dir })
        } else this.crumble(w, 'shot')
      }
      if (
        b &&
        !s.gone &&
        !s.past &&
        (this.phase === 'fight' || this.phase === 'daze') &&
        s.x + s.r > b[0] &&
        s.x - s.r < b[2] &&
        s.y + s.r > b[1] &&
        s.y - s.r < b[3] &&
        !this.under(s, o)
      ) {
        if (this.contact(f, o, { level: 'mid', ...s } as Impact, s.x, Math.max(s.y, 0.15), s)) s.gone = true
        else s.past = true
      }
      for (const e of this.shots)
        if (
          e.side !== s.side &&
          !e.gone &&
          !s.gone &&
          Math.abs(e.x - s.x) < e.r + s.r &&
          Math.abs(e.y - s.y) < e.r + s.r
        ) {
          const a = s.tough || 0,
            b = e.tough || 0,
            k = Math.min(a, b) || (a === b ? 0 : 1)
          s.gone = a <= b
          e.gone = b <= a
          s.tough = a - k
          e.tough = b - k
          const lost = s.gone ? s : e
          this.send('burst', { x: lost.x, y: lost.y, small: true, look: lost.look })
        }
      if (!s.gone && (s.t > s.life * 60 || Math.abs(s.x) > EDGE + 0.6)) {
        s.gone = true
        this.send('burst', { x: s.x, y: s.y, small: true, look: s.look })
      }
    }
    if (this.shots.some((s) => s.gone)) this.shots = this.shots.filter((s) => !s.gone)
  }

  hover(s: LiveShot, f: Fighter, o: Fighter) {
    if ((s.x - f.x) * s.dir < s.ahead! && f.face === s.dir && !LOST.has(f.state)) s.x = f.x + s.dir * s.ahead!
    const met = (a: Fighter) =>
      a.state === 'attack' &&
      a.def!.hits.some((h) => {
        if (a.f < h.from || a.f > h.to) return false
        const b = this.blowBox(a, h)
        return b[0] < s.x + s.r && b[2] > s.x - s.r && b[1] < s.y + s.r && b[3] > s.y - s.r
      })
    const why = LOST.has(f.state) ? 'lost' : met(o) ? 'struck' : ''
    if (why) {
      s.gone = true
      this.send('burst', { x: s.x, y: s.y, look: s.look, ball: true, why, dir: -s.dir })
      return
    }
    if (s.sent && f.face === s.dir && met(f)) {
      Object.assign(s, s.sent, { sent: null, climb: null })
      this.send('shot', {
        side: s.side,
        x: s.x,
        y: s.y,
        look: s.look,
        hot: s.hot,
        dir: s.dir,
        signature: !!s.signature,
        sent: true,
      })
    }
  }

  hang(f: Fighter, o: Fighter, d: Move, s: Drop) {
    const q: LiveDrop = {
      ...s,
      side: f.side,
      who: f.who,
      hot: d.hot,
      x: clamp(o.x, -EDGE, EDGE),
      y: CRANE.high,
      prevY: CRANE.high,
      t: 0,
      k: -1,
      of: s,
      by: f.count,
      id: this.next++,
    }
    this.drops.push(q)
    this.send('mark', { side: f.side, x: q.x, id: q.id, hot: d.hot })
  }
  letGo(f: Fighter, s: Drop) {
    const q = this.drops.find((e) => e.side === f.side && e.of === s && e.by === f.count && e.k < 0)
    if (q) {
      q.k = 0
      this.send('drop', { side: f.side, x: q.x, id: q.id, hot: q.hot, time: q.fall / 60 })
    }
  }
  tumble() {
    for (const s of this.drops) {
      const f = this.f[s.side],
        o = this.f[1 - s.side],
        w = this.statues[o.side]
      s.t++
      s.prevY = s.y
      if (s.k < 0) {
        s.gone = f.state !== 'attack' || f.count !== s.by
        continue
      }
      s.y = Math.max(0, CRANE.high * (1 - (++s.k / s.fall) ** 2))
      const crash = (on: string) => {
        s.gone = true
        this.send('crash', { side: s.side, x: s.x, y: s.y, id: s.id, hot: s.hot, on })
        if (on === 'floor') this.send('slam', { x: s.x, y: 0, power: s.hot ? 1.1 : 1, side: s.side })
      }
      if (w && Math.abs(s.x - w.x) < s.wide + STATUE.wide && s.y < STATUE.tall) {
        if (w.tough) {
          w.tough--
          this.send('chip', { side: w.side, x: s.x, y: STATUE.tall, dir: f.face })
        } else this.crumble(w, 'shot')
        crash('stone')
        continue
      }
      const b = s.past || this.phase !== 'fight' ? null : this.hurtBox(o, true)
      if (b && s.x + s.wide > b[0] && s.x - s.wide < b[2] && s.y < b[3] && s.y + CRANE.tall > b[1]) {
        const got = this.contact(f, o, s, clamp(s.x, b[0], b[2]), clamp(s.y, b[1] + 0.2, b[3] - 0.1), {
          dir: o.x === f.x ? f.face : sign(o.x - f.x),
          hot: s.hot,
        })
        if (got) {
          crash(got)
          continue
        }
        s.past = true
      }
      if (s.k >= s.fall) crash('floor')
    }
    if (this.drops.some((s) => s.gone)) this.drops = this.drops.filter((s) => !s.gone)
  }

  lay(f: Fighter, d: Move) {
    const c = d.coals!,
      a = f.x + f.face * c.from,
      b = f.x + f.face * c.to,
      x0 = Math.max(Math.min(a, b), -EDGE - 0.25),
      x1 = Math.min(Math.max(a, b), EDGE + 0.25)
    if (this.coals[f.side]) this.quench(this.coals[f.side]!, 'old')
    if (x1 - x0 > 0.4) {
      this.coals[f.side] = { ...c, side: f.side, hot: d.hot, x0, x1, t: 0, left: c.touches, wait: 0 }
      this.send('coals', { side: f.side, x0, x1, face: f.face, hot: d.hot, lit: c.lit / 60, time: c.life / 60 })
    }
  }
  quench(s: Coals, why: string) {
    if (this.coals[s.side] !== s) return
    this.coals[s.side] = null
    this.send('quench', { side: s.side, x0: s.x0, x1: s.x1, hot: s.hot, why })
  }
  smoulder() {
    for (const s of this.coals) {
      if (!s) continue
      if (++s.t > s.life || this.phase !== 'fight') {
        this.quench(s, s.t > s.life ? 'time' : 'end')
        continue
      }
      if (s.wait > 0) s.wait--
      const f = this.f[s.side],
        o = this.f[1 - s.side],
        d = o.def,
        foot = footing(o),
        lies = o.state === 'down' || o.state === 'rise',
        lit = s.t >= s.lit
      if (o.y > 0 || o.dead || o.beaten || o.x + foot <= s.x0 || o.x - foot >= s.x1) continue
      if (lies) {
        if (lit && o.state === 'down' && o.f <= 1) {
          const dmg = Math.round(s.dmg * 0.6 * scale(f.worn))
          f.dealt++
          f.worn += COST.light
          this.hurt(f, o, dmg, { noKill: true })
          this.send('scorch', { side: o.side, by: f.side, x: o.x, dir: 0, hot: s.hot, dmg, lies: true })
        }
        this.quench(s, 'body')
        continue
      }
      if (
        !lit ||
        s.wait > 0 ||
        o.state === 'float' ||
        o.state === 'wall' ||
        o.state === 'held' ||
        o.state === 'cinema' ||
        away(o) ||
        this.loose(o) ||
        o.invincible > 0 ||
        (d?.invulnerable && o.f >= d.invulnerable[0] && o.f <= d.invulnerable[1])
      )
        continue
      const mid = (s.x0 + s.x1) / 2,
        to = o.x === mid ? sign(o.x - f.x) : sign(o.x - mid),
        dir = (to > 0 ? s.x1 : -s.x0) + foot > EDGE ? -to : to,
        way = (dir > 0 ? s.x1 - o.x : o.x - s.x0) + foot + 0.1
      const at = Math.max(s.x0, Math.min(s.x1, o.x + Math.max(-foot, Math.min(foot, mid - o.x))))
      s.wait = 40
      s.left--
      this.send('scorch', { side: o.side, by: f.side, x: at, dir, hot: s.hot, left: s.left })
      this.contact(
        f,
        o,
        {
          level: 'floor',
          kind: 'light',
          dmg: s.dmg,
          stop: 6,
          stun: s.stun,
          guard: 0,
          push: way * DRAG * Math.sqrt(o.d.weight),
        },
        at,
        0.14,
        { dir, hot: s.hot },
      )
      if (s.left <= 0) this.quench(s, 'used')
    }
  }

  settle(): void {
    if (!this.fallen.length) return
    const all = this.fallen,
      { f, o, x, y, dir } = all[0],
      both = all.some((e) => e.o !== o)
    this.fallen = []
    if (this.phase !== 'fight') return
    const last = !both && f.wins + 1 >= this.need
    for (const e of all) {
      const b = e.o,
        stay = last && this.finishers
      b.dead = !stay
      b.beaten = stay
      if (b.state === 'hit' && stay) {
        b.stun = b.stunAll = 40
        b.heavy = 2
      } else if (b.state === 'hit' || b.state === 'attack') {
        b.go('float')
        b.vx = e.dir * 2.6
        b.vy = b.vy0 = 4.2
        b.y = b.top = 0.02
      }
    }
    if (both) return this.draw({ x, y })
    this.over(f)
    this.send('slow', { why: this.match && this.finishers ? 'last' : 'ko' })
    this.send('ko', { side: o.side, by: f.side, fallen: [o.side], x, y, match: this.match, double: false })
  }
  over(w: Fighter | null) {
    this.phase = 'ending'
    this.p = 0
    this.winner = w ? w.side : -1
    if (w) w.wins++
    this.match = !!w && w.wins >= this.need
  }
  draw(at?: { x: number; y: number }) {
    for (const f of this.f) f.wins = Math.min(this.need - 1, f.wins + 1)
    this.over(null)
    if (at) {
      this.send('slow', { why: 'ko' })
      this.send('ko', { side: -1, by: -1, fallen: [0, 1], ...at, match: false, double: true })
    } else this.send('timeup', { by: -1, match: false })
  }
  clock() {
    const [p, q] = this.f,
      a = p.hp / p.max,
      b = q.hp / q.max
    if (--this.time > 0 && !(this.sudden && a !== b)) return
    if (a !== b) {
      const w = a > b ? p : q
      this.over(w)
      this.late = this.done = true
      this.send('timeup', { by: w.side, match: this.match })
    } else if (this.sudden) this.draw()
    else {
      this.sudden = true
      this.time = 600
      this.send('extra', {})
    }
  }
  wake() {
    const w = this.f[this.winner],
      o = this.f[1 - this.winner]
    if (this.finishers && o.beaten && o.state === 'daze' && w.free) {
      this.phase = 'daze'
      this.p = 0
      w.trail.length = w.buf.length = 0
      this.shots = []
      this.drops = []
      this.send('finish', { side: w.side })
    }
  }
  choose() {
    const w = this.f[this.winner],
      now = this.beat,
      list = FINISHERS[w.who],
      pressed = w.trail.at(-1)
    let pick: Finisher | null | undefined = w.input & IN.X ? list[0] : w.input & IN.Y ? list[1] : null
    if (!pick && pressed && pressed[1] === now)
      pick = list.find(({ keys }) => typed(w.trail, keys, now, this.guidedFinish))
    if (pick) {
      this.phase = 'finisher'
      this.p = 0
      this.finisher = pick.id
      if (w.y <= 0) w.go('idle')
      w.buf.length = 0
      this.send('finisher', { id: pick.id, side: w.side, name: pick.name })
    } else if (this.p >= CHOOSE) this.fall(this.f[1 - this.winner], w.face)
  }
  typed() {
    const w = this.f[this.winner]
    return FINISHERS[w.who].map(({ keys }) => {
      for (let n = keys.length; n > 0; n--) if (typed(w.trail, keys.slice(0, n), this.beat, this.guidedFinish)) return n
      return 0
    })
  }
  fall(o: Fighter, dir: number, hard = 1) {
    if (o.state !== 'float') {
      o.go('float')
      o.vx = dir * 1.1 * hard
      o.vy = o.vy0 = 1.7 * hard
      o.y = o.top = 0.02
      o.kick = false
    }
    o.dead = true
    o.beaten = false
    this.phase = 'ending'
    this.p = 0
    this.done = true
  }
  finished() {
    const o = this.f[1 - this.winner]
    this.phase = 'ending'
    this.p = 0
    this.done = true
    o.dead = true
    o.beaten = false
    o.go('down')
    o.y = o.vx = o.vy = 0
  }
  daze(x0?: number | null, x1?: number) {
    if (this.winner < 0) this.winner = 0
    const w = this.f[this.winner],
      o = this.f[1 - this.winner]
    this.phase = 'daze'
    this.p = 0
    this.match = true
    o.dead = false
    o.beaten = true
    o.go('daze')
    o.y = 0
    o.vx = o.vy = 0
    w.go('idle')
    w.y = 0
    if (x0 != null) {
      w.x = w.prevX = x0
      o.x = o.prevX = x1!
    }
    w.face = sign(o.x - w.x)
    o.face = -w.face
    this.shots = []
    this.drops = []
  }

  boxes(side: number) {
    const f = this.f[side],
      d = f.def,
      hits: Box[] = []
    if (d) for (const h of d.hits) if (f.f >= h.from && f.f <= h.to) hits.push(this.blowBox(f, h))
    return {
      hurt: this.hurtBox(f),
      hits,
      grab:
        d?.grab && f.f >= d.at![0] && f.f <= d.at![1]
          ? [
              Math.min(f.x, f.x + f.face * (d.reach || f.d.throwReach)),
              0.6,
              Math.max(f.x, f.x + f.face * (d.reach || f.d.throwReach)),
              1.5,
            ]
          : null,
      shots: [
        ...this.shots.filter((s) => s.side === side).map((s) => [s.x - s.r, s.y - s.r, s.x + s.r, s.y + s.r]),
        ...this.drops
          .filter((s) => s.side === side && s.k >= 0)
          .map((s) => [s.x - s.wide, s.y, s.x + s.wide, s.y + CRANE.tall]),
        ...this.coals.filter((s) => s?.side === side && s.t >= s.lit).map((s) => [s!.x0, 0, s!.x1, 0.12]),
      ],
    }
  }
}
