// Small tools for the camera of a scene. Places are in scene space.
import { lerp, mix3, clamp, cross, dot, len, mad, smooth, sub, unit, RAD } from '../math.js'
export const ease = (u) => { u = clamp(u); return u * u * (3 - 2 * u) }, out = (u) => 1 - (1 - clamp(u)) ** 2.4, into = (u) => clamp(u) ** 2.2
export const cam = (eye, at, fov = 32, roll = 0, focus) => ({ eye, at, fov, roll, focus })
// how wide the picture is: 0 on an upright screen, 1 on a wide one. A winner stands beside the result where there is room for both, and in the middle where there is not
const broad = (aspect) => clamp((aspect - .8) / .8)
export const wide = (s) => broad(s.world.director.cam.aspect)
// on an upright screen: who stands in the wide picture stands in this one too. The camera turns to the middle between them, opens up and steps back, no more than it needs,
// and it stays over the floor. v: the view, changed in place. spots: places of the bodies, room: how far it may go to the side, was: what it did a picture ago, null after a cut
export function upright(v, spots, aspect, { room = 9, was = null, real = 0 } = {}) {
  const n = 1 - broad(aspect); if (n <= 0) return null
  const d = sub(v.at, v.eye), far = len(d), f = mad([0, 0, 0], d, 1 / far), side = unit(cross(f, [0, 1, 0])), th = Math.tan(v.fov * RAD / 2), full = th * 16 / 9; let lo = 0, hi = 0
  for (const q of spots) { const p = sub(q, v.eye), z = dot(p, f); if (z < .4) continue; const x = dot(p, side) / z, w = 1 - smooth(full * .85, full * 1.1, Math.abs(x)); lo = Math.min(lo, (x - .24 / z) * w); hi = Math.max(hi, (x + .24 / z) * w) }
  const want = [(lo + hi) / 2 * n, lerp(1, clamp((hi - lo) / 2 / (th * aspect), 1, 3), n)], q = was ? was.map((x, i) => lerp(x, want[i], 1 - Math.exp(-8 * real))) : want, a = unit(mad(f, side, q[0])); let back = far * q[1] / Math.min(q[1], 1.45)
  v.at = mad(v.eye, a, far); for (const [i, most] of [[2, a[2] < 0 ? 5.8 : 4.4], [0, room]]) if (Math.abs(a[i]) > .02) back = Math.min(back, Math.max(far, (v.at[i] + Math.sign(a[i]) * most) / a[i]))
  if (a[1] > .02) back = Math.min(back, Math.max(far, (v.at[1] - .09) / a[1]))          // a camera that looks up goes down as it steps back
  v.eye = mad(v.at, a, -back); v.fov = Math.min(84, 2 * Math.atan(th * q[1] * far / back) / RAD); return q
}
// from one picture to another while w goes 0..1
export const go = (a, b, w) => ({ eye: mix3(a.eye, b.eye, w), at: mix3(a.at, b.at, w), fov: lerp(a.fov, b.fov, w), roll: lerp(a.roll || 0, b.roll || 0, w), focus: a.focus && b.focus ? mix3(a.focus, b.focus, w) : a.focus || b.focus })
// round a place: turn 0 looks along -z from the camera side, 90 stands beyond the opponent and looks back
export const orbit = (at, turn, pitch, d, fov = 32, roll = 0) => cam([at[0] + Math.sin(turn * RAD) * Math.cos(pitch * RAD) * d, at[1] + Math.sin(pitch * RAD) * d, at[2] + Math.cos(turn * RAD) * Math.cos(pitch * RAD) * d], at, fov, roll, at)
// a place that is followed softly: keeps its own memory per shot
export const follow = (k, name, p, rate = 8) => { const m = k.mem, o = m[name]; m[name] = o ? mix3(o, p, 1 - Math.exp(-rate * Math.min(.05, k.real || 0))) : p.slice(); return m[name] }
// one long shot through several cameras: [[frame, cam], ...]
export const flow = (keys, t) => { let i = 0; while (i < keys.length - 2 && keys[i + 1][0] <= t) i++; return go(keys[i][1], keys[i + 1][1], smooth(keys[i][0], keys[i + 1][0], t)) }
