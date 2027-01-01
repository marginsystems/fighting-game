import type { Vec3 } from '../math.ts'
import { clamp, RAD } from '../math.ts'

export type Glance =
  | { seen: false }
  | ({ seen?: boolean; face: number } & (
      | { mocap: true; body: { where(name: string, offset: Vec3): number[] } }
      | { mocap?: false; anim: { rig: { at(name: string, offset: Vec3): number[] } } }
    ))
export function eye(h: Glance): number[] | null {
  if (!h.seen) return null
  if (h.mocap) return h.body.where('head', [0.09, 0.08, 0])
  const p = h.anim.rig.at('head', [0.06, 0.06, 0])
  return [p[0] * h.face, p[1], p[2]]
}

export function pitch(me: number[] | null, you: number[] | null): number {
  if (!me || !you) return 0
  return clamp(Math.atan2(you[1] - me[1], Math.max(0.55, Math.abs(you[0] - me[0]))) / RAD, -34, 40)
}
