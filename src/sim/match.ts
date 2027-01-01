import type {
  FighterId,
  LiveShot,
  LiveDrop,
  Statue,
  Coals,
  Kits,
  ScenePlans,
  Phase,
  MatchOptions,
  RunningScene,
} from './types.ts'
import type { EventMap, EventName, Sender } from './events.ts'
import { clamp } from './scalar.ts'
import { BARS } from './limits.ts'
import { Fighter } from './fighter.ts'
import { act } from './act.ts'
import { swingSpeed } from './attack.ts'
import { updateCastings } from './castings.ts'
import { updateCoals } from './coals.ts'
import { exchangeBlows } from './contact.ts'
import { settleRound, runClock, offerFinisher, chooseFinisher } from './ending.ts'
import { readInput } from './input.ts'
import { moveFighter, meetBodies, pushApart, vanish } from './motion.ts'
import { clearProps } from './props.ts'
import { updateShots } from './shots.ts'
import { updateStatues } from './statues.ts'
import { tryThrows, runScene } from './throws.ts'
import { FIGHTERS, CINEMA } from './moves.ts'

interface Fallen {
  f: Fighter
  o: Fighter
  x: number
  y: number
  dir: number
}

type RoundState = Pick<
  Match,
  | 'round'
  | 'stop'
  | 'near'
  | 'shots'
  | 'drops'
  | 'statues'
  | 'coals'
  | 'fallen'
  | 'cinema'
  | 'phase'
  | 'p'
  | 'time'
  | 'sudden'
  | 'late'
  | 'winner'
  | 'match'
  | 'done'
  | 'finisher'
>
const freshRound = (round: number, seconds: number): RoundState => ({
  round,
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
  time: seconds * 60,
  sudden: false,
  late: false,
  winner: -1,
  match: false,
  done: false,
  finisher: null,
})

export class Match {
  declare guidedFinish: boolean
  declare f: [Fighter, Fighter]
  declare fighters: Kits
  declare meets: boolean
  declare near: { by: number; gap: number } | null
  declare ev: Sender
  declare need: number
  declare limit: number
  declare online?: boolean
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
  send<K extends EventName>(name: K, data: EventMap[K]): void {
    this.ev.send(name, data)
  }
  start(n = 1, stay = false): void {
    Object.assign(this, freshRound(n, this.limit))
    this.f.forEach((f, i) => {
      const { x, face, count } = f
      f.reset()
      if (stay) Object.assign(f, { x, prevX: x, face, count })
      f.max = f.hp = f.ghost = Math.round(f.d.hp * this.hpScale[i])
    })
    this.send('round', { n, final: this.need > 1 && this.f.every((f) => f.wins === this.need - 1) })
  }
  again(): void {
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
    clearProps(this)
  }
  closing(): void {
    let ready = this.p > 40
    for (const f of this.f) {
      f.hp = f.ghost = Math.min(f.max, f.hp + Math.ceil(f.max / 80))
      if (f.state !== 'idle' || f.hp < f.max || Math.abs(f.home - f.x) > 0.2) ready = false
    }
    if (ready || this.p > 480) this.start(this.round + 1, true)
  }
  fight(): void {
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
    readInput(this, p, a)
    readInput(this, q, b)
    if (this.stop > 0) {
      this.stop--
      meetBodies(this)
      return
    }
    if (this.cinema) return runScene(this)
    if (this.phase === 'fight' && !this.training) runClock(this)
    if (this.phase === 'ending' && this.match && !this.done) offerFinisher(this)
    if (this.phase === 'daze') chooseFinisher(this)
    if (this.phase === 'between') this.closing()
    act(this, p, q)
    act(this, q, p)
    if (this.phase === 'fight') tryThrows(this, p, q)
    moveFighter(this, p)
    moveFighter(this, q)
    pushApart(this, p, q)
    updateStatues(this)
    if (this.phase !== 'finisher') {
      updateShots(this)
      updateCastings(this)
      updateCoals(this)
    }
    if (this.phase === 'fight' || this.phase === 'daze') exchangeBlows(this, p, q)
    settleRound(this)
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
      f.f += f.stall > 0 ? 0 : swingSpeed(f)
      if (f.invincible > 0) f.invincible--
      if (f.safe > 0) f.safe--
      if (f.ghost > f.hp && f.state !== 'hit' && f.state !== 'float') f.ghost = Math.max(f.hp, f.ghost - 7)
    }
    vanish(this)
    if (this.training)
      for (const f of this.f) {
        if (this.heals && f.free && f.f > 50 && f.hp < f.max) {
          f.hp = f.ghost = f.max
          this.send('heal', { side: f.side })
        }
        if (this.full && f.free) f.meter = BARS
      }
  }
}
