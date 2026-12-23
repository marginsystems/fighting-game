// A stand-in body, so that everything else can be built and tested before the real fighters arrive.
import * as THREE from 'three'
import { rot, add, len, qlimb } from '../math.js'

const SHAPE = {   // bone: [length source, radius at the top, radius at the end]
  root: [.10, .150, .140], waist: [.13, .130, .145], chest: [.30, .165, .150], neck: [.11, .062, .058], head: [.20, .092, .080],
  arm: ['fore', .062, .048], fore: ['hand', .050, .034], hand: [.09, .040, .032], thigh: ['shin', .088, .060], shin: ['foot', .060, .038], foot: ['toe', .044, .036], toe: [.06, .034, .026],
}
export function createDummy(who, skeleton, { colour = 0x8d8a86, cloth = 0x23252a, bulk = 1 } = {}) {
  const group = new THREE.Group(), skin = new THREE.MeshStandardMaterial({ color: colour, roughness: .55 }), dark = new THREE.MeshStandardMaterial({ color: cloth, roughness: .8 }), parts = []
  skeleton.bones.forEach((b, i) => {
    const stem = b.name.replace(/[RL]$/, ''), up = ['root', 'waist', 'chest', 'neck', 'head'].includes(stem), finger = /\d/.test(stem), s = SHAPE[stem] || (finger ? [.03, .011, .009] : null); if (!s) return
    const kid = typeof s[0] === 'string' ? skeleton.bones.find((c) => c.up === i && c.name.startsWith(s[0])) : null, l = kid ? len(kid.at) : s[0] * (finger ? 1 : bulk), k = finger ? 1 : bulk
    const g = new THREE.CapsuleGeometry(1, 1, 6, 14), p = g.attributes.position
    for (let j = 0; j < p.count; j++) { const y = p.getY(j), t = Math.min(1, Math.max(0, .5 - y)), r = (s[1] + (s[2] - s[1]) * t) * k, cap = y > .5 ? y - .5 : y < -.5 ? y + .5 : 0; p.setXYZ(j, p.getX(j) * r * (up && stem !== 'neck' && stem !== 'head' ? .78 : 1), (up ? l * (1 - t) : -l * t) + cap * r, p.getZ(j) * r * (stem === 'chest' ? 1.12 : 1)) }
    g.computeVertexNormals(); if (kid && stem === 'foot') { const q = qlimb(kid.at, [0, 0, 1]); g.applyQuaternion(new THREE.Quaternion(...q)) }
    const m = new THREE.Mesh(g, /^(root|waist|thigh|shin|foot|toe)/.test(stem) ? dark : skin); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; group.add(m); parts.push([m, i])
  })
  return {
    who, group, skeleton,
    setPose(rig, facing) { this.rig = rig; group.scale.x = facing; for (const [m, i] of parts) { m.position.set(...rig.p[i]); m.quaternion.set(...rig.q[i]) } },
    where(bone, off = [0, 0, 0]) { const i = skeleton.index.get(bone), v = add(this.rig.p[i], rot(this.rig.q[i], off)); return [v[0] * group.scale.x, v[1], v[2]] },
    hurt() {}, face() {}, update() {}, reset() {}, dispose() { group.removeFromParent(); for (const [m] of parts) m.geometry.dispose(); skin.dispose(); dark.dispose() },
  }
}
