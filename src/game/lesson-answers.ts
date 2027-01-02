import type { Desk, Plan } from './lesson-plan.ts'
import type { GameEvent } from '../events.ts'
import { BUFFER, IN } from '../sim/limits.ts'
import { FREE, STYLE } from '../sim/moves.ts'
import { ATTACK } from './lesson-plan.ts'

const { L, R, U, D, A, B, C } = IN
const AGAIN = 'One press is enough. Wait for the opening.',
  LATE = 'Too late. They could guard again.',
  SOON = 'Too soon. Let the swing pass.'

export function punish(d: Desk): Plan {
  const light = () => `${d.key('D')} + ${d.key('A')}`
  let reply = 0,
    contact = -1
  return {
    gap: 0.78,
    get late() {
      return d.delay + 76
    },
    missed: () => `Missed the window. Tap ${light()} as guard ends.`,
    fresh() {
      reply = 0
      contact = -1
    },
    cue: () =>
      (d.key('D') === '[↓]' ? 'Hold [↙]' : `Hold ${d.key('D')} + ${d.key('L')}`) + ` to block. Then ${light()}`,
    starts: (a) => (a & (D | L)) === (D | L),
    demo: () => (contact < 0 ? L | D : d.age - contact === 22 ? D | A : D),
    press(a, edge) {
      const { m, p } = d
      if (contact < 0) d.end(false, 'Too early. Hold your guard until the impact.')
      else if (p.state === 'guard' && (m.stop || p.stun > BUFFER))
        d.end(false, 'Still recovering. Wait for “Your turn”.')
      else if (edge !== A || !(a & D)) d.end(false, `Stay low. Answer with ${light()}`)
      if (reply) d.end(false, AGAIN)
      reply = d.age + 1
    },
    partner() {
      if (contact >= 0 && !reply && !d.m.stop && d.p.stun <= BUFFER + 1)
        d.say(`Your turn. Release back and tap ${light()}`, true)
      return d.age === d.delay ? D | C : 0
    },
    hear(...[event, e]: GameEvent) {
      if (event === 'block' || event === 'parry') {
        if (e.side !== 0) return d.end(false, 'Wait for a clean opening.')
        contact = d.age
        d.say('Blocked. Keep holding down…')
      }
      if (event !== 'hit') return
      if (e.by !== 0) d.end(false, 'Hold down and back through the strike.')
      else if (e.punish && reply && contact >= 0 && e.move === 'dA')
        d.end(true, 'Clean punish. They had no time to guard.')
      else d.end(false, e.counter ? SOON : LATE)
    },
  }
}

export function space(d: Desk): Plan {
  const mage = d.p.kit === 'ranger',
    free = d.m.fighters === FREE,
    reach = () => (mage ? `${d.key('D')} + ` : '') + d.key('B')
  let reply = 0
  return {
    gap: free && STYLE[d.p.kit] === 'mako' ? 1.6 : free && mage ? 1.2 : 1.13,
    late: 75,
    missed: () => `Out of reach. Stop sooner and press ${reach()}`,
    fresh() {
      reply = 0
    },
    cue: () => `Walk back with ${d.key('L')} and let the swing miss. Then ${reach()}`,
    starts: (a) => !!(a & L),
    demo: () => (d.age < 21 ? L : d.age === 21 ? (mage ? D | B : B) : 0),
    press(a, edge) {
      if (d.age < 7) d.end(false, 'Let them swing first. Take a step back.')
      else if (edge !== B || !!(a & D) !== mage) d.end(false, `Answer the miss with ${reach()}`)
      if (reply) d.end(false, AGAIN)
      reply = d.age + 1
    },
    partner() {
      if (!reply && d.age >= 12) d.say(`Step out, then ${reach()} as the swing passes.`, true)
      return d.age === 6 ? D | C : 0
    },
    hear(...[event, e]: GameEvent) {
      if (event === 'block' || event === 'parry') d.end(false, 'They touched your guard. Walk back a little longer.')
      if (event !== 'hit') return
      if (e.by !== 0) d.end(false, 'You were still in range. Walk back a little longer.')
      else if (e.punish && reply && e.move === (mage ? 'dB' : 'B'))
        d.end(true, 'Just out of reach. You caught the recovery.')
      else d.end(false, e.counter ? SOON : LATE)
    },
  }
}

export function air(d: Desk): Plan {
  const rise = () => `${d.key('D')} + ${d.key('C')}`
  let reply = 0,
    jump = -1
  return {
    gap: 1.9,
    get late() {
      return d.delay + 76
    },
    missed: () => 'Missed the jump. Strike just after takeoff.',
    fresh() {
      reply = 0
      jump = -1
    },
    cue: () => `Hold ${d.key('D')} and wait. When they jump, press ${rise()}`,
    starts: (a) => !!(a & D),
    demo: () => (jump >= 0 && d.age - jump === 16 ? D | C : D),
    press(a, edge) {
      if (jump < 0) d.end(false, 'Too early. Watch for both feet to lift.')
      else if (edge !== C || !(a & D)) d.end(false, `Strike upwards with ${rise()}`)
      if (reply) d.end(false, AGAIN)
      reply = d.age + 1
    },
    partner: () => (d.age === d.delay ? U | L : d.age === d.delay + 31 ? C : 0),
    hear(...[event, e]: GameEvent) {
      if (event === 'jump' && e.side === 1) {
        jump = d.age
        d.say(`They jumped. Strike up ${rise()}`, true)
      }
      if (event === 'block' || event === 'parry') d.end(false, 'Wait for a clean opening.')
      if (event !== 'hit') return
      if (e.by !== 0) d.end(false, 'Late. Strike as they rise.')
      else if (e.air && jump >= 0 && !d.p.air && e.move === 'dC') d.end(true, 'Intercepted before the kick landed.')
      else d.end(false, 'Catch them in the air. Watch the jump.')
    },
  }
}

export function confirm(d: Desk): Plan {
  let reply = 0,
    contact = -1,
    blocked = false,
    opened = false,
    guard = false,
    hitPass = false,
    blockPass = false
  const good = (text: string) => {
    if (blocked) blockPass = true
    else hitPass = true
    d.end(true, text)
  }
  return {
    gap: 0.82,
    late: 75,
    missed: () => `Stand close and tap ${d.key('A')} once.`,
    fresh() {
      reply = 0
      contact = -1
      blocked = opened = false
      guard = d.wins === 2 && !(hitPass && blockPass) ? !blockPass : d.random() < 0.5
    },
    cue: () => `Tap ${d.key('A')} once. It hits? Add ${d.key('B')} They block? Stop.`,
    starts: (a) => !!(a & ATTACK),
    demo: () => (d.age === -1 || d.age === 0 ? A : !blocked && contact >= 0 && d.age - contact === 7 ? B : 0),
    press(a, edge) {
      if (!opened) {
        if (edge !== A || a & (D | U)) d.end(false, `Start with just ${d.key('A')}`)
        opened = true
        return
      }
      if (contact < 0) d.end(false, 'You guessed. Watch the first strike land.')
      else if (blocked) d.end(false, 'They blocked. Stop after the first strike.')
      else if (edge !== B || a & (A | D)) d.end(false, `Release the first button. Tap ${d.key('B')} once.`)
      if (reply) d.end(false, AGAIN)
      reply = d.age + 1
    },
    partner() {
      if (!guard) return 0
      if (d.age === 0) d.q.input = R
      return R
    },
    hear(...[event, e]: GameEvent) {
      if (event === 'block' || event === 'parry') {
        if (e.side !== 1) return d.end(false, 'Wait for a clean opening.')
        blocked = true
        contact = d.age
        d.say('Blocked. Stop here.', true)
      }
      if (event !== 'hit') return
      if (e.by !== 0) d.end(false, 'Late. Strike as they rise.')
      else if (contact < 0 && e.move === 'A') {
        contact = d.age
        d.say(`Hit! Press ${d.key('B')} now.`, true)
      } else if (!blocked && reply && e.combo >= 2 && e.move === 'B') good('Confirmed. Two clean hits.')
      else d.end(false, `The combo dropped. Press ${d.key('B')} on impact.`)
    },
    after() {
      if (blocked && d.age - contact >= 28) good('Good stop. You stayed safe on block.')
      if (contact >= 0 && !blocked && !reply && d.age - contact > 25)
        d.end(false, `It hit. Add ${d.key('B')} as the strike lands.`)
    },
  }
}
