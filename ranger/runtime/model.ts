// @ts-nocheck
import { moves } from './moves.ts'
import { Quaternion, Vector3, AnimationClip, VectorKeyframeTrack, QuaternionKeyframeTrack } from 'three'
export function generate(w, { hand, y, z, entry = 0 }) {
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
  let x = [hand, y, z, entry].map((n, i) => (n - w.center[i]) / w.scale[i])
  function dot(y, A) {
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
  const frames = []
  for (let i = 0; i < 33; i++) {
    const o = i * stride,
      q = []
    for (let j = 0; j < count; j++) q.push(new Quaternion().fromArray(values, o + 3 + 4 * j).normalize())
    frames.push({ p: new Vector3().fromArray(values, o), q })
  }
  const { impact, length } = moves[hand]
  const sample = (f) => (f < impact ? (12 * f) / impact : 12 + (20 * (f - impact)) / (length - impact))
  const ticks = (i) => (i <= 12 ? (i * impact) / 12 : impact + ((i - 12) * (length - impact)) / 20)
  return { hand, y, z, entry, frames, impact, length, ticks, sample, bones: w.bones }
}
export function bind(root, w) {
  const pelvis = root.getObjectByName('pelvis')
  const nodes = w.bones.map((name) => root.getObjectByName(name))
  if (nodes.some((n) => !n) || !pelvis) throw Error('Expected the fitted Ranger skeleton')
  return (motion, f) => {
    const t = motion.sample(Math.max(0, Math.min(motion.length, f))),
      i = Math.floor(t)
    const a = motion.frames[i],
      b = motion.frames[i + 1] ?? a
    pelvis.position.lerpVectors(a.p, b.p, t - i)
    for (let j = 0; j < nodes.length; j++) nodes[j].quaternion.slerpQuaternions(a.q[j], b.q[j], t - i)
    root.updateMatrixWorld(true)
  }
}
export function toClip(m) {
  const times = m.frames.map((p, i) => m.ticks(i) / 60)
  const tracks = [
    new VectorKeyframeTrack(
      'pelvis.position',
      times,
      m.frames.flatMap((f) => f.p.toArray()),
    ),
  ]
  m.bones.forEach((key, j) =>
    tracks.push(
      new QuaternionKeyframeTrack(
        key + '.quaternion',
        times,
        m.frames.flatMap((f) => f.q[j].toArray()),
      ),
    ),
  )
  const kind = m.clipName ?? (m.compact ? 'DoubleJab' : moves[m.hand].name.replaceAll(' ', ''))
  const suffix = m.spread ? '_' + m.seed.toString(36) : ''
  return new AnimationClip(
    kind + '_' + Math.round(m.y * 1000) + '_' + Math.round(m.z * 1000) + suffix,
    m.length / 60,
    tracks,
  )
}
