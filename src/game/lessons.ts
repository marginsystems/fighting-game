import type { Lecture, Plan } from './lesson-plan.ts'
import type { Match } from '../sim/match.ts'
import type { Visit } from './visits.ts'
import type { Coach, Passed, Topic } from '../ui/contracts.ts'
import type { GameEvent } from '../events.ts'
import { IN } from '../sim/limits.ts'
import { air, confirm, punish, space } from './lesson-answers.ts'
import { dodge, escape, grab, guard } from './lesson-basics.ts'
import { SKILLS } from './lesson-skills.ts'
import { ATTACK } from './lesson-plan.ts'

interface Entry {
  name: string
  why: string
  plan: Lecture
}
const MAGE = 'ranger'

const LESSONS = {
  guard: {
    name: 'Guard',
    why: 'Hold down and back against the floor. Let go of down when they come from above.',
    plan: guard,
  },
  throw: {
    name: 'Throw',
    why: 'A throw goes through every guard. Use it when they stop striking and wait.',
    plan: grab,
  },
  escape: {
    name: 'Break a throw',
    why: 'Right after they grab there is a short time to break free. A quick tap saves all the damage.',
    plan: escape,
  },
  dodge: {
    name: 'Avoid a throw',
    why: 'Nobody can break a grab in a fight with the mage. Jump, back away or strike before it lands.',
    plan: dodge,
  },
  punish: {
    name: 'Block punish',
    why: 'After you block a big swing, they still need time to recover. A fast strike takes your turn back.',
    plan: punish,
  },
  air: {
    name: 'Anti-air',
    why: 'Watch their feet. When they leave the ground, strike up through their path before the kick lands.',
    plan: air,
  },
  space: {
    name: 'Whiff punish',
    why: 'Make a swing miss by a step. Reach back in before they can guard. Too far back and you miss too.',
    plan: space,
  },
  confirm: {
    name: 'Hit confirm',
    why: 'Start with one safe strike. Commit to the next one only when you see the hit. Stop if they block.',
    plan: confirm,
  },
} satisfies Record<string, Entry>

const skillOf = (kit: string) => Object.entries(SKILLS).find(([who]) => who === kit)?.[1]

export const ownLesson = (kit: string): string => skillOf(kit)?.id ?? ''

const entry = (id: string, kit: string): Entry | undefined =>
  skillOf(kit)?.id === id ? skillOf(kit) : Object.entries(LESSONS).find(([key]) => key === id)?.[1]

export const throwLesson = (mage: boolean): string => (mage ? 'dodge' : 'escape')

export function lessonsFor(kit: string, rival = '', dodges = false): Topic[] {
  const mage = kit === MAGE || rival === MAGE,
    own = ownLesson(kit)
  const ids = ['guard', 'throw', throwLesson(mage), own, 'punish', 'air', 'space', 'confirm']
  if (dodges && !mage) ids.push('dodge')
  return ids.flatMap((id) => {
    const found = entry(id, kit)
    return found ? [{ id, name: found.name, why: found.why }] : []
  })
}

export function nextLesson(lessons: readonly Topic[], cleared: readonly string[], last?: string): Topic | undefined {
  const at = lessons.findIndex((topic) => topic.id === last) + 1
  return [...lessons.slice(at), ...lessons.slice(0, at)].find((topic) => !cleared.includes(topic.id))
}

export const LESSON_IDS: readonly string[] = [...Object.keys(LESSONS), ...Object.values(SKILLS).map((s) => s.id)]

interface LessonOptions {
  label: (action: string) => string
  show: (coach: Coach) => void
  held?: (labels: readonly string[]) => void
  visit?: Pick<Visit, 'start' | 'rep'> | null
  done: (result: Passed) => void
  random?: () => number
  watch?: boolean
}

export interface Lesson {
  inputs: (a: number) => [number, number]
  hear: (...[event, e]: GameEvent) => void
  after: () => void
  refresh(): void
  again(): void
  demo(): number
  readonly speed: number
  readonly keys: number
}
const PACE = [0.55, 0.8, 1],
  PAUSE = 74,
  READ = 130,
  ENOUGH = 40,
  LEAD = 40,
  WAIT = 30,
  MOVE = IN.L | IN.R | IN.U | IN.D,
  KEYS = ['U', 'D', 'L', 'R', 'A', 'B', 'C', 'S', 'T', 'G'] as const,
  STUCK = 3

export function createLesson(
  id: string,
  m: Match,
  { label, show, held, visit, done, random = Math.random, watch = false }: LessonOptions,
): Lesson {
  const [p, q] = m.f,
    chosen = entry(id, p.kit)
  if (!chosen) throw new Error('unknown lesson ' + id)
  const { name, why } = chosen
  let wins = 0,
    attempts = 0,
    misses = 0,
    age = -1,
    delay = 0,
    lead = 0,
    keys = 0,
    pause = 0,
    opening = 0,
    down = 0,
    length = 0,
    awake = false,
    watching = watch,
    ready = false,
    tried = false,
    finished = false,
    outcome: { ok: boolean; text: string } | null = null,
    last = '',
    shown: Coach = { id, name, why, wins, attempts, speed: 1, line: '', state: '' }
  const report = (line: string, state = '') => {
    const stamp = line + state + wins
    if (stamp === last) return
    last = stamp
    shown = { id, name, why, wins, attempts, speed: pace(), line, state }
    show(shown)
  }
  const plan: Plan = chosen.plan({
    m,
    p,
    q,
    get wins() {
      return wins
    },
    get age() {
      return age
    },
    get delay() {
      return delay
    },
    random,
    key: (action) => '[' + label(action) + ']',
    say: (line, now) => report(line, watching ? 'watch' : now ? 'now' : ''),
    end(ok, text) {
      outcome ??= { ok, text }
    },
  })
  const pace = () => (plan.pace ?? PACE)[Math.min(wins, 2)]
  function reset() {
    age = -1
    delay = 16 + Math.floor(random() * 32)
    lead = watching ? LEAD : plan.starts ? 0 : WAIT
    pause = opening = 0
    ready = tried = false
    outcome = null
    last = ''
    m.start()
    m.fight()
    plan.fresh()
    p.x = p.prevX = -plan.gap / 2
    q.x = q.prevX = plan.gap / 2
    report(cue(), watching ? 'watch' : '')
  }
  const cue = () => (watching || plan.starts || awake ? '' : `Tap [${label('R')}] to begin. `) + plan.cue()
  function begin(a: number) {
    if (watching) return lead-- <= 0
    if (!ready && a & ATTACK) {
      report('Release the attack buttons to begin.')
      return false
    }
    ready = true
    report(cue())
    if (plan.starts) return plan.starts(a)
    if (awake) return lead-- <= 0
    opening = a & MOVE
    return !!opening
  }
  function light(a: number) {
    if (a !== down) held?.(KEYS.filter((key) => a & IN[key]).flatMap((key) => label(key).split('] [')))
    down = a
  }
  function inputs(a: number): [number, number] {
    const fresh = a & ~keys & ATTACK
    keys = a
    if (pause && fresh && length - pause >= ENOUGH) pause = 1
    const pair = answer(a)
    light(watching ? pair[0] : a)
    return pair
  }
  function answer(a: number): [number, number] {
    const rest = plan.rest ?? 0
    if (watching && a & ATTACK && !ready) {
      watching = false
      reset()
    }
    if (finished || pause || outcome) return [0, outcome?.ok ? 0 : rest]
    if (watching) a = plan.demo()
    if (age < 0) tried = begin(a)
    if (!tried) return [0, rest]
    awake ||= !watching && !!a
    opening &= a
    a &= ~opening
    age++
    const edge = a & ~p.input & ATTACK
    if (edge) plan.press(a, edge)
    return [a, plan.partner(a)]
  }
  function conclude({ ok, text }: { ok: boolean; text: string }) {
    pause = length = ok ? PAUSE : READ
    if (watching) return report(ok ? 'Now you.' : plan.cue(), 'watch')
    attempts++
    if (ok) wins++
    misses = ok ? 0 : misses + 1
    report(text, ok ? 'good' : 'retry')
    visit?.rep(id, ok, wins === 3)
  }
  function after() {
    if (finished || !tried) return
    if (pause) {
      if (--pause > 0) return
      if (m.cinema) pause = 1
      else if (wins === 3) {
        finished = true
        done({ id, attempts })
      } else {
        watching = !watching && misses === STUCK
        if (watching) misses = 0
        reset()
      }
      return
    }
    plan.after?.()
    if (age > plan.late) outcome ??= { ok: false, text: plan.missed() }
    if (outcome) conclude(outcome)
  }
  visit?.start(id)
  reset()
  return {
    inputs,
    after,
    demo: () => plan.demo(),
    again() {
      watching = true
      misses = 0
      reset()
    },
    hear(...event) {
      if (age >= 0 && !outcome && !finished) plan.hear(...event)
    },
    refresh() {
      show(shown)
    },
    get keys() {
      return keys
    },
    get speed() {
      return pause || finished ? 1 : pace()
    },
  }
}
