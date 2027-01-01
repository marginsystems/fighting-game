import type { FrameData } from '../sim/frames.ts'
import type { LevelSettings, Behaviors } from './ai-profiles.ts'
interface Habits {
  jump: number
  low: number
  throw: number
  block: number
  crouch: number
  shoot: number
  on: number
  press: number
}
interface StoneRead {
  of: Statue | null
  minds: boolean
  judged: number
  used: number
}
interface FireRead {
  of: Coals | null
  minds: boolean
  left: Coals | null
}
import type { Fighter } from '../sim/fighter.ts'
import type { Match } from '../sim/match.ts'
import type { Coals, CoalsPlan, Hit, Level, LiveDrop, Move, Shot, Span, Statue } from '../sim/types.ts'
import { IN, EDGE, NEAR, STATUE, reaches } from '../sim/limits.ts'
import { footing } from '../sim/fighter.ts'
import { keysOf, frameData } from '../sim/frames.ts'
import { chance, type Chance } from '../math.ts'
import { CATCH, HABITS, LEAN, LEAN_FREE, skill, type PickList } from './ai-profiles.ts'

export type Arena = Pick<Match, 'shots' | 'drops' | 'phase' | 'p' | 'winner'> &
  Partial<Pick<Match, 'training' | 'sudden' | 'time' | 'meets' | 'f' | 'fighters' | 'statues' | 'coals'>>

interface Observation extends Pick<
  Fighter,
  'state' | 'id' | 'f' | 'count' | 'x' | 'y' | 'vx' | 'vy' | 'lag' | 'meter' | 'stone'
> {
  low: boolean
}

interface Danger {
  key: number | string
  level: Level
  t: number
  shot?: Shot
  far?: number
  drop?: LiveDrop
  id?: string
  floor?: CoalsPlan
  hands?: boolean
  haul?: boolean
  air?: boolean
}

interface Situation {
  me: Fighter
  foe: Fighter
  m: Arena
  now: number
  again: number
  last: string | null
  gap: number
  fwd: number
  back: number
  seen: Observation
  danger: Danger | null
  late: number
  rut: string | null
  mixed: boolean
  wall: number
  foeWall: number
  mine: boolean
  ahead: number | null
  fire: Span | null
  wild: number
  squat: boolean
}

interface Repetition {
  id: string | null
  n: number
  mixed: number
  last: string | null
  still: number
  rest: number
  hot: boolean
  did: string[]
  count: number
  at: number
}

const SLOW = 0.015,
  ANYWAY = 0.1
const HASTE = 16,
  REST = 60

interface Senses {
  Z: LevelSettings
  W: Behaviors
  c: Situation
  works: Record<string, number>
  habit: Habits
  met: Record<string, number>
  keys: (id: string) => number
  move: (f: Fighter, id: string) => Move
  data: (f: Fighter, id: string) => FrameData
  pick: (list: PickList) => string
  between: (a: number, b: number) => number
  skin: (f: Fighter) => number
  range: (f: Fighter, o: Fighter, id: string) => number
  look: (me: Fighter, foe: Fighter, m: Arena) => void
  stone: StoneRead
  fire: FireRead
  onIt: () => boolean
  barred: () => boolean
  goesOver: () => boolean
  intoIt: (d: Move) => boolean
  rut: Repetition
  wit: () => boolean
  out: (d: Move) => number
  flies: (d: Move) => number
  due: () => number
  goes: (id: string) => string | null
  facing: (id: string) => number
  openings: (t: number, id?: string) => string[]
  tidy: (k: number) => number
  over: (id: string, low?: boolean) => boolean | undefined
}
export function createSenses(
  me: Fighter,
  foe: Fighter,
  m: Arena,
  seed: number,
  step: number,
  style: string,
  alert: boolean,
  r: Chance,
): Senses {
  const own = chance(seed + 77),
    Z = skill(step, me.kit, m.meets ? LEAN_FREE : LEAN, style),
    W = HABITS[me.kit],
    reach: Record<string, number> = {}
  let wasCount = -1,
    wasWay = 0,
    noise = 0
  const ring: Observation[] = Array.from({ length: 48 }, () => ({
    state: 'idle',
    id: null,
    f: 0,
    count: 0,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    low: false,
    lag: 0,
    meter: 0,
    stone: false,
  }))
  const c: Situation = {
    me,
    foe,
    m,
    now: 0,
    again: 0,
    wall: 0,
    foeWall: 0,
    mine: false,
    ahead: null,
    fire: null,
    wild: 0,
    squat: false,
    last: null,
    gap: 0,
    fwd: 0,
    back: 0,
    seen: ring[0],
    danger: null,
    late: 0,
    rut: null,
    mixed: false,
  }
  const works: Record<string, number> = {},
    habit = { jump: 0.1, low: 0.3, throw: 0.1, block: 0.3, crouch: 0.5, shoot: 0.1, on: 0.4, press: 0.3 },
    met: Record<string, number> = {}
  const tapped = [0, -99, -99, 0]
  const keys = (id: string) => keysOf(id, c.me.face),
    move = (f: Fighter, id: string) => f.d.moves[id],
    data = (f: Fighter, id: string) => frameData(f.kit, id, c.m),
    pick = (list: PickList) => list.find(([p]) => p === 1 || r() < p)![1],
    between = (a: number, b: number) => Math.floor(a + (b - a + 1) * r())
  const skin = (f: Fighter) => (c.m?.meets ? f.d.front! + NEAR : f.d.wide * 1.15)
  const range = (f: Fighter, o: Fighter, id: string) => {
    const k = f.kit + id
    if (reach[k]) return reach[k]
    const d = move(f, id)
    let far = d.grab ? d.reach || f.d.throwReach : 0
    if (d.grab) for (const [a, b, v] of d.drive || []) far += (Math.max(0, Math.min(b, d.at![1]) - a) * v) / 60
    for (const h of d.hits) {
      let x = h.box[2] + (d.step || 0)
      for (const [a, b, v] of d.drive || []) x += (Math.max(0, Math.min(b, h.to) - a) * v) / 60
      far = Math.max(far, x + skin(o))
    }
    if (d.shots.length) far = Math.max(far, d.shots[0].x + d.shots[0].v * d.shots[0].life)
    if (d.drops) far = 9
    return (reach[k] = far)
  }

  function look(me: Fighter, foe: Fighter, m: Arena) {
    c.now++
    c.me = me
    c.foe = foe
    c.m = m
    const before = ring[(c.now + 47) % 48],
      frozen = foe.f === before.f && foe.count === before.count,
      e = ring[c.now % 48]
    e.state = foe.state
    e.id = foe.id
    e.f = foe.f
    e.count = foe.count
    e.x = foe.x
    e.y = foe.y
    e.vx = foe.vx
    e.vy = foe.vy
    e.low = foe.state === 'crouch' || ((foe.state === 'guard' || foe.state === 'hit') && foe.crouched)
    e.lag = foe.lag
    e.meter = foe.meter
    e.stone = !!foe.stone
    const known = c.last ? met[c.last] || 0 : 0
    c.late = Z.delay + Math.max(-2, noise - Math.min(4, known * Z.learn))
    c.seen = ring[(c.now - Math.min(c.now - 1, Math.round(c.late)) + 48) % 48]
    c.gap = Math.abs(foe.x - me.x)
    c.fwd = foe.x > me.x ? IN.R : IN.L
    c.back = foe.x > me.x ? IN.L : IN.R
    c.wall = EDGE - me.x * (foe.x > me.x ? -1 : 1)
    c.foeWall = EDGE - foe.x * (foe.x > me.x ? 1 : -1)
    ashes()
    marble()
    embers()
    const s = c.seen,
      way = me.input & 3
    if (way && way !== wasWay) tapped[way] = c.now
    wasWay = way
    if (s.count !== wasCount) {
      wasCount = s.count
      noise = Math.floor(own() * 6) - 2
      const p = 0.12 + 0.1 * Z.learn,
        note = (k: keyof typeof habit, on: boolean) => {
          habit[k] += ((on ? 1 : 0) - habit[k]) * p
        }
      if (s.state === 'attack' && s.id) {
        c.last = s.id
        met[s.id] = Math.min(8, (met[s.id] || 0) + 1)
        note('low', move(foe, s.id).hits[0]?.level === 'low')
        note('throw', !!move(foe, s.id).grab)
        note('jump', false)
        note('shoot', !!move(foe, s.id).shots.length || !!move(foe, s.id).drops)
      }
      if (s.state === 'jump') {
        note('jump', true)
        note('shoot', false)
      }
      if (s.state === 'guard') {
        note('block', true)
        note('crouch', s.low)
      }
      if (s.state === 'hit') note('block', false)
      notice(s)
    } else if ((s.state === 'idle' || s.state === 'crouch' || s.state === 'walk') && ++rut.still > REST) {
      c.rut = rut.id = null
      rut.n = rut.mixed = 0
    }
    if (c.gap < 2 && !frozen) habit.press += ((s.state === 'attack' ? 1 : 0) - habit.press) * 0.012 * Z.learn
    c.wild = Math.max(0, habit.press - 0.42) * Z.learn
    c.danger = threat(s)
  }
  const hunch = { count: -1, knows: false, fwd: 0 }
  function ashes() {
    const { me, foe } = c,
      g = foe.state === 'attack' && foe.def?.gone
    if (!g) return
    if (hunch.count !== foe.count) {
      hunch.count = foe.count
      hunch.fwd = c.fwd
      const dir = c.fwd === IN.R ? 1 : -1,
        room = EDGE + dir * me.x > foe.def.behind!
      hunch.knows = !room || own() < Math.min(0.94, 0.08 + 0.13 * step + 0.09 * (met.bS || 0) * Z.learn)
    }
    if (foe.f < g[0] || foe.f >= g[1] + c.late) return
    const same = !hunch.knows || EDGE + (hunch.fwd === IN.R ? 1 : -1) * me.x <= foe.def.behind!
    c.fwd = same ? hunch.fwd : IN.L + IN.R - hunch.fwd
    c.back = IN.L + IN.R - c.fwd
  }
  const stone: StoneRead = {
    of: null,
    minds: false,
    judged: -1,
    used: -999,
  }
  function marble() {
    const { me, foe, m } = c,
      s = m?.statues?.[1 - me.side] || null
    c.mine = !!m?.statues?.[me.side]
    c.ahead = null
    if (!s) return
    if (stone.of !== s) {
      stone.of = s
      stone.minds = own() < 0.3 + 0.13 * step
    }
    const d = (s.x - me.x) * (foe.x > me.x ? 1 : -1)
    const knows = s.t > c.late || (c.seen.state === 'attack' && move(foe, c.seen.id!).statue && c.seen.f > 1)
    if (stone.minds && knows && d > 0 && d < c.gap) c.ahead = d
  }
  const fire: FireRead = { of: null, minds: false, left: null }
  function embers() {
    const { me, foe, m } = c,
      s = m?.coals?.[1 - me.side] || null,
      own_ = m?.coals?.[me.side],
      way = foe.x > me.x ? 1 : -1
    c.fire = null
    if (own_ && ((own_.x0 + own_.x1) / 2 - me.x) * way > 0 && ((own_.x0 + own_.x1) / 2 - foe.x) * way < 0) c.mine = true
    if (!s) return
    if (fire.of !== s) {
      fire.of = s
      fire.minds = own() < 0.34 + 0.13 * step
    }
    if (fire.minds && (s.t > c.late || (c.seen.state === 'attack' && move(foe, c.seen.id!).coals && c.seen.f > 1))) {
      const near = way > 0 ? s.x0 - me.x : me.x - s.x1,
        far = way > 0 ? s.x1 - me.x : me.x - s.x0
      if (far > -0.6) c.fire = [near, far]
    }
  }
  const onIt = () => c.fire !== null && c.fire[0] < footing(c.me) + 0.02 && c.fire[1] > -footing(c.me) - 0.02
  const barred = () => c.fire !== null && c.fire[0] >= footing(c.me) + 0.02 && c.fire[0] < c.gap,
    goesOver = () => c.fire![1] + footing(c.me) + 0.1 < (c.me.d.drift * 2 * c.me.d.jump) / c.me.d.gravity
  const intoIt = (d: Move) =>
    (onIt() && !d.air && !d.super && !d.loose) ||
    (barred() &&
      !d.air &&
      !d.super &&
      !d.loose &&
      (d.step || 0) + (d.drive || []).reduce((n, [a, b, v]) => n + ((b - a + 1) * v) / 60, 0) >
        c.fire![0] - footing(c.me)) ||
    (c.ahead !== null &&
      !d.air &&
      !d.super &&
      (d.hits.length ? d.hits[0].box[2] + (d.step || 0) : d.grab ? 0.6 : -9) + (d.drive?.length ? 0.9 : 0) >
        c.ahead - STATUE.wide - 0.1)
  const rut: Repetition = {
    id: null,
    n: 0,
    mixed: 0,
    last: null,
    still: 0,
    rest: 4,
    hot: false,
    did: [],
    count: -1,
    at: -99,
  }
  function notice(s: Observation) {
    if (!alert || s.count <= rut.count) return
    rut.count = s.count
    const { foe } = c,
      [need, , most] = CATCH[step]!,
      d = s.state === 'attack' && s.id ? move(foe, s.id) : null,
      less = (n: number) => {
        rut.n = Math.min(rut.n, need) - n
        rut.mixed = Math.min(rut.mixed, most) - n * 2
      }
    if (d ? (d.grab && !d.drive) || d.air : s.state === 'guard' || s.state === 'backdash') less(1)
    else if (s.state === 'squat' || s.state === 'jump' || (s.state === 'walk' && s.vx * (c.me.x - s.x) < 0)) less(2)
    else if (d && !d.super && !(rut.last && move(foe, rut.last).next === d.clip)) {
      const quick = rut.still < HASTE && c.now - rut.at < (d.grab ? 400 : 90)
      if (quick) rut.mixed++
      else if (rut.still >= HASTE) rut.mixed = Math.min(rut.mixed, need) - 1
      if (d.hot) rut.hot = true
      if (d.clip !== rut.id) {
        if (rut.n >= need) rut.n = need - 1
        else {
          rut.id = d.clip
          rut.n = d.grab ? 2 : 1
        }
      } else if (quick) {
        rut.n += d.grab ? 3 : 1
        rut.rest += (rut.still - rut.rest) * (rut.still < rut.rest ? 0.7 : 0.15)
      }
    }
    rut.last = d ? s.id : null
    if (d) {
      rut.still = 0
      rut.at = c.now
    }
    if (rut.n < 0) rut.n = 0
    if (rut.mixed < 0) rut.mixed = 0
    c.mixed = rut.n < need
    c.rut = !c.mixed
      ? rut.id + (rut.hot && s.meter >= 1 && move(foe, rut.id + '+') ? '+' : '')
      : rut.mixed >= most
        ? 'A'
        : null
  }
  const wit = () =>
    !!c.rut && r() < (dull() || CATCH[step]![1] + (c.mixed ? ANYWAY : (first(move(c.foe, c.rut)) - 5) * SLOW))
  const falls = (d: Move) => d.drops && d.drops[0].at + reaches(d.drops[0].fall, 1.7)
  const first = (d: Move) => d.hits[0]?.from ?? d.shots[0]?.at ?? d.at?.[0] ?? falls(d) ?? 0
  let day: number | null | undefined = null
  const dull = () => {
    const [, , , often, badly] = CATCH[step]!
    if (often) day ??= r() < often ? badly : 0
    return day
  }
  const out = (d: Move) =>
      (d.hits[0] && (!d.shots[0] || c.gap < d.hits[0].box[2] + 0.3) ? d.hits[0].from : null) ??
      d.at?.[0] ??
      (d.shots[0] ? d.shots[0].at + (Math.max(0, c.gap - d.shots[0].x - 0.5) / d.shots[0].v) * 60 : (falls(d) ?? 99)),
    ends = (d: Move) => d.hits.at(-1)?.to ?? d.at?.[1] ?? out(d) + 3
  const flies = (d: Move) => (d.shots[0] ? Math.max(0, out(d) - d.shots[0].at) : 0)
  function due() {
    const s = c.seen,
      next = move(c.foe, c.rut!),
      all = next.total + rut.rest,
      f = s.f + c.late,
      d = s.state === 'attack' && s.id ? move(c.foe, s.id) : null
    if (d ? f <= ends(d) : !(s.state === 'idle' || s.state === 'walk' || s.state === 'crouch'))
      return d ? Math.max(0, out(d) - f) : 0
    const g = f - (d ? d.total : 0) - (c.mixed ? 0 : rut.rest)
    if (g < 0) return out(next) - g
    if (c.mixed) return 0
    return g % all <= ends(next) ? Math.max(0, out(next) - (g % all)) : all - (g % all) + out(next)
  }
  const ducks = (id: string) => {
    const h = move(c.foe, id).hits
    return !c.mixed && h.length > 0 && h.every((b) => b.level === 'high' && c.me.d.low < b.box[1] + 0.05)
  }
  const goes = (id: string) => {
    const next = move(c.foe, id).next
    return next && !move(c.foe, next).special && habit.on > 0.2 ? next : null
  }
  const facing = (id: string) => {
    const level = (move(c.foe, id).hits[0] || move(c.foe, id).shots[0] || move(c.foe, id).drops?.[0])?.level
    return c.back | (level === 'low' || ducks(id) || (level !== 'over' && c.squat) ? IN.D : 0)
  }
  function openings(t: number, id = c.rut!) {
    const { me, foe } = c,
      theirs = move(foe, id),
      far = theirs.shots.length || theirs.drops || c.mixed ? 99 : range(foe, me, id),
      under = ducks(id),
      soft = (armor: Move['armor'], h: Hit | undefined): armor is NonNullable<Move['armor']> =>
        !!armor && (armor[3] !== 'light' || h?.kind === 'light')
    return Object.keys(me.d.moves).filter((n) => {
      const d = move(me, n),
        reach = range(me, foe, n),
        h = d.hits[0],
        at = out(d) + 2,
        theirF = out(theirs) - t + at,
        fly = d.drive ? flies(theirs) : 0
      if (
        d.air ||
        d.cost ||
        d.shots[0]?.ball ||
        d.statue ||
        d.reads ||
        d.follows ||
        d.gone ||
        d.drops ||
        intoIt(d) ||
        n === 'fG' ||
        (d.grab && (c.now < c.again || theirs.grab)) ||
        reach < c.gap + 0.05 ||
        over(n, theirs.low) ||
        (!h && !d.grab && c.gap < (d.shots[0]?.look === 'arrow' ? 2.8 : 1.7))
      )
        return false
      if (
        c.danger?.shot &&
        !d.invulnerable &&
        at >= c.danger.t / (d.drive ? 2 : 1) &&
        !(d.duck && d.duck[0][0] <= c.danger.t && d.duck[0][1] > c.danger.t + 4)
      )
        return false
      if (!d.grab && soft(theirs.armor, h) && theirF >= theirs.armor[0] && theirF <= theirs.armor[1]) return false
      if (h && theirs.duck?.some(([a, b, high]) => theirF >= a && theirF <= b && h.box[1] > high)) return false
      if (at < t - fly || (under && d.low) || (d.invulnerable && d.invulnerable[0] <= t && d.invulnerable[1] >= at - 2))
        return true
      if (
        soft(d.armor, theirs.hits[0]) &&
        !(c.mixed && d.armor[3] === 'light') &&
        theirs.hits.length === 1 &&
        d.armor[0] < t &&
        d.armor[1] >= t &&
        at < t + 14
      )
        return true
      return c.gap - (h ? reach - h.box[2] - skin(foe) : 0) > far + 0.06
    })
  }
  const tidy = (k: number) => (k & 3 && (k & 3) !== (c.me.input & 3) && c.now - tapped[k & 3] < 15 ? k & ~3 : k)

  function threat(s: Observation): Danger | null {
    const { me, foe, m } = c,
      d = s.state === 'attack' && s.id ? move(foe, s.id) : null,
      age = s.f + c.late
    for (const h of m.shots)
      if (h.side !== me.side && h.t > c.late && (h.x - me.x) * h.dir < 0.2) {
        const far = Math.abs(h.x - me.x) - (m.meets ? skin(me) : me.d.wide),
          t = (far / h.v) * 60
        if (t < (h.ball ? 90 : 34)) return { key: 'shot' + h.id, level: h.level || 'mid', shot: h, far, t }
      }
    for (const h of m.drops)
      if (h.side !== me.side && h.t > c.late && Math.abs(me.x - h.x) < h.wide + skin(me) + 0.1) {
        const t = reaches(h.fall, me.d.tall) + (h.k < 0 ? 4 : -h.k)
        if (t > 0) return { key: 'drop' + h.id, level: h.level, drop: h, t }
      }
    if (d?.gone && age > 8) {
      const h = d.hits.at(-1)!
      return age < h.to + 4 ? { key: s.count, level: h.level || 'mid', id: s.id!, t: d.hits[0].from - age } : null
    }
    if (d?.coals && age < d.coals.at + d.coals.lit && c.gap > range(foe, me, s.id!) - 0.05 && c.gap < d.coals.to + 0.3)
      return { key: s.count, level: 'low', id: s.id!, floor: d.coals, t: d.coals.at + d.coals.lit - age }
    const ball = (W.reads || d?.shots[0]?.look === 'arrow' || d?.shots[0]?.ball) && d?.shots[0]
    if (ball && age <= ball.at + c.late) {
      const far = c.gap - ball.x - me.d.wide - (Math.max(0, age - ball.at) * ball.v) / 60,
        t = Math.max(0, ball.at - age) + (far / ball.v) * 60
      if (far > 0 && t < (ball.ball ? 90 : 34)) return { key: s.count, level: ball.level || 'mid', shot: ball, far, t }
    }
    if (d?.grab && d.drive) {
      if (age <= d.at![1] && c.gap < range(foe, me, s.id!) + 0.2)
        return { key: s.count, level: 'mid', hands: true, id: s.id!, t: d.at![0] - age }
    } else if (d?.hits.length && !d.grab) {
      const last = d.hits.at(-1)?.to ?? 0
      if (age < last + 4 && c.gap < range(foe, me, s.id!) + 0.3)
        return {
          key: s.count,
          level: d.hits.find((h) => h.to >= age)?.level || d.hits.at(-1)!.level,
          id: s.id!,
          haul: !!d.hits[0].haul,
          t: (d.hits[0]?.from ?? 0) - age,
        }
    }
    if ((s.state === 'jump' || (d && d.air)) && foe.y > 0 && c.gap < 2.6 && (s.vx * (me.x - s.x) > 0 || c.gap < 1))
      return { key: 'air' + s.count, level: 'over', air: true, t: 9 }
    return null
  }

  const over = (id: string, low?: boolean) => low && c.foe.d.low < (move(c.me, id).hits[0]?.box[1] ?? 0) + 0.05
  return {
    Z,
    W,
    c,
    works,
    habit,
    met,
    keys,
    move,
    data,
    pick,
    between,
    skin,
    range,
    look,
    stone,
    fire,
    onIt,
    barred,
    goesOver,
    intoIt,
    rut,
    wit,
    out,
    flies,
    due,
    goes,
    facing,
    openings,
    tidy,
    over,
  }
}
