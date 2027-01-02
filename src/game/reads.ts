import type { Match } from '../sim/match.ts'
import type { Visit } from './visits.ts'
import type { GameEvent } from '../events.ts'
import { IN } from '../sim/limits.ts'
import { ownLesson, throwLesson } from './lessons.ts'

export interface Reads {
  input: (keys: number) => void
  hear: (...[type, e]: GameEvent) => void
  suggest(cleared: readonly string[]): string
}
export function createReads(
  m: Match,
  side: number,
  visit?: Pick<Visit, 'use'> | null,
  firstUse?: (id: string) => void,
): Reads {
  const me = m.f[side],
    other = m.f[1 - side]
  const own = ownLesson(me.kit),
    leave = throwLesson(m.hasMage)
  const needs: Record<string, number> = {
    guard: 0,
    throw: 0,
    [leave]: 0,
    ...(own && { [own]: 1 }),
    punish: 0,
    air: 0,
    space: 0,
    confirm: 0,
  }
  const used = new Set<string>()
  let jump: boolean,
    swing: { turn: number; blocked: boolean } | null,
    jab: boolean,
    pressed: boolean,
    skill: boolean,
    grabs: boolean,
    previous: number,
    buffered: boolean
  function reset() {
    jump = jab = pressed = buffered = skill = grabs = false
    swing = null
    previous = 0
  }
  reset()
  function input(keys: number) {
    const fresh = keys & ~previous
    if (fresh & IN.B) {
      if (jab) pressed = true
      else if (me.move === 'A' || fresh & IN.A) buffered = true
    }
    if (fresh & IN.A && !(keys & IN.B)) buffered = false
    previous = keys
  }
  function credit(id: string) {
    if (!used.has(id)) firstUse?.(id)
    used.add(id)
    visit?.use(id)
  }
  const angled = () => !!other.def?.hits.some((h) => h.level === 'low' || h.level === 'over')
  function basics(...[type, e]: GameEvent) {
    if (type === 'block') {
      if (e.side !== side) needs.throw++
      else if (e.move !== 'shot' && angled()) credit('guard')
    }
    if (type === 'hit' && e.by !== side && e.combo === 1 && (e.level === 'low' || e.level === 'over')) needs.guard += 2
    if (type === 'throw') {
      if (e.side === side) credit('throw')
      else needs[leave] += 3
    }
    if (type === 'parry' && e.tech && e.side === side) credit(leave)
    if (!m.hasMage) return
    if (type === 'swing' && e.side !== side) grabs = other.move === 'G'
    const left = other.move === 'G' && type === (me.air ? 'swing' : 'jump') && e.side === (me.air ? 1 - side : side),
      struck = grabs && type === 'hit' && e.by === side && e.counter
    if (left || struck) credit(leave)
  }
  function signature(...[type, e]: GameEvent) {
    if (!own) return
    if (type === 'swing' && e.side === side) {
      skill = e.id.startsWith('bS')
      if (skill) needs[own] = 0
    }
    if (
      (type === 'hit' && e.by === side && (own === 'ball' ? !!e.ball : skill && own !== 'foresight' && !e.stone)) ||
      (type === 'petrify' && e.by === side) ||
      (type === 'parry' && e.side === side && !!e.read)
    ) {
      skill = false
      credit(own)
    }
  }
  function hear(...event: GameEvent) {
    const [type, e] = event
    if (type === 'round') return reset()
    if (m.phase !== 'fight') return
    basics(...event)
    signature(...event)
    if (type === 'jump' && e.side !== side) jump = true
    if (type === 'land' && e.side !== side) jump = false
    if (type === 'swing') {
      if (e.side !== side) swing = { turn: other.count, blocked: false }
      else if (e.move !== 'B') jab = pressed = false
    }
    if (type === 'block' || type === 'parry') {
      if (e.side === side && swing && e.move !== 'shot') {
        swing.blocked = true
        needs.punish++
      }
      jab = pressed = false
    }
    if (type !== 'hit' || e.armor || e.scene) return
    if (e.by === side) {
      if (e.punish && swing && e.combo === 1 && other.count === swing.turn + 1)
        credit(swing.blocked ? 'punish' : 'space')
      if (jump && e.air && !me.air && e.combo === 1 && e.move !== 'shot') credit('air')
      if (jab && pressed && e.combo === 2 && e.move === 'B') credit('confirm')
      jab = e.move === 'A' && e.combo === 1 && !buffered
      if (jab) needs.confirm++
      pressed = false
    } else {
      if (jump && !me.air) needs.air += 3
      else if (e.punish) needs.space += 2
      else needs.punish++
      jab = pressed = false
    }
    jump = false
    swing = null
  }
  return {
    input,
    hear,
    suggest(cleared: readonly string[]) {
      const weight = (id: string) => (used.has(id) ? -12 : 0) + (cleared.includes(id) ? -6 : 0) + Math.min(5, needs[id])
      return Object.keys(needs).sort((a, b) => weight(b) - weight(a))[0]
    },
  }
}
