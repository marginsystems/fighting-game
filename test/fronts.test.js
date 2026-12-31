// The order in which solid things are drawn (src/view/fronts.js): two-sided parts of a body in two goes, and the card is left as three.js expects it.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { early, frontsFirst } from '../src/view/fronts.js'

// a renderer that only writes down which side it left out while it drew. Like three.js it says for every material whether a side is left out at all, but never which one
function renderer() {
  const log = [], r = { log, cull: true, face: THREE.CullFaceBack, state: { buffers: { depth: { setFunc: (f) => { r.near = f } } }, setMaterial: (m) => { r.cull = m.side !== THREE.DoubleSide; r.near = m.depthFunc }, setCullFace: (f) => { r.cull = true; r.face = f } } }
  r.renderBufferDirect = (cam, scene, g, m, o) => { r.state.setMaterial(m, false); log.push([o.name, r.cull ? r.face : THREE.CullFaceNone, ...(r.near === THREE.LessDepth ? ['only nearer'] : [])]); if (o.broken) throw new Error('broken') }; return r
}
const mesh = (name, o = {}) => Object.assign(new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial(o)), { name })
const body = () => { const g = new THREE.Group(), parts = [mesh('skin'), mesh('cloth', { side: THREE.DoubleSide }), mesh('strands', { side: THREE.DoubleSide, transparent: true }), mesh('hair', { side: THREE.DoubleSide })]; parts[3].renderOrder = 2; g.add(...parts); early(g); return parts }

test('a body is drawn before the hall, but what shines through and what has a place of its own keeps it', () => {
  assert.deepEqual(body().map((m) => m.renderOrder), [-1, -1, 0, 2]); const again = new THREE.Group(), one = mesh('skin'); again.add(one); early(again); early(again); assert.equal(one.renderOrder, -1)
})

test('two-sided parts: first what looks here, then the rest. Everything else once, and the side three.js expects comes back', () => {
  const r = renderer(), hall = mesh('window', { side: THREE.DoubleSide }), draw = (m) => r.renderBufferDirect(null, null, m.geometry, m.material, m, null); frontsFirst(r)
  const [skin, cloth, strands, hair] = body(); for (const m of [skin, cloth, strands, hair, hall, skin]) draw(m)
  const { CullFaceBack: back, CullFaceFront: front, CullFaceNone: none } = THREE; assert.deepEqual(r.log, [['skin', back], ['cloth', back], ['cloth', front, 'only nearer'], ['strands', none], ['hair', back], ['hair', front, 'only nearer'], ['window', none], ['skin', back]])
  cloth.broken = true; assert.throws(() => draw(cloth)); cloth.broken = false; r.log.length = 0; draw(skin); draw(hall); assert.deepEqual(r.log, [['skin', back], ['window', none]])
})
