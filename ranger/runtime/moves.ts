import type { Vec3 } from '../../src/math.ts'

export type Hand = 1 | -1 | 2 | -2 | 3 | -3 | 4 | 5
export interface Punch {
  name: string
  id: string
  impact: number
  length: number
  side?: number
  defense?: boolean
}
export const moves: Record<Hand, Punch> = {
  1: { name: 'Jab', id: 'jab', side: 1, impact: 6, length: 17 },
  '-1': { name: 'Cross', id: 'cross', side: -1, impact: 10, length: 23 },
  2: { name: 'Slip left', id: 'slipLeft', defense: true, impact: 10, length: 25 },
  '-2': { name: 'Slip right', id: 'slipRight', defense: true, impact: 10, length: 25 },
  3: { name: 'Lead hook', id: 'hook', side: 1, impact: 14, length: 29 },
  '-3': { name: 'Uppercut', id: 'upper', side: -1, impact: 12, length: 29 },
  4: { name: 'Body jab', id: 'body', side: 1, impact: 6, length: 18 },
  5: { name: 'Roll', id: 'roll', defense: true, impact: 14, length: 34 },
}
export const sideOf = (id: Hand) => moves[id].side
export const targetFor = (id: Hand, y: number, z: number): Vec3 =>
  id === 3
    ? [0.096, y, z + 0.0225]
    : id === -3
      ? [-0.027, y - 0.057, z + 0.002]
      : id === 4
        ? [0, y - 0.34, z]
        : [0, y, z]
