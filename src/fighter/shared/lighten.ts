import type { BufferGeometry } from 'three'
import { fewer } from '../../view/fewer.ts'

export const HEAVY = 9000
export const ENOUGH = 7000
const LIMITS = { enough: ENOUGH, off: 0.006, allowed: { normal: 0.35, uv: 0.02 } }
const FIRM = new Set(['cloth', 'leather', 'metal'])

interface Worn {
  kind: string
  geometry: BufferGeometry
}

export const lighten = ({ kind, geometry }: Worn): boolean =>
  FIRM.has(kind) && (geometry.index?.count ?? 0) > HEAVY * 3 && fewer(geometry, LIMITS)
