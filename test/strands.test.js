// The loose locks of a recorded fighter: every piece that has a size on the body has a way on the picture too. Without it the drawing program divides zero by zero there, and glaring dots appear at the ends of the hair
import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { weld } from '../src/fighter/shared/load.js'
import { growStrands } from '../src/fighter/actor/strands.js'

// a strip of hair that hangs down, 4 cm wide and so many metres long. The strands run along it
function hair(long) {
  const P = [], N = [], U = [], I = [], rows = 12
  for (let y = 0; y <= rows; y++) for (const x of [0, 1]) { P.push(x * .04, 1.6 - y / rows * long, 0); N.push(0, 0, 1); U.push(.2 + x * .1, .2 + y / rows * long * 2.5) }
  for (let y = 0; y < rows; y++) { const a = y * 2; I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3) }
  const g = new THREE.BufferGeometry(); for (const [name, list, w] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2]]) g.setAttribute(name, new THREE.Float32BufferAttribute(list, w))
  for (const [name, w] of [['skinIndex', 4], ['skinWeight', 4]]) g.setAttribute(name, new THREE.BufferAttribute(new (name === 'skinIndex' ? Uint16Array : Float32Array)(P.length / 3 * w), w)); g.setIndex(I); return { geometry: g, twin: weld(g.attributes.position.array) }
}
// the way of the strands, straight down the picture, as cos and sin of twice the angle
const down = () => { const size = 64, data = new Uint8Array(size * size * 4); for (let i = 0; i < data.length; i += 4) data.set([0, 128, 128, 128], i); return { size, data } }

test('no lock of hair ends without a way on the picture', () => {
  for (const long of [.012, .05, .12]) {
    const part = hair(long), shell = part.geometry.index.count, count = growStrands(part, down(), [0, 1.6, 0], { locks: 1, thin: 0, fly: 0 }); assert.ok(count.locks > 5, long + ' m: ' + count.locks + ' locks')
    const { position: P, uv: U } = part.geometry.attributes, I = part.geometry.index.array, at = (A, i) => Array.from({ length: A.itemSize }, (_, c) => A.array[i * A.itemSize + c]), away = (A, i, j) => Math.hypot(...at(A, i).map((x, c) => x - at(A, j)[c])); let flat = 0
    for (let t = shell; t < I.length; t += 3) { const [a, b, c] = [I[t], I[t + 1], I[t + 2]], sides = [[a, b], [b, c], [c, a]]; for (const i of [a, b, c]) for (const v of [...at(U, i), ...at(P, i)]) assert.ok(Number.isFinite(v)); if (sides.every(([p, q]) => away(P, p, q) > 1e-6) && sides.every(([p, q]) => away(U, p, q) < 1e-7)) flat++ }
    assert.equal(flat, 0, long + ' m: pieces without a way')
  }
})
