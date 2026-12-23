// Hit effects and particles. Silent until the real ones land; the calls are the contract.
import * as THREE from 'three'
export function createFx() {
  const no = () => {}
  return { group: new THREE.Group(), update: no, hit: no, block: no, parry: no, dust: no, slam: no, wall: no, burst: no, shots: no, lash: no, limb: no, blood: no, sweat: no, clear: no, dispose: no }
}
