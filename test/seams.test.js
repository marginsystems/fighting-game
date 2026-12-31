// The seams in the painted skin: both sides of a seam get one tone, a place where something else is painted stays as it is, and the change fades out
import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { weld } from '../src/fighter/shared/load.js'
import { mendSeams } from '../src/fighter/actor/seams.js'

const SIZE = 128, ROWS = 6
// two flat pieces, left and right, that touch at x = 0. In the picture they lie apart: the left one in the left half, the right one in the right half
function skin() {
  const P = [], U = [], I = []
  for (const side of [-1, 1]) { const first = P.length / 3; for (let y = 0; y <= ROWS; y++) for (let x = 0; x <= ROWS; x++) { P.push(side * x * .01, y * .01, 0); U.push((side < 0 ? .1 : .6) + x / ROWS * .3, .1 + y / ROWS * .8) } for (let y = 0; y < ROWS; y++) for (let x = 0; x < ROWS; x++) { const a = first + y * (ROWS + 1) + x; I.push(a, a + 1, a + ROWS + 1, a + 1, a + ROWS + 2, a + ROWS + 1) } }
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geometry.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geometry.setIndex(I)
  return { geometry, twin: weld(geometry.attributes.position.array) }
}
const picture = (left, right) => { const data = new Uint8Array(SIZE * SIZE * 4); for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) data.set([...(x < SIZE / 2 ? left : right), 255], (y * SIZE + x) * 4); return { data, size: SIZE } }
const light = (c) => c.map((v) => (v / 255) ** 2.2), at = (m, side, x, y = 3) => Array.from(m.slice(((side ? (ROWS + 1) ** 2 : 0) + y * (ROWS + 1) + x) * 3).slice(0, 3))

test('both sides of a seam get the same tone, and it fades out', () => {
  const a = [180, 120, 90], b = [165, 108, 80], m = mendSeams(skin(), picture(a, b)), one = at(m, 0, 0).map((f, j) => light(a)[j] * (1 + f)), two = at(m, 1, 0).map((f, j) => light(b)[j] * (1 + f))
  for (let j = 0; j < 3; j++) { assert.ok(Math.abs(one[j] / two[j] - 1) < .005, `${one[j]} and ${two[j]}`); assert.ok(at(m, 0, 0)[j] < -.05 && at(m, 1, 0)[j] > .05) }
  for (const side of [0, 1]) for (let x = 1; x <= ROWS; x++) assert.ok(Math.abs(at(m, side, x)[0]) < Math.abs(at(m, side, x - 1)[0]), 'less with every step away from the seam')
})
test('one tone everywhere: nothing changes', () => { for (const f of mendSeams(skin(), picture([180, 120, 90], [180, 120, 90]))) assert.ok(Math.abs(f) < 1e-6) })
test('a bandage beside the skin is no seam', () => { for (const f of mendSeams(skin(), picture([180, 120, 90], [225, 215, 190]))) assert.equal(f, 0) })
