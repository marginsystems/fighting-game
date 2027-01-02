import type { Desk, Lecture } from './lesson-plan.ts'
import type { FighterId } from '../sim/types.ts'
import type { GameEvent } from '../events.ts'
import { IN } from '../sim/limits.ts'
import { walkIn } from './lesson-basics.ts'
import { ATTACK, apart } from './lesson-plan.ts'

const { L, R, U, D, A, B, C, S } = IN
const SKILL = L | S

const combo = (d: Desk) => `${d.key('L')} + ${d.key('S')}`
const skilled = (a: number, edge: number) => edge === S && !!(a & L) && !(a & (D | U))

interface Cast {
  gap: number
  partner: number
  cue: (keys: string) => string
  won: string
  late?: number
}

const cast =
  ({ gap, partner, cue, won, late = 150 }: Cast): Lecture =>
  (d) => {
    let own = false
    return {
      gap,
      late,
      rest: partner === (D | R) ? partner : 0,
      missed: () => `That did not reach them. Stay close and press ${combo(d)}`,
      fresh() {
        own = false
      },
      cue: () => cue(combo(d)),
      starts: (a) => !!(a & ATTACK),
      demo: () => (d.age <= 0 ? SKILL : 0),
      press(a, edge) {
        if (own || d.age > 0) d.end(false, `Once is enough. Press ${combo(d)} and watch.`)
        else if (!skilled(a, edge)) d.end(false, `Hold ${d.key('L')} first, then press ${d.key('S')}`)
        own = true
      },
      partner: () => partner,
      hear(...[event, e]: GameEvent) {
        if (event === 'hit' && e.by === 0) d.end(true, won)
        if ((event === 'block' || event === 'parry') && e.side === 1) d.end(false, 'They blocked it. Try once more.')
      },
    }
  }

const drag: Lecture = (d) => {
  const light = () => `${d.key('D')} + ${d.key('A')}`
  let own = false,
    caught = -1,
    reply = false
  const left = () => (d.p.state === 'attack' && d.p.def ? d.p.def.total - d.p.f : 0)
  return {
    gap: 2.3,
    late: 150,
    missed: () => `Too far away. Press ${combo(d)} a step closer.`,
    fresh() {
      own = reply = false
      caught = -1
    },
    cue: () => `Out of reach? Press ${combo(d)} to haul them in. Then ${light()}`,
    starts: (a) => !!(a & ATTACK),
    demo: () => (d.age <= 0 ? SKILL : caught >= 0 && !reply && left() <= 4 ? D | A : 0),
    press(a, edge) {
      if (!own) {
        if (!skilled(a, edge)) d.end(false, `Hold ${d.key('L')} first, then press ${d.key('S')}`)
        own = true
        return
      }
      if (caught < 0) d.end(false, 'Let the chain land first.')
      else if (edge !== A) d.end(false, `Quick now. ${light()} is the fastest answer.`)
      reply = true
    },
    partner: () => R,
    hear(...[event, e]: GameEvent) {
      if (event === 'block' && e.side === 1)
        d.end(
          false,
          caught < 0 ? 'They blocked it low. Try once more.' : `They could guard again. Press ${light()} sooner.`,
        )
      if (event !== 'hit' || e.by !== 0) return
      if (caught < 0) {
        caught = d.age
        d.say(`Got them! Now ${light()}`, true)
      } else
        d.end(
          true,
          e.combo >= 2 ? 'Hauled in and struck in one go.' : 'It landed. Strike even sooner and they cannot guard.',
        )
    },
    after() {
      if (caught >= 0 && !reply && d.age > caught + 60)
        d.end(false, `They came to you. Strike with ${light()} at once.`)
    },
  }
}

const statue: Lecture = (d) => {
  let own = false,
    stone = -1
  return {
    gap: 1.5,
    late: 240,
    missed: () => (stone < 0 ? 'They never touched it. Leave it standing closer.' : 'Too late. The stone wore off.'),
    fresh() {
      own = false
      stone = -1
    },
    cue: () => `They come for you. Leave your statue with ${combo(d)}`,
    starts: (a) => !!(a & ATTACK),
    demo: () => (d.age <= 0 ? SKILL : stone < 0 ? 0 : apart(d) > 0.95 ? R : d.age % 6 ? 0 : C),
    press(a, edge) {
      if (own) {
        if (stone < 0) d.end(false, 'Wait until they touch the statue.')
        return
      }
      if (!skilled(a, edge)) d.end(false, `Hold ${d.key('L')} first, then press ${d.key('S')}`)
      own = true
    },
    partner: () => (stone < 0 && d.age > 14 ? L : 0),
    hear(...[event, e]: GameEvent) {
      if (event === 'petrify' && e.side === 1) {
        stone = d.age
        d.say(`They are stone! Walk in and strike hard with ${d.key('C')}`, true)
      }
      if (event === 'hit' && e.by === 0)
        d.end(stone >= 0, stone >= 0 ? 'Shattered. Stone cannot guard.' : 'Wait until they touch the statue.')
      if (event === 'hit' && e.by === 1) d.end(false, `Too slow. Leave the statue before they arrive.`)
    },
  }
}

const ball: Lecture = (d) => {
  let own = false,
    grown = -1,
    sent = false
  return {
    gap: 2.8,
    late: 260,
    missed: () =>
      grown < 0 ? `Keep ${combo(d)} held until the ball grows.` : `Walk up to your ball and press ${d.key('B')}`,
    fresh() {
      own = sent = false
      grown = -1
    },
    cue: () => `Press ${combo(d)} and keep both held. The bolt grows into a ball.`,
    starts: (a) => !!(a & ATTACK),
    demo: () => (d.age < 24 ? SKILL : d.age > 76 && d.age < 79 ? B : 0),
    press(a, edge) {
      if (own) {
        if (grown < 0) d.end(false, 'Wait for the ball to form.')
        return
      }
      if (!skilled(a, edge)) d.end(false, `Hold ${d.key('L')} first, then press ${d.key('S')}`)
      own = true
    },
    partner: () => 0,
    hear(...[event, e]: GameEvent) {
      if (event === 'grow' && e.side === 0) {
        grown = d.age
        d.say(`It floats! Step up to it and strike it with ${d.key('B')}`, true)
      }
      if (event === 'shot' && e.sent && e.side === 0) {
        sent = true
        d.say('Away it goes…')
      }
      if (event !== 'hit' || e.by !== 0) return
      if (e.ball) d.end(true, sent ? 'Direct hit. Your strike sent it flying.' : 'The ball found them.')
      else if (grown < 0) d.end(false, `That was the quick bolt. Hold ${combo(d)} longer for the ball.`)
    },
  }
}

const foresight: Lecture = (d) => {
  let walk = walkIn(d, () => d.delay),
    used = false
  const stops = () => d.wins < 2
  return {
    get gap() {
      return stops() ? 1.05 : 1.9
    },
    pace: [0.6, 0.8, 0.6],
    get late() {
      return stops() ? d.delay + 70 : 260
    },
    missed: () =>
      stops() ? `Press ${combo(d)} just before the kick lands.` : 'They never reached you. Stay on your spot.',
    fresh() {
      walk = walkIn(d, () => d.delay)
      used = false
      if (d.wins === 1) d.p.learned.push('C')
    },
    cue: () =>
      d.wins === 0
        ? `Wait for their kick. As they swing, press ${combo(d)}`
        : d.wins === 1
          ? `Same kick. You know it now, so ${combo(d)} hits harder.`
          : `Now they walk in to throw. That beats Foresight, so jump with ${d.key('U')}`,
    demo: () =>
      stops()
        ? d.age === d.delay + 6
          ? SKILL
          : 0
        : walk.at >= 0 && d.age >= walk.at && d.age < walk.at + 4
          ? U | L
          : 0,
    press(a, edge) {
      if (!stops()) {
        if (skilled(a, edge)) d.end(false, 'A throw goes straight through Foresight. Jump or strike instead.')
        return
      }
      if (!skilled(a, edge)) return d.end(false, `Answer with ${combo(d)}`)
      if (used) return d.end(false, 'Once is enough. Wait for the swing.')
      used = true
      if (d.age < d.delay) d.end(false, 'Too early. Wait until they swing.')
    },
    partner() {
      if (stops()) {
        if (d.age > d.delay && !used) d.say(`Now ${combo(d)}`, true)
        return d.age === d.delay ? C : d.age < d.delay && apart(d) > 1.1 ? L : 0
      }
      if (walk.at < 0 && d.age > d.delay && apart(d) < 1.3) d.say(`No Foresight now. Jump with ${d.key('U')}`, true)
      return walk.input()
    },
    hear(...[event, e]: GameEvent) {
      if (event === 'parry' && e.side === 0 && e.read)
        d.end(
          true,
          e.read === 'known' ? 'A blow you know gets the hard answer.' : 'You saw it coming. Now you know this kick.',
        )
      if (event === 'parry' && e.tech) d.end(true, 'Broken. That works too.')
      if (event === 'block' && e.side === 0)
        d.end(false, `Blocked, but not answered. Press ${d.key('S')} as they swing.`)
      if (event === 'throw')
        d.end(e.side === 0, e.side === 0 ? 'You grabbed first. Just as good.' : 'Grabbed. Jump as they step up to you.')
      if (event !== 'hit') return
      if (e.by === 1) d.end(false, `Too late. Press ${combo(d)} as soon as they swing.`)
      else if (!stops()) d.end(true, 'Struck first. Their grab never came.')
    },
    after() {
      if (!stops() && walk.at >= 0 && d.age > walk.at + 14)
        d.end(true, 'Right. Foresight for blows, your feet for throws.')
    },
  }
}

export const SKILLS = {
  sable: {
    id: 'vanish',
    name: 'Vanish',
    why: 'You disappear and come out behind them. A guard that faces the wrong way stops nothing.',
    plan: cast({
      gap: 1.5,
      partner: D | R,
      cue: (keys) => `They sit in a low guard. Press ${keys} to strike from behind.`,
      won: 'Behind them before they could turn.',
    }),
  },
  mako: {
    id: 'forge',
    name: 'Drop Forge',
    why: 'Hot iron drops on the spot where they stand. It falls from above, so a low guard does not stop it.',
    plan: cast({
      gap: 1.9,
      partner: D | R,
      cue: (keys) => `They sit in a low guard. Press ${keys} to drop iron on them.`,
      won: 'It fell right through the low guard.',
    }),
  },
  vesper: {
    id: 'groundfire',
    name: 'Groundfire',
    why: 'The fire runs along the floor. Who guards standing up gets burned at the feet.',
    plan: cast({
      gap: 1.9,
      partner: R,
      cue: (keys) => `They guard standing up. Press ${keys} to burn their feet.`,
      won: 'It ran under a standing guard.',
    }),
  },
  wren: {
    id: 'hotfoot',
    name: 'Hotfoot',
    why: 'A low sweep that leaves burning coals. It goes under a standing guard and they must step back.',
    plan: cast({
      gap: 0.95,
      partner: R,
      cue: (keys) => `They guard standing up. Step close and press ${keys}`,
      won: 'Under the guard, and the floor still burns.',
    }),
  },
  flint: {
    id: 'headstone',
    name: 'Headstone',
    why: 'You slide back and leave a statue. Whoever walks into it turns to stone and cannot guard.',
    plan: statue,
  },
  bram: {
    id: 'dragline',
    name: 'Dragline',
    why: 'The chain reaches across half the screen and hauls them to your feet. Be ready to strike.',
    plan: drag,
  },
  grok: {
    id: 'foresight',
    name: 'Foresight',
    why: 'Foresight stops a blow and answers it, harder once you know that blow. Throws and supers go through.',
    plan: foresight,
  },
  ranger: {
    id: 'ball',
    name: 'Ball Lightning',
    why: 'Hold the bolt and it grows into a ball that floats. Strike the ball to send it flying.',
    plan: ball,
  },
} as const satisfies Record<FighterId, { id: string; name: string; why: string; plan: Lecture }>
