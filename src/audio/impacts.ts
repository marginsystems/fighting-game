import type { Kit } from '../sim/types.ts'
import type { SoundStage } from './place.ts'

interface Performer {
  kit?: string
  who?: string
  presentation?: string
  d?: Pick<Kit, 'presentation'>
}

interface Materials {
  high: string
  mid: string
  low: string
  guard: string
  foot: string
  jump: string
  land: string
  landDb: number
  tool: string
  step: [number, number]
  deep: number
  stepDb: number
}

export const WEAR: Record<string, Materials> = {
  ranger: {
    high: 'skin',
    mid: 'cloth',
    low: 'leather',
    guard: 'leather',
    foot: 'step_sable',
    jump: 'jump_sable',
    land: 'land_light',
    landDb: -1,
    tool: 'leather',
    step: [30, 32],
    deep: 1.13,
    stepDb: -1,
  },
  mako: {
    high: 'skin',
    mid: 'skin',
    low: 'cloth',
    guard: 'steel',
    foot: 'step_mako',
    jump: 'jump_mako',
    land: 'land_heavy',
    landDb: -7,
    tool: 'steel',
    step: [40, 42],
    deep: 0.94,
    stepDb: 0,
  },
  sable: {
    high: 'skin',
    mid: 'cloth',
    low: 'leather',
    guard: 'leather',
    foot: 'step_sable',
    jump: 'jump_sable',
    land: 'land_light',
    landDb: 0,
    tool: 'leather',
    step: [30, 32],
    deep: 1.05,
    stepDb: 0,
  },
}
WEAR.grok = { ...WEAR.mako, high: 'steel', mid: 'steel', low: 'steel', step: [24, 24], deep: 1.02, stepDb: -2 }
export const soundOf = (f: Performer): string =>
  f.kit === 'ranger' || f.presentation === 'ranger' || f.d?.presentation === 'ranger' ? 'ranger' : f.who || ''
export const HARD = { light: 0, lash: 1, solid: 1, heavy: 2, crush: 3 }
export const DUCK = {
  light: [-2, 0.05, 0.12],
  lash: [-3, 0.05, 0.14],
  solid: [-6, 0.1, 0.22],
  heavy: [-11, 0.22, 0.38],
  crush: [-17, 0.34, 0.6],
}

export const water = (stage: SoundStage | undefined, x: number): number =>
  Math.max(
    0,
    ...(stage?.layout?.pools || [])
      .map(([px, pz, w, d]) => 1.6 - Math.hypot((x - px) / w, Math.max(0, Math.abs(pz) - 0.16) / d))
      .map((v: number) => Math.min(1, v / 0.6)),
  )
