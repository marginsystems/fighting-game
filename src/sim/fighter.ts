import type { Level, FighterId, MoveId, Facing, Move, Kit, Kits, FighterState, Stroke } from './types.ts'
import { EDGE } from './limits.ts'
import { FIGHTERS, STYLE } from './moves.ts'

export type ButtonKey = 'A' | 'B' | 'C' | 'S' | 'T' | 'G'
type Press = [key: ButtonKey, at: number, held: number]

export const footing = (f: Fighter): number => Math.min(0.3, f.d.wide + 0.06)
export const comesOut = (f: Fighter, o: Fighter): number => {
  const x = o.x - o.face * f.def!.behind!
  return Math.abs(x) > EDGE ? o.x + o.face * f.def!.behind! : x
}
export const away = (f: Fighter): boolean => {
  const g = f.state === 'attack' && f.def?.gone
  return !!g && f.f >= g[0] && f.f < g[1]
}

type RoundState = Omit<
  Fighter,
  'who' | 'kit' | 'side' | 'd' | 'wins' | 'meter' | 'count' | 'home' | 'air' | 'free' | 'def' | 'go' | 'reset'
>
function freshRound(side: number, hp: number): RoundState {
  const s = side ? 1 : -1
  return {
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
    hp: hp,
    max: hp,
    ghost: hp,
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
    turned: false,
    learned: [],
  }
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
  declare learned: MoveId[]
  constructor(id: FighterId, side: number, table: Kits = FIGHTERS) {
    this.who = STYLE[id] ?? id
    this.kit = table[id] ? id : this.who
    this.side = side
    this.d = table[this.kit]
    this.wins = 0
    this.meter = 0
    this.count = 0
    this.home = 0
    this.reset()
  }
  reset(): void {
    Object.assign(this, freshRound(this.side, this.d.hp))
  }
  get air(): boolean {
    return this.y > 0 || this.state === 'jump' || this.state === 'float'
  }
  get free(): boolean {
    return this.state === 'idle' || this.state === 'walk' || this.state === 'crouch'
  }
  get def(): Move | null {
    const d = this.id ? this.d.moves[this.id] : null
    return this.links === 4 && d?.charged ? d.charged : d
  }
  go(state: FighterState, extra?: Partial<Fighter>): this {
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
