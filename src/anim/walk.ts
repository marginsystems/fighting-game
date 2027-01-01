import { ease } from '../math.ts'
import type { Planted } from './pose.ts'

type Foot = (phase: number, z: number, toe: number) => Planted
type Travel = [lift: number, pitch: number, knee: number]

export function walkingFoot(
  distance: number,
  dir: number,
  on: number,
  plant: (u: number) => Travel,
  swing: (u: number, e: number) => Travel,
): Foot {
  return (phase, z, toe) => {
    const ph = ((phase % 1) + 1) % 1
    if (ph < on) {
      const u = ph / on
      return [distance * (0.5 - u) * dir, z, toe, ...plant(u)]
    }
    const u = (ph - on) / (1 - on),
      e = ease(u)
    return [distance * (-0.5 + e) * dir, z, toe, ...swing(u, e)]
  }
}
