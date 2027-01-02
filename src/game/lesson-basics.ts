import type { Desk, Plan } from './lesson-plan.ts'
import type { GameEvent } from '../events.ts'
import { IN } from '../sim/limits.ts'
import { STYLE } from '../sim/moves.ts'
import { ATTACK, apart } from './lesson-plan.ts'

const { L, R, U, D, B, C, S, T, G } = IN

export function guard(d: Desk): Plan {
  const low = () => `${d.key('D')} + ${d.key('L')}`,
    leaps = STYLE[d.q.kit] === 'sable'
  let over = false,
    begun = -1,
    raised = false
  const above = () => {
    raised = true
    if (d.wins < 2) d.say(`${leaps ? 'They jump' : 'From above'}. Let go of ${d.key('D')} and keep ${d.key('L')}`, true)
  }
  return {
    gap: 1.32,
    late: 190,
    missed: () => `They could not reach you. Hold ${low()} and stay on your spot.`,
    fresh() {
      over = d.wins === 1 || (d.wins === 2 && d.random() < 0.5)
      begun = -1
      raised = false
    },
    cue: () =>
      d.wins === 0
        ? `Hold ${low()} to block the sweep.`
        : d.wins === 1
          ? `Start low with ${low()} ${leaps ? 'They jump' : 'A blow from above'}? Let go of ${d.key('D')}`
          : `Start low with ${low()} Sweep or ${leaps ? 'jump' : 'overhead'}, you decide.`,
    starts: (a) => !!(a & L),
    demo: () => (raised ? L : D | L),
    press: () => d.end(false, 'Only block this time. No strikes.'),
    partner() {
      if (d.age < d.delay) return 0
      if (over && leaps) return d.age === d.delay ? U | L : d.age === d.delay + 26 ? C : 0
      if (begun < 0 && apart(d) > 0.98) return L
      if (begun < 0) begun = d.age
      return d.age > begun ? 0 : over ? C : D | B
    },
    hear(...[event, e]: GameEvent) {
      if (over && (event === 'jump' || (event === 'swing' && !leaps)) && e.side === 1) above()
      if ((event === 'block' || event === 'parry') && e.side === 0)
        d.end(
          true,
          over
            ? 'Blocked standing. Blows from above beat a low guard.'
            : 'Blocked low. A sweep goes under a high guard.',
        )
      if (event !== 'hit' || e.by === 0) return
      d.end(
        false,
        over
          ? `It came from above. Let go of ${d.key('D')} and hold ${d.key('L')}`
          : `It came in low. Hold ${low()} together.`,
      )
    },
  }
}

export function grab(d: Desk): Plan {
  const close = () => apart(d) < d.p.d.throwReach - 0.04
  let tries = 0
  return {
    gap: 1.7,
    late: 150,
    rest: D | R,
    missed: () => `Walk in with ${d.key('R')} and press ${d.key('G')}`,
    fresh() {
      tries = 0
    },
    cue: () => `They block every strike. Walk in with ${d.key('R')} then press ${d.key('G')}`,
    starts: (a) => !!(a & (R | ATTACK)),
    demo: () => (tries ? 0 : close() ? G : R),
    press(_, edge) {
      if (edge !== G) return d.end(false, `They block that. Press ${d.key('G')} instead.`)
      tries++
      if (apart(d) > d.p.d.throwReach + 0.12) d.end(false, 'Too far away. Walk in until you touch.')
    },
    partner() {
      if (!tries && close()) d.say(`Close enough. Press ${d.key('G')} now.`, true)
      return D | R
    },
    hear(...[event, e]: GameEvent) {
      if (event === 'throw' && e.side === 0) d.end(true, 'Thrown. No guard stops a throw.')
      if (event === 'block' && e.side === 1) d.end(false, `They blocked. Press ${d.key('G')} instead.`)
    },
  }
}

const SLOW = [0.4, 0.55, 0.75]

interface Reach {
  input(): number
  readonly at: number
}
export function walkIn(d: Desk, wait: () => number): Reach {
  let at = -1
  return {
    input() {
      if (at >= 0) return d.age === at ? G : 0
      if (d.age < wait()) return 0
      if (apart(d) > d.q.d.throwReach - 0.06) return L
      at = d.age + 1
      return 0
    },
    get at() {
      return at
    },
  }
}

export function escape(d: Desk): Plan {
  let hold = -1,
    tapped = -1,
    walk = walkIn(d, () => d.delay)
  return {
    gap: 1.9,
    pace: SLOW,
    late: 260,
    missed: () => 'They never reached you. Stay on your spot.',
    fresh() {
      hold = tapped = -1
      walk = walkIn(d, () => d.delay)
    },
    cue: () => `They walk in and grab you. Tap ${d.key('G')} the moment they take hold.`,
    demo: () => (hold >= 0 && (d.age - hold === 4 || d.age - hold === 7) ? G : 0),
    press(_, edge) {
      if (edge !== G) d.end(false, `Only ${d.key('G')} breaks a throw.`)
      if (hold >= 0) tapped = d.age
    },
    partner: () => walk.input(),
    hear(...[event, e]: GameEvent) {
      if (event === 'throw') {
        if (e.side === 0) return d.end(false, 'You grabbed first. Good in a fight, but wait for theirs here.')
        hold = d.age
        d.say(`They have you. Tap ${d.key('G')} now!`, true)
      }
      if (event === 'parry' && e.tech) d.end(true, 'You broke free. No damage taken.')
      if (event === 'hit' && e.by === 1)
        d.end(
          false,
          tapped < 0
            ? `Too late. Tap ${d.key('G')} the moment they take hold.`
            : 'Just missed it. Tap a little earlier.',
        )
    },
  }
}

export function dodge(d: Desk): Plan {
  let walk = walkIn(d, () => d.delay)
  return {
    gap: 1.9,
    pace: SLOW,
    late: 260,
    missed: () => 'They never reached you. Stay on your spot.',
    fresh() {
      walk = walkIn(d, () => d.delay)
    },
    cue: () => `They walk in to grab you. Jump with ${d.key('U')} or strike first.`,
    demo: () => (walk.at >= 0 && d.age >= walk.at && d.age < walk.at + 4 ? U | L : 0),
    press(_, edge) {
      if (edge & (S | T)) d.end(false, `A quick ${d.key('A')} or a jump is enough.`)
    },
    partner() {
      if (walk.at < 0 && d.age > d.delay && apart(d) < 1.2) d.say(`They are close. Jump with ${d.key('U')} now!`, true)
      return walk.input()
    },
    hear(...[event, e]: GameEvent) {
      if (event === 'throw' && e.side === 1) d.end(false, `Grabbed. Jump with ${d.key('U')} as they step up to you.`)
      if (event === 'hit' && e.by === 0) d.end(true, 'Struck first. Their grab never came.')
      if (event === 'throw' && e.side === 0) d.end(true, 'You grabbed first. Just as good.')
    },
    after() {
      if (walk.at >= 0 && d.age > walk.at + 14) d.end(true, 'Gone in time. Nobody can grab you in the air.')
    },
  }
}
