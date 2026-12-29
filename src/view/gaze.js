// The head follows the last complete pose. The eyes can use this frame as
// soon as both bodies have been placed, including any separation at contact.
import { clamp, RAD } from '../math.js'

export function eye(h) {
  if (!h.seen) return null
  if (h.mocap) return h.body.where('head', [.09, .08, 0])
  // The free rig already includes its travel along the floor.
  const p = h.anim.rig.at('head', [.06, .06, 0])
  return [p[0] * h.face, p[1], p[2]]
}

export function pitch(me, you) {
  if (!me || !you) return 0
  return clamp(Math.atan2(you[1] - me[1], Math.max(.55, Math.abs(you[0] - me[0]))) / RAD, -34, 40)
}
