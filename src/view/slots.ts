import { isRecord } from '../data.ts'

const SAMPLERS = new Set([0x8b5e, 0x8b5f, 0x8b60, 0x8dc1])
const FIRST_SAMPLER = 0x8b5e
const OWN = 0x8872
const ALL = 0x8b4d
const AWAY = 2000

interface Place {
  unit: number
  id: number
  kind: number
  turn: number
}
interface Known {
  first: object
  second: object | null
  third: boolean
  place: Place | null
}
export interface Hands {
  allocateTextureUnit: (this: void) => number
}
export interface Limits {
  getParameter?(name: number): unknown
}
export interface Slots {
  turn(): void
  hold(kind: number, texture: unknown, list: object): void
  free(): void
}

const isHands = (v: unknown): v is Hands => isRecord(v) && typeof v.allocateTextureUnit === 'function'

export function slots(gl: Limits, hands: unknown): Slots | null {
  const own = Number(gl.getParameter?.(OWN)),
    all = Number(gl.getParameter?.(ALL))
  if (!isHands(hands) || !(all - 1 > own)) return null
  const places: Place[] = Array.from({ length: all - 1 - own }, (_, i) => ({
      unit: own + i,
      id: -1,
      kind: 0,
      turn: -Infinity,
    })),
    known = new WeakMap<object, Known>(),
    next = hands.allocateTextureUnit
  let now = 0,
    held = -1
  hands.allocateTextureUnit = () => {
    const own = next()
    return held < 0 ? own : held
  }

  const shared = (k: Known, list: object): boolean => {
    if (k.third) return true
    if (k.first === list || k.second === list) return false
    k.third = !!k.second
    k.second ??= list
    return k.third
  }
  const settle = (id: number, kind: number): Place | null => {
    let oldest = places[0]
    for (const p of places) if (p.turn < oldest.turn) oldest = p
    if (now - oldest.turn < AWAY) return null
    oldest.id = id
    oldest.kind = kind
    return oldest
  }
  return {
    turn() {
      now++
    },
    hold(kind, texture, list) {
      if (kind < FIRST_SAMPLER || !SAMPLERS.has(kind) || !isRecord(texture) || typeof texture.id !== 'number') return
      const k = known.get(texture)
      if (!k) return void known.set(texture, { first: list, second: null, third: false, place: null })
      if (k.place?.id !== texture.id) {
        k.place = shared(k, list) ? settle(texture.id, kind) : null
        if (k.place) known.set(texture, { first: list, second: null, third: false, place: k.place })
      }
      if (k.place?.kind !== kind) return
      k.place.turn = now
      held = k.place.unit
    },
    free() {
      held = -1
    },
  }
}
