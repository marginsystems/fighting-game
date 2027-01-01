import type { CastMember } from '../src/fighter/cast.ts'
import type { CameraShot } from '../src/cinema/shots.ts'
import { RAD, type Vec3 } from '../src/math.ts'
import { where } from './page.ts'

const VIEWS: Record<string, [bone: string | null, offset: Vec3, distance: number, fov: number]> = {
  face: ['head', [0.02, 0.08, 0], 0.62, 30],
  head: ['head', [0, 0.06, 0], 0.95, 30],
  chest: ['chest', [0, 0.05, 0], 1.25, 32],
  back: ['chest', [0, 0.05, 0], 1.3, 32],
  waist: ['root', [0, 0.05, 0], 1.2, 32],
  hands: ['handR', [0, 0, 0], 0.6, 30],
  legs: ['shinR', [0, 0.12, 0], 1.5, 32],
  boots: ['footR', [0, 0.08, 0], 0.8, 30],
  body: ['root', [0, -0.02, 0], 3.4, 32],
  handR: ['handR', [0, 0, 0], 0.55, 30],
  handL: ['handL', [0, 0, 0], 0.55, 30],
  foot: ['footR', [0, 0.08, 0], 0.8, 30],
  fight: [null, [0, 1.05, 0], 5, 32],
}
export interface View {
  yaw?: number
  pitch?: number
  d?: number
  fov?: number
  clip?: string
  t?: number
  pic?: number
  at?: Vec3
}
export function initial(): CameraShot {
  return { eye: [0, 1, 5], at: [0, 1, 0], fov: 32, roll: 0 }
}

export function inspect(
  h: CastMember,
  view: string,
  { yaw = 0, pitch = 4, d, fov, at: off }: View,
  centre = 0,
): { shot: CameraShot; point: number[] } {
  const [bone, o, dist, lens] = VIEWS[view]
  const p = bone ? where(h, bone) : [centre, 0, 0]
  const delta = off || o
  const a: Vec3 = [p[0] + delta[0] * h.face, p[1] + delta[1], p[2] + delta[2]]
  const D = d || dist,
    X = yaw * RAD,
    Y = pitch * RAD
  const shot: CameraShot = {
    eye: [
      a[0] + Math.sin(X) * Math.cos(Y) * D * h.face,
      Math.max(0.05, a[1] + Math.sin(Y) * D),
      a[2] + Math.cos(X) * Math.cos(Y) * D,
    ],
    at: a,
    fov: fov || lens,
    roll: 0,
  }
  return { shot, point: p.map((q) => +q.toFixed(3)) }
}
