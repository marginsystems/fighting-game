import { Vector3 } from 'three'
import { finite, isList, isRecord } from '../../data.ts'
import { LAYOUT, UV_STEPS, tangents, unfold } from './passengerFile.ts'
import type { Stream } from './passengerFile.ts'

export const CAST = ['ada', 'cole', 'walt', 'june', 'amos', 'eli']
export const FACES = ['blink', 'jaw', 'smile', 'alarm', 'wince', 'down', 'round'] as const
export type Face = (typeof FACES)[number]

const STREAMS = Object.keys(LAYOUT) as Stream[]
const rows = (h: Header, s: Stream) =>
  s === 'index' ? h.tris * 3 : s === 'morph' ? h.moving * FACES.length : s === 'moved' ? h.moving : h.count

export interface HatShape {
  centre: number[]
  up: number[]
  radii: number[]
}

interface Header {
  name: string
  bones: string[]
  parent: number[]
  joints: number[][]
  morphs: string[]
  hair: number[]
  crown: number
  chest: number[]
  waist: number[]
  seat: number
  hat?: HatShape
  count: number
  tris: number
  solid: number
  moving: number
  morphScale: number
  lo: number[]
  hi: number[]
  steps: number[]
  at: Record<Stream, number>
}

export interface BodyMesh {
  count: number
  solid: number
  moving: number
  morphScale: number
  position: Float32Array
  slot: Float32Array
  normal: Int8Array
  tangent: Int8Array
  uv: Uint16Array
  joints: Uint8Array
  weights: Uint8Array
  extra: Uint8Array
  index: Uint16Array
  morph: Int8Array
}

export interface Model {
  name: string
  joints: Vector3[]
  hair: number[]
  crown: number
  chest: number[]
  waist: number[]
  seat: number
  hat: HatShape | null
  mesh: BodyMesh
}

export interface PassengerRig {
  models: Model[]
  names: string[]
  parent: number[]
  count: number
  head: number
  bone: (name: string) => number
}

const numbers = (v: unknown, n?: number): v is number[] =>
  isList(v) && (n === undefined || v.length === n) && v.every(finite)
const strings = (v: unknown): v is string[] => isList(v) && v.every((s) => typeof s === 'string')
const whole = (v: unknown): v is number => finite(v) && Number.isSafeInteger(v) && v >= 0
const hatShape = (v: unknown): v is HatShape =>
  isRecord(v) && numbers(v.centre, 3) && numbers(v.up, 3) && numbers(v.radii, 4)

function header(v: unknown): v is Header {
  if (!isRecord(v)) return false
  const { bones, parent, joints, at } = v
  return (
    typeof v.name === 'string' &&
    strings(bones) &&
    bones.length > 0 &&
    isList(parent) &&
    parent.length === bones.length &&
    parent.every((p, i) => finite(p) && Number.isInteger(p) && (i ? p >= 0 && p < i : p === -1)) &&
    isList(joints) &&
    joints.length === bones.length &&
    joints.every((j) => numbers(j, 3)) &&
    strings(v.morphs) &&
    v.morphs.join() === FACES.join() &&
    numbers(v.hair, 3) &&
    numbers(v.chest, 2) &&
    numbers(v.waist, 3) &&
    numbers(v.lo, 3) &&
    numbers(v.hi, 3) &&
    numbers(v.steps, 3) &&
    v.steps.every((n) => n > 0) &&
    [v.crown, v.seat, v.morphScale].every(finite) &&
    [v.count, v.tris, v.solid, v.moving].every(whole) &&
    (v.hat === undefined || hatShape(v.hat)) &&
    isRecord(at) &&
    STREAMS.every((s) => whole(at[s]) && Number(at[s]) % 4 === 0)
  )
}

function open(file: ArrayBuffer): { head: Header; start: number } {
  const size = new DataView(file).getUint32(0, true)
  const head: unknown = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, size)))
  if (!header(head)) throw Error('Invalid passenger file')
  const start = 4 + size
  const bytes = (s: Stream) => rows(head, s) * LAYOUT[s][0] * LAYOUT[s][1]
  if (head.solid > head.tris || STREAMS.some((s) => start + head.at[s] + bytes(s) > file.byteLength))
    throw Error('Incomplete passenger file')
  return { head, start }
}

function model(file: ArrayBuffer): { head: Header; model: Model } {
  const { head: h, start } = open(file)
  const at = (s: Stream) => unfold(file, start + h.at[s], rows(h, s), s)
  const n = h.count
  const packed = new Uint16Array(at('pos'))
  const position = new Float32Array(n * 3),
    slot = new Float32Array(n)
  for (let i = 0; i < n * 3; i++) {
    const k = i % 3
    position[i] = h.lo[k] + ((h.hi[k] - h.lo[k]) * packed[i]) / h.steps[k]
  }
  const index = new Uint16Array(at('index'))
  const moved = new Uint16Array(at('moved'))
  if (index.some((i) => i >= n) || moved.some((i) => i >= n)) throw Error('Invalid passenger index')
  moved.forEach((i, k) => (slot[i] = k + 1))
  const wide = new Uint8Array(at('extra')),
    extra = new Uint8Array(n * 4)
  for (let i = 0; i < n; i++) {
    extra[i * 4] = wide[i * 2]
    extra[i * 4 + 1] = wide[i * 2 + 1]
  }
  const grouped = new Int8Array(at('morph')),
    morph = new Int8Array(h.moving * FACES.length * 4)
  for (let f = 0; f < FACES.length; f++)
    for (let i = 0; i < h.moving; i++)
      for (let k = 0; k < 3; k++) morph[(i * FACES.length + f) * 4 + k] = grouped[(f * h.moving + i) * 3 + k]
  const normal = new Int8Array(at('nor')),
    uv = new Uint16Array(at('uv'))
  const tangent = tangents(position, normal, uv, index)
  for (let i = 0; i < uv.length; i++) uv[i] = Math.round((uv[i] / UV_STEPS) * 65535)
  const mesh: BodyMesh = {
    count: n,
    solid: h.solid,
    moving: h.moving,
    morphScale: h.morphScale,
    position,
    slot,
    normal,
    tangent,
    uv,
    joints: new Uint8Array(at('joints')),
    weights: new Uint8Array(at('weights')),
    extra,
    index,
    morph,
  }
  return {
    head: h,
    model: {
      name: h.name,
      joints: h.joints.map(([x, y, z]) => new Vector3(x, y, z)),
      hair: h.hair,
      crown: h.crown,
      chest: h.chest,
      waist: h.waist,
      seat: h.seat,
      hat: h.hat ?? null,
      mesh,
    },
  }
}

export function passengerRig(files: ArrayBuffer[]): PassengerRig {
  if (!files.length) throw Error('No passengers')
  const all = files.map(model)
  const { bones, parent } = all[0].head
  if (all.some((a) => a.head.bones.join() !== bones.join())) throw Error('Passenger binding mismatch')
  const index = new Map(bones.map((b, i) => [b, i]))
  const bone = (name: string) => {
    const i = index.get(name)
    if (i === undefined) throw Error('Missing passenger bone ' + name)
    return i
  }
  return { models: all.map((a) => a.model), names: bones, parent, count: bones.length, head: bone('Head'), bone }
}
