// @ts-nocheck
import * as THREE from 'three'

const TURNS = { leather: 0, metal: 0, hair: 0, cloth: 1 },
  SORTED = ['skin', 'cloth', 'leather'],
  STEP = 0.01,
  touch = () => !!globalThis.matchMedia?.('(pointer: coarse)').matches
export function early(group, sort = !touch()) {
  group.traverse((o) => {
    if (!o.isMesh || o.material.transparent) return
    if (o.renderOrder === 0) {
      const kind = o.name.split('_')[0]
      o.renderOrder = -1 + (TURNS[kind] ?? 2) * STEP
      if (sort && SORTED.includes(kind)) nearFirst(o.geometry)
    }
    if (sort && o.material.side === THREE.DoubleSide) o.material.userData.fronts = true
  })
}

const BANDS = 64
export function nearFirst(g) {
  const old = g.index?.array,
    p = g.attributes.position
  if (!old || g.groups.length || p.isInterleavedBufferAttribute || p.itemSize !== 3) return
  const z = p.array,
    n = old.length / 3,
    key = new Uint8Array(n),
    at = new Uint32Array(BANDS + 1),
    out = new old.constructor(old.length)
  for (let i = 0, o = 0; i < n; i++, o += 3)
    at[
      (key[i] = Math.floor(
        Math.min(
          BANDS - 1,
          Math.max(0, BANDS / 2 - (z[old[o] * 3 + 2] + z[old[o + 1] * 3 + 2] + z[old[o + 2] * 3 + 2]) / 0.09),
        ),
      )) + 1
    ]++
  for (let i = 1; i <= BANDS; i++) at[i] += at[i - 1]
  for (let i = 0, o = 0; i < n; i++, o += 3) {
    const q = at[key[i]]++ * 3
    out[q] = old[o]
    out[q + 1] = old[o + 1]
    out[q + 2] = old[o + 2]
  }
  g.setIndex(new THREE.BufferAttribute(out, 1))
}

export function frontsFirst(renderer) {
  const draw = renderer.renderBufferDirect
  let face = THREE.CullFaceNone,
    state = null
  const meet = () => {
    if (state === renderer.state) return
    const own = (state = renderer.state),
      set = own.setMaterial
    own.setMaterial = (material, turned) => {
      set(material, turned)
      if (face === THREE.CullFaceNone) return
      own.setCullFace(face)
      if (face === THREE.CullFaceFront) own.buffers.depth.setFunc(THREE.LessDepth)
    }
  }
  meet()
  renderer.renderBufferDirect = (camera, scene, geometry, material, object, group) => {
    if (!material.userData.fronts || material.side !== THREE.DoubleSide || material.transparent)
      return draw(camera, scene, geometry, material, object, group)
    meet()
    try {
      for (face of [THREE.CullFaceBack, THREE.CullFaceFront]) draw(camera, scene, geometry, material, object, group)
    } finally {
      face = THREE.CullFaceNone
      state.setCullFace(THREE.CullFaceBack)
    }
  }
}
