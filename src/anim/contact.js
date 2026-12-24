// Where a blow stops: a striking hand or foot ends on the surface of the body it meets, never inside it.
import { IX } from './rig.js'
import { clamp } from '../math.js'

// the body as rounded sticks: from, to, thickness of a heavy and of a light body in metres
const BODY = [
  ['head', 'head', .115, .100, .085], ['neck', 'head', .075, .058], ['chest', 'neck', .185, .140], ['waist', 'chest', .170, .125], ['root', 'waist', .165, .135],
  ['thighR', 'shinR', .098, .080], ['thighL', 'shinL', .098, .080], ['shinR', 'footR', .062, .050], ['shinL', 'footL', .062, .050],
  ['armR', 'foreR', .064, .046], ['armL', 'foreL', .064, .046], ['foreR', 'handR', .052, .038], ['foreL', 'handL', .052, .038],
]
const TOOL = { hand: ['hand', [0, -.055, 0], .048], foot: ['foot', [.045, -.03, 0], .055] }

// how deep the point at (x, y) with radius r is inside the body b, seen from the side the blow comes from. d: 1 blow flies to +x, -1 to -x
function depth(x, y, r, d, b) {
  const heavy = b.anim.rig.stand > .98, rig = b.anim.rig, f = b.face; let first = Infinity
  for (const [from, to, big, small, up = 0] of BODY) {
    const A = rig.p[rig.ix.get(from)], B = rig.p[rig.ix.get(to)], R = (heavy ? big : small) + r, ay = A[1] + up, by = B[1] + up, t = Math.abs(by - ay) > 1e-3 ? clamp((y - ay) / (by - ay)) : 0, cy = ay + (by - ay) * t, dy = y - cy; if (Math.abs(dy) >= R) continue
    const cx = (A[0] + (B[0] - A[0]) * t) * f, front = cx * d - Math.sqrt(R * R - dy * dy); if (front < first) first = front
  }
  return first === Infinity ? 0 : x * d - first
}

// a: the one who strikes, b: the other one. Both as { anim, face, clip }. Pulls the striking limbs back to the surface
export function touch(a, b, strikes) {
  const rig = a.anim.rig, o = a.anim.sum, d = a.face; let any = false
  for (const id of strikes) {
    const s = id.at(-1), leg = id.length > 1, [bone, off, r] = TOOL[leg ? 'foot' : 'hand'], e = rig.at(bone + s, off), from = rig.p[rig.ix.get((leg ? 'thigh' : 'arm') + s)], dx = e[0] - from[0], l = Math.hypot(dx, e[1] - from[1], e[2] - from[2]) || 1, c = IX[(leg ? 'kr' : 'ar') + s]
    if (dx / l < .3) continue; const deep = depth(e[0] * d, e[1], r, d, b); if (deep <= .004 || deep > .75) continue
    o[c] *= clamp((l - Math.min(deep, .42) / (dx / l)) / l, leg ? .62 : .5, 1); any = true
  }
  if (any) a.anim.again()
}
