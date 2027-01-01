import type { Match } from '../sim/match.ts'
import type { Visit } from './visits.ts'
import type { Coach, Passed } from '../ui/contracts.ts'
import type { GameEvent } from '../events.ts'
import { BUFFER, IN } from '../sim/limits.ts'
import { FREE, STYLE } from '../sim/moves.ts'

export const LESSONS = {
  punish: {
    name: 'Block punish',
    why: 'After you block a big swing, they still need time to recover. A fast strike takes your turn back.',
  },
  space: {
    name: 'Whiff punish',
    why: 'Make a swing miss by a step. Reach back in before they can guard. Too far back and you miss too.',
  },
  air: {
    name: 'Anti-air',
    why: 'Watch their feet. When they leave the ground, strike up through their path before the kick lands.',
  },
  confirm: {
    name: 'Hit confirm',
    why: 'Start with one safe strike. Commit to the next one only when you see the hit. Stop if they block.',
  },
}
const { L, R, U, D, A, B, C, S, T, G } = IN,
  ATTACK = A | B | C | S | T | G
const pace = [0.55, 0.8, 1]

interface LessonOptions {
  label: (action: string) => string
  show: (coach: Coach) => void
  visit?: Pick<Visit, 'start' | 'rep'> | null
  done: (result: Passed) => void
  random?: () => number
}
export function isLesson(id: string): id is keyof typeof LESSONS {
  return Object.hasOwn(LESSONS, id)
}

export interface Lesson {
  inputs: (a: number) => [number, number]
  hear: (...[event, e]: GameEvent) => void
  after: () => void
  refresh(): void
  readonly speed: number
}
export function createLesson(
  id: keyof typeof LESSONS,
  m: Match,
  { label, show, visit, done, random = Math.random }: LessonOptions,
): Lesson {
  const { name, why } = LESSONS[id],
    [p, q] = m.f
  const mage = p.kit === 'ranger',
    free = m.fighters === FREE
  const gap =
    id === 'punish'
      ? 0.78
      : id === 'air'
        ? 1.9
        : id === 'confirm'
          ? 0.82
          : free && STYLE[p.kit] === 'mako'
            ? 1.6
            : free && mage
              ? 1.2
              : 1.13
  const key = (a: string) => '[' + label(a) + ']'
  const light = () => key('D') + ' + ' + key('A')
  const reach = () => (mage ? key('D') + ' + ' : '') + key('B')
  const rise = () => key('D') + ' + ' + key('C')
  const cue = {
    punish: () =>
      (label('D') === '↓' ? 'Hold [↙]' : 'Hold ' + key('D') + ' + ' + key('L')) + ' to block. Then ' + light(),
    space: () => 'Walk back ' + key('L') + '. Let the swing miss, then ' + reach(),
    air: () => 'Hold ' + key('D') + '. When they jump, press ' + rise(),
    confirm: () => 'Tap ' + key('A') + '. Hit? Add ' + key('B') + '. Block? Stop.',
  }[id]
  let wins = 0,
    attempts = 0,
    age: number,
    delay: number,
    reply: number,
    contact: number,
    block: boolean,
    jumping: boolean,
    outcome: { ok: boolean; text: string } | null,
    pause: number,
    last: string | null,
    ready: boolean,
    tried: boolean,
    guard: boolean,
    opened: boolean
  let shown: Coach,
    speed: number,
    hitPass = false,
    blockPass = false,
    finished = false
  const report = (line: string, state = '') => {
    const stamp = line + state + wins
    if (stamp === last) return
    last = stamp
    shown = { id, name, why, wins, attempts, speed, line, state }
    show(shown)
  }
  function reset() {
    speed = pace[wins]
    age = -1
    delay = 16 + Math.floor(random() * 32)
    reply = 0
    contact = -1
    block = jumping = ready = tried = opened = false
    outcome = null
    pause = 0
    last = null
    guard = wins === 2 && !(hitPass && blockPass) ? !blockPass : random() < 0.5
    m.start()
    m.fight()
    p.x = p.prevX = -gap / 2
    q.x = q.prevX = gap / 2
    report(cue())
  }
  const finish = (ok: boolean, text: string) => {
    outcome ??= { ok, text }
  }
  function press(a: number, edge: number) {
    if (id === 'punish') {
      if (!block) finish(false, 'Too early. Hold your guard until the impact.')
      else if (p.state === 'guard' && (m.stop || p.stun > BUFFER))
        finish(false, 'Still recovering. Wait for “Your turn”.')
      else if (edge !== A || !(a & D)) finish(false, 'Stay low. Answer with ' + light())
      else if (reply) finish(false, 'One clean strike. Wait for the block.')
    } else if (id === 'space') {
      if (age < 7) finish(false, 'Let them swing first. Take a step back.')
      else if (edge !== B || !!(a & D) !== mage) finish(false, 'Answer the miss with ' + reach())
    } else if (id === 'air') {
      if (!jumping) finish(false, 'Too early. Watch for both feet to lift.')
      else if (edge !== C || !(a & D)) finish(false, 'Strike upwards with ' + rise())
    } else if (!opened) {
      if (edge !== A || a & (D | U)) finish(false, 'Start with just ' + key('A'))
      opened = true
      return
    } else if (contact < 0) finish(false, 'You guessed. Watch the first strike land.')
    else if (block) finish(false, 'They blocked. Stop after the first strike.')
    else if (edge !== B || a & (A | D)) finish(false, 'Release the first button. Tap ' + key('B') + ' once.')
    if (reply) finish(false, 'One press is enough. Wait for the opening.')
    reply = age + 1
  }
  function inputs(a: number): [number, number] {
    if (finished || pause || outcome) return [0, 0]
    if (!ready) {
      if (a & ATTACK) {
        report('Release the attack buttons to begin.')
        return [0, 0]
      }
      ready = true
    }
    if (age < 0) {
      report(cue())
      const start =
        id === 'punish' ? (a & (D | L)) === (D | L) : id === 'air' ? a & D : id === 'space' ? a & L : a & ATTACK
      if (!start) return [0, 0]
      tried = true
    }
    age++
    const edge = a & ~p.input & ATTACK
    if (edge) press(a, edge)
    let partner = 0
    if (id === 'space') {
      if (age === 6) partner = D | C
      if (!reply && age >= 12) report('Step out, then ' + reach() + ' as the swing passes.', 'now')
    } else if (id === 'punish') {
      if (age === delay) partner = D | C
      if (block && !reply && !m.stop && p.stun <= BUFFER + 1)
        report('Your turn. Release back and tap ' + light(), 'now')
    } else if (id === 'air') {
      if (age === delay) partner = U | L
      if (age === delay + 31) partner = C
    } else if (guard) {
      if (age === 0) q.input = R
      partner = R
    }
    return [a, partner]
  }
  function hear(...[event, e]: GameEvent) {
    if (age < 0 || outcome || finished) return
    if (event === 'jump' && e.side === 1 && id === 'air') {
      jumping = true
      report('They jumped. Strike up ' + rise(), 'now')
    }
    if (event === 'block' || event === 'parry') {
      if (e.side === 0 && id === 'punish') {
        block = true
        contact = age
        report('Blocked. Keep holding down…')
      } else if (e.side === 1 && id === 'confirm') {
        block = true
        contact = age
        report('Blocked. Stop here.', 'now')
      } else
        finish(
          false,
          id === 'space' ? 'They touched your guard. Walk back a little longer.' : 'Wait for a clean opening.',
        )
    }
    if (event !== 'hit') return
    if (e.by !== 0)
      return finish(
        false,
        id === 'punish'
          ? 'Hold down and back through the strike.'
          : id === 'space'
            ? 'You were still in range. Walk back a little longer.'
            : 'Late. Strike as they rise.',
      )
    if (id === 'confirm') {
      if (contact < 0 && e.move === 'A') {
        contact = age
        report('Hit! Press ' + key('B') + ' now.', 'now')
      } else if (!block && reply && e.combo >= 2 && e.move === 'B') finish(true, 'Confirmed. Two clean hits.')
      else finish(false, 'The combo dropped. Press ' + key('B') + ' on impact.')
    } else if (id === 'air') {
      if (e.air && jumping && !p.air && e.move === 'dC') finish(true, 'Intercepted before the kick landed.')
      else finish(false, 'Catch them in the air. Watch the jump.')
    } else if (
      e.punish &&
      reply &&
      (id === 'punish' ? block && e.move === 'dA' : !block && e.move === (mage ? 'dB' : 'B'))
    ) {
      finish(
        true,
        id === 'space' ? 'Just out of reach. You caught the recovery.' : 'Clean punish. They had no time to guard.',
      )
    } else finish(false, e.counter ? 'Too soon. Let the swing pass.' : 'Too late. They could guard again.')
  }
  function after() {
    if (finished || !tried) return
    if (pause) {
      if (--pause === 0) {
        if (wins < 3) reset()
        else {
          finished = true
          done({ id, attempts })
        }
      }
      return
    }
    if (id === 'confirm' && block && age - contact >= 28) finish(true, 'Good stop. You stayed safe on block.')
    if (id === 'confirm' && contact >= 0 && !block && !reply && age - contact > 25)
      finish(false, 'It hit. Add ' + key('B') + ' as the strike lands.')
    if (age > (id === 'confirm' || id === 'space' ? 75 : delay + 76))
      finish(
        false,
        id === 'space'
          ? 'Out of reach. Stop sooner and press ' + reach()
          : id === 'air'
            ? 'Missed the jump. Strike just after takeoff.'
            : id === 'punish'
              ? 'Missed the window. Tap ' + light() + ' as guard ends.'
              : 'Stand close and tap ' + key('A') + ' once.',
      )
    if (!outcome) return
    attempts++
    if (outcome.ok) {
      wins++
      if (id === 'confirm') {
        if (block) blockPass = true
        else hitPass = true
      }
    }
    pause = 74
    report(outcome.text, outcome.ok ? 'good' : 'retry')
    visit?.rep(id, outcome.ok, wins === 3)
  }
  visit?.start(id)
  reset()
  return {
    inputs,
    hear,
    after,
    refresh() {
      show(shown)
    },
    get speed() {
      return pause || finished ? 1 : pace[wins]
    },
  }
}
