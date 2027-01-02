import type { AudioEvents } from './contracts.ts'
import type { Desk, PlayOptions } from './mixer.ts'

export type Part = 'high' | 'mid' | 'low'

interface Ring {
  name: string
  db: number
  rate: number
  high?: number
}

export interface Outfit extends Record<Part, string> {
  big: Record<Part, string>
  flesh: Record<Part, { db: number; low?: number }>
  edge?: string
  air: string | null
  swing?: string
  guard: string
  foot: string
  stone: string
  jump: string
  land: string
  landDb: number
  loose: string
  looseDb: number
  tool: string
  ring: Ring
  step: [number, number]
  deep: number
  mass: number
  stepDb: number
}

const all = <T>(one: T): Record<Part, T> => ({ high: one, mid: one, low: one }),
  FULL = { db: 0 },
  SHELL = { db: -1.5, low: 5200 }

const QUICK = {
  flesh: all(FULL),
  air: null,
  foot: 'step_sable',
  stone: 'step_sable',
  jump: 'jump_sable',
  land: 'land_light',
  landDb: 0,
  loose: 'move',
  looseDb: -5,
  step: [30, 32],
  deep: 1.05,
  mass: 1.03,
  stepDb: 0,
} satisfies Partial<Outfit>

const HEAVY = {
  flesh: all(FULL),
  air: null,
  foot: 'step_mako',
  stone: 'step_mako',
  jump: 'jump_mako',
  land: 'land_heavy',
  landDb: -7,
  loose: 'move',
  looseDb: -5,
  step: [40, 42],
  deep: 0.94,
  mass: 0.96,
  stepDb: 0,
} satisfies Partial<Outfit>

export const WEAR = {
  sable: {
    ...QUICK,
    high: 'skin',
    mid: 'cloth',
    low: 'leather',
    big: { high: 'flesh_big', mid: 'cloth_big', low: 'cloth_big' },
    guard: 'bracer',
    air: 'blade_air',
    tool: 'leather',
    ring: { name: 'blade_stop', db: -4, rate: 0.92 },
  },
  mako: {
    ...HEAVY,
    high: 'mask',
    mid: 'rubber',
    low: 'rubber',
    big: { high: 'mask_big', mid: 'rubber_big', low: 'rubber_big' },
    guard: 'rubber',
    air: 'chain_air',
    loose: 'chain',
    looseDb: -13,
    tool: 'steel',
    ring: { name: 'latch', db: -8, rate: 0.8 },
  },
  giant: {
    ...HEAVY,
    ...all('flesh'),
    low: 'cloth',
    big: { ...all('flesh_big'), low: 'quilt_big' },
    guard: 'steel',
    air: 'chain_air',
    loose: 'chain',
    looseDb: -13,
    tool: 'steel',
    ring: { name: 'latch', db: -8, rate: 0.8 },
  },
  vesper: {
    ...QUICK,
    high: 'skin',
    mid: 'quilt',
    low: 'quilt',
    big: { high: 'flesh_big', mid: 'quilt_big', low: 'quilt_big' },
    guard: 'quilt',
    foot: 'step_heel',
    swing: 'vesper_air',
    tool: 'leather',
    ring: { name: 'sparks', db: -11, rate: 0.9, high: 900 },
  },
  flint: {
    ...HEAVY,
    high: 'skin',
    mid: 'plate',
    low: 'plate',
    big: { high: 'flesh_big', mid: 'plate_big', low: 'plate_big' },
    flesh: { high: FULL, mid: SHELL, low: SHELL },
    guard: 'plate',
    foot: 'step_plate',
    swing: 'flint_air',
    loose: 'plate',
    looseDb: -20,
    tool: 'plate',
    ring: { name: 'plate', db: -6, rate: 0.9 },
  },
  wren: {
    ...QUICK,
    high: 'skin',
    mid: 'cotton',
    low: 'cotton',
    big: { high: 'flesh_big', mid: 'cotton_big', low: 'cotton_big' },
    guard: 'cotton',
    foot: 'step_wrap',
    stone: 'step_wrap',
    swing: 'wren_air',
    tool: 'cotton',
    ring: { name: 'cotton', db: -4, rate: 1 },
    deep: 1.1,
    mass: 1.06,
  },
  bram: {
    ...HEAVY,
    ...all('flesh'),
    low: 'leather',
    big: { ...all('flesh_big'), low: 'quilt_big' },
    guard: 'flesh',
    swing: 'bram_air',
    tool: 'flesh',
    ring: { name: 'flesh', db: -6, rate: 0.86 },
    deep: 0.88,
    mass: 0.92,
    stepDb: 1,
  },
  grok: {
    ...HEAVY,
    high: 'dome',
    mid: 'hull',
    low: 'hull',
    big: { high: 'dome_big', mid: 'hull_big', low: 'hull_big' },
    edge: 'steel',
    guard: 'hull',
    foot: 'step_hull',
    loose: 'latch',
    looseDb: -24,
    tool: 'hull',
    ring: { name: 'latch', db: -8, rate: 0.8 },
    step: [24, 24],
    deep: 1.02,
    mass: 0.95,
    stepDb: -2,
  },
  ranger: {
    ...QUICK,
    high: 'skin',
    mid: 'silk',
    low: 'silk',
    big: { high: 'flesh_big', mid: 'silk_big', low: 'silk_big' },
    guard: 'silk',
    foot: 'step_heel',
    swing: 'ranger_air',
    tool: 'leather',
    ring: { name: 'sparks', db: -9, rate: 1.12, high: 1250 },
    landDb: -1,
    deep: 1.13,
    mass: 1.05,
    stepDb: -1,
  },
} satisfies Record<string, Outfit>

const has = (id: string): id is keyof typeof WEAR => Object.hasOwn(WEAR, id)
export function outfit(kit: string, family: string, suited: boolean): Outfit {
  const id = has(kit) ? kit : has(family) ? family : 'sable'
  return WEAR[id === 'mako' && !suited ? 'giant' : id]
}

const PART: Record<string, Part> = { high: 'high', low: 'low' }
export const partOf = (level?: string): Part => PART[level ?? ''] ?? 'mid'

interface Touch {
  at: number
  pan: number
  near: (amount: number) => number
}

const EDGE = [-3, -4, -6, -8]

export function meet(M: Desk, w: Outfit, level: string | undefined, hard: number, { at, pan, near }: Touch): void {
  const part = partOf(level),
    under = w.edge ? -2 : 0,
    play = (name: string, o: PlayOptions) => M.play(name, { at, pan, ...o })
  if (w.edge) play(w.edge, { db: EDGE[hard], rate: near(0.07) })
  if (hard >= 2) {
    play(w.big[part], { db: under + (hard === 3 ? 0 : -1.5), rate: near(0.05) * (hard === 3 ? 0.92 : 1) })
    return
  }
  play(w[part], { db: under + (hard ? -3 : -2), rate: near(0.07) })
}

const LADDER = [0, 3, 7, 12],
  STEP: Record<number, number> = { 2: 0, 3: 1, 5: 2, 8: 3 }

export function accent(
  M: Desk,
  w: Outfit,
  e: Pick<AudioEvents['hit'], 'combo' | 'kind' | 'punish' | 'counter'>,
  plain: boolean,
  { at, pan, near }: Touch,
): void {
  if (e.punish) {
    M.play('snap', { at: at + 0.018, db: -5, rate: 1.12, high: 180, pan, last: 0.32, fall: 0.09 })
    M.play('steel', { at: at + 0.084, db: -5, rate: 0.71, pan })
    return
  }
  if (e.counter) {
    M.play('tech', { at, db: e.kind === 'light' ? -6 : -4, rate: 0.72 * near(0.04), pan })
    return
  }
  const step = STEP[e.combo]
  if (step === undefined || !plain) return
  const sparks = w.ring.name === 'sparks'
  M.play(w.ring.name, {
    at: at + 0.035,
    db: w.ring.db + step,
    pan,
    rate: w.ring.rate * 2 ** (LADDER[step] / 12),
    high: w.ring.high ?? 320,
    last: sparks ? 0.23 : 0.28,
    fall: sparks ? 0.09 : 0.08,
  })
}
