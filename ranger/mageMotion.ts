import type { Bone, Object3D } from 'three'
import { createBoneDynamics } from './dynamics/bone-dynamics.ts'
import profile from './dynamics/hero-mage.json' with { type: 'json' }

const outfit = {
  chains: profile.chains.map((chain) => {
    const first = chain.bones[0]
    if (first.includes('hair_front'))
      return { ...chain, stiffness: 205, tipStiffness: 97, damping: 13, maxAngleDegrees: 13 }
    if (first.includes('hair_strand'))
      return { ...chain, stiffness: 178, tipStiffness: 49, damping: 12, maxAngleDegrees: 19 }
    if (first.includes('breast'))
      return { ...chain, stiffness: 287, tipStiffness: 244, damping: 21, maxAngleDegrees: 9 }
    return { ...chain, stiffness: 241, tipStiffness: 231, damping: 19, maxAngleDegrees: 8 }
  }),
  colliders: [
    ...profile.colliders,
    { from: 'DEF-spine.006', to: 'DEF-hairroot', radius: 0.064 },
    ...['L', 'R'].map((s) => ({ from: 'DEF-shoulder.' + s, to: 'DEF-upper_arm.' + s, radius: 0.048 })),
  ],
}

interface MageMotion {
  chains: Bone[][]
  joints: Bone[]
  restore: () => void
  reset: () => void
  update: (seconds: number) => void
}

export function createMageMotion(mageRoot: Object3D): MageMotion {
  const physics = createBoneDynamics(mageRoot, outfit)
  if (!physics) throw new Error('Dawn Mage has no motion chains')
  const chains = physics.active()
  if (chains.length !== outfit.chains.length) throw new Error('Incomplete Dawn Mage dynamics')
  const joints = chains.flat()
  return {
    chains,
    joints,
    restore: physics.restore,
    reset: physics.reset,
    update(seconds: number) {
      if (!Number.isFinite(seconds) || seconds > 0.2) {
        physics.reset()
        seconds = 0
      }
      physics.step(seconds, false, 0)
      mageRoot.updateWorldMatrix(false, true)
    },
  }
}
