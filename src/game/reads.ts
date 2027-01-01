import type { Match } from '../sim/match.ts'
import type { Visit } from './visits.ts'
import type { GameEvent } from '../events.ts'
import { IN } from '../sim/limits.ts'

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
  const needs: Record<string, number> = { punish: 0, space: 0, air: 0, confirm: 0 }
  const used = new Set<string>()
  let jump: boolean,
    swing: { turn: number; blocked: boolean } | null,
    jab: boolean,
    pressed: boolean,
    previous: number,
    buffered: boolean
  function reset() {
    jump = jab = pressed = buffered = false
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
  function hear(...[type, e]: GameEvent) {
    if (type === 'round') return reset()
    if (m.phase !== 'fight') return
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
