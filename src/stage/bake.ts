import type { Vec3 } from '../math.ts'
import { finite, isList, isRecord } from '../data.ts'

export interface Volume {
  origin: Vec3
  spacing: Vec3
  counts: Vec3
}
export interface Share {
  key?: number
  pour?: number
  furnace?: number
}
interface ProbeField {
  volumes: Volume[]
  range: number
  parts?: string[]
  people?: number
  share?: Share
}
export interface Bake {
  field: ProbeField
  light?: object
  floor?: object
  env?: object
  range?: { cool: number; hot: number; env: number }
  dots?: Record<string, number[]>
}

function vector(data: unknown): data is Vec3 {
  return isList(data) && data.length === 3 && data.every(finite)
}
function volume(data: unknown): data is Volume {
  return (
    isRecord(data) &&
    vector(data.origin) &&
    vector(data.spacing) &&
    vector(data.counts) &&
    data.spacing.every((x) => x > 0) &&
    data.counts.every((n) => Number.isSafeInteger(n) && n > 0)
  )
}
function valid(data: unknown): data is Bake {
  if (!isRecord(data) || !isRecord(data.field)) return false
  const { volumes, range, parts, people, share } = data.field
  if (!isList(volumes) || volumes.length !== 2 || !volumes.every(volume) || !finite(range) || range <= 0) return false
  if (parts !== undefined && (!isList(parts) || !parts.every((n) => typeof n === 'string'))) return false
  if (people !== undefined && (!finite(people) || !Number.isSafeInteger(people) || people < 0)) return false
  if (share !== undefined && (!isRecord(share) || !Object.values(share).every(finite))) return false
  if (
    data.range !== undefined &&
    (!isRecord(data.range) || !finite(data.range.cool) || !finite(data.range.hot) || !finite(data.range.env))
  )
    return false
  for (const key of ['light', 'floor', 'env']) if (data[key] !== undefined && !isRecord(data[key])) return false
  return (
    data.dots === undefined ||
    (isRecord(data.dots) &&
      Object.values(data.dots).every(
        (entry) =>
          isList(entry) && entry.length >= 2 && entry.every((x) => finite(x) && Number.isSafeInteger(x) && x >= 0),
      ))
  )
}
export function readBake(value: unknown): Bake {
  if (!valid(value)) throw new Error('Invalid stage lighting metadata')
  return value
}
