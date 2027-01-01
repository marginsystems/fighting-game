import type { Scene, Opener } from './scene.ts'
import type { SceneOverrides } from './overrides.ts'
import type { Match } from '../sim/match.ts'
import type { Vec3 } from '../math.ts'
import type { RecordedMember } from '../fighter/cast.ts'
import { recorded } from './scene.ts'
import { clamp, smooth } from '../math.ts'

export interface Opening {
  over(real: number): SceneOverrides
  spot(): Vec3
}

export function opener(
  s: Scene,
  m: Match,
  { clip, step, limb, from, far, lift = 0, yields = 2.7 }: Opener,
): Opening | null {
  const cast = s.world.cast
  const i = s.side,
    j = 1 - i,
    a = recorded(cast[i]),
    b = recorded(cast[j]),
    same = a.clip === clip,
    c = a.anim.clips[clip],
    hurt = ['hitHigh2:0', 'hitHigh2', 'hitHigh:0', 'hitHigh'].find((n) => b.anim.clips[n]?.hit)
  const hit = hurt && b.anim.clips[hurt].hit
  if (!hurt || !hit) return null
  const [rest, full] = hit
  const start = same ? a.anim.pic : c.map(10),
    pic = clamp(start, c.map(step), c.map(step) + 1.5),
    key = same && a.anim.key ? a.anim.key : s.key + 'a',
    at = (h: RecordedMember, x: number, bone: string): Vec3 => {
      const p = h.anim.rig.at(bone)
      return [x + h.face * p[0], p[1], p[2]]
    },
    last = a.body.where('root')
  let t = 0,
    give = 0,
    off: number[] | null = null,
    back = 0
  const spot = (): Vec3 => {
    const h = b.body.where('head', [0, 0.09, 0])
    return [h[0] + s.face * from[0] * far * 0.8, h[1], h[2] + from[1] * far * 0.8]
  }
  const over = (real: number) => {
    const df = real * 60
    t += df
    give += (yields - give) * (1 - Math.exp(-real * 24))
    const k = Math.min(1, t),
      o: SceneOverrides = []
    o[i] = {
      name: clip,
      t: 11,
      pic: start + (pic - start) * k,
      key,
      blend: 3,
      reactionStep: t < 3 ? df : 0,
      x: m.f[i].x,
      y: 0,
      how: c.how || 'floor',
      slide: true,
      face: a.face,
    }
    o[j] = {
      name: hurt,
      t: 0,
      pic: rest + (full - rest) * smooth(-1.5, 4, give),
      key: s.key + 'b',
      blend: 4,
      contact: true,
      reactionStep: df,
      x: m.f[j].x,
      y: 0,
      slide: true,
      face: b.face,
    }
    o.by = i
    o.fix = (_, spots) => {
      const l = at(a, spots[i].x, limb),
        top = at(b, spots[j].x, 'head'),
        low = at(b, spots[j].x, 'chest'),
        y = clamp(l[1], low[1] + 0.06, top[1] + 0.1),
        u = (y - low[1]) / Math.max(0.05, top[1] - low[1]),
        mid = [0, 2].map((n) => low[n] + (top[n] - low[n]) * u)
      const d = [
          clamp(mid[0] + s.face * from[0] * far - l[0], -0.45, 0.85) * a.face,
          clamp(top[1] + 0.08 - l[1], -lift, lift),
          clamp(mid[1] + from[1] * far - l[2], -0.35, 0.35),
        ],
        r = at(a, spots[i].x, 'root')
      if (!off) {
        off = [(last[0] - r[0]) * a.face, 0, last[2] - r[2]]
        back = off[0]
      }
      d[0] = Math.max(d[0], back)
      off = off.map((v: number, n) => v + (d[n] - v) * (1 - Math.exp(-df * 0.9)))
      for (const p of a.anim.P) for (let n = 0; n < 3; n++) p[n] += off[n]
    }
    return o
  }
  return { over, spot }
}
