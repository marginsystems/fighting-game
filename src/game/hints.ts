import type { EventMap } from '../events.ts'
import type { Fighter } from '../sim/fighter.ts'
import type { Match } from '../sim/match.ts'
import type { Advice, CornerRow } from '../ui/contracts.ts'
import type { Input } from './input.ts'
import type { Device } from './keys.ts'
import type { Memory } from './settings.ts'
import { BARS, IN } from '../sim/limits.ts'
import { plain } from '../names.ts'

const { L, R, D } = IN
type Label = (action: string) => string
interface HintOptions {
  label: Label
  memory: Memory
}
type Learned = 'hit' | 'block' | 'swing' | 'throw' | 'super' | 'grow' | 'parry'
export type HintEvent = { [K in Learned]: [name: K, data: EventMap[K]] }[Learned]
interface Hint {
  id: string
  late?: boolean
  urgent?: boolean
  has?(f: Fighter): string | undefined
  text(k: Label, f: Fighter, back: string, fwd: string, alone: boolean, mage: boolean): string
}
interface Seat {
  left: Set<string>
  shown: number
  device?: Device
  face?: number
}

const kept = (f: Fighter) => {
  const id = f.d?.moves.bS?.keep?.[1]
  return id ? f.d.moves[id] : undefined
}
const skill = (f: Fighter) => (kept(f) || f.d?.moves.bS)?.name,
  named = (f: Fighter) => (kept(f) ? 'Hold: ' : '') + plain(skill(f) ?? '')
const walk = (k: Label) => `[${k('L')}] [${k('R')}] Walk`
const strike = (k: Label) => `[${k('A')}] Strike`
const block = (k: Label, back: string) => `[${k(back)}] Hold back to block`
const escape = (k: Label, mage: boolean) =>
  mage ? `[${k('U')}] Jump before they grab you` : `[${k('G')}] Break free when grabbed`
const LESSONS: Hint[] = [
  { id: 'walk', text: walk },
  { id: 'strike', text: strike },
  {
    id: 'string',
    text: (k, f) =>
      f.kit === 'ranger'
        ? `[${k('A')}] [${k('B')}] [${k('C')}] Jab · cross · hook`
        : `[${k('A')}] [${k('A')}] [${k('A')}] Keep hitting`,
  },
  { id: 'special', text: (k) => `[${k('S')}] Special` },
  { id: 'skill', has: skill, text: (k, f, back) => `[${k(back)}] + [${k('S')}] ${named(f)}` },
  { id: 'block', text: (k, _f, back) => block(k, back) },
  { id: 'throw', text: (k, _f, _back, _fwd, alone) => `[${k('G')}] ${alone ? 'Throw, up close' : 'Throw a blocker'}` },
  { id: 'low', late: true, text: (k, _f, back) => `[${k('D')}] + [${k(back)}] Block low blows` },
  { id: 'tech', late: true, text: (k, _f, _back, _fwd, _alone, mage) => escape(k, mage) },
  { id: 'close', late: true, text: (k, _f, _back, fwd) => `[${k(fwd)}] Too far, step closer` },
  {
    id: 'super',
    late: true,
    has: (f) => f.d?.moves.T?.name,
    text: (k, f) => `[${k('T')}] Super: ${plain(f.d.moves.T.name ?? '')}`,
  },
]
const lesson = (id: string) => LESSONS.find((l) => l.id === id)!
const PRACTICE = ['walk', 'strike', 'special', 'skill', 'throw', 'super'].map(lesson)
export function opening({ label, memory }: HintOptions): string[] {
  if (!memory.settings.hints) return []
  const starters = { walk, strike, block: (k: Label) => block(k, 'L') }
  return Object.entries(starters)
    .filter(([id]) => !memory.data.taught.includes(id))
    .map(([, line]) => line(label))
}
const WAITS = 6,
  SOON = 3,
  ROOM = 0.45

const goesLow = (f: Fighter, e: EventMap['hit'] | EventMap['block']) => {
  const d = e.move === 'shot' ? null : f.def
  return !!d && d.hits.some((h) => h.level === 'low')
}
const stands = (f: Fighter) => !!(f.input & (f.face > 0 ? L : R)) && !(f.input & D)
const tooFar = (f: Fighter, foe: Fighter) => !!f.def && Math.abs(foe.x - f.x) > f.def.hits[0].box[2] + ROOM

export interface Corners {
  step(): void
  hear(...[name, e]: HintEvent): void
  update(on: boolean): void
}
export function createCorners(
  match: Match,
  input: Pick<Input, 'label' | 'deviceFor'>,
  show: (side: number, rows: CornerRow[]) => void,
): Corners {
  const seats: Seat[] = [0, 1].map(() => ({ left: new Set(['walk', 'block', 'strike', 'special', 'throw']), shown: 0 }))
  const live = () => match.round === 1 && match.phase === 'fight'
  function draw(side: number, visible: boolean) {
    const seat = seats[side],
      { left } = seat
    if (!visible || !left.size) {
      if (seat.shown) {
        seat.shown = 0
        show(side, [])
      }
      return
    }
    const device = input.deviceFor(side),
      face = match.f[side].face
    if (seat.shown === left.size && seat.device === device && (seat.face === face || !left.has('block'))) return
    seat.shown = left.size
    seat.device = device
    seat.face = face
    const key = (a: string) => input.label(side, a, device),
      rows: CornerRow[] = []
    if (left.has('walk')) rows.push({ id: 'walk', keys: [key('L'), key('R')] })
    if (left.has('block')) rows.push({ id: 'block', keys: [key(face > 0 ? 'L' : 'R')] })
    if (left.has('strike')) rows.push({ id: 'strike', keys: [key('A')] })
    if (left.has('special')) rows.push({ id: 'special', keys: [key('S')] })
    if (left.has('throw')) rows.push({ id: 'throw', keys: [key('G')] })
    show(side, rows)
  }
  return {
    step() {
      if (!live()) return
      for (let i = 0; i < 2; i++) if (match.f[i].state === 'walk') seats[i].left.delete('walk')
    },
    hear(...[name, e]: HintEvent) {
      if (!live() || !seats[e.side]) return
      const { left } = seats[e.side]
      if (name === 'block' || (name === 'parry' && !e.tech)) left.delete('block')
      if (name === 'throw') left.delete('throw')
      if (name === 'swing') {
        const f = match.f[e.side],
          move = f.def
        if (move?.super || f.press === 'T') return
        if (e.special) left.delete('special')
        else if (move && !move.grab) left.delete('strike')
      }
    },
    update(on: boolean) {
      const visible = on && live() && !match.cinema
      draw(0, visible)
      draw(1, visible)
    },
  }
}

export interface Hints {
  on: boolean | 'practice'
  basics: (f: Fighter) => boolean
  readonly left: number
  close(): void
  wants: (id: string) => boolean
  done: (id: string) => void
  again(): void
  hear(...[name, e]: HintEvent): void
  update(real: number, m: Match, away?: boolean): void
}
export function createHints({ say, label, memory }: HintOptions & { say: (text: string) => void }): Hints {
  let now: Hint | null = null,
    on = false,
    alone = false,
    walked = 0,
    wait = 0,
    shown = '',
    match: Match | null = null,
    time = 0,
    beaten = -9,
    stopped: number[] = [],
    wide = 0,
    blocks = 0
  const needs = new Map<string, number>()
  const { data, settings } = memory,
    known = (id: string) => data.taught.includes(id)
  const learn = (id: string) => {
    needs.delete(id)
    if (known(id)) return
    data.taught.push(id)
    memory.save()
    if (now?.id === id) {
      now = null
      wait = 0.9
    }
  }
  const show = (text: string) => {
    if (text !== shown) {
      shown = text
      say(text)
    }
  }
  const next = (f: Fighter) =>
    (alone ? PRACTICE : LESSONS).find((l) => (alone || !l.late) && !known(l.id) && (!l.has || l.has(f))) || null
  const need = (id: string) => {
    if ((!alone || id === 'close') && !known(id) && now?.id !== id) needs.set(id, time + WAITS)
  }
  const calm = () => {
    now = null
    needs.clear()
    beaten = -9
    stopped = []
    wide = 0
  }
  return {
    get on() {
      return on
    },
    set on(v: boolean | 'practice') {
      on = !!v && settings.hints
      alone = v === 'practice'
      calm()
      if (!on) show('')
      else wait = 1.2
    },
    basics: (f: Fighter) => on && alone && settings.hints && !!next(f),
    get left() {
      return LESSONS.filter((l) => !known(l.id)).length
    },
    close() {
      if (now) learn(now.id)
    },
    wants: (id: string) => settings.hints && !known(id),
    done: learn,
    again() {
      data.taught.length = 0
      memory.save()
      calm()
      walked = blocks = 0
      wait = 0.5
    },
    hear(...[name, e]: HintEvent) {
      if (!on || !match) return
      const [me, foe] = match.f
      if (name === 'hit' && e.by === 0 && !e.armor) {
        stopped = []
        wide = 0
        learn('strike')
        if (now?.id === 'close') learn('close')
        if (e.combo >= 3) learn('string')
      }
      if (name === 'hit' && e.side === 0 && e.dmg && !e.armor) {
        if (goesLow(foe, e) && stands(me)) need('low')
        if (time - beaten < SOON) need('block')
        beaten = time
      }
      if (name === 'block' && e.side === 0) {
        blocks++
        if (goesLow(foe, e)) learn('low')
        if (now?.id === 'block' || blocks >= 4) learn('block')
      }
      if (name === 'block' && e.side === 1) {
        wide = 0
        stopped = stopped.filter((t: number) => time - t < SOON)
        if (stopped.push(time) > 1) need('throw')
      }
      if (name === 'throw') {
        if (e.side === 0) learn('throw')
        else need('tech')
      }
      if (name === 'parry' && e.tech && e.side === 0) learn('tech')
      if (name === 'super' && e.side === 0) learn('super')
      if (name === 'grow' && e.side === 0) learn('skill')
      if (name === 'swing' && e.side === 0) {
        if (me.id?.startsWith('bS')) {
          if (!me.def?.keep) learn('skill')
        } else if (e.special) learn('special')
        else if (me.def?.hits.length && foe) {
          wide = tooFar(me, foe) ? wide + 1 : 0
          if (wide > 2) need('close')
        }
      }
    },
    update(real: number, m: Match, away = false) {
      match = m
      if (!on) return
      const f = m.f[0]
      if (away) {
        show('')
        return
      }
      if (m.phase !== 'fight') {
        if (now?.late) now = null
        show('')
        return
      }
      time += real
      if (f.state === 'walk') {
        walked += real
        if (walked > 0.35) learn('walk')
      }
      if (f.meter >= BARS) need('super')
      for (const [id, until] of needs) if (time > until) needs.delete(id)
      const urgent = !(now && now.urgent) && [...needs.keys()].map(lesson).find((l) => !l.has || l.has(f))
      if (urgent) {
        needs.delete(urgent.id)
        now = { ...urgent, urgent: true }
        wait = 0
      }
      if (wait > 0) {
        wait -= real
        show('')
        return
      }
      now ||= next(f)
      const [back, fwd] = f.face > 0 ? ['L', 'R'] : ['R', 'L']
      show(now ? now.text(label, f, back, fwd, alone, m.hasMage) : '')
    },
  }
}

const causes = ['open', 'low', 'grab', 'shot', 'busy', 'air', 'super'] as const
type Cause = (typeof causes)[number]
interface Counts {
  blocked: number
  thrown: number
  walls: number
  landed: number
  wide: number
  struck: number
  full: number
  supers: number
  skills: number
}
const tally = () => ({ n: 0, dmg: 0, part: 0 })
type FightStats = Counts & Record<Cause, ReturnType<typeof tally>>
type Summary = FightStats & { foe: string; met: number }
interface Tip {
  id: string
  n(stats: Summary): number
  share(stats: Summary): number
  text(k: Label, f: Fighter, mage: boolean): string
  why(stats: Summary): string
  has?(f: Fighter): string | undefined
}
const TIPS: Tip[] = [
  {
    id: 'open',
    n: (c) => c.open.n,
    share: (c) => c.open.part,
    text: (k) => `[${k('L')}] Hold back to block`,
    why: (c) => `You blocked ${c.blocked} of ${c.met} attacks`,
  },
  {
    id: 'low',
    n: (c) => c.low.n,
    share: (c) => c.low.part,
    text: (k) => `[${k('D')}] + [${k('L')}] Crouch to block low blows`,
    why: (c) => `${c.low.n} low blows got under your guard`,
  },
  {
    id: 'grab',
    n: (c) => c.thrown,
    share: (c) => c.grab.part,
    text: (k, _f, mage) => escape(k, mage),
    why: (c) => `${c.foe} threw you ${c.thrown} times`,
  },
  {
    id: 'shot',
    n: (c) => c.shot.n,
    share: (c) => c.shot.part,
    text: (k) => `[${k('U')}] Jump over shots`,
    why: (c) => `${c.shot.n} shots hit you`,
  },
  {
    id: 'busy',
    n: (c) => c.busy.n,
    share: (c) => c.busy.part,
    text: (k) => `[${k('L')}] Block first, then strike`,
    why: (c) => `${c.busy.n} attacks hit you while you struck`,
  },
  {
    id: 'air',
    n: (c) => c.air.n,
    share: (c) => c.air.part,
    text: (k) => `[${k('L')}] Jump less, block more`,
    why: (c) => `${c.air.n} attacks hit you in the air`,
  },
  {
    id: 'wall',
    n: (c) => c.walls - 2,
    share: (c) => 0.15 + (0.5 * c.walls) / (c.walls + c.landed),
    text: (k) => `[${k('G')}] Throw a blocker`,
    why: (c) => `${c.foe} blocked ${c.walls} of your ${c.walls + c.landed} attacks`,
  },
  {
    id: 'far',
    n: (c) => c.wide - 3,
    share: (c) => 0.15 + (0.5 * c.wide) / c.struck,
    text: (k) => `[${k('R')}] Step closer, then strike`,
    why: (c) => `${c.wide} of your ${c.struck} attacks were too far away`,
  },
  {
    id: 'full',
    n: (c) => c.full - 3,
    share: () => 0.4,
    text: (k, f) => `[${k('T')}] Super: ${plain(f.d.moves.T.name ?? '')}`,
    why: (c) => `Your meter was full for ${Math.round(c.full)} seconds`,
  },
  {
    id: 'skill',
    n: (c) => (c.skills ? 0 : 2),
    share: () => 0.2,
    has: skill,
    text: (k, f) => `[${k('L')}] + [${k('S')}] ${named(f)}`,
    why: () => 'You did not use it in this fight',
  },
]
interface Coaching {
  start(match?: Match | null): void
  hear(...[name, e]: HintEvent): void
  update(real: number): void
  tell(foe: string): Advice | null
}
export function createAdvice({ label }: Pick<HintOptions, 'label'>): Coaching {
  let c: FightStats | null = null,
    m: Match | null = null,
    last = '',
    cause: Cause | null = null
  return {
    start(match: Match | null = null) {
      m = match
      cause = null
      c = m && {
        blocked: 0,
        thrown: 0,
        walls: 0,
        landed: 0,
        wide: 0,
        struck: 0,
        full: 0,
        supers: 0,
        skills: 0,
        open: tally(),
        low: tally(),
        grab: tally(),
        shot: tally(),
        busy: tally(),
        air: tally(),
        super: tally(),
      }
    },
    hear(...[name, e]: HintEvent) {
      if (!c || !m || m.phase !== 'fight') return
      const [me, foe] = m.f
      if (name === 'hit' && e.side === 0 && !e.armor) {
        if (/G$/.test(e.move || '')) cause = 'grab'
        else if (e.scene) cause = foe.def?.super || cause === 'super' ? 'super' : 'grab'
        else if (e.opener) cause = 'super'
        else if (!(e.combo > 1) || !cause) {
          cause =
            e.move === 'shot'
              ? 'shot'
              : goesLow(foe, e) && stands(me)
                ? 'low'
                : e.counter || e.punish
                  ? 'busy'
                  : e.air
                    ? 'air'
                    : 'open'
          c[cause].n++
        }
        c[cause].dmg += e.dmg
      }
      if (name === 'hit' && e.side === 1 && !e.scene && !(e.combo > 1)) c.landed++
      if (name === 'block') {
        if (e.side === 0) c.blocked++
        else c.walls++
      }
      if (name === 'throw' && e.side === 1) c.thrown++
      if (name === 'super' && e.side === 0) c.supers++
      if (name === 'super' && e.side === 1) cause = 'super'
      if (name === 'grow' && e.side === 0) c.skills++
      if (name === 'swing' && e.side === 0) {
        if (me.id?.startsWith('bS') && !me.def?.keep) c.skills++
        if (!e.special && me.def && !me.def.grab && me.def.hits.length) {
          c.struck++
          if (tooFar(me, foe)) c.wide++
        }
      }
    },
    update(real: number) {
      if (c && m?.phase === 'fight' && !c.supers && m.f[0].meter >= BARS) c.full += real
    },
    tell(foe: string): Advice | null {
      if (!c || !m) return null
      const f = m.f[0],
        stats = c,
        sum = causes.reduce((n, key) => n + stats[key].dmg, 0) || 1,
        all: Summary = { ...stats, foe, met: stats.blocked }
      for (const n of causes) {
        all[n] = { ...stats[n], part: stats[n].dmg / sum }
        if (n !== 'super' && n !== 'grab') all.met += stats[n].n
      }
      const best = TIPS.filter((t) => t.n(all) > 1 && (!t.has || t.has(f)))
        .map((t): [Tip, number] => [t, t.share(all) * (t.id === last ? 0.4 : 1)])
        .sort((a, b) => b[1] - a[1])[0]?.[0]
      if (!best) return null
      last = best.id
      return { id: best.id, text: best.text(label, f, !!m?.hasMage), why: best.why(all) }
    },
  }
}
