import { finite, isRecord, isList } from '../data.ts'

export interface CrowdMesh {
  name: string
  points: number
  triangles: number
  place: number
  uv: number
  bones: number
  weights: number
  part: number
  index: number
  rim?: number
}
export interface CrowdType extends CrowdMesh {
  size: number
  joints: number[][]
}
export interface CrowdMove {
  name: string
  frames: number
  time: number
  once: boolean
  turn: number
  place: number[]
  arm?: number[]
  way?: number[]
}
export type Read = <T extends Uint8Array | Uint16Array | Int16Array | Float32Array>(
  A: new (data: ArrayBuffer, offset: number, length: number) => T,
  offset: number,
  count: number,
) => T
export interface MeshFile {
  types: CrowdMesh[]
  read: Read
}
export interface CrowdFile extends MeshFile {
  bones: string[]
  up: number[]
  parts: string[]
  fps: number
  types: CrowdType[]
  moves: CrowdMove[]
}

const index = (n: unknown): n is number => finite(n) && Number.isSafeInteger(n) && n >= 0
const numbers = (values: unknown): values is number[] => isList(values) && values.every(finite)
const strings = (values: unknown): values is string[] => isList(values) && values.every((v) => typeof v === 'string')
const mesh = (t: unknown): t is CrowdMesh =>
  isRecord(t) &&
  typeof t.name === 'string' &&
  index(t.points) &&
  index(t.triangles) &&
  index(t.place) &&
  index(t.uv) &&
  index(t.bones) &&
  index(t.weights) &&
  index(t.part) &&
  index(t.index) &&
  (t.rim === undefined || index(t.rim))
const type = (t: CrowdMesh): t is CrowdType =>
  'size' in t &&
  finite(t.size) &&
  'joints' in t &&
  isList(t.joints) &&
  t.joints.every((j) => numbers(j) && j.length === 3)
const move = (m: unknown): m is CrowdMove =>
  isRecord(m) &&
  typeof m.name === 'string' &&
  index(m.frames) &&
  m.frames > 0 &&
  finite(m.time) &&
  m.time > 0 &&
  typeof m.once === 'boolean' &&
  index(m.turn) &&
  isList(m.place) &&
  m.place.every(index) &&
  (m.arm === undefined || numbers(m.arm)) &&
  (m.way === undefined || numbers(m.way))

function decode(file: ArrayBuffer) {
  const size = new DataView(file).getUint32(0, true)
  const raw: unknown = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, size)))
  if (!isRecord(raw) || !isList(raw.types) || !raw.types.every(mesh)) throw new Error('Invalid crowd mesh')
  const at = size + 4
  for (const t of raw.types) {
    const end = Math.max(
      t.index + t.triangles * 6,
      t.place + t.points * 12,
      t.uv + t.points * 4,
      t.bones + t.points * 4,
      t.weights + t.points * 4,
      t.part + t.points,
      (t.rim || 0) + t.points,
    )
    if (end > file.byteLength - at) throw new Error('Incomplete crowd mesh')
  }
  const read: Read = (A, offset, count) => new A(file, at + offset, count)
  return { raw, types: raw.types, read }
}

export function openMeshes(buffer: ArrayBuffer): MeshFile {
  const { types, read } = decode(buffer)
  if (!types.length || types.some((t) => t.rim === undefined)) throw new Error('Missing crowd detail')
  return { types, read }
}

export function openCrowd(buffer: ArrayBuffer): CrowdFile {
  const { raw, types, read } = decode(buffer)
  const { bones, up, parts, fps, moves } = raw
  if (
    !strings(bones) ||
    !numbers(up) ||
    up.length !== bones.length ||
    !strings(parts) ||
    !finite(fps) ||
    types.length < 2 ||
    !types.every(type) ||
    types.some((t) => t.joints.length !== bones.length) ||
    !isList(moves) ||
    !moves.every(move) ||
    moves.some((m) => m.place.length !== types.length)
  )
    throw new Error('Invalid crowd motion')
  if (
    !bones.length ||
    up.some((parent, j) => !Number.isSafeInteger(parent) || (j ? parent < 0 || parent >= j : parent !== -1))
  )
    throw new Error('Invalid crowd hierarchy')
  return { types, read, bones, up, parts, fps, moves }
}
