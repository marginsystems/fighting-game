import type { IUniform } from 'three'
import { isRecord } from './data.ts'

export type Uniforms = Record<string, IUniform<unknown>>
export function uniforms(u: unknown): u is Uniforms {
  return isRecord(u) && Object.values(u).every((entry) => isRecord(entry) && 'value' in entry)
}
