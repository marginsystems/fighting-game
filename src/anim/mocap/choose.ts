import type { Fighter } from '../../sim/fighter.ts'
import type { Match } from '../../sim/match.ts'
import type { FighterState, Move } from '../../sim/types.ts'
import type { Player } from './player.ts'
import type { Stride } from '../stride.ts'
import type { Freedom, PlayTake, Score } from './types.ts'
import { clamp, lerp, smooth } from '../../math.ts'
import { IN, RISE } from '../../sim/limits.ts'
import { walkDistance, WALL, UPRIGHT } from '../stride.ts'
import { HOME } from './home.ts'
import { calmed, replants } from './steady.ts'
import { caught, carryOn, chained, reels, reelOf, LEAVING, drawn, drawnTo, RISING } from './carry.ts'

export interface TakeState extends Stride {
  anim: Pick<Player, 'clips' | 'score' | 'takes'>
  clock: number
  cycle: number
  body?: { where(bone: string): number[] }
  stateKey?: string
  out?: FighterState | null
  was?: FighterState
  last?: string
  lastId?: string | null
  freshIdle?: boolean
  entry?: number
  tuck?: boolean
  compass?: boolean
  rose?: boolean
  high?: boolean
  rest?: number
  homing?: number
  stood?: boolean
  again?: boolean
  hop?: { t: number; all: number } | null
  from?: number
  give?: number
  carried?: number
  overrun?: number
  reeled?: number
  left?: number
  drawn?: number
  fell?: 'floatDown' | 'floatSpin' | 'floatTrip' | 'float' | 'thrown'
  bounce?: number
  walkClip?: string
  land?: Pick<PlayTake, 'name' | 'key' | 't'>
  enter?: number
  cheers?: boolean
  won?: number
  champion?: boolean
}

export interface Choose extends PlayTake {
  blend: number
  reactionStep?: number
  gone?: number
}

const MELT: Partial<Record<FighterState, number>> = {
  idle: 10,
  walk: 8,
  crouch: 9,
  squat: 4,
  jump: 6,
  land: 7,
  dash: 5,
  backdash: 4,
  guard: 3.5,
  hit: 1.2,
  float: 1.5,
  wall: 2,
  down: 5,
  rise: 6,
  daze: 14,
  attack: 3,
}
const EASY: Freedom = [0.8, 1, 1, 1],
  FREE: Record<string, Freedom | null> = {
    walk: [0.5, 1, 1, 1],
    squat: [0, 0.5, 1, 1],
    jump: [0.5, 1, 1, 1],
    dash: [0.4, 0.8, 1, 1],
    backdash: [0.4, 0.8, 1, 1],
    guard: [0, 0.2, 0, 0],
    hit: [0.2, 0.2, 1, 1],
    float: [0.2, 0.8, 1, 1],
    wall: [0, 0.4, 0.7, 0.7],
    down: [0, 0.5, 0.8, 0.8],
    held: null,
    cinema: null,
  }
export function freeOf(s: FighterState, f?: Pick<Fighter, 'def' | 'move'>, C?: Player['clips'], t = 0): Freedom | null {
  if (s !== 'attack') return s in FREE ? FREE[s] : EASY
  if (!f || !C || !f.move) return EASY
  const hits = f.def?.hits
  if (t > first(f.def) + 1) return hits && hits.length > 1 && t < hits[hits.length - 1].to ? FREE.guard : EASY
  const strikes = C[f.move]?.strikes || [],
    arm = (side: string) =>
      strikes.length && !strikes.some((n: string) => n.startsWith(side) && /Hand|Arm/.test(n)) ? 0.8 : 0
  return [0, 0.5, arm('Left'), arm('Right')]
}
type Round = Pick<Match, 'phase' | 'winner' | 'match' | 'late' | 'p' | 'done'> & { f: Pick<Fighter, 'state' | 'f'>[] }
export function cheers(m: Round, i: number, again?: { due: boolean } | null, scenes = true): boolean {
  if (m.winner !== i || again?.due) return false
  const o = m.f[1 - i]
  if (m.match) return !scenes && m.phase === 'ending' && m.done && m.p > (m.late ? 60 : 100)
  return m.phase === 'between' || (m.phase === 'ending' && (o.state === 'down' ? o.f > 12 : m.late && m.p > 30))
}
const pickOne = (list: Score[string], n: number) => (Array.isArray(list) ? n % list.length : 0)

function available(player: TakeState['anim'], name: string): boolean {
  const cue = player.score[name]
  return !!cue && !Array.isArray(cue) && !!player.takes[cue.take]
}

export function choose(h: TakeState, f: Fighter, a: number, df: number, foe?: Fighter, freeze = 0): Choose {
  const t = Math.max(0, lerp(f.pf, f.f, a) - 1),
    s = f.state,
    C = h.anim.clips,
    out: Choose = { name: 'idle', t, key: s, blend: MELT[s] ?? 5, how: 'floor' },
    x = lerp(f.prevX, f.x, a)
  let y = lerp(f.prevY, f.y, a),
    low = 0
  h.clock += df
  if (h.stateKey !== s + f.count) {
    const attack = s === 'attack' && f.move ? C[f.move] : null
    const follow =
      (h.out === 'hit' && s === 'crouch') ||
      (h.out === 'rise' && (s === 'walk' || attack?.afterRise)) ||
      (h.out === 'attack' && h.last === 'dA' && attack?.afterLow)
    if (h.seen === false) h.out = null
    if (h.seen === false) h.reeled = h.left = h.drawn = undefined
    else if (h.was !== 'idle' || !h.freshIdle || !follow) h.out = h.was
    h.entry = undefined
    h.tuck = s === 'squat' && h.out === 'attack' && h.lastId === 'dC' && f.kit === 'sable' && df >= 1.5
    h.compass = false
    if (attack) {
      if (h.out === 'rise') h.entry = attack.afterRise
      if (h.out === 'attack' && h.last === 'dA') h.entry = attack.afterLow
      if (h.out === 'attack' && h.lastId === 'dB') h.entry = attack.afterSweep
      h.compass = h.out === 'attack' && h.lastId === 'C' && f.kit === 'wren' && f.id === 'S+'
      h.lastId = f.id
      if (h.out === 'jump' || h.out === 'squat') h.entry = attack.afterJump
    }
    h.rose = s === 'idle' && h.high && (h.was === 'jump' || h.was === 'attack')
    h.rest = h.was === 'attack' && h.homing === undefined && h.last ? C[h.last]?.rest || 0 : 0
    h.homing = undefined
    h.stood = h.was === 'cinema'
    h.again = s === 'float' && h.was === 'float'
    h.hop =
      C.hop && s === 'jump' && h.was === 'attack' && h.last?.startsWith('jS') && f.vy > 0
        ? { t: t - 1, all: Math.max(20, ((f.vy + Math.sqrt(f.vy * f.vy + 2 * f.d.gravity * y)) / f.d.gravity) * 60) }
        : null
    h.stateKey = s + f.count
    h.from = f.prevX
    h.give = 0
    h.carried = h.overrun = 0
    h.fell =
      s === 'float'
        ? f.kick
          ? 'floatDown'
          : f.spun
            ? 'floatSpin'
            : f.level === 'low'
              ? 'floatTrip'
              : 'float'
        : s === 'down' && h.stood
          ? lying(h, f)
          : h.fell
  }
  if (s === 'idle') h.freshIdle = f.f <= 1
  const gone = (x - (h.from ?? f.prevX)) * f.face
  if (freeze > 0 && (s === 'guard' || s === 'hit' || s === 'float')) {
    const guard = s === 'guard'
    h.give = lerp(h.give ?? 0, guard ? 5 : 2.7, 1 - Math.exp(-freeze * (guard ? 30 : 24)))
    out.reactionStep = freeze * (guard ? 60 : 36)
    out.contact = true
    if (guard) out.blend = 2.5
  }
  const early = (h.give || 0) * (1 - clamp(t / 14))
  if (s !== 'float' || !f.bounced) h.bounce = 0
  const distance = walkDistance(h, f, x, df)
  switch (s) {
    case 'walk': {
      const c = C[f.walkDir > 0 ? 'walkF' : 'walkB']
      if (h.was !== 'walk' || h.seen === false) h.cycle = c.gait?.[0] ?? 0
      else if (h.walkClip !== c.name) h.cycle = 1 + (c.gait?.[1] ?? 13 / 168) - h.cycle
      h.walkClip = c.name
      h.cycle = (h.cycle + distance / Math.max(0.05, Math.abs(c.way.long))) % 1
      out.name = c.name
      out.key = c.name
      out.pic = h.cycle * (c.take.n - 1)
      break
    }
    case 'crouch':
      out.name = 'crouchIdle'
      out.t = h.clock
      break
    case 'squat':
      out.name = 'squat'
      out.t = lerp(f.pf, f.f, a)
      out.contact = true
      break
    case 'jump':
      if (h.hop) {
        out.name = 'hop'
        out.key = 'hop' + f.count
        out.t = clamp(((t - h.hop.t) / h.hop.all) * 100, 0, 100)
        out.blend = 4
        break
      }
      out.name = f.jumpX > 0 ? 'jumpF' : f.jumpX < 0 ? 'jumpB' : 'jumpN'
      out.t = arc(f, y)
      if (h.out === 'squat') {
        out.blend = 3
        out.contact = true
      }
      break
    case 'land':
      if (h.stood) {
        out.key = 'idle'
        out.t = h.clock
        break
      }
      h.land = { name: landing(f), key: 'land' + f.count, t }
      out.name = h.land.name
      out.key = h.land.key
      break
    case 'dash':
    case 'backdash': {
      out.name = s
      const c = C[s],
        all = f.d[s === 'dash' ? 'dashF' : 'backF']
      out.t = (t / all) * c.end
      break
    }
    case 'attack': {
      if (!f.move) break
      if (f.stall > 0 && (freeze > 0 || df === 0)) {
        h.give = (h.give ?? 0) + freeze
        out.t = lerp(f.seen, t, smooth(0.025, 0.15, h.give))
        out.reactionStep = freeze * 30
      }
      if (caught(f, foe)) out.t = carryOn(h, f, t, out.t, df)
      else if (h.carried) out.t = Math.max(out.t, h.carried)
      out.name = f.move
      out.key = f.move + f.count
      if (f.def?.then && !f.def.hits.length && freeze > 0) {
        h.give = (h.give ?? 0) + freeze * 12
        out.reactionStep = freeze * 40
      }
      if (f.def?.then && !f.def.hits.length) out.t = t + (h.give || 0) * (1 - clamp(t / f.def.then[0]))
      out.blend = clamp(first(f.def) * 0.62, h.was === 'attack' ? 4 : 3.2, 8)
      const recover = C[f.move]?.recover
      if (recover && t >= recover && f.def) {
        out.name = out.key = 'idle'
        out.t = h.clock
        out.blend = f.def.total - recover
        out.contact = true
        break
      }
      {
        const deep = f.input & IN.D ? 1 : 0,
          on = h.homing === f.count,
          to = f.def?.air || y > 0.02 || f.stall > 0 ? null : HOME[f.kit]?.[f.move]?.[deep]
        if (on || (to && t >= to[0])) {
          if (!on && to) {
            h.homing = f.count
            h.clock = to[2] + t - to[0]
          }
          out.name = deep ? 'crouchIdle' : 'idle'
          out.key = deep ? 'crouch' : 'idle'
          out.t = h.clock
          out.blend = on || !to ? HOMING : to[1]
          out.contact = true
          break
        }
      }
      if (falls(f, y, t)) {
        const n = left(f, y)
        if (n < 9) {
          out.name = 'reach'
          out.key = 'reach' + f.count
          out.t = 9 - n
          out.blend = clamp(n, 3, 7)
        }
      }
      break
    }
    case 'guard':
      out.t += early
      out.name = f.crouched ? 'guardLow' : 'guard'
      out.key = 'guard' + f.count
      break
    case 'hit': {
      const kind = chained(f, foe)
          ? 'hitHigh'
          : f.crouched
            ? 'hitCrouch'
            : f.level === 'low'
              ? 'hitLow'
              : f.level === 'high'
                ? f.heavy > 1
                  ? 'hitHigh2'
                  : 'hitHigh'
                : f.heavy > 1
                  ? 'hitMid2'
                  : 'hitMid',
        all = Math.max(8, f.stunAll || 20)
      out.name = kind + ':' + pickOne(h.anim.score[kind], f.count)
      out.key = 'hit' + f.count
      const hit = C[out.name].hit
      if (!hit) throw new Error(`Missing reaction frames for ${out.name}`)
      const [from, full, end] = hit,
        peak = f.heavy ? full : lerp(from, full, 0.62)
      const u = t + early
      out.pic =
        u < 4
          ? lerp(from, peak, smooth(-1.5, 4, u))
          : f.heavy
            ? peak + (u - 4) * clamp((end - peak) / (all - 4), 0.28, 0.62)
            : lerp(peak, from, smooth(5, all, u))
      break
    }
    case 'float': {
      if (reels(h, f, foe, t, freeze)) {
        out.name = 'hitHigh2:' + pickOne(h.anim.score.hitHigh2, f.count)
        out.key = 'reel' + f.count
        const hit = C[out.name]?.hit
        if (hit) out.pic = lerp(hit[0], hit[1], reelOf(h.give ?? 0))
        y = 0
        break
      }
      if (drawn(h, f, foe, freeze)) {
        out.name = 'hitHigh:' + pickOne(h.anim.score.hitHigh, f.count)
        out.key = 'drawn' + f.count
        out.pic = C[out.name]?.hit?.[1]
        out.blend = RISING
        y = drawnTo(foe, y)
        break
      }
      out.name = h.fell ?? 'float'
      out.key = 'float' + f.count
      const pull = f.d.gravity * (0.92 + Math.min(0.6, (f.juggle || 0) * 0.06)),
        vy = f.vy + (pull * (1 - a)) / 60,
        end = Math.max(0.5, Math.sqrt(vy * vy + 2 * pull * Math.max(0, y)))
      out.t = vy > 0 ? 50 * (1 - vy / Math.max(f.vy0, 0.5)) : 50 + 50 * Math.min(1, -vy / end)
      out.fell = clamp((f.vy0 - vy) / (f.vy0 + end), 0, 1)
      if (f.off || f.bounced) {
        out.t = Math.max(out.t, 46)
        out.blend = 6
      }
      if (f.bounced) {
        h.bounce ||= f.count
        if (h.bounce === f.count) {
          out.t = 100 - 14 * (f.vy > 0 ? 1 - f.vy / Math.max(f.vy0, 0.5) : clamp(y / Math.max(f.top, 0.05), 0, 1))
          out.key += 'b'
        }
      }
      out.t = clamp(out.t + early * 2.4, 0, 100)
      if (h.reeled === f.count) out.blend = LEAVING
      if (h.again) {
        out.t = lerp(40, 100, out.t / 100)
        out.blend = 3
      }
      break
    }
    case 'wall':
      out.name = 'wall'
      if (h.out === 'float') {
        out.blend = WALL
        low = UPRIGHT
      }
      break
    case 'down':
      out.name = h.fell === 'floatSpin' ? 'downFront' : h.fell === 'floatTrip' && C.downTrip ? 'downTrip' : 'down'
      break
    case 'rise': {
      const rolls = h.fell === 'thrown',
        front = (rolls || h.fell === 'floatSpin') && h.anim.takes?.up_stomach
      out.name = front ? 'riseFront' : 'rise'
      out.t = (t / RISE) * C[out.name].end
      if (front && rolls) {
        out.blend = ROLL
        out.t = (Math.max(0, t - ROLL / 2) / (RISE - ROLL / 2)) * C.riseFront.end
      }
      break
    }
    case 'daze':
      out.name = 'daze'
      out.t = h.clock
      break
    case 'held':
    case 'cinema':
      out.name = s
      out.t = h.clock
      break
    default:
      if (h.rose) {
        h.out = 'land'
        h.land = { name: landing(f), key: 'land' + f.count, t: 2 }
      }
      if (h.out === 'land' && h.land && h.land.t + 1 + t < C[h.land.name].end) {
        out.name = h.land.name
        out.key = h.land.key
        out.t = h.land.t + 1 + t
        break
      }
      if (h.enter !== undefined && C.enter && h.enter <= C.enter.end && available(h.anim, 'enter')) {
        out.name = out.key = 'enter'
        out.t = h.enter
        h.cheers = true
        return out
      }
      if (
        h.won !== undefined &&
        h.won > 0 &&
        C.won?.stay &&
        (h.champion || h.won <= C.won.end) &&
        available(h.anim, 'won')
      ) {
        const [from, to] = C.won.stay
        out.name = 'won'
        out.key = 'won' + f.count
        out.blend = 12
        out.t = h.champion && h.won > to ? (from + to) / 2 + ((to - from) / 2) * Math.cos((h.won - to) * 0.03) : h.won
        break
      }
      out.key = 'idle'
      out.t = h.clock
  }
  if (s !== 'attack' && (out.key === 'idle' || s === 'walk' || s === 'crouch')) {
    if (h.out === 'attack') out.blend = Math.min(20, out.blend + 3 + (h.rest ?? 0) * 1.3)
    else if (h.out === 'hit' || h.out === 'guard') out.blend += 4
    else if (h.out === 'dash' || h.out === 'backdash') out.blend += 6
    else if (h.out === 'land') out.blend += 4
  }
  const c = C[out.name] || C.idle
  if (c.blend) {
    out.blend = c.blend
    out.contact = true
  }
  if (s === 'crouch' ? h.out !== 'guard' : (s === 'idle' || s === 'walk') && h.out !== 'guard' && h.out !== 'hit')
    out.contact = true
  if (h.out === 'rise' && (out.key === 'idle' || s === 'walk') && C.rise?.settle) {
    out.blend = C.rise.settle
    out.contact = true
  }
  if (C.walkF?.gait && ((s === 'walk' && h.out === 'idle') || (out.key === 'idle' && h.out === 'walk')))
    out.steps = true
  if (C.idle?.steady && replants(out.key, h.out)) out.steps = true
  if (h.tuck) out.tuck = true
  if (h.compass && out.name === f.move && out.t < first(f.def)) {
    out.pic = c.map((first(f.def) + out.t) / 2)
    out.contact = true
  }
  if (h.entry !== undefined && out.name === f.move) {
    const strike = first(f.def)
    if (out.t < strike) {
      out.pic = Math.max(h.entry, c.map(out.t))
      if (h.out !== 'squat') {
        out.blend = strike
        out.contact = true
      }
    } else out.atStrike = true
  }
  if (h.cheers && out.name !== 'won') out.blend = Math.max(out.blend, 16)
  h.cheers = out.name === 'won'
  if (low) y = Math.max(0, y - low)
  out.free = calmed(freeOf(s, f, C, t), C.idle?.steady)
  out.wind = [f.vx * f.face, f.vy]
  out.how = c.how || (y > 0.02 ? 'air' : 'floor')
  out.y = y
  out.gone = gone
  h.was = s
  h.high = y > 0.02
  if (s === 'attack' && f.move) h.last = f.move
  return out
}
const HOMING = 12
const ROLL = 14
const lying = (h: TakeState, f: Fighter) =>
  h.body?.where && (h.body.where('head')[0] - h.body.where('root')[0]) * f.face > -0.3 ? 'thrown' : 'float'
const first = (d: Move | null) => d?.hits?.[0]?.from ?? d?.at?.[1] ?? d?.shots?.[0]?.at ?? 6
const arc = (f: Fighter, y: number) =>
  clamp(
    f.vy > 0
      ? 50 * (1 - f.vy / f.d.jump)
      : 50 - (50 * f.vy) / Math.max(0.5, Math.sqrt(f.vy * f.vy + 2 * f.d.gravity * Math.max(0, y))),
    0,
    100,
  )
const landing = (f: Fighter) => (f.hard || f.lag > 8 ? 'landHard' : 'land')
const falls = (f: Fighter, y: number, t: number) =>
  y > 0 &&
  f.vy < 0 &&
  f.def?.air &&
  !f.def.dive &&
  !f.def.quake &&
  !f.def.rise &&
  t > (f.def.hits?.at(-1)?.to ?? f.def.shots?.at(-1)?.at ?? Infinity)
const left = (f: Fighter, y: number) => ((f.vy + Math.sqrt(f.vy * f.vy + 2 * f.d.gravity * y)) / f.d.gravity) * 60
