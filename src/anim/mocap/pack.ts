import type { BoneTransform } from '../bones.ts'
import type { Take, Takes } from './types.ts'
import { clamp } from '../../math.ts'
import { later } from './later.ts'

interface PackedTake {
  name: string
  n: number
  still: number[]
}
interface Header {
  joints: string[]
  takes: PackedTake[]
}

const listOf = (value: unknown): value is unknown[] => Array.isArray(value)
function validTake(value: unknown, width: number): value is PackedTake {
  if (!value || typeof value !== 'object' || !('name' in value) || typeof value.name !== 'string') return false
  if (!('n' in value) || typeof value.n !== 'number' || !Number.isSafeInteger(value.n) || value.n <= 0) return false
  if (!('still' in value) || !listOf(value.still)) return false
  const indices = value.still
  return (
    indices.every((i) => typeof i === 'number' && Number.isInteger(i) && i >= 0 && i < width) &&
    new Set(indices).size === indices.length
  )
}

function readHeader(buffer: ArrayBuffer, length: number): Header {
  if (length % 4 || length > buffer.byteLength - 8) throw new Error('Invalid TAKE header length')
  const data: unknown = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, length)))
  if (!data || typeof data !== 'object' || !('joints' in data) || !('takes' in data))
    throw new Error('Invalid TAKE header')
  const { joints, takes } = data
  if (
    !listOf(joints) ||
    !joints.every((name) => typeof name === 'string') ||
    !joints.length ||
    new Set(joints).size !== joints.length
  )
    throw new Error('Invalid TAKE joints')
  if (
    !listOf(takes) ||
    !takes.every((take): take is PackedTake => validTake(take, joints.length)) ||
    new Set(takes.map((t) => t.name)).size !== takes.length
  )
    throw new Error('Invalid TAKE entries')
  return { joints, takes }
}

const ONE = 32767,
  pad = (n: number, k: number) => (k - (n % k)) % k

export function pack(takes: Takes, joints: string[], names: string[]): Uint8Array<ArrayBuffer> {
  const list: PackedTake[] = [],
    bits: Uint8Array[] = []
  let size = 0
  const put = (a: Int16Array | Float32Array) => {
      const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength)
      bits.push(b)
      size += b.length
      const p = pad(size, 4)
      if (p) {
        bits.push(new Uint8Array(p))
        size += p
      }
    },
    B = joints.length
  for (const name of names) {
    const { n, q, p } = takes[name],
      still: number[] = []
    for (let b = 0; b < B; b++) {
      let far = 0
      for (let i = 1; i < n && far < 4e-4; i++)
        for (let k = 0; k < 4; k++) far = Math.max(far, Math.abs(q[(i * B + b) * 4 + k] - q[b * 4 + k]))
      if (far < 4e-4) still.push(b)
    }
    const calm = new Set(still),
      out: number[] = []
    for (let i = 0; i < n; i++)
      for (let b = 0; b < B; b++)
        if (!i || !calm.has(b))
          for (let k = 0; k < 4; k++) out.push(Math.round(clamp(q[(i * B + b) * 4 + k], -1, 1) * ONE))
    list.push({ name, n, still })
    put(new Float32Array(p))
    put(new Int16Array(out))
  }
  const text = new TextEncoder().encode(JSON.stringify({ joints, takes: list })),
    head = text.length + pad(text.length, 4),
    all = new Uint8Array(8 + head + size).fill(32, 8, 8 + head)
  all.set(new TextEncoder().encode('TAKE'))
  new DataView(all.buffer).setUint32(4, head, true)
  all.set(text, 8)
  let at = 8 + head
  for (const b of bits) {
    all.set(b, at)
    at += b.length
  }
  return all
}

function turns(s: Int16Array, n: number, still: number[], to: number[]): Float32Array {
  const calm = new Set(still),
    F = to.length,
    q = new Float32Array(n * F * 4)
  let k = 0
  for (let i = 0; i < n; i++)
    for (let b = 0; b < F; b++) {
      const d = (i * F + to[b]) * 4
      if (i && calm.has(b)) {
        q[d] = q[to[b] * 4]
        q[d + 1] = q[to[b] * 4 + 1]
        q[d + 2] = q[to[b] * 4 + 2]
        q[d + 3] = q[to[b] * 4 + 3]
        continue
      }
      const x = s[k++] / ONE,
        y = s[k++] / ONE,
        z = s[k++] / ONE,
        w = s[k++] / ONE,
        l = Math.hypot(x, y, z, w) || 1
      q[d] = x / l
      q[d + 1] = y / l
      q[d + 2] = z / l
      q[d + 3] = w / l
    }
  return q
}

export function unpack(buffer: ArrayBuffer, bones: Pick<BoneTransform, 'name'>[]): Takes {
  if (buffer.byteLength < 8 || new TextDecoder().decode(new Uint8Array(buffer, 0, 4)) !== 'TAKE')
    throw new Error('Missing TAKE signature')
  const v = new DataView(buffer),
    long = v.getUint32(4, true),
    head = readHeader(buffer, long),
    from = head.joints,
    B = bones.length,
    to = from.map((n: string) => bones.findIndex((b) => b.name === n)),
    out: [string, () => Take][] = []
  let at = 8 + long
  if (to.some((i: number) => i < 0) || from.length !== B) throw new Error('these takes belong to another body')
  for (const { name, n, still } of head.takes) {
    const way = new Float32Array(buffer, at, n * 3)
    at += n * 12
    const F = from.length,
      many = (F + (n - 1) * (F - still.length)) * 4,
      s = new Int16Array(buffer, at, many)
    at += many * 2
    at += pad(at, 4)
    out.push([name, () => ({ name, n, q: turns(s, n, still, to), p: way.slice() })])
  }
  return later(out)
}
