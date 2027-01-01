import { Quaternion } from 'three'
import { add, clamp, lerp, qmul, rot, type Quat, type Vec3 } from '../../src/math.ts'
import type { SolvedPose } from '../../src/anim/bones.ts'
import type { Glb, Shape } from '../anim/glb.ts'

interface Clip {
  duration: number
  pose: (time: number) => SolvedPose
}
interface Strides {
  clip: (name: string) => Clip
  node: (name: string) => number
}
interface Transform {
  p: Vec3
  q: Quat
  scale: number
}

function scale(v: number[], at = 0): number {
  const x = v[at]
  if (!(x > 0) || x !== v[at + 1] || x !== v[at + 2]) throw new Error('Stride bones require positive uniform scale')
  return x
}

function rotation(v: number[], at = 0): Quaternion {
  const q = new Quaternion().fromArray(v, at)
  if (Math.abs(q.lengthSq() - 1) > 0.001) throw new Error('Invalid stride rotation')
  return q.normalize()
}

export function prepareStrides({ doc, read }: Pick<Glb, 'doc' | 'read'>): Strides {
  const parents = doc.nodes.map(() => -1)
  const rest = doc.nodes.map((joint, i): Transform => {
    if (joint.matrix) throw new Error('Stride joints require separate translation, rotation and scale')
    for (const child of joint.children ?? []) {
      if (parents[child] !== -1) throw new Error('Invalid child or multiple parents for joint ' + child)
      parents[child] = i
    }
    const p = joint.translation
    return {
      p: p ? [p[0], p[1], p[2]] : [0, 0, 0],
      q: joint.rotation ? rotation(joint.rotation).toArray() : [0, 0, 0, 1],
      scale: joint.scale ? scale(joint.scale) : 1,
    }
  })
  const order: number[] = []
  const visiting = new Set<number>(),
    seen = new Set<number>()
  function visit(i: number): void {
    if (seen.has(i)) return
    if (visiting.has(i)) throw new Error('Circular skeleton at joint ' + i)
    visiting.add(i)
    if (parents[i] >= 0) visit(parents[i])
    visiting.delete(i)
    seen.add(i)
    order.push(i)
  }
  doc.nodes.forEach((_, i) => visit(i))
  function node(name: string) {
    const i = doc.nodes.findIndex((n) => n.name === name)
    if (i < 0) throw new Error('No bone ' + name)
    return i
  }
  const cache = new Map<number, number[]>()
  function values(i: number, type: Shape) {
    const a = doc.accessors[i]
    if (!a || a.type !== type || a.componentType !== 5126 || !a.count) throw new Error('Invalid stride accessor ' + i)
    const existing = cache.get(i)
    if (existing) return existing
    const data = read(i)
    cache.set(i, data)
    return data
  }
  function clip(name: string): Clip {
    const motion = doc.animations.find((a) => a.name === name)
    if (!motion?.channels.length) throw new Error('No channels for ' + name)
    let duration = 0
    const keys = new Set<string>()
    const channels = motion.channels.map(({ sampler, target }) => {
      const s = motion.samplers[sampler]
      const { node, path } = target
      if (!s || !rest[node]) throw new Error('Missing animation target or sampler')
      const key = node + '/' + path
      if (keys.has(key)) throw new Error('Duplicate stride channel ' + key)
      keys.add(key)
      if (path !== 'scale' && path !== 'rotation' && path !== 'translation')
        throw new Error('Unsupported pose channel ' + path)
      const times = values(s.input, 'SCALAR')
      if (times.some((t, i) => t < 0 || (i > 0 && t <= times[i - 1]))) throw new Error('Invalid stride times')
      duration = Math.max(duration, times[times.length - 1])
      const data = values(s.output, path === 'rotation' ? 'VEC4' : 'VEC3')
      const width = path === 'rotation' ? 4 : 3
      if (data.length !== times.length * width) throw new Error('Mismatched stride samples')
      const scales = path === 'scale' ? times.map((_, i) => scale(data, i * 3)) : null
      const turns = path === 'rotation' ? times.map((_, i) => rotation(data, i * 4)) : null
      return (local: Transform[], t: number) => {
        let i = 0
        while (i + 1 < times.length && times[i + 1] <= t) i++
        const j = Math.min(i + 1, times.length - 1)
        const u = i === j ? 0 : clamp((t - times[i]) / (times[j] - times[i]))
        const joint = local[node]
        if (scales) joint.scale = lerp(scales[i], scales[j], u)
        else if (turns) joint.q = new Quaternion().slerpQuaternions(turns[i], turns[j], u).toArray()
        else {
          const axis = (d: number) => lerp(data[i * 3 + d], data[j * 3 + d], u)
          joint.p = [axis(0), axis(1), axis(2)]
        }
      }
    })
    function pose(time: number): SolvedPose {
      const local = rest.map((joint) => ({ ...joint }))
      for (const sample of channels) sample(local, time)
      const p: Vec3[] = [],
        q: Quat[] = [],
        sizes: number[] = []
      for (const i of order) {
        const parent = parents[i],
          joint = local[i]
        if (parent < 0) {
          p[i] = joint.p
          q[i] = joint.q
          sizes[i] = joint.scale
        } else {
          p[i] = add(
            p[parent],
            rot(
              q[parent],
              joint.p.map((x) => x * sizes[parent]),
            ),
          )
          q[i] = qmul(q[parent], joint.q)
          sizes[i] = sizes[parent] * joint.scale
        }
      }
      return { p, q }
    }
    return { duration, pose }
  }
  return { node, clip }
}
