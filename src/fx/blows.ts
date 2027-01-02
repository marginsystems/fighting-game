import type { EventMap } from '../events.ts'
import type { Level } from '../sim/types.ts'
import type { Shower } from './material.ts'
import { DUSTY, GREY, HIDE, LINT, SWEATY } from './material.ts'

export interface VisibleImpact {
  what?: Surface
  look?: string
  side?: number
  by?: number
  move?: string | null
  z?: number
  presentation?: string
  who?: string
  power?: number
  again?: boolean
  stormReady?: boolean
  seer?: boolean
}
type Contact = Pick<EventMap['hit'], 'x' | 'y' | 'kind' | 'dir'> & VisibleImpact
export type Hit = Contact & Partial<EventMap['hit']>
export type Block = Contact & Partial<EventMap['block']>
export interface Blow extends Shower {
  core: number
  fan: number
  slag: number
  embers: number
  sweat: number
  blood: number
  jet: number
  heat: number
  lick?: number
  rags: number
  dust: number
  bend: number
  lamp: number
  fade: number
  power: number
  stay?: number
}
export const BLOW: Record<string, Blow> = {
  light: {
    core: 0.25,
    fan: 0.8,
    fine: 46,
    long: 9,
    slag: 2,
    embers: 14,
    speed: 15,
    life: 0.45,
    sweat: 34,
    blood: 0,
    jet: 0.36,
    heat: 2.4,
    lick: 0.26,
    rags: 0,
    dust: 0,
    bend: 0.42,
    lamp: 0.48,
    fade: 20,
    power: 0.35,
  },
  solid: {
    core: 0.4,
    fan: 1.05,
    fine: 130,
    long: 24,
    slag: 10,
    embers: 80,
    speed: 20,
    life: 0.74,
    sweat: 70,
    blood: 4,
    jet: 0.82,
    heat: 3.0,
    lick: 0.42,
    rags: 5,
    dust: 4,
    bend: 0.68,
    lamp: 0.55,
    fade: 9,
    power: 0.6,
  },
  heavy: {
    core: 0.52,
    fan: 1.5,
    fine: 220,
    long: 44,
    slag: 24,
    embers: 150,
    speed: 32,
    life: 1.1,
    sweat: 130,
    blood: 13,
    jet: 1.5,
    heat: 3.6,
    rags: 9,
    dust: 9,
    bend: 1.25,
    lamp: 1.05,
    fade: 4.5,
    power: 1,
  },
  crush: {
    core: 0.64,
    fan: 1.7,
    fine: 250,
    long: 50,
    slag: 32,
    embers: 190,
    speed: 34,
    life: 1.2,
    sweat: 140,
    blood: 17,
    jet: 1.8,
    heat: 4.2,
    rags: 11,
    dust: 11,
    bend: 1.6,
    lamp: 1.15,
    fade: 4.5,
    power: 1.2,
  },
  lash: {
    core: 0.14,
    fan: 0.6,
    fine: 64,
    long: 10,
    slag: 4,
    embers: 8,
    speed: 18,
    life: 0.6,
    sweat: 16,
    blood: 3,
    jet: 0.32,
    heat: 0.7,
    rags: 1,
    dust: 0,
    bend: 0.42,
    lamp: 0.34,
    fade: 16,
    power: 0.4,
  },
  fire: {
    core: 0.34,
    fan: 0.55,
    fine: 54,
    long: 6,
    slag: 6,
    embers: 110,
    speed: 14,
    life: 0.8,
    sweat: 30,
    blood: 0,
    jet: 0.5,
    heat: 3.6,
    lick: 0.4,
    rags: 4,
    dust: 0,
    bend: 0.7,
    lamp: 0.6,
    fade: 8,
    power: 0.6,
  },
}
export const THIN: Record<string, Blow> = Object.fromEntries(
  Object.entries(BLOW).map(([k, b]) => [
    k,
    {
      ...b,
      jet: b.jet * (k === 'solid' ? 0.95 : k === 'crush' ? 0.85 : 0.68),
      rags: Math.round(b.rags * 0.35),
      dust: 0,
      lick: 0,
      embers: Math.round(b.embers * 0.6),
      stay: b.power < 0.6 ? 1.1 : 1.5,
    },
  ]),
)
export const STUFF = {
  skin: { sparks: 0.75, slag: 0.8, sweat: 1, blood: 1, cold: 0, torn: 1, tint: DUSTY },
  leather: { sparks: 0.85, slag: 1, sweat: 0.35, blood: 0.3, cold: 0, torn: 1, tint: HIDE },
  cloth: { sparks: 0.65, slag: 0.5, sweat: 0.55, blood: 0.5, cold: 0, torn: 3, tint: LINT },
  rubber: { sparks: 0.7, slag: 0.7, sweat: 1.5, blood: 0.2, cold: 0, torn: 0.6, tint: SWEATY },
  plate: { sparks: 1.4, slag: 1.4, sweat: 0.1, blood: 0, cold: 0.45, torn: 1, tint: GREY },
  steel: { sparks: 1.35, slag: 1.3, sweat: 0.3, blood: 0, cold: 0.55, torn: 1, tint: GREY },
  hull: { sparks: 1.5, slag: 1.4, sweat: 0, blood: 0, cold: 0.3, torn: 1, tint: GREY },
}
export type Surface = keyof typeof STUFF
type Worn = Record<'high' | 'mid' | 'low', Surface>
type Struck = { id?: string; mocap?: unknown } | undefined
export const BODY: Record<string, Worn> = {
  sable: { high: 'skin', mid: 'cloth', low: 'leather' },
  mako: { high: 'rubber', mid: 'rubber', low: 'rubber' },
  vesper: { high: 'skin', mid: 'leather', low: 'leather' },
  flint: { high: 'skin', mid: 'plate', low: 'plate' },
  wren: { high: 'skin', mid: 'cloth', low: 'cloth' },
  bram: { high: 'skin', mid: 'skin', low: 'cloth' },
  grok: { high: 'hull', mid: 'hull', low: 'hull' },
  ranger: { high: 'skin', mid: 'cloth', low: 'cloth' },
}
const PLACE: Record<Level, keyof Worn> = { high: 'high', over: 'high', mid: 'mid', floor: 'mid', low: 'low' }
export const surfaceOf = (h: Struck, level: Level | undefined): Surface | undefined =>
  h?.mocap && h.id ? BODY[h.id]?.[PLACE[level ?? 'mid']] : undefined
export const hullOf = (h: Struck): Surface | undefined => (h?.mocap && h.id === 'grok' ? 'hull' : undefined)
export const WEARS: Record<string, Partial<Record<Level, Surface>>> = {
  ranger: BODY.ranger,
  mako: { high: 'skin', mid: 'skin', low: 'leather' },
  sable: { high: 'skin', mid: 'skin', low: 'steel' },
}
export const VOLT = [0.3, 0.55, 1],
  HOT = [1, 0.66, 0.34],
  FIRE = [1, 0.44, 0.13]
export const LOW = 0.34
