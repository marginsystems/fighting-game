// @ts-nocheck
import { clamp, lerp, smooth } from '../../math.ts'
import { IN, RISE } from '../../sim/limits.ts'
import { walkDistance } from '../stride.ts'
import { WALL, UPRIGHT } from '../../view/driver.ts'
import { HOME } from './home.ts'

const MELT = {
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
const EASY = [0.8, 1, 1, 1],
  FREE = {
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
export function freeOf(s, f, C, t) {
  if (s !== 'attack') return s in FREE ? FREE[s] : EASY
  if (t > first(f.def) + 1) return f.def?.hits?.length > 1 && t < f.def.hits.at(-1).to ? FREE.guard : EASY
  const strikes = C[f.move]?.strikes || [],
    arm = (side) => (strikes.length && !strikes.some((n) => n.startsWith(side) && /Hand|Arm/.test(n)) ? 0.8 : 0)
  return [0, 0.5, arm('Left'), arm('Right')]
}
export function cheers(m, i, again, scenes = true) {
  if (m.winner !== i || again?.due) return false
  const o = m.f[1 - i]
  if (m.match) return !scenes && m.phase === 'ending' && m.done && m.p > (m.late ? 60 : 100)
  return m.phase === 'between' || (m.phase === 'ending' && (o.state === 'down' ? o.f > 12 : m.late && m.p > 30))
}
const pickOne = (list, n) => (Array.isArray(list) ? n % list.length : 0)

export function choose(h, f, a, df, foe, freeze = 0) {
  const t = Math.max(0, lerp(f.pf, f.f, a) - 1),
    s = f.state,
    C = h.anim.clips,
    out = { name: 'idle', t, key: s, blend: MELT[s] ?? 5, how: 'floor' },
    x = lerp(f.prevX, f.x, a)
  let y = lerp(f.prevY, f.y, a),
    low = 0
  h.clock += df
  if (h.stateKey !== s + f.count) {
    const attack = s === 'attack' ? C[f.move] : null
    const follow =
      (h.out === 'hit' && s === 'crouch') ||
      (h.out === 'rise' && (s === 'walk' || attack?.afterRise)) ||
      (h.out === 'attack' && h.last === 'dA' && attack?.afterLow)
    if (h.seen === false) h.out = null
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
    h.rest = h.was === 'attack' && h.homing === undefined ? C[h.last]?.rest || 0 : 0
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
  const gone = (x - h.from) * f.face
  if (freeze > 0 && (s === 'guard' || s === 'hit' || s === 'float')) {
    const guard = s === 'guard'
    h.give = lerp(h.give, guard ? 5 : 2.7, 1 - Math.exp(-freeze * (guard ? 30 : 24)))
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
      if (h.was !== 'walk' || h.seen === false) h.cycle = 0
      else if (h.walkClip !== c.name) h.cycle = 1 + 13 / 168 - h.cycle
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
    case 'attack':
      if (f.stall > 0 && (freeze > 0 || df === 0)) {
        h.give += freeze
        out.t = lerp(f.seen, t, smooth(0.025, 0.15, h.give))
        out.reactionStep = freeze * 30
      }
      out.name = f.move
      out.key = f.move + f.count
      out.blend = clamp(first(f.def) * 0.62, h.was === 'attack' ? 4 : 3.2, 8)
      if (C[f.move]?.recover && t >= C[f.move].recover) {
        out.name = out.key = 'idle'
        out.t = h.clock
        out.blend = f.def.total - C[f.move].recover
        out.contact = true
        break
      }
      {
        const deep = f.input & IN.D ? 1 : 0,
          on = h.homing === f.count,
          to = f.def?.air || y > 0.02 || f.stall > 0 ? null : HOME[f.kit]?.[f.move]?.[deep]
        if (on || (to && t >= to[0])) {
          if (!on) {
            h.homing = f.count
            h.clock = to[2] + t - to[0]
          }
          out.name = deep ? 'crouchIdle' : 'idle'
          out.key = deep ? 'crouch' : 'idle'
          out.t = h.clock
          out.blend = on ? HOMING : to[1]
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
    case 'guard':
      out.t += early
      out.name = f.crouched ? 'guardLow' : 'guard'
      out.key = 'guard' + f.count
      break
    case 'hit': {
      const kind = f.crouched
          ? 'hitCrouch'
          : f.level === 'low'
            ? 'hitLow'
            : f.level === 'high'
              ? f.rising
                ? 'hitUp'
                : f.heavy > 1
                  ? 'hitHigh2'
                  : 'hitHigh'
              : f.heavy > 1
                ? 'hitMid2'
                : 'hitMid',
        all = Math.max(8, f.stunAll || 20)
      out.name = kind + ':' + pickOne(h.anim.score[kind], f.count)
      out.key = 'hit' + f.count
      const [from, full, end] = C[out.name].hit,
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
      out.name = h.fell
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
      if (h.enter !== undefined && C.enter && h.enter <= C.enter.end && h.anim.takes[h.anim.score.enter.take]) {
        out.name = out.key = 'enter'
        out.t = h.enter
        h.cheers = true
        return out
      }
      if (h.won > 0 && C.won && (h.champion || h.won <= C.won.end) && h.anim.takes[h.anim.score.won.take]) {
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
    if (h.out === 'attack') out.blend = Math.min(20, out.blend + 3 + h.rest * 1.3)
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
  out.free = freeOf(s, f, C, t)
  out.wind = [f.vx * f.face, f.vy]
  out.how = c.how || (y > 0.02 ? 'air' : 'floor')
  out.y = y
  out.gone = gone
  if (c.way?.rules) out.gone = gone
  h.was = s
  h.high = y > 0.02
  if (s === 'attack') h.last = f.move
  void foe
  return out
}
const HOMING = 12
const ROLL = 14
const lying = (h, f) =>
  h.body?.where && (h.body.where('head')[0] - h.body.where('root')[0]) * f.face > -0.3 ? 'thrown' : 'float'
const first = (d) => d?.hits?.[0]?.from ?? d?.at?.[1] ?? d?.shots?.[0]?.at ?? 6
const arc = (f, y) =>
  clamp(
    f.vy > 0
      ? 50 * (1 - f.vy / f.d.jump)
      : 50 - (50 * f.vy) / Math.max(0.5, Math.sqrt(f.vy * f.vy + 2 * f.d.gravity * Math.max(0, y))),
    0,
    100,
  )
const landing = (f) => (f.hard || f.lag > 8 ? 'landHard' : 'land')
const falls = (f, y, t) =>
  y > 0 &&
  f.vy < 0 &&
  f.def?.air &&
  !f.def.dive &&
  !f.def.quake &&
  !f.def.rise &&
  t > (f.def.hits?.at(-1)?.to ?? f.def.shots?.at(-1)?.at ?? Infinity)
const left = (f, y) => ((f.vy + Math.sqrt(f.vy * f.vy + 2 * f.d.gravity * y)) / f.d.gravity) * 60
