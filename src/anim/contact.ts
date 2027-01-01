import type { Animator } from './animator.ts'
import type { Limb } from './clip.ts'
import type { Vec3 } from '../math.ts'
import { IX } from './rig.ts'
import { clamp } from '../math.ts'

interface Contact {
  anim: Animator
  face: number
}

type Capsule = [from: string, to: string, big: number, small: number, up?: number]
type Tip = [bone: string, offset: Vec3, radius: number]
const BODY: Capsule[] = [
  ['head', 'head', 0.115, 0.1, 0.085],
  ['neck', 'head', 0.075, 0.058],
  ['chest', 'neck', 0.185, 0.14],
  ['waist', 'chest', 0.17, 0.125],
  ['root', 'waist', 0.165, 0.135],
  ['thighR', 'shinR', 0.098, 0.08],
  ['thighL', 'shinL', 0.098, 0.08],
  ['shinR', 'footR', 0.062, 0.05],
  ['shinL', 'footL', 0.062, 0.05],
  ['armR', 'foreR', 0.064, 0.046],
  ['armL', 'foreL', 0.064, 0.046],
  ['foreR', 'handR', 0.052, 0.038],
  ['foreL', 'handL', 0.052, 0.038],
]
const TOOL: Record<'hand' | 'foot', Tip> = {
  hand: ['hand', [0, -0.055, 0], 0.048],
  foot: ['foot', [0.045, -0.03, 0], 0.055],
}

function depth(x: number, y: number, r: number, d: number, b: Contact) {
  const heavy = b.anim.rig.stand > 0.98,
    rig = b.anim.rig,
    f = b.face
  let first = Infinity
  for (const [from, to, big, small, up = 0] of BODY) {
    const A = rig.p[rig.index(from)],
      B = rig.p[rig.index(to)],
      R = (heavy ? big : small) + r,
      ay = A[1] + up,
      by = B[1] + up,
      t = Math.abs(by - ay) > 1e-3 ? clamp((y - ay) / (by - ay)) : 0,
      cy = ay + (by - ay) * t,
      dy = y - cy
    if (Math.abs(dy) >= R) continue
    const cx = (A[0] + (B[0] - A[0]) * t) * f,
      front = cx * d - Math.sqrt(R * R - dy * dy)
    if (front < first) first = front
  }
  return first === Infinity ? 0 : x * d - first
}

export function touch(a: Contact, b: Contact, strikes: Limb[]): void {
  const rig = a.anim.rig,
    o = a.anim.sum,
    d = a.face
  let changed = false
  for (const id of strikes) {
    const s = id.slice(-1),
      leg = id.length > 1,
      [bone, off, r] = TOOL[leg ? 'foot' : 'hand'],
      e = rig.at(bone + s, off),
      from = rig.p[rig.index((leg ? 'thigh' : 'arm') + s)],
      dx = e[0] - from[0],
      l = Math.hypot(dx, e[1] - from[1], e[2] - from[2]) || 1,
      c = IX[(leg ? 'kr' : 'ar') + s]
    if (dx / l < 0.3) continue
    const deep = depth(e[0] * d, e[1], r, d, b)
    if (deep <= 0.004 || deep > 0.75) continue
    o[c] *= clamp((l - Math.min(deep, 0.42) / (dx / l)) / l, leg ? 0.62 : 0.5, 1)
    changed = true
  }
  if (changed) a.anim.again()
}
