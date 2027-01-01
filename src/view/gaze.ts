// @ts-nocheck
import { clamp, RAD } from '../math.ts'

export function eye(h) {
  if (!h.seen) return null
  if (h.mocap) return h.body.where('head', [0.09, 0.08, 0])
  const p = h.anim.rig.at('head', [0.06, 0.06, 0])
  return [p[0] * h.face, p[1], p[2]]
}

export function pitch(me, you) {
  if (!me || !you) return 0
  return clamp(Math.atan2(you[1] - me[1], Math.max(0.55, Math.abs(you[0] - me[0]))) / RAD, -34, 40)
}
