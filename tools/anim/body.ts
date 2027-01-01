import { loadGlb, entries, width, index, bodyMeshes, packedNormal } from './glb.ts'
import type { Shape, Accessor, View, Mesh } from './glb.ts'
import { packMaterials } from './materials.ts'
import { isList, isRecord } from '../../src/data.ts'
import { readFileSync, writeFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const [, , from, to, ...without] = process.argv
if (!from || !to) throw new Error('node tools/anim/body.ts <full.glb> <small.glb> [leave out]')
if (existsSync(to)) throw new Error(`${to} is there already`)
const { doc, bin: BIN, raw, read } = loadGlb(readFileSync(from))
interface Settings extends Pick<Accessor, 'normalized'> {
  stride?: number
  count?: number
  min?: number[]
  max?: number[]
}
function skin(s: unknown): s is { inverseBindMatrices: number } {
  return isRecord(s) && index(s.inverseBindMatrices)
}
function image(i: unknown): i is { name?: string; bufferView: number } {
  return isRecord(i) && index(i.bufferView) && (i.name === undefined || typeof i.name === 'string')
}
const { materials, textures, pictures, extensions } = packMaterials(raw, without),
  meshes = bodyMeshes(raw.meshes, materials.length),
  skins = entries(raw.skins, skin, 'skins'),
  images = entries(raw.images ?? [], image, 'images')

interface Output {
  asset: { version: string; generator: string }
  extensionsUsed: string[]
  extensionsRequired: string[]
  scene: unknown
  scenes: unknown
  nodes: unknown
  samplers: unknown
  accessors: (Accessor & Pick<Settings, 'min' | 'max'>)[]
  bufferViews: (View & { buffer: number; target?: number })[]
  images?: { name: string; mimeType: string; bufferView: number }[]
  textures?: typeof textures
  meshes?: Mesh[]
  skins?: { inverseBindMatrices: number }[]
  materials?: Record<string, unknown>[]
  buffers?: { byteLength: number }[]
}
const bits: Buffer[] = [],
  converted: NonNullable<Output['images']> = [],
  required = isList(raw.extensionsRequired) ? raw.extensionsRequired : [],
  features = [...(pictures.length ? ['EXT_texture_webp'] : []), 'KHR_mesh_quantization'],
  out: Output = {
    asset: { version: '2.0', generator: 'tools/anim/body.ts' },
    extensionsUsed: [...features, ...extensions],
    extensionsRequired: [...features, ...extensions.filter((name) => required.includes(name))],
    scene: raw.scene,
    scenes: raw.scenes,
    nodes: raw.nodes,
    accessors: [],
    bufferViews: [],
    images: pictures.length ? converted : undefined,
    textures: textures.length ? textures : undefined,
    materials: materials.length ? materials : undefined,
    samplers: raw.samplers,
  }
let size = 0
const view = (b: Buffer, more: { target?: number; byteStride?: number } = {}) => {
  const pad = (4 - (size % 4)) % 4
  if (pad) {
    bits.push(Buffer.alloc(pad))
    size += pad
  }
  out.bufferViews.push({ buffer: 0, byteOffset: size, byteLength: b.length, ...more })
  bits.push(b)
  size += b.length
  return out.bufferViews.length - 1
}
const put = (
  data: Float32Array | Uint8Array | Int8Array | Uint16Array | Uint32Array,
  type: Shape,
  kind: number,
  more: Settings = {},
  target = 34962,
) => {
  const b = Buffer.from(data.buffer, data.byteOffset, data.byteLength),
    w = width(type)
  out.accessors.push({
    bufferView: view(b, target ? { target, ...(more.stride ? { byteStride: more.stride } : {}) } : {}),
    componentType: kind,
    count: more.count ?? data.length / w,
    type,
    ...(more.normalized ? { normalized: true } : {}),
    ...(more.min ? { min: more.min, max: more.max } : {}),
  })
  return out.accessors.length - 1
}

out.meshes = meshes.map((m) => ({
  name: m.name,
  primitives: m.primitives.map((p) => {
    const A = p.attributes,
      P = read(A.POSITION),
      N = read(A.NORMAL),
      U = read(A.TEXCOORD_0),
      B = read(A.JOINTS_0),
      W = read(A.WEIGHTS_0),
      n = P.length / 3,
      min = [Infinity, Infinity, Infinity],
      max = [-Infinity, -Infinity, -Infinity]
    if (
      !Number.isInteger(n) ||
      !n ||
      N.length !== P.length ||
      U.length !== 2 * n ||
      B.length !== 4 * n ||
      W.length !== 4 * n
    )
      throw new Error('Bad vertex channels on ' + m.name)
    for (let i = 0; i < P.length; i++) {
      min[i % 3] = Math.min(min[i % 3], P[i])
      max[i % 3] = Math.max(max[i % 3], P[i])
    }
    const POSITION = put(new Float32Array(P), 'VEC3', 5126, { min: min.map(Math.fround), max: max.map(Math.fround) })
    const nr = new Int8Array(n * 4)
    for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) nr[i * 4 + c] = packedNormal(N[i * 3 + c])
    const NORMAL = put(nr, 'VEC3', 5120, { normalized: true, stride: 4, count: n })
    const TEXCOORD_0 = U.every((v) => v >= 0 && v <= 1)
      ? put(new Uint16Array(U.map((x) => Math.round(x * 65535))), 'VEC2', 5123, { normalized: true })
      : put(new Float32Array(U), 'VEC2', 5126)
    if (B.some((v) => !index(v) || v > 255)) throw new Error('Invalid 8-bit joint on ' + m.name)
    const JOINTS_0 = put(new Uint8Array(B), 'VEC4', 5121)
    const w = new Uint8Array(n * 4)
    for (let i = 0; i < n; i++) {
      const s = W[i * 4] + W[i * 4 + 1] + W[i * 4 + 2] + W[i * 4 + 3] || 1,
        q = [0, 1, 2, 3].map((c) => Math.round((W[i * 4 + c] / s) * 255))
      q[q.indexOf(Math.max(...q))] += 255 - q.reduce((a, b) => a + b)
      w.set(q, i * 4)
    }
    const WEIGHTS_0 = put(w, 'VEC4', 5121, { normalized: true })
    const ix = read(p.indices)
    if (ix.some((i) => !index(i) || i >= n)) throw new Error('Invalid vertex index on ' + m.name)
    return {
      attributes: { POSITION, NORMAL, TEXCOORD_0, JOINTS_0, WEIGHTS_0 },
      indices: put(n < 65536 ? new Uint16Array(ix) : new Uint32Array(ix), 'SCALAR', n < 65536 ? 5123 : 5125, {}, 34963),
      material: p.material,
    }
  }),
}))
out.skins = skins.map((s) => ({
  ...s,
  inverseBindMatrices: put(new Float32Array(read(s.inverseBindMatrices)), 'MAT4', 5126, {}, 0),
}))

const PACK: Record<(typeof pictures)[number]['role'], [number, string]> = {
  colour: [2048, '-q 90 -alpha_q 95 -m 6 -sharp_yuv'],
  normal: [2048, '-near_lossless 40 -m 6'],
  shine: [1024, '-q 84 -m 6 -sharp_yuv'],
  gloss: [1024, '-q 84 -m 6 -sharp_yuv'],
  glow: [1024, '-q 92 -m 6 -sharp_yuv'],
}
const folder = mkdtempSync(join(tmpdir(), 'body-'))
try {
  for (const { role, source: i } of pictures) {
    const im = images[i]
    if (!im) throw new Error('Missing image ' + i)
    const v = doc.bufferViews[im.bufferView]
    if (!v || (v.byteOffset ?? 0) + v.byteLength > BIN.length) throw new Error('Missing image data ' + i)
    const raw = join(folder, role + '.in'),
      done = join(folder, role + '.webp'),
      [wide, how] = PACK[role]
    writeFileSync(raw, BIN.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength))
    execFileSync('cwebp', ['-quiet', ...how.split(' '), '-resize', String(wide), String(wide), raw, '-o', done])
    const b = readFileSync(done)
    console.log(role, im.name, `${Math.round(v.byteLength / 1e3)} -> ${Math.round(b.length / 1e3)} kB`)
    converted.push({ name: role, mimeType: 'image/webp', bufferView: view(b) })
  }
} finally {
  rmSync(folder, { recursive: true, force: true })
}

out.buffers = [{ byteLength: size }]
const text = Buffer.from(JSON.stringify(out)),
  t = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 32)]),
  b = Buffer.concat([...bits, Buffer.alloc((4 - (size % 4)) % 4)]),
  head = Buffer.alloc(20),
  mid = Buffer.alloc(8)
head.write('glTF')
head.writeUInt32LE(2, 4)
head.writeUInt32LE(28 + t.length + b.length, 8)
head.writeUInt32LE(t.length, 12)
head.write('JSON', 16)
mid.writeUInt32LE(b.length, 0)
mid.write('BIN\0', 4)
writeFileSync(to, Buffer.concat([head, t, mid, b]), { flag: 'wx' })
console.log(to, `${((28 + t.length + b.length) / 1e6).toFixed(2)} MB`)
