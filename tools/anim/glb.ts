import { clamp } from '../../src/math.ts'
import { finite, isList, isRecord } from '../../src/data.ts'

interface Joint {
  name?: string
  children?: number[]
  translation?: number[]
  rotation?: number[]
  scale?: number[]
  matrix?: number[]
}
interface Motion {
  name?: string
  channels: { sampler: number; target: { node: number; path: string } }[]
  samplers: { input: number; output: number; interpolation?: 'LINEAR' }[]
}
const WIDE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }
export type Shape = keyof typeof WIDE
export function width(type: Shape): number {
  return WIDE[type]
}
export interface Accessor {
  type: Shape
  count: number
  componentType: number
  normalized?: boolean
  bufferView: number
  byteOffset?: number
}
export interface View {
  byteLength: number
  byteOffset?: number
  byteStride?: number
}
export const index = (n: unknown): n is number => finite(n) && Number.isSafeInteger(n) && n >= 0
function vector(v: unknown, n: number) {
  return v === undefined || (isList(v) && v.length === n && v.every(finite))
}
function joint(v: unknown): v is Joint {
  return (
    isRecord(v) &&
    (v.name === undefined || typeof v.name === 'string') &&
    (v.children === undefined || (isList(v.children) && v.children.every(index))) &&
    vector(v.translation, 3) &&
    vector(v.rotation, 4) &&
    vector(v.scale, 3) &&
    vector(v.matrix, 16)
  )
}
function motion(v: unknown): v is Motion {
  return (
    isRecord(v) &&
    (v.name === undefined || typeof v.name === 'string') &&
    isList(v.channels) &&
    isList(v.samplers) &&
    v.channels.every(
      (c) =>
        isRecord(c) &&
        index(c.sampler) &&
        isRecord(c.target) &&
        index(c.target.node) &&
        typeof c.target.path === 'string',
    ) &&
    v.samplers.every(
      (s) =>
        isRecord(s) &&
        index(s.input) &&
        index(s.output) &&
        (s.interpolation === undefined || s.interpolation === 'LINEAR'),
    )
  )
}
function view(v: unknown): v is View {
  return (
    isRecord(v) &&
    index(v.byteLength) &&
    v.byteLength > 0 &&
    (v.byteOffset === undefined || index(v.byteOffset)) &&
    (v.byteStride === undefined ||
      (index(v.byteStride) && v.byteStride >= 4 && v.byteStride <= 252 && v.byteStride % 4 === 0)) &&
    v.buffer === 0
  )
}
function accessor(v: unknown): v is Accessor {
  return (
    isRecord(v) &&
    index(v.bufferView) &&
    index(v.count) &&
    v.count > 0 &&
    v.sparse === undefined &&
    index(v.componentType) &&
    (v.normalized === undefined ||
      v.normalized === false ||
      (v.normalized === true && v.componentType >= 5120 && v.componentType <= 5123)) &&
    typeof v.type === 'string' &&
    Object.hasOwn(WIDE, v.type) &&
    (v.byteOffset === undefined || index(v.byteOffset))
  )
}
export function entries<T>(value: unknown, is: (entry: unknown) => entry is T, label: string): T[] {
  if (!isList(value) || !value.every(is)) throw new Error('Invalid GLB ' + label)
  return value
}
interface Component {
  bytes: number
  divisor?: number
  read: (offset: number) => number
}
interface Document {
  nodes: Joint[]
  bufferViews: View[]
  accessors: Accessor[]
  animations: Motion[]
}
export interface Glb {
  doc: Document
  raw: Record<string, unknown>
  bin: Buffer
  read: (i: number) => number[]
}
export function loadGlb(data: Buffer): Glb {
  if (
    data.length < 28 ||
    data.toString('ascii', 0, 4) !== 'glTF' ||
    data.readUInt32LE(4) !== 2 ||
    data.readUInt32LE(8) !== data.length ||
    data.toString('ascii', 16, 20) !== 'JSON'
  )
    throw new Error('Expected a binary glTF 2.0 file')
  const at = 20 + data.readUInt32LE(12)
  if (
    at % 4 !== 0 ||
    at + 8 > data.length ||
    data.readUInt32LE(at) % 4 !== 0 ||
    data.toString('ascii', at + 4, at + 8) !== 'BIN\0' ||
    at + 8 + data.readUInt32LE(at) > data.length
  )
    throw new Error('Missing GLB binary payload')
  const raw: unknown = JSON.parse(data.toString('utf8', 20, at))
  if (!isRecord(raw)) throw new Error('Invalid GLB document')
  const doc = {
    nodes: entries(raw.nodes, joint, 'nodes'),
    bufferViews: entries(raw.bufferViews, view, 'buffer views'),
    accessors: entries(raw.accessors, accessor, 'accessors'),
    animations: entries(raw.animations === undefined ? [] : raw.animations, motion, 'animations'),
  }
  const buffer = isList(raw.buffers) ? raw.buffers[0] : undefined
  const chunk = data.readUInt32LE(at)
  if (
    !isRecord(buffer) ||
    buffer.uri !== undefined ||
    !index(buffer.byteLength) ||
    buffer.byteLength === 0 ||
    buffer.byteLength > chunk ||
    chunk - buffer.byteLength > 3
  )
    throw new Error('Invalid GLB buffer length or source')
  const bin = data.subarray(at + 8, at + 8 + buffer.byteLength)
  for (const v of doc.bufferViews)
    if ((v.byteOffset ?? 0) + v.byteLength > bin.length) throw new Error('GLB view extends outside its buffer')
  const components: Partial<Record<number, Component>> = {
    5120: { bytes: 1, divisor: 127, read: (i) => bin.readInt8(i) },
    5121: { bytes: 1, divisor: 255, read: (i) => bin.readUInt8(i) },
    5122: { bytes: 2, divisor: 32767, read: (i) => bin.readInt16LE(i) },
    5123: { bytes: 2, divisor: 65535, read: (i) => bin.readUInt16LE(i) },
    5125: { bytes: 4, read: (i) => bin.readUInt32LE(i) },
    5126: { bytes: 4, read: (i) => bin.readFloatLE(i) },
  }
  function read(i: number) {
    const a = doc.accessors[i]
    if (!a) throw new Error('Missing accessor ' + i)
    const v = doc.bufferViews[a.bufferView],
      component = components[a.componentType]
    if (!v || !component) throw new Error('Unsupported accessor ' + i)
    const n = width(a.type),
      row = n * component.bytes,
      step = v.byteStride ?? row,
      offset = a.byteOffset ?? 0,
      start = v.byteOffset ?? 0
    if (
      step < row ||
      offset % component.bytes !== 0 ||
      (start + offset) % component.bytes !== 0 ||
      offset + (a.count - 1) * step + row > v.byteLength
    )
      throw new Error('Accessor is misaligned or outside its view ' + i)
    const values: number[] = []
    const divisor = a.normalized ? component.divisor : undefined
    for (let k = 0; k < a.count; k++)
      for (let c = 0; c < n; c++) {
        const value = component.read(start + offset + k * step + c * component.bytes)
        if (!finite(value)) throw new Error('Non-finite accessor value ' + i)
        values.push(divisor === undefined ? value : Math.max(-1, value / divisor))
      }
    return values
  }
  return { doc, raw, bin, read }
}

interface Primitive {
  attributes: Record<'POSITION' | 'NORMAL' | 'TEXCOORD_0' | 'JOINTS_0' | 'WEIGHTS_0', number>
  indices: number
  material?: number
}
export interface Mesh {
  name?: string
  primitives: Primitive[]
}

export function bodyMeshes(value: unknown, materialCount: number): Mesh[] {
  function mesh(m: unknown): m is Mesh {
    return (
      isRecord(m) &&
      (m.name === undefined || typeof m.name === 'string') &&
      isList(m.primitives) &&
      m.primitives.every((p) => {
        if (!isRecord(p) || !index(p.indices)) return false
        if (p.mode !== undefined && p.mode !== 4) return false
        if (p.material !== undefined && (!index(p.material) || p.material >= materialCount)) return false
        const a = p.attributes
        return (
          isRecord(a) &&
          !Object.keys(a).some((name) => /^(?:JOINTS|WEIGHTS)_[1-9]\d*$/.test(name)) &&
          ['POSITION', 'NORMAL', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0'].every((name) => index(a[name]))
        )
      })
    )
  }
  return entries(value, mesh, 'meshes')
}

export function packedNormal(component: number): number {
  if (!finite(component)) throw new Error('Invalid normal component')
  return Math.round(clamp(component, -1, 1) * 127)
}
