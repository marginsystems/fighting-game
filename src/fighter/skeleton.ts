import type { Vec3 } from '../math.ts'
import type { Bone, Human } from '../anim/bones.ts'
import { FINGERS } from '../anim/bones.ts'

interface Proportions {
  size: number
  sole: number
  root: number
  ankle: number
  waist: Vec3
  spine: Vec3
  chest: Vec3
  neck: Vec3
  head: Vec3
  collar: Vec3
  shoulder: Vec3
  arm: number
  fore: number
  hip: Vec3
  thigh: number
  shin: number
  toe: Vec3
  hand: Record<(typeof FINGERS)[number], [Vec3, Vec3, Vec3]>
}

export function human(d: Proportions): Human {
  const b = (name: string, parent: string | null, at: Vec3): Bone => ({ name, parent, at, up: -1 }),
    out = [
      b('root', null, [0, d.root + d.sole, 0]),
      b('waist', 'root', d.waist),
      b('spine', 'waist', d.spine),
      b('chest', 'spine', d.chest),
      b('neck', 'chest', d.neck),
      b('head', 'neck', d.head),
      b('collarR', 'chest', d.collar),
      b('armR', 'collarR', d.shoulder),
      b('foreR', 'armR', [0, -d.arm, 0]),
      b('handR', 'foreR', [0, -d.fore, 0]),
      ...FINGERS.flatMap((f) => d.hand[f].map((at, i) => b(`${f}${i + 1}R`, i ? `${f}${i}R` : 'handR', at))),
      b('thighR', 'root', d.hip),
      b('shinR', 'thighR', [0, -d.thigh, 0]),
      b('footR', 'shinR', [0, -d.shin, 0]),
      b('toeR', 'footR', d.toe),
    ]
  const flip = (s: string) => (s.endsWith('R') ? s.slice(0, -1) + 'L' : s)
  for (const r of out.filter((x) => x.name.endsWith('R')))
    out.push(b(flip(r.name), r.parent && flip(r.parent), [r.at[0], r.at[1], -r.at[2]]))
  const index = new Map(out.map((x, i) => [x.name, i]))
  for (const bone of out) {
    if (bone.parent === null) continue
    const parent = index.get(bone.parent)
    if (parent === undefined) throw new Error(`Missing parent ${bone.parent} for ${bone.name}`)
    bone.up = parent
  }
  return { bones: out, index, size: d.size, ankle: d.ankle + d.sole, sole: d.sole }
}
