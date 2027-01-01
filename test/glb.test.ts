import test from 'node:test'
import assert from 'node:assert/strict'
import { loadGlb, bodyMeshes, packedNormal } from '../tools/anim/glb.ts'

const joint = { name: 'Root', rotation: [0, 0, 0, 1] }
const view = { buffer: 0, byteOffset: 4, byteLength: 16, byteStride: 8 }
const channel = { type: 'VEC2', count: 2, componentType: 5122, bufferView: 0, byteOffset: 2 }
function model(extra: Record<string, unknown> = {}) {
  const doc = { buffers: [{ byteLength: 20 }], nodes: [joint], bufferViews: [view], accessors: [channel], ...extra }
  const json = Buffer.from(JSON.stringify(doc))
  const n = Math.ceil(json.length / 4) * 4
  const bytes = Buffer.alloc(28 + n + 20)
  bytes.write('glTF')
  bytes.writeUInt32LE(2, 4)
  bytes.writeUInt32LE(bytes.length, 8)
  bytes.writeUInt32LE(n, 12)
  bytes.write('JSON', 16)
  bytes.fill(32, 20, 20 + n)
  json.copy(bytes, 20)
  bytes.writeUInt32LE(20, 20 + n)
  bytes.write('BIN\0', 24 + n)
  const bin = bytes.subarray(28 + n)
  bin.writeInt16LE(-70, 6)
  bin.writeInt16LE(300, 8)
  bin.writeInt16LE(22, 14)
  bin.writeInt16LE(-420, 16)
  return bytes
}

test('GLB reads strided signed vectors and independent scalar data at both offsets', () => {
  const other = { ...channel, type: 'SCALAR', componentType: 5123, byteOffset: 4 }
  const data = loadGlb(model({ accessors: [channel, other] }))
  assert.deepEqual(data.read(0), [-70, 300, 22, -420])
  assert.deepEqual(data.read(1), [300, 65536 - 420])
  assert.deepEqual(data.doc.nodes, [joint])
  assert.throws(() => data.read(2), /Missing accessor/)
})
test('GLB decodes normalized integers per accessor before packing normals and texture coordinates', () => {
  for (const [componentType, min, max] of [
    [5120, -128, 127],
    [5121, 0, 255],
    [5122, -32768, 32767],
    [5123, 0, 65535],
  ]) {
    const raw = { ...channel, componentType, normalized: false }
    const data = loadGlb(model({ accessors: [raw, { ...raw, normalized: true }] }))
    const width = max <= 255 ? 1 : 2
    const values = [min, max, min < 0 ? -31 : 31, 47]
    for (const [i, value] of values.entries()) {
      const offset = 6 + Math.floor(i / 2) * 8 + (i % 2) * width
      if (min < 0) data.bin.writeIntLE(value, offset, width)
      else data.bin.writeUIntLE(value, offset, width)
    }
    assert.deepEqual(data.read(0), values)
    assert.deepEqual(data.read(1), [min < 0 ? -1 : 0, 1, values[2] / max, 47 / max])
  }
})
test('GLB rejects unsupported normalization and non-finite samples', () => {
  for (const bad of [
    { normalized: 1 },
    { normalized: true, componentType: 5125 },
    { normalized: true, componentType: 5126 },
  ])
    assert.throws(() => loadGlb(model({ accessors: [{ ...channel, ...bad }] })), /accessors/)
  const data = loadGlb(model({ accessors: [{ ...channel, componentType: 5126, byteOffset: 0 }] }))
  data.bin.writeFloatLE(NaN, 4)
  assert.throws(() => data.read(0), /Non-finite/)
})
test('GLB keeps every row within its own buffer view and binary chunk', () => {
  const short = loadGlb(model({ bufferViews: [{ ...view, byteLength: 12 }] }))
  assert.throws(() => short.read(0), /outside its view/)
  assert.throws(() => loadGlb(model({ bufferViews: [{ ...view, byteOffset: 8 }] })), /outside its buffer/)
  const over = loadGlb(model({ accessors: [{ ...channel, count: 3 }] }))
  assert.throws(() => over.read(0), /outside its view/)
})
test('GLB rejects invalid strides and unaligned component addresses', () => {
  for (const byteStride of [0, 2, 5, 6, 256])
    assert.throws(() => loadGlb(model({ bufferViews: [{ ...view, byteStride }] })), /buffer views/)
  const odd = loadGlb(model({ accessors: [{ ...channel, byteOffset: 1 }] }))
  assert.throws(() => odd.read(0), /misaligned/)
  const shifted = loadGlb(model({ bufferViews: [{ ...view, byteOffset: 3 }] }))
  assert.throws(() => shifted.read(0), /misaligned/)
  const tight = loadGlb(model({ bufferViews: [{ buffer: 0, byteOffset: 4, byteLength: 16 }] }))
  assert.deepEqual(tight.read(0), [-70, 300, 0, 0])
})
test('GLB excludes trailing chunk padding from views and extracted images', () => {
  const buffers = [{ byteLength: 18 }]
  const data = loadGlb(model({ buffers, bufferViews: [{ ...view, byteLength: 14 }] }))
  assert.equal(data.bin.length, 18)
  assert.deepEqual(data.read(0), [-70, 300, 22, -420])
  assert.throws(() => loadGlb(model({ buffers })), /outside its buffer/)
  for (const invalid of [undefined, [], [{ byteLength: 16 }], [{ byteLength: 21 }], [{ byteLength: 20, uri: 'a' }]])
    assert.throws(() => loadGlb(model({ buffers: invalid })), /buffer length or source/)
})
test('GLB rejects invalid headers and truncated binary payloads', () => {
  const bytes = model()
  assert.throws(() => loadGlb(bytes.subarray(1)), /binary glTF/)
  const bin = 20 + bytes.readUInt32LE(12)
  bytes.writeUInt32LE(21, bin)
  assert.throws(() => loadGlb(bytes), /binary payload/)
})
test('GLB validates joint data, accessor shapes and animation indices before sampling', () => {
  assert.throws(() => loadGlb(model({ nodes: [{ rotation: [0, 0, 1] }] })), /nodes/)
  assert.throws(() => loadGlb(model({ bufferViews: [{ ...view, byteOffset: null }] })), /buffer views/)
  for (const bad of [{ type: 'toString' }, { count: -1 }, { bufferView: 0.5 }]) {
    assert.throws(() => loadGlb(model({ accessors: [{ ...channel, ...bad }] })), /accessors/)
  }
  const animations = [
    { channels: [{ sampler: 0, target: { node: 'Root', path: 'translation' } }], samplers: [{ input: 0, output: 0 }] },
  ]
  assert.throws(() => loadGlb(model({ animations })), /animations/)
})

test('GLB accepts the default and explicit linear modes and rejects unsupported animation interpolation', () => {
  const channels = [{ sampler: 0, target: { node: 0, path: 'translation' } }]
  const read = (interpolation?: unknown) => {
    const samplers = [{ input: 0, output: 0, interpolation }]
    return loadGlb(model({ animations: [{ channels, samplers }] })).doc.animations[0].samplers[0]
  }
  assert.equal(read().interpolation, undefined)
  assert.equal(read('LINEAR').interpolation, 'LINEAR')
  for (const mode of ['STEP', 'CUBICSPLINE', 'unknown', null, 1]) assert.throws(() => read(mode), /animations/)
})

test('body meshes may omit their material but cannot refer past the list', () => {
  const attributes = { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2, JOINTS_0: 3, WEIGHTS_0: 4 }
  const plain = { attributes, indices: 5 }
  const meshes = [{ primitives: [plain, { ...plain, material: 0 }] }]
  assert.deepEqual(bodyMeshes(meshes, 1), meshes)
  assert.throws(() => bodyMeshes([{ primitives: [{ ...plain, mode: 5 }] }], 1), /meshes/)
  for (const channel of ['JOINTS_1', 'WEIGHTS_1']) {
    const extra = { ...plain, attributes: { ...attributes, [channel]: 6 } }
    assert.throws(() => bodyMeshes([{ primitives: [extra] }], 1), /meshes/)
  }
  assert.throws(() => bodyMeshes(meshes, 0), /meshes/)
  for (const material of [-1, 0.5, 1, 9]) {
    assert.throws(() => bodyMeshes([{ primitives: [{ ...plain, material }] }], 1), /meshes/)
  }
})

test('quantized normals saturate at both signed endpoints without reversing', () => {
  const bytes = Int8Array.from([-1.01, -1, -0.75, 0, 0.75, 1, 1.01], packedNormal)
  assert.deepEqual([...bytes], [-127, -127, -95, 0, 95, 127, 127])
  assert.throws(() => packedNormal(NaN), /normal/)
})
