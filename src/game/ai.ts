import type { Fighter } from '../sim/fighter.ts'
import type { LiveDrop, LiveShot, Move } from '../sim/types.ts'
import { IN, EDGE, RISE, STATUE } from '../sim/limits.ts'
import { footing } from '../sim/fighter.ts'
import { chance } from '../math.ts'
import { PLAY, SHORTER, ROUTES, STYLES, type Choice } from './ai-profiles.ts'
import { createSenses, type Arena } from './ai-senses.ts'
import { Hunch, readable } from './ai-seer.ts'

export { LEVELS, ROUTES, SHORTER, HABITS, STYLES, LEAN } from './ai-profiles.ts'

interface AIOptions {
  seed?: number
  level?: number
  style?: string
  alert?: boolean
}
export interface AI {
  level: number
  read(me: Fighter, foe: Fighter, m?: Arena): number
  readonly plan: string
}

type Plan = Generator<number, void, unknown>

const LYING = ['held', 'float', 'wall', 'down', 'rise']

function urgency(m: Arena, me: Fighter, foe: Fighter) {
  if (m.training || m.sudden || m.time == null || !(m.time > 0 && m.time < 12 * 60)) return 0
  return Math.sign(foe.hp / foe.max - me.hp / me.max) * (1 - m.time / (12 * 60))
}

const OPEN: Arena = { shots: [], drops: [], phase: 'fight', p: 0, winner: -1 }

export function createAI(options: AIOptions | number = {}): AI {
  const {
    seed = 5,
    level = 3,
    style = 'even',
    alert = true,
  } = typeof options === 'number' ? { seed: options } : options
  const step = Math.max(1, Math.min(5, Math.round(level)))
  let player: AI | undefined
  return {
    level: step,
    read(me, foe, m = OPEN) {
      player ??= createPlans(me, foe, m, seed, step, style, alert)
      return player.read(me, foe, m)
    },
    get plan() {
      return player?.plan ?? ''
    },
  }
}

function createPlans(
  initial: Fighter,
  opponent: Fighter,
  arena: Arena,
  seed: number,
  step: number,
  style: string,
  alert: boolean,
): AI {
  const r = chance(seed),
    S = STYLES[style] || STYLES.even
  const senses = createSenses(initial, opponent, arena, seed, step, style, alert, r)
  const { Z, W, c, habit, met, works, rut, wit } = senses
  const { keys, move, data, pick, between, skin, range, look } = senses
  const { stone, fire, onIt, barred, goesOver, intoIt, over } = senses
  const { out, flies, due, goes, facing, openings, tidy } = senses
  let plan: Plan | null = null,
    name = '',
    start: { me: number; foe: number } | null = null,
    judged: number | string = -1,
    guards = false,
    up: number | null = null,
    think: number | null = null,
    loose: number | null = null,
    blocked = -99,
    hurt = -1,
    cover = 0,
    braced = -1,
    wise = false
  const off = (far: number) => (c.gap > far && c.wall > 1 ? (c.me.d.walk < 2 ? jump(c.back) : hop()) : jump(c.fwd))
  function* rob(): Plan {
    const k = r()
    yield* strike(step > 2 && k < 0.4 ? 'C' : k < 0.7 ? 'B' : 'A', true)
  }
  const hunch = new Hunch(seed, step)
  function* foresee(): Plan {
    const { me } = c
    hunch.used(c.now)
    for (let i = 0; i < 40 && c.danger && c.danger.t > 18; i++) yield c.danger.shot ? c.back : 0
    if (!(yield* press('bS'))) return
    while (me.def?.reads) yield 0
    while (me.def?.then) yield 0
    if (me.def?.answers && (yield* lands(me.def.id)) === 'hit') {
      if (c.foe.state === 'hit') yield* strike('B')
      else if (me.def?.chase) yield* follow(['^', 'jA', 'jB'])
    }
    while (me.state === 'attack') yield c.back
  }
  function* skillful(id: string): Plan {
    stone.used = c.now
    if (move(c.me, id).reads) return yield* LYING.includes(c.seen.state) || c.foe.y > 0 ? wait() : foresee()
    const n = c.me.meter > 1.8 && r() < Z.fire * 0.25 && move(c.me, id + '+') ? id + '+' : id
    yield* move(c.me, n).hits[0]?.haul ? reel(n) : move(c.me, n).shots[0]?.ball ? shoot(n) : strike(n)
  }
  function* reel(id: string): Plan {
    const { me, foe } = c
    if (!(yield* press(id))) return
    const got = yield* lands(id)
    while (me.state === 'attack') yield 0
    if (got !== 'hit') return
    if (foe.state === 'float') yield* strike(r() < 0.6 ? 'dC' : 'A')
    else if (c.now >= c.again && r() < 0.55) yield* grab('G')
    else yield* strike(r() < 0.5 ? 'A' : r() < 0.5 ? 'dB' : 'C')
  }
  function* counter(list: string[]): Plan {
    const worth = (id: string) => {
      const d = move(c.me, id)
      return (
        (40 + (d.dmg || 0) + [...d.hits, ...d.shots].reduce((sum, h) => sum + h.dmg, 0)) *
        (works['answer' + id] ?? 1) *
        (rut.did.includes(id) ? 0.2 : 1)
      )
    }
    let k = r() * list.reduce((sum, id) => sum + worth(id), 0)
    const id = list.find((x) => (k -= worth(x)) <= 0) || list[0]
    rut.did = [id, ...rut.did].slice(0, 2)
    name = 'answer' + id
    yield* move(c.me, id).grab ? grab(id) : strike(id)
  }
  function* outwit(calm = 0): Plan {
    const { me, foe } = c,
      close = r() < 0.5
    let n = calm + between(30, 60),
      count = -1,
      last: string | null = null,
      next: string | null = null,
      then = 0,
      up = 0,
      there = false
    c.squat = c.mixed
      ? !Object.values(foe.d.moves).some((d) => !d.air && d.hits.some((h) => h.level === 'over'))
      : r() < 0.6
    while (c.rut && (n-- > 0 || me.state === 'guard' || c.now < then || c.now < up)) {
      calm--
      if (me.state === 'guard') {
        if (me.count !== count) {
          count = me.count
          last = foe.state === 'attack' ? foe.id : null
          next = last && goes(last)
          then = next ? c.now + out(move(foe, next)) + 8 : 0
          if (c.now - blocked < 30) learnt(true)
          blocked = c.now
        }
        if (me.stun <= 3 && last && !more(foe) && !next) {
          const list = openings(out(move(foe, c.rut)) - (data(foe, last).block ?? 0) - flies(move(foe, last)))
          if (list.length) {
            yield* counter(list)
            return
          }
        }
        yield facing(last && more(foe) ? last : next || c.rut)
        continue
      }
      if (next && c.now < then && me.free) {
        const list = openings(Math.max(0, then - c.now - 6), next)
        if (list.length && r() < 0.2) {
          yield* counter(list)
          return
        }
        yield facing(next)
        continue
      }
      if (me.state === 'rise' || me.state === 'land') {
        yield facing(c.rut)
        continue
      }
      if (!me.free) return
      if (LYING.includes(c.seen.state)) {
        if (c.gap < 1.3 || (c.seen.state === 'rise' && c.seen.f + c.late > RISE - 12)) there = true
        yield there ? facing(c.rut) : tidy(c.fwd)
        continue
      }
      there = false
      const hands = !!move(foe, c.rut).grab,
        t = due() || (hands ? 14 : 0),
        far = hands || move(foe, c.rut).hits.length ? range(foe, me, c.rut) : 1.1,
        list = calm > 0 && !hands ? [] : openings(t)
      if (me.d.moves.bS?.reads && t >= 4 && t < 16 && c.gap < Math.min(2.2, far) && readable(move(foe, c.rut)))
        if (r() < hunch.odds * 0.5) return yield* foresee()
      if (list.length) {
        yield* counter(list)
        return
      }
      if (hands && t < 16) {
        if (c.gap < far && (move(foe, c.rut).armor || r() < 0.05)) yield* hop()
        else yield 0
        continue
      }
      if (
        (c.danger?.shot && c.danger.t < 12) ||
        (t < 10 && (c.gap < far + 0.15 || far < 1.2 || (c.mixed && c.gap < 3)))
      )
        up = c.now + 8
      yield c.now < up
        ? facing(c.rut)
        : tidy(
            c.gap > far + 0.3 || (c.gap > far - 0.2 && (close || c.mixed))
              ? c.fwd
              : facing(c.rut) & IN.D
                ? facing(c.rut)
                : 0,
          )
    }
  }
  function* hop(): Plan {
    yield c.back
    yield 0
    yield c.back
    while (c.me.state === 'backdash') yield 0
  }
  function* rest(n: number, k = 0): Plan {
    while (n-- > 0) yield k
  }
  const mine = (d?: Move) => c.m.shots.some((h) => h.side === c.me.side && (!d?.each || !!h.ball === !!d.shots[0].ball))
  function* keep(id: string, from: string): Generator<number, boolean, unknown> {
    const { me } = c
    if (mine(move(me, id)) || mine(move(me, from))) return false
    for (let i = 0; i < 14 && me.id !== from; i++) yield i % 7 === 6 ? keys(from) & 15 : keys(from)
    while (me.id === from) yield keys(from)
    return me.id === id
  }
  function* press(id: string): Generator<number, boolean, unknown> {
    const { me } = c,
      from = Object.keys(me.d.moves).find((n) => move(me, n).keep?.[1] === id)
    if (from) return yield* keep(id, from)
    if ((move(me, id).one && mine(move(me, id))) || intoIt(move(me, id))) return false
    for (let i = 0; i < 14; i++) {
      if (me.id === id) return true
      const k = keys(id)
      yield i % 3 === 0 ? k : k & 15
    }
    return me.id === id
  }
  function* lands(id: string): Generator<number, Fighter['landed'], unknown> {
    const { me } = c,
      d = me.d.moves[id],
      end = Math.max(d.hits.at(-1)?.to ?? 0, d.at?.[1] ?? 0) + 1
    while (me.id === id && !(me.landed && (!d.whole || me.hitDone >= d.hits.length)) && me.f <= end)
      yield d.air ? c.fwd : 0
    return me.id === id || me.landed ? me.landed : false
  }
  function* strike(id: string, spacing?: boolean): Plan {
    if (spacing) yield* walkTo(range(c.me, c.foe, id) - 0.12, 26)
    if (!(yield* press(id))) return
    const got = yield* lands(id)
    if (got === 'hit') yield* combo(id)
    else if (got === 'block') yield* pressure(id)
    while (c.me.state === 'attack' || c.me.state === 'land') yield c.back
  }
  function* walkTo(d: number, most = 60): Plan {
    while (most-- > 0 && c.gap > d) {
      if (c.danger && guards) return
      yield c.fwd
    }
  }
  function* combo(from: string, floor = c.me.y > 0): Plan {
    const { me, foe } = c,
      all = (ROUTES[me.kit][from] || []).filter(
        ([l, bars]) => l <= Z.route && bars <= me.meter && (!bars || r() < Z.fire * 0.55),
      ),
      rich = all.filter((x) => x[1]),
      list = rich.length ? rich : all,
      best = list.filter((x) => x[0] >= Z.route - 1),
      pool = best.length ? best : list
    const line = pool.length ? pool[Math.floor(r() * pool.length)][2] : ''
    let route = ((c.m?.meets && SHORTER[line]) || line).split(' ').filter(Boolean)
    const super1 = me.meter >= 3 && !floor && r() < Z.fire && (foe.hp < 330 || r() < 0.4)
    if (super1) route = route.slice(0, from === 'A' || from === 'dA' ? 1 : 0).concat('T')
    yield* follow(route)
  }
  function* follow(route: string[]): Plan {
    const { me } = c
    for (const id of route) {
      if (r() < Z.drop) {
        yield* rest(between(6, 14))
        return
      }
      if (id === '^') {
        for (let i = 0; i < 20 && me.state === 'attack'; i++) yield IN.U
        if (me.state !== 'squat') return
        while (me.state === 'squat') yield 0
        continue
      }
      if (!(yield* press(id))) return
      if ((yield* lands(id)) !== 'hit') return
    }
  }
  function* pressure(from: string): Plan {
    const { me } = c,
      d = me.d.moves[from],
      light = from === 'A' || from === 'dA'
    if (d.air) {
      while (me.y > 0 || me.state === 'land') yield 0
      const k = r()
      yield* k < 0.35 ? strike(habit.crouch > 0.5 ? 'A' : 'dA') : k < 0.6 ? grab(hands()) : rest(6, c.back)
      return
    }
    if (r() > Z.confirm) {
      const [, , route] = (ROUTES[me.kit][from] || [])[0] || [0, 0, '']
      for (const id of route.split(' ').filter((x: string) => x && x !== '^')) {
        if (!(yield* press(id))) return
        if (!(yield* lands(id))) return
      }
      return
    }
    const k = r()
    if (light && k < 0.34) {
      while (me.state === 'attack') yield 0
      yield* grab(hands())
      return
    }
    if (light && k < 0.62) {
      const id = r() < 0.5 || !d.chain?.includes('dB') ? 'B' : 'dB'
      if ((yield* press(id)) && (yield* lands(id)) === 'hit') yield* combo(id)
      return
    }
    if (!d.special && k > W.cancel) {
      if (yield* press('S')) {
        if (move(me, 'S').shots.length) while (me.state === 'attack') yield 0
        else yield* lands('S')
      }
      return
    }
  }
  const hands = () => (move(c.me, 'fG') && r() < Z.confirm * 0.55 ? 'fG' : 'G')
  function* grab(id: string): Plan {
    if (c.now < c.again) return yield* strike(r() < 0.5 ? 'A' : 'dA')
    yield* walkTo(range(c.me, c.foe, id) - 0.1, 34)
    if (yield* press(id)) {
      c.again = c.now + Math.max(150, Z.calm / (S.throw ?? 1))
      while (c.me.state === 'attack') yield 0
    }
  }
  function* dash(): Plan {
    const { me } = c
    yield c.fwd
    yield 0
    yield c.fwd
    let n = 0
    while (me.state === 'dash' && n++ < me.d.dashF - 5) yield 0
    const k = r()
    yield* c.gap < 1.5 && k < 0.35
      ? grab(hands())
      : c.gap < 1.9 && k < 0.8
        ? strike(k < 0.55 ? 'A' : habit.crouch < 0.4 ? 'dA' : 'B')
        : rest(5, c.back)
  }
  function* jump(dir = c.fwd): Plan {
    const { me, foe } = c
    for (let i = 0; i < 8 && me.y <= 0; i++) yield IN.U | dir
    if (me.y <= 0) return
    const preferred = pick(W.leap),
      id = (c.seen.low && W.under) || preferred
    const h = me.d.moves[id].hits[0],
      wait = (h.from + 1) / 60,
      there = () => me.y + me.vy * wait - (me.d.gravity * wait * wait) / 2 + h.box[1]
    while (me.y > 0 && !(me.vy < 1.2 && c.gap < 1.45 && there() < (c.seen.low ? foe.d.low : foe.d.tall) - 0.06)) yield 0
    const swing = me.y > 0 && me.state === 'jump' && dir === c.fwd
    let got
    if (swing) {
      if (!(yield* press(id))) return
      got = yield* lands(id)
      if (got === 'hit' && r() < 0.6 && ROUTES[me.kit][id].length) yield* combo(id)
    }
    while (me.y > 0 || me.state === 'land') yield 0
    if (got === 'hit' && foe.state !== 'float') yield* strike(W.landed)
    else if (got === 'block') yield* pressure('jA')
    else if (!got && style === 'air' && step === 4) yield* rest(12)
    else if (!swing) yield* grab('G')
  }
  function* slip(id: string): Plan {
    const { me } = c,
      t = c.danger?.t ?? 0
    yield* t > data(me, 'A').start + 3 && !move(c.foe, id).armor ? strike('A') : t > 5 ? jump(c.back) : back()
  }
  function* through(): Plan {
    const { me } = c,
      way = W.through?.find(
        ([, a, b, , low, on]) =>
          c.gap > a &&
          c.gap < b &&
          (!low || c.danger?.level === 'low') &&
          (!on || (c.danger && c.danger.t >= on[0] && c.danger.t <= on[1])),
      )
    if (way && r() < way[3]) {
      yield* move(me, way[0]).reads ? foresee() : strike(way[0])
      return
    }
    for (let i = 0; i < 40 && c.danger?.shot; i++) {
      const meet = Math.max(
        c.danger.shot.look === 'arrow' ? c.danger.t : 0,
        (c.danger.far! / (c.danger.shot.v + me.d.drift)) * 60,
      )
      if (meet < 12) return yield* shield()
      if (meet < 17) return yield* jump(c.fwd)
      yield c.fwd
    }
  }
  function* aside(h: LiveDrop): Plan {
    const { me } = c,
      way = Math.sign(me.x - h.x) || (c.back === IN.R ? 1 : -1),
      slow = me.d.walk < 2,
      on = c.fwd === IN.R ? 1 : -1,
      need = h.wide + skin(me) + 0.16,
      room = (s: number) => EDGE - s * h.x > need,
      go = slow
        ? on
        : room(way) && Math.abs(me.x - h.x) > 0.12
          ? way
          : c.gap > 2.2 && room(on)
            ? on
            : room(way)
              ? way
              : -way,
      k = go > 0 ? IN.R : IN.L
    if (slow && (c.gap < 1.8 || !room(on))) return yield* guard()
    if (me.input & k) yield 0
    yield k
    yield 0
    yield k
    while (me.state === 'dash' || me.state === 'backdash') yield 0
    for (let i = 0; i < 20 && c.m.drops.includes(h) && (me.x - h.x) * go < need; i++) yield k
  }
  function* shield(): Plan {
    for (let i = 0; i < 60 && (c.danger?.shot || c.me.state === 'guard'); i++)
      yield !c.danger?.shot || c.danger.t < 11 ? c.back | (c.danger?.level === 'low' ? IN.D : 0) : c.fwd
  }
  function* shoot(id: string): Plan {
    if (r() < 0.5) yield* rest(between(2, 12), 0)
    if (
      yield* press(
        c.me.meter > 1.8 && r() < Z.fire * 0.25 && (id === 'S' || id === 'bS') && move(c.me, id + '+') ? id + '+' : id,
      )
    ) {
      yield* lands(id)
      while (c.me.state === 'attack') yield c.back
      if (hung()) yield* sends()
      else if (move(c.me, id).one && r() < 0.7) yield* follows()
    }
  }
  const bursts = (q: LiveShot, far: number) =>
    ['A', 'B'].find((id) => {
      const h = c.me.d.moves[id].hits[0],
        left = far - (q.v * (h.from + 2)) / 60 - q.r
      return (
        h.box[1] < q.y + q.r - 0.05 &&
        h.box[3] > q.y - q.r + 0.05 &&
        left < h.box[2] - 0.04 &&
        left > (c.m.meets ? skin(c.me) : c.me.d.wide) + 0.04
      )
    })
  function* meetBall(seen: boolean): Plan {
    const { me, foe } = c,
      burst = r() < 0.2 + Z.air * 0.5
    if (!seen) {
      yield* rest(between(8, 20), 0)
      const q = c.m.shots.find((s) => s.ball && s.side !== me.side)
      if (q) judged = 'shot' + q.id
      return
    }
    for (let i = 0; i < 160; i++) {
      const q = c.m.shots.find((s) => s.ball && s.side !== me.side)
      if (!q) {
        if (foe.state !== 'attack' || !me.free) return
        yield 0
        continue
      }
      const far = (me.x - q.x) * q.dir,
        id = burst && me.free && bursts(q, far)
      if (far < -q.r - me.d.wide || c.gap < far - 0.1) return
      if (id) {
        if (yield* press(id)) yield* lands(id)
        return
      }
      yield far < (burst ? 0.86 : 1.15) ? c.back | IN.D : 0
    }
  }
  const hung = () => c.m.shots.find((s) => s.side === c.me.side && s.ball)
  function* sends(): Plan {
    const { me } = c,
      strike = r() < 0.25 + Z.route * 0.12,
      bolt = !strike && r() < Z.confirm ? between(2, 30) : 999
    for (let i = 0; i < 110 && !c.danger; i++) {
      const q = hung()
      if (!q) return
      const far = (q.x - me.x) * me.face
      if (i > bolt && me.free && c.gap > 1.8 && (c.seen.low || c.gap > 3)) {
        yield* press('bS')
        while (me.state === 'attack') yield c.back
        return
      }
      if (strike && me.free && far > 0.2 && far < 1.25 && q.y > 1.5) {
        if (yield* press('B')) yield* lands('B')
        return
      }
      if (c.gap < 1.35) return
      yield far > 0.55 || !strike ? c.fwd : 0
    }
  }
  function* follows(): Plan {
    for (let i = 0; i < 70 && mine() && c.gap > 1.5 && !c.danger; i++) yield c.fwd
  }
  function* ready(n: number): Plan {
    const near = c.gap < 2.5,
      k =
        near && r() < Z.guard + 0.08
          ? c.back | (r() < 0.5 + habit.low * 0.6 - habit.jump * 0.5 ? IN.D : 0)
          : near || r() < 0.6
            ? 0
            : c.fwd
    while (n-- > 0) {
      if (c.me.state === 'guard') {
        yield* guard()
        return
      }
      const d = c.danger
      yield k & c.back && d ? c.back | (d.level === 'low' || (d.level !== 'over' && k & IN.D) ? IN.D : 0) : k
    }
  }
  function* hover(): Plan {
    for (let i = between(1, 3); i > 0; i--) {
      yield* rest(between(7, 16), c.gap > 1.8 ? c.fwd : c.back)
      yield* rest(between(3, 9), r() < 0.4 ? c.back | IN.D : c.back)
    }
  }
  function* back(): Plan {
    if (r() < 0.4) {
      yield c.back
      yield 0
      yield c.back
      while (c.me.state === 'backdash') yield 0
    } else yield* rest(between(12, 26), c.back)
  }
  function* wait(): Plan {
    let n = between(14, 40)
    while (n-- > 0 || c.danger) {
      if (c.me.state === 'guard') {
        yield* guard()
        return
      }
      yield c.back | (lowNow() ? IN.D : 0)
      if (n < -60) return
    }
  }

  const lowNow = () => {
    const d = c.danger
    if (d) return d.level === 'low' || (d.level !== 'over' && r() < 0.5)
    return habit.low > 0.22 || c.gap < 1.4
  }
  function* guard(): Plan {
    const { me, foe } = c
    let calm = 0,
      low = lowNow(),
      last: string | null = null,
      sure = false,
      count = -1
    const right = r() < 0.55 + Z.guard * 0.45
    while (calm < 5) {
      const d = c.danger
      if (d) low = right ? (d.level === 'low' ? true : d.level === 'over' ? false : low) : low
      if (me.state === 'guard') {
        calm = 0
        if (me.count !== count) {
          count = me.count
          last = foe.state === 'attack' ? foe.id : null
          sure = r() < Z.punish
          if (c.now - blocked < 30) learnt(true)
          blocked = c.now
        }
        if (me.stun <= 3 && last && sure && !more(foe)) {
          const id = answer(last) || turn(last)
          if (id) {
            yield* id === 'G' ? grab('G') : strike(id)
            return
          }
        }
        if (me.stun === 4 && me.meter >= 1 && r() < Z.fire * 0.035) {
          yield IN.T
          yield* rest(20, 0)
          return
        }
      } else calm = d ? 0 : calm + 1
      if (me.state === 'hit' || me.y > 0) return
      yield c.back | (low ? IN.D : 0)
    }
    if (c.gap < 1.4 && r() < 0.5 - c.wild * 1.2)
      yield* r() < 0.5 ? strike(r() < 0.5 ? 'A' : 'dA') : r() < 0.5 ? grab('G') : back()
  }
  const more = (foe: Fighter) => foe.def && foe.hitDone < foe.def.hits.length
  const learnt = (on: boolean) => {
    habit.on += ((on ? 1 : 0) - habit.on) * (0.1 + 0.15 * Z.learn)
  }
  function answer(id: string) {
    const { me, foe } = c,
      open = -(data(foe, id).block ?? 0),
      low = move(foe, id).low || c.seen.low,
      can = (n: string) => data(me, n).start < open && range(me, foe, n) > c.gap + 0.05 && !over(n, low)
    if (me.meter >= 3 && open > 14 && can('T') && r() < Z.fire * 0.5) return 'T'
    for (const n of W.answer)
      if (n === 'G' ? open > 8 && c.gap < (c.m?.meets ? range(me, foe, 'G') - 0.05 : 1.15) : can(n)) return n
    return null
  }
  function turn(id: string) {
    const { me, foe } = c,
      plus = -(data(foe, id).block ?? 0),
      quick = data(foe, 'A').start
    if (plus < 1) return null
    if (move(foe, id).chain?.length && r() < habit.on * (0.4 + 0.5 * Z.learn)) return null
    const list = W.turn.filter(
      (n) =>
        data(me, n).start < plus + quick &&
        range(me, foe, n) > c.gap + 0.04 &&
        !over(n, move(foe, id).low || c.seen.low),
    )
    if (c.gap < range(me, foe, 'G') - 0.05 && r() < 0.2 + habit.block * 0.4) return 'G'
    return list.length ? list[Math.floor(r() * Math.min(2, list.length))] : null
  }
  function* antiAir(): Plan {
    const { me, foe } = c,
      id = pick(W.air),
      d = data(me, id).start
    for (let i = 0; i < 34 && foe.y > 0; i++) {
      const t = d / 60,
        x = Math.abs(foe.x + foe.vx * t - me.x),
        y = foe.y + foe.vy * t - 8.8 * t * t
      if (x < range(me, foe, id) - 0.1 && y < 1.5 && y > 0.1 && foe.vy < 2) {
        yield* strike(id)
        return
      }
      yield y < 0.1 ? c.back : 0
    }
    yield* rest(6, c.back)
  }

  function choose(): [string, Plan] {
    const { me, foe } = c,
      s = c.seen
    if (onIt()) return ['off', off(1.8)]
    if (s.state === 'down' || s.state === 'rise') {
      const k = r()
      return k < 0.22 || barred()
        ? ['wait', wait()]
        : k < 0.4 && W.far
          ? ['shoot', shoot(W.hang && r() < Z.confirm * 0.7 ? W.hang : W.far)]
          : ['meaty', meaty()]
    }
    if ((s.state === 'attack' || s.state === 'land') && foe.y <= 0 && r() < Z.punish) {
      const d = s.id ? move(foe, s.id) : null,
        left = d ? d.total - s.f - c.late : s.lag - s.f - c.late,
        past = !d || s.f + c.late > (d.hits.at(-1)?.to ?? d.at?.[1] ?? 0)
      if (past && left > 4)
        for (const id of W.punish)
          if (data(me, id).start < left + 2 && range(me, foe, id) > c.gap + 0.04 && !over(id, d?.low || s.low))
            return ['punish' + id, strike(id)]
    }
    if (s.stone) return ['rob', rob()]
    if ((s.state === 'walk' || s.state === 'dash') && s.vx * (me.x - s.x) > 0 && r() < Z.air * 0.55) {
      const near = (n: string) => c.gap - (Math.abs(s.vx) * data(me, n).start) / 60,
        id = W.stop.filter((n) => near(n) < range(me, foe, n) - 0.06 && c.gap > range(me, foe, n) - 0.45)[0]
      if (id) return ['stop' + id, strike(id)]
    }
    const defending = Math.max(0, habit.block - 0.42) * Z.learn
    const clock = step >= 3 ? urgency(c.m, me, foe) : 0
    const list: Choice[] = [],
      above = (id?: string) => id && move(me, id)?.hits[0]?.level === 'over',
      slower = data(me, 'A').start > data(foe, 'A').start
    let sum = 0
    for (const [plan, w, a, b, id] of PLAY[me.kit]) {
      if (c.gap < a || c.gap > b) continue
      let v = w * (S[plan] ?? 1) * (works[plan + (id || '')] ?? 1)
      if (plan === 'throw') v *= c.now < c.again ? 0 : (0.5 + habit.block * 1.6) * (id === 'fG' ? Z.confirm * 1.4 : 1)
      if (plan === 'jump') v *= c.wall < 0.8 ? 1.8 : 1
      if (id === 'dA' || id === 'dB') v *= 1.35 - habit.crouch * 0.7
      if (above(id)) v *= 0.5 + habit.crouch * 1.3
      if (plan === 'back' && c.wall < 1) v *= 0.1
      if (c.gap > 1.8 && (plan === 'shoot' || plan === 'hover' || plan === 'back' || plan === 'wait'))
        v *= Math.max(0.1, 1 - habit.shoot * 1.3 * Z.learn)
      if ((plan === 'skill' || id === 'bS') && c.gap < 3) v *= Math.max(0.1, 1 - c.wild * 2)
      if (plan === 'skill')
        v *= c.now - stone.used < 260 || (c.mine && move(me, id).statue) ? 0.06 : [0, 0.15, 0.25, 0.6, 0.7, 0.7][step]
      if (c.ahead !== null)
        v *=
          plan === 'jump'
            ? c.ahead < 1.9
              ? 5
              : 1
            : plan === 'shoot'
              ? 2.4
              : plan === 'wait' || plan === 'hover' || plan === 'back'
                ? 2
                : plan === 'walk'
                  ? 0.5
                  : 0.05
      if (barred())
        v *=
          plan === 'jump'
            ? goesOver()
              ? 4
              : 0.2
            : plan === 'shoot' || plan === 'skill'
              ? 2.2
              : plan === 'wait' || plan === 'hover' || plan === 'back'
                ? 2
                : plan === 'strike'
                  ? 0.7
                  : plan === 'walk'
                    ? 0.4
                    : 0.05
      if (c.mine)
        v *=
          plan === 'wait' || plan === 'hover' || plan === 'shoot'
            ? 2
            : plan === 'walk' || plan === 'dash' || plan === 'strike'
              ? 0.4
              : 1
      if (plan === 'wait' && c.gap < 2) v *= 1 + c.wild * 14
      if (
        c.gap < 1.9 &&
        (slower
          ? plan === 'strike' || plan === 'throw' || plan === 'dash'
          : plan === 'strike' && data(me, id).start > 7)
      )
        v *= Math.max(slower ? 0.08 : 0.15, 1 - c.wild * (slower ? 2.6 : 2))
      if (plan === 'wait' || plan === 'hover') v *= 1.25 - Z.confirm * 0.4
      if (defending > 0) {
        if (id === 'dA' || id === 'dB') v *= 1 + defending * (1 - habit.crouch) * 6
        if (plan === 'jump' || above(id)) v *= 1 + defending * habit.crouch * 5
      }
      if (clock) {
        if (plan === 'wait' || plan === 'hover' || plan === 'back') v *= 1 - 0.94 * clock
        else if (plan === 'dash' || plan === 'walk' || plan === 'jump') v *= 1 + 0.85 * clock
        else if (plan === 'strike') v *= 1 + 0.5 * clock
      }
      sum += v
      if (id === undefined) list.push([sum, plan])
      else list.push([sum, plan, id])
    }
    const k = r() * sum,
      [, p, id] = list.find((x) => x[0] >= k) || [0, 'walk']
    return [
      p + (id || ''),
      p === 'walk'
        ? walkIn()
        : p === 'dash'
          ? dash()
          : p === 'shoot'
            ? shoot(id)
            : p === 'skill'
              ? skillful(id)
              : p === 'jump'
                ? jump()
                : p === 'strike'
                  ? strike(id, true)
                  : p === 'throw'
                    ? grab(id)
                    : p === 'back'
                      ? back()
                      : p === 'hover'
                        ? hover()
                        : wait(),
    ]
  }
  function* walkIn(): Plan {
    yield* walkTo(1.55 + r() * 0.5, between(16, 60))
  }
  function* meaty(): Plan {
    yield* walkTo(1.25, 60)
    while (c.seen.state === 'down') yield 0
    const k = r()
    yield* rest(between(RISE - 20, RISE - 10), c.back)
    yield* k < 0.3 ? grab(hands()) : k < 0.55 ? strike('dA') : k < 0.8 ? strike('B') : wait()
  }

  function judge() {
    if (!start) return
    const { me, foe } = c,
      won = start.foe - foe.hp - (start.me - me.hp),
      k = name
    works[k] = Math.max(
      0.3,
      Math.min(2.2, (works[k] ?? 1) * (won > 25 ? 1 + 0.22 * Z.learn : won < -25 ? 1 - 0.35 * Z.learn : 1)),
    )
    for (const q in works) works[q] += (1 - works[q]) * 0.015
    start = null
  }
  const take = (n: string, g: Plan, knows = false) => {
    judge()
    name = n
    plan = g
    wise = knows
    start = { me: c.me.hp, foe: c.foe.hp }
  }

  function read(me: Fighter, foe: Fighter, m: Arena = OPEN) {
    look(me, foe, m)
    if (m.phase === 'daze') {
      if (m.winner !== me.side) return 0
      think ??= between(50, 150)
      return m.p > think ? (r() < 0.5 ? IN.X : IN.Y) : 0
    }
    if (m.phase !== 'fight') {
      plan = null
      start = null
      up = think = null
      return 0
    }
    if (me.state === 'held') {
      loose ??= r() < Z.tech + habit.throw * 0.3 ? between(2, 8) : 99
      plan = null
      return loose-- === 0 ? IN.G : 0
    }
    loose = null
    if (me.state === 'hit') {
      plan = null
      if (hurt !== me.count) {
        hurt = me.count
        cover =
          wit() && c.rut
            ? facing(goes(foe.id || c.rut) || c.rut)
            : r() < Z.guard + 0.1
              ? c.back | (habit.low > 0.3 || me.crouched ? IN.D : 0)
              : 0
      }
      return cover
    }
    if (me.state === 'float' || me.state === 'wall' || me.state === 'cinema') {
      plan = null
      return 0
    }
    if (c.seen.stone && me.free && stone.judged !== c.seen.count) {
      stone.judged = c.seen.count
      take('rob', rob())
    }
    if (me.state === 'down') {
      up ??= r() < 0.4 ? IN.U : r() < 0.3 ? IN.D : 0
      plan = null
      return up
    }
    if (me.state === 'rise') {
      up = null
      if (me.f < RISE - 9) return c.back
      if (!plan) {
        if (wit()) take('outwit', outwit(), true)
        else take('rise', getUp())
      }
    } else if (me.free || me.state === 'guard') {
      if (onIt() && me.free && fire.left !== fire.of && name !== 'off') {
        fire.left = fire.of
        if (r() < Z.guard) take('off', off(1.8))
      }
      const d = c.danger
      if (!wise && !onIt() && hunch.feels(me, foe, c.now, met, (id) => range(foe, me, id))) {
        judged = foe.count
        take('foresee', foresee())
      } else if (
        d &&
        d.key !== judged &&
        !(wise && !d.air && !d.shot && !d.drop) &&
        !(d.shot?.ball && plan && name === 'ball')
      ) {
        judged = d.key
        const p = Math.min(0.97, d.air ? Z.guard : Z.guard + (d.id ? met[d.id] || 0 : 0) * 0.02 + c.wild * 0.5)
        guards = r() < p || wit()
        if (d.hands && d.id) {
          if (guards && me.free) take('slip', slip(d.id))
        } else if (d.air && !d.shot && r() < Z.air + habit.jump * 0.4 * Z.learn && me.free) {
          take('air', antiAir())
        } else if (
          me.free &&
          me.d.moves.bS?.reads &&
          !d.floor &&
          !d.drop &&
          !d.haul &&
          !d.shot?.ball &&
          d.t >= 4 &&
          d.shot &&
          !foe.def?.super &&
          r() < Z.guard * 0.4
        ) {
          take('foresee', foresee())
        } else if (d.drop) {
          if (me.free && d.t > 8)
            if (r() < 0.3 + Z.guard * 0.7) take('aside', aside(d.drop))
            else if (guards) take('guard', guard())
        } else if (d.floor && me.free) {
          if (r() < Z.guard * 0.85) take('off', off(d.floor.to - 0.55))
          else if (guards) take('guard', guard())
        } else if (d.haul && me.free && d.t > 4 && c.gap > 1.3 && r() < Z.guard * 0.8) take('jump', jump(c.fwd))
        else if (d.shot?.ball && me.free) take('ball', meetBall(guards))
        else if (d.shot && me.free) {
          if (c.gap > 1.4 && r() < (0.3 + habit.shoot) * Z.air * 1.3) take('through', through())
          else if (guards) take('shield', shield())
        } else if (guards && !(plan && name === 'guard')) take('guard', guard())
      }
      if (me.state === 'guard' && !wise && c.rut && braced !== me.count) {
        braced = me.count
        if (wit()) take('outwit', outwit(), true)
      }
      if (me.state === 'guard' && !wise && name !== 'guard' && name !== 'wait' && name !== 'shield')
        take('guard', guard())
      if (blocked > 0 && c.now - blocked === 30) learnt(false)
    }
    for (let i = 0; i < 3; i++) {
      if (!plan) {
        if (wit()) take('outwit', outwit(), true)
        else {
          const [n, g] = choose()
          take(n, g)
        }
      }
      const n = plan!.next()
      if (!n.done) {
        const k = n.value | 0
        if (barred() && c.fire && c.fire[0] < footing(me) + 0.2 && me.y <= 0 && k & c.fwd && !(k & IN.U))
          return k & ~c.fwd
        return c.ahead !== null && c.ahead < STATUE.wide + me.d.wide + 0.22 && me.y <= 0 && k & c.fwd && !(k & IN.U)
          ? k & ~c.fwd
          : k
      }
      plan = null
      judge()
      const k = between(Z.pause[0], Z.pause[1])
      if (name !== 'pause' && k > 1 && me.free && !onIt()) {
        const chase = step >= 3 ? Math.max(0, urgency(m, me, foe)) : 0
        if (wit()) take('pause', outwit(k >> 1), true)
        else take('pause', ready(Math.ceil(k * (1 - 0.8 * chase) * (c.rut ? 0.6 : 1))))
      }
    }
    return 0
  }
  function* getUp(): Plan {
    const k = r() + c.wild * 1.6,
      hot = c.me.meter >= 1 && r() < Z.fire * 0.5
    if (k < 0.14 + (hot ? 0.08 : 0)) {
      yield* press(hot ? 'dS+' : W.wake)
      yield* rest(12)
    } else if (k < 0.26) yield* jump(r() < 0.5 ? c.back : c.fwd)
    else if (k < 0.36) yield* grab('G')
    else if (k < 0.46) {
      yield c.back
      yield 0
      yield c.back
    } else yield* guard()
  }

  return {
    level: step,
    read,
    get plan() {
      return name
    },
  }
}
