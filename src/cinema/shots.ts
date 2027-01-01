import type { Vec3 } from '../math.ts'
import { lerp, mix3, clamp, cross, dot, len, mad, smooth, sub, unit, RAD } from '../math.ts'

export interface SceneFrame {
  face: number
  world: { director: { cam: { aspect: number } } }
}

export interface CameraShot {
  eye: Vec3
  at: Vec3
  fov: number
  roll: number
  focus?: Vec3
}

export const ease = (u: number): number => smooth(0, 1, u),
  out = (u: number): number => 1 - (1 - clamp(u)) ** 2.4,
  into = (u: number): number => clamp(u) ** 2.2
export const cam = (eye: Vec3, at: Vec3, fov = 32, roll = 0, focus?: Vec3): CameraShot => ({
  eye,
  at,
  fov,
  roll,
  focus,
})
const broad = (aspect: number) => clamp((aspect - 0.8) / 0.8)
export const wide = (s: SceneFrame): number => broad(s.world.director.cam.aspect)
export function upright(
  v: Pick<CameraShot, 'eye' | 'at' | 'fov'>,
  spots: Vec3[],
  aspect: number,
  { room = 9, was = null, real = 0 }: { room?: number; was?: number[] | null; real?: number } = {},
): number[] | null {
  const n = 1 - broad(aspect)
  if (n <= 0) return null
  const d = sub(v.at, v.eye),
    far = len(d),
    f = mad([0, 0, 0], d, 1 / far),
    side = unit(cross(f, [0, 1, 0])),
    th = Math.tan((v.fov * RAD) / 2),
    full = (th * 16) / 9
  let lo = 0,
    hi = 0
  for (const q of spots) {
    const p = sub(q, v.eye),
      z = dot(p, f)
    if (z < 0.4) continue
    const x = dot(p, side) / z,
      w = 1 - smooth(full * 0.85, full * 1.1, Math.abs(x))
    lo = Math.min(lo, (x - 0.24 / z) * w)
    hi = Math.max(hi, (x + 0.24 / z) * w)
  }
  const want = [((lo + hi) / 2) * n, lerp(1, clamp((hi - lo) / 2 / (th * aspect), 1, 3), n)],
    q = was ? was.map((x: number, i) => lerp(x, want[i], 1 - Math.exp(-8 * real))) : want,
    a = unit(mad(f, side, q[0]))
  let back = (far * q[1]) / Math.min(q[1], 1.45)
  v.at = mad(v.eye, a, far)
  for (const [i, most] of [
    [2, a[2] < 0 ? 5.8 : 4.4],
    [0, room],
  ])
    if (Math.abs(a[i]) > 0.02) back = Math.min(back, Math.max(far, (v.at[i] + Math.sign(a[i]) * most) / a[i]))
  if (a[1] > 0.02) back = Math.min(back, Math.max(far, (v.at[1] - 0.09) / a[1]))
  v.eye = mad(v.at, a, -back)
  v.fov = Math.min(84, (2 * Math.atan((th * q[1] * far) / back)) / RAD)
  return q
}
export const go = (a: CameraShot, b: CameraShot, w: number): CameraShot => ({
  eye: mix3(a.eye, b.eye, w),
  at: mix3(a.at, b.at, w),
  fov: lerp(a.fov, b.fov, w),
  roll: lerp(a.roll || 0, b.roll || 0, w),
  focus: a.focus && b.focus ? mix3(a.focus, b.focus, w) : a.focus || b.focus,
})
export const orbit = (at: Vec3, turn: number, pitch: number, d: number, fov = 32, roll = 0): CameraShot =>
  cam(
    [
      at[0] + Math.sin(turn * RAD) * Math.cos(pitch * RAD) * d,
      at[1] + Math.sin(pitch * RAD) * d,
      at[2] + Math.cos(turn * RAD) * Math.cos(pitch * RAD) * d,
    ],
    at,
    fov,
    roll,
    at,
  )
export const follow = (
  k: { mem: Partial<Record<'h' | 'a' | 'z', Vec3>>; real: number },
  name: 'h' | 'a' | 'z',
  p: Vec3,
  rate = 8,
): Vec3 => {
  const m = k.mem,
    o = m[name]
  const next: Vec3 = o ? mix3(o, p, 1 - Math.exp(-rate * Math.min(0.05, k.real || 0))) : [...p]
  m[name] = next
  return next
}
export const flow = (keys: [frame: number, camera: CameraShot][], t: number): CameraShot => {
  let i = 0
  while (i < keys.length - 2 && keys[i + 1][0] <= t) i++
  return go(keys[i][1], keys[i + 1][1], smooth(keys[i][0], keys[i + 1][0], t))
}
