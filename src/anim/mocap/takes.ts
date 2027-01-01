import type { Player } from './player.ts'
import type { Curve, Take, Takes } from './types.ts'
import type { Quat, Vec3 } from '../../math.ts'
import type { AnimationClip, Matrix4, KeyframeTrack } from 'three'
import * as THREE from 'three'
import { nlerp, qinv, qmul } from '../../math.ts'

export function alignTurns(q: Float32Array, bones: number): void {
  const stride = bones * 4
  for (let k = stride; k < q.length; k += 4) {
    const j = k - stride
    if (q[k] * q[j] + q[k + 1] * q[j + 1] + q[k + 2] * q[j + 2] + q[k + 3] * q[j + 3] < 0)
      for (let c = 0; c < 4; c++) q[k + c] *= -1
  }
}

export function narrow(take: Take, k: number): Take {
  const { n } = take,
    w = take.q.length / n,
    q = new Float32Array(take.q.length),
    p = new Float32Array(take.p.length)
  for (let i = 0; i < p.length; i++) p[i] = take.p[i % 3] + (take.p[i] - take.p[i % 3]) * k
  for (let i = 0; i < n; i++)
    for (let j = 0; j < w; j += 4) {
      let d = 0,
        l = 0
      const a = i * w + j
      for (let c = 0; c < 4; c++) d += take.q[j + c] * take.q[a + c]
      const s = d < 0 ? -k : k
      for (let c = 0; c < 4; c++) {
        q[a + c] = take.q[j + c] * (1 - k) + take.q[a + c] * s
        l += q[a + c] ** 2
      }
      l = 1 / Math.sqrt(l)
      for (let c = 0; c < 4; c++) q[a + c] *= l
    }
  return { ...take, q, p }
}
export function legs(player: Player, take: Take, other: Take, pic: Curve, on: Curve): Take {
  const { n: B, bones, index } = player,
    N = take.n,
    q = take.q.slice(),
    p = take.p.slice(),
    Q = new Float32Array(B * 4),
    hip: Vec3 = [0, 0, 0],
    roots = ['LeftUpLeg', 'RightUpLeg'].map((b) => index.get(b)),
    under = bones.map((_, b) => {
      for (let k = b; k >= 0; k = bones[k].up) if (roots.includes(k)) return true
      return false
    })
  for (let i = 0; i < N; i++) {
    const w = on(i)
    if (w <= 0) continue
    player.sample(other, pic(i), Q, hip, false)
    const at = (b: number): Quat => {
        const k = (i * B + b) * 4
        return [q[k], q[k + 1], q[k + 2], q[k + 3]]
      },
      R = at(0),
      S = nlerp(R, [Q[0], Q[1], Q[2], Q[3]], w)
    for (let b = 1; b < B; b++) {
      const l = under[b]
        ? nlerp(at(b), [Q[b * 4], Q[b * 4 + 1], Q[b * 4 + 2], Q[b * 4 + 3]], w)
        : bones[b].up === 0
          ? qmul(qinv(S), qmul(R, at(b)))
          : null
      if (l) q.set(l, (i * B + b) * 4)
    }
    q.set(S, i * B * 4)
    p[i * 3 + 1] += (hip[1] - p[i * 3 + 1]) * w
  }
  alignTurns(q, B)
  return { ...take, q, p }
}
export function stiff({ n: B, bones, index, home, rest }: Player, take: Take, k: number): Take {
  const q = take.q.slice()
  for (const s of ['LeftToeBase', 'RightToeBase']) {
    const b = index.get(s)
    if (b === undefined) continue
    const flat = qmul(home[bones[b].up], rest[b])
    for (let i = b * 4; i < q.length; i += B * 4) {
      const l = nlerp([q[i], q[i + 1], q[i + 2], q[i + 3]], flat, k)
      q.set(l, i)
    }
  }
  return { ...take, q }
}
export function mirrored({ n: B, bones, home, rest, pair }: Player, take: Take): Take {
  const { n } = take,
    q = new Float32Array(take.q.length),
    p = take.p.slice(),
    R: Quat[] = [],
    W: Quat[] = []
  for (let i = 0; i < n; i++) p[i * 3 + 2] *= -1
  for (let i = 0; i < n; i++) {
    const at = (b: number) => (i * B + b) * 4
    for (let b = 0; b < B; b++) {
      const k = at(b),
        l: Quat = [take.q[k], take.q[k + 1], take.q[k + 2], take.q[k + 3]],
        up = bones[b].up
      R[b] = up < 0 ? l : qmul(R[up], l)
    }
    for (let b = 0; b < B; b++) {
      const o = pair[b],
        d = qmul(R[o], home[o]),
        up = bones[b].up
      W[b] = qmul([-d[0], -d[1], d[2], d[3]], rest[b])
      const l = up < 0 ? W[b] : qmul(qinv(W[up]), W[b]),
        k = at(b),
        a = k - B * 4,
        s = i && l[0] * q[a] + l[1] * q[a + 1] + l[2] * q[a + 2] + l[3] * q[a + 3] < 0 ? -1 : 1
      for (let c = 0; c < 4; c++) q[k + c] = l[c] * s
    }
  }
  return { ...take, q, p }
}
export const clean = (name: string): string => name.replace(/^mixamorig\d*:?/, '')

function canSample(track: KeyframeTrack): track is KeyframeTrack & { createInterpolant(): unknown } {
  return 'createInterpolant' in track && typeof track.createInterpolant === 'function'
}
function interpolant(track: KeyframeTrack): THREE.Interpolant {
  if (canSample(track)) {
    const reader: unknown = track.createInterpolant()
    if (reader instanceof THREE.Interpolant) return reader
  }
  throw new Error(`Cannot sample track ${track.name}`)
}

export function readTakes(clips: AnimationClip[], holder: Matrix4, index: Map<string, number>, rest: Quat[]): Takes {
  const at = new THREE.Vector3(),
    turn = new THREE.Quaternion(),
    size = new THREE.Vector3(),
    v = new THREE.Vector3(),
    r = new THREE.Quaternion(),
    out: Takes = {},
    B = rest.length
  holder.decompose(at, turn, size)
  for (const c of clips) {
    const n = Math.round(c.duration * 30) + 1,
      q = new Float32Array(n * B * 4),
      p = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) for (let b = 0; b < B; b++) q.set(rest[b], (i * B + b) * 4)
    for (const t of c.tracks) {
      const dot = t.name.lastIndexOf('.'),
        b = index.get(clean(t.name.slice(0, dot))),
        kind = t.name.slice(dot + 1)
      if (b === undefined || (kind === 'position' && b !== 0) || kind === 'scale') continue
      const get = interpolant(t),
        wide = t.getValueSize()
      for (let i = 0; i < n; i++) {
        const x: unknown = get.evaluate(Math.min(i / 30, c.duration))
        if (!(x instanceof Float32Array)) throw new Error(`Invalid samples in ${t.name}`)
        if (kind === 'position') {
          v.set(x[0], x[1], x[2]).applyMatrix4(holder)
          p[i * 3] = v.x
          p[i * 3 + 1] = v.y
          p[i * 3 + 2] = v.z
        } else if (wide === 4) {
          r.set(x[0], x[1], x[2], x[3])
          if (b === 0) r.premultiply(turn)
          q.set([r.x, r.y, r.z, r.w], (i * B + b) * 4)
        }
      }
    }
    alignTurns(q, B)
    out[c.name] = { name: c.name, n, q, p }
  }
  return out
}
