import type { Cue, Curve, RecordedClip, TrackSample } from '../anim/mocap/types.ts'
import type { Span } from '../sim/types.ts'
import type { Vec3 } from '../math.ts'
import type { Player } from '../anim/mocap/player.ts'
import { curve } from '../anim/mocap/way.ts'
import { RAD } from '../math.ts'

interface Fit {
  from?: number
  at?: number[]
  aim?: number
  turn?: number
}
export interface Level {
  at: number[]
  turn: Curve
  z: Curve
  own: number
  gap: number
}
type Way = (frame: number) => number[]
interface Part extends Omit<Cue, 'turn'> {
  at?: number[] | 'on'
  turn?: number
  way?: Way
  y?: Curve | number
  melt?: number
}
export type TakeKey = [start: number, part: Part]
export type TakePlan = TakeKey[]
interface Pair {
  level(t0: number, t1: number, last: number, side?: number, more?: number): Level
  a: Way
  v: Way
  A(keys: Span[], more?: Partial<Part>): Part
  V(keys: Span[], more?: Partial<Part>): Part
}
interface Segment extends Pick<TrackSample, 'take' | 'clip' | 'go' | 'melt' | 'how' | 'key'> {
  from: number
  way?: Way
  y: number | Curve
  lift?: number
}

const POSE = new WeakMap<Player, Float32Array>()
const hips = (player: Player, take: string, f: number) => {
  let q = POSE.get(player)
  if (!q) POSE.set(player, (q = new Float32Array(player.n * 4)))
  const hip: Vec3 = [0, 0, 0]
  player.sample(player.take(take), f, q, hip, false)
  return hip
}
const turned = (a: number, b: number, h: number) => {
  const c = Math.cos(h * RAD),
    s = Math.sin(h * RAD)
  return [a * c - b * s, a * s + b * c]
}

export function travel(player: Player, take: string, f0: number, f1: number, heading = 0): number[] {
  const a = hips(player, take, f0),
    b = hips(player, take, f1)
  return turned(b[0] - a[0], b[2] - a[2], heading)
}

export function pair(
  A: Player,
  V: Player,
  name: string,
  fit: number[],
  { from = 0, at = [0, 0], aim = from, turn = 0 }: Fit = {},
): Pair {
  if (name.endsWith('~')) fit = [fit[0], -fit[1], -fit[2]]
  const a = 'a_' + name,
    v = 'v_' + name,
    a0 = hips(A, a, 0),
    v0 = hips(V, v, 0),
    A_ = (f: number) => {
      const p = hips(A, a, f)
      return [p[0] - a0[0], p[2] - a0[2]]
    },
    V_ = (f: number) => {
      const p = hips(V, v, f),
        r = turned(p[0] - v0[0], p[2] - v0[2], fit[2])
      return [fit[0] + r[0], fit[1] + r[1]]
    }
  const pa = A_(aim),
    pv = V_(aim),
    h = -Math.atan2(pv[1] - pa[1], pv[0] - pa[0]) / RAD + turn,
    o = A_(from),
    place = (p: number[]) => {
      const r = turned(p[0] - o[0], p[1] - o[1], h)
      return [at[0] + r[0], at[1] + r[1]]
    }
  const level = (t0: number, t1: number, last: number, side = 1, more = 0) => {
    const p = place(A_(last)),
      q = place(V_(last)),
      dx = q[0] - p[0],
      dz = q[1] - p[1],
      r = Math.hypot(dx, dz)
    let w = (side > 0 ? 0 : 180) - Math.atan2(dz, dx) / RAD
    w = ((w + 540) % 360) - 180
    return {
      at: p,
      turn: curve([
        [t0, 0],
        [t1, w],
      ]),
      z: curve([
        [t0, 0],
        [t1, -p[1]],
      ]),
      own: p[0],
      gap: p[0] + side * (r + more),
    }
  }
  return {
    level,
    a: (f: number) => [...place(A_(f)), h],
    v: (f: number) => [...place(V_(f)), h + fit[2]],
    A: (keys, more) => ({ take: a, keys, at: [...place(A_(keys[0][1])), h], ...more }),
    V: (keys, more) => ({ take: v, keys, at: [...place(V_(keys[0][1])), h + fit[2]], ...more }),
  }
}

export class TakeTrack {
  declare player: Player
  declare planted: boolean
  declare end: number
  declare parts: Segment[]
  declare level: Level | null
  constructor(player: Player, list: TakePlan, level: Level | null = null, planted = false) {
    this.player = player
    this.planted = planted
    this.end = 0
    this.parts = []
    this.level = level
    list.forEach(([from, d], i: number) => {
      const take = player.take(d.take),
        keys: Span[] = d.keys || [
          [from, 0],
          [from + (take.n - 1) * 2, take.n - 1],
        ],
        { turn, ...cue } = d,
        clip: RecordedClip = {
          ...player.prepare('scene' + i, { ...cue, keys }, take),
          way: { at: () => [0, 0], long: 0, steps: [] },
        },
        o = hips(player, d.take, keys[0][1])
      let at = d.at
      if (at === 'on' || !at) {
        const b = this.parts[i - 1]
        if (!b) at = [0, 0, 0]
        else {
          const p = hips(player, b.take, b.clip.map(from)),
            r = turned(p[0] - b.go[3], p[2] - b.go[4], b.go[2])
          at = [b.go[0] + r[0], b.go[1] + r[1], b.go[2] + (turn || 0)]
        }
      }
      this.parts.push({
        from,
        take: d.take,
        clip,
        go: [at[0], at[1], at[2] || 0, o[0], o[2]],
        way: d.way,
        melt: d.melt ?? 8,
        how: d.how || 'floor',
        y: d.y || 0,
        lift: d.lift,
        key: `:${from}`,
      })
      this.end = Math.max(this.end, keys[keys.length - 1][0])
    })
  }
  at(t: number): TrackSample {
    let i = 0
    while (i < this.parts.length - 1 && this.parts[i + 1].from <= t) i++
    const s = this.parts[i],
      l = this.level
    let g = s.go
    if (l && !s.clip.free) {
      const w = l.turn(t),
        r = turned(g[0] - l.at[0], g[1] - l.at[1], w)
      g = [l.at[0] + r[0], l.at[1] + r[1] + l.z(t), g[2] + w, g[3], g[4]]
    }
    if (s.way) {
      const w = s.way(t)
      g = [g[0] + w[0], g[1] + w[1], g[2] + (w[2] || 0), g[3], g[4]]
    }
    return {
      ...s,
      planted: this.planted,
      y: typeof s.y === 'function' ? s.y(t) : s.y,
      go: g,
      pic: s.clip.map(t),
      pic2: s.clip.map(t + 0.5),
    }
  }
}
