export type MeshLayout = {
  name: string
  points: number
  triangles: number
  place: number
  uv: number
  bones: number
  weights: number
  part: number
  index: number
}

type ClipLayout = {
  name: string
  frames: number
  time: number
  turn: number
  once: boolean
  place: number[]
}

type Body = MeshLayout & { size: number; joints: [number, number, number][] }
type Skeleton = { bones: string[]; up: number[]; types: Body[]; moves: ClipLayout[] }

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function offsets(value: unknown): value is number[] {
  return Array.isArray(value) && value.every(Number.isSafeInteger)
}

function meshLayout(m: unknown): m is MeshLayout {
  return (
    record(m) &&
    typeof m.name === 'string' &&
    ['points', 'triangles', 'place', 'uv', 'bones', 'weights', 'part', 'index'].every(
      (k) => Number.isSafeInteger(m[k]) && Number(m[k]) >= 0,
    )
  )
}

function bodyLayout(b: unknown, joints: number): b is Body {
  return (
    record(b) &&
    Number.isFinite(b.size) &&
    Array.isArray(b.joints) &&
    b.joints.length === joints &&
    b.joints.every((v: unknown) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite)) &&
    meshLayout(b)
  )
}

function clipLayout(m: unknown, count: number): m is ClipLayout {
  return (
    record(m) &&
    typeof m.name === 'string' &&
    typeof m.once === 'boolean' &&
    Number.isSafeInteger(m.frames) &&
    Number(m.frames) > 0 &&
    Number.isSafeInteger(m.turn) &&
    Number.isFinite(m.time) &&
    Number(m.time) > 0 &&
    offsets(m.place) &&
    m.place.length === count
  )
}

export function skeleton(
  data: Record<string, unknown> & { types: MeshLayout[] },
): data is Record<string, unknown> & Skeleton {
  const { bones, up, types, moves } = data
  return (
    Array.isArray(bones) &&
    bones.every((name: unknown) => typeof name === 'string') &&
    bones.includes('Head') &&
    bones.includes('spine_02') &&
    offsets(up) &&
    types.length >= 5 &&
    types.every((t) => bodyLayout(t, bones.length)) &&
    Array.isArray(moves) &&
    moves.every((m: unknown) => clipLayout(m, types.length))
  )
}

export function section(buffer: ArrayBuffer) {
  const length = new DataView(buffer).getUint32(0, true)
  const data: unknown = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length)))
  if (!record(data) || !Array.isArray(data.types) || !data.types.every(meshLayout))
    throw Error('Invalid passenger mesh')
  const header: Record<string, unknown> & { types: MeshLayout[] } = { ...data, types: data.types }
  return { start: 4 + length, data: header, buffer }
}
