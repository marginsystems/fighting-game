import type { Group, Object3D, Quaternion, Vector3 } from 'three'
import type { Decoder, Frame, Motion, Target } from './model.ts'
import { RAD as rad, ease } from '../../src/math.ts'
import { Quaternion as Q, Vector3 as V, Matrix4 } from 'three'
import { generate } from './model.ts'
import { moves, targetFor, sideOf } from './moves.ts'
import skills from './skills.json' with { type: 'json' }
import slips from './slip.json' with { type: 'json' }
import timing from './rhythm.json' with { type: 'json' }

interface Link {
  key: number
  index: number
  position: Vector3
  rotation: Quaternion
  scale: Vector3
  pelvis: boolean
}
interface TakeTarget extends Target {
  seed?: number
  spread?: number
}
const sample = (frames: Frame[], f: number): Frame => {
  const k = Math.min(31, Math.floor(f)),
    a = frames[k],
    b = frames[k + 1]
  return { p: a.p.clone().lerp(b.p, f - k), q: a.q.map((q, i) => q.clone().slerp(b.q[i], f - k)) }
}
function randomSeries(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let n = Math.imul(state ^ (state >>> 15), 1 | state)
    n ^= n + Math.imul(n ^ (n >>> 7), 61 | n)
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296
  }
}
function slip(w: Decoder, { hand, y, z, seed = 0 }: TakeTarget): Motion {
  if (slips.bones.length !== w.bones.length || slips.bones.some((k, i) => k !== w.bones[i]))
    throw Error('Incompatible guard')
  const frames = (hand === 2 ? slips.left : slips.right).map((row) => ({
    p: new V().fromArray(row),
    q: w.bones.map((_, j: number) => new Q().fromArray(row, 3 + 4 * j).normalize()),
  }))
  const impact = 10,
    length = 25
  return {
    hand,
    y,
    z,
    seed,
    entry: 0,
    defense: true,
    frames,
    bones: w.bones,
    impact,
    length,
    sample: (t: number) => (t <= 10 ? (12 * t) / 10 : 12 + (20 * (t - 10)) / 15),
    ticks: (i: number) => (i <= 12 ? (10 * i) / 12 : 10 + (15 * (i - 12)) / 20),
  }
}
function arm(root: Group, w: Decoder, side: string) {
  const names = ['upperarm', 'lowerarm', 'hand', 'middle_01'].map((n) => n + '_' + side)
  const links: Link[] = []
  for (let node: Object3D | null | undefined = root.getObjectByName(names[3]); node; node = node.parent) {
    links.unshift({
      key: names.indexOf(node.name),
      index: w.bones.indexOf(node.name),
      position: node.position.clone(),
      rotation: node.quaternion.clone(),
      scale: node.scale.clone(),
      pelvis: node.name === 'pelvis',
    })
    if (node === root) break
  }
  if (names.some((n) => !root.getObjectByName(n))) throw Error('Incomplete arm chain')
  return (frame: Frame) => {
    const m = new Matrix4(),
      local = new Matrix4(),
      points: Vector3[] = [],
      parents: Quaternion[] = []
    for (const bone of links) {
      if (bone.key >= 0) parents.push(new Q().setFromRotationMatrix(new Matrix4().extractRotation(m)))
      m.multiply(local.compose(bone.pelvis ? frame.p : bone.position, frame.q[bone.index] ?? bone.rotation, bone.scale))
      if (bone.key >= 0) points.push(new V().setFromMatrixPosition(m))
    }
    return { points, parents }
  }
}
function localChange(parent: Quaternion, worldChange: Quaternion) {
  return parent.clone().invert().multiply(worldChange).multiply(parent).normalize()
}
function predict(w: Decoder, { hand, y, z, entry }: Required<Target>): Motion {
  if (Math.abs(hand) === 1) return generate(w, { hand, y, z, entry })
  const model = skills.find((b) => b.ids.includes(hand))
  if (!model) throw RangeError('Unknown move')
  const { impact, length, defense = false } = moves[hand]
  const m = generate(model, { hand: hand === model.ids[0] ? 1 : -1, y, z, entry })
  return Object.assign(m, {
    hand,
    impact,
    length,
    defense,
    sample: (f: number) => (f < impact ? (12 * f) / impact : 12 + (20 * (f - impact)) / (length - impact)),
    ticks: (i: number) => (i <= 12 ? (i * impact) / 12 : impact + ((i - 12) * (length - impact)) / 20),
  })
}
export function createTakes(root: Group, w: Decoder): (target: TakeTarget) => Motion {
  const arms = [arm(root, w, 'l'), arm(root, w, 'r')]
  return ({ hand, y, z, entry = 0, seed = 0, spread = 0 }: TakeTarget) => {
    if (Math.abs(hand) === 2) return slip(w, { hand, y, z, seed })
    if (!Number.isFinite(spread) || spread < 0 || spread > 0.04) throw RangeError('Spread must be between 0 and 40 mm')
    if (!spread || hand === 5) return Object.assign(predict(w, { hand, y, z, entry }), { seed, spread })
    const rand = randomSeries(seed)
    const phase = rand() * 2 * Math.PI,
      radius = spread * 0.89 * Math.pow(rand(), 0.64)
    const dx = radius * Math.cos(phase),
      dy = radius * Math.sin(phase)
    const strength = Math.min(1, spread / 0.02)
    const k = sideOf(hand) === 1 ? 0 : 1,
      side = k ? 'r' : 'l'
    const index = Math.floor(rand() * timing[k].length)
    const rhythm =
      Math.abs(hand) === 1
        ? timing[k][index]
        : Array.from(
            { length: 33 },
            (_, i) => 0.4 * Math.sin(index * 3.7) * Math.sin(Math.PI * (i < 12 ? i / 12 : (i - 12) / 20)),
          )
    const pitch = (rand() - 0.5) * 5.2 * strength
    const yaw = (rand() - 0.5) * 3.6 * strength
    const roll = (rand() - 0.5) * 10 * strength
    const flex = (rand() - 0.5) * 4.4 * strength
    const m = predict(w, { hand, y: Math.max(1.31, Math.min(1.55, y + dy)), z, entry })
    Object.assign(m, { y, seed, spread, variation: { dx, dy, index, pitch, yaw, roll, flex } })
    const {
      points: [a, b, c, d],
      parents,
    } = arms[k](m.frames[12])
    const axis = c.clone().sub(b).normalize()
    const across = new V().crossVectors(new V(0, 1, 0), axis).normalize()
    const up = new V().crossVectors(axis, across)
    const tilt = new Q()
      .setFromAxisAngle(up, yaw * rad)
      .multiply(new Q().setFromAxisAngle(across, pitch * rad))
      .multiply(new Q().setFromAxisAngle(axis, roll * rad))
    const rotated = d.clone().sub(c).applyQuaternion(tilt).add(c)
    const normal = new V().crossVectors(b.clone().sub(a), axis).normalize()
    const bend = new Q().setFromAxisAngle(normal, flex * rad)
    const forearm = localChange(parents[1], bend)
    const shaft = rotated.sub(b).applyQuaternion(bend).add(b).sub(a)
    const [center, height] = targetFor(hand, y, z)
    const v = new V(center + dx - a.x, height + dy - a.y, 0)
    v.z = Math.sqrt(shaft.lengthSq() - v.lengthSq())
    const aim = new Q().setFromUnitVectors(shaft.normalize(), v.normalize())
    const shoulder = localChange(parents[0], aim),
      wrist = localChange(parents[2], tilt)
    const upper = w.bones.indexOf('upperarm_' + side),
      palm = w.bones.indexOf('hand_' + side),
      lower = w.bones.indexOf('lowerarm_' + side)
    m.frames = m.frames.map((_, i) => {
      const weight = ease(i <= 12 ? i / 12 : (32 - i) / 20)
      const frame = sample(m.frames, i + strength * rhythm[i])
      frame.q[upper].premultiply(new Q().slerp(shoulder, weight))
      frame.q[lower].premultiply(new Q().slerp(forearm, weight))
      frame.q[palm].premultiply(new Q().slerp(wrist, weight))
      return frame
    })
    return m
  }
}
