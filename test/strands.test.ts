import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { indices, weld } from '../src/fighter/shared/load.ts'
import { growStrands } from '../src/fighter/actor/strands.ts'

type Field = THREE.BufferAttribute | THREE.InterleavedBufferAttribute

function hair(long: number) {
  const P: number[] = [],
    N: number[] = [],
    U: number[] = [],
    I: number[] = [],
    rows = 12
  for (let y = 0; y <= rows; y++)
    for (const x of [0, 1]) {
      P.push(x * 0.04, 1.6 - (y / rows) * long, 0)
      N.push(0, 0, 1)
      U.push(0.2 + x * 0.1, 0.2 + (y / rows) * long * 2.5)
    }
  for (let y = 0; y < rows; y++) {
    const a = y * 2
    I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
  }
  const g = new THREE.BufferGeometry()
  for (const [name, list, w] of [
    ['position', P, 3],
    ['normal', N, 3],
    ['uv', U, 2],
  ] as const)
    g.setAttribute(name, new THREE.Float32BufferAttribute(list, w))
  for (const [name, w] of [
    ['skinIndex', 4],
    ['skinWeight', 4],
  ] as const)
    g.setAttribute(
      name,
      new THREE.BufferAttribute(new (name === 'skinIndex' ? Uint16Array : Float32Array)((P.length / 3) * w), w),
    )
  g.setIndex(I)
  return { geometry: g, twin: weld(g.attributes.position.array) }
}
const down = () => {
  const size = 64,
    data = new Uint8Array(size * size * 4)
  for (let i = 0; i < data.length; i += 4) data.set([0, 128, 128, 128], i)
  return { size, data }
}

test('no lock of hair ends without a way on the picture', () => {
  for (const long of [0.012, 0.05, 0.12]) {
    const part = hair(long),
      shell = indices(part.geometry).length,
      count = growStrands(part, down(), [0, 1.6, 0], { locks: 1, thin: 0, fly: 0 })
    assert.ok(count.locks > 5, long + ' m: ' + count.locks + ' locks')
    const { position: P, uv: U } = part.geometry.attributes,
      I = indices(part.geometry),
      at = (A: Field, i: number) => Array.from({ length: A.itemSize }, (_, c) => A.array[i * A.itemSize + c]),
      away = (A: Field, i: number, j: number) => Math.hypot(...at(A, i).map((x, c) => x - at(A, j)[c]))
    let flat = 0
    for (let t = shell; t < I.length; t += 3) {
      const [a, b, c] = [I[t], I[t + 1], I[t + 2]],
        sides = [
          [a, b],
          [b, c],
          [c, a],
        ]
      for (const i of [a, b, c]) for (const v of [...at(U, i), ...at(P, i)]) assert.ok(Number.isFinite(v))
      if (sides.every(([p, q]) => away(P, p, q) > 1e-6) && sides.every(([p, q]) => away(U, p, q) < 1e-7)) flat++
    }
    assert.equal(flat, 0, long + ' m: pieces without a way')
  }
})

test('lock spacing must advance the brush', () => {
  for (const locks of [0, -1]) assert.throws(() => growStrands(hair(0.05), down(), [0, 1.6, 0], { locks }), RangeError)
})
