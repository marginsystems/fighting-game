import type { Fighter } from '../sim/fighter.ts'
import type { DrillProgress } from '../ui/contracts.ts'
import type { Device } from './keys.ts'
import type { HitEvent, Events } from '../events.ts'
import { STRINGS } from '../sim/frames.ts'
import { FIGHTERS } from '../sim/moves.ts'

type Student = Pick<Fighter, 'kit' | 'face'>

export const comboId = (who: string, index: number): string => who + (index + 1)

const name = (e: HitEvent) => (e.move === 'shot' ? (e.source ?? 'S') : e.move)
const fits = (who: string, id: string, e: HitEvent) =>
  !!id && id !== '^' && name(e) === FIGHTERS[who].moves[id].clip && (!id.endsWith('+') || !!e.hot)

export interface Drill {
  start(fighter: Student, drill: string, using?: Device): void
  update(real: number, fighter: Student, using?: Device): void
}
interface Kept {
  done: string[]
  save: () => void
}
export function createDrill(
  events: Events,
  show: (progress: DrillProgress | null) => void,
  { done, save }: Kept = { done: [], save: () => {} },
): Drill {
  let route: string[],
    index: number,
    who: string,
    face: number,
    device: Device | undefined,
    at: number,
    note: string,
    wait: number,
    last: string | undefined | null,
    all = false,
    way: { who: string | null; n: number } = { who: null, n: 0 }
  const won = () => !!route && at === route.length
  function paint() {
    show(route ? { who, face, device, index, at, note, won: won(), of: all ? STRINGS[who].length : 0 } : null)
  }
  function set(n: number, text = '') {
    at = n
    note = text
    wait = text ? 1.2 : 0
    paint()
  }
  function lose(reason: string) {
    if (route && at && at < route.length) set(0, reason)
  }
  function land() {
    const id = comboId(who, index)
    if (at + 1 === route.length && !done.includes(id)) {
      done.push(id)
      save()
    }
    set(at + 1, at + 1 < route.length ? '' : all && index === STRINGS[who].length - 1 ? 'All done' : 'Complete')
  }
  function next() {
    way.n = index = (index + 1) % STRINGS[who].length
    route = STRINGS[who][index]
    last = null
  }
  events.on('combo', (e) => {
    if (e.side === 0 && !e.hits) lose('Too slow')
  })
  events.on('block', (e) => {
    if (e.by === 0) lose('Blocked')
  })
  events.on('jump', (e) => {
    if (e.side === 0 && route?.[at] === '^') set(at + 1)
  })
  events.on('hit', (e) => {
    if (!route || (all && won())) return
    if (e.by !== 0) return lose('Interrupted')
    if (e.armor || e.scene || e.opener) return lose('Again')
    if (e.combo === 1) last = null
    if (last === name(e)) return
    last = name(e)
    if (at && e.combo > 1 && fits(who, route[at], e)) return land()
    if (fits(who, route[0], e)) return set(1)
    lose(e.combo === 1 ? 'Too slow' : 'Wrong blow')
  })
  return {
    start(fighter: Student, drill: string, using?: Device) {
      who = fighter.kit
      face = fighter.face
      device = using
      all = drill === 'all'
      if (all && way.who !== who)
        way = {
          who,
          n: Math.max(
            0,
            STRINGS[who].findIndex((_, i) => !done.includes(comboId(who, i))),
          ),
        }
      index = all ? way.n : Number(drill) - 1
      route = STRINGS[who]?.[index]
      last = null
      set(0)
    },
    update(real: number, fighter: Student, using?: Device) {
      if (!route) return
      const changed = face !== fighter.face || device !== using
      face = fighter.face
      device = using
      if (wait > 0 && (wait -= real) <= 0) {
        if (all && won()) next()
        set(0)
      } else if (changed) paint()
    },
  }
}
