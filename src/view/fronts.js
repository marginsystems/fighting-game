// What stands in front is drawn first, so the card never works out a point that something else covers afterwards. The picture is the same: solid things hide each other whatever comes first.
//   early(group)          a body goes before the hall behind it: boots, belts and guards first, then cloth, then the skin that lies under them. Of each part the side at the camera comes before the far side:
//                         a resting body looks along +x and stands sideways in the fight, its right (+z) at the camera. The one who looks left is its mirror image, so one order serves both. The two-sided parts are marked for the second step
//   frontsFirst(renderer) cloth shows both of its sides, and its triangles lie in the file in any order: up to half of the work went into the inside of sleeves and trousers that the outside covered a moment later.
//                         The same mesh in two goes, first the sides that look here, then the others: they show only where one really sees into it. It is the same program and the same target
import * as THREE from 'three'

const TURNS = { leather: 0, metal: 0, hair: 0, cloth: 1 }, SORTED = ['skin', 'cloth', 'leather'], STEP = .01, touch = () => !!globalThis.matchMedia?.('(pointer: coarse)').matches          // skin and everything else: 2
export function early(group, sort = !touch()) {
  group.traverse((o) => {
    if (!o.isMesh || o.material.transparent) return; if (o.renderOrder === 0) { const kind = o.name.split('_')[0]; o.renderOrder = -1 + (TURNS[kind] ?? 2) * STEP; if (sort && SORTED.includes(kind)) nearFirst(o.geometry) }          // metal covers so few dots that it keeps its list, and hair its turn and its list. Nameless are the copies for shadows and movement, which share the shape of their part
    if (o.material.side === THREE.DoubleSide) o.material.userData.fronts = true
  })
}

// The triangles of a resting body by how far they lie to its right (z), in steps of 3 cm: arm and leg at the camera, trunk, arm and leg behind it. A new list: wounds and cuts go on with the old one, whose order they know. Phones keep the old list alone, for its memory
const BANDS = 64
export function nearFirst(g) {
  const old = g.index?.array, p = g.attributes.position; if (!old || g.groups.length || p.isInterleavedBufferAttribute || p.itemSize !== 3) return; const z = p.array, n = old.length / 3, key = new Uint8Array(n), at = new Uint32Array(BANDS + 1), out = new old.constructor(old.length)
  for (let i = 0, o = 0; i < n; i++, o += 3) at[(key[i] = Math.floor(Math.min(BANDS - 1, Math.max(0, BANDS / 2 - (z[old[o] * 3 + 2] + z[old[o + 1] * 3 + 2] + z[old[o + 2] * 3 + 2]) / .09)))) + 1]++
  for (let i = 1; i <= BANDS; i++) at[i] += at[i - 1]
  for (let i = 0, o = 0; i < n; i++, o += 3) { const q = at[key[i]]++ * 3; out[q] = old[o]; out[q + 1] = old[o + 1]; out[q + 2] = old[o + 2] }
  g.setIndex(new THREE.BufferAttribute(out, 1))
}

export function frontsFirst(renderer) {
  const draw = renderer.renderBufferDirect; let face = THREE.CullFaceNone, state = null
  // three.js starts with a new state when the browser has taken the card away and given it back
  const meet = () => { if (state === renderer.state) return; const own = state = renderer.state, set = own.setMaterial; own.setMaterial = (material, turned) => { set(material, turned); if (face === THREE.CullFaceNone) return; own.setCullFace(face); if (face === THREE.CullFaceFront) own.buffers.depth.setFunc(THREE.LessDepth) } }          // where outside and inside meet at an outline they lie at the same depth: the outside keeps the dot
  meet()
  renderer.renderBufferDirect = (camera, scene, geometry, material, object, group) => {
    if (!material.userData.fronts || material.side !== THREE.DoubleSide || material.transparent) return draw(camera, scene, geometry, material, object, group)
    meet(); try { for (face of [THREE.CullFaceBack, THREE.CullFaceFront]) draw(camera, scene, geometry, material, object, group) } finally { face = THREE.CullFaceNone; state.setCullFace(THREE.CullFaceBack) }          // three.js expects this side everywhere else and never says it again
  }
}
