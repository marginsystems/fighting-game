import type { Group } from 'three'
import type { Hand } from '../../src/sim/kits/dawn.ts'
import { moves } from './moves.ts'
import { Quaternion, Vector3, AnimationClip, VectorKeyframeTrack, QuaternionKeyframeTrack } from 'three'

export interface Decoder {
  center: number[]
  scale: number[]
  layers: { w: number[][]; b: number[]; activation: string }[]
  mean: number[]
  basis: number[][]
  bones: string[]
}

export interface Target {
  hand: Hand
  y: number
  z: number
  entry?: number
}

export interface Frame {
  p: Vector3
  q: Quaternion[]
}

interface Variation {
  dx: number
  dy: number
  index: number
  pitch: number
  yaw: number
  roll: number
  flex: number
}

export interface Motion extends Required<Target> {
  frames: Frame[]
  bones: string[]
  length: number
  impact: number
  ticks: (index: number) => number
  sample: (tick: number) => number
  defense?: boolean
  clipName?: string
  compact?: boolean
  seed?: number
  spread?: number
  variation?: Variation
}

export function generate(w: Decoder, { hand, y, z, entry = 0 }: Target): Motion {
  if (
    ![1, -1].includes(hand) ||
    !Number.isFinite(y + z + entry) ||
    y < 1.31 ||
    y > 1.55 ||
    z < 0.79 ||
    z > 0.89 ||
    entry < 0 ||
    entry > 1
  )
    throw RangeError('Target outside trained bounds')
  let x = [hand, y, z, entry].map((n: number, i) => (n - w.center[i]) / w.scale[i])
  function dot<T extends number[] | Float64Array>(y: T, A: number[][]): T {
    for (let i = 0; i < x.length; i++) {
      const v = x[i],
        row = A[i]
      for (let j = 0; j < y.length; j++) y[j] += v * row[j]
    }
    return y
  }
  for (const layer of w.layers) {
    const a = dot([...layer.b], layer.w)
    x = layer.activation === 'tanh' ? a.map(Math.tanh) : a
  }
  const values = dot(Float64Array.from(w.mean), w.basis)
  const count = w.bones.length,
    stride = 3 + count * 4
  if (values.length !== stride * 33 || values.some((v) => !Number.isFinite(v))) throw Error('Invalid trajectory')
  const frames: Frame[] = []
  for (let i = 0; i < 33; i++) {
    const o = i * stride,
      q: Quaternion[] = []
    for (let j = 0; j < count; j++) q.push(new Quaternion().fromArray(values, o + 3 + 4 * j).normalize())
    frames.push({ p: new Vector3().fromArray(values, o), q })
  }
  const { impact, length } = moves[hand]
  const sample = (f: number) => (f < impact ? (12 * f) / impact : 12 + (20 * (f - impact)) / (length - impact))
  const ticks = (i: number) => (i <= 12 ? (i * impact) / 12 : impact + ((i - 12) * (length - impact)) / 20)
  return { hand, y, z, entry, frames, impact, length, ticks, sample, bones: w.bones }
}
export function bind(root: Group, w: Decoder): (motion: Motion, tick: number) => void {
  const pelvis = root.getObjectByName('pelvis')
  if (!pelvis) throw Error('Expected the fitted Ranger skeleton')
  const nodes = w.bones.map((name) => {
    const node = root.getObjectByName(name)
    if (!node) throw Error('Missing Ranger bone ' + name)
    return node
  })
  return (motion: Motion, f: number) => {
    const t = motion.sample(Math.max(0, Math.min(motion.length, f))),
      i = Math.floor(t)
    const a = motion.frames[i],
      b = motion.frames[i + 1] ?? a
    pelvis.position.lerpVectors(a.p, b.p, t - i)
    for (let j = 0; j < nodes.length; j++) nodes[j].quaternion.slerpQuaternions(a.q[j], b.q[j], t - i)
    root.updateMatrixWorld(true)
  }
}
export function toClip(m: Motion): AnimationClip {
  const times = m.frames.map((p, i) => m.ticks(i) / 60)
  const tracks = [
    new VectorKeyframeTrack(
      'pelvis.position',
      times,
      m.frames.flatMap((f) => f.p.toArray()),
    ),
  ]
  m.bones.forEach((key: string, j) =>
    tracks.push(
      new QuaternionKeyframeTrack(
        key + '.quaternion',
        times,
        m.frames.flatMap((f) => f.q[j].toArray()),
      ),
    ),
  )
  const kind = m.clipName ?? (m.compact ? 'DoubleJab' : moves[m.hand].name.replaceAll(' ', ''))
  let suffix = ''
  if (m.spread) {
    if (m.seed === undefined) throw Error('Missing Ranger variation seed')
    suffix = '_' + m.seed.toString(36)
  }
  return new AnimationClip(
    kind + '_' + Math.round(m.y * 1000) + '_' + Math.round(m.z * 1000) + suffix,
    m.length / 60,
    tracks,
  )
}
