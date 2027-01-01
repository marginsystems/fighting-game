import type { Fighter } from '../sim/fighter.ts'

export const WALL = 7,
  UPRIGHT = 0.7

export interface Stride {
  seen?: boolean
  walkX?: number | null
}

export function walkDistance(h: Stride, f: Pick<Fighter, 'state' | 'prevX'>, x: number, df: number): number {
  const last = h.seen === false ? null : h.walkX
  h.walkX = f.state === 'walk' || f.state === 'idle' ? x : null
  if (df <= 0 || f.state !== 'walk') return 0
  return Math.abs(x - (last ?? f.prevX))
}
