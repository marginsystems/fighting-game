import { BufferAttribute, type Mesh } from 'three'
import * as THREE from 'three'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { finite, isList, isRecord } from '../data.ts'
import { isInstancedMesh } from '../geometry.ts'
import { MIRROR_ONLY, NO_MIRROR } from '../view/layers.ts'

export interface ShortList {
  corners: number
  from: Uint32Array
  charts: Float32Array
  near: BufferAttribute
  far: BufferAttribute
}
type Entry = [
  corners: number,
  extra: number,
  wide: number,
  near: number,
  nearBytes: number,
  far: number,
  farBytes: number,
]

const PAIR = 2
const CHARTS = ['uv', '_edge', 'uv1']
const isEntry = (v: unknown): v is Entry => isList(v) && v.length === 7 && v.every(finite)

export async function readLists(file: ArrayBuffer): Promise<Map<string, ShortList>> {
  await MeshoptDecoder.ready
  const long = new DataView(file).getUint32(0, true)
  const head: unknown = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, long)))
  if (!isRecord(head)) throw new Error('Invalid short lists')
  let at = 4 + long
  const take = (bytes: number) => file.slice(at, (at += bytes))
  const unpack = (count: number, bytes: number, corners: number) => {
    const wide = corners > 65535 ? 4 : 2
    const out = new Uint8Array(count * wide)
    MeshoptDecoder.decodeIndexBuffer(out, count, wide, new Uint8Array(take(bytes)))
    return new BufferAttribute(wide === 4 ? new Uint32Array(out.buffer) : new Uint16Array(out.buffer), 1)
  }
  const lists = new Map<string, ShortList>()
  for (const [name, entry] of Object.entries(head)) {
    if (!isEntry(entry)) throw new Error('Invalid short list of ' + name)
    const [corners, extra, wide, nearCount, nearBytes, farCount, farBytes] = entry
    const near = unpack(nearCount, nearBytes, corners + extra)
    const far = unpack(farCount, farBytes, corners + extra)
    const from = new Uint32Array(take(extra * PAIR * 4))
    const charts = new Float32Array(take(extra * wide * 4))
    lists.set(name, { corners, from, charts, near, far })
  }
  return lists
}

type Ints = Int8Array<ArrayBuffer> | Uint8Array<ArrayBuffer> | Int16Array<ArrayBuffer> | Uint16Array<ArrayBuffer>
function longer(old: ArrayLike<number>, size: number): Ints {
  const Kind = [Int8Array, Uint8Array, Int16Array, Uint16Array].find((K) => old instanceof K)
  if (!Kind) throw new Error('Unknown kind of corners')
  const next = new Kind(size)
  next.set(old)
  return next
}

export function grow(geometry: THREE.BufferGeometry, { corners, from, charts, near }: ShortList): void {
  const extra = from.length / PAIR
  for (const [name, old] of Object.entries(geometry.attributes)) {
    const loose = old instanceof THREE.InterleavedBufferAttribute
    const data = loose ? old.data.array : old.array
    const step = loose ? old.data.stride : old.itemSize
    const next = longer(data, (corners + extra) * step)
    const way = name === 'normal' ? 1 : 0
    for (let i = 0; i < extra; i++) {
      const at = from[i * PAIR + way] * step
      next.copyWithin((corners + i) * step, at, at + step)
    }
    geometry.setAttribute(
      name,
      loose
        ? new THREE.InterleavedBufferAttribute(
            new THREE.InterleavedBuffer(next, step),
            old.itemSize,
            old.offset,
            old.normalized,
          )
        : new THREE.BufferAttribute(next, old.itemSize, old.normalized),
    )
  }
  let column = 0
  const wide = extra ? charts.length / extra : 0
  for (const name of CHARTS) {
    const attribute = geometry.attributes[name]
    for (let k = 0; attribute && k < attribute.itemSize && column < wide; k++, column++)
      for (let i = 0; i < extra; i++) attribute.setComponent(corners + i, k, charts[i * wide + column])
  }
  geometry.setIndex(near)
}

export const grown = (geometry: THREE.BufferGeometry, short?: ShortList): short is ShortList =>
  !!short && geometry.index === short.near

function sameHerd(mesh: THREE.InstancedMesh, geometry: THREE.BufferGeometry, look: THREE.Material) {
  const twin = new THREE.InstancedMesh(geometry, look, mesh.count)
  twin.instanceMatrix = mesh.instanceMatrix
  twin.instanceColor = mesh.instanceColor
  twin.frustumCulled = false
  return twin
}

export function mirrorTwin(mesh: Mesh, far: BufferAttribute, look: THREE.Material): Mesh {
  const { geometry } = mesh
  const own = new THREE.BufferGeometry()
  for (const name in geometry.attributes) own.setAttribute(name, geometry.attributes[name])
  own.setIndex(far)
  const twin = isInstancedMesh(mesh) ? sameHerd(mesh, own, look) : new THREE.Mesh(own, look)
  twin.name = mesh.name + '__mirror'
  twin.renderOrder = mesh.renderOrder
  twin.matrixAutoUpdate = false
  twin.layers.set(MIRROR_ONLY)
  mesh.layers.set(NO_MIRROR)
  mesh.add(twin)
  return twin
}
