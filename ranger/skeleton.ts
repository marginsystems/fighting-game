// @ts-nocheck
import { skeleton as stock } from '../src/fighter/sable/skeleton.ts'

const ratio = 1.05 / stock.size
export const skeleton = {
  ...stock,
  size: 1,
  sole: 0,
  ankle: (stock.ankle - stock.sole) * ratio + 0.005,
  bones: stock.bones.map((b) => ({ ...b, at: b.at.map((x) => x * ratio) })),
}
skeleton.bones[0].at[1] = (stock.bones[0].at[1] - stock.sole) * ratio + 0.026
