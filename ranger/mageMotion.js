// The Lost Storm f78a9a59c, hero_mage dynamics from data/rigs.json.
// Bind after equipping the outfit and selecting the MageHairCollar morph.
// The native bones, inverse bind matrices, vertex weights and morph targets
// determine the anchors. These offsets are visual and never enter combat.
import {createBoneDynamics} from './dynamics/bone-dynamics.ts'
import profile from './dynamics/hero-mage.json' with {type:'json'}

// Shorter hair, faster changes of direction and a fitted top in the ring.
// Retain the original profile so the adjustments are specific to this outfit.
const outfit = {
  chains: profile.chains.map(chain => {
    const first=chain.bones[0]
    if(first.includes('hair_front'))return {...chain,stiffness:205,tipStiffness:97,damping:13,maxAngleDegrees:13}
    if(first.includes('hair_strand'))return {...chain,stiffness:178,tipStiffness:49,damping:12,maxAngleDegrees:19}
    if(first.includes('breast'))return {...chain,stiffness:287,tipStiffness:244,damping:21,maxAngleDegrees:9}
    return {...chain,stiffness:241,tipStiffness:231,damping:19,maxAngleDegrees:8}
  }),
  colliders: [
    ...profile.colliders,
    {from:'DEF-spine.006',to:'DEF-hairroot',radius:.064},
    ...['L','R'].map(s=>({from:'DEF-shoulder.'+s,to:'DEF-upper_arm.'+s,radius:.048}))
  ]
}

export function createMageMotion(mageRoot) {
  const physics = createBoneDynamics(mageRoot, outfit)
  const chains = physics.active()
  if (chains.length !== outfit.chains.length) throw new Error('Incomplete Dawn Mage dynamics')
  const joints = chains.flat()
  return {
    chains, joints,
    // Restore before any skeletal retargeting so offsets cannot accumulate.
    restore: physics.restore,
    reset: physics.reset,
    // Call after retargeting and translating the character. The original
    // solver handles pose jumps over 1.5 m. Reset on a long pause as well.
    update(seconds) {
      if (!Number.isFinite(seconds) || seconds > .2) {
        physics.reset()
        seconds = 0
      }
      physics.step(seconds, false, 0)
      mageRoot.updateWorldMatrix(false, true)
    },
  }
}
