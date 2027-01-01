import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { finite, isList, isRecord } from '../src/data.ts'
import { present } from './present.ts'

export const at = (n: string): URL => new URL(`../public/stage/${n}`, import.meta.url)
export const raw = (n: string): ArrayBuffer => new Uint8Array(readFileSync(at(n))).buffer
function vec(value: unknown) {
  assert.ok(isList(value) && value.length === 3 && value.every(finite))
  return value
}
function compression(view: unknown) {
  assert.ok(isRecord(view) && isRecord(view.extensions))
  const v = view.extensions.EXT_meshopt_compression
  assert.ok(isRecord(v))
  const { count, byteStride, byteLength, byteOffset = 0, mode, filter } = v
  assert.ok(finite(count) && finite(byteStride) && finite(byteLength) && finite(byteOffset))
  assert.ok(typeof mode === 'string' && (filter === undefined || typeof filter === 'string'))
  return { count, byteStride, byteLength, byteOffset, mode, filter }
}
interface StageNode {
  name: string
  mesh: number
  scale: number[]
  translation: number[]
}
interface Surface {
  indices: number
  attributes: Record<'POSITION' | 'COLOR_0' | 'NORMAL', number>
}
interface StageModel {
  nodes: StageNode[]
  meshes: { name: string; primitives: Surface[] }[]
  accessors: { count: number; bufferView: number; componentType: number }[]
  bufferViews: unknown[]
}
interface DecodedMesh {
  corners: Uint16Array | Uint32Array
  count: number
  where(this: void, i: number): number[]
  colour(this: void, i: number): number[]
  way(this: void, i: number): number[]
}
export function stageModel(b: Buffer): StageModel {
  const raw: unknown = JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12)))
  assert.ok(isRecord(raw))
  const { nodes, meshes, accessors, bufferViews } = raw
  assert.ok(isList(nodes) && isList(meshes) && isList(accessors) && isList(bufferViews))
  return {
    nodes: nodes.flatMap((node) => {
      assert.ok(isRecord(node))
      if (node.mesh === undefined) return []
      const { name, mesh, scale, translation } = node
      assert.ok(typeof name === 'string' && finite(mesh))
      return [{ name, mesh, scale: vec(scale), translation: vec(translation) }]
    }),
    meshes: meshes.map((m) => {
      assert.ok(isRecord(m) && typeof m.name === 'string' && isList(m.primitives))
      return {
        name: m.name,
        primitives: m.primitives.map((p) => {
          assert.ok(isRecord(p) && isRecord(p.attributes) && finite(p.indices))
          const { POSITION, COLOR_0, NORMAL } = p.attributes
          assert.ok(finite(POSITION) && finite(COLOR_0) && finite(NORMAL))
          return { indices: p.indices, attributes: { POSITION, COLOR_0, NORMAL } }
        }),
      }
    }),
    accessors: accessors.map((a) => {
      assert.ok(isRecord(a))
      const { count, bufferView, componentType } = a
      assert.ok(finite(count) && finite(bufferView) && finite(componentType))
      return { count, bufferView, componentType }
    }),
    bufferViews,
  }
}
export async function meshOf(name: string): Promise<DecodedMesh> {
  const { MeshoptDecoder: D } = await import('three/examples/jsm/libs/meshopt_decoder.module.js')
  await D.ready
  const b = readFileSync(at('stage.glb')),
    n = b.readUInt32LE(12),
    j = stageModel(b),
    node = present(j.nodes.find((o) => o.name === name)),
    mesh = j.meshes[present(node.mesh)].primitives[0]
  const read = <T extends Int8Array | Int16Array | Uint8Array | Uint16Array | Uint32Array>(
    i: number,
    Type: { new (buffer: ArrayBuffer): T; BYTES_PER_ELEMENT: number },
  ): [T, number] => {
    const v = compression(j.bufferViews[j.accessors[i].bufferView]),
      out = new Uint8Array(v.count * v.byteStride)
    D.decodeGltfBuffer(
      out,
      v.count,
      v.byteStride,
      b.subarray(28 + n + (v.byteOffset || 0), 28 + n + (v.byteOffset || 0) + v.byteLength),
      v.mode,
      v.filter,
    )
    return [new Type(out.buffer), v.byteStride / Type.BYTES_PER_ELEMENT]
  }
  const [p, step] = read(mesh.attributes.POSITION, Int16Array),
    [c, wide] = read(mesh.attributes.COLOR_0, Uint8Array),
    [d, turn] = read(mesh.attributes.NORMAL, Int8Array),
    [corners] = read<Uint16Array | Uint32Array>(
      mesh.indices,
      j.accessors[mesh.indices].componentType === 5123 ? Uint16Array : Uint32Array,
    )
  return {
    corners,
    count: j.accessors[mesh.attributes.POSITION].count,
    where: (i: number) => [0, 1, 2].map((k) => (p[i * step + k] / 32767) * node.scale[k] + node.translation[k]),
    colour: (i: number) => [0, 1, 2, 3].map((k) => c[i * wide + k] / 255),
    way: (i: number) => [0, 1, 2].map((k) => d[i * turn + k] / 127),
  }
}
