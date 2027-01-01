import type { Vec3 } from '../../src/math.ts'

import type { Hand } from '../../src/sim/kits/dawn.ts'
import { moves } from '../../src/sim/kits/dawn.ts'
export { moves } from '../../src/sim/kits/dawn.ts'
export const sideOf = (id: Hand): number | undefined => moves[id].side
export const targetFor = (id: Hand, y: number, z: number): Vec3 =>
  id === 3
    ? [0.096, y, z + 0.0225]
    : id === -3
      ? [-0.027, y - 0.057, z + 0.002]
      : id === 4
        ? [0, y - 0.34, z]
        : [0, y, z]
