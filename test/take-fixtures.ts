import assert from 'node:assert/strict'
import type { Quat, Vec3 } from '../src/math.ts'
import type { Cue, Take } from '../src/anim/mocap/types.ts'
import type { Player } from '../src/anim/mocap/player.ts'
import { Fighter } from '../src/sim/fighter.ts'

export function fixture(values: Partial<Fighter>): Fighter {
  const f = new Fighter(values.kit ?? values.who ?? 'sable', 0)
  return Object.assign(f, values)
}

export function joint(player: Player, name: string): number {
  const index = player.index.get(name)
  assert.ok(index !== undefined, name)
  return index
}

export function lastItem<T>(items: T[]): T {
  assert.ok(items.length)
  return items[items.length - 1]
}

export function cue(item: Cue | Cue[]): Cue {
  assert.ok(!Array.isArray(item), 'Expected one recording')
  return item
}

export type JointSpec = [name: string, parent: number, position: Vec3]
export const one: Quat = [0, 0, 0, 1]
const stand: JointSpec[] = [
  ['Hips', -1, [0, 1, 0]],
  ['Spine', 0, [0, 1.2, 0]],
  ['Head', 1, [0, 1.6, 0]],
  ['LeftFoot', 0, [0, 0.1, 0.1]],
  ['RightFoot', 0, [0, 0.1, -0.1]],
]
export const bones = stand.map(([name, up, p]) => ({ name, up, p, q: one }))
export const take = (n: number): Take => {
  const q = new Float32Array(n * bones.length * 4),
    p = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    p[i * 3 + 1] = 1
    for (let b = 0; b < bones.length; b++) q[(i * bones.length + b) * 4 + 3] = 1
  }
  return { name: 'stand', n, q, p }
}
const LEGS: JointSpec[] = [
  ['Hips', -1, [0, 1, 0]],
  ['Spine', 0, [0, 1.2, 0]],
  ['Head', 1, [0, 1.6, 0]],
]
for (const [s, z] of [
  ['Left', -0.1],
  ['Right', 0.1],
] as const) {
  const n = LEGS.length
  LEGS.push(
    [s + 'UpLeg', 0, [0, 0.95, z]],
    [s + 'Leg', n, [0.02, 0.52, z]],
    [s + 'Foot', n + 1, [0, 0.09, z]],
    [s + 'ToeBase', n + 2, [0.13, 0.02, z]],
  )
}
export const body = LEGS.map(([name, up, p]) => ({ name, up, p, q: one })),
  thigh = body.findIndex((b) => b.name === 'LeftUpLeg')
export const danced = (n: number, high: number, lift: (i: number) => number = () => 0): Take => {
  const q = new Float32Array(n * body.length * 4),
    p = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    p[i * 3 + 1] = high
    for (let b = 0; b < body.length; b++) {
      const a = b === thigh ? lift(i) / 2 : 0
      q[(i * body.length + b) * 4 + 2] = Math.sin(a)
      q[(i * body.length + b) * 4 + 3] = Math.cos(a)
    }
  }
  return { name: 'dance', n, q, p }
}
