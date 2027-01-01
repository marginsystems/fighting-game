import type { TypedArray, TypedArrayConstructor } from 'three'

const kinds: TypedArrayConstructor[] = [
  Float32Array,
  Uint16Array,
  Uint8Array,
  Uint32Array,
  Int8Array,
  Int16Array,
  Int32Array,
  Uint8ClampedArray,
  Float64Array,
]

export function arrayLike(old: TypedArray, length: number): TypedArray {
  for (const ArrayType of kinds) if (old instanceof ArrayType) return new ArrayType(length)
  throw new TypeError('Unsupported vertex buffer')
}
