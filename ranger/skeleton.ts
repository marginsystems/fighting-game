import type { Human } from '../src/anim/bones.ts'
import { skeleton as stock } from '../src/fighter/sable/skeleton.ts'

const ratio = 1.05 / stock.size
export const skeleton: Human = {
  ...stock,
  size: 1,
  sole: 0,
  ankle: (stock.ankle - stock.sole) * ratio + 0.005,
  bones: stock.bones.map(({ at: [x, y, z], ...b }) => ({ ...b, at: [x * ratio, y * ratio, z * ratio] })),
}
skeleton.bones[0].at[1] = (stock.bones[0].at[1] - stock.sole) * ratio + 0.026
