import type { Box, Hit } from '../types.ts'

type Blow = Pick<Hit, 'dmg' | 'stop' | 'stun' | 'guard'> & Partial<Hit>

export const hit = (from: number, to: number, box: Box, o: Blow): Hit => ({
  from,
  to,
  box,
  level: 'mid',
  kind: 'solid',
  push: 1.6,
  ...o,
})
export const rush = (reach: number, end: Blow): Hit[] =>
  [18, 23, 28, 33].map((f, i) =>
    hit(
      f,
      f + 3,
      [0.05, 0.75, reach, 1.85],
      i < 3
        ? { dmg: 20, stop: 5, stun: 24, guard: 14, push: 1.1, kind: 'light', j: 0.4 }
        : { kind: 'heavy', j: 0.4, ...end },
    ),
  )
