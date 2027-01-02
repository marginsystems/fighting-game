import type { BufferGeometry } from 'three'
import { simplifierReady } from '../../view/fewer.ts'
import { lessen, type Use } from '../../view/lesser.ts'
import { breath } from '../actor/steps.ts'

interface Worn {
  name: string
  geometry: BufferGeometry
}

const SMALL = /^(eyes|teeth|hair_(brow|lash|loose))/
const STRANDS = /^hair/
const FACE = /^skin_head/
const FIRM = /^(skin|cloth|leather|metal)/

const USES: [RegExp, Use][] = [
  [SMALL, 'small'],
  [STRANDS, 'strands'],
  [FACE, 'face'],
  [FIRM, 'firm'],
]
export const useOf = (name: string): Use | null => USES.find(([names]) => names.test(name))?.[1] ?? null

export async function slight(meshes: readonly Worn[]): Promise<void> {
  await simplifierReady()
  for (const { name, geometry } of meshes) {
    const use = useOf(name)
    if (!use) continue
    await breath()
    lessen(geometry, use)
  }
}
