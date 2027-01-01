import type { SimPlan } from './sim.ts'
import type { HairOptions } from './hair.ts'
import { isRecord } from '../../data.ts'

export interface Finish extends HairOptions {
  colour?: number
  orm?: number[]
  fine?: string
  depth?: number
  tint?: number
  bump?: number
  fuzz?: number[]
  fuzzR?: number
  pores?: number
  oil?: number
  veins?: number
  red?: number
  spots?: number
  tone?: number[]
  strands?: number
  rough?: number
  grey?: number
  shades?: number
  tip?: number[]
  iris?: number
  iris2?: number
  white?: number
  calm?: number
}

export interface Wardrobe {
  sim?: SimPlan
  [name: string]: Finish | SimPlan | undefined
}

function finish(entry: Finish | SimPlan): entry is Finish {
  return !Object.values(entry).some(isRecord)
}

export function lookOf(look: Wardrobe, name: string): Finish | undefined {
  const entry = look[name]
  return name !== 'sim' && entry && finish(entry) ? entry : undefined
}
