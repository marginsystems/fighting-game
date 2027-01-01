import type { Stroke } from '../../src/sim/types.ts'
import type { KICKS } from '../kicks.ts'
import type { Animator } from '../../src/anim/animator.ts'
import type { Rig } from '../../src/anim/rig.ts'
import { phase, transfer } from './predict.ts'
import { IX } from '../../src/anim/rig.ts'
import { ease, clamp, mad, sub, unit, len, dot, qmul, qbetween } from '../../src/math.ts'

type Kick = keyof typeof KICKS
function kick(id: Kick, t: number, end: number, v: Float32Array) {
  const front = id === 'frontKick',
    side = front ? 'L' : 'R',
    hit = front ? 17 : 22
  const envelope = ease(clamp(t / 6)) * ease(clamp((end - t) / 9))
  if (!envelope) return
  const [knee, lean, elevation, rise] = phase(id, t / end)
  const weight = envelope * ease(clamp(Math.abs(t - hit) / 5))
  const air = clamp(v[IX['km' + side]])
  const mix = (k: string, x: number, w: number, limit: number) => {
    v[IX[k]] += w * clamp(x - v[IX[k]], -limit, limit)
  }
  const bend = clamp(120 + 60 * knee, 65, 175)
  mix('kr' + side, Math.sin((bend * Math.PI) / 360), weight * air * 0.65, 0.125)
  mix('kp' + side, 60 * elevation - 45, weight * air * 0.58, 18)
  mix('pitch', -20 * lean, envelope * 0.73, 7)
  mix('wp', -3.8 * lean, envelope * 0.6, 4)
  mix('cp', -2 * lean, envelope * 0.55, 4)
  mix('y', -0.098 + 0.085 * rise, weight * 0.42, 0.042)
}
const proxy = { hitHigh: 'short', hitHigh2: 'turn', hitMid: 'cover', hitMid2: 'cover' } as const
function reaction(id: keyof typeof proxy, t: number, end: number, v: Float32Array) {
  const track = proxy[id],
    u = t / end
  if (u <= 0 || u >= 1) return
  const [relX, relY, shoulder, drop] = phase(track, u)
  const w = Math.min(1, t / 2) * ease(clamp((1 - u) * 2.1))
  const mod = (k: string, z: number) => {
    v[IX[k]] += w * z
  }
  const strength = id.endsWith('2') ? 1 : 0.7
  if (track === 'cover') {
    mod('y', -0.018 * strength * clamp(drop, -0.4, 1))
    mod('wp', -4.7 * strength * relX)
    mod('cp', 5 * strength * clamp(drop, -0.35, 1))
    mod('hp', 5 * relY)
  } else {
    mod('np', -5 * relX)
    mod('hp', 6.5 * relY - 5 * relX)
    mod('hy', (track === 'turn' ? 12 : 4) * relX)
    mod('cp', -4 * shoulder)
    mod('wp', 2 * drop)
  }
  mod('x', -0.022 * strength * shoulder)
  mod('apL', -3.5 * drop)
}
export function drive(anim: Animator): Animator {
  function tune<K extends string>(id: K, apply: (id: K, t: number, end: number, v: Float32Array) => void) {
    const clip = anim.clips[id],
      at = clip.at.bind(clip)
    clip.at = (t, out) => {
      at(t, out)
      apply(id, t, clip.end, out)
      return out
    }
  }
  for (const id of ['frontKick', 'roundKick'] as const) tune(id, kick)
  for (const id of ['hitHigh', 'hitHigh2', 'hitMid', 'hitMid2'] as const) tune(id, reaction)
  return anim
}
export function kickTime(id: Kick, impact: number, total: number, t: number): number {
  const [hit, end] = id === 'frontKick' ? [17, 41] : [22, 51]
  return t <= impact ? (t * hit) / impact : hit + ((t - impact) * (end - hit)) / (total - impact)
}

export function stepIn(rig: Rig, stroke: Stroke | null | undefined, t: number, x: number): void {
  if (!stroke || stroke.span < 0.035 || t <= 0 || t >= stroke.impact + 4) return
  const travel = clamp(x - stroke.origin, 0, stroke.span)
  const impact = stroke.impact
  for (const s of ['L', 'R']) {
    const lead = s === 'L'
    const u = clamp(lead ? (t - 0.5) / (impact - 0.5) : (t - impact * 0.36) / (impact * 0.64 + 4))
    const gain = Math.min(1, stroke.span / 0.37)
    const progress = transfer(lead ? 'advancelead' : 'advancerear', u, true)
    const envelope = ease(clamp((impact + 4 - t) / 4)) * ease(clamp(t / 2))
    const dx = clamp(progress * stroke.span - travel, -0.185, 0.145) * envelope
    const lift = (lead ? 0.066 : 0.055) * Math.sin(Math.PI * u) * gain
    if (Math.abs(dx) + Math.abs(lift) < 1e-6) continue
    const hi = rig.index('thigh' + s),
      ki = rig.index('shin' + s),
      ai = rig.index('foot' + s),
      ti = rig.index('toe' + s)
    const hip = rig.p[hi],
      knee = rig.p[ki],
      ankle = rig.p[ai]
    const thigh = sub(knee, hip),
      shin = sub(ankle, knee)
    const a = len(thigh),
      b = len(shin)
    const aim = sub(mad(ankle, [dx, lift, 0], 1), hip)
    const d = unit(aim),
      dist = clamp(len(aim), 0.15, (a + b) * 0.999)
    const axis = unit(sub(ankle, hip))
    const bend = mad(thigh, axis, -dot(thigh, axis))
    const pole = unit(mad(bend, d, -dot(bend, d)))
    const forward = (a * a - b * b + dist * dist) / (2 * dist)
    const k = mad(mad(hip, d, forward), pole, Math.sqrt(Math.max(0, a * a - forward * forward)))
    const foot = mad(hip, d, dist)
    rig.q[hi] = qmul(qbetween(unit(thigh), unit(sub(k, hip))), rig.q[hi])
    rig.q[ki] = qmul(qbetween(unit(shin), unit(sub(foot, k))), rig.q[ki])
    rig.p[ki] = k
    rig.p[ai] = foot
    rig.p[ti] = mad(rig.p[ti], sub(foot, ankle), 1)
  }
}
