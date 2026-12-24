// Small tools for the camera of a scene. Places are in scene space.
import { lerp, mix3, clamp, smooth, RAD } from '../math.js'
export const ease = (u) => { u = clamp(u); return u * u * (3 - 2 * u) }, out = (u) => 1 - (1 - clamp(u)) ** 2.4, into = (u) => clamp(u) ** 2.2
export const cam = (eye, at, fov = 32, roll = 0, focus) => ({ eye, at, fov, roll, focus })
// how wide the picture is: 0 on an upright screen, 1 on a wide one. A winner stands beside the result where there is room for both, and in the middle where there is not
export const wide = (s) => clamp((s.world.director.cam.aspect - .8) / .8)
// from one picture to another while w goes 0..1
export const go = (a, b, w) => ({ eye: mix3(a.eye, b.eye, w), at: mix3(a.at, b.at, w), fov: lerp(a.fov, b.fov, w), roll: lerp(a.roll || 0, b.roll || 0, w), focus: a.focus && b.focus ? mix3(a.focus, b.focus, w) : a.focus || b.focus })
// round a place: turn 0 looks along -z from the camera side, 90 stands beyond the opponent and looks back
export const orbit = (at, turn, pitch, d, fov = 32, roll = 0) => cam([at[0] + Math.sin(turn * RAD) * Math.cos(pitch * RAD) * d, at[1] + Math.sin(pitch * RAD) * d, at[2] + Math.cos(turn * RAD) * Math.cos(pitch * RAD) * d], at, fov, roll, at)
// a place that is followed softly: keeps its own memory per shot
export const follow = (k, name, p, rate = 8) => { const m = k.mem, o = m[name]; m[name] = o ? mix3(o, p, 1 - Math.exp(-rate * Math.min(.05, k.real || 0))) : p.slice(); return m[name] }
// one long shot through several cameras: [[frame, cam], ...]
export const flow = (keys, t) => { let i = 0; while (i < keys.length - 2 && keys[i + 1][0] <= t) i++; return go(keys[i][1], keys[i + 1][1], smooth(keys[i][0], keys[i + 1][0], t)) }
