// What stands in front is drawn first, so the card never works out a point that something else covers afterwards. The picture is the same: solid things hide each other whatever comes first.
//   early(group)          a body goes before the hall behind it, and its two-sided parts are marked for the second step
//   frontsFirst(renderer) cloth shows both of its sides, and its triangles lie in the file in any order: up to half of the work went into the inside of sleeves and trousers that the outside covered a moment later.
//                         The same mesh in two goes, first the sides that look here, then the others: they show only where one really sees into it. It is the same program and the same target
import * as THREE from 'three'

export function early(group) {
  group.traverse((o) => { if (!o.isMesh || o.material.transparent) return; if (o.renderOrder === 0) o.renderOrder = -1; if (o.material.side === THREE.DoubleSide) o.material.userData.fronts = true })
}

export function frontsFirst(renderer) {
  const { state } = renderer, draw = renderer.renderBufferDirect, set = state.setMaterial; let face = THREE.CullFaceNone
  state.setMaterial = (material, turned) => { set(material, turned); if (face === THREE.CullFaceNone) return; state.setCullFace(face); if (face === THREE.CullFaceFront) state.buffers.depth.setFunc(THREE.LessDepth) }          // where outside and inside meet at an outline they lie at the same depth: the outside keeps the dot
  renderer.renderBufferDirect = (camera, scene, geometry, material, object, group) => {
    if (!material.userData.fronts || material.side !== THREE.DoubleSide || material.transparent) return draw(camera, scene, geometry, material, object, group)
    try { for (face of [THREE.CullFaceBack, THREE.CullFaceFront]) draw(camera, scene, geometry, material, object, group) } finally { face = THREE.CullFaceNone; state.setCullFace(THREE.CullFaceBack) }          // three.js expects this side everywhere else and never says it again
  }
}
