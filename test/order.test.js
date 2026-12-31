// The hall is drawn from near to far (src/stage/order.js): the same triangles, the same corners, only their turn changes.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { zones, turn, frontFirst, sorted, FLOOR } from '../src/stage/order.js'

// one wall of size x size metres for each depth, all in one mesh, far ones first as the file has them
const walls = (depths, size = 6) => { const p = [], ix = []; depths.forEach((z, i) => { p.push(-size, 0, z, size, 0, z, size, size, z, -size, size, z); ix.push(...[0, 1, 2, 0, 2, 3].map((k) => k + i * 4)) }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(ix), 1)); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial()); new THREE.Group().add(m); return m }
const drawn = (m) => { const { start, count } = m.geometry.drawRange, ix = m.geometry.index.array; return Array.from(ix.subarray(start, Math.min(ix.length, start + count))) }, depth = (m) => drawn(m).filter((_, i) => i % 3 === 0).map((i) => m.geometry.attributes.position.getZ(i)), threes = (l) => { const o = []; for (let i = 0; i < l.length; i += 3) o.push(l.slice(i, i + 3).join()); return o.sort() }

test('triangles with the same key keep their order, and none turns round', () => {
  const { ix, keys } = sorted(new Uint16Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]), new Uint16Array([5, 1, 5, 0]), 8); assert.deepEqual([...ix], [9, 10, 11, 3, 4, 5, 0, 1, 2, 6, 7, 8]); assert.deepEqual([...keys], [0, 1, 5, 5]); assert.ok(ix instanceof Uint16Array)
})

test('a mesh that stands in several zones comes in pieces, the nearest first, nothing is lost or drawn twice, and inside of a zone everything keeps its turn', () => {
  const m = walls([-15, -7, -2, 0, -10, -7.2]), all = threes([...m.geometry.index.array]), group = m.parent, corners = m.geometry.attributes.position; m.layers.set(3); const list = [m, ...zones(m)]
  assert.equal(list.length, 4); assert.deepEqual(list.map((o) => [...new Set(depth(o))].map((z) => +z.toFixed(1))), [[-2, 0], [-7, -7.2], [-10], [-15]])
  assert.deepEqual(threes(list.flatMap(drawn)), all); for (const o of list) { assert.equal(o.parent, group); assert.equal(o.geometry.attributes.position, corners); assert.equal(o.geometry.index, m.geometry.index); assert.equal(o.material, m.material); assert.equal(o.layers.mask, 8) }
  const turns = list.map((o) => o.renderOrder); assert.deepEqual([...turns].sort((a, b) => a - b), turns); assert.ok(turns[0] < FLOOR && turns[1] > FLOOR); assert.ok(turns[0] > -1 && turns[3] < 1)          // what lies on the floor before it, the rest after it, all of it after the fighters and before the sky
})

test('what lies under the floor of the ring comes after it', () => { const m = walls([0, 1]), p = m.geometry.attributes.position; for (const i of [4, 5, 6, 7]) { p.setY(i, -.3); p.setZ(i, i < 6 ? 1 : -3) } assert.deepEqual([m, ...zones(m)].map((o) => [depth(o)[0], o.renderOrder > FLOOR]), [[0, false], [1, true]]) })

test('what hardly covers anything gets no draw of its own', () => {
  const small = walls([-15, 0], 1), p = small.geometry.attributes.position; for (const i of [4, 5, 6, 7]) p.setX(i, p.getX(i) * .05); const was = [...small.geometry.index.array]; assert.deepEqual(zones(small), []); assert.deepEqual([...small.geometry.index.array], was); assert.ok(small.renderOrder > FLOOR)
})

test('whole numbers of a file and a turned mesh are read where they stand in the hall', () => {
  const m = walls([-7, 0]), p = m.geometry.attributes.position, flat = new Int16Array(p.count * 4); for (let i = 0; i < p.count; i++) for (let k = 0; k < 3; k++) flat[i * 4 + k] = Math.round(p.getComponent(i, k) / 8 * 32767)
  m.geometry.setAttribute('position', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(flat, 4), 3, 0, true)); m.scale.setScalar(8); m.rotation.y = Math.PI; m.position.z = -7; const z = m.geometry.attributes.position, list = [m, ...zones(m)]; assert.deepEqual(list.map((o) => Math.round(z.getZ(drawn(o)[0]) * 8)), [-7, 0])          // turned round, what lay behind is in front now: 0 before -7
})

test('a moving part gets the turn of the zone where it stands, and its triangles stay as they are: the chain of the furnace shows only the first links', () => {
  const near = walls([-1]), far = walls([-9, -8]), was = [...far.geometry.index.array]; turn(near); turn(far); assert.deepEqual([...far.geometry.index.array], was); assert.ok(near.renderOrder < far.renderOrder); turn(far, 3); assert.equal(far.renderOrder, near.renderOrder)
})

test('the chest of a worker is drawn before his back', () => { const m = walls([-.2, .1, -.05, .3]); frontFirst(m.geometry); assert.deepEqual([...new Set(depth(m))].map((z) => +z.toFixed(2)), [.3, .1, -.05, -.2]) })
