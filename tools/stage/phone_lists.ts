import { readFileSync, writeFileSync } from 'node:fs'
import { Matrix3, Vector3, type Mesh } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { MeshoptEncoder } from 'meshoptimizer/meshopt_encoder.module.js'
import { isMesh } from '../../src/geometry.ts'
import { readBake } from '../../src/stage/bake.ts'
import { FAR, NEAR, thin, type Solid } from '../../src/stage/thin.ts'

const PLACE = new URL('../../public/stage/', import.meta.url)
const KEPT = /^(furnace_chain|static__floor$|static__tread)/
const LETTERED = /^gear_a__steel__dots$/
const LOOK = 0.12

const read = (name: string) => readFileSync(new URL(name, PLACE))
const meta: unknown = JSON.parse(read('bake.json').toString())
const bake = readBake(meta)
const dots = read('dots.bin')
const glb = new Uint8Array(read('stage.glb')).buffer
Object.assign(globalThis, { self: globalThis })
const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(glb, '')
await MeshoptEncoder.ready
scene.updateMatrixWorld(true)

function solidOf(mesh: Mesh, name: string): Solid {
  const { attributes, index } = mesh.geometry
  const many = attributes.position.count
  const places = new Float32Array(many * 3)
  const ways = new Float32Array(many * 3)
  const light = name.startsWith('static') && name.endsWith('__dots') ? bake.dots?.[name] : undefined
  const wide = light ? 5 : 3
  const looks = new Float32Array(many * wide)
  const turn = new Matrix3().getNormalMatrix(mesh.matrixWorld)
  const at = new Vector3()
  const heat = name.includes('molten') ? 1 : 0.4
  const bright = (from: number) => (dots[from] + dots[from + 1] + dots[from + 2]) / 765
  for (let i = 0; i < many; i++) {
    at.fromBufferAttribute(attributes.position, i)
      .applyMatrix4(mesh.matrixWorld)
      .toArray(places, i * 3)
    at.fromBufferAttribute(attributes.normal, i)
      .applyMatrix3(turn)
      .normalize()
      .toArray(ways, i * 3)
    looks[i * wide] = attributes.color.getX(i) * 0.4
    looks[i * wide + 1] = attributes.color.getY(i) * 0.4
    looks[i * wide + 2] = attributes.color.getZ(i) * heat
    if (!light) continue
    looks[i * wide + 3] = bright(light[0] + i * 6)
    looks[i * wide + 4] = bright(light[0] + i * 6 + 3)
  }
  if (!index) throw new Error(name + ' has no list of corners')
  const pair = (key: string, first: number, slack: number) => {
    const from = attributes[key]
    const at = new Float32Array(many * 2)
    for (let i = 0; i < many; i++) at.set([from.getComponent(i, first), from.getComponent(i, first + 1)], i * 2)
    return { at, slack }
  }
  const charts = [pair('uv', 0, 20), pair('_edge', 0, 0.002), pair('_edge', 2, 0.002)]
  if (attributes.uv1) charts.push(pair('uv1', 0, 0.0008))
  return { index: Uint32Array.from(index.array), places, ways, looks, wide, charts }
}

const meshes: [string, Mesh][] = []
scene.traverse((o) => {
  const given: unknown = o.userData.name
  const name = typeof given === 'string' ? given : o.name
  if (isMesh(o) && !KEPT.test(name)) meshes.push([name, o])
})
const head: Record<string, number[]> = {}
const parts: Uint8Array[] = []
const sum = [0, 0, 0]
let grown = 0
for (const [name, mesh] of meshes) {
  const solid = solidOf(mesh, name)
  const corners = solid.places.length / 3
  const near = await thin(solid, LETTERED.test(name) ? { off: NEAR / 4, look: LOOK / 4 } : { off: NEAR, look: LOOK })
  const far = await thin(solid, { off: FAR, look: LOOK, loose: true })
  const all = corners + near.extra.length
  const entry = [corners, near.extra.length, near.extra[0]?.charts.length ?? 0]
  for (const { index } of [near, far]) {
    const list = all > 65535 ? index : Uint16Array.from(index)
    const packed = MeshoptEncoder.encodeIndexBuffer(new Uint8Array(list.buffer), list.length, list.BYTES_PER_ELEMENT)
    entry.push(list.length, packed.length)
    parts.push(packed)
  }
  parts.push(new Uint8Array(Uint32Array.from(near.extra.flatMap(({ place, donor }) => [place, donor])).buffer))
  parts.push(new Uint8Array(Float32Array.from(near.extra.flatMap(({ charts }) => charts)).buffer))
  head[name] = entry
  grown += near.extra.length
  ;[solid.index, near.index, far.index].forEach((list, k) => (sum[k] += list.length / 3))
  if (process.argv.includes('--all'))
    console.log(name, solid.index.length / 3, near.index.length / 3, far.index.length / 3, near.extra.length)
}
const text = new TextEncoder().encode(JSON.stringify(head))
const long = new Uint8Array(4)
new DataView(long.buffer).setUint32(0, text.length, true)
const file = Buffer.concat([long, text, ...parts])
writeFileSync(new URL('phone-lists.bin', PLACE), file)
console.log(
  `${meshes.length} meshes, ${sum.join(' -> ')} triangles, ${grown} new corners, ${(file.length / 1024).toFixed(0)} KB`,
)
